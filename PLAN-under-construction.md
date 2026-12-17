# Soffloppet: get soffloppet.se online with a static "under construction" page

Status: **plan only, nothing changed yet** (2026-12-13).
Sources:
- the Drive documents in `docs/` (copied 2026-12-13);
- a public DNS/HTTP check of the domain;
- the STRATO mails in Gmail: order confirmation and its attachment, activation, and
  domain configured (18-19 Nov 2026). The mail with login credentials was deliberately
  not read.

## STRATO package (from the order mail)

- **Product:** "STRATO Domänpaket .se", domain `soffloppet.se`. Active since 19 Nov 2026.
- **Price:** 0.50 kr/month for the first 12 months, then **7.50 kr/month**, paid yearly.
  Cancel online in the customer login at least 1 month before the term ends.
- **Includes:** 1 domain, **1 SSL certificate**, DNS settings (**A, AAAA, MX** are the ones
  listed), domain forwarding, 1 "digitalt visitkort" (one-page site), 5 subdomains.
- **No mailbox included.** The MX to `smtp.rzone.de` is just STRATO's default.
- **Name servers.** STRATO's FAQ says external name servers can be set:
  Domains → Domainverwaltung → ⚙ next to the domain → tab **DNS** → **NS-Record** →
  "Eigene Nameserver" (up to 4) → "NS-Record speichern".
  - **Blocked while** the domain has an own A, MX or SPF record, or DynDNS. Leave those at
    STRATO's defaults until the switch.
  - **DNSSEC** works only with STRATO's name servers. It is off now, good.
  - **Propagation:** up to 24 h.
  - **Checked in the customer login 2026-12-13:** the DNS tab for soffloppet.se shows
    *NS-post*, *A-post*, *AAAA-post*, *MX-post*, *TXT- och CNAME-poster* and *SRV-post*,
    each with an active "hantera". So the NS change is available. **Confirmed:** the NS-post dialog offers
    "STRATOs standardnamnserver" / "Egen namnserver". STRATO warns that its mail functions
    stop working with your own name servers, which doesn't matter here (no mailbox). TXT/CNAME are available too, which the
    order didn't list.

## Where things stand

| Item | Finding (2026-12-13) |
|---|---|
| Domain | **soffloppet.se** (the other candidates `.nu .com .eu`, soffmasterskapen.se and soffsportforbundet.se are not registered) |
| Registrar / DNS | STRATO: NS `shades12.rzone.de`, `docks16.rzone.de` |
| Web | A `217.160.0.138`, AAAA `2001:8d8:100f:f000::200`, `www` → apex. HTTP shows STRATO's **"Domain reserved"** page; **no HTTPS** (TLS fails) |
| Mail | MX `5 smtp.rzone.de` (STRATO). No SPF/DMARC TXT records |
| DNSSEC | **not active** (no DS at .se, no DNSKEY), so a name-server change can't break validation |
| Tooling here | no Node.js; `nodejs24` is in Leap's repo |

The technical spec (`docs/02-…`) has already chosen **Cloudflare Workers + static assets
(+ D1 later)**. The under-construction page should go on the same platform, so the domain,
HTTPS and deploy pipeline set up now carry over to the real app unchanged.

## Recommended route: Cloudflare (free plan), name servers moved from STRATO

Why not just STRATO hosting: the domain-only package probably has no web space or
certificate (to be confirmed in the order mail). Even if it does, everything would have to
move to Cloudflare later anyway.

Why move the name servers (rather than CNAME records only): Cloudflare Workers custom
domains and the apex `soffloppet.se` need the zone on Cloudflare. Partial/CNAME setup is a
paid feature, and an apex can't be a CNAME.

### Steps

