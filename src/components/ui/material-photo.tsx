// Example pictures per material form, material category, legal status, side of an exchange and kind of company.
// Decision of 2026-11-28: own 3D renders (Blender, scripts/images/render.py) instead of stock photos, so no licence
// conditions apply. Every example picture shows the form, never the batch; an offer's own cover photo (user decision
// 2026-12-06, src/server/dal/offer-photos.ts) takes its place wherever MaterialPhoto gets one.
// `alt=""` because the text next to the picture names the form.
import Image from "next/image";
import type { ReactNode } from "react";
import { PackageIcon } from "./icons";

const KEYS = [
  "sheet", "granulate", "regrind", "film", "component", "mixed", "bales",
  "metals", "wood", "paper", "glass", "textiles", "minerals", "surplus", "electronics",
  "producer", "recycler", "logistics", "construction", "packaging", "pet-flakes",
] as const;

const PHOTOS = Object.fromEntries(KEYS.map((key) => [key, { src: `/images/renders/${key}.jpg`, width: 800, height: 600 }])) as Record<
  (typeof KEYS)[number],
  { src: string; width: number; height: number }
>;

export type PhotoKey = keyof typeof PHOTOS;

/** Public path of a photo, for places that build DOM nodes themselves (map popups). */
export const photoSrc = (key: PhotoKey): string => PHOTOS[key].src;

/** Photo per material form (keys of the catalogue in scripts/seed/reference.mjs). "other" and unknown forms have none. */
export const FORM_PHOTOS: Record<string, PhotoKey> = { sheet: "sheet", granulate: "granulate", regrind: "regrind", film: "film", component: "component", mixed: "mixed" };

/** Photo per legal status in the guide: waste → baled bottles, by-product → production offcut, end of waste → granulate. */
export const STATUS_PHOTOS = { waste: "bales", by_product: "sheet", end_of_waste: "granulate" } as const satisfies Record<string, PhotoKey>;

/** Photo per material category (keys of the catalogue); plastics shows its granulate. */
export const CATEGORY_PHOTOS: Record<string, PhotoKey> = {
  plastics: "granulate",
  metals: "metals",
  wood: "wood",
  paper: "paper",
  glass: "glass",
  textiles: "textiles",
  minerals: "minerals",
  surplus: "surplus",
  electronics: "electronics",
};

/** Picture per kind of company (company directory); "other" has none. */
export const INDUSTRY_PHOTOS: Record<string, PhotoKey> = { manufacturing: "producer", recycling: "recycler", packaging: "packaging", construction: "construction", logistics: "logistics" };

export function photoFor(key: PhotoKey) {
  return PHOTOS[key];
}

/** `sizes` = rendered width, so the browser loads a fitting file. */
export function StockPhoto({ photo, sizes, className = "" }: { photo: PhotoKey; sizes: string; className?: string }) {
  const { src, width, height } = PHOTOS[photo];
  return <Image src={src} alt="" width={width} height={height} sizes={sizes} className={`block rounded-xl bg-map object-cover ${className}`} />;
}

/**
 * Picture of a listing: the form picture for plastics (the form renders show plastics), the category picture for every
 * other category – a metal sheet must not look like a plastic one. Unknown category → the form picture.
 */
export function photoOfMaterial(form: string | null | undefined, category?: string | null): PhotoKey | undefined {
  if (category && category !== "plastics" && CATEGORY_PHOTOS[category]) return CATEGORY_PHOTOS[category];
  return FORM_PHOTOS[form ?? ""];
}

/** Address of the picture MaterialPhoto shows (own photo or example), null for the neutral tile – for PhotoViewer. */
export function materialPhotoSrc(form: string | null | undefined, category?: string | null, own?: string | null): string | null {
  if (own) return own;
  const photo = photoOfMaterial(form, category);
  return photo ? PHOTOS[photo].src : null;
}

/** The example pictures of up to three accepted forms (FormPhotos), without repeats. */
function formPhotoKeys(forms: (string | null | undefined)[], category?: string | null): PhotoKey[] {
  return [...new Set((forms.length > 0 ? forms : [null]).map((form) => photoOfMaterial(form, category)).filter((photo): photo is PhotoKey => Boolean(photo)))].slice(0, 3);
}

/** Addresses of the pictures FormPhotos shows – for PhotoViewer. */
export const formPhotoSrcs = (forms: (string | null | undefined)[], category?: string | null): string[] => formPhotoKeys(forms, category).map((key) => PHOTOS[key].src);

/**
 * Picture of an offer: its own cover photo (`photo`, a URL of the app) if it has one, otherwise the example picture of
 * its material form; forms without one get a neutral tile with an icon.
 */
export function MaterialPhoto({ form, category, photo: own, sizes, className = "" }: { form: string | null | undefined; category?: string | null; photo?: string | null; sizes: string; className?: string }) {
  // a plain <img>: the photo needs the session cookie, which the image optimiser of next/image would not send
  // eslint-disable-next-line @next/next/no-img-element
  if (own) return <img src={own} alt="" loading="lazy" decoding="async" className={`block rounded-xl bg-map object-cover ${className}`} />;
  const photo = photoOfMaterial(form, category);
  if (photo) return <StockPhoto photo={photo} sizes={sizes} className={className} />;
  return (
    <span aria-hidden="true" className={`grid place-items-center rounded-xl bg-mint ${className}`}>
      <PackageIcon size={28} />
    </span>
  );
}

/** Several form pictures side by side in one frame (a request accepting more than one form); `children` overlays
 *  the frame, e.g. the "wanted" band. Forms without a picture are left out; none left → neutral tile. */
export function FormPhotos({ forms, category, sizes, className = "", children }: { forms: (string | null | undefined)[]; category?: string | null; sizes: string; className?: string; children?: ReactNode }) {
  const photos = formPhotoKeys(forms, category);
  return (
    <span aria-hidden="true" className={`relative grid overflow-hidden rounded-xl bg-mint ${className}`} style={{ gridTemplateColumns: `repeat(${Math.max(photos.length, 1)}, minmax(0, 1fr))` }}>
      {photos.length === 0 && <PackageIcon size={28} className="flex-none place-self-center" />}
      {photos.map((photo) => (
        <Image key={photo} src={PHOTOS[photo].src} alt="" width={PHOTOS[photo].width} height={PHOTOS[photo].height} sizes={sizes} className="block size-full object-cover" />
      ))}
      {children}
    </span>
  );
}
