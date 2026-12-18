// Where the hover preview of a result card opens. In the last row there is no page left below the card, so it opens
// beside it, towards the inside of the grid. One value per breakpoint: the result lists have 2, 3 and 4 columns.

export type PreviewPlacement = "below" | "right" | "left";

/** Columns of the result lists from 768, 1024 and 1280 px (`md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4`). */
const COLUMNS = { md: 2, lg: 3, xl: 4 } as const;

export function previewPlacement(index: number, total: number, columns: number): PreviewPlacement {
  const lastRowStart = total - (total % columns || columns);
  if (index < lastRowStart) return "below";
  return index % columns === columns - 1 ? "left" : "right";
}

/** The three `preview…` props of a card in a result list. */
export const previewPlacements = (index: number, total: number) => ({
  previewMd: previewPlacement(index, total, COLUMNS.md),
  previewLg: previewPlacement(index, total, COLUMNS.lg),
  previewXl: previewPlacement(index, total, COLUMNS.xl),
});
