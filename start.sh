#!/bin/bash
# Starts the whole website on this computer: database, demo data (first time only), API and pages.
set -e
cd "$(dirname "$0")"
export PATH="$HOME/.local/node/bin:$PATH"
command -v node >/dev/null || { echo "Install Node.js 22.18 or newer first: https://nodejs.org"; exit 1; }
[ -f .env ] || cp .env.example .env
[ -d node_modules ] || npm ci
[ -d generated ] || npx prisma generate

if ! node --env-file=.env -e "require('net').connect(new URL(process.env.DATABASE_URL).port,'127.0.0.1').on('connect',()=>process.exit(0)).on('error',()=>process.exit(1))" 2>/dev/null; then
  npm run -s db:start &
  DB=$!
  trap 'kill $DB 2>/dev/null; wait $DB 2>/dev/null' EXIT
fi
for _ in $(seq 60); do npx prisma migrate deploy >/dev/null 2>&1 && break; sleep 1; done
npm run -s db:seed -- --if-empty

echo
echo "Website:  http://localhost:5173"
echo "Admin:    http://localhost:5173/admin   (sign-in details are in .env, SEED_ADMIN_...)"
echo "Press Ctrl+C to stop."
echo
npm run -s dev
