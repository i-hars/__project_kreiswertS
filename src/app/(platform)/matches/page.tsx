// Matches (PG-21, L2-005): the own active requests with the offers of other sites that fit, and the own active
// offers with the requests that fit – each with its explained result. Incompatible pairs are counted, not listed.
import Link from "next/link";
import { getCatalogue } from "@/server/dal/catalogue";
import { nameOf } from "@/server/domain/catalogue";
import { listMatches, type RecommendationFilters } from "@/server/dal/matches";
import { EmptyState, PageHeader, Section, buttonPrimary, buttonQuiet, grid12 } from "@/components/ui/elements";
import { Field, Select } from "@/components/ui/form";
import { DEMO } from "@/lib/demo";
import { FileTextIcon, PackageIcon } from "@/components/ui/icons";
import { ROUTES, matchPath } from "@/components/layout/links";
import { makeFormatters } from "@/components/offers/format";
import { OfferCard } from "@/components/offers/offer-card";
import { MatchBadge } from "@/components/matches/match-badge";
import { matchFacts } from "@/components/matches/own-match-list";
import { ListingTabs } from "@/components/requests/listing-tabs";
import { RequestCard } from "@/components/requests/request-card";
import { platformPage } from "../gate";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function MatchesPage({ searchParams }: Props) {
  const page = await platformPage("site", ROUTES.matches);
  const p = page.t.platform;
  const m = p.matches;
  if (page.blocked) return <><PageHeader title={m.title} />{page.blocked}</>;
  if (page.viewer.site.status !== "verified") {
    const gate = await platformPage("browse", ROUTES.matches);
    return <><PageHeader title={m.title} /><ListingTabs current="matches" t={p} />{gate.blocked}</>;
  }

  const raw = await searchParams;
  const mode = raw.view === "requests" ? "requests" : "offers";
  const positiveId = (value: string | string[] | undefined) => typeof value === "string" && /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : undefined;
  const filters: RecommendationFilters = { categoryId: positiveId(raw.categoryId), typeId: positiveId(raw.typeId), sort: raw.sort === "price" || raw.sort === "category" ? raw.sort : "distance", locale: page.locale };
  const [overview, catalogue] = await Promise.all([listMatches(page.viewer, filters), getCatalogue()]);
  const format = makeFormatters(page.locale, p, catalogue.units);
  const footer = (href: string, facts: string) => (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line pt-3">
      <p className="text-[13px] text-muted">{facts}</p>
      <Link href={href} className={buttonQuiet}>
        {m.open}
      </Link>
    </div>
  );
  const hidden = (more: number, incompatible: number) => (
    <>
      {more > 0 && <p className="text-[13px] text-muted">{`${m.moreHidden}: ${more}`}</p>}
      {incompatible > 0 && <p className="text-[13px] text-muted">{`${m.incompatibleHidden}: ${incompatible}`}</p>}
    </>
  );

  // Layout "Treffer:C" (user, 2026-11-28) on the shared 12-column grid: per own listing a quiet box on the left
  // (4 columns: title, number, hidden counts) and its candidates on the right (8 columns); one column below 1024 px.
  const group = `${grid12} border-t border-line pt-6 first:border-t-0 first:pt-0`;
  const ownBox = "grid min-w-0 content-start gap-2 rounded-xl bg-canvas p-4 lg:col-span-4";
  const candidatesColumn = "grid min-w-0 gap-4 lg:col-span-8";
  const filterForm = (
    <form method="get" action={`${DEMO.basePath}${ROUTES.matches}#recommendations`} className="mb-4 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]">
      <input type="hidden" name="view" value={mode} />
      <Field id="recommendation-category" label={m.recommendationCategory}>
        <Select id="recommendation-category" name="categoryId" defaultValue={filters.categoryId ?? ""}>
          <option value="">{p.common.all}</option>
          {catalogue.categories.filter((category) => category.enabled).map((category) => <option key={category.id} value={category.id}>{nameOf(category, page.locale)}</option>)}
        </Select>
      </Field>
      <Field id="recommendation-type" label={m.recommendationType}>
        <Select id="recommendation-type" name="typeId" defaultValue={filters.typeId ?? ""}>
          <option value="">{p.common.all}</option>
          {catalogue.types.filter((type) => !filters.categoryId || type.categoryId === filters.categoryId).map((type) => <option key={type.id} value={type.id}>{nameOf(type, page.locale)}</option>)}
        </Select>
      </Field>
      <Field id="recommendation-sort" label={m.recommendationSort}>
        <Select id="recommendation-sort" name="sort" defaultValue={filters.sort}>
          <option value="distance">{m.sortDistance}</option>
          <option value="price">{m.sortPrice}</option>
          <option value="category">{m.sortCategory}</option>
        </Select>
      </Field>
      <button type="submit" className={buttonPrimary}>{m.applyFilters}</button>
      {filters.sort === "price" && <p className="text-sm text-muted sm:col-span-2 lg:col-span-4">{m.priceSortHint}</p>}
    </form>
  );

  return (
    <>
      <PageHeader title={m.title} intro={m.intro} />
      <nav aria-label={m.viewLabel} className="flex w-fit max-w-full rounded-lg border border-line bg-surface p-1">
        {(["offers", "requests"] as const).map((view) => (
          <Link
            key={view}
            href={view === "offers" ? ROUTES.matches : `${ROUTES.matches}?view=requests`}
            aria-current={mode === view ? "page" : undefined}
            className={`flex min-h-11 items-center justify-center rounded-md px-4 text-sm font-semibold ${mode === view ? "bg-brand text-white" : "text-muted hover:bg-mint hover:text-ink"}`}
          >
            {view === "offers" ? m.offersView : m.requestsView}
          </Link>
        ))}
      </nav>

      {mode === "offers" && <>
      <Section title={m.forRequests} icon={<FileTextIcon size={18} />} id="for-requests">
        {overview.forRequests.length === 0 ? (
          <EmptyState title={m.noRequests} action={<Link href={ROUTES.newRequest} className={buttonQuiet}>{p.nav.createRequest}</Link>} />
        ) : (
          <div className="grid gap-6">
            {overview.forRequests.map(({ request, candidates, more, incompatible }) => (
              <div key={request.id} className={group}>
                <div className={ownBox}>
                  <h3 className="text-lg leading-snug font-semibold text-balance break-words">
                    <Link href={`/requests/${request.id}`} className="hover:underline">{request.title}</Link>{" "}
                    <span className="text-[13px] font-normal text-muted" translate="no">{request.ref}</span>
                  </h3>
                  {hidden(more, incompatible)}
                </div>
                <div className={candidatesColumn}>
                  {candidates.length === 0 ? (
                    <EmptyState title={m.noCandidates} />
                  ) : (
                    <ul className="grid gap-4">
                      {candidates.map((offer) => (
                        <li key={offer.id}>
                          <OfferCard
                            offer={offer}
                            interestRequestId={request.id}
                            t={p}
                            locale={page.locale}
                            format={format}
                            headingLevel={4}
                            layout="split"
                            footer={
                              <>
                                <div><MatchBadge result={offer.match.result} t={p} /></div>
                                {footer(matchPath(request.id, offer.id), matchFacts(offer.match, p))}
                              </>
                            }
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>
      <div id="recommendations"><Section title={m.recommendations} id="recommended-offers">
        {filterForm}
        <p className="text-sm text-muted">{m.offerRecommendationsText}</p>
        {overview.recommendedOffers.length === 0 ? <EmptyState title={m.noRecommendations} /> : (
          <ul className="grid gap-4 md:grid-cols-2">
            {overview.recommendedOffers.map((offer) => (
              <li key={offer.id}><OfferCard offer={offer} t={p} locale={page.locale} format={format} /></li>
            ))}
          </ul>
        )}
      </Section></div>
      </>}

      {mode === "requests" && <>
      <Section title={m.forOffers} icon={<PackageIcon size={18} />} id="for-offers">
        {overview.forOffers.length === 0 ? (
          <EmptyState title={m.noOffers} />
        ) : (
          <div className="grid gap-6">
            {overview.forOffers.map(({ offer, candidates, more, incompatible }) => (
              <div key={offer.id} className={group}>
                <div className={ownBox}>
                  <h3 className="text-lg leading-snug font-semibold text-balance break-words">
                    <Link href={`/offers/${offer.id}`} className="hover:underline">{offer.title}</Link>{" "}
                    <span className="text-[13px] font-normal text-muted" translate="no">{offer.ref}</span>
                  </h3>
                  {hidden(more, incompatible)}
                </div>
                <div className={candidatesColumn}>
                  {candidates.length === 0 ? (
                    <EmptyState title={m.noCandidates} />
                  ) : (
                    <ul className="grid gap-4">
                      {candidates.map((request) => (
                        <li key={request.id}>
                          <RequestCard
                            request={request}
                            interestOfferId={offer.id}
                            t={p}
                            locale={page.locale}
                            format={format}
                            catalogue={catalogue}
                            headingLevel={4}
                            layout="split"
                            badge={<MatchBadge result={request.match.result} t={p} />}
                            footer={footer(matchPath(request.id, offer.id), matchFacts(request.match, p))}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>
      <div id="recommendations"><Section title={m.recommendations} id="recommended-requests">
        {filterForm}
        <p className="text-sm text-muted">{m.requestRecommendationsText}</p>
        {overview.recommendedRequests.length === 0 ? <EmptyState title={m.noRecommendations} /> : (
          <ul className="grid gap-4 md:grid-cols-2">
            {overview.recommendedRequests.map((request) => (
              <li key={request.id}><RequestCard request={request} t={p} locale={page.locale} format={format} catalogue={catalogue} /></li>
            ))}
          </ul>
        )}
      </Section></div>
      </>}
    </>
  );
}
