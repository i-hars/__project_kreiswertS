// Delivery arrangements (L1-009, D07): the eleven Incoterms® 2020 rules and a custom arrangement. Plain-language
// summary of who loads, carries, unloads, where the risk passes, who pays the main carriage, who insures and who clears
// customs – not a legal certification. Pure → also used in the browser.
import { DELIVERY_TERMS, type DeliveryTerm } from "./listing";

export type Party = "offerer" | "requester";
/** null = by arrangement (custom collection or recovery – deliberately not an Incoterm). */
export type Responsibilities = { loading: Party | null; transport: Party | null; unloading: Party | null };

/** Version of the rules stored with every formal term. A new ICC edition becomes a new value here (see docs/FEATURES.md). */
export const INCOTERMS_VERSION = "2020";

/** Rules for any mode of transport, or for sea and inland waterway only (FAS, FOB, CFR, CIF). */
export type TermGroup = "any_mode" | "sea";
/** Where the risk of loss or damage passes from the offerer to the requester. */
export type RiskPoint = "made_available" | "handed_to_carrier" | "alongside_ship" | "on_board" | "at_destination" | "unloaded_at_destination";
/** What the named place of a term is. */
export type PlaceKind = "delivery_place" | "destination" | "port_of_shipment" | "port_of_destination";
/** Cargo insurance the offerer must buy: none, Institute Cargo Clauses (A) "all risks" (CIP) or (C) minimum cover (CIF). */
export type Insurance = "none" | "icc_a" | "icc_c";

export type TermRules = Responsibilities & {
  group: TermGroup | null;
  place: PlaceKind | null;
  risk: RiskPoint | null;
  /** Who contracts and pays the main carriage (costs pass with the risk, except for the C terms). */
  carriagePaidBy: Party | null;
  insurance: Insurance | null;
  exportClearance: Party | null;
  importClearance: Party | null;
};

const BY_ARRANGEMENT: TermRules = {
  loading: null, transport: null, unloading: null, group: null, place: null, risk: null,
  carriagePaidBy: null, insurance: null, exportClearance: null, importClearance: null,
};

/** Incoterms® 2020, in plain language. Loading = onto the main means of transport; unloading = at the destination. */
export const TERM_RULES: Readonly<Record<DeliveryTerm, TermRules>> = {
  exw: { loading: "requester", transport: "requester", unloading: "requester", group: "any_mode", place: "delivery_place", risk: "made_available", carriagePaidBy: "requester", insurance: "none", exportClearance: "requester", importClearance: "requester" },
  fca: { loading: "offerer", transport: "requester", unloading: "requester", group: "any_mode", place: "delivery_place", risk: "handed_to_carrier", carriagePaidBy: "requester", insurance: "none", exportClearance: "offerer", importClearance: "requester" },
  cpt: { loading: "offerer", transport: "offerer", unloading: "requester", group: "any_mode", place: "destination", risk: "handed_to_carrier", carriagePaidBy: "offerer", insurance: "none", exportClearance: "offerer", importClearance: "requester" },
  cip: { loading: "offerer", transport: "offerer", unloading: "requester", group: "any_mode", place: "destination", risk: "handed_to_carrier", carriagePaidBy: "offerer", insurance: "icc_a", exportClearance: "offerer", importClearance: "requester" },
  dap: { loading: "offerer", transport: "offerer", unloading: "requester", group: "any_mode", place: "destination", risk: "at_destination", carriagePaidBy: "offerer", insurance: "none", exportClearance: "offerer", importClearance: "requester" },
  dpu: { loading: "offerer", transport: "offerer", unloading: "offerer", group: "any_mode", place: "destination", risk: "unloaded_at_destination", carriagePaidBy: "offerer", insurance: "none", exportClearance: "offerer", importClearance: "requester" },
  ddp: { loading: "offerer", transport: "offerer", unloading: "requester", group: "any_mode", place: "destination", risk: "at_destination", carriagePaidBy: "offerer", insurance: "none", exportClearance: "offerer", importClearance: "offerer" },
  fas: { loading: "requester", transport: "requester", unloading: "requester", group: "sea", place: "port_of_shipment", risk: "alongside_ship", carriagePaidBy: "requester", insurance: "none", exportClearance: "offerer", importClearance: "requester" },
  fob: { loading: "offerer", transport: "requester", unloading: "requester", group: "sea", place: "port_of_shipment", risk: "on_board", carriagePaidBy: "requester", insurance: "none", exportClearance: "offerer", importClearance: "requester" },
  cfr: { loading: "offerer", transport: "offerer", unloading: "requester", group: "sea", place: "port_of_destination", risk: "on_board", carriagePaidBy: "offerer", insurance: "none", exportClearance: "offerer", importClearance: "requester" },
  cif: { loading: "offerer", transport: "offerer", unloading: "requester", group: "sea", place: "port_of_destination", risk: "on_board", carriagePaidBy: "offerer", insurance: "icc_c", exportClearance: "offerer", importClearance: "requester" },
  custom: BY_ARRANGEMENT,
};

/** Who loads, carries and unloads – the three steps the overview grid shows. */
export const RESPONSIBILITIES: Readonly<Record<DeliveryTerm, Responsibilities>> = Object.fromEntries(
  DELIVERY_TERMS.map((term) => {
    const { loading, transport, unloading } = TERM_RULES[term];
    return [term, { loading, transport, unloading }];
  }),
) as Record<DeliveryTerm, Responsibilities>;

/** Formal terms need a named place and a version; "custom" is free text and never labelled as an Incoterm. */
export function isFormalTerm(term: DeliveryTerm): boolean {
  return term !== "custom";
}

/** The formal terms of one group, in ICC order (forms show them under two headings). */
export function termsOfGroup(group: TermGroup): DeliveryTerm[] {
  return DELIVERY_TERMS.filter((term) => TERM_RULES[term].group === group);
}

export type DeliveryMode = "collection" | "delivered";

/** The requester organises the main carriage (EXW, FCA, FAS, FOB, custom) or the offerer does (C and D terms). */
export function deliveryMode(term: DeliveryTerm): DeliveryMode {
  return TERM_RULES[term].transport === "offerer" ? "delivered" : "collection";
}

/** Search filter: a collection-only batch does not appear under "delivered by the offerer". */
export function offersMode(terms: readonly DeliveryTerm[], mode: DeliveryMode): boolean {
  return terms.some((term) => deliveryMode(term) === mode);
}
