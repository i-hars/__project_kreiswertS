"use client";
// Account settings → own data (GDPR): download everything, close the account. Closing asks for the password and a tick.
import { useState, type FormEvent } from "react";
import type { Messages } from "@/i18n/messages";
import { apiErrorText, apiRequest } from "@/lib/api-client";
import { Notice, buttonSecondary } from "@/components/ui/elements";
import { Choice } from "@/components/ui/form";
import { ROUTES } from "@/components/layout/links";
import { PasswordInput, cardFieldClass } from "./fields";

export function AccountData({ t }: { t: Messages }) {
  const d = t.platform.accountData;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    const result = await apiRequest("POST", "/api/my/account/close", { password: String(form.get("closePassword")), confirm: form.get("confirmClose") === "on" });
    if (result.ok) return window.location.assign(ROUTES.home); // full load: the session is gone
    setBusy(false);
    // the general text of this code is about enquiries
    setError(result.error.code === "RATE_LIMITED" ? t.platform.recovery.tooMany : apiErrorText(result.error, t.platform.errors));
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:gap-10">
      <div className="grid content-start gap-4">
        <p className="text-[15px] leading-relaxed text-pretty">{d.exportText}</p>
        <a href="/api/my/account/export" download className={`${buttonSecondary} justify-self-start`}>
          {d.export}
        </a>
      </div>
      <form onSubmit={onSubmit} className="grid min-w-0 content-start gap-4 border-t border-line pt-6 lg:border-t-0 lg:pt-0">
        <h3 className="text-lg leading-tight font-semibold">{d.closeTitle}</h3>
        <div className="grid gap-2 text-[15px] leading-relaxed text-pretty">
          <p>{d.closeText}</p>
          <p>{d.closeRecords}</p>
          <p>{d.closeOpen}</p>
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="closePassword" className="text-[15px] font-medium">
            {d.password}
          </label>
          <PasswordInput id="closePassword" name="closePassword" required autoComplete="current-password" showLabel={t.login.showPassword} hideLabel={t.login.hidePassword} frameClass={cardFieldClass} />
        </div>
        <Choice id="confirmClose" name="confirmClose" required label={d.confirm} />
        {error && <Notice tone="error">{error}</Notice>}
        <button type="submit" disabled={busy} className={`${buttonSecondary} justify-self-start`}>
          {busy ? d.closing : d.close}
        </button>
      </form>
    </div>
  );
}
