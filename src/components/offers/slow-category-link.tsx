"use client";

// Category tile link: a normal client-side navigation without the jump to the top; the flag lets the next page
// scroll smoothly to its results (ScrollActiveOffers).
import Link from "next/link";
import type { ReactNode } from "react";
import { SCROLL_TO_RESULTS } from "./scroll-active-offers";

export function SlowCategoryLink({
  href,
  className,
  current,
  children,
}: {
  href: string;
  className: string;
  current: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      scroll={false}
      onClick={() => window.sessionStorage.setItem(SCROLL_TO_RESULTS, "1")}
      aria-current={current ? "page" : undefined}
      className={className}
    >
      {children}
    </Link>
  );
}
