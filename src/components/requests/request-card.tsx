// Result card of a material request (L2-002): the same in the request search, under My requests and on the
// dashboard. Shows only what the server put into the card projection (src/server/dal/request-view.ts).
import type { PreviewPlacement } from "@/lib/preview-placement";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Locale } from "@/i18n/messages";
import type { PlatformMessages } from "@/i18n/platform";
import { nameOf, type Catalogue } from "@/server/domain/catalogue";
import type { ClosureReason } from "@/server/domain/listing";
import type { RequestCard as RequestCardData } from "@/server/dal/request-view";
import { Badge } from "@/components/ui/elements";
import { ArrowRightIcon, BuildingIcon, CalendarIcon, LayersIcon, MapPinIcon, SearchIcon, TruckIcon } from "@/components/ui/icons";
import { FormPhotos, formPhotoSrcs } from "@/components/ui/material-photo";
import { PhotoViewer } from "@/components/ui/photo-viewer";
import { InterestButton } from "@/components/interests/interest-button";
import { requestPath, sitePath } from "@/components/layout/links";
import type { Formatters } from "@/components/offers/format";
import { deliveryList, maxPrice, names } from "./format-request";

type Props = {
  request: RequestCardData;
  t: PlatformMessages;
  locale: Locale;
  format: Formatters;
  catalogue: Pick<Catalogue, "units">;
  /** Hide the distance where there is no searching site (My requests). */
  showDistance?: boolean;
  /** Extra line in the badge row, e.g. the comparison result. */
  badge?: ReactNode;
  footer?: ReactNode;
  interestOfferId?: number;
  headingLevel?: 2 | 3 | 4;
  /** "row" (request list only): from 1024 px one full-width row with fixed columns – title, the three facts,
   *  details – so the same fact sits at the same place in every row. "split" (matches list only): from 1024 px
   *  title and facts left, details right, footer below both. Below 1024 px both are the card as everywhere else.
   *  "compact" (My requests): the card with smaller spacing. */
  layout?: "card" | "row" | "split" | "compact";
  /** Show the request's details in an overlay on hover/focus. */
  interactivePreview?: boolean;
  /** Where the overlay opens per breakpoint (src/lib/preview-placement.ts). */
  previewMd?: PreviewPlacement;
  previewLg?: PreviewPlacement;
  previewXl?: PreviewPlacement;
};

