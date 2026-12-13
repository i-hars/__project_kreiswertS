"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { DEMO } from "@/lib/demo";
import { BackLink, buttonSecondary } from "@/components/ui/elements";
import { detailSource, type DetailVisit } from "./navigation-state";

const Context = createContext<DetailVisit | null>(null);

export function NavigationContext({ children }: { children: ReactNode }) {
  const path = usePathname();
  const pending = useRef<DetailVisit | null>(null);
  const [visit, setVisit] = useState<DetailVisit | null>(null);

  useEffect(() => {
    // Capture before Next links and map popups handle the click. New tabs start without context.
    function capture(event: MouseEvent) {
      const link = event.target instanceof Element && event.target.closest("a");
      if (!link || link.origin !== location.origin || link.target || link.hasAttribute("download") ||
          event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      pending.current = null;
      if (link.hasAttribute("data-detail-back")) {
        // Only traverse when the browser confirms the exact preceding entry. Otherwise
        // let the real link work, including in browsers without the Navigation API.
        const navigation = (window as Window & { navigation?: {
          currentEntry: { index: number } | null; entries(): { url: string | null }[];
        } }).navigation;
        const index = navigation?.currentEntry?.index ?? 0;
        if (index > 0 && navigation?.entries()[index - 1]?.url === link.href) {
          event.preventDefault();
          history.back();
        }
        return;
      }
      if (!link.pathname.startsWith(DEMO.basePath + "/")) return;
      const detail = link.pathname.slice(DEMO.basePath.length);
      const from = location.pathname.slice(DEMO.basePath.length) + location.search + location.hash;
      if (detailSource({ detail, from }, detail)) pending.current = { detail, from };
    }
    function clear() { pending.current = null; }
    document.addEventListener("click", capture, true);
    window.addEventListener("popstate", clear);
    return () => {
      document.removeEventListener("click", capture, true);
      window.removeEventListener("popstate", clear);
    };
  }, []);

  useEffect(() => {
    const next = pending.current;
    pending.current = null;
    if (next && next.detail === path) {
      // Preserve the framework's own state and keep the return path out of shared URLs.
      history.replaceState({ ...history.state, detailVisit: next }, "");
      setVisit(next);
    } else {
      setVisit(history.state?.detailVisit ?? null);
    }
  }, [path]);

  return <Context.Provider value={visit}>{children}</Context.Provider>;
}

export function DetailBackLink({ fallback, label, back, secondary = false }: {
  fallback: string; label: string; back: string; secondary?: boolean;
}) {
  const from = detailSource(useContext(Context), usePathname());
  const href = from ?? fallback;
  const text = href.split(/[?#]/, 1)[0] === fallback ? label : back;
  return secondary
    ? <Link data-detail-back href={href} replace className={buttonSecondary}>{text}</Link>
    : <BackLink href={href} detailBack>{text}</BackLink>;
}
