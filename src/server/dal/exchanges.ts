// Data Access Layer: exchanges of agreed negotiations (L2-011, D13, X-05). An exchange exists only for an accepted
// proposal revision; closing a listing or contacting a supplier never creates one. Only the two sites see it; only
// the receiving site (the requester) records receipt and quality. Simulated records never count as verified.
import "server-only";
import { and, desc, eq, inArray, or } from "drizzle-orm";
import { AccessError, RuleError, requireCurrentRevision, requireSite, requireVerifiedSite, type Viewer } from "../access";
import { db } from "../db/client";
import { exchanges, history, negotiations, offers, proposalRevisions } from "../db/schema";
import { addDays, calendarDay } from "../domain/dates";
import { findUnit } from "../domain/catalogue";
import { MAX_DAYS_AHEAD, listingRef } from "../domain/listing";
import {
  countsAsVerifiedOutcome,
  exchangeActions,
  exchangeRef,
  MAX_PLAN_CHANGES,
  negotiationRef,
  type ExchangeAction,
  type ExchangeStatus,
  type QualityResult,
} from "../domain/negotiation";
import { withinQuantityLimit } from "../domain/units";
import type { ExchangeCompletion, ExchangePlan, ExchangeUpdate } from "../validation/negotiations";
import { getCatalogue } from "./catalogue";
import { lockAgreedNegotiation, permittedUnits, siteNamesOf, termsView, type ListingLink, type Party, type SiteName, type TermsView } from "./negotiations";

const MAX_LISTED = 200;
/** History entries shown. */
const MAX_EVENTS = 100;

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type ExchangeRow = typeof exchanges.$inferSelect;

export type ExchangeCard = {
  id: number;
  ref: string;
  status: ExchangeStatus;
  role: Party;
  negotiation: { id: number; ref: string };
  offer: ListingLink;
  otherSite: SiteName;
  /** Quantity and unit of the accepted revision – what was agreed, not what arrived. */
  agreed: { quantity: number; unitKey: string };
  plannedDate: string;
  received: { quantity: number; unitKey: string; on: string } | null;
  qualityResult: QualityResult | null;
  simulated: boolean;
  /** D13: true only for a completed, non-simulated exchange whose material was not rejected. */
  verifiedOutcome: boolean;
  updatedAt: string;
};

export type ExchangeSummary = { planned: number; completed: number; cancelled: number; verifiedCompleted: number; simulatedCompleted: number };

export type ExchangeEventView = { revision: number; by: "you" | "other"; action: string; status: string; createdAt: string };

export type ExchangeDetail = ExchangeCard & {
  revision: number;
  terms: TermsView;
  acceptedRevision: number;
  planNote: string | null;
  qualityNote: string | null;
  cancelReason: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  events: ExchangeEventView[];
  actions: ExchangeAction[];
  permittedUnits: string[];
};

const partyOf = (siteId: number) => or(eq(exchanges.offererSiteId, siteId), eq(exchanges.requesterSiteId, siteId));

function selectExchanges() {
  return db
    .select({ exchange: exchanges, revision: proposalRevisions, offerId: negotiations.offerId, offerTitle: offers.title, categoryId: offers.categoryId })
    .from(exchanges)
    .innerJoin(negotiations, eq(exchanges.negotiationId, negotiations.id))
    .innerJoin(proposalRevisions, and(eq(proposalRevisions.negotiationId, exchanges.negotiationId), eq(proposalRevisions.revision, exchanges.acceptedRevision)))
    .innerJoin(offers, eq(negotiations.offerId, offers.id));
}

type Row = Awaited<ReturnType<ReturnType<typeof selectExchanges>["where"]>>[number];

