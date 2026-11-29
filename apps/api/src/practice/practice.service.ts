import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { AttemptOutcome, MasteryLevel } from '@abhyas/shared-types';
import { aggregateEntityMastery, computeProblemMastery } from '@abhyas/learning-engine';
import { formatDateInTimezone } from '@abhyas/analytics-engine';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class PracticeService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async saveSolution(
    userId: string,
    problemId: string,
    input: {
      language: string;
      code: string;
      pseudocode?: string;
      scratchpad?: string;
      timeComplexity?: string;
      spaceComplexity?: string;
      explanation?: string;
      createVersionLabel?: string;
    },
  ) {
    const problem = await this.prisma.problem.findUnique({ where: { id: problemId } });
    if (!problem) throw new NotFoundException('Problem not found.');

    const solution = await this.prisma.solution.upsert({
      where: {
        userId_problemId_language: { userId, problemId, language: input.language },
      },
      update: {
        code: input.code,
        ...(input.pseudocode !== undefined ? { pseudocode: input.pseudocode } : {}),
        ...(input.scratchpad !== undefined ? { scratchpad: input.scratchpad } : {}),
        ...(input.timeComplexity !== undefined ? { timeComplexity: input.timeComplexity } : {}),
        ...(input.spaceComplexity !== undefined ? { spaceComplexity: input.spaceComplexity } : {}),
        ...(input.explanation !== undefined ? { explanation: input.explanation } : {}),
      },
      create: {
        userId,
        problemId,
        language: input.language,
        code: input.code,
        pseudocode: input.pseudocode ?? null,
        scratchpad: input.scratchpad ?? null,
        timeComplexity: input.timeComplexity ?? null,
        spaceComplexity: input.spaceComplexity ?? null,
        explanation: input.explanation ?? null,
      },
    });

    if (input.createVersionLabel) {
      await this.prisma.solutionVersion.create({
        data: {
          solutionId: solution.id,
          code: input.code,
          label: input.createVersionLabel,
        },
      });
    }

    return this.prisma.solution.findUnique({
      where: { id: solution.id },
      include: { versions: { orderBy: { createdAt: 'desc' }, take: 20 } },
    });
  }

  async recordAttempt(
    userId: string,
    problemId: string,
    input: {
      outcome: AttemptOutcome;
      verificationSource: string;
      language: string;
      durationSeconds: number;
      hintsUsed: number;
      isValidTiming?: boolean;
      timeComplexity?: string;
      spaceComplexity?: string;
      edgeCasesChecked?: string[];
      approachSummary?: string;
      reflection?: string;
      codeSnapshot?: string;
      studySessionId?: string;
      clientEventId?: string;
    },
  ) {
    // Idempotency guard for offline queue sync or double clicks
    if (input.clientEventId) {
      const existingAttempt = await this.prisma.attempt.findUnique({
        where: { clientEventId: input.clientEventId },
      });
      if (existingAttempt) {
        return { attempt: existingAttempt, deduplicated: true };
      }
    }

    const problem = await this.prisma.problem.findUnique({
      where: { id: problemId },
      include: { patterns: true, concepts: true },
    });
    if (!problem) throw new NotFoundException('Problem not found.');

    const prefs = await this.prisma.userPreference.findUnique({ where: { userId } });
    const timezone = prefs?.timezone || process.env.TZ || 'Asia/Kolkata';
    const now = new Date();
    const localDateKey = formatDateInTimezone(now, timezone);

    const priorAttemptCount = await this.prisma.attempt.count({
      where: { userId, problemId },
    });
    const priorIndependentCount = await this.prisma.attempt.count({
      where: {
        userId,
        problemId,
        outcome: { in: ['SOLVED_INDEPENDENTLY', 'SOLVED_OPTIMALLY'] },
        hintsUsed: 0,
      },
    });

    const result = await this.prisma.$transaction(async (tx) => {
      const attempt = await tx.attempt.create({
        data: {
          userId,
          problemId,
          studySessionId: input.studySessionId ?? null,
          outcome: input.outcome,
          verificationSource: input.verificationSource || 'USER_REPORTED',
          language: input.language || 'typescript',
          durationSeconds: Math.max(0, Math.round(input.durationSeconds || 0)),
          hintsUsed: Math.max(0, Math.round(input.hintsUsed || 0)),
          isValidTiming: input.isValidTiming ?? true,
          isFirstAttempt: priorAttemptCount === 0,
          timeComplexity: input.timeComplexity ?? null,
          spaceComplexity: input.spaceComplexity ?? null,
          edgeCasesCheckedJson: JSON.stringify(input.edgeCasesChecked ?? []),
          approachSummary: input.approachSummary ?? null,
          reflection: input.reflection ?? null,
          codeSnapshot: input.codeSnapshot ?? null,
          clientEventId: input.clientEventId ?? null,
        },
      });

      // Recompute problem mastery
      const [allAttempts, revisionSchedule, solutions, passedAssessments] = await Promise.all([
        tx.attempt.findMany({ where: { userId, problemId }, orderBy: { createdAt: 'asc' } }),
        tx.revisionSchedule.findUnique({
          where: { userId_problemId: { userId, problemId } },
          include: { attempts: { orderBy: { createdAt: 'asc' } } },
        }),
        tx.solution.findMany({ where: { userId, problemId } }),
        tx.assessmentAttempt.count({
          where: { userId, status: 'COMPLETED', score: { gte: 70 } },
        }),
      ]);

      const hasExplanation =
        Boolean(input.approachSummary?.trim()) ||
        solutions.some((s) => Boolean(s.explanation?.trim()));

      const masteryCalc = computeProblemMastery({
        attempts: allAttempts.map((a) => ({
          outcome: a.outcome as AttemptOutcome,
          hintsUsed: a.hintsUsed,
          createdAt: a.createdAt,
        })),
        revisions: (revisionSchedule?.attempts ?? []).map((r) => ({
          passed: r.passed,
          wasIndependent: r.wasIndependent,
          createdAt: r.createdAt,
        })),
        hasExplanation,
        passedVariationOrAssessment: passedAssessments > 0 && allAttempts.length >= 2,
      });

      const mastery = await tx.masteryRecord.upsert({
        where: {
          userId_entityType_entityKey: {
            userId,
            entityType: 'PROBLEM',
            entityKey: problemId,
          },
        },
        update: {
          problemId,
          level: masteryCalc.level,
          score: masteryCalc.score,
          explanation: masteryCalc.explanation,
          independentCount: masteryCalc.independentCount,
          assistedCount: masteryCalc.assistedCount,
          revisionPassCount: masteryCalc.revisionPassCount,
          revisionFailCount: masteryCalc.revisionFailCount,
          lastEvidenceAt: now,
        },
        create: {
          userId,
          entityType: 'PROBLEM',
          entityKey: problemId,
          problemId,
          level: masteryCalc.level,
          score: masteryCalc.score,
          explanation: masteryCalc.explanation,
          independentCount: masteryCalc.independentCount,
          assistedCount: masteryCalc.assistedCount,
          revisionPassCount: masteryCalc.revisionPassCount,
          revisionFailCount: masteryCalc.revisionFailCount,
          lastEvidenceAt: now,
        },
      });

      // Schedule spaced repetition if solved or understood and not yet scheduled
      const shouldScheduleRevision = [
        'UNDERSTOOD_SOLUTION',
        'SOLVED_WITH_HINTS',
        'SOLVED_INDEPENDENTLY',
        'SOLVED_OPTIMALLY',
        'NEEDS_REVISION',
      ].includes(input.outcome);

      if (shouldScheduleRevision && !revisionSchedule) {
        const nextDue = new Date(now.getTime() + 24 * 60 * 60 * 1000);
        await tx.revisionSchedule.create({
          data: {
            userId,
            problemId,
            mode: input.outcome === 'UNDERSTOOD_SOLUTION' ? 'IMPLEMENT_FROM_MEMORY' : 'SOLVE_AGAIN',
            intervalDays: 1,
            stepIndex: 0,
            dueDate: nextDue,
            status: 'PENDING',
          },
        });
      }

      // Log ActivityEvents (prevent double-counting newly solved unique problems on repeat independent solves!)
      if (input.outcome !== 'NOT_ATTEMPTED') {
        await tx.activityEvent.create({
          data: {
            userId,
            eventType: 'PROBLEM_ATTEMPTED',
            entityId: problemId,
            value: 1,
            localDateKey,
            timezone,
            dedupKey: `attempt:${attempt.id}`,
          },
        });
      }

      const isSolved = [
        'SOLVED_WITH_HINTS',
        'SOLVED_INDEPENDENTLY',
        'SOLVED_OPTIMALLY',
      ].includes(input.outcome);

      const isIndependent =
        (input.outcome === 'SOLVED_INDEPENDENTLY' || input.outcome === 'SOLVED_OPTIMALLY') &&
        input.hintsUsed === 0;

      if (isSolved && priorAttemptCount === 0) {
        await tx.activityEvent.create({
          data: {
            userId,
            eventType: 'PROBLEM_SOLVED',
            entityId: problemId,
            value: 1,
            localDateKey,
            timezone,
            dedupKey: `first-solve:${userId}:${problemId}`,
          },
        });
      }

      if (isIndependent) {
        if (priorIndependentCount === 0) {
          await tx.activityEvent.create({
            data: {
              userId,
              eventType: 'INDEPENDENT_SOLVE',
              entityId: problemId,
              value: 1,
              localDateKey,
              timezone,
              dedupKey: `first-ind:${userId}:${problemId}`,
            },
          });
        } else {
          // Repeated independent solution counts as revision activity, not a new unique solve
          await tx.activityEvent.create({
            data: {
              userId,
              eventType: 'REVISION_COMPLETED',
              entityId: problemId,
              value: 1,
              localDateKey,
              timezone,
              dedupKey: `repeat-rev:${attempt.id}`,
            },
          });
        }
      }

      const mins = Math.round((input.durationSeconds || 0) / 60);
      if (mins >= 1) {
        await tx.activityEvent.create({
          data: {
            userId,
            eventType: 'STUDY_MINUTES',
            entityId: problemId,
            value: mins,
            localDateKey,
            timezone,
            dedupKey: `mins:${attempt.id}`,
          },
        });
      }

      // Sync Pattern & Concept Mastery Records
      for (const pp of problem.patterns) {
        const siblingIds = (
          await tx.problemPattern.findMany({
            where: { patternId: pp.patternId },
            select: { problemId: true },
          })
        ).map((x) => x.problemId);
        const siblingMasteries = await tx.masteryRecord.findMany({
          where: { userId, entityType: 'PROBLEM', problemId: { in: siblingIds } },
        });
        const mById = new Map(siblingMasteries.map((m) => [m.problemId, m.level as MasteryLevel]));
        const levels = siblingIds.map((pid) => mById.get(pid) ?? 'L0');
        const pat = await tx.pattern.findUnique({ where: { id: pp.patternId } });
        const agg = aggregateEntityMastery(levels, pat?.title ?? 'Pattern');

        await tx.masteryRecord.upsert({
          where: {
            userId_entityType_entityKey: {
              userId,
              entityType: 'PATTERN',
              entityKey: pp.patternId,
            },
          },
          update: {
            patternId: pp.patternId,
            level: agg.level,
            score: agg.score,
            explanation: agg.explanation,
            lastEvidenceAt: now,
          },
          create: {
            userId,
            entityType: 'PATTERN',
            entityKey: pp.patternId,
            patternId: pp.patternId,
            level: agg.level,
            score: agg.score,
            explanation: agg.explanation,
            lastEvidenceAt: now,
          },
        });
      }

      for (const pc of problem.concepts) {
        const siblingIds = (
          await tx.problemConcept.findMany({
            where: { conceptId: pc.conceptId },
            select: { problemId: true },
          })
        ).map((x) => x.problemId);
        const siblingMasteries = await tx.masteryRecord.findMany({
          where: { userId, entityType: 'PROBLEM', problemId: { in: siblingIds } },
        });
        const mById = new Map(siblingMasteries.map((m) => [m.problemId, m.level as MasteryLevel]));
        const levels = siblingIds.map((pid) => mById.get(pid) ?? 'L0');
        const con = await tx.concept.findUnique({ where: { id: pc.conceptId } });
        const agg = aggregateEntityMastery(levels, con?.title ?? 'Concept');

        await tx.masteryRecord.upsert({
          where: {
            userId_entityType_entityKey: {
              userId,
              entityType: 'CONCEPT',
              entityKey: pc.conceptId,
            },
          },
          update: {
            conceptId: pc.conceptId,
            level: agg.level,
            score: agg.score,
            explanation: agg.explanation,
            lastEvidenceAt: now,
          },
          create: {
            userId,
            entityType: 'CONCEPT',
            entityKey: pc.conceptId,
            conceptId: pc.conceptId,
            level: agg.level,
            score: agg.score,
            explanation: agg.explanation,
            lastEvidenceAt: now,
          },
        });
      }

      return { attempt, mastery };
    });

    return { ...result, deduplicated: false };
  }
}
