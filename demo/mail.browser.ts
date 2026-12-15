// Stands in for src/server/mail.ts in the static demo: a browser cannot speak SMTP, so there is no mail.
export const mailEnabled = (): boolean => false;
export const localeOfRequest = () => "de" as const;
export function sendLink(): void {}
