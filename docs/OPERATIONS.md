# Operations guide

How to run KreiswertS on a server: one machine, three containers (PostgreSQL, the app, the web server Caddy). Working on the code needs none of this – see [README “Run locally”](../README.md#run-locally).

Before real use the points in [`HANDOVER.md`](../HANDOVER.md#until-market-launch) have to be settled. The setup below is ready for a trial with fictional data.

## What you need

| Item | Detail |
|---|---|
| Server | Linux, 2 CPU cores, 4 GB RAM, 20 GB disk (an estimate for a trial, not a measured limit) |
| Docker | Engine 27 or newer with Compose 2.24 or newer |
| Domain | a DNS entry that points at the server; ports 80 and 443 open |
| Mail server | SMTP address, user, password and a sender address |
| While building | internet access: npm packages and Google Fonts |

## First start

```bash
cp .env.production.example .env.production
chmod 600 .env.production                        # it holds every secret
nano .env.production                             # fill in, see the comments in the file
export COMPOSE_ENV_FILES=.env.production         # for every docker compose command in this guide

docker compose up -d --build
docker compose exec app node scripts/create-admin.mjs --username maria --email maria@example.org --name "Maria Muster"
```

- The database starts empty. The container `setup` runs once per start: it applies new migrations and writes the reference data (material catalogue, units, industrial parks, emission factors). No demo data.
- The first build downloads packages, fonts and base images. If it stops because a download failed, run `docker compose up -d --build` again; nothing is lost.
- Caddy gets the TLS certificate by itself. Trial without a domain: `DOMAIN=localhost` (the browser warns about the certificate).
- The administrator command prints a random password once. It logs in on `/login` and verifies new sites under “Verification”.

Check: `https://<domain>/api/health` answers `{"ok":true,"db":"up"}`.

## Settings

| Variable | Purpose |
|---|---|
| `DOMAIN` | address of the platform |
| `POSTGRES_PASSWORD` | password of the database; used when the database is created, later changes need `ALTER USER` as well |
| `BETTER_AUTH_SECRET` | signs the sessions; a new value logs everybody out |
| `PAYMENT_WEBHOOK_SECRET` | signs the confirmations of the (simulated) payment provider |
| `SMTP_URL` | mail server: `smtps://user:password@host:465`, or `smtp://…:587` (then TLS is required before the login) |
| `MAIL_FROM` | sender, e.g. `KreiswertS <noreply@example.org>` |

Without `SMTP_URL` new accounts can log in without a confirmed address and password reset links go to the server log. That is meant for development only.

The server checks its settings when it starts and refuses every request with a clear message in the log if one is missing or unsafe ([`src/server/startup-check.ts`](../src/server/startup-check.ts)).

## Updates

```bash
docker compose exec -T db pg_dump -U kreiswerts -Fc kreiswerts > before-update.dump
# put the new version of the files in place, then:
docker compose up -d --build
docker compose logs setup                        # “Database is up to date (n migrations)”
```

After a change of `src/server/db/schema.ts` a developer creates the migration with `npm run db:generate` and commits the folder `drizzle/`. Read the SQL before you release it: a renamed column is a deleted and a new one unless the tool was told otherwise.

A database that was created with `npm run db:push` has no migration history. Back it up, then record it once: `npm run db:migrate -- --baseline`.

## Backup and restore

Everything lives in the database, photos included. `.env.production` is the only other thing to keep – separately and safely.

```bash
# every night by cron; keep copies on another machine and delete old ones
docker compose exec -T db pg_dump -U kreiswerts -Fc kreiswerts > "kreiswerts-$(date +%F).dump"

# restore: replaces the current content
docker compose stop app
docker compose exec -T db pg_restore -U kreiswerts -d kreiswerts --clean --if-exists --single-transaction < kreiswerts-2027-01-31.dump
docker compose start app
```

The restore is tested with every change (`.github/workflows/ci.yml`, job `image`). Test it yourself with your own backup before you rely on it. The dumps hold personal data: encrypt them and state the storage time in the privacy policy.

## Everyday tasks

| Task | Command or place |
|---|---|
| Verify or decline a site | log in as administrator → “Verification” |
| Open or lock a material category | administrator → “Reference data” |
| New administrator | `docker compose exec app node scripts/create-admin.mjs --username … --email …` |
| Administrator forgot the password | `docker compose exec app node scripts/create-admin.mjs --username … --reset-password` – ends all sessions and old reset links |
| Member forgot the password | “Forgot password?” on the login page |
| State | `docker compose ps` · `docker compose logs --tail 100 app` |
| Errors users report | every error page and API answer carries a request ID – search it in the log of `app` |
| Parks, catalogue, another region | [`REPLICATION.md`](REPLICATION.md) |

## Another web server in front

`compose.yaml` publishes only Caddy. If you use another proxy:

- Forward to port 3000 and keep that port closed to everybody else.
- Let the proxy overwrite one header with the visitor's address and name it in `TRUSTED_IP_HEADER` (here `x-real-ip`). Login attempts are then limited per visitor. Without the variable all visitors share one counter; with a header the browser can set itself the limit has no effect.
- Serve HTTPS only and set `BETTER_AUTH_URL` to exactly the public address.

## Limits of this setup

- **One app process.** The limits for photo uploads, password checks and exports are counted in memory. Several processes need a shared store such as Redis.
- **No monitoring and no alerts.** Connect `/api/health` to a monitoring service.
- **No scheduled jobs.** None are needed: expired offers and proposals are recognised when they are read.
- **PostgreSQL 17.** Moving to a new major version means: dump, new volume, restore.
