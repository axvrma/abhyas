import { Controller, Get, Inject, Param, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  AttemptOutcome,
  Difficulty,
  HeatmapMetric,
  MasteryLevel,
} from '@abhyas/shared-types';
import {
  buildHeatmapCalendar,
  computeAnalyticsSummary,
} from '@abhyas/analytics-engine';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthenticatedUser, CurrentUser } from '../common/auth.decorators.js';

@ApiTags('Analytics')
@Controller('api/analytics')
export class AnalyticsController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get('heatmap')
  async getHeatmap(
    @CurrentUser() user: AuthenticatedUser,
    @Query('metric') metric: HeatmapMetric = 'MEANINGFUL_ACTIVITY',
    @Query('year') yearParam = 'rolling',
  ) {
    const prefs = await this.prisma.userPreference.findUnique({ where: { userId: user.id } });
    const timezone = prefs?.timezone || process.env.TZ || 'Asia/Kolkata';
    const year = yearParam === 'rolling' ? 'rolling' : Number(yearParam) || 'rolling';

    const events = await this.prisma.activityEvent.findMany({
      where: { userId: user.id },
      orderBy: { occurredAt: 'asc' },
    });

    return buildHeatmapCalendar({
      events: events.map((e) => ({
        eventType: e.eventType as
          | 'STUDY_MINUTES'
          | 'PROBLEM_ATTEMPTED'
          | 'PROBLEM_SOLVED'
          | 'INDEPENDENT_SOLVE'
          | 'REVISION_COMPLETED'
          | 'CONCEPT_LEARNED'
          | 'ASSESSMENT_COMPLETED',
        value: e.value,
        occurredAt: e.occurredAt,
        localDateKey: e.localDateKey,
      })),
      metric,
      timezone,
      year,
    });
  }

  @Get('heatmap/day/:dateKey')
  async getHeatmapDayDetails(
    @Param('dateKey') dateKey: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const events = await this.prisma.activityEvent.findMany({
      where: { userId: user.id, localDateKey: dateKey },
      orderBy: { occurredAt: 'desc' },
    });

    const problemIds = Array.from(
      new Set(events.map((e) => e.entityId).filter((x): x is string => Boolean(x))),
    );
    const problems = problemIds.length
      ? await this.prisma.problem.findMany({
          where: { id: { in: problemIds } },
          select: { id: true, canonicalTitle: true, slug: true, difficulty: true },
        })
      : [];
    const pMap = new Map(problems.map((p) => [p.id, p]));

    return {
      dateKey,
      events: events.map((e) => ({
        ...e,
        problem: e.entityId ? pMap.get(e.entityId) ?? null : null,
      })),
    };
  }

  @Get('summary')
  async getAnalyticsSummary(
    @CurrentUser() user: AuthenticatedUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const fromDate = from ? new Date(from) : undefined;
    const toDate = to ? new Date(`${to}T23:59:59.999Z`) : undefined;
    const dateFilter =
      fromDate || toDate
        ? {
            ...(fromDate ? { gte: fromDate } : {}),
            ...(toDate ? { lte: toDate } : {}),
          }
        : undefined;

    const [attempts, revisions, masteries, assessments, mistakes, patterns, concepts, activity] =
      await Promise.all([
        this.prisma.attempt.findMany({
          where: { userId: user.id, ...(dateFilter ? { createdAt: dateFilter } : {}) },
          include: { problem: { select: { difficulty: true } } },
          orderBy: { createdAt: 'asc' },
        }),
        this.prisma.revisionAttempt.findMany({
          where: { userId: user.id, ...(dateFilter ? { createdAt: dateFilter } : {}) },
          orderBy: { createdAt: 'asc' },
        }),
        this.prisma.masteryRecord.findMany({ where: { userId: user.id } }),
        this.prisma.assessmentAttempt.findMany({
          where: {
            userId: user.id,
            status: 'COMPLETED',
            ...(dateFilter ? { completedAt: dateFilter } : {}),
          },
          include: { assessment: true },
          orderBy: { completedAt: 'asc' },
        }),
        this.prisma.mistake.findMany({ where: { userId: user.id } }),
        this.prisma.pattern.findMany({ orderBy: { number: 'asc' } }),
        this.prisma.concept.findMany({ orderBy: { orderIndex: 'asc' } }),
        this.prisma.activityEvent.findMany({
          where: { userId: user.id, ...(dateFilter ? { occurredAt: dateFilter } : {}) },
          orderBy: { occurredAt: 'asc' },
        }),
      ]);

    const summary = computeAnalyticsSummary({
      attempts: attempts.map((a) => ({
        problemId: a.problemId,
        difficulty: (a.problem.difficulty as Difficulty) || 'UNKNOWN',
        outcome: a.outcome as AttemptOutcome,
        hintsUsed: a.hintsUsed,
        durationSeconds: a.durationSeconds,
        isValidTiming: a.isValidTiming,
        isFirstAttempt: a.isFirstAttempt,
        createdAt: a.createdAt,
      })),
      revisions: revisions.map((r) => ({
        passed: r.passed,
        wasIndependent: r.wasIndependent,
        createdAt: r.createdAt,
      })),
      problemMasteries: masteries
        .filter((m) => m.entityType === 'PROBLEM' && m.problemId)
        .map((m) => ({ problemId: m.problemId!, level: m.level as MasteryLevel })),
      assessmentScores: assessments.map((a) => a.score),
    });

    // Daily time series
    const dailyMap = new Map<
      string,
      { date: string; minutes: number; attempts: number; solved: number; independent: number }
    >();
    for (const ev of activity) {
      const row = dailyMap.get(ev.localDateKey) ?? {
        date: ev.localDateKey,
        minutes: 0,
        attempts: 0,
        solved: 0,
        independent: 0,
      };
      if (ev.eventType === 'STUDY_MINUTES') row.minutes += ev.value;
      if (ev.eventType === 'PROBLEM_ATTEMPTED') row.attempts += ev.value;
      if (ev.eventType === 'PROBLEM_SOLVED') row.solved += ev.value;
      if (ev.eventType === 'INDEPENDENT_SOLVE') row.independent += ev.value;
      dailyMap.set(ev.localDateKey, row);
    }

    // Cumulative solved series
    let cum = 0;
    const dailySeries = Array.from(dailyMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((d) => {
        cum += d.solved;
        return { ...d, cumulativeSolved: cum };
      });

    const patM = new Map(masteries.filter((m) => m.entityType === 'PATTERN').map((m) => [m.patternId, m]));
    const conM = new Map(masteries.filter((m) => m.entityType === 'CONCEPT').map((m) => [m.conceptId, m]));

    const mistakeBreakdown: Record<string, number> = {};
    for (const m of mistakes) {
      mistakeBreakdown[m.category] = (mistakeBreakdown[m.category] ?? 0) + m.recurrenceCount;
    }

    return {
      summary,
      dailySeries,
      patternMastery: patterns.map((p) => ({
        id: p.id,
        title: p.title,
        level: patM.get(p.id)?.level ?? 'L0',
        score: patM.get(p.id)?.score ?? 0,
      })),
      conceptMastery: concepts.map((c) => ({
        id: c.id,
        title: c.title,
        level: conM.get(c.id)?.level ?? 'L0',
        score: conM.get(c.id)?.score ?? 0,
      })),
      mistakeBreakdown,
      assessmentHistory: assessments,
    };
  }

  @Get('export')
  async exportAnalytics(
    @CurrentUser() user: AuthenticatedUser,
    @Query('format') format: 'json' | 'csv' = 'json',
    @Res() res: Response,
  ) {
    const data = await this.getAnalyticsSummary(user);
    if (format === 'csv') {
      const header = 'date,minutes,attempts,solved,independent,cumulativeSolved\n';
      const rows = data.dailySeries
        .map((d) => `${d.date},${d.minutes},${d.attempts},${d.solved},${d.independent},${d.cumulativeSolved}`)
        .join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="abhyas-analytics.csv"');
      res.send(header + rows);
      return;
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="abhyas-analytics.json"');
    res.send(JSON.stringify(data, null, 2));
  }
}
