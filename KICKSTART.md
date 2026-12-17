# Kickstart: Soffloppet MVP, stage 1

Read `CLAUDE.md` first (standing rules), then this file.

## Background
Soffloppet is a free, fictional "0-metre race": a parody of Swedish fun-run culture with
maximum administrative seriousness and minimal physical activity. Visitors sign up for
free, get a unique start number and download a printable start certificate (PDF).
- **Live today:** the domain soffloppet.se is on Cloudflare. The owner deploys a static
  "under construction" page from `site/`.
- **Your job:** build the real application in `app/`, locally.

## Read, in this order
1. `docs/01-koncept-och-ideer.md`: concept, tone, race classes, rules.
2. `docs/02-teknisk-specifikation-v0.1.md`: **the spec**. Pay special attention to §11
   (stages), §12 (acceptance criteria) and §13 (instructions to Claude Code).
3. `docs/03-…` and `docs/04-…`: drafts. They're context only, not in MVP scope unless the
   spec says so.
4. Skim `docs/10`–`14` and `designforslag-html-mockups/`. The design isn't decided.

## Task for this session
Do what spec §13 asks, **for stage 1 only** (§11: repo, Wrangler config, D1
schema/migrations, seed data, local dev environment, and CI config):

1. **Review the spec critically** against Cloudflare Workers + static assets + D1 as they
   are *today*. Check current docs and Wrangler's behaviour; don't rely on memory.
2. List **at most five blocking questions**. For everything else, propose sensible
   defaults.
3. Write a **short implementation plan** for stage 1 (and a rough outline of stages 2–4)
   in `PROGRESS.md`.
4. **Stop and wait for the owner's answers and approval** before writing application
   code.

After approval, the work for stage 1:
- **Scaffold:** set up `app/` (TypeScript Worker + static assets, local D1), migrations,
  seed data for one event "Mellandagsvilan 2026" (26–31 December) with the race classes
  from docs/01, and tests that run against local D1 / Wrangler's test environment (not
  mocked SQL).
- **CI:** a workflow file for lint, type check, tests and build. It can't run yet (no
  remote); just make it correct.
- **Smoke test:** a home page that renders through `wrangler dev`.
- **Hand-off:** commit, update `PROGRESS.md` (how to run, what's verified, risks, manual
  steps for the owner), and stop.

## Environment
- **Tools:** Node.js 24 and npm are installed system-wide. Install project dependencies
  with `npm install` (internet access works). git is available, with no remote.
- **No access:** no browser or display, no sudo, no cloud credentials (see `CLAUDE.md`).
- **Previews:** the owner previews in their own browser at `http://127.0.0.1:8787`.

## First commands
```
git init -b main && git add -A && git commit -m "Import Soffloppet docs and placeholder site"
```
Then start reading.
