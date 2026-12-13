import { describe, expect, it } from "vitest";
import { detailSource } from "./navigation-state";

describe("detail navigation", () => {
  const detail = "/offers/8";
  it.each([
    "/offers", "/offers?scope=radius&radiusKm=25&sort=quantity&limit=10",
    "/map?group=paper&site=7#map", "/dashboard", "/my-offers", "/sites/3",
    "/notifications", "/matches/1/8", "/requests/2", "/negotiations/3",
  ])("retains the original source %s", (from) => {
    expect(detailSource({ from, detail }, detail)).toBe(from);
  });

  it.each(["/companies?q=Kleve%20Nord&parkId=3", "/offers/8#contact", "/map?site=7"])("returns from a profile to %s", (from) => {
    expect(detailSource({ from, detail: "/sites/7" }, "/sites/7")).toBe(from);
  });

  it.each(["https://example.org", "//example.org", "/\\example.org", "javascript:alert(1)",
    "/offers/../login", "/offers%2f%2fexample.org", "/login", "/api/my/offers", "/offers/8#contact",
    "/my-offers/8/preview", "/offers\n", null, 2])("rejects unsafe or inappropriate sources %j", (from) => {
    expect(detailSource({ from, detail }, detail)).toBeNull();
  });

  it("ignores missing context, unrelated entries and non-detail destinations", () => {
    expect(detailSource(null, detail)).toBeNull();
    expect(detailSource({ detail, from: "/offers" }, "/offers/9")).toBeNull();
    expect(detailSource({ detail: "/login", from: "/offers" }, "/login")).toBeNull();
  });
});
