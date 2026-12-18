import { describe, expect, it } from "vitest";
import { comparable, compareQuantityDesc, convertPrice, convertQuantity, maxQuantity, toBaseQuantity, withinQuantityLimit, type Unit } from "./units";

const kg: Unit = { key: "kg", dimension: "mass", toBase: 1 };
const t: Unit = { key: "t", dimension: "mass", toBase: 1000 };
const item: Unit = { key: "item", dimension: "count", toBase: 1 };
const m3: Unit = { key: "m3", dimension: "volume", toBase: 1 };

describe("units (L1-007)", () => {
  it("converts kg and t into each other", () => {
    expect(convertQuantity(1.2, t, kg)).toBe(1200);
    expect(convertQuantity(300, kg, t)).toBe(0.3);
    expect(toBaseQuantity(2, t)).toBe(2000);
  });

  it("never converts across dimensions: mass, count and volume stay apart", () => {
    expect(comparable(kg, item)).toBe(false);
    expect(convertQuantity(10, item, kg)).toBeNull();
    expect(convertQuantity(10, m3, t)).toBeNull();
  });

  it("returns exact decimals instead of float noise", () => {
    expect(convertQuantity(0.1 + 0.2, kg, kg)).toBe(0.3);
  });
});

describe("price conversion (AT-L1-008)", () => {
  it("€400/t equals €0.40/kg", () => {
    expect(convertPrice(400, t, kg)).toBe(0.4);
    expect(convertPrice(0.4, kg, t)).toBe(400);
  });

  it("an item price is not converted to a mass price", () => {
    expect(convertPrice(5, item, kg)).toBeNull();
  });
});

describe("compareQuantityDesc", () => {
  const all = [kg, t, item, m3];

  it("normalises mass units so tonnes sort above smaller kilogram batches", () => {
    const entries = [
      { quantity: 500, unitKey: "kg" },
      { quantity: 5, unitKey: "t" },
      { quantity: 1200, unitKey: "kg" },
    ];
    entries.sort((a, b) => compareQuantityDesc(a, b, all));
    expect(entries).toEqual([
      { quantity: 5, unitKey: "t" },
      { quantity: 1200, unitKey: "kg" },
      { quantity: 500, unitKey: "kg" },
    ]);
  });

  it("places masses before other dimensions and missing quantities last", () => {
    const entries = [
      { quantity: null, unitKey: null },
      { quantity: 9000, unitKey: "item" },
      { quantity: 20, unitKey: "kg" },
    ];
    entries.sort((a, b) => compareQuantityDesc(a, b, all));
    expect(entries).toEqual([
      { quantity: 20, unitKey: "kg" },
      { quantity: 9000, unitKey: "item" },
      { quantity: null, unitKey: null },
    ]);
  });
});

describe("quantity limit per listing (user 2026-12-10)", () => {
  const kg: Unit = { key: "kg", dimension: "mass", toBase: 1 };
  const t: Unit = { key: "t", dimension: "mass", toBase: 1000 };
  const item: Unit = { key: "item", dimension: "count", toBase: 1 };

  it("500 t is the most for a mass, in kg and in t alike", () => {
    expect(maxQuantity(t)).toBe(500);
    expect(maxQuantity(kg)).toBe(500_000);
    expect(withinQuantityLimit(500, t)).toBe(true);
    expect(withinQuantityLimit(500_000, kg)).toBe(true);
  });

  it("refuses 999 999 kg (the example of the testers) and 501 t", () => {
    expect(withinQuantityLimit(999_999, kg)).toBe(false);
    expect(withinQuantityLimit(501, t)).toBe(false);
  });

  it("items have their own limit of 100 000", () => {
    expect(withinQuantityLimit(100_000, item)).toBe(true);
    expect(withinQuantityLimit(100_001, item)).toBe(false);
  });
});
