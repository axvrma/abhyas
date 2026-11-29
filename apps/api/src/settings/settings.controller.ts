import { Body, Controller, Get, Inject, Patch, Post, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsObject, IsOptional, IsString } from 'class-validator';
import type { Response } from 'express';
import { AiHintLevel, AiMentorMode } from '@abhyas/shared-types';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthenticatedUser, CurrentUser } from '../common/auth.decorators.js';
import { IntegrationsService } from './integrations.service.js';

class UpdatePreferencesDto {
  @IsOptional()
  @IsString()
  timezone?: string;

  @IsOptional()
  @IsString()
  theme?: 'system' | 'light' | 'dark';

  @IsOptional()
  @IsInt()
  dailyStudyMinutes?: number;

  @IsOptional()
  @IsString()
  selectedPlannerMode?: string;

  @IsOptional()
  @IsString()
  targetInterviewDate?: string | null;

  @IsOptional()
  @IsString()
  preferredLanguage?: string;

  @IsOptional()
  @IsBoolean()
  offlineCacheEnabled?: boolean;
}

class SaveIntegrationDto {
  @IsString()
  provider!: 'AI_MENTOR' | 'GITHUB_SYNC' | 'CODE_RUNNER';

  @IsBoolean()
  enabled!: boolean;

  @IsObject()
  config!: Record<string, unknown>;

  @IsOptional()
  @IsString()
  secret?: string;
}

class AiAssistDto {
  @IsString()
  mode!: AiMentorMode;

  @IsOptional()
  @IsInt()
  hintLevel?: AiHintLevel;

  @IsString()
  problemTitle!: string;

  @IsOptional()
  @IsString()
  userCode?: string;

  @IsOptional()
  @IsString()
  question?: string;
}

@ApiTags('Settings')
@Controller('api')
export class SettingsController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(IntegrationsService) private readonly integrations: IntegrationsService,
  ) {}

  @Get('settings/preferences')
  async getPreferences(@CurrentUser() user: AuthenticatedUser) {
    const prefs = await this.prisma.userPreference.findUnique({ where: { userId: user.id } });
    return { preferences: prefs };
  }

  @Patch('settings/preferences')
  async updatePreferences(
    @Body() dto: UpdatePreferencesDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const updated = await this.prisma.userPreference.upsert({
      where: { userId: user.id },
      update: {
        ...(dto.timezone ? { timezone: dto.timezone } : {}),
        ...(dto.theme ? { theme: dto.theme } : {}),
        ...(dto.dailyStudyMinutes !== undefined
          ? { dailyStudyMinutes: Math.min(240, Math.max(15, dto.dailyStudyMinutes)) }
          : {}),
        ...(dto.selectedPlannerMode ? { selectedPlannerMode: dto.selectedPlannerMode } : {}),
        ...(dto.targetInterviewDate !== undefined
          ? {
              targetInterviewDate: dto.targetInterviewDate
                ? new Date(dto.targetInterviewDate)
                : null,
            }
          : {}),
        ...(dto.preferredLanguage ? { preferredLanguage: dto.preferredLanguage } : {}),
        ...(dto.offlineCacheEnabled !== undefined
          ? { offlineCacheEnabled: dto.offlineCacheEnabled }
          : {}),
      },
      create: {
        userId: user.id,
        timezone: dto.timezone || 'Asia/Kolkata',
        theme: dto.theme || 'system',
        dailyStudyMinutes: dto.dailyStudyMinutes || 90,
      },
    });
    return { preferences: updated };
  }

  @Get('settings/export-user-data')
  async exportUserData(@CurrentUser() user: AuthenticatedUser, @Res() res: Response) {
    const [preferences, attempts, solutions, notes, mistakes, masteryRecords, revisionSchedules] =
      await Promise.all([
        this.prisma.userPreference.findUnique({ where: { userId: user.id } }),
        this.prisma.attempt.findMany({ where: { userId: user.id } }),
        this.prisma.solution.findMany({
          where: { userId: user.id },
          include: { versions: true },
        }),
        this.prisma.note.findMany({ where: { userId: user.id } }),
        this.prisma.mistake.findMany({ where: { userId: user.id } }),
        this.prisma.masteryRecord.findMany({ where: { userId: user.id } }),
        this.prisma.revisionSchedule.findMany({ where: { userId: user.id } }),
      ]);

    const payload = {
      exportedAt: new Date().toISOString(),
      version: '1.0.0',
      preferences,
      attempts,
      solutions,
      notes,
      mistakes,
      masteryRecords,
      revisionSchedules,
    };

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="abhyas-user-export.json"');
    res.send(JSON.stringify(payload, null, 2));
  }

  @Get('integrations')
  async listIntegrations(@CurrentUser() user: AuthenticatedUser) {
    return { integrations: await this.integrations.listSettings(user.id) };
  }

  @Post('integrations')
  async saveIntegration(
    @Body() dto: SaveIntegrationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.integrations.saveIntegration(user.id, dto.provider, dto);
  }

  @Post('integrations/ai/test')
  async testAi(@CurrentUser() user: AuthenticatedUser) {
    return this.integrations.testAiConnection(user.id);
  }

  @Post('integrations/ai/assist')
  async aiAssist(@Body() dto: AiAssistDto, @CurrentUser() user: AuthenticatedUser) {
    return this.integrations.requestAiMentor(user.id, dto);
  }

  @Post('integrations/github/sync')
  async githubSync(@CurrentUser() user: AuthenticatedUser) {
    return this.integrations.syncSolutionsToGitHub(user.id);
  }
}
