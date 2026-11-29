import {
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
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsArray, IsInt, IsOptional, IsString } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthenticatedUser, CurrentUser } from '../common/auth.decorators.js';

class CreateNoteDto {
  @IsString()
  title!: string;

  @IsString()
  content!: string;

  @IsOptional()
  @IsString()
  problemId?: string;

  @IsOptional()
  @IsString()
  conceptId?: string;

  @IsOptional()
  @IsString()
  patternId?: string;

  @IsOptional()
  @IsArray()
  tags?: string[];
}

class CreateMistakeDto {
  @IsOptional()
  @IsString()
  problemId?: string;

  @IsString()
  category!: string;

  @IsString()
  originalApproach!: string;

  @IsString()
  whatWentWrong!: string;

  @IsString()
  correctReasoning!: string;

  @IsString()
  preventionStrategy!: string;

  @IsOptional()
  @IsString()
  codeSnippet?: string;

  @IsOptional()
  @IsArray()
  tags?: string[];
}

class CreateFlashcardDto {
  @IsString()
  cardType!: string;

  @IsString()
  front!: string;

  @IsString()
  back!: string;

  @IsOptional()
  @IsString()
  hint?: string;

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

class ReviewFlashcardDto {
  @IsInt()
  quality!: number; // 0..5
}

@ApiTags('Journal')
@Controller('api/journal')
export class JournalController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get('notes')
  async listNotes(@CurrentUser() user: AuthenticatedUser, @Query('q') q?: string) {
    const notes = await this.prisma.note.findMany({
      where: {
        userId: user.id,
        ...(q?.trim()
          ? { OR: [{ title: { contains: q.trim() } }, { content: { contains: q.trim() } }] }
          : {}),
      },
      include: {
        problem: { select: { id: true, canonicalTitle: true, slug: true } },
        concept: { select: { id: true, title: true, slug: true } },
        pattern: { select: { id: true, title: true, slug: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });
    return { notes };
  }

  @Post('notes')
  async createNote(@Body() dto: CreateNoteDto, @CurrentUser() user: AuthenticatedUser) {
    const note = await this.prisma.note.create({
      data: {
        userId: user.id,
        title: dto.title.trim(),
        content: dto.content,
        problemId: dto.problemId || null,
        conceptId: dto.conceptId || null,
        patternId: dto.patternId || null,
        tagsJson: JSON.stringify(dto.tags ?? []),
      },
    });
    await this.prisma.upsertSearchEntry('NOTE', note.id, note.title, 'Personal Note', note.content);
    return note;
  }

  @Patch('notes/:id')
  async updateNote(
    @Param('id') id: string,
    @Body() dto: Partial<CreateNoteDto>,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const existing = await this.prisma.note.findFirst({ where: { id, userId: user.id } });
    if (!existing) throw new NotFoundException('Note not found.');
    const updated = await this.prisma.note.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.content !== undefined ? { content: dto.content } : {}),
        ...(dto.tags !== undefined ? { tagsJson: JSON.stringify(dto.tags) } : {}),
      },
    });
    await this.prisma.upsertSearchEntry(
      'NOTE',
      updated.id,
      updated.title,
      'Personal Note',
      updated.content,
    );
    return updated;
  }

  @Delete('notes/:id')
  async deleteNote(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    const existing = await this.prisma.note.findFirst({ where: { id, userId: user.id } });
    if (!existing) throw new NotFoundException('Note not found.');
    await this.prisma.note.delete({ where: { id } });
    return { deleted: true };
  }

  @Get('mistakes')
  async listMistakes(
    @CurrentUser() user: AuthenticatedUser,
    @Query('category') category?: string,
    @Query('q') q?: string,
  ) {
    const mistakes = await this.prisma.mistake.findMany({
      where: {
        userId: user.id,
        ...(category && category !== 'ALL' ? { category } : {}),
        ...(q?.trim()
          ? {
              OR: [
                { whatWentWrong: { contains: q.trim() } },
                { preventionStrategy: { contains: q.trim() } },
              ],
            }
          : {}),
      },
      include: {
        problem: { select: { id: true, canonicalTitle: true, slug: true } },
      },
      orderBy: { occurredAt: 'desc' },
    });

    const recurrenceByCategory: Record<string, number> = {};
    for (const m of mistakes) {
      recurrenceByCategory[m.category] = (recurrenceByCategory[m.category] ?? 0) + m.recurrenceCount;
    }

    return { mistakes, recurrenceByCategory };
  }

  @Post('mistakes')
  async createMistake(@Body() dto: CreateMistakeDto, @CurrentUser() user: AuthenticatedUser) {
    return this.prisma.mistake.create({
      data: {
        userId: user.id,
        problemId: dto.problemId || null,
        category: dto.category,
        originalApproach: dto.originalApproach,
        whatWentWrong: dto.whatWentWrong,
        correctReasoning: dto.correctReasoning,
        preventionStrategy: dto.preventionStrategy,
        codeSnippet: dto.codeSnippet ?? null,
        tagsJson: JSON.stringify(dto.tags ?? []),
      },
    });
  }

  @Post('mistakes/:id/recur')
  async incrementMistakeRecurrence(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const m = await this.prisma.mistake.findFirst({ where: { id, userId: user.id } });
    if (!m) throw new NotFoundException('Mistake record not found.');
    return this.prisma.mistake.update({
      where: { id },
      data: { recurrenceCount: m.recurrenceCount + 1, occurredAt: new Date() },
    });
  }

  @Get('flashcards')
  async listFlashcards(@Query('dueOnly') dueOnly?: string) {
    const now = new Date();
    const cards = await this.prisma.flashcard.findMany({
      where: dueOnly === 'true' ? { dueDate: { lte: now } } : {},
      include: {
        pattern: { select: { id: true, title: true, slug: true } },
        concept: { select: { id: true, title: true, slug: true } },
        problem: { select: { id: true, canonicalTitle: true, slug: true } },
      },
      orderBy: { dueDate: 'asc' },
    });
    return { flashcards: cards, dueCount: cards.filter((c) => c.dueDate <= now).length };
  }

  @Post('flashcards')
  async createFlashcard(@Body() dto: CreateFlashcardDto) {
    return this.prisma.flashcard.create({
      data: {
        cardType: dto.cardType,
        front: dto.front,
        back: dto.back,
        hint: dto.hint ?? null,
        conceptId: dto.conceptId || null,
        patternId: dto.patternId || null,
        problemId: dto.problemId || null,
        sourceOrigin: 'USER',
      },
    });
  }

  @Post('flashcards/:id/review')
  async reviewFlashcard(
    @Param('id') id: string,
    @Body() dto: ReviewFlashcardDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const card = await this.prisma.flashcard.findUnique({ where: { id } });
    if (!card) throw new NotFoundException('Flashcard not found.');

    const q = Math.min(5, Math.max(0, dto.quality));
    let repetitions = card.repetitions;
    let intervalDays = card.intervalDays;
    let ease = card.easeFactor;

    if (q < 3) {
      repetitions = 0;
      intervalDays = 1;
    } else {
      if (repetitions === 0) intervalDays = 1;
      else if (repetitions === 1) intervalDays = 3;
      else intervalDays = Math.round(intervalDays * ease);
      repetitions += 1;
    }
    ease = Math.max(1.3, Number((ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))).toFixed(2)));
    const dueDate = new Date(Date.now() + intervalDays * 24 * 60 * 60 * 1000);

    const [review, updated] = await this.prisma.$transaction([
      this.prisma.flashcardReview.create({
        data: { userId: user.id, flashcardId: card.id, quality: q },
      }),
      this.prisma.flashcard.update({
        where: { id: card.id },
        data: { repetitions, intervalDays, easeFactor: ease, dueDate },
      }),
    ]);

    return { review, flashcard: updated };
  }
}
