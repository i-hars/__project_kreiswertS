import Link from "next/link";
import type { Locale, Messages } from "@/i18n/messages";
import { ChevronDownIcon, UserIcon } from "@/components/ui/icons";
import { menuEntry } from "@/components/ui/elements";
import { DEMO_STATIC } from "@/lib/demo";
import { DemoNoticeMenuEntry } from "./demo-notice";
import { HeaderMenu } from "./header-menu";
import { initialsOf } from "./initials";
import { ROUTES } from "./links";
import { SignOutButton } from "./sign-out-button";

type Props = { t: Messages; locale: Locale; company?: string | null };

export function AccountMenu({ t, locale, company }: Props) {
  const n = t.platform.nav;
  const initials = company ? initialsOf(company) : "";
  return (
    <HeaderMenu
      hoverOpenMs={1000}
      label={company ? `${n.accountMenu}: ${company}` : n.accountMenu}
      buttonClassName="flex min-h-11 items-center gap-1.5 rounded-full border border-line py-1 pr-2.5 pl-1.5 text-ink hover:bg-mint"
      button={
        <>
          <span className="grid size-8 flex-none place-items-center rounded-full bg-mint text-[13px] leading-none font-semibold" translate="no">
            {initials || <UserIcon size={16} />}
          </span>
          <ChevronDownIcon size={16} className="flex-none" />
        </>
      }
    >
      {company && <p className="mb-1 max-w-[18rem] border-b border-line px-3 pt-1.5 pb-2.5 text-[15px] leading-snug font-semibold break-words">{company}</p>}
      <Link href={ROUTES.account} className={menuEntry}>
        {n.account}
      </Link>
      {DEMO_STATIC && <DemoNoticeMenuEntry locale={locale} className={menuEntry} />}
      <SignOutButton label={n.logOut} busyLabel={n.loggingOut} failedLabel={n.logOutFailed} className={`${menuEntry} justify-start gap-2 disabled:opacity-60`} />
    </HeaderMenu>
  );
}
