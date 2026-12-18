#!/usr/bin/env node
// Browser checks of the platform layout in a real Chrome: the header menus, the offer and request forms with their
// list of sections, the 12-column pages of offers and requests. Each check guards a bug that was found while
// building the grid layouts (2026-11-28), e.g. a menu panel leaving a 360 px screen, a class constant from a
// "use client" file reaching a server component as a function, clipped header entries at 1344 px, a section
// scrolled to before it had opened, preview figures leaving the card at 360 px.
//
// Needs the installed Google Chrome (playwright-core, channel "chrome"). Never run it against the working
// database: it logs in and out with the demo logins and switches language and appearance.
//
//   export DATABASE_URL=postgres://…/kreiswerts_e2e  DEMO_PASSWORD=…  DEMO_ADMIN_PASSWORD=…  BETTER_AUTH_URL=http://localhost:3100
//   npx drizzle-kit push --force && node scripts/seed.mjs --reset-demo
//   npm run build && npx next start -H 127.0.0.1 -p 3100 > server.log 2>&1 &
//   node scripts/e2e-ui.mjs --base http://localhost:3100 [--only header,photos,offer-form,…]
//
// Better Auth allows 3 login requests per 10 s for all clients together → one login per demo user and run, the
// session is reused, and the script pauses after every third login.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium } from "playwright-core";

const arg = (name, fallback) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : process.argv[index + 1];
};
const BASE = arg("base", "http://localhost:3100");
const ONLY = arg("only", "")
  .split(",")
  .filter(Boolean);
const PASSWORDS = { site_a: process.env.DEMO_PASSWORD, site_b: process.env.DEMO_PASSWORD, site_d: process.env.DEMO_PASSWORD, hsrw: process.env.DEMO_PASSWORD, admin: process.env.DEMO_ADMIN_PASSWORD };
const DATABASE_URL = process.env.DATABASE_URL ?? "";

if (!PASSWORDS.site_a || !PASSWORDS.admin) throw new Error("DEMO_PASSWORD and DEMO_ADMIN_PASSWORD are missing (the passwords the demo logins were seeded with)");
// Same guard as e2e-level1.mjs: only a test database and never the dev server.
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
const near = (value, expected, tolerance) => Math.abs(value - expected) <= tolerance;
const HEADER_HEIGHT = 65; // one header row: 64 px + border (PR #5, 2026-12-11)

const stateDir = mkdtempSync(path.join(tmpdir(), "kreiswerts-ui-"));
const stored = new Set();
let logins = 0;

/** POST a login; after every 3 logins wait until the 10 s window of the rate limit is over. */
async function login(context, user) {
  if (logins > 0 && logins % 3 === 0) await sleep(11_000);
  logins += 1;
  const response = await context.request.post(`${BASE}/api/auth/sign-in/username`, { data: { username: user, password: PASSWORDS[user] }, headers: { origin: BASE } });
  if (response.status() !== 200) throw new Error(`login of ${user} failed: HTTP ${response.status()}`);
}

/** A logged-in browser context; the session is stored per user, so a run logs in once per user. */
async function context(browser, { user = "site_a", width = 1440, height = 900, scheme = "dark", locale } = {}) {
  const file = path.join(stateDir, `${user}.json`);
  const options = { viewport: { width, height }, colorScheme: scheme };
  const ctx = await browser.newContext(stored.has(user) ? { ...options, storageState: file } : options);
  if (!stored.has(user)) {
    await login(ctx, user);
    await ctx.storageState({ path: file });
    stored.add(user);
  }
  if (locale) await ctx.addCookies([{ name: "locale", value: locale, url: BASE }]);
  return ctx;
}

/** A page that collects console errors and uncaught exceptions. */
async function open(ctx, urlPath, errors) {
  const page = await ctx.newPage();
  if (errors) {
    page.on("console", (message) => message.type() === "error" && errors.push(message.text().slice(0, 300)));
    page.on("pageerror", (error) => errors.push(String(error).slice(0, 300)));
  }
  await page.goto(BASE + urlPath);
  await page.waitForLoadState("networkidle");
  return page;
}

/** Widths of the direct children of the element matching `selector`'s parent grid, rounded. */
const childWidths = (page, selector) =>
  page.evaluate((sel) => [...document.querySelector(sel).parentElement.children].map((child) => Math.round(child.getBoundingClientRect().width)), selector);

/** Text inside `selector` that sticks out of its content box on the right or left (more than 1 px) – measured per text line,
 * because a long word overflows its box without making the box itself wider. */
const sticksOut = (page, selector) =>
  page.evaluate((sel) => {
    const root = document.querySelector(sel);
    if (!root) return [`${sel} is missing`];
    const rect = root.getBoundingClientRect();
    const style = getComputedStyle(root);
    // the content box: text in the padding has left the card as well
    const box = { left: rect.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft), right: rect.right - parseFloat(style.borderRightWidth) - parseFloat(style.paddingRight) };
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const out = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      if ([...range.getClientRects()].some((rect) => rect.width > 0 && (rect.right > box.right + 1 || rect.left < box.left - 1))) out.push(`"${node.textContent.trim().slice(0, 40)}"`);
    }
    return out.slice(0, 3);
  }, selector);

const noSidewaysScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

