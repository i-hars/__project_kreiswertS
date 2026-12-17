#!/usr/bin/env node
// Runs the acceptance suites with one command: fresh database → migrations → demo data → own server → suite → stop.
//
//   npm run e2e                      every suite (needs Google Chrome for "ui")
//   npm run e2e -- level1 photo      only these
//   npm run e2e -- --skip-build …    reuse the last `next build`
//
// Database: E2E_DATABASE_URL (its name must end in _e2e; everything in it is deleted). Without it the script starts
// PGlite, PostgreSQL inside Node – nothing to install, but one connection only, so it proves nothing about locks.
// It never reads .env and never uses port 3000.
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { createWriteStream, mkdirSync } from "node:fs";
import pg from "pg";

const SUITES = ["level1", "level2", "functions", "map", "photo", "account", "ui"];
const args = process.argv.slice(2);
const wanted = args.filter((arg) => !arg.startsWith("--"));
const unknown = wanted.filter((name) => !SUITES.includes(name));
if (unknown.length) throw new Error(`unknown suite ${unknown.join(", ")} – known: ${SUITES.join(", ")}`);
const PORT = Number(process.env.E2E_PORT ?? 3100);
if (PORT === 3000) throw new Error("port 3000 belongs to the development server");
const BASE = `http://localhost:${PORT}`;
const LOGS = "e2e-logs";
mkdirSync(LOGS, { recursive: true });

let databaseUrl = process.env.E2E_DATABASE_URL;
let closeDatabase = async () => {};
if (!databaseUrl) {
  const { PGlite } = await import("@electric-sql/pglite");
  const { PGLiteSocketServer } = await import("@electric-sql/pglite-socket");
  const lite = await PGlite.create();
  const socket = new PGLiteSocketServer({ db: lite, port: PORT + 1000, host: "127.0.0.1", maxConnections: 40 });
  await socket.start();
  closeDatabase = async () => {
    await socket.stop();
    await lite.close();
  };
  databaseUrl = `postgres://postgres:postgres@127.0.0.1:${PORT + 1000}/kreiswerts_e2e?sslmode=disable`;
}
if (!new URL(databaseUrl).pathname.endsWith("_e2e")) throw new Error("E2E_DATABASE_URL must name a database ending in _e2e – it is emptied");

const secret = () => randomBytes(32).toString("hex");
const env = {
  PATH: process.env.PATH,
  HOME: process.env.HOME,
  DATABASE_URL: databaseUrl,
  BETTER_AUTH_URL: BASE,
  BETTER_AUTH_SECRET: secret(),
  PAYMENT_WEBHOOK_SECRET: secret(),
  DEMO_PASSWORD: `Demo-${randomBytes(9).toString("hex")}-7K`,
  DEMO_ADMIN_PASSWORD: `Admin-${randomBytes(9).toString("hex")}-7K`,
  E2E_SINGLE_CONNECTION: process.env.E2E_DATABASE_URL ? "0" : "1",
  ...(process.env.E2E_BROWSER_PATH ? { E2E_BROWSER_PATH: process.env.E2E_BROWSER_PATH } : {}),
  ...(process.env.E2E_BROWSER_LIBRARY_PATH ? { LD_LIBRARY_PATH: process.env.E2E_BROWSER_LIBRARY_PATH } : {}),
};

/** The account suite tests what a real operation switches on: e-mail and the address header of a proxy. */
const SUITE_ENV = {
  account: { SMTP_URL: `smtp://127.0.0.1:${PORT + 2000}`, MAIL_FROM: "KreiswertS <noreply@example.org>", TRUSTED_IP_HEADER: "x-real-ip" },
};

let server = null;
function run(command, commandArgs, { log, background = false, extra = {} } = {}) {
  const child = spawn(command, commandArgs, { env: { ...env, ...extra }, stdio: log ? ["ignore", "pipe", "pipe"] : "inherit" });
  if (log) {
    const file = createWriteStream(log);
    child.stdout.pipe(file);
    child.stderr.pipe(file);
  }
  const done = new Promise((resolve) => child.on("exit", (code) => resolve(code ?? 1)));
  return background ? { child, done } : done;
}
async function must(...call) {
  const code = await run(...call);
  if (code !== 0) throw new Error(`${call[0]} ${call[1].join(" ")} ended with ${code}`);
}
async function stopServer() {
  if (!server) return;
  server.child.kill("SIGTERM");
  await server.done;
  server = null;
}
async function emptyDatabase() {
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  await client.query("drop schema if exists drizzle cascade; drop schema public cascade; create schema public");
  await client.end();
}
async function ready() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const ok = await fetch(`${BASE}/api/health`).then((answer) => answer.ok, () => false);
    if (ok) return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`no answer from ${BASE}/api/health – see ${LOGS}/`);
}

const results = [];
try {
  if (!args.includes("--skip-build")) await must("npm", ["run", "build"], { log: `${LOGS}/build.log` });
  for (const suite of wanted.length ? wanted : SUITES) {
    await emptyDatabase();
    await must(process.execPath, ["scripts/migrate.mjs"], { log: `${LOGS}/${suite}-migrate.log` });
    await must(process.execPath, ["scripts/seed.mjs", "--demo"], { log: `${LOGS}/${suite}-seed.log` });
    const serverLog = `${LOGS}/${suite}-server.log`;
    server = run(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(PORT)], { log: serverLog, background: true, extra: SUITE_ENV[suite] });
    await ready();
    const code = await run(process.execPath, [`scripts/e2e-${suite}.mjs`, "--base", BASE, "--log", serverLog], { log: `${LOGS}/${suite}.log`, extra: SUITE_ENV[suite] });
    results.push([suite, code]);
    console.log(`${code === 0 ? "ok  " : "FAIL"} ${suite}  (${LOGS}/${suite}.log)`);
    await stopServer();
  }
} finally {
  await stopServer();
  await closeDatabase();
}
process.exitCode = results.every(([, code]) => code === 0) ? 0 : 1;
