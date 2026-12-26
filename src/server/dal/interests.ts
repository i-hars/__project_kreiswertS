import "server-only";
import { and, desc, eq, gt, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { AccessError, RuleError, requireSite, requireVerifiedSite, type Viewer } from "../access";
import { db } from "../db/client";
import { listingInterests, offers, requests, sites } from "../db/schema";
import { effectiveOfferStatus, type OfferStatus } from "../domain/status";
import type { InterestInput } from "../validation/interests";
import { requireVerifiedParty, siteNamesOf } from "./negotiations";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const MAX_PER_DAY = 30;

export async function createInterest(viewer: Viewer, input: InterestInput) {
  const { site, userId } = requireVerifiedSite(viewer);
  return db.transaction(async (tx) => {
    await tx.select({ id: sites.id }).from(sites).where(eq(sites.id, site.id)).for("update");
    const [{ count }] = await tx.select({ count: sql<number>`count(*)::int` }).from(listingInterests)
      .where(and(eq(listingInterests.fromSiteId, site.id), gt(listingInterests.createdAt, new Date(Date.now() - 86400000))));
    if (count >= MAX_PER_DAY) throw new AccessError("RATE_LIMITED");
    const now = new Date();
    // shared lock: the listing is neither closed nor given another unit while the interest is written
    const target = input.targetKind === "offer"
      ? (await tx.select({ siteId: offers.siteId, categoryId: offers.categoryId, unitKey: offers.unitKey }).from(offers).innerJoin(sites, eq(offers.siteId, sites.id))
        .where(and(eq(offers.id, input.offerId!), eq(offers.status, "active"), gt(offers.expiresAt, now), eq(sites.verificationStatus, "verified"))).for("share", { of: offers }))[0]
      : (await tx.select({ siteId: requests.siteId, categoryId: requests.categoryId, unitKey: requests.unitKey }).from(requests).innerJoin(sites, eq(requests.siteId, sites.id))
        .where(and(eq(requests.id, input.requestId!), eq(requests.status, "active"), gt(requests.expiresAt, now), eq(sites.verificationStatus, "verified"))).for("share", { of: requests }))[0];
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

/**
 * The quantities of open and accepted interests count in the unit of their listing. Called by the update of a listing,
 * after its row was changed (and so locked): another unit is refused while such an interest exists.
 */
export async function requireInterestUnit(tx: Tx, kind: "offer" | "request", listingId: number, unitKey: string | null): Promise<void> {
  const [other] = await tx.select({ id: listingInterests.id }).from(listingInterests).where(and(
    eq(listingInterests.targetKind, kind), eq(kind === "offer" ? listingInterests.offerId : listingInterests.requestId, listingId),
    inArray(listingInterests.status, ["pending", "accepted"]), unitKey === null ? undefined : ne(listingInterests.unitKey, unitKey),
  )).limit(1);
  if (other) throw new RuleError([{ field: "unitKey", code: "UNIT_IN_USE" }]);
}

export async function decideInterest(viewer: Viewer, id: number, decision: "accepted" | "declined") {
  const { site } = requireVerifiedSite(viewer);
  return db.transaction(async (tx) => {
    const [interest] = await tx.select().from(listingInterests).where(and(
      eq(listingInterests.id, id),
      or(eq(listingInterests.fromSiteId, site.id), eq(listingInterests.toSiteId, site.id)),
    )).for("update");
    if (!interest) throw new AccessError("NOT_FOUND");
    if (interest.status !== "pending") throw new AccessError("CONFLICT");

    if (interest.proposedQuantity != null) {
      if (interest.proposedBySiteId === site.id) throw new AccessError("CONFLICT");
    } else if (interest.toSiteId !== site.id) {
      throw new AccessError("NOT_FOUND");
    }

    if (decision === "accepted") {
      const acceptedQuantity = interest.proposedQuantity != null ? Number(interest.proposedQuantity) : Number(interest.quantity);
      const listing = interest.targetKind === "offer"
        ? (await tx.select({ quantity: offers.quantity, status: offers.status, expiresAt: offers.expiresAt }).from(offers).where(eq(offers.id, interest.offerId!)).for("update"))[0]
        : (await tx.select({ quantity: requests.quantity, status: requests.status, expiresAt: requests.expiresAt }).from(requests).where(eq(requests.id, interest.requestId!)).for("update"))[0];
      if (!listing || effectiveOfferStatus(listing.status as OfferStatus, listing.expiresAt) !== "active") throw new AccessError("CONFLICT", { reason: interest.targetKind === "offer" ? "UNAVAILABLE" : "REQUEST_UNAVAILABLE" });
      await requireVerifiedParty(tx, interest.fromSiteId);
      const [{ taken }] = await tx.select({ taken: sql<string>`coalesce(sum(${listingInterests.quantity}), 0)` }).from(listingInterests).where(and(
        eq(listingInterests.status, "accepted"), eq(listingInterests.targetKind, interest.targetKind),
        interest.targetKind === "offer" ? eq(listingInterests.offerId, interest.offerId!) : eq(listingInterests.requestId, interest.requestId!),
      ));
      if (listing.quantity != null && Number(taken) + acceptedQuantity > Number(listing.quantity) + 1e-9) throw new AccessError("CONFLICT", { reason: "EXCEEDS_REMAINING" });
    }

    const now = new Date();
    await tx.update(listingInterests).set({
      status: decision,
      quantity: decision === "accepted" && interest.proposedQuantity != null ? interest.proposedQuantity : interest.quantity,
      decidedAt: now,
      senderReadAt: null,
      receiverReadAt: now,
      proposedQuantity: null,
      proposedBySiteId: null,
      heldAt: null,
      heldBySiteId: null,
    }).where(eq(listingInterests.id, id));
    return { id };
  });
}

export async function counterInterest(viewer: Viewer, id: number, quantity: number) {
  const { site } = requireVerifiedSite(viewer);
  return db.transaction(async (tx) => {
    const [interest] = await tx.select().from(listingInterests).where(and(
      eq(listingInterests.id, id),
      or(eq(listingInterests.fromSiteId, site.id), eq(listingInterests.toSiteId, site.id)),
    )).for("update");
    if (!interest || !["pending", "accepted"].includes(interest.status)) throw interest ? new AccessError("CONFLICT") : new AccessError("NOT_FOUND");

    const listing = interest.targetKind === "offer"
      ? (await tx.select({ quantity: offers.quantity, status: offers.status, expiresAt: offers.expiresAt }).from(offers).where(eq(offers.id, interest.offerId!)).for("update"))[0]
      : (await tx.select({ quantity: requests.quantity, status: requests.status, expiresAt: requests.expiresAt }).from(requests).where(eq(requests.id, interest.requestId!)).for("update"))[0];
    if (!listing || effectiveOfferStatus(listing.status as OfferStatus, listing.expiresAt) !== "active") throw new AccessError("CONFLICT", { reason: interest.targetKind === "offer" ? "UNAVAILABLE" : "REQUEST_UNAVAILABLE" });
    if (listing.quantity != null && quantity > Number(listing.quantity) + 1e-9) throw new AccessError("CONFLICT", { reason: "EXCEEDS_REMAINING" });

    const now = new Date();
    await tx.update(listingInterests).set({
      status: "pending",
      proposedQuantity: quantity,
      proposedBySiteId: site.id,
      decidedAt: null,
      senderReadAt: null,
      receiverReadAt: null,
    }).where(eq(listingInterests.id, id));
    return { id, quantity };
  });
}

export async function moveInterestToManagement(viewer: Viewer, id: number) {
  const { site } = requireVerifiedSite(viewer);
  return db.transaction(async (tx) => {
    const [interest] = await tx.select().from(listingInterests).where(and(
      eq(listingInterests.id, id),
      or(eq(listingInterests.fromSiteId, site.id), eq(listingInterests.toSiteId, site.id)),
    )).for("update");
    if (!interest) throw new AccessError("NOT_FOUND");
    if (interest.status !== "accepted") throw new AccessError("CONFLICT");

    const now = new Date();
    await tx.update(listingInterests).set({
      status: "pending",
      proposedQuantity: null,
      proposedBySiteId: null,
      decidedAt: null,
      heldAt: now,
      heldBySiteId: site.id,
      removedAt: null,
      senderReadAt: null,
      receiverReadAt: null,
    }).where(eq(listingInterests.id, id));
    return { id, moved: true };
  });
}

export async function holdInterest(viewer: Viewer, id: number, held: boolean) {
  const { site } = requireVerifiedSite(viewer);
  return db.transaction(async (tx) => {
    const [interest] = await tx.select().from(listingInterests).where(and(
      eq(listingInterests.id, id),
      or(eq(listingInterests.fromSiteId, site.id), eq(listingInterests.toSiteId, site.id)),
    )).for("update");
    if (!interest || interest.status !== "pending") throw interest ? new AccessError("CONFLICT") : new AccessError("NOT_FOUND");
    await tx.update(listingInterests).set({
      heldAt: held ? new Date() : null,
      heldBySiteId: held ? site.id : null,
      senderReadAt: null,
      receiverReadAt: null,
    }).where(eq(listingInterests.id, id));
    return { id, held };
  });
}

export async function removeInterest(viewer: Viewer, id: number) {
  const { site } = requireVerifiedSite(viewer);
  return db.transaction(async (tx) => {
    const [interest] = await tx.select().from(listingInterests).where(and(
      eq(listingInterests.id, id),
      or(eq(listingInterests.fromSiteId, site.id), eq(listingInterests.toSiteId, site.id)),
    )).for("update");
    if (!interest) throw new AccessError("NOT_FOUND");
    if (interest.status !== "accepted") throw new AccessError("CONFLICT");
    const now = new Date();
    await tx.update(listingInterests).set({
      status: "declined",
      decidedAt: now,
      removedAt: now,
      senderReadAt: null,
      receiverReadAt: null,
    }).where(eq(listingInterests.id, id));
    return { id, removed: true };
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
    .where(and(inArray(listingInterests.status, ["pending", "accepted"]), or(eq(listingInterests.fromSiteId, site.id), eq(listingInterests.toSiteId, site.id))))
    .orderBy(desc(listingInterests.decidedAt), desc(listingInterests.id));
  const names = await siteNamesOf(rows.map(({ interest }) => interest.fromSiteId === site.id ? interest.toSiteId : interest.fromSiteId));
  const listings = new Map<string, { kind: "offer" | "request"; listingId: number; title: string; total: number; unitKey: string; parts: { id: number; site: string | null; quantity: number; priceAmount: number | null }[] }>();
  const incoming: { id: number; title: string; site: string | null; quantity: number; unitKey: string; priceAmount: number | null }[] = [];
  const outgoing: { id: number; title: string; site: string | null; quantity: number; unitKey: string; priceAmount: number | null }[] = [];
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
      if (interest.status === "accepted") entry.parts.push({ id: interest.id, site: other, quantity, priceAmount: interest.priceAmount == null ? null : Number(interest.priceAmount) });
      listings.set(key, entry);
    }
    // the site that receives the material: the sender of an offer interest, the owner of a request
    const receivesHere = kind === "offer" ? interest.fromSiteId === site.id : interest.toSiteId === site.id;
    const item = { id: interest.id, title: listing?.title ?? "", site: other, quantity, unitKey: interest.unitKey, priceAmount: interest.priceAmount == null ? null : Number(interest.priceAmount) };
    if (interest.status === "accepted") (receivesHere ? incoming : outgoing).push(item);
  }
  return {
    listings: [...listings.values()].map((entry) => ({ ...entry, left: Math.max(0, entry.total - entry.parts.reduce((sum, part) => sum + part.quantity, 0)) })),
    incoming,
    outgoing,
  };
}

export async function listInterests(viewer: Viewer) {
  const { site } = requireSite(viewer);
  const rows = await db.select({
    interest: listingInterests,
    offerTitle: offers.title,
    offerQuantity: offers.quantity,
    offerUnitKey: offers.unitKey,
    requestTitle: requests.title,
    requestQuantity: requests.quantity,
    requestUnitKey: requests.unitKey,
  })
    .from(listingInterests).leftJoin(offers, eq(listingInterests.offerId, offers.id)).leftJoin(requests, eq(listingInterests.requestId, requests.id))
    .where(or(eq(listingInterests.fromSiteId, site.id), eq(listingInterests.toSiteId, site.id)))
    .orderBy(desc(listingInterests.createdAt), desc(listingInterests.id)).limit(100);
  const names = await siteNamesOf(rows.map(({ interest }) => interest.fromSiteId === site.id ? interest.toSiteId : interest.fromSiteId));
  return rows.map(({ interest, offerTitle, offerQuantity, offerUnitKey, requestTitle, requestQuantity, requestUnitKey }) => {
    const received = interest.toSiteId === site.id;
    const listingQuantity = interest.targetKind === "offer" ? offerQuantity : requestQuantity;
    const listingUnitKey = interest.targetKind === "offer" ? offerUnitKey : requestUnitKey;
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
      proposedQuantity: interest.proposedQuantity == null ? null : Number(interest.proposedQuantity),
      proposedBySiteId: interest.proposedBySiteId,
      held: interest.heldAt !== null,
      heldBySiteId: interest.heldBySiteId,
      removed: interest.removedAt !== null,
      listingQuantity: listingQuantity == null ? null : Number(listingQuantity),
      listingUnitKey: listingUnitKey ?? interest.unitKey,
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