// ── Header menus (Kopf:B) ────────────────────────────────────────────────────────────────────────────────────────
async function header(browser) {
  section("Header: menus, keyboard, focus, widths");
  const errors = [];
  const ctx = await context(browser);
  const page = await open(ctx, "/dashboard", errors);
  const head = page.locator(":is(body, [data-platform-shell]) > header");
  const create = head.getByRole("button", { name: "Erstellen" });
  const account = head.getByRole("button", { name: "Kontomenü" });
  // by id: the button names change with the language
  const ids = { create: await create.getAttribute("aria-controls"), account: await account.getAttribute("aria-controls") };
  const panel = (key) => page.locator(`[id='${ids[key]}']`);
  const focused = () => page.evaluate(() => document.activeElement.textContent.trim().replace(/\s+/g, " "));
  const height = async (locator) => (await locator.boundingBox()).height;

  check("header is one row (64 px) at 1440", near(await height(head), HEADER_HEIGHT, 1.5), String(await height(head)));
  check("'Mein Konto' is no longer a main entry", (await head.getByRole("navigation").getByRole("link", { name: "Mein Konto" }).count()) === 0);
  check("three main entries without icons", (await head.locator("nav li").count()) === 3 && (await head.locator("nav svg").count()) === 0);
  check("matching replaces the map in the main navigation", await head.locator('nav a[href="/matches"]').count() === 1 && await head.locator('nav a[href="/map"]').count() === 0);

  // side menu (PR #5, label "Menü" since PR #6): every page of the platform, the account, language, appearance and log out
  const menuButton = head.getByRole("button", { name: "Menü", exact: true });
  await menuButton.click();
  const drawer = page.getByRole("complementary", { name: "Menü" });
  check("side menu opens", await drawer.waitFor({ state: "visible", timeout: 2_000 }).then(() => true, () => false));
  const drawerLinks = await drawer.getByRole("link").evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  check(
    "side menu: six pages and the account",
    ["/dashboard", "/offers", "/requests", "/map", "/matches", "/companies", "/my-offers", "/account"].every((href) => drawerLinks.includes(href)),
    drawerLinks.join(),
  );
  await page.keyboard.press("Escape");
  // the closed drawer stays in the page: off-canvas, invisible and inert once its slide-out has ended (PR #6)
  const drawerClosed = await drawer.waitFor({ state: "hidden", timeout: 2_000 }).then(() => true, () => false);
  check("Escape closes the side menu and returns to its button", drawerClosed && (await page.evaluate(() => document.activeElement.getAttribute("aria-label"))) === "Menü");
  check("the closed side menu is out of the tab order", await page.locator("#platform-navigation-drawer").evaluate((aside) => aside.inert && getComputedStyle(aside).visibility === "hidden"));
  check(
    "both menus start closed",
    (await create.getAttribute("aria-expanded")) === "false" && !(await panel("create").isVisible()) && !(await panel("account").isVisible()),
  );

  await create.click();
  check("click opens Create", (await create.getAttribute("aria-expanded")) === "true" && (await panel("create").isVisible()));
  const hrefs = await panel("create").getByRole("link").evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  check("Create lists offer and request", hrefs.join() === "/my-offers/new,/my-requests/new", hrefs.join());
  await page.mouse.click(300, 500);
  check("click outside closes Create", (await create.getAttribute("aria-expanded")) === "false" && !(await panel("create").isVisible()));

  await create.focus();
  await page.keyboard.press("Enter");
  check("Enter opens, focus stays on the button", (await panel("create").isVisible()) && (await focused()).startsWith("Erstellen"));
  await page.keyboard.press("Escape");
  check("Escape closes and keeps the focus on the button", !(await panel("create").isVisible()) && (await focused()).startsWith("Erstellen"));
  await page.keyboard.press("ArrowDown");
  check("Arrow down opens and focuses the first entry", (await panel("create").isVisible()) && (await focused()).startsWith("Angebot erstellen"), await focused());
  await page.keyboard.press("ArrowDown");
  const second = await focused();
  await page.keyboard.press("ArrowDown");
  const wrapped = await focused();
  check("Arrow down walks and wraps", second.startsWith("Gesuch erstellen") && wrapped.startsWith("Angebot erstellen"), `${second} / ${wrapped}`);
  await page.keyboard.press("End");
  const last = await focused();
  await page.keyboard.press("Home");
  check("End / Home jump", last.startsWith("Gesuch erstellen") && (await focused()).startsWith("Angebot erstellen"));
  await page.keyboard.press("Escape");
  check("Escape from an entry returns to the button", !(await panel("create").isVisible()) && (await focused()).startsWith("Erstellen"));
  await page.keyboard.press("ArrowUp");
  check("Arrow up opens on the last entry", (await panel("create").isVisible()) && (await focused()).startsWith("Gesuch erstellen"));
  await page.keyboard.press("Tab");
  check(
    "Tab out closes Create and moves to the account button",
    !(await panel("create").isVisible()) && (await page.evaluate(() => document.activeElement.getAttribute("aria-label") || "")).startsWith("Kontomenü"),
  );

  await page.keyboard.press("Space");
  check("Space opens the account menu", await panel("account").isVisible());
  const texts = await panel("account").innerText();
  // Bug 2026-11-28: a class constant exported from a "use client" file reached the server component as a function.
  const classes = [
    ...(await panel("account").locator("a, button:not([lang])").evaluateAll((entries) => entries.map((entry) => entry.className))),
    ...(await panel("create").locator("a").evaluateAll((entries) => entries.map((entry) => entry.className))),
  ];
  check("menu entries carry real class names", classes.length > 0 && classes.every((name) => !name.includes("function") && name.includes("min-h-11")), classes.find((name) => !name.includes("min-h-11")));
  check(
    "account menu: company, my account, log out",
    ["Musterplast", "Mein Konto", "Abmelden"].every((word) => texts.includes(word)),
    texts,
  );
  await create.click();
  check("opening one menu closes the other", (await panel("create").isVisible()) && !(await panel("account").isVisible()));
  await page.keyboard.press("Escape");

  // appearance and language: own round buttons in the header row (PR #5)
  await head.getByRole("button", { name: "Helles Farbschema einschalten" }).click();
  await page.waitForTimeout(400);
  check("appearance button switches to light", (await page.evaluate(() => document.documentElement.dataset.theme)) === "light");
  await head.getByRole("button", { name: "Dunkles Farbschema einschalten" }).click();
  await page.waitForTimeout(400);
  check("appearance button switches back to dark", (await page.evaluate(() => document.documentElement.dataset.theme)) === "dark");

  await head.getByRole("button", { name: /^Sprache: Deutsch/ }).click();
  await page.waitForTimeout(1200);
  check("language button → English labels", (await head.getByRole("button", { name: "Create" }).count()) === 1);
  await head.getByRole("button", { name: /^Language: English/ }).click();
  await page.waitForTimeout(1200);
  check("language button → back to German", (await head.getByRole("button", { name: "Erstellen" }).count()) === 1);

  // a link closes the menu and navigates
  if (!(await panel("account").isVisible())) await head.locator(`[aria-controls='${ids.account}']`).click();
  await panel("account").getByRole("link", { name: "Mein Konto" }).click();
  await page.waitForURL("**/account");
  check("'Mein Konto' navigates and the menu is closed", !(await panel("account").isVisible()));
  await create.click();
  await panel("create").getByRole("link", { name: "Gesuch erstellen" }).click();
  await page.waitForURL("**/my-requests/new");
  check("'Gesuch erstellen' navigates and the menu is closed", !(await panel("create").isVisible()));
  await ctx.close();

  // 360 px: one row, both panels inside the screen (bug 2026-11-28: "Create" left the screen)
  const narrow = await context(browser, { width: 360, height: 740, scheme: "light" });
  const small = await open(narrow, "/dashboard", errors);
  const tops = await small.evaluate(() =>
    [...document.querySelectorAll(":is(body, [data-platform-shell]) > header > div > a, :is(body, [data-platform-shell]) > header > div > div")].map((element) => Math.round(element.getBoundingClientRect().top + element.getBoundingClientRect().height / 2)),
  );
  check("360 px: logo and actions share one row", near(tops[0], tops[1], 2), tops.join());
  check("360 px: no sideways scrolling", await noSidewaysScroll(small));
  for (const name of [/^Hinweise/, "Erstellen", "Kontomenü"]) {
    const button = small.locator(":is(body, [data-platform-shell]) > header").getByRole("button", { name });
    await button.click();
    const box = await small.locator(`[id='${await button.getAttribute("aria-controls")}']`).boundingBox();
    check(`360 px: ${name} panel inside the screen`, box.x >= 0 && box.x + box.width <= 360, JSON.stringify(box));
    await small.keyboard.press("Escape");
  }
  await narrow.close();

  // administrator: no bell, no Create, three entries in one row
  const admin = await context(browser, { user: "admin" });
  const adminPage = await open(admin, "/dashboard", errors);
  const adminHead = adminPage.locator(":is(body, [data-platform-shell]) > header");
  check(
    "admin: three entries, no Create, no bell",
    (await adminHead.locator("nav li").count()) === 3 &&
      (await adminHead.getByRole("button", { name: "Erstellen" }).count()) === 0 &&
      (await adminHead.getByRole("button", { name: /^Hinweise/ }).count()) === 0,
  );
  check("admin: one row at 1440", near(await height(adminHead), HEADER_HEIGHT, 1.5), String(await height(adminHead)));
  await admin.close();

  // 1344 px, where the entries move into the header row (bug 2026-11-28: German entries clipped at 1280 px);
  // 1343 px: entries in their own row – member and administrator, German and English
  const headerRow = (p) =>
    p.evaluate(() => {
      const element = document.querySelector(":is(body, [data-platform-shell]) > header");
      const list = element.querySelector("nav ul");
      return { h: element.getBoundingClientRect().height, clipped: list.scrollWidth > list.clientWidth + 1, over: document.documentElement.scrollWidth > innerWidth };
    });
  for (const user of ["site_a", "admin"]) {
    const wide = await context(browser, { user, width: 1344, height: 800 });
    const widePage = await open(wide, "/dashboard", errors);
    let row = await headerRow(widePage);
    check(`1344 px ${user}: one row, all entries visible`, near(row.h, HEADER_HEIGHT, 1.5) && !row.clipped && !row.over, JSON.stringify(row));
    await widePage.setViewportSize({ width: 1343, height: 800 });
    await widePage.waitForTimeout(200);
    check(`1343 px ${user}: entries in their own row`, (await headerRow(widePage)).h > 100);
    await widePage.setViewportSize({ width: 1280, height: 800 });
    await widePage.waitForTimeout(200);
    row = await headerRow(widePage);
    check(`1280 px ${user}: entries in their own row or all visible`, row.h > 100 || !row.clipped, JSON.stringify(row));
    await wide.addCookies([{ name: "locale", value: "en", url: BASE }]);
    await widePage.setViewportSize({ width: 1344, height: 800 });
    await widePage.reload();
    await widePage.waitForLoadState("networkidle");
    row = await headerRow(widePage);
    check(`1344 px ${user}, English: one row, all entries visible`, near(row.h, HEADER_HEIGHT, 1.5) && !row.clipped && !row.over, JSON.stringify(row));
    await wide.close();
  }

  // log out from the account menu in an own session, so the stored login of the other checks stays valid
  const out = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await login(out, "site_a");
  const outPage = await open(out, "/dashboard");
  await outPage.locator(":is(body, [data-platform-shell]) > header").getByRole("button", { name: "Kontomenü" }).click();
  await outPage.getByRole("button", { name: "Abmelden" }).click();
  await outPage.waitForURL(`${BASE}/`, { timeout: 15_000 });
  const session = (await (await out.request.get(`${BASE}/api/auth/get-session`)).text()).trim();
  check("log out from the menu ends the session and returns to the start page", session === "null" || session === "");
  await out.close();

  check("header: no console or page errors", errors.length === 0, errors.join(" | ").slice(0, 600));
}

