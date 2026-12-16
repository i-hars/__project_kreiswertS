"use client";
// A picture that opens larger in a dialog (user 2026-12-10: "click on the picture → preview window", e.g. the thumbnail
// of a material request). Native <dialog>: Escape closes, the focus stays inside and returns to the picture; a click
// on the dark backdrop closes too. The thumbnail itself is passed as children and rendered by the caller.
import Link from "next/link";
import { useId, useRef, useState, type ReactNode, type WheelEvent } from "react";
import { MinusIcon, PlusIcon, XIcon, ZoomInIcon } from "./icons";

type Props = {
  /** The pictures shown in the dialog (a request may show up to three forms), with their caption. */
  photos: { src: string; caption: string }[];
  /** Heading of the dialog, e.g. the title of the offer. */
  title: string;
  /** Accessible name of the button, e.g. "Enlarge picture: <title>". */
  label: string;
  closeLabel: string;
  zoomInLabel?: string;
  zoomOutLabel?: string;
  resetLabel?: string;
  /** Classes of the button around the thumbnail (size, visibility). */
  className?: string;
  children: ReactNode;
  /** Where the image area (but not the zoom button) navigates. */
  linkHref?: string;
};

export function PhotoViewer({ photos, title, label, closeLabel, zoomInLabel = "Zoom in", zoomOutLabel = "Zoom out", resetLabel = "Reset", className = "", children, linkHref }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [scale, setScale] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  if (photos.length === 0) return <>{children}</>;
  const zoomBy = (amount: number) => {
    setScale((current) => Math.min(4, Math.max(1, Number((current + amount).toFixed(2)))));
  };
  const resetView = () => {
    setScale(1);
    setPosition({ x: 0, y: 0 });
  };
  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
    event.preventDefault();
    zoomBy(event.deltaY > 0 ? -0.15 : 0.15);
  };
  return (
    <>
      <div className={`relative ${className}`}>
        {linkHref ? (
          <Link href={linkHref} className="block size-full rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
            {children}
          </Link>
        ) : (
          <div className="size-full">{children}</div>
        )}
        <button
          type="button"
          onClick={() => {
            resetView();
            dialog.current?.showModal();
          }}
          aria-label={label}
          aria-haspopup="dialog"
          title={label}
          className="absolute right-2 bottom-2 z-10 grid size-9 place-items-center rounded-full border border-white/70 bg-black/70 text-white shadow-md hover:bg-black/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <ZoomInIcon size={16} />
        </button>
      </div>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        // a click on the backdrop lands on the dialog element itself, one inside on the box below
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        className="scroll-thin m-auto max-h-[calc(100dvh-2rem)] w-[min(60rem,calc(100%-2rem))] overflow-y-auto rounded-2xl border border-line bg-surface p-0 text-left text-ink shadow-2xl backdrop:bg-black/70"
      >
        <div className="grid gap-4 p-4 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <h2 id={titleId} className="min-w-0 text-xl leading-tight font-semibold text-balance break-words">
              {title}
            </h2>
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              aria-label={closeLabel}
              className="grid size-11 flex-none place-items-center rounded-full border border-line hover:bg-mint"
            >
              <XIcon size={20} />
            </button>
          </div>
          <div className="flex items-center justify-center gap-2">
            <button type="button" onClick={() => zoomBy(-0.25)} disabled={scale <= 1} aria-label={zoomOutLabel} title={zoomOutLabel} className="grid size-10 place-items-center rounded-full border border-line hover:bg-mint disabled:opacity-40">
              <MinusIcon size={18} />
            </button>
            <span className="min-w-14 text-center text-[13px] tabular-nums">{Math.round(scale * 100)}%</span>
            <button type="button" onClick={() => zoomBy(0.25)} disabled={scale >= 4} aria-label={zoomInLabel} title={zoomInLabel} className="grid size-10 place-items-center rounded-full border border-line hover:bg-mint disabled:opacity-40">
              <PlusIcon size={18} />
            </button>
            <button type="button" onClick={resetView} className="min-h-10 rounded-lg border border-line px-3 text-[13px] font-semibold hover:bg-mint">
              {resetLabel}
            </button>
          </div>
          <div
            className={`grid gap-4 overflow-hidden ${photos.length > 1 ? "sm:grid-cols-2" : ""}`}
            onWheel={onWheel}
            onPointerDown={(event) => {
              if (scale <= 1) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = { x: event.clientX, y: event.clientY, left: position.x, top: position.y };
            }}
            onPointerMove={(event) => {
              if (!drag.current) return;
              setPosition({
                x: drag.current.left + event.clientX - drag.current.x,
                y: drag.current.top + event.clientY - drag.current.y,
              });
            }}
            onPointerUp={() => { drag.current = null; }}
          >
            {photos.map((photo) => (
              <figure key={photo.src} className="grid content-start gap-2">
                {/* a plain <img>: an own photo needs the session cookie, which next/image's optimiser would not send */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.src}
                  alt={photo.caption}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  style={{ transform: `translate(${position.x}px, ${position.y}px) scale(${scale})`, transformOrigin: "center" }}
                  className="block max-h-[calc(100dvh-16rem)] w-full cursor-grab rounded-xl bg-map object-contain transition-transform duration-100 active:cursor-grabbing"
                />
                <figcaption className="text-[13px] leading-normal text-pretty">{photo.caption}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      </dialog>
    </>
  );
}
