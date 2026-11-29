# Database Design

Abhyas uses **SQLite** managed by **Prisma ORM (`6.19.3`)** with `PRAGMA journal_mode = WAL` and `PRAGMA foreign_keys = ON`.

## Schema Highlights (`prisma/schema.prisma`)

- **Authentication & Preferences**: `User`, `Session`, `UserPreference` (timezone default `Asia/Kolkata`, theme, daily study minutes, diagnostic state).
- **Unified Knowledge & Problem Bank**:
  - `Problem` (unique canonical `slug`), `ProblemAlias`, `ProblemPattern`, `ProblemConcept`, `ProblemPrerequisite`
  - `Pattern` (28 categories), `Concept` (19+ modules), `ConceptPrerequisite`, `PatternConcept`
  - `Curriculum`, `CurriculumUnit`, `CurriculumItem` (Day 1–89 + Week 1–14)
  - `Collection`, `CollectionItem` (Google Must-Solve 20)
  - `Resource`, `ResourceAssociation` (YouTube, playlists, PDFs, articles, timestamped notes)
- **Execution, Mastery & Revision**:
  - `Attempt` (with `clientEventId` idempotency key, `verificationSource`, `isValidTiming`, `isFirstAttempt`)
  - `Solution`, `SolutionVersion`, `TestCase`
  - `MasteryRecord` (L0–L5 for `PROBLEM`, `CONCEPT`, `PATTERN`, `CURRICULUM_PHASE`)
  - `RevisionSchedule`, `RevisionAttempt`
  - `StudySession`, `DailyPlan`, `DailyPlanTask`
  - `Note`, `Mistake`, `Flashcard`, `FlashcardReview`
  - `Assessment`, `AssessmentAttempt`
- **Observability, Imports & Backups**:
  - `ActivityEvent` (stored in UTC with `localDateKey` in configured timezone and unique `dedupKey` preventing double-counting)
  - `ImportBatch`, `ImportRecord`
  - `IntegrationSetting` (AES-256-GCM encrypted secrets)
  - `BackupRecord`
- **Global Search**:
  - SQLite `FTS5` virtual table `global_search_fts` indexed across Problems, Patterns, Concepts, Notes, and Resources.

## Migrations & Non-Destructive Seeding

- Schema changes use `prisma migrate deploy` (never destructive push in production).
- `prisma/seed.ts` uses `upsert` operations and checks item counts before inserting curriculum rows, ensuring curriculum updates never reset personal progress.
