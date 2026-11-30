"use client";
// The logo pulse runs once when the mark appears; mouse entry replays it. Touch and reduced motion stay still.
import type { PointerEvent, ReactNode } from "react";

function replay(event: PointerEvent<HTMLSpanElement>) {
  if (event.pointerType !== "mouse") return;
  const el = event.currentTarget;
  el.classList.remove("kw-wave");
  void el.offsetWidth; // reflow, so the browser treats the class as new and starts the animation again
  el.classList.add("kw-wave");
}

export function BrandWave({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <span className={`kw-wave ${className ?? ""}`} onPointerEnter={replay}>
      {children}
    </span>
  );
}