async function cards(siteId: number, rows: Row[]): Promise<ExchangeCard[]> {
  const otherOf = (exchange: ExchangeRow) => (exchange.offererSiteId === siteId ? exchange.requesterSiteId : exchange.offererSiteId);
  const names = await siteNamesOf(rows.map(({ exchange }) => otherOf(exchange)));
  return rows.map(({ exchange, revision, offerId, offerTitle }) => {
    const qualityResult = exchange.qualityResult as QualityResult | null;
    const status = exchange.status as ExchangeStatus;
    return {
      id: exchange.id,
      ref: exchangeRef(exchange.id),
      status,
      role: exchange.offererSiteId === siteId ? "offerer" : "requester",
      negotiation: { id: exchange.negotiationId, ref: negotiationRef(exchange.negotiationId) },
      offer: { id: offerId, ref: listingRef(offerId), title: offerTitle },
      otherSite: names.get(otherOf(exchange))!,
      agreed: { quantity: revision.quantity, unitKey: revision.unitKey },
      plannedDate: exchange.plannedDate,
      received:
        exchange.receivedQuantity != null && exchange.receivedUnitKey != null && exchange.receivedOn != null
          ? { quantity: exchange.receivedQuantity, unitKey: exchange.receivedUnitKey, on: exchange.receivedOn }
          : null,
      qualityResult,
      simulated: exchange.simulated,
      verifiedOutcome: countsAsVerifiedOutcome({ status, simulated: exchange.simulated, qualityResult, receivedQuantity: exchange.receivedQuantity }),
      updatedAt: exchange.updatedAt.toISOString(),
    };
  });
}

/** PG-25: the viewer's exchanges, newest change first, with counts that keep simulated and verified apart (D13). */
export async function listExchanges(viewer: Viewer): Promise<{ exchanges: ExchangeCard[]; summary: ExchangeSummary }> {
  const { site } = requireSite(viewer);
  const rows = await selectExchanges().where(partyOf(site.id)).orderBy(desc(exchanges.updatedAt), desc(exchanges.id)).limit(MAX_LISTED);
  return { exchanges: await cards(site.id, rows), summary: (await exchangeTotals(site.id)).summary };
}

/**
 * Counts and verified quantities over every exchange of the site – the list above is cut off at MAX_LISTED, a total
 * must not be. The DAL modules that call this checked the access.
 */
export async function exchangeTotals(siteId: number): Promise<{ summary: ExchangeSummary; verifiedReceived: { unitKey: string; quantity: number }[] }> {
  const rows = await db
    .select({ status: exchanges.status, simulated: exchanges.simulated, qualityResult: exchanges.qualityResult, quantity: exchanges.receivedQuantity, unitKey: exchanges.receivedUnitKey })
    .from(exchanges)
    .where(partyOf(siteId));
  const summary: ExchangeSummary = { planned: 0, completed: 0, cancelled: 0, verifiedCompleted: 0, simulatedCompleted: 0 };
  const received = new Map<string, number>();
  for (const row of rows) {
    const status = row.status as ExchangeStatus;
    summary[status] += 1;
    if (status === "completed" && row.simulated) summary.simulatedCompleted += 1;
    if (!countsAsVerifiedOutcome({ status, simulated: row.simulated, qualityResult: row.qualityResult as QualityResult | null, receivedQuantity: row.quantity })) continue;
    summary.verifiedCompleted += 1;
    if (row.unitKey != null && row.quantity != null) received.set(row.unitKey, Math.round(((received.get(row.unitKey) ?? 0) + row.quantity) * 1000) / 1000);
  }
  return { summary, verifiedReceived: [...received].map(([unitKey, quantity]) => ({ unitKey, quantity })) };
}

/** PG-26: one exchange with the accepted terms and its history. Anyone else gets "not found". */
export async function getExchange(viewer: Viewer, exchangeId: number): Promise<ExchangeDetail> {
  const { site } = requireSite(viewer);
  const [row] = await selectExchanges().where(and(eq(exchanges.id, exchangeId), partyOf(site.id)));
  if (!row) throw new AccessError("NOT_FOUND");
  const [[card], events, units] = await Promise.all([
    cards(site.id, [row]),
    db
      .select()
      .from(history)
      .where(and(eq(history.entity, "exchange"), eq(history.entityId, exchangeId)))
      .orderBy(desc(history.revision))
      .limit(MAX_EVENTS),
    permittedUnits(db, row.categoryId),
  ]);
  const { exchange } = row;
  return {
    ...card,
    revision: exchange.revision,
    terms: termsView(row.revision),
    acceptedRevision: exchange.acceptedRevision,
    planNote: exchange.planNote,
    qualityNote: exchange.qualityNote,
    cancelReason: exchange.cancelReason,
    completedAt: exchange.completedAt?.toISOString() ?? null,
    cancelledAt: exchange.cancelledAt?.toISOString() ?? null,
    events: events
      .map((event) => ({ revision: event.revision ?? 0, by: event.siteId === site.id ? ("you" as const) : ("other" as const), action: event.action, status: event.status, createdAt: event.createdAt.toISOString() })),
    actions: site.status === "verified" ? exchangeActions(card.status, card.role === "requester") : [],
    permittedUnits: units,
  };
}

