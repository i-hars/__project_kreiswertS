import { api, readId } from "@/server/http";
import { getOfferPhoto } from "@/server/dal/offer-photos";

/**
 * GET /api/offers/[id]/photo – the cover photo of an offer, for whoever may see the offer (getOfferPhoto). The URL
 * carries the time of the upload (?v=…), so a replaced photo is a new address and the browser may keep this one.
 */
export function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return api(request, "GET /api/offers/[id]/photo", async ({ viewer }) => {
    const photo = await getOfferPhoto(viewer, await readId(params));
    return new Response(new Uint8Array(photo.data), {
      headers: {
        "Content-Type": photo.mimeType,
        "Cache-Control": "private, max-age=3600",
        // nosniff and a sandbox CSP come from next.config.ts (a header set here would be overwritten there)
      },
    });
  });
}
