// Start page (Figma "Overview"): hero with the way in, map, platform numbers, features, call to action, teaser.
import Image from "next/image";
import Link from "next/link";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { getLocale } from "@/i18n/locale";
import { messages } from "@/i18n/messages";
import { getViewerOrGuest } from "@/server/viewer";
import { getPlatformStats, type PlatformStats } from "@/server/dal/stats";
import { publicMap, type PublicMap } from "@/server/dal/map";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { ROUTES } from "@/components/layout/links";
import { MaterialMap } from "@/components/home/material-map";
import { buttonPrimary, buttonSecondary } from "@/components/ui/elements";
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  BuildingIcon,
  HandshakeIcon,
  MapIcon,
  PackageIcon,
  RecycleIcon,
  SearchIcon,
  ShieldCheckIcon,
} from "@/components/ui/icons";

async function loadMap(): Promise<PublicMap | null> {
  try {
    return await publicMap();
  } catch (error) {
    console.error("Start page: map data could not be loaded", error instanceof Error ? error.name : "");
    return null; // the map still shows the region, without park areas
  }
}

async function loadStats(): Promise<PlatformStats | null> {
  try {
    return await getPlatformStats();
  } catch (error) {
    console.error("Start page: figures could not be loaded", error);
    return null; // page still renders; numbers show "–"
  }
}

