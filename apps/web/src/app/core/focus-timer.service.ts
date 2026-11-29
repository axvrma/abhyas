import { Injectable, computed, inject, signal } from '@angular/core';
import { ApiService } from './api.service';

@Injectable({ providedIn: 'root' })
export class FocusTimerService {
  private readonly api = inject(ApiService);
  private intervalId: ReturnType<typeof setInterval> | null = null;

  readonly sessionId = signal<string | null>(null);
  readonly running = signal<boolean>(false);
  readonly elapsedSeconds = signal<number>(0);
  readonly label = signal<string>('Focus Timer');

  readonly formatted = computed(() => {
    const total = this.elapsedSeconds();
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  });

  start(label = 'Study Session', dailyPlanId?: string, plannedMinutes = 90) {
    this.label.set(label);
    if (!this.sessionId()) {
      void this.api
        .post<{ id: string }>('/api/planner/sessions/start', { dailyPlanId, plannedMinutes })
        .then((res) => this.sessionId.set(res.id))
        .catch(() => undefined);
    } else {
      void this.api.post(`/api/planner/sessions/${this.sessionId()}/resume`, {}).catch(() => undefined);
    }
    this.running.set(true);
    this.ensureTick();
  }

  pause() {
    this.running.set(false);
    this.clearTick();
    if (this.sessionId()) {
      void this.api
        .post(`/api/planner/sessions/${this.sessionId()}/pause`, {
          elapsedSeconds: this.elapsedSeconds(),
        })
        .catch(() => undefined);
    }
  }

  async complete(reflection?: string) {
    this.running.set(false);
    this.clearTick();
    if (this.sessionId()) {
      await this.api
        .post(`/api/planner/sessions/${this.sessionId()}/complete`, {
          elapsedSeconds: this.elapsedSeconds(),
          reflection,
        })
        .catch(() => undefined);
    }
    this.sessionId.set(null);
    this.elapsedSeconds.set(0);
  }

  reset() {
    this.running.set(false);
    this.clearTick();
    this.elapsedSeconds.set(0);
    this.sessionId.set(null);
  }

  private ensureTick() {
    this.clearTick();
    this.intervalId = setInterval(() => {
      if (this.running()) this.elapsedSeconds.update((v) => v + 1);
    }, 1000);
  }

  private clearTick() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }
}
