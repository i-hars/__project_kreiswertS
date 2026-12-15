// Data Access Layer: the own account as a whole – export of everything stored about it and closing it (GDPR
// articles 15, 17 and 20). The administrator account is managed on the server (scripts/create-admin.mjs).
import "server-only";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { AccessError, requireAccount, type Member, type Viewer } from "../access";
import { db } from "../db/client";
import { auth_sessions, auth_users, auth_verifications } from "../db/auth-schema";
import {
  assessments, companies, contracts, enquiries, exchanges, history, negotiations, notifications, offerPhotos, offers,
  payments, proposalRevisions, requestResponses, requests, savedSearches, sites,
} from "../db/schema";

function requireMember(viewer: Viewer): Member {
  const account = requireAccount(viewer);
  if (account.role !== "member") throw new AccessError("FORBIDDEN");
  return account;
}

/** Every stored row of the own account and site. Other sites appear by their id only, as in the rows themselves. */
export async function exportMyData(viewer: Viewer): Promise<Record<string, unknown>> {
  const { userId, site } = requireMember(viewer);
  const [[account], sessions] = await Promise.all([
    db.select().from(auth_users).where(eq(auth_users.id, userId)),
    db
      .select({ createdAt: auth_sessions.createdAt, expiresAt: auth_sessions.expiresAt, ipAddress: auth_sessions.ipAddress, userAgent: auth_sessions.userAgent })
      .from(auth_sessions)
      .where(eq(auth_sessions.userId, userId)),
  ]);
  const base = { exportedAt: new Date().toISOString(), account, sessions };
  if (!site) return base;

  const ownOffers = db.select({ id: offers.id }).from(offers).where(eq(offers.siteId, site.id));
  const ownNegotiations = db
    .select({ id: negotiations.id })
    .from(negotiations)
    .where(or(eq(negotiations.offererSiteId, site.id), eq(negotiations.requesterSiteId, site.id)));
  const [own] = await db.select({ site: sites, company: companies }).from(sites).innerJoin(companies, eq(sites.companyId, companies.id)).where(eq(sites.id, site.id));
  return {
    ...base,
    company: own?.company,
    site: own?.site,
    offers: await db.select().from(offers).where(eq(offers.siteId, site.id)),
    offerPhotos: (await db.select().from(offerPhotos).where(inArray(offerPhotos.offerId, ownOffers))).map((photo) => ({ ...photo, data: Buffer.from(photo.data).toString("base64") })),
    requests: await db.select().from(requests).where(eq(requests.siteId, site.id)),
    enquiries: await db.select().from(enquiries).where(or(eq(enquiries.fromSiteId, site.id), eq(enquiries.toSiteId, site.id))),
    responses: await db.select().from(requestResponses).where(or(eq(requestResponses.fromSiteId, site.id), eq(requestResponses.toSiteId, site.id))),
    negotiations: await db.select().from(negotiations).where(inArray(negotiations.id, ownNegotiations)),
    proposals: await db.select().from(proposalRevisions).where(inArray(proposalRevisions.negotiationId, ownNegotiations)),
    exchanges: await db.select().from(exchanges).where(or(eq(exchanges.offererSiteId, site.id), eq(exchanges.requesterSiteId, site.id))),
    contracts: await db.select().from(contracts).where(or(eq(contracts.offererSiteId, site.id), eq(contracts.requesterSiteId, site.id))),
    payments: await db.select().from(payments).where(or(eq(payments.payerSiteId, site.id), eq(payments.payeeSiteId, site.id))),
    assessments: await db.select().from(assessments).where(eq(assessments.siteId, site.id)),
    savedSearches: await db.select().from(savedSearches).where(eq(savedSearches.siteId, site.id)),
    notifications: await db.select().from(notifications).where(eq(notifications.siteId, site.id)),
    history: await db.select().from(history).where(eq(history.actorUserId, userId)),
  };
}

/** Contact data of a closed site. `.invalid` can never be a real address (RFC 2606). */
const CLOSED_CONTACT = { contactName: "–", contactEmail: "closed@account.invalid", contactPhone: null, description: null, contactVisible: false, publicListed: false } as const;

/**
 * Close the own account. The route checks the password first.
 *
 * - Running business stops it (OPEN_BUSINESS): a planned exchange, or an own payment that is neither captured nor ended.
 * - Without any negotiation, everything goes: listings, messages, site, and the company when this was its only site.
 * - With negotiations the other site keeps its records: terms, contracts, payments, company name and address stay;
 *   contact data, photos, drafts and searches go, open listings and negotiations end, the site leaves directory and map.
 * - The login is deleted in both cases, and with it every session.
 */
