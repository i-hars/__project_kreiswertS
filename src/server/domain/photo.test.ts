import { describe, expect, it } from "vitest";
import { MAX_PHOTO_BASE64, MAX_PHOTO_BYTES, offerPhotoUrl, photoFileProblem, sniffPhoto } from "./photo";

const bytes = (...values: number[]) => new Uint8Array(values);

describe("sniffPhoto", () => {
  it("recognises JPG, PNG and WebP by their first bytes", () => {
    expect(sniffPhoto(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("jpeg");
    expect(sniffPhoto(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0))).toBe("png");
    expect(sniffPhoto(new TextEncoder().encode("RIFF\u0000\u0000\u0000\u0000WEBPVP8 "))).toBe("webp");
  });

  it("refuses SVG, GIF, a RIFF that is not WebP, and too short files", () => {
    expect(sniffPhoto(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
    expect(sniffPhoto(new TextEncoder().encode("GIF89a"))).toBeNull();
    expect(sniffPhoto(new TextEncoder().encode("RIFF\u0000\u0000\u0000\u0000WAVEfmt "))).toBeNull();
    expect(sniffPhoto(bytes(0xff, 0xd8))).toBeNull();
    expect(sniffPhoto(bytes())).toBeNull();
  });
});

describe("photoFileProblem", () => {
  it("accepts the three types up to 5 MB", () => {
    expect(photoFileProblem({ type: "image/webp", size: MAX_PHOTO_BYTES })).toBeNull();
    expect(photoFileProblem({ type: "image/jpeg", size: 1 })).toBeNull();
  });

  it("names the wrong type before the size", () => {
    expect(photoFileProblem({ type: "image/svg+xml", size: 10 })).toBe("PHOTO_TYPE");
    expect(photoFileProblem({ type: "image/gif", size: MAX_PHOTO_BYTES + 1 })).toBe("PHOTO_TYPE");
    expect(photoFileProblem({ type: "image/png", size: MAX_PHOTO_BYTES + 1 })).toBe("PHOTO_TOO_LARGE");
  });
});

it("allows exactly the base64 length of the largest upload", () => {
  expect(MAX_PHOTO_BASE64).toBe(Buffer.from(new Uint8Array(MAX_PHOTO_BYTES)).toString("base64").length);
});

it("builds a versioned photo URL", () => {
  expect(offerPhotoUrl(12, 1700000000000)).toBe("/api/offers/12/photo?v=1700000000000");
});
