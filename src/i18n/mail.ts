// Texts of the e-mails the server sends (src/server/mail.ts), German and English. Plain text only.
import type { Locale } from "./messages";

type MailText = { subject: string; body: (url: string) => string };
export type MailKind = "resetPassword" | "verifyEmail";

export const mailTexts: Record<Locale, Record<MailKind, MailText>> = {
  en: {
    resetPassword: {
      subject: "KreiswertS: set a new password",
      body: (url) => `Hello,\n\nyou can set a new password for your KreiswertS account here:\n\n${url}\n\nThe link is valid for 30 minutes and works once. If you did not ask for it, ignore this e-mail – your password stays as it is.\n\nKreiswertS`,
    },
    verifyEmail: {
      subject: "KreiswertS: confirm your e-mail address",
      body: (url) => `Hello,\n\nplease confirm the e-mail address of your KreiswertS account:\n\n${url}\n\nThe link is valid for 24 hours. If you did not register, ignore this e-mail.\n\nKreiswertS`,
    },
  },
  de: {
    resetPassword: {
      subject: "KreiswertS: neues Passwort setzen",
      body: (url) => `Guten Tag,\n\nhier setzen Sie ein neues Passwort für Ihr KreiswertS-Konto:\n\n${url}\n\nDer Link gilt 30 Minuten und funktioniert einmal. Haben Sie ihn nicht angefordert, ignorieren Sie diese E-Mail – Ihr Passwort bleibt, wie es ist.\n\nKreiswertS`,
    },
    verifyEmail: {
      subject: "KreiswertS: E-Mail-Adresse bestätigen",
      body: (url) => `Guten Tag,\n\nbitte bestätigen Sie die E-Mail-Adresse Ihres KreiswertS-Kontos:\n\n${url}\n\nDer Link gilt 24 Stunden. Haben Sie sich nicht registriert, ignorieren Sie diese E-Mail.\n\nKreiswertS`,
    },
  },
};
