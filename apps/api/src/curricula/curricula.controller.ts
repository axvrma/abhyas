import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthenticatedUser, CurrentUser } from '../common/auth.decorators.js';
import { resolveCanonicalSlug } from '@abhyas/content-importer';

class AddUnitItemDto {
  @IsString()
  title!: string;

  @IsOptional()
  @IsString()
  originalUrl?: string;

  @IsOptional()
  @IsString()
  difficulty?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsInt()
  orderIndex?: number;
}

@ApiTags('Curricula')
@Controller('api/curricula')
export class CurriculaController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get()
  async listCurricula(@CurrentUser() user: AuthenticatedUser) {
    const [curricula, collections, masteries] = await Promise.all([
      this.prisma.curriculum.findMany({
        include: {
          units: {
            include: { items: { select: { problemId: true, itemType: true } } },
            orderBy: { orderIndex: 'asc' },
          },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.collection.findMany({
        include: {
          items: { select: { problemId: true }, orderBy: { orderIndex: 'asc' } },
        },
      }),
      this.prisma.masteryRecord.findMany({
        where: { userId: user.id, entityType: 'PROBLEM' },
        select: { problemId: true, level: true },
      }),
    ]);

    const masteryMap = new Map(masteries.map((m) => [m.problemId, m.level]));

    return {
      curricula: curricula.map((c) => {
        const problemIds = new Set<string>();
        let solvedCount = 0;
        let independentCount = 0;
        for (const u of c.units) {
          for (const item of u.items) {
            if (item.problemId && !problemIds.has(item.problemId)) {
              problemIds.add(item.problemId);
              const lvl = masteryMap.get(item.problemId) ?? 'L0';
              if (lvl !== 'L0') solvedCount++;
              if (lvl === 'L3' || lvl === 'L4' || lvl === 'L5') independentCount++;
            }
          }
        }
        return {
          id: c.id,
          slug: c.slug,
          title: c.title,
          description: c.description,
          sourceType: c.sourceType,
          unitCount: c.units.length,
          problemCount: problemIds.size,
          attemptedOrSolvedCount: solvedCount,
          independentCount,
        };
      }),
      collections: collections.map((col) => {
        const total = col.items.length;
        const independentCount = col.items.filter((i) => {
          const lvl = masteryMap.get(i.problemId) ?? 'L0';
          return lvl === 'L3' || lvl === 'L4' || lvl === 'L5';
        }).length;
        const solvedCount = col.items.filter(
          (i) => (masteryMap.get(i.problemId) ?? 'L0') !== 'L0',
        ).length;
        return {
          id: col.id,
          slug: col.slug,
          title: col.title,
          description: col.description,
          disclaimer: col.disclaimer,
          problemCount: total,
          attemptedOrSolvedCount: solvedCount,
          independentCount,
        };
      }),
    };
  }

  @Get('collections/:slugOrId')
  async getCollection(
    @Param('slugOrId') slugOrId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const col = await this.prisma.collection.findFirst({
      where: { OR: [{ id: slugOrId }, { slug: slugOrId }] },
      include: {
        items: {
          orderBy: { orderIndex: 'asc' },
          include: {
            problem: {
              include: {
                primaryPattern: { select: { id: true, title: true, slug: true } },
              },
            },
          },
        },
      },
    });
    if (!col) throw new NotFoundException('Collection not found.');

    const masteries = await this.prisma.masteryRecord.findMany({
      where: {
        userId: user.id,
        entityType: 'PROBLEM',
        problemId: { in: col.items.map((i) => i.problemId) },
      },
    });
    const mMap = new Map(masteries.map((m) => [m.problemId, m]));

    return {
      ...col,
      items: col.items.map((item) => ({
        ...item,
        mastery: mMap.get(item.problemId) ?? { level: 'L0', score: 0 },
      })),
    };
  }

  @Get(':slugOrId')
  async getCurriculum(
    @Param('slugOrId') slugOrId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const curriculum = await this.prisma.curriculum.findFirst({
      where: { OR: [{ id: slugOrId }, { slug: slugOrId }] },
      include: {
        units: {
          orderBy: { orderIndex: 'asc' },
          include: {
            items: {
              orderBy: { orderIndex: 'asc' },
              include: {
                problem: {
                  select: {
                    id: true,
                    slug: true,
                    canonicalTitle: true,
                    difficulty: true,
                    primaryUrl: true,
                    isBookmarked: true,
                    primaryPattern: { select: { id: true, title: true, slug: true } },
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!curriculum) throw new NotFoundException('Curriculum not found.');

    const masteries = await this.prisma.masteryRecord.findMany({
      where: { userId: user.id, entityType: 'PROBLEM' },
    });
    const mMap = new Map(masteries.map((m) => [m.problemId, m]));

    return {
      ...curriculum,
      units: curriculum.units.map((u) => {
        const probItems = u.items.filter((i) => i.problemId);
        const solvedCount = probItems.filter(
          (i) => (mMap.get(i.problemId!)?.level ?? 'L0') !== 'L0',
        ).length;
        const independentCount = probItems.filter((i) => {
          const lvl = mMap.get(i.problemId!)?.level ?? 'L0';
          return lvl === 'L3' || lvl === 'L4' || lvl === 'L5';
        }).length;
        return {
          ...u,
          stats: {
            totalItems: u.items.length,
            problemItems: probItems.length,
            solvedCount,
            independentCount,
          },
          items: u.items.map((item) => ({
            ...item,
            mastery: item.problemId
              ? mMap.get(item.problemId) ?? { level: 'L0', score: 0 }
              : null,
          })),
        };
      }),
    };
  }

  @Post('units/:unitId/items')
  async addUnitItem(@Param('unitId') unitId: string, @Body() dto: AddUnitItemDto) {
    const unit = await this.prisma.curriculumUnit.findUnique({
      where: { id: unitId },
      include: { items: true },
    });
    if (!unit) throw new NotFoundException('Curriculum unit not found.');
    if (!dto.title.trim()) throw new BadRequestException('Title is required.');

    const slug = resolveCanonicalSlug(dto.title, dto.originalUrl);
    let problem = await this.prisma.problem.findUnique({ where: { slug } });
    if (!problem) {
      problem = await this.prisma.problem.create({
        data: {
          slug,
          canonicalTitle: dto.title.trim(),
          difficulty: (dto.difficulty?.toUpperCase() || 'MEDIUM') as string,
          primaryUrl: dto.originalUrl || null,
          platformLinksJson: dto.originalUrl
            ? JSON.stringify([{ platform: 'External', url: dto.originalUrl }])
            : '[]',
          sourceOrigin: 'USER_UNIT_ADDITION',
        },
      });
      await this.prisma.upsertSearchEntry(
        'PROBLEM',
        problem.id,
        problem.canonicalTitle,
        problem.difficulty,
        problem.sourceOrigin,
      );
    }

    const item = await this.prisma.curriculumItem.create({
      data: {
        unitId,
        problemId: problem.id,
        title: dto.title.trim(),
        itemType: 'PROBLEM',
        orderIndex: dto.orderIndex ?? unit.items.length + 1,
        originalUrl: dto.originalUrl ?? null,
        notes: dto.notes ?? null,
      },
      include: { problem: true },
    });

    if (unit.isGap) {
      await this.prisma.curriculumUnit.update({
        where: { id: unitId },
        data: { isGap: false, description: 'User-populated curriculum unit.' },
      });
    }

    return item;
  }
}
