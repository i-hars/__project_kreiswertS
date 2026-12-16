"use client";
// Bell in the platform header (function no. 19): a menu with the newest notices and a link to all of them. The number of
// unread ones comes from the server on every page load (no polling); the notices load each time the menu opens.
import Link from "next/link";
import { useCallback, useState } from "react";
import type { PlatformMessages } from "@/i18n/platform";
import { Badge } from "@/components/ui/elements";
import { BellIcon } from "@/components/ui/icons";
import { HeaderMenu } from "./header-menu";
import { ROUTES, offerPath } from "./links";

type Notice = {
  id: number;
  read: boolean;
  search: { name: string };
  offer: { id: number; title: string; status: keyof PlatformMessages["labels"]["offerStatus"] };
};

const SHOWN = 5;

export function NotificationBell({ unread, t }: { unread: number; t: PlatformMessages }) {
  const [items, setItems] = useState<Notice[] | "loading" | "failed">("loading");
  const a = t.alerts;

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/my/notifications", { credentials: "same-origin" });
      if (!response.ok) throw new Error(String(response.status));
      setItems(((await response.json()) as { items: Notice[] }).items.slice(0, SHOWN));
    } catch {
      setItems("failed"); // "no notifications" would be wrong here
    }
  }, []);

  return (
    <HeaderMenu
      label={unread > 0 ? `${a.bell}: ${unread} ${a.bellUnread}` : a.bell}
      onOpen={load}
      buttonClassName="relative grid size-10 place-items-center rounded-lg hover:bg-mint"
      button={
        <>
          <BellIcon size={20} />
          {unread > 0 && (
            // a counter that sits on the icon on purpose
            <span
              data-audit-ignore
              aria-hidden="true"
              className="absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[12px] leading-none font-semibold text-white tabular-nums"
            >
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </>
      }
    >
      <div className="w-[min(21rem,calc(100vw-4rem))]" data-testid="bell-menu">
        <p className="px-2 py-2 text-[15px] font-semibold">{a.noticesTitle}</p>
        {Array.isArray(items) && items.length > 0 ? (
          <ul className="scroll-thin grid max-h-[min(22rem,60dvh)] gap-1 overflow-y-auto">
            {items.map((notice) => {
              const content = (
                <>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] leading-snug font-semibold">
                    {!notice.read && <Badge tone="solid">{a.newBadge}</Badge>}
                    <span className="min-w-0 break-words">{notice.offer.title}</span>
                    {notice.offer.status !== "active" && <Badge tone="attention">{t.labels.offerStatus[notice.offer.status]}</Badge>}
                  </span>
                  <span className="mt-0.5 block text-[13px] leading-normal break-words">
                    {a.matches} „{notice.search.name}“
                  </span>
                </>
              );
              return (
                <li key={notice.id}>
                  {notice.offer.status === "active" ? (
                    <Link href={offerPath(notice.offer.id)} className="block rounded-lg px-2 py-2 hover:bg-mint">
                      {content}
                    </Link>
                  ) : (
                    <div className="px-2 py-2">{content}</div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p role="status" className="px-2 py-3 text-[14px] leading-normal">
            {items === "loading" ? a.loading : items === "failed" ? t.common.loadError : a.none}
          </p>
        )}
        <Link href={ROUTES.notifications} className="mt-1 flex min-h-11 items-center justify-center rounded-lg px-3 text-[14px] font-semibold hover:bg-mint">
          {a.viewAll}
        </Link>
      </div>
    </HeaderMenu>
  );
}
