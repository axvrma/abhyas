import { Body, Controller, Get, Inject, NotFoundException, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsInt, IsOptional, IsString } from 'class-validator';
import { evaluateDiagnostic } from '@abhyas/learning-engine';
import { formatDateInTimezone } from '@abhyas/analytics-engine';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthenticatedUser, CurrentUser } from '../common/auth.decorators.js';

class StartInterviewDto {
  @IsString()
  mode!: string;

  @IsOptional()
  @IsInt()
  timeLimitMins?: number;

  @IsOptional()
  @IsBoolean()
  isBlind?: boolean;

  @IsOptional()
  @IsString()
  collectionSlug?: string;
}

class SubmitInterviewDto {
  @IsInt()
  durationSeconds!: number;

  @IsInt()
  independentCompleted!: number;

  @IsInt()
  totalItems!: number;

  @IsInt()
  hintsUsed!: number;

  @IsOptional()
  @IsInt()
  approachQuality?: number;

  @IsOptional()
  @IsInt()
  complexityUnderstanding?: number;

  @IsOptional()
  @IsInt()
  edgeCaseCoverage?: number;

  @IsOptional()
  @IsInt()
  explanationQuality?: number;

  @IsOptional()
  @IsString()
  verificationSource?: string;

  @IsOptional()
  @IsArray()
  answers?: Array<{
    topic?: string;
    prompt?: string;
    correct: boolean;
    confidence?: number;
    timeSeconds?: number;
  }>;
}

const DIAGNOSTIC_QUESTIONS = [
  { id: 'd1', topic: 'Arrays and Strings', prompt: 'Given an unsorted array of integers, find two indices summing to target in O(N) average time.', options: ['Hash Map complement lookup', 'Nested loops O(N^2)', 'BFS traversal', 'Trie'], correctIndex: 0 },
  { id: 'd2', topic: 'Searching and Sorting', prompt: 'Minimum capacity to ship packages within D days is solved optimally using:', options: ['Binary Search on Answer + Greedy check', 'Topological Sort', 'Union Find', 'Bitwise XOR'], correctIndex: 0 },
  { id: 'd3', topic: 'Recursion', prompt: 'When enumerating all valid N-Queens boards and undoing invalid placements, which approach fits?', options: ['Backtracking with pruning', 'Sliding Window', 'Kadane Algorithm', 'Two Heaps'], correctIndex: 0 },
  { id: 'd4', topic: 'Linked Lists', prompt: 'Detecting the entry node of a cycle in a singly linked list in O(1) extra space uses:', options: ['Fast & Slow Pointers (Floyd cycle)', 'Monotonic Stack', 'Prefix Sum', 'Segment Tree'], correctIndex: 0 },
  { id: 'd5', topic: 'Trees', prompt: 'Finding the Diameter or Maximum Path Sum of a binary tree requires:', options: ['Post-order Tree DFS returning single-branch height/gain', 'Level-order BFS only', 'Cyclic Sort', 'Binary Indexed Tree'], correctIndex: 0 },
  { id: 'd6', topic: 'Graphs', prompt: 'Computing a valid build order from directed prerequisite edges (or detecting a cycle) uses:', options: ['Topological Sort (Kahn BFS / DFS)', 'Two Pointers', '0/1 Knapsack', 'Manacher'], correctIndex: 0 },
  { id: 'd7', topic: 'Dynamic Programming', prompt: 'Determining if an array can be partitioned into two equal-sum subsets reduces to:', options: ['0/1 Knapsack / Subset Sum DP', 'Dijkstra', 'Trie prefix search', 'Rabin-Karp'], correctIndex: 0 },
  { id: 'd8', topic: 'Complexity Analysis', prompt: 'What is the worst-case time complexity of building and querying Kth element via a size-K Min-Heap over N items?', options: ['O(N log K)', 'O(N^2)', 'O(K log N)', 'O(N log N) space O(N)'], correctIndex: 0 },
  { id: 'd9', topic: 'Pattern Recognition', prompt: 'Next Greater Element to the right for every element in an array runs in O(N) using:', options: ['Monotonic Stack', 'Two Heaps', 'Union Find', 'Interval DP'], correctIndex: 0 },
];

