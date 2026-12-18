import type { Formatters } from "@/components/offers/format";
import type { PlatformMessages } from "@/i18n/platform";
import type { listAllocations } from "@/server/dal/interests";

type Allocations = Awaited<ReturnType<typeof listAllocations>>;
const COLOURS = ["#2f7d5b", "#c9892b", "#3a6ea5", "#8a4f9e", "#b5483a", "#5b8c2a"];

/** Dashboard bars: each own listing split into the accepted shares and what is left; below, what is provided to or by this site. */
export function AllocationPanel({ data, t, format }: { data: Allocations; t: PlatformMessages["interests"]; format: Formatters }) {
  const { listings, incoming, outgoing } = data;
  const line = (item: Allocations["incoming"][number], phrase: string) => (
    <li key={item.id} className="flex flex-wrap justify-between gap-x-3 border-b border-line py-1.5 text-[14px] last:border-b-0">
      <span className="min-w-0 break-words">{item.title}</span>
      <span className="font-semibold tabular-nums">{format.quantity(item.quantity, item.unitKey)} {phrase} {item.site}</span>
    </li>
  );
  if (listings.length + incoming.length + outgoing.length === 0) return <p className="text-[15px] text-muted">{t.allocNone}</p>;
  return (
    <div className="grid gap-5">
      {listings.map((entry) => {
        const base = Math.max(entry.total, entry.parts.reduce((sum, part) => sum + part.quantity, 0)) || 1;
        return (
          <div key={`${entry.kind}-${entry.listingId}`} className="grid gap-2">
            <p className="text-[15px] font-semibold break-words">
              {entry.kind === "offer" ? t.allocOffer : t.allocRequest}: {entry.title} · {t.allocTotal} {format.quantity(entry.total, entry.unitKey)}
            </p>
            <div className="flex h-5 overflow-hidden rounded-full border border-line bg-mint" role="img" aria-label={`${format.quantity(entry.total, entry.unitKey)}, ${format.quantity(entry.left, entry.unitKey)} ${t.allocLeft}`}>
              {entry.parts.map((part, index) => <span key={index} title={`${part.site}: ${format.quantity(part.quantity, entry.unitKey)}`} style={{ width: `${(part.quantity / base) * 100}%`, backgroundColor: COLOURS[index % COLOURS.length] }} />)}
            </div>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
              {entry.parts.map((part, index) => (
                <li key={index} className="inline-flex items-center gap-1.5">
                  <span className="size-3 rounded-sm" style={{ backgroundColor: COLOURS[index % COLOURS.length] }} />
                  {format.quantity(part.quantity, entry.unitKey)} {t.allocToSite} {part.site}
                </li>
              ))}
              <li className="inline-flex items-center gap-1.5 font-semibold"><span className="size-3 rounded-sm border border-line bg-mint" />{format.quantity(entry.left, entry.unitKey)} {t.allocLeft}</li>
            </ul>
          </div>
        );
      })}
      {incoming.length > 0 && <div><h3 className="mb-1 text-[14px] font-semibold">{t.allocIncoming}</h3><ul>{incoming.map((item) => line(item, t.allocProvidedBy))}</ul></div>}
      {outgoing.length > 0 && <div><h3 className="mb-1 text-[14px] font-semibold">{t.allocOutgoing}</h3><ul>{outgoing.map((item) => line(item, t.allocProvidedTo))}</ul></div>}
    </div>
  );
}
