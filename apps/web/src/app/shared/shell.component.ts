import {
  Component,
  ElementRef,
  HostListener,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import {
  BarChart3,
  BookOpen,
  Code2,
  Command,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Timer,
  WifiOff,
  X,
  LucideAngularModule,
} from 'lucide-angular';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { FocusTimerService } from '../core/focus-timer.service';
import { ThemeService } from '../core/theme.service';

@Component({
  selector: 'ab-shell',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, RouterLinkActive, LucideAngularModule],
  template: `
    <div class="min-h-screen flex bg-[var(--ab-bg-canvas)] text-[var(--ab-text-primary)]">
      <!-- Desktop Sidebar -->
      <aside
        class="hidden lg:flex flex-col border-r border-[var(--ab-border)] bg-[var(--ab-bg-surface)] transition-[width] duration-150 shrink-0"
        [class.w-56]="!sidebarCollapsed()"
        [class.w-16]="sidebarCollapsed()"
        aria-label="Primary Navigation"
      >
        <div class="h-12 px-3 flex items-center justify-between border-b border-[var(--ab-border)]">
          <a routerLink="/" class="flex items-center gap-2.5 overflow-hidden">
            <img src="/favicon.svg" alt="" width="24" height="24" class="w-6 h-6 shrink-0" />
            @if (!sidebarCollapsed()) {
              <div class="leading-tight">
                <div class="text-sm font-semibold tracking-tight">Abhyas</div>
                <div class="text-[10px] text-[var(--ab-text-muted)]">Mastery OS</div>
              </div>
            }
          </a>
          <button
            type="button"
            class="p-1 rounded hover:bg-[var(--ab-bg-subtle)] text-[var(--ab-text-muted)]"
            (click)="sidebarCollapsed.set(!sidebarCollapsed())"
            aria-label="Toggle sidebar"
            title="Toggle sidebar"
          >
            <lucide-icon [img]="MenuIcon" class="w-4 h-4"></lucide-icon>
          </button>
        </div>

        <nav class="flex-1 p-2 space-y-0.5 overflow-y-auto">
          @for (item of navItems; track item.route) {
            <a
              [routerLink]="item.route"
              routerLinkActive="bg-[var(--ab-accent-subtle)] text-[var(--ab-accent)] font-medium"
              [routerLinkActiveOptions]="{ exact: item.exact }"
              class="flex items-center gap-2.5 px-2.5 py-2 rounded text-[13px] text-[var(--ab-text-secondary)] hover:bg-[var(--ab-bg-subtle)] hover:text-[var(--ab-text-primary)] transition-colors"
              [title]="item.label"
            >
              <lucide-icon [img]="item.icon" class="w-4 h-4 shrink-0"></lucide-icon>
              @if (!sidebarCollapsed()) {
                <span class="truncate">{{ item.label }}</span>
              }
            </a>
          }
        </nav>

        <div class="p-2 border-t border-[var(--ab-border)] text-[11px] text-[var(--ab-text-muted)]">
          @if (!sidebarCollapsed()) {
            <div class="px-2 py-1 flex items-center justify-between">
              <span>{{ auth.user()?.username }}</span>
              <button
                type="button"
                class="text-[var(--ab-text-muted)] hover:text-[var(--ab-red)] flex items-center gap-1"
                (click)="onLogout()"
                title="Log out"
              >
                <lucide-icon [img]="LogOutIcon" class="w-3.5 h-3.5"></lucide-icon>
              </button>
            </div>
          }
        </div>
      </aside>

      <!-- Mobile Drawer Overlay -->
      @if (mobileMenuOpen()) {
        <div class="fixed inset-0 z-40 lg:hidden flex">
          <div class="fixed inset-0 bg-black/50" (click)="mobileMenuOpen.set(false)"></div>
          <aside class="relative w-64 max-w-[80vw] bg-[var(--ab-bg-surface)] border-r border-[var(--ab-border)] flex flex-col z-50">
            <div class="h-12 px-4 flex items-center justify-between border-b border-[var(--ab-border)]">
              <div class="flex items-center gap-2">
                <img src="/favicon.svg" alt="" width="24" height="24" class="w-6 h-6" />
                <span class="font-semibold text-sm">Abhyas</span>
              </div>
              <button type="button" (click)="mobileMenuOpen.set(false)" aria-label="Close navigation">
                <lucide-icon [img]="XIcon" class="w-5 h-5"></lucide-icon>
              </button>
            </div>
            <nav class="flex-1 p-3 space-y-1">
              @for (item of navItems; track item.route) {
                <a
                  [routerLink]="item.route"
                  routerLinkActive="bg-[var(--ab-accent-subtle)] text-[var(--ab-accent)] font-medium"
                  [routerLinkActiveOptions]="{ exact: item.exact }"
                  (click)="mobileMenuOpen.set(false)"
                  class="flex items-center gap-3 px-3 py-2.5 rounded text-sm text-[var(--ab-text-secondary)]"
                >
                  <lucide-icon [img]="item.icon" class="w-4 h-4"></lucide-icon>
                  <span>{{ item.label }}</span>
                </a>
              }
            </nav>
            <div class="p-3 border-t border-[var(--ab-border)]">
              <button type="button" class="ab-btn w-full text-xs" (click)="onLogout()">Sign Out</button>
            </div>
          </aside>
        </div>
      }

      <!-- Main Column -->
      <div class="flex-1 min-w-0 flex flex-col">
        <!-- Top Bar -->
        <header class="h-12 px-3 sm:px-5 border-b border-[var(--ab-border)] bg-[var(--ab-bg-surface)] flex items-center justify-between gap-2 sticky top-0 z-20">
          <div class="flex items-center gap-2 min-w-0">
            <button
              type="button"
              class="lg:hidden p-1.5 rounded hover:bg-[var(--ab-bg-subtle)]"
              (click)="mobileMenuOpen.set(true)"
              aria-label="Open menu"
            >
              <lucide-icon [img]="MenuIcon" class="w-4 h-4"></lucide-icon>
            </button>

            <button
              type="button"
              (click)="openCommandPalette()"
              class="flex items-center gap-2 px-2.5 py-1 rounded border border-[var(--ab-border)] bg-[var(--ab-bg-canvas)] text-xs text-[var(--ab-text-muted)] hover:border-[var(--ab-border-strong)] min-w-[140px] sm:min-w-[240px]"
              aria-label="Search or open command palette"
            >
              <lucide-icon [img]="SearchIcon" class="w-3.5 h-3.5 shrink-0"></lucide-icon>
              <span class="truncate">Search problems, patterns...</span>
              <kbd class="hidden sm:inline-flex ml-auto items-center gap-0.5 px-1.5 py-0.5 text-[10px] rounded bg-[var(--ab-bg-subtle)] border border-[var(--ab-border)]">
                <lucide-icon [img]="CommandIcon" class="w-2.5 h-2.5"></lucide-icon>K
              </kbd>
            </button>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            @if (!api.isOnline()) {
              <span class="ab-badge ab-badge-amber" title="Working offline; changes queued safely">
                <lucide-icon [img]="WifiOffIcon" class="w-3 h-3"></lucide-icon>
                Offline ({{ api.pendingOfflineCount() }})
              </span>
            }

            @if (api.syncNotice(); as notice) {
              <span class="ab-badge ab-badge-emerald hidden sm:inline-flex">{{ notice }}</span>
            }

            <!-- Focus Timer Pill -->
            <div class="hidden sm:flex items-center gap-1.5 px-2 py-1 rounded border border-[var(--ab-border)] bg-[var(--ab-bg-canvas)] text-xs font-mono">
              <lucide-icon [img]="TimerIcon" class="w-3.5 h-3.5 text-[var(--ab-emerald)]"></lucide-icon>
              <span>{{ timer.formatted() }}</span>
              @if (timer.running()) {
                <button type="button" (click)="timer.pause()" aria-label="Pause focus timer" class="hover:text-[var(--ab-amber)]">
                  <lucide-icon [img]="PauseIcon" class="w-3 h-3"></lucide-icon>
                </button>
              } @else {
                <button type="button" (click)="timer.start()" aria-label="Start focus timer" class="hover:text-[var(--ab-emerald)]">
                  <lucide-icon [img]="PlayIcon" class="w-3 h-3"></lucide-icon>
                </button>
              }
            </div>

            <!-- Theme Toggle -->
            <button
              type="button"
              class="p-1.5 rounded border border-[var(--ab-border)] hover:bg-[var(--ab-bg-subtle)]"
              (click)="theme.toggleTwoState()"
              [attr.aria-label]="'Switch to ' + (theme.resolvedTheme() === 'dark' ? 'light' : 'dark') + ' theme'"
              title="Toggle light/dark theme"
            >
              @if (theme.resolvedTheme() === 'dark') {
                <lucide-icon [img]="SunIcon" class="w-4 h-4"></lucide-icon>
              } @else {
                <lucide-icon [img]="MoonIcon" class="w-4 h-4"></lucide-icon>
              }
            </button>
          </div>
        </header>

        <!-- Content Outlet -->
        <main class="flex-1 p-3 sm:p-5 max-w-[1440px] w-full mx-auto">
          <ng-content></ng-content>
        </main>

        <footer class="px-5 py-3 border-t border-[var(--ab-border)] text-[11px] text-[var(--ab-text-muted)] flex flex-wrap items-center justify-between gap-2">
          <span>Abhyas — Master the pattern. Master the problem.</span>
          <span>
            Engineered by
            <a href="https://axvrma.com" target="_blank" rel="noopener noreferrer" class="underline hover:text-[var(--ab-text-primary)]">
              axvrma.com
            </a>
          </span>
        </footer>
      </div>
    </div>

    <!-- Command Palette Native Modal Dialog -->
    <dialog #cmdDialog aria-labelledby="cmd-title" closedby="any" (close)="onDialogClose()">
      <div class="p-4 space-y-3">
        <div class="flex items-center justify-between">
          <h1 id="cmd-title" class="text-sm font-semibold">Command Palette & Global Search</h1>
          <form method="dialog">
            <button value="close" class="text-xs text-[var(--ab-text-muted)] hover:text-[var(--ab-text-primary)]">Esc</button>
          </form>
        </div>

        <input
          #cmdInput
          type="search"
          autofocus
          class="ab-input"
          [(ngModel)]="searchQuery"
          (ngModelChange)="onSearchInput($event)"
          placeholder="Search 634+ problems, 28 patterns, concepts, or jump to route..."
          aria-label="Global search query"
        />

        @if (searchResults().length > 0) {
          <ul class="max-h-72 overflow-y-auto divide-y divide-[var(--ab-border)]">
            @for (res of searchResults(); track res.entityId) {
              <li>
                <button
                  type="button"
                  class="w-full text-left px-2.5 py-2 hover:bg-[var(--ab-bg-subtle)] flex items-center justify-between gap-2 text-xs"
                  (click)="navigateToSearchResult(res)"
                >
                  <span class="font-medium text-[var(--ab-text-primary)]">{{ res.title }}</span>
                  <span class="ab-badge">{{ res.entityType }} · {{ res.subtitle }}</span>
                </button>
              </li>
            }
          </ul>
        } @else if (searchQuery.trim().length > 0) {
          <p class="text-xs text-[var(--ab-text-muted)] py-2">No matches found for "{{ searchQuery }}".</p>
        } @else {
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
            @for (item of navItems; track item.route) {
              <button
                type="button"
                class="ab-btn justify-start text-xs"
                (click)="jumpTo(item.route)"
              >
                <lucide-icon [img]="item.icon" class="w-3.5 h-3.5"></lucide-icon>
                {{ item.label }}
              </button>
            }
          </div>
        }
      </div>
    </dialog>
  `,
})
export class ShellComponent {
  readonly api = inject(ApiService);
  readonly auth = inject(AuthService);
  readonly theme = inject(ThemeService);
  readonly timer = inject(FocusTimerService);
  private readonly router = inject(Router);

