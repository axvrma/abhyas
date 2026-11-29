import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import { IsObject, IsOptional, IsString } from 'class-validator';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  normalizeGenericRows,
  ParsedImportCandidate,
  parseCsvRows,
  parseMarkdownOrTextImport,
  parseXlsxBuffer,
  validateGoogleSheetExportUrl,
} from '@abhyas/content-importer';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthenticatedUser, CurrentUser } from '../common/auth.decorators.js';

class PreviewImportDto {
  @IsString()
  sourceType!: 'CSV' | 'JSON' | 'MARKDOWN' | 'TEXT' | 'GOOGLE_SHEET' | 'YOUTUBE' | 'CONCEPTS';

  @IsString()
  sourceName!: string;

  @IsOptional()
  @IsString()
  content?: string;

  @IsOptional()
  @IsString()
  url?: string;

  @IsOptional()
  @IsObject()
  columnMap?: {
    title?: string;
    url?: string;
    difficulty?: string;
    pattern?: string;
    concept?: string;
    notes?: string;
  };
}

class ConfirmImportDto {
  @IsOptional()
  @IsString()
  targetType?: 'PROBLEM' | 'RESOURCE' | 'CONCEPT';

  @IsOptional()
  @IsString()
  collectionTitle?: string;
}

@ApiTags('Importer')
@Controller('api/importer')
export class ImporterController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get('audit')
  async getIngestionAudit() {
    const candidates = [
      resolve(process.cwd(), 'content/ingestion-audit.json'),
      resolve(process.cwd(), '../../content/ingestion-audit.json'),
    ];
    for (const path of candidates) {
      if (existsSync(path)) {
        return JSON.parse(readFileSync(path, 'utf8'));
      }
    }
    return { message: 'Ingestion audit file not found.' };
  }

  @Get('batches')
  async listBatches(@CurrentUser() user: AuthenticatedUser) {
    const batches = await this.prisma.importBatch.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 25,
      include: { _count: { select: { records: true } } },
    });
    return { batches };
  }

  @Post('preview')
  async previewTextImport(@Body() dto: PreviewImportDto, @CurrentUser() user: AuthenticatedUser) {
    let candidates: ParsedImportCandidate[] = [];

    if (dto.sourceType === 'GOOGLE_SHEET') {
      const exportUrl = dto.url ? validateGoogleSheetExportUrl(dto.url) : null;
      if (!exportUrl) {
        throw new BadRequestException('Invalid Google Sheets URL.');
      }
      const resp = await fetch(exportUrl);
      if (!resp.ok) {
        throw new BadRequestException(
          `Unable to fetch Google Sheet CSV (HTTP ${resp.status}). Ensure sheet is shared or upload CSV directly.`,
        );
      }
      const csvText = await resp.text();
      const rows = parseCsvRows(csvText);
      candidates = normalizeGenericRows(rows, dto.columnMap);
    } else if (dto.sourceType === 'YOUTUBE') {
      if (!dto.url) throw new BadRequestException('YouTube URL is required.');
      candidates = parseMarkdownOrTextImport(`${dto.sourceName || 'YouTube Resource'} ${dto.url}`);
    } else if (dto.sourceType === 'CSV') {
      const rows = parseCsvRows(dto.content || '');
      candidates = normalizeGenericRows(rows, dto.columnMap);
    } else if (dto.sourceType === 'JSON') {
      const parsed = JSON.parse(dto.content || '[]');
      const rows = Array.isArray(parsed) ? parsed : parsed.items || [];
      candidates = normalizeGenericRows(rows, dto.columnMap);
    } else {
      candidates = parseMarkdownOrTextImport(dto.content || '');
    }

    return this.createPreviewBatch(user.id, dto.sourceType, dto.sourceName, candidates);
  }

  @Post('preview-file')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 15 * 1024 * 1024 } }))
  async previewFileImport(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    if (!file) throw new BadRequestException('No file uploaded.');
    const lower = file.originalname.toLowerCase();
    let candidates: ParsedImportCandidate[] = [];
    let sourceType = 'CSV';

    if (lower.endsWith('.xlsx')) {
      sourceType = 'XLSX';
      const rows = await parseXlsxBuffer(file.buffer);
      candidates = normalizeGenericRows(rows);
    } else if (lower.endsWith('.json')) {
      sourceType = 'JSON';
      const parsed = JSON.parse(file.buffer.toString('utf8'));
      const rows = Array.isArray(parsed) ? parsed : parsed.items || [];
      candidates = normalizeGenericRows(rows);
    } else if (lower.endsWith('.csv')) {
      sourceType = 'CSV';
      const rows = parseCsvRows(file.buffer.toString('utf8'));
      candidates = normalizeGenericRows(rows);
    } else {
      sourceType = lower.endsWith('.md') ? 'MARKDOWN' : 'TEXT';
      candidates = parseMarkdownOrTextImport(file.buffer.toString('utf8'));
    }

    return this.createPreviewBatch(user.id, sourceType, file.originalname, candidates);
  }

  @Post(':batchId/confirm')
  async confirmBatch(
    @Param('batchId') batchId: string,
    @Body() dto: ConfirmImportDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const batch = await this.prisma.importBatch.findFirst({
      where: { id: batchId, userId: user.id },
      include: { records: { orderBy: { rowIndex: 'asc' } } },
    });
    if (!batch) throw new NotFoundException('Import batch not found.');
    if (batch.status !== 'PREVIEW') {
      throw new BadRequestException(`Batch is already ${batch.status}.`);
    }

    let createdProblems = 0;
    let mergedAliases = 0;
    let createdResources = 0;
    let skipped = 0;

    let collectionId: string | null = null;
    if (dto.collectionTitle?.trim()) {
      const slug = dto.collectionTitle
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-');
      const col = await this.prisma.collection.upsert({
        where: { slug },
        update: { title: dto.collectionTitle.trim() },
        create: {
          slug,
          title: dto.collectionTitle.trim(),
          description: `Imported from ${batch.sourceName}`,
          isCurated: false,
        },
      });
      collectionId = col.id;
    }

    await this.prisma.$transaction(async (tx) => {
      let colOrder = 1;
      for (const rec of batch.records) {
        const norm = JSON.parse(rec.normalizedJson) as ParsedImportCandidate;
        if (!norm.title) {
          skipped += 1;
          continue;
        }

        if (
          dto.targetType === 'RESOURCE' ||
          norm.resourceType === 'YOUTUBE_VIDEO' ||
          norm.resourceType === 'YOUTUBE_PLAYLIST'
        ) {
          const resource = await tx.resource.create({
            data: {
              userId: user.id,
              title: norm.title,
              type: norm.resourceType || 'ARTICLE',
              url: norm.url || null,
              description: norm.notes || null,
            },
          });
          await tx.importRecord.update({
            where: { id: rec.id },
            data: { action: 'CREATE_RESOURCE', targetResourceId: resource.id },
          });
          createdResources += 1;
          continue;
        }

        const existing = await tx.problem.findUnique({ where: { slug: norm.canonicalSlug } });
        if (existing) {
          if (norm.title.toLowerCase() !== existing.canonicalTitle.toLowerCase()) {
            await tx.problemAlias.upsert({
              where: { problemId_alias: { problemId: existing.id, alias: norm.title } },
              update: {},
              create: {
                problemId: existing.id,
                alias: norm.title,
                source: `IMPORT_${batch.id}`,
              },
            });
          }
          await tx.importRecord.update({
            where: { id: rec.id },
            data: { action: 'MERGE_ALIAS', targetProblemId: existing.id },
          });
          if (collectionId) {
            await tx.collectionItem.upsert({
              where: { collectionId_problemId: { collectionId, problemId: existing.id } },
              update: {},
              create: { collectionId, problemId: existing.id, orderIndex: colOrder++ },
            });
          }
          mergedAliases += 1;
        } else {
          const created = await tx.problem.create({
            data: {
              slug: norm.canonicalSlug,
              canonicalTitle: norm.title,
              difficulty: norm.difficulty || 'UNKNOWN',
              primaryUrl: norm.url || null,
              platformLinksJson: norm.url
                ? JSON.stringify([{ platform: 'External', url: norm.url }])
                : '[]',
              personalNotes: norm.notes || null,
              sourceOrigin: `IMPORT_${batch.sourceType}`,
            },
          });
          await tx.importRecord.update({
            where: { id: rec.id },
            data: { action: 'CREATE_PROBLEM', targetProblemId: created.id },
          });
          if (collectionId) {
            await tx.collectionItem.create({
              data: { collectionId, problemId: created.id, orderIndex: colOrder++ },
            });
          }
          createdProblems += 1;
        }
      }

      await tx.importBatch.update({
        where: { id: batch.id },
        data: {
          status: 'COMMITTED',
          committedAt: new Date(),
          summaryJson: JSON.stringify({
            createdProblems,
            mergedAliases,
            createdResources,
            skipped,
          }),
        },
      });
    });

    return {
      batchId: batch.id,
      status: 'COMMITTED',
      report: { createdProblems, mergedAliases, createdResources, skipped },
    };
  }

  @Post(':batchId/rollback')
  async rollbackBatch(@Param('batchId') batchId: string, @CurrentUser() user: AuthenticatedUser) {
    const batch = await this.prisma.importBatch.findFirst({
      where: { id: batchId, userId: user.id },
      include: { records: true },
    });
    if (!batch) throw new NotFoundException('Import batch not found.');
    if (batch.status !== 'COMMITTED') {
      throw new BadRequestException('Only committed batches can be rolled back.');
    }

    let removedProblems = 0;
    let removedResources = 0;

    await this.prisma.$transaction(async (tx) => {
      for (const rec of batch.records) {
        if (rec.action === 'CREATE_PROBLEM' && rec.targetProblemId) {
          const attemptCount = await tx.attempt.count({
            where: { problemId: rec.targetProblemId },
          });
          if (attemptCount === 0) {
            await tx.problem.delete({ where: { id: rec.targetProblemId } }).catch(() => undefined);
            removedProblems += 1;
          }
        } else if (rec.action === 'CREATE_RESOURCE' && rec.targetResourceId) {
          await tx.resource
            .delete({ where: { id: rec.targetResourceId } })
            .catch(() => undefined);
          removedResources += 1;
        }
      }

      await tx.importBatch.update({
        where: { id: batch.id },
        data: { status: 'ROLLED_BACK', rolledBackAt: new Date() },
      });
    });

    return { rolledBack: true, removedProblems, removedResources };
  }

  private async createPreviewBatch(
    userId: string,
    sourceType: string,
    sourceName: string,
    candidates: ParsedImportCandidate[],
  ) {
    const slugs = candidates.map((c) => c.canonicalSlug).filter(Boolean);
    const existing = await this.prisma.problem.findMany({
      where: { slug: { in: slugs } },
      select: { id: true, slug: true, canonicalTitle: true },
    });
    const existingMap = new Map(existing.map((e) => [e.slug, e]));

    const batch = await this.prisma.importBatch.create({
      data: {
        userId,
        sourceType,
        sourceName,
        status: 'PREVIEW',
        auditJson: JSON.stringify({
          totalRows: candidates.length,
          possibleDuplicates: candidates.filter((c) => existingMap.has(c.canonicalSlug)).length,
          unresolved: candidates.filter((c) => !c.title).length,
        }),
        records: {
          create: candidates.map((c) => {
            const dup = existingMap.get(c.canonicalSlug);
            return {
              rowIndex: c.rowIndex,
              rawJson: JSON.stringify(c.raw),
              normalizedJson: JSON.stringify(c),
              action: !c.title ? 'UNRESOLVED' : dup ? 'MERGE_ALIAS' : 'CREATE_PROBLEM',
              targetProblemId: dup?.id ?? null,
              warning: dup
                ? `Matches existing canonical problem "${dup.canonicalTitle}"`
                : c.warning ?? null,
            };
          }),
        },
      },
      include: { records: { orderBy: { rowIndex: 'asc' } } },
    });

    return batch;
  }
}
