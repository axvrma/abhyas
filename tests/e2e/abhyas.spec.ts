import { expect, test } from '@playwright/test';
import { execSync, spawn, ChildProcess } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT_DIR = resolve(process.cwd());
const SCREENSHOTS_DIR = resolve(ROOT_DIR, 'docs/screenshots');
const PORT = 8470;
const BASE_URL = `http://127.0.0.1:${PORT}`;

let serverProc: ChildProcess | null = null;
let tempDir: string;
let testDbPath: string;

async function waitForHealth(url: string) {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${url}/health`);
      if (r.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('Server failed to become healthy');
}

function startApiServer() {
  return spawn('node', [resolve(ROOT_DIR, 'apps/api/dist/main.js')], {
    cwd: ROOT_DIR,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(PORT),
      APP_ORIGIN: BASE_URL,
      TZ: 'Asia/Kolkata',
      DATABASE_URL: `file:${testDbPath}`,
      DATA_DIR: join(tempDir, 'data'),
      BACKUP_DIR: join(tempDir, 'backups'),
      UPLOADS_DIR: join(tempDir, 'data/uploads'),
      SESSION_SECRET: 'playwright-e2e-secret-0123456789abcdef0123456789',
      COOKIE_SECURE: 'false',
      TRUST_PROXY: 'false',
    },
    stdio: 'pipe',
  });
}

test.describe('Abhyas End-to-End Mastery Journeys & Visual Audit', () => {
  test.beforeAll(async () => {
    mkdirSync(SCREENSHOTS_DIR, { recursive: true });
    tempDir = mkdtempSync(join(tmpdir(), 'abhyas-e2e-'));
    mkdirSync(join(tempDir, 'data/uploads'), { recursive: true });
    mkdirSync(join(tempDir, 'backups'), { recursive: true });
    testDbPath = join(tempDir, 'data/e2e.db');

    const seededDb = resolve(ROOT_DIR, 'data/abhyas.db');
    if (existsSync(seededDb)) {
      copyFileSync(seededDb, testDbPath);
    } else {
      execSync(`npx prisma migrate deploy --schema=${resolve(ROOT_DIR, 'prisma/schema.prisma')}`, {
        cwd: ROOT_DIR,
        env: { ...process.env, DATABASE_URL: `file:${testDbPath}` },
      });
      execSync('pnpm prisma:seed', {
        cwd: ROOT_DIR,
        env: { ...process.env, DATABASE_URL: `file:${testDbPath}` },
      });
    }

    serverProc = startApiServer();
    await waitForHealth(BASE_URL);
  });

  test.afterAll(async () => {
    serverProc?.kill('SIGTERM');
    if (tempDir && existsSync(tempDir)) {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  test('executes full 21-step learner workflow, persistence across restart, and responsive light/dark visual check', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    // 1. First-run setup and login
    await page.goto(BASE_URL);
    await expect(page.getByText('First-Run Owner Account Setup')).toBeVisible();
    await page.fill('#setup-user', 'axvrma');
    await page.fill('#setup-name', 'Akash Verma');
    await page.fill('#setup-pass', 'MasteryPass#2026');
    await page.click('button[type="submit"]');

    // 2. View dashboard
    await expect(page.getByRole('heading', { name: 'Engineering Mastery Dashboard' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Activity Calendar' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Today’s Mission' })).toBeVisible();

    // Capture Dashboard light screenshot
    await page.screenshot({ path: join(SCREENSHOTS_DIR, '01-dashboard-light.png'), fullPage: false });

    // 3. Browse original curriculum
    await page.getByRole('link', { name: 'Roadmap' }).click();
    await expect(page.getByText('Original Day-Wise DSA Curriculum')).toBeVisible();
    await expect(page.getByText('Day 79 — Documented Source Gap')).toBeVisible();
    await page.getByRole('button', { name: 'Google Must-Solve 20' }).click();
    await expect(page.getByText('User-provided Google interview preparation collection')).toBeVisible();
    await page.screenshot({ path: join(SCREENSHOTS_DIR, '02-roadmap-google20.png'), fullPage: false });

    // 4. Open a pattern & visualizer
    await page.getByRole('link', { name: 'Knowledge Base' }).click();
    await expect(page.getByText('Two Pointers').first()).toBeVisible();
    await page.getByRole('button', { name: /Island \/ Matrix Traversal/i }).click();
    await expect(page.getByText(/Linked Canonical Problems/i)).toBeVisible();
    await page.screenshot({ path: join(SCREENSHOTS_DIR, '03-pattern-detail.png'), fullPage: false });

    await page.getByRole('button', { name: 'Visualizer & Dry-Run' }).click();
    await expect(page.getByText('Interactive Algorithm Visualizer')).toBeVisible();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.screenshot({ path: join(SCREENSHOTS_DIR, '04-algorithm-visualizer.png'), fullPage: false });

    // 5. Start a study session on dashboard
    await page.getByRole('link', { name: 'Dashboard' }).click();
    await page.getByRole('button', { name: /Start Session/i }).click();
    await expect(page.getByRole('button', { name: /Complete Session/i })).toBeVisible();

    // 6-8. Search for Number of Islands via Cmd+K, open Practice workspace, save code/notes, record independent solve
    await page.keyboard.press('Control+k');
    await page.fill('input[aria-label="Global search query"]', 'Number Of Islands');
    await page.getByRole('button', { name: /Number Of Islands/i }).first().click();

    await expect(page.getByRole('heading', { name: /Number Of Islands/i })).toBeVisible();
    await page.fill('#prob-notes', 'BFS/DFS flood fill marking visited before pushing.');
    await page.getByRole('button', { name: 'Save Notes' }).click();
    await page.getByRole('button', { name: 'Save Version' }).click();
    await page.selectOption('#attempt-outcome', 'SOLVED_INDEPENDENTLY');
    await page.selectOption('#verif-source', 'EXTERNAL_PLATFORM');
    await page.getByRole('button', { name: /Record Attempt & Sync Mastery/i }).click();
    await expect(page.getByText(/Mastery updated to L3/i)).toBeVisible();
    await page.screenshot({ path: join(SCREENSHOTS_DIR, '05-practice-workspace.png'), fullPage: false });

    // 9. Verify corresponding heatmap update
    await page.getByRole('link', { name: 'Dashboard' }).click();
    await expect(page.getByText('1 active days')).toBeVisible();

    // 10. Verify synced Google Must-Solve 20 progress
    await page.getByRole('link', { name: 'Roadmap' }).click();
    await page.getByRole('button', { name: 'Google Must-Solve 20' }).click();
    await expect(page.locator('tr', { hasText: 'Number Of Islands' }).getByText('L3')).toBeVisible();

    // 11-13. Revision queue, Flashcards, and Mistake Journal
    await page.getByRole('link', { name: 'Revision' }).click();
    await expect(page.getByText(/Number Of Islands/i).first()).toBeVisible();
    await page.getByRole('button', { name: 'Review Now' }).first().click();
    await page.getByRole('button', { name: /Submit Revision/i }).click();

    await page.getByRole('button', { name: /Mistake Journal/i }).click();
    await page.fill('input[placeholder="Original approach taken"]', 'Mutated grid after pop');
    await page.fill('textarea[placeholder="What went wrong?"]', 'Duplicate BFS pushes caused TLE');
    await page.fill('textarea[placeholder="Correct reasoning"]', 'Mark visited immediately upon enqueue');
    await page.fill('textarea[placeholder="Prevention strategy for next time"]', 'Always set visited on push');
    await page.getByRole('button', { name: 'Save to Mistake Journal' }).click();
    await expect(page.getByText('Always set visited on push')).toBeVisible();

    // 15-16. Import new learning content & verify duplicate handling
    await page.getByRole('link', { name: 'Settings' }).click();
    await page.getByRole('button', { name: 'Content Importer' }).click();
    await page.fill(
      'textarea',
      'Title,URL,Difficulty\nNumber of Islands,https://leetcode.com/problems/number-of-islands/,Medium\nE2E Custom DP Problem,https://example.com/dp-custom,Hard',
    );
    await page.getByRole('button', { name: /1\. Parse & Preview/i }).click();
    await expect(page.getByText('MERGE_ALIAS', { exact: true })).toBeVisible();
    await expect(page.getByText('CREATE_PROBLEM', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /2\. Confirm Idempotent Import/i }).click();
    await expect(page.getByText(/Imported: 1 problems, 1 merged duplicates/i)).toBeVisible();

    // 17. Complete diagnostic/mock interview
    await page.getByRole('link', { name: 'Interview' }).click();
    await page.getByRole('button', { name: 'Start Diagnostic' }).click();
    await expect(page.getByText('Submit Diagnostic Assessment')).toBeVisible();
    await page.getByRole('button', { name: 'Submit Diagnostic Assessment' }).click();
    await expect(page.getByText(/Session Completed/i)).toBeVisible();

    // 18-19. View analytics & verify dark mode screenshot
    await page.getByRole('link', { name: 'Analytics' }).click();
    await expect(page.getByText('Mastery & Execution Analytics')).toBeVisible();
    await expect(page.locator('canvas').first()).toBeVisible();
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(SCREENSHOTS_DIR, '06-analytics-light.png'), fullPage: false });

    // Switch to dark mode & capture dashboard
    await page.getByRole('button', { name: /Switch to dark theme/i }).click();
    await page.getByRole('link', { name: 'Dashboard' }).click();
    await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute('content', 'dark');
    await expect(page.getByRole('heading', { name: 'Today’s Mission' })).toBeVisible();
    await page.screenshot({ path: join(SCREENSHOTS_DIR, '07-dashboard-dark.png'), fullPage: false });

    // Responsive overflow check across 1440, 1280, 1024, 768, 390, 360
    for (const width of [1440, 1280, 1024, 768, 390, 360]) {
      await page.setViewportSize({ width, height: 844 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(overflow, `Horizontal overflow at ${width}px`).toBe(false);
    }
    await page.screenshot({ path: join(SCREENSHOTS_DIR, '08-mobile-360-dark.png'), fullPage: false });
    await page.setViewportSize({ width: 1440, height: 900 });

    // 20. Log out
    await page.getByRole('button', { name: 'Log out' }).click();
    await expect(page.getByText('Sign in to Abhyas')).toBeVisible();

    // 21. Restart application & verify persistence
    serverProc?.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 500));
    serverProc = startApiServer();
    await waitForHealth(BASE_URL);

    await page.reload();
    await page.fill('#login-user', 'axvrma');
    await page.fill('#login-pass', 'MasteryPass#2026');
    await page.click('button[type="submit"]');
    await expect(page.getByText('1 active days')).toBeVisible();
    await expect(page.getByText('1 / 1', { exact: true })).toBeVisible();

    expect(consoleErrors, `Unexpected browser console errors: ${consoleErrors.join('; ')}`).toEqual([]);
  });
});
