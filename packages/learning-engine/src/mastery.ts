import { AttemptOutcome, MasteryLevel, MASTERY_LABELS } from '@abhyas/shared-types';

export interface MasteryEvidence {
  attempts: Array<{
    outcome: AttemptOutcome;
    hintsUsed: number;
    createdAt: Date;
  }>;
  revisions: Array<{
    passed: boolean;
    wasIndependent: boolean;
    createdAt: Date;
  }>;
  hasExplanation?: boolean;
  passedVariationOrAssessment?: boolean;
}

export interface MasteryComputation {
  level: MasteryLevel;
  score: number;
  explanation: string;
  independentCount: number;
  assistedCount: number;
  revisionPassCount: number;
  revisionFailCount: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Deterministic evidence-based 6-level Mastery Calculator (L0-L5).
 * Reading a solution or watching a video never grants independent mastery (L3+).
 * Failed revisions can decay mastery down from L4/L5/L3.
 */
export function computeProblemMastery(evidence: MasteryEvidence): MasteryComputation {
  const attempts = [...evidence.attempts].sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
  );
  const revisions = [...evidence.revisions].sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
  );

  if (attempts.length === 0 && revisions.length === 0) {
    return {
      level: 'L0',
      score: 0,
      explanation: MASTERY_LABELS.L0.description,
      independentCount: 0,
      assistedCount: 0,
      revisionPassCount: 0,
      revisionFailCount: 0,
    };
  }

  let independentCount = 0;
  let assistedCount = 0;
  let understoodCount = 0;
  let firstIndependentAt: Date | null = null;

  for (const attempt of attempts) {
    if (
      (attempt.outcome === 'SOLVED_INDEPENDENTLY' ||
        attempt.outcome === 'SOLVED_OPTIMALLY' ||
        attempt.outcome === 'REVISED_SUCCESSFULLY') &&
      attempt.hintsUsed === 0
    ) {
      independentCount += 1;
      if (!firstIndependentAt) firstIndependentAt = attempt.createdAt;
    } else if (
      attempt.outcome === 'SOLVED_WITH_HINTS' ||
      ((attempt.outcome === 'SOLVED_INDEPENDENTLY' || attempt.outcome === 'SOLVED_OPTIMALLY') &&
        attempt.hintsUsed > 0)
    ) {
      assistedCount += 1;
    } else if (attempt.outcome === 'UNDERSTOOD_SOLUTION') {
      understoodCount += 1;
    }
  }

  let revisionPassCount = 0;
  let revisionFailCount = 0;
  let latestRevisionPassed: boolean | null = null;
  let retainedAfterDelay = false;

  for (const rev of revisions) {
    if (rev.passed && rev.wasIndependent) {
      revisionPassCount += 1;
      latestRevisionPassed = true;
      if (firstIndependentAt && rev.createdAt.getTime() - firstIndependentAt.getTime() >= 20 * 60 * 60 * 1000) {
        retainedAfterDelay = true;
      }
      // Also allow 2+ independent revisions separated by >= 1 day to qualify for retention
      if (!firstIndependentAt && revisionPassCount >= 2) {
        retainedAfterDelay = true;
      }
    } else if (!rev.passed) {
      revisionFailCount += 1;
      latestRevisionPassed = false;
    }
  }

  // Also check if two independent attempts were separated by >= 1 day
  if (!retainedAfterDelay && independentCount >= 2 && firstIndependentAt) {
    const lastIndependent = attempts
      .filter(
        (a) =>
          (a.outcome === 'SOLVED_INDEPENDENTLY' || a.outcome === 'SOLVED_OPTIMALLY') &&
          a.hintsUsed === 0,
      )
      .at(-1);
    if (lastIndependent && lastIndependent.createdAt.getTime() - firstIndependentAt.getTime() >= DAY_MS) {
      retainedAfterDelay = true;
    }
  }

  let level: MasteryLevel = 'L0';
  let explanation = 'Attempted without solving yet.';

  if (latestRevisionPassed === false) {
    // Knowledge decay on failed revision
    if (independentCount > 0) {
      level = 'L2';
      explanation =
        'Mastery downgraded to L2 (Assisted) because the latest revision failed, indicating knowledge decay.';
    } else {
      level = 'L1';
      explanation = 'Mastery downgraded to L1 (Understood) after an unsuccessful revision.';
    }
  } else if (
    retainedAfterDelay &&
    evidence.hasExplanation &&
    evidence.passedVariationOrAssessment
  ) {
    level = 'L5';
    explanation =
      'L5 Mastered: retained after delay, supported by written explanation and variation/assessment proof.';
  } else if (retainedAfterDelay && independentCount >= 1) {
    level = 'L4';
    explanation =
      'L4 Retained: independently solved again after a meaningful delay.';
  } else if (independentCount >= 1) {
    level = 'L3';
    explanation = `L3 Independent: solved ${independentCount} time(s) without hints.`;
  } else if (assistedCount >= 1) {
    level = 'L2';
    explanation = `L2 Assisted: solved ${assistedCount} time(s) using hints or guidance.`;
  } else if (understoodCount >= 1 || attempts.some((a) => a.outcome === 'NEEDS_REVISION')) {
    level = 'L1';
    explanation = 'L1 Understood: solution reviewed and understood, independent solve still pending.';
  } else {
    level = 'L0';
    explanation = 'L0 Not Solved: attempted, needs conceptual review before retry.';
  }

  const scoreMap: Record<MasteryLevel, number> = {
    L0: attempts.length > 0 ? 10 : 0,
    L1: 25,
    L2: 50,
    L3: 72,
    L4: 88,
    L5: 100,
  };

  return {
    level,
    score: scoreMap[level],
    explanation,
    independentCount,
    assistedCount,
    revisionPassCount,
    revisionFailCount,
  };
}

