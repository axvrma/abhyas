# Abhyas — Personal Engineering Mastery OS

> **Master the pattern. Master the problem.**  
> *Discipline over motivation. Mastery over completion.*

Abhyas is a private, self-hosted Data Structures & Algorithms (DSA) learning and senior engineering interview preparation operating system built by [axvrma.com](https://axvrma.com).

Instead of functioning as a static problem checklist, Abhyas unifies fragmented spreadsheets, pattern roadmaps, notes, mistake journals, spaced repetition, algorithm visualizations, timed blind interviews, and evidence-based analytics into one cohesive single-container workspace.

---

## Core Capabilities

- **Unified Canonical Problem Bank**: Deduplicates 690 source entries across 4 curricula/collections into **634 canonical problems** (with 56 merged cross-source duplicates), preserving provenance, aliases, and source ordering.
  - **Source A**: Original Day 1–89 DSA curriculum across 12 structured phases (**Day 79** preserved explicitly as an editable source gap).
  - **Source B**: All **28 Pattern Library** categories (categories 27 `Multi-thread` and 28 `Miscellaneous` flagged as supplementary).
  - **Source C**: **14-Week Pattern Mastery Roadmap** (13 documented pattern weeks + Week 14 Abhyas-created consolidation & mock interview week).
  - **Source D**: **Google Must-Solve 20** curated collection (clearly labeled as a user-provided preparation collection).
  - **Source E**: **19 Supplementary Algorithm Modules** (Big-O, Prefix Sum, Difference Array, Binary Search on Answer, Quickselect, Monotonic Queue, Sweep Line, 1D/2D/Unbounded/State Machine/Interval/String/Bitmask DP, LIS & LCS, Segment Tree, Fenwick Tree, KMP, Rabin-Karp).
- **Evidence-Based 6-Level Mastery Framework (L0–L5)**: Separates solution comprehension (`L1`) and hinted solves (`L2`) from unassisted independent solves (`L3`), delayed retention (`L4`), and verified mastery (`L5`), with automatic decay when revisions fail.
- **Deterministic 7-Mode Daily Planner**: Generates explainable daily missions (`15–240` min) without requiring AI across `Guided`, `Curriculum`, `Pattern Mastery`, `Interview`, `Revision`, `Recovery`, and `Custom` modes.
- **GitHub-Style Activity Heatmap**: Rolling 12-month & yearly calendar with 7 switchable metrics, `Asia/Kolkata` (configurable) timezone day boundaries, streak tracking, keyboard navigation, and clickable day activity drawers.
- **Practice Workspace**: Lazy-loaded Monaco Editor (TypeScript/JavaScript/Python), saved code versions, pseudocode & dry-run scratchpad, custom test cases, edge-case checklist, and verification source tracking.
- **15 Interactive Algorithm Visualizers + Manual Dry-Run Table**: Real step-by-step algorithm execution states for Two Pointers, Sliding Window, Binary Search, Sorting, Stack, Linked List Reversal, Tree BFS/DFS, Graph BFS/DFS, Dijkstra, Union Find, Fibonacci DP, 0/1 Knapsack, and LCS.
- **Spaced Repetition, Mistake Journal & Flashcards**: Adaptive intervals (`1, 3, 7, 14, 30, 60, 90` days), 12 mistake categories with recurrence tracking, and SM-2 flashcards.
- **Interview & Diagnostic Lab**: First-run 9-topic diagnostic, Blind Practice (hiding pattern/difficulty tags), Pattern Recognition drills, Complexity quizzes, and configurable timed Mock Interviews.
- **Analytics & Data Ownership**: Apache ECharts visualizations with explicit denominators, `Not Enough Data` guards, CSV/JSON exports, multi-format Content Importer (CSV/XLSX/JSON/Markdown/Google Sheet/YouTube) with preview & rollback, and SQLite `VACUUM INTO` consistent backups.

---

## Screenshots

| Dashboard (Light) | Dashboard (Dark) |
| :---: | :---: |
| ![Dashboard Light](docs/screenshots/01-dashboard-light.png) | ![Dashboard Dark](docs/screenshots/07-dashboard-dark.png) |

| Practice Workspace (Monaco) | Algorithm Visualizer |
| :---: | :---: |
| ![Practice Workspace](docs/screenshots/05-practice-workspace.png) | ![Algorithm Visualizer](docs/screenshots/04-algorithm-visualizer.png) |

---

## Architecture Overview

- **Frontend (`apps/web`)**: Angular 21 standalone components, Signals, Angular CDK, Tailwind CSS v4, Apache ECharts, lazy-loaded Monaco Editor, Lucide icons, installable PWA with privacy-aware offline draft queue.
- **Backend (`apps/api`)**: NestJS 11 REST API, OpenAPI/Swagger (`/api/docs`), Prisma ORM (`6.19.3`), SQLite in `WAL` mode + `FTS5` global search (`Cmd/Ctrl + K`), Argon2id password hashing, HTTP-only session cookies + CSRF tokens, Helmet CSP, and scheduled backups.
- **Shared Engines (`packages/*`)**: `@abhyas/shared-types`, `@abhyas/design-tokens`, `@abhyas/learning-engine`, `@abhyas/analytics-engine`, `@abhyas/content-importer`.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/DATABASE.md](docs/DATABASE.md).

