"use client";

import { useMemo, useState } from "react";
import { DashboardIcon, RecycleIcon } from "@/components/ui/icons";
import { Section } from "@/components/ui/elements";
import type { listInterests } from "@/server/dal/interests";

type Interests = Awaited<ReturnType<typeof listInterests>>;

type ListingDatum = {
  id: number;
  title: string;
  date: string | null;
  status: "draft" | "active" | "expired" | "closed";
  closureReason?: "fulfilled" | "withdrawn" | null;
  quantity: number | null;
};

type ExchangeDatum = {
  offerId: number;
  status: "planned" | "completed" | "cancelled";
};

type Props = {
  locale: string;
  offers: ListingDatum[];
  requests: ListingDatum[];
  exchanges: ExchangeDatum[];
  interests: Interests;
  labels: {
    title: string;
    text: string;
    monthly: string;
    yearly: string;
    offers: string;
    requests: string;
    fulfilmentTitle: string;
    fulfilmentText: string;
    fulfilled: string;
    open: string;
    ended: string;
    withdrawn: string;
    fulfilmentOffers: string;
    fulfilmentRequests: string;
    noChartData: string;
    listingCount: string;
    chartPeriod: string;
    chartPopupTitle: string;
    chartPopupOffers: string;
    chartPopupRequests: string;
    chartPopupClose: string;
  };
};

type PeriodDatum = {
  key: string;
  label: string;
  offers: number;
  requests: number;
};

function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function yearKey(date: Date) {
  return String(date.getFullYear());
}

function Ring({ percent, label, value, tone }: { percent: number; label: string; value: string; tone: "brand" | "blue" }) {
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - percent / 100);
  return (
    <div className="grid min-w-0 grid-cols-[5.75rem_minmax(0,1fr)] items-center gap-4">
      <div className="relative grid size-[92px] place-items-center">
        <svg className="size-[92px] -rotate-90" viewBox="0 0 100 100" role="img" aria-label={`${label}: ${percent}%`}>
          <circle cx="50" cy="50" r={radius} fill="none" stroke="currentColor" strokeWidth="8" className="text-line" />
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className={tone === "brand" ? "text-brand" : "text-blue"}
          />
        </svg>
        <span className="absolute text-xl font-semibold tabular-nums">{percent}%</span>
      </div>
      <div className="min-w-0">
        <p className="text-[13px] leading-normal text-muted">{label}</p>
        <p className="mt-1 text-[1.375rem] leading-tight font-semibold tabular-nums">{value}</p>
      </div>
    </div>
  );
}

