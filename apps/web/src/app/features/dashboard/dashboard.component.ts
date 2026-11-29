import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HeatmapCalendar, PlannerMode } from '@abhyas/shared-types';
import { ApiService } from '../../core/api.service';
import { FocusTimerService } from '../../core/focus-timer.service';
import { HeatmapComponent } from '../../shared/heatmap.component';

interface DailyPlanTask {
  id: string;
  taskType: string;
  targetId: string;
  title: string;
  reason: string;
  estimatedMinutes: number;
  status: string;
}

interface DashboardPayload {
  todayKey: string;
  timezone: string;
  preferences?: {
    dailyStudyMinutes: number;
    selectedPlannerMode: PlannerMode;
    diagnosticCompleted: boolean;
    diagnosticRecommendedStart?: string | null;
  } | null;
  metrics: {
    uniqueProblemsAttempted: number;
    uniqueProblemsSolved: number;
    independentlySolvedProblems: number;
    masteredProblems: number;
    currentStreak: number;
    longestStreak: number;
    totalStudyMinutes: number;
    weeklyStudyMinutes: number;
    weeklyGoalMinutes: number;
    conceptsMastered: number;
    totalConcepts: number;
    patternsMastered: number;
    totalPatterns: number;
    pendingRevisionsCount: number;
    independentSolvingRate: { percentage: number | null; label: string };
    interviewReadiness: { score: number | null; status: string; explanation: string };
    latestAssessmentScore: number | null;
  };
  heatmap: HeatmapCalendar;
  todayPlan: {
    id: string;
    mode: PlannerMode;
    availableMinutes: number;
    summary: string;
    tasks: DailyPlanTask[];
  } | null;
  upcomingRevisions: Array<{ id: string; dueDate: string; problem: { id: string; canonicalTitle: string; difficulty: string } }>;
  weakestConcepts: Array<{ id: string; slug: string; title: string; level: string; score: number }>;
  weakestPatterns: Array<{ id: string; slug: string; title: string; level: string; score: number }>;
  recentAttempts: Array<{ id: string; outcome: string; createdAt: string; problem: { id: string; canonicalTitle: string; difficulty: string } }>;
}

