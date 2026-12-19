#!/usr/bin/env bash
# Pelayan terasing untuk e2e: pangkalan data lokal baharu setiap larian (tidak menyentuh data dev anda).
set -euo pipefail
export WRANGLER_SEND_METRICS=false
STATE=.wrangler/e2e-state
rm -rf "$STATE"
npx vite build >/dev/null
npx wrangler d1 migrations apply DB --local --persist-to "$STATE" >/dev/null
node scripts/dev-seed.ts >/dev/null
npx wrangler d1 execute DB --local --persist-to "$STATE" --file .wrangler/dev-seed.sql >/dev/null
exec npx wrangler dev --port 8788 --ip 127.0.0.1 --persist-to "$STATE" --var APP_ORIGIN:http://127.0.0.1:8788
