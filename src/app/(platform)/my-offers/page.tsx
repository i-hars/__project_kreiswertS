// My offers (PG-07): active, draft, closed and expired offers of the own site with the actions of each state.
import Link from "next/link";
import { getCatalogue } from "@/server/dal/catalogue";
import { listMyOffers, type MyOffer } from "@/server/dal/offers";
import { EmptyState, stepsOf, Notice, PageHeader, buttonPrimary, buttonQuiet } from "@/components/ui/elements";
import { MailIcon, PencilIcon, PlusIcon, SendIcon } from "@/components/ui/icons";
import { ROUTES, editOfferPath, previewOfferPath } from "@/components/layout/links";
import { makeFormatters } from "@/components/offers/format";
import { OfferActions, type OfferActionKind } from "@/components/offers/offer-actions";
import { OfferCard } from "@/components/offers/offer-card";
import { OfferCarousel } from "@/components/offers/offer-carousel";
import { offerTabs, selectedOfferTab, myOffersPath } from "@/components/offers/my-offers-tabs";
import { TabNav } from "@/components/ui/tab-nav";
import { ListingTabs } from "@/components/requests/listing-tabs";
import { platformPage } from "../gate";

type Props = { searchParams: Promise<{ tab?: string | string[] }> };

export default async function MyOffersPage({ searchParams }: Props) {
  const tab = selectedOfferTab((await searchParams).tab);
  const page = await platformPage("site", ROUTES.myOffers);
  const p = page.t.platform;
  const m = p.myOffers;
  if (page.blocked) return <><PageHeader title={m.title} />{page.blocked}</>;

  const [offers, catalogue] = await Promise.all([listMyOffers(page.viewer), getCatalogue()]);
  const format = makeFormatters(page.locale, p, catalogue.units);
  const status = page.viewer.site.status;
  const verified = status === "verified";
  const mayEdit = status !== "declined";
  const groups = {
    active: offers.filter((offer) => offer.status === "active"),
    drafts: offers.filter((offer) => offer.status === "draft"),
    closed: offers.filter((offer) => offer.status === "closed" || offer.status === "expired"),
  };

  const tabs = offerTabs.map((key) => ({
    key,
    href: myOffersPath(key === "drafts" ? "draft" : key),
    label: `${m[key]} (${groups[key].length})`,
  }));

  const card = (offer: MyOffer) => {
    const actions: OfferActionKind[] =
      offer.status === "draft" ? (mayEdit ? ["delete"] : []) : offer.status === "active" ? ["close"] : offer.status === "expired" ? [...(verified ? (["renew"] as const) : []), "close"] : [];
    const editable = mayEdit && offer.status !== "closed";
    return (
      <li key={offer.id} className="min-w-0 flex-none basis-[92%] snap-start only:max-md:basis-full md:basis-[calc(50%-0.5rem)] xl:basis-[calc((100%-2rem)/3)]">
        <OfferCard
          layout="compact"
          offer={offer}
          t={p}
          locale={page.locale}
          format={format}
          showDistance={false}
          href={offer.status === "draft" ? previewOfferPath(offer.id) : undefined}
          footer={
            <div className="grid self-end gap-3 border-t border-line pt-3">
              <p className="text-[13px] text-muted">
                {offer.status === "active" && offer.expiresAt && `${m.expires} ${format.date(offer.expiresAt)} · `}
                {offer.status === "expired" && offer.expiresAt && `${m.expired} ${format.date(offer.expiresAt)} · `}
                {m.updated} {format.dateTime(offer.updatedAt)}
                {offer.status !== "draft" && ` · ${m.enquiries}: ${offer.enquiryCount}`}
              </p>
              <div className="flex flex-wrap items-start gap-2">
                {editable && (
                  <Link href={editOfferPath(offer.id)} className={buttonQuiet}>
                    <PencilIcon size={16} />
                    {p.common.edit}
                  </Link>
                )}
                {offer.status === "draft" && (
                  <Link href={previewOfferPath(offer.id)} className={buttonQuiet}>
                    {m.preview} / {m.publish}
                  </Link>
                )}
                {actions.length > 0 && <OfferActions offerId={offer.id} revision={offer.revision} actions={actions} t={p} />}
              </div>
            </div>
          }
        />
      </li>
    );
  };

  return (
    <>
      <PageHeader
        title={m.title}
        intro={m.intro}
        actions={
          mayEdit && (
            <Link href={ROUTES.newOffer} className={buttonPrimary}>
              <PlusIcon size={18} />
              {p.nav.createOffer}
            </Link>
          )
        }
      />
      <ListingTabs current="offers" t={p} />
      {status === "pending" && <Notice tone="attention">{p.offerForm.pendingNote}</Notice>}
      {status === "declined" && <Notice tone="attention" title={p.gate.declinedTitle}>{p.gate.declinedText}</Notice>}

      <TabNav label={m.statusTabs} tabs={tabs} current={tab} segmented />
      {groups[tab].length > 0 ? (
        <>
          <OfferCarousel key={tab} label={m[tab]} previous={m.previousOffer} next={m.nextOffer}>
            {groups[tab].map(card)}
          </OfferCarousel>
          {tab === "closed" && <p className="text-[13px] leading-normal text-muted">{m.closedNote} {m.renewText}</p>}
        </>
      ) : tab === "active" ? (
        <EmptyState
          title={m.emptyActive}
          photo="regrind"
          steps={stepsOf(p.emptySteps.myOffers, [<PencilIcon key="e" size={20} />, <SendIcon key="s" size={20} />, <MailIcon key="m" size={20} />])}
        />
      ) : (
        <EmptyState title={tab === "drafts" ? m.emptyDrafts : m.emptyClosed} />
      )}
    </>
  );
}
