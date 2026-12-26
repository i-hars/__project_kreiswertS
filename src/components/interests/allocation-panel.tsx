"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { PlatformMessages } from "@/i18n/platform";
import type { listAllocations, listInterests } from "@/server/dal/interests";
import { apiErrorText, apiRequest } from "@/lib/api-client";
import { CheckIcon, HandshakeIcon, XIcon } from "@/components/ui/icons";
import { buttonQuiet, buttonSecondary } from "@/components/ui/elements";

type Allocations = Awaited<ReturnType<typeof listAllocations>>;
type Interests = Awaited<ReturnType<typeof listInterests>>;
const COLOURS = ["#19372b", "#4d7380", "#c17a32", "#8a4f9e", "#b85c42", "#5b8c2a"];

export function AllocationPanel({
  data,
  interests,
  offerTotals,
  requestTotals,
  siteId,
  t,
  errors,
  locale,
}: {
  data: Allocations;
  interests: Interests;
  offerTotals: { id: number; title: string; quantity: number | null; unitKey: string | null }[];
  requestTotals: { id: number; title: string; quantity: number | null; unitKey: string | null }[];
  siteId: number;
  t: PlatformMessages["interests"];
  errors: PlatformMessages["errors"];
  locale: "de" | "en";
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [adjusting, setAdjusting] = useState<number | null>(null);
  const [quantity, setQuantity] = useState("");
  const [managementKind, setManagementKind] = useState<"offer" | "request">("request");

  async function run(id: number, path: string, body: unknown) {
    setBusy(id);
    setError("");
    const result = await apiRequest("POST", path, body);
    setBusy(null);
    if (!result.ok) {
      setError(apiErrorText(result.error, errors));
      return;
    }
    setAdjusting(null);
    setQuantity("");
    router.refresh();
  }

  const pending = interests.filter((item) => item.status === "pending");
  const pendingGroups = [...pending.reduce((groups, item) => {
    const key = `${item.kind}:${item.listingId}`;
    const group = groups.get(key) ?? { kind: item.kind, listingId: item.listingId, title: item.title, items: [] as typeof pending };
    group.items.push(item);
    groups.set(key, group);
    return groups;
  }, new Map<string, { kind: "offer" | "request"; listingId: number; title: string; items: typeof pending }>()).values()];
  const offerListings = offerTotals
    .filter((listing) => listing.quantity != null && listing.unitKey != null)
    .map((listing) => {
      const accepted = data.listings.find((entry) => entry.kind === "offer" && entry.listingId === listing.id);
      return {
        kind: "offer" as const,
        listingId: listing.id,
        title: listing.title,
        total: Number(listing.quantity),
        unitKey: listing.unitKey!,
        left: 0,
        parts: accepted?.parts ?? [],
      };
    })
    .map((entry) => ({ ...entry, allocated: entry.parts.reduce((sum, part) => sum + part.quantity, 0), left: Math.max(0, entry.total - entry.parts.reduce((sum, part) => sum + part.quantity, 0)) }));
  const requestListings = requestTotals
    .filter((listing) => listing.quantity != null && listing.unitKey != null)
    .map((listing) => {
      const accepted = data.listings.find((entry) => entry.kind === "request" && entry.listingId === listing.id);
      return {
        kind: "request" as const,
        listingId: listing.id,
        title: listing.title,
        total: Number(listing.quantity),
        unitKey: listing.unitKey!,
        left: 0,
        parts: accepted?.parts ?? [],
      };
    })
    .map((entry) => ({ ...entry, allocated: entry.parts.reduce((sum, part) => sum + part.quantity, 0), left: Math.max(0, entry.total - entry.parts.reduce((sum, part) => sum + part.quantity, 0)) }));
  const accepted = interests.filter((item) => item.status === "accepted");
  if (data.listings.length + data.incoming.length + data.outgoing.length + interests.length === 0) {
    return <p className="text-[15px] text-muted">{t.allocNone}</p>;
  }

  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });
  const quantityText = (value: number, unitKey: string) => `${number.format(value)} ${unitKey}`;
  const money = new Intl.NumberFormat(locale, { style: "currency", currency: "EUR" });

  return (
    <div className="grid gap-6">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {([
          { kind: "offer" as const, title: t.myOffer, entries: offerListings, tone: "text-brand", pill: "bg-mint text-brand" },
          { kind: "request" as const, title: t.myRequest, entries: requestListings, tone: "text-blue", pill: "bg-blue-soft text-blue" },
        ]).map((column) => (
          <section key={column.kind} className="grid min-w-0 gap-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-[15px] font-semibold">{column.title}</h3>
              <span className="rounded-lg bg-canvas px-2 py-1 text-[13px] font-semibold tabular-nums">{column.entries.length}</span>
            </div>
            {column.entries.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line px-4 py-3 text-[13px] text-muted">{column.kind === "offer" ? t.allocNone : t.allocNone}</p>
            ) : (
              <div className="grid gap-3">
                {column.entries.map((entry) => {
                  const allocated = entry.parts.reduce((sum, part) => sum + part.quantity, 0);
                  const percent = entry.total > 0 ? Math.round((allocated / entry.total) * 100) : 0;
                  return (
                    <article key={`${entry.kind}-${entry.listingId}`} className="overflow-hidden rounded-2xl border border-line bg-canvas">
                      <div className="grid gap-3 border-b border-line p-4 sm:grid-cols-[72px_minmax(0,1fr)]">
                        <div className="relative grid size-[72px] place-items-center">
                          <svg className="-rotate-90 size-[72px]" viewBox="0 0 100 100" role="img" aria-label={`${percent}% ${t.allocTotal}`}>
                            <circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" strokeWidth="8" className="text-line" />
                            <circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" strokeWidth="8" strokeLinecap="round" strokeDasharray={264} strokeDashoffset={264 * (1 - percent / 100)} className={column.tone} />
                          </svg>
                          <span className="absolute text-base font-semibold tabular-nums">{percent}%</span>
                        </div>
                        <div className="min-w-0">
                          <span className={`inline-flex rounded-md px-2 py-1 text-[12px] font-semibold ${column.pill}`}>{column.title}</span>
                          <p className="mt-2 text-[15px] font-semibold break-words">{entry.title}</p>
                          <dl className="mt-3 grid grid-cols-3 gap-2">
                            <div className="rounded-lg bg-surface px-2 py-2"><dt className="text-[11px] text-muted">{t.originalQuantity}</dt><dd className="mt-0.5 text-[13px] font-semibold tabular-nums">{quantityText(entry.total, entry.unitKey)}</dd></div>
                            <div className="rounded-lg bg-surface px-2 py-2"><dt className="text-[11px] text-muted">{t.allocatedQuantity}</dt><dd className="mt-0.5 text-[13px] font-semibold tabular-nums">{quantityText(allocated, entry.unitKey)}</dd></div>
                            <div className="rounded-lg bg-surface px-2 py-2"><dt className="text-[11px] text-muted">{t.remainingQuantity}</dt><dd className="mt-0.5 text-[13px] font-semibold tabular-nums">{quantityText(entry.left, entry.unitKey)}</dd></div>
                          </dl>
                        </div>
                      </div>
                      {entry.parts.length > 0 && (
                        <ul className="grid gap-2 p-3">
                          {entry.parts.map((part, index) => (
                            <li key={index} className="grid gap-1 rounded-lg border border-line bg-surface p-2 text-[13px] sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center">
                              <span className="min-w-0 break-words font-medium">{part.site}</span>
                              <strong className="tabular-nums">{quantityText(part.quantity, entry.unitKey)}</strong>
                              {entry.kind === "request" && <span className="tabular-nums">{part.priceAmount === null ? "—" : part.priceAmount === 0 ? t.freeOfCharge : money.format(part.priceAmount)}</span>}
                              <button
                                type="button"
                                className={buttonSecondary}
                                disabled={busy === part.id}
                                onClick={() => run(part.id, `/api/my/interests/${part.id}/manage`, {})}
                              >
                                {busy === part.id ? "…" : t.moveToManage}
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        ))}
      </div>

      <div className="grid gap-3">
        <div className="flex rounded-xl bg-mint p-1" aria-label={t.candidatesTitle}>
          {(["offer", "request"] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              aria-pressed={managementKind === kind}
              onClick={() => setManagementKind(kind)}
              className={`min-h-10 flex-1 rounded-lg px-3 text-[13px] font-semibold ${managementKind === kind ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"}`}
            >
              {kind === "offer" ? t.companiesForOffer : t.providersForRequest}
            </button>
          ))}
        </div>
      </div>
      {pendingGroups.filter((group) => group.kind === managementKind).length === 0 && (
        <p className="rounded-xl border border-dashed border-line px-4 py-3 text-[13px] text-muted">{t.allocNone}</p>
      )}

      {pendingGroups.filter((group) => group.kind === managementKind).length > 0 && (
        <div className="grid gap-3">
          <div className="flex items-center gap-2">
            <HandshakeIcon size={18} />
            <h3 className="text-[15px] font-semibold">{t.candidatesTitle}</h3>
          </div>
          <p className="text-[13px] leading-normal text-muted">{t.managerText}</p>
          <ul className="grid gap-3">
            {pendingGroups.filter((group) => group.kind === managementKind).map((group) => (
              <li key={`${group.kind}:${group.listingId}`} className="overflow-hidden rounded-2xl border border-line bg-canvas">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3">
                  <div className="min-w-0">
                    <span className={`inline-flex rounded-md px-2 py-1 text-[12px] font-semibold ${group.kind === "request" ? "bg-blue-soft text-blue" : "bg-mint text-brand"}`}>
                      {group.kind === "request" ? t.myRequest : t.myOffer}
                    </span>
                    <p className="mt-2 text-[15px] font-semibold break-words">{group.title}</p>
                    <p className="mt-1 text-[13px] text-muted">
                      {group.kind === "request" ? t.providersForRequest : t.companiesForOffer}
                    </p>
                  </div>
                  <span className="rounded-lg border border-line bg-surface px-2 py-1 text-[13px] font-semibold tabular-nums">
                    {group.items.length}
                  </span>
                </div>
                <ul className="grid gap-2 p-3">
                  {group.items.map((item) => {
                    const isCounter = item.proposedQuantity != null;
                    const counterQuantity = item.proposedQuantity ?? item.quantity;
                    const listingEntry = data.listings.find((entry) => entry.kind === item.kind && entry.listingId === item.listingId);
                    const alreadyAccepted = listingEntry?.parts.reduce((sum, part) => sum + part.quantity, 0) ?? 0;
                    const listingTotal = listingEntry?.total ?? item.listingQuantity ?? counterQuantity;
                    const wouldExceed = counterQuantity + alreadyAccepted > listingTotal + 1e-9;
              return (
                    <li key={item.id} className={`grid gap-3 rounded-xl border p-4 ${isCounter ? "border-amber/50 bg-amber-soft/40 opacity-70" : item.held ? "border-amber/50 bg-amber-soft/40" : "border-line bg-surface"}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold break-words">{item.otherSite?.companyName ?? item.otherSite?.name ?? "?"}</p>
                      <p className="mt-1 text-[13px] text-muted">
                        {item.received ? t.received : t.sentTo}
                        {item.relatedTitle ? ` · ${t.related}: ${item.relatedTitle}` : ""}
                      </p>
                    </div>
                    {item.held && <span className="rounded-md bg-amber-soft px-2 py-1 text-[13px] font-semibold text-notice">{t.held}</span>}
                  </div>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <div className="rounded-lg bg-canvas px-3 py-2"><span className="block text-[12px] text-muted">{t.quantity}</span><strong className="tabular-nums">{quantityText(isCounter ? item.proposedQuantity! : item.quantity, item.unitKey)}</strong></div>
                    {item.priceAmount !== null && <div className="rounded-lg bg-canvas px-3 py-2"><span className="block text-[12px] text-muted">{t.totalPrice}</span><strong className="tabular-nums">{item.priceAmount === 0 ? t.freeOfCharge : money.format(item.priceAmount)}</strong></div>}
                    {isCounter && <div className="rounded-lg bg-canvas px-3 py-2"><span className="block text-[12px] text-muted">{t.proposed}</span><strong className="tabular-nums">{quantityText(item.proposedQuantity!, item.unitKey)}</strong></div>}
                  </div>

                  {adjusting === item.id ? (
                    <div className="flex flex-wrap items-end gap-2">
                      <label className="grid gap-1 text-[13px] font-medium">
                        {t.quantity}
                        <input
                          type="number"
                          min="0.001"
                          step="0.001"
                          value={quantity}
                          onChange={(event) => setQuantity(event.target.value)}
                          className="min-h-10 w-36 rounded-lg border border-line bg-surface px-3 tabular-nums"
                        />
                      </label>
                      <button type="button" className={buttonSecondary} disabled={busy === item.id || !quantity} onClick={() => run(item.id, `/api/my/interests/${item.id}/counter`, { quantity: Number(quantity) })}>
                        {t.submit}
                      </button>
                      <button type="button" className={buttonQuiet} onClick={() => setAdjusting(null)}>{t.cancel ?? "Cancel"}</button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {isCounter ? (
                        <>
                          {item.proposedBySiteId === siteId ? (
                            <p className="rounded-lg bg-amber-soft px-3 py-2 text-[13px] font-semibold text-notice">{t.waitingForCounter}</p>
                          ) : (
                            <>
                              {wouldExceed && <p className="w-full rounded-lg border border-danger/40 bg-danger-soft px-3 py-2 text-[13px] text-danger">{t.exceedsTotal}</p>}
                              <button type="button" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-map-park px-4 text-[13px] font-semibold text-white" disabled={busy === item.id || wouldExceed} onClick={() => run(item.id, `/api/my/interests/${item.id}/decision`, { decision: "accepted" })}><CheckIcon size={15} />{t.acceptCounter}</button>
                              <button type="button" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-danger/40 bg-danger-soft px-4 text-[13px] font-semibold text-danger" disabled={busy === item.id} onClick={() => run(item.id, `/api/my/interests/${item.id}/decision`, { decision: "declined" })}><XIcon size={15} />{t.rejectCounter}</button>
                              {wouldExceed && <button type="button" className={buttonSecondary} onClick={() => { setAdjusting(item.id); setQuantity(String(counterQuantity)); }}>{t.adjust}</button>}
                            </>
                          )}
                        </>
                      ) : (
                        <>
                          {item.received && wouldExceed && <p className="w-full rounded-lg border border-danger/40 bg-danger-soft px-3 py-2 text-[13px] text-danger">{t.exceedsTotal}</p>}
                          {item.received && <button type="button" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-map-park px-4 text-[13px] font-semibold text-white" disabled={busy === item.id || wouldExceed} onClick={() => run(item.id, `/api/my/interests/${item.id}/decision`, { decision: "accepted" })}><CheckIcon size={15} />{t.accept}</button>}
                          {item.received && <button type="button" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-danger/40 bg-danger-soft px-4 text-[13px] font-semibold text-danger" disabled={busy === item.id} onClick={() => run(item.id, `/api/my/interests/${item.id}/decision`, { decision: "declined" })}><XIcon size={15} />{t.decline}</button>}
                          <button type="button" className={buttonSecondary} disabled={busy === item.id} onClick={() => { setAdjusting(item.id); setQuantity(String(item.quantity)); }}>{t.adjust}</button>
                        </>
                      )}
                      <button type="button" className={buttonQuiet} disabled={busy === item.id} onClick={() => run(item.id, `/api/my/interests/${item.id}/hold`, { held: !item.held })}>{item.held ? t.release : t.hold}</button>
                    </div>
                  )}
                    </li>
                  );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      )}

      {error && <p role="alert" className="rounded-lg border border-danger/40 bg-danger-soft px-3 py-2 text-[13px] text-danger">{error}</p>}
    </div>
  );
}
