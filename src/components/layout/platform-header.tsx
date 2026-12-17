// Header of the company platform (page tree "Registered company – Level 2"), one row (user, 2026-11-28, layout
// "Kopf:B"): logo, the main entries as text – Dashboard, Offers, Requests, Map, Companies, My listings – and on the
// right the bell with the unread notices of saved searches (function no. 19), one "Create" button with a menu
// (offer, request) and the account menu (my account, language, appearance, log out). The administrator gets the
// admin pages instead of "My listings", no bell and no "Create".
import Link from "next/link";
import type { Locale, Messages } from "@/i18n/messages";
import { ChevronDownIcon, PlusIcon } from "@/components/ui/icons";
import { BrandLogo } from "@/components/ui/brand-mark";
import { buttonPrimary, menuEntry } from "@/components/ui/elements";
import { DEMO_STATIC } from "@/lib/demo";
import { DemoNotice } from "./demo-notice";
import { HeaderMenu } from "./header-menu";
import { AccountMenu } from "./account-menu";
import { IconLanguageSwitch } from "./language-switch";
import { NotificationBell } from "./notification-bell";
import { ThemeSwitch } from "./theme-switch";
import { PlatformSidebar } from "./platform-sidebar";
import { ROUTES } from "./links";
import { PlatformNav, type NavItem } from "./platform-nav";

type Props = { t: Messages; locale: Locale; isAdmin: boolean; unread?: number; /** Company of the logged-in site, shown in the account menu. */ company?: string | null };

export function PlatformHeader({ t, locale, isAdmin, unread = 0, company }: Props) {
  const n = t.platform.nav;
  const topItems: NavItem[] = [
    { href: ROUTES.offers, label: n.offers },
    { href: ROUTES.requests, label: n.requests },
    isAdmin ? { href: ROUTES.companies, label: n.companies } : { href: ROUTES.matches, label: t.platform.listingTabs.matches },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-line/90 bg-surface/95 backdrop-blur-xl">
      <a href="#content" className="sr-only focus:not-sr-only focus:m-2 focus:inline-block focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2">
        {n.skip}
      </a>
      <div className="mx-auto flex min-h-[56px] max-w-[1440px] flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2 sm:min-h-[64px] sm:px-12">
        <PlatformSidebar t={t} locale={locale} isAdmin={isAdmin} company={company ?? null} />
        {/* The logo leads to the start page for everybody (testers' wish, user 2026-12-06, "Logo:A"); the dashboard is the first menu entry. */}
        <Link href={ROUTES.home} aria-label={t.common.home} className="flex flex-none items-center gap-3 rounded-lg">
          {/* below 456 px only the mark: the wordmark, the bell and both menus do not fit into one row there */}
          <BrandLogo text={t.common.brand} textClassName="max-[28.5rem]:hidden" />
        </Link>

        <PlatformNav items={topItems} label={n.label} />

        {/* `relative` below 640 px: the menu panels are positioned on this row there (header-menu.tsx) */}
        <div className="ml-auto flex flex-none items-center gap-2 max-sm:relative sm:gap-3">
          {/* static demo: only the dialog here, its entry sits in the account menu – this row has no room for a button */}
          {DEMO_STATIC && <DemoNotice locale={locale} trigger={false} />}
          {!isAdmin && <NotificationBell unread={unread} t={t.platform} />}
          {/* below 640 px both sit in the side menu only: the row has room for logo, bell and the two menus alone */}
          <div className="flex items-center gap-2 max-sm:hidden sm:gap-3">
            <IconLanguageSwitch locale={locale} label={t.common.language} />
            <ThemeSwitch toDark={t.common.themeToDark} toLight={t.common.themeToLight} />
          </div>
          {!isAdmin && (
            <HeaderMenu
              hoverOpenMs={1000}
              // below 640 px only the plus sign is shown: logo, bell and both menus have to fit into 320 px
              buttonClassName={`${buttonPrimary} px-4 whitespace-nowrap max-sm:size-11 max-sm:px-0`}
              button={
                <>
                  <PlusIcon size={18} className="flex-none" />
                  <span className="max-sm:sr-only">{n.create}</span>
                  <ChevronDownIcon size={16} className="flex-none max-sm:hidden" />
                </>
              }
            >
              <Link href={ROUTES.newOffer} className={menuEntry}>
                {n.createOffer}
                <span className="text-[13px] font-normal text-muted">{n.createOfferHint}</span>
              </Link>
              <Link href={ROUTES.newRequest} className={menuEntry}>
                {n.createRequest}
                <span className="text-[13px] font-normal text-muted">{n.createRequestHint}</span>
              </Link>
            </HeaderMenu>
          )}
          <AccountMenu t={t} locale={locale} company={company} />
        </div>
      </div>
    </header>
  );
}
