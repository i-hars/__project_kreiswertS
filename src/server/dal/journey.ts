// Guided course of a trade (domain/journey.ts) for the "next step" card: reads the negotiation, its live contract,
// the exchange and the payment the viewer may see, and hands them to the pure rule. Read only – every action still
// goes through its own endpoint with its own checks.
import "server-only";
import { and, eq, ne, or } from "drizzle-orm";
import { requireSite, type Viewer } from "../access";
import { db } from "../db/client";
import { contracts } from "../db/schema";
import type { ContractStatus } from "../domain/contract";
import { tradeJourney, type Journey, type JourneyInput } from "../domain/journey";
import { getNegotiation, type SiteName } from "./negotiations";
import { getExchangePayment } from "./payments";

export type TradeJourney = Journey & {
  negotiationId: number;
  contractId: number | null;
  exchangeId: number | null;
  role: "offerer" | "requester";
  otherSite: SiteName;
  simulated: boolean;
};

/** Throws NOT_FOUND like getNegotiation when the viewer is no party of the negotiation. */
export async function getTradeJourney(viewer: Viewer, negotiationId: number): Promise<TradeJourney> {
  const { site } = requireSite(viewer);
  const negotiation = await getNegotiation(viewer, negotiationId);
  const [contract] = await db
    .select({ id: contracts.id, status: contracts.status, offererSignedAt: contracts.offererSignedAt, requesterSignedAt: contracts.requesterSignedAt })
    .from(contracts)
    .where(and(eq(contracts.negotiationId, negotiation.id), ne(contracts.status, "voided"), or(eq(contracts.offererSiteId, site.id), eq(contracts.requesterSiteId, site.id))));
  const payment = negotiation.exchange ? await getExchangePayment(viewer, negotiation.exchange.id) : null;

  const signedBy = (role: "offerer" | "requester") => (role === "offerer" ? contract?.offererSignedAt : contract?.requesterSignedAt) != null;
  const other = negotiation.role === "offerer" ? "requester" : "offerer";
  const due = payment?.due ?? null;
  const live = payment?.current && !["failed", "cancelled"].includes(payment.current.status) ? payment.current.status : null;
  const input: JourneyInput = {
    role: negotiation.role,
    negotiation: { status: negotiation.status, awaiting: negotiation.awaiting },
    contract: contract ? { status: contract.status as ContractStatus, youSigned: signedBy(negotiation.role), otherSigned: signedBy(other) } : null,
    exchange: negotiation.exchange
      ? { status: negotiation.exchange.status, receipt: negotiation.exchange.status !== "completed" ? "none" : payment?.exchange.delivered ? "accepted" : "rejected" }
      : null,
    payer: due == null ? null : due.amountCents == null ? "unknown" : due.amountCents === 0 || !due.payer ? "none" : due.payer,
    payment: live,
  };
  return {
    ...tradeJourney(input),
    negotiationId: negotiation.id,
    contractId: contract?.id ?? null,
    exchangeId: negotiation.exchange?.id ?? null,
    role: negotiation.role,
    otherSite: negotiation.otherSite,
    simulated: negotiation.simulated,
  };
}
