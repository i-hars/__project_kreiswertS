"use client";
// Live preview next to the offer form (wireframe "accordion + live preview"): shows while typing how the offer
// will read – title, place, quantity, technical specifications, material, price and delivery. Its picture area is the
// upload field of the cover photo (user decision 2026-12-06, "Bild:B"). The full preview with the publish check is a
// separate step (/my-offers/[id]/preview).
import { useRef, useState, type DragEvent } from "react";
import type { Locale } from "@/i18n/messages";
import type { PlatformMessages } from "@/i18n/platform";
import { formatAttributeValue, isUnknown, type AttributeValue } from "@/server/domain/attributes";
import { nameOf, withOtherName, type Catalogue } from "@/server/domain/catalogue";
import { DELIVERY_TERMS, type Comparator } from "@/server/domain/listing";
import { PHOTO_TYPES } from "@/server/domain/photo";
import { Facts, buttonPrimary, buttonSmall } from "@/components/ui/elements";
import { InfoIcon, MapPinIcon } from "@/components/ui/icons";
import type { Formatters } from "./format";
import { attributesOf, emptyAttribute, parseDecimal, type FormState } from "./offer-form-state";

type Props = {
  state: FormState;
  catalogue: Catalogue;
  site: { name: string; parkName: string | null; city: string };
  t: PlatformMessages;
  locale: Locale;
  format: Formatters;
  photo: CoverPhotoState;
  onPhotoChoose: (file: File) => void;
  onPhotoRemove: () => void;
};

/** What the picture area shows: the photo (stored or just chosen), whether that is saved yet, and a problem. */
export type CoverPhotoState = { url: string | null; unsaved: "added" | "removed" | null; error: string | null };

/** A number for display only: text that is not a number shows as unknown here, the form marks the field on saving. */
const shown = (value: string) => {
  const parsed = parseDecimal(value);
  return parsed == null || Number.isNaN(parsed) ? null : parsed;
};

export function OfferLivePreview({ state, catalogue, site, t, locale, format, photo, onPhotoChoose, onPhotoRemove }: Props) {
  const f = t.offerForm;
  const category = catalogue.categories.find((candidate) => String(candidate.id) === state.categoryId);
  const type = catalogue.types.find((candidate) => String(candidate.id) === state.typeId);
  const form = catalogue.forms.find((candidate) => String(candidate.id) === state.formId);
  const typeName = type ? withOtherName(nameOf(type, locale), type.key, state.typeOther.trim(), t.common.other) : null;
  const formName = form ? withOtherName(nameOf(form, locale), form.key, state.formOther.trim(), t.common.other) : null;
  const heading = state.title.trim() || [typeName, formName].filter(Boolean).join(" — ");
  const price = format.price({ priceMode: state.priceMode || null, priceAmount: shown(state.priceAmount), priceUnitKey: state.priceUnitKey || null, vatBasis: state.vatBasis, payer: null });
  const terms = DELIVERY_TERMS.filter((term) => state.delivery[term].on);

  const specs = attributesOf(state, catalogue)
    .map((definition) => {
      const entry = state.attributes[definition.key] ?? emptyAttribute;
      const numeric = definition.dataType !== "text" && definition.dataType !== "enum";
      const value: AttributeValue = {
        valueMin: numeric ? (shown(entry.min) ?? shown(entry.max)) : null,
        valueMax: definition.dataType === "range" && shown(entry.min) != null ? shown(entry.max) : null,
        comparator: definition.dataType === "number" && entry.comparator ? (entry.comparator as Comparator) : null,
        valueText: numeric ? null : entry.text.trim() || null,
      };
      return { definition, value };
    })
    .filter(({ definition, value }) => !isUnknown(value) || definition.critical)
    .map(({ definition, value }) => ({ label: nameOf(definition, locale), value: isUnknown(value) ? t.common.unknown : formatAttributeValue(definition, value, locale) }));

  return (
    // From 1024 px a narrow column next to the fields that stays in view; taller than the window → it scrolls itself.
    <aside
      className="scroll-thin grid gap-4 rounded-2xl border border-line bg-surface p-5 sm:p-6 lg:sticky lg:top-6 lg:col-span-4 lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto xl:col-span-3"
      aria-labelledby="live-preview"
    >
      <h2 id="live-preview" className="text-[1.375rem] leading-tight font-semibold tracking-[-0.01em]">
        {f.previewTitle}
      </h2>
      <CoverPhoto photo={photo} onChoose={onPhotoChoose} onRemove={onPhotoRemove} f={f} />
      {heading ? (
        <>
          <div>
            <p className="text-lg leading-snug font-semibold break-words text-balance">{heading}</p>
            <p className="mt-1 flex items-start gap-2 text-[13px]">
              <MapPinIcon size={15} className="mt-px" />
              {[site.parkName, site.city].filter(Boolean).join(", ")}
            </p>
          </div>
          <dl className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-x-4 gap-y-3 border-y border-line py-4 lg:grid-cols-[minmax(0,1fr)]">
            <div className="min-w-0">
              <dd className="text-lg leading-tight font-semibold tabular-nums">{format.quantity(shown(state.quantity), state.unitKey || null)}</dd>
              <dt className="text-[13px] text-muted">{t.search.available}</dt>
            </div>
            <div className="min-w-0">
              <dd className="text-lg leading-tight font-semibold break-words hyphens-auto">{format.frequency(state.frequency || null, state.recurrencePeriod || null)}</dd>
              <dt className="text-[13px] text-muted">{f.frequency}</dt>
            </div>
            <div className="col-span-2 min-w-0 lg:col-span-1">
              <dd className="text-lg leading-tight font-semibold tabular-nums">{price.main}</dd>
              <dt className="text-[13px] text-muted">{price.notes.length > 0 ? price.notes.join(" · ") : t.detail.price}</dt>
            </div>
          </dl>
          {specs.length > 0 && (
            <div>
              <h3 className="text-lg leading-tight font-semibold">{f.specs}</h3>
              <Facts rows={specs} layout="rail" />
            </div>
          )}
          <div>
            <h3 className="text-lg leading-tight font-semibold">{f.material}</h3>
            <Facts
              layout="rail"
              rows={[
                { label: t.detail.category, value: category ? nameOf(category, locale) : t.common.notStated },
                { label: t.detail.type, value: typeName ?? t.common.notStated },
                { label: t.detail.form, value: formName ?? t.common.notStated },
                { label: f.deliveryOptions, value: terms.length > 0 ? terms.map((term) => (term === "custom" ? t.detail.byArrangement : term.toUpperCase())).join(", ") : t.common.notStated },
              ]}
            />
          </div>
        </>
      ) : (
        <p className="text-[15px] text-pretty">{f.previewEmpty}</p>
      )}
      <p className="flex items-start gap-2 rounded-xl bg-mint px-3 py-2.5 text-[13px] leading-normal">
        <InfoIcon size={16} className="mt-px" />
        {f.previewNote}
      </p>
    </aside>
  );
}

