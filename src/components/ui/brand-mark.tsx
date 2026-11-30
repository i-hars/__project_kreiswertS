import type { CSSProperties } from "react";
import { BrandWave } from "./brand-wave";

const PARTS: [path: string, light: string, dark: string][] = [
  ["M35.7 8.9A19 19 0 1 0 41.1 31.1", "#2f6a4e", "#8cc39b"],
  ["M17.5 13.5v21", "#1f3a2e", "#dce6d4"],
  ["M18.5 24 30.5 14", "#1f3a2e", "#dce6d4"],
  ["M18.5 24 30.5 34", "#52765e", "#a0bba7"],
];
const ACCENT_LIGHT = "#c2532f";
const ACCENT_DARK = "#e07a55";

type MarkProps = {
  size?: number;
  title?: string;
  className?: string;
  tone?: "auto" | "onBrand";
};

/** A K monogram inside an open loop, drawn inline to follow the selected colour scheme. */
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
          strokeWidth="4.25"
          className="kw-mark-part"
          style={{
            stroke: tone === "onBrand" ? dark : `light-dark(${light}, ${dark})`,
            "--kw-i": index,
          } as CSSProperties}
        />
      ))}
      <circle
        cx="42"
        cy="8.6"
        r="2.5"
        className="kw-mark-part"
        style={{
          fill: tone === "onBrand" ? ACCENT_DARK : `light-dark(${ACCENT_LIGHT}, ${ACCENT_DARK})`,
          "--kw-i": PARTS.length,
        } as CSSProperties}
      />
    </svg>
  );
}

/** Mark + wordmark for both headers. The final S uses the mark's rust accent. */
export function BrandLogo({ text, textClassName = "" }: { text: string; textClassName?: string }) {
  return (
    <BrandWave className="flex items-center gap-2.5">
      <BrandMark size={36} className="flex-none" />
      <span className={`font-display text-[1.375rem] leading-none font-extrabold tracking-[-0.02em] ${textClassName}`} translate="no">
        <span className="lowercase">{text.slice(0, -1)}</span>
        <span style={{ color: `light-dark(${ACCENT_LIGHT}, ${ACCENT_DARK})` }}>{text.slice(-1)}</span>
      </span>
    </BrandWave>
  );
}
