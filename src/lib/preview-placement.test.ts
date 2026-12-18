import { describe, expect, it } from "vitest";
import { previewPlacement, previewPlacements } from "./preview-placement";

describe("previewPlacement", () => {
  it("opens below the card while another row follows", () => {
    expect(previewPlacement(0, 5, 4)).toBe("below");
    expect(previewPlacement(3, 5, 4)).toBe("below");
  });

  it("opens beside the card in the last row, never over the outer edge", () => {
    expect([4, 5, 6, 7].map((index) => previewPlacement(index, 8, 4))).toEqual(["right", "right", "right", "left"]);
    expect(previewPlacement(4, 5, 4)).toBe("right");
  });

  it("decides per breakpoint: the same card can stand in the last row of two columns and the first of three", () => {
    expect(previewPlacements(2, 4)).toEqual({ previewMd: "right", previewLg: "below", previewXl: "right" });
  });
});