/**
 * Upload field of the cover photo: without a photo a drop area with "Choose photo", with one the picture and
 * "Replace" / "Remove". The file goes to the server when the offer is saved (offer-form.tsx); a plain button opens the
 * hidden file input, so keyboard and screen reader reach it like any other button.
 */
function CoverPhoto({ photo, onChoose, onRemove, f }: { photo: CoverPhotoState; onChoose: (file: File) => void; onRemove: () => void; f: PlatformMessages["offerForm"] }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const pick = () => input.current?.click();
  const drop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    const file = event.dataTransfer.files[0];
    if (file) onChoose(file);
  };
  const small = `${buttonSmall} border border-line bg-surface text-ink hover:bg-mint`;
  return (
    <div className="grid gap-2">
      <input
        ref={input}
        type="file"
        accept={PHOTO_TYPES.join(",")}
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = ""; // the same file can be chosen again after a removal
          if (file) onChoose(file);
        }}
      />
      {photo.url ? (
        <>
          {/* a plain <img>: a stored photo needs the session cookie, a chosen one is a local blob: URL */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.url} alt={f.photoAlt} className="block aspect-[4/3] w-full rounded-xl bg-map object-cover" />
          <div className="flex flex-wrap gap-2">
            <button type="button" className={small} onClick={pick}>
              {f.photoReplace}
            </button>
            <button type="button" className={small} onClick={onRemove}>
              {f.photoRemove}
            </button>
          </div>
        </>
      ) : (
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={drop}
          className={`grid justify-items-center gap-2 rounded-xl border-[1.5px] border-dashed px-4 py-5 text-center transition-colors ${over ? "border-ink bg-mint" : "border-ink/60 bg-canvas"}`}
        >
          <p className="text-[15px] leading-snug font-semibold">{f.photoAdd}</p>
          <p id="cover-photo-hint" className="text-[13px] leading-normal text-pretty">
            {f.photoHint}
          </p>
          <button type="button" className={`${buttonPrimary} mt-1`} onClick={pick} aria-describedby="cover-photo-hint">
            {f.photoChoose}
          </button>
        </div>
      )}
      {photo.error && (
        <p role="alert" className="text-[13px] leading-normal font-medium text-danger">
          {photo.error}
        </p>
      )}
      {!photo.error && photo.unsaved && (
        <p role="status" className="text-[13px] leading-normal">
          {photo.unsaved === "added" ? f.photoUnsaved : f.photoRemoved}
        </p>
      )}
    </div>
  );
}
