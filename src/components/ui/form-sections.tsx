// List of sections next to a long form (layout "Form:A", user 2026-11-28): numbered links to the form's sections,
// the current one marked. From 1280 px a column of 3 that stays in view, from 1024 px a row above fields and side
// column, below that a wrapping row. Used by the offer and the request form; the form decides what a click does.
// Since 2026-12-10 (user: "erst die zwingenden Felder, weiter unten die optionalen") both forms show the required
// sections first and the optional ones below, under their own heading – the list groups its links the same way.
import type { ReactNode } from "react";
import { cardClass } from "@/components/ui/elements";
import { ChevronDownIcon } from "@/components/ui/icons";

type Item<K extends string> = { key: K; label: string };

export const compactListingForm = "[&_summary_h2]:text-lg [&_h3]:text-base [&_label]:text-sm [&_legend]:text-sm [&>div>h2]:text-xl";

type Props<K extends string> = {
  title: string;
  /** Groups in order, e.g. required and optional sections; numbering runs on across the groups. */
  groups: { title: string; items: Item<K>[] }[];
  current: K;
  /** Called on a click or Enter on a link; the link's own jump is prevented. */
  onGo: (key: K) => void;
};

/** The id of a form section's element (`<details>`), the target of its link. */
export const sectionId = (key: string) => `section-${key}`;

export function FormSectionList<K extends string>({ title, groups, current, onGo }: Props<K>) {
  let number = 0;
  return (
    <nav aria-labelledby="form-sections" className={`${cardClass} grid gap-3 lg:col-span-12 xl:sticky xl:top-6 xl:col-span-3 xl:px-4`}>
      <h2 id="form-sections" className="text-[1.375rem] leading-tight font-semibold tracking-[-0.01em] xl:px-2">
        {title}
      </h2>
      <div className="flex flex-wrap gap-x-6 gap-y-3 xl:grid">
        {groups.map((group, groupIndex) => {
          const start = number + 1;
          const labelId = `form-sections-group-${groupIndex}`;
          number += group.items.length;
          return (
            <div key={group.title} className="grid min-w-0 content-start gap-1">
              {/* a label of the list, not a heading: the form's own sections carry the headings */}
              <p id={labelId} className="text-[13px] leading-normal font-semibold tracking-[0.04em] uppercase xl:px-2">
                {group.title}
              </p>
              <ol start={start} aria-labelledby={labelId} className="flex flex-wrap gap-1 xl:grid">
                {group.items.map(({ key, label }, index) => (
                  <li key={key} className="min-w-0">
                    <a
                      href={`#${sectionId(key)}`}
                      aria-current={current === key ? "step" : undefined}
                      onClick={(event) => {
                        event.preventDefault();
                        onGo(key);
                      }}
                      className={`flex min-h-11 items-center gap-3 rounded-lg py-1.5 pr-3 pl-2 text-[15px] leading-snug font-medium hover:bg-mint ${current === key ? "bg-mint" : ""}`}
                    >
                      <span className={`grid size-7 flex-none place-items-center rounded-full border text-[13px] leading-none font-semibold tabular-nums ${current === key ? "border-brand bg-brand text-white" : "border-line"}`}>
                        {start + index}
                      </span>
                      <span className="min-w-0 break-words hyphens-auto">{label}</span>
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          );
        })}
      </div>
    </nav>
  );
}

/** One numbered section of a long form that opens and closes; its heading row is the `<summary>`. */
export function FormSection({
  id,
  number,
  title,
  open,
  onOpenChange,
  onFocus,
  children,
}: {
  id: string;
  number: number;
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onFocus: () => void;
  children: ReactNode;
}) {
  return (
    <details
      id={sectionId(id)}
      open={open}
      onToggle={(event) => {
        const isOpen = event.currentTarget.open;
        if (isOpen !== open) onOpenChange(isOpen);
      }}
      onFocusCapture={onFocus}
      className="group scroll-mt-6 rounded-2xl border border-line bg-surface"
    >
      <summary className="flex list-none items-center justify-between gap-4 rounded-2xl px-5 py-4 sm:px-6 [&::-webkit-details-marker]:hidden">
        <h2 className="min-w-0 text-[1.375rem] leading-tight font-semibold tracking-[-0.01em] text-balance">
          {number}. {title}
        </h2>
        <ChevronDownIcon size={20} className="flex-none transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="grid gap-5 border-t border-line p-5 sm:p-6">{children}</div>
    </details>
  );
}

/** Heading above the optional sections: says that everything below may stay empty. */
export function OptionalPartHeading({ title, text }: { title: string; text: string }) {
  return (
    <div className="grid gap-1 pt-6">
      <h2 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.015em] text-balance">{title}</h2>
      <p className="max-w-[65ch] text-[15px] leading-relaxed text-pretty">{text}</p>
    </div>
  );
}
