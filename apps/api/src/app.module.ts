import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ServeStaticModule } from '@nestjs/serve-static';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaService } from './prisma/prisma.service.js';
import { SessionAuthGuard } from './auth/session.guard.js';
import { AuthService } from './auth/auth.service.js';
import { AuthController } from './auth/auth.controller.js';
import { HealthController } from './health/health.controller.js';
import { DashboardController } from './dashboard/dashboard.controller.js';
import { CurriculaController } from './curricula/curricula.controller.js';
import { KnowledgeController } from './knowledge/knowledge.controller.js';
import { ProblemsController } from './problems/problems.controller.js';
import { PracticeService } from './practice/practice.service.js';
import { PracticeController } from './practice/practice.controller.js';
import { PlannerController } from './planner/planner.controller.js';
import { RevisionController } from './revision/revision.controller.js';
import { JournalController } from './journal/journal.controller.js';
import { InterviewController } from './interview/interview.controller.js';
import { AnalyticsController } from './analytics/analytics.controller.js';
import { ImporterController } from './importer/importer.controller.js';
import { IntegrationsService } from './settings/integrations.service.js';
import { SettingsController } from './settings/settings.controller.js';
import { BackupsService } from './backups/backups.service.js';
import { BackupsController } from './backups/backups.controller.js';

function resolveWebDistDir(): string | null {
  const candidates = [
    resolve(process.cwd(), 'apps/web/dist/web/browser'),
    resolve(process.cwd(), '../web/dist/web/browser'),
    resolve(process.cwd(), 'apps/api/public-web'),
    resolve(process.cwd(), 'public-web'),
  ];
  return candidates.find((p) => existsSync(p)) ?? null;
}

const staticDir = resolveWebDistDir();

@Module({
  imports: [
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 180 }]),
    ...(staticDir
      ? [
          ServeStaticModule.forRoot({
            rootPath: staticDir,
            exclude: ['/api/{*path}', '/health', '/ready'],
          }),
        ]
      : []),
  ],
  controllers: [
    HealthController,
    AuthController,
    DashboardController,
    CurriculaController,
    KnowledgeController,
    ProblemsController,
    PracticeController,
    PlannerController,
    RevisionController,
    JournalController,
    InterviewController,
    AnalyticsController,
    ImporterController,
    SettingsController,
    BackupsController,
  ],
  providers: [
    PrismaService,
    AuthService,
    PracticeService,
    IntegrationsService,
    BackupsService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: SessionAuthGuard },
  ],
})
export class AppModule {}
