// Units and conversion (L1-007, L1-008): only units of the same dimension are converted. The unit list itself is
// reference data (table `units`); this module holds the rules. Pure → also used in the browser.

export const UNIT_DIMENSIONS = ["mass", "count", "volume", "area"] as const;
export type UnitDimension = (typeof UNIT_DIMENSIONS)[number];

export type Unit = { key: string; dimension: UnitDimension; toBase: number };

/**
 * Largest quantity one listing may state, per dimension in its base unit (user 2026-12-10, "sinnvolle Mengengrenzen":
 * 999 999 kg must not be accepted): 500 t, 100 000 items, 5 000 m³, 50 000 m². Applies to stock, minimum lot and
 * expected output of an offer and to the need and minimum lot of a request.
 */
export const MAX_BASE_QUANTITY: Record<UnitDimension, number> = { mass: 500_000, count: 100_000, volume: 5_000, area: 50_000 };

/** The largest quantity in `unit` (500 for t, 500 000 for kg). */
export function maxQuantity(unit: Unit): number {
  return round(MAX_BASE_QUANTITY[unit.dimension] / unit.toBase);
}

/** True when the quantity stays within the limit of its unit. */
export function withinQuantityLimit(quantity: number, unit: Unit): boolean {
  return toBaseQuantity(quantity, unit) <= MAX_BASE_QUANTITY[unit.dimension];
}

/** True when both units measure the same thing (kg and t), false for kg and item. */
export function comparable(a: Unit, b: Unit): boolean {
  return a.dimension === b.dimension;
}

/** Converts a quantity; null when the dimensions differ – never a silent conversion across dimensions. */
export function convertQuantity(quantity: number, from: Unit, to: Unit): number | null {
  if (!comparable(from, to)) return null;
  return round((quantity * from.toBase) / to.toBase);
}

/** Quantity in the base unit of its dimension (kg for mass). */
export function toBaseQuantity(quantity: number, unit: Unit): number {
  return round(quantity * unit.toBase);
}

/**
 * Descending order by quantity: masses are normalised to kg (so 5 t sorts above 500 kg) and come before other
 * dimensions; listings without a quantity stay last.
 */
export function compareQuantityDesc(
  a: { quantity: number | null; unitKey: string | null },
  b: { quantity: number | null; unitKey: string | null },
  units: readonly Unit[],
): number {
  const rank = (entry: { quantity: number | null; unitKey: string | null }): [number, number] => {
    if (entry.quantity == null) return [2, 0];
    const unit = units.find((candidate) => candidate.key === entry.unitKey);
    if (!unit) return [1, entry.quantity];
    return [unit.dimension === "mass" ? 0 : 1, toBaseQuantity(entry.quantity, unit)];
  };
  const [groupA, amountA] = rank(a);
  const [groupB, amountB] = rank(b);
  return groupA - groupB || amountB - amountA;
}

/** Price per `to` unit from a price per `from` unit (€400/t → €0.40/kg); null across dimensions (per item → per kg). */
export function convertPrice(amount: number, from: Unit, to: Unit): number | null {
  if (!comparable(from, to)) return null;
  return round((amount / from.toBase) * to.toBase);
}

/** Float noise off (0.1 + 0.2), six decimals are enough for quantities and prices. */
function round(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}
