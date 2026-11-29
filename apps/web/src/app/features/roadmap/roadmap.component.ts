import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';

interface CurriculumUnit {
  id: string;
  unitNumber: number;
  title: string;
  phaseLabel: string;
  description?: string | null;
  isGap: boolean;
  isSupplemental: boolean;
  stats: { totalItems: number; problemItems: number; solvedCount: number; independentCount: number };
  items: Array<{
    id: string;
    title: string;
    itemType: string;
    sourceStatus?: string | null;
    originalUrl?: string | null;
    problem?: {
      id: string;
      slug: string;
      canonicalTitle: string;
      difficulty: string;
      primaryUrl?: string | null;
      primaryPattern?: { title: string } | null;
    } | null;
    mastery?: { level: string; score: number } | null;
  }>;
}

@Component({
  selector: 'ab-roadmap',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-lg font-semibold">Learning Roadmaps & Unified Problem Bank</h1>
          <p class="text-xs text-[var(--ab-text-muted)]">
            All tracks share one canonical problem bank — solving a problem updates progress everywhere.
          </p>
        </div>

        <div class="flex flex-wrap gap-1.5">
          <button type="button" class="ab-btn text-xs" [class.ab-btn-primary]="activeTab() === 'day-wise'" (click)="selectTab('day-wise')">
            Day 1–89 Curriculum
          </button>
          <button type="button" class="ab-btn text-xs" [class.ab-btn-primary]="activeTab() === 'weekly'" (click)="selectTab('weekly')">
            14-Week Pattern Roadmap
          </button>
          <button type="button" class="ab-btn text-xs" [class.ab-btn-primary]="activeTab() === 'google'" (click)="selectTab('google')">
            Google Must-Solve 20
          </button>
          <button type="button" class="ab-btn text-xs" [class.ab-btn-primary]="activeTab() === 'bank'" (click)="selectTab('bank')">
            Unified Problem Bank
          </button>
        </div>
      </div>

      @if (activeTab() === 'day-wise' || activeTab() === 'weekly') {
        @if (curriculum(); as cur) {
          <div class="ab-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="text-sm font-semibold">{{ cur.title }}</h2>
              <p class="text-xs text-[var(--ab-text-secondary)]">{{ cur.description }}</p>
            </div>
            <input
              type="search"
              class="ab-input !w-64 text-xs"
              [(ngModel)]="unitFilter"
              placeholder="Filter day, week, or problem..."
              aria-label="Filter curriculum units"
            />
          </div>

          <div class="space-y-3">
            @for (unit of filteredUnits(); track unit.id) {
              <details class="ab-card overflow-hidden" [open]="unit.unitNumber <= 3 || unit.isGap">
                <summary class="px-4 py-3 cursor-pointer flex flex-wrap items-center justify-between gap-2 hover:bg-[var(--ab-bg-subtle)]">
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="font-semibold text-xs">{{ unit.title }}</span>
                    <span class="ab-badge">{{ unit.phaseLabel }}</span>
                    @if (unit.isGap) {
                      <span class="ab-badge ab-badge-amber">Documented Source Gap</span>
                    }
                    @if (unit.isSupplemental) {
                      <span class="ab-badge ab-badge-emerald">Abhyas Recommended</span>
                    }
                  </div>
                  <div class="text-xs text-[var(--ab-text-muted)]">
                    {{ unit.stats.independentCount }}/{{ unit.stats.problemItems }} independent · {{ unit.stats.totalItems }} items
                  </div>
                </summary>

                <div class="p-4 border-t border-[var(--ab-border)] space-y-3">
                  @if (unit.description) {
                    <p class="text-xs text-[var(--ab-text-secondary)]">{{ unit.description }}</p>
                  }

                  @if (unit.items.length > 0) {
                    <div class="ab-table-wrapper">
                      <table class="ab-table">
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>Item</th>
                            <th>Difficulty</th>
                            <th>Pattern</th>
                            <th>Mastery</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          @for (item of unit.items; track item.id; let idx = $index) {
                            <tr>
                              <td class="text-xs text-[var(--ab-text-muted)]">{{ idx + 1 }}</td>
                              <td>
                                <div class="font-medium text-xs">{{ item.problem?.canonicalTitle || item.title }}</div>
                                @if (item.sourceStatus) {
                                  <span class="text-[10px] text-[var(--ab-text-muted)]">Sheet status: {{ item.sourceStatus }}</span>
                                }
                              </td>
                              <td>
                                <span class="ab-badge">{{ item.problem?.difficulty || item.itemType }}</span>
                              </td>
                              <td class="text-xs text-[var(--ab-text-secondary)]">
                                {{ item.problem?.primaryPattern?.title || '—' }}
                              </td>
                              <td>
                                @if (item.mastery) {
                                  <span
                                    class="ab-badge font-mono"
                                    [class.ab-badge-emerald]="item.mastery.level === 'L3' || item.mastery.level === 'L4' || item.mastery.level === 'L5'"
                                    [class.ab-badge-amber]="item.mastery.level === 'L1' || item.mastery.level === 'L2'"
                                  >
                                    {{ item.mastery.level }}
                                  </span>
                                }
                              </td>
                              <td>
                                <div class="flex items-center gap-1.5">
                                  @if (item.problem) {
                                    <a [routerLink]="['/practice', item.problem.id]" class="ab-btn ab-btn-primary !py-1 !px-2 text-[11px]">Practice</a>
                                  }
                                  @if (item.problem?.primaryUrl || item.originalUrl) {
                                    <a [href]="item.problem?.primaryUrl || item.originalUrl" target="_blank" rel="noopener noreferrer" class="ab-btn !py-1 !px-2 text-[11px]">Link ↗</a>
                                  }
                                </div>
                              </td>
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  }

                  <!-- Add Problem to Unit (especially useful for Day 79 Gap!) -->
                  <div class="pt-2 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      class="ab-input !w-56 text-xs"
                      [(ngModel)]="newUnitItemTitle[unit.id]"
                      placeholder="Add problem to {{ unit.title }}..."
                    />
                    <input
                      type="url"
                      class="ab-input !w-56 text-xs"
                      [(ngModel)]="newUnitItemUrl[unit.id]"
                      placeholder="Optional LeetCode/external URL"
                    />
                    <button type="button" class="ab-btn text-xs" (click)="addToUnit(unit.id)">Add Item</button>
                  </div>
                </div>
              </details>
            }
          </div>
        }
      } @else if (activeTab() === 'google') {
        @if (googleCol(); as col) {
          <div class="ab-card p-4 space-y-1">
            <h2 class="text-sm font-semibold">{{ col.title }}</h2>
            <p class="text-xs text-[var(--ab-text-secondary)]">{{ col.description }}</p>
            <p class="text-[11px] text-[var(--ab-amber)]">{{ col.disclaimer }}</p>
          </div>
          <div class="ab-card ab-table-wrapper">
            <table class="ab-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Problem</th>
                  <th>Difficulty</th>
                  <th>Pattern</th>
                  <th>Mastery</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (item of col.items; track item.id) {
                  <tr>
                    <td class="text-xs font-mono">{{ item.orderIndex }}</td>
                    <td class="text-xs font-medium">{{ item.problem.canonicalTitle }}</td>
                    <td><span class="ab-badge">{{ item.problem.difficulty }}</span></td>
                    <td class="text-xs">{{ item.problem.primaryPattern?.title || '—' }}</td>
                    <td>
                      <span
                        class="ab-badge font-mono"
                        [class.ab-badge-emerald]="item.mastery.level === 'L3' || item.mastery.level === 'L4' || item.mastery.level === 'L5'"
                      >
                        {{ item.mastery.level }}
                      </span>
                    </td>
                    <td>
                      <div class="flex gap-1.5">
                        <a [routerLink]="['/practice', item.problem.id]" class="ab-btn ab-btn-primary !py-1 !px-2 text-[11px]">Practice</a>
                        @if (item.problem.primaryUrl) {
                          <a [href]="item.problem.primaryUrl" target="_blank" rel="noopener noreferrer" class="ab-btn !py-1 !px-2 text-[11px]">LeetCode ↗</a>
                        }
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      } @else {
        <!-- Unified Problem Bank -->
        <div class="ab-card p-3 flex flex-wrap items-center gap-2">
          <input
            type="search"
            class="ab-input !w-64 text-xs"
            [(ngModel)]="bankQuery"
            (ngModelChange)="loadBank(1)"
            placeholder="Search canonical titles or aliases..."
          />
          <select class="ab-input !w-auto text-xs" [(ngModel)]="bankDifficulty" (ngModelChange)="loadBank(1)">
            <option value="ALL">All Difficulties</option>
            <option value="EASY">Easy</option>
            <option value="MEDIUM">Medium</option>
            <option value="HARD">Hard</option>
            <option value="UNKNOWN">Unlabeled</option>
          </select>
          <select class="ab-input !w-auto text-xs" [(ngModel)]="bankMastery" (ngModelChange)="loadBank(1)">
            <option value="ALL">All Mastery</option>
            <option value="L0">L0 Not Attempted</option>
            <option value="L1">L1 Understood</option>
            <option value="L2">L2 Assisted</option>
            <option value="L3">L3 Independent</option>
            <option value="L4">L4 Retained</option>
            <option value="L5">L5 Mastered</option>
          </select>
          <span class="text-xs text-[var(--ab-text-muted)] ml-auto">{{ bankTotal() }} canonical problems</span>
        </div>

        <div class="ab-card ab-table-wrapper">
          <table class="ab-table">
            <thead>
              <tr>
                <th>Canonical Problem</th>
                <th>Difficulty</th>
                <th>Primary Pattern</th>
                <th>Appearances</th>
                <th>Mastery</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              @for (p of bankItems(); track p.id) {
                <tr>
                  <td>
                    <div class="text-xs font-medium">{{ p.canonicalTitle }}</div>
                    @if (p.aliases?.length) {
                      <div class="text-[10px] text-[var(--ab-text-muted)]">Also: {{ p.aliases[0].alias }}</div>
                    }
                  </td>
                  <td><span class="ab-badge">{{ p.difficulty }}</span></td>
                  <td class="text-xs">{{ p.primaryPattern?.title || '—' }}</td>
                  <td class="text-xs text-[var(--ab-text-muted)]">
                    {{ p._count.curriculumItems }} track(s) · {{ p._count.collectionItems }} col
                  </td>
                  <td><span class="ab-badge font-mono">{{ p.mastery.level }}</span></td>
                  <td>
                    <a [routerLink]="['/practice', p.id]" class="ab-btn ab-btn-primary !py-1 !px-2 text-[11px]">Open</a>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <div class="flex items-center justify-between text-xs">
          <button type="button" class="ab-btn text-xs" [disabled]="bankPage() <= 1" (click)="loadBank(bankPage() - 1)">Previous</button>
          <span>Page {{ bankPage() }}</span>
          <button type="button" class="ab-btn text-xs" [disabled]="bankItems().length < 50" (click)="loadBank(bankPage() + 1)">Next</button>
        </div>
      }
    </div>
  `,
})
export class RoadmapComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);

  readonly activeTab = signal<'day-wise' | 'weekly' | 'google' | 'bank'>('day-wise');
  readonly curriculum = signal<{ id: string; title: string; description: string; units: CurriculumUnit[] } | null>(null);
  readonly googleCol = signal<{ title: string; description: string; disclaimer: string; items: any[] } | null>(null);

  unitFilter = '';
  newUnitItemTitle: Record<string, string> = {};
  newUnitItemUrl: Record<string, string> = {};

  bankQuery = '';
  bankDifficulty = 'ALL';
  bankMastery = 'ALL';
  readonly bankPage = signal(1);
  readonly bankTotal = signal(0);
  readonly bankItems = signal<any[]>([]);

  readonly filteredUnits = computed(() => {
    const units = this.curriculum()?.units ?? [];
    const q = this.unitFilter.trim().toLowerCase();
    if (!q) return units;
    return units.filter(
      (u) =>
        u.title.toLowerCase().includes(q) ||
        u.phaseLabel.toLowerCase().includes(q) ||
        u.items.some((i) => i.title.toLowerCase().includes(q)),
    );
  });

  async ngOnInit() {
    const pathId = this.route.snapshot.paramMap.get('id');
    if (this.route.snapshot.url.some((s) => s.path === 'week') || pathId === 'weekly-pattern-roadmap-14') {
      await this.selectTab('weekly');
    } else {
      await this.selectTab('day-wise');
    }
  }

  async selectTab(tab: 'day-wise' | 'weekly' | 'google' | 'bank') {
    this.activeTab.set(tab);
    if (tab === 'day-wise') {
      const c = await this.api.get<any>('/api/curricula/day-wise-dsa-89');
      this.curriculum.set(c);
    } else if (tab === 'weekly') {
      const c = await this.api.get<any>('/api/curricula/weekly-pattern-roadmap-14');
      this.curriculum.set(c);
    } else if (tab === 'google') {
      const g = await this.api.get<any>('/api/curricula/collections/google-must-solve-20');
      this.googleCol.set(g);
    } else {
      await this.loadBank(1);
    }
  }

  async loadBank(page: number) {
    this.bankPage.set(page);
    const params = new URLSearchParams({
      page: String(page),
      pageSize: '50',
      ...(this.bankQuery ? { q: this.bankQuery } : {}),
      ...(this.bankDifficulty !== 'ALL' ? { difficulty: this.bankDifficulty } : {}),
      ...(this.bankMastery !== 'ALL' ? { mastery: this.bankMastery } : {}),
    });
    const res = await this.api.get<{ total: number; items: any[] }>(`/api/problems?${params}`);
    this.bankTotal.set(res.total);
    this.bankItems.set(res.items);
  }

  async addToUnit(unitId: string) {
    const title = (this.newUnitItemTitle[unitId] || '').trim();
    if (!title) return;
    await this.api.post(`/api/curricula/units/${unitId}/items`, {
      title,
      originalUrl: this.newUnitItemUrl[unitId] || undefined,
    });
    this.newUnitItemTitle[unitId] = '';
    this.newUnitItemUrl[unitId] = '';
    await this.selectTab(this.activeTab() === 'weekly' ? 'weekly' : 'day-wise');
  }
}
