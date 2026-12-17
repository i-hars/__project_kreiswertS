// Create offer (PG-08): the shared offer form with an empty draft. Every site that is not declined may draft.
import { getCatalogue } from "@/server/dal/catalogue";
import { getMyOffer, listMyOffers } from "@/server/dal/offers";
import { getMySite } from "@/server/dal/sites";
import { calendarDay } from "@/server/domain/dates";
import { idParam } from "@/server/validation/common";
import { BackLink, Notice, PageHeader } from "@/components/ui/elements";
import { ROUTES } from "@/components/layout/links";
import { OfferForm } from "@/components/offers/offer-form";
import { newOfferInput } from "@/components/offers/offer-form-state";
import { DEMO } from "@/lib/demo";
import { platformPage } from "../../gate";

type Props = { searchParams: Promise<{ template?: string }> };

export default async function NewOfferPage({ searchParams }: Props) {
  const page = await platformPage("site", ROUTES.newOffer);
  const p = page.t.platform;
  if (page.blocked) return <><PageHeader title={p.offerForm.createTitle} />{page.blocked}</>;
  const back = <BackLink href={ROUTES.myOffers}>{p.offerForm.backToMyOffers}</BackLink>;
  if (page.viewer.site.status === "declined") {
    return (
      <>
        <PageHeader title={p.offerForm.createTitle} back={back} />
        <Notice tone="attention" title={p.gate.declinedTitle}>{p.gate.declinedText}</Notice>
      </>
    );
  }

  const [catalogue, site, previous, params] = await Promise.all([getCatalogue(), getMySite(page.viewer), listMyOffers(page.viewer), searchParams]);
  const selected = idParam.safeParse(params.template);
  const template = selected.success && previous.some((offer) => offer.id === selected.data) ? await getMyOffer(page.viewer, selected.data) : null;
  const today = calendarDay();
  return (
    <>
      <PageHeader title={p.offerForm.createTitle} back={back} />
      {site.verificationStatus === "pending" && <Notice tone="attention">{p.offerForm.pendingNote}</Notice>}
      {previous.length > 0 && (
        <section aria-labelledby="offer-templates" className="grid gap-3">
          <h2 id="offer-templates" className="text-lg font-semibold">{p.offerForm.templates}</h2>
          <ul className="grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
            {previous.map((offer) => (
              <li key={offer.id}>
                <a href={`${DEMO.basePath}${ROUTES.newOffer}?template=${offer.id}`} className="block h-full rounded-md border border-line bg-surface p-3 hover:bg-mint">
                  <span className="block font-semibold break-words">{offer.title}</span>
                  <span className="text-sm text-muted">{offer.ref} · {p.labels.offerStatus[offer.status]}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <OfferForm
        key={template?.id ?? "new"}
        mode="create"
        template={template !== null}
        initial={template?.input ?? newOfferInput(catalogue, today)}
        catalogue={catalogue}
        site={{ name: site.name, parkName: site.park?.name ?? null, city: site.city }}
        t={p}
        locale={page.locale}
        today={today}
      />
    </>
  );
}
