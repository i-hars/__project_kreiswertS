// Rules of the cover photo of an offer (user decision 2026-12-06): one photo per offer, JPG/PNG/WebP up to 5 MB.
// Pure → shared by the form (check before sending), the server (check again) and tested on its own (photo.test.ts).

/** Largest accepted upload. */
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

/** Accepted file types as the browser names them – for the file picker and the first check in the form. */
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** Longest edge of the stored picture: sharp enough for the detail page on a high-density screen. */
export const PHOTO_EDGE = 1600;

/** Largest decoded picture (width × height) the server agrees to read – guards against "decompression bombs". */
export const MAX_PHOTO_PIXELS = 40_000_000;

/** Longest edge the server agrees to read (a 40 000 × 1 strip is within the pixel limit but costly to decode). */
export const MAX_PHOTO_SIDE = 12_000;

/** Uploads per site and hour; one cover photo per offer needs far fewer (security review 2026-12-06). */
export const MAX_PHOTO_UPLOADS_PER_HOUR = 20;

/** Base64 length of the largest upload (4 characters per 3 bytes). */
export const MAX_PHOTO_BASE64 = Math.ceil(MAX_PHOTO_BYTES / 3) * 4;

export type PhotoFormat = "jpeg" | "png" | "webp";

/**
 * File type from the first bytes of the file (its "magic number"), never from the name or the browser's claim.
 * Everything else – SVG, GIF, HEIC, TIFF, a renamed document – is refused before any image library reads it.
 */
export function sniffPhoto(bytes: Uint8Array): PhotoFormat | null {
  const at = (offset: number, ...expected: number[]) => expected.every((value, index) => bytes[offset + index] === value);
  if (bytes.length >= 3 && at(0, 0xff, 0xd8, 0xff)) return "jpeg";
  if (bytes.length >= 8 && at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "png";
  // RIFF <size> WEBP
  if (bytes.length >= 12 && at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "webp";
  return null;
}

/** Problem of a chosen file before it is sent: wrong type or too large; null = fine. */
export function photoFileProblem(file: { type: string; size: number }): "PHOTO_TYPE" | "PHOTO_TOO_LARGE" | null {
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) return "PHOTO_TYPE";
  if (file.size > MAX_PHOTO_BYTES) return "PHOTO_TOO_LARGE";
  return null;
}

/** URL of an offer's photo; the version (time of the upload) makes a replaced photo a new address. */
export function offerPhotoUrl(offerId: number, version: number): string {
  return `/api/offers/${offerId}/photo?v=${version}`;
}

/** The picture could not be read (damaged, not really an image, too many pixels). */
export class UnreadablePhoto extends Error {
  constructor() {
    super("PHOTO_UNREADABLE");
    this.name = "UnreadablePhoto";
  }
}

/** What is stored of an upload: a picture the server drew anew – no byte of the uploaded file survives. */
export type StoredPhoto = { data: Uint8Array; mimeType: "image/webp" | "image/jpeg"; width: number; height: number };