// ── Forms with a list of sections (Form:A): offer and request form ──────────────────────────────────────────────────────────────────────
/**
 * Checks one form page: numbered sections in a list (click, keyboard, focus, current marker), columns 3 / 6 / 3 from
 * 1280 px, the list as a row above fields 8 + side column 4 from 1024 px, one column at 360 px.
 * `form.closable` is the id of a section that the click test closes first; `form.side` the selector of the right column.
 */
async function formPage(browser, label, urlPath, form) {
  section(`${label} (${urlPath})`);
  const errors = [];
  const ctx = await context(browser);
  const page = await open(ctx, urlPath, errors);
  await page.waitForTimeout(800);
  const links = page.getByRole("navigation", { name: "Abschnitte" }).getByRole("link");
  const numbers = (await links.allInnerTexts()).map((text) => text.split("\n")[0].trim());
  check(`${form.count} numbered sections`, numbers.join() === Array.from({ length: form.count }, (_, i) => String(i + 1)).join(), numbers.join());
  const cols = await childWidths(page, "nav[aria-labelledby=form-sections]");
  check("1440: columns 3 / 6 / 3", cols.length === 3 && near(cols[0], cols[2], 1) && near(cols[1], 2 * cols[0] + 24, 2), cols.join());
  check("first section is marked as current", (await links.nth(0).getAttribute("aria-current")) === "step" && (await links.nth(form.jump).getAttribute("aria-current")) === null);
  // required sections first and open, the optional ones below and closed on a new form (user 2026-12-10)
  if (urlPath.endsWith("/new")) {
    const openState = await page.locator("form details").evaluateAll((sections) => sections.map((section) => section.open));
    const expected = openState.map((_, index) => index < form.required);
    check(`new form: the ${form.required} required sections open, the optional ones closed`, JSON.stringify(openState) === JSON.stringify(expected), JSON.stringify(openState));
  }
  if (form.extra) await form.extra(page);

  // click: opens a closed section, scrolls to it once it is open (bug 2026-11-28: scrolled before it had opened),
  // focus on its heading row, marker moves
  // sections that fold (<details>) are closed first; always open ones (<section>) put the focus on their heading
  const collapsible = form.collapsible !== false;
  const jumpTarget = page.locator(`#${form.closable}`);
  if (collapsible && (await jumpTarget.evaluate((element) => element.open))) {
    await jumpTarget.locator("> summary").click();
    await page.waitForTimeout(200);
  }
  const wasClosed = collapsible && !(await jumpTarget.evaluate((element) => element.open));
  await links.nth(form.jump).click();
  await page.waitForTimeout(900);
  const top = (await jumpTarget.boundingBox()).y;
  if (collapsible) check("click opens the section", wasClosed && (await jumpTarget.evaluate((element) => element.open)));
  const atEnd = await page.evaluate(() => scrollY + innerHeight >= document.documentElement.scrollHeight - 2);
  check("click scrolls the section to the top (or the page to its end)", (top >= -2 && top <= 30) || (atEnd && top < 900), `${top} end=${atEnd}`);
  check("focus is on the section's heading row", (await page.evaluate(() => `${document.activeElement.tagName}:${document.activeElement.parentElement.id}`)) === `${collapsible ? "SUMMARY" : "H2"}:${form.closable}`);
  check(`marker moved to section ${form.jump + 1}`, (await links.nth(form.jump).getAttribute("aria-current")) === "step" && (await links.nth(0).getAttribute("aria-current")) === null);

  // keyboard: Enter on a link; focus in a field marks its section
  const lastIndex = form.count - 1;
  await links.nth(lastIndex).focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(900);
  check(
    `Enter on a link goes to section ${form.count}`,
    (await page.evaluate(() => document.activeElement.parentElement.id)) === form.last && (await links.nth(lastIndex).getAttribute("aria-current")) === "step",
  );
  await page.locator(form.firstField).focus();
  await page.waitForTimeout(100);
  check("focus in a field marks its section", (await links.nth(0).getAttribute("aria-current")) === "step");
  check("the form was not marked as changed by navigating", (await page.getByText("Ungespeicherte").count()) === 0);

  // the longest values the side column has to hold (after the check above, it marks the form as changed)
  if (form.longest) await form.longest(page);

  // 1100 px: sections as a row above, fields 8 + side column 4; 360 px: one column, nothing wider than the screen
  for (const [width, expect] of [
    [1100, "row"],
    [360, "one"],
  ]) {
    await page.setViewportSize({ width, height: 800 });
    await page.waitForTimeout(300);
    const box = await page.evaluate(() => {
      const nav = document.querySelector("nav[aria-labelledby=form-sections]");
      const grid = nav.parentElement;
      const rect = (element) => element.getBoundingClientRect();
      return { nav: rect(nav).width, grid: rect(grid).width, form: rect(grid.children[1]).width, aside: rect(grid.children[2]).width, asideLeft: rect(grid.children[2]).left, formLeft: rect(grid.children[1]).left };
    });
    if (expect === "row") check("1100: sections full width, side column beside the fields", near(box.nav, box.grid, 1) && box.asideLeft > box.formLeft + 100, JSON.stringify(box));
    else check("360: one column", near(box.form, box.grid, 1) && near(box.aside, box.grid, 1) && near(box.asideLeft, box.formLeft, 1), JSON.stringify(box));
    check(`${width}: no sideways scrolling`, await noSidewaysScroll(page));
  }
  // bug 2026-11-28: figures of the live preview left the card at 360 px
  const outside = await sticksOut(page, form.side);
  check("360: nothing sticks out of the side column", outside.length === 0, outside.join(", "));
  check("no console or page errors", errors.length === 0, errors.join(" || ").slice(0, 600));
  await ctx.close();
}