export async function closeMyAccount(viewer: Viewer): Promise<{ closed: true; recordsKept: boolean }> {
  const { userId, site } = requireMember(viewer);
  return db.transaction(async (tx) => {
    const endLogin = async () => {
      await tx.delete(auth_verifications).where(eq(auth_verifications.value, userId));
      await tx.delete(auth_users).where(eq(auth_users.id, userId));
    };
    if (!site) {
      await endLogin();
      return { closed: true as const, recordsKept: false };
    }

    const [row] = await tx.select().from(sites).where(eq(sites.id, site.id)).for("update");
    if (!row) throw new AccessError("NOT_FOUND");
    const deals = await tx
      .select({ id: negotiations.id })
      .from(negotiations)
      .where(or(eq(negotiations.offererSiteId, site.id), eq(negotiations.requesterSiteId, site.id)))
      .for("update");
    const planned = await tx
      .select({ id: exchanges.id })
      .from(exchanges)
      .where(and(eq(exchanges.status, "planned"), or(eq(exchanges.offererSiteId, site.id), eq(exchanges.requesterSiteId, site.id))))
      .limit(1);
    const unpaid = await tx
      .select({ id: payments.id })
      .from(payments)
      .where(and(eq(payments.payerSiteId, site.id), inArray(payments.status, ["pending", "authorised"])))
      .limit(1);
    if (planned.length > 0 || unpaid.length > 0) throw new AccessError("CONFLICT", { reason: "OPEN_BUSINESS" });

    const now = new Date();
    if (deals.length === 0) {
      const historyOf = async (entity: "offer" | "request", rows: { id: number }[]) => {
        if (rows.length) await tx.delete(history).where(and(eq(history.entity, entity), inArray(history.entityId, rows.map((item) => item.id))));
      };
      await tx.delete(enquiries).where(or(eq(enquiries.fromSiteId, site.id), eq(enquiries.toSiteId, site.id)));
      await tx.delete(requestResponses).where(or(eq(requestResponses.fromSiteId, site.id), eq(requestResponses.toSiteId, site.id)));
      await historyOf("offer", await tx.delete(offers).where(eq(offers.siteId, site.id)).returning({ id: offers.id }));
      await historyOf("request", await tx.delete(requests).where(eq(requests.siteId, site.id)).returning({ id: requests.id }));
      await tx.delete(history).where(and(eq(history.entity, "site"), eq(history.entityId, site.id)));
      await tx.update(sites).set({ duplicateOfSiteId: null }).where(eq(sites.duplicateOfSiteId, site.id));
      await tx.delete(sites).where(eq(sites.id, site.id));
      await tx.delete(companies).where(and(eq(companies.id, row.companyId), sql`not exists (select 1 from ${sites} where ${sites.companyId} = ${companies.id})`));
      await endLogin();
      return { closed: true as const, recordsKept: false };
    }

    await tx
      .update(negotiations)
      .set({ status: "withdrawn", decidedAt: now, decidedBySiteId: site.id, decidedByUserId: userId, updatedAt: now })
      .where(and(eq(negotiations.status, "open"), inArray(negotiations.id, deals.map((deal) => deal.id))));
    const ownOffers = (await tx.select({ id: offers.id }).from(offers).where(eq(offers.siteId, site.id))).map((offer) => offer.id);
    if (ownOffers.length) await tx.delete(offerPhotos).where(inArray(offerPhotos.offerId, ownOffers));
    for (const [table, entity] of [[offers, "offer"], [requests, "request"]] as const) {
      const drafts = await tx.delete(table).where(and(eq(table.siteId, site.id), eq(table.status, "draft"))).returning({ id: table.id });
      if (drafts.length) await tx.delete(history).where(and(eq(history.entity, entity), inArray(history.entityId, drafts.map((draft) => draft.id))));
    }
    await tx.update(offers).set({ status: "closed", closedAt: now, updatedAt: now, revision: sql`${offers.revision} + 1` }).where(and(eq(offers.siteId, site.id), eq(offers.status, "active")));
    await tx
      .update(requests)
      .set({ status: "closed", closedAt: now, closureReason: "withdrawn", updatedAt: now, revision: sql`${requests.revision} + 1` })
      .where(and(eq(requests.siteId, site.id), eq(requests.status, "active")));
    await tx.delete(savedSearches).where(eq(savedSearches.siteId, site.id));
    await tx.delete(notifications).where(eq(notifications.siteId, site.id));
    await tx
      .update(sites)
      .set({ ...CLOSED_CONTACT, capabilities: [], verificationStatus: "declined", verificationNote: "Account closed by its owner.", updatedAt: now })
      .where(eq(sites.id, site.id));
    await tx.insert(history).values({ entity: "site", entityId: site.id, siteId: site.id, actorUserId: userId, action: "account_closed", fromStatus: row.verificationStatus, status: "declined" });
    await endLogin();
    return { closed: true as const, recordsKept: true };
  });
}
