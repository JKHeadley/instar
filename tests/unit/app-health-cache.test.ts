import fs from 'node:fs';
import { AppConversationStore } from '../../src/core/AppConversationStore.js';
import { describe, expect, it, vi } from 'vitest';
import { AppHealthSample } from '../../src/server/appHealthCache.js';

describe('app storage sampling', () => {
  it('shares one refresh, returns the last sample and expires failed data', async () => {
    let now = 0;
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    try {
      const read = vi.fn().mockResolvedValueOnce(42).mockRejectedValue(new Error('disk busy'));
      const sample = new AppHealthSample(read, () => now);
      const initial = sample.warming();
      expect(sample.warming()).toBe(initial);
      expect(read).not.toHaveBeenCalled();
      await initial;
      now = 29_999;
      expect(sample.read()?.value).toBe(42);
      expect(read).toHaveBeenCalledTimes(1);
      now++;
      expect(sample.read()?.value).toBe(42);
      await new Promise<void>(resolve => setImmediate(resolve));
      expect(read).toHaveBeenCalledTimes(2);
      clock.mockReturnValue(5_000_000);
      expect(sample.read()?.at).toBe(1_000_000);
      clock.mockReturnValue(940_000);
      now = 119_999;
      expect(sample.read()?.value).toBe(42);
      now = 120_000;
      expect(sample.read()).toBeUndefined();
      await sample.warming();
      expect(sample.read()).toBeUndefined();
    } finally { clock.mockRestore(); }
  });

  it('shares one bounded wait even if a measurement never settles', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const measure = vi.fn(() => new Promise<never>(() => {}));
      const sample = new AppHealthSample(measure, () => 0);
      const first = sample.warming();
      await new Promise<void>(resolve => setImmediate(resolve));
      expect(measure).toHaveBeenCalledTimes(1);
      let done = false;
      void first!.then(() => { done = true; });
      await vi.advanceTimersByTimeAsync(249);
      expect(done).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(done).toBe(true);
      for (let i = 0; i < 100; i++) {
        expect(sample.warming()).toBe(first);
        await sample.warming();
      }
      expect(sample.read()).toBeUndefined();
      expect(measure).toHaveBeenCalledTimes(1);
    } finally { vi.useRealTimers(); }
  });

  it('drains the other metadata reads before reporting a failed batch', async () => {
    let release!: () => void;
    const held = new Promise<never>((_, reject) => { release = () => reject(new Error('second')); });
    const names = vi.spyOn(fs.promises, 'readdir').mockResolvedValueOnce(['a.jsonl', 'b.jsonl'] as never);
    const stats = vi.spyOn(fs.promises, 'lstat').mockRejectedValueOnce(new Error('first')).mockReturnValueOnce(held);
    try {
      let finished = false;
      const read = AppConversationStore.prototype.healthAsync.call({ dir: '/fixture' } as unknown as AppConversationStore)
        .catch((error: Error) => error.message).finally(() => { finished = true; });
      await new Promise<void>(resolve => setImmediate(resolve));
      expect(stats).toHaveBeenCalledTimes(2);
      expect(finished).toBe(false);
      release();
      expect(await read).toBe('first');
    } finally { release(); stats.mockRestore(); names.mockRestore(); }
  });
});