/** Lookup for the negotiation page: the exchange of each agreed negotiation the viewer is part of. */
export async function exchangeIdsFor(viewer: Viewer, negotiationIds: number[]): Promise<Map<number, number>> {
  const { site } = requireSite(viewer);
  if (negotiationIds.length === 0) return new Map();
  const rows = await db.select({ id: exchanges.id, negotiationId: exchanges.negotiationId }).from(exchanges).where(and(inArray(exchanges.negotiationId, negotiationIds), partyOf(site.id)));
  return new Map(rows.map((row) => [row.negotiationId, row.id]));
}

function snapshot(exchange: ExchangeRow): Record<string, unknown> {
  const { plannedDate, planNote, receivedQuantity, receivedUnitKey, receivedOn, qualityResult, qualityNote, cancelReason } = exchange;
  return { plannedDate, planNote, receivedQuantity, receivedUnitKey, receivedOn, qualityResult, qualityNote, cancelReason };
}

async function writeEvent(tx: Tx, exchange: ExchangeRow, siteId: number, userId: string, action: string) {
  await tx.insert(history).values({ entity: "exchange", entityId: exchange.id, revision: exchange.revision, siteId, actorUserId: userId, action, status: exchange.status, snapshot: snapshot(exchange) });
}

/** A planned date is today or later, at most as far ahead as the dates of a listing. */
function requirePlannable(date: string, field: string) {
  const today = calendarDay();
  if (date < today) throw new RuleError([{ field, code: "DATE_PAST" }]);
  if (date > addDays(today, MAX_DAYS_AHEAD)) throw new RuleError([{ field, code: "DATE_TOO_FAR" }]);
}

/** Plan the exchange of an agreed negotiation (either party). An unaccepted proposal cannot be planned (NT-L2-011). */
export async function planExchange(viewer: Viewer, negotiationId: number, input: ExchangePlan): Promise<{ id: number; ref: string }> {
  const { site, userId } = requireVerifiedSite(viewer);
  requirePlannable(input.plannedDate, "plannedDate");
  return db.transaction(async (tx) => {
    const negotiation = await lockAgreedNegotiation(tx, site.id, negotiationId);
    const [existing] = await tx.select({ id: exchanges.id }).from(exchanges).where(eq(exchanges.negotiationId, negotiationId));
    if (existing) throw new AccessError("CONFLICT", { reason: "EXCHANGE_EXISTS" });
    const [row] = await tx
      .insert(exchanges)
      .values({
        negotiationId,
        acceptedRevision: negotiation.acceptedRevision!,
        offererSiteId: negotiation.offererSiteId,
        requesterSiteId: negotiation.requesterSiteId,
        plannedDate: input.plannedDate,
        planNote: input.planNote,
        simulated: negotiation.simulated,
      })
      .returning();
    await writeEvent(tx, row, site.id, userId, "planned");
    return { id: row.id, ref: exchangeRef(row.id) };
  });
}

/**
 * Every change of an exchange: the row locked, the viewer a party, the browser's revision the current one and the
 * action allowed for the viewer's role. Applied to exactly that revision, then one history entry.
 */
