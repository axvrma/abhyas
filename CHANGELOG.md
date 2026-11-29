# Changelog

## [1.0.0] - 2026-11-25
### Added
- Monorepo architecture (`apps/web`, `apps/api`, `packages/*`) with pnpm workspaces and strict TypeScript.
- Normalized SQLite database (`WAL` + `FTS5`) via Prisma ORM with idempotent seeding of Source A (Days 1–89, Day 79 gap), Source B (all 28 categories), Source C (Weeks 1–13 + supplemental Week 14), Source D (Google Must-Solve 20), and Source E (19 Supplementary Algorithm Modules).
- Single-user Argon2id authentication, HTTP-only session cookies, CSRF protection, rate limiting, and CSP headers.
- Deterministic 7-mode adaptive daily planner, 6-level mastery framework (L0–L5) with decay, and spaced repetition engine (`1, 3, 7, 14, 30, 60, 90d`).
- GitHub-style rolling 12-month & yearly activity heatmap with `Asia/Kolkata` timezone accuracy, 7 metrics, and selected-day activity drawer.
- Practice workspace with lazy-loaded Monaco Editor, versioned solutions, custom test cases, scratchpad, and attempt verification tracking.
- 15 interactive step-by-step algorithm visualizers and manual dry-run table.
- Mistake journal (12 categories), SM-2 flashcards, Pattern Decision Assistant, and Interview/Diagnostic lab.
- Apache ECharts analytics dashboard with CSV/JSON exports and `Not Enough Data` guards.
- SQLite `VACUUM INTO` consistent backup service with `PRAGMA integrity_check`, retention cron, and CLI restore tool.
- Multi-stage Docker & Docker Compose deployment, optional isolated runner profile, PWA offline queue, and CI/CD workflows.
