#!/usr/bin/env node
import Database from 'better-sqlite3';
import { copyFileSync, existsSync, mkdirSync, unlinkSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const [, , backupFileArg, targetDbArg, confirmFlag] = process.argv;

if (!backupFileArg || !targetDbArg) {
  console.error('Usage: tsx infrastructure/backup/abhyas-restore.ts <backup.db> <target.db> --confirm');
  process.exit(1);
}

const backupFile = resolve(backupFileArg);
const targetDb = resolve(targetDbArg);

if (!existsSync(backupFile)) {
  console.error(`Backup file does not exist: ${backupFile}`);
  process.exit(1);
}

const checkDb = new Database(backupFile, { readonly: true });
const integrity = checkDb.pragma('integrity_check', { simple: true });
checkDb.close();

if (integrity !== 'ok') {
  console.error(`Backup integrity check failed: ${String(integrity)}`);
  process.exit(1);
}

if (confirmFlag !== '--confirm') {
  console.log(`Integrity verified (ok). Re-run with --confirm to restore into ${targetDb}.`);
  process.exit(0);
}

mkdirSync(dirname(targetDb), { recursive: true });
if (existsSync(targetDb)) {
  const preRestore = `${targetDb}.pre-restore-${Date.now()}.bak`;
  copyFileSync(targetDb, preRestore);
  console.log(`Saved pre-restore snapshot to ${preRestore}`);
}

for (const sidecar of ['-wal', '-shm']) {
  if (existsSync(`${targetDb}${sidecar}`)) unlinkSync(`${targetDb}${sidecar}`);
}

copyFileSync(backupFile, targetDb);
console.log(`Successfully restored ${backupFile} -> ${targetDb}`);
