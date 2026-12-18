// Frame of the company platform: header with the main navigation and the notification bell, content column, footer.
// Guests see none of it – every page below redirects them to the login (gate.tsx).
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { getLocale } from "@/i18n/locale";
import { messages } from "@/i18n/messages";
import { unreadNotificationCount } from "@/server/dal/alerts";
import { getMySite } from "@/server/dal/sites";
import { getViewerOrGuest } from "@/server/viewer";
import { OfferFeedbackProvider } from "@/components/offers/offer-feedback";
import { NavigationContext } from "@/components/layout/navigation-context";
import { PlatformHeader } from "@/components/layout/platform-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { InterestProvider } from "@/components/interests/interest-button";

export default async function PlatformLayout({ children }: { children: ReactNode }) {
  const [viewer, locale] = await Promise.all([getViewerOrGuest(await headers()), getLocale()]);
  const t = messages[locale];
  if (viewer.role === "guest") return <>{children}</>;
  // the bell must never take the page down: without the count it simply shows none
  // the same goes for the company name in the account menu: without it the menu shows no name
  const [unread, company] = await Promise.all([
    unreadNotificationCount(viewer).catch(() => 0),
    viewer.role === "member" && viewer.site ? getMySite(viewer).then((site) => site.companyName, () => null) : null,
  ]);
  return (
    <div data-platform-shell className="platform-shell flex min-h-dvh flex-col">
      <PlatformHeader t={t} locale={locale} isAdmin={viewer.role === "admin"} unread={unread} company={company} />
      <main id="content" className="app-area mx-auto grid max-w-[1440px] grid-cols-[minmax(0,1fr)] content-start gap-6 px-5 py-8 sm:px-12 lg:py-9">
        <NavigationContext>
          <InterestProvider siteId={viewer.role === "member" && viewer.site?.status === "verified" ? viewer.site.id : null} locale={locale} labels={t.platform.interests} errors={t.platform.errors}>
            <OfferFeedbackProvider messages={t.platform.offerForm}>{children}</OfferFeedbackProvider>
          </InterestProvider>
        </NavigationContext>
      </main>
      <SiteFooter t={t} />
    </div>
  );
}
