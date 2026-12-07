# Stage 1: Build workspace packages, Angular frontend, and NestJS API
FROM node:24-bookworm-slim AS builder

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@10.34.9

WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages ./packages
COPY apps ./apps
COPY prisma ./prisma
COPY source-material ./source-material

RUN pnpm install --frozen-lockfile
RUN pnpm --filter './packages/*' build
RUN npx prisma generate --schema=prisma/schema.prisma
RUN pnpm --filter @abhyas/web build
RUN pnpm --filter @abhyas/api build
# Compile seed script to JS for fast production startup without tsx
RUN npx tsc prisma/seed.ts --outDir dist-seed --module ES2022 --moduleResolution bundler --target ES2023 --esModuleInterop --skipLibCheck --typeRoots ./apps/api/node_modules/@types \
  && printf '{"type":"module"}\n' > dist-seed/package.json

# Stage 2: Production runtime image
FROM node:24-bookworm-slim AS runner

ENV NODE_ENV=production
ENV PORT=8080
ENV TZ=Asia/Kolkata
ENV DATA_DIR=/app/data
ENV BACKUP_DIR=/app/backups
ENV UPLOADS_DIR=/app/data/uploads
ENV DATABASE_URL="file:/app/data/abhyas.db"

RUN apt-get update && apt-get install -y --no-install-recommends tini curl && rm -rf /var/lib/apt/lists/*

# Create non-root user and empty writable directories before copying files
RUN groupadd -r abhyas && useradd -r -g abhyas -u 1001 abhyas \
  && mkdir -p /app/data/uploads /app/backups /app/content \
  && chown -R abhyas:abhyas /app

WORKDIR /app
COPY --chown=abhyas:abhyas --from=builder /app/package.json /app/pnpm-workspace.yaml /app/pnpm-lock.yaml ./
COPY --chown=abhyas:abhyas --from=builder /app/node_modules ./node_modules
COPY --chown=abhyas:abhyas --from=builder /app/packages ./packages
COPY --chown=abhyas:abhyas --from=builder /app/apps/api/package.json ./apps/api/package.json
COPY --chown=abhyas:abhyas --from=builder /app/apps/api/node_modules ./apps/api/node_modules
COPY --chown=abhyas:abhyas --from=builder /app/apps/api/dist ./apps/api/dist
COPY --chown=abhyas:abhyas --from=builder /app/apps/web/dist/web/browser ./apps/api/public-web
COPY --chown=abhyas:abhyas --from=builder /app/prisma ./prisma
COPY --chown=abhyas:abhyas --from=builder /app/source-material ./source-material
COPY --chown=abhyas:abhyas --from=builder /app/dist-seed ./dist-seed
COPY infrastructure/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh

RUN chmod +x /usr/local/bin/docker-entrypoint.sh

USER abhyas
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD curl -fsS http://localhost:8080/health || exit 1

ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["/usr/local/bin/docker-entrypoint.sh"]
