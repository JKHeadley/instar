/**
 * F5 — SpawnCapIntelligenceProvider lane resolution + lane-aware ingress
 * (docs/specs/spawn-cap-interactive-priority.md §A/§B).
 *
 * Locks: the structural allowlist (a non-allowlisted `lane:'interactive'` — e.g. the
 * CoherenceReviewer fan-out — is DOWNGRADED to background); byte-identical ingress when
 * the feature is OFF; the interactive fast-path reaching the reserve; and the lane
 * actually flowing into `semaphore.acquire`.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  SpawnCapIntelligenceProvider,
  INTERACTIVE_LANE_ALLOWLIST,
  LlmCapacityUnavailableError,
  isCapacityUnavailable,
  _resetSpawnPollersForTest,
} from '../../src/core/SpawnCapIntelligenceProvider.js';
import type { IntelligenceProvider, IntelligenceOptions } from '../../src/core/types.js';

/** A fake semaphore recording the lane passed to acquire(). */
function fakeSemaphore(opts: { enabled: boolean; admit?: (lane: string) => boolean }) {
  const calls: Array<{ id: string; lane: string }> = [];
  return {
    calls,
    acquire(id: string, lane: string = 'background') {
      calls.push({ id, lane });
      return opts.admit ? opts.admit(lane) : true;
    },
    release() {},
    interactivePriorityEnabled() {
      return opts.enabled;
    },
  };
}

const inner: IntelligenceProvider = { evaluate: async () => 'OK' };
const attr = (component: string, lane?: 'interactive' | 'background'): IntelligenceOptions => ({
  attribution: { component, gating: true, ...(lane ? { lane } : {}) },
});

beforeEach(() => _resetSpawnPollersForTest());

describe('SpawnCapIntelligenceProvider — F5 lane resolution', () => {
  it('allowlist: MessagingToneGate + lane:interactive → acquires on the interactive lane', async () => {
    const sem = fakeSemaphore({ enabled: true });
    const p = new SpawnCapIntelligenceProvider(inner, { semaphore: sem as never });
    await p.evaluate('x', attr('MessagingToneGate', 'interactive'));
    expect(sem.calls[0].lane).toBe('interactive');
  });

  it('allowlist DOWNGRADE: CoherenceReviewer tagged interactive → background (the fan-out cannot grab the reserve)', async () => {
    const sem = fakeSemaphore({ enabled: true });
    const p = new SpawnCapIntelligenceProvider(inner, { semaphore: sem as never });
    await p.evaluate('x', attr('CoherenceReviewer', 'interactive'));
    expect(sem.calls[0].lane).toBe('background');
  });

  it('feature OFF: even an allowlisted interactive tag resolves to background (byte-identical)', async () => {
    const sem = fakeSemaphore({ enabled: false });
    const p = new SpawnCapIntelligenceProvider(inner, { semaphore: sem as never });
    await p.evaluate('x', attr('MessagingToneGate', 'interactive'));
    expect(sem.calls[0].lane).toBe('background');
  });

  it('no lane tag → background', async () => {
    const sem = fakeSemaphore({ enabled: true });
    const p = new SpawnCapIntelligenceProvider(inner, { semaphore: sem as never });
    await p.evaluate('x', attr('MessagingToneGate'));
    expect(sem.calls[0].lane).toBe('background');
  });

  it('the allowlist is exactly {MessagingToneGate, MessageSentinel} (membership cannot silently grow)', () => {
    expect([...INTERACTIVE_LANE_ALLOWLIST].sort()).toEqual(['MessageSentinel', 'MessagingToneGate']);
  });

  it('interactive fast-path: an immediately-available reserve admits WITHOUT entering the waiters loop', async () => {
    // admit interactive immediately → fast-path returns; never increments pollers.
    const sem = fakeSemaphore({ enabled: true, admit: (lane) => lane === 'interactive' });
    const p = new SpawnCapIntelligenceProvider(inner, { semaphore: sem as never, waitersMax: 2, interactiveWaiters: 1 });
    const out = await p.evaluate('x', attr('MessagingToneGate', 'interactive'));
    expect(out).toBe('OK');
    expect(sem.calls[0].lane).toBe('interactive');
  });

  it('a saturated interactive call still fails CLOSED (typed shed) — reserve does not mean never-sheds', async () => {
    const sem = fakeSemaphore({ enabled: true, admit: () => false }); // never admits
    const p = new SpawnCapIntelligenceProvider(inner, {
      semaphore: sem as never,
      waitersMax: 4,
      acquireMs: 5,
      pollIntervalMs: 1,
      sleep: () => Promise.resolve(),
    });
    const err = await p.evaluate('x', attr('MessagingToneGate', 'interactive')).catch((e) => e);
    expect(isCapacityUnavailable(err)).toBe(true);
  });
});