export function RequestCard({ request, t, locale, format, catalogue, showDistance = true, badge, footer, interestOfferId, headingLevel = 3, layout = "card", interactivePreview = false, previewMd = "below", previewLg = "below", previewXl = "below" }: Props) {
  const row = layout === "row";
  const split = layout === "split";
  const compact = layout === "compact";
  const Heading = `h${headingLevel}` as "h2" | "h3" | "h4";
  const c = t.requestCard;
  const types = names(request.types, locale, t.common.notStated);
  const forms = names(request.forms, locale, c.anyForm);
  const details = (
    <ul className={`grid min-w-0 gap-1.5 text-[13px] leading-normal ${split ? "lg:col-start-2 lg:row-span-2 lg:row-start-1" : ""}`}>
      <li className="flex items-start gap-2">
        <LayersIcon size={15} className="mt-px flex-none" />
        <span className={`min-w-0 ${interactivePreview ? "" : "break-words"}`}>
          {c.accepts}: {forms}
          {request.minLot != null && ` · ${c.minLot} ${format.quantity(request.minLot, request.unitKey)}`}
        </span>
      </li>
      {request.deliveryTerms.length > 0 && (
        <li className="flex items-start gap-2">
          <TruckIcon size={15} className="mt-px flex-none" />
          <span>{deliveryList(request.deliveryTerms, t)}</span>
        </li>
      )}
      {request.neededUntil && (
        <li className="flex items-start gap-2">
          <CalendarIcon size={15} className="mt-px flex-none" />
          <span>{c.neededBy} {format.date(request.neededUntil)}</span>
        </li>
      )}
      {!interactivePreview && (
        <li className="flex items-start gap-2">
          <BuildingIcon size={15} className="mt-px flex-none" />
          <span className="min-w-0 break-words">{request.site.companyName} – {request.site.name}</span>
        </li>
      )}
      <li className="flex items-start gap-2">
        <MapPinIcon size={15} className="mt-px flex-none" />
        <span>
          {[request.site.parkName, request.site.city].filter(Boolean).join(", ")}
          {showDistance && ` · ${format.distance(request.distanceKm, request.hasLocation)}`}
        </span>
      </li>
    </ul>
  );

  return (
    <article
      data-preview-md={previewMd}
      data-preview-lg={previewLg}
      data-preview-xl={previewXl}
      className={compact
      ? "group grid gap-3 rounded-2xl border border-line bg-surface p-3 transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-highlight/50 hover:shadow-[0_10px_24px_rgb(16_32_24/0.10)] motion-reduce:transition-none sm:grid-cols-[7.5rem_minmax(0,1fr)] sm:p-4"
      : interactivePreview
      ? "group group/preview relative h-full grid grid-cols-1 gap-3 rounded-2xl border border-line bg-surface p-3 shadow-[0_1px_2px_rgb(16_32_24/0.03)] transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-highlight/50 hover:shadow-[0_14px_32px_rgb(16_32_24/0.12)] hover:z-20 focus-within:z-20 motion-reduce:transition-none sm:p-4"
      : "group grid gap-4 rounded-2xl border border-line bg-surface p-4 transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-1 hover:border-highlight/50 hover:shadow-[0_16px_36px_rgb(16_32_24/0.12)] focus-within:-translate-y-1 focus-within:border-highlight/50 focus-within:shadow-[0_16px_36px_rgb(16_32_24/0.12)] motion-reduce:transition-none sm:grid-cols-[7.5rem_minmax(0,1fr)] sm:p-5"}>
      {/* Pictures of all accepted forms with a "wanted" band (decision of 2026-11-28, preview Gesuch:B): same frame as
          the offer card, but the band says the material is sought, not available. */}
      {/* a click on the thumbnail shows the pictures larger (user 2026-12-10, "Material Request → thumbnail clickable") */}
      <PhotoViewer
        photos={formPhotoSrcs(request.forms.map((form) => form.key), request.category?.key).map((src) => ({ src, caption: t.common.formExample }))}
        title={request.title}
        label={`${t.common.enlargePhoto}: ${request.title}`}
        closeLabel={t.common.closeView}
        zoomInLabel={t.common.zoomIn}
        zoomOutLabel={t.common.zoomOut}
        resetLabel={t.common.resetZoom}
        linkHref={requestPath(request.id)}
        className={interactivePreview ? "h-28 w-full overflow-hidden" : "hidden h-[5.625rem] w-[7.5rem] sm:block"}
      >
        <FormPhotos forms={request.forms.map((form) => form.key)} category={request.category?.key} sizes={interactivePreview ? "(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw" : "120px"} className="size-full">
          <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-brand py-0.5 text-[13px] font-semibold text-white">
            <SearchIcon size={13} strokeWidth={2.2} />
            {c.wanted}
          </span>
        </FormPhotos>
      </PhotoViewer>
      <div
        className={`grid min-w-0 gap-3 ${
          row ? "lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.4fr)_minmax(0,1.3fr)] lg:items-start lg:gap-x-7" : split ? "lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start lg:gap-x-7" : ""
        }`}
      >
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <Heading className={interactivePreview ? "overflow-hidden text-[15px] leading-snug font-semibold" : `leading-snug font-semibold text-balance break-words ${headingLevel === 4 ? "text-base" : "text-lg"}`}>
            <Link href={requestPath(request.id)} className={interactivePreview ? "block truncate rounded whitespace-nowrap hover:underline" : "rounded hover:underline"}>
              {request.title}
            </Link>
          </Heading>
          <p className={interactivePreview ? "mt-0.5 truncate whitespace-nowrap text-[12px] text-muted" : "mt-0.5 text-[13px] text-muted"}>
            {types} · <span translate="no">{request.ref}</span>
          </p>
        </div>
        <div className="flex flex-none flex-wrap items-center gap-1.5">
          <InterestButton kind="request" id={request.id} ownerId={request.site.id} categoryId={request.category?.id ?? null} unitKey={request.unitKey} status={request.status} otherId={interestOfferId} />
          {badge}
          {request.status !== "active" && <Badge tone={request.status === "draft" ? "outline" : "attention"}>{t.labels.offerStatus[request.status]}</Badge>}
          {request.closureReason && <Badge tone="outline">{t.l2labels.closureReason[request.closureReason as ClosureReason]}</Badge>}
          {request.provenance === "synthetic" && <Badge tone="outline">{t.common.demo}</Badge>}
        </div>
      </div>

      <dl className={`grid min-w-0 gap-y-2 ${interactivePreview ? "grid-cols-2 gap-x-4 text-[13px]" : "gap-x-6 text-[15px] sm:grid-cols-3"} ${row ? "lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.1fr)_minmax(0,1.1fr)] lg:gap-x-4" : ""}`}>
        <div className="min-w-0">
          <dt className="text-[13px] text-muted">{c.needed}</dt>
          <dd className="font-semibold tabular-nums">{format.quantity(request.quantity, request.unitKey)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-[13px] text-muted">{t.requestDetail.frequency}</dt>
          <dd className="font-semibold break-words hyphens-auto">{format.frequency(request.frequency, request.recurrencePeriod)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-[13px] text-muted">{c.maxPrice}</dt>
          <dd className="font-semibold tabular-nums">{maxPrice(request.maxPriceAmount, request.maxPriceUnitKey, locale, t, catalogue)}</dd>
        </div>
      </dl>

      {!interactivePreview && details}
        {(row || split) && footer ? <div className={row ? "lg:col-span-3" : "lg:col-span-2"}>{footer}</div> : footer}
      </div>
      {interactivePreview && (
        <div
          data-request-preview
          className="mt-1 overflow-hidden rounded-2xl border border-line bg-surface p-4 shadow-[0_18px_40px_rgb(16_32_24/0.16)] transition-[max-height,opacity,visibility,transform] duration-300 ease-out motion-reduce:transition-none sm:p-5 md:absolute md:inset-x-5 md:top-[calc(100%-1.25rem)] md:z-30 md:mt-0 md:max-h-0 md:translate-y-1 md:opacity-0 md:invisible md:group-hover/preview:max-h-[40rem] md:group-hover/preview:translate-y-0 md:group-hover/preview:opacity-100 md:group-hover/preview:visible md:group-hover/preview:delay-1000 md:group-focus-within/preview:max-h-[40rem] md:group-focus-within/preview:translate-y-0 md:group-focus-within/preview:opacity-100 md:group-focus-within/preview:visible md:group-focus-within/preview:delay-0"
        >
          <div className="grid gap-4 border-t border-line pt-4">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold tracking-[0.12em] text-highlight uppercase">{t.detail.overview}</p>
              <p className="mt-1 text-[13px] leading-relaxed text-muted">{request.title}</p>
            </div>
            <dl className="grid gap-x-5 gap-y-2 text-[13px] sm:grid-cols-2">
              <div><dt className="text-muted">{t.detail.category}</dt><dd className="font-semibold">{request.category ? nameOf(request.category, locale) : t.common.notStated}</dd></div>
              <div><dt className="text-muted">{t.detail.type}</dt><dd className="font-semibold">{types}</dd></div>
              <div><dt className="text-muted">{t.detail.form}</dt><dd className="font-semibold">{forms}</dd></div>
            </dl>
            {details}
            <div className="grid justify-items-start gap-2 border-t border-line pt-3">
              <p className="text-[13px] font-semibold">{request.site.companyName} – {request.site.name}</p>
              <Link href={sitePath(request.site.id)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold text-ink transition-colors hover:bg-mint focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none">
                {t.map.viewCompany}
                <ArrowRightIcon size={15} className="transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}
