import { describe, expect, it } from "vitest";
import { attributeTerm, termHelp } from "@/i18n/term-help";

describe("material terminology", () => {
  it.each([
    ["plastics", "grade", "grade"],
    ["plastics", "additives", "additives"],
    ["metals", "alloy", "alloy"],
    ["paper", "en643_grade", "paperGrade"],
  ])("selects the %s explanation for %s", (category, key, term) => {
    expect(attributeTerm(category, key)).toBe(term);
    expect(attributeTerm(category, key, "request")).toBe(term);
  });

  it.each([
    ["plastics", "contamination", "plasticLimit"],
    ["metals", "foreignMaterial", "metalLimit"],
    ["paper", "nonPaper", "paperLimit"],
  ])("distinguishes actual percentages from requested limits for %s", (category, description, limit) => {
    expect(attributeTerm(category, "contamination")).toBe(description);
    expect(attributeTerm(category, "contamination", "request")).toBe(limit);
  });

  it("omits help for unknown or unrelated attributes", () => {
    expect(attributeTerm(undefined, "grade")).toBeUndefined();
    expect(attributeTerm("wood", "contamination")).toBeUndefined();
    expect(attributeTerm("plastics", "alloy")).toBeUndefined();
    expect(attributeTerm("paper", "new_attribute")).toBeUndefined();
  });

  it("provides distinct English and German wording for each entry", () => {
    for (const key of Object.keys(termHelp.en) as (keyof typeof termHelp.en)[]) {
      expect(termHelp.en[key].trim()).toBeTruthy();
      expect(termHelp.de[key].trim()).toBeTruthy();
      expect(termHelp.de[key]).not.toBe(termHelp.en[key]);
    }
  });
});
