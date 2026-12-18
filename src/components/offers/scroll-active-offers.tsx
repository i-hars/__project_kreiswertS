"use client";

import { useEffect } from "react";

/** sessionStorage flag set by a category tile: scroll to the results once the filtered list is there */
export const SCROLL_TO_RESULTS = "kreiswerts-scroll-active-offers";

export function ScrollActiveOffers({ targetId = "active-offers" }: { targetId?: string }) {
  useEffect(() => {
    if (window.sessionStorage.getItem(SCROLL_TO_RESULTS) !== "1") return;
    window.sessionStorage.removeItem(SCROLL_TO_RESULTS);
    const timer = window.setTimeout(() => {
      document.getElementById(targetId)?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "start",
      });
    }, 220);
    return () => window.clearTimeout(timer);
  }, [targetId]);
  return null;
}
