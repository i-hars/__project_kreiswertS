// Result card of an offer (L1-015): the same in the search list, on the map, on site profiles and under My offers.
// Shows only what the server put into the card projection (src/server/dal/offer-view.ts).
import Link from "next/link";
import type { ReactNode } from "react";
import type { Locale } from "@/i18n/messages";
import type { PlatformMessages } from "@/i18n/platform";
import { nameOf } from "@/server/domain/catalogue";
import { deliveryMode } from "@/server/domain/delivery";
import type { Origin } from "@/server/domain/listing";
import type { OfferCard as OfferCardData } from "@/server/dal/offer-view";
import { Badge } from "@/components/ui/elements";
import { ArrowRightIcon, BuildingIcon, CalendarIcon, MapPinIcon, RefreshIcon, TruckIcon } from "@/components/ui/icons";
import { offerPath, sitePath } from "@/components/layout/links";
import { MaterialPhoto } from "@/components/ui/material-photo";
import type { Formatters } from "./format";

type Props = {
  offer: OfferCardData;
  t: PlatformMessages;
  locale: Locale;
  format: Formatters;
  /** Link of the title; default: the offer detail page. */
  href?: string;
  /** Hide the distance where there is no searching site (My offers, the administrator). */
  showDistance?: boolean;
  /** Buttons or extra lines under the card (My offers). */
  footer?: ReactNode;
  headingLevel?: 2 | 3 | 4;
  /** "row" (offer list only): from 1024 px one full-width row with fixed columns – image, title, the three facts,
   *  details – so the same fact sits at the same place in every row. Below that the card as everywhere else. */
  /** "split" (matches list only): from 1024 px title and facts left, details right, footer below both. */
  layout?: "card" | "row" | "split";
  /** Reveal the public material description on hover/focus in the searchable offers list. */
  interactivePreview?: boolean;
};

