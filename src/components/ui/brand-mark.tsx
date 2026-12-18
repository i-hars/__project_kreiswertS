import type { CSSProperties } from "react";
import { BrandWave } from "./brand-wave";

const PARTS: [path: string, light: string, dark: string][] = [
  ["M11 18C14 11 21 7 28 8M23 5l6 3-5 5", "#2f6a4e", "#8cc39b"],
  ["M36 14c4 6 4 13-1 19m6-6-6 7-3-8", "#1f3a2e", "#dce6d4"],
  ["M29 38c-7 3-14 1-18-5m1 8-1-8 8 2", "#52765e", "#a0bba7"],
];
const LEAF = "M17 29c0-6.4 5.2-11 13-12-1 7.9-5.2 12.4-12.7 12.4H17z";
const LEAF_VEIN = "M18 29l9-8";
const LEAF_LIGHT = "#a0bba7";
const LEAF_DARK = "#8cc39b";
const ACCENT_LIGHT = "#c2532f";
const ACCENT_DARK = "#e07a55";

type MarkProps = {
  size?: number;
  title?: string;
  className?: string;
  tone?: "auto" | "onBrand";
};

/** A recycling loop with a small leaf, drawn inline to follow the selected colour scheme. */
export function BrandMark({ size = 36, title, className, tone = "auto" }: MarkProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {PARTS.map(([path, light, dark], index) => (
        <path
          key={path}
          d={path}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="3"
          className="kw-mark-part"
          style={{
            stroke: tone === "onBrand" ? dark : `light-dark(${light}, ${dark})`,
            "--kw-i": index,
          } as CSSProperties}
        />
      ))}
      <path
        d={LEAF}
        className="kw-mark-part"
        style={{
          fill: tone === "onBrand" ? LEAF_DARK : `light-dark(${LEAF_LIGHT}, ${LEAF_DARK})`,
          "--kw-i": PARTS.length,
        } as CSSProperties}
      />
      <path
        d={LEAF_VEIN}
        fill="none"
        stroke={tone === "onBrand" ? "#dce6d4" : `light-dark(#52765e, #dce6d4)`}
        strokeLinecap="round"
        strokeWidth="1.5"
        className="kw-mark-part"
        style={{ "--kw-i": PARTS.length + 1 } as CSSProperties}
      />
    </svg>
  );
}

/** Mark + wordmark for both headers. The final S keeps the brand's rust accent. */
export function BrandLogo({ text, textClassName = "" }: { text: string; textClassName?: string }) {
  return (
    <BrandWave className="flex items-center gap-2.5">
      <BrandMark size={36} className="flex-none" />
      <span className={`kw-wordmark font-display text-[1.375rem] leading-none ${textClassName}`} translate="no">
        <span className="kw-wordmark-base lowercase">{text.slice(0, -1)}</span>
        <span
          className="kw-wordmark-s"
          style={{ color: `light-dark(${ACCENT_LIGHT}, ${ACCENT_DARK})` }}
        >
          {text.slice(-1)}
        </span>
      </span>
    </BrandWave>
  );
}
