// Data Access Layer: the cover photo of an offer (user decision 2026-12-06). Upload and replace only for the owning
// site; removing is always allowed to the owner (it only lowers exposure). The picture itself is shown to exactly
// those who may see the offer (same rules as getOffer). Closing an offer deletes its photo (closeOffer).
import "server-only";
import { and, eq } from "drizzle-orm";
import { AccessError, RuleError, requireAccount, requireBrowse, requireSite, siteIdOf, type Viewer } from "../access";
import { db } from "../db/client";
import { offerPhotos, offers, sites } from "../db/schema";
import { MAX_PHOTO_BYTES, MAX_PHOTO_UPLOADS_PER_HOUR, UnreadablePhoto, offerPhotoUrl, sniffPhoto } from "../domain/photo";
import { effectiveOfferStatus, type OfferStatus } from "../domain/status";
import { reencodePhoto } from "../images";

const HOUR = 60 * 60 * 1000;
/** Re-encodings at the same time; more are answered with 429 instead of queueing CPU work (security review). */
const MAX_PARALLEL = 2;

// ponytail: counters in memory – right for the one server process of the prototype; several instances would need a
// shared store (table or Redis) for the hourly limit.
const uploads = new Map<number, number[]>();
let running = 0;

/**
 * Hourly limit of uploads per site, checked before the body (up to 7 MB) is read. Counts every attempt, so a site
 * cannot keep the server busy with pictures that fail late either.
 */
export function limitPhotoUploads(siteId: number, now = Date.now()): void {
  const recent = (uploads.get(siteId) ?? []).filter((time) => now - time < HOUR);
  if (recent.length >= MAX_PHOTO_UPLOADS_PER_HOUR) throw new AccessError("RATE_LIMITED", { reason: "PHOTO_RATE_LIMITED" });
  recent.push(now);
  uploads.set(siteId, recent);
}

/** Own offer of the viewer's site, or NOT_FOUND – a foreign or missing offer looks the same. */
async function ownOffer(viewer: Viewer, offerId: number) {
  const { site } = requireSite(viewer);
  const [offer] = await db.select({ status: offers.status }).from(offers).where(and(eq(offers.id, offerId), eq(offers.siteId, site.id)));
  if (!offer) throw new AccessError("NOT_FOUND");
  return { site, offer };
}

/** Store (or replace) the photo of an own offer – the same rules as updateOffer. Only a re-encoded picture is kept. */
export async function setOfferPhoto(viewer: Viewer, offerId: number, base64: string): Promise<{ photo: string }> {
  const { site, offer } = await ownOffer(viewer, offerId);
  if (site.status === "declined") throw new AccessError("NOT_VERIFIED");
  if (offer.status === "closed") throw new AccessError("CONFLICT", { reason: "CLOSED" });
  // a site under review works on drafts only
  if (site.status !== "verified" && offer.status !== "draft") throw new AccessError("NOT_VERIFIED");
  const bytes = new Uint8Array(Buffer.from(base64, "base64"));
  if (bytes.byteLength > MAX_PHOTO_BYTES) throw new RuleError([{ field: "photo", code: "PHOTO_TOO_LARGE" }]);
  const format = sniffPhoto(bytes);
  if (!format) throw new RuleError([{ field: "photo", code: "PHOTO_TYPE" }]);
  if (running >= MAX_PARALLEL) throw new AccessError("RATE_LIMITED", { reason: "PHOTO_BUSY" });
  running++;
  let photo;
  try {
    photo = await reencodePhoto(bytes, format);
  } catch (error) {
    if (error instanceof UnreadablePhoto) throw new RuleError([{ field: "photo", code: "PHOTO_UNREADABLE" }]);
    throw error;
  } finally {
    running--;
  }
  const storedAt = new Date();
  await db
    .insert(offerPhotos)
    .values({ offerId, ...photo, storedAt })
    .onConflictDoUpdate({ target: offerPhotos.offerId, set: { ...photo, storedAt } });
  return { photo: offerPhotoUrl(offerId, storedAt.getTime()) };
}

/** Remove the photo of an own offer, in every state; the example picture of its material form shows again. */
export async function removeOfferPhoto(viewer: Viewer, offerId: number): Promise<{ photo: null }> {
  await ownOffer(viewer, offerId);
  await db.delete(offerPhotos).where(eq(offerPhotos.offerId, offerId));
  return { photo: null };
}

/**
 * The stored picture for GET /api/offers/[id]/photo. The owner sees it in every state; everybody else only while the
 * offer itself is visible to them (getOffer): an active, unexpired listing of a verified site, for verified members
 * and the administrator. No photo, no access and no offer all look the same: NOT_FOUND. The picture itself is read
 * only after the check, so a refused request costs no transfer of image data.
 */
export async function getOfferPhoto(viewer: Viewer, offerId: number): Promise<{ data: Uint8Array; mimeType: string }> {
  requireAccount(viewer); // before any query, as in getOffer
  const [row] = await db
    .select({ siteId: offers.siteId, status: offers.status, expiresAt: offers.expiresAt, verificationStatus: sites.verificationStatus })
    .from(offerPhotos)
    .innerJoin(offers, eq(offerPhotos.offerId, offers.id))
    .innerJoin(sites, eq(offers.siteId, sites.id))
    .where(eq(offerPhotos.offerId, offerId));
  if (!row || row.siteId !== siteIdOf(viewer)) {
    requireBrowse(viewer);
    if (!row || row.verificationStatus !== "verified" || effectiveOfferStatus(row.status as OfferStatus, row.expiresAt) !== "active") {
      throw new AccessError("NOT_FOUND");
    }
  }
  const [photo] = await db.select({ data: offerPhotos.data, mimeType: offerPhotos.mimeType }).from(offerPhotos).where(eq(offerPhotos.offerId, offerId));
  if (!photo) throw new AccessError("NOT_FOUND"); // removed in between
  return photo;
}
