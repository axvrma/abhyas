import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ApiService } from '../../core/api.service';
import { AlgoVisualizerComponent } from '../../shared/algo-visualizer.component';

@Component({
  selector: 'ab-knowledge',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AlgoVisualizerComponent],
  template: `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-lg font-semibold">Knowledge Base & Pattern Intuition</h1>
          <p class="text-xs text-[var(--ab-text-muted)]">
            28 algorithmic categories, 19+ deep algorithm modules, interactive visualizers, decision tree, and resources.
          </p>
        </div>

        <div class="flex flex-wrap gap-1.5">
          <button type="button" class="ab-btn text-xs" [class.ab-btn-primary]="tab() === 'patterns'" (click)="setTab('patterns')">
            28 Patterns
          </button>
          <button type="button" class="ab-btn text-xs" [class.ab-btn-primary]="tab() === 'concepts'" (click)="setTab('concepts')">
            Algorithm Modules (19)
          </button>
          <button type="button" class="ab-btn text-xs" [class.ab-btn-primary]="tab() === 'decision'" (click)="setTab('decision')">
            Pattern Decision Assistant
          </button>
          <button type="button" class="ab-btn text-xs" [class.ab-btn-primary]="tab() === 'visualizer'" (click)="setTab('visualizer')">
            Visualizer & Dry-Run
          </button>
          <button type="button" class="ab-btn text-xs" [class.ab-btn-primary]="tab() === 'resources'" (click)="setTab('resources')">
            Videos & Resources
          </button>
        </div>
      </div>

      <!-- Detail View (Pattern or Concept) -->
      @if (selectedDetail(); as item) {
        <div class="ab-card p-5 space-y-4">
          <div class="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--ab-border)] pb-3">
            <div>
              <div class="flex items-center gap-2 flex-wrap">
                <span class="ab-badge font-mono">{{ item.mastery?.level || 'L0' }}</span>
                @if (item.isGeneratedContent) {
                  <span class="ab-badge ab-badge-amber">Supplementary Abhyas Guide</span>
                }
                @if (item.isConventionalPattern === false) {
                  <span class="ab-badge">Supplementary Category</span>
                }
              </div>
              <h2 class="text-base font-semibold mt-1">{{ item.title }}</h2>
              <p class="text-xs text-[var(--ab-text-secondary)] mt-0.5">{{ item.whatItIs || item.summary }}</p>
            </div>
            <button type="button" class="ab-btn text-xs" (click)="selectedDetail.set(null)">← Back to List</button>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div class="space-y-2">
              <div><strong>Why it matters:</strong> {{ item.whyItMatters }}</div>
              <div><strong>When to use:</strong> {{ item.whenToUse }}</div>
              <div><strong>Recognition signals:</strong> {{ item.recognitionSignals }}</div>
              <div><strong>When NOT to use:</strong> {{ item.whenNotToUse }}</div>
              <div><strong>Complexity:</strong> <span class="font-mono">{{ item.timeComplexity }} time · {{ item.spaceComplexity }} space</span></div>
              <div><strong>Common mistakes:</strong> {{ item.commonMistakes }}</div>
              <div><strong>Edge cases:</strong> {{ item.edgeCases }}</div>
            </div>

            <div class="space-y-2">
              <div><strong>Walkthrough:</strong></div>
              <pre class="p-3 rounded bg-[var(--ab-bg-subtle)] text-xs font-mono whitespace-pre-wrap">{{ item.walkthrough }}</pre>
              <div><strong>TypeScript Template:</strong></div>
              <pre class="p-3 rounded bg-[var(--ab-bg-subtle)] text-xs font-mono overflow-x-auto">{{ item.tsTemplate }}</pre>
            </div>
          </div>

          @if (item.problems?.length) {
            <div class="pt-3 border-t border-[var(--ab-border)]">
              <h3 class="text-xs font-semibold mb-2">Linked Canonical Problems ({{ item.problems.length }})</h3>
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                @for (p of item.problems; track p.id) {
                  <a
                    [routerLink]="['/practice', p.id]"
                    class="p-2.5 rounded border border-[var(--ab-border)] hover:bg-[var(--ab-bg-subtle)] flex items-center justify-between gap-2 text-xs"
                  >
                    <span class="truncate font-medium">{{ p.canonicalTitle }}</span>
                    <span class="ab-badge font-mono shrink-0">{{ p.difficulty }} · {{ p.mastery?.level || 'L0' }}</span>
                  </a>
                }
              </div>
            </div>
          }
        </div>
      } @else if (tab() === 'patterns') {
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          @for (pat of patterns(); track pat.id) {
            <button
              type="button"
              (click)="openPattern(pat.id)"
              class="ab-card p-4 text-left hover:border-[var(--ab-border-strong)] transition-colors space-y-2"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-mono text-[var(--ab-text-muted)]">#{{ pat.number }}</span>
                <div class="flex items-center gap-1">
                  @if (!pat.isConventionalPattern) {
                    <span class="ab-badge">Supplementary</span>
                  }
                  <span class="ab-badge font-mono">{{ pat.mastery?.level || 'L0' }}</span>
                </div>
              </div>
              <div class="text-sm font-semibold">{{ pat.title }}</div>
              <p class="text-xs text-[var(--ab-text-secondary)] line-clamp-2">{{ pat.recognitionSignals }}</p>
              <div class="text-[11px] text-[var(--ab-text-muted)]">{{ pat.problemCount }} linked problems</div>
            </button>
          }
        </div>
      } @else if (tab() === 'concepts') {
        <!-- Accessible Prerequisite Graph + Module Grid -->
        <div class="ab-card p-4 space-y-3">
          <div class="flex items-center justify-between">
            <div>
              <h2 class="text-sm font-semibold">Concept Dependency Map</h2>
              <p class="text-xs text-[var(--ab-text-muted)]">Visual & accessible prerequisite chain across core algorithmic modules.</p>
            </div>
            <button type="button" class="ab-btn text-xs" (click)="showAccessibleList.set(!showAccessibleList())">
              {{ showAccessibleList() ? 'Show Visual Map' : 'Accessible List View' }}
            </button>
          </div>

          @if (!showAccessibleList()) {
            <div class="flex flex-wrap gap-2">
              @for (c of concepts(); track c.id) {
                <button
                  type="button"
                  (click)="openConcept(c.id)"
                  class="px-3 py-2 rounded border border-[var(--ab-border)] bg-[var(--ab-bg-canvas)] hover:border-[var(--ab-accent)] text-left text-xs"
                >
                  <div class="font-semibold">{{ c.orderIndex }}. {{ c.title }}</div>
                  <div class="text-[10px] text-[var(--ab-text-muted)]">
                    {{ c.prerequisites?.length ? 'Prereq: ' + c.prerequisites[0].title : 'Foundational Entry' }}
                  </div>
                </button>
              }
            </div>
          } @else {
            <ul class="divide-y divide-[var(--ab-border)] text-xs" aria-label="Accessible concept prerequisite list">
              @for (c of concepts(); track c.id) {
                <li class="py-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <button type="button" class="font-semibold hover:underline" (click)="openConcept(c.id)">{{ c.title }}</button>
                    <span class="text-[var(--ab-text-muted)] ml-2">
                      Requires: {{ c.prerequisites?.length ? c.prerequisites[0].title : 'None (Foundational)' }}
                    </span>
                  </div>
                  <span class="ab-badge font-mono">{{ c.mastery?.level || 'L0' }}</span>
                </li>
              }
            </ul>
          }
        </div>
      } @else if (tab() === 'decision') {
        <div class="space-y-3">
          <div class="ab-card p-4">
            <h2 class="text-sm font-semibold">Interactive Pattern Decision Assistant</h2>
            <p class="text-xs text-[var(--ab-text-muted)]">
              Select the problem structure signal you observe. These are reasoning heuristics, never blind guarantees.
            </p>
          </div>
          @for (node of decisionTree(); track node.id) {
            <details class="ab-card p-4" [open]="node.id === 'contiguous-subarray'">
              <summary class="cursor-pointer font-medium text-xs sm:text-sm">{{ node.question }}</summary>
              <p class="text-[11px] text-[var(--ab-text-muted)] mt-1">{{ node.signal }}</p>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
                @for (rec of node.recommendations; track rec.patternSlug) {
                  <div class="p-3 rounded border border-[var(--ab-border)] bg-[var(--ab-bg-canvas)] space-y-1.5 text-xs">
                    <div class="font-semibold text-[var(--ab-accent)]">{{ rec.patternName }}</div>
                    <div><span class="text-[var(--ab-emerald)] font-medium">When it applies:</span> {{ rec.whyItApplies }}</div>
                    <div><span class="text-[var(--ab-amber)] font-medium">When it might NOT:</span> {{ rec.whyItMightNotApply }}</div>
                  </div>
                }
              </div>
            </details>
          }
        </div>
      } @else if (tab() === 'visualizer') {
        <ab-algo-visualizer></ab-algo-visualizer>
      } @else {
        <!-- Resources & Video Manager -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div class="lg:col-span-5 ab-card p-4 space-y-3">
            <h2 class="text-sm font-semibold">Add Video, Article or Document</h2>
            <div class="space-y-2 text-xs">
              <input class="ab-input" [(ngModel)]="resTitle" placeholder="Resource title" aria-label="Resource title" />
              <select class="ab-input" [(ngModel)]="resType" aria-label="Resource type">
                <option value="YOUTUBE_VIDEO">YouTube Video</option>
                <option value="YOUTUBE_PLAYLIST">YouTube Playlist</option>
                <option value="ARTICLE">Article / Blog</option>
                <option value="NOTE">Reference Note</option>
              </select>
              <input class="ab-input" [(ngModel)]="resUrl" placeholder="https://youtube.com/watch?v=... or article URL" aria-label="Resource URL" />
              <textarea class="ab-input" rows="2" [(ngModel)]="resDesc" placeholder="Key takeaways / concept context"></textarea>
              <button type="button" class="ab-btn ab-btn-primary w-full" (click)="addResource()">Save Resource</button>
            </div>

            <div class="pt-3 border-t border-[var(--ab-border)] space-y-2">
              <div class="text-xs font-semibold">Upload PDF / Markdown / Notes</div>
              <input type="file" class="text-xs" (change)="uploadResourceFile($event)" aria-label="Upload document" />
            </div>
          </div>

          <div class="lg:col-span-7 space-y-3">
            @for (r of resources(); track r.id) {
              <div class="ab-card p-4 space-y-2">
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <div class="flex items-center gap-2">
                      <span class="ab-badge">{{ r.type }}</span>
                      @if (r.isCompleted) {
                        <span class="ab-badge ab-badge-emerald">Completed</span>
                      }
                    </div>
                    <h3 class="text-sm font-semibold mt-1">{{ r.title }}</h3>
                    @if (r.description) {
                      <p class="text-xs text-[var(--ab-text-secondary)]">{{ r.description }}</p>
                    }
                  </div>
                  <div class="flex gap-1.5">
                    <button type="button" class="ab-btn text-xs" (click)="toggleResourceComplete(r)">
                      {{ r.isCompleted ? 'Reopen' : 'Mark Done' }}
                    </button>
                    @if (r.url) {
                      <a [href]="r.url" target="_blank" rel="noopener noreferrer" class="ab-btn text-xs">Open ↗</a>
                    }
                    @if (r.filePath) {
                      <a [href]="'/api/knowledge/resources/' + r.id + '/file'" target="_blank" class="ab-btn text-xs">View File</a>
                    }
                  </div>
                </div>

                @if (r.youtubeVideoId) {
                  <div class="aspect-video rounded overflow-hidden border border-[var(--ab-border)] bg-black">
                    <iframe
                      class="w-full h-full"
                      [src]="youtubeEmbedUrl(r.youtubeVideoId, r.resumeSeconds)"
                      title="YouTube video player"
                      allowfullscreen
                    ></iframe>
                  </div>
                }
              </div>
            } @empty {
              <div class="ab-card p-6 text-center text-xs text-[var(--ab-text-muted)]">
                No personal video or PDF resources added yet. Import your playlist or upload study PDFs on the left.
              </div>
            }
          </div>
        </div>
      }
    </div>
  `,
})
export class KnowledgeComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly sanitizer = inject(DomSanitizer);

  readonly tab = signal<'patterns' | 'concepts' | 'decision' | 'visualizer' | 'resources'>('patterns');
  readonly patterns = signal<any[]>([]);
  readonly concepts = signal<any[]>([]);
  readonly decisionTree = signal<any[]>([]);
  readonly resources = signal<any[]>([]);
  readonly selectedDetail = signal<any | null>(null);
  readonly showAccessibleList = signal(false);

  resTitle = '';
  resType = 'YOUTUBE_VIDEO';
  resUrl = '';
  resDesc = '';

  async ngOnInit() {
    const segs = this.route.snapshot.url.map((s) => s.path);
    const id = this.route.snapshot.paramMap.get('id');

    const [pats, cons, tree] = await Promise.all([
      this.api.get<{ patterns: any[] }>('/api/knowledge/patterns'),
      this.api.get<{ concepts: any[] }>('/api/knowledge/concepts'),
      this.api.get<{ nodes: any[] }>('/api/knowledge/decision-tree'),
    ]);
    this.patterns.set(pats.patterns);
    this.concepts.set(cons.concepts);
    this.decisionTree.set(tree.nodes);

    if (segs.includes('patterns') && id) {
      this.tab.set('patterns');
      await this.openPattern(id);
    } else if (segs.includes('concepts') && id) {
      this.tab.set('concepts');
      await this.openConcept(id);
    } else if (segs.includes('resources')) {
      await this.setTab('resources');
    }
  }

  async setTab(t: 'patterns' | 'concepts' | 'decision' | 'visualizer' | 'resources') {
    this.selectedDetail.set(null);
    this.tab.set(t);
    if (t === 'resources') {
      const res = await this.api.get<{ resources: any[] }>('/api/knowledge/resources');
      this.resources.set(res.resources);
    }
  }

  async openPattern(idOrSlug: string) {
    const detail = await this.api.get<any>(`/api/knowledge/patterns/${idOrSlug}`);
    this.selectedDetail.set(detail);
  }

  async openConcept(idOrSlug: string) {
    const detail = await this.api.get<any>(`/api/knowledge/concepts/${idOrSlug}`);
    this.selectedDetail.set(detail);
  }

  async addResource() {
    if (!this.resTitle.trim()) return;
    await this.api.post('/api/knowledge/resources', {
      title: this.resTitle,
      type: this.resType,
      url: this.resUrl || undefined,
      description: this.resDesc || undefined,
    });
    this.resTitle = '';
    this.resUrl = '';
    this.resDesc = '';
    const res = await this.api.get<{ resources: any[] }>('/api/knowledge/resources');
    this.resources.set(res.resources);
  }

  async uploadResourceFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('title', file.name);
    await this.api.uploadForm('/api/knowledge/resources/upload', fd);
    const res = await this.api.get<{ resources: any[] }>('/api/knowledge/resources');
    this.resources.set(res.resources);
  }

  async toggleResourceComplete(r: any) {
    await this.api.patch(`/api/knowledge/resources/${r.id}`, { isCompleted: !r.isCompleted });
    const res = await this.api.get<{ resources: any[] }>('/api/knowledge/resources');
    this.resources.set(res.resources);
  }

  youtubeEmbedUrl(videoId: string, startSeconds = 0): SafeResourceUrl {
    const url = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?start=${startSeconds || 0}`;
    return this.sanitizer.bypassSecurityTrustResourceUrl(url);
  }
}
