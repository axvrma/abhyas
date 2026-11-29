# Testing & Verification

## Test Suites
- **Unit Tests (`pnpm test:unit`)**: Vitest suites for `@abhyas/learning-engine`, `@abhyas/analytics-engine`, and `@abhyas/content-importer` (mastery L0-L5 + decay, spaced repetition, 7-mode planner, timezone-accurate heatmap, honest analytics denominators, cross-source deduplication).
- **API Integration Tests (`pnpm --filter @abhyas/api test`)**: NestJS + Supertest suite against isolated SQLite verifying `/health`, `/ready`, Argon2id setup/login, CSRF protection, cross-curriculum progress sync, idempotent attempt dedup, import preview/confirm/rollback, and `VACUUM INTO` backup + `PRAGMA integrity_check`.
- **End-to-End & Responsive Visual Audit (`pnpm test:e2e`)**: Playwright suite running against the production NestJS + Angular server across 21 user journeys, light/dark modes, and viewports (`1440px`, `1280px`, `1024px`, `768px`, `390px`, `360px`).
- **Backup Recovery Verification**: Tested via `infrastructure/backup/abhyas-restore.ts` on an isolated temporary database directory.
