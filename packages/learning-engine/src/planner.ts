import { Difficulty, MasteryLevel, PlannerMode, PlanTaskCandidate } from '@abhyas/shared-types';

export interface PlannerConceptInput {
  id: string;
  title: string;
  masteryLevel: MasteryLevel;
  masteryScore: number;
  prerequisitesComplete: boolean;
  prerequisiteTitles: string[];
  orderIndex: number;
}

export interface PlannerProblemInput {
  id: string;
  title: string;
  difficulty: Difficulty;
  masteryLevel: MasteryLevel;
  conceptIds: string[];
  patternId?: string;
  patternTitle?: string;
  curriculumOrder?: number;
  interviewPriority?: boolean;
  estimatedMinutes: number;
  prerequisitesComplete: boolean;
}

export interface PlannerRevisionInput {
  scheduleId: string;
  problemId: string;
  problemTitle: string;
  dueDate: Date;
  overdueDays: number;
  estimatedMinutes: number;
  masteryLevel: MasteryLevel;
}

export interface PlannerInput {
  mode: PlannerMode;
  availableMinutes: number; // clamped 15..240, default 90
  now: Date;
  missedStudyDaysCount: number;
  concepts: PlannerConceptInput[];
  problems: PlannerProblemInput[];
  dueRevisions: PlannerRevisionInput[];
  customTopicConceptIds?: string[];
  customPatternIds?: string[];
}

export interface DailyPlanOutput {
  mode: PlannerMode;
  availableMinutes: number;
  allocations: {
    conceptMinutes: number;
    problemMinutes: number;
    revisionMinutes: number;
    reflectionMinutes: number;
  };
  summary: string;
  tasks: PlanTaskCandidate[];
}

/**
 * Deterministic adaptive daily planner (requires zero AI).
 * Allocates ~20% concept learning, ~50% problem solving, ~20% revision, ~10% reflection
 * and dynamically shifts budget when revision backlog or recovery mode warrants it.
 */
