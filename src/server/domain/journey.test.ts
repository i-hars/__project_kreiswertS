import { describe, expect, it } from "vitest";
import { tradeJourney, type JourneyInput } from "./journey";

const base: JourneyInput = {
  role: "requester",
  negotiation: { status: "agreed", awaiting: null },
  contract: null,
  exchange: null,
  payer: null,
  payment: null,
};
const signed = { status: "signed" as const, youSigned: true, otherSigned: true };
const states = (input: JourneyInput) => tradeJourney(input).steps.map(({ state }) => state).join(",");

describe("guided course of a trade", () => {
  it("an open negotiation waits for the site whose turn it is", () => {
    const open = { ...base, negotiation: { status: "open" as const, awaiting: "you" as const } };
    expect(tradeJourney(open).next).toEqual({ step: "agree", actor: "you", place: "negotiation" });
    expect(tradeJourney({ ...open, negotiation: { status: "open", awaiting: "other" } }).next?.actor).toBe("other");
    expect(states(open)).toBe("now,later,later,later,later,later,later");
  });

  it("after agreement either site creates the contract, then the one that has not signed signs", () => {
    expect(tradeJourney(base).next).toEqual({ step: "contract", actor: "either", place: "negotiation_contract" });
    const awaiting = { ...base, contract: { status: "awaiting_signatures" as const, youSigned: false, otherSigned: true } };
    expect(tradeJourney(awaiting).next).toEqual({ step: "sign", actor: "you", place: "contract" });
    expect(tradeJourney({ ...awaiting, contract: { ...awaiting.contract, youSigned: true, otherSigned: false } }).next?.actor).toBe("other");
  });

  it("a signed contract leads to planning, then the payer pays and only the requester records the receipt", () => {
    const planned = { ...base, contract: signed, payer: "requester" as const };
    expect(tradeJourney(planned).next).toEqual({ step: "plan", actor: "either", place: "negotiation_exchange" });
    const exchange = { status: "planned" as const, receipt: "none" as const };
    expect(tradeJourney({ ...planned, exchange }).next).toEqual({ step: "pay", actor: "you", place: "exchange_payment" });
    expect(tradeJourney({ ...planned, exchange, payment: "pending" }).next?.step).toBe("pay");
    expect(tradeJourney({ ...planned, exchange, payment: "authorised" }).next).toEqual({ step: "receive", actor: "you", place: "exchange_receipt" });
    expect(tradeJourney({ ...planned, role: "offerer", exchange, payment: "authorised" }).next?.actor).toBe("other");
  });

  it("settling: either site captures, unless the payee recorded the receipt itself (then only the payer)", () => {
    const received = { ...base, contract: signed, exchange: { status: "completed" as const, receipt: "accepted" as const }, payment: "authorised" as const };
    expect(tradeJourney({ ...received, payer: "requester" }).next).toEqual({ step: "settle", actor: "either", place: "exchange_payment" });
    // paid recovery: the offerer pays, the requester (payee) recorded the receipt
    expect(tradeJourney({ ...received, payer: "offerer" }).next?.actor).toBe("other");
    expect(tradeJourney({ ...received, role: "offerer", payer: "offerer" }).next?.actor).toBe("you");
  });

  it("is finished when the material arrived and the payment was captured – or nothing was due", () => {
    const received = { ...base, contract: signed, exchange: { status: "completed" as const, receipt: "accepted" as const } };
    expect(tradeJourney({ ...received, payer: "requester", payment: "captured" })).toMatchObject({ next: null, outcome: "finished" });
    const free = tradeJourney({ ...received, payer: "none" });
    expect(free.outcome).toBe("finished");
    expect(free.steps.map(({ state }) => state).join(",")).toBe("done,done,done,done,skipped,done,skipped");
  });

  it("a receipt recorded before the payment still asks the payer to pay", () => {
    const input = { ...base, contract: signed, payer: "requester" as const, exchange: { status: "completed" as const, receipt: "accepted" as const } };
    expect(tradeJourney(input).next?.step).toBe("pay");
  });

  it("stops where the trade ended: declined, cancelled exchange, rejected material, refund", () => {
    expect(tradeJourney({ ...base, negotiation: { status: "declined", awaiting: null } })).toMatchObject({ next: null, outcome: "stopped" });
    expect(states({ ...base, negotiation: { status: "expired", awaiting: null } })).toBe("ended,later,later,later,later,later,later");
    const cancelled = { ...base, contract: signed, payer: "requester" as const, exchange: { status: "cancelled" as const, receipt: "none" as const } };
    expect(states(cancelled)).toBe("done,done,done,ended,later,later,later");
    const rejected = { ...cancelled, exchange: { status: "completed" as const, receipt: "rejected" as const }, payment: "authorised" as const };
    expect(tradeJourney(rejected).outcome).toBe("stopped");
    expect(tradeJourney({ ...rejected, exchange: { status: "completed", receipt: "accepted" }, payment: "refunded" }).steps.at(-1)?.state).toBe("ended");
  });
});