describe('SpawnCapIntelligenceProvider — D2 the shed says why (host-wide-spawn-cap)', () => {
  /** A semaphore with the reasoned form and the lock-free reads the detail needs. */
  function reasonedSemaphore(refusal: 'cap-full' | 'lock-timeout' | 'recount', holders: Array<{ lane: 'interactive' | 'background' }>) {
    const tried: string[] = [];
    return {
      tried,
      acquire() { throw new Error('acquire() must not be used when tryAcquire() exists'); },
      tryAcquire(_id: string, lane: string = 'background') { tried.push(lane); return { ok: false, reason: refusal }; },
      release() {},
      interactivePriorityEnabled() { return true; },
      listHolders() { return holders.map((h, i) => ({ id: `h${i}`, pid: 1, hostname: 'x', heartbeat: 0, lane: h.lane })); },
      sharedView() { return { effectiveCap: 14, effectiveCapSource: 'declarations' }; },
      peek() { return { cap: 14 }; },
    };
  }
  const slow = { acquireMs: 5, pollIntervalMs: 1, sleep: () => Promise.resolve() };

  it('prefers tryAcquire() and carries its refusal, the counts and the template line', async () => {
    const sem = reasonedSemaphore('cap-full', [...Array(12)].map(() => ({ lane: 'background' as const })).concat([{ lane: 'interactive' }, { lane: 'interactive' }]));
    const p = new SpawnCapIntelligenceProvider(inner, { semaphore: sem as never, waitersMax: 4, ...slow });
    const err = await p.evaluate('x', attr('MessagingToneGate', 'interactive')).catch((e) => e);
    expect(isCapacityUnavailable(err)).toBe(true);
    const e = err as LlmCapacityUnavailableError;
    expect(e.reason).toBe('acquire-timeout');
    expect(e.detail).toMatchObject({ lane: 'interactive', refusal: 'cap-full', liveBackground: 12, liveInteractive: 2, effectiveCap: 14, effectiveCapSource: 'declarations' });
    expect(e.message).toMatch(/^waited \d+ s for a spawn slot: cap-full; 14 of 14 slots held, 12 by background work$/);
    expect(sem.tried[0]).toBe('interactive'); // the reasoned form received the lane
  });

  it('a lock timeout is reported as lock-timeout, not as a full cap', async () => {
    const sem = reasonedSemaphore('lock-timeout', [{ lane: 'background' }]);
    const p = new SpawnCapIntelligenceProvider(inner, { semaphore: sem as never, waitersMax: 4, ...slow });
    const err = (await p.evaluate('x', attr('MessagingToneGate')).catch((e) => e)) as LlmCapacityUnavailableError;
    expect(err.detail?.refusal).toBe('lock-timeout');
    expect(err.message).toContain(': lock-timeout; 1 of 14 slots held, 1 by background work');
  });

  it('the waiters bound sheds with refusal waiters-full and the same counts', async () => {
    const sem = reasonedSemaphore('cap-full', [{ lane: 'background' }]);
    const p = new SpawnCapIntelligenceProvider(inner, { semaphore: sem as never, waitersMax: 0, ...slow });
    const err = (await p.evaluate('x', attr('MessagingToneGate')).catch((e) => e)) as LlmCapacityUnavailableError;
    expect(err.reason).toBe('waiters-full');
    expect(err.detail?.refusal).toBe('waiters-full');
  });

  it('a semaphore without the reasoned form (an older double) still sheds, with no detail', async () => {
    const sem = fakeSemaphore({ enabled: true, admit: () => false });
    const p = new SpawnCapIntelligenceProvider(inner, { semaphore: sem as never, waitersMax: 4, ...slow });
    const err = (await p.evaluate('x', attr('MessagingToneGate')).catch((e) => e)) as LlmCapacityUnavailableError;
    expect(isCapacityUnavailable(err)).toBe(true);
    expect(err.detail).toBeUndefined();
    expect(err.message).toContain('host concurrent-spawn cap saturated');
  });
});
