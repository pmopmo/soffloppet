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
npm run db:seed:local    # seed Mellandagsvilan 2026 (safe to re-run)
npm run dev              # http://127.0.0.1:8787 (localhost only)
```
`npm run db:reset:local` deletes the local database and migrates and seeds it again.

## Checks
| Command | What it does |
|---|---|
| `npm run lint` | Biome lint and format check (`npm run format` fixes) |
| `npm run typecheck` | Checks that `worker-configuration.d.ts` is current (`wrangler types --check`), then `tsc` |
| `npm test` | Vitest inside workerd with a real local D1; migrations and seed are applied fresh for each test |
| `npm run build` | Bundles the Worker with esbuild into `dist/` (a local check; Wrangler bundles again at deploy) |
| `npm run check` | All of the above |

After changing `wrangler.jsonc`, run `npm run types` and commit `worker-configuration.d.ts`.

## Layout
```
src/index.ts      router, error handling
src/http.ts       response helpers, security headers, cache rules
src/domain/       pure logic (dates in Swedish time, registration window)
src/db/           D1 queries
src/routes/       page handlers
src/views/        HTML templating (auto-escaping) and the page layout
public/           static assets; styles.css holds all design tokens
migrations/       D1 migrations (wrangler d1 migrations)
seed/             seed data, one SQL file per event
tests/            Vitest tests (workerd + local D1)
```

## Adding an event
Copy `seed/mellandagsvilan-2026.sql`, change the IDs, slug, dates and classes, and run it with
`npx wrangler d1 execute DB --local --file seed/<file>.sql`. No code change is needed (FR-08).
Status `draft` hides an event, `open` accepts registrations until `ends_on` (Swedish time),
and `closed` stops registration early.

## Deployment (owner only)
This is not done from this repo by Claude Code. The steps are in `../PROGRESS.md`
("Manual steps for the owner").
