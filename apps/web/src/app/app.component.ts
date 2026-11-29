import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterOutlet } from '@angular/router';
import { SwUpdate } from '@angular/service-worker';
import { AuthService } from './core/auth.service';
import { ThemeService } from './core/theme.service';
import { ShellComponent } from './shared/shell.component';
import { AuthGateComponent } from './features/auth/auth-gate.component';

@Component({
  selector: 'ab-root',
  standalone: true,
  imports: [CommonModule, RouterOutlet, ShellComponent, AuthGateComponent],
  template: `
    @if (updateAvailable()) {
      <div class="fixed bottom-4 right-4 z-50 ab-card p-3 flex items-center gap-3 text-xs shadow-lg">
        <span>A new version of Abhyas is available.</span>
        <button type="button" class="ab-btn ab-btn-primary text-xs" (click)="reloadApp()">Update</button>
      </div>
    }

    @if (auth.loading()) {
      <div class="min-h-screen flex items-center justify-center text-xs text-[var(--ab-text-muted)]">
        Initializing Abhyas...
      </div>
    } @else if (!auth.authenticated()) {
      <ab-auth-gate></ab-auth-gate>
    } @else {
      <ab-shell>
        <router-outlet></router-outlet>
      </ab-shell>
    }
  `,
})
export class AppComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly theme = inject(ThemeService);
  private readonly swUpdate = inject(SwUpdate, { optional: true });
  readonly updateAvailable = signal(false);

  async ngOnInit() {
    void this.theme.resolvedTheme();
    await this.auth.checkStatus();

    if (this.swUpdate?.isEnabled) {
      this.swUpdate.versionUpdates.subscribe((evt) => {
        if (evt.type === 'VERSION_READY') {
          this.updateAvailable.set(true);
        }
      });
    }
  }

  reloadApp() {
    window.location.reload();
  }
}
