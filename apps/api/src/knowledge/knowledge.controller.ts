import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, IsString } from 'class-validator';
import type { Response } from 'express';
import { createReadStream, existsSync, mkdirSync, unlinkSync } from 'node:fs';
import { basename, extname, resolve } from 'node:path';
import { diskStorage } from 'multer';
import { PATTERN_DECISION_TREE } from '@abhyas/learning-engine';
import { extractYouTubeInfo } from '@abhyas/content-importer';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthenticatedUser, CurrentUser } from '../common/auth.decorators.js';
import { generateRandomToken } from '../common/crypto.util.js';

function getUploadsDir(): string {
  const dir = resolve(process.env.UPLOADS_DIR || './data/uploads');
  mkdirSync(dir, { recursive: true });
  return dir;
}

class CreateResourceDto {
  @IsString()
  title!: string;

  @IsString()
  type!: string;

  @IsOptional()
  @IsString()
  url?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  conceptId?: string;

  @IsOptional()
  @IsString()
  patternId?: string;

  @IsOptional()
  @IsString()
  problemId?: string;
}

class UpdateResourceProgressDto {
  @IsOptional()
  @IsInt()
  resumeSeconds?: number;

  @IsOptional()
  @IsBoolean()
  isCompleted?: boolean;

  @IsOptional()
  @IsBoolean()
  isBookmarked?: boolean;

  @IsOptional()
  @IsBoolean()
  offlinePinned?: boolean;

  @IsOptional()
  timestampNotes?: Array<{ seconds: number; note: string }>;
}

