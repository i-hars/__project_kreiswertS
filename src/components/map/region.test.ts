import { describe, expect, it } from "vitest";
import { HOME_REGION, insideRegion, levelAt, outsideRing, parentLevel } from "./region";

// Places of the demo data (scripts/seed/demo.mjs) and two towns outside the district.
const KAMP_LINTFORT = { latitude: 51.5131, longitude: 6.5672 };
const MOERS_GENEND = { latitude: 51.4684, longitude: 6.6001 };
const DUISBURG_RUMELN = { latitude: 51.4205, longitude: 6.6812 };
const KLEVE = { latitude: 51.795126, longitude: 6.142635 };

describe("HOME_REGION", () => {
  it("is Kreis Wesel from VG250 with its licence credit", () => {
    expect(HOME_REGION.rings).toHaveLength(1);
    expect(HOME_REGION.rings[0].length).toBeGreaterThan(100);
    expect(HOME_REGION.rings[0][0]).toEqual(HOME_REGION.rings[0].at(-1)); // closed ring
    expect(HOME_REGION.credit).toMatch(/^© GeoBasis-DE \/ BKG \(\d{4}\)/);
    expect(HOME_REGION.credit).toMatch(/dl-de\/by-2-0/);
  });

  it("nests the level views: district inside state inside country", () => {
    const [[dw, ds], [de, dn]] = HOME_REGION.bounds.district;
    const [[sw, ss], [se, sn]] = HOME_REGION.bounds.state;
    expect(dw).toBeGreaterThan(sw);
    expect(ds).toBeGreaterThan(ss);
    expect(de).toBeLessThan(se);
    expect(dn).toBeLessThan(sn);
  });
});

describe("insideRegion", () => {
  it("places the demo sites in Kamp-Lintfort and Moers inside, Duisburg and Kleve outside", () => {
    expect(insideRegion(KAMP_LINTFORT, HOME_REGION.rings)).toBe(true);
    expect(insideRegion(MOERS_GENEND, HOME_REGION.rings)).toBe(true);
    expect(insideRegion(DUISBURG_RUMELN, HOME_REGION.rings)).toBe(false);
    expect(insideRegion(KLEVE, HOME_REGION.rings)).toBe(false);
  });

  it("works on a plain square", () => {
    const square: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]];
    expect(insideRegion({ longitude: 0.5, latitude: 0.5 }, [square])).toBe(true);
    expect(insideRegion({ longitude: 1.5, latitude: 0.5 }, [square])).toBe(false);
  });
});

describe("levels", () => {
  it("names the level by the width of the view", () => {
    expect(levelAt(0.4)).toBe("district");
    expect(levelAt(2.6)).toBe("district"); // sites of the district plus the campus in Kleve (seen 2026-11-28)
    expect(levelAt(4.5)).toBe("state");
    expect(levelAt(8.2)).toBe("state"); // the state fitted into a wide, low frame
    expect(levelAt(11)).toBe("country");
  });

  it("steps up one level, none above the country", () => {
    expect(parentLevel("district")).toBe("state");
    expect(parentLevel("state")).toBe("country");
    expect(parentLevel("country")).toBeNull();
  });

  it("cuts the district out of the world for the veil", () => {
    const rings = outsideRing(HOME_REGION.rings);
    expect(rings).toHaveLength(2);
    expect(rings[1]).toEqual([...HOME_REGION.rings[0]].reverse());
  });
});
