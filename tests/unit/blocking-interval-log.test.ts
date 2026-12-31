/**
 * BlockingIntervalLog — freeze diagnosis (docs/specs/lease-git-off-event-loop.md §2.1).
 * Real module, fake clocks. Signal only: nothing here may change a verdict.
 */
import { getInitDefaults, getMigrationDefaults, applyDefaults } from '../../src/config/ConfigDefaults.js';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  configureBlockingIntervalLog, blockingStart, blockingEnd, recordBlocking, takeBlockingSnapshot,
  formatBlockingDiagnosis, withBlockingLabel, gitKind, isBlockingIntervalLogEnabled,
  __setBlockingClocks, __resetBlockingIntervalLog, __markProcessStartNow, RING_CAPACITY,
} from '../../src/core/BlockingIntervalLog.js';

let mono = 1_000_000;
let wall = Date.parse('2026-11-29T09:04:32Z');
const lines: string[] = [];

function advance(ms: number): void { mono += ms; wall += ms; }
function call(kind: Parameters<typeof blockingStart>[0], label: string, ms: number, outcome: 'ok' | 'error' = 'ok'): void {
  const t = blockingStart(kind, label);
  advance(ms);
  blockingEnd(t, outcome);
}

beforeEach(() => {
  __resetBlockingIntervalLog();
  lines.length = 0;
  mono = 1_000_000;
  wall = Date.parse('2026-11-29T09:04:32Z');
  __setBlockingClocks(() => mono, () => wall);
  configureBlockingIntervalLog({ enabled: true, log: (l) => lines.push(l) });
});
afterEach(() => __resetBlockingIntervalLog());

describe('BlockingIntervalLog', () => {
  it('is a no-op when the server setting is off', () => {
    configureBlockingIntervalLog({ enabled: false, log: (l) => lines.push(l) });
    expect(isBlockingIntervalLogEnabled()).toBe(false);
    expect(blockingStart('git-network', 'push x')).toBeNull();
    expect(recordBlocking('git-network', 'push x', () => 42)).toBe(42);
    expect(lines).toEqual([]);
  });

  it('a 44 s gap with a 40 s pull and a 2 s push is diagnosed by both callers, with the covered fraction', () => {
    takeBlockingSnapshot();
    call('git-network', 'pull lease', 40_000);
    advance(500);
    call('git-network', 'push lease', 2_000);
    advance(1_500);
    const snap = takeBlockingSnapshot();
    expect(Math.round(snap.windowMs)).toBe(44_000);
    expect(snap.entries.map((e) => e.label)).toEqual(['pull lease', 'push lease']);
    const line = formatBlockingDiagnosis(snap);
    expect(line).toContain('42000ms of 44000ms');
    expect(line).toContain('(95%; overlap, not proof of cause)');
    expect(line).toContain('git-network:pull lease 40000ms×1');
    expect(line).not.toContain('unattributed');
  });

  it('a run of 900 ms calls is counted and named by caller even though no single call is a named entry', () => {
    takeBlockingSnapshot();
    for (let i = 0; i < 30; i++) call('git-local', 'status lease.store', 900);
    advance(10_000);
    const snap = takeBlockingSnapshot();
    expect(snap.entries).toEqual([]);
    expect(formatBlockingDiagnosis(snap)).toContain('git-local:status lease.store 27000ms×30');
  });

  it('a gap with no recorded calls is reported as unattributed', () => {
    takeBlockingSnapshot();
    advance(44_000);
    const line = formatBlockingDiagnosis(takeBlockingSnapshot());
    expect(line).toContain('callers: none');
    expect(line).toContain('unattributed (CPU starvation, suspend, or synchronous work outside subprocess calls)');
  });

  it('a full ring counts dropped entries while the totals stay complete', () => {
    takeBlockingSnapshot();
    for (let i = 0; i < RING_CAPACITY + 3; i++) call('tmux', 'withSyncOp', 1_000);
    const snap = takeBlockingSnapshot();
    expect(snap.entries).toHaveLength(RING_CAPACITY);
    expect(snap.lostEntries).toBe(3);
    expect(snap.totals[0].count).toBe(RING_CAPACITY + 3);
    expect(formatBlockingDiagnosis(snap)).toContain('3 long-call entries dropped');
  });

  it('caller labels from withBlockingLabel prefix every recorded call inside them', () => {
    takeBlockingSnapshot();
    withBlockingLabel('lease.store', () => call('git-network', 'push src/core/GitSync.ts:gitExec', 1_200));
    const snap = takeBlockingSnapshot();
    expect(snap.entries[0].label).toBe('lease.store:push src/core/GitSync.ts:gitExec');
  });

  it('network calls log a start line before the call and an end line after; local calls only past 2 s', () => {
    call('git-network', 'push lease', 300);
    call('git-local', 'rev-parse x', 1_500);
    call('git-local', 'status y', 2_500, 'error');
    expect(lines).toEqual([
      '[blocking] start git-network push lease',
      '[blocking] end git-network push lease 300ms ok',
      '[blocking] end git-local status y 2500ms error',
    ]);
  });

  it('recordBlocking rethrows and still records the failed call', () => {
    takeBlockingSnapshot();
    expect(() => recordBlocking('git-network', 'fetch z', () => { advance(1_100); throw new Error('boom'); })).toThrow('boom');
    expect(takeBlockingSnapshot().entries[0].outcome).toBe('error');
  });

  it('a process that started inside the gap reports blocking-interval: unknown', () => {
    takeBlockingSnapshot();
    __markProcessStartNow();
    advance(30_000);
    expect(formatBlockingDiagnosis(takeBlockingSnapshot())).toContain('blocking-interval: unknown');
  });

  it('classifies network verbs', () => {
    expect(gitKind('push')).toBe('git-network');
    expect(gitKind('ls-remote')).toBe('git-network');
    expect(gitKind('rev-parse')).toBe('git-local');
  });
});

it('enables gap timing for new and updated servers while preserving explicit settings', () => {
  for (const kind of ['standalone', 'managed-project'] as const) {
    const fresh = getInitDefaults(kind);
    expect(fresh).toMatchObject({ monitoring: { blockingDiagnosis: true } });
    for (const choice of [undefined, false, true]) {
      const prior = choice === undefined ? {} : { blockingDiagnosis: choice };
      const updated = { monitoring: { ...prior } };
      const defaults = getMigrationDefaults(kind);
      applyDefaults(updated, defaults);
      expect(updated).toMatchObject({ monitoring: { blockingDiagnosis: choice ?? true } });
      expect(applyDefaults(updated, defaults).patched).toBe(false);
    }
  }
});
