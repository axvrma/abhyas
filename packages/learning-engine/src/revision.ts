export const DEFAULT_REVISION_INTERVALS_DAYS = [1, 3, 7, 14, 30, 60, 90] as const;

export interface ScheduleInput {
  currentIntervalDays: number;
  currentStepIndex: number;
  easeFactor: number;
  passed: boolean;
  wasIndependent: boolean;
  confidenceScore: number; // 1..5
  reviewedAt: Date;
}

export interface ScheduleOutput {
  nextIntervalDays: number;
  nextStepIndex: number;
  nextEaseFactor: number;
  dueDate: Date;
  recommendation: string;
}

/**
 * Deterministic spaced-repetition scheduler aligned with [1, 3, 7, 14, 30, 60, 90] day intervals.
 * - Failed revision shortens the interval (steps back or resets to 1 day).
 * - Assisted pass holds or gently advances.
 * - Independent pass advances along the schedule, modulated by confidence.
 */
export function computeNextRevisionSchedule(input: ScheduleInput): ScheduleOutput {
  const intervals = DEFAULT_REVISION_INTERVALS_DAYS;
  const clampedConfidence = Math.min(5, Math.max(1, Math.round(input.confidenceScore)));
  let nextStep = input.currentStepIndex;
  let nextEase = input.easeFactor || 2.5;
  let recommendation = '';

  if (!input.passed) {
    // Failed revision: shorten interval sharply
    nextStep = Math.max(0, input.currentStepIndex > 2 ? 1 : 0);
    nextEase = Math.max(1.3, Number((nextEase - 0.3).toFixed(2)));
    const nextIntervalDays = intervals[nextStep];
    return {
      nextIntervalDays,
      nextStepIndex: nextStep,
      nextEaseFactor: nextEase,
      dueDate: addDays(input.reviewedAt, nextIntervalDays),
      recommendation: `Revision missed — shortened interval to ${nextIntervalDays} day(s) to rebuild recall.`,
    };
  }

  if (!input.wasIndependent) {
    // Passed with hints: do not advance far; repeat or step back one
    nextStep = Math.max(0, Math.min(intervals.length - 1, input.currentStepIndex));
    nextEase = Math.max(1.3, Number((nextEase - 0.1).toFixed(2)));
    const nextIntervalDays = intervals[nextStep];
    return {
      nextIntervalDays,
      nextStepIndex: nextStep,
      nextEaseFactor: nextEase,
      dueDate: addDays(input.reviewedAt, nextIntervalDays),
      recommendation: `Solved with hints — repeating ${nextIntervalDays}-day interval until independent.`,
    };
  }

  // Independent pass
  if (clampedConfidence >= 4) {
    nextStep = Math.min(intervals.length - 1, input.currentStepIndex + 1);
    nextEase = Math.min(3.0, Number((nextEase + 0.08).toFixed(2)));
  } else if (clampedConfidence === 3) {
    nextStep = Math.min(intervals.length - 1, input.currentStepIndex + 1);
  } else {
    // Passed independently but low confidence: keep current step
    nextStep = Math.max(0, input.currentStepIndex);
    nextEase = Math.max(1.3, Number((nextEase - 0.05).toFixed(2)));
  }

  const nextIntervalDays = intervals[nextStep];
  recommendation = `Independent recall confirmed — next revision scheduled in ${nextIntervalDays} day(s).`;

  return {
    nextIntervalDays,
    nextStepIndex: nextStep,
    nextEaseFactor: nextEase,
    dueDate: addDays(input.reviewedAt, nextIntervalDays),
    recommendation,
  };
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}
