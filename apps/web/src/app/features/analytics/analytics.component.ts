import { AfterViewInit, Component, ElementRef, OnDestroy, ViewChild, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';

@Component({
  selector: 'ab-analytics',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-lg font-semibold">Mastery & Execution Analytics</h1>
          <p class="text-xs text-[var(--ab-text-muted)]">
            Every metric displays its exact denominator and shows "Not Enough Data" when sample size is insufficient.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2 text-xs">
          <input type="date" class="ab-input !w-auto" [(ngModel)]="fromDate" aria-label="From date" />
          <input type="date" class="ab-input !w-auto" [(ngModel)]="toDate" aria-label="To date" />
          <button type="button" class="ab-btn" (click)="load()">Apply</button>
          <a href="/api/analytics/export?format=csv" class="ab-btn">Export CSV</a>
          <a href="/api/analytics/export?format=json" class="ab-btn">Export JSON</a>
        </div>
      </div>

      @if (data(); as d) {
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div class="ab-card p-3">
            <div class="text-[11px] text-[var(--ab-text-muted)]">Independent Rate</div>
            <div class="text-lg font-semibold">
              {{ d.summary.independentSolvingRate.percentage !== null ? d.summary.independentSolvingRate.percentage + '%' : 'Not Enough Data' }}
            </div>
            <div class="text-[10px] text-[var(--ab-text-muted)]">
              {{ d.summary.independentSolvingRate.numerator }} / {{ d.summary.independentSolvingRate.denominator }} eligible
            </div>
          </div>

          <div class="ab-card p-3">
            <div class="text-[11px] text-[var(--ab-text-muted)]">First-Attempt Indep.</div>
            <div class="text-lg font-semibold">
              {{ d.summary.firstAttemptIndependentRate.percentage !== null ? d.summary.firstAttemptIndependentRate.percentage + '%' : 'Not Enough Data' }}
            </div>
          </div>

          <div class="ab-card p-3">
            <div class="text-[11px] text-[var(--ab-text-muted)]">Median Valid Solve</div>
            <div class="text-lg font-semibold">
              {{ d.summary.medianValidSolvingSeconds !== null ? Math.round(d.summary.medianValidSolvingSeconds / 60) + 'm' : 'Not Enough Data' }}
            </div>
          </div>

          <div class="ab-card p-3">
            <div class="text-[11px] text-[var(--ab-text-muted)]">Retention Rate</div>
            <div class="text-lg font-semibold">
              {{ d.summary.retentionRate.percentage !== null ? d.summary.retentionRate.percentage + '%' : 'Not Enough Data' }}
            </div>
            <div class="text-[10px] text-[var(--ab-text-muted)]">
              {{ d.summary.retentionRate.numerator }} / {{ d.summary.retentionRate.denominator }} revisions
            </div>
          </div>

          <div class="ab-card p-3">
            <div class="text-[11px] text-[var(--ab-text-muted)]">Hint Dependency</div>
            <div class="text-lg font-semibold">
              {{ d.summary.hintDependencyRate !== null ? d.summary.hintDependencyRate + '%' : 'Not Enough Data' }}
            </div>
          </div>

          <div class="ab-card p-3">
            <div class="text-[11px] text-[var(--ab-text-muted)]">Readiness Score</div>
            <div class="text-lg font-semibold">
              {{ d.summary.interviewReadiness.score !== null ? d.summary.interviewReadiness.score + '/100' : 'Not Enough Data' }}
            </div>
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div class="ab-card p-4">
            <h2 class="text-sm font-semibold mb-2">Cumulative Solved & Study Minutes</h2>
            <div #activityChart class="w-full h-64"></div>
          </div>

          <div class="ab-card p-4">
            <h2 class="text-sm font-semibold mb-2">Difficulty Breakdown (Attempted vs Independent)</h2>
            <div #diffChart class="w-full h-64"></div>
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div class="ab-card p-4 space-y-2">
            <h2 class="text-sm font-semibold">Pattern Mastery Overview (28 Categories)</h2>
            <div class="max-h-72 overflow-y-auto divide-y divide-[var(--ab-border)] text-xs">
              @for (p of d.patternMastery; track p.id) {
                <div class="py-1.5 flex items-center justify-between">
                  <span>{{ p.title }}</span>
                  <span class="ab-badge font-mono">{{ p.level }} ({{ p.score }}%)</span>
                </div>
              }
            </div>
          </div>

          <div class="ab-card p-4 space-y-2">
            <h2 class="text-sm font-semibold">Mistake Recurrence Breakdown</h2>
            @if (objectKeys(d.mistakeBreakdown).length > 0) {
              <ul class="divide-y divide-[var(--ab-border)] text-xs">
                @for (cat of objectKeys(d.mistakeBreakdown); track cat) {
                  <li class="py-1.5 flex items-center justify-between">
                    <span>{{ cat }}</span>
                    <span class="ab-badge ab-badge-amber">{{ d.mistakeBreakdown[cat] }}</span>
                  </li>
                }
              </ul>
            } @else {
              <p class="text-xs text-[var(--ab-text-muted)]">No mistakes logged yet.</p>
            }
          </div>
        </div>
      }
    </div>
  `,
})
export class AnalyticsComponent implements AfterViewInit, OnDestroy {
  private readonly api = inject(ApiService);
  readonly Math = Math;
  readonly objectKeys = Object.keys;

  @ViewChild('activityChart') activityChartEl?: ElementRef<HTMLDivElement>;
  @ViewChild('diffChart') diffChartEl?: ElementRef<HTMLDivElement>;

  fromDate = '';
  toDate = '';
  readonly data = signal<any | null>(null);
  private charts: Array<{ dispose: () => void }> = [];

  async ngAfterViewInit() {
    await this.load();
  }

  ngOnDestroy() {
    this.charts.forEach((c) => c.dispose());
  }

  async load() {
    const params = new URLSearchParams();
    if (this.fromDate) params.set('from', this.fromDate);
    if (this.toDate) params.set('to', this.toDate);
    const res = await this.api.get<any>(`/api/analytics/summary?${params}`);
    this.data.set(res);
    setTimeout(() => void this.renderCharts(res), 20);
  }

  private async renderCharts(res: any) {
    this.charts.forEach((c) => c.dispose());
    this.charts = [];

    const echarts = await import('echarts');
    if (this.activityChartEl) {
      const c1 = echarts.init(this.activityChartEl.nativeElement);
      const dates = res.dailySeries.map((d: any) => d.date);
      c1.setOption({
        tooltip: { trigger: 'axis' },
        legend: { data: ['Cumulative Solved', 'Study Minutes'] },
        xAxis: { type: 'category', data: dates.length ? dates : ['No Data'] },
        yAxis: [{ type: 'value', name: 'Solved' }, { type: 'value', name: 'Minutes' }],
        series: [
          {
            name: 'Cumulative Solved',
            type: 'line',
            smooth: true,
            data: res.dailySeries.length ? res.dailySeries.map((d: any) => d.cumulativeSolved) : [0],
          },
          {
            name: 'Study Minutes',
            type: 'bar',
            yAxisIndex: 1,
            data: res.dailySeries.length ? res.dailySeries.map((d: any) => d.minutes) : [0],
          },
        ],
      });
      this.charts.push(c1);
    }

    if (this.diffChartEl) {
      const c2 = echarts.init(this.diffChartEl.nativeElement);
      const dist = res.summary.difficultyDistribution;
      const cats = ['EASY', 'MEDIUM', 'HARD', 'UNKNOWN'];
      c2.setOption({
        tooltip: { trigger: 'axis' },
        legend: { data: ['Attempted', 'Independent'] },
        xAxis: { type: 'category', data: cats },
        yAxis: { type: 'value' },
        series: [
          { name: 'Attempted', type: 'bar', data: cats.map((k) => dist[k]?.attempted || 0) },
          { name: 'Independent', type: 'bar', data: cats.map((k) => dist[k]?.independent || 0) },
        ],
      });
      this.charts.push(c2);
    }
  }
}
