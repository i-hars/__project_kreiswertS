// Material offers (PG-09): local search in the own industrial park, wider search by radius with the same filters,
// result cards, link to the map view, "Save search" (function no. 19). Verified sites and the administrator.
import { TermHelp } from "@/components/ui/term-help";
import Link from "next/link";
import { getCatalogue, listParks } from "@/server/dal/catalogue";
import { searchOffers } from "@/server/dal/offers";
import { offerSearchQuery } from "@/server/validation/offers";
import { EmptyState, Notice, PageHeader, buttonSecondary } from "@/components/ui/elements";
import { MapIcon, PackageIcon, SearchIcon } from "@/components/ui/icons";
import { ROUTES } from "@/components/layout/links";
import { CategoryTiles } from "@/components/offers/category-tiles";
import { makeFormatters } from "@/components/offers/format";
import { OfferCard } from "@/components/offers/offer-card";
import { SearchFilters, searchParamsOf } from "@/components/offers/search-filters";
import { describeFilters } from "@/components/alerts/describe";
import { SaveSearchForm } from "@/components/alerts/save-search-form";
import { searchWords } from "@/server/domain/text-search";
import { memberMap } from "@/server/dal/map";
import { LiveMap, type LiveMapMarker } from "@/components/map/live-map";
import { HOME_REGION } from "@/components/map/region";
import type { MarkerKind } from "@/components/map/marker-style";
import { platformPage } from "../gate";

