# Content Ingestion & Normalization

Abhyas ships with all supplied DSA curricula normalized into a single canonical problem bank without duplicates.

## Sources Ingested

1. **Source A — Original Day-Wise Curriculum (`source-material/curriculum-sheet.csv`)**:
   - Days 1–89 organized into 12 learning phases.
   - **Day 79** is absent from the supplied export and is represented explicitly as an editable gap (`isGap: true`).
   - Day 15's phase transition (1 searching problem + 3 stack problems) and CSV header quirks on Days 17 and 49 are normalized while preserving exact day numbers and item order.
   - Historical `"Done"` markers from Days 1–3 are preserved in `sourceStatus` metadata without fabricating active Abhyas mastery.
2. **Source B — 28-Category Pattern Library (`source-material/grokking-patterns-readme.md`)**:
   - All 28 categories preserved verbatim (1–28). Categories 27 (`Multi-thread`) and 28 (`Miscellaneous`) are flagged `isConventionalPattern: false` as supplementary categories.
3. **Source C — 14-Week Roadmap**:
   - Weeks 1–13 mapped cleanly to the 28 pattern categories.
   - **Week 14** is clearly marked `isSupplemental: true` as an Abhyas-created consolidation, revision, and mock interview week.
4. **Source D — Google Must-Solve 20 Collection**:
   - Curated 20-problem collection labeled explicitly as a user-provided preparation list (never claiming verified company interview frequency).
5. **Source E — 19 Supplementary Algorithm Modules**:
   - Big-O analysis, Prefix Sum, Difference Array, Binary Search on Answer, Quickselect, Monotonic Queue, Sweep Line, 1D DP, 2D DP, Unbounded Knapsack, State Machine DP, Interval DP, String DP, LIS & LCS, Segment Tree, Fenwick Tree, Bitmask DP, KMP, Rabin-Karp.
   - Links to existing canonical problems rather than duplicating records.
6. **Source F — Personal 24-Concept List & Videos**:
   - Not locally supplied initially; left unfabricated and supported via the interactive Content Importer and Resource Manager.

## Ingestion Audit (`content/ingestion-audit.json`)

- **Source entries processed:** 690
- **Canonical problems:** 634
- **Merged duplicates:** 56 (e.g., *Number of Islands*, *LRU Cache*, *Median from Data Stream*, *Merge K Sorted Lists*, *Sliding Window Maximum*, *Alien Dictionary*, *Redundant Connection*, *Meeting Rooms II*, *Smallest Range Covering K Lists*)
- **Multi-link / unnamed challenge entries flagged for review:** 9 (e.g., *Remove Duplicates* listing 5 URLs; Island Challenges 1–3 lacking titles in source)
- **Missing external URLs:** 473 (primarily Source A spreadsheet rows without links)

## Runtime Importer Workflow (`/settings/imports`)

1. Upload CSV, XLSX, JSON, Markdown, Plain Text, Google Sheet CSV URL, or YouTube URL.
2. Parse and preview extracted rows with duplicate detection against canonical slugs.
3. Confirm idempotent import (creates aliases rather than duplicates).
4. Rollback safely if no user attempts exist on newly created records.
