---
name: logo-loop-monogram
description: Minimal recycling-arrow and leaf mark with a rust-accented wordmark and reduced-motion-aware motion
metadata:
  type: project
---

On 2026-11-30, the user asked to replace the open-loop K monogram with a minimalist, recycling-inspired logo. The current mark uses three forest-green arrows around a small leaf. The "kreiswertS" wordmark remains in Syne 800, with its final capital S in the rust accent (`#c2532f` light, `#e07a55` dark).

The mark pulses once on appearance and on mouse entry. Touch input does not trigger the replay, and reduced-motion preferences disable the animation. Homepage feature icons, arrows, and material imagery also have restrained hover transitions; reduced-motion preferences disable those transitions.

`src/components/ui/brand-mark.tsx` draws the mark inline so it follows the theme; `tone="onBrand"` selects the light palette for dark brand surfaces. The public SVGs in `public/brand/` include light/dark standalone and compact versions, plus `favicon.svg` (follows `prefers-color-scheme`) = `src/app/icon.svg`. `brand-mark.test.ts` keeps those assets synchronized with the inline mark.

`BrandLogo` combines the mark with the wordmark inside `BrandWave` (`brand-wave.tsx`); `globals.css` holds the reduced-motion-aware pulse animation.
