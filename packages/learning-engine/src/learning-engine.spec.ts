import { describe, expect, it } from 'vitest';
import {
  aggregateEntityMastery,
  computeNextRevisionSchedule,
  computeProblemMastery,
  evaluateDiagnostic,
  generateDailyPlan,
} from './index.js';

describe('Learning Engine', () => {
  it('computes L0-L5 mastery from evidence and prevents reading solutions from granting L3', () => {
    const l1 = computeProblemMastery({
      attempts: [{ outcome: 'UNDERSTOOD_SOLUTION', hintsUsed: 0, createdAt: new Date('2026-11-01T10:00:00Z') }],
      revisions: [],
    });
    expect(l1.level).toBe('L1');

    const l3 = computeProblemMastery({
      attempts: [{ outcome: 'SOLVED_INDEPENDENTLY', hintsUsed: 0, createdAt: new Date('2026-11-01T10:00:00Z') }],
      revisions: [],
    });
    expect(l3.level).toBe('L3');

    const l4 = computeProblemMastery({
      attempts: [{ outcome: 'SOLVED_INDEPENDENTLY', hintsUsed: 0, createdAt: new Date('2026-11-01T10:00:00Z') }],
      revisions: [{ passed: true, wasIndependent: true, createdAt: new Date('2026-11-03T10:00:00Z') }],
    });
    expect(l4.level).toBe('L4');

    const l5 = computeProblemMastery({
      attempts: [{ outcome: 'SOLVED_OPTIMALLY', hintsUsed: 0, createdAt: new Date('2026-11-01T10:00:00Z') }],
      revisions: [{ passed: true, wasIndependent: true, createdAt: new Date('2026-11-04T10:00:00Z') }],
      hasExplanation: true,
      passedVariationOrAssessment: true,
    });
    expect(l5.level).toBe('L5');

    // Decay when revision fails
    const decayed = computeProblemMastery({
      attempts: [{ outcome: 'SOLVED_INDEPENDENTLY', hintsUsed: 0, createdAt: new Date('2026-11-01T10:00:00Z') }],
      revisions: [
        { passed: true, wasIndependent: true, createdAt: new Date('2026-11-03T10:00:00Z') },
        { passed: false, wasIndependent: false, createdAt: new Date('2026-11-10T10:00:00Z') },
      ],
    });
    expect(decayed.level).toBe('L2');
  });

  it('advances spaced repetition intervals on independent pass and shortens on failure', () => {
    const base = new Date('2026-11-20T00:00:00Z');
    const pass = computeNextRevisionSchedule({
      currentIntervalDays: 1,
      currentStepIndex: 0,
      easeFactor: 2.5,
      passed: true,
      wasIndependent: true,
      confidenceScore: 4,
      reviewedAt: base,
    });
    expect(pass.nextIntervalDays).toBe(3);

    const fail = computeNextRevisionSchedule({
      currentIntervalDays: 30,
      currentStepIndex: 4,
      easeFactor: 2.5,
      passed: false,
      wasIndependent: false,
      confidenceScore: 1,
      reviewedAt: base,
    });
    expect(fail.nextIntervalDays).toBe(3);
  });

  it('generates deterministic daily plans respecting prerequisites and recovery caps', () => {
    const plan = generateDailyPlan({
      mode: 'RECOVERY',
      availableMinutes: 90,
      now: new Date('2026-11-25T10:00:00Z'),
      missedStudyDaysCount: 3,
      concepts: [
        {
          id: 'c1',
          title: 'Graphs',
          masteryLevel: 'L1',
          masteryScore: 25,
          prerequisitesComplete: true,
          prerequisiteTitles: ['Recursion'],
          orderIndex: 2,
        },
        {
          id: 'c2',
          title: 'Locked DP',
          masteryLevel: 'L0',
          masteryScore: 0,
          prerequisitesComplete: false,
          prerequisiteTitles: ['Recursion'],
          orderIndex: 1,
        },
      ],
      problems: [
        {
          id: 'p1',
          title: 'Number of Islands',
          difficulty: 'MEDIUM',
          masteryLevel: 'L1',
          conceptIds: ['c1'],
          estimatedMinutes: 25,
          prerequisitesComplete: true,
        },
        {
          id: 'p2',
          title: 'Mastered Problem',
          difficulty: 'EASY',
          masteryLevel: 'L5',
          conceptIds: ['c1'],
          estimatedMinutes: 15,
          prerequisitesComplete: true,
        },
      ],
      dueRevisions: [
        {
          scheduleId: 'r1',
          problemId: 'p9',
          problemTitle: 'LRU Cache',
          dueDate: new Date('2026-11-20T00:00:00Z'),
          overdueDays: 5,
          estimatedMinutes: 20,
          masteryLevel: 'L3',
        },
        {
          scheduleId: 'r2',
          problemId: 'p10',
          problemTitle: 'Word Ladder',
          dueDate: new Date('2026-11-21T00:00:00Z'),
          overdueDays: 4,
          estimatedMinutes: 20,
          masteryLevel: 'L3',
        },
        {
          scheduleId: 'r3',
          problemId: 'p11',
          problemTitle: 'Merge K Sorted Lists',
          dueDate: new Date('2026-11-22T00:00:00Z'),
          overdueDays: 3,
          estimatedMinutes: 20,
          masteryLevel: 'L3',
        },
      ],
    });

    expect(plan.tasks.some((t) => t.targetId === 'c2')).toBe(false);
    expect(plan.tasks.some((t) => t.targetId === 'p2')).toBe(false);
    expect(plan.tasks.filter((t) => t.type === 'REVISION').length).toBeLessThanOrEqual(2);
    expect(plan.tasks.some((t) => t.type === 'CONCEPT' && t.targetId === 'c1')).toBe(true);
  });

  it('evaluates diagnostic and aggregates entity mastery', () => {
    const diag = evaluateDiagnostic([
      { topic: 'Arrays', correct: true, confidence: 5, timeSeconds: 60 },
      { topic: 'Graphs', correct: false, confidence: 2, timeSeconds: 180 },
    ]);
    expect(diag.overallScore).toBe(50);
    expect(diag.weakTopics).toContain('Graphs');

    const agg = aggregateEntityMastery(['L3', 'L4', 'L3'], 'Graphs');
    expect(agg.level).toBe('L3');
    expect(agg.attemptedCount).toBe(3);
  });
});
