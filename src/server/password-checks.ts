// Limit for asking the password again inside a session: a stolen session must not be usable to guess it.
// ponytail: counted in this process; several server processes need a shared store (like the photo limit).
import { AccessError } from "./access";

const WINDOW = 15 * 60 * 1000;
const MAX_CHECKS = 5;
const checks = new Map<string, number[]>();

export function limitPasswordChecks(userId: string, now = Date.now()): void {
  const recent = (checks.get(userId) ?? []).filter((time) => now - time < WINDOW);
  if (recent.length >= MAX_CHECKS) throw new AccessError("RATE_LIMITED");
  recent.push(now);
  checks.set(userId, recent);
}
