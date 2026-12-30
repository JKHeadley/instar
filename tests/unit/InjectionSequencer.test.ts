/**
 * CMT-2537: the per-pane FIFO that replaced the frozen-thread guarantee.
 */
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { InjectionSequencer } from '../../src/core/InjectionSequencer.js';

function deferred() {
  let resolve!: () => void;
  let reject!: (err: unknown) => void;
  const promise = new Promise<void>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

describe('InjectionSequencer', () => {
  it('runs an idle pane now, queues a busy one in order, and frees the pane after the tail', async () => {
    const seq = new InjectionSequencer();
    const log: string[] = [];
    const first = deferred();
    const r1 = seq.run('p', () => { log.push('head1'); return { value: 1, tail: first.promise.then(() => { log.push('tail1'); }) }; }, vi.fn());
    const r2 = seq.run('p', () => { log.push('head2'); return { value: 2 }; }, vi.fn());
    expect(r1).toEqual({ mode: 'now', value: 1 });
    expect(r2).toEqual({ mode: 'queued' });
    expect(log).toEqual(['head1']);
    expect(seq.isBusy('p')).toBe(true);
    first.resolve();
    await seq.drain('p');
    expect(log).toEqual(['head1', 'tail1', 'head2']);
    expect(seq.isBusy('p')).toBe(false);
  });

  it('a head that throws reaches the caller synchronously and leaves the pane free', () => {
    const seq = new InjectionSequencer();
    expect(() => seq.run('p', () => { throw new Error('tmux: no session'); }, vi.fn())).toThrow('tmux: no session');
    expect(seq.isBusy('p')).toBe(false);
    expect(seq.run('p', () => ({ value: 'ok' }), vi.fn())).toEqual({ mode: 'now', value: 'ok' });
  });

  it('a head that writes to its own pane queues behind itself instead of interleaving', async () => {
    const seq = new InjectionSequencer();
    const log: string[] = [];
    seq.run('p', () => {
      log.push('outer-start');
      const inner = seq.run('p', () => { log.push('inner'); return { value: 0 }; }, vi.fn());
      log.push(`inner-${inner.mode}`);
      log.push('outer-end');
      return { value: 0 };
    }, vi.fn());
    await seq.drain('p');
    expect(log).toEqual(['outer-start', 'inner-queued', 'outer-end', 'inner']);
  });

  it('refuses beyond the per-pane depth so the caller keeps custody', () => {
    const seq = new InjectionSequencer({ maxDepth: 2 });
    const hold = deferred();
    seq.run('p', () => ({ value: 0, tail: hold.promise }), vi.fn());
    expect(seq.run('p', () => ({ value: 1 }), vi.fn()).mode).toBe('queued');
    expect(seq.run('p', () => ({ value: 2 }), vi.fn()).mode).toBe('queued');
    expect(seq.run('p', () => ({ value: 3 }), vi.fn())).toEqual({ mode: 'refused', reason: 'pane-queue-full' });
    expect(seq.run('other', () => ({ value: 4 }), vi.fn())).toEqual({ mode: 'now', value: 4 });
    hold.resolve();
  });

  it('reports deferred errors and refusals, and a throwing reporter never breaks the chain', async () => {
    const seq = new InjectionSequencer();
    const hold = deferred();
    const errors: unknown[] = [];
    const values: unknown[] = [];
    const throwingReporter = (err: unknown) => { errors.push(err); throw new Error('reporter down'); };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    seq.run('p', () => ({ value: true, tail: hold.promise }), throwingReporter);
    seq.run('p', () => { throw new Error('paste failed'); }, throwingReporter);
    seq.run('p', () => ({ value: false }), throwingReporter, (v) => values.push(v));
    const ran = vi.fn(() => ({ value: true }));
    seq.run('p', ran, throwingReporter);
    hold.reject(new Error('enter failed'));
    await seq.drain('p');
    expect(errors.map((e) => (e as Error).message)).toEqual(['enter failed', 'paste failed']);
    expect(values).toEqual([false]);
    expect(ran).toHaveBeenCalledOnce();
    expect(seq.isBusy('p')).toBe(false);
    spy.mockRestore();
  });

  it('tells a queued step it is deferred, so it can re-check its pane', async () => {
    const seq = new InjectionSequencer();
    const hold = deferred();
    const seen: boolean[] = [];
    seq.run('p', (ctx) => { seen.push(ctx.deferred); return { value: 0, tail: hold.promise }; }, vi.fn());
    seq.run('p', (ctx) => { seen.push(ctx.deferred); return { value: 0 }; }, vi.fn());
    hold.resolve();
    await seq.drain('p');
    expect(seen).toEqual([false, true]);
  });

  it('drainAll waits for queues and reports panes still busy at the deadline', async () => {
    vi.useFakeTimers();
    onTestFinished(() => { vi.useRealTimers(); });
    const seq = new InjectionSequencer();
    const quick = deferred();
    const stuck = deferred();
    seq.run('a', () => ({ value: 0, tail: quick.promise }), vi.fn());
    seq.run('b', () => ({ value: 0, tail: stuck.promise }), vi.fn());
    setTimeout(() => quick.resolve(), 5);
    const drained = seq.drainAll(50);
    await vi.advanceTimersByTimeAsync(50);
    expect(await drained).toEqual(['b']);
    stuck.resolve();
    expect(await seq.drainAll(50)).toEqual([]);
  });

  it('drainAll also waits for a pane that starts writing while another drains', async () => {
    const seq = new InjectionSequencer();
    const a = deferred();
    const b = deferred();
    seq.run('a', () => ({ value: 0, tail: a.promise }), vi.fn());
    setTimeout(() => {
      seq.run('b', () => ({ value: 0, tail: b.promise }), vi.fn());
      a.resolve();
      setTimeout(() => b.resolve(), 10);
    }, 5);
    expect(await seq.drainAll(30_000)).toEqual([]); // ends as soon as both are done
  });

  it('after close (shutdown) refuses every new write, while accepted ones still finish', async () => {
    const seq = new InjectionSequencer();
    const hold = deferred();
    const ran = vi.fn(() => ({ value: 1 }));
    seq.run('p', () => ({ value: 0, tail: hold.promise }), vi.fn());
    expect(seq.run('p', ran, vi.fn()).mode).toBe('queued');
    seq.close();
    expect(seq.run('p', () => ({ value: 2 }), vi.fn())).toEqual({ mode: 'refused', reason: 'shutting-down' });
    expect(seq.run('idle', () => ({ value: 3 }), vi.fn())).toEqual({ mode: 'refused', reason: 'shutting-down' });
    hold.resolve();
    // A 5 s drain leaves room for one full submit before its deadline, so the queued step starts.
    expect(await seq.drainAll(5000)).toEqual([]);
    expect(ran).toHaveBeenCalledOnce();
  });

  it('after close, a queued step starts only while a full submit still fits before the drain deadline', async () => {
    vi.useFakeTimers();
    try {
      const seq = new InjectionSequencer();
      const errors: string[] = [];
      const onErr = (e: unknown) => errors.push((e as Error).message);
      const started: number[] = [];
      const submit = (n: number) => () => {
        started.push(n);
        return { value: n, tail: new Promise<void>((r) => setTimeout(r, 1800)) };
      };
      seq.run('p', submit(1), onErr);   // now
      seq.run('p', submit(2), onErr);   // queued
      seq.run('p', submit(3), onErr);   // queued
      seq.close();
      const draining = seq.drainAll(3000); // start cutoff = deadline - 2 s = t+1 s
      await vi.advanceTimersByTimeAsync(5000);
      await draining;
      // Step 2 would start at t+1.8 s, past the cutoff: neither 2 nor 3 starts.
      expect(started).toEqual([1]);
      expect(errors.every((m) => m.startsWith('shutting-down'))).toBe(true);
      expect(errors).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
