import { AttemptOutcome, Difficulty, MasteryLevel } from '@abhyas/shared-types';

export interface AttemptMetricRecord {
  problemId: string;
  difficulty: Difficulty;
  outcome: AttemptOutcome;
  hintsUsed: number;
  durationSeconds: number;
  isValidTiming: boolean;
  isFirstAttempt: boolean;
  createdAt: Date;
}

export interface RevisionMetricRecord {
  passed: boolean;
  wasIndependent: boolean;
  createdAt: Date;
}

export interface AnalyticsSummary {
  uniqueProblemsAttempted: number;
  uniqueProblemsSolved: number;
  independentlySolvedProblems: number;
  masteredProblems: number;
  independentSolvingRate: {
    percentage: number | null;
    numerator: number;
    denominator: number;
    label: string;
  };
  firstAttemptIndependentRate: {
    percentage: number | null;
    numerator: number;
    denominator: number;
  };
  medianValidSolvingSeconds: number | null;
  medianSolvingSecondsByDifficulty: Record<Difficulty, number | null>;
  retentionRate: {
    percentage: number | null;
    numerator: number;
    denominator: number;
  };
  hintDependencyRate: number | null;
  difficultyDistribution: Record<Difficulty, { attempted: number; solved: number; independent: number }>;
  interviewReadiness: {
    score: number | null;
    status: 'NOT_ENOUGH_DATA' | 'BUILDING_FOUNDATION' | 'DEVELOPING' | 'READY_TRACK';
    explanation: string;
  };
}

const SOLVED_OUTCOMES = new Set<AttemptOutcome>([
  'SOLVED_WITH_HINTS',
  'SOLVED_INDEPENDENTLY',
  'SOLVED_OPTIMALLY',
  'REVISED_SUCCESSFULLY',
]);

const INDEPENDENT_OUTCOMES = new Set<AttemptOutcome>([
  'SOLVED_INDEPENDENTLY',
  'SOLVED_OPTIMALLY',
  'REVISED_SUCCESSFULLY',
]);

export function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
  }
  return sorted[mid];
}

/**
 * Computes transparent, evidence-grounded analytics without fabricated estimates.
 * Returns null / NOT_ENOUGH_DATA when eligible samples are insufficient.
 */
