import { HeatmapCalendar, HeatmapDayCell, HeatmapMetric } from '@abhyas/shared-types';

export interface ActivityEventInput {
  eventType:
    | 'STUDY_MINUTES'
    | 'PROBLEM_ATTEMPTED'
    | 'PROBLEM_SOLVED'
    | 'INDEPENDENT_SOLVE'
    | 'REVISION_COMPLETED'
    | 'CONCEPT_LEARNED'
    | 'ASSESSMENT_COMPLETED';
  value: number;
  occurredAt: Date;
  localDateKey?: string;
}

/**
 * Formats a UTC Date into YYYY-MM-DD in the specified IANA timezone (default Asia/Kolkata).
 */
export function formatDateInTimezone(date: Date, timezone = 'Asia/Kolkata'): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value ?? '1970';
    const m = parts.find((p) => p.type === 'month')?.value ?? '01';
    const d = parts.find((p) => p.type === 'day')?.value ?? '01';
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + days));
  return utc.toISOString().slice(0, 10);
}

export function getWeekdayOfDateKey(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
}

function getMetricValue(
  breakdown: HeatmapDayCell['breakdown'],
  metric: HeatmapMetric,
): number {
  switch (metric) {
    case 'STUDY_MINUTES':
      return breakdown.studyMinutes;
    case 'PROBLEMS_ATTEMPTED':
      return breakdown.problemsAttempted;
    case 'PROBLEMS_SOLVED':
      return breakdown.problemsSolved;
    case 'INDEPENDENTLY_SOLVED':
      return breakdown.independentlySolved;
    case 'REVISIONS_COMPLETED':
      return breakdown.revisionsCompleted;
    case 'CONCEPTS_LEARNED':
      return breakdown.conceptsLearned;
    case 'MEANINGFUL_ACTIVITY':
    default:
      return breakdown.meaningfulEvents;
  }
}

function computeHeatLevel(value: number, metric: HeatmapMetric): 0 | 1 | 2 | 3 | 4 {
  if (value <= 0) return 0;
  if (metric === 'STUDY_MINUTES') {
    if (value < 30) return 1;
    if (value < 60) return 2;
    if (value < 120) return 3;
    return 4;
  }
  if (value === 1) return 1;
  if (value <= 3) return 2;
  if (value <= 5) return 3;
  return 4;
}

/**
 * Builds a GitHub-style rolling 12-month or calendar-year activity heatmap.
 * Weeks start on Sunday (index 0) through Saturday (index 6).
 */
