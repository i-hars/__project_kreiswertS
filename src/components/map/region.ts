// The home region of the platform and the map levels above it (user decision 2026-11-28, preview "Industriekarte nach
// Vorbild", Karte:C): the boundary of Kreis Wesel from BKG VG250 (scripts/map-region.py), everything outside it is
// veiled, and a level bar Germany › North Rhine-Westphalia › Kreis Wesel tells on which level the map is. The upper
// levels are only views (bounding boxes) – no boundaries of their own (lean scope, user 2026-11-28).
import type { GeoPoint, Position } from "./geo";
import wesel from "./region-wesel.json";

export type RegionLevel = "country" | "state" | "district";
export const REGION_LEVELS: readonly RegionLevel[] = ["country", "state", "district"];

export type Region = {
  /** Outer rings of the district, [longitude, latitude]. */
  rings: Position[][];
  /** Credit required by the licence of the boundary (dl-de/by-2-0), shown in the map credits. */
  credit: string;
  /** View of each level as [south-west, north-east]. */
  bounds: Record<RegionLevel, [Position, Position]>;
};

export const HOME_REGION: Region = {
  rings: wesel.rings as Position[][],
  credit: wesel.source.split(" – ")[0],
  bounds: {
    country: [[5.87, 47.27], [15.04, 55.06]],
    state: [[5.87, 50.32], [9.46, 52.53]],
    district: boundsOfRings(wesel.rings as Position[][]),
  },
};

function boundsOfRings(rings: Position[][]): [Position, Position] {
  const points = rings.flat();
  const lngs = points.map(([lng]) => lng);
  const lats = points.map(([, lat]) => lat);
  return [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]];
}

/** Ray casting: is the point inside one of the rings? A point exactly on the edge may land on either side. */
export function insideRegion(point: GeoPoint, rings: Position[][]): boolean {
  const { longitude: x, latitude: y } = point;
  return rings.some((ring) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  });
}

/** Level shown in the bar for the width of the view in degrees of longitude. Measured 2026-11-28: the sites of the
 * district with a neighbouring campus span up to ~2.6°, the state fitted into a wide or narrow frame 4.5–8.2°, the
 * country 11° and more → district up to 3°, state up to 9°, country above. */
export function levelAt(spanLongitude: number): RegionLevel {
  return spanLongitude <= 3 ? "district" : spanLongitude <= 9 ? "state" : "country";
}

/** The level one step up, or null on the top level. */
export function parentLevel(level: RegionLevel): RegionLevel | null {
  const index = REGION_LEVELS.indexOf(level);
  return index > 0 ? REGION_LEVELS[index - 1] : null;
}

/** A polygon covering the world with the district cut out, for the veil outside the district. */
export function outsideRing(rings: Position[][]): Position[][] {
  const world: Position[] = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]];
  return [world, ...rings.map((ring) => [...ring].reverse())];
}