  @ViewChild('cmdDialog') cmdDialog?: ElementRef<HTMLDialogElement>;
  @ViewChild('cmdInput') cmdInput?: ElementRef<HTMLInputElement>;

  readonly sidebarCollapsed = signal(false);
  readonly mobileMenuOpen = signal(false);
  readonly searchResults = signal<Array<{ entityType: string; entityId: string; title: string; subtitle: string }>>([]);
  searchQuery = '';
  private searchDebounce: ReturnType<typeof setTimeout> | null = null;

  readonly MenuIcon = Menu;
  readonly SearchIcon = Search;
  readonly CommandIcon = Command;
  readonly SunIcon = Sun;
  readonly MoonIcon = Moon;
  readonly TimerIcon = Timer;
  readonly PlayIcon = Play;
  readonly PauseIcon = Pause;
  readonly LogOutIcon = LogOut;
  readonly WifiOffIcon = WifiOff;
  readonly XIcon = X;

  readonly navItems = [
    { label: 'Dashboard', route: '/', icon: LayoutDashboard, exact: true },
    { label: 'Roadmap', route: '/roadmap', icon: Map, exact: false },
    { label: 'Knowledge Base', route: '/knowledge', icon: BookOpen, exact: false },
    { label: 'Practice', route: '/practice', icon: Code2, exact: false },
    { label: 'Revision', route: '/revision', icon: RotateCcw, exact: false },
    { label: 'Interview', route: '/interview', icon: ShieldCheck, exact: false },
    { label: 'Analytics', route: '/analytics', icon: BarChart3, exact: false },
    { label: 'Settings', route: '/settings', icon: Settings, exact: false },
  ];

