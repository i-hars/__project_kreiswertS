"use client";

import { useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Locale } from "@/i18n/messages";
import { termHelp, type Term } from "@/i18n/term-help";
import { InfoIcon, XIcon } from "./icons";

type Props = { term: Term; label: string; locale: Locale };

export function TermHelp({ term, label, locale }: Props) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const title = useId();
  const description = useId();
  const text = termHelp[locale];

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label={`${text.explain} ${label}`}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="my-[-4px] inline-grid size-8 shrink-0 place-items-center rounded-full align-middle text-muted hover:bg-mint hover:text-ink focus-visible:outline-2 focus-visible:outline-brand"
      >
        <InfoIcon size={17} />
      </button>
      {/* Keep the modal outside labels, headings, tables and forms. */}
      {open && createPortal(
        <dialog
          ref={(dialog) => { if (dialog && !dialog.open) dialog.showModal(); }}
          aria-labelledby={title}
          aria-describedby={description}
          onClick={(event) => {
            if (event.target === event.currentTarget) event.currentTarget.close();
          }}
          onClose={() => {
            setOpen(false);
            trigger.current?.focus({ preventScroll: true });
          }}
          className="scroll-thin m-auto max-h-[calc(100dvh-2rem)] w-[min(26rem,calc(100%-2rem))] overflow-y-auto rounded-2xl border border-line bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/40"
        >
          <div className="grid gap-2 p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 id={title} className="min-w-0 text-lg font-semibold break-words">{label}</h2>
              <button type="button" aria-label={text.close} onClick={(event) => event.currentTarget.closest("dialog")?.close()}
                className="grid size-11 shrink-0 place-items-center rounded-full border border-line hover:bg-mint">
                <XIcon size={18} />
              </button>
            </div>
            <p id={description} className="text-[15px] leading-relaxed">{text[term]}</p>
          </div>
        </dialog>,
        document.body,
      )}
    </>
  );
}
