import { describe, expect, it } from "vitest";
import { myOffersPath, selectedOfferTab } from "./my-offers-tabs";

describe("My offers navigation", () => {
  it.each(["active", "drafts", "closed"] as const)("accepts the %s tab", (tab) => {
    expect(selectedOfferTab(tab)).toBe(tab);
  });
  it("falls back to active for missing, unknown or repeated parameters", () => {
    for (const value of [undefined, "", "expired", ["drafts", "closed"]]) {
      expect(selectedOfferTab(value)).toBe("active");
    }
  });
  it("returns offers to their current category", () => {
    expect(myOffersPath("active")).toBe("/my-offers");
    expect(myOffersPath("draft")).toBe("/my-offers?tab=drafts");
    expect(myOffersPath("expired")).toBe("/my-offers?tab=closed");
    expect(myOffersPath("closed")).toBe("/my-offers?tab=closed");
  });
});