@Component({
  selector: 'ab-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, HeatmapComponent],
  template: `
    <div class="space-y-5">
      <!-- Top Header & Diagnostic Callout -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-lg font-semibold tracking-tight">Engineering Mastery Dashboard</h1>
          <p class="text-xs text-[var(--ab-text-muted)]">
            Today ({{ data()?.todayKey || '—' }}) · Focus on unseen independent problem solving.
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          @if (data()?.preferences && !data()?.preferences?.diagnosticCompleted) {
            <a routerLink="/interview" class="ab-btn ab-btn-primary text-xs">
              Run First-Time Diagnostic
            </a>
          }
          <a routerLink="/practice" class="ab-btn text-xs">Open Practice Workspace</a>
        </div>
      </div>

      @if (loading()) {
        <div class="ab-card p-8 text-center text-xs text-[var(--ab-text-muted)]">Loading workspace metrics...</div>
      } @else if (data(); as d) {
        <!-- Primary KPI Grid -->
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div class="ab-card p-3">
            <div class="text-[11px] text-[var(--ab-text-muted)]">Independent Rate</div>
            <div class="text-xl font-semibold mt-0.5">
              {{ d.metrics.independentSolvingRate.percentage !== null ? d.metrics.independentSolvingRate.percentage + '%' : '—' }}
            </div>
            <div class="text-[10px] text-[var(--ab-text-muted)] truncate" [title]="d.metrics.independentSolvingRate.label">
              {{ d.metrics.independentSolvingRate.label }}
            </div>
          </div>

          <div class="ab-card p-3">
            <div class="text-[11px] text-[var(--ab-text-muted)]">Solved / Attempted</div>
            <div class="text-xl font-semibold mt-0.5">
              {{ d.metrics.uniqueProblemsSolved }} <span class="text-xs font-normal text-[var(--ab-text-muted)]">/ {{ d.metrics.uniqueProblemsAttempted }}</span>
            </div>
            <div class="text-[10px] text-[var(--ab-emerald)]">{{ d.metrics.independentlySolvedProblems }} independent · {{ d.metrics.masteredProblems }} L5</div>
          </div>

          <div class="ab-card p-3">
            <div class="text-[11px] text-[var(--ab-text-muted)]">Study Streak</div>
            <div class="text-xl font-semibold mt-0.5">{{ d.metrics.currentStreak }}d</div>
            <div class="text-[10px] text-[var(--ab-text-muted)]">Longest: {{ d.metrics.longestStreak }}d</div>
          </div>

          <div class="ab-card p-3">
            <div class="text-[11px] text-[var(--ab-text-muted)]">Weekly Study</div>
            <div class="text-xl font-semibold mt-0.5">{{ d.metrics.weeklyStudyMinutes }}m</div>
            <div class="text-[10px] text-[var(--ab-text-muted)]">Target {{ d.metrics.weeklyGoalMinutes }}m · Total {{ d.metrics.totalStudyMinutes }}m</div>
          </div>

          <div class="ab-card p-3">
            <div class="text-[11px] text-[var(--ab-text-muted)]">Concepts / Patterns</div>
            <div class="text-xl font-semibold mt-0.5">
              {{ d.metrics.conceptsMastered }}<span class="text-xs font-normal text-[var(--ab-text-muted)]">/{{ d.metrics.totalConcepts }}</span>
              · {{ d.metrics.patternsMastered }}<span class="text-xs font-normal text-[var(--ab-text-muted)]">/{{ d.metrics.totalPatterns }}</span>
            </div>
            <div class="text-[10px] text-[var(--ab-text-muted)]">Retained L4/L5</div>
          </div>

          <div class="ab-card p-3">
            <div class="text-[11px] text-[var(--ab-text-muted)]">Pending Revisions</div>
            <div class="text-xl font-semibold mt-0.5" [class.text-[var(--ab-amber)]]="d.metrics.pendingRevisionsCount > 0">
              {{ d.metrics.pendingRevisionsCount }}
            </div>
            <div class="text-[10px] text-[var(--ab-text-muted)]">
              Readiness: {{ d.metrics.interviewReadiness.score !== null ? d.metrics.interviewReadiness.score + '/100' : 'Not Enough Data' }}
            </div>
          </div>
        </div>

        <!-- GitHub-Style Activity Heatmap -->
        <ab-heatmap [initialCalendar]="d.heatmap"></ab-heatmap>

        <!-- Today's Mission + Side Context -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <!-- Today's Mission -->
          <section class="lg:col-span-7 ab-card p-4 space-y-3" aria-label="Today's Mission">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 class="text-sm font-semibold">Today’s Mission</h2>
                <p class="text-xs text-[var(--ab-text-muted)]">{{ d.todayPlan?.summary || 'Adaptive daily plan ready.' }}</p>
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <select class="ab-input !w-auto text-xs" [(ngModel)]="plannerMode" aria-label="Planner mode">
                  <option value="GUIDED">Guided</option>
                  <option value="CURRICULUM">Curriculum (Day 1–89)</option>
                  <option value="PATTERN_MASTERY">Pattern Mastery</option>
                  <option value="INTERVIEW">Interview</option>
                  <option value="REVISION">Revision</option>
                  <option value="RECOVERY">Recovery</option>
                  <option value="CUSTOM">Custom</option>
                </select>
                <input
                  type="number"
                  min="15"
                  max="240"
                  step="15"
                  class="ab-input !w-20 text-xs"
                  [(ngModel)]="studyMinutes"
                  aria-label="Available study minutes"
                />
                <button type="button" class="ab-btn text-xs" (click)="regeneratePlan()">Replan</button>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2 pb-2 border-b border-[var(--ab-border)]">
              @if (!timer.running()) {
                <button
                  type="button"
                  class="ab-btn ab-btn-primary text-xs"
                  (click)="timer.start('Today Mission', d.todayPlan?.id, studyMinutes)"
                >
                  {{ timer.sessionId() ? 'Resume Session' : 'Start Session' }} ({{ timer.formatted() }})
                </button>
              } @else {
                <button type="button" class="ab-btn text-xs" (click)="timer.pause()">Pause ({{ timer.formatted() }})</button>
                <button type="button" class="ab-btn ab-btn-primary text-xs" (click)="completeSession()">Complete Session</button>
              }
            </div>

            @if (d.todayPlan?.tasks?.length) {
              <ul class="space-y-2">
                @for (task of d.todayPlan!.tasks; track task.id) {
                  <li class="p-3 rounded border border-[var(--ab-border)] bg-[var(--ab-bg-canvas)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div class="min-w-0">
                      <div class="flex items-center gap-2 flex-wrap">
                        <span class="ab-badge font-mono">{{ task.taskType }}</span>
                        <span class="text-xs font-medium" [class.line-through]="task.status === 'COMPLETED'">
                          {{ task.title }}
                        </span>
                        <span class="text-[11px] text-[var(--ab-text-muted)]">~{{ task.estimatedMinutes }}m</span>
                        @if (task.status === 'COMPLETED') {
                          <span class="ab-badge ab-badge-emerald">Done</span>
                        } @else if (task.status === 'SKIPPED') {
                          <span class="ab-badge">Skipped</span>
                        }
                      </div>
                      <p class="text-[11px] text-[var(--ab-text-muted)] mt-1">{{ task.reason }}</p>
                    </div>

                    <div class="flex items-center gap-1.5 shrink-0">
                      @if (task.taskType === 'PROBLEM' || task.taskType === 'REVISION') {
                        <a [routerLink]="['/practice', task.targetId]" class="ab-btn ab-btn-primary text-xs">Solve</a>
                        <button type="button" class="ab-btn text-xs" (click)="taskAction(task.id, 'REPLACE')">Replace</button>
                      } @else if (task.taskType === 'CONCEPT') {
                        <a [routerLink]="['/knowledge/concepts', task.targetId]" class="ab-btn text-xs">Read</a>
                      }
                      @if (task.status === 'PENDING') {
                        <button type="button" class="ab-btn text-xs" (click)="taskAction(task.id, 'COMPLETE')">Complete</button>
                        <button type="button" class="ab-btn text-xs" (click)="taskAction(task.id, 'SKIP')">Skip</button>
                      }
                    </div>
                  </li>
                }
              </ul>
            } @else {
              <div class="p-4 text-xs text-[var(--ab-text-muted)]">
                No tasks generated yet. Click Replan to build today’s mission.
              </div>
            }
          </section>

          <!-- Side Panels: Weaknesses, Upcoming Revisions, Recent Activity -->
          <div class="lg:col-span-5 space-y-4">
            <section class="ab-card p-4 space-y-2">
              <div class="flex items-center justify-between">
                <h2 class="text-sm font-semibold">Interview Readiness & Diagnostic</h2>
                <a routerLink="/interview" class="text-xs text-[var(--ab-accent)] hover:underline">Interview Lab →</a>
              </div>
              <p class="text-xs text-[var(--ab-text-secondary)]">{{ d.metrics.interviewReadiness.explanation }}</p>
              @if (d.preferences?.diagnosticRecommendedStart) {
                <div class="text-[11px] text-[var(--ab-text-muted)]">
                  Recommended Start: <strong>{{ d.preferences?.diagnosticRecommendedStart }}</strong>
                </div>
              }
            </section>

            <section class="ab-card p-4 space-y-2">
              <div class="flex items-center justify-between">
                <h2 class="text-sm font-semibold">Upcoming Revisions</h2>
                <a routerLink="/revision" class="text-xs text-[var(--ab-accent)] hover:underline">Queue →</a>
              </div>
              @if (d.upcomingRevisions.length > 0) {
                <ul class="divide-y divide-[var(--ab-border)] text-xs">
                  @for (rev of d.upcomingRevisions; track rev.id) {
                    <li class="py-1.5 flex items-center justify-between gap-2">
                      <a [routerLink]="['/practice', rev.problem.id]" class="hover:underline truncate">
                        {{ rev.problem.canonicalTitle }}
                      </a>
                      <span class="text-[11px] text-[var(--ab-text-muted)] shrink-0">
                        {{ rev.dueDate | date: 'MMM d' }}
                      </span>
                    </li>
                  }
                </ul>
              } @else {
                <p class="text-xs text-[var(--ab-text-muted)]">
                  No revisions scheduled yet. Solve or review a problem to trigger spaced repetition (1, 3, 7, 14, 30, 60, 90d).
                </p>
              }
            </section>

            <section class="ab-card p-4 space-y-2">
              <div class="flex items-center justify-between">
                <h2 class="text-sm font-semibold">Focus Areas (Weakest Modules)</h2>
                <a routerLink="/knowledge" class="text-xs text-[var(--ab-accent)] hover:underline">Library →</a>
              </div>
              <div class="space-y-1.5">
                @for (c of d.weakestConcepts.slice(0, 4); track c.id) {
                  <a
                    [routerLink]="['/knowledge/concepts', c.slug]"
                    class="flex items-center justify-between text-xs p-1.5 rounded hover:bg-[var(--ab-bg-subtle)]"
                  >
                    <span>{{ c.title }}</span>
                    <span class="ab-badge font-mono">{{ c.level }}</span>
                  </a>
                }
              </div>
            </section>

            <section class="ab-card p-4 space-y-2">
              <h2 class="text-sm font-semibold">Recent Attempts</h2>
              @if (d.recentAttempts.length > 0) {
                <ul class="divide-y divide-[var(--ab-border)] text-xs">
                  @for (att of d.recentAttempts.slice(0, 5); track att.id) {
                    <li class="py-1.5 flex items-center justify-between gap-2">
                      <a [routerLink]="['/practice', att.problem.id]" class="hover:underline truncate">
                        {{ att.problem.canonicalTitle }}
                      </a>
                      <span class="ab-badge text-[10px]">{{ att.outcome }}</span>
                    </li>
                  }
                </ul>
              } @else {
                <p class="text-xs text-[var(--ab-text-muted)]">
                  No recorded attempts yet. Open any problem from Today’s Mission or Roadmap to begin.
                </p>
              }
            </section>
          </div>
        </div>
      }
    </div>
  `,
})
export class DashboardComponent implements OnInit {
  private readonly api = inject(ApiService);
  readonly timer = inject(FocusTimerService);

