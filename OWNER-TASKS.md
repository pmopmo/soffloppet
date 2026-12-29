# Soffloppet: tasks for the owner

Last updated: 2026-12-29. Things only you can do or decide. Tick them off here, or tell Claude
Code next session and it updates this file. The background for each item is in `PROGRESS.md`;
the commands are in `app/DEPLOY.md`.

## Before the first deploy (blocking launch)

- [ ] **Rate limiter price.** Check whether the Workers Rate Limiting binding is free on your
      plan. Neither its docs nor the Workers pricing page say so. If it isn't free, remove the
      `ratelimits` blocks in `app/wrangler.jsonc` (the app keeps working without them).
      *DEPLOY.md §0.*
- [ ] **Contact address.** Set `CONTACT_EMAIL` under `env.production.vars` (and staging if you
      want) in `app/wrangler.jsonc`. It's shown on `/integritet` for people who lost their link.
- [ ] **Privacy text.** Read `/integritet` (`app/src/routes/privacy.ts`) and add who runs the
      site if you want to be named.
- [ ] **Retention.** Confirm 90 days after the race ends (`RETENTION_DAYS`), or pick another number.
- [ ] **PDFs in real viewers.** Open start certificate, bib, gift certificate and diploma in Adobe
      Reader, Preview/iOS and Chrome, and do one black-and-white test print (the A5 bib is
      printed on A4 with "fit to page"). Sample PDFs: `cd app && npm run pdf:samples` →
      `app/dist/pdf-samples/`.

## Deploy (you run these; Claude Code has no Cloudflare access)

- [ ] `wrangler login`; create the D1 databases `soffloppet-app-staging` and `soffloppet-app-prod`;
      paste their IDs into `app/wrangler.jsonc`; `npm run types`; commit. *DEPLOY.md §1.*
- [ ] Staging: migrate, seed, deploy, then go through the acceptance checklist. *DEPLOY.md §2, §6.*
- [ ] Production: migrate, seed, note a Time Travel bookmark. *DEPLOY.md §3.*
- [ ] Cut-over: take `soffloppet.se` off the placeholder Worker, uncomment `routes` in
      `env.production`, deploy, check `/healthz`, run the checklist again. *DEPLOY.md §3.*
- [ ] In launch week, look at the dashboard metrics: CPU per request, errors, daily limits, and
      that the daily cron trigger exists. *DEPLOY.md §6–8.*
- [ ] Delete your production test registrations through their private links.

## Git and CI

- [ ] Add a git remote (GitHub, as approved) and push when you want CI to run. No CI secrets
      are needed: CI only checks, it never deploys.

## Decisions you may want to revisit (defaults are in place)

- [ ] **QR code on the gift certificate (new 2026-12-29).** Print a gift certificate and scan
      the QR code with your phone (iPhone camera and an Android phone if you can). It should open
      the private page. Samples: `app/dist/pdf-samples/gavobevis*.png`. Check the caption text.
- [ ] **Diploma and "Målgång" (new 2026-12-29).** Try it locally: register, report a finish
      on the private page, download the diploma (`app/dist/pdf-samples/diplom*.png` shows both
      versions). Check the jokes and the defaults: optional self-reported time; everyone gets a
      "Pågående" diploma once the race is over; every finisher is "Delad förstaplats"; no undo
      of a finish. *PROGRESS.md, stage 5 decisions.*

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

Stages 1–4 are done, plus "results + diploma" from stage 5. The other stage 5 parts are open if
you want them: several events per year (small), public results with consent (needs moderation
and privacy decisions), accounts / returning participants (large; decision memo first). Other
options: the archive page (after the decisions above), the design choice, or fixes after your
staging test.
