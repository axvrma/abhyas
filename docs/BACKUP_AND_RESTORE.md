# Backup and Disaster Recovery

Abhyas **never** copies a live SQLite file directly while WAL transactions are active. All snapshots use SQLite's `VACUUM INTO` command followed by an isolated `PRAGMA integrity_check` and SHA-256 verification.

## Automated Retention

- Daily cron (`BACKUP_CRON`, default `0 2 * * *`):
  - Keeps **7 daily**, **4 weekly**, and **6 monthly** verified snapshots in `/app/backups` (`/opt/abhyas/backups`).

## Manual Backup & Export

- **UI**: Go to **Settings → Backups & Recovery** → click **Create Consistent Backup Now** or **Export Personal JSON**.
- **API**: `POST /api/backups`, `GET /api/backups/:id/download`, `GET /api/settings/export-user-data`.

## CLI Recovery Procedure

Verify a backup file and restore into a target path (requires explicit `--confirm`):

```bash
# 1. Verify integrity without modifying target
npx tsx infrastructure/backup/abhyas-restore.ts ./backups/abhyas-manual-2026-11-25.db ./data/abhyas.db

# 2. Stop container (for live restore), run confirmed restore, then restart
docker compose stop abhyas
npx tsx infrastructure/backup/abhyas-restore.ts /opt/abhyas/backups/<snapshot>.db /opt/abhyas/data/abhyas.db --confirm
docker compose start abhyas
```

## NAS Sync Behavior

- Keep `/opt/abhyas/data` on a local Linux ext4/xfs/btrfs volume.
- Sync `/opt/abhyas/backups` to your NAS (e.g. via `rsync` or `rclone` cron). If the NAS mount is offline, Abhyas continues taking safe local backups inside `/opt/abhyas/backups` without interrupting SQLite writes.
