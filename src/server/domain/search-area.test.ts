import { describe, expect, it } from "vitest";
import { offerSearchQuery } from "../validation/offers";
import { withStartArea } from "./search-area";

const campus = { parkId: null, latitude: 51.79, longitude: 6.14 };
const start = (raw: Record<string, string>, site: Parameters<typeof withStartArea>[2] = campus) => withStartArea(offerSearchQuery.parse(raw), raw, site);

describe("withStartArea", () => {
  it("a site without a park starts with the wider area, other filters stay", () => {
    expect(start({})).toMatchObject({ scope: "radius", radiusKm: 50 });
    expect(start({ categoryId: "2", scope: "" })).toMatchObject({ scope: "radius", radiusKm: 50, categoryId: 2 });
    expect(start({ radiusKm: "10" })).toMatchObject({ scope: "radius", radiusKm: 10 });
  });
  it("a chosen area is never replaced", () => {
    expect(start({ scope: "park" }).scope).toBe("park");
    expect(start({ parkId: "3" })).toMatchObject({ scope: "park", parkId: 3 });
  });
  it("a site with a park, a site without a location and the administrator keep the default", () => {
    expect(start({}, { ...campus, parkId: 1 }).scope).toBe("park");
    expect(start({}, { ...campus, latitude: null }).scope).toBe("park");
    expect(start({}, null).scope).toBe("park");
  });
});
