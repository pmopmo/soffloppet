# Soffloppet app: progress

Last updated: 2026-12-29. **Status: stage 4 done (2026-12-17); stage 5 part "results + diploma" done (2026-12-29). Launch prep done 2026-12-29. **Staging deployed by the owner 2026-12-29** (`be34b73`); production not yet. Claude Code cannot deploy.**

## Resume here (next session)
- **Inbox: handled up to #0006** (2026-12-29: #0001–0002 GitHub PR workflow, merged as PR #1; #0003 sync after merge; #0004 D1 IDs, merged as PR #2; #0005 staging deployed; #0006 Email Routing works).
- **Staging (2026-12-29):** the owner deployed `be34b73` to https://soffloppet-app-staging.soffloppet.workers.dev: migration 0001, the 3 seeds, deploy. The rate limiter bindings were **accepted on Workers Free** (REGISTER 10/60s, PRIVATE 60/60s). Smoke test fine (/healthz, home, both race pages, /integritet, 404s, security headers). For the first ~2 minutes some requests got 404 or "error code: 1042", then all 200: propagation of a new Worker; noted in DEPLOY.md §2, no action unless it recurs.
- **Staging acceptance checklist (DEPLOY.md §6), as reported by the owner:**
  - [x] `/integritet` shows kontakt@soffloppet.se, and a test mail to it reaches you (Email Routing tested 2026-12-29 17:36).
  - [ ] The rest, incl. the phone part: the owner is doing it next and reports back. Don't tick items without the owner's report.
- **D1 IDs (2026-12-29):** the owner created `soffloppet-app-staging` and `soffloppet-app-prod` (WEUR); their IDs are in `app/wrangler.jsonc`. `npm run preflight -- staging` passes with no blocking problems; production only warns about the commented-out routes (expected until cut-over). Merged as PR #2; staging is deployed (see above). Email Routing works (test mail arrived 2026-12-29).
- **Placeholder Worker:** `soffloppet` now holds `soffloppet.se` and `www.soffloppet.se` as custom domains and is deployed from the owner's own folder, outside this repo. DEPLOY.md §3 says to remove both domains from it first.
- **GitHub (2026-12-29):** the repo is on GitHub (public, `pmopmo/soffloppet`). All changes now go through a branch + PR; the owner merges. See CLAUDE.md "Hard rules".
- **Where things stand (2026-12-29):** spec stages 1–4 plus the stage 5 part "results + diploma" are done and committed. `cd app && npm run check` is green (115 tests), and `npm run e2e` is green (49 browser tests, 3 skipped). Launch prep is done; staging is deployed. What's left is the owner's: the staging acceptance checklist, then production and cut-over. No new migration: the `results` table from 0001 is used as it was.
- **The owner's to-do list is `OWNER-TASKS.md`** (launch blockers, deploy steps, decisions, archive questions). Ask the owner what's ticked off before starting new work. (On 2026-12-29 the owner chose the next stage without saying which tasks were done.)
- **Local state:** the local D1 holds the seed only (1 open race + 32 historical, no registrations). Start the dev server with `cd app && npm run dev` (http://127.0.0.1:8787).
- **Nothing is waiting on Claude.** Remaining stage 5 parts (several events per year, public results with consent, accounts) were offered on 2026-12-29; the owner picked only results + diploma. Other options: the archive page (after the archive decisions), the design choice, or fixes after staging.
- **Owner's working style so far:** short instructions; wants to *see* options rendered before choosing (the PDF samples page worked well); approves proposals in bulk; cares about the alt text and the jokes' tone.

## Done
- `git init` and an import commit of the docs and placeholder site (local only, no remote).
- Read docs 01–04, skimmed 10–14 and the mockups.
- Checked spec v0.1 against the current Cloudflare docs and npm registry (2026-12-17). See below.
- **Stage 1 (2026-12-17):** `app/` scaffold (TypeScript Worker + static assets + local D1),
  migration `0001_init.sql` (spec §4 + `style`, `idempotency_key`, `bib_counters`), seed for
  Mellandagsvilan 2026 with four classes, a Swedish home page with the fictional notice,
  `/healthz`, a 404 page, security headers, 19 tests on workerd + local D1, a CI workflow, and a README.
- **Historical races (2026-12-17, owner request):** the owner's archive (`content/historiska-lopp/`,
  32 fictional races from 1800–1967, with images and licences) is committed unchanged. It is loaded as
  seed and test data: `seed/historiska-lopp.sql` is generated from `soffloppet.json` by
  `npm run seed:generate`. The schema now holds historical events, results without a finishing
  time, fuzzy dates, and image credit and licence. 31 tests now (12 new).

- **Stage 2 (2026-12-17):** the event page `/lopp/:slug`, the registration form (GET/POST
  `/lopp/:slug/anmalan`), atomic start-number allocation, the private link and the confirmation
  page `/anmalan/:publicId?token=…`. 56 tests at the end of stage 2 (59 after the alt-text work).

