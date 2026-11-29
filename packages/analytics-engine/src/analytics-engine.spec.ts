import { describe, expect, it } from 'vitest';
import {
  buildHeatmapCalendar,
  computeAnalyticsSummary,
  formatDateInTimezone,
} from './index.js';

describe('Analytics Engine', () => {
  it('handles Asia/Kolkata timezone day boundaries accurately', () => {
    // 2026-11-25 19:00 UTC is 2026-11-26 00:30 IST (+05:30)
    const utcDate = new Date('2026-11-25T19:00:00Z');
    expect(formatDateInTimezone(utcDate, 'Asia/Kolkata')).toBe('2026-11-26');
    expect(formatDateInTimezone(utcDate, 'UTC')).toBe('2026-11-25');
  });

  it('builds rolling 12-month heatmap and calculates streaks', () => {
    const cal = buildHeatmapCalendar({
      timezone: 'Asia/Kolkata',
      year: 'rolling',
      metric: 'INDEPENDENTLY_SOLVED',
      referenceNow: new Date('2026-11-25T12:00:00Z'),
      events: [
        { eventType: 'INDEPENDENT_SOLVE', value: 1, occurredAt: new Date('2026-11-23T10:00:00Z') },
        { eventType: 'INDEPENDENT_SOLVE', value: 2, occurredAt: new Date('2026-11-24T10:00:00Z') },
        { eventType: 'INDEPENDENT_SOLVE', value: 1, occurredAt: new Date('2026-11-25T10:00:00Z') },
      ],
    });

    expect(cal.totalActiveDays).toBe(3);
    expect(cal.currentStreak).toBe(3);
    expect(cal.longestStreak).toBe(3);
    expect(cal.totalValue).toBe(4);
    expect(cal.weeks.length).toBeGreaterThanOrEqual(52);
  });

  it('computes honest analytics metrics and returns NOT_ENOUGH_DATA when sparse', () => {
    const summary = computeAnalyticsSummary({
      attempts: [
        {
          problemId: 'p1',
          difficulty: 'MEDIUM',
          outcome: 'SOLVED_INDEPENDENTLY',
          hintsUsed: 0,
          durationSeconds: 900,
          isValidTiming: true,
          isFirstAttempt: true,
          createdAt: new Date('2026-11-24T10:00:00Z'),
        },
        {
          problemId: 'p2',
          difficulty: 'MEDIUM',
          outcome: 'SOLVED_WITH_HINTS',
          hintsUsed: 2,
          durationSeconds: 1500,
          isValidTiming: true,
          isFirstAttempt: true,
          createdAt: new Date('2026-11-25T10:00:00Z'),
        },
      ],
      revisions: [],
      problemMasteries: [],
      assessmentScores: [],
    });

    expect(summary.uniqueProblemsAttempted).toBe(2);
    expect(summary.independentlySolvedProblems).toBe(1);
    expect(summary.independentSolvingRate.percentage).toBe(50);
    expect(summary.independentSolvingRate.denominator).toBe(2);
    expect(summary.medianValidSolvingSeconds).toBe(1200);
    expect(summary.interviewReadiness.status).toBe('NOT_ENOUGH_DATA');
  });
});