/** First link on `listPath` whose href matches `pattern` (an own offer or request to edit). */
async function firstHref(browser, listPath, pattern) {
  const ctx = await context(browser);
  const page = await open(ctx, listPath);
  const hrefs = await page.locator("a[href]").evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  await ctx.close();
  const href = hrefs.find((candidate) => pattern.test(candidate));
  if (!href) throw new Error(`no link matching ${pattern} on ${listPath}`);
  return href;
}

/** Figures of the live preview: one column from 1024 px (only with a title, so on the edit page). */
async function previewFigures(page) {
  const columns = await page.evaluate(() => {
    const row = document.querySelector("aside[aria-labelledby=live-preview] dl > div");
    return row ? getComputedStyle(row.parentElement).gridTemplateColumns : "none";
  });
  check("preview figures in one column at 1440", columns !== "none" && !columns.trim().includes(" "), columns);
}

const OFFER_FORM = {
  count: 7,
  required: 4,
  jump: 4,
  closable: "section-specs",
  last: "section-extras",
  firstField: "#title",
  side: "aside[aria-labelledby=live-preview]",
  // "Wiederkehrende Menge · vierteljährlich" is the longest figure of the preview; a title makes the figures appear on the new form
  async longest(page) {
    if (!(await page.locator("#title").inputValue())) await page.locator("#title").fill("Polypropylen-Mahlgut aus Spritzgussangüssen");
    await page.locator("#section-quantity").evaluate((element) => (element.open = true));
    await page.locator("#frequency").selectOption("recurring");
    await page.locator("#recurrencePeriod").selectOption("quarterly");
    await page.waitForTimeout(200);
  },
};

const REQUEST_FORM = {
  count: 6,
  required: 2,
  jump: 3,
  closable: "section-timing",
  last: "section-commercial",
  firstField: "#title",
  side: "aside[aria-labelledby=matching-explainer]",
};

async function requestForm(browser) {
  await formPage(browser, "Request form, edit", (await firstHref(browser, "/my-requests", /^\/my-requests\/\d+\/edit$/)), REQUEST_FORM);
  await formPage(browser, "Request form, new", "/my-requests/new", REQUEST_FORM);
}

async function offerForm(browser) {
  await formPage(browser, "Offer form, edit", await firstHref(browser, "/my-offers", /^\/my-offers\/\d+\/edit$/), { ...OFFER_FORM, extra: previewFigures });
  await formPage(browser, "Offer form, new", "/my-offers/new", OFFER_FORM);
}

async function listingTemplates(browser) {
  section("Previous listings as templates");
  const errors = [];
  const ctx = await context(browser);
  const page = await open(ctx, "/my-offers/new", errors);
  for (const [kind, plural, heading] of [["offer", "offers", "offer-templates"], ["request", "requests", "request-templates"]]) {
    if (kind === "request") await page.goto(`${BASE}/my-requests/new`);
    const link = page.locator(`section:has(#${heading}) a`).first();
    const href = await link.getAttribute("href");
    const id = new URL(href, BASE).searchParams.get("template");
    const stored = await (await ctx.request.get(`${BASE}/api/my/${plural}/${id}`)).json();
    await Promise.all([page.waitForURL(/template=/), link.click()]);
    check(`${kind}: selecting an own listing fills the new title`, await page.locator("#title").inputValue() === stored.input.title);
    check(`${kind}: selecting a template retains the quantity`, await page.locator("#quantity").inputValue() === String(stored.input.quantity ?? ""));
    await page.goto(`${BASE}/my-${plural}`);
    check(`${kind}: editable listings have an edit button`, await page.locator(`a[href^="/my-${plural}/"][href$="/edit"]`).count() > 0);
  }
  check("template pages have no console or page errors", errors.length === 0, errors.join(" || ").slice(0, 600));
  await ctx.close();
}

async function interestWorkflow(browser) {
  section("Interest from a listing to notifications");
  const errors = [];
  const buyer = await context(browser, { user: "site_a" });
  const supplier = await context(browser, { user: "site_d" });
  const offers = await (await supplier.request.get(`${BASE}/api/my/offers`)).json();
  const offer = offers.offers.find((item) => item.status === "active");
  const page = await open(buyer, `/offers/${offer.id}`, errors);
  await page.getByRole("button", { name: "Interesse bekunden" }).click();
  const dialog = page.locator("dialog[open]");
  await dialog.locator('input[name="quantity"]').fill("10");
  const catalogue = await (await buyer.request.get(`${BASE}/api/catalogue`)).json();
  const expectedUnit = catalogue.units.find((unit) => unit.key === offer.unitKey);
  const unitField = dialog.getByLabel("Einheit");
  await unitField.waitFor();
  await page.waitForFunction(([id, value]) => document.getElementById(id)?.value === value, [await unitField.getAttribute("id"), expectedUnit.nameDe]);
  check("interest uses the offer's unit and cannot change it", await unitField.inputValue() === expectedUnit.nameDe && await unitField.getAttribute("readonly") !== null);
  await dialog.getByRole("button", { name: "Interesse senden" }).click();
  await dialog.getByRole("status").waitFor();
  check("an offer interest is sent from its detail page", (await dialog.innerText()).includes("Interesse gesendet"));
  const received = await open(supplier, "/notifications", errors);
  const item = received.locator('[data-testid="interest-notifications"] li').filter({ hasText: offer.title }).first();
  check("the supplier sees the quantity in notifications", (await item.innerText()).includes("10"));
  await item.getByRole("button", { name: "Annehmen" }).click();
  await item.getByText("Angenommen").waitFor();
  const sent = await open(buyer, "/notifications", errors);
  check("the requester sees the acceptance", (await sent.locator('[data-testid="interest-notifications"]').innerText()).includes("Angenommen"));
  check("interest workflow has no console or page errors", errors.length === 0, errors.join(" || ").slice(0, 600));
  await buyer.close();
  await supplier.close();
}

// ── Request list (like the offer list "Liste:B") ───────────────────────────────────────────────────────────────────
/** Grid columns of every result row's content (beside the form photo) and the left edge of its facts. */
const rows = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("section[aria-labelledby=results] li > article")].map((article) => ({
      columns: getComputedStyle(article.querySelector(":scope > div")).gridTemplateColumns.split(" ").length,
      facts: Math.round(article.querySelector("dl").getBoundingClientRect().left),
    })),
  );

