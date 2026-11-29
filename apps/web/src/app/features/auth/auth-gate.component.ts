import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'ab-auth-gate',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="min-h-screen flex items-center justify-center p-4 bg-[var(--ab-bg-canvas)]">
      <div class="w-full max-w-md ab-card p-6 space-y-5">
        <div class="flex items-center gap-3">
          <img src="/favicon.svg" alt="Abhyas logo" width="36" height="36" class="w-9 h-9" />
          <div>
            <h1 class="text-lg font-semibold tracking-tight">Abhyas</h1>
            <p class="text-xs text-[var(--ab-text-muted)]">Master the pattern. Master the problem.</p>
          </div>
        </div>

        @if (!auth.initialized()) {
          <div class="space-y-1">
            <h2 class="text-sm font-semibold">First-Run Owner Account Setup</h2>
            <p class="text-xs text-[var(--ab-text-secondary)]">
              Create your private single-user account. Public registration is disabled once initialized.
            </p>
          </div>

          <form (ngSubmit)="submitSetup()" class="space-y-3">
            <div>
              <label for="setup-user" class="block text-xs font-medium mb-1">Username</label>
              <input id="setup-user" class="ab-input" name="username" [(ngModel)]="username" required placeholder="axvrma" />
            </div>
            <div>
              <label for="setup-name" class="block text-xs font-medium mb-1">Display Name</label>
              <input id="setup-name" class="ab-input" name="displayName" [(ngModel)]="displayName" required placeholder="Akash Verma" />
            </div>
            <div>
              <label for="setup-tz" class="block text-xs font-medium mb-1">Timezone</label>
              <input id="setup-tz" class="ab-input" name="timezone" [(ngModel)]="timezone" required />
            </div>
            <div>
              <label for="setup-pass" class="block text-xs font-medium mb-1">Password (min 10 chars)</label>
              <input id="setup-pass" type="password" class="ab-input" name="password" [(ngModel)]="password" minlength="10" required />
            </div>

            @if (error()) {
              <div class="p-2.5 rounded text-xs ab-badge-red">{{ error() }}</div>
            }

            <button type="submit" class="ab-btn ab-btn-primary w-full" [disabled]="submitting()">
              {{ submitting() ? 'Creating Account...' : 'Initialize Abhyas Workspace' }}
            </button>
          </form>
        } @else {
          <div class="space-y-1">
            <h2 class="text-sm font-semibold">Sign in to Abhyas</h2>
            <p class="text-xs text-[var(--ab-text-secondary)]">Discipline over motivation. Mastery over completion.</p>
          </div>

          <form (ngSubmit)="submitLogin()" class="space-y-3">
            <div>
              <label for="login-user" class="block text-xs font-medium mb-1">Username</label>
              <input id="login-user" class="ab-input" name="username" [(ngModel)]="username" required autocomplete="username" />
            </div>
            <div>
              <label for="login-pass" class="block text-xs font-medium mb-1">Password</label>
              <input id="login-pass" type="password" class="ab-input" name="password" [(ngModel)]="password" required autocomplete="current-password" />
            </div>

            @if (error()) {
              <div class="p-2.5 rounded text-xs ab-badge-red">{{ error() }}</div>
            }

            <button type="submit" class="ab-btn ab-btn-primary w-full" [disabled]="submitting()">
              {{ submitting() ? 'Signing In...' : 'Sign In' }}
            </button>
          </form>
        }

        <div class="pt-3 border-t border-[var(--ab-border)] text-[11px] text-[var(--ab-text-muted)] flex justify-between">
          <span>Private Self-Hosted Instance</span>
          <a href="https://axvrma.com" target="_blank" rel="noopener noreferrer" class="underline">axvrma.com</a>
        </div>
      </div>
    </div>
  `,
})
export class AuthGateComponent {
  readonly auth = inject(AuthService);
  username = '';
  displayName = '';
  timezone = 'Asia/Kolkata';
  password = '';
  readonly submitting = signal(false);
  readonly error = signal<string | null>(null);

  async submitSetup() {
    this.error.set(null);
    this.submitting.set(true);
    try {
      await this.auth.setup({
        username: this.username,
        displayName: this.displayName || this.username,
        password: this.password,
        timezone: this.timezone,
      });
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'Setup failed');
    } finally {
      this.submitting.set(false);
    }
  }

  async submitLogin() {
    this.error.set(null);
    this.submitting.set(true);
    try {
      await this.auth.login({ username: this.username, password: this.password });
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'Login failed');
    } finally {
      this.submitting.set(false);
    }
  }
}
