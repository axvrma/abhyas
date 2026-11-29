import { Controller, Get, Inject } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AttemptOutcome, Difficulty, MasteryLevel } from '@abhyas/shared-types';
import {
  buildHeatmapCalendar,
  computeAnalyticsSummary,
  formatDateInTimezone,
} from '@abhyas/analytics-engine';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthenticatedUser, CurrentUser } from '../common/auth.decorators.js';

@ApiTags('Dashboard')
@Controller('api/dashboard')
export class DashboardController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get()
  async getDashboard(@CurrentUser() user: AuthenticatedUser) {
    const now = new Date();
    const prefs = await this.prisma.userPreference.findUnique({ where: { userId: user.id } });
    const timezone = prefs?.timezone || process.env.TZ || 'Asia/Kolkata';
    const todayKey = formatDateInTimezone(now, timezone);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const [
      attempts,
      revisions,
      revisionAttempts,
      masteries,
      activityEvents,
      assessments,
      concepts,
      patterns,
      todayPlan,
      activeSession,
      recentAttempts,
    ] = await Promise.all([
      this.prisma.attempt.findMany({
        where: { userId: user.id },
        include: { problem: { select: { difficulty: true } } },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.revisionSchedule.findMany({
        where: { userId: user.id, status: 'PENDING' },
        include: { problem: { select: { id: true, slug: true, canonicalTitle: true, difficulty: true } } },
        orderBy: { dueDate: 'asc' },
      }),
      this.prisma.revisionAttempt.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.masteryRecord.findMany({ where: { userId: user.id } }),
      this.prisma.activityEvent.findMany({
        where: { userId: user.id },
        orderBy: { occurredAt: 'desc' },
      }),
      this.prisma.assessmentAttempt.findMany({
        where: { userId: user.id, status: 'COMPLETED' },
        orderBy: { completedAt: 'desc' },
      }),
      this.prisma.concept.findMany({ orderBy: { orderIndex: 'asc' } }),
      this.prisma.pattern.findMany({ orderBy: { number: 'asc' } }),
      this.prisma.dailyPlan.findUnique({
        where: { userId_dateKey: { userId: user.id, dateKey: todayKey } },
        include: { tasks: { orderBy: { orderIndex: 'asc' } } },
      }),
      this.prisma.studySession.findFirst({
        where: { userId: user.id, status: { in: ['ACTIVE', 'PAUSED'] } },
        orderBy: { startedAt: 'desc' },
      }),
      this.prisma.attempt.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
        take: 8,
        include: {
          problem: {
            select: {
              id: true,
              slug: true,
              canonicalTitle: true,
              difficulty: true,
              primaryPattern: { select: { title: true } },
            },
          },
        },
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
      revisions: revisionAttempts.map((r) => ({
        passed: r.passed,
        wasIndependent: r.wasIndependent,
        createdAt: r.createdAt,
      })),
      problemMasteries: masteries
        .filter((m) => m.entityType === 'PROBLEM' && m.problemId)
        .map((m) => ({ problemId: m.problemId!, level: m.level as MasteryLevel })),
      assessmentScores: assessments.map((a) => a.score),
    });

    const heatmap = buildHeatmapCalendar({
      events: activityEvents.map((e) => ({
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
      metric: 'MEANINGFUL_ACTIVITY',
      timezone,
      year: 'rolling',
      referenceNow: now,
    });

    const totalStudyMinutes = activityEvents
      .filter((e) => e.eventType === 'STUDY_MINUTES')
      .reduce((s, e) => s + e.value, 0);
    const weeklyStudyMinutes = activityEvents
      .filter((e) => e.eventType === 'STUDY_MINUTES' && e.occurredAt >= sevenDaysAgo)
      .reduce((s, e) => s + e.value, 0);

    const conceptsMastered = masteries.filter(
      (m) => m.entityType === 'CONCEPT' && (m.level === 'L4' || m.level === 'L5'),
    ).length;
    const patternsMastered = masteries.filter(
      (m) => m.entityType === 'PATTERN' && (m.level === 'L4' || m.level === 'L5'),
    ).length;

    const pendingRevisions = revisions.filter((r) => r.dueDate <= now);

    // Identify weakest concepts with at least L1/L2 or foundational priority
    const conceptMMap = new Map(
      masteries.filter((m) => m.entityType === 'CONCEPT').map((m) => [m.conceptId, m]),
    );
    const weakestConcepts = concepts
      .map((c) => {
        const m = conceptMMap.get(c.id);
        return {
          id: c.id,
          slug: c.slug,
          title: c.title,
          level: (m?.level as MasteryLevel) ?? 'L0',
          score: m?.score ?? 0,
        };
      })
      .sort((a, b) => a.score - b.score)
      .slice(0, 5);

    const patternMMap = new Map(
      masteries.filter((m) => m.entityType === 'PATTERN').map((m) => [m.patternId, m]),
    );
    const weakestPatterns = patterns
      .filter((p) => p.isConventionalPattern)
      .map((p) => {
        const m = patternMMap.get(p.id);
        return {
          id: p.id,
          slug: p.slug,
          title: p.title,
          level: (m?.level as MasteryLevel) ?? 'L0',
          score: m?.score ?? 0,
        };
      })
      .sort((a, b) => a.score - b.score)
      .slice(0, 5);

    return {
      todayKey,
      timezone,
      preferences: prefs,
      metrics: {
        uniqueProblemsAttempted: summary.uniqueProblemsAttempted,
        uniqueProblemsSolved: summary.uniqueProblemsSolved,
        independentlySolvedProblems: summary.independentlySolvedProblems,
        masteredProblems: summary.masteredProblems,
        currentStreak: heatmap.currentStreak,
        longestStreak: heatmap.longestStreak,
        totalStudyMinutes,
        weeklyStudyMinutes,
        weeklyGoalMinutes: (prefs?.dailyStudyMinutes || 90) * 5,
        conceptsMastered,
        totalConcepts: concepts.length,
        patternsMastered,
        totalPatterns: patterns.filter((p) => p.isConventionalPattern).length,
        pendingRevisionsCount: pendingRevisions.length,
        independentSolvingRate: summary.independentSolvingRate,
        interviewReadiness: summary.interviewReadiness,
        latestAssessmentScore: assessments[0]?.score ?? null,
      },
      heatmap,
      todayPlan,
      activeSession,
      upcomingRevisions: revisions.slice(0, 6),
      weakestConcepts,
      weakestPatterns,
      recentAttempts,
      recentActivity: activityEvents.slice(0, 10),
    };
  }
}
