#!/usr/bin/env sh
set -eu

mkdir -p "${DATA_DIR:-/app/data}" "${UPLOADS_DIR:-/app/data/uploads}" "${BACKUP_DIR:-/app/backups}"

echo "[abhyas] Applying database migrations..."
npx prisma migrate deploy --schema=/app/prisma/schema.prisma

if [ "${ABHYAS_SEED_ON_START:-true}" = "true" ]; then
  echo "[abhyas] Running idempotent curriculum seed..."
  node /app/dist-seed/seed.js
fi

echo "[abhyas] Starting NestJS server..."
exec node /app/apps/api/dist/main.js
