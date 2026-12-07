import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  INBOUND_PERSIST_DEBOUNCE_MS,
  MAX_ROWS,
  PENDING_MAX_AGE_MS,
  SwapContinuityPathError,
  SwapContinuityStore,
  UNCONFIRMED_AFTER_MS,
  startUnconfirmedTimer,
  type SwapContinuityRecordInput,
} from '../../src/core/SwapContinuityStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';

const dirs: string[] = [];
const stores: SwapContinuityStore[] = [];

afterEach(() => {
  for (const s of stores.splice(0)) {
    try { s.close(); } catch { /* dir may be gone */ }
  }
  for (const dir of dirs.splice(0)) {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'SwapContinuityStore.test cleanup' });
  }
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const T0 = Date.parse('2026-12-01T00:00:00Z');

function harness() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'swap-continuity-'));
  dirs.push(dir);
  const clock = { now: T0 };
  const create = () => {
    const s = new SwapContinuityStore({ stateDir: dir, now: () => clock.now });
    stores.push(s);
    return s;
  };
  const filePath = path.join(dir, 'state', 'swap-continuity.json');
  const readFile = () => JSON.parse(fs.readFileSync(filePath, 'utf8'));
  return { dir, clock, create, filePath, readFile };
}

function move(key: string, sessionName: string, movedAtMs: number, extra: Partial<SwapContinuityRecordInput> = {}): SwapContinuityRecordInput {
  return {
    key,
    sessionName,
    framework: 'codex-cli',
    resumeId: 'thread-1',
    sourceAccountId: 'acct-a',
    landedAccountId: 'acct-b',
    preStopSize: 100,
    preStopSha256: 'a'.repeat(64),
    movedAt: new Date(movedAtMs).toISOString(),
    ...extra,
  };
}

const noopConfirmer = () => undefined;

