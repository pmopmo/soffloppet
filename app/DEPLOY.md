# Soffloppet app: deploy, backup and launch runbook

For the owner. Claude Code has no Cloudflare access and has run none of the commands that
touch Cloudflare below; everything here was only tested locally (see "What was tested locally").
Run all commands from `app/`.

## 0. Before the first deploy (decisions and checks)

| #   | What                                                                                                                                                                                                                                                                                                          | Why                                      |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| 1   | **Check that the Workers Rate Limiting binding is free on your plan.** The docs page doesn't state a price or plan. If it isn't free, delete the two `ratelimits` blocks per environment in `wrangler.jsonc`: the app then runs without rate limiting (it never blocks visitors when the binding is missing). | No paid services without approval.       |
| 2   | **Set `CONTACT_EMAIL`** in `env.production.vars` (and staging if you like). Shown on `/integritet` for people who lost their private link.                                                                                                                                                                    | Spec §5: deletion contact before launch. |
| 3   | **Read `/integritet`** (the privacy text, `src/routes/privacy.ts`). It says Cloudflare processes the data for us, retention is `RETENTION_DAYS` (90) after the race ends, and backups disappear within 7 days. Add who runs the site if you want to be named.                                                 | It's your promise to visitors.           |
| 4   | Retention: 90 days after the race (`RETENTION_DAYS`). Change it if you prefer.                                                                                                                                                                                                                                | Default chosen by Claude.                |
| 5   | Open the PDFs in Adobe Reader, Preview/iOS and Chrome, and do one black-and-white print (A4 start certificate and diploma, A5 bib fitted to A4).                                                                                                                                                              | Not possible to test here.               |

## 1. One-time setup

```sh
npm ci
npx wrangler login
npx wrangler d1 create soffloppet-app-staging
npx wrangler d1 create soffloppet-app-prod
```

Paste each printed `database_id` into `wrangler.jsonc` (`env.staging` and `env.production`;
the top-level all-zero ID is local-only and stays as it is). Then `npm run types` and
`npm run check`, and commit.

No secrets are needed: there are no API keys. `.dev.vars.example` explains this.

## 2. Staging

```sh
npx wrangler d1 migrations apply DB --env staging --remote
npx wrangler d1 execute DB --env staging --remote --file seed/mellandagsvilan-2026.sql
npx wrangler d1 execute DB --env staging --remote --file seed/historiska-lopp.sql
npx wrangler deploy --env staging
```

Staging is served on `soffloppet-app-staging.<your-subdomain>.workers.dev` only.
Then go through the **acceptance checklist** (section 6) on staging.

## 3. Production and cut-over

```sh
npx wrangler d1 migrations apply DB --env production --remote
npx wrangler d1 execute DB --env production --remote --file seed/mellandagsvilan-2026.sql
npx wrangler d1 execute DB --env production --remote --file seed/historiska-lopp.sql
npx wrangler d1 time-travel info DB --env production     # note the bookmark
```

Cut-over (the domain moves from the placeholder Worker to the app):

1. In the Cloudflare dashboard, remove the custom domain `soffloppet.se` from the placeholder
   Worker (the one deployed from the repo root).
2. In `app/wrangler.jsonc`, uncomment `routes` under `env.production`.
3. `npx wrangler deploy --env production`
4. Check `https://soffloppet.se/healthz` (says `ok`) and run the acceptance checklist once
   more, quickly.

**Roll back:** `npx wrangler rollback --env production` for a bad app version; or move the
domain back to the placeholder Worker (dashboard), which is unchanged.

The production Worker is named `soffloppet-app`, the same name as the top-level local config,
so `wrangler dev` without `--env` never touches it: local dev uses only local D1.

## 4. Migrations, safely

- Migrations are **append-only once applied remotely**: never edit `migrations/0001_init.sql`
  after the first remote apply; add `0002_….sql` instead.
- Always: `npm run check` → apply to **staging** → test → note a Time Travel bookmark for
  production (`time-travel info`) → apply to production.
- D1 runs each migration file in a transaction; a failing migration leaves the database as it
  was.

## 5. Backup and restore

