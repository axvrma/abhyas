import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Abhyas API Integration Suite', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tempDir: string;
  let agent: ReturnType<typeof request.agent>;
  let csrfToken = '';

  beforeAll(async () => {
    const rootDir = resolve(import.meta.dirname, '../../..');
    tempDir = mkdtempSync(join(tmpdir(), 'abhyas-int-'));
    const dataDir = join(tempDir, 'data');
    const backupDir = join(tempDir, 'backups');
    const uploadsDir = join(dataDir, 'uploads');
    mkdirSync(uploadsDir, { recursive: true });
    mkdirSync(backupDir, { recursive: true });

    const testDb = join(dataDir, 'test.db');
    // Copy seeded dev DB if present, else migrate & seed fresh
    const seededDb = resolve(rootDir, 'data/abhyas.db');
    if (existsSync(seededDb)) {
      copyFileSync(seededDb, testDb);
    }

    process.env.DATABASE_URL = `file:${testDb}`;
    process.env.DATA_DIR = dataDir;
    process.env.BACKUP_DIR = backupDir;
    process.env.UPLOADS_DIR = uploadsDir;
    process.env.SESSION_SECRET = 'integration-test-secret-0123456789abcdef';
    process.env.COOKIE_SECURE = 'false';

    if (!existsSync(seededDb)) {
      execSync(`npx prisma migrate deploy --schema=${resolve(rootDir, 'prisma/schema.prisma')}`, {
        cwd: rootDir,
        env: process.env,
      });
      execSync(`pnpm prisma:seed`, { cwd: rootDir, env: process.env });
    }

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();

    prisma = app.get(PrismaService);
    agent = request.agent(app.getHttpServer());
  });

  afterAll(async () => {
    await app?.close();
    if (tempDir && existsSync(tempDir)) {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('exposes /health and /ready without requiring auth', async () => {
    const h = await agent.get('/health').expect(200);
    expect(h.body.status).toBe('ok');

    const r = await agent.get('/ready').expect(200);
    expect(r.body.status).toBe('ready');
    expect(r.body.seededProblems).toBeGreaterThan(500);
  });

  it('blocks private endpoints before login and enforces single-user first-run setup + CSRF', async () => {
    await agent.get('/api/dashboard').expect(401);

    const statusBefore = await agent.get('/api/auth/status').expect(200);
    expect(statusBefore.body.initialized).toBe(false);

    const setupRes = await agent
      .post('/api/auth/setup')
      .send({
        username: 'axvrma',
        displayName: 'Akash Verma',
        password: 'StrongPassword#2026',
        timezone: 'Asia/Kolkata',
      })
      .expect(201);

    csrfToken = setupRes.body.csrfToken;
    expect(setupRes.body.user.username).toBe('axvrma');

    // Public registration blocked after setup
    await agent
      .post('/api/auth/setup')
      .send({
        username: 'attacker',
        displayName: 'Attacker',
        password: 'StrongPassword#2026',
      })
      .expect(409);

    // Mutating route without CSRF token fails with 403
    await agent
      .post('/api/journal/notes')
      .send({ title: 'Should fail', content: 'No CSRF' })
      .expect(403);
  });

  it('synchronizes problem attempt across curricula, heatmap, mastery, and revisions', async () => {
    const islands = await prisma.problem.findUnique({ where: { slug: 'number-of-islands' } });
    expect(islands).not.toBeNull();

    // Save code + version
    await agent
      .put(`/api/practice/${islands!.id}/solution`)
      .set('x-csrf-token', csrfToken)
      .send({
        language: 'typescript',
        code: 'export function numIslands(grid: string[][]): number { return 0; }',
        explanation: 'DFS flood fill from each unvisited land cell.',
        createVersionLabel: 'v1-dfs',
      })
      .expect(200);

    // Record independent attempt
    const attemptRes = await agent
      .post(`/api/practice/${islands!.id}/attempts`)
      .set('x-csrf-token', csrfToken)
      .send({
        outcome: 'SOLVED_INDEPENDENTLY',
        verificationSource: 'EXTERNAL_PLATFORM',
        language: 'typescript',
        durationSeconds: 1200,
        hintsUsed: 0,
        timeComplexity: 'O(R*C)',
        spaceComplexity: 'O(R*C)',
        clientEventId: 'e2e-test-dedup-1',
      })
      .expect(201);

    expect(attemptRes.body.mastery.level).toBe('L3');

    // Verify idempotent dedup on replay
    const replay = await agent
      .post(`/api/practice/${islands!.id}/attempts`)
      .set('x-csrf-token', csrfToken)
      .send({
        outcome: 'SOLVED_INDEPENDENTLY',
        verificationSource: 'EXTERNAL_PLATFORM',
        language: 'typescript',
        durationSeconds: 1200,
        hintsUsed: 0,
        clientEventId: 'e2e-test-dedup-1',
      })
      .expect(201);
    expect(replay.body.deduplicated).toBe(true);

    // Verify synced progress across Day-wise, Weekly, and Google Must-Solve 20
    const curriculaRes = await agent.get('/api/curricula').expect(200);
    const googleCol = curriculaRes.body.collections.find((c: { slug: string }) => c.slug === 'google-must-solve-20');
    expect(googleCol.independentCount).toBe(1);

    // Verify heatmap updated
    const dashRes = await agent.get('/api/dashboard').expect(200);
    expect(dashRes.body.metrics.independentlySolvedProblems).toBe(1);
    expect(dashRes.body.heatmap.totalValue).toBeGreaterThanOrEqual(1);

    // Verify revision scheduled
    const revRes = await agent.get('/api/revision').expect(200);
    expect(revRes.body.upcoming.length + revRes.body.dueToday.length + revRes.body.overdue.length).toBe(1);
  });

  it('previews, confirms, and rolls back content imports cleanly', async () => {
    const preview = await agent
      .post('/api/importer/preview')
      .set('x-csrf-token', csrfToken)
      .send({
        sourceType: 'CSV',
        sourceName: 'custom-test.csv',
        content: 'Title,URL,Difficulty\nNumber of Islands,https://leetcode.com/problems/number-of-islands/,Medium\nCustom Graph Drill,https://example.com/custom-graph,Hard',
      })
      .expect(201);

    expect(preview.body.records).toHaveLength(2);
    expect(preview.body.records[0].action).toBe('MERGE_ALIAS');
    expect(preview.body.records[1].action).toBe('CREATE_PROBLEM');

    const confirm = await agent
      .post(`/api/importer/${preview.body.id}/confirm`)
      .set('x-csrf-token', csrfToken)
      .send({ targetType: 'PROBLEM' })
      .expect(201);

    expect(confirm.body.report.mergedAliases).toBe(1);
    expect(confirm.body.report.createdProblems).toBe(1);

    const rollback = await agent
      .post(`/api/importer/${preview.body.id}/rollback`)
      .set('x-csrf-token', csrfToken)
      .send({})
      .expect(201);

    expect(rollback.body.removedProblems).toBe(1);
  });

  it('creates and verifies SQLite-consistent backups', async () => {
    const backup = await agent
      .post('/api/backups')
      .set('x-csrf-token', csrfToken)
      .send({ notes: 'Integration test backup' })
      .expect(201);

    expect(backup.body.integrityOk).toBe(true);
    expect(backup.body.sizeBytes).toBeGreaterThan(10000);

    const verify = await agent
      .post(`/api/backups/${backup.body.id}/verify`)
      .set('x-csrf-token', csrfToken)
      .send({})
      .expect(201);
    expect(verify.body.ok).toBe(true);
  });
});
