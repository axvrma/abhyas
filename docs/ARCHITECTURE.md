# Architecture Overview

Abhyas is structured as a **single-container modular monolith** optimized for low-footprint homelab self-hosting, operational simplicity, and offline-capable execution.

## Workspace Layout

```text
abhyas/
├── apps/
│   ├── web/              # Angular 21 standalone SPA + Signals + Tailwind v4 + Monaco + ECharts + PWA
│   └── api/              # NestJS 11 REST API + Prisma + SQLite WAL/FTS5 + Static Angular hosting
├── packages/
│   ├── shared-types/     # Canonical TypeScript contracts & enums
│   ├── design-tokens/    # CSS light-dark() design tokens & semantic status colors
│   ├── learning-engine/  # Deterministic 7-mode planner, L0-L5 mastery, spaced repetition, decision tree
│   ├── analytics-engine/ # Timezone-aware heatmap calendar & evidence-backed analytics
│   └── content-importer/ # Multi-format parsers, canonical deduplication, ingestion audit
├── content/              # Normalized JSON snapshots & ingestion-audit.json
├── source-material/      # Authoritative local source exports
├── prisma/               # Normalized SQLite schema, migrations, idempotent seed
├── infrastructure/       # Docker entrypoint, isolated code runner, CLI restore tool
├── tests/e2e/            # Playwright 21-journey E2E & responsive visual audit
└── docs/                 # Engineering & operations documentation
```

## Runtime Topology

1. **Core Container (`abhyas:1.0.0`)**:
   - NestJS listens on port `8080`, exposes `/api/*`, `/health`, `/ready`, `/api/docs` (Swagger), and serves the compiled Angular SPA from `apps/api/public-web`.
   - SQLite runs in `WAL` mode (`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;`) with an `FTS5` virtual table (`global_search_fts`) for sub-millisecond global search.
2. **Optional Isolated Code Runner (`abhyas-runner`)**:
   - Separate Docker Compose profile (`runner`). Runs non-root with `read_only: true`, `cap_drop: ALL`, CPU/memory/PIDs limits, and temporary filesystem cleanup. Never shares the main database or secrets.
3. **Optional AI Mentor (`ollama` or OpenAI-compatible)**:
   - Separate Docker Compose profile (`ai`) or external API configured opt-in in Settings. Core readiness (`/ready`) never depends on AI availability.
