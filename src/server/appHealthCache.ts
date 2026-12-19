import type { AppConversationService } from '../core/AppConversationService.js';

type Sample = { value: unknown; at: number; elapsedMs: number };

// One flight per component and service. The first caller can wait briefly for
// an initial sample. A slow disk never holds subsequent reads of a usable sample.
export class AppHealthSample {
  private current?: Sample;
  private pending?: Promise<void>;
  private grace?: Promise<void>;
  private retryAt = 0;
  private completedAt = 0;

  constructor(private readonly measure: () => Promise<unknown>, private readonly now = () => performance.now()) {}

  read(): Sample | undefined {
    const now = this.now();
    if (!this.pending && now >= this.retryAt) {
      // One deadline per measurement. Never attach another request to stuck I/O.
      let finish!: () => void;
      this.grace = new Promise<void>(resolve => { finish = resolve; });
      const timer = setTimeout(finish, 250);
      this.pending = new Promise<void>(resolve => setImmediate(resolve)).then(async () => {
        const start = this.now();
        try {
          const value = await this.measure();
          this.completedAt = this.now();
          this.current = { value, at: Date.now(), elapsedMs: this.completedAt - start };
          this.retryAt = this.now() + 30_000;
        } catch {
          // @silent-fallback-ok — diagnostics only. Keep the previous timestamp or omit the field.
          this.retryAt = this.now() + 5_000;
        } finally {
          clearTimeout(timer);
          finish();
          this.pending = undefined;
          this.grace = undefined;
        }
      });
    }
    return this.current && now - this.completedAt < 120_000 ? this.current : undefined;
  }

  warming(): Promise<void> | undefined {
    return this.read() ? undefined : this.grace;
  }
}

export function appHealthCache() {
  const services = new WeakMap<AppConversationService, Record<'appConversations' | 'appMedia', AppHealthSample>>();
  function samples(service: AppConversationService) {
    let pair = services.get(service);
    if (!pair) {
      pair = {
        appConversations: new AppHealthSample(() => service.store.healthAsync()),
        appMedia: new AppHealthSample(() => service.media.healthAsync()),
      };
      services.set(service, pair);
    }
    return pair;
  }
  return {
    async warm(service: AppConversationService) {
      const pending = Object.values(samples(service)).map(s => s.warming()).filter(Boolean);
      await Promise.all(pending);
    },
    snapshot(service: AppConversationService) {
      const fields: Record<string, unknown> = {};
      const timings: Record<string, unknown> = {};
      for (const [name, sample] of Object.entries(samples(service))) {
        const row = sample.read();
        if (!row) continue;
        fields[name] = row.value;
        timings[name] = { at: row.at, elapsedMs: row.elapsedMs };
      }
      return { ...fields, appHealthSamples: timings };
    },
  };
}