export function computeAnalyticsSummary(params: {
  attempts: AttemptMetricRecord[];
  revisions: RevisionMetricRecord[];
  problemMasteries: Array<{ problemId: string; level: MasteryLevel }>;
  assessmentScores: number[];
}): AnalyticsSummary {
  const attemptedSet = new Set<string>();
  const solvedSet = new Set<string>();
  const independentSet = new Set<string>();

  const difficultyDistribution: Record<Difficulty, { attempted: number; solved: number; independent: number }> = {
    EASY: { attempted: 0, solved: 0, independent: 0 },
    MEDIUM: { attempted: 0, solved: 0, independent: 0 },
    HARD: { attempted: 0, solved: 0, independent: 0 },
    UNKNOWN: { attempted: 0, solved: 0, independent: 0 },
  };

  const perProblemDiff = new Map<string, Difficulty>();
  const validDurationsAll: number[] = [];
  const validDurationsByDiff: Record<Difficulty, number[]> = {
    EASY: [],
    MEDIUM: [],
    HARD: [],
    UNKNOWN: [],
  };

  let eligibleAttempts = 0;
  let eligibleIndependentAttempts = 0;
  let firstAttemptCount = 0;
  let firstAttemptIndependentCount = 0;
  let hintedSolves = 0;
  let totalSolves = 0;

  for (const a of params.attempts) {
    if (a.outcome === 'NOT_ATTEMPTED') continue;
    attemptedSet.add(a.problemId);
    perProblemDiff.set(a.problemId, a.difficulty);
    eligibleAttempts += 1;

    const isIndependent = INDEPENDENT_OUTCOMES.has(a.outcome) && a.hintsUsed === 0;
    if (isIndependent) {
      independentSet.add(a.problemId);
      eligibleIndependentAttempts += 1;
    }
    if (SOLVED_OUTCOMES.has(a.outcome)) {
      solvedSet.add(a.problemId);
      totalSolves += 1;
      if (a.hintsUsed > 0 || a.outcome === 'SOLVED_WITH_HINTS') {
        hintedSolves += 1;
      }
      if (a.isValidTiming && a.durationSeconds >= 30 && a.durationSeconds <= 14400) {
        validDurationsAll.push(a.durationSeconds);
        validDurationsByDiff[a.difficulty].push(a.durationSeconds);
      }
    }
    if (a.isFirstAttempt) {
      firstAttemptCount += 1;
      if (isIndependent) firstAttemptIndependentCount += 1;
    }
  }

  for (const pid of attemptedSet) {
    const diff = perProblemDiff.get(pid) ?? 'UNKNOWN';
    difficultyDistribution[diff].attempted += 1;
    if (solvedSet.has(pid)) difficultyDistribution[diff].solved += 1;
    if (independentSet.has(pid)) difficultyDistribution[diff].independent += 1;
  }

  const masteredProblems = params.problemMasteries.filter((m) => m.level === 'L5').length;

  const indRate =
    eligibleAttempts > 0
      ? Math.round((eligibleIndependentAttempts / eligibleAttempts) * 100)
      : null;

  const firstRate =
    firstAttemptCount > 0
      ? Math.round((firstAttemptIndependentCount / firstAttemptCount) * 100)
      : null;

  const revTotal = params.revisions.length;
  const revPassedInd = params.revisions.filter((r) => r.passed && r.wasIndependent).length;
  const retentionPct = revTotal > 0 ? Math.round((revPassedInd / revTotal) * 100) : null;

  const hintDepRate = totalSolves > 0 ? Math.round((hintedSolves / totalSolves) * 100) : null;

  // Transparent interview readiness indicator: requires >= 5 eligible attempts & >= 1 assessment or >= 3 revisions
  let readinessScore: number | null = null;
  let readinessStatus: AnalyticsSummary['interviewReadiness']['status'] = 'NOT_ENOUGH_DATA';
  let readinessExplanation =
    'Not Enough Data — complete at least 5 problem attempts and an assessment or 3 delayed revisions to evaluate readiness.';

  if (eligibleAttempts >= 5 && (params.assessmentScores.length >= 1 || revTotal >= 3)) {
    const avgAssessment =
      params.assessmentScores.length > 0
        ? params.assessmentScores.reduce((s, v) => s + v, 0) / params.assessmentScores.length
        : indRate ?? 0;
    const retentionPart = retentionPct ?? indRate ?? 0;
    readinessScore = Math.round((indRate ?? 0) * 0.45 + avgAssessment * 0.35 + retentionPart * 0.2);

    if (readinessScore >= 75) {
      readinessStatus = 'READY_TRACK';
      readinessExplanation = `Assessment & retention composite (${readinessScore}/100) based on ${eligibleAttempts} eligible attempts, ${params.assessmentScores.length} assessment(s), and ${revTotal} revision(s). Not a hiring guarantee.`;
    } else if (readinessScore >= 50) {
      readinessStatus = 'DEVELOPING';
      readinessExplanation = `Developing (${readinessScore}/100) across ${eligibleAttempts} attempts and ${revTotal} revisions. Focus on reducing hints on unseen Medium problems.`;
    } else {
      readinessStatus = 'BUILDING_FOUNDATION';
      readinessExplanation = `Building foundation (${readinessScore}/100). Prioritize pattern recognition and independent unassisted solves.`;
    }
  }

  return {
    uniqueProblemsAttempted: attemptedSet.size,
    uniqueProblemsSolved: solvedSet.size,
    independentlySolvedProblems: independentSet.size,
    masteredProblems,
    independentSolvingRate: {
      percentage: indRate,
      numerator: eligibleIndependentAttempts,
      denominator: eligibleAttempts,
      label: `${eligibleIndependentAttempts} / ${eligibleAttempts} eligible attempts solved independently`,
    },
    firstAttemptIndependentRate: {
      percentage: firstRate,
      numerator: firstAttemptIndependentCount,
      denominator: firstAttemptCount,
    },
    medianValidSolvingSeconds: computeMedian(validDurationsAll),
    medianSolvingSecondsByDifficulty: {
      EASY: computeMedian(validDurationsByDiff.EASY),
      MEDIUM: computeMedian(validDurationsByDiff.MEDIUM),
      HARD: computeMedian(validDurationsByDiff.HARD),
      UNKNOWN: computeMedian(validDurationsByDiff.UNKNOWN),
    },
    retentionRate: {
      percentage: retentionPct,
      numerator: revPassedInd,
      denominator: revTotal,
    },
    hintDependencyRate: hintDepRate,
    difficultyDistribution,
    interviewReadiness: {
      score: readinessScore,
      status: readinessStatus,
      explanation: readinessExplanation,
    },
  };
}
