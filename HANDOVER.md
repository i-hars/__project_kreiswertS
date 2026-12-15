# KreiswertS – handover

As of 15 December 2026. This page is for whoever decides about the project. From [“For developers”](#for-developers) on it gets technical.

## In short

KreiswertS is a web platform on which companies pass on material they no longer need: leftover plastics, metals, wood, paper and cardboard. A company publishes a batch, others find it in their own industrial park or nearby, both agree on terms, sign a contract on the platform and record the handover. The region is Kamp-Lintfort and the Lower Rhine; another region can be set up with data files.

**State:** the software is complete as a prototype and runs on a server with one command. It has not been used by real companies. All companies, sites and offers in it are invented, payments are simulated.

**Try it:** <https://lu4k87.github.io/web_kreiswerts/app/> – runs in the browser, one click logs in as a demo company. This online version is slightly older than the package: it has no e-mail, no data export and no legal pages.

| A company can today | State |
|---|---|
| Register, have its site verified, manage its profile | works |
| Publish offers and requests with photo, quantity, price and delivery terms | works |
| Search by park, radius, material and deadline, on a list and a map; save a search and get notices | works |
| See which offers fit its requests, and why | works |
| Negotiate terms, sign a contract, plan and confirm the handover | works; the signature is a confirmation inside the platform, not a qualified electronic signature |
| Pay | simulated, no money moves |
| Compare costs and environmental effect | works as an estimate, partly with example values |
| Use everything in German and English, on phone and computer, light and dark | works |
| Download its data, close its account | works |

## Until market launch

Nobody should use the platform with real company data before the points marked **must** are settled.

| | What | Why | Who |
|---|---|---|---|
| **must** | Agree on the rights ([below](#rights-and-licences)) | without the consent of everyone involved the software may not be passed on or sold | project team, university |
| **must** | Legal notice, privacy policy, terms of use | the pages hold drafts with gaps in square brackets | lawyer |
| **must** | Legal check of the business: role of the platform, waste law, liability, effect of the contracts | the platform passes on waste and by-products between companies | lawyer, waste authority |
| **must** | Server, domain, mail service, data processing agreements | nothing of this exists yet; the setup is prepared | operator |
| **must** | Nightly backups, monitoring, someone who reacts | commands are in the operations guide, the schedule and the alerts are missing | operator |
| **must** | An independent security test | so far there were only internal reviews, most of them with AI tools | external company |
| should | Real payments, or remove the payment step | the connection point for a provider exists | developers, operator |
| should | E-mail about enquiries, proposals and contracts | today these notices appear on the platform only | developers |
| should | Checked CO₂ factors | four of thirteen come from published sources, the rest are example values | specialist |
| should | Agreement for the map, or own map server | the map loads its tiles from the free service OpenFreeMap | operator |
| should | Test with real companies of the region | operation, wording and the order of the steps are not tested with users outside the team | project team |
| later | Qualified electronic signature, document upload, several logins per site, several server processes | not needed for a pilot | developers |

## Rights and licences

**The rights are not settled.** The [licence notice](LICENSE) therefore reserves all rights. Before the project is passed on, sold or published under a licence, everyone who holds rights has to agree in writing:

- the authors of the code. The version history names `lu4k87`, `mk1`, `i-hars` / `Harsh` and `Sravanth Babu K`;
- the members of the project team who contributed design, texts, personas and requirements. The project proposal lists them; it is not in this package because it contains personal e-mail addresses;
- the university, if its rules give it rights in student projects.

Large parts of the code were written with AI assistants (Claude, GitHub Copilot). Have a lawyer assess what that means for the protection of the code.

| Component | Licence | What to do |
|---|---|---|
| npm packages of the running app | MIT, Apache 2.0, BSD, ISC, MPL 2.0; image library libvips LGPL 3.0 | keep the licence texts; none of them forces you to publish your own code as long as the packages stay unchanged |
| Fonts Inter and Syne | SIL Open Font License | free to use |
| Map: OpenFreeMap, OpenMapTiles, OpenStreetMap | attribution required | the map shows it – leave it in |
| District boundary: © GeoBasis-DE / BKG | attribution required | the map shows it – leave it in |
| Pictures and logos of the demo companies | own 3D renders and drawings | part of the rights above |

This list is an overview, not legal advice.

## What is in the package

| Place | Content |
|---|---|
| `README.md` | start on your own computer, pages, API, database, known limits |
| `docs/OPERATIONS.md` | server: setup, settings, updates, backup |
| `docs/FEATURES.md` | every feature with its rules and the decisions behind it |
| `docs/FRONTEND.md` | building pages |
| `docs/REPLICATION.md` | setting up another region |
| `docs/architecture.html` | architecture in pictures (German: `architecture.de.html`) |
| `CONTENT/` | requirements, page tree, personas and user scenarios of the project team from November 2026 – the planning; what was built is in `docs/FEATURES.md` |
| `src/`, `scripts/`, `drizzle/`, `demo/` | app, tools and tests, database migrations, browser demo |

Not included: passwords or keys (there are none in the files), the version history, internal notes and photos of the team.

## For developers

**Start:** [README “Run locally”](README.md#run-locally) – Node.js 24 and PostgreSQL 17, about five commands. Server: [operations guide](docs/OPERATIONS.md).

**Stack:** TypeScript, Next.js 16, React 19, Tailwind CSS 4, Better Auth, Zod, Drizzle ORM, PostgreSQL 17. One project holds pages and API: 42 pages, 69 API routes, 26 tables plus 4 for the login.

**How a request runs:** route (`src/app/api/`) → who is asking (`viewer.ts`) → valid input (`validation/`) → allowed (`dal/`, `access.ts`) → database. Business rules are pure functions in `src/server/domain/` with tests next to them. Read `src/app/api/offers/route.ts` first.

**Checks:** 564 unit tests and 733 end-to-end checks, all green on 15 December 2026.

```bash
npm run check      # types + unit tests
npm run e2e        # every function of the app against a fresh database, incl. login, mail, roles and the browser
```

`.github/workflows/ci.yml` runs them on GitHub at every push, together with the Docker setup and a restore of a backup.

**Where to connect what is missing**

| Task | Place |
|---|---|
| Real payment provider | second adapter for the interface in `src/server/payments/provider.ts`; states, idempotency keys and the signed webhook stay |
| More e-mails | `src/server/mail.ts`, texts in `src/i18n/mail.ts`; every business event is a row in the table `history` |
| Legal texts | `src/i18n/legal.ts`, then set `LEGAL_DRAFT` to `false` |
| Operator contact on `/help` | `contactText` in `src/i18n/platform.ts` |
| CO₂ factors | `scripts/seed/reference.mjs`, then `npm run db:seed` |
| Other map tiles | `src/components/map/live-map.tsx` |
| Several server processes | shared store for `src/server/attempt-limits.ts`, the photo limit in `dal/offer-photos.ts` and the login limit in `auth.ts` |

**Known limits**

- A taken username is visible at sign-up, and logging in afterwards tells whether an e-mail address is registered (limit of the login library).
- Matching compares at most 1,000 listings per request; beyond that it has to move into the database.
- An offer stays visible until its validity ends, also after its collection deadline.
- Lists show the newest 200 negotiations and exchanges.
- One login per company site.
- `vitest` stays on version 4: version 5 breaks the installation with npm 10.