1. ~~**Read the STRATO mail**~~ Done 2026-12-13, see "STRATO package" above.
   **Remaining for you:** in the STRATO customer login, check that the NS-Record dialog
   exists and is active for soffloppet.se (don't change anything yet).
2. **Mail on soffloppet.se.** The package has **no mailbox**, so nothing receives mail
   today. Recommended: on Cloudflare, publish no real MX. Instead add a "null MX"
   (`MX 0 .`), SPF `v=spf1 -all` and DMARC `v=DMARC1; p=reject;` so nobody can send
   mail pretending to be soffloppet.se. Revisit if you ever want @soffloppet.se
   addresses; Cloudflare Email Routing can forward them to Gmail for free.
   *Who: you decide, Claude prepares the records.*
3. **Create a Cloudflare account** (free) and add the site `soffloppet.se`. Check the
   imported records: drop STRATO's A/AAAA parking records, handle mail per step 2.
   Cloudflare then shows two name servers (`xxx.ns.cloudflare.com`). *Who: you (account and
   login are yours).*
4. **Change the name servers at STRATO** to Cloudflare's two: STRATO customer login →
   Domains → soffloppet.se → DNS / name server settings ("use external name servers").
   The .se registry usually picks this up within minutes to a few hours. Verify with
   `dig NS soffloppet.se`. *Who: you (STRATO login).*
   - **To confirm in STRATO's UI/mail:** that .se domains in this package allow external
     name servers (normally yes).
5. **Build the page** in `~/work/soffloppet/site/`. *Who: Claude.*
   - **Content:** one static `index.html` in Swedish: "Soffloppet – Svenska Soffsportförbundet",
     "0 meter", "Anmälan öppnar snart", a slogan, and a short note that the event is
     fictional/humour (the spec requires this to avoid misleading anyone).
   - **Look:** dark blue / white / light blue with a modern sans-serif (system fonts),
     as in the concept doc. Final colours come later from design steps 3-6; the
     mockups (A/B/C) are not decided yet.
   - **Constraints:** no external fonts, scripts, tracking or cookies, so no cookie
     banner is needed. WCAG AA contrast, mobile first.
   - **Extras:** favicon, `robots.txt`, a `_headers` file (CSP, Referrer-Policy
     `no-referrer`, X-Content-Type-Options), and a 404 page.
   - **Search engines:** decide whether to allow indexing now or `noindex` until launch.
6. **Deploy with Wrangler** (Workers static assets, the same tool the spec uses).
   *Who: Claude prepares, you log in.*
   - Install Node 24: `zypper in nodejs24`, one root step, explained and asked first.
   - `npx wrangler login` opens the browser, as `pmo`. This is a Cloudflare credential,
     so **not** for the `agent` user.
   - `wrangler.jsonc` with `assets.directory = "./site"`, then `npx wrangler deploy`.
     Test on the `*.workers.dev` URL first.
7. **Attach the domain:** custom domains `soffloppet.se` and `www.soffloppet.se` on the
   Worker, with a redirect from www to the apex (or the reverse; pick one).
   - Turn on "Always Use HTTPS".
   - HSTS later, once HTTPS is stable.
   - The certificate is automatic (Universal SSL).
8. **Verify** (Claude): `dig NS/A/AAAA`, `curl -I https://soffloppet.se` (200, valid cert,
   security headers), `http→https` and `www→apex` redirects, and mobile rendering.
9. **Put the code in git:** a private repo for `site/` + `wrangler.jsonc`.
   - The spec says GitHub + Actions.
   - Codeberg works too (the `codeberg-new-repo` skill and a credential helper are
     already set up).
   - Deploying from CI needs a Cloudflare API token as a CI secret; that can wait.
     Manual `wrangler deploy` is fine for a static page.

### Rough timing

- About 1 hour of hands-on work.
- The name-server switch is the only waiting step, usually less than a few hours for .se.

### Fallback if the package doesn't allow external name servers

Keep STRATO DNS, which only allows A/AAAA/MX here. Two options:
- **Quickest:** STRATO's included "digitalt visitkort" with the included SSL certificate.
  It's a one-page site built in STRATO's editor. Zero extra accounts, but limited design
  control, and everything moves again later.
- **A/AAAA to a static host that supports apex A records**, e.g. GitHub Pages (its published
  apex IPs). It provides HTTPS via Let's Encrypt. The later Workers app would then still
  need the name-server move, or a paid STRATO package that allows it.

Cloudflare Registrar can't take over the domain: it doesn't support `.se`.

### Rollback

Set STRATO's own name servers back (`shades12/docks16.rzone.de`). Nothing at STRATO is
deleted by this plan.

## Open decisions (yours)

- Mail: OK to lock the domain against spoofing (null MX + SPF/DMARC), since no mailbox exists?
- Keep the STRATO package after the first year at 7.50 kr/month? (Needed anyway: STRATO is
  the registrar.)
- Allow search engines now, or `noindex` until launch?
- Apex (`soffloppet.se`) or `www.` as the main address?
- Git hosting: GitHub (as in the spec) or Codeberg?
- Under-construction look: neutral concept palette now, or pick mockup A/B/C first?

## Progress log

- 2026-12-13: Cloudflare account created, zone `soffloppet.se` added (Free).
  - **Bot settings:** Search allowed, AI training blocked; Bot Preference Sync and
    "share insights" off.
  - **Imported STRATO records:** deleted 8 of them (A, AAAA, www/autoconfig CNAME,
    apex and wildcard MX, autodiscover SRV, `_domainkey` TXT).
  - **Zone now:** `MX 0 .` (null MX), TXT `v=spf1 -all`, `_dmarc` TXT
    `v=DMARC1;p=reject;` (kept from STRATO).
  - **Cloudflare name servers:** `jose.ns.cloudflare.com`, `opal.ns.cloudflare.com`.
  - Entered in STRATO (NS-post → Egen namnserver); **.se registry switched to Cloudflare the same evening.**
  - Site built in `site/` (90s retro style), Node 24 + Wrangler 4 installed, `wrangler.jsonc` ready.
  - **Next:** `npx wrangler login`, deploy to workers.dev, then attach custom domains.
