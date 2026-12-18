// Where a search starts when the address names no area: in the own industrial park (L1-013). A site without a park –
// e.g. a university campus – has nothing to find there: list and map stayed empty (found 2026-12-16). With a known
// location it starts with the wider area instead.
import type { RADIUS_STEPS_KM } from "./listing";

/** Wide enough to reach the parks of the region from Kleve. */
export const START_RADIUS_KM: (typeof RADIUS_STEPS_KM)[number] = 50;

type Area = { scope: "park" | "radius"; parkId?: number | "all"; radiusKm: number };
type SiteArea = { parkId: number | null; latitude: number | null; longitude: number | null };

/** `raw` are the search parameters of the address: an area chosen there always counts, also "own park". */
export function withStartArea<Query extends Area>(query: Query, raw: Record<string, unknown>, site: SiteArea | null): Query {
  if (raw.scope || query.parkId != null || !site || site.parkId != null || site.latitude == null || site.longitude == null) return query;
  return { ...query, scope: "radius", radiusKm: raw.radiusKm ? query.radiusKm : START_RADIUS_KM };
}
