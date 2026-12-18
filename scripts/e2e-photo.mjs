#!/usr/bin/env node
// End-to-end acceptance run of the cover photo of an offer (user decision 2026-12-06): who may upload, replace,
// remove and see it, which files are refused, that nothing of the uploaded file survives, and one check per finding
// of the security review of 2026-12-06 (upload limit per site, closing deletes the photo, extreme sizes).
//
// Never run it against the working database: it expects a freshly seeded demo database and changes it.
//
//   export DATABASE_URL=postgres://…/kreiswerts_e2e  DEMO_PASSWORD=…  DEMO_ADMIN_PASSWORD=…  BETTER_AUTH_URL=http://localhost:3100
//   npx drizzle-kit push --force && node scripts/seed.mjs --reset-demo
//   npm run build && npx next start -H 127.0.0.1 -p 3100 > server.log 2>&1 &
//   node scripts/e2e-photo.mjs --base http://localhost:3100
//
// The upload limit is counted in the server process: run it against a freshly started server.
// ponytail: client and check helpers repeat the head of e2e-map.mjs (see the note there).
import pg from "pg";
import sharp from "sharp";

const arg = (name, fallback) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : process.argv[index + 1];
};
const BASE = arg("base", "http://localhost:3100");
const PASSWORD = process.env.DEMO_PASSWORD;
const ADMIN_PASSWORD = process.env.DEMO_ADMIN_PASSWORD;
const DATABASE_URL = process.env.DATABASE_URL ?? "";

if (!PASSWORD || !ADMIN_PASSWORD) throw new Error("DEMO_PASSWORD and DEMO_ADMIN_PASSWORD are missing (the passwords the demo logins were seeded with)");
const target = URL.canParse(DATABASE_URL) ? new URL(DATABASE_URL) : null;
if (!target?.pathname.endsWith("_e2e")) throw new Error("DATABASE_URL must name a database ending in _e2e");
if (new URL(BASE).port === "3000") throw new Error("--base points at port 3000 (the dev server with the working database)");

let passed = 0;
const failures = [];
function check(name, condition, detail = "") {
  if (condition) passed += 1;
  else failures.push(`${name}${detail ? ` – ${detail}` : ""}`);
  console.log(`${condition ? "ok  " : "FAIL"} ${name}${!condition && detail ? ` – ${detail}` : ""}`);
}
const section = (title) => console.log(`\n── ${title}`);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const b64 = (bytes) => Buffer.from(bytes).toString("base64");