export function DashboardAnalytics({ locale, offers, requests, exchanges, interests, labels }: Props) {
  const [period, setPeriod] = useState<"monthly" | "yearly">("monthly");
  const [active, setActive] = useState<{ key: string; label: string; offers: number; requests: number } | null>(null);
  const [popup, setPopup] = useState<PeriodDatum | null>(null);

  const data = useMemo<PeriodDatum[]>(() => {
    const now = new Date();
    const countPublished = (items: ListingDatum[], keyFor: (date: Date) => string) =>
      items.reduce<Record<string, number>>((counts, item) => {
        if (!item.date) return counts;
        const date = new Date(item.date);
        if (Number.isNaN(date.getTime())) return counts;
        const key = keyFor(date);
        counts[key] = (counts[key] ?? 0) + 1;
        return counts;
      }, {});

    if (period === "yearly") {
      return Array.from({ length: 5 }, (_, index) => {
        const year = now.getFullYear() - (4 - index);
        const key = String(year);
        return { key, label: key, offers: 0, requests: 0 };
      }).map((row) => {
        const offerCounts = countPublished(offers, yearKey);
        const requestCounts = countPublished(requests, yearKey);
        return { ...row, offers: offerCounts[row.key] ?? 0, requests: requestCounts[row.key] ?? 0 };
      });
    }

    const monthFormatter = new Intl.DateTimeFormat(locale, { month: "short" });
    return Array.from({ length: 12 }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - (11 - index), 1);
      return { key: monthKey(date), label: monthFormatter.format(date), offers: 0, requests: 0 };
    }).map((row) => {
      const offerCounts = countPublished(offers, monthKey);
      const requestCounts = countPublished(requests, monthKey);
      return { ...row, offers: offerCounts[row.key] ?? 0, requests: requestCounts[row.key] ?? 0 };
    });
  }, [locale, offers, requests, period]);

  const max = Math.max(1, ...data.map((row) => Math.max(row.offers, row.requests)));
  const fulfilledOfferIds = new Set(exchanges.filter((exchange) => exchange.status === "completed").map((exchange) => exchange.offerId));
  const nonDraftOffers = offers.filter((offer) => offer.status !== "draft");
  const acceptedFor = (kind: "offer" | "request", listingId: number) =>
    interests.filter((item) => item.status === "accepted" && item.kind === kind && item.listingId === listingId).reduce((sum, item) => sum + item.quantity, 0);
  const fulfilledOffers = nonDraftOffers.filter((offer) => fulfilledOfferIds.has(offer.id) || (offer.quantity != null && acceptedFor("offer", offer.id) >= offer.quantity)).length;
  const openOffers = offers.filter((offer) => offer.status === "active" && !fulfilledOfferIds.has(offer.id) && !(offer.quantity != null && acceptedFor("offer", offer.id) >= offer.quantity)).length;
  const endedOffers = Math.max(0, nonDraftOffers.length - fulfilledOffers - openOffers);
  const offerDenominator = nonDraftOffers.length;
  const offerPercent = offerDenominator === 0 ? 0 : Math.round((fulfilledOffers / offerDenominator) * 100);

  const fulfilledRequests = requests.filter((request) => request.closureReason === "fulfilled" || (request.quantity != null && acceptedFor("request", request.id) >= request.quantity)).length;
  const withdrawnRequests = requests.filter((request) => request.closureReason === "withdrawn").length;
  const openRequests = requests.filter((request) => request.status === "active" && request.closureReason !== "fulfilled" && !(request.quantity != null && acceptedFor("request", request.id) >= request.quantity)).length;
  const endedRequests = Math.max(0, requests.length - fulfilledRequests - withdrawnRequests - openRequests);
  const requestDenominator = requests.filter((request) => request.status !== "draft").length;
  const requestPercent = requestDenominator === 0 ? 0 : Math.round((fulfilledRequests / requestDenominator) * 100);

  const activeDatum = active ?? data[data.length - 1];
  const hasData = data.some((row) => row.offers > 0 || row.requests > 0);
  const popupOffers = popup
    ? offers.filter((item) => item.date && (period === "yearly" ? yearKey(new Date(item.date)) : monthKey(new Date(item.date))) === popup.key)
    : [];
  const popupRequests = popup
    ? requests.filter((item) => item.date && (period === "yearly" ? yearKey(new Date(item.date)) : monthKey(new Date(item.date))) === popup.key)
    : [];
  const dateFormat = new Intl.DateTimeFormat(locale, { year: "numeric", month: "short", day: "numeric" });

  return (
    <Section title={labels.title} icon={<DashboardIcon size={18} />} id="analytics">
      <p className="mb-5 text-[15px] leading-relaxed text-muted">{labels.text}</p>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(17rem,0.75fr)]">
        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex rounded-xl bg-mint p-1" aria-label={labels.chartPeriod}>
              {(["monthly", "yearly"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={period === option}
                  onClick={() => {
                    setPeriod(option);
                    setActive(null);
                  }}
                  className={`min-h-9 rounded-lg px-3 text-[13px] font-semibold transition-colors ${period === option ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"}`}
                >
                  {labels[option]}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-4 text-[13px] text-muted">
              <span className="inline-flex items-center gap-2"><span className="size-2.5 rounded-full bg-brand" />{labels.offers}</span>
              <span className="inline-flex items-center gap-2"><span className="size-2.5 rounded-full bg-blue" />{labels.requests}</span>
            </div>
          </div>

          {hasData ? (
            <div>
              <div className="relative h-48 border-b border-line">
                <div className="absolute inset-x-0 top-0 h-px bg-line/70" />
                <div className="absolute inset-x-0 top-1/2 h-px bg-line/70" />
                <div className="absolute inset-x-0 bottom-0 grid h-full items-end gap-1.5" style={{ gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))` }}>
                  {data.map((row) => (
                    <button
                      key={row.key}
                      type="button"
                      aria-label={`${row.label}: ${row.offers} ${labels.offers}, ${row.requests} ${labels.requests}`}
                      onMouseEnter={() => setActive(row)}
                      onFocus={() => setActive(row)}
                      onClick={() => {
                        setActive(row);
                        setPopup(row);
                      }}
                      className="group relative flex h-full min-w-0 items-end justify-center gap-1 rounded-t-md outline-offset-2"
                    >
                      <span
                        className="w-[32%] rounded-t-[5px] bg-brand transition-[height,opacity] duration-300 group-hover:opacity-80"
                        style={{ height: `${(row.offers / max) * 82}%`, minHeight: row.offers ? 4 : 0 }}
                      />
                      <span
                        className="w-[32%] rounded-t-[5px] bg-blue transition-[height,opacity] duration-300 group-hover:opacity-80"
                        style={{ height: `${(row.requests / max) * 82}%`, minHeight: row.requests ? 4 : 0 }}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid gap-1 pt-2" style={{ gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))` }}>
                {data.map((row) => (
                  <span key={row.key} className={`truncate text-center text-[11px] ${activeDatum?.key === row.key ? "font-semibold text-ink" : "text-muted"}`}>{row.label}</span>
                ))}
              </div>
              {activeDatum && (
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 rounded-lg bg-canvas px-3 py-2 text-[13px] tabular-nums" aria-live="polite">
                  <span className="font-semibold">{activeDatum.label}</span>
                  <span>{labels.offers}: {activeDatum.offers}</span>
                  <span>{labels.requests}: {activeDatum.requests}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="grid h-48 place-items-center rounded-xl border border-dashed border-line text-[15px] text-muted">{labels.noChartData}</div>
          )}
        </div>

        <div className="min-w-0 rounded-2xl border border-line bg-canvas p-4">
          <div className="mb-4 flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-mint"><RecycleIcon size={20} /></span>
            <div>
              <h3 className="text-lg font-semibold">{labels.fulfilmentTitle}</h3>
              <p className="text-[13px] leading-normal text-muted">{labels.fulfilmentText}</p>
            </div>
          </div>
          <div className="grid gap-5">
            <Ring percent={offerPercent} label={labels.fulfilmentOffers} value={`${fulfilledOffers} / ${offerDenominator}`} tone="brand" />
            <Ring percent={requestPercent} label={labels.fulfilmentRequests} value={`${fulfilledRequests} / ${requestDenominator}`} tone="blue" />
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-4 text-[13px]">
            <div><dt className="text-muted">{labels.offers} · {labels.open}</dt><dd className="mt-0.5 font-semibold tabular-nums">{openOffers}</dd></div>
            <div><dt className="text-muted">{labels.requests} · {labels.open}</dt><dd className="mt-0.5 font-semibold tabular-nums">{openRequests}</dd></div>
            <div><dt className="text-muted">{labels.offers} · {labels.ended}</dt><dd className="mt-0.5 font-semibold tabular-nums">{endedOffers}</dd></div>
            <div><dt className="text-muted">{labels.requests} · {labels.ended}</dt><dd className="mt-0.5 font-semibold tabular-nums">{endedRequests}</dd></div>
            <div className="col-span-2"><dt className="text-muted">{labels.withdrawn}</dt><dd className="mt-0.5 font-semibold tabular-nums">{withdrawnRequests}</dd></div>
          </dl>
        </div>
      </div>
      {popup && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[#17221d]/60 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPopup(null); }}>
          <div role="dialog" aria-modal="true" aria-labelledby="dashboard-chart-popup-title" className="max-h-[min(38rem,calc(100dvh-2rem))] w-[min(38rem,100%)] overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_24px_70px_rgb(16_32_24/0.28)]">
            <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
              <h3 id="dashboard-chart-popup-title" className="text-lg font-semibold">{labels.chartPopupTitle} {popup.label}</h3>
              <button type="button" onClick={() => setPopup(null)} className="min-h-10 rounded-lg border border-line px-3 text-[13px] font-semibold hover:bg-mint">{labels.chartPopupClose}</button>
            </div>
            <div className="scroll-thin grid max-h-[calc(100dvh-8rem)] gap-5 overflow-y-auto p-5">
              <div>
                <h4 className="mb-2 text-[13px] font-semibold text-muted">{labels.chartPopupOffers} ({popupOffers.length})</h4>
                {popupOffers.length === 0 ? <p className="text-[13px] text-muted">–</p> : (
                  <ul className="grid gap-2">
                    {popupOffers.map((item) => <li key={item.id} className="flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2 text-[13px]"><span className="min-w-0 break-words font-medium">{item.title}</span><time className="flex-none text-muted" dateTime={item.date ?? undefined}>{item.date ? dateFormat.format(new Date(item.date)) : ""}</time></li>)}
                  </ul>
                )}
              </div>
              <div>
                <h4 className="mb-2 text-[13px] font-semibold text-muted">{labels.chartPopupRequests} ({popupRequests.length})</h4>
                {popupRequests.length === 0 ? <p className="text-[13px] text-muted">–</p> : (
                  <ul className="grid gap-2">
                    {popupRequests.map((item) => <li key={item.id} className="flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2 text-[13px]"><span className="min-w-0 break-words font-medium">{item.title}</span><time className="flex-none text-muted" dateTime={item.date ?? undefined}>{item.date ? dateFormat.format(new Date(item.date)) : ""}</time></li>)}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </Section>
  );
}