async function requestList(browser) {
  section("Request list: filter bar, grid of cards");
  const errors = [];
  // the administrator sees the requests of all sites (a site sees only the others' requests around it)
  const ctx = await context(browser, { user: "admin" });
  const page = await open(ctx, "/requests", errors);
  // since 2026-12-16 the filters stand next to a map like on the offer list
  const columns = await page.evaluate(() => {
    const box = (selector) => document.querySelector(selector).getBoundingClientRect();
    const [form, map] = [box("main form[method=get]"), box("main .maplibregl-map")];
    return { side: form.right < map.left, top: Math.round(Math.abs(form.top - map.top)) };
  });
  check("1440: filters on the left, map on the right", columns.side && columns.top < 60, JSON.stringify(columns));
  let list = await rows(page);
  check("several requests listed", list.length >= 2, String(list.length));
  // PR #5 (2026-12-11): the request list is a grid of cards like the offers, four across at 1440
  const facts = list.map((row) => row.facts);
  check("1440: four cards across, the facts aligned per column", list.length >= 4 && new Set(facts).size === 4 && facts.every((left, index) => left === facts[index % 4]), facts.join());
  // soft navigation via Link ("widen") must sync the uncontrolled filter controls with the URL
  await page.locator('a[href*="scope=radius"]').first().click();
  await page.waitForURL(/scope=radius/, { timeout: 10_000 });
  await page.waitForTimeout(200);
  check("soft navigation syncs filter radio with URL scope", await page.locator("#scope-radius").isChecked());
  await page.setViewportSize({ width: 360, height: 800 });
  await page.waitForTimeout(300);
  list = await rows(page);
  check("360: results as cards in one column", list.every((row) => row.columns === 1), JSON.stringify(list));
  check("360: no sideways scrolling", await noSidewaysScroll(page));
  const outside = await sticksOut(page, "section[aria-labelledby=results] li:first-child > article");
  check("360: nothing sticks out of a result card", outside.length === 0, outside.join(", "));
  // the row layout belongs to the list only: My requests keeps the cards
  const member = await context(browser);
  const mine = await open(member, "/my-requests", errors);
  const own = await mine.locator("main article > div").evaluateAll((bodies) => bodies.map((body) => getComputedStyle(body).gridTemplateColumns.split(" ").length));
  check("My requests: still cards in one column", own.length > 0 && own.every((columns) => columns === 1), own.join());
  check("no console or page errors", errors.length === 0, errors.join(" || ").slice(0, 600));
  await member.close();
  await ctx.close();
}

// ── Detail pages on the 12-column grid ("Detail:A") ────────────────────────────────────────────────────────────────
/** Box of the section with `id` (its card), or null. */
const sectionBox = (page, id) => page.evaluate((sectionId) => {
  const element = document.getElementById(sectionId)?.closest("section") ?? document.getElementById(sectionId);
  if (!element) return null;
  const rect = element.getBoundingClientRect();
  return { left: Math.round(rect.left), top: Math.round(rect.top + scrollY), width: Math.round(rect.width) };
}, id);

/**
 * One detail page: at 1440 the `left` sections in 8 columns, the `right` ones in 4 columns beside them; at 360 one
 * column in `order` (ids from top to bottom), nothing wider than the screen, no text outside the `card` (selector).
 */
async function detailPage(browser, label, urlPath, { user = "site_a", left, right, order, card = "section:has(#key-facts)" }) {
  section(`${label} (${urlPath})`);
  const errors = [];
  const ctx = await context(browser, { user });
  const page = await open(ctx, urlPath, errors);
  const leftBox = await sectionBox(page, left);
  const rightBoxes = await Promise.all(right.map((id) => sectionBox(page, id)));
  check(`1440: ${right.join(", ")} present`, rightBoxes.every(Boolean), right.filter((_, i) => !rightBoxes[i]).join());
  check("1440: sections in 8 columns, side column in 4 beside them", Boolean(leftBox) && rightBoxes.every((box) => box && box.left > leftBox.left + leftBox.width && near(leftBox.width, 2 * box.width + 24, 3)), JSON.stringify({ leftBox, rightBoxes }));
  await page.setViewportSize({ width: 360, height: 800 });
  await page.waitForTimeout(300);
  const tops = await Promise.all(order.map((id) => sectionBox(page, id)));
  const sorted = tops.every((box, i) => box && (i === 0 || box.top > tops[i - 1].top));
  check(`360: one column in the order ${order.join(" → ")}`, sorted, tops.map((box, i) => `${order[i]}:${box?.top}`).join(" "));
  check("360: no sideways scrolling", await noSidewaysScroll(page));
  const outside = await sticksOut(page, card);
  check(`360: nothing sticks out of ${card}`, outside.length === 0, outside.join(", "));
  check("no console or page errors", errors.length === 0, errors.join(" || ").slice(0, 600));
  await ctx.close();
}

async function requestDetail(browser) {
  const others = await firstHref(browser, "/requests?scope=radius&radiusKm=200", /^\/requests\/\d+$/);
  await detailPage(browser, "Request of another site", others, { left: "material", right: ["key-facts", "respond", "requester"], order: ["key-facts", "material", "commercial", "respond", "requester"] });
  const own = await firstHref(browser, "/my-requests", /^\/requests\/\d+$/);
  await detailPage(browser, "Own request", own, { left: "material", right: ["key-facts", "manage", "requester"], order: ["key-facts", "material", "commercial", "manage", "requester"] });
}

async function matchDetail(browser) {
  const match = await firstHref(browser, "/matches", /^\/matches\/\d+\/\d+$/);
  await detailPage(browser, "Match", match, { left: "result", right: ["missing"], order: ["result", "requirements", "preferences", "missing"], card: "section:has(#result)" });
}

// ── Matches list ("Treffer:C") ─────────────────────────────────────────────────────────────────────────────────────
/** Per group of both directions: widths of the own-listing box and the candidates column, left edges. */
const matchGroups = (page, id) =>
  page.evaluate((sectionId) =>
      [...document.getElementById(sectionId).closest("section").querySelectorAll(":scope > div.grid > div")].map((group) => {
        const [own, candidates] = [...group.children].map((child) => child.getBoundingClientRect());
        return { own: Math.round(own.width), candidates: Math.round(candidates.width), ownLeft: Math.round(own.left), candidatesLeft: Math.round(candidates.left) };
      }),
    id,
  );

async function matchList(browser) {
  section("Matches list: own listing left, candidates right");
  const errors = [];
  const ctx = await context(browser);
  const page = await open(ctx, "/matches", errors);
  let groups = await matchGroups(page, "for-requests");
  check("offer matches are shown first", groups.length > 0 && await page.locator("#recommended-offers").count() === 1 && await page.locator("#for-offers").count() === 0, String(groups.length));
  check("1440: own listing in 4 columns, its candidates in 8 beside it", groups.every((g) => g.candidatesLeft > g.ownLeft + g.own && near(g.candidates, 2 * g.own + 24, 3)), JSON.stringify(groups));
  const split = await page.evaluate(() =>
    [...document.querySelectorAll('section[aria-labelledby="for-requests"] li > article')].map((article) => {
      const dl = article.querySelector("dl").getBoundingClientRect();
      const ul = article.querySelector("ul").getBoundingClientRect();
      return { details: Math.round(ul.left), facts: Math.round(dl.right), top: Math.round(ul.top - article.querySelector("dl").closest("article").getBoundingClientRect().top) };
    }),
  );
  check("1440: candidate cards show their details right of the facts", split.length > 0 && split.every((card) => card.details >= card.facts), JSON.stringify(split));
  await page.setViewportSize({ width: 360, height: 800 });
  await page.waitForTimeout(300);
  groups = await matchGroups(page, "for-requests");
  check("360: box above its candidates in one column", groups.every((g) => near(g.ownLeft, g.candidatesLeft, 1) && near(g.own, g.candidates, 1)), JSON.stringify(groups));
  check("360: no sideways scrolling", await noSidewaysScroll(page));
  const outside = await sticksOut(page, "main li:first-child > article");
  check("360: nothing sticks out of a candidate card", outside.length === 0, outside.join(", "));
  await page.locator('nav a[href="/matches?view=requests"]').click();
  await page.locator("#for-offers").waitFor();
  groups = await matchGroups(page, "for-offers");
  check("360: switch shows request matches and recommendations", groups.length > 0 && await page.locator("#recommended-requests").count() === 1 && await page.locator("#for-requests").count() === 0 && await noSidewaysScroll(page), String(groups.length));
  check("no console or page errors", errors.length === 0, errors.join(" || ").slice(0, 600));
  await ctx.close();
}