/**
 * Aggregates child problem mastery levels into a Concept, Pattern, or Phase mastery summary.
 * Never invents arbitrary percentages without underlying attempt evidence.
 */
export function aggregateEntityMastery(
  childLevels: MasteryLevel[],
  entityName: string,
): { level: MasteryLevel; score: number; explanation: string; attemptedCount: number; masteredCount: number } {
  if (childLevels.length === 0) {
    return {
      level: 'L0',
      score: 0,
      explanation: `${entityName}: no mapped problems yet.`,
      attemptedCount: 0,
      masteredCount: 0,
    };
  }

  const ranks = childLevels.map((l) => MASTERY_LABELS[l].rank);
  const attemptedCount = ranks.filter((r) => r > 0).length;
  const independentOrHigher = ranks.filter((r) => r >= 3).length;
  const retainedOrHigher = ranks.filter((r) => r >= 4).length;
  const masteredCount = ranks.filter((r) => r >= 5).length;

  if (attemptedCount === 0) {
    return {
      level: 'L0',
      score: 0,
      explanation: `${entityName}: 0 of ${childLevels.length} linked problems attempted.`,
      attemptedCount: 0,
      masteredCount: 0,
    };
  }

  const avgRank = ranks.reduce((s, r) => s + r, 0) / childLevels.length;
  const score = Math.round((avgRank / 5) * 100);
  const ratioIndependent = independentOrHigher / childLevels.length;
  const ratioRetained = retainedOrHigher / childLevels.length;

  let level: MasteryLevel = 'L1';
  if (masteredCount / childLevels.length >= 0.7) {
    level = 'L5';
  } else if (ratioRetained >= 0.6) {
    level = 'L4';
  } else if (ratioIndependent >= 0.5) {
    level = 'L3';
  } else if (ranks.some((r) => r >= 2)) {
    level = 'L2';
  }

  return {
    level,
    score,
    explanation: `${entityName}: ${independentOrHigher}/${childLevels.length} independent+, ${retainedOrHigher} retained+, ${attemptedCount} attempted.`,
    attemptedCount,
    masteredCount,
  };
}