@ApiTags('Interview')
@Controller('api/interview')
export class InterviewController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get()
  async getInterviewOverview(@CurrentUser() user: AuthenticatedUser) {
    const [templates, history, prefs] = await Promise.all([
      this.prisma.assessment.findMany({ orderBy: { createdAt: 'asc' } }),
      this.prisma.assessmentAttempt.findMany({
        where: { userId: user.id },
        include: { assessment: true },
        orderBy: { startedAt: 'desc' },
        take: 25,
      }),
      this.prisma.userPreference.findUnique({ where: { userId: user.id } }),
    ]);

    return {
      templates,
      history,
      diagnosticCompleted: prefs?.diagnosticCompleted ?? false,
      diagnosticRecommendedStart: prefs?.diagnosticRecommendedStart ?? null,
      diagnosticQuestions: DIAGNOSTIC_QUESTIONS,
    };
  }

  @Post('skip-diagnostic')
  async skipDiagnostic(@CurrentUser() user: AuthenticatedUser) {
    await this.prisma.userPreference.update({
      where: { userId: user.id },
      data: { diagnosticCompleted: true, diagnosticRecommendedStart: 'Day 1 (Skipped Diagnostic)' },
    });
    return { skipped: true };
  }

  @Post('start')
  async startSession(@Body() dto: StartInterviewDto, @CurrentUser() user: AuthenticatedUser) {
    const isBlind =
      dto.isBlind ??
      ['BLIND_PRACTICE', 'PATTERN_RECOGNITION', 'MOCK_INTERVIEW', 'CURATED_COLLECTION'].includes(
        dto.mode,
      );
    const timeLimitMins = dto.timeLimitMins ?? 45;

    let assessment = await this.prisma.assessment.findFirst({ where: { mode: dto.mode } });
    if (!assessment) {
      assessment = await this.prisma.assessment.create({
        data: {
          title: `${dto.mode.replace(/_/g, ' ')} Session`,
          mode: dto.mode,
          timeLimitMins,
          isBlind,
        },
      });
    }

    // Select problems (for coding mock/blind/timed modes)
    let problems: Array<{
      id: string;
      slug: string;
      canonicalTitle: string;
      difficulty: string;
      primaryUrl: string | null;
      primaryPattern?: { title: string } | null;
    }> = [];

    if (dto.mode === 'CURATED_COLLECTION') {
      const col = await this.prisma.collection.findFirst({
        where: { slug: dto.collectionSlug || 'google-must-solve-20' },
        include: { items: { include: { problem: true } } },
      });
      const pool = (col?.items ?? []).map((i) => i.problem);
      problems = pool.sort(() => Math.random() - 0.5).slice(0, 2);
    } else if (
      ['BLIND_PRACTICE', 'MOCK_INTERVIEW', 'TIMED_SINGLE', 'WEAK_TOPIC', 'WEEKLY_ASSESSMENT'].includes(
        dto.mode,
      )
    ) {
      const count = dto.mode === 'TIMED_SINGLE' ? 1 : 2;
      const pool = await this.prisma.problem.findMany({
        where: { difficulty: { in: ['MEDIUM', 'HARD', 'EASY'] }, needsReview: false },
        take: 100,
        include: { primaryPattern: { select: { title: true } } },
      });
      problems = pool.sort(() => Math.random() - 0.5).slice(0, count);
    }

    const attempt = await this.prisma.assessmentAttempt.create({
      data: {
        userId: user.id,
        assessmentId: assessment.id,
        status: 'IN_PROGRESS',
        totalItems:
          dto.mode === 'DIAGNOSTIC'
            ? DIAGNOSTIC_QUESTIONS.length
            : problems.length || 5,
      },
    });

    // In blind mode, hide pattern labels until completed!
    const sanitizedProblems = problems.map((p) => ({
      id: p.id,
      slug: p.slug,
      canonicalTitle: p.canonicalTitle,
      difficulty: isBlind ? 'HIDDEN' : p.difficulty,
      primaryUrl: p.primaryUrl,
      patternLabel: isBlind ? null : p.primaryPattern?.title ?? null,
    }));

    return {
      session: attempt,
      assessment: { ...assessment, timeLimitMins, isBlind },
      problems: sanitizedProblems,
      questions: dto.mode === 'DIAGNOSTIC' ? DIAGNOSTIC_QUESTIONS : [],
    };
  }

  @Post('sessions/:id/submit')
  async submitSession(
    @Param('id') id: string,
    @Body() dto: SubmitInterviewDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const attempt = await this.prisma.assessmentAttempt.findFirst({
      where: { id, userId: user.id },
      include: { assessment: true },
    });
    if (!attempt) throw new NotFoundException('Interview session not found.');

    const now = new Date();
    const prefs = await this.prisma.userPreference.findUnique({ where: { userId: user.id } });
    const tz = prefs?.timezone || 'Asia/Kolkata';
    const localDateKey = formatDateInTimezone(now, tz);

    let score = 0;
    let feedback: Record<string, unknown> = {};

    if (attempt.assessment.mode === 'DIAGNOSTIC' && dto.answers?.length) {
      const diag = evaluateDiagnostic(
        dto.answers.map((a) => ({
          topic: a.topic || 'General',
          correct: a.correct,
          confidence: a.confidence ?? 3,
          timeSeconds: a.timeSeconds ?? 60,
        })),
      );
      score = diag.overallScore;
      feedback = diag as unknown as Record<string, unknown>;
      await this.prisma.userPreference.update({
        where: { userId: user.id },
        data: {
          diagnosticCompleted: true,
          diagnosticRecommendedStart: `Day ${diag.recommendedStartingDay} (${diag.recommendedMode})`,
          selectedPlannerMode: diag.recommendedMode,
        },
      });
    } else {
      const ratio = dto.totalItems > 0 ? dto.independentCompleted / dto.totalItems : 0;
      const rubricScores = [
        dto.approachQuality,
        dto.complexityUnderstanding,
        dto.edgeCaseCoverage,
        dto.explanationQuality,
      ].filter((v): v is number => typeof v === 'number');
      const rubricAvg =
        rubricScores.length > 0
          ? (rubricScores.reduce((s, v) => s + v, 0) / (rubricScores.length * 5)) * 100
          : ratio * 100;
      score = Math.round(ratio * 60 + rubricAvg * 0.4);
      feedback = {
        independentRatio: Math.round(ratio * 100),
        hintsUsed: dto.hintsUsed,
        summary:
          score >= 75
            ? 'Strong independent execution under timed conditions.'
            : 'Review missed patterns, edge cases, and time budgeting in your Mistake Journal.',
        disclaimer: 'Assessment score reflects recorded session evidence, not a hiring prediction.',
      };
    }

    const updated = await this.prisma.assessmentAttempt.update({
      where: { id },
      data: {
        status: 'COMPLETED',
        completedAt: now,
        durationSeconds: dto.durationSeconds,
        score,
        independentCompleted: dto.independentCompleted,
        totalItems: dto.totalItems,
        hintsUsed: dto.hintsUsed,
        approachQuality: dto.approachQuality ?? null,
        complexityUnderstanding: dto.complexityUnderstanding ?? null,
        edgeCaseCoverage: dto.edgeCaseCoverage ?? null,
        explanationQuality: dto.explanationQuality ?? null,
        verificationSource: dto.verificationSource || 'ASSESSMENT',
        answersJson: JSON.stringify(dto.answers ?? []),
        feedbackJson: JSON.stringify(feedback),
      },
      include: { assessment: true },
    });

    await this.prisma.activityEvent.create({
      data: {
        userId: user.id,
        eventType: 'ASSESSMENT_COMPLETED',
        entityId: updated.id,
        value: 1,
        localDateKey,
        timezone: tz,
        dedupKey: `assessment:${updated.id}`,
      },
    });

    return { session: updated, feedback };
  }
}