**Time Travel (always on, free):** any point in the last 7 days (Workers Free; 30 on paid).

```sh
npx wrangler d1 time-travel info DB --env production
npx wrangler d1 time-travel restore DB --env production --bookmark=<bookmark>
npx wrangler d1 time-travel restore DB --env production --timestamp=<unix-seconds>
```

Restore **overwrites the database in place** and prints a bookmark for the state before the
restore, so a restore can itself be undone.

**SQL export (before risky changes):**

```sh
npx wrangler d1 export DB --env production --remote --output backups/prod-$(date -u +%Y%m%dT%H%M%SZ).sql
```

- Exports contain names: keep them out of git (`backups/` is ignored) and **delete them within
  7 days**, the same promise as on `/integritet`. An export may briefly hold up requests to
  the database, so run it at a quiet time.
- Restore from an export into a **new, empty** database, check it, then point production at it:

```sh
npx wrangler d1 create soffloppet-app-prod-restore
npx wrangler d1 execute soffloppet-app-prod-restore --remote --file backups/prod-….sql
# check row counts, then put the new database_id under env.production and deploy
```

Don't apply migrations to the restored database first: the dump already contains the schema
and the `d1_migrations` table. The local drill (`npm run db:restore-drill`) proves this:
export → restore into an empty database → every table identical row by row → migrations
report nothing to apply. CI runs the drill on every push.

## 6. Acceptance checklist (spec §12), on staging and after cut-over

- [ ] On a phone: home → race page → register (name with åäö) → confirmation page.
- [ ] The private link opens the registration in another browser; changing one character in
      the token gives "Anmälan hittades inte".
- [ ] Download start certificate, bib and gift certificate: open and print one (A4/A5, black and white).
- [ ] Report a finish with a time on the private page: status "I mål", the diploma downloads
      and shows the time. (Only possible while the race is on or afterwards.)
- [ ] Print the gift certificate and scan its QR code with a phone: it opens the private page.
- [ ] Two registrations from two devices at the same time get different bib numbers.
- [ ] Delete a test registration through its link: the link and PDFs stop working.
- [ ] `/integritet` shows your contact address.
- [ ] No names visible anywhere public (home, race page).
- [ ] The footer's "fictional" notice is visible on every page and on the PDFs.
- [ ] `/healthz` says `ok`.
- [ ] Dashboard → Workers → soffloppet-app → Metrics: CPU time per request well below 10 ms
      (PDF routes measured locally at about 0.03 ms).
- [ ] Dashboard → Triggers shows the daily cron (`17 3 * * *`, UTC).
- [ ] Delete the test registrations (through their links) after testing in production.

## 7. Running costs and limits (Workers Free, checked 2026-12-17)

| Resource               | Free limit         | Expected use                                                                    |
| ---------------------- | ------------------ | ------------------------------------------------------------------------------- |
| Worker requests        | 100,000 / day      | Static files (CSS, favicon) don't count: asset requests are free and unlimited. |
| CPU                    | 10 ms / request    | Pages and PDFs far below (PDF ≈0.03 ms measured).                               |
| D1 rows read / written | 5 M / 100k per day | A registration writes 4 rows.                                                   |
| D1 storage             | 5 GB total         | A registration is well under 1 KB.                                              |
| Time Travel            | 7 days             |                                                                                 |

When a daily Free limit is reached, requests fail until the next day (UTC) instead of costing
money. Watch the dashboard metrics in launch week.

## 8. Monitoring

- `/healthz` checks the Worker and the database (returns `ok`).
- Workers Logs keep `console.error` / `console.log` lines only (`retention_purge <count>`,
  `unhandled_error <name> <message>`); invocation logs (with URLs and tokens) are off.
- An external uptime monitor for `/healthz` would be a new third-party service: your call.

## What was tested locally

`npm run check` (lint, types, 110 tests on workerd + local D1 incl. rate limiting, deletion,
retention, cron, finish reports, the diploma and the gift QR code), `npm run pdf:samples`, `npm run db:restore-drill`, and a manual run on
`wrangler dev`. Not tested: anything on Cloudflare itself (real rate-limit counters, cron
timing, custom domain, Time Travel, remote export).
