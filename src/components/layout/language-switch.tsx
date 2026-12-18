"use client";
// DE / EN switch: stores the language in a cookie and re-renders the server components.
import { useRouter } from "next/navigation";
import { LOCALE_COOKIE, LOCALES, type Locale } from "@/i18n/messages";
import { GlobeIcon } from "@/components/ui/icons";

const ONE_YEAR = 60 * 60 * 24 * 365;

/** Stores the language for the server components; the caller re-renders them (router.refresh()). */
export function storeLocale(next: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=${ONE_YEAR}; samesite=lax`;
}

export function LanguageSwitch({ locale, label }: { locale: Locale; label: string }) {
  const router = useRouter();

  function choose(next: Locale) {
    if (next === locale) return;
    storeLocale(next);
    router.refresh();
  }

  return (
    <div role="group" aria-label={label} className="flex items-center gap-1.5 text-sm text-muted">
      <GlobeIcon size={16} />
      {LOCALES.map((code, index) => (
        <span key={code} className="flex items-center gap-1.5">
          {index > 0 && <span aria-hidden="true">/</span>}
          <button
            type="button"
            onClick={() => choose(code)}
            aria-pressed={code === locale}
            lang={code}
            className="rounded px-0.5 uppercase hover:text-ink aria-pressed:font-semibold aria-pressed:text-ink"
          >
            {code}
          </button>
        </span>
      ))}
    </div>
  );
}

export function IconLanguageSwitch({ locale, label }: { locale: Locale; label: string }) {
  const router = useRouter();
  const next = locale === "de" ? "en" : "de";

  function choose() {
    if (next === locale) return;
    storeLocale(next);
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={choose}
      aria-label={`${label}: ${locale === "de" ? "Deutsch" : "English"}. Switch to ${next === "de" ? "Deutsch" : "English"}`}
      title={`${locale === "de" ? "Deutsch" : "English"} / ${next === "de" ? "DE" : "EN"}`}
      className="grid size-10 flex-none place-items-center rounded-full border border-line text-ink transition-colors hover:bg-mint"
      lang={next}
    >
      <span className="relative grid size-10 place-items-center">
        <GlobeIcon size={18} />
        <span className="absolute right-0 bottom-0 rounded-full border border-line bg-surface px-1 text-[11px] leading-[15px] font-bold uppercase">
          {next}
        </span>
      </span>
    </button>
  );
}
