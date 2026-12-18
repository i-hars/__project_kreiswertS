// Confirm the e-mail address – only used when the server sends mail (src/server/mail.ts). The states:
// ?sent=1 right after the registration · ?token=… the link from the mail: a button confirms, opening the page does not
// (mail programs open links on their own) · ?done=1 where Better Auth sends the browser afterwards, with ?error=…
// added when the link does not work · none: somebody asks for a new link.
import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale } from "@/i18n/locale";
import { messages } from "@/i18n/messages";
import { mailEnabled } from "@/server/mail";
import { Notice, buttonPrimary } from "@/components/ui/elements";
import { ArrowLeftIcon } from "@/components/ui/icons";
import { AuthBrandCard } from "@/components/auth/auth-brand-card";
import { VerifyEmailForm } from "@/components/auth/verify-email-form";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { EMAIL_CONFIRMED, ROUTES } from "@/components/layout/links";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function VerifyEmailPage({ searchParams }: Props) {
  if (!mailEnabled()) redirect(ROUTES.login);
  const query = await searchParams;
  const locale = await getLocale();
  const t = messages[locale];
  const v = t.platform.verifyEmail;
  const state = query.error !== undefined ? "error" : typeof query.token === "string" ? "confirm" : query.sent !== undefined ? "sent" : query.done !== undefined ? "done" : "resend";
  return (
    <>
      <SiteHeader t={t} locale={locale} variant="login" />
      <main id="content" className="mx-auto grid w-full max-w-[1328px] items-center gap-12 px-5 py-10 sm:px-8 lg:grid-cols-[minmax(0,620px)_minmax(0,448px)] lg:justify-between lg:gap-16 lg:px-16 lg:py-12">
        <AuthBrandCard t={t.login} />
        <section className="w-full max-w-[448px] justify-self-center lg:justify-self-auto">
          <Link href={ROUTES.login} className="inline-flex items-center gap-1.5 text-sm hover:underline">
            <ArrowLeftIcon size={14} />
            {t.platform.recovery.backToLogin}
          </Link>
          <h1 className="mt-4 text-[clamp(2rem,3vw,2.5rem)] leading-tight font-semibold tracking-[-0.025em] text-balance">{state === "done" ? v.doneTitle : v.title}</h1>
          {state === "done" ? (
            <div className="mt-6 grid gap-4">
              <Notice tone="success">{v.done}</Notice>
              <Link href={`${ROUTES.login}?next=${encodeURIComponent(ROUTES.registerSite)}`} className={buttonPrimary}>
                {t.login.submit}
              </Link>
            </div>
          ) : state === "confirm" ? (
            <form action="/api/auth/verify-email" className="mt-6 grid gap-5">
              <p className="text-[15px] leading-relaxed text-pretty">{v.confirmIntro}</p>
              <input type="hidden" name="token" value={String(query.token)} />
              <input type="hidden" name="callbackURL" value={EMAIL_CONFIRMED} />
              <button type="submit" className={buttonPrimary}>
                {v.confirm}
              </button>
            </form>
          ) : (
            <>
              {state === "sent" && (
                <div className="mt-6 grid gap-4">
                  <Notice tone="success">{v.sentIntro}</Notice>
                  <p className="text-[15px] leading-relaxed text-pretty">{v.sentNote}</p>
                </div>
              )}
              {state === "error" && (
                <div className="mt-6">
                  <Notice tone="attention">{v.invalid}</Notice>
                </div>
              )}
              <VerifyEmailForm t={t} />
            </>
          )}
        </section>
      </main>
      <SiteFooter t={t} />
    </>
  );
}
