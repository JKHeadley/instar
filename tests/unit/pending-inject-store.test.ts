/**
 * PendingInjectStore + boot sweep (finding 8d300555): a server restart in the
 * spawn→ready→inject window used to silently drop the queued user message.
 * The store makes the in-flight inject durable; the sweep re-delivers into
 * still-alive sessions and makes every other outcome LOUD.
 *
 * The live incident is the fixture shape: record written at spawn 00:35:02,
 * server died 00:36:01 before inject, tmux survived idle — on the next boot
 * the sweep must find the record, see the session alive, and re-deliver.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  PendingInjectStore,
  sweepPendingInjects,
  type PendingInjectRecord,
} from '../../src/core/PendingInjectStore.js';
import { InboundDeliveryStore } from '../../src/core/InboundDeliveryStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import { StateManager } from '../../src/core/StateManager.js';

describe('PendingInjectStore', () => {
  let tmp: string;
  let store: PendingInjectStore;

  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pending-inject-'));
    store = new PendingInjectStore(tmp);
  });

  it('proves bootstrap custody only for the exact session and full message', () => {
    store.record({ tmuxSession: 'codex-bootstrap', initialMessage: 'exact full envelope', telegramTopicId: 59199, freshPreRolloutBootstrap: true });
    expect(store.matches('codex-bootstrap', 'exact full envelope')).toBe(true);
    expect(store.matches('codex-bootstrap', 'exact full envelop')).toBe(false);
    expect(store.matches('other-session', 'exact full envelope')).toBe(false);
    store.projectTombstone({ conversationId: '59199', deliveryId: 'd1', createdAt: Date.now() });
    expect(store.matches('__delivery_tombstone__-d1', '')).toBe(false);
  });

  it('fails closed for legacy and resumed records without positive fresh-bootstrap authorization', () => {
    store.record({ tmuxSession: 'legacy', initialMessage: 'same old envelope' });
    expect(store.matches('legacy', 'same old envelope')).toBe(false);
    store.record({ tmuxSession: 'resumed', initialMessage: 'same old envelope', freshPreRolloutBootstrap: false });
    expect(store.matches('resumed', 'same old envelope')).toBe(false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/unit/pending-inject-store.test.ts:afterEach' });
  });

  it('writes a lifecycle projection once and reuses verified bytes across refreshes and restart', () => {
    const entries = [
      { conversationId: 'telegram:1', deliveryId: 'first', createdAt: 1000 },
      { conversationId: 'telegram:2', deliveryId: 'second', createdAt: 2000 },
    ];
    const writes = vi.spyOn(SafeFsExecutor, 'atomicWriteFileSync');
    store.projectLifecycleCompatibility(entries);
    expect(writes).toHaveBeenCalledTimes(3);
    const records = store.list().records;
    expect(records.map((record) => record.deliveryId).sort()).toEqual(['first', 'second']);
    expect(records.every((record) => record.doNotReplay)).toBe(true);
    writes.mockClear();
    const opens = vi.spyOn(fs, 'openSync');
    store.record({ tmuxSession: 'separate-bootstrap', initialMessage: 'fixture' });
    store.clear('separate-bootstrap');
    store.projectLifecycleCompatibility(entries);
    expect(opens.mock.calls.filter(([file]) => String(file).includes('__delivery_tombstone__-'))).toHaveLength(0);
    new PendingInjectStore(tmp).projectLifecycleCompatibility(entries);
    expect(writes).not.toHaveBeenCalled();

    store.projectLifecycleCompatibility([...entries, { ...entries[0], deliveryId: 'third' }]);
    expect(writes).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fs.readFileSync(path.join(tmp, 'codex-lifecycle-downgrade-floor.json'), 'utf8')))
      .toMatchObject({ schemaVersion: 1, liveEvidence: 3 });
  });

  it('repairs a cleared tombstone and missing floor even when the count is unchanged', () => {
    const row = { conversationId: 'telegram:1', deliveryId: 'same', createdAt: 1000 };
    const floor = path.join(tmp, 'codex-lifecycle-downgrade-floor.json');
    const writes = vi.spyOn(SafeFsExecutor, 'atomicWriteFileSync');
    store.projectLifecycleCompatibility([row]);
    store.clear('__delivery_tombstone__-same');
    SafeFsExecutor.safeUnlinkSync(floor, { operation: 'tests/unit/pending-inject-store.test:remove-floor' });

    writes.mockClear();
    store.projectLifecycleCompatibility([row]);
    expect(writes).toHaveBeenCalledTimes(2);
    expect(store.list().records[0]).toMatchObject({ deliveryId: 'same', tombstone: true, doNotReplay: true });
    store.projectLifecycleCompatibility([]);
    expect(fs.existsSync(floor)).toBe(false);
    expect(store.list().records).toHaveLength(1);
  });

  it('repairs evidence when the pending directory changes identity during an unrelated write', () => {
    const row = { conversationId: 'telegram:1', deliveryId: 'before-exchange', createdAt: 1000 };
    store.projectLifecycleCompatibility([row]);
    const pending = path.join(tmp, 'pending-injects');
    const write = fs.writeFileSync;
    vi.spyOn(fs, 'writeFileSync').mockImplementationOnce((file, data, opts) => {
      fs.renameSync(pending, path.join(tmp, 'parked-pending-injects'));
      fs.mkdirSync(pending);
      return write(file, data, opts);
    });
    store.record({ tmuxSession: 'unrelated-bootstrap', initialMessage: 'fixture' });
    expect(store.list().records.map((record) => record.tmuxSession)).toEqual(['unrelated-bootstrap']);

    store.projectLifecycleCompatibility([row]);
    expect(store.list().records.find((record) => record.deliveryId === row.deliveryId))
      .toMatchObject({ tombstone: true, doNotReplay: true });
  });

  it('keeps the downgrade floor and retries a failed rewrite of corrupt evidence', () => {
    const row = { conversationId: 'telegram:1', deliveryId: 'retry', createdAt: 1000 };
    const file = path.join(tmp, 'pending-injects', '__delivery_tombstone__-retry.json');
    const floor = path.join(tmp, 'codex-lifecycle-downgrade-floor.json');
    fs.mkdirSync(path.dirname(file));
    fs.writeFileSync(file, '{"partial":');
    const realWrite = SafeFsExecutor.atomicWriteFileSync;
    let failed = false;
    const writes = vi.spyOn(SafeFsExecutor, 'atomicWriteFileSync').mockImplementation((target, data, options) => {
      if (target === file && !failed) {
        failed = true;
        throw new Error('simulated disk write failure');
      }
      return realWrite.call(SafeFsExecutor, target, data, options);
    });
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    store.projectLifecycleCompatibility([row]);
    expect(fs.existsSync(floor)).toBe(true);
    expect(store.list().corrupt).toContain(path.basename(file));
    writes.mockClear();
    store.projectLifecycleCompatibility([row]);
    expect(writes).toHaveBeenCalledTimes(1);
    expect(store.list().records[0]).toMatchObject({ deliveryId: 'retry', doNotReplay: true });
    writes.mockClear();
    store.projectLifecycleCompatibility([row]);
    expect(writes).not.toHaveBeenCalled();
  });

  it('does not cache a truncated write even when the writer returned successfully', () => {
    const row = { conversationId: 'telegram:1', deliveryId: 'short-write', createdAt: 1000 };
    const file = path.join(tmp, 'pending-injects', '__delivery_tombstone__-short-write.json');
    const realWrite = SafeFsExecutor.atomicWriteFileSync;
    let truncated = false;
    const writes = vi.spyOn(SafeFsExecutor, 'atomicWriteFileSync').mockImplementation((target, data, options) => {
      if (target === file && !truncated) {
        truncated = true;
        return realWrite.call(SafeFsExecutor, target, '{"partial":', options);
      }
      return realWrite.call(SafeFsExecutor, target, data, options);
    });
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    store.projectLifecycleCompatibility([row]);
    expect(store.list().corrupt).toContain(path.basename(file));
    writes.mockClear();
    store.projectLifecycleCompatibility([row]);
    expect(writes).toHaveBeenCalledTimes(1);
    expect(store.list().records[0]).toMatchObject({ deliveryId: 'short-write', doNotReplay: true });
  });

  it.each([true, false])('projects evidence on floor failure while keeping real startup dark, active request %s', (active) => {
    const state = new StateManager(tmp);
    const ledger = InboundDeliveryStore.open(tmp);
    try {
      ledger.prepare({
        conversationId: '59199', deliveryId: 'fixture', incarnation: 'test-tmux',
        framework: 'codex-cli', envelope: 'fixture', hmacKey: 'fixture',
        ownerMachineId: 'test', ownerEpoch: 1,
      });
      const realWrite = SafeFsExecutor.atomicWriteFileSync;
      vi.spyOn(SafeFsExecutor, 'atomicWriteFileSync').mockImplementation((target, data, options) => {
        if (target.endsWith('codex-lifecycle-downgrade-floor.json')) throw new Error('simulated floor write failure');
        return realWrite.call(SafeFsExecutor, target, data, options);
      });
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const manager = new SessionManager({
        tmuxPath: '/usr/bin/tmux', claudePath: '/usr/local/bin/claude', projectDir: tmp,
        maxSessions: 2, protectedSessions: [], completionPatterns: [], framework: 'codex-cli',
      }, state, {
        stageBActivation: {
          configured: active, pendingActivation: false, active, artifactDigest: null,
          reason: active ? 'candidate-canary' : 'explicitly-disabled',
        },
        openInboundDeliveryStoreForTesting: () => ledger,
      });

      expect(manager.inboundDeliveryStatus()).toMatchObject({
        unavailable: true,
        activation: { active: false, reason: active ? 'startup-schema-failed' : 'explicitly-disabled' },
      });
      expect(fs.existsSync(path.join(tmp, 'state', 'codex-lifecycle-downgrade-floor.json'))).toBe(false);
      expect(new PendingInjectStore(path.join(tmp, 'state')).list().records)
        .toEqual([expect.objectContaining({ deliveryId: 'fixture', doNotReplay: true })]);
    } finally {
      ledger.close();
    }
  });

  it('caches the last projection for a normalized filename collision', () => {
    const entries = [
      { conversationId: 'telegram:1', deliveryId: 'same/key', createdAt: 1000 },
      { conversationId: 'telegram:2', deliveryId: 'same-key', createdAt: 2000 },
      { conversationId: 'telegram:3', deliveryId: 'same_key', createdAt: 3000 },
    ];
    const writes = vi.spyOn(SafeFsExecutor, 'atomicWriteFileSync');
    store.projectLifecycleCompatibility(entries);
    expect(store.list().records.map((record) => record.deliveryId).sort()).toEqual(['same-key', 'same_key']);
    writes.mockClear();
    store.projectLifecycleCompatibility(entries);
    expect(writes).not.toHaveBeenCalled();
  });

  it('round-trips a record through record/list/clear', () => {
    store.record({ tmuxSession: 'codey-git-management', initialMessage: '[IMPORTANT: Read /tmp/bootstrap-2271.txt ...]', telegramTopicId: 2271 });
    const { records } = store.list();
    expect(records).toHaveLength(1);
    expect(records[0].tmuxSession).toBe('codey-git-management');
    expect(records[0].telegramTopicId).toBe(2271);
    expect(Number.isFinite(Date.parse(records[0].createdAt))).toBe(true);

    store.clear('codey-git-management');
    expect(store.list().records).toHaveLength(0);
  });

  it('overwrites the record for the same session (fallback respawn re-records)', () => {
    store.record({ tmuxSession: 's1', initialMessage: 'first' });
    store.record({ tmuxSession: 's1', initialMessage: 'second (fresh-spawn fallback)' });
    const { records } = store.list();
    expect(records).toHaveLength(1);
    expect(records[0].initialMessage).toContain('second');
  });

  it('clear on a missing record is a no-op (double-clear after sweep+inject)', () => {
    expect(() => store.clear('never-recorded')).not.toThrow();
  });

  it('skips corrupt files without bricking the list', () => {
    store.record({ tmuxSession: 'good', initialMessage: 'msg' });
    fs.writeFileSync(path.join(tmp, 'pending-injects', 'bad.json'), '{not json');
    fs.writeFileSync(path.join(tmp, 'pending-injects', 'wrong-shape.json'), JSON.stringify({ nope: true }));
    const { records, corrupt } = store.list();
    expect(records).toHaveLength(1);
    expect(corrupt.sort()).toEqual(['bad.json', 'wrong-shape.json']);
  });

  it('lists nothing when the directory was never created', () => {
    const fresh = new PendingInjectStore(path.join(tmp, 'never-written'));
    expect(fresh.list().records).toEqual([]);
  });
});

describe('sweepPendingInjects (boot recovery decisions)', () => {
  let tmp: string;
  let store: PendingInjectStore;
  const NOW = Date.parse('2026-06-06T00:37:46.000Z'); // the incident's new-server boot time

  function rec(tmux: string, ageMinutes: number): void {
    store.record({
      tmuxSession: tmux,
      initialMessage: `msg for ${tmux}`,
      telegramTopicId: 2271,
      createdAt: new Date(NOW - ageMinutes * 60_000).toISOString(),
    });
  }

  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pending-sweep-'));
    store = new PendingInjectStore(tmp);
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/unit/pending-inject-store.test.ts:afterEach' });
  });

  it('THE INCIDENT CASE: alive session gets the message re-delivered, record cleared', async () => {
    rec('codey-git-management', 2); // queued 2 minutes before this boot
    const redelivered: PendingInjectRecord[] = [];
    const result = await sweepPendingInjects(store, {
      sessionAlive: () => true,
      redeliver: async (r) => { redelivered.push(r); },
      reportLoss: vi.fn(),
      now: () => NOW,
    });
    expect(result.redelivered).toEqual(['codey-git-management']);
    expect(redelivered[0].initialMessage).toContain('codey-git-management');
    expect(store.list().records).toHaveLength(0);
  });

  it('dead session: loss reported LOUDLY, record expired — never silent', async () => {
    rec('died-with-server', 2);
    const losses: string[] = [];
    const result = await sweepPendingInjects(store, {
      sessionAlive: () => false,
      redeliver: vi.fn(async () => { throw new Error('must not be called'); }),
      reportLoss: (r, reason) => losses.push(`${r.tmuxSession}: ${reason}`),
      now: () => NOW,
    });
    expect(result.deadSession).toEqual(['died-with-server']);
    expect(losses[0]).toContain('no longer exists');
    expect(store.list().records).toHaveLength(0);
  });

  it('stale record: expired with a report instead of re-injecting into an hours-later conversation', async () => {
    rec('ancient', 8 * 60); // 8h > 6h default
    const losses: string[] = [];
    const result = await sweepPendingInjects(store, {
      sessionAlive: () => true,
      redeliver: vi.fn(async () => { throw new Error('must not be called'); }),
      reportLoss: (r, reason) => losses.push(reason),
      now: () => NOW,
    });
    expect(result.expired).toEqual(['ancient']);
    expect(losses[0]).toContain('expired');
    expect(store.list().records).toHaveLength(0);
  });

  it('redeliver failure: record KEPT for the next boot, reported as failed', async () => {
    rec('flaky', 2);
    const result = await sweepPendingInjects(store, {
      sessionAlive: () => true,
      redeliver: async () => { throw new Error('readiness probe timed out'); },
      reportLoss: vi.fn(),
      now: () => NOW,
    });
    expect(result.failed).toEqual(['flaky']);
    expect(store.list().records).toHaveLength(1); // survives for the next boot's retry
  });

  it('keeps projected delivery tombstones for 24h and never replays them', async () => {
    store.projectTombstone({ conversationId: 'telegram:2271', deliveryId: 'delivery-1', createdAt: NOW - 60_000 });
    const redeliver = vi.fn(async () => {});
    await sweepPendingInjects(store, {
      sessionAlive: () => true, redeliver, reportLoss: vi.fn(), now: () => NOW,
    });
    expect(redeliver).not.toHaveBeenCalled();
    expect(store.list().records[0]).toMatchObject({ deliveryId: 'delivery-1', tombstone: true, doNotReplay: true });
    const expired = await sweepPendingInjects(store, {
      sessionAlive: () => true, redeliver, reportLoss: vi.fn(), now: () => NOW + 25 * 60 * 60 * 1000,
    });
    expect(expired.expired).toHaveLength(1);
    expect(store.list().records).toHaveLength(0);
  });

  it('mixed population: each record gets its own verdict', async () => {
    rec('alive-fresh', 1);
    rec('dead-fresh', 1);
    rec('alive-stale', 10 * 60);
    const result = await sweepPendingInjects(store, {
      sessionAlive: (t) => t.startsWith('alive'),
      redeliver: async () => { /* delivered */ },
      reportLoss: vi.fn(),
      now: () => NOW,
    });
    expect(result.redelivered).toEqual(['alive-fresh']);
    expect(result.deadSession).toEqual(['dead-fresh']);
    expect(result.expired).toEqual(['alive-stale']);
    expect(store.list().records).toHaveLength(0);
  });
});
