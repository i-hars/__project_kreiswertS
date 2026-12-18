"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeftIcon, ArrowRightIcon } from "@/components/ui/icons";

type Props = { label: string; previous: string; next: string; children: ReactNode };

export function OfferCarousel({ label, previous, next, children }: Props) {
  const list = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  useEffect(() => {
    const row = list.current!;
    function measure() {
      const start = row.scrollLeft <= 1;
      const end = row.scrollWidth - row.clientWidth - row.scrollLeft <= 1;
      setEdges((old) => old.start === start && old.end === end ? old : { start, end });
    }
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    if (row.firstElementChild) observer.observe(row.firstElementChild);
    row.addEventListener("scroll", measure);
    measure();
    return () => {
      observer.disconnect();
      row.removeEventListener("scroll", measure);
    };
  }, [children]);

  function move(direction: number) {
    const row = list.current!;
    const [first, second] = row.children;
    if (!second) return;
    const step = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
    row.scrollBy({ left: direction * step });
  }

  const button = "grid size-11 place-items-center rounded-full border border-line bg-surface enabled:hover:bg-mint disabled:opacity-40";
  return (
    <section className="min-w-0" aria-label={label}>
      {!(edges.start && edges.end) && (
        <div className="mb-1 flex justify-end gap-2">
          <button type="button" className={button} aria-label={previous} disabled={edges.start} onClick={() => move(-1)}>
            <ArrowLeftIcon size={18} />
          </button>
          <button type="button" className={button} aria-label={next} disabled={edges.end} onClick={() => move(1)}>
            <ArrowRightIcon size={18} />
          </button>
        </div>
      )}
      <ul ref={list} aria-label={label} tabIndex={0} className="scroll-thin flex snap-x snap-mandatory gap-4 overflow-x-auto pt-1 pb-4 motion-safe:scroll-smooth">
        {children}
      </ul>
    </section>
  );
}
