import { Controller, Get, HttpException, HttpStatus, Inject } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { accessSync, constants } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaService } from '../prisma/prisma.service.js';
import { Public } from '../common/auth.decorators.js';

@ApiTags('Health')
@Controller()
export class HealthController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Public()
  @Get('health')
  health() {
    return {
      status: 'ok',
      service: 'abhyas',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
    };
  }

  @Public()
  @Get('ready')
  async ready() {
    try {
      await this.prisma.$queryRaw`SELECT 1;`;
      const dataDir = resolve(process.env.DATA_DIR || './data');
      accessSync(dataDir, constants.R_OK | constants.W_OK);
      const problemCount = await this.prisma.problem.count();
      return {
        status: 'ready',
        database: 'ok',
        seededProblems: problemCount,
        aiRequired: false,
        runnerRequired: false,
        timestamp: new Date().toISOString(),
      };
    } catch (err) {
      throw new HttpException(
        {
          status: 'not_ready',
          error: err instanceof Error ? err.message : 'Database check failed',
        },
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }
}
