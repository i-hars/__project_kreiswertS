---
name: logo-loop-monogram
description: Custom open-loop K monogram with a rust accent and reduced-motion-aware pulse
metadata:
  type: project
---

The current mark is a custom open circular loop around a K monogram, with forest-green strokes and a rust accent. It replaces the segmented-flake spiral after the user requested a completely different, more distinctive logo on 2026-11-30. Wordmark "kreiswertS" remains in Syne 800, with the final capital S in the rust accent (`#c2532f` light, `#e07a55` dark).

The mark pulses once on appearance and on mouse entry. Touch input does not trigger it, and reduced-motion preferences disable it.

`src/components/ui/brand-mark.tsx` draws the mark inline so it follows the theme; `tone="onBrand"` selects the light palette for dark brand surfaces. The public SVGs in `public/brand/` include light/dark standalone and compact versions, plus `favicon.svg` (follows `prefers-color-scheme`) = `src/app/icon.svg`. `brand-mark.test.ts` keeps those assets synchronized with the inline mark.

`BrandLogo` combines the mark with the wordmark inside `BrandWave` (`brand-wave.tsx`); `globals.css` holds the reduced-motion-aware pulse animation.
