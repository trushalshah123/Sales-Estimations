#!/usr/bin/env bash
# Start command for the hosted demo (Render): apply migrations, seed on first
# deploy, then start the API. Runs from mobile_app-backend/.
set -euo pipefail

npx prisma migrate deploy
npx tsx prisma/seed-if-empty.ts
exec node dist/main.js
