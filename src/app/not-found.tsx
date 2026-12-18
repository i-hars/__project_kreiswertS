// 404 for every unknown address and for notFound().
import Link from "next/link";
import { getLocale } from "@/i18n/locale";
import { messages } from "@/i18n/messages";
import { buttonPrimary } from "@/components/ui/elements";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { ROUTES } from "@/components/layout/links";

export default async function NotFound() {
  const locale = await getLocale();
  const t = messages[locale];
  const e = t.platform.errorPages;
  return (
    <>
      <SiteHeader t={t} locale={locale} variant="login" />
      <main id="content" className="mx-auto grid w-full max-w-[640px] content-start justify-items-start gap-5 px-5 py-16 sm:px-8">
        <h1 className="text-[clamp(2rem,3vw,2.5rem)] leading-tight font-semibold tracking-[-0.025em] text-balance">{e.notFoundTitle}</h1>
        <p className="text-[15px] leading-relaxed text-pretty">{e.notFoundText}</p>
        <Link href={ROUTES.home} className={buttonPrimary}>
          {e.home}
        </Link>
      </main>
      <SiteFooter t={t} />
    </>
  );
}
