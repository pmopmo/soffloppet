# Soffloppet app: progress

Last updated: 2026-12-17. **Status: stage 1 planned, waiting for the owner's answers and approval.**
No application code has been written yet.

## Done
- `git init` and an import commit of the docs and placeholder site (local only, no remote).
- Read docs 01–04, skimmed 10–14 and the mockups.
- Checked spec v0.1 against the current Cloudflare docs and npm registry (2026-12-17). See below.

## Spec review against the platform today

| # | Spec says | What I found | Consequence / proposal |
|---|-----------|--------------|------------------------|
| 1 | Workers + static assets in one app | Supported. Assets are served **before** the Worker by default; `run_worker_first` (true or a path list) changes that. | Put only CSS/fonts/favicon in `public/`; all HTML is rendered by the Worker. No `run_worker_first` needed. |
| 2 | §4: prove concurrent bib allocation is safe "with D1's actual transaction/batch semantics" | `db.batch()` runs its statements **in one SQLite transaction, all or nothing**. `BEGIN`/`COMMIT` are **rejected** in both `batch()` and `exec()`. A D1 database has a single writer. | Allocate inside a single batch: `UPDATE bib_counters SET next = next + 1 … RETURNING`, then `INSERT` the registration using a subquery on the counter. Keep `UNIQUE(event_id, bib_number)` as a backstop. Test with many parallel requests against local D1. |
| 3 | §2/§6: PDF with pdf-lib in Workers | pdf-lib works in Workers (pure JS) but **has had no release since 2021** (1.17.1). **Workers Free gives 10 ms CPU per request.** Embedding a subset TTF font with fontkit will very likely go over that. | **Blocking question 1.** It affects stage 3, not stage 1, but it decides the architecture. |
| 4 | §5: rate limiting | The Workers Rate Limiting binding exists (`ratelimits` in wrangler.jsonc, period 10 or 60 s). The docs don't say it's free or GA. Its counters are per location and approximate. | Use it as best-effort protection. Verify the price before launch (owner, manual). Not needed in stage 1. |
| 5 | §9: integration tests against local D1 | `@cloudflare/vitest-pool-workers` is **deprecated** and renamed to **`@cloudflare/vitest-plugin`** (1.12, supports Vitest 4 and 5). `SELF` is replaced by `exports` from `cloudflare:workers`. Migrations are applied with `readD1Migrations` + `applyD1Migrations`. | Use `@cloudflare/vitest-plugin` + Vitest 5. Tests run on workerd + local D1 (real SQLite, no mocks). |
| 6 | §9: lint + type check in CI | TypeScript 7.0 (the native port) is `latest`, but **typescript-eslint supports only TS < 6.1**. | Default: **TypeScript 6.0.x** for `tsc --noEmit`, and **Biome** for lint and format (one dependency instead of ESLint + plugins). |
| 7 | §10: free-plan limits | Workers Free: 100,000 requests/day, 10 ms CPU/request. D1 Free: 10 DBs, 500 MB/DB, **50 queries per invocation**, Time Travel 7 days. | Fine for HTML and registration. Time Travel gives point-in-time restore for 7 days. On top of that, `wrangler d1 export` gives an SQL dump (stage 4). |
| 8 | §6: token in query string vs fragment + cookie | Both are possible. | Default: **token in the query string**, with `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, a strict CSP, no third-party resources and no URL logging. This is simpler, the PDF links just work, and there is no cookie, so no CSRF problem. Revisit if accounts come (doc 03). |
| 9 | §8: CI on GitHub Actions | There's no remote, and CLAUDE.md mentions GitHub *or* Codeberg. | **Blocking question 3.** |

Smaller notes:
- There is no web framework. The handful of routes in §6 fit a ~50-line router, which keeps dependencies few. Hono is the fallback if routing grows.
- Types: generate runtime types with `wrangler types` instead of depending on `@cloudflare/workers-types`.
- Docs 03/04 (passkeys, moderation with the OpenAI API) contradict the MVP (no accounts, no public names). As KICKSTART says, they stay out of scope. Doc 04's external moderation API would be a new paid third-party service anyway.
- §1 vs docs/01: the concept says "no database, PDF in the browser". Spec v0.1 replaces that with D1. I follow the spec.

## Blocking questions for the owner (max 5)

1. **PDF and the 10 ms CPU limit.** Server-side PDF with an embedded font probably won't fit Workers Free. Options:
   **(a)** generate the PDF **in the browser** (pdf-lib served as a static asset; the server only provides the registration data via the private link). This is free and was the original idea in docs/01, but PDFs can't be tested end to end as easily and need JS.
   **(b)** keep it server side and accept **Workers Paid (≈ 5 USD/month)**.
   **(c)** server side on Free, measure, and fall back to (a) if it's too slow.
   *Proposal: (c), measured early in stage 3, with no money spent without your approval.*
2. **Event status and dates.** Mellandagsvilan 2026 runs 26–31 Dec, and today is 17 Dec. Should registration be `open` already now (before the race starts) and close when it ends on the 31st? *Proposal: open from seeding until 31 Dec 23:59 Swedish time, then closed automatically by date, plus the `status` field as a manual override.*
3. **CI host.** GitHub Actions (as the spec says) or Codeberg/Forgejo Actions? *Proposal: GitHub Actions in `.github/workflows/`. It's mostly compatible with Forgejo if you switch later.*
4. **Race classes and styles.** Should the four classes from docs/01 (Soffmotionär, Soffelit, Ultravila, Sofflocket Extreme) be seeded as `race_classes`, with "Klassisk stil / Fristil" as a separate optional field? Or should style be ignored in the MVP? *Proposal: seed the four classes; add style as a nullable `style` column with values `klassisk`/`fristil`, selectable in the form in stage 2.*
5. **Where will the app live at launch?** As a separate Worker `soffloppet-app` that **replaces** the placeholder on soffloppet.se when it's ready (manual cut-over by you), or on a subdomain first? *Proposal: separate Worker, workers.dev/preview first; you move the custom domain at launch. This only affects stage 4 docs, not stage 1 code.*

If I don't hear otherwise, I'll use the proposals above.

## Implementation plan

### Stage 1 (this session after approval): scaffold, D1, tests, CI
1. `app/package.json`: wrangler, typescript 6.0, vitest 5, @cloudflare/vitest-plugin, @biomejs/biome. Scripts: `dev`, `db:migrate:local`, `db:seed:local`, `test`, `lint`, `typecheck`, `build` (`wrangler deploy --dry-run --outdir dist`, a local build only, no upload), `check` (all of them).
2. `app/wrangler.jsonc`: name `soffloppet-app`, `main: src/index.ts`, assets `./public` with an `ASSETS` binding, D1 binding `DB` (`soffloppet-app-dev`, placeholder `database_id` with a comment that the owner fills it in), `migrations_dir: migrations`, `workers_dev`/`preview_urls` off, `send_metrics: false`. `wrangler dev` on `127.0.0.1:8787`.
3. `migrations/0001_init.sql`: `events`, `race_classes`, `participants`, `registrations`, `bib_counters` exactly per §4, plus `idempotency_key` (unique per event) on registrations for §9's duplicate-POST protection. CHECK constraints for status, and NOT NULL/length limits.
4. `seed/mellandagsvilan-2026.sql`: the event (`mellandagsvilan-2026`, 2026-12-26 → 2026-12-31) with four classes and a bib counter. Idempotent (`INSERT OR IGNORE`), so it can be re-run (FR-08).
5. `src/`: `index.ts` (router), `views/layout.ts` (HTML escaping, the one place for styles/tokens, the fictional notice), `routes/home.ts`, `db/events.ts`. `public/styles.css` holds design tokens as CSS custom properties (dark blue/white/light blue, system sans-serif) so they can be swapped later.
6. Security headers from the start: CSP `default-src 'self'`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options`, plus a `/healthz` endpoint.
7. Tests (`tests/`, workerd + local D1): migrations apply, seed data is correct, the unique constraints hold, the home page returns 200 and Swedish HTML containing the event and the fictional notice, and the security headers are present.
8. `.github/workflows/ci.yml` at the repo root, with `working-directory: app`: `npm ci`, lint, typecheck, test, build.
9. Smoke test: `wrangler dev`, then `curl 127.0.0.1:8787/`.
10. `app/README.md`, `.dev.vars.example`. Update PROGRESS.md and commit.

### Stage 2 (outline): registration
Event page, form (server-side + HTML validation; the "I have the right to use this name" checkbox), POST with an idempotency key, bib allocation in one batch, a 256-bit token stored only as a SHA-256 hash, a confirmation page with the private link, `no-store`. Tests: validation, closed event, token access, and 50 parallel registrations giving unique bibs.

### Stage 3 (outline): PDF
Start certificate (A4), bib (A5/A4) and the gift variant, using an embedded open-licence font (e.g. Inter, OFL). Per question 1. Tests: `%PDF` header, MIME type, page size, åäö, long names.

### Stage 4 (outline): hardening and launch prep
Rate limiting, an accessibility pass, a privacy/retention page, deletion of a registration via the private link, a backup/restore runbook (Time Travel + `d1 export`), staging/prod environments in wrangler.jsonc, and a deploy runbook for the owner.

## How to run
Not applicable yet. It will be filled in after stage 1.

## Manual steps for the owner (later)
- Create the D1 databases (dev/prod) in Cloudflare and paste their IDs into `app/wrangler.jsonc`.
- Apply migrations remotely, deploy, and attach the domain. I am not allowed to do these.
- Add a git remote and push. Configure CI secrets only if CI should deploy (not planned).
