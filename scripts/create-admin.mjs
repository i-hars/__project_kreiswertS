#!/usr/bin/env node
// Creates an administrator (verifies sites, switches material categories) in the database of DATABASE_URL. There is no
// page for it: whoever runs this has access to the server anyway.
//
//   npm run admin:create -- --username maria --email maria@example.org --name "Maria Muster"
//   npm run admin:create -- --username maria --reset-password     new password, every session of the account ends
//
// The password comes from ADMIN_PASSWORD, or a random one is generated and printed once – never as an argument
// (arguments show up in the process list).
import dotenv from "dotenv";
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";
import pg from "pg";
import { hashPassword } from "better-auth/crypto";

dotenv.config({ quiet: true });

const { values } = parseArgs({
  options: { username: { type: "string" }, email: { type: "string" }, name: { type: "string" }, "reset-password": { type: "boolean", default: false } },
});
const fail = (message) => {
  console.error(message);
  process.exit(1);
};
const username = values.username?.toLowerCase() ?? "";
const email = values.email?.toLowerCase() ?? "";
const name = values.name ?? username;
if (!process.env.DATABASE_URL) fail("DATABASE_URL is missing – create .env from .env.example");
if (!/^[a-z0-9_.]{3,30}$/.test(username)) fail("--username: 3–30 characters from a–z, 0–9, _ and .");
if (!values["reset-password"] && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("--email: a valid address is required");
const password = process.env.ADMIN_PASSWORD ?? `Admin-${randomBytes(12).toString("base64url")}-7K`;
if (!/^(?=.*\d)(?=.*\p{Lu}).{12,128}$/u.test(password)) fail("ADMIN_PASSWORD: at least 12 characters with a digit and a capital letter");

const id = () => randomBytes(16).toString("hex");
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("begin");
  const { rows } = await client.query("select id, role from auth_users where username = $1 or email = $2 for update", [username, email]);
  const hash = await hashPassword(password);
  if (values["reset-password"]) {
    if (rows.length !== 1 || rows[0].role !== "admin") throw new Error(`no administrator named ${username}`);
    await client.query("update auth_accounts set password = $1, updated_at = now() where user_id = $2 and provider_id = 'credential'", [hash, rows[0].id]);
    await client.query("delete from auth_sessions where user_id = $1", [rows[0].id]);
    await client.query("delete from auth_verifications where value = $1", [rows[0].id]); // reset links already sent
  } else {
    // never turns an existing company login into an administrator
    if (rows.length > 0) throw new Error("username or e-mail is already taken");
    const userId = id();
    await client.query("insert into auth_users (id, name, email, email_verified, username, role) values ($1, $2, $3, true, $4, 'admin')", [userId, name, email, username]);
    await client.query("insert into auth_accounts (id, account_id, provider_id, user_id, password, created_at, updated_at) values ($1, $2, 'credential', $2, $3, now(), now())", [id(), userId, hash]);
  }
  await client.query("commit");
  console.log(`Administrator ${username} ${values["reset-password"] ? "has a new password" : "created"}.`);
  console.log(process.env.ADMIN_PASSWORD ? "Password: the value of ADMIN_PASSWORD" : `Password (shown once): ${password}`);
} catch (error) {
  await client.query("rollback");
  console.error("Nothing was changed:", error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
