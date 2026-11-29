# Abhyas — Implementation Status

**Tagline:** Master the pattern. Master the problem.  
**Repository:** `axvrma/abhyas`  
**Status:** Complete (Local Docker Daemon Not Running for Live Image Build)  
**Started:** 2026-11-25

---

## Pre-Implementation Audit Summary

### 1. Repository State
- **Type:** Greenfield repository (`/Users/axvrma/Projects/abhyas` started empty).
- **Runtime:** Node `v24.15.0` LTS (`.nvmrc`), `pnpm@10.34.9`.
- **Stack Compatibility Verified:**
  - Frontend: Angular 21 LTS (`21.2.x` with `lucide-angular@1.0.0`, `@angular/cdk`, `@angular/pwa`), Tailwind CSS v4, Apache ECharts, lazy-loaded Monaco Editor.
  - Backend: NestJS 11, Prisma `6.19.3` (SQLite WAL + FTS5), Argon2id, HTTP-only session cookies + CSRF protection, Swagger/OpenAPI.

### 2. Source Material Audit (`source-material/`)
Authoritative public sources specified in the project brief were fetched and preserved unmodified inside `source-material/`:
- `source-material/curriculum-sheet.csv` — 669 lines from the Google Sheet (`gid=0`). Contains Days 1–89 (**Day 79 missing**, preserved as documented source gap).
- `source-material/grokking-patterns-readme.md` — 333 lines from `dipjul/Grokking-the-Coding-Interview-Patterns-for-Coding-Questions`. Contains all 28 numbered sections (27 `Multi-thread` and 28 `Miscellaneous` flagged as supplementary categories).
- `source-material/grokking-revision.md`, `grokking-summary.md`, `grokking-easy.md`, `grokking-medium.md`, `grokking-hard.md` — supplementary open markdown from the reference repository.

### 3. Identified Source Inconsistencies & Gaps
- **Missing Day 79:** Present in source sheet (`Day 78` jumps directly to `Day 80`). Represented explicitly as an editable source gap (`isGap: true`).
- **Phase Overlap (Day 15):** Handled cleanly while preserving Day 15 unit ordering.
- **CSV Formatting Quirks:** Day 17 and Day 49 header row sharing, embedded difficulty suffixes, source typos, and historical `"Done"` flags normalized cleanly.
- **Pattern & Week Count Discrepancies:** All 28 categories imported (`27` & `28` flagged supplementary). Weeks 1–13 mapped + Week 14 flagged as Abhyas-created consolidation week.
- **Multi-link & Unnamed Entries:** 9 rows flagged `needsReview: true` in `content/ingestion-audit.json`.
- **Source F (Personal 24-Concept List & Videos):** Left unfabricated; supported via Content Importer & Resource Manager.

---

## Milestones & Acceptance Criteria

- [x] **M0 — Repository Audit, Source Preservation & Workspace Foundation**
- [x] **M1 — Database Schema & Content Ingestion (P0)** — 690 source entries → 634 canonical problems, 56 merged duplicates
- [x] **M2 — Deterministic Learning & Analytics Engines (P0/P1)** — 10/10 Vitest unit tests passed
- [x] **M3 — NestJS Backend API & Security (P0/P1/P2)** — 5/5 API integration test suites passed
- [x] **M4 — Design System, Brand & Application Shell (P0)**
- [x] **M5 — Complete Frontend Modules (P0/P1/P2)** — Production Angular bundle built (`98.88 kB` initial transfer)
- [x] **M6 — Docker, Infrastructure & Documentation** — `Dockerfile`, `docker-compose.yml`, `docker-compose.ghcr.yml`, `abhyas-runner`, `.github/workflows/`, `README.md`, `CHANGELOG.md`, 16 `docs/*.md` files
- [x] **M7 — Verification**
  - [x] Playwright 21-journey E2E + responsive overflow (`1440/1280/1024/768/390/360px`) + light/dark visual audit + zero console errors (`1 passed`)
  - [x] Isolated SQLite `VACUUM INTO` backup & CLI restore verified (`abhyas-restore.ts --confirm`)
  - [x] `pnpm lint` (0 errors), `pnpm typecheck`, `pnpm build` passed
  - [ ] Live `docker build` / `docker compose up` — blocked locally because the Docker daemon socket is not running on the host machine
