import "server-only";
import { and, desc, eq, gt, isNull, ne, or, sql } from "drizzle-orm";
import { AccessError, RuleError, requireSite, requireVerifiedSite, type Viewer } from "../access";
import { db } from "../db/client";
import { listingInterests, materialCategories, offers, requests, sites } from "../db/schema";
import type { InterestInput } from "../validation/interests";
import { siteNamesOf } from "./negotiations";

const MAX_PER_DAY = 30;

export async function createInterest(viewer: Viewer, input: InterestInput) {
  const { site, userId } = requireVerifiedSite(viewer);
  return db.transaction(async (tx) => {
    await tx.select({ id: sites.id }).from(sites).where(eq(sites.id, site.id)).for("update");
    const [{ count }] = await tx.select({ count: sql<number>`count(*)::int` }).from(listingInterests)
      .where(and(eq(listingInterests.fromSiteId, site.id), gt(listingInterests.createdAt, new Date(Date.now() - 86400000))));
    if (count >= MAX_PER_DAY) throw new AccessError("RATE_LIMITED");
    const now = new Date();
    const target = input.targetKind === "offer"
      ? (await tx.select({ siteId: offers.siteId, categoryId: offers.categoryId }).from(offers).innerJoin(sites, eq(offers.siteId, sites.id))
        .where(and(eq(offers.id, input.offerId!), eq(offers.status, "active"), gt(offers.expiresAt, now), eq(sites.verificationStatus, "verified"))))[0]
      : (await tx.select({ siteId: requests.siteId, categoryId: requests.categoryId }).from(requests).innerJoin(sites, eq(requests.siteId, sites.id))
        .where(and(eq(requests.id, input.requestId!), eq(requests.status, "active"), gt(requests.expiresAt, now), eq(sites.verificationStatus, "verified"))))[0];
    if (!target || target.siteId === site.id) throw new AccessError("NOT_FOUND");
    if (input.targetKind === "offer" && input.requestId !== null) {
      const [own] = await tx.select({ id: requests.id, categoryId: requests.categoryId }).from(requests).where(and(eq(requests.id, input.requestId), eq(requests.siteId, site.id), eq(requests.status, "active"), gt(requests.expiresAt, now)));
      if (!own || own.categoryId !== target.categoryId) throw new AccessError("NOT_FOUND");
    }
    if (input.targetKind === "request" && input.offerId !== null) {
      const [own] = await tx.select({ id: offers.id, categoryId: offers.categoryId }).from(offers).where(and(eq(offers.id, input.offerId), eq(offers.siteId, site.id), eq(offers.status, "active"), gt(offers.expiresAt, now)));
      if (!own || own.categoryId !== target.categoryId) throw new AccessError("NOT_FOUND");
    }
    const [category] = target.categoryId == null ? [] : await tx.select({ units: materialCategories.unitKeys }).from(materialCategories).where(eq(materialCategories.id, target.categoryId));
    if (!category?.units.includes(input.unitKey)) throw new RuleError([{ field: "unitKey", code: "INVALID" }]);
    const [existing] = await tx.select({ id: listingInterests.id }).from(listingInterests).where(and(
      eq(listingInterests.fromSiteId, site.id), eq(listingInterests.targetKind, input.targetKind), eq(listingInterests.status, "pending"),
      input.targetKind === "offer" ? eq(listingInterests.offerId, input.offerId!) : eq(listingInterests.requestId, input.requestId!),
    ));
    if (existing) throw new AccessError("CONFLICT");
    const [created] = await tx.insert(listingInterests).values({ ...input, fromSiteId: site.id, toSiteId: target.siteId, senderUserId: userId }).returning({ id: listingInterests.id });
    return created;
  });
}

export async function decideInterest(viewer: Viewer, id: number, decision: "accepted" | "declined") {
  const { site } = requireVerifiedSite(viewer);
  const [updated] = await db.update(listingInterests).set({ status: decision, decidedAt: new Date(), senderReadAt: null, receiverReadAt: new Date() })
    .where(and(eq(listingInterests.id, id), eq(listingInterests.toSiteId, site.id), eq(listingInterests.status, "pending")))
    .returning({ id: listingInterests.id });
  if (updated) return updated;
  const [existing] = await db.select({ id: listingInterests.id }).from(listingInterests).where(and(eq(listingInterests.id, id), eq(listingInterests.toSiteId, site.id)));
  throw new AccessError(existing ? "CONFLICT" : "NOT_FOUND");
}

export async function listInterests(viewer: Viewer) {
  const { site } = requireSite(viewer);
  const rows = await db.select({ interest: listingInterests, offerTitle: offers.title, requestTitle: requests.title })
    .from(listingInterests).leftJoin(offers, eq(listingInterests.offerId, offers.id)).leftJoin(requests, eq(listingInterests.requestId, requests.id))
    .where(or(eq(listingInterests.fromSiteId, site.id), eq(listingInterests.toSiteId, site.id)))
    .orderBy(desc(listingInterests.createdAt), desc(listingInterests.id)).limit(100);
  const names = await siteNamesOf(rows.map(({ interest }) => interest.fromSiteId === site.id ? interest.toSiteId : interest.fromSiteId));
  return rows.map(({ interest, offerTitle, requestTitle }) => {
    const received = interest.toSiteId === site.id;
    return {
      id: interest.id,
      kind: interest.targetKind as "offer" | "request",
      listingId: interest.targetKind === "offer" ? interest.offerId! : interest.requestId!,
      title: (interest.targetKind === "offer" ? offerTitle : requestTitle) ?? "",
      relatedTitle: interest.targetKind === "offer" ? requestTitle : offerTitle,
      otherSite: names.get(received ? interest.fromSiteId : interest.toSiteId) ?? null,
      quantity: interest.quantity,
      unitKey: interest.unitKey,
      priceAmount: interest.priceAmount,
      status: interest.status as "pending" | "accepted" | "declined",
      received,
      read: received ? interest.receiverReadAt !== null : interest.status === "pending" || interest.senderReadAt !== null,
      createdAt: interest.createdAt.toISOString(),
      decidedAt: interest.decidedAt?.toISOString() ?? null,
    };
  });
}

export async function unreadInterestCount(siteId: number) {
  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(listingInterests).where(or(
    and(eq(listingInterests.toSiteId, siteId), isNull(listingInterests.receiverReadAt)),
    and(eq(listingInterests.fromSiteId, siteId), ne(listingInterests.status, "pending"), isNull(listingInterests.senderReadAt)),
  ));
  return count;
}

export async function markInterestsRead(viewer: Viewer) {
  const { site } = requireSite(viewer);
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx.update(listingInterests).set({ receiverReadAt: now }).where(and(eq(listingInterests.toSiteId, site.id), isNull(listingInterests.receiverReadAt)));
    await tx.update(listingInterests).set({ senderReadAt: now }).where(and(eq(listingInterests.fromSiteId, site.id), ne(listingInterests.status, "pending"), isNull(listingInterests.senderReadAt)));
  });
  return { ok: true };
}