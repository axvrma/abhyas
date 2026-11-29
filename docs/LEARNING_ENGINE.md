# Deterministic Learning Engine

Implemented in `packages/learning-engine/` with zero AI dependency.

## Daily Adaptive Planner (`generateDailyPlan`)

- **Inputs**: Available daily study time (`15–240` min, default `90`), planner mode, concept/pattern mastery, prerequisite DAG satisfaction, overdue/due spaced revisions, and missed study days.
- **Default Time Allocation**:
  - ~20% Concept learning
  - ~50% Problem solving
  - ~20% Spaced revision
  - ~10% Reflection & mistake prevention
- **Dynamic Rebalancing**:
  - When overdue revisions reach >= 4 or **Recovery** mode is active, revision share rises (35–40%) while capping revisions per session (`<= 2` in Recovery) to avoid overwhelming backlog.
- **7 Supported Modes**:
  1. `GUIDED`: Automatically balances weak concepts, due revisions, and unmastered candidates.
  2. `CURRICULUM`: Progresses sequentially through Days 1–89.
  3. `PATTERN_MASTERY`: Advances through the 28-category pattern library.
  4. `INTERVIEW`: Prioritizes timed interview-relevant medium/hard problems.
  5. `REVISION`: Focuses 60% of session budget on overdue & due spaced repetition.
  6. `RECOVERY`: Rebalances after missed study days without backlog shock.
  7. `CUSTOM`: Filters tasks by user-selected concepts or patterns.
- **Explainability**: Every recommended task includes a plain-language explanation of why it was chosen.

## Spaced Repetition Engine (`computeNextRevisionSchedule`)

- **Default Schedule**: `1 → 3 → 7 → 14 → 30 → 60 → 90` days.
- **Adaptive Behavior**:
  - Independent pass advances to the next interval (modulated by 1–5 confidence).
  - Assisted pass (with hints) repeats the current interval until independent.
  - Failed revision shortens the interval sharply (`1` or `3` days) and lowers `easeFactor`.