export default async function HomePage() {
  const locale = await getLocale();
  const t = messages[locale];
  const [viewer, stats, map] = await Promise.all([getViewerOrGuest(await headers()), loadStats(), loadMap()]);
  const isMember = viewer.role !== "guest";
  // Guests continue to the public regional map; accounts go to the offers (the platform checks the site status).
  const exploreHref = isMember ? ROUTES.offers : ROUTES.regionalMap;
  // a logged-in member is not a guest → same label as the teaser button at the bottom
  const exploreLabel = isMember ? t.home.teaser.button : t.home.cta.guest;
  const number = new Intl.NumberFormat(locale);
  const statItems = [
    { value: stats?.businesses, label: t.home.stats.businesses, icon: <BuildingIcon size={18} /> },
    { value: stats?.materials, label: t.home.stats.materials, icon: <RecycleIcon size={18} /> },
    { value: stats?.parks, label: t.home.stats.parks, icon: <MapIcon size={18} /> },
  ];
  const features: { icon: ReactNode; title: string; text: string; href: string }[] = [
    { icon: <SearchIcon />, href: isMember ? ROUTES.offers : ROUTES.regionalMap, ...t.home.features.find },
    { icon: <PackageIcon />, href: isMember ? ROUTES.newOffer : `${ROUTES.login}?next=${encodeURIComponent(ROUTES.newOffer)}`, ...t.home.features.surplus },
    { icon: <HandshakeIcon />, href: isMember ? ROUTES.matches : `${ROUTES.login}?next=${encodeURIComponent(ROUTES.companies)}`, ...t.home.features.connect },
  ];

  return (
    <>
      <SiteHeader t={t} locale={locale} variant="home" isMember={isMember} />

      <main className="w-full flex-1">
        <section className="mx-auto grid max-w-[1320px] items-center gap-10 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-[minmax(0,1fr)_minmax(420px,0.95fr)] lg:gap-16 lg:px-12 lg:py-20">
          <div className="min-w-0">
            <p className="mb-5 flex items-center gap-2 text-[12px] font-semibold tracking-[0.14em] text-muted uppercase">
              <span className="size-2 rounded-full bg-highlight" aria-hidden="true" />
              {t.home.kicker}
            </p>
            <h1 className="max-w-[12ch] text-[clamp(3.2rem,7vw,5.75rem)] leading-[0.98] font-medium tracking-[-0.065em] text-balance">
              {t.home.titleLine1}
              <br />
              <span className="text-highlight">{t.home.titleLine2}</span>
            </h1>
            <p className="mt-6 max-w-[54ch] text-[17px] leading-[1.75] text-muted sm:text-lg">{t.home.subline}</p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href={exploreHref} className={buttonPrimary}>
                <ArrowUpRightIcon size={18} />
                {exploreLabel}
              </Link>
              <Link href={ROUTES.howItWorks} className={buttonSecondary}>
                {t.home.features.heading}
                <ArrowRightIcon size={16} />
              </Link>
            </div>
            <p className="mt-6 flex items-center gap-2 text-[13px] font-medium text-muted">
              <ShieldCheckIcon size={17} className="flex-none text-highlight" />
              {t.home.stats.verified}
            </p>
          </div>

          <Link
            href={ROUTES.about}
            aria-label={`${t.home.cta.badge}: ${t.home.teaser.title}`}
            className="group relative block min-h-[360px] overflow-hidden rounded-[2rem] bg-mint shadow-[0_24px_70px_rgb(25_55_43/0.12)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand sm:min-h-[460px]"
          >
            <Image
              src="/images/renders/regrind.jpg"
              alt={t.home.teaser.imageAlt}
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 48vw"
              className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.035] motion-reduce:transition-none"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#14271d]/75 via-[#14271d]/10 to-[#14271d]/5" />
            <p className="absolute top-5 left-5 flex items-center gap-2 rounded-full border border-white/60 bg-white/95 px-3.5 py-2 text-[12px] font-semibold text-[#19372b] shadow-lg backdrop-blur sm:top-7 sm:left-7">
              <BuildingIcon size={15} />
              {t.home.cta.badge}
            </p>
            <div className="absolute right-4 bottom-4 left-4 flex items-end justify-between gap-4 text-white sm:right-7 sm:bottom-7 sm:left-7">
              <p className="max-w-[22ch] text-[1.35rem] leading-tight font-semibold tracking-[-0.025em] text-balance sm:text-[1.75rem]">
                {t.home.teaser.title}
              </p>
              <span className="grid size-12 flex-none place-items-center rounded-full border border-white/40 bg-white/15 backdrop-blur transition-transform duration-200 group-hover:translate-x-1 group-hover:-translate-y-1 motion-reduce:transition-none">
                <ArrowUpRightIcon size={20} />
              </span>
            </div>
          </Link>
        </section>

        <section aria-label={t.home.stats.label} className="border-y border-line/80 bg-app">
          <div className="mx-auto max-w-[1320px] px-5 py-12 sm:px-8 sm:py-16 lg:px-12">
            <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="mb-2 text-[12px] font-semibold tracking-[0.14em] text-muted uppercase">{t.home.map.badge}</p>
                <h2 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.035em] text-balance sm:text-[2rem]">{t.home.stats.label}</h2>
              </div>
              <Link href={ROUTES.regionalMap} className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-brand hover:underline">
                {t.home.map.open}
                <ArrowUpRightIcon size={16} />
              </Link>
            </div>
            <div className="grid items-stretch gap-5 xl:grid-cols-[minmax(0,1.8fr)_minmax(280px,0.8fr)]">
              <MaterialMap t={t.home.map} platform={t.platform} map={map} />
              <aside className="relative flex flex-col overflow-hidden rounded-[1.75rem] border border-line bg-surface p-5 shadow-[0_12px_36px_rgb(25_55_43/0.06)] sm:p-6">
                <div aria-hidden="true" className="pointer-events-none absolute -top-16 -right-14 size-40 rounded-full bg-mint/70 blur-3xl" />
                <dl className="relative grid flex-1 content-center gap-3">
                  {statItems.map((item) => (
                    <div
                      key={item.label}
                      className="group flex items-center justify-between gap-3 rounded-2xl border border-line/80 bg-canvas/70 px-3.5 py-3 transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-highlight/50 hover:shadow-[0_8px_20px_rgb(25_55_43/0.08)] motion-reduce:transition-none sm:px-4"
                    >
                      <dt className="flex min-w-0 items-center gap-3 text-[13px] leading-snug text-muted sm:text-[14px]">
                        <span className="grid size-10 flex-none place-items-center rounded-xl bg-mint text-highlight transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-3 motion-reduce:transition-none">
                          {item.icon}
                        </span>
                        <span>{item.label}</span>
                      </dt>
                      <dd className="flex-none text-[1.8rem] leading-none font-semibold tracking-[-0.05em] text-ink tabular-nums sm:text-[2rem]">
                        {item.value == null ? <span aria-label={t.home.stats.unavailable}>–</span> : number.format(item.value)}
                      </dd>
                    </div>
                  ))}
                </dl>
                <div className="relative mt-5 border-t border-line pt-5">
                  <p className="flex items-start gap-2 text-[13px] leading-relaxed text-muted">
                    <span className="grid size-8 flex-none place-items-center rounded-full bg-mint text-highlight">
                      <ShieldCheckIcon size={17} />
                    </span>
                    {t.home.stats.verified}
                  </p>
                  <Link href={exploreHref} className={`${buttonPrimary} group mt-5 w-full justify-between`}>
                    <ArrowUpRightIcon size={17} />
                    {exploreLabel}
                    <ArrowRightIcon size={16} className="transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none" />
                  </Link>
                </div>
              </aside>
            </div>
          </div>
        </section>

        <section id="how-it-works" aria-labelledby="how-it-works-heading" className="scroll-mt-6 mx-auto max-w-[1320px] px-5 py-14 sm:px-8 sm:py-20 lg:px-12">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <h2 id="how-it-works-heading" className="text-[2rem] leading-tight font-semibold tracking-[-0.04em] sm:text-[2.5rem]">
              {t.home.features.heading}
            </h2>
            <p className="max-w-[48ch] text-[15px] leading-relaxed text-muted">{t.home.cta.text}</p>
          </div>
          <ul className="grid gap-4 md:grid-cols-3">
            {features.map((f, index) => (
              <li key={f.title} className="min-w-0">
                <Link
                  href={f.href}
                  className="group flex h-full min-h-[220px] flex-col rounded-[1.5rem] border border-line bg-surface p-6 shadow-[0_8px_24px_rgb(25_55_43/0.04)] transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-1 hover:border-[#9db6a2] hover:shadow-[0_18px_40px_rgb(25_55_43/0.10)] sm:p-7"
                >
                  <div className="mb-7 flex items-center justify-between">
                    <span className="grid size-12 place-items-center rounded-2xl bg-mint text-ink transition-[color,background-color,transform] duration-200 group-hover:scale-110 group-hover:-rotate-3 group-hover:bg-brand group-hover:text-white motion-reduce:transition-none">{f.icon}</span>
                    <span className="text-[13px] font-semibold tracking-[0.12em] text-muted tabular-nums">0{index + 1}</span>
                  </div>
                  <h3 className="flex items-start justify-between gap-3 text-[18px] leading-snug font-semibold tracking-[-0.02em] text-balance">
                    {f.title}
                    <ArrowUpRightIcon size={17} className="mt-1 flex-none text-muted transition-[color,transform] duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink motion-reduce:transition-none" />
                  </h3>
                  <p className="mt-2 text-[14px] leading-[1.7] text-muted">{f.text}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="mx-auto mb-14 w-full max-w-[1320px] px-5 sm:mb-20 sm:px-8 lg:px-12">
          <div className="grid overflow-hidden rounded-[2rem] bg-brand text-white shadow-[0_24px_70px_rgb(25_55_43/0.14)] md:grid-cols-[0.9fr_1.1fr]">
            <div className="group relative min-h-[240px] md:min-h-[360px]">
              <Image
                src="/images/renders/pet-flakes.jpg"
                alt={t.home.teaser.imageAlt}
                fill
                sizes="(max-width: 768px) 100vw, 42vw"
                className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.035] motion-reduce:transition-none"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-[#19372b]/30 md:bg-gradient-to-l" />
            </div>
            <div className="flex flex-col items-start justify-center p-7 sm:p-10 lg:p-14">
              <p className="mb-4 flex items-center gap-2 text-[12px] font-semibold tracking-[0.12em] text-white uppercase">
                <BuildingIcon size={15} />
                {t.home.cta.badge}
              </p>
              <h2 className="max-w-[22ch] text-[clamp(1.7rem,3vw,2.5rem)] leading-[1.1] font-semibold tracking-[-0.04em] text-balance">
                <Link href={ROUTES.about} className="rounded hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
                  {t.home.teaser.title}
                </Link>
              </h2>
              <p className="mt-4 max-w-[52ch] text-[15px] leading-relaxed text-on-brand-muted">{t.home.teaser.text}</p>
              <Link href={exploreHref} className="mt-7 inline-flex min-h-12 items-center gap-2 rounded-xl bg-surface px-5 py-3 text-[14px] font-semibold text-ink transition-transform hover:-translate-y-0.5 hover:bg-mint">
                {t.home.teaser.button}
                <ArrowRightIcon size={17} />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter t={t} />
    </>
  );
}
