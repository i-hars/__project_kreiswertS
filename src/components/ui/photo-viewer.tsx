"use client";
// A picture that opens larger in a dialog (user 2026-12-10: "click on the picture → preview window", e.g. the thumbnail
// of a material request). Native <dialog>: Escape closes, the focus stays inside and returns to the picture; a click
// on the dark backdrop closes too. In the dialog the wheel and the buttons zoom, dragging moves the enlarged picture. The thumbnail itself is passed as children and rendered by the caller.
import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { MinusIcon, PlusIcon, XIcon, ZoomInIcon } from "./icons";

type Props = {
  /** The pictures shown in the dialog (a request may show up to three forms), with their caption. */
  photos: { src: string; caption: string }[];
  /** Heading of the dialog, e.g. the title of the offer. */
  title: string;
  /** Accessible name of the button, e.g. "Enlarge picture: <title>". */
  label: string;
  closeLabel: string;
  zoomInLabel: string;
  zoomOutLabel: string;
  resetLabel: string;
  /** Classes of the button around the thumbnail (size, visibility). */
  className?: string;
  children: ReactNode;
  /** Where the image area (but not the zoom button) navigates. */
  linkHref?: string;
};

const MAX_SCALE = 4;
const CLOSED_VIEW = { scale: 1, x: 0, y: 0 };
const clamp = (value: number, limit: number) => Math.min(limit, Math.max(-limit, value));

export function PhotoViewer({ photos, title, label, closeLabel, zoomInLabel, zoomOutLabel, resetLabel, className = "", children, linkHref }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [view, setView] = useState(CLOSED_VIEW);
  const area = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number; width: number; height: number } | null>(null);

  const zoomBy = (amount: number) =>
    setView((current) => {
      const scale = Math.min(MAX_SCALE, Math.max(1, Number((current.scale + amount).toFixed(2))));
      // zooming out brings the picture back to its place, at 100 % it fits exactly
      const back = current.scale > 1 ? Math.min(1, (scale - 1) / (current.scale - 1)) : 0;
      return { scale, x: current.x * back, y: current.y * back };
    });

  // React registers wheel listeners as passive: preventDefault would only log an error and the dialog would scroll along
  useEffect(() => {
    const element = area.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      zoomBy(event.deltaY > 0 ? -0.15 : 0.15);
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [photos.length]);

  if (photos.length === 0) return <>{children}</>;
  const { scale } = view;
  const endDrag = () => {
    drag.current = null;
  };
  return (
    <>
      <div className={`relative ${className}`}>
        {linkHref ? (
          <Link
            href={linkHref}
            // the title beside the picture is the same link: one stop for the keyboard and screen readers is enough
            tabIndex={-1}
            aria-hidden="true"
            className="block size-full rounded-xl"
          >
            {children}
          </Link>
        ) : (
          <div className="size-full">{children}</div>
        )}
        <button
          type="button"
          onClick={() => {
            setView(CLOSED_VIEW);
            dialog.current?.showModal();
          }}
          aria-label={label}
          aria-haspopup="dialog"
          title={label}
          className="absolute top-2 right-2 z-10 grid size-9 place-items-center rounded-full border border-white/70 bg-black/70 text-white shadow-md hover:bg-black/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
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
            <button type="button" onClick={() => zoomBy(-0.25)} disabled={scale <= 1} aria-label={zoomOutLabel} title={zoomOutLabel} className="grid size-11 place-items-center rounded-full border border-line hover:bg-mint disabled:opacity-40">
              <MinusIcon size={18} />
            </button>
            <span className="min-w-14 text-center text-[13px] tabular-nums">{Math.round(scale * 100)}%</span>
            <button type="button" onClick={() => zoomBy(0.25)} disabled={scale >= MAX_SCALE} aria-label={zoomInLabel} title={zoomInLabel} className="grid size-11 place-items-center rounded-full border border-line hover:bg-mint disabled:opacity-40">
              <PlusIcon size={18} />
            </button>
            <button type="button" onClick={() => setView(CLOSED_VIEW)} className="min-h-11 rounded-lg border border-line px-3 text-[13px] font-semibold hover:bg-mint">
              {resetLabel}
            </button>
          </div>
          <div
            ref={area}
            className={`grid gap-4 ${photos.length > 1 ? "sm:grid-cols-2" : ""} ${scale > 1 ? "cursor-grab touch-none active:cursor-grabbing" : ""}`}
            onPointerDown={(event) => {
              const frame = (event.target as HTMLElement).closest("[data-photo-frame]");
              if (scale <= 1 || !frame) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = { x: event.clientX, y: event.clientY, left: view.x, top: view.y, width: frame.clientWidth, height: frame.clientHeight };
            }}
            onPointerMove={(event) => {
              const start = drag.current;
              if (!start) return;
              // the enlarged picture never leaves its frame
              setView({
                scale,
                x: clamp(start.left + event.clientX - start.x, (start.width * (scale - 1)) / 2),
                y: clamp(start.top + event.clientY - start.y, (start.height * (scale - 1)) / 2),
              });
            }}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            {photos.map((photo) => (
              <figure key={photo.src} className="grid content-start gap-2">
                <div data-photo-frame className="overflow-hidden rounded-xl bg-map">
                  {/* a plain <img>: an own photo needs the session cookie, which next/image's optimiser would not send */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.src}
                    alt={photo.caption}
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                    style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${scale})` }}
                    className="block max-h-[calc(100dvh-16rem)] w-full object-contain"
                  />
                </div>
                <figcaption className="text-[13px] leading-normal text-pretty">{photo.caption}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      </dialog>
    </>
  );
}
