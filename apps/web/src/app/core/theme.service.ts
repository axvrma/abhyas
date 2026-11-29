import { Injectable, signal } from '@angular/core';
import { ThemePreference } from '@abhyas/shared-types';

const STORAGE_KEY = 'color-scheme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly preference = signal<ThemePreference>(this.readInitial());
  readonly systemDark = signal<boolean>(
    typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches,
  );

  constructor() {
    if (typeof window !== 'undefined') {
      const mql = window.matchMedia('(prefers-color-scheme: dark)');
      mql.addEventListener('change', (e) => {
        this.systemDark.set(e.matches);
      });
      window.addEventListener('storage', (e) => {
        if (e.key === STORAGE_KEY) {
          const val = (e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : 'system') as ThemePreference;
          this.preference.set(val);
          this.applyMeta(val);
        }
      });
      this.applyMeta(this.preference());
    }
  }

  resolvedTheme(): 'light' | 'dark' {
    const pref = this.preference();
    if (pref === 'light' || pref === 'dark') return pref;
    return this.systemDark() ? 'dark' : 'light';
  }

  setPreference(pref: ThemePreference) {
    this.preference.set(pref);
    try {
      if (pref === 'system') localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, pref);
    } catch {
      // ignore storage blocked
    }
    this.applyMeta(pref);
  }

  toggleTwoState() {
    const currentRendered = this.resolvedTheme();
    const target = currentRendered === 'dark' ? 'light' : 'dark';
    const sysRendered = this.systemDark() ? 'dark' : 'light';
    if (target === sysRendered) {
      this.setPreference('system');
    } else {
      this.setPreference(target);
    }
  }

  private readInitial(): ThemePreference {
    try {
      const val = localStorage.getItem(STORAGE_KEY);
      if (val === 'light' || val === 'dark') return val;
    } catch {
      // ignore
    }
    return 'system';
  }

  private applyMeta(pref: ThemePreference) {
    if (typeof document === 'undefined') return;
    const scheme = pref === 'system' ? 'light dark' : pref;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if (meta) {
      meta.content = scheme;
    }
    document.documentElement.style.colorScheme = scheme;
  }
}
