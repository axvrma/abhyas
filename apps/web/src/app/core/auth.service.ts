import { Injectable, inject, signal } from '@angular/core';
import { ApiService } from './api.service';

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  email?: string | null;
  preferences?: {
    timezone: string;
    theme: 'system' | 'light' | 'dark';
    dailyStudyMinutes: number;
    selectedPlannerMode: string;
    preferredLanguage: string;
    offlineCacheEnabled: boolean;
    diagnosticCompleted: boolean;
    diagnosticRecommendedStart?: string | null;
  } | null;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiService);

  readonly loading = signal<boolean>(true);
  readonly initialized = signal<boolean>(false);
  readonly authenticated = signal<boolean>(false);
  readonly user = signal<AuthUser | null>(null);

  async checkStatus() {
    this.loading.set(true);
    try {
      const res = await this.api.get<{
        initialized: boolean;
        authenticated: boolean;
        csrfToken?: string;
        user: AuthUser | null;
      }>('/api/auth/status');
      this.initialized.set(res.initialized);
      this.authenticated.set(res.authenticated);
      this.user.set(res.user);
      if (res.csrfToken) this.api.setCsrfToken(res.csrfToken);
    } catch {
      this.authenticated.set(false);
    } finally {
      this.loading.set(false);
    }
  }

  async setup(payload: {
    username: string;
    displayName: string;
    password: string;
    email?: string;
    timezone?: string;
  }) {
    const res = await this.api.post<{ user: AuthUser; csrfToken: string }>('/api/auth/setup', payload);
    this.api.setCsrfToken(res.csrfToken);
    this.initialized.set(true);
    this.authenticated.set(true);
    this.user.set(res.user);
  }

  async login(payload: { username: string; password: string }) {
    const res = await this.api.post<{ user: AuthUser; csrfToken: string }>('/api/auth/login', payload);
    this.api.setCsrfToken(res.csrfToken);
    this.authenticated.set(true);
    this.user.set(res.user);
  }

  async logout() {
    await this.api.post('/api/auth/logout', {}).catch(() => undefined);
    this.api.clearOfflineDataOnLogout();
    this.authenticated.set(false);
    this.user.set(null);
  }
}
