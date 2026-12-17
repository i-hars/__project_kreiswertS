// Drives the built static demo (demo/out, served by demo/serve.mjs) in the installed Chrome: start, demo logins, pages,
// writes, switching accounts, administrator, restart of the service worker, reset, deep link without a worker.
// Usage: npm run demo:serve &  npm run demo:test   (exit code 1 when a step fails)
import { chromium } from "playwright-core";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { BASE, PORT, SITE_PASSWORD } from "./config.mjs";

const ORIGIN = process.env.DEMO_ORIGIN ?? `http://127.0.0.1:${PORT}`;   // DEMO_ORIGIN=https://lu4k87.github.io → live check
const SHOTS = "demo/shots";
// DEMO_CHROME = path of a Chrome binary (e.g. headless shell, no Dock icon on macOS); default: the installed Chrome
const CHROME = process.env.DEMO_CHROME ? { executablePath: process.env.DEMO_CHROME } : { channel: "chrome" };
mkdirSync(SHOTS, { recursive: true });
const profile = mkdtempSync(path.join(tmpdir(), "kreiswerts-demo-"));
// Service workers need a persistent profile ("Failed to access storage" in Playwright's default context).
// Dark system theme on purpose: the notice must open light anyway.
const browser = await chromium.launchPersistentContext(profile, { ...CHROME, headless: true, viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
let failed = 0;
try {
  const page = await browser.newPage();
  const problems = [], expected = new Set();
  page.on("console", (message) => { if (message.type() === "error" && !/Failed to load resource/.test(message.text())) problems.push(`console: ${message.text().slice(0, 300)}`); });
  page.on("pageerror", (error) => problems.push(`pageerror: ${String(error).slice(0, 300)}`));
  page.on("response", (response) => { const line = `HTTP ${response.status()} ${response.url().replace(ORIGIN, "")}`; if (response.status() >= 400 && !expected.has(line)) problems.push(line); });

  const step = async (name, run) => {
    const started = Date.now();
    try { const info = await run(); console.log(`✅ ${name} · ${Date.now() - started} ms${info ? ` · ${info}` : ""}`); }
    catch (error) { failed++; console.log(`❌ ${name} · ${String(error).split("\n")[0].slice(0, 400)}`); await page.screenshot({ path: `${SHOTS}/fail-${name.replace(/\W+/g, "-").slice(0, 60)}.png` }).catch(() => {}); }
  };
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const settle = () => page.waitForLoadState("networkidle");
  /** Full page load; the notice opens only on the first one of a tab (and after a reset), then it is closed (Escape). */
  const open = async (route) => {
    const response = await page.goto(`${ORIGIN}${BASE}${route}`);
    await settle();
    if (await page.locator("dialog[open]").waitFor({ timeout: 1_500 }).then(() => true, () => false)) await page.keyboard.press("Escape");
    return response;
  };
  /** Calls the app's API like its client components do (site root, JSON, session cookie added by the worker). */
  const api = (method, route, body, allow = []) => {
    for (const status of allow) expected.add(`HTTP ${status} ${route}`).add(`HTTP ${status} ${BASE}${route}`);
    return page.evaluate(async ([method, route, body]) => {
      const response = await fetch(route, { method, headers: method === "GET" ? undefined : { "content-type": "application/json" }, body: method === "GET" ? undefined : JSON.stringify(body ?? {}) });
      return { status: response.status, json: await response.json().catch(() => null) };
    }, [method, route, body]);
  };
  // Better Auth allows 3 logins per 10 s on one shared counter → wait before every fourth.
  let logins = 0;
  const logIn = async (name, password) => {
    if (logins && logins % 3 === 0) await page.waitForTimeout(11_000);
    logins++;
    await open("/login");
    await page.fill("#identifier", name);
    await page.fill("#password", password);
    await Promise.all([page.waitForURL(/\/offers/, { timeout: 60_000 }), page.click('button[type="submit"]')]);
    await settle();
  };
  /** One click on a row of the demo logins. */
  const logInDemo = async (login) => {
    if (logins && logins % 3 === 0) await page.waitForTimeout(11_000);
    logins++;
    await open("/login");
    await page.getByRole("button", { name: /^(Open demo logins|Demo-Zugänge öffnen)$/ }).click(); // a dialog since PR #6
    await Promise.all([page.waitForURL(/\/offers/, { timeout: 60_000 }), page.locator("dialog[open] button", { hasText: login }).click()]);
    await settle();
  };
  /** The notice: a round button in the public header, an entry of the account menu on the platform. */
  const openNotice = async () => {
    const entry = page.getByRole("button", { name: "About this static demo" });
    if (!(await entry.isVisible())) await page.getByRole("button", { name: /^(Kontomenü|Account menu)/ }).click();
    await entry.click();
    await page.locator("dialog[open]").waitFor();
  };
  const logOut = async () => {
    const button = page.getByRole("button", { name: /^(Abmelden|Log out)$/ });
    if (!(await button.isVisible())) await page.getByRole("button", { name: /^(Kontomenü|Account menu)/ }).click(); // it sits in the account menu
    await button.click();
    await page.waitForURL(`${ORIGIN}${BASE}`, { timeout: 30_000 }).catch(() => page.waitForURL(`${ORIGIN}${BASE}/`, { timeout: 5_000 }));
    await settle();
    check((await api("GET", "/api/my/offers", undefined, [401])).status === 401, "still logged in after logging out");
  };
  const inDays = (days) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
  const TITLE = "Demo-Test HDPE-Abschnitte";
  let offerId, negotiationId;

  await step("start: start page with progress → service worker → home", async () => {
    await page.goto(`${ORIGIN}${BASE}/`);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller && !document.getElementById("bar"), null, { timeout: 90_000 });
    await settle();
    await page.screenshot({ path: `${SHOTS}/1-home.png` });
    return `title "${await page.title()}"`;
  });
  await step("notice: first thing in a new tab, light and in English, DE / EN switch, logins, (i) button", async () => {
    const notice = page.locator("dialog[open]");
    await notice.waitFor({ timeout: 10_000 });
    check((await notice.innerText()).includes("static demo"), "the notice is not in English on the first visit");
    const background = await notice.evaluate((element) => getComputedStyle(element).backgroundColor);
    check(background === "rgb(255, 255, 255)", `the notice is not light in the dark system theme (background ${background})`);
    const noticeText = await notice.innerText();
    check(["admin", "hsrw", "hsrw_kamp"].every((login) => noticeText.includes(login)), "the notice does not list the demo logins");
    await page.screenshot({ path: `${SHOTS}/1-notice.png` });
    await notice.getByRole("button", { name: "de", exact: true }).click();
    await page.waitForFunction(() => document.querySelector("dialog[open]")?.textContent?.includes("statische Demo"), null, { timeout: 15_000 });
    check(await page.evaluate(() => /(?:^|;\s*)locale=de/.test(document.cookie)), "the switch in the notice did not store German");
    await notice.getByRole("button", { name: "Demo-App starten" }).click();
    await page.reload(); // same tab: the notice stays closed
    await settle();
    check(!(await page.locator("dialog[open]").waitFor({ timeout: 3_000 }).then(() => true, () => false)), "the notice opened again in the same tab");
    await page.evaluate(() => sessionStorage.clear()); // like a new tab
    await page.reload();
    await page.waitForFunction(() => document.querySelector("dialog[open]")?.textContent?.includes("This site is a static demo"), null, { timeout: 15_000 });
    check(await page.evaluate(() => /(?:^|;\s*)locale=en/.test(document.cookie)), "a new tab did not switch back to English");
    await page.keyboard.press("Escape");
    await openNotice();
    check(await page.evaluate(() => document.activeElement?.tagName === "H2"), "the focus is not on the title of the notice");
    await page.keyboard.press("Escape");
  });
  // PR #6 replaced the hero photo and its "Built for business" badge with a stylised view of the platform
  await step("overview metrics and the hero preview stay readable in both themes", async () => {
    await open("/");
    const preview = page.getByRole("group", { name: "Stylised view of the platform with its current figures" }); // links inside since PR #9
    for (const theme of ["light", "dark"]) {
      await page.evaluate((value) => { document.documentElement.dataset.theme = value; }, theme);
      check(await preview.isVisible(), `${theme}: the hero preview is missing`);
      const smallest = await preview.evaluate((root) => Math.min(...[...root.querySelectorAll("p, span")].filter((node) => node.textContent.trim()).map((node) => parseFloat(getComputedStyle(node).fontSize))));
      check(smallest >= 11, `${theme}: hero preview text of ${smallest} px is too small`);
    }
    const metrics = page.locator("aside").filter({ hasText: "Verified companies. Direct connections." });
    check(await metrics.locator("dl > div").count() === 3, "the overview does not show all three metric cards");
    check(await page.getByRole("link", { name: /Continue as a guest/ }).count() > 0, "the guest call to action is missing");
  });
  await step("map controls stay reachable beside the statistics and above the credits", async () => {
    const original = page.viewportSize();
    const map = page.locator(".maplibregl-map");
    const checkControls = async (fullscreen = false) => {
      await page.waitForFunction(() => {
        const scale = document.querySelector(".maplibregl-ctrl-scale");
        const credits = document.querySelector(".maplibregl-ctrl-attrib");
        if (!scale?.textContent?.trim() || !credits) return false;
        const a = scale.getBoundingClientRect();
        const b = credits.getBoundingClientRect();
        return a.right <= b.left || a.bottom <= b.top;
      }, null, { timeout: 10_000 });
      for (const name of ["zoom-in", "zoom-out", fullscreen ? "shrink" : "fullscreen"]) {
        await map.locator(`.maplibregl-ctrl-${name}`).click({ trial: true, timeout: 10_000 });
      }
    };
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await open("/");
      await map.scrollIntoViewIfNeeded();
      await checkControls();
      await page.setViewportSize({ width: 360, height: 740 });
      await open("/regional-map");
      await map.locator(".maplibregl-marker").first().waitFor({ timeout: 20_000 });
      await map.locator(".maplibregl-ctrl-fullscreen").click();
      await checkControls(true);
      await page.setViewportSize({ width: 568, height: 320 });
      await checkControls(true);
      await map.locator(".maplibregl-ctrl-shrink").click();
    } finally {
      await page.keyboard.press("Escape");
      await page.setViewportSize(original);
    }
  });
  await step("registration is switched off (page, login page and API)", async () => {
    await open("/register");
    check(page.url().includes("/login"), `/register opened ${page.url()}`);
    check((await page.content()).includes("Registration is switched off in the demo"), "the login page still offers registration");
    const signUp = await api("POST", "/api/auth/sign-up/email", { email: "new@kreiswerts.example", password: "Neu-Kreiswert-2026", name: "Neu" }, [403]);
    check(signUp.status === 403, `sign-up answered ${signUp.status}`);
  });
  // Regression (2026-12-06): the logo clicked while the map was still drawing its entrance crashed the page.
  await step("the logo leaves the regional map during its entrance without a crash", async () => {
    // reached by a click like a visitor does: a full page load waits for the notice, by then the entrance is over
    await open("/");
    await page.locator("header a", { hasText: "Regional map" }).first().click();
    await page.waitForURL(/\/regional-map$/);
    await page.locator(".maplibregl-marker").first().waitFor({ timeout: 20_000 }); // drawn together with the entrance (≥ 700 ms)
    const errors = problems.length;
    await page.locator("header a[aria-label]").first().click();
    await page.waitForURL(`${ORIGIN}${BASE}`, { timeout: 30_000 }).catch(() => page.waitForURL(`${ORIGIN}${BASE}/`, { timeout: 5_000 }));
    await page.getByRole("link", { name: /Continue as a guest/ }).first().waitFor({ timeout: 15_000 });
    check(problems.length === errors, `leaving the map logged: ${problems.slice(errors).join(" · ")}`);
  });
  await step("demo dialog opens the manual login form", async () => {
    await open("/login");
    await page.getByRole("button", { name: /^(Open demo logins|Demo-Zugänge öffnen)$/ }).click();
    await page.locator("dialog[open]").getByRole("button", { name: /^(or with login data|oder mit Zugangsdaten)$/i }).click();
    check(!(await page.locator("dialog[open]").count()), "demo dialog is still open");
    check(await page.locator("#identifier").evaluate((input) => document.activeElement === input), "manual login field is not focused");
  });
  await step("login as site_a", async () => {
    await logIn("site_a", SITE_PASSWORD);
    await page.screenshot({ path: `${SHOTS}/2-dashboard.png` });
    return `h1 "${await page.locator("h1").first().innerText()}"`;
  });
  await step("create forms use compact text and distinguish the request material groups", async () => {
    for (const route of ["/my-offers/new", "/my-requests/new"]) {
      await open(route);
      check(await page.locator("form summary h2").first().evaluate((element) => parseFloat(getComputedStyle(element).fontSize)) === 18, `${route}: section headings are not compact`);
      check(await page.locator("label[for=title]").evaluate((element) => parseFloat(getComputedStyle(element).fontSize)) === 14, `${route}: field labels are not compact`);
    }
    const catalogue = (await api("GET", "/api/catalogue")).json;
    await page.locator("#categoryId").selectOption(String(catalogue.categories.find((category) => category.key === "plastics").id));
    const groups = page.locator("#section-material fieldset");
    check(await groups.count() === 2, "the material type and form groups are missing");
    try {
      for (const theme of ["light", "dark"]) {
        await page.evaluate((value) => { document.documentElement.dataset.theme = value; }, theme);
        const backgrounds = await groups.evaluateAll((elements) => elements.map((element) => getComputedStyle(element.parentElement).backgroundColor));
        check(backgrounds[0] !== backgrounds[1], `${theme}: the material groups have the same background`);
      }
      await page.setViewportSize({ width: 390, height: 900 });
      check(await groups.evaluateAll((elements) => elements.every((element) => element.getBoundingClientRect().right <= document.documentElement.clientWidth)), "material groups overflow on mobile");
    } finally {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.evaluate(() => { delete document.documentElement.dataset.theme; });
    }
  });
  await step("request form allows independent multiple selections and saves them", async () => {
    const catalogue = (await api("GET", "/api/catalogue")).json;
    const plastics = catalogue.categories.find((category) => category.key === "plastics");
    const pick = (list, key) => list.find((entry) => entry.categoryId === plastics.id && entry.key === key).id;
    const typeIds = ["hdpe", "pp"].map((key) => pick(catalogue.types, key));
    const formIds = ["sheet", "regrind"].map((key) => pick(catalogue.forms, key));
    await open("/my-requests/new");
    await page.locator("#title").fill("Demo multi-selection check");
    await page.locator("#categoryId").selectOption(String(plastics.id));
    for (const id of typeIds) await page.locator(`#type-${id}`).check();
    for (const id of formIds) await page.locator(`#form-${id}`).check();
    await page.locator("#section-commercial summary").click();
    for (const term of ["exw", "fca", "fob"]) await page.locator(`#delivery-${term}`).check();
    await page.locator("#delivery-exw").uncheck();
    for (const id of typeIds) check(await page.locator(`#type-${id}`).isChecked(), "selecting another type cleared the first");
    for (const id of formIds) check(await page.locator(`#form-${id}`).isChecked(), "selecting another form cleared the first");
    await Promise.all([page.waitForURL(/\/my-requests\/\d+\/edit\?saved=1/), page.getByRole("button", { name: "Save as draft" }).click()]);
    await page.reload();
    for (const id of typeIds) check(await page.locator(`#type-${id}`).isChecked(), "a selected type was not saved");
    for (const id of formIds) check(await page.locator(`#form-${id}`).isChecked(), "a selected form was not saved");
    for (const term of ["fca", "fob"]) check(await page.locator(`#delivery-${term}`).isChecked(), "a selected delivery term was not saved");
    check(!(await page.locator("#delivery-exw").isChecked()), "a deselected delivery term was saved");
  });
  await step("the platform menu opens a side drawer with profile and navigation", async () => {
    await page.getByRole("button", { name: /^(Menu|Menü)$/ }).click();
    const drawer = page.getByRole("complementary", { name: /^(Menu|Menü)$/ });
    await drawer.waitFor({ state: "visible" });
    check(await drawer.evaluate((element) => element.getBoundingClientRect().width) <= 240, "drawer is not compact");
    check(await page.locator("[data-platform-shell]").evaluate((element) => getComputedStyle(element).marginLeft) !== "0px", "opening the drawer does not shift the page");
    await page.waitForTimeout(1000); // the shell slides for 800 ms
    check(await page.locator(".platform-menu-trigger").evaluate((element) => element.getBoundingClientRect().right <= element.nextElementSibling.getBoundingClientRect().left), "the menu button covers the logo while the drawer is open");
    check(await drawer.getByRole("link", { name: /^(Dashboard|Material offers|Material requests|Map|Companies|My listings)$/ }).count() >= 6, "drawer navigation is incomplete");
    check(await drawer.getByRole("link", { name: /^(My account|Mein Konto)$/ }).count() === 1, "account link is missing from drawer");
    await page.mouse.click(1200, 450);
    await drawer.waitFor({ state: "hidden" });
  });
  // Tester report 2026-12-07: "Show offers" (a GET form → full load) brought the notice back over the results.
  await step("“Show offers” reloads with the filters and the notice stays closed", async () => {
    await open("/offers");
    await Promise.all([page.waitForURL(/\/offers\?.*scope=/, { timeout: 30_000 }), page.getByRole("button", { name: "Show offers" }).click()]);
    await settle();
    check(!(await page.locator("dialog[open]").waitFor({ timeout: 3_000 }).then(() => true, () => false)), "the notice opened again over the results");
    const heading = await page.getByRole("heading", { name: /^Offers in / }).first().innerText();
    return `"${heading}"`;
  });
  for (const route of ["offers", "requests", "map", "companies", "my-offers", "my-requests", "matches", "negotiations", "exchanges", "impact", "notifications", "account"]) {
    await step(`page /${route}`, async () => {
      const response = await open(`/${route}`);
      check(response.status() === 200, `HTTP ${response.status()}`);
      return `h1 "${(await page.locator("h1").first().innerText()).slice(0, 60)}"`;
    });
  }
  await step("category cards filter the offer list", async () => {
    await open("/offers?scope=radius&radiusKm=100");
    const catalogue = (await api("GET", "/api/catalogue")).json;
    for (const key of ["plastics", "metals", "wood", "paper"]) {
      const category = catalogue.categories.find((entry) => entry.key === key);
      check(category?.enabled, `${key} is not in the initial scope`);
      check(await page.locator(`a[href*="categoryId=${category.id}"]`).count() === 1, `${key} has no clickable category card`);
    }

    const metals = catalogue.categories.find((entry) => entry.key === "metals");
    const metalOffers = await api("GET", `/api/offers?scope=radius&radiusKm=100&categoryId=${metals.id}`);
    check(metalOffers.status === 200 && metalOffers.json.offers.length > 0, "the demo has no metal offers to filter");
    check(metalOffers.json.offers.every((offer) => offer.category?.id === metals.id), "the category filter returned another material");

    const metalCard = page.locator(`a[href*="categoryId=${metals.id}"]`).first();
    await metalCard.click();
    await page.waitForURL(new RegExp(`categoryId=${metals.id}(?:&|$)`));
    const selectedCard = page.locator('section[aria-labelledby="categories"] a[aria-current="page"]');
    check(await selectedCard.count() === 1, "the selected category is not marked");
    const visibleTitles = await page.locator("article").filter({ has: page.locator('a[href*="/offers/"]') }).locator("h3").allTextContents();
    check(JSON.stringify(visibleTitles) === JSON.stringify(metalOffers.json.offers.map((offer) => offer.title)), "the offer cards do not match the selected category");
    check(!new URL(await selectedCard.getAttribute("href"), page.url()).searchParams.has("categoryId"), "clicking the selected category does not clear the filter");
    await page.selectOption('form[method="get"] select[name="sort"]', "quantity");
    await Promise.all([page.waitForURL(new RegExp(`categoryId=${metals.id}.*sort=quantity`)), page.locator('form[method="get"] button[type="submit"]').first().click()]);
    check(page.url().includes(`categoryId=${metals.id}`), "applying another filter dropped the selected category");
    return `${visibleTitles.length} metal offers`;
  });
  await step("offer grid fits four cards across and remains responsive", async () => {
    await open("/offers?scope=radius&radiusKm=100");
    const cards = page.locator("article").filter({ has: page.locator('a[href*="/offers/"]') });
    check(await cards.count() >= 4, "the demo needs at least four offers to check the layout");
    try {
      for (const [width, expectedColumns] of [[1440, 4], [1024, 3], [768, 2], [390, 1]]) {
        await page.setViewportSize({ width, height: 900 });
        const columns = await cards.first().evaluate((element) => getComputedStyle(element.parentElement.parentElement).gridTemplateColumns.split(" ").length);
        check(columns === expectedColumns, `at ${width}px the offer grid has ${columns} columns instead of ${expectedColumns}`);
      }
      await page.setViewportSize({ width: 1440, height: 900 });
      const positions = await cards.locator("xpath=..").evaluateAll((items) => items.slice(0, 4).map((item) => {
        const { left, top, right } = item.getBoundingClientRect();
        return { left, top, right };
      }));
      check(positions.every((position) => Math.abs(position.top - positions[0].top) < 1), "the first four offers are not in the same row");
      check(positions.every((position, index) => index === 0 || position.left >= positions[index - 1].right), "the offer cards overlap");
    } finally {
      await page.setViewportSize({ width: 1440, height: 900 });
    }
  });
  await step("offer cards reveal expanded material details on hover and keyboard focus", async () => {
    await open("/offers");
    const card = page.locator("article").filter({ has: page.locator('a[href*="/offers/"]') }).first();
    const preview = card.locator("[data-offer-preview]");
    const listingItem = card.locator("xpath=..");
    const columns = await card.evaluate((element) => getComputedStyle(element.parentElement.parentElement).gridTemplateColumns.split(" ").length);
    check(columns === 4, `the offer grid has ${columns} columns instead of 4`);
    check(await preview.count() === 1, "the offer card has no material preview");
    check(await preview.evaluate((element) => getComputedStyle(element).visibility === "hidden"), "the desktop preview should start hidden");
    const initialHeight = await listingItem.evaluate((element) => element.getBoundingClientRect().height);
    await card.hover();
    await page.waitForTimeout(500);
    check(await preview.evaluate((element) => getComputedStyle(element).visibility === "hidden"), "the preview opened before the hover delay");
    await preview.waitFor({ state: "visible" });
    await page.waitForTimeout(350);
    check((await preview.innerText()).trim().length > 0, "the hover preview is empty");
    check(await preview.evaluate((element) => getComputedStyle(element).backgroundColor !== "rgba(0, 0, 0, 0)"), "the preview has no opaque background");
    check(await card.evaluate((element) => getComputedStyle(element).position === "relative"), "the offer card left the grid flow");
    check(await preview.evaluate((element) => getComputedStyle(element).position === "absolute"), "the details are not rendered as an overlay");
    check(await listingItem.evaluate((element, height) => Math.abs(element.getBoundingClientRect().height - height) < 1, initialHeight), "opening the preview changed the grid item's height");
    check((await preview.locator("dl > div").count()) === 2, "the compact popup should show material category and origin");
    check((await preview.innerText()).includes("Gewerbegebiet") || (await preview.innerText()).includes("Nord") || (await preview.innerText()).includes("Kamp"), "the compact popup is missing the location");
    check(await preview.locator("a[href*=\"/sites/\"]").count() === 1, "the compact popup is missing the company link");
    await page.mouse.move(0, 0);
    await page.waitForTimeout(100);
    check(await preview.evaluate((element) => getComputedStyle(element).visibility === "visible"), "the preview disappeared before its closing transition");
    check(await listingItem.evaluate((element, height) => Math.abs(element.getBoundingClientRect().height - height) < 1, initialHeight), "closing the preview shifted the grid");
    await preview.waitFor({ state: "hidden" });
    await card.locator("h3 a").focus();
    await preview.waitFor({ state: "visible" });
    check(await preview.evaluate((element) => getComputedStyle(element).visibility === "visible"), "keyboard focus did not reveal the preview");
  });
  await step("request cards match the responsive offer layout and preview", async () => {
    await open("/requests?scope=radius&radiusKm=100");
    const cards = page.locator("article").filter({ has: page.locator('a[href*="/requests/"]') });
    const requests = await api("GET", "/api/requests?scope=radius&radiusKm=100");
    check(requests.status === 200 && requests.json.requests.length >= 4, "the demo needs at least four requests to check the layout");
    check(JSON.stringify(await cards.locator("h3").allTextContents()) === JSON.stringify(requests.json.requests.map((request) => request.title)), "the request cards do not match the results");
    try {
      for (const [width, expectedColumns] of [[1440, 4], [1024, 3], [768, 2], [390, 1]]) {
        await page.setViewportSize({ width, height: 900 });
        const columns = await cards.first().evaluate((element) => getComputedStyle(element.parentElement.parentElement).gridTemplateColumns.split(" ").length);
        check(columns === expectedColumns, `at ${width}px the request grid has ${columns} columns instead of ${expectedColumns}`);
      }
      const card = cards.first();
      const preview = card.locator("[data-request-preview]");
      // the preview fades in with a 300 ms transition when the width drops below md – wait instead of asking at once
      check(await preview.waitFor({ state: "visible", timeout: 3_000 }).then(() => true, () => false), "request details are not visible on mobile");
      await page.setViewportSize({ width: 1440, height: 900 });
      const positions = await cards.locator("xpath=..").evaluateAll((items) => items.slice(0, 4).map((item) => {
        const { left, top, right, height } = item.getBoundingClientRect();
        return { left, top, right, height };
      }));
      check(positions.every((position) => Math.abs(position.top - positions[0].top) < 1 && Math.abs(position.height - positions[0].height) < 1), "the first four request cards are not the same height in one row");
      check(positions.every((position, index) => index === 0 || position.left >= positions[index - 1].right), "the request cards overlap");
      await preview.waitFor({ state: "hidden" });
      await card.hover();
      await preview.waitFor({ state: "visible" });
      check(await preview.getByRole("link", { name: /company/i }).count() === 1, "the preview has no company link");
      check(await preview.evaluate((element) => getComputedStyle(element).position === "absolute"), "the preview is not an overlay");
      check(await card.locator("xpath=..").evaluate((element, height) => Math.abs(element.getBoundingClientRect().height - height) < 1, positions[0].height), "opening the preview shifted the grid");
      await page.mouse.move(0, 0);
      await preview.waitFor({ state: "hidden" });
      await card.locator("h3 a").focus();
      await preview.waitFor({ state: "visible" });
      check((await card.locator("h3 a").getAttribute("href")).includes("/requests/"), "the request title does not link to its detail page");
    } finally {
      await page.setViewportSize({ width: 1440, height: 900 });
    }
  });
  await step("client-side navigation via menu link and filter form submit", async () => {
    await open("/dashboard");
    await page.locator(`a[href="${BASE}/offers"]:visible`).first().click(); // the closed side menu keeps its links, hidden
    await page.waitForURL(/\/offers$/);
    await page.selectOption('form[method="get"] select[name="sort"]', "quantity");
    await Promise.all([page.waitForURL(/\/offers\?.*sort=quantity/, { timeout: 30_000 }), page.locator('form[method="get"] button[type="submit"]').first().click()]);
    await settle();
    if (await page.locator("dialog[open]").waitFor({ timeout: 5_000 }).then(() => true, () => false)) await page.keyboard.press("Escape");
    check(page.url().includes(`${BASE}/offers`), `filter form left base path: ${page.url()}`);
  });
  await step("site_a creates and publishes an offer", async () => {
    const catalogue = (await api("GET", "/api/catalogue")).json;
    const plastics = catalogue.categories.find((category) => category.key === "plastics");
    const pick = (list, key) => list.find((entry) => entry.categoryId === plastics.id && entry.key === key).id;
    const created = await api("POST", "/api/my/offers", {
      title: TITLE, description: "300 kg sortierte Abschnitte aus der Produktion.", categoryId: plastics.id, typeId: pick(catalogue.types, "hdpe"), formId: pick(catalogue.forms, "sheet"),
      origin: "pre_consumer", legalStatus: "by_product", quantity: 300, unitKey: "kg", frequency: "one_time", availableFrom: inDays(0), collectionUntil: inDays(5),
      priceMode: "quotation", deliveryOptions: [{ term: "fca", namedPlace: "Werk A, Kamp-Lintfort" }], evidenceStatus: "self_declared", sampleAvailable: "yes",
    });
    check(created.status === 200 && Number.isInteger(created.json?.id), `create answered ${created.status} ${JSON.stringify(created.json).slice(0, 200)}`);
    offerId = created.json.id;
    check((await api("POST", `/api/my/offers/${offerId}/publish`, {})).status === 200, "publish failed");
    await open("/my-offers");
    check((await page.content()).includes(TITLE), "the new offer is not listed under My offers");
    return `offer ${offerId}`;
  });
  await step("a write by navigation is refused (a form posted from another website cannot reset the demo)", async () => {
    expected.add(`HTTP 403 ${BASE}/api/demo/reset`);
    const [response] = await Promise.all([
      page.waitForNavigation(),
      page.evaluate((action) => { const form = document.createElement("form"); form.method = "post"; form.action = action; document.body.append(form); form.submit(); }, `${BASE}/api/demo/reset`),
    ]);
    check(response.status() === 403, `the posted form was answered with ${response.status()}`);
    await open("/my-offers");
    check(page.url().endsWith("/my-offers") && (await page.content()).includes(TITLE), "the posted form reset the demo or logged out");
  });
  await step("data and login survive a restart of the service worker", async () => {
    const cdp = await browser.newCDPSession(page);
    await cdp.send("ServiceWorker.enable");
    await cdp.send("ServiceWorker.stopAllWorkers");
    await open("/my-offers");
    check(page.url().endsWith("/my-offers"), `after the restart the page is ${page.url()} (logged out?)`);
    check((await page.content()).includes(TITLE), "the offer is gone after the restart");
    logins = 0; // the login counter lives in the worker's memory
  });
  await step("a page of an older worker reloads itself when the new worker takes over (no page without styles after a deploy)", async () => {
    await open("/my-offers");
    check((await page.locator('link[rel="stylesheet"]').count()) > 0 && (await page.evaluate(() => document.styleSheets.length)) > 0, "the page has no stylesheets");
    await page.evaluate(() => { window.__beforeTakeover = true; });
    await Promise.all([page.waitForEvent("load", { timeout: 30_000 }), page.evaluate(() => navigator.serviceWorker.dispatchEvent(new Event("controllerchange"))).catch(() => {})]);
    check(!(await page.evaluate(() => window.__beforeTakeover === true)), "the page did not reload when a new worker took over");
    await settle();
    if (await page.locator("dialog[open]").waitFor({ timeout: 5_000 }).then(() => true, () => false)) await page.keyboard.press("Escape");
  });
  await step("log out, site_b proposes terms for the offer", async () => {
    await logOut();
    await logInDemo("site_b");
    const started = await api("POST", "/api/my/negotiations", { offerId, requestId: null, note: "Erster Vorschlag", terms: {
      quantity: 200, unitKey: "kg", paymentDirection: "requester_pays", priceAmount: 120, priceUnitKey: "t", vatBasis: "net", deliveryTerm: "fca", namedPlace: "Werk A, Kamp-Lintfort",
      transportOrganiser: "requester", freightAmount: 80, freightCostStatus: "estimated", freightPayer: "shared", offererSharePercent: 50, deliveryFrom: inDays(2), deliveryUntil: inDays(20), technicalConditions: "Sortenrein",
    } });
    check(started.status === 200 && Number.isInteger(started.json?.id), `proposal answered ${started.status} ${JSON.stringify(started.json).slice(0, 200)}`);
    negotiationId = started.json.id;
    check((await open(`/negotiations/${negotiationId}`)).status() === 200, "negotiation page failed");
    return `negotiation ${negotiationId}`;
  });
  await step("switch back to site_a, accept the proposal and create contract", async () => {
    await logOut();
    await logIn("site_a", SITE_PASSWORD);
    const accepted = await api("POST", `/api/my/negotiations/${negotiationId}/accept`, { expectedRevision: 1 });
    check(accepted.status === 200, `accept answered ${accepted.status} ${JSON.stringify(accepted.json).slice(0, 200)}`);
    const status = (await api("GET", `/api/my/negotiations/${negotiationId}`)).json?.status;
    check(status === "agreed", `negotiation status is ${status}`);
    const contract = await api("POST", `/api/my/negotiations/${negotiationId}/contract`, {});
    check(contract.status === 200 && Number.isInteger(contract.json?.id), `contract answered ${contract.status} ${JSON.stringify(contract.json).slice(0, 200)}`);
    return `contract ${contract.json.id}`;
  });
  await step("administrator verifies the pending site", async () => {
    await logOut();
    await logInDemo("admin");
    check((await open("/admin/verification")).status() === 200, "verification page failed");
    await page.screenshot({ path: `${SHOTS}/3-admin.png` });
    const pending = (await api("GET", "/api/admin/sites?status=pending")).json.sites[0];
    check(pending, "no pending site in the seeded data");
    check((await api("POST", `/api/admin/sites/${pending.id}/verification`, { status: "verified" })).status === 200, "verification failed");
    return `site ${pending.id} verified`;
  });
  await step("reset through the notice: logged out, seeded data again", async () => {
    await openNotice(); // logged in as administrator: through the account menu
    await page.getByRole("button", { name: "Reset demo" }).click();
    await Promise.all([page.waitForURL(`${ORIGIN}${BASE}/`, { timeout: 60_000 }), page.getByRole("button", { name: "Reset now" }).click()]);
    await settle();
    await page.locator("dialog[open]").waitFor({ timeout: 10_000 }); // full load after the reset: the notice is back
    await page.keyboard.press("Escape");
    check((await api("GET", "/api/my/offers", undefined, [401])).status === 401, "still logged in after the reset");
    await logIn("site_a", SITE_PASSWORD);
    const offers = (await api("GET", "/api/my/offers")).json.offers;
    check(!offers.some((offer) => offer.title === TITLE), "the offer created before the reset is still there");
    return `${offers.length} seeded offers of site_a`;
  });
  await step("deep link in a browser without the worker → start page → that page", async () => {
    const fresh = await chromium.launchPersistentContext(mkdtempSync(path.join(tmpdir(), "kreiswerts-demo-")), { ...CHROME, headless: true });
    try {
      const visitor = await fresh.newPage();
      await visitor.goto(`${ORIGIN}${BASE}/regional-map?from=link`);
      await visitor.waitForFunction((base) => !!navigator.serviceWorker.controller && location.pathname === `${base}/regional-map` && location.search === "?from=link" && !document.getElementById("bar"), BASE, { timeout: 90_000 });
    } finally { await fresh.close(); }
  });

  console.log(problems.length ? `\nproblems (${problems.length}):\n- ${[...new Set(problems)].slice(0, 25).join("\n- ")}` : "\nno console errors, no unexpected HTTP ≥ 400");
  if (problems.length) failed++;
} finally {
  await browser.close();
  rmSync(profile, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} failed` : "\nall steps passed");
process.exit(failed ? 1 : 0);
