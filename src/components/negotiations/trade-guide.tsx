// "Next step" card of a trade (user request 2026-11-28): the seven steps from agreement to completed payment, who
// acts now and a button to the place where that happens. Shown on the negotiation, contract and exchange pages.
// In the static demo a second button logs in as the other site, so one person can carry out the whole exchange.
import Link from "next/link";
import type { TradeJourney } from "@/server/dal/journey";
import type { JourneyPlace, JourneyState } from "@/server/domain/journey";
import type { Locale } from "@/i18n/messages";
import type { PlatformMessages } from "@/i18n/platform";
import { DEMO_STATIC } from "@/lib/demo";
import { Badge, buttonPrimary } from "@/components/ui/elements";
import { ArrowRightIcon, BanIcon, CheckIcon, HandshakeIcon } from "@/components/ui/icons";
import { exchangePath, negotiationPath } from "@/components/layout/links";
import { contractPath } from "@/components/contracts/contract-errors";
import { SwitchSite } from "./switch-site";

type Props = { journey: TradeJourney; t: PlatformMessages; locale: Locale; page: "negotiation" | "contract" | "exchange" };

const STEP_TONE: Record<JourneyState, string> = {
  done: "border-brand bg-brand text-white",
  now: "border-brand bg-surface text-ink ring-4 ring-mint",
  later: "border-line bg-surface text-ink",
  skipped: "border-line bg-canvas text-ink",
  ended: "border-danger bg-danger-soft text-danger",
};

function hrefOf(journey: TradeJourney, place: JourneyPlace, page: Props["page"]): string | null {
  const here = (target: Props["page"], anchor: string, path: string) => (page === target ? `#${anchor}` : `${path}#${anchor}`);
  switch (place) {
    case "negotiation":
      return here("negotiation", "status", negotiationPath(journey.negotiationId));
    case "negotiation_contract":
      return here("negotiation", "contract", negotiationPath(journey.negotiationId));
    case "negotiation_exchange":
      return here("negotiation", "exchange", negotiationPath(journey.negotiationId));
    case "contract":
      return journey.contractId == null ? null : `${contractPath(journey.contractId)}#sign`;
    case "exchange_payment":
      return journey.exchangeId == null ? null : here("exchange", "payment", exchangePath(journey.exchangeId));
    case "exchange_receipt":
      return journey.exchangeId == null ? null : here("exchange", "receipt", exchangePath(journey.exchangeId));
  }
}

export function TradeGuide({ journey, t, locale, page }: Props) {
  const j = t.journey;
  const site = journey.otherSite.name;
  const fill = (text: string) => text.replaceAll("{site}", site);
  const { next } = journey;
  const title = journey.outcome === "finished" ? j.finished : journey.outcome === "stopped" ? j.stopped : j.title;
  const href = next && next.actor !== "other" ? hrefOf(journey, next.place, page) : null;

  return (
    <section aria-labelledby="trade-guide" className="grid gap-4 rounded-2xl border-2 border-brand bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="trade-guide" className="flex items-center gap-2.5 text-[1.375rem] leading-tight font-semibold tracking-[-0.01em]">
          <span className="grid size-9 flex-none place-items-center rounded-lg bg-mint">
            {journey.outcome === "stopped" ? <BanIcon size={18} /> : journey.outcome === "finished" ? <CheckIcon size={18} /> : <HandshakeIcon size={18} />}
          </span>
          {title}
        </h2>
        {next && <Badge tone={next.actor === "other" ? "outline" : "solid"}>{fill(j.actor[next.actor])}</Badge>}
      </div>

      {next ? (
        <div className="grid gap-3">
          <p className="text-[17px] leading-relaxed font-medium text-pretty">{fill(j.action[next.step][next.actor])}</p>
          {href && (
            <Link href={href} className={`${buttonPrimary} justify-self-start`}>
              {j.go[next.place]}
              <ArrowRightIcon size={18} />
            </Link>
          )}
          {next.actor === "other" &&
            (DEMO_STATIC ? (
              <SwitchSite siteName={site} label={fill(j.switchAs)} busyLabel={j.switching} hint={j.switchHint} locale={locale} />
            ) : (
              <p className="text-[15px] text-pretty">{fill(j.switchUnknown)}</p>
            ))}
        </div>
      ) : (
        <p className="text-[15px] leading-relaxed text-pretty">{journey.outcome === "finished" ? j.finishedText : j.stoppedText}</p>
      )}

      <ol aria-label={j.stepsLabel} className="grid grid-cols-2 gap-2 lg:grid-cols-7">
        {journey.steps.map(({ step, state }, index) => (
          <li key={step} aria-current={state === "now" ? "step" : undefined} className={`grid grid-cols-[1.75rem_minmax(0,1fr)] items-center gap-x-2 rounded-xl border px-2.5 py-2 ${STEP_TONE[state]}`}>
            <span aria-hidden="true" className="row-span-2 grid size-7 place-items-center rounded-full border border-current text-[13px] font-semibold">
              {state === "done" ? <CheckIcon size={15} strokeWidth={2.4} /> : state === "ended" ? <BanIcon size={15} /> : index + 1}
            </span>
            <span className="min-w-0 text-[15px] leading-snug font-semibold break-words hyphens-auto">{j.steps[step]}</span>
            <span className="text-[13px] leading-snug">{j.states[state]}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
