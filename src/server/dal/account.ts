// Data Access Layer: the own account as a whole – export of everything stored about it and closing it (GDPR
// articles 15, 17 and 20). The administrator account is managed on the server (scripts/create-admin.mjs).
import "server-only";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { AccessError, requireAccount, type Member, type Viewer } from "../access";
import { db } from "../db/client";
import { auth_sessions, auth_users, auth_verifications } from "../db/auth-schema";
import {
  assessments, chainConsents, companies, contracts, enquiries, exchanges, history, negotiations, notifications, offerPhotos,
  offers, paymentEvents, payments, proposalRevisions, requestResponses, requests, savedSearches, sites,
} from "../db/schema";
import { getCatalogue } from "./catalogue";
import { hasBindingContract } from "./contracts";

function requireMember(viewer: Viewer): Member {
  const account = requireAccount(viewer);
  if (account.role !== "member") throw new AccessError("FORBIDDEN");
  return account;
}

/**
 * Columns the export leaves out: internal account ids (also those of people at other sites) and what only the
 * administrator or the server works with (suspected duplicate, review, request version a response referred to).
 */
const INTERNAL = new Set(["duplicateOfSiteId", "verifiedBy", "requestRevision"]);
const readable = (rows: Record<string, unknown>[]) =>
  rows.map((row) => Object.fromEntries(Object.entries(row).filter(([column]) => !column.endsWith("UserId") && !INTERNAL.has(column))));

/**
 * Everything stored about the own account and site. Other sites appear by their id only. Photos are links, the history
 * comes without the earlier versions of a listing – both would make the file many times larger.
 */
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
  const ownPayments = db.select({ id: payments.id }).from(payments).where(or(eq(payments.payerSiteId, site.id), eq(payments.payeeSiteId, site.id)));
  const [own] = await db.select({ site: sites, company: companies }).from(sites).innerJoin(companies, eq(sites.companyId, companies.id)).where(eq(sites.id, site.id));
  const photos = await db
    .select({ offerId: offerPhotos.offerId, mimeType: offerPhotos.mimeType, storedAt: offerPhotos.storedAt })
    .from(offerPhotos)
    .where(inArray(offerPhotos.offerId, ownOffers));
  return {
    ...base,
    company: own?.company,
    site: own && readable([own.site])[0],
    offers: await db.select().from(offers).where(eq(offers.siteId, site.id)),
    offerPhotos: photos.map((photo) => ({ ...photo, url: `/api/offers/${photo.offerId}/photo` })),
    requests: await db.select().from(requests).where(eq(requests.siteId, site.id)),
    enquiries: readable(await db.select().from(enquiries).where(or(eq(enquiries.fromSiteId, site.id), eq(enquiries.toSiteId, site.id)))),
    responses: readable(await db.select().from(requestResponses).where(or(eq(requestResponses.fromSiteId, site.id), eq(requestResponses.toSiteId, site.id)))),
    negotiations: readable(await db.select().from(negotiations).where(inArray(negotiations.id, ownNegotiations))),
    proposals: readable(await db.select().from(proposalRevisions).where(inArray(proposalRevisions.negotiationId, ownNegotiations))),
    exchanges: await db.select().from(exchanges).where(or(eq(exchanges.offererSiteId, site.id), eq(exchanges.requesterSiteId, site.id))),
    contracts: readable(await db.select().from(contracts).where(or(eq(contracts.offererSiteId, site.id), eq(contracts.requesterSiteId, site.id)))),
    payments: readable(await db.select().from(payments).where(inArray(payments.id, ownPayments))),
    paymentEvents: readable(await db.select().from(paymentEvents).where(inArray(paymentEvents.paymentId, ownPayments))),
    assessments: await db.select().from(assessments).where(eq(assessments.siteId, site.id)),
    chainConsents: readable(await db.select().from(chainConsents).where(eq(chainConsents.siteId, site.id))),
    savedSearches: await db.select().from(savedSearches).where(eq(savedSearches.siteId, site.id)),
    notifications: await db.select().from(notifications).where(eq(notifications.siteId, site.id)),
    history: await db
      .select({ entity: history.entity, entityId: history.entityId, revision: history.revision, action: history.action, status: history.status, createdAt: history.createdAt })
      .from(history)
      .where(eq(history.actorUserId, userId)),
  };
}

/** Contact data of a closed site. `.invalid` can never be a real address (RFC 2606). */
const CLOSED_CONTACT = { contactName: "–", contactEmail: "closed@account.invalid", contactPhone: null, description: null, contactVisible: false, publicListed: false } as const;

