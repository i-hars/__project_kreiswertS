import { requireSite } from "@/server/access";
import { api, readId, readJson } from "@/server/http";
import { limitPhotoUploads, removeOfferPhoto, setOfferPhoto } from "@/server/dal/offer-photos";
import { PHOTO_UPLOAD_MAX_BYTES, photoUpload } from "@/server/validation/offers";

type Context = { params: Promise<{ id: string }> };

/** PUT /api/my/offers/[id]/photo – add or replace the cover photo of an own offer ({ data: base64 }, JPG/PNG/WebP ≤ 5 MB). */
export function PUT(request: Request, { params }: Context) {
  return api(request, "PUT /api/my/offers/[id]/photo", async ({ viewer }) => {
    const id = await readId(params);
    // before reading up to 7 MB: a guest or the administrator is turned away, a site over its hourly limit too
    limitPhotoUploads(requireSite(viewer).site.id);
    const { data } = await readJson(request, photoUpload, PHOTO_UPLOAD_MAX_BYTES);
    return setOfferPhoto(viewer, id, data);
  });
}

/** DELETE /api/my/offers/[id]/photo – remove it; the example picture of the material form shows again. */
export function DELETE(request: Request, { params }: Context) {
  return api(request, "DELETE /api/my/offers/[id]/photo", async ({ viewer }) => removeOfferPhoto(viewer, await readId(params)));
}
