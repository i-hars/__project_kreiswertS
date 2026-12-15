#!/usr/bin/env node
// Applies the SQL migrations in drizzle/ to the database of DATABASE_URL. Safe to repeat: every migration runs once.
//
//   npm run db:migrate                 apply what is missing
//   npm run db:migrate -- --baseline   once, for a database that was created with `npm run db:push`: marks the first
//                                      migration as done, then applies the later ones
//
// Uses drizzle-orm only (no drizzle-kit), so it also runs in the production image.
import dotenv from "dotenv";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

dotenv.config({ quiet: true });

const migrationsFolder = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "drizzle");
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is missing – create .env from .env.example");
  process.exit(1);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  const exists = async (name) => (await client.query("select to_regclass($1) is not null as found", [name])).rows[0].found;
  const recorded = (await exists("drizzle.__drizzle_migrations")) && (await client.query("select count(*)::int as n from drizzle.__drizzle_migrations")).rows[0].n > 0;
  if (!recorded && (await exists("public.offers"))) {
    if (!process.argv.includes("--baseline")) {
      throw new Error("this database has tables but no migration history (created with db:push) → back it up, bring it to the state of the first migration, then run: npm run db:migrate -- --baseline");
    }
    const [first] = readMigrationFiles({ migrationsFolder });
    await client.query("create schema if not exists drizzle");
    await client.query("create table if not exists drizzle.__drizzle_migrations (id serial primary key, hash text not null, created_at bigint)");
    await client.query("insert into drizzle.__drizzle_migrations (hash, created_at) values ($1, $2)", [first.hash, first.folderMillis]);
    console.log("Existing tables recorded as the first migration.");
  }
  await migrate(drizzle(client), { migrationsFolder });
  const { rows } = await client.query("select count(*)::int as n from drizzle.__drizzle_migrations");
  console.log(`Database is up to date (${rows[0].n} migration${rows[0].n === 1 ? "" : "s"}).`);
} catch (error) {
  console.error("Migration failed:", error.message, error.cause?.message ?? "");
  process.exitCode = 1;
} finally {
  await client.end();
}
