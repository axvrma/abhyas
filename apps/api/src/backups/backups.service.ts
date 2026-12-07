import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import Database from 'better-sqlite3';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  unlinkSync,
} from 'node:fs';
import { basename, resolve } from 'node:path';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class BackupsService {
  private readonly logger = new Logger(BackupsService.name);

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  getBackupDir(): string {
    const dir = resolve(process.env.BACKUP_DIR || './backups');
    mkdirSync(dir, { recursive: true });
    return dir;
  }

  getDbPath(): string {
    const raw = process.env.DATABASE_URL || 'file:./data/abhyas.db';
    const stripped = raw.replace(/^file:/, '');
    return resolve(stripped);
  }

  @Cron(process.env.BACKUP_CRON || '0 2 * * *')
  async scheduledDailyBackup() {
    try {
      const now = new Date();
      const tier = now.getUTCDate() === 1 ? 'MONTHLY' : now.getUTCDay() === 0 ? 'WEEKLY' : 'DAILY';
      await this.createBackup(null, tier, 'Automated scheduled backup');
      await this.pruneBackups();
    } catch (err) {
      this.logger.error('Scheduled backup failed', err instanceof Error ? err.stack : String(err));
    }
  }

  async createBackup(userId: string | null, tier = 'MANUAL', notes?: string) {
    const backupDir = this.getBackupDir();
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `abhyas-${tier.toLowerCase()}-${stamp}.db`;
    const destPath = resolve(backupDir, filename);

    // SQLite-consistent online snapshot using VACUUM INTO (safe with WAL mode!)
    const escaped = destPath.replace(/'/g, "''");
    await this.prisma.$executeRawUnsafe(`VACUUM INTO '${escaped}';`);

    // Verify integrity of the produced backup using an isolated read-only SQLite handle
    const verify = this.verifyBackupFile(destPath);
    const buf = readFileSync(destPath);
    const sha256 = createHash('sha256').update(buf).digest('hex');
    const sizeBytes = statSync(destPath).size;

    const record = await this.prisma.backupRecord.create({
      data: {
        userId,
        filename,
        filePath: destPath,
        tier,
        sizeBytes,
        sha256,
        integrityOk: verify.ok,
        notes: notes || verify.detail,
      },
    });

    return record;
  }

  verifyBackupFile(filePath: string): { ok: boolean; detail: string } {
    if (!existsSync(filePath)) return { ok: false, detail: 'File does not exist.' };
    const db = new Database(filePath, { readonly: true });
    try {
      const res = db.pragma('integrity_check', { simple: true });
      const ok = res === 'ok';
      return { ok, detail: `PRAGMA integrity_check = ${String(res)}` };
    } finally {
      db.close();
    }
  }

  async pruneBackups() {
    const dailyKeep = Number(process.env.BACKUP_DAILY_KEEP || 7);
    const weeklyKeep = Number(process.env.BACKUP_WEEKLY_KEEP || 4);
    const monthlyKeep = Number(process.env.BACKUP_MONTHLY_KEEP || 6);

    const pruneTier = async (tier: string, keep: number) => {
      const records = await this.prisma.backupRecord.findMany({
        where: { tier },
        orderBy: { createdAt: 'desc' },
      });
      const toRemove = records.slice(keep);
      for (const rec of toRemove) {
        if (existsSync(rec.filePath)) unlinkSync(rec.filePath);
        await this.prisma.backupRecord.delete({ where: { id: rec.id } });
      }
    };

    await pruneTier('DAILY', dailyKeep);
    await pruneTier('WEEKLY', weeklyKeep);
    await pruneTier('MONTHLY', monthlyKeep);
  }

  async listBackups() {
    const records = await this.prisma.backupRecord.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    const backupDir = this.getBackupDir();
    const filesOnDisk = existsSync(backupDir) ? readdirSync(backupDir).filter((f) => f.endsWith('.db')) : [];
    return { records, filesOnDisk };
  }

  async restoreFromBackup(backupId: string, userId: string, confirmText: string) {
    if (confirmText !== 'RESTORE ABHYAS') {
      throw new Error('Explicit confirmation phrase "RESTORE ABHYAS" is required.');
    }
    const record = await this.prisma.backupRecord.findUnique({ where: { id: backupId } });
    if (!record || !existsSync(record.filePath)) {
      throw new Error('Backup file not found.');
    }
    const check = this.verifyBackupFile(record.filePath);
    if (!check.ok) {
      throw new Error(`Backup integrity check failed: ${check.detail}`);
    }

    // Create a pre-restore safety snapshot before overwriting live DB
    await this.createBackup(userId, 'MANUAL', `Pre-restore safety snapshot before ${record.filename}`);

    const dbPath = this.getDbPath();
    await this.prisma.$disconnect();
    try {
      // Remove WAL/SHM sidecars safely and copy verified backup
      for (const suffix of ['-wal', '-shm']) {
        if (existsSync(`${dbPath}${suffix}`)) unlinkSync(`${dbPath}${suffix}`);
      }
      copyFileSync(record.filePath, dbPath);
    } finally {
      await this.prisma.$connect();
    }

    return { restoredFrom: basename(record.filePath), integrity: check.detail };
  }
}
