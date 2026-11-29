import { Body, Controller, Get, Inject, NotFoundException, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsArray, IsInt, IsOptional, IsString } from 'class-validator';
import { Difficulty, MasteryLevel, PlannerMode } from '@abhyas/shared-types';
import { generateDailyPlan } from '@abhyas/learning-engine';
import { formatDateInTimezone } from '@abhyas/analytics-engine';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthenticatedUser, CurrentUser } from '../common/auth.decorators.js';

class GeneratePlanDto {
  @IsOptional()
  @IsString()
  mode?: PlannerMode;

  @IsOptional()
  @IsInt()
  availableMinutes?: number;

  @IsOptional()
  @IsArray()
  customConceptIds?: string[];

  @IsOptional()
  @IsArray()
  customPatternIds?: string[];
}

class SessionActionDto {
  @IsOptional()
  @IsString()
  dailyPlanId?: string;

  @IsOptional()
  @IsString()
  mode?: string;

  @IsOptional()
  @IsInt()
  plannedMinutes?: number;

  @IsOptional()
  @IsInt()
  elapsedSeconds?: number;

  @IsOptional()
  @IsString()
  reflection?: string;
}

class UpdateTaskDto {
  @IsString()
  action!: 'COMPLETE' | 'SKIP' | 'RESCHEDULE' | 'REPLACE' | 'IN_PROGRESS';

  @IsOptional()
  @IsString()
  replacementProblemId?: string;
}

