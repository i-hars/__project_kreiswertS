// Row of page tabs as plain links – the current page is marked with aria-current, so it works without JavaScript.
import Link from "next/link";

export type Tab<K extends string> = { key: K; href: string; label: string };

export function TabNav<K extends string>({
  label,
  tabs,
  current,
  compact = false,
  segmented = false,
}: {
  label: string;
  tabs: Tab<K>[];
  current: K;
  compact?: boolean;
  segmented?: boolean;
}) {
  if (segmented) {
    const switchTabs = tabs.filter((tab) => tab.key === "active" || tab.key === "drafts");
    const endedTabs = tabs.filter((tab) => tab.key !== "active" && tab.key !== "drafts");
    const tabLink = (tab: Tab<K>) => {
      const active = tab.key === current;
      return (
        <Link
          href={tab.href}
          aria-current={active ? "page" : undefined}
          className={`flex min-h-9 items-center justify-center whitespace-nowrap px-3 text-[13px] font-semibold transition-colors sm:min-h-10 sm:px-4 sm:text-[14px] ${
            active ? "bg-brand text-white shadow-[0_2px_8px_rgb(34_57_46/0.24)]" : "bg-surface/50 text-muted shadow-inner hover:bg-mint hover:text-ink"
          }`}
        >
          {tab.label}
        </Link>
      );
    };
    return (
      <nav aria-label={label} className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <div className="inline-grid grid-cols-2 overflow-hidden rounded-xl border border-line bg-surface/70 p-0.5 shadow-[0_1px_2px_rgb(16_32_24/0.04)]">
          {switchTabs.map((tab, index) => (
            <div key={tab.key} className={index > 0 ? "border-l border-line" : ""}>{tabLink(tab)}</div>
          ))}
        </div>
        {endedTabs.map((tab) => {
          const active = tab.key === current;
          return (
            <Link
              key={tab.key}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={`ml-auto flex min-h-9 items-center justify-center rounded-xl border px-3 text-[13px] font-semibold whitespace-nowrap transition-colors sm:min-h-10 sm:px-4 sm:text-[14px] ${
                active ? "border-brand bg-brand text-white shadow-[0_2px_8px_rgb(34_57_46/0.24)]" : "border-line bg-surface/70 text-muted shadow-[0_1px_2px_rgb(16_32_24/0.04)] hover:bg-mint hover:text-ink"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
    );
  }
  return (
    <nav aria-label={label} className="min-w-0">
      <ul className="scroll-thin -mx-1 flex gap-1 overflow-x-auto border-b border-line px-1">
        {tabs.map((tab) => {
          const active = tab.key === current;
          return (
            <li key={tab.key} className={compact ? "min-w-0 flex-auto" : "flex-none"}>
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center border-b-2 font-semibold ${compact ? "min-h-9 h-full justify-center rounded-t-lg px-2 text-center text-[13px] break-words aria-[current=page]:bg-mint sm:min-h-10 sm:px-3 sm:text-[14px]" : "min-h-11 -mb-px px-3 text-[15px] whitespace-nowrap"} ${
                  active ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink"
                }`}
              >
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
