// Limits per account for requests that are costly or could be used to guess the password inside a session.
// ponytail: counted in this process; several server processes need a shared store (like the photo limit).
import { AccessError } from "./access";

function limiter(max: number, windowMs: number) {
  const attempts = new Map<string, number[]>();
  return (userId: string, now = Date.now()): void => {
    const recent = (attempts.get(userId) ?? []).filter((time) => now - time < windowMs);
    if (recent.length >= max) throw new AccessError("RATE_LIMITED");
    recent.push(now);
    attempts.set(userId, recent);
  };
}

/** Asking the password again (close the account, change the password): a stolen session must not be usable to guess it. */
export const limitPasswordChecks = limiter(5, 15 * 60 * 1000);
/** The export reads every table of the account. */
export const limitExports = limiter(5, 60 * 60 * 1000);
