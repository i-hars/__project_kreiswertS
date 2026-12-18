import { describe, expect, it } from "vitest";
import { recommendations } from "./recommendations";

describe("matching recommendations", () => {
  it("excludes matches and duplicates, orders by distance, and puts unknown distances last", () => {
    const candidates = [
      { id: 1, distanceKm: null },
      { id: 2, distanceKm: 10 },
      { id: 3, distanceKm: 2 },
      { id: 2, distanceKm: 10 },
      { id: 4, distanceKm: 0 },
    ];
    expect(recommendations(candidates, new Set([4]), 10).map((candidate) => candidate.id)).toEqual([3, 2, 1]);
    expect(recommendations(candidates, new Set([4]), 2).map((candidate) => candidate.id)).toEqual([3, 2]);
  });

  it("filters and sorts before applying the result limit", () => {
    const candidates = [
      { id: 1, distanceKm: 1, categoryId: 1, price: 4 },
      { id: 2, distanceKm: 2, categoryId: 2, price: 8 },
      { id: 3, distanceKm: 3, categoryId: 2, price: 2 },
    ];
    const result = recommendations(candidates, new Set(), 1, {
      include: (candidate) => candidate.categoryId === 2,
      compare: (left, right) => left.price - right.price,
    });
    expect(result.map((candidate) => candidate.id)).toEqual([3]);
  });
});