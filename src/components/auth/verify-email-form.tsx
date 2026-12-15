"use client";
// Request a new link to confirm the e-mail address. The answer is the same for every address.
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import type { Messages } from "@/i18n/messages";
import { Notice, buttonPrimary } from "@/components/ui/elements";
import { EMAIL_CONFIRMED } from "@/components/layout/links";
import { fieldClass, inputClass } from "./fields";

export function VerifyEmailForm({ t }: { t: Messages }) {
  const r = t.platform.recovery;
  const v = t.platform.verifyEmail;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email")).trim();
    setBusy(true);
    setMessage(null);
    const { error } = await authClient.sendVerificationEmail({ email, callbackURL: EMAIL_CONFIRMED });
    setBusy(false);
    setMessage(error?.status === 429 ? { tone: "error", text: r.tooMany } : { tone: "success", text: v.sent });
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 grid gap-5 border-t border-line pt-8">
      <p className="text-[15px] leading-relaxed text-pretty">{v.resendIntro}</p>
      <div className="grid gap-2">
        <label htmlFor="email" className="text-sm font-medium">
          {r.email}
        </label>
        <div className={fieldClass}>
          <input id="email" name="email" type="email" required autoComplete="email" spellCheck={false} className={inputClass} />
        </div>
      </div>
      {message && (
        <Notice tone={message.tone} live>
          {message.text}
        </Notice>
      )}
      <button type="submit" disabled={busy} className={buttonPrimary}>
        {busy ? r.sending : v.send}
      </button>
    </form>
  );
}
