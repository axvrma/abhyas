import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsOptional, IsString } from 'class-validator';
import { resolveCanonicalSlug } from '@abhyas/content-importer';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthenticatedUser, CurrentUser } from '../common/auth.decorators.js';

class CreateProblemDto {
  @IsString()
  canonicalTitle!: string;

  @IsOptional()
  @IsString()
  difficulty?: string;

  @IsOptional()
  @IsString()
  primaryPatternId?: string;

  @IsOptional()
  @IsString()
  primaryUrl?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  conceptIds?: string[];
}

class UpdateProblemDto {
  @IsOptional()
  @IsString()
  canonicalTitle?: string;

  @IsOptional()
  @IsString()
  difficulty?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  primaryPatternId?: string;

  @IsOptional()
  @IsString()
  primaryUrl?: string;

  @IsOptional()
  @IsString()
  personalNotes?: string;

  @IsOptional()
  @IsBoolean()
  isBookmarked?: boolean;

  @IsOptional()
  @IsBoolean()
  needsReview?: boolean;

  @IsOptional()
  @IsString()
  estimatedTimeComplexity?: string;

  @IsOptional()
  @IsString()
  estimatedSpaceComplexity?: string;
}

class MergeProblemDto {
  @IsString()
  duplicateProblemId!: string;
}

class CreateTestCaseDto {
  @IsString()
  name!: string;

  @IsString()
  input!: string;

  @IsString()
  expectedOutput!: string;
}

