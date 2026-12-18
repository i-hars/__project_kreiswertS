// Static demo: same export as src/server/images.ts, drawn with the browser's own decoder inside the service worker
// (createImageBitmap + OffscreenCanvas). Drawing onto a canvas keeps only the pixels – no metadata survive.
import { MAX_PHOTO_PIXELS, MAX_PHOTO_SIDE, PHOTO_EDGE, UnreadablePhoto, type PhotoFormat, type StoredPhoto } from "@/server/domain/photo";

export async function reencodePhoto(bytes: Uint8Array, format: PhotoFormat): Promise<StoredPhoto> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(new Blob([bytes as BlobPart], { type: `image/${format}` }), { imageOrientation: "from-image" });
  } catch {
    throw new UnreadablePhoto();
  }
  try {
    if (bitmap.width * bitmap.height > MAX_PHOTO_PIXELS || Math.max(bitmap.width, bitmap.height) > MAX_PHOTO_SIDE) throw new UnreadablePhoto();
    const scale = Math.min(1, PHOTO_EDGE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = new OffscreenCanvas(width, height);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, width, height);
    // Safari cannot encode WebP and hands back PNG → JPEG there
    let blob = await canvas.convertToBlob({ type: "image/webp", quality: 0.8 });
    if (blob.type !== "image/webp") blob = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.85 });
    return { data: new Uint8Array(await blob.arrayBuffer()), mimeType: blob.type === "image/webp" ? "image/webp" : "image/jpeg", width, height };
  } finally {
    bitmap.close();
  }
}
