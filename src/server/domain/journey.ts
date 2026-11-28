// The guided course of one trade (user request 2026-11-28: "carry out an exchange for real in the prototype"):
// agree → create contract → both sign → plan exchange → payment → receipt → settle. Pure: which steps are done,
// where the trade stands and who has to act next – shown as the "next step" card on the negotiation, contract and
// exchange pages. The rules themselves stay in the DAL; this only reads their results.
import type { ContractStatus } from "./contract";
import type { ExchangeStatus, NegotiationDisplayStatus } from "./negotiation";
import type { PaymentStatus } from "./payment";

export type JourneyStep = "agree" | "contract" | "sign" | "plan" | "pay" | "receive" | "settle";
export const JOURNEY_STEPS: readonly JourneyStep[] = ["agree", "contract", "sign", "plan", "pay", "receive", "settle"];
/** done · now (the trade stands here) · later · skipped (nothing to pay) · ended (stopped here). */
export type JourneyState = "done" | "now" | "later" | "skipped" | "ended";
/** you · the other site · either of the two. */
export type Actor = "you" | "other" | "either";
/** Where the action happens: a section of the negotiation or exchange page, or the contract page. */
export type JourneyPlace = "negotiation" | "negotiation_contract" | "negotiation_exchange" | "contract" | "exchange_payment" | "exchange_receipt";

export type JourneyInput = {
  role: "offerer" | "requester";
  negotiation: { status: NegotiationDisplayStatus; awaiting: "you" | "other" | null };
  contract: { status: ContractStatus; youSigned: boolean; otherSigned: boolean } | null;
  exchange: { status: ExchangeStatus; receipt: "none" | "accepted" | "rejected" } | null;
  /** Who pays under the signed contract; "none" = nothing due, "unknown" = no amount (e.g. price per item, quantity in kg). */
  payer: "offerer" | "requester" | "none" | "unknown" | null;
  /** The live payment (failed and cancelled ones do not count – a new one can be started). */
  payment: PaymentStatus | null;
};

export type Journey = {
  steps: { step: JourneyStep; state: JourneyState }[];
  /** null when the trade is finished or stopped. */
  next: { step: JourneyStep; actor: Actor; place: JourneyPlace } | null;
  outcome: "running" | "finished" | "stopped";
};

export function tradeJourney(input: JourneyInput): Journey {
  const { negotiation, contract, exchange, payment } = input;
  const ownRole = input.role;
  const otherRole = ownRole === "offerer" ? "requester" : "offerer";
  const actorOf = (party: "offerer" | "requester"): Actor => (party === ownRole ? "you" : "other");
  const nothingToPay = input.payer === "none" || input.payer === "unknown";

  const done: Record<JourneyStep, boolean> = {
    agree: negotiation.status === "agreed",
    contract: contract != null,
    sign: contract?.status === "signed",
    plan: exchange != null && exchange.status !== "cancelled",
    pay: payment === "authorised" || payment === "captured" || payment === "refunded",
    receive: exchange?.receipt === "accepted",
    settle: payment === "captured",
  };
  const skipped = (step: JourneyStep) => (step === "pay" || step === "settle") && contract?.status === "signed" && nothingToPay;

  // Where it stopped: a negotiation that ended without agreement, a cancelled exchange, rejected material, a refund.
  const stoppedAt: JourneyStep | null =
    negotiation.status !== "open" && negotiation.status !== "agreed" ? "agree"
    : exchange?.status === "cancelled" ? "plan"
    : exchange?.receipt === "rejected" ? "receive"
    : payment === "refunded" ? "settle"
    : null;

  const pending = JOURNEY_STEPS.filter((step) => !done[step] && !skipped(step));
  const now = stoppedAt ?? pending[0] ?? null;
  const steps = JOURNEY_STEPS.map((step) => {
    const state: JourneyState =
      step === stoppedAt ? "ended"
      : stoppedAt && JOURNEY_STEPS.indexOf(step) > JOURNEY_STEPS.indexOf(stoppedAt) ? "later"
      : done[step] ? "done"
      : skipped(step) ? "skipped"
      : step === now ? "now"
      : "later";
    return { step, state };
  });
  if (stoppedAt) return { steps, next: null, outcome: "stopped" };
  if (!now) return { steps, next: null, outcome: "finished" };

  const payer = input.payer === "offerer" || input.payer === "requester" ? input.payer : otherRole;
  const next = ((): Journey["next"] => {
    switch (now) {
      case "agree":
        return { step: now, actor: negotiation.awaiting === "you" ? "you" : "other", place: "negotiation" };
      case "contract":
        return { step: now, actor: "either", place: "negotiation_contract" };
      case "sign":
        return { step: now, actor: contract?.youSigned ? "other" : "you", place: "contract" };
      case "plan":
        return { step: now, actor: "either", place: "negotiation_exchange" };
      case "pay":
        return { step: now, actor: actorOf(payer), place: "exchange_payment" };
      case "receive":
        // only the receiving site records the receipt
        return { step: now, actor: actorOf("requester"), place: "exchange_receipt" };
      case "settle":
        // the payee that recorded the receipt itself may not capture – then the payer does (security review 2026-11-27)
        return { step: now, actor: payer === "offerer" ? actorOf("offerer") : "either", place: "exchange_payment" };
    }
  })();
  return { steps, next, outcome: "running" };
}
