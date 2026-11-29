import { Body, Controller, Get, Inject, Param, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsInt, IsOptional, IsString } from 'class-validator';
import { AttemptOutcome } from '@abhyas/shared-types';
import { AuthenticatedUser, CurrentUser } from '../common/auth.decorators.js';
import { PracticeService } from './practice.service.js';

class SaveSolutionDto {
  @IsString()
  language!: string;

  @IsString()
  code!: string;

  @IsOptional()
  @IsString()
  pseudocode?: string;

  @IsOptional()
  @IsString()
  scratchpad?: string;

  @IsOptional()
  @IsString()
  timeComplexity?: string;

  @IsOptional()
  @IsString()
  spaceComplexity?: string;

  @IsOptional()
  @IsString()
  explanation?: string;

  @IsOptional()
  @IsString()
  createVersionLabel?: string;
}

class RecordAttemptDto {
  @IsString()
  outcome!: AttemptOutcome;

  @IsOptional()
  @IsString()
  verificationSource?: string;

  @IsOptional()
  @IsString()
  language?: string;

  @IsInt()
  durationSeconds!: number;

  @IsInt()
  hintsUsed!: number;

  @IsOptional()
  @IsBoolean()
  isValidTiming?: boolean;

  @IsOptional()
  @IsString()
  timeComplexity?: string;

  @IsOptional()
  @IsString()
  spaceComplexity?: string;

  @IsOptional()
  @IsArray()
  edgeCasesChecked?: string[];

  @IsOptional()
  @IsString()
  approachSummary?: string;

  @IsOptional()
  @IsString()
  reflection?: string;

  @IsOptional()
  @IsString()
  codeSnapshot?: string;

  @IsOptional()
  @IsString()
  studySessionId?: string;

  @IsOptional()
  @IsString()
  clientEventId?: string;
}

class RunCodeDto {
  @IsString()
  language!: string;

  @IsString()
  code!: string;

  @IsOptional()
  @IsString()
  stdin?: string;
}

@ApiTags('Practice')
@Controller('api/practice')
export class PracticeController {
  constructor(@Inject(PracticeService) private readonly practiceService: PracticeService) {}

  @Put(':problemId/solution')
  async saveSolution(
    @Param('problemId') problemId: string,
    @Body() dto: SaveSolutionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.practiceService.saveSolution(user.id, problemId, dto);
  }

  @Post(':problemId/attempts')
  async recordAttempt(
    @Param('problemId') problemId: string,
    @Body() dto: RecordAttemptDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.practiceService.recordAttempt(user.id, problemId, {
      outcome: dto.outcome,
      verificationSource: dto.verificationSource || 'USER_REPORTED',
      language: dto.language || 'typescript',
      durationSeconds: dto.durationSeconds,
      hintsUsed: dto.hintsUsed,
      isValidTiming: dto.isValidTiming,
      timeComplexity: dto.timeComplexity,
      spaceComplexity: dto.spaceComplexity,
      edgeCasesChecked: dto.edgeCasesChecked,
      approachSummary: dto.approachSummary,
      reflection: dto.reflection,
      codeSnapshot: dto.codeSnapshot,
      studySessionId: dto.studySessionId,
      clientEventId: dto.clientEventId,
    });
  }

  @Get('runner/status')
  getRunnerStatus() {
    const enabled = process.env.RUNNER_ENABLED === 'true' && Boolean(process.env.RUNNER_URL);
    return {
      enabled,
      message: enabled
        ? 'Isolated code execution runner is configured.'
        : 'Server-side code execution is disabled by default for security. Configure RUNNER_ENABLED=true and the isolated runner profile in Docker Compose to enable sandboxed execution.',
    };
  }

  @Post(':problemId/run')
  async runCode(@Body() dto: RunCodeDto) {
    const enabled = process.env.RUNNER_ENABLED === 'true' && Boolean(process.env.RUNNER_URL);
    if (!enabled) {
      return {
        executed: false,
        enabled: false,
        verificationSource: 'EXTERNAL_PLATFORM',
        message:
          'Isolated code runner is not enabled. Use the external platform link or start the isolated runner Docker profile.',
      };
    }

    const controller = new AbortController();
    const timeoutMs = Number(process.env.RUNNER_TIMEOUT_MS || 5000);
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetch(`${process.env.RUNNER_URL!.replace(/\/$/, '')}/execute`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ language: dto.language, code: dto.code, stdin: dto.stdin || '' }),
        signal: controller.signal,
      });
      const data = (await resp.json()) as Record<string, unknown>;
      return { executed: true, enabled: true, verificationSource: 'LOCAL_RUNNER', ...data };
    } catch (err) {
      return {
        executed: false,
        enabled: true,
        error: err instanceof Error ? err.message : 'Isolated runner request failed.',
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
