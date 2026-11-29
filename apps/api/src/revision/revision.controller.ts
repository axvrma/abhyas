import { Body, Controller, Get, Inject, NotFoundException, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsInt, IsOptional, IsString } from 'class-validator';
import { AttemptOutcome } from '@abhyas/shared-types';
import { computeNextRevisionSchedule, computeProblemMastery } from '@abhyas/learning-engine';
import { formatDateInTimezone } from '@abhyas/analytics-engine';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthenticatedUser, CurrentUser } from '../common/auth.decorators.js';

class RecordRevisionDto {
  @IsString()
  mode!: string;

  @IsBoolean()
  passed!: boolean;

  @IsBoolean()
  wasIndependent!: boolean;

  @IsInt()
  durationSeconds!: number;

  @IsInt()
  confidenceScore!: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

class SnoozeRevisionDto {
  @IsInt()
  days!: number;
}

class BulkRevisionDto {
  @IsArray()
  problemIds!: string[];

  @IsOptional()
  @IsString()
  mode?: string;
}

@ApiTags('Revision')
@Controller('api/revision')
export class RevisionController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get()
  async getRevisionOverview(@CurrentUser() user: AuthenticatedUser) {
    const now = new Date();
    const endOfToday = new Date(now.getTime() + 12 * 60 * 60 * 1000);

    const [schedules, history, dueFlashcards] = await Promise.all([
      this.prisma.revisionSchedule.findMany({
        where: { userId: user.id },
        include: {
          problem: {
            select: {
              id: true,
              slug: true,
              canonicalTitle: true,
              difficulty: true,
              primaryPattern: { select: { title: true, slug: true } },
            },
          },
        },
        orderBy: { dueDate: 'asc' },
      }),
      this.prisma.revisionAttempt.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
        take: 30,
        include: {
          schedule: {
            include: { problem: { select: { id: true, canonicalTitle: true, slug: true } } },
          },
        },
      }),
      this.prisma.flashcard.count({
        where: { dueDate: { lte: endOfToday } },
      }),
    ]);

    const overdue = schedules.filter((s) => s.status === 'PENDING' && s.dueDate < now);
    const dueToday = schedules.filter(
      (s) => s.status === 'PENDING' && s.dueDate >= now && s.dueDate <= endOfToday,
    );
    const upcoming = schedules.filter((s) => s.dueDate > endOfToday);
    const estimatedQueueMinutes = [...overdue, ...dueToday].reduce(
      (sum, s) => sum + s.estimatedMinutes,
      0,
    );

    return {
      overdue,
      dueToday,
      upcoming,
      estimatedQueueMinutes,
      dueFlashcards,
      history,
    };
  }

  @Post(':scheduleId/attempt')
  async recordRevision(
    @Param('scheduleId') scheduleId: string,
    @Body() dto: RecordRevisionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const schedule = await this.prisma.revisionSchedule.findFirst({
      where: { id: scheduleId, userId: user.id },
    });
    if (!schedule) throw new NotFoundException('Revision schedule not found.');

    const now = new Date();
    const prefs = await this.prisma.userPreference.findUnique({ where: { userId: user.id } });
    const tz = prefs?.timezone || 'Asia/Kolkata';
    const localDateKey = formatDateInTimezone(now, tz);

    const next = computeNextRevisionSchedule({
      currentIntervalDays: schedule.intervalDays,
      currentStepIndex: schedule.stepIndex,
      easeFactor: schedule.easeFactor,
      passed: dto.passed,
      wasIndependent: dto.wasIndependent,
      confidenceScore: dto.confidenceScore,
      reviewedAt: now,
    });

    const result = await this.prisma.$transaction(async (tx) => {
      const attempt = await tx.revisionAttempt.create({
        data: {
          userId: user.id,
          scheduleId: schedule.id,
          mode: dto.mode || schedule.mode,
          passed: dto.passed,
          wasIndependent: dto.wasIndependent,
          durationSeconds: dto.durationSeconds,
          confidenceScore: dto.confidenceScore,
          notes: dto.notes ?? null,
          previousIntervalDays: schedule.intervalDays,
          nextIntervalDays: next.nextIntervalDays,
        },
      });

      const updatedSchedule = await tx.revisionSchedule.update({
        where: { id: schedule.id },
        data: {
          intervalDays: next.nextIntervalDays,
          stepIndex: next.nextStepIndex,
          easeFactor: next.nextEaseFactor,
          dueDate: next.dueDate,
          lastReviewedAt: now,
          status: 'PENDING',
        },
      });

      // Recompute problem mastery (can decay on failure or promote to L4/L5!)
      const [allAttempts, allRevAttempts, solutions, passedAssessments] = await Promise.all([
        tx.attempt.findMany({
          where: { userId: user.id, problemId: schedule.problemId },
          orderBy: { createdAt: 'asc' },
        }),
        tx.revisionAttempt.findMany({
          where: { userId: user.id, scheduleId: schedule.id },
          orderBy: { createdAt: 'asc' },
        }),
        tx.solution.findMany({ where: { userId: user.id, problemId: schedule.problemId } }),
        tx.assessmentAttempt.count({
          where: { userId: user.id, status: 'COMPLETED', score: { gte: 70 } },
        }),
      ]);

      const hasExplanation = solutions.some((s) => Boolean(s.explanation?.trim()));
      const calc = computeProblemMastery({
        attempts: allAttempts.map((a) => ({
          outcome: a.outcome as AttemptOutcome,
          hintsUsed: a.hintsUsed,
          createdAt: a.createdAt,
        })),
        revisions: allRevAttempts.map((r) => ({
          passed: r.passed,
          wasIndependent: r.wasIndependent,
          createdAt: r.createdAt,
        })),
        hasExplanation,
        passedVariationOrAssessment: passedAssessments > 0,
      });

      await tx.masteryRecord.upsert({
        where: {
          userId_entityType_entityKey: {
            userId: user.id,
            entityType: 'PROBLEM',
            entityKey: schedule.problemId,
          },
        },
        update: {
          level: calc.level,
          score: calc.score,
          explanation: calc.explanation,
          revisionPassCount: calc.revisionPassCount,
          revisionFailCount: calc.revisionFailCount,
          lastEvidenceAt: now,
        },
        create: {
          userId: user.id,
          entityType: 'PROBLEM',
          entityKey: schedule.problemId,
          problemId: schedule.problemId,
          level: calc.level,
          score: calc.score,
          explanation: calc.explanation,
          revisionPassCount: calc.revisionPassCount,
          revisionFailCount: calc.revisionFailCount,
          lastEvidenceAt: now,
        },
      });

      await tx.activityEvent.create({
        data: {
          userId: user.id,
          eventType: 'REVISION_COMPLETED',
          entityId: schedule.problemId,
          value: 1,
          localDateKey,
          timezone: tz,
          dedupKey: `rev:${attempt.id}`,
        },
      });

      return { attempt, schedule: updatedSchedule, mastery: calc, recommendation: next.recommendation };
    });

    return result;
  }

  @Post(':scheduleId/snooze')
  async snooze(
    @Param('scheduleId') scheduleId: string,
    @Body() dto: SnoozeRevisionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const schedule = await this.prisma.revisionSchedule.findFirst({
      where: { id: scheduleId, userId: user.id },
    });
    if (!schedule) throw new NotFoundException('Revision schedule not found.');
    const days = Math.min(30, Math.max(1, dto.days || 1));
    const dueDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    return this.prisma.revisionSchedule.update({
      where: { id: schedule.id },
      data: { dueDate, status: 'PENDING' },
    });
  }

  @Post('bulk')
  async createBulkRevisions(
    @Body() dto: BulkRevisionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const now = new Date();
    let created = 0;
    for (const problemId of dto.problemIds) {
      const existing = await this.prisma.revisionSchedule.findUnique({
        where: { userId_problemId: { userId: user.id, problemId } },
      });
      if (!existing) {
        await this.prisma.revisionSchedule.create({
          data: {
            userId: user.id,
            problemId,
            mode: dto.mode || 'SOLVE_AGAIN',
            dueDate: now,
            intervalDays: 1,
            stepIndex: 0,
            status: 'PENDING',
          },
        });
        created += 1;
      }
    }
    return { created };
  }
}
