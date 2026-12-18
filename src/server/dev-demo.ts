// One-click demo logins on the login page of the local development server (user decision 2026-12-06): the same
// list as in the static demo, but the passwords of the local demo data stay on the server – they come from
// `.env.demo` (never committed, scripts/seed.mjs) and are used by POST /api/dev/demo-login only.
// Off in every build: `next build` and the static demo set NODE_ENV=production, tests NODE_ENV=test.
import "server-only";

/**
 * `next dev` only. NODE_ENV alone is "development" in `next build --debug-prerender` builds too; Next sets
 * __NEXT_DEV_SERVER to "1" in the development server alone (security review 2026-12-06).
 */
export const DEV_DEMO = process.env.NODE_ENV === "development" && process.env.__NEXT_DEV_SERVER === "1";

/**
 * Only while `next dev` listens on 127.0.0.1 alone (`npm run dev`): started without -H or with -H 0.0.0.0 the server
 * is reachable from the network, and there anybody could log in as the administrator with one request (the Origin
 * header of a non-browser client can be forged). Next sets this value when the server starts listening
 * ("http://localhost:<port>" without -H or with 0.0.0.0); a private value of Next – if it is renamed, the demo logins
 * switch off (fail-closed). Not [::1]: `-H ::` (every interface) is reported as [::1] as well.
 */
function loopbackOnly(): boolean {
  const origin = process.env.__NEXT_PRIVATE_ORIGIN ?? "";
  return URL.canParse(origin) && new URL(origin).hostname === "127.0.0.1";
}

/** The passwords of the local demo logins, or null outside `next dev` on 127.0.0.1 or without both passwords. */
export function devDemoPasswords(): { site: string; admin: string } | null {
  if (!DEV_DEMO || !loopbackOnly()) return null;
  try {
    // Read on every call: Next reloads .env while `next dev` runs and then drops keys it did not load itself.
    // Variables already set (shell, .env) win, as in the seed.
    process.loadEnvFile(".env.demo");
  } catch {
    // no .env.demo (or a runtime without loadEnvFile): the passwords may still come from the environment
  }
  const site = process.env.DEMO_PASSWORD;
  const admin = process.env.DEMO_ADMIN_PASSWORD;
  return site && admin ? { site, admin } : null;
}
