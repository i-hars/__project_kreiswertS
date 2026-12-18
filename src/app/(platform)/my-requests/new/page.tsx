// Create request (PG-18): the request form with an empty draft. Every site that is not declined may draft.
import { getCatalogue } from "@/server/dal/catalogue";
import { getMyRequest, listMyRequests } from "@/server/dal/requests";
import { calendarDay } from "@/server/domain/dates";
import { idParam } from "@/server/validation/common";
import { BackLink, Notice, PageHeader } from "@/components/ui/elements";
import { ROUTES } from "@/components/layout/links";
import { MatchingExplainer } from "@/components/matches/matching-explainer";
import { RequestForm } from "@/components/requests/request-form";
import { newRequestInput } from "@/components/requests/request-form-state";
import { DEMO } from "@/lib/demo";
import { platformPage } from "../../gate";

type Props = { searchParams: Promise<{ template?: string }> };

export default async function NewRequestPage({ searchParams }: Props) {
  const page = await platformPage("site", ROUTES.newRequest);
  const p = page.t.platform;
  const f = p.requestForm;
  if (page.blocked) return <><PageHeader title={f.createTitle} />{page.blocked}</>;
  const back = <BackLink href={ROUTES.myRequests}>{f.backToMyRequests}</BackLink>;
  if (page.viewer.site.status === "declined") {
    return (
      <>
        <PageHeader title={f.createTitle} back={back} />
        <Notice tone="attention" title={p.gate.declinedTitle}>{p.gate.declinedText}</Notice>
      </>
    );
  }
  const [catalogue, previous, params] = await Promise.all([getCatalogue(), listMyRequests(page.viewer), searchParams]);
  const selected = idParam.safeParse(params.template);
  const template = selected.success && previous.some((request) => request.id === selected.data) ? await getMyRequest(page.viewer, selected.data) : null;
  return (
    <>
      <PageHeader title={f.createTitle} back={back} intro={p.requestSearch.createText} />
      {page.viewer.site.status === "pending" && <Notice tone="attention">{f.pendingNote}</Notice>}
      {previous.length > 0 && (
        <section aria-labelledby="request-templates" className="grid gap-3">
          <h2 id="request-templates" className="text-lg font-semibold">{f.templates}</h2>
          <ul className="grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
            {previous.map((request) => (
              <li key={request.id}>
                <a href={`${DEMO.basePath}${ROUTES.newRequest}?template=${request.id}`} className="block h-full rounded-md border border-line bg-surface p-3 hover:bg-mint">
                  <span className="block font-semibold break-words">{request.title}</span>
                  <span className="text-sm text-muted">{request.ref} · {p.labels.offerStatus[request.status]}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <RequestForm key={template?.id ?? "new"} mode="create" template={template !== null} initial={template?.input ?? newRequestInput(catalogue)} catalogue={catalogue} t={p} locale={page.locale} today={calendarDay()} aside={<MatchingExplainer t={p} />} />
    </>
  );
}
