// Bell in the platform header (function no. 19): a popup with the newest notices and a link to the full page.
"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { PlatformMessages } from "@/i18n/platform";
import { BellIcon } from "@/components/ui/icons";
import { ROUTES } from "./links";

type Notice = {
  id: number;
  createdAt: string;
  read: boolean;
  search: { id: number; name: string };
  offer: { id: number; ref: string; title: string; status: string };
};

export function NotificationBell({ unread, t }: { unread: number; t: PlatformMessages }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notice[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const a = t.alerts;
  const label = unread > 0 ? `${a.bell}: ${unread} ${a.bellUnread}` : a.bell;

  useEffect(() => {
    if (!open) return;
    fetch("/api/my/notifications", { credentials: "same-origin" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { items?: Notice[] } | null) => setItems(data?.items?.slice(0, 5) ?? []))
      .catch(() => setItems([]));
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={label}
        title={label}
        className="relative grid size-10 flex-none place-items-center rounded-lg hover:bg-mint"
      >
        <BellIcon size={20} />
        {unread > 0 && (
          <span
            data-audit-ignore
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[12px] leading-none font-semibold text-white tabular-nums"
          >
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute top-full right-0 z-50 mt-2 w-[min(23rem,calc(100vw-2.5rem))] rounded-xl border border-line bg-surface p-2 shadow-[0_16px_40px_rgb(16_32_24/0.18)]">
          <p className="px-2 py-2 text-[14px] font-semibold">{a.bell}</p>
          {items.length === 0 ? (
            <p className="px-2 py-3 text-[13px] text-muted">{a.none}</p>
          ) : (
            <ul className="grid max-h-[22rem] gap-1 overflow-y-auto">
              {items.map((notice) => (
                <li key={notice.id}>
                  {notice.offer.status === "active" ? (
                    <Link href={`/offers/${notice.offer.id}`} onClick={() => setOpen(false)} className="block rounded-lg px-2 py-2 hover:bg-mint">
                      <span className="block text-[13px] font-semibold break-words">{notice.offer.title}</span>
                      <span className="mt-0.5 block text-[12px] text-muted">{notice.search.name}</span>
                    </Link>
                  ) : (
                    <div className="px-2 py-2">
                      <span className="block text-[13px] font-semibold break-words">{notice.offer.title}</span>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          <Link href={ROUTES.notifications} onClick={() => setOpen(false)} className="mt-1 flex min-h-10 items-center justify-center rounded-lg border-t border-line px-3 text-[13px] font-semibold hover:bg-mint">
            {a.viewAll}
          </Link>
        </div>
      )}
    </div>
  );
}
