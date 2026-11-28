import { describe, expect, it } from "vitest";
import { INCOTERMS_VERSION, RESPONSIBILITIES, TERM_RULES, deliveryMode, isFormalTerm, offersMode, termsOfGroup } from "./delivery";
import { DELIVERY_TERMS } from "./listing";

describe("delivery arrangements (L1-009, D07)", () => {
  it("AT-L1-009: FCA assigns loading to the offerer, DAP assigns unloading to the requester", () => {
    expect(RESPONSIBILITIES.fca).toEqual({ loading: "offerer", transport: "requester", unloading: "requester" });
    expect(RESPONSIBILITIES.dap).toEqual({ loading: "offerer", transport: "offerer", unloading: "requester" });
    expect(RESPONSIBILITIES.exw.loading).toBe("requester");
    expect(RESPONSIBILITIES.dpu.unloading).toBe("offerer");
  });

  it("AT-L1-009: a collection-only batch does not appear under delivery by the offerer", () => {
    expect(offersMode(["exw", "fca"], "delivered")).toBe(false);
    expect(offersMode(["exw", "fca"], "collection")).toBe(true);
    expect(offersMode(["fca", "dap"], "delivered")).toBe(true);
    expect(offersMode(["dpu"], "collection")).toBe(false);
  });

  it("NT-L1-009: a custom arrangement is not a formal term and has no fixed responsibilities", () => {
    expect(isFormalTerm("custom")).toBe(false);
    expect(RESPONSIBILITIES.custom).toEqual({ loading: null, transport: null, unloading: null });
    expect(deliveryMode("custom")).toBe("collection");
    expect(TERM_RULES.custom.risk).toBeNull();
  });

  it("offers all eleven Incoterms 2020 rules in ICC order, seven for any mode and four for sea only", () => {
    expect(INCOTERMS_VERSION).toBe("2020");
    expect(DELIVERY_TERMS.filter(isFormalTerm)).toEqual(["exw", "fca", "cpt", "cip", "dap", "dpu", "ddp", "fas", "fob", "cfr", "cif"]);
    expect(termsOfGroup("any_mode")).toEqual(["exw", "fca", "cpt", "cip", "dap", "dpu", "ddp"]);
    expect(termsOfGroup("sea")).toEqual(["fas", "fob", "cfr", "cif"]);
  });

  it("C terms: the offerer pays the main carriage, but the risk passes early (handed to the carrier / on board)", () => {
    for (const term of ["cpt", "cip"] as const) expect(TERM_RULES[term]).toMatchObject({ carriagePaidBy: "offerer", risk: "handed_to_carrier" });
    for (const term of ["cfr", "cif"] as const) expect(TERM_RULES[term]).toMatchObject({ carriagePaidBy: "offerer", risk: "on_board", place: "port_of_destination" });
    expect(deliveryMode("cpt")).toBe("delivered");
    expect(deliveryMode("cif")).toBe("delivered");
  });

  it("only CIP and CIF oblige the offerer to insure – CIP all risks (ICC A), CIF minimum cover (ICC C)", () => {
    expect(TERM_RULES.cip.insurance).toBe("icc_a");
    expect(TERM_RULES.cif.insurance).toBe("icc_c");
    const others = DELIVERY_TERMS.filter((term) => isFormalTerm(term) && term !== "cip" && term !== "cif");
    for (const term of others) expect(TERM_RULES[term].insurance).toBe("none");
  });

  it("customs: EXW leaves export clearance to the requester, DDP puts import clearance on the offerer", () => {
    expect(TERM_RULES.exw.exportClearance).toBe("requester");
    expect(TERM_RULES.ddp.importClearance).toBe("offerer");
    const formal = DELIVERY_TERMS.filter(isFormalTerm);
    expect(formal.filter((term) => TERM_RULES[term].exportClearance === "requester")).toEqual(["exw"]);
    expect(formal.filter((term) => TERM_RULES[term].importClearance === "offerer")).toEqual(["ddp"]);
  });

  it("FAS and FOB name the port of shipment; the requester carries, so they count as collection", () => {
    expect(TERM_RULES.fas).toMatchObject({ place: "port_of_shipment", risk: "alongside_ship", loading: "requester" });
    expect(TERM_RULES.fob).toMatchObject({ place: "port_of_shipment", risk: "on_board", loading: "offerer" });
    expect(offersMode(["fas", "fob"], "delivered")).toBe(false);
  });

  it("D terms: the risk passes at the destination; only DPU includes unloading", () => {
    expect(TERM_RULES.dap.risk).toBe("at_destination");
    expect(TERM_RULES.ddp.risk).toBe("at_destination");
    expect(TERM_RULES.dpu).toMatchObject({ risk: "unloaded_at_destination", unloading: "offerer" });
    expect(RESPONSIBILITIES.ddp.unloading).toBe("requester");
  });
});
