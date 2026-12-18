import { describe, expect, it } from "vitest";
import { withOtherName } from "./catalogue";

describe("withOtherName (Sonst:B)", () => {
  it("shows \"Other: <name>\" for a named \"other\" entry", () => {
    expect(withOtherName("Andere Metalle", "other", "Zinkdruckguss", "Sonstiges")).toBe("Sonstiges: Zinkdruckguss");
  });

  it("keeps the entry's own label without a name or for any other entry", () => {
    expect(withOtherName("Andere Metalle", "other", null, "Sonstiges")).toBe("Andere Metalle");
    expect(withOtherName("Andere Metalle", "other", "", "Sonstiges")).toBe("Andere Metalle");
    expect(withOtherName("Aluminium", "aluminium", "Zinkdruckguss", "Sonstiges")).toBe("Aluminium");
  });
});
