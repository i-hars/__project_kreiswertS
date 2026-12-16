// Filters of the request search (L2-002): a plain GET form like the offer search, so the URL carries the whole
// state and "Search wider area" is the same URL with another scope. Type and form find requests that accept them.
// A column next to the map like the offer list (user 2026-12-16): each group's name above its fields.
import Link from "next/link";
import type { ReactNode } from "react";
import type { Locale } from "@/i18n/messages";
import type { PlatformMessages } from "@/i18n/platform";
import { nameOf, type Catalogue } from "@/server/domain/catalogue";
import { FREQUENCIES, RADIUS_STEPS_KM } from "@/server/domain/listing";
import type { RequestSearchQuery } from "@/server/validation/requests";
import { DEMO } from "@/lib/demo";
import { buttonPrimary, linkClass } from "@/components/ui/elements";
import { Choice, Field, Select } from "@/components/ui/form";
import { SearchIcon } from "@/components/ui/icons";

/** Query string of a request search without empty values and defaults. */
export function requestParamsOf(query: RequestSearchQuery, overrides: Partial<Record<keyof RequestSearchQuery, string | number | undefined>> = {}): string {
  const merged: Record<string, string | number | undefined> = { ...query, ...overrides };
  if (merged.scope === "park") delete merged.radiusKm;
  if (merged.limit === 50) delete merged.limit;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(merged)) if (value !== undefined && value !== "") params.set(key, String(value));
  return params.toString();
}

type Props = {
  action: string;
  query: RequestSearchQuery;
  catalogue: Catalogue;
  parks: { id: number; name: string; city: string }[];
  t: PlatformMessages;
  locale: Locale;
  hasOwnPark: boolean;
};

export function RequestFilters({ action, query, catalogue, parks, t, locale, hasOwnPark }: Props) {
  const s = t.search;
  const r = t.requestSearch;
  const enabled = catalogue.categories.filter((category) => category.enabled);
  const ids = new Set((query.categoryId ? enabled.filter((category) => category.id === query.categoryId) : enabled).map((category) => category.id));
  const types = catalogue.types.filter((type) => ids.has(type.categoryId));
  const forms = catalogue.forms.filter((form) => ids.has(form.categoryId));
  const group = (id: string, legend: string, children: ReactNode, divider = false) => (
    <div role="group" aria-labelledby={id} className={`grid gap-y-2 ${divider ? "border-t border-line pt-3" : ""}`}>
      <p id={id} className="text-[13px] leading-tight font-semibold">
        {legend}
      </p>
      <div className="grid min-w-0 gap-1.5">{children}</div>
    </div>
  );
  return (
    <form key={requestParamsOf(query)} method="get" action={`${DEMO.basePath}${action}`} className="scroll-thin grid max-h-[360px] gap-1.5 overflow-y-auto rounded-2xl border border-line bg-surface p-2.5 shadow-[0_1px_2px_rgb(16_32_24/0.025)] [&_label]:text-[11px] [&_select]:h-8 [&_select]:text-[12px] [&_input:not([type=radio])]:h-8 [&_input:not([type=radio])]:text-[12px] [&_input[type=radio]]:size-4 [&_button]:h-9 [&_button]:text-[12px]" aria-label={s.filters}>
      {query.categoryId != null && <input type="hidden" name="categoryId" value={query.categoryId} />}
      {group(
        "filter-scope",
        s.scope,
        <>
          <div className="grid grid-cols-2 gap-x-3 gap-y-2">
            <Choice id="scope-park" type="radio" name="scope" value="park" defaultChecked={query.scope === "park"} label={s.scopePark} />
            <Choice id="scope-radius" type="radio" name="scope" value="radius" defaultChecked={query.scope === "radius"} label={s.scopeRadius} />
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-3">
            <Field id="parkId" label={s.park}>
              <Select id="parkId" name="parkId" defaultValue={query.parkId ?? ""}>
                <option value="">{hasOwnPark ? s.scopePark : s.parkChoose}</option>
                <option value="all">{t.common.all}</option>
                {parks.map((park) => (
                  <option key={park.id} value={park.id}>
                    {park.name}, {park.city}
                  </option>
                ))}
              </Select>
            </Field>
            <Field id="radiusKm" label={`${s.radius} (${t.common.straightLine})`}>
              <Select id="radiusKm" name="radiusKm" defaultValue={query.radiusKm}>
                {RADIUS_STEPS_KM.map((km) => (
                  <option key={km} value={km}>
                    {km} km
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </>,
      )}

      {group(
        "filter-more",
        s.filters,
        // `items-end` keeps the fields on one line when a label needs two lines
        <div className="grid grid-cols-2 items-end gap-3">
          <Field id="typeId" label={r.acceptsType}>
            <Select id="typeId" name="typeId" defaultValue={query.typeId ?? ""}>
              <option value="">{t.common.all}</option>
              {types.map((type) => (
                <option key={type.id} value={type.id}>
                  {nameOf(type, locale)}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="formId" label={r.acceptsForm}>
            <Select id="formId" name="formId" defaultValue={query.formId ?? ""}>
              <option value="">{t.common.all}</option>
              {forms.map((form) => (
                <option key={form.id} value={form.id}>
                  {nameOf(form, locale)}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="frequency" label={t.requestDetail.frequency} className="col-span-2">
            <Select id="frequency" name="frequency" defaultValue={query.frequency ?? ""}>
              <option value="">{r.anyFrequency}</option>
              {FREQUENCIES.map((frequency) => (
                <option key={frequency} value={frequency}>
                  {t.labels.frequency[frequency]}
                </option>
              ))}
            </Select>
          </Field>
        </div>,
        true,
      )}

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <button type="submit" className={buttonPrimary}>
          <SearchIcon size={18} />
          {r.apply}
        </button>
        <Link href={action} className={`${linkClass} text-[15px]`}>
          {t.common.resetFilters}
        </Link>
      </div>
    </form>
  );
}
