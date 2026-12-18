import { describe, expect, it } from "vitest";
import { ROUTES, safeNextPath } from "./links";

describe("safeNextPath", () => {
  it("defaults login redirects to material offers", () => {
    expect(safeNextPath(undefined)).toBe(ROUTES.offers);
  });

  it("preserves an explicit application path", () => {
    expect(safeNextPath(ROUTES.dashboard)).toBe(ROUTES.dashboard);
  });

  it("rejects paths outside the application", () => {
    expect(safeNextPath("https://example.com")).toBe(ROUTES.offers);
  });
});
