import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
type SignIn = { body: { username: string; password: string; rememberMe: boolean } };
const signInUsername = vi.fn(async (_options: SignIn) => new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "set-cookie": "session=1" } }));
vi.mock("@/server/auth", () => ({ auth: { api: { signInUsername } } }));

const BASE = "http://localhost:3000";

afterEach(() => {
  vi.unstubAllEnvs();
  signInUsername.mockClear();
});

type Setup = { site?: string; admin?: string; devServer?: string; origin?: string };
const DEV: Setup = { site: "Site-Pass-2026", admin: "Admin-Pass-2026", devServer: "1", origin: "http://127.0.0.1:3000" };

/** Loads the route fresh: DEV_DEMO is read when the module loads. Defaults: `next dev -H 127.0.0.1` with both passwords. */
async function loadRoute(nodeEnv: string, setup: Setup = DEV) {
  vi.resetModules();
  vi.stubEnv("NODE_ENV", nodeEnv);
  vi.stubEnv("__NEXT_DEV_SERVER", setup.devServer ?? "");
  vi.stubEnv("__NEXT_PRIVATE_ORIGIN", setup.origin ?? "");
  vi.stubEnv("BETTER_AUTH_URL", BASE);
  vi.stubEnv("DEMO_PASSWORD", setup.site ?? "");
  vi.stubEnv("DEMO_ADMIN_PASSWORD", setup.admin ?? "");
  vi.spyOn(process, "loadEnvFile").mockImplementation(() => {}); // never the developer's real .env.demo
  return import("./route");
}

function post(body: unknown, origin = BASE) {
  return new Request(`${BASE}/api/dev/demo-login`, {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify(body),
  });
}

describe("POST /api/dev/demo-login", () => {
  it.each(["production", "test"])("does not exist outside next dev (NODE_ENV=%s)", async (env) => {
    const { POST } = await loadRoute(env);
    const response = await POST(post({ login: "admin" }));
    expect(response.status).toBe(404);
    expect(signInUsername).not.toHaveBeenCalled();
  });

  it("does not exist in a debug build (NODE_ENV=development without the dev server)", async () => {
    const { POST } = await loadRoute("development", { ...DEV, devServer: "" });
    expect((await POST(post({ login: "admin" }))).status).toBe(404);
    expect(signInUsername).not.toHaveBeenCalled();
  });

  it.each(["http://localhost:3000", "http://[::1]:3000", "http://192.168.1.20:3000", ""])(
    "does not exist when next dev may be reachable from the network (origin %s)",
    async (origin) => {
      const { POST } = await loadRoute("development", { ...DEV, origin });
      expect((await POST(post({ login: "admin" }))).status).toBe(404);
      expect(signInUsername).not.toHaveBeenCalled();
    },
  );

  it("does not exist in next dev without the passwords of .env.demo", async () => {
    const { POST } = await loadRoute("development", { ...DEV, site: "", admin: "" });
    expect((await POST(post({ login: "site_a" }))).status).toBe(404);
    expect(signInUsername).not.toHaveBeenCalled();
  });

  it("refuses a request from another origin", async () => {
    const { POST } = await loadRoute("development");
    expect((await POST(post({ login: "admin" }, "http://evil.example"))).status).toBe(403);
    expect(signInUsername).not.toHaveBeenCalled();
  });

  it("refuses a login that is not a demo login", async () => {
    const { POST } = await loadRoute("development");
    expect((await POST(post({ login: "someone_else" }))).status).toBe(400);
    expect((await POST(post({ login: "admin", password: "x" }))).status).toBe(400);
    expect(signInUsername).not.toHaveBeenCalled();
  });

  it("logs a site in with the site password and the administrator with the admin password", async () => {
    const { POST } = await loadRoute("development");
    const site = await POST(post({ login: "site_a" }));
    expect(site.status).toBe(200);
    expect(site.headers.get("set-cookie")).toBe("session=1");
    await POST(post({ login: "admin" }));
    expect(signInUsername.mock.calls.map(([call]) => call.body)).toEqual([
      { username: "site_a", password: "Site-Pass-2026", rememberMe: true },
      { username: "admin", password: "Admin-Pass-2026", rememberMe: true },
    ]);
  });
});
