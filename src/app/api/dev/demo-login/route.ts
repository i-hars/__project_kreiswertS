import { z } from "zod";
import { DEMO_LOGINS } from "@/lib/demo";
import { AccessError } from "@/server/access";
import { auth } from "@/server/auth";
import { BadRequest, api, readJson } from "@/server/http";
import { devDemoPasswords } from "@/server/dev-demo";

const demoLogin = z.strictObject({ login: z.string().max(64) });

/**
 * POST /api/dev/demo-login – { login } logs in as one of the demo logins of src/lib/demo.ts, only in `next dev` and
 * only with the passwords of `.env.demo` (src/server/dev-demo.ts); everywhere else the route does not exist (404).
 * Like every write it has to come from the app's own page (Origin, JSON – api()); Better Auth sets the session cookie.
 */
export function POST(request: Request) {
  return api(
    request,
    "POST /api/dev/demo-login",
    async () => {
      const passwords = devDemoPasswords();
      if (!passwords) throw new AccessError("NOT_FOUND"); // before the body is read
      const { login } = await readJson(request, demoLogin, 1024);
      const entry = DEMO_LOGINS.find((candidate) => candidate.login === login);
      if (!entry) throw new BadRequest([{ field: "login", code: "UNKNOWN_DEMO_LOGIN" }]);
      return auth.api.signInUsername({
        body: { username: entry.login, password: entry.state === "admin" ? passwords.admin : passwords.site, rememberMe: true },
        headers: request.headers,
        asResponse: true,
      });
    },
    { anonymous: true },
  );
}
