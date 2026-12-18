// Material categories (wireframe "Material categories"): enabled categories link to the offer filter; later categories
// remain informational. The list comes from the catalogue – enabling a category is data, not code.
import type { Locale } from "@/i18n/messages";
import type { PlatformMessages } from "@/i18n/platform";
import { nameOf, type CatalogueCategory } from "@/server/domain/catalogue";
import { Badge } from "@/components/ui/elements";
import { PackageIcon } from "@/components/ui/icons";
import { CATEGORY_PHOTOS, StockPhoto } from "@/components/ui/material-photo";
import { SlowCategoryLink } from "./slow-category-link";

type Props = {
  categories: CatalogueCategory[];
  t: PlatformMessages;
  locale: Locale;
  /** "chips": the compact form for the offer search above the filters. */
  variant?: "tiles" | "chips";
  selectedCategoryId?: number;
  categoryHref?: (categoryId: number) => string;
};

export function CategoryTiles({ categories, t, locale, variant = "tiles", selectedCategoryId, categoryHref }: Props) {
  const badge = (category: CatalogueCategory) => (category.enabled ? <Badge tone="solid">{t.search.initialScope}</Badge> : <Badge tone="outline">{t.search.later}</Badge>);
  if (variant === "chips") {
    // Decision of 2026-11-28 (preview Filter:A + Filter:B): from 640 px one row of picture tiles, below it the slim
    // chips with a round picture, so the filter stays short on a phone. Same list, the classes switch the form.
    return (
      <ul className="flex flex-wrap gap-1.5 sm:grid sm:grid-cols-[repeat(auto-fill,minmax(8.75rem,1fr))] sm:gap-2 xl:grid-cols-9">
        {categories.map((category, index) => {
          const selected = selectedCategoryId === category.id;
          const contents = (
            <>
              {CATEGORY_PHOTOS[category.key] ? (
                <StockPhoto
                  photo={CATEGORY_PHOTOS[category.key]}
                  sizes="(min-width: 640px) 160px, 28px"
                  className={`size-7 flex-none rounded-full sm:h-12 sm:w-full sm:rounded-md ${category.enabled ? "" : "saturate-[.6]"}`}
                />
              ) : (
                <span aria-hidden="true" className={`grid size-7 flex-none place-items-center rounded-full sm:h-12 sm:w-full sm:rounded-md ${index % 3 === 0 ? "bg-blue-soft text-blue" : index % 3 === 1 ? "bg-amber-soft text-amber" : "bg-clay-soft text-clay"}`}>
                  <PackageIcon size={18} />
                </span>
              )}
              <span className="min-w-0 text-[12px] leading-tight font-semibold break-words hyphens-auto text-balance sm:text-[13px]">{nameOf(category, locale)}</span>
              {badge(category)}
            </>
          );
          const className = `flex min-w-0 items-center gap-2.5 rounded-full border py-1 pr-2 pl-1 transition-[border-color,background-color,box-shadow,transform] duration-200 sm:grid sm:content-start sm:justify-items-center sm:gap-1.5 sm:rounded-xl sm:p-1.5 sm:pb-2 sm:text-center motion-reduce:transition-none ${
            !category.enabled
              ? "border-line bg-canvas"
              : selected
                ? "border-amber bg-amber-soft shadow-[0_0_0_2px_rgb(193_122_50/0.16)]"
                : "border-ink/40 bg-surface hover:-translate-y-0.5 hover:border-highlight hover:shadow-[0_8px_20px_rgb(16_32_24/0.10)] focus-visible:-translate-y-0.5 focus-visible:border-highlight focus-visible:shadow-[0_8px_20px_rgb(16_32_24/0.10)]"}`;
          return (
            <li key={category.id} className="min-w-0">
              {category.enabled && categoryHref ? (
                <SlowCategoryLink
                  href={categoryHref(category.id)}
                  current={selected}
                  className={`${className} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand`}
                >
                  {contents}
                </SlowCategoryLink>
              ) : (
                <div className={className}>{contents}</div>
              )}
            </li>
          );
        })}
      </ul>
    );
  }
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(13.5rem,1fr))] gap-3">
      {categories.map((category, index) => (
        <li
          key={category.id}
          className={`flex items-center gap-3 rounded-xl border p-2.5 sm:grid sm:content-start sm:gap-2.5 ${category.enabled ? "border-ink/40 bg-surface" : "border-line bg-canvas"}`}
        >
          {/* Example photo centred above the name (decision of 2026-11-28), left of it below 640 px so the one-column list stays short; a category without a photo keeps an icon tile. */}
          {CATEGORY_PHOTOS[category.key] ? (
            <StockPhoto photo={CATEGORY_PHOTOS[category.key]} sizes="(min-width: 640px) 240px, 88px" className="h-16 w-[5.5rem] flex-none sm:h-24 sm:w-full" />
          ) : (
            <span aria-hidden="true" className={`grid h-16 w-[5.5rem] flex-none place-items-center rounded-xl sm:h-24 sm:w-full ${index % 3 === 0 ? "bg-blue-soft text-blue" : index % 3 === 1 ? "bg-amber-soft text-amber" : "bg-clay-soft text-clay"}`}>
              <PackageIcon size={28} />
            </span>
          )}
          <span className="grid min-w-0 justify-items-start gap-1 sm:justify-items-center sm:pb-1 sm:text-center">
            <span className="text-[15px] leading-tight font-semibold text-balance">{nameOf(category, locale)}</span>
            <span>{badge(category)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