export function generateDailyPlan(rawInput: PlannerInput): DailyPlanOutput {
  const availableMinutes = Math.min(240, Math.max(15, Math.round(rawInput.availableMinutes || 90)));
  const overdueCount = rawInput.dueRevisions.filter((r) => r.overdueDays > 0).length;

  let conceptRatio = 0.2;
  let problemRatio = 0.5;
  let revisionRatio = 0.2;
  let reflectionRatio = 0.1;

  if (rawInput.mode === 'REVISION') {
    conceptRatio = 0.1;
    problemRatio = 0.2;
    revisionRatio = 0.6;
    reflectionRatio = 0.1;
  } else if (rawInput.mode === 'RECOVERY' || rawInput.missedStudyDaysCount >= 2) {
    // Rebalance after missed days without overwhelming backlog
    conceptRatio = 0.15;
    problemRatio = 0.35;
    revisionRatio = 0.4;
    reflectionRatio = 0.1;
  } else if (rawInput.mode === 'INTERVIEW') {
    conceptRatio = 0.1;
    problemRatio = 0.65;
    revisionRatio = 0.15;
    reflectionRatio = 0.1;
  } else if (overdueCount >= 4) {
    // Adaptive shift when revision backlog rises
    conceptRatio = 0.15;
    problemRatio = 0.4;
    revisionRatio = 0.35;
    reflectionRatio = 0.1;
  }

  const conceptMinutes = Math.max(5, Math.round(availableMinutes * conceptRatio));
  const revisionMinutes =
    rawInput.dueRevisions.length > 0 ? Math.max(10, Math.round(availableMinutes * revisionRatio)) : 0;
  const reflectionMinutes = Math.max(5, Math.round(availableMinutes * reflectionRatio));
  const problemMinutes = Math.max(
    10,
    Math.min(
      Math.round(availableMinutes * problemRatio) + (rawInput.dueRevisions.length === 0 ? Math.round(availableMinutes * revisionRatio) : 0),
      availableMinutes - conceptMinutes - revisionMinutes - reflectionMinutes,
    ),
  );

  const tasks: PlanTaskCandidate[] = [];
  let remainingConcept = conceptMinutes;
  let remainingRevision = revisionMinutes;
  let remainingProblem = problemMinutes;

  // 1. Concept selection respecting prerequisites & weaknesses
  const eligibleConcepts = rawInput.concepts
    .filter((c) => c.prerequisitesComplete && c.masteryLevel !== 'L5')
    .filter((c) => {
      if (rawInput.mode === 'CUSTOM' && rawInput.customTopicConceptIds?.length) {
        return rawInput.customTopicConceptIds.includes(c.id);
      }
      return true;
    })
    .sort((a, b) => {
      // Weakest attempted concepts first, then unattempted foundational concepts by orderIndex
      const aWeak = a.masteryLevel === 'L1' || a.masteryLevel === 'L2' ? 0 : 1;
      const bWeak = b.masteryLevel === 'L1' || b.masteryLevel === 'L2' ? 0 : 1;
      if (aWeak !== bWeak) return aWeak - bWeak;
      if (a.masteryScore !== b.masteryScore) return a.masteryScore - b.masteryScore;
      return a.orderIndex - b.orderIndex;
    });

  if (eligibleConcepts.length > 0 && remainingConcept >= 5) {
    const picked = eligibleConcepts[0];
    const est = Math.min(remainingConcept, 20);
    const prereqNote =
      picked.prerequisiteTitles.length > 0
        ? `Prerequisites (${picked.prerequisiteTitles.slice(0, 2).join(', ')}) are satisfied.`
        : 'Foundational prerequisite check satisfied.';
    tasks.push({
      type: 'CONCEPT',
      targetId: picked.id,
      title: `Study concept: ${picked.title}`,
      estimatedMinutes: est,
      reason: `Recommended because ${picked.title} is currently at ${picked.masteryLevel}. ${prereqNote}`,
      priorityScore: 90,
      masteryLevel: picked.masteryLevel,
    });
    remainingConcept -= est;
  }

  // 2. Revision selection (capped cleanly in Recovery mode so user is never buried)
  const maxRevisionsInSession = rawInput.mode === 'RECOVERY' ? 2 : 3;
  const sortedRevisions = [...rawInput.dueRevisions].sort((a, b) => b.overdueDays - a.overdueDays);
  let revCount = 0;
  for (const rev of sortedRevisions) {
    if (remainingRevision < 10 || revCount >= maxRevisionsInSession) break;
    const est = Math.min(rev.estimatedMinutes || 15, remainingRevision);
    tasks.push({
      type: 'REVISION',
      targetId: rev.problemId,
      title: `Revise: ${rev.problemTitle}`,
      estimatedMinutes: est,
      reason:
        rev.overdueDays > 0
          ? `Overdue by ${rev.overdueDays} day(s); scheduled revision prevents forgetting.`
          : 'Due today on your spaced repetition schedule.',
      priorityScore: 95 - revCount * 5,
      masteryLevel: rev.masteryLevel,
      metadata: { scheduleId: rev.scheduleId },
    });
    remainingRevision -= est;
    revCount += 1;
  }

  // 3. Problem solving selection (never recommend L4/L5 unless in revision/interview)
  const weakConceptIds = new Set(
    rawInput.concepts
      .filter((c) => c.masteryLevel === 'L0' || c.masteryLevel === 'L1' || c.masteryLevel === 'L2')
      .map((c) => c.id),
  );

  const candidateProblems = rawInput.problems
    .filter((p) => p.prerequisitesComplete)
    .filter((p) => p.masteryLevel !== 'L4' && p.masteryLevel !== 'L5')
    .filter((p) => {
      if (rawInput.mode === 'CUSTOM') {
        const matchConcept =
          !rawInput.customTopicConceptIds?.length ||
          p.conceptIds.some((id) => rawInput.customTopicConceptIds?.includes(id));
        const matchPattern =
          !rawInput.customPatternIds?.length ||
          (p.patternId && rawInput.customPatternIds.includes(p.patternId));
        return matchConcept && matchPattern;
      }
      return true;
    })
    .map((p) => {
      let score = 50;
      const reasons: string[] = [];

      if (p.masteryLevel === 'L1' || p.masteryLevel === 'L2') {
        score += 20;
        reasons.push(`currently at ${p.masteryLevel} and needs an independent solve`);
      } else if (p.masteryLevel === 'L0') {
        score += 12;
        reasons.push('unattempted candidate matching your current readiness');
      }

      if (p.conceptIds.some((id) => weakConceptIds.has(id))) {
        score += 18;
        reasons.push('reinforces a weak concept');
      }

      if (rawInput.mode === 'INTERVIEW' && p.interviewPriority) {
        score += 30;
        reasons.push('high-yield interview priority problem');
      }

      if (rawInput.mode === 'CURRICULUM' && typeof p.curriculumOrder === 'number') {
        score += Math.max(0, 40 - Math.floor(p.curriculumOrder / 10));
        reasons.push('next in your Day 1–89 curriculum order');
      }

      if (rawInput.mode === 'PATTERN_MASTERY' && p.patternTitle) {
        score += 20;
        reasons.push(`advances pattern mastery in ${p.patternTitle}`);
      }

      return { problem: p, score, reason: reasons.join('; ') || 'balanced next step' };
    })
    .sort((a, b) => b.score - a.score);

  const selectedProblemIds = new Set<string>();
  for (const candidate of candidateProblems) {
    if (remainingProblem < 15) break;
    if (selectedProblemIds.has(candidate.problem.id)) continue;
    const est = Math.min(candidate.problem.estimatedMinutes || 25, remainingProblem);
    tasks.push({
      type: 'PROBLEM',
      targetId: candidate.problem.id,
      title: candidate.problem.title,
      estimatedMinutes: est,
      reason: `Recommended because ${candidate.reason}.`,
      priorityScore: candidate.score,
      difficulty: candidate.problem.difficulty,
      masteryLevel: candidate.problem.masteryLevel,
    });
    selectedProblemIds.add(candidate.problem.id);
    remainingProblem -= est;
    if (tasks.filter((t) => t.type === 'PROBLEM').length >= 3) break;
  }

  // 4. Reflection & notes task
  tasks.push({
    type: 'REFLECTION',
    targetId: 'daily-reflection',
    title: 'Synthesize pattern signals & record mistakes',
    estimatedMinutes: reflectionMinutes,
    reason: 'Consolidates independent reasoning and updates mistake prevention rules.',
    priorityScore: 40,
  });

  const modeSummaryMap: Record<PlannerMode, string> = {
    GUIDED: 'Adaptive balanced session targeting weak concepts, due revisions, and independent solves.',
    CURRICULUM: 'Sequential Day 1–89 curriculum progression paced to your available time.',
    PATTERN_MASTERY: 'Pattern-focused progression building recognition across the 28 coding patterns.',
    INTERVIEW: 'High-yield timed interview preparation prioritizing unseen medium/hard problems.',
    REVISION: 'Retention-first session focused on overdue and scheduled spaced repetitions.',
    RECOVERY: 'Gentle recovery plan clearing high-priority revisions without backlog overload.',
    CUSTOM: 'Custom topic-filtered study session tailored to your selection.',
  };

  return {
    mode: rawInput.mode,
    availableMinutes,
    allocations: {
      conceptMinutes,
      problemMinutes,
      revisionMinutes,
      reflectionMinutes,
    },
    summary: modeSummaryMap[rawInput.mode],
    tasks,
  };
}
