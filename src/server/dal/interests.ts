import "server-only";
import { and, desc, eq, gt, isNull, ne, or, sql } from "drizzle-orm";
import { AccessError, RuleError, requireSite, requireVerifiedSite, type Viewer } from "../access";
import { db } from "../db/client";
import { listingInterests, offers, requests, sites } from "../db/schema";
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
      ? (await tx.select({ siteId: offers.siteId, categoryId: offers.categoryId, unitKey: offers.unitKey }).from(offers).innerJoin(sites, eq(offers.siteId, sites.id))
        .where(and(eq(offers.id, input.offerId!), eq(offers.status, "active"), gt(offers.expiresAt, now), eq(sites.verificationStatus, "verified"))))[0]
      : (await tx.select({ siteId: requests.siteId, categoryId: requests.categoryId, unitKey: requests.unitKey }).from(requests).innerJoin(sites, eq(requests.siteId, sites.id))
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
    // the unit is always the one of the listing the interest is about
    if (!target.unitKey || input.unitKey !== target.unitKey) throw new RuleError([{ field: "unitKey", code: "INVALID" }]);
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
  return db.transaction(async (tx) => {
    const [interest] = await tx.select().from(listingInterests).where(and(eq(listingInterests.id, id), eq(listingInterests.toSiteId, site.id))).for("update");
    if (!interest) throw new AccessError("NOT_FOUND");
    if (interest.status !== "pending") throw new AccessError("CONFLICT");
    if (decision === "accepted") {
      // lock the listing so two accepts at the same time cannot give away more than its quantity
      const listing = interest.targetKind === "offer"
        ? (await tx.select({ quantity: offers.quantity }).from(offers).where(eq(offers.id, interest.offerId!)).for("update"))[0]
        : (await tx.select({ quantity: requests.quantity }).from(requests).where(eq(requests.id, interest.requestId!)).for("update"))[0];
      const [{ taken }] = await tx.select({ taken: sql<string>`coalesce(sum(${listingInterests.quantity}), 0)` }).from(listingInterests).where(and(
        eq(listingInterests.status, "accepted"), eq(listingInterests.targetKind, interest.targetKind),
        interest.targetKind === "offer" ? eq(listingInterests.offerId, interest.offerId!) : eq(listingInterests.requestId, interest.requestId!),
      ));
      if (listing?.quantity != null && Number(taken) + Number(interest.quantity) > Number(listing.quantity) + 1e-9) throw new AccessError("CONFLICT", { reason: "EXCEEDS_REMAINING" });
    }
    const now = new Date();
    await tx.update(listingInterests).set({ status: decision, decidedAt: now, senderReadAt: null, receiverReadAt: now }).where(eq(listingInterests.id, id));
    return { id };
  });
}

/**
 * Dashboard view of the accepted interests: for each own listing how its quantity is shared out (and what is left), and
 * what other sites provide to this site or take from it.
 */
export async function listAllocations(viewer: Viewer) {
  const { site } = requireSite(viewer);
  const rows = await db.select({ interest: listingInterests, offer: { title: offers.title, quantity: offers.quantity, unitKey: offers.unitKey }, request: { title: requests.title, quantity: requests.quantity, unitKey: requests.unitKey } })
    .from(listingInterests).leftJoin(offers, eq(listingInterests.offerId, offers.id)).leftJoin(requests, eq(listingInterests.requestId, requests.id))
    .where(and(eq(listingInterests.status, "accepted"), or(eq(listingInterests.fromSiteId, site.id), eq(listingInterests.toSiteId, site.id))))
    .orderBy(desc(listingInterests.decidedAt), desc(listingInterests.id));
  const names = await siteNamesOf(rows.map(({ interest }) => interest.fromSiteId === site.id ? interest.toSiteId : interest.fromSiteId));
  const listings = new Map<string, { kind: "offer" | "request"; listingId: number; title: string; total: number; unitKey: string; parts: { site: string | null; quantity: number }[] }>();
  const incoming: { id: number; title: string; site: string | null; quantity: number; unitKey: string }[] = [];
  const outgoing: { id: number; title: string; site: string | null; quantity: number; unitKey: string }[] = [];
  for (const { interest, offer, request } of rows) {
    const kind = interest.targetKind as "offer" | "request";
    const listing = kind === "offer" ? offer : request;
    const quantity = Number(interest.quantity);
    const otherSite = names.get(interest.fromSiteId === site.id ? interest.toSiteId : interest.fromSiteId);
    const other = otherSite ? `${otherSite.companyName} – ${otherSite.name}` : null;
    if (interest.toSiteId === site.id) {
      const listingId = kind === "offer" ? interest.offerId! : interest.requestId!;
      const key = `${kind}:${listingId}`;
      const entry = listings.get(key) ?? { kind, listingId, title: listing?.title ?? "", total: Number(listing?.quantity ?? 0), unitKey: interest.unitKey, parts: [] };
      entry.parts.push({ site: other, quantity });
      listings.set(key, entry);
    }
    // the site that receives the material: the sender of an offer interest, the owner of a request
    const receivesHere = kind === "offer" ? interest.fromSiteId === site.id : interest.toSiteId === site.id;
    const item = { id: interest.id, title: listing?.title ?? "", site: other, quantity, unitKey: interest.unitKey };
    (receivesHere ? incoming : outgoing).push(item);
  }
  return {
    listings: [...listings.values()].map((entry) => ({ ...entry, left: Math.max(0, entry.total - entry.parts.reduce((sum, part) => sum + part.quantity, 0)) })),
    incoming,
    outgoing,
  };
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