- **Stage 3 (2026-12-17):** PDF start certificate (A4), bib (A5) and gift certificate (A4)
  behind the private link, using approach C (owner's choice): a prebuilt template plus a
  per-request text layer. 75 tests now.

- **Stage 4 (2026-12-17):** rate limiting, deletion via the private link, a privacy page,
  automatic retention, staging/production environments, a tested backup/restore drill, an
  accessibility pass and the owner's runbook `app/DEPLOY.md`. 88 tests now.

- **Stage 5, part "results + diploma" (2026-12-29, owner's pick):** a participant reports
  their finish through the private link (optional, self-reported time), and gets a diploma PDF.
  102 tests now.

## Stage 5 (part): results and diploma
### What is built
- **"Målgång" section on the private page** (`/anmalan/:publicId`), between the booking facts and the private link:
  - *Before the race's first day* (Swedish time): only "Loppet startar 26 december …"; no form.
  - *From the first day on*: status **Pågående**, plus a form with an optional finishing time (hours 0–999, minutes 0–59, digits only; both empty = "Ingen tid angiven"). Copy: "Du går i mål när du reser dig ur soffan … Sluttiden är frivillig och kontrolleras inte. Det orkar ingen."
  - *After a finish*: status **I mål** with the time, and the same form to correct it ("Spara ny sluttid").
- **`POST /anmalan/:publicId/malgang`**: token in the form body (like deletion), same-origin check, the private rate limiter. Success is a 303 back to the private page (`#malgang`). An invalid time re-renders the page with the error (422, values kept and escaped); before the start it returns 409; wrong or other tokens get the usual 404.
- **Storage:** one `results` row per registration (`status = 'finished'`, `duration_seconds` nullable), written with an upsert on `registration_id`. Event, participant and class are copied from the registration in the same statement. No migration: the table has existed since 0001. Deletion and the retention purge already removed results, and both are now tested with real results.
- **Diploma (`/anmalan/:publicId/diplom.pdf`, A4)** in the same template family and with the same approach (prebuilt template plus text layer). It shows the name, "har fullföljt" + race + date, class, style, bib, finishing time, "Placering: Delad förstaplats", and distance 0 meter. Small print: "Resultatet är självrapporterat och har inte kontrollerats av tävlingsledningen. Det orkar ingen." Signature, the "GODKÄND I EFTERHAND" stamp and the fiction footer.
- **Who gets a diploma:** anyone who reported a finish, plus **everyone once the race is over**. Those who never reported get the "still on the sofa" version: "befinner sig fortfarande i …", time "Pågående", placing "Ej fastställd". Before that, the diploma URL gives a private "Diplomet är inte klart än" 404.
- **Privacy page** updated: a finish report and time are stored; they're deleted with the registration.

### What is verified
- `npm run check` green: 102 tests (14 new: phase boundaries incl. Swedish midnight, time validation incl. non-ASCII digits, formatting, the form in every phase, 303/422/409/404/403 cases, the upsert keeping one row, the diploma's text layer for finished, no-time and Pågående, deletion and retention with results, the historical archive untouched). The diploma is in the PDF render test (parsed back with pdf-lib, A4) and in the "no slot ever overflows" test.
- `npm run pdf:samples`: two diploma samples (normal; long name + Pågående) validated with poppler, and I inspected the PNG renders. A long name wraps onto two lines without overlapping.
- On `wrangler dev`: register → page shows Pågående and the form → diploma 404 → bad time 422 → finish 303 → page shows "I mål · 26 tim 5 min" and the diploma link → diploma 200, and `pdftotext` shows the name, time and class. The dev log has paths only, no tokens. The test registration was deleted afterwards.
- **Not verified:** the diploma in Adobe Reader, Preview/iOS and Chrome, and on paper (same open item as the other PDFs).

### Decisions (defaults; the owner can change them)
- **Self-reported, optional time, never checked.** This matches docs/01 ("rekord som ingen orkar kontrollera"). There's no start time to measure from, and asking for one would be more admin than the joke needs.
- **Finish reporting opens on the first race day and never closes** (late reports welcome) until the retention purge removes the registration.
- **Everyone gets a diploma once the race is over**, as "Pågående" if they never got up. That uses docs/01's "Pågående" result.
- **"Delad förstaplats" for every finisher:** there are no rankings or public lists (FR-07), so the placing is a joke line on a private PDF only.
- **No "undo finish" button.** The time can be corrected or cleared, but the status stays "I mål". It's simpler, and a mistaken finish harms nobody. Deleting the registration is still possible.
- **Nothing public:** results appear only behind the private link and on the participant's own PDF. `publication_consent` stays unused.

## Launch prep (2026-12-29, owner: "förbered för publicering")
- **Owner's answers:** add Vårslöheten; contact address kontakt@soffloppet.se via Cloudflare Email Routing; www → apex; privacy text and retention, PDFs and QR code, and the diploma texts are all checked and approved.
- **Vårslöheten 2027** (`seed/varsloheten-2027.sql`, 13–14 March 2027 as a default, open from seeding, same four classes). No code change: the home page already features the next race that hasn't ended, so it switches by itself after 31 December. The seed is in `db:seed:local`, the tests, the e2e server and DEPLOY.md. **Fixed a hidden date bug in the tests:** the home page test expected Mellandagsvilan and would have failed from 1 January; the home tests now set their own dates.
- **`CONTACT_EMAIL = kontakt@soffloppet.se`** for staging and production. The zone has a null MX today, so the **owner must set up Email Routing** before production (steps in DEPLOY.md §0.2).
- **www → apex:** the Worker answers any `www.` host with a permanent redirect to the same path on the bare domain (301 for GET/HEAD, 308 for other methods, so a post keeps its body). Production `routes` (still commented until cut-over) now list both hosts. Static files are served before the Worker, so `www.…/styles.css` is served directly, not redirected; that's harmless. Tested.
- **Preflight (`npm run preflight -- staging|production`)**: reads `wrangler.jsonc` and stops (exit 1) on a placeholder D1 ID or, for production, a missing contact address. It also checks retention days, cron, invocation logs off, rate limiters, routes and uncommitted changes (warnings). Local only. Today it fails on exactly one thing per environment: the D1 IDs that only the owner can create.
- **Rate limiter price:** still not stated in Cloudflare's docs (checked 2026-12-29); a community answer says it works on Free at no charge. A Workers Free account has no billing, so the risk is a refused deploy, not a bill (my inference, not Cloudflare's statement). Staging will show it.
- **Cut-over runbook** updated: remove both hosts from the placeholder Worker, check the www redirect and *Always Use HTTPS*, HSTS later.

## Browser tests (Playwright, 2026-12-29, owner's request)
- **What:** `@playwright/test` (dev dependency) runs real **Chromium and Firefox**, each at desktop size and at a **390×844 mobile viewport** (4 projects; Chromium mobile also emulates touch). **No WebKit:** it lacks system libraries on the owner's machine. Browsers were installed with `npx playwright install chromium firefox`, without root (`~/.cache/ms-playwright`). Never `install-deps` or sudo on this machine.
- **Server:** the Playwright config starts `scripts/e2e-server.sh` (`webServer`), which builds a **fresh throwaway local D1** in `.wrangler/e2e-state` (migrations, both seeds, race dates moved to 2000–2099 so the tests don't expire on 1 January) and runs `wrangler dev` on **127.0.0.1:8788**. The owner's dev server (8787) and its data are untouched. Each test sends its own random `CF-Connecting-IP` (wrangler dev passes it to the rate limiter), so parallel tests don't share a visitor's limit.
- **Covered (13 tests × 4 projects, 49 run, 3 skipped):** home → race → form → confirmation (åäö, bib, private link field); server-side errors with the summary link moving focus to the field; the browser blocking an empty form; the three PDFs downloaded behind the link; reporting a finish (an invalid time, then a valid one) and downloading the diploma; deletion, with the link dead afterwards; a changed token giving the same 404; every public page with one h1, header/main/footer, the fiction notice in the footer and **no horizontal scrolling**; a visible focus ring on the first Tab (Chromium desktop only: Firefox's Tab-to-link depends on OS settings, and phones have no keyboard).
- **Proven to catch real bugs:** with the old Origin check put back temporarily, the registration test fails in all 4 projects.
- **Output:** screenshots (full-page for the public pages) and traces for every test in `app/test-results/` (gitignored, overwritten each run). Open a trace with `npx playwright show-trace app/test-results/<test>/trace.zip`.
- **CI:** a separate `e2e` job in `.github/workflows/ci.yml` installs the browsers with `--with-deps` (on the CI runner only) and uploads screenshots, traces and the HTML report as an artifact (kept 7 days).
- **Not covered:** WebKit/Safari and real phones (owner); the PDF viewers themselves (the tests only check the responses).

### Private link as QR code on the gift certificate (2026-12-29, owner's request)
- **Why:** the gift recipient couldn't report a finish or get the diploma: only the giver had the private link. The gift certificate now carries the link as a **QR code** (105 pt, about 37 mm) with the full link in small text underneath, and the caption "Skanna koden för att rapportera målgång och hämta nummerlapp och diplom. Den som har koden kan se, ändra och radera anmälan." Only the gift certificate gets it; the start certificate, bib and diploma don't (a test checks this).
- **Approved trade-off:** the paper is a key. Whoever holds it has the same rights as the giver (see, finish, delete). The confirmation page's gift line and the privacy page say so. No separate recipient link (more work; can come later).
- **Own QR encoder, `src/pdf/qr.ts`** (byte mode, error correction M, versions 1–10, up to 213 characters). I first used the `qrcode-generator` library, but its mask selection cost ~1.6 ms per PDF warm and 14–19 ms on the first calls (main thread, measured in Node), over Workers Free's 10 ms. The own encoder takes ~0.6 ms warm and ~3–5 ms on the first calls. **The Worker still has no npm runtime dependencies.** The modules are drawn as vector rectangles in the PDF's text layer (no image).
- **Verified:** an independent decoder (`jsqr`, dev dependency only) reads every version 1–10 at full and near-full capacity, and switches to the next version one byte later. The gift certificate fetched through the route has its rectangles rasterised and decoded to exactly the private link. `npm run pdf:samples` renders the samples with Ghostscript at 150 dpi and decodes them: production link (96 characters, version 6) and a long staging link (143 characters, version 8). On `wrangler dev`, the downloaded gift certificate decodes to the private link.
- **Not verified:** scanning with a real phone camera from a printout (owner), and real CPU on Cloudflare (dashboard; locally measured as above).

### Fix found by the owner in a real browser (2026-12-29)
- **Every form post from a real browser got 403** (registration, finish, deletion) since stage 2. Because our pages send `Referrer-Policy: no-referrer`, browsers send `Origin: null` on form posts, and the same-site check treated "null" as a foreign origin. Tests and curl smoke tests always sent a real Origin, so they missed it.
- **Fix (`isSameOriginPost`):** `Sec-Fetch-Site` decides when present (all current browsers send it, and the referrer policy doesn't affect it). Origin is only a fallback for old browsers, and "null" there counts as unknown, not foreign. A regression test sends the exact browser headers; smoke tests now do too.
- **Lesson:** nothing had been tested in a real browser until now (Claude has none). Worth having the owner click through each new flow.

## Stage 4: hardening and launch prep
### What is built
- **Rate limiting** (spec §5) with the Workers Rate Limiting binding: 10 registration posts and 60 private-page/PDF/delete requests per minute per visitor IP. Public pages and static files aren't limited (cheap, cached; asset requests are free). Swedish 429 page with `Retry-After: 60`. Counters are approximate and per Cloudflare location (documented by Cloudflare), so this is flood protection, not a quota. The IP is only the limiter key: never stored or logged. **A missing or failing binding never blocks visitors**, so the binding can be removed if it isn't free.
- **Deletion via the private link** (spec §5): a "Radera anmälan" section at the bottom of the confirmation page. POST with the token in a hidden field plus a required tick box; cross-site posts are refused. **Hard delete** of registration and participant in one transaction. Bib numbers are not reused.
- **Privacy page `/integritet`** (spec §5): what is stored and why, no cookies or tracking, the private link, retention, how to delete, Cloudflare as processor, rights and IMY. Linked from every footer and from the form. The contact address comes from `CONTACT_EMAIL` (empty locally, so the page says contact details come before launch).
- **Retention:** a daily cron job (`17 3 * * *` UTC) deletes registrations of races that ended more than `RETENTION_DAYS` (90) days ago, plus orphaned participants. The historical archive (results without registrations) is never touched.
- **Environments** in `wrangler.jsonc`: top level is local dev only; `env.staging` (Worker `soffloppet-app-staging` on workers.dev, its own D1) and `env.production` (Worker `soffloppet-app`, D1 `soffloppet-app-prod`, custom-domain route commented out until cut-over). Each environment repeats its bindings, vars and cron, because those aren't inherited.
- **Backup/restore:** `npm run db:restore-drill` exports local D1, restores it into an empty database, compares every table row by row and checks that migrations report nothing to apply. It's also in CI. `DEPLOY.md` covers Time Travel (7 days) and SQL exports for production.
- **Static-file headers:** `public/_headers` adds CSP, `X-Frame-Options`, `nosniff`, `CORP` to CSS/favicon/robots (Worker pages already had them). Checked on `wrangler dev`.
- **Accessibility pass:** contrast computed for every colour pair. **Two fixes:** the yellow focus ring (1.85:1 on white, below WCAG's 3:1) is now dark blue on light backgrounds and stays yellow on the dark header, and form-field borders went from 1.38:1 to 4.3:1. Structural check of every page type (home, race, form, form with errors, confirmation, privacy, 404): `lang="sv"`, exactly one h1, no skipped heading levels, every field labelled, header/main/footer landmarks, errors linked with `aria-describedby`. Native controls only, no JS.
- **`DEPLOY.md`** (owner runbook): pre-launch decisions, one-time setup, staging, production and domain cut-over with rollback, migration rules, backup/restore, the acceptance checklist (spec §12), the free-plan limits and monitoring.

### What is verified
- `npm run check` green: 88 tests (13 new: privacy page, deletion incl. wrong/other tokens and cross-site, bib not reused, retention boundaries, historical data untouched, cron handler, rate limits on both limiters, fail-open binding).
- Miniflare simulates the rate limiter, so the limits are tested for real locally. Other tests now send a random documentation-range IP each, so they don't share one visitor's limit.
- The restore drill passes (twice in a row, 137 rows, 8 tables).
- On `wrangler dev`: register → delete (without tick 422, with tick 200) → link and PDF 404; the 11th post within a minute gets 429; the local cron trigger runs the purge; the dev log contains no tokens.
- **Not verified (needs Cloudflare):** real rate-limit counters, cron timing, Time Travel, remote export, custom domain. Also no screen-reader or real-phone test; I could only check the HTML structure and contrast.

### Decisions (defaults; the owner can change them)
- **Retention: 90 days after the race ends** (`RETENTION_DAYS`). Long enough for printing after the holidays, short enough to be minimal.
- **Hard delete, not `cancelled_at`:** deletion should really remove the name. The `cancelled_at` column stays for a possible future "withdraw but keep the bib" feature.
- **A stale form re-posted after deletion creates a new registration** (new link, new bib). The deleted one stays deleted. Tested and accepted as harmless.
- **IP as the rate-limit key,** despite Cloudflare's advice against it, because anonymous visitors have no other identifier. The limits are generous for shared connections (schools, offices).
- **Exports are deleted within 7 days,** matching the privacy page's "gone within 7 days" promise.
- The intermediate commit "Rate-limit registration posts…" references route files added in the next commit. That's harmless for a local history, but that commit alone doesn't build.

## Stage 3: PDFs
### How (decision #1 resolved: option C, chosen by the owner after a benchmark)
- **Measured first:** generating with pdf-lib and the full Inter font took ≈60 ms of CPU per PDF (143 ms cold), 6× over Workers Free's 10 ms. The owner looked at six alternatives side by side and chose **C**.
- **C, how it works:** the whole design and the embedded font are built **once at build time** into three template PDFs (`npm run pdf:templates`, deterministic). Per request, `src/pdf/render.ts` appends only the personal text (name, bib, event, date, class, style, greeting) as a **PDF incremental update**: a new content stream with glyph IDs from the template's font, a new page-object revision, an xref section and a trailer. There is no PDF library and no font parsing at runtime.
- **Measured CPU (Node, same V8 engine):** median 0.03 ms, max 1.1 ms (first call) per PDF. Bundle 244 KB.
- **Font:** Inter (SIL OFL 1.1, no Reserved Font Name), subset with fonttools to Latin: Basic Latin, Latin-1, Latin Extended-A, typographic quotes and dashes, bullet, ellipsis, euro. That's 328 characters and 24 KB per weight. The originals and the licence are in `app/fonts/`. fonttools is a one-off tool, not a project dependency (`scripts/subset-fonts.sh`).
- **pdf-lib and fontkit are dev dependencies only** (template build and tests). The Worker has **no npm runtime dependencies**.
- **Layout:** each slot has a preferred size. Text that doesn't fit shrinks, and two-line slots (name, greeting) wrap at the most balanced space before shrinking below a minimum. A test checks that no slot ever overflows for any name. There's no kerning (layout tables were dropped in the subset); visually that's fine at these sizes.

### What is verified
- `npm run check` is green: 75 tests (14 new for PDFs).
- Every PDF is parsed back with pdf-lib in the tests: one page, A4 or A5 landscape size, `%PDF-` header, exactly one incremental update, and the decoded text layer contains the expected name, bib and class. Metadata has no personal data.
- All 328 supported characters render; a character the font lacks would print as "?" rather than crash, and the form prevents that case anyway.
- **HTTP:** the three PDFs need the same token check as the confirmation page (a shared `authorize()`). They're served `application/pdf`, `no-store`, `noindex`, `inline`, with a file name that holds only the bib number (`startbevis-12.pdf`). Wrong tokens, other people's tokens and unknown file names all get the same 404. The confirmation page links to all three.
- **Outside the tests:** `npm run pdf:samples` validates 7 samples with poppler (`pdfinfo`, `pdftotext`) and renders them with Ghostscript. I inspected the renders: normal and long names (wrapped onto two lines), a 60-character name with no spaces (shrinks to about 10 pt), a 5-digit bib, the gift certificate with and without a greeting, and Polish/Czech names (Łucja Šťastná). An end-to-end run through `wrangler dev` (register → download all three → `pdfinfo`/`pdftotext`, wrong token → 404) passed.
- **Not verified:** viewing in Adobe Reader, iOS/macOS Preview and Chrome's built-in viewer (only poppler, Ghostscript and pdf-lib were available), and printing on paper (black and white, A5 on A4). **Owner: please open the PDFs in your usual viewers and do one test print.**

### Decisions and changes
- **Stage 2 validation tightened:** names and greetings may only use characters the PDF font has. Others (emoji, Chinese, Cyrillic…) get a Swedish error naming the characters, e.g. "Namnet innehåller tecken som inte kan skrivas ut på startbeviset (🛋 王). Använd latinska bokstäver …". Before, emoji were allowed.
- **Bib in A5 landscape;** the confirmation page says to print it with "fit to page" on A4. Spec FR-06 allows A5 or A4.
- **Gift certificate is always offered** (also without a greeting). With a greeting it shows the greeting prominently.
- **The fictional organiser is now "Svenska Soffloppsförbundet" (owner's decision, 2026-12-17),** everywhere in the app: website header and fiction notice, PDF header band, PDF footers and PDF author metadata. (The owner first wrote "Soffloppsörbundet"; read as a dropped "f" and confirmed by the follow-up.) **Not changed:** the live placeholder `site/index.html` (off-limits per CLAUDE.md; the owner updates it on their next placeholder deploy if wanted), docs/01 and PLAN-under-construction.md were updated too (owner's request); the domain candidate soffsportforbundet.se in the plan is left as a historical fact.
- **Template changes need a rebuild:** a design change means `npm run pdf:templates` and a commit; CI checks this.

## Stage 2: what is verified
- `npm run check` is green: lint, type check, 56 tests, build.
- **Concurrency (spec §12):** 50 simultaneous registrations get bib numbers 1–50 with no duplicates or gaps, and the counter ends at 51. Ten simultaneous submissions of the *same* form create exactly one registration and use one number.
- **Private link:** the confirmation page needs the right token for that exact registration. A wrong token, another registration's token, a truncated token, no token and an unknown ID all get the *same* 404 page, with no names in it. Cancelled registrations are hidden. The token is never stored: a test scans every table for it. Only the SHA-256 is stored, compared in constant time.
- **Headers:** the form, error and confirmation pages send `no-store, private` + `X-Robots-Tag: noindex` + `Referrer-Policy: no-referrer`. The CSP allows no scripts at all.
- **Validation (FR-03):** a required name (NFC-normalised, whitespace collapsed, max 60 code points, the same unit SQLite counts; control, zero-width and bidi characters rejected); a required class from the event's list; optional style; an optional greeting (max 60); and a required "Jag har rätt att anmäla deltagaren med det här namnet". Errors are re-rendered in Swedish with an error summary linking to each field, `aria-invalid`, kept values (escaped) and status 422. The browser checks the same rules through `required`/`maxlength`, with no JavaScript.
- **Closed / draft / historical:** the form shows a "closed" page; a POST to a closed race gets 409 and stores nothing; drafts and historical slugs give 404. Registration closes automatically after the last race day.
- **Abuse basics:** cross-site POSTs (`Origin` or `Sec-Fetch-Site`) get 403; non-form bodies and bodies over 8 KiB get 413.
- **End-to-end smoke test** through `wrangler dev`: form → 303 → confirmation with bib 1; a wrong token gives 404. The `wrangler dev` log shows paths only, not the token in the query string.

## Stage 2: decisions (with reasons)
- **The form's token is the access token, and its hash is also the idempotency key.** The server stores only the token's hash, so a resubmitted form could otherwise not send the visitor back to their own link (the browser shows the *last* response). Each form page gets a fresh 256-bit token, which is why the form page itself is `no-store`. After a validation error the same token is kept, so a corrected resubmit is still one registration. If someone resubmits the same form with a changed name, they get the original registration; the confirmation page shows what's actually stored.
- **Start-number allocation:** one D1 batch with 4 statements: ensure the counter exists, insert the participant, increment the counter, then insert the registration with `bib_number = next_bib - 1` read from the counter in the same transaction. If two identical submissions race, the loser hits the UNIQUE key, the whole batch rolls back (no wasted number, no orphan participant), and it returns the winner's link. The 50-way test runs in one isolate against local D1. In production, safety rests on D1's documented behaviour (a batch is one SQLite transaction; one writer per database) plus the UNIQUE backstop.
- **The open/closed check runs just before the batch, not inside it.** A registration that starts in the last second before midnight on the closing day can still go through. That's an accepted, harmless edge case.
- **Gift field (FR-03 "hälsnings-/mottagarnamn"), my interpretation:** the participant name is the person resting (also when it's a gift). The optional field is a *greeting* for the gift print, e.g. "God jul, Anna! Från Erik". It's stored in `gift_recipient_name` (the spec's column name). Stage 3 uses it on the gift variant. **Tell me if you meant a recipient name instead.**
- **No JavaScript:** the private link is shown in a read-only text field to select and copy. A "Kopiera" button would need a script and a CSP change; that can come in stage 4 if wanted.
- **PDF links:** the confirmation page currently says the prints are being prepared. Stage 3 replaces that with the links.
- **Not done yet (stage 4, as planned):** rate limiting, cancelling a registration through the private link, the privacy page.
- **Smoke test data:** the local dev database was reset after the alt-text schema change, so it holds no registrations.

## Stage 1: what is verified
- `npm run check` is green locally: Biome lint, `wrangler types --check` + `tsc`, 19 Vitest tests, and the esbuild bundle.
- The tests run inside workerd against a real local D1, using the real migration and the real seed file. Every test starts from a freshly seeded database.
- Covered so far: seed content and idempotency; CHECK constraints (slug, status, dates); unique bib number and idempotency key per event; two people with the same name are allowed; **a D1 batch rolls back completely when one statement fails** (the basis for bib allocation in stage 2); Swedish date formatting; the registration window in Swedish time (closes at 31 Dec 23:59 CET); manual close and draft hiding; HTML escaping; home page content and security headers; 404, health check, 405.
- Smoke test through `wrangler dev` on 127.0.0.1:8787: `/` 200 with the event, dates, CTA and fictional notice; CSS, favicon and robots.txt served as assets; `/finns-inte` 404. It listens on 127.0.0.1 only.
- Historical seed: a test fails if `seed/historiska-lopp.sql` is out of date with `soffloppet.json`. All 32 entries round-trip exactly (åäö, é, ’, ”, the longest title at 36 characters). They are stored as `historical` + `closed` + retroactive + fictional. No entry has a finishing time. Every fuzzy-date form is covered (day, month, "Sommaren", year, year range, "Omkring", "X eller Y"), and the parser refuses unknown forms instead of guessing. The licence counts match the README, and only arkiv-027 is flagged `needs_owner_check`. The two "Damen i blått" are separate participants. Historical events can't be opened (CHECK constraint) and never show on the home page.
- After the change: local D1 reset, migrated and seeded (1 race + 32 historical); smoke test on 127.0.0.1:8787 OK.
- **Not verified:** the CI workflow has never run (there's no remote). It mirrors `npm run check`, which is green locally.

## Stage 1: decisions and deviations (with reasons)
- **The build uses esbuild, not `wrangler deploy --dry-run`.** The dry run uploads nothing, but it matches the project's ban on `wrangler deploy` (and so does `wrangler check startup`, which calls it internally). esbuild is the bundler Wrangler uses; `build` is a bundling check, and Wrangler bundles again at deploy.
- **Invocation logs are turned off** (`observability.logs.invocation_logs: false`). Workers Logs records each request's full URL, and the private link's token is in the query string (decision #8, spec §5). `console.error` logs are kept and never include URLs.
- **npm 11 blocks install scripts by default.** Only `esbuild` and `workerd` are allowed (`allowScripts` in `app/package.json`); Wrangler needs both.
- **Test isolation:** storage is shared between tests in a file, so `tests/setup.ts` empties and re-seeds the database before every test.
- **TypeScript 6.0.3 + Biome 2.6** (see table row 6). `worker-configuration.d.ts` is generated by `wrangler types` and committed; CI checks that it's current.
- **No `run_worker_first`.** Only CSS, the favicon and robots.txt live in `public/`; all HTML comes from the Worker. `robots.txt` disallows `/anmalan/` (private pages).
- **The home page features** the next event that hasn't ended, otherwise the latest past one. Drafts are never shown. The CTA links to `/lopp/:slug/anmalan`, which arrives in stage 2 (404 until then).
- **Design:** temporary concept palette, with tokens at the top of `public/styles.css`. Not a design decision.

### Historical races: data model decisions
- **Migration 0001 was amended in place, not followed by a 0002.** It had only ever been applied to the local dev database (no D1 exists in Cloudflare yet), and changing CHECK constraints in SQLite would need a full table rebuild. **From the first remote apply on, migrations are append-only.** After pulling this change, run `npm run db:reset:local`.
- **Historical races are events** with `kind = 'historical'`. The schema forces them to `status = 'closed'`, so they can never take registrations. `retroactive` and `fictional` are stored per event, and `source_ref` keeps the archive ID (`arkiv-001`…). `year` now allows 1800–2100.
- **Fuzzy dates:** `starts_on`/`ends_on` stay real ISO dates, covering the whole possible span ("Omkring 1879" → 1879-01-01…1879-12-31), so sorting and filtering work. `date_precision` (day/month/season/year/approximate) says how exact they are, and `date_label` holds the owner's text, which is what gets shown. Any precision other than `day` requires a label.
- **A new `results` table** (spec stage 5, prepared now because the archive needs it): one row per participant and event. `duration_seconds` is nullable ("Samtliga sluttider saknas"), `status` is ongoing/finished, there's a short report, and `registration_id` is NULL for historical entries.
- **A new `images` table:** local path (relative to `content/`), credit, licence, `license_url`, `source_url`, the original URL (provenance only, never hotlinked) and `review_status`. Any licence outside Public domain / CC0 / CC BY / CC BY-SA is set to `needs_owner_check`; that's only arkiv-027 ("No known restrictions"). In the JSON, `license_url` for public-domain images points to the Wikimedia source page, not a licence deed. It's stored as given.
- **One participant per entry,** even when names repeat (spec §4: never merge by name).
- **Image descriptions for alt text:** `content/historiska-lopp/bildbeskrivningar.json` holds one `medium` + `description` per image. **I wrote it after looking at each picture. It's a draft for the owner to review**; `medium` (e.g. "Färgträsnitt", "Tuschteckning") is my judgement. The seed generator merges it into `images.medium` and `images.description`, and refuses to run if an image lacks a description or the file names an unknown ID. Migration 0001 was amended once more (still local-only); run `npm run db:reset:local`.
- **Nothing is shown publicly yet.** Images stay in `content/` and aren't served. The "Historiska resultat" page waits for the owner's approval (README in the archive).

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

**Decision 2026-12-17:** the owner approved all five proposals above as stated.

## Implementation plan

### Stage 1 (this session after approval): scaffold, D1, tests, CI
1. `app/package.json`: wrangler, typescript 6.0, vitest 5, @cloudflare/vitest-plugin, @biomejs/biome. Scripts: `dev`, `db:migrate:local`, `db:seed:local`, `test`, `lint`, `typecheck`, `build` (esbuild bundle; see deviations), `check` (all of them).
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
Rate limiting, an accessibility pass, a privacy/retention page, deletion of a registration via the private link, a backup/restore runbook (Time Travel + `d1 export`), staging/prod environments in wrangler.jsonc, and a deploy runbook for the owner. The remote seed now has two files (the race and the historical archive).

### Later, only after the owner approves it: "Historiska resultat" archive page
Serve the downsized images as static assets (copied from `content/` at build time, never hotlinked). Show the "påhittat" notice. Hold back any image with `review_status = 'needs_owner_check'` until the owner has checked it. Results without a time are shown as "Godkänd i efterhand" or similar (copy to be decided).
- **Captions: race content only (owner's decision, 2026-12-17).** The text under an image is the race: date, title, participant, number, report. No credit or licence there.
- **Attribution in a "Bildkällor" list** at the bottom of the page, one entry per race number (01–32): medium, credit, licence (linked to `license_url` where it's a licence deed) and a "Bildkälla" link to `source_url`. CC BY/BY-SA allow attribution "in any reasonable manner based on the medium", and a same-page credits list meets that. Public-domain images need no attribution but are listed for consistency. *This replaces the archive README's "next to every image" rule; the README itself is left unchanged.*
- **Alt text (owner's requests):** `imageAltText()` in `src/domain/images.ts` starts with the pretend race, **explicitly marked as made up** so it can't be mistaken for the real facts about the picture, followed by the image type, date, credit and a short description of what it shows. **The description is written as deadpan race commentary (owner's choice), but every race term points at something really in the picture** (the footstool as prize podium, the teapot as drink station, the toy animals as spectators), so the description stays accurate for blind visitors. Example: "Påhittat lopp 01, ”Paris Open”, med Madame Récamier. Målning, 1800, Jacques-Louis David. Madame Récamier i vit tävlingsdräkt håller ledningen barfota på en schäslong … Fotpallen står redo som prispall och ljusstaken som målstolpe." (214–344 characters, test limit 350). Left out: the race report (it's in the visible caption, which screen readers read too, so it would be heard twice), licence names and URLs (in the Bildkällor list).

## How to run (local)
```sh
cd app
npm install
npm run db:migrate:local && npm run db:seed:local   # or: npm run db:reset:local
npm run dev        # open http://127.0.0.1:8787
npm run seed:generate   # after content/historiska-lopp/soffloppet.json changes
npm run check      # lint, type check, tests, build
npm run db:restore-drill   # backup + restore test (local D1)
npm run pdf:samples        # sample PDFs + PNG previews in dist/pdf-samples/
npm run e2e:install        # once: Playwright's chromium + firefox (no root, no webkit)
npm run e2e                # browser tests on 127.0.0.1:8788 with a throwaway D1
                           # screenshots + traces: test-results/ ; one browser: npx playwright test --project=firefox-mobile
```
More details are in `app/README.md`.

## Risks and open points
- **PDF CPU on the real platform:** measured locally (0.03 ms median). The first real measurement happens after the owner deploys. `wrangler dev` doesn't enforce the 10 ms limit.
- **Price of the Rate Limiting binding:** neither the binding docs nor the Workers pricing page state it (checked 2026-12-17). The owner checks before launch. The app works without it.
- **Upgrades:** pdf-lib is unmaintained, but it's now only used at build time and in tests. TypeScript 7 / typescript-eslint compatibility doesn't matter (we use Biome), but TS stays on 6.0 until Wrangler's types are confirmed on 7.
- **`compatibility_date` is 2026-12-01.** Bump it on purpose, not automatically.
- **Real people in the archive (for the owner to decide before the archive page is published):** some entries name real people in a joke result, e.g. Jane Morris, Fritz Lang and Thea von Harbou, Lauri Pihkala and Shirley Zwerus. Some may still be alive or have living close relatives. Spec FR-07 (no public names without consent) is written for registrations, not for editorial content, but it's worth a deliberate decision. Nothing is published in stage 1.
- **Noticed while describing the images (for the owner, before the archive page is published):**
  - **arkiv-029–031** (Gullers, 1953–55) and **arkiv-028** (1946) are photos of identifiable private people, mostly children, who may well be alive today. They're shown with joke reports. That's legal under the licences, but it's worth a conscious yes, like the real-people note above.
  - **arkiv-020** (Maud d'Orby, c. 1910–17) is a risqué cabaret-style postcard: a plumed headdress, bare shoulders and stockings. Check that it fits the "serious organiser, humour only in the text" tone.
  - **arkiv-006** is a Lewis Carroll photograph of a young girl sleeping, wrapped in cloth, with bare shoulders. Carroll's photographs of children are a sensitive subject for some audiences. Worth a deliberate decision.
- **Share-alike images** (arkiv-029–032): the copies are already downsized, which counts as an adaptation, so they stay under the same CC BY-SA licence. That's recorded per image.
- **Name length:** max 60 characters (the default, since there was no answer). Long names get tested in the PDF in stage 3.
- **Token in browser history:** the private link (with token) ends up in the visitor's browser history and in any bookmark. That's inherent to the approved design (decision #8). The warning on the confirmation page covers it.

## Manual steps for the owner
Everything that needs Cloudflare is in **`app/DEPLOY.md`**: decisions before launch, creating the staging and production databases, migrations, seeding, deploying, the domain cut-over, backups, and the acceptance checklist.

Before launch, in short:
- Check that the Rate Limiting binding is free on your plan, or remove it (see DEPLOY.md §0).
- Set `CONTACT_EMAIL`, read the privacy text, and confirm the 90-day retention.
- Open the PDFs (now including the diploma) in your viewers and do a test print.
- Read the diploma and "Målgång" texts (tone check).
- Archive page (not built): decide on arkiv-027's licence and the real/private people and images listed under risks.
- ~~Add a git remote and push~~ Done by the owner (2026-12-29): GitHub, public, protected `main`. No CI secrets are needed (CI doesn't deploy).
