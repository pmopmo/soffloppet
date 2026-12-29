# Soffloppet app: deploy, backup and launch runbook

For the owner. Claude Code has no Cloudflare access and has run none of the commands that
touch Cloudflare below; everything here was only tested locally (see "What was tested locally").
Run all commands from `app/`.

## 0. Before the first deploy

Done or decided (2026-12-29): privacy text read, 90-day retention confirmed, PDFs and the gift
QR code checked in real viewers and on paper, diploma texts approved, `CONTACT_EMAIL` set to
`kontakt@soffloppet.se` for staging and production, www → apex redirect built, Vårslöheten 2027
seeded. Left:

1. **Rate Limiting binding.** _Resolved 2026-12-29: staging accepted both bindings on
   Workers Free._ Background: Cloudflare's docs still don't state a price (checked
   2026-12-29). A Workers **Free** account has no billing, so it can't be charged; the worst
   case is that the deploy is refused. Staging shows that. If it is refused, delete the
   `ratelimits` blocks of that environment in `wrangler.jsonc` (the app runs without them).
   Don't upgrade to Workers Paid for it without deciding to.
2. **Mailbox for kontakt@soffloppet.se** (Cloudflare Email Routing, free). The zone has a
   "null MX" today, so mail to the address would bounce. In the dashboard: _soffloppet.se →
   Email → Email Routing → Get started_.
   - Add your own mailbox as **destination address** and confirm the mail Cloudflare sends.
   - Create the **custom address** `kontakt@soffloppet.se` → forward to that mailbox.
   - Let the wizard **replace the DNS records**: it removes `MX 0 .` and the SPF
     `v=spf1 -all` and adds its own MX records and SPF. Keep the `_dmarc` record.
   - Test: send a mail to kontakt@soffloppet.se from another account.

   Until this works, the address on `/integritet` leads nowhere: set it up before production.
   _Done 2026-12-29: a test mail was forwarded and arrived._
3. **Vårslöheten dates:** seeded as **13–14 March 2027** (`seed/varsloheten-2027.sql`, a
   default). Change them in that file _before_ seeding production if you want other dates.

## 1. One-time setup

```sh
npm ci
npx wrangler login
npx wrangler d1 create soffloppet-app-staging
npx wrangler d1 create soffloppet-app-prod
```

_Done 2026-12-29: both databases exist (WEUR) and their IDs are in `wrangler.jsonc`._

Paste each printed `database_id` into `wrangler.jsonc` (`env.staging` and `env.production`;
the top-level all-zero ID is local-only and stays as it is). Then `npm run types` and
`npm run check`, and commit.

No secrets are needed: there are no API keys. `.dev.vars.example` explains this.

**Preflight:** `npm run preflight -- staging` (or `production`) checks the config for that
environment before every deploy: database ID, contact address, retention cron, logs without
tokens, rate limiters, routes, uncommitted changes. It reads files only and stops (exit 1) on a
blocking problem.

## 2. Staging

```sh
npm run check && npm run e2e
npm run preflight -- staging
npx wrangler d1 migrations apply DB --env staging --remote
npx wrangler d1 execute DB --env staging --remote --file seed/mellandagsvilan-2026.sql
npx wrangler d1 execute DB --env staging --remote --file seed/varsloheten-2027.sql
npx wrangler d1 execute DB --env staging --remote --file seed/historiska-lopp.sql
npx wrangler deploy --env staging
```

Staging is served on `soffloppet-app-staging.<your-subdomain>.workers.dev` only.
A brand-new Worker can answer 404 or Cloudflare "error code: 1042" for a couple of minutes
after its first deploy while it propagates (seen on 2026-12-29). Wait and retry before
debugging; act only if it persists.
Then go through the **acceptance checklist** (section 6) on staging.

## 3. Production and cut-over

```sh
npm run preflight -- production      # warns "No routes" here: that's expected before cut-over
npx wrangler d1 migrations apply DB --env production --remote
npx wrangler d1 execute DB --env production --remote --file seed/mellandagsvilan-2026.sql
npx wrangler d1 execute DB --env production --remote --file seed/varsloheten-2027.sql
npx wrangler d1 execute DB --env production --remote --file seed/historiska-lopp.sql
npx wrangler d1 time-travel info DB --env production     # note the bookmark
```

Launching after 31 December? The Mellandagsvilan seed can stay: it shows up only as a past
race, and the home page features Vårslöheten.

Cut-over (both hosts move from the placeholder Worker to the app):

1. **First**, in the Cloudflare dashboard (_Workers & Pages → `soffloppet` → Settings →
   Domains & Routes_), remove the custom domains `soffloppet.se` **and** `www.soffloppet.se`
   from the placeholder Worker `soffloppet` (since 2026-12-29 it holds both as custom domains;
   it is deployed from your own folder, outside this repo). A hostname can belong to only one
   Worker, so the app's deploy fails until both are removed. Expect a short gap until step 3.
2. In `app/wrangler.jsonc`, uncomment `routes` under `env.production` (both hosts).
3. `npm run preflight -- production` (now without the routes warning), commit, then
   `npx wrangler deploy --env production`.
4. Check `https://soffloppet.se/healthz` (says `ok`), that `https://www.soffloppet.se/` lands
   on `https://soffloppet.se/` (301), and that `http://` goes to `https://` (zone setting
   _SSL/TLS → Edge Certificates → Always Use HTTPS_: turn it on if it isn't). Then run the
   acceptance checklist once more, quickly.
5. Optional, later: HSTS (same page) once HTTPS has been stable for a while.

**Roll back:** `npx wrangler rollback --env production` for a bad app version; or move both
domains back to the placeholder Worker (dashboard), which is unchanged.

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
- [ ] `/integritet` shows kontakt@soffloppet.se, and a test mail to it reaches you.
- [ ] `https://www.soffloppet.se/lopp/mellandagsvilan-2026` redirects to the same page without www.
- [ ] The Vårslöheten 2027 race page and form work (`/lopp/varsloheten-2027`).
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

`npm run check` (lint, types, 115 tests on workerd + local D1 incl. rate limiting, deletion,
retention, cron, finish reports, the diploma and the gift QR code), `npm run pdf:samples`, `npm run db:restore-drill`, and a manual run on
`wrangler dev`. Not tested: anything on Cloudflare itself (real rate-limit counters, cron
timing, custom domain, Time Travel, remote export).
