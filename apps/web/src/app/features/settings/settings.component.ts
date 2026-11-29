import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ThemePreference } from '@abhyas/shared-types';
import { ApiService } from '../../core/api.service';
import { ThemeService } from '../../core/theme.service';

@Component({
  selector: 'ab-settings',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-lg font-semibold">Settings, Imports, Integrations & Backups</h1>
          <p class="text-xs text-[var(--ab-text-muted)]">Complete data ownership, SQLite-consistent backups, and optional integrations.</p>
        </div>

        <div class="flex flex-wrap gap-1.5">
          <button type="button" class="ab-btn text-xs" [class.ab-btn-primary]="tab() === 'general'" (click)="tab.set('general')">General</button>
          <button type="button" class="ab-btn text-xs" [class.ab-btn-primary]="tab() === 'imports'" (click)="loadImports()">Content Importer</button>
          <button type="button" class="ab-btn text-xs" [class.ab-btn-primary]="tab() === 'integrations'" (click)="loadIntegrations()">Integrations</button>
          <button type="button" class="ab-btn text-xs" [class.ab-btn-primary]="tab() === 'backups'" (click)="loadBackups()">Backups & Recovery</button>
        </div>
      </div>

      @if (notice()) {
        <div class="p-3 rounded ab-badge-emerald text-xs">{{ notice() }}</div>
      }

      @if (tab() === 'general') {
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div class="ab-card p-4 space-y-3 text-xs">
            <h2 class="text-sm font-semibold">Workspace & Planner Preferences</h2>
            <div>
              <label class="block font-medium mb-1">Timezone (Heatmap & Daily Plan)</label>
              <input class="ab-input" [(ngModel)]="timezone" placeholder="Asia/Kolkata" />
            </div>
            <div>
              <label class="block font-medium mb-1">Daily Study Minutes (15–240)</label>
              <input type="number" min="15" max="240" class="ab-input" [(ngModel)]="dailyStudyMinutes" />
            </div>
            <div>
              <label class="block font-medium mb-1">Default Planner Mode</label>
              <select class="ab-input" [(ngModel)]="selectedPlannerMode">
                <option value="GUIDED">Guided</option>
                <option value="CURRICULUM">Curriculum (Day 1–89)</option>
                <option value="PATTERN_MASTERY">Pattern Mastery</option>
                <option value="INTERVIEW">Interview</option>
                <option value="REVISION">Revision</option>
                <option value="RECOVERY">Recovery</option>
              </select>
            </div>
            <div>
              <label class="block font-medium mb-1">Theme Preference (3-State)</label>
              <div class="flex gap-2">
                <button type="button" class="ab-btn text-xs" [class.ab-btn-primary]="theme.preference() === 'system'" (click)="setTheme('system')">
                  System (Currently {{ theme.systemDark() ? 'dark' : 'light' }})
                </button>
                <button type="button" class="ab-btn text-xs" [class.ab-btn-primary]="theme.preference() === 'light'" (click)="setTheme('light')">Light</button>
                <button type="button" class="ab-btn text-xs" [class.ab-btn-primary]="theme.preference() === 'dark'" (click)="setTheme('dark')">Dark</button>
              </div>
            </div>
            <label class="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" [(ngModel)]="offlineCacheEnabled" />
              <span>Enable offline draft queue & resource caching</span>
            </label>
            <button type="button" class="ab-btn ab-btn-primary" (click)="savePreferences()">Save Preferences</button>
          </div>

          <div class="ab-card p-4 space-y-3 text-xs">
            <h2 class="text-sm font-semibold">Security & Account Password</h2>
            <input type="password" class="ab-input" [(ngModel)]="currentPassword" placeholder="Current password" />
            <input type="password" class="ab-input" [(ngModel)]="newPassword" placeholder="New password (min 10 chars)" />
            <button type="button" class="ab-btn" (click)="changePassword()">Update Password</button>
          </div>
        </div>
      } @else if (tab() === 'imports') {
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div class="lg:col-span-6 ab-card p-4 space-y-3 text-xs">
            <h2 class="text-sm font-semibold">Import Content (CSV, XLSX, JSON, Markdown, Google Sheet, YouTube)</h2>
            <div class="grid grid-cols-2 gap-2">
              <select class="ab-input" [(ngModel)]="impType">
                <option value="CSV">CSV Paste</option>
                <option value="JSON">JSON Paste</option>
                <option value="MARKDOWN">Markdown / Text List</option>
                <option value="GOOGLE_SHEET">Google Sheet Export URL</option>
                <option value="YOUTUBE">YouTube Video / Playlist URL</option>
              </select>
              <input class="ab-input" [(ngModel)]="impName" placeholder="Source batch name" />
            </div>

            @if (impType === 'GOOGLE_SHEET' || impType === 'YOUTUBE') {
              <input class="ab-input" [(ngModel)]="impUrl" placeholder="https://docs.google.com/spreadsheets/d/... or https://youtube.com/..." />
            } @else {
              <textarea class="ab-input font-mono" rows="5" [(ngModel)]="impContent" placeholder="Paste CSV, JSON, or Markdown lines..."></textarea>
            }

            <div class="flex flex-wrap items-center gap-2">
              <button type="button" class="ab-btn ab-btn-primary" (click)="previewImport()">1. Parse & Preview</button>
              <input type="file" (change)="previewFile($event)" aria-label="Upload CSV/XLSX/JSON/Markdown file" />
            </div>

            @if (previewBatch(); as batch) {
              <div class="p-3 rounded border border-[var(--ab-border)] bg-[var(--ab-bg-canvas)] space-y-2">
                <div class="font-semibold">
                  Preview: {{ batch.sourceName }} ({{ batch.records.length }} rows)
                </div>
                <input class="ab-input" [(ngModel)]="impCollectionTitle" placeholder="Optional collection name to group imported problems" />
                <div class="max-h-48 overflow-y-auto divide-y divide-[var(--ab-border)]">
                  @for (r of batch.records; track r.id) {
                    <div class="py-1 flex items-center justify-between gap-2">
                      <span>Row {{ r.rowIndex }}: {{ r.warning || r.action }}</span>
                      <span class="ab-badge font-mono">{{ r.action }}</span>
                    </div>
                  }
                </div>
                <button type="button" class="ab-btn ab-btn-primary" (click)="confirmImport(batch.id)">
                  2. Confirm Idempotent Import
                </button>
              </div>
            }
          </div>

          <div class="lg:col-span-6 space-y-3">
            @if (ingestionAudit(); as audit) {
              <div class="ab-card p-4 space-y-2 text-xs">
                <h2 class="text-sm font-semibold">Seeded Source Ingestion Audit</h2>
                <div class="grid grid-cols-3 gap-2">
                  <div class="p-2 rounded bg-[var(--ab-bg-subtle)]">Entries: <strong>{{ audit.sourceEntries }}</strong></div>
                  <div class="p-2 rounded bg-[var(--ab-bg-subtle)]">Canonical: <strong>{{ audit.canonicalProblems }}</strong></div>
                  <div class="p-2 rounded bg-[var(--ab-bg-subtle)]">Merged Dups: <strong>{{ audit.mergedDuplicates }}</strong></div>
                </div>
                <div class="text-[11px] text-[var(--ab-text-muted)]">
                  Gaps: {{ audit.gaps?.join(' | ') }}
                </div>
              </div>
            }

            <div class="ab-card p-4 space-y-2 text-xs">
              <h2 class="text-sm font-semibold">Import History & Rollback</h2>
              @for (b of importBatches(); track b.id) {
                <div class="py-1.5 border-b border-[var(--ab-border)] flex items-center justify-between gap-2">
                  <div>
                    <div class="font-medium">{{ b.sourceName }} ({{ b.sourceType }})</div>
                    <div class="text-[10px] text-[var(--ab-text-muted)]">{{ b.status }} · {{ b._count.records }} rows</div>
                  </div>
                  @if (b.status === 'COMMITTED') {
                    <button type="button" class="ab-btn text-[11px]" (click)="rollbackImport(b.id)">Rollback</button>
                  }
                </div>
              } @empty {
                <p class="text-[var(--ab-text-muted)]">No manual import batches yet.</p>
              }
            </div>
          </div>
        </div>
      } @else if (tab() === 'integrations') {
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <!-- AI Mentor -->
          <div class="ab-card p-4 space-y-2.5">
            <h2 class="text-sm font-semibold">Optional AI Mentor</h2>
            <p class="text-[var(--ab-text-muted)]">App is 100% functional without AI. Supports local Ollama or OpenAI-compatible APIs.</p>
            <label class="flex items-center gap-2">
              <input type="checkbox" [(ngModel)]="aiEnabled" />
              <span>Enable AI Mentor</span>
            </label>
            <select class="ab-input" [(ngModel)]="aiProvider">
              <option value="ollama">Ollama (Local)</option>
              <option value="openai">OpenAI-Compatible</option>
            </select>
            <input class="ab-input" [(ngModel)]="aiEndpoint" placeholder="http://localhost:11434" />
            <input class="ab-input" [(ngModel)]="aiModel" placeholder="qwen2.5-coder:7b" />
            <input type="password" class="ab-input" [(ngModel)]="aiApiKey" placeholder="Optional API key (stored encrypted)" />
            <label class="flex items-center gap-2">
              <input type="checkbox" [(ngModel)]="aiAllowCloud" />
              <span>Opt-in to cloud transmission</span>
            </label>
            <div class="flex gap-2">
              <button type="button" class="ab-btn ab-btn-primary" (click)="saveAi()">Save</button>
              <button type="button" class="ab-btn" (click)="testAi()">Test Connection</button>
            </div>
          </div>

          <!-- GitHub Sync -->
          <div class="ab-card p-4 space-y-2.5">
            <h2 class="text-sm font-semibold">Optional GitHub Sync</h2>
            <p class="text-[var(--ab-text-muted)]">Syncs saved solutions & explanations organized by pattern. Never pushes private notes or analytics.</p>
            <label class="flex items-center gap-2">
              <input type="checkbox" [(ngModel)]="ghEnabled" />
              <span>Enable GitHub Sync</span>
            </label>
            <input class="ab-input" [(ngModel)]="ghOwner" placeholder="GitHub username/org" />
            <input class="ab-input" [(ngModel)]="ghRepo" placeholder="Private solutions repo name" />
            <input class="ab-input" [(ngModel)]="ghBranch" placeholder="main" />
            <input type="password" class="ab-input" [(ngModel)]="ghToken" placeholder="Fine-grained PAT (Contents R/W)" />
            <div class="flex gap-2">
              <button type="button" class="ab-btn ab-btn-primary" (click)="saveGithub()">Save</button>
              <button type="button" class="ab-btn" (click)="syncGithub()">Sync Now</button>
            </div>
          </div>

          <!-- Isolated Code Runner -->
          <div class="ab-card p-4 space-y-2.5">
            <h2 class="text-sm font-semibold">Isolated Code Execution</h2>
            <p class="text-[var(--ab-text-muted)]">
              {{ runnerStatus()?.message || 'Checking runner status...' }}
            </p>
            <span class="ab-badge" [class.ab-badge-emerald]="runnerStatus()?.enabled">
              {{ runnerStatus()?.enabled ? 'Enabled' : 'Disabled (Safe Default)' }}
            </span>
          </div>
        </div>
      } @else {
        <!-- Backups & Disaster Recovery -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <div class="lg:col-span-5 ab-card p-4 space-y-3">
            <h2 class="text-sm font-semibold">SQLite-Consistent Backup & Export</h2>
            <p class="text-[var(--ab-text-muted)]">
              Uses SQLite <code>VACUUM INTO</code> for transactionally consistent WAL snapshots with SHA-256 & <code>PRAGMA integrity_check</code> verification.
            </p>
            <div class="flex flex-wrap gap-2">
              <button type="button" class="ab-btn ab-btn-primary" (click)="createBackup()">Create Consistent Backup Now</button>
              <a href="/api/settings/export-user-data" class="ab-btn">Export Personal JSON</a>
            </div>
          </div>

          <div class="lg:col-span-7 ab-card p-4 space-y-3">
            <h2 class="text-sm font-semibold">Backup Snapshots</h2>
            <div class="ab-table-wrapper">
              <table class="ab-table">
                <thead>
                  <tr>
                    <th>Filename</th>
                    <th>Tier</th>
                    <th>Integrity</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  @for (b of backups(); track b.id) {
                    <tr>
                      <td class="font-mono text-[11px]">{{ b.filename }}</td>
                      <td><span class="ab-badge">{{ b.tier }}</span></td>
                      <td>
                        <span class="ab-badge" [class.ab-badge-emerald]="b.integrityOk" [class.ab-badge-red]="!b.integrityOk">
                          {{ b.integrityOk ? 'Verified' : 'Failed' }}
                        </span>
                      </td>
                      <td class="flex gap-1.5">
                        <a [href]="'/api/backups/' + b.id + '/download'" class="ab-btn !py-0.5 !px-2 text-[11px]">Download</a>
                        <button type="button" class="ab-btn !py-0.5 !px-2 text-[11px]" (click)="verifyBackup(b.id)">Verify</button>
                      </td>
                    </tr>
                  } @empty {
                    <tr>
                      <td colspan="4" class="text-center text-[var(--ab-text-muted)] py-4">No backups created yet.</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class SettingsComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  readonly theme = inject(ThemeService);

  readonly tab = signal<'general' | 'imports' | 'integrations' | 'backups'>('general');
  readonly notice = signal<string | null>(null);

  timezone = 'Asia/Kolkata';
  dailyStudyMinutes = 90;
  selectedPlannerMode = 'GUIDED';
  offlineCacheEnabled = false;
  currentPassword = '';
  newPassword = '';

  impType = 'CSV';
  impName = 'custom-import';
  impUrl = '';
  impContent = '';
  impCollectionTitle = '';
  readonly previewBatch = signal<any | null>(null);
  readonly importBatches = signal<any[]>([]);
  readonly ingestionAudit = signal<any | null>(null);

  aiEnabled = false;
  aiProvider = 'ollama';
  aiEndpoint = 'http://localhost:11434';
  aiModel = 'qwen2.5-coder:7b';
  aiApiKey = '';
  aiAllowCloud = false;

  ghEnabled = false;
  ghOwner = '';
  ghRepo = '';
  ghBranch = 'main';
  ghToken = '';
  readonly runnerStatus = signal<any | null>(null);
  readonly backups = signal<any[]>([]);

  async ngOnInit() {
    const res = await this.api.get<{ preferences: any }>('/api/settings/preferences');
    if (res.preferences) {
      this.timezone = res.preferences.timezone;
      this.dailyStudyMinutes = res.preferences.dailyStudyMinutes;
      this.selectedPlannerMode = res.preferences.selectedPlannerMode;
      this.offlineCacheEnabled = res.preferences.offlineCacheEnabled;
    }

    const segs = this.route.snapshot.url.map((s) => s.path);
    if (segs.includes('imports')) await this.loadImports();
    else if (segs.includes('integrations')) await this.loadIntegrations();
    else if (segs.includes('backups')) await this.loadBackups();
  }

  setTheme(pref: ThemePreference) {
    this.theme.setPreference(pref);
  }

  async savePreferences() {
    await this.api.patch('/api/settings/preferences', {
      timezone: this.timezone,
      dailyStudyMinutes: Number(this.dailyStudyMinutes),
      selectedPlannerMode: this.selectedPlannerMode,
      theme: this.theme.preference(),
      offlineCacheEnabled: this.offlineCacheEnabled,
    });
    this.flash('Preferences saved.');
  }

  async changePassword() {
    await this.api.post('/api/auth/change-password', {
      currentPassword: this.currentPassword,
      newPassword: this.newPassword,
    });
    this.currentPassword = '';
    this.newPassword = '';
    this.flash('Password updated and other sessions revoked.');
  }

  async loadImports() {
    this.tab.set('imports');
    const [batches, audit] = await Promise.all([
      this.api.get<{ batches: any[] }>('/api/importer/batches'),
      this.api.get<any>('/api/importer/audit'),
    ]);
    this.importBatches.set(batches.batches);
    this.ingestionAudit.set(audit);
  }

  async previewImport() {
    const batch = await this.api.post<any>('/api/importer/preview', {
      sourceType: this.impType,
      sourceName: this.impName,
      content: this.impContent,
      url: this.impUrl,
    });
    this.previewBatch.set(batch);
  }

  async previewFile(ev: Event) {
    const file = (ev.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    const batch = await this.api.uploadForm<any>('/api/importer/preview-file', fd);
    this.previewBatch.set(batch);
  }

  async confirmImport(batchId: string) {
    const res = await this.api.post<any>(`/api/importer/${batchId}/confirm`, {
      targetType: this.impType === 'YOUTUBE' ? 'RESOURCE' : 'PROBLEM',
      collectionTitle: this.impCollectionTitle || undefined,
    });
    this.previewBatch.set(null);
    this.flash(
      `Imported: ${res.report.createdProblems} problems, ${res.report.mergedAliases} merged duplicates, ${res.report.createdResources} resources.`,
    );
    await this.loadImports();
  }

  async rollbackImport(batchId: string) {
    const res = await this.api.post<any>(`/api/importer/${batchId}/rollback`, {});
    this.flash(`Rolled back batch (${res.removedProblems} problems removed).`);
    await this.loadImports();
  }

  async loadIntegrations() {
    this.tab.set('integrations');
    const [list, runner] = await Promise.all([
      this.api.get<{ integrations: any[] }>('/api/integrations'),
      this.api.get<any>('/api/practice/runner/status'),
    ]);
    this.runnerStatus.set(runner);
    for (const item of list.integrations) {
      if (item.provider === 'AI_MENTOR') {
        this.aiEnabled = item.enabled;
        this.aiProvider = item.config.provider || 'ollama';
        this.aiEndpoint = item.config.endpoint || 'http://localhost:11434';
        this.aiModel = item.config.model || 'qwen2.5-coder:7b';
        this.aiAllowCloud = Boolean(item.config.allowCloud);
      } else if (item.provider === 'GITHUB_SYNC') {
        this.ghEnabled = item.enabled;
        this.ghOwner = item.config.owner || '';
        this.ghRepo = item.config.repo || '';
        this.ghBranch = item.config.branch || 'main';
      }
    }
  }

  async saveAi() {
    await this.api.post('/api/integrations', {
      provider: 'AI_MENTOR',
      enabled: this.aiEnabled,
      config: {
        provider: this.aiProvider,
        endpoint: this.aiEndpoint,
        model: this.aiModel,
        allowCloud: this.aiAllowCloud,
      },
      secret: this.aiApiKey || undefined,
    });
    this.aiApiKey = '';
    this.flash('AI Mentor configuration saved.');
  }

  async testAi() {
    const res = await this.api.post<any>('/api/integrations/ai/test', {});
    this.flash(res.message || (res.ok ? 'AI Connection OK' : 'AI Connection Failed'));
  }

  async saveGithub() {
    await this.api.post('/api/integrations', {
      provider: 'GITHUB_SYNC',
      enabled: this.ghEnabled,
      config: { owner: this.ghOwner, repo: this.ghRepo, branch: this.ghBranch },
      secret: this.ghToken || undefined,
    });
    this.ghToken = '';
    this.flash('GitHub sync configuration saved.');
  }

  async syncGithub() {
    const res = await this.api.post<any>('/api/integrations/github/sync', {});
    this.flash(res.message || `GitHub synced ${res.filesUpdated ?? 0} file(s).`);
  }

  async loadBackups() {
    this.tab.set('backups');
    const res = await this.api.get<{ records: any[] }>('/api/backups');
    this.backups.set(res.records);
  }

  async createBackup() {
    await this.api.post('/api/backups', { notes: 'Manual dashboard backup' });
    this.flash('SQLite-consistent backup created & verified.');
    await this.loadBackups();
  }

  async verifyBackup(id: string) {
    const res = await this.api.post<any>(`/api/backups/${id}/verify`, {});
    this.flash(res.detail);
  }

  private flash(msg: string) {
    this.notice.set(msg);
    setTimeout(() => this.notice.set(null), 5000);
  }
}
