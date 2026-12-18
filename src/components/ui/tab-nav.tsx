// Row of page tabs as plain links – the current page is marked with aria-current, so it works without JavaScript.
import Link from "next/link";

export type Tab<K extends string> = { key: K; href: string; label: string };

export function TabNav<K extends string>({
  label,
  tabs,
  current,
  segmented = false,
}: {
  label: string;
  tabs: Tab<K>[];
  current: K;
  /** A switch; the last tab (what has ended) stands apart on the right. */
  segmented?: boolean;
}) {
  if (segmented) {
    const tabLink = (tab: Tab<K>, shape: string) => (
      <Link
        key={tab.key}
        href={tab.href}
        aria-current={tab.key === current ? "page" : undefined}
        className={`flex min-h-11 items-center justify-center rounded-lg px-3 text-[13px] font-semibold whitespace-nowrap transition-colors motion-reduce:transition-none sm:px-4 sm:text-[14px] ${shape} ${
          tab.key === current ? "bg-brand text-white shadow-[0_2px_8px_rgb(34_57_46/0.24)]" : "text-muted hover:bg-mint hover:text-ink"
        }`}
      >
        {tab.label}
      </Link>
    );
    return (
      <nav aria-label={label} className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 gap-0.5 rounded-xl border border-line bg-surface/70 p-0.5">{tabs.slice(0, -1).map((tab) => tabLink(tab, ""))}</div>
        {tabs.slice(-1).map((tab) => tabLink(tab, "ml-auto border border-line"))}
      </nav>
    );
  }
  return (
    <nav aria-label={label} className="min-w-0">
      <ul className="scroll-thin -mx-1 flex gap-1 overflow-x-auto border-b border-line px-1">
        {tabs.map((tab) => {
          const active = tab.key === current;
          return (
            <li key={tab.key} className="flex-none">
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={`-mb-px flex min-h-11 items-center border-b-2 px-3 text-[15px] font-semibold whitespace-nowrap ${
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