// ── Registration ("Reg:A") ─────────────────────────────────────────────────────────────────────────────────────────
/** Steps timeline left (4 columns), form card right (8) at 1440; one column at 360 in `order`; current step marked. */
async function registrationPage(page, label, current, order) {
  const steps = page.getByRole("list", { name: "Schritte der Registrierung" });
  const items = steps.locator("li");
  check(`${label}: three steps, step ${current} is current`, (await items.count()) === 3 && (await items.nth(current - 1).getAttribute("aria-current")) === "step");
  const box = (selector) => page.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { left: Math.round(r.left), width: Math.round(r.width), top: Math.round(r.top + scrollY) }; }, selector);
  const stepsBox = await box("main ol[aria-label]");
  const formBox = await box("main section:has(form)");
  check(`${label} 1440: steps in 4 columns, form in 8 beside them`, formBox.left > stepsBox.left + stepsBox.width && near(formBox.width, 2 * stepsBox.width + 24, 3), JSON.stringify({ stepsBox, formBox }));
  await page.setViewportSize({ width: 360, height: 800 });
  await page.waitForTimeout(300);
  const tops = await Promise.all(order.map((selector) => box(selector)));
  check(`${label} 360: one column, steps first, then the form`, tops.every((t, i) => i === 0 || t.top > tops[i - 1].top), tops.map((t) => t.top).join(" < "));
  check(`${label} 360: no sideways scrolling`, await noSidewaysScroll(page));
}

async function registration(browser) {
  section("Registration: steps timeline left, form right");
  const errors = [];
  const guest = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const first = await open(guest, "/register", errors);
  await registrationPage(first, "/register", 1, ["main ol[aria-label]", "main section:has(form)", "main section:has(ul)"]);
  // step 2 needs an account without a site: a new one per run (the database is a test database)
  const name = `ui_reg_${Date.now().toString(36)}`;
  if (logins > 0 && logins % 3 === 0) await sleep(11_000);
  logins += 1;
  const signUp = await guest.request.post(`${BASE}/api/auth/sign-up/email`, {
    data: { companyName: "Prüflauf Recycling GmbH (fiktiv)", vatId: "DE123456789", materialInterest: "plastics", username: name, name, email: `${name}@example.invalid`, password: PASSWORDS.site_a },
    headers: { origin: BASE },
  });
  check("a new account can sign up", signUp.status() === 200, `HTTP ${signUp.status()}`);
  const second = await open(guest, "/register/site", errors);
  await second.setViewportSize({ width: 1440, height: 900 });
  await registrationPage(second, "/register/site", 2, ["main ol[aria-label]", "main div:has(> dl)", "main section:has(form)"]);
  check("no console or page errors", errors.length === 0, errors.join(" || ").slice(0, 600));
  await guest.close();
}

// ── Pictures open larger (user 2026-12-10: "click on the picture → preview window") ─────────────────────────────────
async function photoViewer(browser) {
  section("Pictures open larger in a dialog (/offers, /requests)");
  const errors = [];
  const ctx = await context(browser);
  for (const urlPath of ["/offers", "/requests"]) {
    const page = await open(ctx, urlPath, errors);
    const button = page.getByRole("button", { name: /^Bild vergrößern: / }).first();
    await button.click();
    const dialog = page.locator("dialog[open]");
    await page.waitForFunction(() => [...document.querySelectorAll("dialog[open] img")].every((img) => img.complete && img.naturalWidth > 0), null, { timeout: 5000 }).catch(() => {});
    const loaded = await dialog.locator("img").evaluateAll((images) => images.map((image) => image.naturalWidth > 0));
    check(`${urlPath}: a click on a thumbnail opens its picture in a dialog`, (await dialog.count()) === 1 && loaded.length > 0 && loaded.every(Boolean), JSON.stringify(loaded));
    const shown = await dialog.locator("img").first().boundingBox();
    check(`${urlPath}: the picture in the dialog is much larger than the 120 px thumbnail`, shown !== null && shown.width > 400, JSON.stringify(shown));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    check(`${urlPath}: Escape closes it, the focus is back on the thumbnail`, (await page.locator("dialog[open]").count()) === 0 && (await button.evaluate((element) => element === document.activeElement)));
    await page.close();
  }
  check("no console or page errors", errors.length === 0, errors.join(" || ").slice(0, 600));
  await ctx.close();
}

// ── Account settings on a phone, start page in the dark (layout check 2026-12-15) ─────────────────────────────────────
async function accountPage(browser) {
  section("Account: own data and closing the account at 360 px · start page in the dark");
  const errors = [];
  const ctx = await context(browser, { width: 360, height: 800 });
  const page = await open(ctx, "/account", errors);
  const beyond = await page.evaluate(() =>
    [...document.querySelectorAll("main input[type=password]")].map((input) => {
      const card = input.closest("section");
      return Math.round(input.parentElement.getBoundingClientRect().right - (card.getBoundingClientRect().right - parseFloat(getComputedStyle(card).paddingRight)));
    }),
  );
  check("password fields end inside their card", beyond.length === 3 && beyond.every((pixels) => pixels <= 1), beyond.join());
  check("no sideways scrolling", await noSidewaysScroll(page));
  const download = await page.getByRole("link", { name: "Meine Daten herunterladen" }).getAttribute("href");
  check("the download link answers with a file", (await ctx.request.get(BASE + download)).headers()["content-disposition"]?.includes("attachment"));
  check("no console or page errors", errors.length === 0, errors.join(" || ").slice(0, 600));
  // the refusal below is an expected HTTP 403, which the browser logs as an error
  await page.locator("#closePassword").fill("Falsch-Passwort-1");
  await page.locator("#confirmClose").check();
  await page.getByRole("button", { name: "Konto endgültig schließen" }).click();
  const refusal = page.getByText("Das Passwort stimmt nicht", { exact: false });
  await refusal.waitFor({ timeout: 5000 }).catch(() => {});
  check("a wrong password is explained in the form, the account stays", (await refusal.count()) === 1 && new URL(page.url()).pathname === "/account");
  await ctx.close();

  const guest = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
  const home = await open(guest, "/");
  const colours = await home.evaluate(() => {
    const link = [...document.querySelectorAll("main a")].find((item) => item.textContent.includes("Regionalkarte öffnen"));
    return [getComputedStyle(link).color, getComputedStyle(document.querySelector("main h2")).color];
  });
  check("the link to the regional map is as light as the headings", colours[0] === colours[1], colours.join(" · "));
  await guest.close();
}

