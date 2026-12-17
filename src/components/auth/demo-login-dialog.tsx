"use client";

import { useRef } from "react";
import type { Locale } from "@/i18n/messages";
import { demoMessages } from "@/i18n/demo";
import { DemoLogins } from "./demo-logins";
import { ArrowRightIcon } from "@/components/ui/icons";

export function DemoLoginDialog({
  locale,
  next,
  label,
}: {
  locale: Locale;
  next: string;
  label: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeLabel = locale === "de" ? "Schließen" : "Close";

  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        aria-haspopup="dialog"
        className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-lg border border-line bg-canvas font-semibold text-ink hover:border-brand/50 hover:bg-mint"
      >
        {label}
        <ArrowRightIcon size={17} />
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="demo-login-dialog-heading"
        className="light-island m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[620px] overflow-y-auto rounded-2xl border border-line bg-surface p-0 text-ink shadow-[0_24px_80px_rgb(20_35_28/0.35)] backdrop:bg-[#17221d]/55"
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-surface px-5 py-4 sm:px-7">
          <h2 id="demo-login-dialog-heading" className="text-[1.25rem] font-semibold">
            {demoMessages[locale].logins.heading}
          </h2>
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="rounded-lg border border-line px-3 py-2 text-sm font-semibold hover:bg-canvas"
          >
            {closeLabel}
          </button>
        </div>
        <div className="px-5 py-5 sm:px-7 sm:pb-7">
          <DemoLogins locale={locale} next={next} onManualLogin={() => {
            dialog.current?.close();
            document.getElementById("identifier")?.focus();
          }} />
        </div>
      </dialog>
    </>
  );
}
