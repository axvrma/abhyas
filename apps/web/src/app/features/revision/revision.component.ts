import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MISTAKE_CATEGORY_LABELS } from '@abhyas/shared-types';
import { ApiService } from '../../core/api.service';

@Component({
  selector: 'ab-revision',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-lg font-semibold">Revision, Mistake Journal & Flashcards</h1>
          <p class="text-xs text-[var(--ab-text-muted)]">
            Spaced repetition (1, 3, 7, 14, 30, 60, 90d) + mistake prevention + active recall flashcards.
          </p>
        </div>

        <div class="flex flex-wrap gap-1.5">
          <button type="button" class="ab-btn text-xs" [class.ab-btn-primary]="tab() === 'queue'" (click)="tab.set('queue')">
            Revision Queue ({{ overdue().length + dueToday().length }})
          </button>
          <button type="button" class="ab-btn text-xs" [class.ab-btn-primary]="tab() === 'flashcards'" (click)="tab.set('flashcards')">
            Flashcards ({{ dueFlashcardsCount() }} due)
          </button>
          <button type="button" class="ab-btn text-xs" [class.ab-btn-primary]="tab() === 'mistakes'" (click)="tab.set('mistakes')">
            Mistake Journal ({{ mistakes().length }})
          </button>
          <button type="button" class="ab-btn text-xs" [class.ab-btn-primary]="tab() === 'notes'" (click)="tab.set('notes')">
            Notes ({{ notes().length }})
          </button>
        </div>
      </div>

      @if (tab() === 'queue') {
        <div class="ab-card p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <strong>Estimated Queue Duration:</strong> {{ estimatedMins() }} min ·
            <span class="text-[var(--ab-red)]">{{ overdue().length }} overdue</span> ·
            <span class="text-[var(--ab-amber)]">{{ dueToday().length }} due today</span> ·
            <span>{{ upcoming().length }} upcoming</span>
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div class="lg:col-span-7 space-y-3">
            @for (item of [...overdue(), ...dueToday(), ...upcoming().slice(0, 10)]; track item.id) {
              <div class="ab-card p-4 space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <a [routerLink]="['/practice', item.problem.id]" class="text-sm font-semibold hover:underline">
                      {{ item.problem.canonicalTitle }}
                    </a>
                    <div class="text-[11px] text-[var(--ab-text-muted)]">
                      Interval: {{ item.intervalDays }}d · Mode: {{ item.mode }} · Due: {{ item.dueDate | date: 'MMM d, y' }}
                    </div>
                  </div>
                  <div class="flex gap-1.5">
                    <button type="button" class="ab-btn text-xs" (click)="snooze(item.id, 2)">Snooze 2d</button>
                    <button type="button" class="ab-btn ab-btn-primary text-xs" (click)="activeReview.set(item)">Review Now</button>
                  </div>
                </div>
              </div>
            } @empty {
              <div class="ab-card p-6 text-center text-xs text-[var(--ab-text-muted)]">
                Your revision queue is clear. Solve problems in the Practice Workspace to enroll them into spaced repetition.
              </div>
            }
          </div>

          <div class="lg:col-span-5">
            @if (activeReview(); as rev) {
              <div class="ab-card p-4 space-y-3">
                <h2 class="text-sm font-semibold">Record Revision: {{ rev.problem.canonicalTitle }}</h2>
                <div class="space-y-2 text-xs">
                  <label class="block font-medium">Revision Mode</label>
                  <select class="ab-input" [(ngModel)]="revMode">
                    <option value="SOLVE_AGAIN">Solve Again</option>
                    <option value="EXPLAIN_APPROACH">Explain the Approach</option>
                    <option value="IMPLEMENT_FROM_MEMORY">Implement from Memory</option>
                    <option value="IDENTIFY_PATTERN">Identify the Pattern</option>
                    <option value="RECALL_COMPLEXITY">Recall Complexity</option>
                    <option value="REVIEW_MISTAKES">Review Mistakes</option>
                    <option value="UNFAMILIAR_VARIATION">Solve an Unfamiliar Variation</option>
                  </select>

                  <label class="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" [(ngModel)]="revPassed" />
                    <span>Successfully recalled / solved</span>
                  </label>
                  <label class="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" [(ngModel)]="revIndependent" />
                    <span>Solved independently without hints</span>
                  </label>

                  <label class="block font-medium">Confidence (1–5)</label>
                  <input type="range" min="1" max="5" class="w-full" [(ngModel)]="revConfidence" />

                  <textarea class="ab-input" rows="2" [(ngModel)]="revNotes" placeholder="Revision notes..."></textarea>

                  <button type="button" class="ab-btn ab-btn-primary w-full" (click)="submitRevision(rev.id)">
                    Submit Revision & Update Mastery
                  </button>
                </div>
              </div>
            }
          </div>
        </div>
      } @else if (tab() === 'flashcards') {
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div class="lg:col-span-7 ab-card p-5 space-y-4">
            <div class="flex items-center justify-between">
              <h2 class="text-sm font-semibold">Spaced Flashcard Review</h2>
              <span class="text-xs text-[var(--ab-text-muted)]">{{ flashcards().length }} total cards</span>
            </div>

            @if (currentCard(); as card) {
              <div class="p-4 rounded border border-[var(--ab-border)] bg-[var(--ab-bg-canvas)] space-y-3">
                <div class="flex items-center justify-between">
                  <span class="ab-badge">{{ card.cardType }}</span>
                  <span class="text-[11px] text-[var(--ab-text-muted)]">Interval: {{ card.intervalDays }}d</span>
                </div>
                <div class="text-sm font-semibold">{{ card.front }}</div>
                @if (card.hint && !cardRevealed()) {
                  <div class="text-xs text-[var(--ab-text-muted)]">Hint: {{ card.hint }}</div>
                }
                @if (cardRevealed()) {
                  <div class="p-3 rounded bg-[var(--ab-bg-subtle)] text-xs whitespace-pre-wrap border-t border-[var(--ab-border)]">
                    {{ card.back }}
                  </div>
                  <div class="flex flex-wrap gap-1.5 pt-2">
                    <button type="button" class="ab-btn text-xs ab-badge-red" (click)="rateCard(card.id, 1)">Forgot (1)</button>
                    <button type="button" class="ab-btn text-xs ab-badge-amber" (click)="rateCard(card.id, 3)">Hard (3)</button>
                    <button type="button" class="ab-btn text-xs ab-badge-emerald" (click)="rateCard(card.id, 4)">Good (4)</button>
                    <button type="button" class="ab-btn ab-btn-primary text-xs" (click)="rateCard(card.id, 5)">Easy (5)</button>
                  </div>
                } @else {
                  <button type="button" class="ab-btn ab-btn-primary text-xs" (click)="cardRevealed.set(true)">Reveal Answer</button>
                }
              </div>
            }
          </div>

          <div class="lg:col-span-5 ab-card p-4 space-y-2.5 text-xs">
            <h2 class="text-sm font-semibold">Create Flashcard</h2>
            <select class="ab-input" [(ngModel)]="fcType">
              <option value="PATTERN">Pattern Recognition</option>
              <option value="COMPLEXITY">Complexity Recall</option>
              <option value="TEMPLATE">Algorithm Template</option>
              <option value="EDGE_CASE">Edge Case</option>
              <option value="MISTAKE_PREVENTION">Mistake Prevention</option>
              <option value="DEFINITION">Concept Definition</option>
            </select>
            <input class="ab-input" [(ngModel)]="fcFront" placeholder="Front prompt" />
            <textarea class="ab-input" rows="3" [(ngModel)]="fcBack" placeholder="Back answer"></textarea>
            <button type="button" class="ab-btn ab-btn-primary w-full" (click)="createFlashcard()">Add Flashcard</button>
          </div>
        </div>
      } @else if (tab() === 'mistakes') {
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div class="lg:col-span-5 ab-card p-4 space-y-2.5 text-xs">
            <h2 class="text-sm font-semibold">Log Mistake & Prevention Rule</h2>
            <select class="ab-input" [(ngModel)]="mCategory">
              @for (entry of mistakeCategories; track entry[0]) {
                <option [value]="entry[0]">{{ entry[1] }}</option>
              }
            </select>
            <input class="ab-input" [(ngModel)]="mOriginal" placeholder="Original approach taken" />
            <textarea class="ab-input" rows="2" [(ngModel)]="mWrong" placeholder="What went wrong?"></textarea>
            <textarea class="ab-input" rows="2" [(ngModel)]="mCorrect" placeholder="Correct reasoning"></textarea>
            <textarea class="ab-input" rows="2" [(ngModel)]="mPrevention" placeholder="Prevention strategy for next time"></textarea>
            <button type="button" class="ab-btn ab-btn-primary w-full" (click)="createMistake()">Save to Mistake Journal</button>
          </div>

          <div class="lg:col-span-7 space-y-3">
            <div class="ab-card p-3 flex flex-wrap gap-2">
              <input class="ab-input !w-56 text-xs" [(ngModel)]="mistakeSearch" (ngModelChange)="loadAll()" placeholder="Search mistakes..." />
              <select class="ab-input !w-auto text-xs" [(ngModel)]="mistakeFilterCat" (ngModelChange)="loadAll()">
                <option value="ALL">All Categories</option>
                @for (entry of mistakeCategories; track entry[0]) {
                  <option [value]="entry[0]">{{ entry[1] }}</option>
                }
              </select>
            </div>

            @for (m of mistakes(); track m.id) {
              <div class="ab-card p-4 space-y-1.5 text-xs">
                <div class="flex items-center justify-between gap-2">
                  <span class="ab-badge ab-badge-amber">{{ labelForMistake(m.category) }}</span>
                  <div class="flex items-center gap-2">
                    <span class="font-mono text-[11px]">Recurred {{ m.recurrenceCount }}×</span>
                    <button type="button" class="ab-btn !py-0.5 !px-2 text-[11px]" (click)="recurMistake(m.id)">+1 Recur</button>
                  </div>
                </div>
                <div><strong>What went wrong:</strong> {{ m.whatWentWrong }}</div>
                <div><strong>Correct reasoning:</strong> {{ m.correctReasoning }}</div>
                <div class="text-[var(--ab-emerald)]"><strong>Prevention:</strong> {{ m.preventionStrategy }}</div>
              </div>
            } @empty {
              <div class="ab-card p-6 text-center text-xs text-[var(--ab-text-muted)]">No mistakes recorded yet.</div>
            }
          </div>
        </div>
      } @else {
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div class="lg:col-span-4 ab-card p-4 space-y-2.5 text-xs">
            <h2 class="text-sm font-semibold">New Study Note</h2>
            <input class="ab-input" [(ngModel)]="noteTitle" placeholder="Note title" />
            <textarea class="ab-input" rows="5" [(ngModel)]="noteContent" placeholder="Markdown / engineering invariants..."></textarea>
            <button type="button" class="ab-btn ab-btn-primary w-full" (click)="createNote()">Save Note</button>
          </div>
          <div class="lg:col-span-8 space-y-2.5">
            @for (n of notes(); track n.id) {
              <div class="ab-card p-4 space-y-1.5 text-xs">
                <div class="flex items-center justify-between">
                  <h3 class="font-semibold text-sm">{{ n.title }}</h3>
                  <button type="button" class="text-[var(--ab-red)]" (click)="deleteNote(n.id)">Delete</button>
                </div>
                <div class="whitespace-pre-wrap text-[var(--ab-text-secondary)]">{{ n.content }}</div>
              </div>
            } @empty {
              <div class="ab-card p-6 text-center text-xs text-[var(--ab-text-muted)]">No standalone notes yet.</div>
            }
          </div>
        </div>
      }
    </div>
  `,
})
export class RevisionComponent implements OnInit {
  private readonly api = inject(ApiService);
  readonly mistakeCategories = Object.entries(MISTAKE_CATEGORY_LABELS);

  readonly tab = signal<'queue' | 'flashcards' | 'mistakes' | 'notes'>('queue');
  readonly overdue = signal<any[]>([]);
  readonly dueToday = signal<any[]>([]);
  readonly upcoming = signal<any[]>([]);
  readonly estimatedMins = signal(0);
  readonly activeReview = signal<any | null>(null);

  revMode = 'SOLVE_AGAIN';
  revPassed = true;
  revIndependent = true;
  revConfidence = 4;
  revNotes = '';

  readonly flashcards = signal<any[]>([]);
  readonly dueFlashcardsCount = signal(0);
  readonly cardIndex = signal(0);
  readonly cardRevealed = signal(false);
  fcType = 'PATTERN';
  fcFront = '';
  fcBack = '';

  readonly mistakes = signal<any[]>([]);
  mistakeSearch = '';
  mistakeFilterCat = 'ALL';
  mCategory = 'INCORRECT_PATTERN';
  mOriginal = '';
  mWrong = '';
  mCorrect = '';
  mPrevention = '';

  readonly notes = signal<any[]>([]);
  noteTitle = '';
  noteContent = '';

  currentCard() {
    const cards = this.flashcards();
    return cards[this.cardIndex() % Math.max(1, cards.length)] ?? null;
  }

  async ngOnInit() {
    await this.loadAll();
  }

  async loadAll() {
    const [rev, fc, mis, nts] = await Promise.all([
      this.api.get<any>('/api/revision'),
      this.api.get<any>('/api/journal/flashcards'),
      this.api.get<any>(
        `/api/journal/mistakes?category=${encodeURIComponent(this.mistakeFilterCat)}&q=${encodeURIComponent(this.mistakeSearch)}`,
      ),
      this.api.get<any>('/api/journal/notes'),
    ]);
    this.overdue.set(rev.overdue);
    this.dueToday.set(rev.dueToday);
    this.upcoming.set(rev.upcoming);
    this.estimatedMins.set(rev.estimatedQueueMinutes);
    this.flashcards.set(fc.flashcards);
    this.dueFlashcardsCount.set(fc.dueCount);
    this.mistakes.set(mis.mistakes);
    this.notes.set(nts.notes);
  }

  async submitRevision(scheduleId: string) {
    await this.api.post(`/api/revision/${scheduleId}/attempt`, {
      mode: this.revMode,
      passed: this.revPassed,
      wasIndependent: this.revIndependent,
      durationSeconds: 600,
      confidenceScore: Number(this.revConfidence),
      notes: this.revNotes,
    });
    this.activeReview.set(null);
    this.revNotes = '';
    await this.loadAll();
  }

  async snooze(scheduleId: string, days: number) {
    await this.api.post(`/api/revision/${scheduleId}/snooze`, { days });
    await this.loadAll();
  }

  async rateCard(cardId: string, quality: number) {
    await this.api.post(`/api/journal/flashcards/${cardId}/review`, { quality });
    this.cardRevealed.set(false);
    this.cardIndex.update((i) => i + 1);
    await this.loadAll();
  }

  async createFlashcard() {
    if (!this.fcFront.trim() || !this.fcBack.trim()) return;
    await this.api.post('/api/journal/flashcards', {
      cardType: this.fcType,
      front: this.fcFront,
      back: this.fcBack,
    });
    this.fcFront = '';
    this.fcBack = '';
    await this.loadAll();
  }

  async createMistake() {
    if (!this.mWrong.trim()) return;
    await this.api.post('/api/journal/mistakes', {
      category: this.mCategory,
      originalApproach: this.mOriginal,
      whatWentWrong: this.mWrong,
      correctReasoning: this.mCorrect,
      preventionStrategy: this.mPrevention,
    });
    this.mOriginal = '';
    this.mWrong = '';
    this.mCorrect = '';
    this.mPrevention = '';
    await this.loadAll();
  }

  async recurMistake(id: string) {
    await this.api.post(`/api/journal/mistakes/${id}/recur`, {});
    await this.loadAll();
  }

  async createNote() {
    if (!this.noteTitle.trim() || !this.noteContent.trim()) return;
    await this.api.post('/api/journal/notes', {
      title: this.noteTitle,
      content: this.noteContent,
    });
    this.noteTitle = '';
    this.noteContent = '';
    await this.loadAll();
  }

  async deleteNote(id: string) {
    await this.api.delete(`/api/journal/notes/${id}`);
    await this.loadAll();
  }

  labelForMistake(cat: string): string {
    return (MISTAKE_CATEGORY_LABELS as Record<string, string>)[cat] || cat;
  }
}