// ── A whole deal by mouse and keyboard, both sites in their own browser session (review 2026-12-15) ──────────────────
// e2e-level2 and e2e-functions check the rules through the API; this one proves that the pages lead through them.
async function trade(browser) {
  section("Deal between two sites: proposal → counterproposal → contract → exchange → payment → receipt → refund");
  const errors = [];
  const buyer = await context(browser); // site_a requests and pays
  const seller = await context(browser, { user: "site_d" });
  const { offers } = await (await seller.request.get(`${BASE}/api/my/offers`)).json();
  const offer = offers.find((item) => item.status === "active");
  const a = await open(buyer, `/negotiations/new?offer=${offer.id}`, errors);
  const d = await open(seller, "/negotiations", errors);
  for (const page of [a, d]) page.on("dialog", (dialog) => dialog.accept());

  const go = async (page, urlPath) => {
    await page.goto(BASE + urlPath);
    await page.waitForLoadState("networkidle");
  };
  const press = (page, name) => page.getByRole("button", { name, exact: true }).click();
  const appears = (page, text) => page.locator("main").getByText(text, { exact: false }).first().waitFor({ timeout: 10_000 }).then(() => true, () => false);

  const form = a.locator("main form").filter({ has: a.locator("[name=validityDays]") });
  await form.locator("[name=quantity]").fill("abc");
  await press(a, "Vorschlag senden");
  check("a wrong quantity is marked at its field, nothing is sent", (await form.locator("[name=quantity][aria-invalid=true]").waitFor({ timeout: 5000 }).then(() => true, () => false)) && a.url().includes("/negotiations/new"));
  errors.length = 0; // the browser logs the refusal above as an error; from here on none is expected
  await form.locator("[name=quantity]").fill("1,5");
  await form.locator("[name=unitKey]").selectOption("t");
  await form.locator("[name=paymentDirection]").selectOption("requester_pays");
  await form.locator("[name=priceAmount]").fill("119,90");
  await form.locator("[name=priceUnitKey]").selectOption("t");
  await form.locator("[name=namedPlace]").fill("Werk D, Moers");
  await press(a, "Vorschlag senden");
  await a.waitForURL(/\/negotiations\/\d+$/, { timeout: 10_000 });
  const deal = new URL(a.url()).pathname;
  check("the proposal opens the negotiation with the German decimals kept", (await appears(a, "1,5")) && (await appears(a, "119,90")), deal);
  check("the author of a proposal cannot accept it", (await a.getByRole("button", { name: "Vorschlag annehmen" }).count()) === 0);

  await go(d, deal);
  await d.locator("summary", { hasText: "Gegenvorschlag" }).click();
  await d.locator("[name=priceAmount]").fill("130");
  await press(d, "Gegenvorschlag senden");
  check("the other site answers with a counterproposal", await appears(d, "130"));
  await go(a, deal);
  await press(a, "Vorschlag annehmen");
  const create = a.getByRole("button", { name: "Vertrag aus den vereinbarten Bedingungen anlegen" });
  check("after accepting, the page offers the contract", await create.waitFor({ timeout: 10_000 }).then(() => true, () => false));

  await create.click();
  await a.waitForURL(/\/contracts\/\d+$/, { timeout: 10_000 });
  const contract = new URL(a.url()).pathname;
  for (const page of [a, d]) {
    await go(page, contract);
    const sign = page.getByRole("button", { name: "Vertrag unterschreiben" });
    const locked = await sign.isDisabled();
    await page.getByRole("checkbox").check();
    // the label changes while the request runs → wait for the answer, not for the button, before leaving the page
    const [answer] = await Promise.all([page.waitForResponse((response) => response.url().endsWith("/sign")), sign.click()]);
    const gone = await page.getByRole("checkbox").waitFor({ state: "detached", timeout: 10_000 }).then(() => true, () => false);
    check(`${page === a ? "requester" : "offerer"}: signing needs the confirmation and is done once`, locked && answer.ok() && gone);
  }

  await go(d, deal);
  const today = await d.locator("[name=plannedDate]").getAttribute("min");
  await d.locator("[name=plannedDate]").fill(today);
  await press(d, "Austausch planen");
  await d.waitForURL(/\/exchanges\/\d+$/, { timeout: 10_000 });
  const exchange = new URL(d.url()).pathname;
  check("the delivering site cannot record the receipt", (await d.getByRole("button", { name: "Eingang erfassen und abschließen" }).count()) === 0);

  await go(a, exchange);
  await press(a, "Simulierte Zahlung starten");
  await press(a, "Freigeben (simuliert)");
  check("the released amount is reserved until the delivery", await appears(a, "Der Betrag ist reserviert"));
  check("no site can collect it before the delivery", (await a.getByRole("button", { name: "Einziehen (simuliert)" }).count()) === 0);

  await a.locator("[name=receivedQuantity]").fill("1,45");
  await a.locator("[name=qualityResult]").selectOption("accepted");
  await press(a, "Eingang erfassen und abschließen");
  check("the receipt completes the exchange", (await appears(a, "Der Austausch ist abgeschlossen")) && (await appears(a, "1,45")));
  await go(d, exchange);
  await press(d, "Einziehen (simuliert)");
  check("after the delivery the amount is collected", await appears(d, "Der Betrag wurde eingezogen"));
  await d.locator("summary", { hasText: "Erstatten" }).click();
  await d.locator("[name=reason]").last().fill("Minderlieferung, Test");
  await press(d, "Erstatten");
  check("the receiving site of the money can refund it", await appears(d, "Der eingezogene Betrag wurde zurückgezahlt"));

  for (const [label, urlPath] of [["negotiation", deal], ["contract", contract], ["exchange", exchange]]) {
    await a.setViewportSize({ width: 360, height: 800 });
    await go(a, urlPath);
    check(`${label} of a finished deal: no sideways scrolling at 360 px`, await noSidewaysScroll(a));
  }
  check("no console or page errors", errors.length === 0, errors.join(" || ").slice(0, 600));
  await buyer.close();
  await seller.close();
}

// ── Maps of the offer and request list (found on the live prototype 2026-12-16) ──────────────────────────────────────
async function listMaps(browser) {
  section("Maps next to the lists: sites for a login without a park, popups inside the frame");
  const errors = [];
  for (const [user, urlPath, width] of [["hsrw", "/offers", 1440], ["hsrw", "/requests", 1440], ["site_b", "/offers?scope=radius&radiusKm=50", 360], ["site_b", "/requests?scope=radius&radiusKm=50", 768]]) {
    const ctx = await context(browser, { user, width });
    const page = await open(ctx, urlPath, errors);
    const marker = page.locator("button.maplibregl-marker").first();
    const shown = await marker.waitFor({ timeout: 20_000 }).then(() => true, () => false);
    check(`${user} ${urlPath} ${width}: the map shows sites`, shown);
    if (shown) {
      await page.waitForTimeout(1000); // entrance of the markers
      await marker.click();
      await page.waitForTimeout(1200); // the map moves the popup into the frame
      await page.locator(".maplibregl-map").evaluate((map) => map.scrollIntoView({ block: "center" }));
      const popup = await page.evaluate(() => {
        const box = document.querySelector(".maplibregl-popup-content").getBoundingClientRect();
        const frame = document.querySelector(".maplibregl-map").getBoundingClientRect();
        const close = document.querySelector(".maplibregl-popup-close-button").getBoundingClientRect();
        const hit = document.elementFromPoint(close.x + close.width / 2, close.y + close.height / 2);
        return { inside: box.top >= frame.top && box.bottom <= document.querySelector(".maplibregl-ctrl-attrib").getBoundingClientRect().top && box.left >= frame.left && box.right <= frame.right, close: Boolean(hit?.closest(".maplibregl-popup-close-button")), links: document.querySelectorAll(".maplibregl-popup a").length };
      });
      check(`${user} ${urlPath} ${width}: popup inside the map, can be closed, leads to the site`, popup.inside && popup.close && popup.links === 2, JSON.stringify(popup));
    }
    await ctx.close();
  }
  check("no console or page errors", errors.length === 0, errors.join(" || ").slice(0, 600));
}

