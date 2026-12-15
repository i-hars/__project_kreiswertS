"use client";
// Shown when a page fails while it is rendered. The visitor sees no details, only the digest that stands next to the
// stack trace in the server log. The language comes from <html lang>, which the root layout has already set.
import { useSyncExternalStore } from "react";
import { accountDe, accountEn } from "@/i18n/account";
import { buttonPrimary, buttonSecondary } from "@/components/ui/elements";

const never = () => () => {};

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const lang = useSyncExternalStore(never, () => document.documentElement.lang, () => "de");
  const e = (lang === "en" ? accountEn : accountDe).errorPages;
  return (
    <main id="content" className="mx-auto grid w-full max-w-[640px] content-start justify-items-start gap-5 px-5 py-16 sm:px-8">
      <h1 className="text-[clamp(2rem,3vw,2.5rem)] leading-tight font-semibold tracking-[-0.025em] text-balance">{e.errorTitle}</h1>
      <p className="text-[15px] leading-relaxed text-pretty">{e.errorText}</p>
      {error.digest && (
        <p className="text-[15px]">
          {e.errorRef}: <code>{error.digest}</code>
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={reset} className={buttonPrimary}>
          {e.retry}
        </button>
        {/* a full load, not a <Link>: the client state may be what is broken */}
        <a href="/" className={buttonSecondary}>
          {e.home}
        </a>
      </div>
    </main>
  );
}
