// Texts of the e-mails the server sends (src/server/mail.ts), German and English. Plain text only.
import type { Locale } from "./messages";

/** `account` is the username: whoever did not register sees at once that the account is not theirs. */
type MailText = { subject: string; body: (url: string, account: string) => string };
export type MailKind = "resetPassword" | "verifyEmail";

export const mailTexts: Record<Locale, Record<MailKind, MailText>> = {
  en: {
    resetPassword: {
      subject: "KreiswertS: set a new password",
      body: (url, account) => `Hello,\n\nyou can set a new password for the KreiswertS account “${account}” here:\n\n${url}\n\nThe link is valid for 30 minutes and works once. If you did not ask for it, ignore this e-mail – your password stays as it is.\n\nKreiswertS`,
    },
    verifyEmail: {
      subject: "KreiswertS: confirm your e-mail address",
      body: (url, account) => `Hello,\n\na KreiswertS account named “${account}” was registered with this e-mail address. If that was you, please confirm the address:\n\n${url}\n\nThe link is valid for 24 hours. If you did not register, do not confirm and ignore this e-mail.\n\nKreiswertS`,
    },
  },
  de: {
    resetPassword: {
      subject: "KreiswertS: neues Passwort setzen",
      body: (url, account) => `Guten Tag,\n\nhier setzen Sie ein neues Passwort für das KreiswertS-Konto „${account}“:\n\n${url}\n\nDer Link gilt 30 Minuten und funktioniert einmal. Haben Sie ihn nicht angefordert, ignorieren Sie diese E-Mail – Ihr Passwort bleibt, wie es ist.\n\nKreiswertS`,
    },
    verifyEmail: {
      subject: "KreiswertS: E-Mail-Adresse bestätigen",
      body: (url, account) => `Guten Tag,\n\nmit dieser E-Mail-Adresse wurde das KreiswertS-Konto „${account}“ registriert. Waren Sie das, bestätigen Sie bitte die Adresse:\n\n${url}\n\nDer Link gilt 24 Stunden. Haben Sie sich nicht registriert, bestätigen Sie nichts und ignorieren Sie diese E-Mail.\n\nKreiswertS`,
    },
  },
};
