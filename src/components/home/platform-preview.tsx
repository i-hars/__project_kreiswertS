"use client";
// Start page hero: a stylised window of the platform. Decorative (one image for assistive technology), it shows only the
// real platform figures and texts of the current language – no invented numbers. Theme tokens keep it right in light and dark.
import { BuildingIcon, HandshakeIcon, MapIcon, RecycleIcon, ShieldCheckIcon, XIcon } from "@/components/ui/icons";
import { useRef } from "react";
import Link from "next/link";

type Figure = { value: string; label: string };

type Props = {
  /** accessible name of the whole picture */
  label: string;
  overview: string;
  title: string;
  newOffer: string;
  /** the three platform numbers, already formatted ("–" when unavailable) */
  figures: Figure[];
  verified: string;
  verifiedInfoTitle: string;
  verifiedInfoText: string;
  verifiedClose: string;
  network: string;
  businessesHref: string;
};

/** widths of the placeholder rows – decoration only, no data */
const ROWS = ["72%", "58%", "41%"];

export function PlatformPreview({ label, overview, title, newOffer, figures, verified, verifiedInfoTitle, verifiedInfoText, verifiedClose, network, businessesHref }: Props) {
  const verifiedDialog = useRef<HTMLDialogElement>(null);
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  return (
    <div
      aria-label={label}
      className="relative isolate min-h-[340px] overflow-hidden rounded-[1.75rem] border border-line/70 bg-app shadow-[0_30px_80px_rgb(38_49_53/0.14)] sm:min-h-[500px]"
    >
      <div className="absolute top-1/2 left-1/2 w-[min(650px,88%)] -translate-x-1/2 -translate-y-1/2 overflow-hidden sm:top-[56%] rounded-[1.6rem] border-8 border-line bg-surface shadow-[0_35px_55px_rgb(26_38_43/0.24)] sm:border-[14px]">
        <div className="flex h-10 items-center justify-between gap-3 border-b border-line px-4">
          <span className="font-display text-[13px] font-extrabold tracking-[-0.02em]" translate="no">
            kreiswert<span className="text-highlight">S</span>
          </span>
          <span className="rounded-full bg-brand px-2.5 py-1 text-[11px] font-semibold text-white">+ {newOffer}</span>
        </div>

        <div className="grid sm:grid-cols-[64px_minmax(0,1fr)]">
          <div className="hidden content-start gap-2 border-r border-line px-3 py-4 sm:grid">
            {[BuildingIcon, RecycleIcon, MapIcon, HandshakeIcon].map((Icon, index) => (
              <span key={index} className={`grid size-9 place-items-center rounded-lg ${index === 0 ? "bg-mint text-ink" : "text-muted"}`}>
                <Icon size={16} />
              </span>
            ))}
          </div>

          <div className="grid gap-3 p-4 sm:p-5">
            <div>
              <button type="button" onClick={() => scrollTo("platform-numbers")} className="rounded text-[11px] font-semibold tracking-[0.12em] text-muted uppercase hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                {overview}
              </button>
              <p className="mt-1 text-[17px] leading-tight font-semibold sm:text-[20px]">{title}</p>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              {figures.map((figure, index) => (
                index === 0 ? (
                  <Link key={figure.label} href={businessesHref} className="flex items-baseline gap-2 rounded-lg border border-line px-3 py-2 hover:bg-mint sm:block sm:py-3">
                    <p className="text-[16px] font-semibold tabular-nums sm:text-[20px]">{figure.value}</p>
                    <p className="text-[11px] leading-snug text-muted sm:mt-1">{figure.label}</p>
                  </Link>
                ) : (
                  <div key={figure.label} className="flex items-baseline gap-2 rounded-lg border border-line px-3 py-2 sm:block sm:py-3">
                    <p className="text-[16px] font-semibold tabular-nums sm:text-[20px]">{figure.value}</p>
                    <p className="text-[11px] leading-snug text-muted sm:mt-1">{figure.label}</p>
                  </div>
                )
              ))}
            </div>

            <div className="hidden grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)] gap-2 sm:grid">
              <div className="grid content-center gap-3 rounded-lg border border-line p-3">
                {ROWS.map((width) => (
                  <div key={width} className="flex items-center gap-3">
                    <span className="h-2 w-14 flex-none rounded-full bg-line" />
                    <span className="h-1.5 flex-1 rounded-full bg-mint">
                      <span className="block h-full rounded-full bg-brand/70" style={{ width }} />
                    </span>
                  </div>
                ))}
              </div>
              <div className="grid content-between gap-3 rounded-lg bg-[#19372b] p-3 text-white">
                <RecycleIcon size={18} />
                <svg viewBox="0 -2 120 64" className="h-14 w-full" aria-hidden="true">
                  <path d="M0 48 C18 44,25 30,42 35 S67 24,78 28 S102 12,120 8" fill="none" stroke="#dbe9e2" strokeWidth="3" />
                </svg>
              </div>
            </div>
          </div>
        </div>
      </div>

      <button type="button" onClick={() => verifiedDialog.current?.showModal()} className="absolute top-5 right-6 z-10 hidden items-center gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-[13px] font-semibold whitespace-nowrap text-ink shadow-[0_14px_35px_rgb(38_49_53/0.16)] hover:bg-mint sm:flex">
        <ShieldCheckIcon size={17} className="flex-none text-blue" />
        {verified}
      </button>
      <button type="button" onClick={() => scrollTo("how-it-works")} className="absolute bottom-5 left-6 z-10 hidden items-center gap-3 rounded-xl bg-[#19372b] px-4 py-2.5 text-[13px] font-semibold whitespace-nowrap text-white shadow-[0_14px_35px_rgb(38_49_53/0.22)] hover:bg-[#244936] sm:flex">
        <span className="grid size-9 flex-none place-items-center rounded-full bg-white/10">
          <RecycleIcon size={18} />
        </span>
        {network}
      </button>
      <dialog
        ref={verifiedDialog}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-2xl border border-line bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/70"
      >
        <div className="grid gap-4 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <h2 className="text-xl font-semibold">{verifiedInfoTitle}</h2>
            <button type="button" onClick={() => verifiedDialog.current?.close()} aria-label={verifiedClose} className="grid size-10 flex-none place-items-center rounded-full border border-line hover:bg-mint">
              <XIcon size={18} />
            </button>
          </div>
          <p className="text-[15px] leading-relaxed text-muted">{verifiedInfoText}</p>
        </div>
      </dialog>
    </div>
  );
}
