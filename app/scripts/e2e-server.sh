#!/usr/bin/env bash
# Starts wrangler dev for the Playwright tests (playwright.config.ts → webServer).
# Uses its own throwaway local D1 in .wrangler/e2e-state, so the owner's dev data on
# 127.0.0.1:8787 is never touched. Local only: no Cloudflare account, nothing remote.
set -euo pipefail
cd "$(dirname "$0")/.."

STATE=.wrangler/e2e-state
PORT="${E2E_PORT:-8788}"
rm -rf "$STATE"
npx wrangler d1 migrations apply DB --local --persist-to "$STATE" >/dev/null
npx wrangler d1 execute DB --local --persist-to "$STATE" --file seed/mellandagsvilan-2026.sql >/dev/null
npx wrangler d1 execute DB --local --persist-to "$STATE" --file seed/varsloheten-2027.sql >/dev/null
npx wrangler d1 execute DB --local --persist-to "$STATE" --file seed/historiska-lopp.sql >/dev/null
# Keep the race open and running whatever today's date is, so the tests don't expire on 1 January.
npx wrangler d1 execute DB --local --persist-to "$STATE" --command \
  "UPDATE events SET starts_on = '2000-01-01', ends_on = '2099-12-31' WHERE slug = 'mellandagsvilan-2026'" >/dev/null
exec npx wrangler dev --ip 127.0.0.1 --port "$PORT" --persist-to "$STATE" --show-interactive-dev-session=false