@ApiTags('Knowledge')
@Controller('api/knowledge')
export class KnowledgeController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get('search')
  async globalSearch(@Query('q') q = '') {
    const trimmed = q.trim();
    if (!trimmed) return { results: [] };
    const ftsResults = await this.prisma.querySearch(trimmed, 25);
    if (ftsResults.length > 0) return { results: ftsResults };

    // Fallback LIKE query if FTS query contains punctuation or no prefix match
    const [problems, patterns, concepts] = await Promise.all([
      this.prisma.problem.findMany({
        where: { canonicalTitle: { contains: trimmed } },
        take: 10,
        select: { id: true, canonicalTitle: true, difficulty: true },
      }),
      this.prisma.pattern.findMany({
        where: { title: { contains: trimmed } },
        take: 5,
        select: { id: true, title: true },
      }),
      this.prisma.concept.findMany({
        where: { title: { contains: trimmed } },
        take: 5,
        select: { id: true, title: true },
      }),
    ]);

    return {
      results: [
        ...patterns.map((p) => ({
          entityType: 'PATTERN',
          entityId: p.id,
          title: p.title,
          subtitle: 'Algorithmic Pattern',
        })),
        ...concepts.map((c) => ({
          entityType: 'CONCEPT',
          entityId: c.id,
          title: c.title,
          subtitle: 'Concept Module',
        })),
        ...problems.map((p) => ({
          entityType: 'PROBLEM',
          entityId: p.id,
          title: p.canonicalTitle,
          subtitle: p.difficulty,
        })),
      ],
    };
  }

  @Get('decision-tree')
  getDecisionTree() {
    return { nodes: PATTERN_DECISION_TREE };
  }

  @Get('patterns')
  async listPatterns(@CurrentUser() user: AuthenticatedUser) {
    const [patterns, masteries] = await Promise.all([
      this.prisma.pattern.findMany({
        orderBy: { number: 'asc' },
        include: {
          _count: { select: { problems: true } },
        },
      }),
      this.prisma.masteryRecord.findMany({
        where: { userId: user.id, entityType: 'PATTERN' },
      }),
    ]);
    const mMap = new Map(masteries.map((m) => [m.patternId, m]));
    return {
      patterns: patterns.map((p) => ({
        ...p,
        problemCount: p._count.problems,
        mastery: mMap.get(p.id) ?? { level: 'L0', score: 0, explanation: 'Not attempted yet.' },
      })),
    };
  }

  @Get('patterns/:idOrSlug')
  async getPattern(@Param('idOrSlug') idOrSlug: string, @CurrentUser() user: AuthenticatedUser) {
    const pattern = await this.prisma.pattern.findFirst({
      where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
      include: {
        problems: {
          include: {
            problem: {
              include: {
                aliases: true,
              },
            },
          },
        },
        resources: { include: { resource: true } },
        notes: { where: { userId: user.id }, orderBy: { updatedAt: 'desc' } },
      },
    });
    if (!pattern) throw new NotFoundException('Pattern not found.');

    const problemIds = pattern.problems.map((pp) => pp.problemId);
    const masteries = await this.prisma.masteryRecord.findMany({
      where: {
        userId: user.id,
        OR: [
          { entityType: 'PATTERN', patternId: pattern.id },
          { entityType: 'PROBLEM', problemId: { in: problemIds } },
        ],
      },
    });
    const probMastery = new Map(
      masteries.filter((m) => m.entityType === 'PROBLEM').map((m) => [m.problemId, m]),
    );
    const patMastery = masteries.find((m) => m.entityType === 'PATTERN') ?? {
      level: 'L0',
      score: 0,
      explanation: 'Not attempted yet.',
    };

    return {
      ...pattern,
      mastery: patMastery,
      problems: pattern.problems.map((pp) => ({
        ...pp.problem,
        isPrimary: pp.isPrimary,
        mastery: probMastery.get(pp.problemId) ?? { level: 'L0', score: 0 },
      })),
    };
  }

  @Get('concepts')
  async listConcepts(@CurrentUser() user: AuthenticatedUser) {
    const [concepts, masteries] = await Promise.all([
      this.prisma.concept.findMany({
        orderBy: { orderIndex: 'asc' },
        include: {
          prerequisitesRequired: {
            include: { prerequisite: { select: { id: true, slug: true, title: true } } },
          },
          _count: { select: { problems: true } },
        },
      }),
      this.prisma.masteryRecord.findMany({
        where: { userId: user.id, entityType: 'CONCEPT' },
      }),
    ]);
    const mMap = new Map(masteries.map((m) => [m.conceptId, m]));
    return {
      concepts: concepts.map((c) => ({
        ...c,
        problemCount: c._count.problems,
        prerequisites: c.prerequisitesRequired.map((pr) => pr.prerequisite),
        mastery: mMap.get(c.id) ?? { level: 'L0', score: 0, explanation: 'Not attempted yet.' },
      })),
    };
  }

  @Get('concepts/:idOrSlug')
  async getConcept(@Param('idOrSlug') idOrSlug: string, @CurrentUser() user: AuthenticatedUser) {
    const concept = await this.prisma.concept.findFirst({
      where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
      include: {
        prerequisitesRequired: {
          include: { prerequisite: { select: { id: true, slug: true, title: true } } },
        },
        prerequisiteFor: {
          include: { concept: { select: { id: true, slug: true, title: true } } },
        },
        problems: { include: { problem: true } },
        resources: { include: { resource: true } },
        notes: { where: { userId: user.id }, orderBy: { updatedAt: 'desc' } },
      },
    });
    if (!concept) throw new NotFoundException('Concept not found.');

    const probIds = concept.problems.map((pc) => pc.problemId);
    const masteries = await this.prisma.masteryRecord.findMany({
      where: {
        userId: user.id,
        OR: [
          { entityType: 'CONCEPT', conceptId: concept.id },
          { entityType: 'PROBLEM', problemId: { in: probIds } },
        ],
      },
    });
    const probMastery = new Map(
      masteries.filter((m) => m.entityType === 'PROBLEM').map((m) => [m.problemId, m]),
    );

    return {
      ...concept,
      prerequisites: concept.prerequisitesRequired.map((p) => p.prerequisite),
      unlocks: concept.prerequisiteFor.map((p) => p.concept),
      mastery: masteries.find((m) => m.entityType === 'CONCEPT') ?? {
        level: 'L0',
        score: 0,
        explanation: 'Not attempted yet.',
      },
      problems: concept.problems.map((pc) => ({
        ...pc.problem,
        mastery: probMastery.get(pc.problemId) ?? { level: 'L0', score: 0 },
      })),
    };
  }

  @Get('resources')
  async listResources(@Query('q') q?: string, @Query('type') type?: string) {
    const resources = await this.prisma.resource.findMany({
      where: {
        ...(type ? { type } : {}),
        ...(q ? { title: { contains: q } } : {}),
      },
      include: {
        associations: {
          include: {
            concept: { select: { id: true, title: true, slug: true } },
            pattern: { select: { id: true, title: true, slug: true } },
            problem: { select: { id: true, canonicalTitle: true, slug: true } },
          },
        },
      },
      orderBy: [{ isBookmarked: 'desc' }, { updatedAt: 'desc' }],
    });
    return { resources };
  }

  @Post('resources')
  async createResource(@Body() dto: CreateResourceDto, @CurrentUser() user: AuthenticatedUser) {
    let type = dto.type;
    let youtubeVideoId: string | undefined;
    let playlistId: string | undefined;

    if (dto.url) {
      const yt = extractYouTubeInfo(dto.url);
      if (yt.isYouTube) {
        type = yt.type;
        youtubeVideoId = yt.videoId;
        playlistId = yt.playlistId;
      }
    }

    const resource = await this.prisma.resource.create({
      data: {
        userId: user.id,
        title: dto.title.trim(),
        type,
        url: dto.url?.trim() || null,
        description: dto.description?.trim() || null,
        youtubeVideoId: youtubeVideoId ?? null,
        playlistId: playlistId ?? null,
        lastAccessedAt: new Date(),
        associations:
          dto.conceptId || dto.patternId || dto.problemId
            ? {
                create: {
                  conceptId: dto.conceptId || null,
                  patternId: dto.patternId || null,
                  problemId: dto.problemId || null,
                },
              }
            : undefined,
      },
      include: { associations: true },
    });

    await this.prisma.upsertSearchEntry(
      'RESOURCE',
      resource.id,
      resource.title,
      resource.type,
      resource.description || resource.url || '',
    );

    return resource;
  }

  @Post('resources/upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 25 * 1024 * 1024 },
      storage: diskStorage({
        destination: (_req, _file, cb) => cb(null, getUploadsDir()),
        filename: (_req, file, cb) => {
          const safeExt = extname(basename(file.originalname)).replace(/[^a-zA-Z0-9.]/g, '');
          cb(null, `${Date.now()}-${generateRandomToken(8)}${safeExt}`);
        },
      }),
    }),
  )
  async uploadResourceFile(
    @UploadedFile() file: Express.Multer.File,
    @Body('title') title: string,
    @Body('conceptId') conceptId: string,
    @Body('patternId') patternId: string,
    @Body('problemId') problemId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    if (!file) throw new BadRequestException('No file uploaded.');
    const allowedExt = new Set(['.pdf', '.md', '.txt', '.json', '.csv', '.png', '.jpg', '.jpeg']);
    const ext = extname(file.originalname).toLowerCase();
    if (!allowedExt.has(ext)) {
      unlinkSync(file.path);
      throw new BadRequestException(`Unsupported file type ${ext}.`);
    }

    const type = ext === '.pdf' ? 'PDF' : 'DOCUMENT';
    const resource = await this.prisma.resource.create({
      data: {
        userId: user.id,
        title: title?.trim() || basename(file.originalname),
        type,
        filePath: file.filename,
        mimeType: file.mimetype,
        fileSizeBytes: file.size,
        lastAccessedAt: new Date(),
        associations:
          conceptId || patternId || problemId
            ? {
                create: {
                  conceptId: conceptId || null,
                  patternId: patternId || null,
                  problemId: problemId || null,
                },
              }
            : undefined,
      },
    });
    return resource;
  }

  @Get('resources/:id/file')
  async downloadResourceFile(@Param('id') id: string, @Res() res: Response) {
    const resource = await this.prisma.resource.findUnique({ where: { id } });
    if (!resource || !resource.filePath) {
      throw new NotFoundException('Resource file not found.');
    }
    const uploadsDir = getUploadsDir();
    const safeName = basename(resource.filePath);
    const fullPath = resolve(uploadsDir, safeName);
    if (!fullPath.startsWith(uploadsDir) || !existsSync(fullPath)) {
      throw new NotFoundException('File missing on disk.');
    }
    res.setHeader('Content-Type', resource.mimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
    createReadStream(fullPath).pipe(res);
  }

  @Patch('resources/:id')
  async updateResource(@Param('id') id: string, @Body() dto: UpdateResourceProgressDto) {
    const existing = await this.prisma.resource.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Resource not found.');
    return this.prisma.resource.update({
      where: { id },
      data: {
        ...(dto.resumeSeconds !== undefined ? { resumeSeconds: dto.resumeSeconds } : {}),
        ...(dto.isCompleted !== undefined ? { isCompleted: dto.isCompleted } : {}),
        ...(dto.isBookmarked !== undefined ? { isBookmarked: dto.isBookmarked } : {}),
        ...(dto.offlinePinned !== undefined ? { offlinePinned: dto.offlinePinned } : {}),
        ...(dto.timestampNotes !== undefined
          ? { timestampNotesJson: JSON.stringify(dto.timestampNotes) }
          : {}),
        lastAccessedAt: new Date(),
      },
    });
  }

  @Delete('resources/:id')
  async deleteResource(@Param('id') id: string) {
    const existing = await this.prisma.resource.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Resource not found.');
    if (existing.filePath) {
      const full = resolve(getUploadsDir(), basename(existing.filePath));
      if (existsSync(full)) unlinkSync(full);
    }
    await this.prisma.resource.delete({ where: { id } });
    return { deleted: true };
  }
}
