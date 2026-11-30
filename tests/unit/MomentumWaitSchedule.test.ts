import { describe, it, expect } from 'vitest';
import { newSource, applyRead, readDue, judgeAllowed, clampRecheckAt, backoffMs, DEFAULT_WAIT_CHECK as C } from '../../src/core/MomentumWaitSchedule.js';

const T0 = 1_700_000_000_000;

describe('MomentumWaitSchedule', () => {
  it('reads every interval while healthy', () => {
    const s = applyRead(newSource('pr:1', T0), { kind: 'ok' }, T0, null).state;
    expect(s.nextReadAt).toBe(T0 + C.intervalMs);
    expect(readDue(s, T0 + C.intervalMs - 1, null)).toEqual({ due: false });
    expect(readDue(s, T0 + C.intervalMs, null)).toEqual({ due: true, mode: 'read' });
  });

  it('backs off by doubling, never past the ceiling', () => {
    expect(backoffMs(1, C)).toBe(C.intervalMs);
    expect(backoffMs(2, C)).toBe(C.intervalMs * 2);
    expect(backoffMs(50, C)).toBe(C.backoffCeilingMs);
  });

  it('the earliest recheckAt caps the backoff, but a stated retry time is a hard minimum', () => {
    let s = newSource('ci:1', T0);
    for (let i = 0; i < 4; i++) s = applyRead(s, { kind: 'failed' }, T0, null).state;
    const capped = applyRead(s, { kind: 'failed' }, T0, T0 + 60_000).state;
    expect(capped.nextReadAt).toBe(T0 + 60_000);
    const stated = applyRead(s, { kind: 'failed', statedRetryAt: T0 + 3_600_000 }, T0, T0 + 60_000).state;
    expect(stated.nextReadAt).toBe(T0 + 3_600_000);
    expect(readDue(stated, T0 + 120_000, T0 + 60_000)).toEqual({ due: false });
  });

  it('opens the breaker after the configured failures and notes the outage once', () => {
    let s = newSource('queue:1', T0);
    let notes = 0;
    for (let i = 0; i < C.breakerFailures + 3; i++) {
      const r = applyRead(s, { kind: 'failed' }, T0 + i, null);
      s = r.state;
      if (r.noteOutage) notes++;
    }
    expect(s.breakerOpen).toBe(true);
    expect(notes).toBe(1);
  });

  it('with the breaker open, reads only as one probe when a wait comes due, and never calls the judge', () => {
    let s = newSource('msg:1', T0);
    for (let i = 0; i < C.breakerFailures; i++) s = applyRead(s, { kind: 'failed' }, T0, null).state;
    expect(readDue(s, T0 + 10 * 3_600_000, null)).toEqual({ due: false });
    expect(readDue(s, T0 + 10, T0 + 5)).toEqual({ due: false }); // deadline due, but still inside the backoff gap
    expect(readDue(s, s.nextReadAt, T0 + 5)).toEqual({ due: true, mode: 'probe' });
    expect(judgeAllowed(s, T0)).toBe(false);
    // A failed probe keeps it open; a recovery closes it and resets the outage note.
    s = applyRead(s, { kind: 'failed' }, T0 + 10, null).state;
    expect(s.breakerOpen).toBe(true);
    s = applyRead(s, { kind: 'recovered' }, T0 + 20, null).state;
    expect(s).toMatchObject({ breakerOpen: false, consecutiveFailures: 0, outageNoted: false });
    expect(judgeAllowed(s, T0 + 20)).toBe(true);
  });

  it('a couldn’t-check judgment cannot pull recheckAt sooner than the backoff or a stated retry', () => {
    let s = newSource('pr:2', T0);
    for (let i = 0; i < 3; i++) s = applyRead(s, { kind: 'failed' }, T0, null).state;
    expect(clampRecheckAt(T0 + 1, s, T0)).toBe(T0 + backoffMs(3, C));
    const stated = applyRead(s, { kind: 'failed', statedRetryAt: T0 + 9_999_999 }, T0, null).state;
    expect(clampRecheckAt(T0 + 1, stated, T0)).toBe(T0 + 9_999_999);
  });

  it('an open breaker with a past deadline probes once per backoff gap, not every pass', () => {
    let s = newSource('pr:1', T0);
    for (let i = 0; i < C.breakerFailures; i++) s = applyRead(s, { kind: 'failed' }, T0, null).state;
    const deadline = T0 - 1; // already passed
    let probes = 0; let t = T0;
    for (let i = 0; i < 20; i++) { // 20 passes, 3 minutes apart = one hour
      if (readDue(s, t, deadline).due) { probes += 1; s = applyRead(s, { kind: 'failed' }, t, deadline).state; }
      t += C.intervalMs;
    }
    expect(probes).toBeLessThanOrEqual(3); // the 30-minute ceiling allows at most a couple in an hour
    expect(probes).toBeGreaterThanOrEqual(1);
  });
});