@ApiTags('Problems')
@Controller('api/problems')
export class ProblemsController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get()
  async listProblems(
    @CurrentUser() user: AuthenticatedUser,
    @Query('q') q?: string,
    @Query('difficulty') difficulty?: string,
    @Query('patternId') patternId?: string,
    @Query('conceptId') conceptId?: string,
    @Query('bookmarked') bookmarked?: string,
    @Query('needsReview') needsReview?: string,
    @Query('mastery') mastery?: string,
    @Query('page') page = '1',
    @Query('pageSize') pageSize = '50',
  ) {
    const pNum = Math.max(1, Number(page) || 1);
    const take = Math.min(100, Math.max(1, Number(pageSize) || 50));
    const skip = (pNum - 1) * take;

    const where: Record<string, unknown> = {};
    if (q?.trim()) {
      where.OR = [
        { canonicalTitle: { contains: q.trim() } },
        { aliases: { some: { alias: { contains: q.trim() } } } },
      ];
    }
    if (difficulty && difficulty !== 'ALL') {
      where.difficulty = difficulty.toUpperCase();
    }
    if (patternId) {
      where.patterns = { some: { patternId } };
    }
    if (conceptId) {
      where.concepts = { some: { conceptId } };
    }
    if (bookmarked === 'true') {
      where.isBookmarked = true;
    }
    if (needsReview === 'true') {
      where.needsReview = true;
    }

    const [total, items, masteries] = await Promise.all([
      this.prisma.problem.count({ where }),
      this.prisma.problem.findMany({
        where,
        skip,
        take,
        orderBy: [{ canonicalTitle: 'asc' }],
        include: {
          primaryPattern: { select: { id: true, title: true, slug: true } },
          aliases: { select: { alias: true } },
          _count: { select: { curriculumItems: true, collectionItems: true, attempts: true } },
        },
      }),
      this.prisma.masteryRecord.findMany({
        where: { userId: user.id, entityType: 'PROBLEM' },
      }),
    ]);

    const mMap = new Map(masteries.map((m) => [m.problemId, m]));
    let mapped = items.map((p) => ({
      ...p,
      mastery: mMap.get(p.id) ?? { level: 'L0', score: 0, explanation: 'Not attempted yet.' },
    }));

    if (mastery && mastery !== 'ALL') {
      mapped = mapped.filter((m) => m.mastery.level === mastery);
    }

    return {
      total,
      page: pNum,
      pageSize: take,
      items: mapped,
    };
  }

  @Get(':idOrSlug')
  async getProblem(@Param('idOrSlug') idOrSlug: string, @CurrentUser() user: AuthenticatedUser) {
    const problem = await this.prisma.problem.findFirst({
      where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
      include: {
        primaryPattern: true,
        aliases: true,
        patterns: { include: { pattern: true } },
        concepts: { include: { concept: true } },
        curriculumItems: {
          include: {
            unit: { include: { curriculum: { select: { id: true, slug: true, title: true } } } },
          },
        },
        collectionItems: {
          include: { collection: { select: { id: true, slug: true, title: true } } },
        },
        testCases: { orderBy: { createdAt: 'asc' } },
        attempts: { where: { userId: user.id }, orderBy: { createdAt: 'desc' }, take: 20 },
        solutions: {
          where: { userId: user.id },
          include: { versions: { orderBy: { createdAt: 'desc' }, take: 20 } },
        },
        notes: { where: { userId: user.id }, orderBy: { updatedAt: 'desc' } },
        mistakes: { where: { userId: user.id }, orderBy: { createdAt: 'desc' } },
        revisionSchedules: { where: { userId: user.id } },
      },
    });
    if (!problem) throw new NotFoundException('Problem not found.');

    const mastery = await this.prisma.masteryRecord.findUnique({
      where: {
        userId_entityType_entityKey: {
          userId: user.id,
          entityType: 'PROBLEM',
          entityKey: problem.id,
        },
      },
    });

    return {
      ...problem,
      mastery: mastery ?? { level: 'L0', score: 0, explanation: 'Not attempted yet.' },
    };
  }

  @Post()
  async createProblem(@Body() dto: CreateProblemDto) {
    const slug = resolveCanonicalSlug(dto.canonicalTitle, dto.primaryUrl);
    const existing = await this.prisma.problem.findUnique({ where: { slug } });
    if (existing) {
      throw new BadRequestException(`Canonical problem "${existing.canonicalTitle}" already exists.`);
    }

    const problem = await this.prisma.problem.create({
      data: {
        slug,
        canonicalTitle: dto.canonicalTitle.trim(),
        difficulty: (dto.difficulty?.toUpperCase() || 'UNKNOWN') as string,
        primaryPatternId: dto.primaryPatternId || null,
        primaryUrl: dto.primaryUrl?.trim() || null,
        platformLinksJson: dto.primaryUrl
          ? JSON.stringify([{ platform: 'External', url: dto.primaryUrl.trim() }])
          : '[]',
        description: dto.description?.trim() || null,
        sourceOrigin: 'MANUAL_USER',
        patterns: dto.primaryPatternId
          ? { create: { patternId: dto.primaryPatternId, isPrimary: true } }
          : undefined,
        concepts: dto.conceptIds?.length
          ? { create: dto.conceptIds.map((conceptId) => ({ conceptId })) }
          : undefined,
      },
    });

    await this.prisma.upsertSearchEntry(
      'PROBLEM',
      problem.id,
      problem.canonicalTitle,
      problem.difficulty,
      problem.description || problem.sourceOrigin,
    );

    return problem;
  }

  @Patch(':id')
  async updateProblem(@Param('id') id: string, @Body() dto: UpdateProblemDto) {
    const existing = await this.prisma.problem.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Problem not found.');

    const updated = await this.prisma.problem.update({
      where: { id },
      data: {
        ...(dto.canonicalTitle !== undefined ? { canonicalTitle: dto.canonicalTitle.trim() } : {}),
        ...(dto.difficulty !== undefined ? { difficulty: dto.difficulty.toUpperCase() } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.primaryPatternId !== undefined ? { primaryPatternId: dto.primaryPatternId || null } : {}),
        ...(dto.primaryUrl !== undefined ? { primaryUrl: dto.primaryUrl || null } : {}),
        ...(dto.personalNotes !== undefined ? { personalNotes: dto.personalNotes } : {}),
        ...(dto.isBookmarked !== undefined ? { isBookmarked: dto.isBookmarked } : {}),
        ...(dto.needsReview !== undefined ? { needsReview: dto.needsReview } : {}),
        ...(dto.estimatedTimeComplexity !== undefined
          ? { estimatedTimeComplexity: dto.estimatedTimeComplexity }
          : {}),
        ...(dto.estimatedSpaceComplexity !== undefined
          ? { estimatedSpaceComplexity: dto.estimatedSpaceComplexity }
          : {}),
      },
    });

    await this.prisma.upsertSearchEntry(
      'PROBLEM',
      updated.id,
      updated.canonicalTitle,
      updated.difficulty,
      updated.description || updated.personalNotes || updated.sourceOrigin,
    );

    return updated;
  }

  @Post(':id/merge')
  async mergeDuplicateProblem(@Param('id') targetId: string, @Body() dto: MergeProblemDto) {
    if (targetId === dto.duplicateProblemId) {
      throw new BadRequestException('Cannot merge a problem into itself.');
    }
    const [target, dup] = await Promise.all([
      this.prisma.problem.findUnique({ where: { id: targetId } }),
      this.prisma.problem.findUnique({ where: { id: dto.duplicateProblemId } }),
    ]);
    if (!target || !dup) throw new NotFoundException('Problem not found.');

    await this.prisma.$transaction(async (tx) => {
      await tx.problemAlias.upsert({
        where: { problemId_alias: { problemId: targetId, alias: dup.canonicalTitle } },
        update: {},
        create: { problemId: targetId, alias: dup.canonicalTitle, source: 'MANUAL_MERGE' },
      });
      await tx.curriculumItem.updateMany({
        where: { problemId: dup.id },
        data: { problemId: targetId },
      });
      await tx.attempt.updateMany({ where: { problemId: dup.id }, data: { problemId: targetId } });
      await tx.note.updateMany({ where: { problemId: dup.id }, data: { problemId: targetId } });
      await tx.mistake.updateMany({ where: { problemId: dup.id }, data: { problemId: targetId } });
      await tx.problem.delete({ where: { id: dup.id } });
    });

    return { mergedInto: targetId, removed: dup.id };
  }

  @Post(':id/test-cases')
  async addTestCase(@Param('id') id: string, @Body() dto: CreateTestCaseDto) {
    const prob = await this.prisma.problem.findUnique({ where: { id } });
    if (!prob) throw new NotFoundException('Problem not found.');
    return this.prisma.testCase.create({
      data: {
        problemId: id,
        name: dto.name.trim(),
        input: dto.input,
        expectedOutput: dto.expectedOutput,
        isCustom: true,
      },
    });
  }
}
