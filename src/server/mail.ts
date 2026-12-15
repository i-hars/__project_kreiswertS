// E-mail over SMTP. Off without SMTP_URL (the prototype): callers then keep their behaviour without mail.
// The static demo swaps this file for demo/mail.browser.ts – keep the exports in step.
import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, type Locale } from "@/i18n/messages";
import { mailTexts, type MailKind } from "@/i18n/mail";

/** Both values are checked when the server starts (startup-check.ts): SMTP_URL never comes without MAIL_FROM. */
export const mailEnabled = (): boolean => Boolean(process.env.SMTP_URL);

/** smtps:// is encrypted from the start. smtp:// must switch to TLS before the login – except to a server on this machine. */
export function mailTransport(url: string) {
  const { protocol, hostname } = new URL(url);
  return { url, requireTLS: protocol === "smtp:" && !["localhost", "127.0.0.1", "[::1]"].includes(hostname) };
}

let transport: Transporter | null = null;

/** Language of the browser that caused the mail (cookie of the language switch). */
export function localeOfRequest(request: Request | undefined): Locale {
  const cookie = request?.headers.get("cookie") ?? "";
  const value = cookie.split(/;\s*/).find((part) => part.startsWith(`${LOCALE_COOKIE}=`))?.slice(LOCALE_COOKIE.length + 1);
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

/**
 * Sends in the background: the answer to the browser must not wait for the mail server, otherwise its duration would
 * tell whether an address has an account. A failure is logged without address and link (the link is a key).
 */
export function sendLink(kind: MailKind, user: { email: string; username?: string | null }, url: string, request?: Request): void {
  transport ??= nodemailer.createTransport(mailTransport(process.env.SMTP_URL!), { from: process.env.MAIL_FROM });
  const text = mailTexts[localeOfRequest(request)][kind];
  transport.sendMail({ to: { name: "", address: user.email }, subject: text.subject, text: text.body(url, user.username ?? "–") }).catch((error: unknown) => {
    const code = error instanceof Error && "code" in error ? String(error.code) : "UNKNOWN";
    console.error(`[mail] ${kind} could not be sent [${code}]`);
  });
}