// ── PR #9: menus that react to the mouse, start page, cards (review findings 2026-12-16) ─────────────────────────────
async function mouseAndCards(browser) {
  section("Mouse menus, bell, hover previews, zoom, start page (PR #9)");
  const errors = [];
  const ctx = await context(browser);
  const page = await open(ctx, "/offers?scope=radius&radiusKm=200", errors);
  const drawer = page.locator("#platform-navigation-drawer");
  const drawerOpen = () => drawer.evaluate((element) => !element.inert);

  // left edge: resting opens the drawer without taking the focus, leaving the window does not open it
  await page.locator("#search, main input[type=search], main input[type=text]").first().focus();
  await page.mouse.move(200, 500);
  await page.mouse.move(4, 500);
  await page.evaluate(() => document.documentElement.dispatchEvent(new PointerEvent("pointerleave", { pointerType: "mouse" })));
  await page.waitForTimeout(1400);
  check("mouse leaves the window at the left edge: the drawer stays closed", !(await drawerOpen()));
  await page.mouse.move(6, 500);
  await page.waitForTimeout(1400);
  check("mouse rests at the left edge: the drawer opens, the focus stays in the field", (await drawerOpen()) && (await page.evaluate(() => document.activeElement.tagName)) === "INPUT");
  await page.waitForTimeout(900);
  await page.mouse.move(900, 500);
  await page.waitForTimeout(300);
  // one drawer width (240 px) is the way out; a second, unanimated offset on top had made it vanish at once
  const closing = await drawer.evaluate((element) => ({ right: element.getBoundingClientRect().right, inert: element.inert }));
  check("leaving the drawer slides it out instead of cutting it off", closing.inert && closing.right > -240, JSON.stringify(closing));

  // header menus: hover opens, a click that closes wins over the hover
  const create = page.locator("header").getByRole("button", { name: "Erstellen" });
  await create.hover();
  await page.waitForTimeout(1300);
  check("resting on Create opens it", (await create.getAttribute("aria-expanded")) === "true");
  await create.click();
  await page.waitForTimeout(1300);
  check("a click closes it and it stays closed", (await create.getAttribute("aria-expanded")) === "false");

  // bell: a menu like the others, never "no notifications" after a failed request
  const bell = page.locator("header").getByRole("button", { name: /^Hinweise/ });
  await bell.click();
  const menu = page.getByTestId("bell-menu");
  check("the bell opens a menu with a link to all notices", await menu.locator("a[href='/notifications']").isVisible());
  await page.keyboard.press("Escape");
  check("Escape closes the bell menu and returns to the bell", !(await menu.isVisible()) && (await page.evaluate(() => document.activeElement.getAttribute("aria-label"))).startsWith("Hinweise"));
  await page.route("**/api/my/notifications", (route) => route.fulfill({ status: 503, json: {} }));
  await bell.click();
  await page.waitForTimeout(400);
  check("bell: a failed request is named as one", (await menu.innerText()).includes("konnten nicht geladen werden"), await menu.innerText());
  await page.unroute("**/api/my/notifications");
  errors.splice(0, errors.length, ...errors.filter((text) => !text.includes("503")));
  await page.keyboard.press("Escape");

  // hover previews stay inside the window at every number of columns
  for (const width of [768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.mouse.move(width / 2, 5);
    await page.waitForTimeout(300);
    const boxes = await page.locator("[data-offer-preview]").evaluateAll((all) => all.map((element) => element.getBoundingClientRect()).map((box) => [Math.round(box.left), Math.round(box.right)]));
    check(`${width}: every hover preview inside the window`, boxes.length > 3 && boxes.every(([left, right]) => left >= 0 && right <= width), JSON.stringify(boxes));
  }

  // zoom in the picture dialog: wheel without console error, the picture stays in its frame, the link is no second stop
  await page.setViewportSize({ width: 1440, height: 900 });
  const card = page.locator("section[aria-labelledby=results] li > article").first();
  await card.getByRole("button", { name: /^Bild vergrößern/ }).click();
  const picture = page.locator("dialog[open] [data-photo-frame]").first();
  await picture.hover();
  for (let i = 0; i < 4; i += 1) await page.mouse.wheel(0, -100);
  await page.waitForTimeout(200);
  check("the wheel zooms the picture", (await page.locator("dialog[open]").innerText()).includes("160%"), (await page.locator("dialog[open]").innerText()).slice(0, 80));
  const frame = await picture.boundingBox();
  await page.mouse.down();
  await page.mouse.move(frame.x + frame.width + 900, frame.y + frame.height / 2, { steps: 4 });
  await page.mouse.up();
  const covers = await picture.evaluate((element) => {
    const [outer, inner] = [element.getBoundingClientRect(), element.querySelector("img").getBoundingClientRect()];
    return inner.left <= outer.left + 1 && inner.right >= outer.right - 1;
  });
  check("dragging cannot pull the picture out of its frame", covers);
  await page.keyboard.press("Escape");
  await ctx.close();

  // companies: the zoom button does not cover the "example picture" label
  const other = await context(browser);
  const companies = await open(other, "/companies", errors);
  const overlap = await companies.locator("main li", { has: companies.locator("button[aria-haspopup=dialog]") }).first().evaluate((item) => {
    const [button, label] = [item.querySelector("button[aria-haspopup=dialog]").getBoundingClientRect(), item.querySelector(".absolute.bottom-2").getBoundingClientRect()];
    return button.bottom > label.top && button.top < label.bottom && button.right > label.left;
  });
  check("companies: zoom button beside the picture label", !overlap);

  // my requests: the tabs show one group each
  const mine = await open(other, "/my-requests?tab=drafts", errors);
  check("my requests: the drafts tab is the current one", (await mine.locator("nav a[aria-current=page]", { hasText: "Entwürfe" }).count()) === 1);
  await other.close();

  // start page: valid number list, explanation as a named dialog
  const home = await open(await context(browser), "/", errors);
  check("start page: the overview map is visible", await home.locator("#platform-numbers .maplibregl-map").isVisible());
  check("start page: the number tiles are a valid list", await home.locator("#platform-numbers dl").evaluate((list) => [...list.children].every((child) => child.tagName === "DIV") && list.querySelectorAll("a[href='/companies']").length === 1));
  await home.locator("#platform-numbers button[aria-haspopup=dialog]").click();
  check("start page: the explanation opens with its title as name", await home.getByRole("dialog", { name: "Geprüfte Unternehmen und direkte Kontakte" }).isVisible());
  await home.context().close();
  check("no console or page errors", errors.length === 0, errors.join(" || ").slice(0, 600));
}

const GROUPS = { header, "mouse-cards": mouseAndCards, account: accountPage, trade, "list-maps": listMaps, photos: photoViewer, "offer-form": offerForm, "request-list": requestList, "request-detail": requestDetail, "request-form": requestForm, "match-detail": matchDetail, "match-list": matchList, "listing-templates": listingTemplates, "interest-workflow": interestWorkflow, registration };

const browser = await chromium.launch(process.env.E2E_BROWSER_PATH ? { executablePath: process.env.E2E_BROWSER_PATH, headless: true } : { channel: "chrome", headless: true });
try {
  for (const [name, run] of Object.entries(GROUPS)) if (ONLY.length === 0 || ONLY.includes(name)) await run(browser);
} catch (error) {
  failures.push(`aborted: ${error.message}`);
  console.log(`FAIL aborted – ${error.stack}`);
} finally {
  await browser.close();
  rmSync(stateDir, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length > 0) {
  console.log(failures.map((failure) => `  - ${failure}`).join("\n"));
  process.exit(1);
}