function previewPlacement(index: number, total: number, columns: number): "below" | "right" | "left" {
  const lastRowStart = total - (total % columns || columns);
  if (index < lastRowStart) return "below";
  const column = index % columns;
  if (column === columns - 1) return "left";
  if (column === 0) return "right";
  return "right";
}
import { ScrollActiveOffers } from "@/components/offers/scroll-active-offers";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function OffersPage({ searchParams }: Props) {
  const page = await platformPage("browse", ROUTES.offers);
  const p = page.t.platform;
  if (page.blocked) return <><PageHeader title={p.search.title} />{page.blocked}</>;

  const parsed = offerSearchQuery.safeParse(await searchParams);
  const query = parsed.success ? parsed.data : offerSearchQuery.parse({}); // an invalid filter counts as no filter
  const [result, catalogue, parks, mapData] = await Promise.all([
    searchOffers(page.viewer, query),
    getCatalogue(),
    listParks(),
    memberMap(page.viewer, query),
  ]);
  const words = searchWords(query.q);
  const format = makeFormatters(page.locale, p, catalogue.units);
  const s = p.search;
  const ownPark = page.viewer.role === "member" && page.viewer.site.parkId != null;
  const heading =
    result.scope === "radius"
      ? `${s.resultsRadius} ${result.radiusKm} km: ${result.total}`
      : result.park
        ? `${s.resultsPark} ${result.park.name}: ${result.total}`
        : `${s.resultsAll}: ${result.total}`;
  const categoryHref = (categoryId: number) => {
    const params = searchParamsOf(query, {
      categoryId: query.categoryId === categoryId ? undefined : categoryId,
      typeId: undefined,
      formId: undefined,
    });
    return params ? `${ROUTES.offers}?${params}` : ROUTES.offers;
  };
  const kindOf = (site: (typeof mapData.sites)[number]): MarkerKind =>
    site.isOwn ? "own" : site.offerIds.length > 0 && site.requestIds.length > 0 ? "both" : site.offerIds.length > 0 ? "offers" : site.requestIds.length > 0 ? "requests" : "plain";
  const mapMarkers: LiveMapMarker[] = mapData.sites
    .filter((site) => site.offerIds.length > 0)
    .map((site, index) => ({
      id: site.id,
      label: String(index + 1),
      latitude: site.latitude,
      longitude: site.longitude,
      kind: kindOf(site),
      title: site.companyName,
      subtitle: site.name,
      place: mapData.parks.find((park) => park.id === site.parkId)?.name ?? undefined,
      stats: [
        { label: p.map.matching, value: String(site.offerIds.length) },
        { label: p.map.requests, value: String(site.requestIds.length) },
      ],
      lines: [],
      links: [],
    }));
  const mapParks = mapData.parks.map((park) => ({ ...park, links: [] }));
  const own = page.viewer.role === "member" ? page.viewer.site : null;
  const radius = query.scope === "radius" && own?.latitude != null && own.longitude != null
    ? { latitude: own.latitude, longitude: own.longitude, km: query.radiusKm }
    : null;

  return (
    <>
      {/* a new filter remounts it, so a category click scrolls to the results after the client-side navigation */}
      <ScrollActiveOffers key={JSON.stringify(query)} />
      <PageHeader
        title={s.title}
        intro={s.intro}
        actions={
          <Link href={`${ROUTES.map}?${searchParamsOf(query)}`} className={buttonSecondary}>
            <MapIcon size={18} />
            {s.viewMap}
          </Link>
        }
      />

      {/* Layout "Liste:B" (user, 2026-11-28): categories as a slim row, filters as a bar, then the offers as cards. */}
      <section className="grid gap-2" aria-labelledby="categories">
        <p id="categories" className="text-[13px] font-semibold">
          {s.categoriesTitle}<TermHelp term="categorySearch" label={s.categoriesTitle} locale={page.locale} />
        </p>
        <CategoryTiles
          categories={catalogue.categories}
          t={p}
          locale={page.locale}
          variant="chips"
          selectedCategoryId={query.categoryId}
          categoryHref={categoryHref}
        />
        <p className="text-[12px] leading-normal text-pretty text-muted">{s.categoriesNote}</p>
      </section>

      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[26rem_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-4">
          <SearchFilters action={ROUTES.offers} query={query} catalogue={catalogue} parks={parks} t={p} locale={page.locale} hasOwnPark={ownPark} layout="panel" />
        </div>
        <LiveMap
          parks={mapParks}
          markers={mapMarkers}
          radius={radius}
          label={p.map.label}
          t={p.map}
          className="h-[300px] xl:h-[340px]"
          interactive
          region={HOME_REGION}
        />
      </div>
      {/* function no. 19: keep saved-search controls below the filter/map row so both areas stay aligned. */}
      {page.viewer.role === "member" && (
        <SaveSearchForm
          key={searchParamsOf(query)}
          query={searchParamsOf(query)}
          defaultName={describeFilters(query, catalogue, parks, p, page.locale)}
          t={p}
          term={query.q}
          locale={page.locale}
        />
      )}

      <section id="active-offers" className="scroll-mt-24 grid min-w-0 gap-4" aria-labelledby="results">
        {result.needsArea ? (
          <Notice tone="attention" title={s.needsAreaTitle}>
            {s.needsAreaText}
          </Notice>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
              <h2 id="results" className="text-[1.375rem] leading-tight font-semibold tracking-[-0.01em] text-balance">
                {heading}
              </h2>
              {result.scope === "park" ? (
                <Link href={`${ROUTES.offers}?${searchParamsOf(query, { scope: "radius" })}`} className={buttonSecondary}>
                  <SearchIcon size={18} />
                  {s.widen}
                </Link>
              ) : (
                <Link href={`${ROUTES.offers}?${searchParamsOf(query, { scope: "park" })}`} className={buttonSecondary}>
                  {s.backToPark}
                </Link>
              )}
            </div>
            {result.scope === "park" && <p className="text-[13px] text-muted">{s.widenText}</p>}
            {result.originUnknown && <Notice tone="attention">{s.originUnknown}</Notice>}
            {result.withoutLocation > 0 && (
              <p className="text-[13px] text-muted">
                {s.withoutLocation}: {result.withoutLocation}
              </p>
            )}
            {result.offers.length === 0 ? (
              <EmptyState
                icon={<PackageIcon size={20} />}
                title={s.none}
                text={result.scope === "park" ? s.noneLocalHint : s.noneWiderHint}
                action={
                  result.scope === "radius" &&
                  page.viewer.role === "member" && (
                    <Link href={ROUTES.newRequest} className={buttonSecondary}>
                      {p.nav.createRequest}
                    </Link>
                  )
                }
              />
            ) : (
              <ul className="grid items-stretch gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {result.offers.map((offer, index) => (
                  <li key={offer.id} className="h-full min-w-0">
                    <OfferCard
                      offer={offer}
                      t={p}
                      locale={page.locale}
                      format={format}
                      showDistance={page.viewer.role === "member"}
                      interactivePreview
                      searchWords={words}
                      previewMd={previewPlacement(index, result.offers.length, 2)}
                      previewLg={previewPlacement(index, result.offers.length, 3)}
                      previewXl={previewPlacement(index, result.offers.length, 4)}
                    />
                  </li>
                ))}
              </ul>
            )}
            {result.total > result.offers.length && (
              <p className="text-[13px] text-muted">
                {s.limited} {result.offers.length}.
              </p>
            )}
          </>
        )}
      </section>
    </>
  );
}