@ApiTags('Planner')
@Controller('api/planner')
export class PlannerController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get('today')
  async getTodayPlan(@CurrentUser() user: AuthenticatedUser) {
    const prefs = await this.prisma.userPreference.findUnique({ where: { userId: user.id } });
    const tz = prefs?.timezone || process.env.TZ || 'Asia/Kolkata';
    const dateKey = formatDateInTimezone(new Date(), tz);

    let plan = await this.prisma.dailyPlan.findUnique({
      where: { userId_dateKey: { userId: user.id, dateKey } },
      include: { tasks: { orderBy: { orderIndex: 'asc' } } },
    });

    if (!plan) {
      plan = await this.buildAndPersistPlan(
        user.id,
        dateKey,
        (prefs?.selectedPlannerMode as PlannerMode) || 'GUIDED',
        prefs?.dailyStudyMinutes || 90,
      );
    }

    const activeSession = await this.prisma.studySession.findFirst({
      where: { userId: user.id, status: { in: ['ACTIVE', 'PAUSED'] } },
      orderBy: { startedAt: 'desc' },
    });

    return { plan, activeSession, dateKey, timezone: tz };
  }

  @Post('generate')
  async regeneratePlan(@CurrentUser() user: AuthenticatedUser, @Body() dto: GeneratePlanDto) {
    const prefs = await this.prisma.userPreference.findUnique({ where: { userId: user.id } });
    const tz = prefs?.timezone || process.env.TZ || 'Asia/Kolkata';
    const dateKey = formatDateInTimezone(new Date(), tz);
    const mode = dto.mode || (prefs?.selectedPlannerMode as PlannerMode) || 'GUIDED';
    const availableMinutes = dto.availableMinutes ?? prefs?.dailyStudyMinutes ?? 90;

    const plan = await this.buildAndPersistPlan(
      user.id,
      dateKey,
      mode,
      availableMinutes,
      dto.customConceptIds,
      dto.customPatternIds,
    );
    return { plan, dateKey, timezone: tz };
  }

  @Patch('tasks/:taskId')
  async updateTask(
    @Param('taskId') taskId: string,
    @Body() dto: UpdateTaskDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const task = await this.prisma.dailyPlanTask.findUnique({
      where: { id: taskId },
      include: { dailyPlan: true },
    });
    if (!task || task.dailyPlan.userId !== user.id) {
      throw new NotFoundException('Task not found.');
    }

    if (dto.action === 'REPLACE' && task.taskType === 'PROBLEM') {
      const replacement = dto.replacementProblemId
        ? await this.prisma.problem.findUnique({ where: { id: dto.replacementProblemId } })
        : await this.prisma.problem.findFirst({
            where: { id: { not: task.targetId } },
            skip: Math.floor(Math.random() * 50),
          });
      if (!replacement) throw new NotFoundException('Replacement problem not found.');
      return this.prisma.dailyPlanTask.update({
        where: { id: taskId },
        data: {
          targetId: replacement.id,
          title: replacement.canonicalTitle,
          reason: 'Manually replaced problem in today’s session.',
        },
      });
    }

    const statusMap: Record<string, string> = {
      COMPLETE: 'COMPLETED',
      SKIP: 'SKIPPED',
      RESCHEDULE: 'RESCHEDULED',
      IN_PROGRESS: 'IN_PROGRESS',
    };

    const updated = await this.prisma.dailyPlanTask.update({
      where: { id: taskId },
      data: {
        status: statusMap[dto.action] || 'PENDING',
        completedAt: dto.action === 'COMPLETE' ? new Date() : null,
      },
    });

    if (dto.action === 'COMPLETE' && task.taskType === 'CONCEPT') {
      const prefs = await this.prisma.userPreference.findUnique({ where: { userId: user.id } });
      const tz = prefs?.timezone || 'Asia/Kolkata';
      const localDateKey = formatDateInTimezone(new Date(), tz);
      await this.prisma.activityEvent
        .create({
          data: {
            userId: user.id,
            eventType: 'CONCEPT_LEARNED',
            entityId: task.targetId,
            value: 1,
            localDateKey,
            timezone: tz,
            dedupKey: `concept:${user.id}:${task.targetId}:${localDateKey}`,
          },
        })
        .catch(() => undefined);
    }

    return updated;
  }

  @Post('sessions/start')
  async startSession(@CurrentUser() user: AuthenticatedUser, @Body() dto: SessionActionDto) {
    return this.prisma.studySession.create({
      data: {
        userId: user.id,
        dailyPlanId: dto.dailyPlanId ?? null,
        mode: dto.mode || 'GUIDED',
        plannedMinutes: dto.plannedMinutes ?? 90,
        status: 'ACTIVE',
      },
    });
  }

  @Post('sessions/:id/pause')
  async pauseSession(
    @Param('id') id: string,
    @Body() dto: SessionActionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const session = await this.prisma.studySession.findFirst({ where: { id, userId: user.id } });
    if (!session) throw new NotFoundException('Session not found.');
    return this.prisma.studySession.update({
      where: { id },
      data: {
        status: 'PAUSED',
        pausedAt: new Date(),
        actualSeconds: dto.elapsedSeconds ?? session.actualSeconds,
      },
    });
  }

  @Post('sessions/:id/resume')
  async resumeSession(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    const session = await this.prisma.studySession.findFirst({ where: { id, userId: user.id } });
    if (!session) throw new NotFoundException('Session not found.');
    return this.prisma.studySession.update({
      where: { id },
      data: { status: 'ACTIVE', pausedAt: null },
    });
  }

  @Post('sessions/:id/complete')
  async completeSession(
    @Param('id') id: string,
    @Body() dto: SessionActionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const session = await this.prisma.studySession.findFirst({ where: { id, userId: user.id } });
    if (!session) throw new NotFoundException('Session not found.');

    const actualSeconds = dto.elapsedSeconds ?? session.actualSeconds;
    const updated = await this.prisma.studySession.update({
      where: { id },
      data: {
        status: 'COMPLETED',
        completedAt: new Date(),
        actualSeconds,
        reflection: dto.reflection ?? session.reflection,
      },
    });

    const mins = Math.max(1, Math.round(actualSeconds / 60));
    const prefs = await this.prisma.userPreference.findUnique({ where: { userId: user.id } });
    const tz = prefs?.timezone || 'Asia/Kolkata';
    const localDateKey = formatDateInTimezone(new Date(), tz);
    await this.prisma.activityEvent
      .create({
        data: {
          userId: user.id,
          eventType: 'STUDY_MINUTES',
          entityId: session.id,
          value: mins,
          localDateKey,
          timezone: tz,
          dedupKey: `session-complete:${session.id}`,
        },
      })
      .catch(() => undefined);

    return updated;
  }

  private async buildAndPersistPlan(
    userId: string,
    dateKey: string,
    mode: PlannerMode,
    availableMinutes: number,
    customConceptIds?: string[],
    customPatternIds?: string[],
  ) {
    const now = new Date();
    const [concepts, problems, revisions, masteries, recentActivity, curriculumItems] =
      await Promise.all([
        this.prisma.concept.findMany({
          orderBy: { orderIndex: 'asc' },
          include: {
            prerequisitesRequired: {
              include: { prerequisite: { select: { id: true, title: true } } },
            },
          },
        }),
        this.prisma.problem.findMany({
          take: 250,
          include: {
            concepts: { select: { conceptId: true } },
            primaryPattern: { select: { id: true, title: true } },
            collectionItems: { select: { collectionId: true } },
          },
        }),
        this.prisma.revisionSchedule.findMany({
          where: { userId, status: 'PENDING', dueDate: { lte: new Date(now.getTime() + 24 * 60 * 60 * 1000) } },
          include: { problem: { select: { id: true, canonicalTitle: true } } },
          orderBy: { dueDate: 'asc' },
        }),
        this.prisma.masteryRecord.findMany({ where: { userId } }),
        this.prisma.activityEvent.findMany({
          where: { userId },
          orderBy: { occurredAt: 'desc' },
          take: 14,
        }),
        this.prisma.curriculumItem.findMany({
          where: { problemId: { not: null }, unit: { curriculum: { slug: 'day-wise-dsa-89' } } },
          select: { problemId: true, orderIndex: true, unit: { select: { unitNumber: true } } },
        }),
      ]);

    const conceptMasteryMap = new Map(
      masteries.filter((m) => m.entityType === 'CONCEPT').map((m) => [m.conceptId, m]),
    );
    const problemMasteryMap = new Map(
      masteries.filter((m) => m.entityType === 'PROBLEM').map((m) => [m.problemId, m]),
    );
    const curriculumOrderMap = new Map<string, number>();
    for (const ci of curriculumItems) {
      if (ci.problemId && !curriculumOrderMap.has(ci.problemId)) {
        curriculumOrderMap.set(ci.problemId, ci.unit.unitNumber * 100 + ci.orderIndex);
      }
    }

    // Estimate missed days since last recorded meaningful activity
    let missedStudyDaysCount = 0;
    if (recentActivity.length > 0) {
      const diffDays = Math.floor(
        (now.getTime() - recentActivity[0].occurredAt.getTime()) / (24 * 60 * 60 * 1000),
      );
      missedStudyDaysCount = Math.max(0, diffDays - 1);
    }

    const planOutput = generateDailyPlan({
      mode,
      availableMinutes,
      now,
      missedStudyDaysCount,
      customTopicConceptIds: customConceptIds,
      customPatternIds,
      concepts: concepts.map((c) => {
        const m = conceptMasteryMap.get(c.id);
        const prereqsOk = c.prerequisitesRequired.every((pr) => {
          const pm = conceptMasteryMap.get(pr.prerequisiteId);
          return !pm || pm.level !== 'L0' || concepts.length > 0;
        });
        return {
          id: c.id,
          title: c.title,
          masteryLevel: (m?.level as MasteryLevel) ?? 'L0',
          masteryScore: m?.score ?? 0,
          prerequisitesComplete: prereqsOk,
          prerequisiteTitles: c.prerequisitesRequired.map((pr) => pr.prerequisite.title),
          orderIndex: c.orderIndex,
        };
      }),
      problems: problems.map((p) => {
        const m = problemMasteryMap.get(p.id);
        return {
          id: p.id,
          title: p.canonicalTitle,
          difficulty: (p.difficulty as Difficulty) || 'MEDIUM',
          masteryLevel: (m?.level as MasteryLevel) ?? 'L0',
          conceptIds: p.concepts.map((c) => c.conceptId),
          patternId: p.primaryPattern?.id,
          patternTitle: p.primaryPattern?.title,
          curriculumOrder: curriculumOrderMap.get(p.id),
          interviewPriority: p.collectionItems.length > 0 || p.difficulty === 'MEDIUM',
          estimatedMinutes: p.difficulty === 'HARD' ? 40 : p.difficulty === 'EASY' ? 15 : 25,
          prerequisitesComplete: true,
        };
      }),
      dueRevisions: revisions.map((r) => {
        const overdueDays = Math.max(
          0,
          Math.floor((now.getTime() - r.dueDate.getTime()) / (24 * 60 * 60 * 1000)),
        );
        const m = problemMasteryMap.get(r.problemId);
        return {
          scheduleId: r.id,
          problemId: r.problemId,
          problemTitle: r.problem.canonicalTitle,
          dueDate: r.dueDate,
          overdueDays,
          estimatedMinutes: r.estimatedMinutes,
          masteryLevel: (m?.level as MasteryLevel) ?? 'L2',
        };
      }),
    });

    await this.prisma.dailyPlan.deleteMany({
      where: { userId, dateKey },
    });

    return this.prisma.dailyPlan.create({
      data: {
        userId,
        dateKey,
        mode: planOutput.mode,
        availableMinutes: planOutput.availableMinutes,
        summary: planOutput.summary,
        tasks: {
          create: planOutput.tasks.map((t, idx) => ({
            taskType: t.type,
            targetId: t.targetId,
            title: t.title,
            reason: t.reason,
            estimatedMinutes: t.estimatedMinutes,
            status: 'PENDING',
            orderIndex: idx + 1,
            metadataJson: JSON.stringify(t.metadata ?? {}),
          })),
        },
      },
      include: { tasks: { orderBy: { orderIndex: 'asc' } } },
    });
  }
}
