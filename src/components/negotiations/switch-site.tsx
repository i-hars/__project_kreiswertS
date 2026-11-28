"use client";
// Static demo only: log out and back in as the other site of the trade in one click, so a single presenter can take
// both sides of an exchange (user request 2026-11-28). Uses the public demo password like the demo logins on the
// login page – the normal app never renders this (DEMO_STATIC is off there).
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { authErrorText } from "@/lib/auth-errors";
import type { Locale } from "@/i18n/messages";
import { DEMO, DEMO_LOGINS } from "@/lib/demo";
import { buttonSecondary } from "@/components/ui/elements";
import { RefreshIcon } from "@/components/ui/icons";

type Props = { siteName: string; label: string; busyLabel: string; hint: string; locale: Locale };

export function SwitchSite({ siteName, label, busyLabel, hint, locale }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const login = DEMO_LOGINS.find((entry) => entry.name === siteName && entry.state === "verified");
  if (!login) return null;

  async function switchSite() {
    if (!login) return;
    setBusy(true);
    setError("");
    await authClient.signOut();
    const { error } = await authClient.signIn.username({ username: login.login, password: DEMO.sitePassword, rememberMe: true });
    if (error) {
      setError(authErrorText(error, locale)); // e.g. more than 3 logins in 10 s
      setBusy(false);
      return;
    }
    router.refresh();
    setBusy(false);
  }

  return (
    <div className="grid gap-2">
      <button type="button" onClick={switchSite} disabled={busy} className={`${buttonSecondary} justify-self-start`}>
        <RefreshIcon size={18} />
        {busy ? busyLabel : label}
      </button>
      <p className="text-[15px] text-pretty">{hint}</p>
      {error && (
        <p role="alert" className="text-[15px] font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
