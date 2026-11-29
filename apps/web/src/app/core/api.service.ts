import { Injectable, signal } from '@angular/core';

export interface OfflineQueuedMutation {
  id: string;
  url: string;
  method: 'POST' | 'PUT' | 'PATCH';
  body: unknown;
  createdAt: string;
}

const OFFLINE_QUEUE_KEY = 'abhyas_offline_queue_v1';

@Injectable({ providedIn: 'root' })
export class ApiService {
  readonly isOnline = signal<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  readonly pendingOfflineCount = signal<number>(this.readQueue().length);
  readonly syncNotice = signal<string | null>(null);
  private csrfTokenCache: string | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.isOnline.set(true);
        void this.flushOfflineQueue();
      });
      window.addEventListener('offline', () => {
        this.isOnline.set(false);
      });
    }
  }

  setCsrfToken(token: string | null) {
    this.csrfTokenCache = token;
  }

  private getCsrfToken(): string {
    if (this.csrfTokenCache) return this.csrfTokenCache;
    if (typeof document === 'undefined') return '';
    const match = document.cookie.match(/(?:^|;\s*)abhyas_csrf=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : '';
  }

  async get<T>(url: string): Promise<T> {
    const resp = await fetch(url, { credentials: 'include' });
    if (!resp.ok) throw await this.buildError(resp);
    return (await resp.json()) as T;
  }

  async post<T>(url: string, body: unknown = {}, queueableOffline = false): Promise<T> {
    return this.mutate<T>('POST', url, body, queueableOffline);
  }

  async put<T>(url: string, body: unknown = {}, queueableOffline = false): Promise<T> {
    return this.mutate<T>('PUT', url, body, queueableOffline);
  }

  async patch<T>(url: string, body: unknown = {}, queueableOffline = false): Promise<T> {
    return this.mutate<T>('PATCH', url, body, queueableOffline);
  }

  async delete<T>(url: string): Promise<T> {
    return this.mutate<T>('DELETE', url, undefined, false);
  }

  async uploadForm<T>(url: string, formData: FormData): Promise<T> {
    const resp = await fetch(url, {
      method: 'POST',
      credentials: 'include',
      headers: { 'x-csrf-token': this.getCsrfToken() },
      body: formData,
    });
    if (!resp.ok) throw await this.buildError(resp);
    return (await resp.json()) as T;
  }

  async flushOfflineQueue() {
    const queue = this.readQueue();
    if (queue.length === 0 || !this.isOnline()) return;

    const remaining: OfflineQueuedMutation[] = [];
    let synced = 0;
    for (const item of queue) {
      try {
        const resp = await fetch(item.url, {
          method: item.method,
          credentials: 'include',
          headers: {
            'content-type': 'application/json',
            'x-csrf-token': this.getCsrfToken(),
          },
          body: JSON.stringify(item.body),
        });
        if (resp.ok) synced++;
        else if (resp.status >= 500) remaining.push(item);
      } catch {
        remaining.push(item);
      }
    }
    this.writeQueue(remaining);
    if (synced > 0) {
      this.syncNotice.set(`Synced ${synced} offline update(s) safely.`);
      setTimeout(() => this.syncNotice.set(null), 5000);
    }
  }

  clearOfflineDataOnLogout() {
    try {
      localStorage.removeItem(OFFLINE_QUEUE_KEY);
      this.pendingOfflineCount.set(0);
      this.csrfTokenCache = null;
      if ('caches' in window) {
        void caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))));
      }
    } catch {
      // ignore
    }
  }

  private async mutate<T>(
    method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    url: string,
    body: unknown,
    queueableOffline: boolean,
  ): Promise<T> {
    if (!this.isOnline() && queueableOffline && method !== 'DELETE') {
      const queue = this.readQueue();
      queue.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        url,
        method,
        body,
        createdAt: new Date().toISOString(),
      });
      this.writeQueue(queue);
      return { queuedOffline: true } as T;
    }

    const headers: Record<string, string> = {
      'x-csrf-token': this.getCsrfToken(),
    };
    if (body !== undefined) headers['content-type'] = 'application/json';

    const resp = await fetch(url, {
      method,
      credentials: 'include',
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (!resp.ok) throw await this.buildError(resp);
    return (await resp.json()) as T;
  }

  private readQueue(): OfflineQueuedMutation[] {
    try {
      const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
      return raw ? (JSON.parse(raw) as OfflineQueuedMutation[]) : [];
    } catch {
      return [];
    }
  }

  private writeQueue(items: OfflineQueuedMutation[]) {
    try {
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items));
      this.pendingOfflineCount.set(items.length);
    } catch {
      // ignore
    }
  }

  private async buildError(resp: Response): Promise<Error> {
    try {
      const data = (await resp.json()) as { message?: string | string[] };
      const msg = Array.isArray(data.message) ? data.message.join(', ') : data.message;
      return new Error(msg || `HTTP ${resp.status}`);
    } catch {
      return new Error(`HTTP ${resp.status}`);
    }
  }
}