  readonly loading = signal(true);
  readonly data = signal<DashboardPayload | null>(null);
  plannerMode: PlannerMode = 'GUIDED';
  studyMinutes = 90;

  async ngOnInit() {
    await this.load();
    // Ensure today's plan exists
    if (!this.data()?.todayPlan) {
      await this.api.get('/api/planner/today').catch(() => undefined);
      await this.load();
    }
  }

  async load() {
    this.loading.set(true);
    try {
      const d = await this.api.get<DashboardPayload>('/api/dashboard');
      this.data.set(d);
      if (d.todayPlan) {
        this.plannerMode = d.todayPlan.mode;
        this.studyMinutes = d.todayPlan.availableMinutes;
      } else if (d.preferences) {
        this.plannerMode = d.preferences.selectedPlannerMode;
        this.studyMinutes = d.preferences.dailyStudyMinutes;
      }
    } finally {
      this.loading.set(false);
    }
  }

  async regeneratePlan() {
    await this.api.post('/api/planner/generate', {
      mode: this.plannerMode,
      availableMinutes: this.studyMinutes,
    });
    await this.load();
  }

  async taskAction(taskId: string, action: 'COMPLETE' | 'SKIP' | 'REPLACE') {
    await this.api.patch(`/api/planner/tasks/${taskId}`, { action });
    await this.load();
  }

  async completeSession() {
    await this.timer.complete('Completed via Dashboard mission bar');
    await this.load();
  }
}
