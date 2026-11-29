import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AttemptOutcome, CodeLanguage } from '@abhyas/shared-types';
import { ApiService } from '../../core/api.service';
import { MonacoEditorComponent } from '../../shared/monaco-editor.component';

@Component({
  selector: 'ab-practice',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, MonacoEditorComponent],
  template: `
    @if (!problem()) {
      <div class="space-y-4">
        <div class="ab-card p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 class="text-lg font-semibold">Practice Workspace</h1>
            <p class="text-xs text-[var(--ab-text-muted)]">Select a problem from your canonical bank or jump directly from Today’s Mission.</p>
          </div>
          <input
            type="search"
            class="ab-input !w-64 text-xs"
            [(ngModel)]="quickSearch"
            (ngModelChange)="searchProblems()"
            placeholder="Find problem..."
          />
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          @for (p of quickList(); track p.id) {
            <a [routerLink]="['/practice', p.id]" class="ab-card p-3 hover:border-[var(--ab-accent)] space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <span class="ab-badge">{{ p.difficulty }}</span>
                <span class="ab-badge font-mono">{{ p.mastery?.level || 'L0' }}</span>
              </div>
              <div class="text-sm font-semibold">{{ p.canonicalTitle }}</div>
              <div class="text-xs text-[var(--ab-text-muted)]">{{ p.primaryPattern?.title || 'Unassigned pattern' }}</div>
            </a>
          }
        </div>
      </div>
    } @else {
      @if (problem(); as p) {
        <div [class]="distractionFree() ? 'fixed inset-0 z-50 bg-[var(--ab-bg-canvas)] p-3 flex flex-col gap-3 overflow-y-auto' : 'space-y-3'">
          <!-- Workspace Header -->
          <div class="ab-card px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2 flex-wrap min-w-0">
              <h1 class="text-sm sm:text-base font-semibold truncate">{{ p.canonicalTitle }}</h1>
              <span class="ab-badge">{{ p.difficulty }}</span>
              <span class="ab-badge font-mono" [class.ab-badge-emerald]="p.mastery.level === 'L3' || p.mastery.level === 'L4' || p.mastery.level === 'L5'">
                {{ p.mastery.level }}
              </span>
              @if (p.primaryPattern) {
                <a [routerLink]="['/knowledge/patterns', p.primaryPattern.slug]" class="ab-badge hover:underline">
                  {{ p.primaryPattern.title }}
                </a>
              }
            </div>

            <div class="flex flex-wrap items-center gap-1.5">
              <span class="font-mono text-xs px-2 py-1 rounded bg-[var(--ab-bg-subtle)]">
                {{ formatClock(elapsedSeconds()) }}
              </span>
              <button type="button" class="ab-btn text-xs" (click)="timerRunning.set(!timerRunning())">
                {{ timerRunning() ? 'Pause' : 'Resume' }}
              </button>
              <button type="button" class="ab-btn text-xs" (click)="toggleBookmark()">
                {{ p.isBookmarked ? '★ Bookmarked' : '☆ Bookmark' }}
              </button>
              @if (p.primaryUrl) {
                <a [href]="p.primaryUrl" target="_blank" rel="noopener noreferrer" class="ab-btn text-xs">Platform ↗</a>
              }
              <button type="button" class="ab-btn text-xs" (click)="distractionFree.set(!distractionFree())">
                {{ distractionFree() ? 'Exit Focus' : 'Fullscreen' }}
              </button>
            </div>
          </div>

          <!-- Mobile Panel Switcher -->
          <div class="flex lg:hidden gap-1.5">
            <button type="button" class="ab-btn flex-1 text-xs" [class.ab-btn-primary]="mobilePanel() === 'problem'" (click)="mobilePanel.set('problem')">Problem</button>
            <button type="button" class="ab-btn flex-1 text-xs" [class.ab-btn-primary]="mobilePanel() === 'editor'" (click)="mobilePanel.set('editor')">Editor</button>
            <button type="button" class="ab-btn flex-1 text-xs" [class.ab-btn-primary]="mobilePanel() === 'record'" (click)="mobilePanel.set('record')">Record & Notes</button>
          </div>

          <!-- Desktop Split Layout -->
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-3 flex-1">
            <!-- Left Panel: Problem Context, Hints, Edge Cases, Attempts -->
            <section
              class="lg:col-span-5 ab-card p-4 space-y-4 overflow-y-auto max-h-[76vh]"
              [class.hidden]="mobilePanel() !== 'problem'"
              [class.lg:block]="true"
            >
              <div class="space-y-1">
                <h2 class="text-xs font-semibold uppercase tracking-wide text-[var(--ab-text-muted)]">Problem Context</h2>
                <p class="text-xs text-[var(--ab-text-secondary)]">
                  {{ p.description || 'Solve this problem cleanly on paper/editor or external platform, then record your honest outcome and complexity.' }}
                </p>
                @if (p.aliases?.length) {
                  <div class="text-[11px] text-[var(--ab-text-muted)]">
                    Aliases: {{ aliasList(p.aliases) }}
                  </div>
                }
              </div>

              @if (p.curriculumItems?.length || p.collectionItems?.length) {
                <div class="space-y-1">
                  <div class="text-xs font-semibold">Curriculum Sync</div>
                  <div class="flex flex-wrap gap-1">
                    @for (ci of p.curriculumItems; track ci.id) {
                      <span class="ab-badge text-[10px]">{{ ci.unit.title }}</span>
                    }
                    @for (col of p.collectionItems; track col.id) {
                      <span class="ab-badge ab-badge-emerald text-[10px]">{{ col.collection.title }}</span>
                    }
                  </div>
                </div>
              }

              <!-- Hints -->
              <div class="space-y-1.5">
                <div class="flex items-center justify-between">
                  <span class="text-xs font-semibold">Progressive Hints (Used: {{ hintsUsed() }})</span>
                  <button type="button" class="ab-btn !py-1 !px-2 text-[11px]" (click)="revealNextHint()">
                    Reveal Hint
                  </button>
                </div>
                @for (hint of revealedHints(); track $index) {
                  <div class="p-2 rounded bg-[var(--ab-amber-bg)] text-xs">{{ hint }}</div>
                }
              </div>

              <!-- Edge Case Checklist -->
              <div class="space-y-1.5">
                <div class="text-xs font-semibold">Edge Case Checklist</div>
                @for (ec of edgeCaseOptions; track ec) {
                  <label class="flex items-center gap-2 text-xs cursor-pointer">
                    <input type="checkbox" [checked]="checkedEdgeCases().has(ec)" (change)="toggleEdgeCase(ec)" />
                    <span>{{ ec }}</span>
                  </label>
                }
              </div>

              <!-- Personal Notes -->
              <div class="space-y-1.5">
                <div class="flex items-center justify-between">
                  <label for="prob-notes" class="text-xs font-semibold">Personal Notes & Invariants</label>
                  <button type="button" class="ab-btn !py-1 !px-2 text-[11px]" (click)="savePersonalNotes()">Save Notes</button>
                </div>
                <textarea id="prob-notes" class="ab-input text-xs" rows="4" [(ngModel)]="personalNotes"></textarea>
              </div>

              <!-- Optional AI Mentor Assist -->
              <div class="pt-2 border-t border-[var(--ab-border)] space-y-2">
                <div class="flex items-center justify-between">
                  <span class="text-xs font-semibold">Optional AI Socratic Mentor</span>
                  <select class="ab-input !w-auto !py-0.5 text-[11px]" [(ngModel)]="aiHintLevel">
                    <option [value]="1">L1: Clarify</option>
                    <option [value]="2">L2: Observation</option>
                    <option [value]="3">L3: Pattern</option>
                    <option [value]="4">L4: Structure</option>
                    <option [value]="5">L5: Pseudocode</option>
                    <option [value]="6">L6: Full Solution</option>
                  </select>
                </div>
                <div class="flex gap-1.5">
                  <input class="ab-input text-xs" [(ngModel)]="aiQuestion" placeholder="Ask Socratic question..." />
                  <button type="button" class="ab-btn text-xs shrink-0" (click)="askAiMentor()">Ask</button>
                </div>
                @if (aiReply(); as reply) {
                  <div class="p-2.5 rounded border border-[var(--ab-border)] bg-[var(--ab-bg-subtle)] text-xs space-y-1">
                    <div class="text-[10px] font-mono text-[var(--ab-amber)]">
                      {{ reply.aiGenerated ? 'AI-Generated · Unverified' : 'Integration Disabled' }}
                    </div>
                    <div class="whitespace-pre-wrap">{{ reply.content || reply.message }}</div>
                  </div>
                }
              </div>

              <!-- Attempt History -->
              @if (p.attempts?.length) {
                <div class="pt-2 border-t border-[var(--ab-border)] space-y-1.5">
                  <div class="text-xs font-semibold">Attempt History</div>
                  <ul class="space-y-1 text-xs">
                    @for (a of p.attempts.slice(0, 6); track a.id) {
                      <li class="flex items-center justify-between py-1 border-b border-[var(--ab-border)]">
                        <span>{{ a.outcome }} ({{ a.verificationSource }})</span>
                        <span class="text-[11px] text-[var(--ab-text-muted)]">{{ a.createdAt | date: 'MMM d, HH:mm' }}</span>
                      </li>
                    }
                  </ul>
                </div>
              }
            </section>

            <!-- Right Panel: Monaco Editor + Recording / Tests -->
            <div class="lg:col-span-7 flex flex-col gap-3">
              <!-- Editor Card -->
              <section
                class="ab-card overflow-hidden flex flex-col"
                [class.hidden]="mobilePanel() !== 'editor'"
                [class.lg:flex]="true"
              >
                <div class="px-3 py-2 border-b border-[var(--ab-border)] bg-[var(--ab-bg-subtle)] flex flex-wrap items-center justify-between gap-2">
                  <div class="flex items-center gap-2">
                    <select class="ab-input !w-auto !py-1 text-xs" [(ngModel)]="language" (ngModelChange)="onLanguageChange($event)">
                      <option value="typescript">TypeScript</option>
                      <option value="javascript">JavaScript</option>
                      <option value="python">Python (Runner optional)</option>
                    </select>
                    <button type="button" class="ab-btn !py-1 text-xs" (click)="saveSolution('Checkpoint')">
                      Save Version
                    </button>
                    <button type="button" class="ab-btn !py-1 text-xs" (click)="runInRunner()">
                      Run Code
                    </button>
                  </div>
                  <div class="flex items-center gap-2 text-[11px] text-[var(--ab-text-muted)]">
                    @if (saveStatus()) {
                      <span>{{ saveStatus() }}</span>
                    }
                    @if (savedVersions().length > 0) {
                      <select class="ab-input !w-auto !py-1 text-[11px]" (change)="loadVersion($any($event.target).value)">
                        <option value="">Load saved version ({{ savedVersions().length }})</option>
                        @for (v of savedVersions(); track v.id) {
                          <option [value]="v.id">{{ v.label || 'Snapshot' }} · {{ v.createdAt | date: 'MMM d HH:mm' }}</option>
                        }
                      </select>
                    }
                  </div>
                </div>

                <div class="h-[340px]">
                  <ab-monaco-editor
                    [value]="code()"
                    [language]="language"
                    (valueChange)="onCodeEdited($event)"
                  ></ab-monaco-editor>
                </div>

                @if (runnerOutput()) {
                  <div class="p-2.5 border-t border-[var(--ab-border)] bg-[var(--ab-bg-subtle)] text-xs font-mono whitespace-pre-wrap">
                    {{ runnerOutput() }}
                  </div>
                }
              </section>

              <!-- Bottom Recording & Test Case Panel -->
              <section
                class="ab-card p-4 space-y-3"
                [class.hidden]="mobilePanel() !== 'record'"
                [class.lg:block]="true"
              >
                <div class="flex gap-1.5 border-b border-[var(--ab-border)] pb-2">
                  <button type="button" class="ab-btn !py-1 text-xs" [class.ab-btn-primary]="bottomTab() === 'record'" (click)="bottomTab.set('record')">Record Attempt</button>
                  <button type="button" class="ab-btn !py-1 text-xs" [class.ab-btn-primary]="bottomTab() === 'scratch'" (click)="bottomTab.set('scratch')">Pseudocode & Scratchpad</button>
                  <button type="button" class="ab-btn !py-1 text-xs" [class.ab-btn-primary]="bottomTab() === 'tests'" (click)="bottomTab.set('tests')">Custom Test Cases ({{ p.testCases?.length || 0 }})</button>
                </div>

                @if (bottomTab() === 'record') {
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div>
                      <label for="attempt-outcome" class="block font-medium mb-1">Attempt Outcome</label>
                      <select id="attempt-outcome" class="ab-input" [(ngModel)]="attemptOutcome">
                        <option value="SOLVED_INDEPENDENTLY">Solved Independently (No Hints)</option>
                        <option value="SOLVED_OPTIMALLY">Solved Optimally</option>
                        <option value="SOLVED_WITH_HINTS">Solved Using Hints</option>
                        <option value="UNDERSTOOD_SOLUTION">Understood After Reading Solution</option>
                        <option value="UNABLE_TO_SOLVE">Attempted But Unable to Solve</option>
                        <option value="NEEDS_REVISION">Needs Further Revision</option>
                      </select>
                    </div>
                    <div>
                      <label for="verif-source" class="block font-medium mb-1">Verification Source</label>
                      <select id="verif-source" class="ab-input" [(ngModel)]="verificationSource">
                        <option value="USER_REPORTED">User-Reported</option>
                        <option value="EXTERNAL_PLATFORM">External Platform (e.g. LeetCode AC)</option>
                        <option value="LOCAL_RUNNER">Local Isolated Runner</option>
                        <option value="ASSESSMENT">Assessment Result</option>
                      </select>
                    </div>
                    <div>
                      <label class="block font-medium mb-1">Time Complexity</label>
                      <input class="ab-input font-mono" [(ngModel)]="timeComplexity" placeholder="O(N log N)" />
                    </div>
                    <div>
                      <label class="block font-medium mb-1">Space Complexity</label>
                      <input class="ab-input font-mono" [(ngModel)]="spaceComplexity" placeholder="O(N)" />
                    </div>
                  </div>
                  <div class="text-xs space-y-2">
                    <textarea class="ab-input" rows="2" [(ngModel)]="approachExplanation" placeholder="Explain your core invariant & approach (required for L5 mastery)..."></textarea>
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <span class="text-[11px] text-[var(--ab-text-muted)]">
                        Self-reported completion is tracked separately from externally verified correctness.
                      </span>
                      <button type="button" class="ab-btn ab-btn-primary text-xs" (click)="submitAttempt()">
                        Record Attempt & Sync Mastery
                      </button>
                    </div>
                    @if (attemptNotice()) {
                      <div class="p-2 rounded ab-badge-emerald text-xs">{{ attemptNotice() }}</div>
                    }
                  </div>
                } @else if (bottomTab() === 'scratch') {
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label class="block font-medium mb-1">Pseudocode</label>
                      <textarea class="ab-input font-mono" rows="5" [(ngModel)]="pseudocode" placeholder="Write algorithm steps before coding..."></textarea>
                    </div>
                    <div>
                      <label class="block font-medium mb-1">Dry-Run Scratchpad</label>
                      <textarea class="ab-input font-mono" rows="5" [(ngModel)]="scratchpad" placeholder="Trace example inputs and invariants..."></textarea>
                    </div>
                  </div>
                  <button type="button" class="ab-btn text-xs" (click)="saveSolution()">Save Scratchpad</button>
                } @else {
                  <div class="space-y-2 text-xs">
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input class="ab-input" [(ngModel)]="newTcName" placeholder="Case name" />
                      <input class="ab-input font-mono" [(ngModel)]="newTcInput" placeholder="Input" />
                      <input class="ab-input font-mono" [(ngModel)]="newTcExpected" placeholder="Expected output" />
                    </div>
                    <button type="button" class="ab-btn text-xs" (click)="addTestCase()">Add Test Case</button>
                    @for (tc of p.testCases; track tc.id) {
                      <div class="p-2 rounded border border-[var(--ab-border)] font-mono text-[11px]">
                        <strong>{{ tc.name }}:</strong> in={{ tc.input }} → exp={{ tc.expectedOutput }}
                      </div>
                    }
                  </div>
                }
              </section>
            </div>
          </div>
        </div>
      }
    }
  `,
})
export class PracticeComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly problem = signal<any | null>(null);
  readonly quickList = signal<any[]>([]);
  quickSearch = '';

  readonly distractionFree = signal(false);
  readonly mobilePanel = signal<'problem' | 'editor' | 'record'>('editor');
  readonly bottomTab = signal<'record' | 'scratch' | 'tests'>('record');

  language: CodeLanguage = 'typescript';
  readonly code = signal<string>('');
  pseudocode = '';
  scratchpad = '';
  timeComplexity = '';
  spaceComplexity = '';
  approachExplanation = '';
  personalNotes = '';

  attemptOutcome: AttemptOutcome = 'SOLVED_INDEPENDENTLY';
  verificationSource = 'USER_REPORTED';
  readonly attemptNotice = signal<string | null>(null);
  readonly saveStatus = signal<string | null>(null);
  readonly runnerOutput = signal<string | null>(null);
  readonly savedVersions = signal<any[]>([]);

  readonly hintsUsed = signal(0);
  readonly revealedHints = signal<string[]>([]);
  readonly checkedEdgeCases = signal<Set<string>>(new Set());
  readonly edgeCaseOptions = [
    'Empty or zero-length input',
    'Single element / trivial base case',
    'Duplicates / all equal elements',
    'Negative numbers or integer overflow',
    'Disconnected graph / cycles / skewed tree',
  ];

  readonly elapsedSeconds = signal(0);
  readonly timerRunning = signal(true);
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private autosaveTimer: ReturnType<typeof setTimeout> | null = null;

  aiHintLevel = 1;
  aiQuestion = '';
  readonly aiReply = signal<any | null>(null);

  newTcName = '';
  newTcInput = '';
  newTcExpected = '';

  async ngOnInit() {
    this.route.paramMap.subscribe(async (params) => {
      const id = params.get('problemId');
      if (id) {
        await this.loadProblem(id);
      } else {
        this.problem.set(null);
        await this.searchProblems();
      }
    });

    this.intervalId = setInterval(() => {
      if (this.timerRunning() && this.problem()) {
        this.elapsedSeconds.update((v) => v + 1);
      }
    }, 1000);
  }

  ngOnDestroy() {
    if (this.intervalId) clearInterval(this.intervalId);
    if (this.autosaveTimer) clearTimeout(this.autosaveTimer);
  }

  async searchProblems() {
    const res = await this.api.get<{ items: any[] }>(
      `/api/problems?pageSize=24&q=${encodeURIComponent(this.quickSearch)}`,
    );
    this.quickList.set(res.items);
  }

  async loadProblem(idOrSlug: string) {
    const p = await this.api.get<any>(`/api/problems/${idOrSlug}`);
    this.problem.set(p);
    this.personalNotes = p.personalNotes || '';
    this.timeComplexity = p.estimatedTimeComplexity || '';
    this.spaceComplexity = p.estimatedSpaceComplexity || '';
    this.elapsedSeconds.set(0);
    this.hintsUsed.set(0);
    this.revealedHints.set([]);
    this.attemptNotice.set(null);
    this.loadSolutionForLanguage(this.language);
  }

  onLanguageChange(lang: CodeLanguage) {
    this.language = lang;
    this.loadSolutionForLanguage(lang);
  }

  private loadSolutionForLanguage(lang: CodeLanguage) {
    const p = this.problem();
    if (!p) return;
    const sol = (p.solutions || []).find((s: any) => s.language === lang);
    if (sol) {
      this.code.set(sol.code);
      this.pseudocode = sol.pseudocode || '';
      this.scratchpad = sol.scratchpad || '';
      this.approachExplanation = sol.explanation || '';
      this.savedVersions.set(sol.versions || []);
    } else {
      const starter =
        lang === 'python'
          ? `def solve():\n    # ${p.canonicalTitle}\n    pass\n`
          : `export function solve(): void {\n  // ${p.canonicalTitle}\n}\n`;
      this.code.set(starter);
      this.savedVersions.set([]);
    }
  }

  onCodeEdited(next: string) {
    this.code.set(next);
    if (this.autosaveTimer) clearTimeout(this.autosaveTimer);
    this.autosaveTimer = setTimeout(() => {
      void this.saveSolution();
    }, 1500);
  }

  async saveSolution(versionLabel?: string) {
    const p = this.problem();
    if (!p) return;
    this.saveStatus.set('Saving...');
    const res = await this.api.put<any>(
      `/api/practice/${p.id}/solution`,
      {
        language: this.language,
        code: this.code(),
        pseudocode: this.pseudocode,
        scratchpad: this.scratchpad,
        timeComplexity: this.timeComplexity,
        spaceComplexity: this.spaceComplexity,
        explanation: this.approachExplanation,
        ...(versionLabel ? { createVersionLabel: versionLabel } : {}),
      },
      true,
    );
    if (res?.versions) this.savedVersions.set(res.versions);
    this.saveStatus.set('Saved');
    setTimeout(() => this.saveStatus.set(null), 2000);
  }

  loadVersion(versionId: string) {
    const found = this.savedVersions().find((v) => v.id === versionId);
    if (found) this.code.set(found.code);
  }

  async submitAttempt() {
    const p = this.problem();
    if (!p) return;
    await this.saveSolution('Attempt snapshot');
    const res = await this.api.post<any>(
      `/api/practice/${p.id}/attempts`,
      {
        outcome: this.attemptOutcome,
        verificationSource: this.verificationSource,
        language: this.language,
        durationSeconds: this.elapsedSeconds(),
        hintsUsed: this.hintsUsed(),
        timeComplexity: this.timeComplexity,
        spaceComplexity: this.spaceComplexity,
        edgeCasesChecked: Array.from(this.checkedEdgeCases()),
        approachSummary: this.approachExplanation,
        codeSnapshot: this.code(),
        clientEventId: `web-${p.id}-${Date.now()}`,
      },
      true,
    );
    if (!res?.queuedOffline) {
      await this.loadProblem(p.id);
    }
    this.attemptNotice.set(
      res?.queuedOffline
        ? 'Recorded offline — will sync automatically when reconnected.'
        : `Recorded! Mastery updated to ${res.mastery?.level}.`,
    );
  }

  async toggleBookmark() {
    const p = this.problem();
    if (!p) return;
    await this.api.patch(`/api/problems/${p.id}`, { isBookmarked: !p.isBookmarked });
    await this.loadProblem(p.id);
  }

  async savePersonalNotes() {
    const p = this.problem();
    if (!p) return;
    await this.api.patch(`/api/problems/${p.id}`, { personalNotes: this.personalNotes }, true);
    this.saveStatus.set('Notes saved');
    setTimeout(() => this.saveStatus.set(null), 2000);
  }

  revealNextHint() {
    const p = this.problem();
    if (!p) return;
    const allHints: string[] = JSON.parse(p.hintsJson || '[]');
    const idx = this.revealedHints().length;
    if (idx < allHints.length) {
      this.revealedHints.update((h) => [...h, allHints[idx]]);
      this.hintsUsed.update((n) => n + 1);
    }
  }

  toggleEdgeCase(ec: string) {
    this.checkedEdgeCases.update((s) => {
      const next = new Set(s);
      if (next.has(ec)) next.delete(ec);
      else next.add(ec);
      return next;
    });
  }

  async addTestCase() {
    const p = this.problem();
    if (!p || !this.newTcName.trim()) return;
    await this.api.post(`/api/problems/${p.id}/test-cases`, {
      name: this.newTcName,
      input: this.newTcInput,
      expectedOutput: this.newTcExpected,
    });
    this.newTcName = '';
    this.newTcInput = '';
    this.newTcExpected = '';
    await this.loadProblem(p.id);
  }

  async runInRunner() {
    const p = this.problem();
    if (!p) return;
    const res = await this.api.post<any>(`/api/practice/${p.id}/run`, {
      language: this.language,
      code: this.code(),
    });
    this.runnerOutput.set(res.message || res.stdout || res.stderr || JSON.stringify(res));
  }

  async askAiMentor() {
    const p = this.problem();
    if (!p) return;
    const res = await this.api.post<any>('/api/integrations/ai/assist', {
      mode: 'PROGRESSIVE_HINTS',
      hintLevel: this.aiHintLevel,
      problemTitle: p.canonicalTitle,
      userCode: this.code(),
      question: this.aiQuestion,
    });
    this.aiReply.set(res);
    if (res.ok) this.hintsUsed.update((n) => n + 1);
  }

  aliasList(aliases: Array<{ alias: string }>): string {
    return aliases.map((a) => a.alias).join(', ');
  }

  formatClock(secs: number): string {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
}