/**
 * Close the own account. The route checks the password first.
 *
 * - Running business stops it (OPEN_BUSINESS): a signed contract the site still has to fulfil, a planned exchange, or an
 *   own payment that is neither captured nor ended.
 * - Listings nobody negotiated about are deleted, and with them their messages, photos and history.
 * - Without any negotiation the site goes too, and the company when this was its only site.
 * - With negotiations the other site keeps its records: the negotiated listings, messages about them, terms, contracts,
 *   payments, name and address of the site. Contact data, photos, searches and calculations go, open listings and
 *   negotiations end, the site leaves directory and map.
 * - The login is deleted in every case, and with it every session.
 */
export async function closeMyAccount(viewer: Viewer): Promise<{ closed: true; recordsKept: boolean }> {
  const { userId, site } = requireMember(viewer);
  const catalogue = await getCatalogue();
  return db.transaction(async (tx) => {
    const endLogin = async (recordsKept: boolean) => {
      await tx.delete(auth_verifications).where(eq(auth_verifications.value, userId));
      await tx.delete(auth_users).where(eq(auth_users.id, userId));
      return { closed: true as const, recordsKept };
    };
    if (!site) return endLogin(false);

    const [row] = await tx.select().from(sites).where(eq(sites.id, site.id)).for("update");
    if (!row) throw new AccessError("NOT_FOUND");
    // locks in the order the negotiations module takes them: negotiation, then listings
    const dealsOfSite = or(eq(negotiations.offererSiteId, site.id), eq(negotiations.requesterSiteId, site.id));
    await tx.select({ id: negotiations.id }).from(negotiations).where(dealsOfSite).for("update");
    await tx.select({ id: offers.id }).from(offers).where(eq(offers.siteId, site.id)).for("update");
    await tx.select({ id: requests.id }).from(requests).where(eq(requests.siteId, site.id)).for("update");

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
    if (planned.length > 0 || unpaid.length > 0 || (await hasBindingContract(tx, site.id, catalogue))) throw new AccessError("CONFLICT", { reason: "OPEN_BUSINESS" });

    // messages about a listing of either site that the two never negotiated about
    await tx
      .delete(enquiries)
      .where(
        and(
          or(eq(enquiries.fromSiteId, site.id), eq(enquiries.toSiteId, site.id)),
          sql`not exists (select 1 from ${negotiations} where ${negotiations.offerId} = ${enquiries.offerId} and ${negotiations.requesterSiteId} in (${enquiries.fromSiteId}, ${enquiries.toSiteId}))`,
        ),
      );
    await tx
      .delete(requestResponses)
      .where(
        and(
          or(eq(requestResponses.fromSiteId, site.id), eq(requestResponses.toSiteId, site.id)),
          sql`not exists (select 1 from ${negotiations} where ${negotiations.requestId} = ${requestResponses.requestId} and ${negotiations.offererSiteId} in (${requestResponses.fromSiteId}, ${requestResponses.toSiteId}))`,
        ),
      );
    // also takes the site's consents to the chain view with it
    await tx.delete(assessments).where(eq(assessments.siteId, site.id));
    for (const [table, entity, dealColumn] of [[offers, "offer", negotiations.offerId], [requests, "request", negotiations.requestId]] as const) {
      const unused = await tx
        .delete(table)
        .where(and(eq(table.siteId, site.id), sql`not exists (select 1 from ${negotiations} where ${dealColumn} = ${table.id})`))
        .returning({ id: table.id });
      if (unused.length) await tx.delete(history).where(and(eq(history.entity, entity), inArray(history.entityId, unused.map((item) => item.id))));
    }

    const now = new Date();
    const deals = await tx.select({ id: negotiations.id }).from(negotiations).where(dealsOfSite);
    if (deals.length === 0) {
      await tx.delete(history).where(and(eq(history.entity, "site"), eq(history.entityId, site.id)));
      await tx.update(sites).set({ duplicateOfSiteId: null }).where(eq(sites.duplicateOfSiteId, site.id));
      await tx.delete(sites).where(eq(sites.id, site.id));
      await tx.delete(companies).where(and(eq(companies.id, row.companyId), sql`not exists (select 1 from ${sites} where ${sites.companyId} = ${companies.id})`));
      return endLogin(false);
    }

    await tx
      .update(negotiations)
      .set({ status: "withdrawn", decidedAt: now, decidedBySiteId: site.id, decidedByUserId: userId, updatedAt: now })
      .where(and(eq(negotiations.status, "open"), inArray(negotiations.id, deals.map((deal) => deal.id))));
    const ownOffers = tx.select({ id: offers.id }).from(offers).where(eq(offers.siteId, site.id));
    await tx.delete(offerPhotos).where(inArray(offerPhotos.offerId, ownOffers));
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
    return endLogin(true);
  });
}
