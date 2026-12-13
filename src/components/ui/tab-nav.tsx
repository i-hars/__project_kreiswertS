// Row of page tabs as plain links – the current page is marked with aria-current, so it works without JavaScript.
import Link from "next/link";

export type Tab<K extends string> = { key: K; href: string; label: string };

export function TabNav<K extends string>({ label, tabs, current, compact = false }: { label: string; tabs: Tab<K>[]; current: K; compact?: boolean }) {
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
                className={`flex min-h-11 items-center border-b-2 font-semibold ${compact ? "h-full justify-center rounded-t-lg px-1 text-center text-[13px] break-words aria-[current=page]:bg-mint sm:px-3 sm:text-[15px]" : "-mb-px px-3 text-[15px] whitespace-nowrap"} ${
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
