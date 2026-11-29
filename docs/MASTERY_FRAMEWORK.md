# Evidence-Based Mastery Framework

Implemented in `packages/learning-engine/src/mastery.ts`.

## Six Mastery Levels (L0–L5)

| Level | Title | Evidence Required |
| :--- | :--- | :--- |
| **L0** | Not Attempted | No recorded attempts or unsolved attempts only. |
| **L1** | Understood | Solution reviewed and understood (`UNDERSTOOD_SOLUTION`). Watching videos or reading editorials never grants L3+. |
| **L2** | Assisted | Solved using hints (`SOLVED_WITH_HINTS` or `hintsUsed > 0`). Also assigned when a previously L3+ problem fails a revision. |
| **L3** | Independent | Solved without assistance (`SOLVED_INDEPENDENTLY` or `SOLVED_OPTIMALLY` with `hintsUsed === 0`). |
| **L4** | Retained | Independently solved again after a meaningful delay (`>= 20–24 hours` after initial independent solve). |
| **L5** | Mastered | Retained (`L4`) + written approach explanation + verified assessment/variation completion. |

## Decay & Aggregation

- **Knowledge Decay**: A failed revision immediately downgrades L3/L4/L5 back to L2 (or L1) with an explicit explanation.
- **Entity Aggregation**: Concept, Pattern, and Curriculum Phase mastery derive transparently from linked canonical problem mastery distributions rather than arbitrary percentages.
- **Verification Separation**: Every attempt records `verificationSource` (`USER_REPORTED`, `EXTERNAL_PLATFORM`, `LOCAL_RUNNER`, or `ASSESSMENT`) so self-reported progress is never disguised as externally verified correctness.