async function change(viewer: Viewer, exchangeId: number, expectedRevision: number, action: ExchangeAction, set: (exchange: ExchangeRow, tx: Tx) => Promise<Partial<ExchangeRow>> | Partial<ExchangeRow>) {
  const { site, userId } = requireVerifiedSite(viewer);
  return db.transaction(async (tx) => {
    const [exchange] = await tx.select().from(exchanges).where(and(eq(exchanges.id, exchangeId), partyOf(site.id))).for("update");
    if (!exchange) throw new AccessError("NOT_FOUND");
    if (exchange.status !== "planned") throw new AccessError("CONFLICT", { reason: "EXCHANGE_CLOSED" });
    requireCurrentRevision(exchange.revision, expectedRevision);
    if (!exchangeActions("planned", exchange.requesterSiteId === site.id).includes(action)) throw new AccessError("FORBIDDEN", { reason: "NOT_RECEIVER" });
    if (action === "update" && exchange.revision >= MAX_PLAN_CHANGES) throw new AccessError("RATE_LIMITED");
    const [updated] = await tx
      .update(exchanges)
      .set({ ...(await set(exchange, tx)), revision: exchange.revision + 1, updatedAt: new Date() })
      .where(and(eq(exchanges.id, exchangeId), eq(exchanges.revision, exchange.revision)))
      .returning();
    await writeEvent(tx, updated, site.id, userId, action === "update" ? "updated" : action === "complete" ? "completed" : "cancelled");
    return { id: updated.id, revision: updated.revision, status: updated.status as ExchangeStatus };
  });
}

/** Move the planned date or change the note (either party, while planned). */
export function updateExchange(viewer: Viewer, exchangeId: number, input: ExchangeUpdate) {
  requireVerifiedSite(viewer);
  requirePlannable(input.plannedDate, "plannedDate");
  return change(viewer, exchangeId, input.expectedRevision, "update", () => ({ plannedDate: input.plannedDate, planNote: input.planNote }));
}

/** The receiver records what arrived and the quality check; the exchange is then completed. */
export async function completeExchange(viewer: Viewer, exchangeId: number, input: ExchangeCompletion) {
  requireVerifiedSite(viewer);
  if (input.receivedOn > calendarDay()) throw new RuleError([{ field: "receivedOn", code: "DATE_FUTURE" }]);
  // Nothing received only goes with a rejected batch – an accepted receipt of 0 would be an empty "outcome".
  if (input.receivedQuantity <= 0 && input.qualityResult !== "rejected") throw new RuleError([{ field: "receivedQuantity", code: "POSITIVE" }]);
  const unit = findUnit(await getCatalogue(), input.receivedUnitKey);
  if (unit && !withinQuantityLimit(input.receivedQuantity, unit)) throw new RuleError([{ field: "receivedQuantity", code: "QUANTITY_TOO_LARGE" }]);
  return change(viewer, exchangeId, input.expectedRevision, "complete", async (exchange, tx) => {
    const [agreement] = await tx
      .select({ categoryId: offers.categoryId, decidedAt: negotiations.decidedAt })
      .from(negotiations)
      .innerJoin(offers, eq(negotiations.offerId, offers.id))
      .where(eq(negotiations.id, exchange.negotiationId));
    if (agreement?.decidedAt && input.receivedOn < calendarDay(agreement.decidedAt)) throw new RuleError([{ field: "receivedOn", code: "BEFORE_AGREEMENT" }]);
    if (!(await permittedUnits(tx, agreement?.categoryId ?? null)).includes(input.receivedUnitKey)) throw new RuleError([{ field: "receivedUnitKey", code: "UNIT_NOT_PERMITTED" }]);
    return {
      status: "completed",
      receivedQuantity: input.receivedQuantity,
      receivedUnitKey: input.receivedUnitKey,
      receivedOn: input.receivedOn,
      qualityResult: input.qualityResult,
      qualityNote: input.qualityNote,
      completedAt: new Date(),
    };
  });
}

/** Either party cancels a planned exchange with a reason. Cancelling records no delivery (AT-L2-011). */
export function cancelExchange(viewer: Viewer, exchangeId: number, input: { expectedRevision: number; reason: string }) {
  return change(viewer, exchangeId, input.expectedRevision, "cancel", () => ({ status: "cancelled", cancelReason: input.reason, cancelledAt: new Date() }));
}