export function OfferCard({
  offer,
  t,
  locale,
  format,
  href,
  showDistance = true,
  footer,
  headingLevel = 3,
  layout = "card",
  interactivePreview = false,
}: Props) {
  const row = layout === "row";
  const split = layout === "split";
  const Heading = `h${headingLevel}` as "h2" | "h3" | "h4";
  const price = format.price(offer);
  const material = [offer.type && nameOf(offer.type, locale), offer.form && nameOf(offer.form, locale)].filter(Boolean).join(" · ");
  const collects = offer.deliveryTerms.some((term) => deliveryMode(term) === "collection");
  const delivers = offer.deliveryTerms.some((term) => deliveryMode(term) === "delivered");
  const handover = [collects && t.search.deliveryCollection, delivers && t.search.deliveryDelivered].filter(Boolean).join(" · ");

  return (
    <article
      className={`group relative grid gap-4 rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_2px_rgb(16_32_24/0.03)] transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-highlight/50 hover:shadow-[0_14px_32px_rgb(16_32_24/0.12)] hover:z-20 focus-within:z-20 motion-reduce:transition-none sm:grid-cols-[7.5rem_minmax(0,1fr)] sm:p-5 ${
        row ? "lg:grid-cols-[7.5rem_minmax(0,1.2fr)_minmax(0,1.4fr)_minmax(0,1.3fr)] lg:items-start lg:gap-x-7" : ""
      }`}
    >
      <MaterialPhoto
        form={offer.form?.key}
        category={offer.category?.key}
        sizes="120px"
        className="hidden h-[5.625rem] w-[7.5rem] transition-transform duration-300 group-hover:scale-[1.04] motion-reduce:transition-none sm:grid"
      />
      {/* row: the three blocks below become columns of the article */}
      <div className={`grid min-w-0 gap-3 ${row ? "lg:contents" : split ? "lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start lg:gap-x-7" : ""}`}>
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <Heading className={`leading-snug font-semibold text-balance break-words ${headingLevel === 4 ? "text-base" : "text-lg"}`}>
              <Link href={href ?? offerPath(offer.id)} className="rounded hover:underline">
                {offer.title}
              </Link>
            </Heading>
            <p className="mt-0.5 text-[13px] text-muted">
              {material || t.common.notStated} · <span translate="no" className="whitespace-nowrap">{offer.ref}</span>
            </p>
          </div>
          <div className="flex flex-none flex-wrap items-center gap-1.5">
            {offer.urgent && offer.status === "active" && (
              <Badge tone="attention" icon={<CalendarIcon size={14} />}>
                {t.search.urgent}
              </Badge>
            )}
            {offer.status !== "active" && <Badge tone={offer.status === "draft" ? "outline" : "attention"}>{t.labels.offerStatus[offer.status]}</Badge>}
            {offer.provenance === "synthetic" && <Badge tone="outline">{t.common.demo}</Badge>}
          </div>
        </div>

        <dl className={`grid min-w-0 gap-x-6 gap-y-2 text-[15px] sm:grid-cols-3 ${row ? "lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1.2fr)] lg:gap-x-4" : ""}`}>
          <div className="min-w-0">
            <dt className="text-[13px] text-muted">{t.search.available}</dt>
            <dd className="font-semibold tabular-nums">{format.quantity(offer.quantity, offer.unitKey)}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[13px] text-muted">{t.detail.price}</dt>
            <dd className="font-semibold tabular-nums">{price.main}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[13px] text-muted">{t.offerForm.frequency}</dt>
            <dd className="font-semibold break-words hyphens-auto">{format.frequency(offer.frequency, offer.recurrencePeriod)}</dd>
          </div>
        </dl>

        <ul className={`grid min-w-0 gap-1.5 text-[13px] leading-normal ${split ? "lg:col-start-2 lg:row-span-2 lg:row-start-1" : ""}`}>
          {offer.frequency === "recurring" && offer.recurrenceQuantity != null && (
            <li className="flex items-start gap-2">
              <RefreshIcon size={15} className="mt-px flex-none" />
              <span>
                {t.search.expected}: {format.quantity(offer.recurrenceQuantity, offer.unitKey)} {offer.recurrencePeriod ? t.labels.period[offer.recurrencePeriod as keyof typeof t.labels.period] : ""}
              </span>
            </li>
          )}
          <li className="flex items-start gap-2">
            <TruckIcon size={15} className="mt-px flex-none" />
            <span>
              {handover || t.common.notStated}
              {offer.deliveryTerms.length > 0 && ` (${offer.deliveryTerms.filter((term) => term !== "custom").map((term) => term.toUpperCase()).join(", ") || t.detail.byArrangement})`}
            </span>
          </li>
          {offer.collectionUntil && (
            <li className="flex items-start gap-2">
              <CalendarIcon size={15} className="mt-px flex-none" />
              <span>
                {t.search.collectBy} {format.date(offer.collectionUntil)}
              </span>
            </li>
          )}
          <li className="flex items-start gap-2">
            <BuildingIcon size={15} className="mt-px flex-none" />
            <span className="min-w-0 break-words">
              {offer.site.companyName} – {offer.site.name}
              {offer.origin && ` · ${t.labels.origin[offer.origin as Origin] ?? offer.origin}`}
            </span>
          </li>
          <li className="flex items-start gap-2">
            <MapPinIcon size={15} className="mt-px flex-none" />
            <span>
              {[offer.site.parkName, offer.site.city].filter(Boolean).join(", ")}
              {showDistance && ` · ${format.distance(offer.distanceKm, offer.hasLocation)}`}
            </span>
          </li>
        </ul>
        {row && footer ? <div className="lg:col-span-3 lg:col-start-2">{footer}</div> : split && footer ? <div className="grid gap-3 lg:col-span-2">{footer}</div> : footer}
      </div>
      {interactivePreview && (
        <div
          data-offer-preview
          className="mt-1 overflow-hidden transition-[max-height,opacity,transform] duration-300 motion-reduce:transition-none md:absolute md:inset-x-5 md:top-[calc(100%-1.25rem)] md:z-30 md:mt-0 md:max-h-0 md:translate-y-1 md:opacity-0 md:invisible md:group-hover:max-h-40 md:group-hover:translate-y-0 md:group-hover:opacity-100 md:group-hover:visible md:group-focus-within:max-h-40 md:group-focus-within:translate-y-0 md:group-focus-within:opacity-100 md:group-focus-within:visible"
        >
          <div className="rounded-2xl border border-line bg-surface p-4 shadow-[0_18px_40px_rgb(16_32_24/0.16)] sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold tracking-[0.12em] text-highlight uppercase">{t.detail.overview}</p>
                <p className="mt-1 line-clamp-2 max-w-[72ch] text-[13px] leading-relaxed text-muted">
                  {offer.description || `${material || offer.title} · ${offer.site.companyName}`}
                </p>
              </div>
              <Link
                href={sitePath(offer.site.id)}
                className="inline-flex min-h-9 flex-none items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold text-ink transition-colors hover:bg-mint focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none"
              >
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