// Better Auth allows 3 logins per 10 s on one shared counter → pause before every fourth.
let logins = 0;
async function login(username, password) {
  if (logins > 0 && logins % 3 === 0) await sleep(11_000);
  logins += 1;
  const response = await fetch(`${BASE}/api/auth/sign-in/username`, { method: "POST", headers: { "content-type": "application/json", origin: BASE }, body: JSON.stringify({ username, password }) });
  if (!response.ok) throw new Error(`login ${username}: HTTP ${response.status}`);
  return response.headers.getSetCookie().map((cookie) => cookie.split(";")[0]).join("; ");
}
/** A request like a page of the app sends it: JSON body, Origin header, session cookie. */
async function call(cookie, method, path, body, headers = {}) {
  const send = { ...(cookie ? { cookie } : {}), ...(body !== undefined ? { "content-type": "application/json", origin: BASE } : {}), ...headers };
  const response = await fetch(BASE + path, { method, headers: send, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
  const type = response.headers.get("content-type") ?? "";
  const data = type.startsWith("application/json") ? await response.json() : Buffer.from(await response.arrayBuffer());
  return { status: response.status, headers: response.headers, data };
}
/** Own offers of a site (GET /api/my/offers answers { offers }). */
const myOffers = async (cookie) => (await call(cookie, "GET", "/api/my/offers")).data.offers;
const code = (result) => result.data?.fields?.[0]?.code ?? result.data?.reason ?? result.data?.error;

const db = new pg.Client({ connectionString: DATABASE_URL });
await db.connect();
const photoRows = async (offerId) => (await db.query("select count(*)::int as n from offer_photos where offer_id = $1", [offerId])).rows[0].n;

try {
  const a = await login("site_a", PASSWORD);
  const b = await login("site_b", PASSWORD);
  const admin = await login("admin", ADMIN_PASSWORD);
  const mine = await myOffers(a);
  const active = mine.find((offer) => offer.status === "active");
  if (!active) throw new Error("site_a has no active offer – seed with --reset-demo first");

  // a JPEG with camera owner and GPS position, and bytes hidden after the image data
  const jpeg = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: "#3a7" } })
    .jpeg()
    .withExif({ IFD0: { Copyright: "SECRET-OWNER-MARK", Artist: "SECRET-OWNER-MARK" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "51/1 30/1 0/1" } })
    .toBuffer();
  const tainted = Buffer.concat([jpeg, Buffer.from("<script>alert(1)</script>HIDDEN-TRAILER")]);

  section("Upload by the owner, re-encoded");
  const up = await call(a, "PUT", `/api/my/offers/${active.id}/photo`, { data: b64(tainted) });
  check("the owner uploads a JPEG", up.status === 200 && /^\/api\/offers\/\d+\/photo\?v=\d+$/.test(up.data.photo ?? ""), `${up.status}`);
  const stored = await call(a, "GET", up.data.photo);
  const meta = await sharp(stored.data).metadata();
  check("it is served as WebP", stored.status === 200 && stored.headers.get("content-type") === "image/webp", `${stored.status} ${stored.headers.get("content-type")}`);
  check("shrunk to 1600 px, without EXIF, ICC or XMP", meta.width === 1600 && !meta.exif && !meta.icc && !meta.xmp, `${meta.width}x${meta.height}`);
  check("no byte of the upload survives (owner mark, hidden trailer)", !stored.data.includes("SECRET-OWNER-MARK") && !stored.data.includes("HIDDEN-TRAILER") && !stored.data.includes("<script>"));
  check("headers: nosniff, sandbox CSP, private cache", stored.headers.get("x-content-type-options") === "nosniff" && /sandbox/.test(stored.headers.get("content-security-policy") ?? "") && /private/.test(stored.headers.get("cache-control") ?? ""));

  section("Who sees it, who may change it");
  check("another verified site sees the photo of an active offer", (await call(b, "GET", up.data.photo)).status === 200);
  check("the administrator sees it", (await call(admin, "GET", up.data.photo)).status === 200);
  check("a guest gets 401", (await call(null, "GET", up.data.photo)).status === 401);
  check("another site cannot upload (404)", (await call(b, "PUT", `/api/my/offers/${active.id}/photo`, { data: b64(jpeg) })).status === 404);
  check("another site cannot remove (404)", (await call(b, "DELETE", `/api/my/offers/${active.id}/photo`, {})).status === 404);
  check("the administrator cannot upload (403)", (await call(admin, "PUT", `/api/my/offers/${active.id}/photo`, { data: b64(jpeg) })).status === 403);
  check("a guest cannot upload (401)", (await call(null, "PUT", `/api/my/offers/${active.id}/photo`, { data: b64(jpeg) })).status === 401);
  check("the detail carries the photo", (await call(b, "GET", `/api/offers/${active.id}`)).data.photo === up.data.photo);
  const card = (await call(b, "GET", "/api/offers?scope=radius")).data.offers.find((offer) => offer.id === active.id);
  check("the search card carries the photo", card?.photo === up.data.photo, String(card?.photo));

  section("Refused files");
  const refuse = async (name, bytes, expected) => {
    const result = await call(a, "PUT", `/api/my/offers/${active.id}/photo`, { data: b64(bytes) });
    check(name, result.status === 422 && code(result) === expected, `${result.status} ${code(result)}`);
  };
  await refuse("SVG (PHOTO_TYPE)", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'), "PHOTO_TYPE");
  await refuse("GIF (PHOTO_TYPE)", await sharp({ create: { width: 10, height: 10, channels: 3, background: "#000" } }).gif().toBuffer(), "PHOTO_TYPE");
  const png = (width, height) => sharp({ create: { width, height, channels: 3, background: "#fff" } }).png({ compressionLevel: 9 }).toBuffer();
  await refuse("a PNG behind JPEG bytes (PHOTO_UNREADABLE)", Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), await png(10, 10)]), "PHOTO_UNREADABLE");
  await refuse("50 megapixels in a small PNG (PHOTO_UNREADABLE)", await png(10_000, 5_000), "PHOTO_UNREADABLE");
  await refuse("a 12 001 px long strip (PHOTO_UNREADABLE)", await png(12_001, 1), "PHOTO_UNREADABLE");
  const large = await call(a, "PUT", `/api/my/offers/${active.id}/photo`, { data: b64(Buffer.alloc(5 * 1024 * 1024 + 3, 0xff)) });
  check("over 5 MB", [400, 413, 422].includes(large.status), String(large.status));
  check("a body over the limit → 413", (await call(a, "PUT", `/api/my/offers/${active.id}/photo`, JSON.stringify({ data: "x".repeat(8_000_000) }))).status === 413);
  check("invalid base64 → 400", (await call(a, "PUT", `/api/my/offers/${active.id}/photo`, { data: "not base64!!" })).status === 400);
  check("an unknown field → 400", (await call(a, "PUT", `/api/my/offers/${active.id}/photo`, { data: b64(jpeg), extra: 1 })).status === 400);
  check("a raw image body (not JSON) → 415", (await call(a, "PUT", `/api/my/offers/${active.id}/photo`, jpeg, { "content-type": "image/jpeg", origin: BASE })).status === 415);
  check("another origin → 403", (await call(a, "PUT", `/api/my/offers/${active.id}/photo`, { data: b64(jpeg) }, { origin: "https://evil.example" })).status === 403);

  section("Replace and remove");
  const alpha = await sharp({ create: { width: 800, height: 600, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0.5 } } }).png().toBuffer();
  const replaced = await call(a, "PUT", `/api/my/offers/${active.id}/photo`, { data: b64(alpha) });
  check("replacing gives a new URL", replaced.status === 200 && replaced.data.photo !== up.data.photo);
  const small = await sharp((await call(a, "GET", replaced.data.photo)).data).metadata();
  check("a small picture is not enlarged", small.width === 800 && small.height === 600, `${small.width}x${small.height}`);
  const webp = await sharp({ create: { width: 400, height: 300, channels: 3, background: "#123" } }).webp().toBuffer();
  check("WebP is accepted", (await call(a, "PUT", `/api/my/offers/${active.id}/photo`, { data: b64(webp) })).status === 200);
  const removed = await call(a, "DELETE", `/api/my/offers/${active.id}/photo`, {});
  check("the owner removes it", removed.status === 200 && removed.data.photo === null);
  check("a removed photo → 404", (await call(a, "GET", `/api/offers/${active.id}/photo?v=1`)).status === 404);
  check("the detail falls back to the example picture", (await call(b, "GET", `/api/offers/${active.id}`)).data.photo === null);

  section("Drafts, deleting and closing");
  const draft = (await call(a, "POST", "/api/my/offers", { title: "Photo test draft" })).data.id;
  const onDraft = await call(a, "PUT", `/api/my/offers/${draft}/photo`, { data: b64(jpeg) });
  check("photo on an own draft", onDraft.status === 200);
  check("the owner sees the draft's photo", (await call(a, "GET", onDraft.data.photo)).status === 200);
  check("another site does not (404)", (await call(b, "GET", onDraft.data.photo)).status === 404);
  check("the administrator does not (404)", (await call(admin, "GET", onDraft.data.photo)).status === 404);
  check("the draft is deleted", (await call(a, "DELETE", `/api/my/offers/${draft}`, {})).status === 200);
  check("its photo is deleted with it", (await photoRows(draft)) === 0);
  const toClose = mine.filter((offer) => offer.status === "active").at(-1);
  check("photo on the listing to be closed", (await call(a, "PUT", `/api/my/offers/${toClose.id}/photo`, { data: b64(webp) })).status === 200 && (await photoRows(toClose.id)) === 1);
  check("closing the listing works", (await call(a, "POST", `/api/my/offers/${toClose.id}/close`, {})).status === 200);
  check("closing deletes the photo (security review: nobody sees it any more)", (await photoRows(toClose.id)) === 0);
  check("an unknown offer → 404", (await call(a, "PUT", "/api/my/offers/999999/photo", { data: b64(jpeg) })).status === 404);
  check("a malformed id → 404", (await call(a, "GET", "/api/offers/abc/photo")).status === 404);

  section("Upload limit per site and hour (security review)");
  // site_a has used some of its 20 attempts above; count on until the limit answers
  let tries = 0;
  let limited;
  do {
    limited = await call(a, "PUT", `/api/my/offers/${active.id}/photo`, { data: b64(webp) });
    tries += 1;
  } while (limited.status !== 429 && tries < 25);
  check("the 21st upload within an hour is refused with 429", limited.status === 429 && code(limited) === "PHOTO_RATE_LIMITED", `${limited.status} after ${tries} more`);
  const draftOfB = (await call(b, "POST", "/api/my/offers", { title: "Photo limit test" })).data.id;
  check("another site keeps its own limit", (await call(b, "PUT", `/api/my/offers/${draftOfB}/photo`, { data: b64(webp) })).status === 200);
  check("removing is not limited", (await call(a, "DELETE", `/api/my/offers/${active.id}/photo`, {})).status === 200);
} finally {
  await db.end();
}

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length > 0) {
  for (const failure of failures) console.log(`  FAIL ${failure}`);
  process.exit(1);
}