export function buildHeatmapCalendar(params: {
  events: ActivityEventInput[];
  metric: HeatmapMetric;
  timezone?: string;
  year?: number | 'rolling';
  referenceNow?: Date;
}): HeatmapCalendar {
  const timezone = params.timezone || 'Asia/Kolkata';
  const year = params.year ?? 'rolling';
  const now = params.referenceNow ?? new Date();
  const todayKey = formatDateInTimezone(now, timezone);

  let startDateKey: string;
  let endDateKey: string;

  if (year === 'rolling') {
    endDateKey = todayKey;
    startDateKey = addDaysToDateKey(todayKey, -364);
  } else {
    startDateKey = `${year}-01-01`;
    endDateKey = `${year}-12-31`;
  }

  // Aggregate events by local date key
  const byDate = new Map<string, HeatmapDayCell['breakdown']>();
  for (const ev of params.events) {
    const key = ev.localDateKey || formatDateInTimezone(ev.occurredAt, timezone);
    const entry = byDate.get(key) ?? {
      studyMinutes: 0,
      problemsAttempted: 0,
      problemsSolved: 0,
      independentlySolved: 0,
      revisionsCompleted: 0,
      conceptsLearned: 0,
      meaningfulEvents: 0,
    };

    switch (ev.eventType) {
      case 'STUDY_MINUTES':
        entry.studyMinutes += ev.value;
        if (ev.value >= 5) entry.meaningfulEvents += 1;
        break;
      case 'PROBLEM_ATTEMPTED':
        entry.problemsAttempted += ev.value;
        entry.meaningfulEvents += ev.value;
        break;
      case 'PROBLEM_SOLVED':
        entry.problemsSolved += ev.value;
        entry.meaningfulEvents += ev.value;
        break;
      case 'INDEPENDENT_SOLVE':
        entry.independentlySolved += ev.value;
        entry.meaningfulEvents += ev.value * 2;
        break;
      case 'REVISION_COMPLETED':
        entry.revisionsCompleted += ev.value;
        entry.meaningfulEvents += ev.value;
        break;
      case 'CONCEPT_LEARNED':
        entry.conceptsLearned += ev.value;
        entry.meaningfulEvents += ev.value;
        break;
      case 'ASSESSMENT_COMPLETED':
        entry.meaningfulEvents += ev.value * 2;
        break;
    }

    byDate.set(key, entry);
  }

  // Build day cells from startDateKey to endDateKey
  const startWeekday = getWeekdayOfDateKey(startDateKey);
  const paddedStart = addDaysToDateKey(startDateKey, -startWeekday);
  const weeks: HeatmapCalendar['weeks'] = [];

  let cursor = paddedStart;
  let totalActiveDays = 0;
  let totalValue = 0;

  while (cursor <= endDateKey) {
    const weekStart = cursor;
    const days: Array<HeatmapDayCell | null> = [];
    for (let wd = 0; wd < 7; wd++) {
      if (cursor < startDateKey || cursor > endDateKey) {
        days.push(null);
      } else {
        const breakdown = byDate.get(cursor) ?? {
          studyMinutes: 0,
          problemsAttempted: 0,
          problemsSolved: 0,
          independentlySolved: 0,
          revisionsCompleted: 0,
          conceptsLearned: 0,
          meaningfulEvents: 0,
        };
        const count = getMetricValue(breakdown, params.metric);
        if (count > 0) totalActiveDays += 1;
        totalValue += count;
        days.push({
          date: cursor,
          count,
          level: computeHeatLevel(count, params.metric),
          breakdown,
        });
      }
      cursor = addDaysToDateKey(cursor, 1);
    }
    weeks.push({ weekStart, days });
  }

  // Compute streaks across all recorded meaningful activity dates up to todayKey
  const activeDates = Array.from(byDate.entries())
    .filter(([, b]) => getMetricValue(b, params.metric) > 0 || b.meaningfulEvents > 0)
    .map(([k]) => k)
    .filter((k) => k <= todayKey)
    .sort();

  const { currentStreak, longestStreak } = computeStreaks(activeDates, todayKey);

  return {
    timezone,
    year,
    metric: params.metric,
    totalActiveDays,
    currentStreak,
    longestStreak,
    totalValue,
    weeks,
  };
}

export function computeStreaks(
  sortedActiveDateKeys: string[],
  todayKey: string,
): { currentStreak: number; longestStreak: number } {
  if (sortedActiveDateKeys.length === 0) {
    return { currentStreak: 0, longestStreak: 0 };
  }

  const uniqueDays = Array.from(new Set(sortedActiveDateKeys)).sort();
  let longestStreak = 1;
  let run = 1;

  for (let i = 1; i < uniqueDays.length; i++) {
    if (addDaysToDateKey(uniqueDays[i - 1], 1) === uniqueDays[i]) {
      run += 1;
      if (run > longestStreak) longestStreak = run;
    } else {
      run = 1;
    }
  }

  const activeSet = new Set(uniqueDays);
  const yesterdayKey = addDaysToDateKey(todayKey, -1);
  let currentStreak = 0;

  // Streak is alive if active today or yesterday
  let anchor = activeSet.has(todayKey)
    ? todayKey
    : activeSet.has(yesterdayKey)
      ? yesterdayKey
      : null;

  while (anchor && activeSet.has(anchor)) {
    currentStreak += 1;
    anchor = addDaysToDateKey(anchor, -1);
  }

  return { currentStreak, longestStreak };
}
