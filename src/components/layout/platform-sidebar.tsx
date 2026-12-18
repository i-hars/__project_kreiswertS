"use client";

import Link from "next/link";
import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import type { Locale, Messages } from "@/i18n/messages";
import { DEMO_STATIC } from "@/lib/demo";
import { ArrowRightIcon, XIcon } from "@/components/ui/icons";
import { IconLanguageSwitch } from "./language-switch";
import { ThemeSwitch } from "./theme-switch";
import { DemoNoticeMenuEntry } from "./demo-notice";
import { menuEntry } from "@/components/ui/elements";
import { SignOutButton } from "./sign-out-button";
import { ROUTES } from "./links";

type NavLink = { href: string; label: string };

type Props = {
  t: Messages;
  locale: Locale;
  isAdmin: boolean;
  company: string | null;
};

export function PlatformSidebar({ t, locale, isAdmin, company }: Props) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLElement>(null);
  /** Opened by resting the mouse at the left edge: the focus stays where the user is working. */
  const openedByEdge = useRef(false);
  const n = t.platform.nav;
  const links: NavLink[] = isAdmin
    ? [
        { href: ROUTES.dashboard, label: n.dashboard },
        { href: ROUTES.offers, label: n.offers },
        { href: ROUTES.requests, label: n.requests },
        { href: ROUTES.map, label: n.map },
        { href: ROUTES.companies, label: n.companies },
        { href: ROUTES.adminVerification, label: n.verification },
        { href: ROUTES.adminReferenceData, label: n.referenceData },
      ]
    : [
        { href: ROUTES.dashboard, label: n.dashboard },
        { href: ROUTES.offers, label: n.offers },
        { href: ROUTES.requests, label: n.requests },
        { href: ROUTES.map, label: n.map },
        { href: ROUTES.companies, label: n.companies },
        { href: ROUTES.myOffers, label: n.myListings },
        { href: ROUTES.matches, label: t.platform.listingTabs.matches },
      ];
  const drawerContent = (
    <aside
      ref={drawer}
      id="platform-navigation-drawer"
      tabIndex={-1}
      inert={!open}
      onMouseLeave={() => setOpen(false)}
      className={`platform-navigation-drawer fixed top-0 left-0 z-[70] flex h-dvh flex-col border-r border-line bg-surface p-5 shadow-[24px_0_60px_rgb(16_32_24/0.18)] outline-none ${open ? "visible" : "invisible"}`}
      aria-label={n.label}
    >
      <button
        type="button"
        onClick={() => {
          setOpen(false);
          trigger.current?.focus();
        }}
        aria-label={n.closeMenu}
        className="absolute top-2 left-2 grid size-10 flex-none place-items-center rounded-full border border-line bg-surface text-ink hover:bg-mint sm:top-[10px]"
      >
        <XIcon size={18} />
      </button>
      <div className="min-h-10 border-b border-line pb-4 pl-14">
        <div className="min-w-0 pt-1">
          <p className="text-[12px] font-semibold tracking-[0.12em] text-muted uppercase">{n.label}</p>
          {company && <p className="mt-1 max-w-[17rem] truncate text-[15px] font-semibold">{company}</p>}
        </div>
      </div>

      <nav className="scroll-thin mt-4 grid content-start gap-1 overflow-y-auto" aria-label={n.label}>
        {links.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setOpen(false)}
            className="group flex min-h-12 items-center justify-between rounded-xl px-3 text-[15px] font-semibold hover:bg-mint"
          >
            {item.label}
            <ArrowRightIcon size={16} className="text-muted transition-transform group-hover:translate-x-1" />
          </Link>
        ))}
      </nav>

      <div className="mt-auto grid gap-2 border-t border-line pt-4">
        <div className="flex items-center justify-between gap-3">
          <Link href={ROUTES.account} onClick={() => setOpen(false)} className="flex min-h-11 flex-1 items-center rounded-xl px-3 text-[15px] font-semibold hover:bg-mint">
            {n.account}
          </Link>
          <IconLanguageSwitch locale={locale} label={t.common.language} />
          <ThemeSwitch toDark={t.common.themeToDark} toLight={t.common.themeToLight} />
        </div>
        {DEMO_STATIC && <DemoNoticeMenuEntry locale={locale} className={menuEntry} />}
        <SignOutButton label={n.logOut} busyLabel={n.loggingOut} failedLabel={n.logOutFailed} className={`${menuEntry} justify-start gap-2 disabled:opacity-60`} />
      </div>
    </aside>
  );

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (open) return;
    // Resting the mouse at the left edge for a second opens the drawer; a tap, a drag or leaving the window does not.
    let timer: number | undefined;
    const stop = () => {
      window.clearTimeout(timer);
      timer = undefined;
    };
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || event.buttons !== 0 || event.clientX > 12) return stop();
      timer ??= window.setTimeout(() => {
        openedByEdge.current = true;
        setOpen(true);
      }, 1000);
    };
    window.addEventListener("pointermove", onPointerMove);
    document.documentElement.addEventListener("pointerleave", stop);
    return () => {
      stop();
      window.removeEventListener("pointermove", onPointerMove);
      document.documentElement.removeEventListener("pointerleave", stop);
    };
  }, [open]);

  useEffect(() => {
    const shell = document.querySelector<HTMLElement>("[data-platform-shell]");
    if (!shell) return;
    shell.classList.toggle("platform-navigation-open", open);
    return () => shell.classList.remove("platform-navigation-open");
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (!openedByEdge.current) drawer.current?.focus();
    openedByEdge.current = false;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    // A click outside closes the drawer. The drawer is portalled outside the header, so it is not clipped by the header.
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (drawer.current?.contains(target) || trigger.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls="platform-navigation-drawer"
        aria-label={n.label}
        title={n.label}
        className="platform-menu-trigger grid size-10 flex-none place-items-center rounded-full border border-line bg-surface text-ink transition-[left,transform,background-color] duration-300 hover:bg-mint"
      >
        <span className="grid gap-[4px]" aria-hidden="true">
          <span className="block h-[1.5px] w-4 rounded-full bg-current" />
          <span className="block h-[1.5px] w-4 rounded-full bg-current" />
          <span className="block h-[1.5px] w-4 rounded-full bg-current" />
        </span>
      </button>

      {mounted ? createPortal(drawerContent, document.body) : null}
    </>
  );
}