---

## Local Development Setup

Requirements: Node `>= 22.20` (tested on `24.15.0` LTS via `.nvmrc`) and `pnpm@10.34.9`.

```bash
cp .env.example .env
pnpm install
pnpm --filter './packages/*' build
npx prisma generate --schema=prisma/schema.prisma
npx prisma migrate deploy --schema=prisma/schema.prisma
pnpm prisma:seed

# Build Angular & NestJS, then start unified server on http://localhost:8080
pnpm --filter @abhyas/web build
pnpm --filter @abhyas/api build
pnpm --filter @abhyas/api start
```

For hot-reload development: run `pnpm dev` (API on `:8080`) and `pnpm dev:web` (Angular proxy on `:4200`) in separate terminals.

---

## Docker Deployment (Homelab / Portainer)

Create persistent storage on an **ext4/xfs/btrfs Linux filesystem** (never store active SQLite databases on NTFS/exFAT):

```bash
sudo mkdir -p /opt/abhyas/data /opt/abhyas/backups
sudo chown -R 1001:1001 /opt/abhyas/data /opt/abhyas/backups

export SESSION_SECRET="$(openssl rand -hex 32)"
docker compose up -d --build
```

Default ports & endpoints:
- Host port: `8460` → Container port: `8080`
- Local domain: `http://abhyas.verma` (via Pi-hole + Nginx Proxy Manager)
- External domain: `https://abhyas.axvrma.com` (HTTPS + authentication required)
- Health & Readiness: `GET /health`, `GET /ready`

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), [docs/PORTAINER_SETUP.md](docs/PORTAINER_SETUP.md), and [docs/NGINX_PROXY_MANAGER.md](docs/NGINX_PROXY_MANAGER.md).

---

## First-Run Instructions

1. Navigate to `http://localhost:8080` (or your configured domain).
2. Complete the **First-Run Owner Account Setup** form (there are no default credentials). Public registration is automatically locked once initialized.
3. Run or skip the 9-topic **Diagnostic Assessment** to calibrate your recommended starting point.

---

## Backup & Disaster Recovery

- Automated daily backups run via cron (`0 2 * * *` by default) keeping **7 daily**, **4 weekly**, and **6 monthly** snapshots in `/app/backups`.
- All backups use SQLite `VACUUM INTO` + `PRAGMA integrity_check` + SHA-256 checksums.
- Restore safely via CLI:
  ```bash
  npx tsx infrastructure/backup/abhyas-restore.ts /opt/abhyas/backups/<file>.db /opt/abhyas/data/abhyas.db --confirm
  ```

See [docs/BACKUP_AND_RESTORE.md](docs/BACKUP_AND_RESTORE.md).

---

## Optional Integrations

- **AI Mentor**: Disabled by default. Supports local Ollama or OpenAI-compatible APIs with 6-level Socratic progressive hints ([docs/AI_INTEGRATION.md](docs/AI_INTEGRATION.md)).
- **Isolated Code Runner**: Disabled by default. Enable via `docker compose --profile runner up -d` ([docs/SECURITY.md](docs/SECURITY.md)).
- **GitHub Sync**: Optional solution code + explanation synchronization ([docs/GITHUB_INTEGRATION.md](docs/GITHUB_INTEGRATION.md)).

---

## Troubleshooting & Limitations

- See [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md) for documented source gaps (Day 79, Source F personal 24-concept list/videos, 9 flagged multi-link/unnamed rows).
- If running behind HTTP on a local LAN without TLS, set `COOKIE_SECURE=false`; always set `COOKIE_SECURE=true` behind HTTPS Nginx Proxy Manager.

---

Built by **[axvrma.com](https://axvrma.com)** · *Master the pattern. Master the problem.*