  @HostListener('window:keydown', ['$event'])
  handleShortcut(e: KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      this.openCommandPalette();
    }
  }

  openCommandPalette() {
    const dialog = this.cmdDialog?.nativeElement;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    setTimeout(() => this.cmdInput?.nativeElement.focus(), 20);
  }

  onDialogClose() {
    const dialog = this.cmdDialog?.nativeElement;
    if (dialog) dialog.returnValue = '';
  }

  onSearchInput(q: string) {
    if (this.searchDebounce) clearTimeout(this.searchDebounce);
    if (!q.trim()) {
      this.searchResults.set([]);
      return;
    }
    this.searchDebounce = setTimeout(async () => {
      try {
        const res = await this.api.get<{ results: Array<{ entityType: string; entityId: string; title: string; subtitle: string }> }>(
          `/api/knowledge/search?q=${encodeURIComponent(q)}`,
        );
        this.searchResults.set(res.results);
      } catch {
        this.searchResults.set([]);
      }
    }, 180);
  }

  navigateToSearchResult(res: { entityType: string; entityId: string }) {
    this.cmdDialog?.nativeElement.close();
    if (res.entityType === 'PROBLEM') void this.router.navigate(['/practice', res.entityId]);
    else if (res.entityType === 'PATTERN') void this.router.navigate(['/knowledge/patterns', res.entityId]);
    else if (res.entityType === 'CONCEPT') void this.router.navigate(['/knowledge/concepts', res.entityId]);
    else if (res.entityType === 'RESOURCE') void this.router.navigate(['/knowledge/resources']);
    else void this.router.navigate(['/revision']);
  }

  jumpTo(route: string) {
    this.cmdDialog?.nativeElement.close();
    void this.router.navigate([route]);
  }

  async onLogout() {
    await this.auth.logout();
  }
}
