#!/usr/bin/env node
// End-to-end run of what a real operation needs (docs/FEATURES.md "Operation"): confirming the e-mail address, password
// reset by mail, login limit per visitor behind a proxy, administrator command, export of the own data, closing an
// account. Start it with `npm run e2e -- account`: the server needs SMTP_URL (this script is the mail server),
// MAIL_FROM and TRUSTED_IP_HEADER=x-real-ip.
import { execFileSync } from "node:child_process";
import { createServer } from "node:net";
import pg from "pg";

const BASE = process.argv[process.argv.indexOf("--base") + 1];
const { DATABASE_URL = "", DEMO_PASSWORD, DEMO_ADMIN_PASSWORD, SMTP_URL } = process.env;
if (!URL.canParse(DATABASE_URL) || !new URL(DATABASE_URL).pathname.endsWith("_e2e")) throw new Error("DATABASE_URL must name a database ending in _e2e");
if (new URL(BASE).port === "3000") throw new Error("--base points at port 3000 (the dev server with the working database)");
const db = new pg.Client({ connectionString: DATABASE_URL });

let passed = 0;
const failures = [];
function check(name, condition, detail = "") {
  if (condition) passed += 1;
  else failures.push(name);
  console.log(`${condition ? "ok  " : "FAIL"} ${name}${!condition && detail ? ` – ${detail}` : ""}`);
}
const section = (title) => console.log(`\n── ${title}`);

