import {
  Component,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { HeatmapCalendar, HeatmapDayCell, HeatmapMetric } from '@abhyas/shared-types';
import { ApiService } from '../core/api.service';

const METRICS: Array<{ value: HeatmapMetric; label: string }> = [
  { value: 'MEANINGFUL_ACTIVITY', label: 'Meaningful Activity' },
  { value: 'INDEPENDENTLY_SOLVED', label: 'Independently Solved' },
  { value: 'PROBLEMS_SOLVED', label: 'Problems Solved' },
  { value: 'PROBLEMS_ATTEMPTED', label: 'Problems Attempted' },
  { value: 'STUDY_MINUTES', label: 'Study Minutes' },
  { value: 'REVISIONS_COMPLETED', label: 'Revisions Completed' },
  { value: 'CONCEPTS_LEARNED', label: 'Concepts Learned' },
];

@Component({
  selector: 'ab-heatmap',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="ab-card p-4" aria-label="Study Activity Heatmap">
      <div class="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div>
          <h2 class="text-sm font-semibold text-[var(--ab-text-primary)]">Activity Calendar</h2>
          <p class="text-xs text-[var(--ab-text-muted)]">
            {{ calendar()?.totalActiveDays ?? 0 }} active days · Current streak
            <strong class="text-[var(--ab-text-primary)]">{{ calendar()?.currentStreak ?? 0 }}d</strong>
            · Longest <strong class="text-[var(--ab-text-primary)]">{{ calendar()?.longestStreak ?? 0 }}d</strong>
            · TZ: {{ calendar()?.timezone ?? 'Asia/Kolkata' }}
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <label class="sr-only" for="hm-metric">Heatmap metric</label>
          <select
            id="hm-metric"
            class="ab-input !w-auto text-xs"
            [value]="metric()"
            (change)="onMetricChange($any($event.target).value)"
          >
            @for (m of metrics; track m.value) {
              <option [value]="m.value">{{ m.label }}</option>
            }
          </select>

          <label class="sr-only" for="hm-year">Heatmap year</label>
          <select
            id="hm-year"
            class="ab-input !w-auto text-xs"
            [value]="year()"
            (change)="onYearChange($any($event.target).value)"
          >
            <option value="rolling">Last 12 Months</option>
            @for (yr of availableYears; track yr) {
              <option [value]="yr">{{ yr }}</option>
            }
          </select>
        </div>
      </div>

      @if (calendar(); as cal) {
        <div class="overflow-x-auto pb-2" tabindex="0" role="region" aria-label="Activity calendar grid">
          <div class="inline-flex flex-col gap-1 min-w-[680px]">
            <!-- Month Labels -->
            <div class="flex pl-8 text-[10px] text-[var(--ab-text-muted)]">
              @for (wk of cal.weeks; track wk.weekStart; let i = $index) {
                <div class="w-[13px] mr-[3px] shrink-0 overflow-visible whitespace-nowrap">
                  {{ monthLabelForWeek(wk.weekStart, i === 0 ? null : cal.weeks[i - 1].weekStart) }}
                </div>
              }
            </div>

            <div class="flex">
              <!-- Weekday labels -->
              <div class="flex flex-col justify-between pr-2 py-[2px] text-[10px] text-[var(--ab-text-muted)] w-8 shrink-0">
                <span></span>
                <span>Mon</span>
                <span></span>
                <span>Wed</span>
                <span></span>
                <span>Fri</span>
                <span></span>
              </div>

              <!-- Grid of weeks -->
              <div class="flex gap-[3px]" role="grid" aria-label="Contribution calendar">
                @for (wk of cal.weeks; track wk.weekStart) {
                  <div class="flex flex-col gap-[3px]" role="row">
                    @for (cell of wk.days; track $index) {
                      @if (cell) {
                        <button
                          type="button"
                          role="gridcell"
                          class="w-[11px] h-[11px] rounded-[2px] border border-black/5 dark:border-white/5 focus:outline-2 focus:outline-[var(--ab-accent)] transition-transform hover:scale-125"
                          [style.backgroundColor]="colorForLevel(cell.level)"
                          [attr.aria-label]="cell.date + ': ' + cell.count + ' ' + metricLabel()"
                          [title]="tooltipFor(cell)"
                          (click)="selectDay(cell)"
                        ></button>
                      } @else {
                        <div class="w-[11px] h-[11px]" aria-hidden="true"></div>
                      }
                    }
                  </div>
                }
              </div>
            </div>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 mt-2 text-[11px] text-[var(--ab-text-muted)]">
          <span>Click any day cell to inspect recorded activity.</span>
          <div class="flex items-center gap-1">
            <span>Less</span>
            @for (lvl of [0, 1, 2, 3, 4]; track lvl) {
              <span
                class="inline-block w-[10px] h-[10px] rounded-[2px]"
                [style.backgroundColor]="colorForLevel($any(lvl))"
              ></span>
            }
            <span>More</span>
          </div>
        </div>
      }

      @if (selectedCell(); as day) {
        <div class="mt-4 pt-3 border-t border-[var(--ab-border)]">
          <div class="flex items-center justify-between mb-2">
            <h3 class="text-xs font-semibold text-[var(--ab-text-primary)]">
              Activity on {{ day.date }}
            </h3>
            <button type="button" class="text-xs text-[var(--ab-text-muted)] hover:underline" (click)="selectedCell.set(null)">
              Close
            </button>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs mb-2">
            <div class="p-2 rounded bg-[var(--ab-bg-subtle)]">
              <div class="text-[var(--ab-text-muted)]">Study Minutes</div>
              <div class="font-semibold">{{ day.breakdown.studyMinutes }}m</div>
            </div>
            <div class="p-2 rounded bg-[var(--ab-bg-subtle)]">
              <div class="text-[var(--ab-text-muted)]">Solved / Indep.</div>
              <div class="font-semibold">{{ day.breakdown.problemsSolved }} / {{ day.breakdown.independentlySolved }}</div>
            </div>
            <div class="p-2 rounded bg-[var(--ab-bg-subtle)]">
              <div class="text-[var(--ab-text-muted)]">Revisions</div>
              <div class="font-semibold">{{ day.breakdown.revisionsCompleted }}</div>
            </div>
            <div class="p-2 rounded bg-[var(--ab-bg-subtle)]">
              <div class="text-[var(--ab-text-muted)]">Concepts</div>
              <div class="font-semibold">{{ day.breakdown.conceptsLearned }}</div>
            </div>
          </div>
          @if (dayEvents().length > 0) {
            <ul class="space-y-1 text-xs">
              @for (ev of dayEvents(); track ev.id) {
                <li class="flex items-center justify-between py-1 border-b border-[var(--ab-border)] last:border-0">
                  <span>
                    <span class="font-mono text-[11px] text-[var(--ab-accent)]">{{ ev.eventType }}</span>
                    @if (ev.problem) {
                      — {{ ev.problem.canonicalTitle }}
                    }
                  </span>
                  <span class="text-[var(--ab-text-muted)]">value: {{ ev.value }}</span>
                </li>
              }
            </ul>
          } @else {
            <p class="text-xs text-[var(--ab-text-muted)]">No individual activity events recorded for this date.</p>
          }
        </div>
      }
    </section>
  `,
})
export class HeatmapComponent implements OnChanges {
  private readonly api = inject(ApiService);

  @Input() initialCalendar: HeatmapCalendar | null = null;
  @Output() daySelected = new EventEmitter<HeatmapDayCell>();

  readonly metrics = METRICS;
  readonly availableYears = [2026, 2025, 2024];
  readonly calendar = signal<HeatmapCalendar | null>(null);
  readonly metric = signal<HeatmapMetric>('MEANINGFUL_ACTIVITY');
  readonly year = signal<string>('rolling');
  readonly selectedCell = signal<HeatmapDayCell | null>(null);
  readonly dayEvents = signal<Array<{ id: string; eventType: string; value: number; problem?: { canonicalTitle: string } | null }>>([]);

  ngOnChanges() {
    if (this.initialCalendar && !this.calendar()) {
      this.calendar.set(this.initialCalendar);
    }
  }

  metricLabel(): string {
    return this.metrics.find((m) => m.value === this.metric())?.label ?? 'Activity';
  }

  onMetricChange(nextMetric: HeatmapMetric) {
    this.metric.set(nextMetric);
    void this.reload();
  }

  onYearChange(nextYear: string) {
    this.year.set(nextYear);
    void this.reload();
  }

  async reload() {
    try {
      const cal = await this.api.get<HeatmapCalendar>(
        `/api/analytics/heatmap?metric=${encodeURIComponent(this.metric())}&year=${encodeURIComponent(this.year())}`,
      );
      this.calendar.set(cal);
    } catch {
      // ignore transient error
    }
  }

  async selectDay(cell: HeatmapDayCell) {
    this.selectedCell.set(cell);
    this.daySelected.emit(cell);
    try {
      const res = await this.api.get<{ events: Array<{ id: string; eventType: string; value: number; problem?: { canonicalTitle: string } | null }> }>(
        `/api/analytics/heatmap/day/${cell.date}`,
      );
      this.dayEvents.set(res.events);
    } catch {
      this.dayEvents.set([]);
    }
  }

  colorForLevel(level: 0 | 1 | 2 | 3 | 4): string {
    return `var(--ab-heat-${level})`;
  }

  monthLabelForWeek(weekStart: string, prevWeekStart: string | null): string {
    const m = weekStart.slice(5, 7);
    const prevM = prevWeekStart ? prevWeekStart.slice(5, 7) : null;
    if (m === prevM) return '';
    const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return names[Number(m) - 1] || '';
  }

  tooltipFor(cell: HeatmapDayCell): string {
    return `${cell.date}: ${cell.count} (${this.metricLabel()}) | ${cell.breakdown.studyMinutes}m study | ${cell.breakdown.independentlySolved} independent`;
  }
}
