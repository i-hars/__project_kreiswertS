"use client";
// Short explanation behind "Verified companies" on the start page: the trigger opens a native <dialog>.

import { useId, useRef, type ReactNode } from "react";
import { XIcon } from "@/components/ui/icons";

type Props = {
  text: string;
  title: string;
  closeLabel: string;
  trigger: ReactNode;
  className?: string;
};

export function VerifiedInfo({ text, title, closeLabel, trigger, className = "" }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} aria-haspopup="dialog" className={`text-left ${className}`}>
        {trigger}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-2xl border border-line bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/70"
      >
        <div className="grid gap-4 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <h2 id={titleId} className="text-xl font-semibold">{title}</h2>
            <button type="button" onClick={() => dialog.current?.close()} aria-label={closeLabel} className="grid size-11 flex-none place-items-center rounded-full border border-line hover:bg-mint">
              <XIcon size={18} />
            </button>
          </div>
          <p className="text-[15px] leading-relaxed text-muted">{text}</p>
        </div>
      </dialog>
    </>
  );
}
