import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';

@Component({
  selector: 'ab-interview',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-lg font-semibold">Interview Preparation & Diagnostic Lab</h1>
          <p class="text-xs text-[var(--ab-text-muted)]">
            Measure unseen problem-solving speed under blind & timed conditions. Scores track evidence, not hiring predictions.
          </p>
        </div>
        @if (recommendedStart()) {
          <span class="ab-badge ab-badge-emerald">Recommended Start: {{ recommendedStart() }}</span>
        }
      </div>

      @if (activeSession(); as sess) {
        <!-- Active Timed Session -->
        <div class="ab-card p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ab-border)] pb-3">
            <div>
              <h2 class="text-sm font-semibold">{{ sess.assessment.title }}</h2>
              <p class="text-xs text-[var(--ab-text-muted)]">
                Mode: {{ sess.assessment.mode }} · {{ sess.assessment.isBlind ? 'Blind (Pattern labels hidden)' : 'Guided' }}
              </p>
            </div>
            <div class="text-sm font-mono font-semibold px-3 py-1 rounded bg-[var(--ab-bg-subtle)]">
              Remaining: {{ formatTimer(remainingSeconds()) }}
            </div>
          </div>

          @if (sess.questions?.length) {
            <!-- Diagnostic Quiz -->
            <div class="space-y-4">
              @for (q of sess.questions; track q.id; let qi = $index) {
                <div class="p-3 rounded border border-[var(--ab-border)] space-y-2 text-xs">
                  <div class="font-semibold">{{ qi + 1 }}. [{{ q.topic }}] {{ q.prompt }}</div>
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    @for (opt of q.options; track opt; let oi = $index) {
                      <label class="flex items-center gap-2 p-2 rounded border border-[var(--ab-border)] cursor-pointer hover:bg-[var(--ab-bg-subtle)]">
                        <input type="radio" [name]="'q-' + q.id" [value]="oi" [(ngModel)]="diagSelections[q.id]" />
                        <span>{{ opt }}</span>
                      </label>
                    }
                  </div>
                </div>
              }
              <button type="button" class="ab-btn ab-btn-primary text-xs" (click)="submitDiagnostic()">
                Submit Diagnostic Assessment
              </button>
            </div>
          } @else {
            <!-- Blind / Mock Coding Session -->
            <div class="space-y-3">
              @for (prob of sess.problems; track prob.id) {
                <div class="p-3 rounded border border-[var(--ab-border)] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div class="text-sm font-semibold">{{ prob.canonicalTitle }}</div>
                    <div class="text-[11px] text-[var(--ab-text-muted)]">
                      {{ sess.assessment.isBlind ? 'Pattern & difficulty hidden during blind interview' : (prob.difficulty + ' · ' + (prob.patternLabel || 'General')) }}
                    </div>
                  </div>
                  <a [routerLink]="['/practice', prob.id]" class="ab-btn ab-btn-primary text-xs" target="_blank">
                    Open in Practice Workspace ↗
                  </a>
                </div>
              }

              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-2">
                <div>
                  <label class="block font-medium mb-1">Problems Solved Independently</label>
                  <input type="number" min="0" [max]="sess.problems.length || 5" class="ab-input" [(ngModel)]="indCompleted" />
                </div>
                <div>
                  <label class="block font-medium mb-1">Hints Used</label>
                  <input type="number" min="0" class="ab-input" [(ngModel)]="hintsUsed" />
                </div>
                <div>
                  <label class="block font-medium mb-1">Approach Quality (1–5)</label>
                  <input type="number" min="1" max="5" class="ab-input" [(ngModel)]="approachQuality" />
                </div>
                <div>
                  <label class="block font-medium mb-1">Complexity Understanding (1–5)</label>
                  <input type="number" min="1" max="5" class="ab-input" [(ngModel)]="complexityQuality" />
                </div>
                <div>
                  <label class="block font-medium mb-1">Edge Case Coverage (1–5)</label>
                  <input type="number" min="1" max="5" class="ab-input" [(ngModel)]="edgeQuality" />
                </div>
                <div>
                  <label class="block font-medium mb-1">Explanation Quality (1–5)</label>
                  <input type="number" min="1" max="5" class="ab-input" [(ngModel)]="explanationQuality" />
                </div>
              </div>

              <button type="button" class="ab-btn ab-btn-primary text-xs" (click)="submitMock()">
                Complete & Score Interview Session
              </button>
            </div>
          }
        </div>
      } @else {
        @if (lastFeedback(); as fb) {
          <div class="ab-card p-4 border-[var(--ab-emerald)] space-y-1 text-xs">
            <div class="font-semibold text-[var(--ab-emerald)]">Session Completed — Score: {{ fb.session.score }}%</div>
            <div>{{ fb.feedback.summary }}</div>
            @if (fb.feedback.weakTopics?.length) {
              <div>Weak Topics Identified: {{ fb.feedback.weakTopics.join(', ') }}</div>
            }
          </div>
        }

        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          <div class="ab-card p-4 space-y-2">
            <h2 class="text-sm font-semibold">Diagnostic Assessment</h2>
            <p class="text-xs text-[var(--ab-text-secondary)]">
              9-topic baseline check (Arrays, Search, Recursion, Linked Lists, Trees, Graphs, DP, Big-O, Patterns).
            </p>
            <div class="flex gap-2">
              <button type="button" class="ab-btn ab-btn-primary text-xs" (click)="startMode('DIAGNOSTIC', 25, false)">
                Start Diagnostic
              </button>
              @if (!diagnosticDone()) {
                <button type="button" class="ab-btn text-xs" (click)="skipDiagnostic()">Skip</button>
              }
            </div>
          </div>

          <div class="ab-card p-4 space-y-2">
            <h2 class="text-sm font-semibold">Blind Practice</h2>
            <p class="text-xs text-[var(--ab-text-secondary)]">
              Hides pattern and difficulty tags during solving so you build authentic pattern recognition.
            </p>
            <button type="button" class="ab-btn ab-btn-primary text-xs" (click)="startMode('BLIND_PRACTICE', 45, true)">
              Start Blind Session (45m)
            </button>
          </div>

          <div class="ab-card p-4 space-y-2">
            <h2 class="text-sm font-semibold">Timed Mock Interview</h2>
            <p class="text-xs text-[var(--ab-text-secondary)]">
              Multi-problem senior interview simulation with configurable timer and rubric scoring.
            </p>
            <div class="flex items-center gap-2">
              <select class="ab-input !w-auto text-xs" [(ngModel)]="mockMinutes">
                <option [value]="30">30 min</option>
                <option [value]="45">45 min</option>
                <option [value]="60">60 min</option>
                <option [value]="90">90 min</option>
              </select>
              <button type="button" class="ab-btn ab-btn-primary text-xs" (click)="startMode('MOCK_INTERVIEW', mockMinutes, true)">
                Launch Mock
              </button>
            </div>
          </div>

          <div class="ab-card p-4 space-y-2">
            <h2 class="text-sm font-semibold">Google Must-Solve Timed</h2>
            <p class="text-xs text-[var(--ab-text-secondary)]">
              Timed blind practice drawn from your curated Google Must-Solve 20 collection.
            </p>
            <button type="button" class="ab-btn text-xs" (click)="startMode('CURATED_COLLECTION', 60, true)">
              Start Collection Drill
            </button>
          </div>

          <div class="ab-card p-4 space-y-2">
            <h2 class="text-sm font-semibold">Timed Single Problem</h2>
            <p class="text-xs text-[var(--ab-text-secondary)]">Focused 30-minute sprint on one unseen problem.</p>
            <button type="button" class="ab-btn text-xs" (click)="startMode('TIMED_SINGLE', 30, true)">
              Start 30m Sprint
            </button>
          </div>

          <div class="ab-card p-4 space-y-2">
            <h2 class="text-sm font-semibold">Weekly / Weak-Topic Assessment</h2>
            <p class="text-xs text-[var(--ab-text-secondary)]">Verify retention across recent patterns and weak topics.</p>
            <button type="button" class="ab-btn text-xs" (click)="startMode('WEEKLY_ASSESSMENT', 45, false)">
              Start Assessment
            </button>
          </div>
        </div>

        <!-- Assessment History -->
        <div class="ab-card p-4 space-y-2">
          <h2 class="text-sm font-semibold">Assessment History</h2>
          @if (history().length > 0) {
            <div class="ab-table-wrapper">
              <table class="ab-table">
                <thead>
                  <tr>
                    <th>Assessment</th>
                    <th>Mode</th>
                    <th>Score</th>
                    <th>Independent</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  @for (h of history(); track h.id) {
                    <tr>
                      <td class="text-xs font-medium">{{ h.assessment.title }}</td>
                      <td><span class="ab-badge">{{ h.assessment.mode }}</span></td>
                      <td class="font-mono text-xs">{{ h.score }}%</td>
                      <td class="text-xs">{{ h.independentCompleted }} / {{ h.totalItems }}</td>
                      <td class="text-xs text-[var(--ab-text-muted)]">{{ h.startedAt | date: 'MMM d, y HH:mm' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <p class="text-xs text-[var(--ab-text-muted)]">No completed assessments yet.</p>
          }
        </div>
      }
    </div>
  `,
})
export class InterviewComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);

  readonly history = signal<any[]>([]);
  readonly diagnosticDone = signal(false);
  readonly recommendedStart = signal<string | null>(null);
  readonly activeSession = signal<any | null>(null);
  readonly lastFeedback = signal<any | null>(null);
  readonly remainingSeconds = signal(0);

  mockMinutes = 45;
  diagSelections: Record<string, number> = {};
  indCompleted = 1;
  hintsUsed = 0;
  approachQuality = 4;
  complexityQuality = 4;
  edgeQuality = 4;
  explanationQuality = 4;

  private timer: ReturnType<typeof setInterval> | null = null;
  private startTs = 0;

  async ngOnInit() {
    await this.load();
  }

  ngOnDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async load() {
    const res = await this.api.get<any>('/api/interview');
    this.history.set(res.history);
    this.diagnosticDone.set(res.diagnosticCompleted);
    this.recommendedStart.set(res.diagnosticRecommendedStart);
  }

  async startMode(mode: string, timeLimitMins: number, isBlind: boolean) {
    this.lastFeedback.set(null);
    const res = await this.api.post<any>('/api/interview/start', { mode, timeLimitMins, isBlind });
    this.activeSession.set(res);
    this.diagSelections = {};
    this.remainingSeconds.set(timeLimitMins * 60);
    this.startTs = Date.now();
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => {
      this.remainingSeconds.update((v) => Math.max(0, v - 1));
    }, 1000);
  }

  async skipDiagnostic() {
    await this.api.post('/api/interview/skip-diagnostic', {});
    await this.load();
  }

  async submitDiagnostic() {
    const sess = this.activeSession();
    if (!sess) return;
    const answers = sess.questions.map((q: any) => ({
      topic: q.topic,
      prompt: q.prompt,
      correct: this.diagSelections[q.id] === q.correctIndex,
      confidence: 3,
      timeSeconds: 30,
    }));
    const correctCount = answers.filter((a: any) => a.correct).length;
    const durationSeconds = Math.round((Date.now() - this.startTs) / 1000);
    const res = await this.api.post<any>(`/api/interview/sessions/${sess.session.id}/submit`, {
      durationSeconds,
      independentCompleted: correctCount,
      totalItems: answers.length,
      hintsUsed: 0,
      answers,
    });
    this.stopTimer();
    this.activeSession.set(null);
    this.lastFeedback.set(res);
    await this.load();
  }

  async submitMock() {
    const sess = this.activeSession();
    if (!sess) return;
    const durationSeconds = Math.round((Date.now() - this.startTs) / 1000);
    const res = await this.api.post<any>(`/api/interview/sessions/${sess.session.id}/submit`, {
      durationSeconds,
      independentCompleted: this.indCompleted,
      totalItems: sess.problems.length || 2,
      hintsUsed: this.hintsUsed,
      approachQuality: this.approachQuality,
      complexityUnderstanding: this.complexityQuality,
      edgeCaseCoverage: this.edgeQuality,
      explanationQuality: this.explanationQuality,
    });
    this.stopTimer();
    this.activeSession.set(null);
    this.lastFeedback.set(res);
    await this.load();
  }

  private stopTimer() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  formatTimer(s: number): string {
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
}
