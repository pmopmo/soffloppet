# Soffloppet app

The registration app for Soffloppet, a fictional 0-metre race. It runs on Cloudflare Workers
with static assets and D1. The spec is `../docs/02-teknisk-specifikation-v0.1.md`; the project
status is in `../PROGRESS.md`.

## Prerequisites

- Node.js 24 and npm 11.
- No Cloudflare account is needed for local development or tests.

## Local development

```sh
npm install              # install scripts are allowed only for esbuild and workerd (see allowScripts)
npm run db:migrate:local # create the local D1 schema (.wrangler/state)
npm run db:seed:local    # seed Mellandagsvilan 2026, Vårslöheten 2027 + 32 historical races (re-runnable)
npm run dev              # http://127.0.0.1:8787 (localhost only)
```
`npm run db:reset:local` deletes the local database and migrates and seeds it again.

Before a deploy, `npm run preflight -- staging|production` checks the config.
Deploying, staging/production, backups and the launch checklist: **[DEPLOY.md](DEPLOY.md)**
(for the owner; nothing here deploys).

## Checks

| Command             | What it does                                                                                    |
| ------------------- | ----------------------------------------------------------------------------------------------- |
| `npm run lint`      | Biome lint and format check (`npm run format` fixes)                                            |
| `npm run typecheck` | Checks that `worker-configuration.d.ts` is current (`wrangler types --check`), then `tsc`       |
| `npm test`          | Vitest inside workerd with a real local D1; migrations and seed are applied fresh for each test |
| `npm run build`     | Bundles the Worker with esbuild into `dist/` (a local check; Wrangler bundles again at deploy)  |
| `npm run check`     | All of the above                                                                                |

**Browser tests:** `npm run e2e:install` once (Playwright's chromium + firefox; no root, no
webkit), then `npm run e2e`. They start their own `wrangler dev` on 127.0.0.1:8788 with a
throwaway D1 (`scripts/e2e-server.sh`) and test desktop and a 390×844 mobile viewport.
Screenshots and traces go to `test-results/` (gitignored). They're not part of `npm run check`.

Also: `npm run db:restore-drill` (backup and restore test against local D1, run in CI),
`npm run db:backup:local` (SQL dump to `backups/`, git-ignored), `npm run pdf:samples`.

After changing `wrangler.jsonc`, run `npm run types` and commit `worker-configuration.d.ts`.

## Layout

```
src/index.ts      router, rate limits, error handling, daily retention cron
src/ratelimit.ts  best-effort per-visitor rate limiting
src/http.ts       response helpers, security headers, cache rules
src/domain/       pure logic (dates in Swedish time, registration window, results/finish time)
src/db/           D1 queries
src/routes/       page handlers
src/views/        HTML templating (auto-escaping) and the page layout
public/           static assets; styles.css holds all design tokens
migrations/       D1 migrations (wrangler d1 migrations)
seed/             seed data (historiska-lopp.sql is generated, don't edit it)
scripts/          seed generator for the historical archive
tests/            Vitest tests (workerd + local D1)
```

## Routes

| Route                              | What it does                                                             |
| ---------------------------------- | ------------------------------------------------------------------------ |
| `GET /`                            | Home page with the featured race                                         |
| `GET /lopp/:slug`                  | Event page (races only; drafts and historical entries give 404)          |
| `GET /lopp/:slug/anmalan`          | Registration form (private: carries the future access token)             |
| `POST /lopp/:slug/anmalan`         | Validates, allocates a bib atomically, then 303 to the private link      |
| `GET /anmalan/:publicId?token=…`   | Private confirmation page (`no-store`, `noindex`)                        |
| `POST /anmalan/:publicId/malgang`  | Reports (or corrects) the finish with an optional time (token in body)   |
| `GET /anmalan/:publicId/:file.pdf` | startbevis, nummerlapp, gavobevis, diplom (diplom after finish/race end) |
| `POST /anmalan/:publicId/radera`   | Deletes the registration for good (token in the form body + ticked box)  |
| `GET /integritet`                  | Privacy, retention and deletion policy                                   |
| `GET /healthz`                     | Health check (queries D1)                                                |

Registration posts (10/min) and everything under `/anmalan/` (60/min) are rate-limited per
visitor with the Workers Rate Limiting binding (`src/ratelimit.ts`). A daily cron job deletes
registrations `RETENTION_DAYS` (90) after their race ended.

## PDFs

The PDFs (start certificate, bib, gift certificate, diploma) are a prebuilt template plus a
per-request text layer (no PDF library at runtime):

- `fonts/`: Latin subsets of Inter (OFL, `fonts/OFL.txt`); originals in `fonts/source/`.
  Rebuild with `scripts/subset-fonts.sh` (needs fonttools, see the script header).
- `npm run pdf:templates`: draws the three designs in `scripts/build-pdf-templates.mjs` and writes
  `src/pdf/templates.generated.ts`. Deterministic; CI fails if it is out of date. Run it after
  changing a design or the fonts.
- `src/pdf/render.ts`: appends name, bib, event etc. as a PDF incremental update.
- `src/pdf/qr.ts`: a small QR encoder (byte mode, level M, versions 1–10) for the private link
  on the gift certificate, drawn as vector rectangles. Tests decode it with `jsqr` (dev only).
- `npm run pdf:samples`: writes sample PDFs to `dist/pdf-samples/`, validates them with
  poppler and renders PNG previews with Ghostscript if installed, and measures CPU per PDF.

Names may only contain characters the embedded font has (Latin incl. åäö, see
`SUPPORTED_CHARS`); the form rejects others with a clear message.

## Adding an event

Copy `seed/mellandagsvilan-2026.sql`, change the IDs, slug, dates and classes, and run it with
`npx wrangler d1 execute DB --local --file seed/<file>.sql`. No code change is needed (FR-08).
Status `draft` hides an event, `open` accepts registrations until `ends_on` (Swedish time),
and `closed` stops registration early.

## Historical races

`../content/historiska-lopp/soffloppet.json` is the owner's archive of 32 fictional races,
1800–1967. After changing it, run `npm run seed:generate` to rewrite `seed/historiska-lopp.sql`
(a test fails if you forget). They're stored as `kind = 'historical'` events, always `closed`,
with a result without a finishing time and an image record holding credit and licence. Fuzzy
dates keep the original text in `date_label`. Nothing from the archive is shown on the site yet.
The licence rules for showing images are in `../content/historiska-lopp/README.md`.

## Deployment (owner only)

This is not done from this repo by Claude Code. The steps are in `../PROGRESS.md`
("Manual steps for the owner").
