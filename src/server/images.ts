// Re-encodes an uploaded photo (cover photo of an offer): decode, turn upright, shrink to PHOTO_EDGE, encode as WebP.
// Only the pixels survive – EXIF (camera, location), ICC, XMP and comments are dropped, and anything hidden after
// the image data too. The static demo swaps this file for demo/images.browser.ts (no native libraries in a browser).
import "server-only";
import sharp from "sharp";
import { MAX_PHOTO_PIXELS, MAX_PHOTO_SIDE, PHOTO_EDGE, UnreadablePhoto, type PhotoFormat, type StoredPhoto } from "./domain/photo";

export async function reencodePhoto(bytes: Uint8Array, format: PhotoFormat): Promise<StoredPhoto> {
  try {
    // failOn "error": a damaged file is refused instead of half drawn; pages 1: only the first frame of an animation
    const image = sharp(bytes, { limitInputPixels: MAX_PHOTO_PIXELS, failOn: "error", pages: 1 });
    // the library must agree with the first bytes (sniffPhoto), otherwise a mislabelled file reaches another decoder
    const { format: read, width = 0, height = 0 } = await image.metadata();
    if (read !== format || Math.max(width, height) > MAX_PHOTO_SIDE) throw new UnreadablePhoto();
    const { data, info } = await image
      .rotate() // upright by the EXIF orientation before the metadata go
      .resize({ width: PHOTO_EDGE, height: PHOTO_EDGE, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .timeout({ seconds: 5 }) // a picture that takes longer is refused instead of holding a worker thread
      .toBuffer({ resolveWithObject: true });
    return { data: new Uint8Array(data), mimeType: "image/webp", width: info.width, height: info.height };
  } catch {
    throw new UnreadablePhoto();
  }
}
