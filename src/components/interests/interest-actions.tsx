"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { PlatformMessages } from "@/i18n/platform";
import { apiErrorText, apiRequest } from "@/lib/api-client";
import { buttonQuiet, buttonSecondary } from "@/components/ui/elements";
import { CheckIcon, XIcon } from "@/components/ui/icons";

export function InterestActions({ id, t, markRead = false }: { id?: number; t: PlatformMessages; markRead?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  async function run(decision?: "accepted" | "declined") {
    setBusy(true);
    setError("");
    const result = await apiRequest("POST", markRead ? "/api/my/interests/read" : `/api/my/interests/${id}/decision`, decision ? { decision } : {});
    setBusy(false);
    if (!result.ok) return setError(apiErrorText(result.error, t.errors));
    router.refresh();
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {markRead ? <button type="button" className={buttonSecondary} disabled={busy} onClick={() => run()}>{t.interests.markRead}</button> : <>
        <button type="button" className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-map-park px-4 text-[14px] font-semibold text-white shadow-sm transition-[transform,background-color] hover:-translate-y-px hover:bg-brand-hover disabled:translate-y-0 disabled:opacity-60" disabled={busy} onClick={() => run("accepted")}><CheckIcon size={16} />{t.interests.accept}</button>
        <button type="button" className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-danger/40 bg-danger-soft px-4 text-[14px] font-semibold text-danger transition-[transform,background-color] hover:-translate-y-px hover:bg-danger hover:text-white disabled:translate-y-0 disabled:opacity-60" disabled={busy} onClick={() => run("declined")}><XIcon size={16} />{t.interests.decline}</button>
      </>}
      {error && <span role="alert" className="text-sm text-danger">{error}</span>}
    </div>
  );
}