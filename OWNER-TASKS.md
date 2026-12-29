# Soffloppet: tasks for the owner

Last updated: 2026-12-29. Things only you can do or decide. Tick them off here, or tell Claude
Code next session and it updates this file. The background for each item is in `PROGRESS.md`;
the commands are in `app/DEPLOY.md`.

## Before the first deploy (blocking launch)

- [ ] **Email Routing for kontakt@soffloppet.se.** The address is now on `/integritet`, but
      the zone has a null MX, so mail bounces until you set up Cloudflare Email Routing (free)
      and forward it to your mailbox. Steps: *DEPLOY.md §0.2.*
- [ ] **Vårslöheten dates.** Seeded as 13–14 March 2027 (my default). Change
      `app/seed/varsloheten-2027.sql` before seeding production if you want other dates, and
      read the race description there.
- [ ] **Rate limiter.** Still no official price (checked 2026-12-29). On Workers Free nothing
      can be charged; if staging refuses the binding, remove the `ratelimits` blocks.
      *DEPLOY.md §0.1.*
- [x] Privacy text read; 90-day retention confirmed (2026-12-29).
- [x] PDFs checked in real viewers and printed; gift QR code scanned (2026-12-29).
- [x] Diploma and "Målgång" texts and defaults approved (2026-12-29).

## Deploy (you run these; Claude Code has no Cloudflare access)

Run `npm run preflight -- staging|production` before each deploy; it stops on anything
missing. *DEPLOY.md §1.*

- [x] `wrangler login`; create the D1 databases `soffloppet-app-staging` and `soffloppet-app-prod`
      (done 2026-12-29, WEUR); IDs put into `app/wrangler.jsonc` by Claude (PR `chore/d1-ids`).
      *DEPLOY.md §1.*
- [ ] Staging: check, e2e, preflight, migrate, seed (3 files), deploy, then the acceptance
      checklist. *DEPLOY.md §2, §6.*
- [ ] Production: preflight, migrate, seed (3 files), note a Time Travel bookmark. *DEPLOY.md §3.*
- [ ] Cut-over: **first** remove the custom domains `soffloppet.se` and `www.soffloppet.se`
      from the placeholder Worker `soffloppet` (it holds both since 2026-12-29), uncomment `routes` in `env.production`, preflight, deploy; check `/healthz`, the
      www redirect and Always Use HTTPS; run the checklist again. *DEPLOY.md §3.*
- [ ] In launch week, look at the dashboard metrics: CPU per request (gift certificate with QR
      code is the heaviest, ≈1 ms measured locally), errors, daily limits, and that the daily
      cron trigger exists. *DEPLOY.md §6–8.*
- [ ] Delete your production test registrations through their private links.

## Git and CI

- [x] Git remote added (GitHub, public, protected `main`) and pushed (2026-12-29). No CI
      secrets are needed: CI only checks, it never deploys.
- [ ] Review and merge Claude's pull requests (Claude never merges).

## Decisions you may want to revisit (defaults are in place)

- [ ] **Organiser name on the live placeholder.** `site/index.html` (lines 23 and 102) still says
      "Svenska Soffsportförbundet". Claude Code must not touch `site/`. Change it yourself, or
      allow Claude to do it.
- [ ] **Gift field.** The optional form field is a *greeting* printed on the gift certificate
      (stored in `gift_recipient_name`), and the participant name is the person resting. Is
      that what you meant by "hälsnings-/mottagarnamn"? *PROGRESS.md, stage 2 decisions.*
- [ ] **Names limited to Latin letters** (the PDF font): emoji, Cyrillic, Chinese etc. are refused
      with a Swedish message. OK?
- [ ] **Deletion is permanent** (not a "cancelled" flag), and bib numbers are never reused. OK?
- [ ] **Design.** The look is still the interim concept palette. The design analysis
      (`docs/10`–`14`, steps 3–6) and the choice between mockups A/B/C are not done yet.

## Historical archive (only if/when you want the "Historiska resultat" page)

The page is not built and waits for your go-ahead. Before it goes public:

- [ ] **Review the image descriptions** in `content/historiska-lopp/bildbeskrivningar.json`
      (written by Claude as race commentary; used for the alt text).
- [ ] **arkiv-027** licence: check the State Library of NSW's "No known restrictions" terms.
- [ ] **Real people** named in joke results (e.g. Jane Morris, Fritz Lang, Thea von Harbou,
      Lauri Pihkala, Shirley Zwerus): OK to publish?
- [ ] **Private people, mostly children, possibly still alive** (arkiv-028 to 031): OK to show
      with joke reports?
- [ ] **arkiv-020** (risqué cabaret postcard) and **arkiv-006** (Lewis Carroll photo of a
      sleeping girl): do they fit the tone?
- [ ] Possible duplicate jokes between the alt text and the race reports.

## Next with Claude Code (when you come back)

Stages 1–4 are done, plus "results + diploma" from stage 5, the gift QR code, browser tests
and launch prep. The other stage 5 parts are open if you want them: a list of the year's races
on the home page (small; today only the next race is shown), public results with consent (needs moderation
and privacy decisions), accounts / returning participants (large; decision memo first). Other
options: the archive page (after the decisions above), the design choice, or fixes after your
staging test.