// ── mail server: accepts everything, keeps the decoded text ──
const inbox = [];
const smtp = createServer((socket) => {
  let buffer = "";
  let data = false;
  const reply = (line) => socket.write(`${line}\r\n`);
  reply("220 test");
  socket.on("error", () => {});
  socket.on("data", (chunk) => {
    buffer += chunk;
    for (;;) {
      const end = data ? buffer.indexOf("\r\n.\r\n") : buffer.indexOf("\r\n");
      if (end < 0) return;
      const part = buffer.slice(0, end);
      buffer = buffer.slice(end + (data ? 5 : 2));
      if (data) {
        const [head, ...body] = part.split("\r\n\r\n");
        let text = body.join("\r\n\r\n");
        if (/quoted-printable/i.test(head)) text = Buffer.from(text.replace(/=\r\n/g, "").replace(/=([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16))), "latin1").toString("utf8");
        if (/base64/i.test(head)) text = Buffer.from(text, "base64").toString("utf8");
        inbox.push({ to: /^To: (.*)$/im.exec(head)?.[1] ?? "", text });
        data = false;
        reply("250 kept");
      } else if (/^DATA/i.test(part)) {
        data = true;
        reply("354 go on");
      } else if (/^QUIT/i.test(part)) {
        reply("221 bye");
        socket.end();
      } else reply("250 ok");
    }
  });
});
async function mailTo(address, count = 1) {
  for (let i = 0; i < 50; i += 1) {
    const found = inbox.filter((mail) => mail.to.includes(address));
    if (found.length >= count) return found.at(-1);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return null;
}
const linkIn = (mail) => /https?:\/\/\S+/.exec(mail?.text ?? "")?.[0] ?? "";
/** What the button on the page behind the link of the mail requests. */
const confirmation = (mail) => `/api/auth/verify-email?${new URLSearchParams({ token: new URL(linkIn(mail)).searchParams.get("token"), callbackURL: "/verify-email?done=1" })}`;

// ── browser: every client has its own address, like behind a proxy ──
let visitors = 0;
class Client {
  cookies = new Map();
  ip = `198.51.100.${(visitors += 1)}`;
  async request(method, path, body, headers = {}) {
    const response = await fetch(path.startsWith("http") ? path : BASE + path, {
      method,
      redirect: "manual",
      headers: { cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "), "x-real-ip": this.ip, ...(method === "GET" ? {} : { origin: BASE, "content-type": "application/json" }), ...headers },
      body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [key, ...value] = cookie.split(";")[0].split("=");
      if (/max-age=0/i.test(cookie)) this.cookies.delete(key);
      else this.cookies.set(key, value.join("="));
    }
    const text = await response.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // a page
    }
    return { status: response.status, json, text, headers: response.headers };
  }
  login(username, password) {
    return this.request("POST", "/api/auth/sign-in/username", { username, password });
  }
}
const one = async (sql, values = []) => (await db.query(sql, values)).rows[0];

const PASSWORD = "Neues-Passwort-2026";
const account = (name) => ({ username: name, name, email: `${name}@example.org`, password: PASSWORD, companyName: `Firma ${name}`, vatId: `DE${100000000 + name.length * 7919 + name.charCodeAt(0)}`, materialInterest: "plastics" });
const SITE = { siteName: "Werk Neu", industry: "manufacturing", streetAddress: "Teststraße 1", postalCode: "47475", city: "Kamp-Lintfort", parkId: null, contactName: "Max Muster", contactPhone: "", capabilities: [] };

async function newMember(name) {
  const client = new Client();
  await client.request("POST", "/api/auth/sign-up/email", account(name));
  await client.request("GET", confirmation(await mailTo(`${name}@example.org`)));
  await client.login(name, PASSWORD);
  return client;
}

await new Promise((resolve) => smtp.listen(Number(new URL(SMTP_URL).port), "127.0.0.1", resolve));
await db.connect();
try {
  section("E-mail address");
  const fresh = new Client();
  let answer = await fresh.request("POST", "/api/auth/sign-up/email", account("neu_eins"), { cookie: "locale=en" });
  check("sign-up answers without a session", answer.status === 200 && !answer.json?.token && fresh.cookies.size === 0, `${answer.status}`);
  const mail = await mailTo("neu_eins@example.org");
  check("a mail with the link arrives, in the language of the browser", linkIn(mail).startsWith(`${BASE}/verify-email?token=`) && mail.text.includes("please confirm") && mail.text.includes("neu_eins"), mail?.text);
  answer = await fresh.login("neu_eins", PASSWORD);
  check("no login before the address is confirmed", answer.status === 403 && answer.json?.code === "EMAIL_NOT_VERIFIED", `${answer.status} ${answer.text}`);
  answer = await new Client().request("POST", "/api/auth/sign-up/email", { ...account("neu_zwei"), email: "neu_eins@example.org" });
  check("a registered address gets the same answer as a new one", answer.status === 200 && !answer.json?.token, `${answer.status} ${answer.text}`);
  check("… and no second account", (await one("select count(*)::int as n from auth_users where email = 'neu_eins@example.org'")).n === 1);
  answer = await fresh.request("GET", linkIn(mail), undefined, { cookie: "locale=en" });
  check("opening the link shows a button and confirms nothing yet", answer.status === 200 && answer.text.includes("Confirm address") && (await one("select email_verified as v from auth_users where username = 'neu_eins'")).v === false, `${answer.status}`);
  answer = await fresh.request("GET", confirmation(mail).replace(/token=[^&]+/, "token=wrong.token.value"));
  check("a forged link leads to the error state", /error=/i.test(answer.headers.get("location") ?? ""), answer.headers.get("location"));
  check("… and confirms nothing", (await one("select email_verified as v from auth_users where username = 'neu_eins'")).v === false);
  answer = await fresh.request("GET", confirmation(mail));
  check("the button confirms the address and logs nobody in", answer.status === 302 && !/error=/.test(answer.headers.get("location")) && ![...fresh.cookies.keys()].some((key) => key.includes("session")), `${answer.status} ${answer.headers.get("location")}`);
  answer = await new Client().request("GET", confirmation(mail).replace(/callbackURL=.+/, `callbackURL=${encodeURIComponent("https://evil.example/")}`));
  check("a foreign target after the confirmation is refused", answer.status === 403, `${answer.status}`);
  answer = await fresh.login("neu_eins", PASSWORD);
  check("login works afterwards", answer.status === 200, `${answer.status}`);
  for (const [query, text] of [["sent=1", "We sent you a link"], ["done=1", "Your address is confirmed"], ["done=1&error=TOKEN_EXPIRED", "has expired"], ["", "Request a new one"]]) {
    answer = await new Client().request("GET", `/verify-email?${query}`, undefined, { cookie: "locale=en" });
    check(`page /verify-email?${query}`, answer.status === 200 && answer.text.includes(text), `${answer.status}`);
  }

  section("Password reset by mail");
  const before = inbox.length;
  answer = await new Client().request("POST", "/api/auth/request-password-reset", { email: "neu_eins@example.org", redirectTo: "/reset-password" });
  const reset = await mailTo("neu_eins@example.org", 2);
  check("a reset link arrives", answer.status === 200 && linkIn(reset).includes("/reset-password/"), reset?.text);
  const unknown = await new Client().request("POST", "/api/auth/request-password-reset", { email: "nobody@example.org", redirectTo: "/reset-password" });
  check("an unknown address gets the same answer and no mail", unknown.status === 200 && unknown.text === answer.text && inbox.length === before + 1, unknown.text);

  section("Login limit per visitor");
  const attacker = new Client();
  const codes = [];
  for (let i = 0; i < 5; i += 1) codes.push((await attacker.login("site_a", "Falsch-Passwort-1")).status);
  check("one visitor is stopped after three attempts", codes.slice(0, 3).every((code) => code === 401) && codes[4] === 429, codes.join());
  check("another visitor can still log in", (await new Client().login("site_a", DEMO_PASSWORD)).status === 200);

  section("Administrator command");
  const command = (args, env = {}) => {
    try {
      return { ok: true, out: execFileSync(process.execPath, ["scripts/create-admin.mjs", ...args], { env: { ...process.env, ...env }, stdio: "pipe" }).toString() };
    } catch (error) {
      return { ok: false, out: String(error.stderr) };
    }
  };
  check("creates an administrator", command(["--username", "chefin", "--email", "chefin@example.org"], { ADMIN_PASSWORD: "Erste-Verwaltung-1" }).ok);
  const admin = new Client();
  await admin.login("chefin", "Erste-Verwaltung-1");
  check("… who may open the verification list", (await admin.request("GET", "/api/admin/sites?status=pending")).status === 200);
  check("refuses a taken name", !command(["--username", "site_a", "--email", "other@example.org"]).ok);
  check("refuses a weak password", !command(["--username", "zweite", "--email", "zweite@example.org"], { ADMIN_PASSWORD: "kurz" }).ok);
  check("does not reset the password of a company", !command(["--username", "site_a", "--reset-password"]).ok);
  check("resets the own one and ends the sessions", command(["--username", "chefin", "--reset-password"]).ok && (await admin.request("GET", "/api/admin/sites?status=pending")).status === 401);
  const reviewer = new Client();
  await reviewer.login("admin", DEMO_ADMIN_PASSWORD);

  const { id: adminId } = await one("select id from auth_users where username = 'chefin'");
  await db.query("insert into auth_verifications (id, identifier, value, expires_at) values ('e2e-reset', 'reset-password:e2e', $1, now() + interval '10 minutes')", [adminId]);
  command(["--username", "chefin", "--reset-password"]);
  check("… and reset links sent before no longer work", (await one("select count(*)::int as n from auth_verifications where value = $1", [adminId])).n === 0);

  section("Guessing the password inside a session");
  const changer = await newMember("wechsler");
  check("the library's own password check is switched off", (await changer.request("POST", "/api/auth/verify-password", { password: PASSWORD })).status === 404);
  const tries = [];
  for (let i = 0; i < 6; i += 1) tries.push((await changer.request("POST", "/api/auth/change-password", { currentPassword: `Falsch-Passwort-${i}`, newPassword: "Anderes-Passwort-1" }, { "x-real-ip": `203.0.113.${i + 1}` })).status);
  check("changing the password stops after five wrong attempts, whatever the address", tries.slice(0, 5).every((code) => code === 400) && tries[5] === 429, tries.join());

  section("Export of the own data");
  answer = await fresh.request("POST", "/api/registration/site", SITE);
  check("the new account registers its site", answer.status === 200, answer.text);
  const siteId = answer.json?.siteId;
  answer = await fresh.request("GET", "/api/my/account/export");
  check("the export is a file with account and site", answer.headers.get("content-disposition")?.includes("attachment") && answer.json?.account?.email === "neu_eins@example.org" && answer.json?.site?.id === siteId, answer.text.slice(0, 200));
  const siteA = new Client();
  await siteA.login("site_a", DEMO_PASSWORD);
  answer = await siteA.request("GET", "/api/my/account/export");
  const hashes = (await db.query("select password from auth_accounts where password is not null")).rows.map((row) => row.password);
  check("no password hash and no session token inside", !hashes.some((hash) => answer.text.includes(hash)) && !/"token"/.test(answer.text));
  check("only own offers inside", answer.json.offers.length > 0 && answer.json.offers.every((offer) => offer.siteId === answer.json.site.id));
  check("no account ids of other people and no review data inside", !/"(\w+UserId|verifiedBy|duplicateOfSiteId|requestRevision)":/.test(answer.text));
  check("a guest gets nothing", (await new Client().request("GET", "/api/my/account/export")).status === 401);
  const exports = [];
  for (let i = 0; i < 5; i += 1) exports.push((await siteA.request("GET", "/api/my/account/export")).status);
  check("five exports per hour", exports.slice(0, 4).every((code) => code === 200) && exports[4] === 429, exports.join());

  section("Closing an account");
  const close = (client, password = PASSWORD, headers = {}, confirm = true) => client.request("POST", "/api/my/account/close", { password, confirm }, headers);
  check("a wrong password is refused", (await close(fresh, "Falsch-Passwort-1")).json?.reason === "WRONG_PASSWORD");
  check("without the tick nothing happens", (await close(fresh, PASSWORD, {}, false)).status === 400);
  check("a request from another website is refused", (await close(fresh, PASSWORD, { origin: "https://evil.example" })).status === 403);
  check("a guest cannot close anything", (await close(new Client())).status === 401);
  check("the administrator cannot close the own account here", (await close(reviewer, DEMO_ADMIN_PASSWORD)).status === 403);
  answer = await close(fresh);
  check("without negotiations everything goes", answer.status === 200 && answer.json?.recordsKept === false, answer.text);
  check("… login, site and company are deleted", (await one("select (select count(*) from auth_users where username = 'neu_eins')::int + (select count(*) from sites where id = $1)::int + (select count(*) from companies where name = 'Firma neu_eins')::int as n", [siteId])).n === 0);
  check("… the session is over", (await fresh.request("GET", "/api/my/site")).status === 401);

  const guesser = await newMember("rater");
  const guesses = [];
  for (let i = 0; i < 6; i += 1) guesses.push((await close(guesser, `Falsch-Passwort-${i}`)).status);
  check("the password cannot be guessed through this form", guesses[5] === 429, guesses.join());
  const without = await newMember("ohne_standort");
  check("an account without a site can be closed too", (await close(without)).json?.closed === true);

  const busy = await one(
    `select u.username, s.id, n.id as deal, case when n.offerer_site_id = s.id then n.requester_site_id else n.offerer_site_id end as other
     from exchanges e join negotiations n on n.id = e.negotiation_id join sites s on s.id in (n.offerer_site_id, n.requester_site_id) join auth_users u on u.site_id = s.id
     where e.status = 'planned' limit 1`,
  );
  check("the demo data has a planned exchange", Boolean(busy));
  const partner = new Client();
  await partner.login(busy.username, DEMO_PASSWORD);
  answer = await close(partner, DEMO_PASSWORD);
  check("running business stops it", answer.status === 409 && answer.json?.reason === "OPEN_BUSINESS", answer.text);
  check("… and changes nothing", (await one("select verification_status as s from sites where id = $1", [busy.id])).s === "verified");
  const otherLogin = await one("select username from auth_users where site_id = $1", [busy.other]);
  const other = new Client();
  await other.login(otherLogin.username, DEMO_PASSWORD);

  // a signed contract without any planned exchange binds as well
  await db.query("delete from payments where payer_site_id = $1 or payee_site_id = $1", [busy.id]);
  await db.query("delete from exchanges where $1 in (offerer_site_id, requester_site_id)", [busy.id]);
  const contract = (await partner.request("POST", `/api/my/negotiations/${busy.deal}/contract`)).json;
  const sign = async (client) => {
    const { hash, revision } = await one("select snapshot_hash as hash, revision from contracts where id = $1", [contract.id]);
    return (await client.request("POST", `/api/my/contracts/${contract.id}/sign`, { snapshotHash: hash, expectedRevision: revision, confirm: true })).status;
  };
  const signed = [await sign(partner), await sign(other)];
  check("both sites sign a contract", signed.every((code) => code === 200), signed.join());
  answer = await close(partner, DEMO_PASSWORD);
  check("a signed contract nobody fulfilled stops it too", answer.status === 409 && answer.json?.reason === "OPEN_BUSINESS", answer.text);
  const exchange = (await partner.request("POST", `/api/my/negotiations/${busy.deal}/exchange`, { plannedDate: new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10), planNote: "" })).json;
  answer = await partner.request("POST", `/api/my/exchanges/${exchange?.id}/cancel`, { expectedRevision: 1, reason: "Standort schließt" });
  check("… until the exchange is planned and cancelled", answer.status === 200, answer.text);
  answer = await close(partner, DEMO_PASSWORD);
  check("with negotiations the records stay", answer.status === 200 && answer.json?.recordsKept === true, answer.text);
  const closed = await one("select * from sites where id = $1", [busy.id]);
  check("… contact data is gone, the site is no longer verified", closed.contact_email === "closed@account.invalid" && closed.contact_phone === null && closed.verification_status === "declined");
  const left = await one(
    `select (select count(*) from offers where site_id = $1 and status <> 'closed')::int + (select count(*) from requests where site_id = $1 and status <> 'closed')::int
       + (select count(*) from negotiations where status = 'open' and $1 in (offerer_site_id, requester_site_id))::int
       + (select count(*) from offer_photos p join offers o on o.id = p.offer_id where o.site_id = $1)::int + (select count(*) from auth_users where username = $2)::int
       + (select count(*) from assessments where site_id = $1)::int
       + (select count(*) from offers o where o.site_id = $1 and not exists (select 1 from negotiations n where n.offer_id = o.id))::int as n`,
    [busy.id, busy.username],
  );
  check("… no open or unused listing, open negotiation, photo, calculation or login is left", left.n === 0, `${left.n}`);
  check("… the other site still reads the negotiation", (await other.request("GET", `/api/my/negotiations/${busy.deal}`)).status === 200);
  answer = await other.request("POST", `/api/my/negotiations/${busy.deal}/contract`);
  check("… but can agree nothing new with it", answer.status === 409 && answer.json?.reason === "PARTY_UNAVAILABLE", answer.text);
  check("… and no longer finds the site", (await other.request("GET", `/api/sites/${busy.id}`)).status === 404);
  answer = await reviewer.request("POST", `/api/admin/sites/${busy.id}/verification`, { status: "verified", note: "" });
  check("the administrator cannot bring a closed site back", answer.status === 409 && answer.json?.reason === "ACCOUNT_CLOSED", answer.text);

  section("Legal pages and 404");
  for (const page of ["imprint", "privacy", "terms"]) {
    const en = await new Client().request("GET", `/${page}`, undefined, { cookie: "locale=en" });
    const de = await new Client().request("GET", `/${page}`);
    check(`/${page} in both languages, marked as a draft`, en.text.includes("not legally reviewed") && de.text.includes("nicht rechtlich geprüft"));
  }
  answer = await new Client().request("GET", "/does-not-exist");
  check("an unknown address shows the own 404 page", answer.status === 404 && answer.text.includes("Seite nicht gefunden"), `${answer.status}`);
} finally {
  await db.end();
  smtp.close();
}
console.log(`\n${passed} passed, ${failures.length} failed`);
for (const name of failures) console.log(`  FAIL ${name}`);
process.exit(failures.length ? 1 : 0);