describe('SwapContinuityStore', () => {
  it('writes state/swap-continuity.json with mode 0600', () => {
    const h = harness();
    h.create().record(move('101', 's1', T0));
    expect(fs.statSync(h.filePath).mode & 0o777).toBe(0o600);
    expect(h.readFile().rows).toHaveLength(1);
  });

  it('rejects an account id that contains a path separator', () => {
    const h = harness();
    const s = h.create();
    expect(() => s.record(move('1', 's', T0, { sourceAccountId: '/Users/x/.claude-a' }))).toThrow(SwapContinuityPathError);
    expect(() => s.record(move('1', 's', T0, { landedAccountId: 'home/acct' }))).toThrow(SwapContinuityPathError);
    s.record(move('1', 's', T0));
    expect(() => s.update('1', 's', { landedAccountId: '~/.codex/b' })).toThrow(SwapContinuityPathError);
    expect(s.list().rows).toHaveLength(1);
  });

  it('persists rows across reconstruction', () => {
    const h = harness();
    h.create().record(move('7', 's7', T0));
    const again = h.create();
    expect(again.get('7', 's7')?.resumeId).toBe('thread-1');
  });

  it('confirmable:false rows never read unconfirmed and raise nothing', () => {
    const h = harness();
    const s = h.create();
    s.record(move('1', 's1', T0));
    expect(s.get('1', 's1')?.confirmable).toBe(false);
    s.noteInbound('1', T0 + 1000);
    h.clock.now = T0 + 10 * UNCONFIRMED_AFTER_MS;
    expect(s.list().rows[0].displayedState).toBe('pending');
    expect(s.checkUnconfirmed()).toEqual([]);
    // registering later does not make the old row confirmable
    s.registerContinuityConfirmer(noopConfirmer);
    expect(s.get('1', 's1')?.confirmable).toBe(false);
    expect(s.checkUnconfirmed()).toEqual([]);
    expect(s.list().counts.unconfirmed).toBe(0);
  });

  it('confirmable:false pending rows never age to unknown or report', () => {
    const h = harness();
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
    const s = h.create();
    s.record(move('1', 's1', T0));
    h.clock.now = T0 + PENDING_MAX_AGE_MS + 1;
    expect(s.list().rows[0].displayedState).toBe('pending');
    expect(report).not.toHaveBeenCalled();
  });

  it('rows recorded after a confirmer registers start confirmable', () => {
    const h = harness();
    const s = h.create();
    s.registerContinuityConfirmer(noopConfirmer);
    expect(s.hasConfirmer()).toBe(true);
    expect(s.record(move('1', 's1', T0)).confirmable).toBe(true);
  });

  it('a quiet 24-hour-old confirmable pending row stays pending', () => {
    const h = harness();
    const s = h.create();
    s.registerContinuityConfirmer(noopConfirmer);
    s.record(move('1', 's1', T0));
    h.clock.now = T0 + 24 * 60 * 60 * 1000;
    expect(s.list().rows[0].displayedState).toBe('pending');
    expect(s.checkUnconfirmed()).toEqual([]);
  });

  it('an inbound over an hour old with no confirmation reads unconfirmed (boundary: exactly 1h stays pending)', () => {
    const h = harness();
    const s = h.create();
    s.registerContinuityConfirmer(noopConfirmer);
    s.record(move('1', 's1', T0));
    const inbound = T0 + 5_000;
    s.noteInbound('1', inbound);
    h.clock.now = inbound + UNCONFIRMED_AFTER_MS;
    expect(s.list().rows[0].displayedState).toBe('pending');
    h.clock.now = inbound + UNCONFIRMED_AFTER_MS + 1;
    const l = s.list();
    expect(l.rows[0].displayedState).toBe('unconfirmed');
    expect(l.counts.unconfirmed).toBe(1);
    expect(l.counts.pending).toBe(0);
  });

  it('a resumed row never reads unconfirmed', () => {
    const h = harness();
    const s = h.create();
    s.registerContinuityConfirmer(noopConfirmer);
    s.record(move('1', 's1', T0));
    s.noteInbound('1', T0 + 1);
    s.update('1', 's1', { state: 'resumed' });
    h.clock.now = T0 + 2 * UNCONFIRMED_AFTER_MS;
    expect(s.list().rows[0].displayedState).toBe('resumed');
  });

  it('checkUnconfirmed returns one summary per check and lists each row once ever', () => {
    const h = harness();
    const s = h.create();
    s.registerContinuityConfirmer(noopConfirmer);
    s.record(move('1', 's1', T0));
    s.record(move('2', 's2', T0 + 1));
    s.record(move('3', 's3', T0 + 2));
    s.noteInbound('1', T0 + 10);
    s.noteInbound('2', T0 + 10);
    h.clock.now = T0 + UNCONFIRMED_AFTER_MS + 100;
    const first = s.checkUnconfirmed();
    expect(first.map((r) => r.key).sort()).toEqual(['1', '2']);
    expect(s.checkUnconfirmed()).toEqual([]);
    s.noteInbound('3', h.clock.now);
    h.clock.now += UNCONFIRMED_AFTER_MS + 1;
    const second = s.checkUnconfirmed();
    expect(second.map((r) => r.key)).toEqual(['3']);
    // listed-once survives a restart
    const again = h.create();
    again.registerContinuityConfirmer(noopConfirmer);
    expect(again.checkUnconfirmed()).toEqual([]);
  });

  it('startUnconfirmedTimer calls raise once per check with all new rows and skips empty checks', () => {
    vi.useFakeTimers();
    const h = harness();
    const s = h.create();
    s.registerContinuityConfirmer(noopConfirmer);
    s.record(move('1', 's1', T0));
    s.record(move('2', 's2', T0));
    s.noteInbound('1', T0 + 1);
    s.noteInbound('2', T0 + 1);
    const raise = vi.fn();
    const stop = startUnconfirmedTimer(s, raise, 1000);
    vi.advanceTimersByTime(1000); // clock not advanced yet: nothing due
    expect(raise).not.toHaveBeenCalled();
    h.clock.now = T0 + UNCONFIRMED_AFTER_MS + 2;
    vi.advanceTimersByTime(1000);
    expect(raise).toHaveBeenCalledTimes(1);
    expect(raise.mock.calls[0][0]).toHaveLength(2);
    vi.advanceTimersByTime(5000);
    expect(raise).toHaveBeenCalledTimes(1);
    stop();
  });

  it('startUnconfirmedTimer raises nothing without a confirmer', () => {
    vi.useFakeTimers();
    const h = harness();
    const s = h.create();
    s.record(move('1', 's1', T0));
    s.noteInbound('1', T0 + 1);
    h.clock.now = T0 + 5 * UNCONFIRMED_AFTER_MS;
    const raise = vi.fn();
    const stop = startUnconfirmedTimer(s, raise, 1000);
    vi.advanceTimersByTime(3000);
    expect(raise).not.toHaveBeenCalled();
    stop();
  });

  it('noteInbound only acts on a key with a pending row', () => {
    const h = harness();
    const s = h.create();
    expect(s.noteInbound('nope', T0)).toBe(false);
    s.record(move('1', 's1', T0, { state: 'fresh' }));
    expect(s.noteInbound('1', T0 + 1)).toBe(false);
    s.record(move('2', 's2', T0));
    expect(s.noteInbound('2', T0 + 1)).toBe(true);
    expect(s.hasPending('2')).toBe(true);
  });

  it('noteInbound persists at most once a minute', () => {
    const h = harness();
    const s = h.create();
    s.record(move('1', 's1', T0));
    s.record(move('2', 's2', T0));
    // record() just persisted at T0, so this inbound is debounced
    h.clock.now = T0 + 1000;
    s.noteInbound('1', h.clock.now);
    expect(h.readFile().rows.find((r: { key: string }) => r.key === '1').lastInboundAt).toBeNull();
    h.clock.now = T0 + INBOUND_PERSIST_DEBOUNCE_MS - 1;
    s.noteInbound('2', h.clock.now);
    expect(h.readFile().rows.every((r: { lastInboundAt: string | null }) => r.lastInboundAt === null)).toBe(true);
    // in memory it is already visible
    expect(s.get('1', 's1')?.lastInboundAt).not.toBeNull();
    s.flush();
    expect(h.readFile().rows.every((r: { lastInboundAt: string | null }) => r.lastInboundAt !== null)).toBe(true);
  });

  it('noteInbound persists immediately once the debounce window has passed', () => {
    const h = harness();
    const s = h.create();
    s.record(move('1', 's1', T0));
    h.clock.now = T0 + INBOUND_PERSIST_DEBOUNCE_MS;
    s.noteInbound('1', h.clock.now);
    expect(h.readFile().rows[0].lastInboundAt).not.toBeNull();
  });

  it('noteInbound keeps the first inbound after the move', () => {
    const h = harness();
    const s = h.create();
    s.record(move('1', 's1', T0));
    s.noteInbound('1', T0 + 10);
    s.noteInbound('1', T0 + 99_999);
    expect(s.get('1', 's1')?.lastInboundAt).toBe(new Date(T0 + 10).toISOString());
  });

  it('holds exactly MAX_ROWS rows without evicting, and evicts the oldest resolved row first', () => {
    const h = harness();
    const s = h.create();
    s.registerContinuityConfirmer(noopConfirmer);
    for (let i = 0; i < MAX_ROWS; i++) {
      s.record(move(String(i), `s${i}`, T0 + i));
    }
    expect(s.list().rows).toHaveLength(MAX_ROWS);
    // make row 10 resolved; it is not the oldest overall but is the oldest resolved
    s.update('10', 's10', { state: 'fresh' });
    s.update('20', 's20', { state: 'resumed' });
    s.record(move('new', 'snew', T0 + MAX_ROWS));
    const l = s.list();
    expect(l.rows).toHaveLength(MAX_ROWS);
    expect(s.get('10', 's10')).toBeNull();
    expect(s.get('0', 's0')).not.toBeNull();
    expect(s.get('new', 'snew')).not.toBeNull();
    expect(l.evictedPending).toBe(0);
  });

  it('a confirmable:false row counts as resolved for eviction', () => {
    const h = harness();
    const s = h.create();
    for (let i = 0; i < MAX_ROWS; i++) {
      if (i === 5) s.registerContinuityConfirmer(noopConfirmer);
      s.record(move(String(i), `s${i}`, T0 + i));
    }
    // rows 0..4 are confirmable:false; next record evicts row 0 without counting
    s.record(move('new', 'snew', T0 + MAX_ROWS));
    expect(s.get('0', 's0')).toBeNull();
    expect(s.list().evictedPending).toBe(0);
  });

  it('evicts the oldest confirmable pending row and counts evictedPending when all are pending', () => {
    const h = harness();
    const s = h.create();
    s.registerContinuityConfirmer(noopConfirmer);
    for (let i = 0; i < MAX_ROWS; i++) s.record(move(String(i), `s${i}`, T0 + i));
    s.record(move('new', 'snew', T0 + MAX_ROWS));
    s.record(move('new2', 'snew2', T0 + MAX_ROWS + 1));
    const l = s.list();
    expect(l.rows).toHaveLength(MAX_ROWS);
    expect(s.get('0', 's0')).toBeNull();
    expect(s.get('1', 's1')).toBeNull();
    expect(s.get('2', 's2')).not.toBeNull();
    expect(l.evictedPending).toBe(2);
    expect(h.create().list().evictedPending).toBe(2);
  });

  it('a confirmable pending row older than 30 days becomes unknown with exactly one report (boundary: exactly 30d stays pending)', () => {
    const h = harness();
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
    const s = h.create();
    s.registerContinuityConfirmer(noopConfirmer);
    s.record(move('1', 's1', T0));
    h.clock.now = T0 + PENDING_MAX_AGE_MS;
    expect(s.list().rows[0].displayedState).toBe('pending');
    expect(report).not.toHaveBeenCalled();
    h.clock.now = T0 + PENDING_MAX_AGE_MS + 1;
    expect(s.list().rows[0].displayedState).toBe('unknown');
    s.list();
    s.checkUnconfirmed();
    expect(report).toHaveBeenCalledTimes(1);
    expect(report.mock.calls[0][0].feature).toBe('SwapContinuityStore');
    expect(h.readFile().rows[0].state).toBe('unknown');
  });

  it('list returns rows newest first with counts by displayed state and refusal counts', () => {
    const h = harness();
    const s = h.create();
    s.record(move('a', 'sa', T0));
    s.record(move('b', 'sb', T0 + 2, { state: 'fresh' }));
    s.record(move('c', 'sc', T0 + 1, { state: 'unknown' }));
    s.noteRefusal('placement-failed:timeout');
    s.noteRefusal('placement-failed:timeout');
    s.noteRefusal('deferred:busy-at-stop');
    const l = s.list();
    expect(l.rows.map((r) => r.key)).toEqual(['b', 'c', 'a']);
    expect(l.counts).toEqual({ pending: 1, resumed: 0, fresh: 1, unknown: 1, unconfirmed: 0 });
    expect(l.refusals).toEqual({ 'placement-failed:timeout': 2, 'deferred:busy-at-stop': 1 });
    expect(l.confirmerRegistered).toBe(false);
    expect(h.create().list().refusals['placement-failed:timeout']).toBe(2);
  });

  it('recording the same key and session again replaces the row instead of duplicating it', () => {
    const h = harness();
    const s = h.create();
    s.record(move('1', 's1', T0));
    s.record(move('1', 's1', T0 + 5, { resumeId: 'thread-2' }));
    expect(s.list().rows).toHaveLength(1);
    expect(s.get('1', 's1')?.resumeId).toBe('thread-2');
  });
});
