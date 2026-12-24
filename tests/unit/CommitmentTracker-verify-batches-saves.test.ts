/**
 * Regression test for the event-loop WEDGE fix (2026-06-21).
 *
 * Bug: CommitmentTracker.verify() iterates every active commitment and mutates
 * each via mutateSync(), and EVERY mutateSync() called saveStore(), which
 * JSON.stringify()s the ENTIRE store. With a large store (~1.6MB / ~1700
 * commitments) and N active commitments that was O(N) full-store serializations
 * per 60s sweep — minutes of synchronous work that froze the single event-loop
 * thread (observed live: /health HTTP 000, watchdog SIGKILL/respawn loop).
 *
 * Fix: verify() runs the whole sweep under `batchingSaves`, so the per-mutation
 * saveStore() calls are coalesced into exactly ONE write at the end of the sweep.
 *
 * This test asserts the store is persisted ONCE per verify() sweep regardless of
 * how many commitments are mutated — the structural guarantee that prevents the
 * O(N) blow-up from regressing.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CommitmentTracker } from '../../src/monitoring/CommitmentTracker.js';
import { buildCommitmentsSyncPage } from '../../src/core/CommitmentsSync.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

function createTmpState(): { stateDir: string; cleanup: () => void } {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'commitment-batch-'));
  fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ updates: { autoApply: true } }, null, 2));
  return {
    stateDir,
    cleanup: () => SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/unit/CommitmentTracker-verify-batches-saves.test.ts' }),
  };
}

/** Count writes to the commitments store file (its atomic tmp path), excluding the meta sidecar. */
function isStoreWrite(p: unknown): boolean {
  return typeof p === 'string' && /commitments\.json\.\d+\.tmp$/.test(p);
}

describe('CommitmentTracker.verify() batches store saves (wedge fix)', () => {
  let stateDir: string;
  let cleanup: () => void;

  beforeEach(() => {
    ({ stateDir, cleanup } = createTmpState());
  });
  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  it('persists the store exactly ONCE per verify() sweep, not once per commitment', () => {
    const tracker = new CommitmentTracker({ stateDir, liveConfig: new LiveConfig(stateDir) });

    // N config-change commitments: record() checks each once (verified), then the setting
    // changes, so verify() mutates each (verified -> violated) via mutateSync() and the
    // pre-fix code would have written the store N times. A sweep with the same result
    // writes nothing (see below), so it could not show the batching.
    //
    // FIXTURE CHANGED 2026-07-26 (behavioural -> config-change). This test's SUBJECT
    // is unchanged — it still asserts one store write per sweep regardless of how
    // many commitments mutate. But behavioural commitments no longer mutate during a
    // sweep at all: their status used to be decided by whether their id appeared in a
    // file this class writes itself, which is bookkeeping rather than conduct, so the
    // sweep is now a no-op for them. With zero mutations there was nothing to batch
    // and this test measured 0 writes — a vehicle that had stopped moving, not a
    // broken guarantee. `config-change` genuinely verifies live state, so it mutates
    // and exercises the batching this test exists to protect.
    const N = 40;
    for (let i = 0; i < N; i++) {
      tracker.record({
        userRequest: `rule ${i}`,
        agentResponse: 'ok',
        type: 'config-change',
        configPath: 'updates.autoApply',
        configExpectedValue: true, // matches the fixture config.json, so it verifies
      });
    }

    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ updates: { autoApply: false } }));
    const sweeping = new CommitmentTracker({ stateDir, liveConfig: new LiveConfig(stateDir) });

    const realWrite = fs.writeFileSync.bind(fs);
    let storeWrites = 0;
    const spy = vi.spyOn(fs, 'writeFileSync').mockImplementation(((p: any, ...rest: any[]) => {
      if (isStoreWrite(p)) storeWrites++;
      return (realWrite as any)(p, ...rest);
    }) as typeof fs.writeFileSync);

    // Reset after setup — record() and the new tracker may write the store.
    storeWrites = 0;

    expect(sweeping.verify().violated).toBe(N);

    spy.mockRestore();

    // The whole sweep mutated all N commitments but must persist the store ONCE.
    expect(storeWrites).toBe(1);
  });

  describe('a repeat check with the same result', () => {
    const configFile = () => path.join(stateDir, 'config.json');
    const storeFile = () => path.join(stateDir, 'state', 'commitments.json');
    const setAutoApply = (value: boolean) => fs.writeFileSync(configFile(), JSON.stringify({ updates: { autoApply: value } }));
    /** A fresh LiveConfig per tracker, so a changed config file is read at once. */
    const open = () => new CommitmentTracker({ stateDir, liveConfig: new LiveConfig(stateDir) });
    const promise = (expected: boolean) => ({
      userRequest: `keep it ${expected}`, agentResponse: 'ok', type: 'config-change' as const,
      configPath: 'updates.autoApply', configExpectedValue: expected,
    });

    it('does not write the store or mark the row as changed for other machines, but still counts', () => {
      const tracker = open();
      const kept = tracker.record(promise(true));
      tracker.verify();
      expect(tracker.get(kept.id)!.status).toBe('verified');
      const count = tracker.get(kept.id)!.verificationCount;
      const file = fs.readFileSync(storeFile());
      const advert = tracker.getReplicationAdvert();
      const rename = vi.spyOn(fs, 'renameSync');

      for (let i = 0; i < 5; i++) tracker.verify();

      expect(rename.mock.calls.filter(([, to]) => to === storeFile())).toEqual([]);
      expect(fs.readFileSync(storeFile()).equals(file)).toBe(true);
      expect(tracker.getReplicationAdvert()).toEqual(advert);
      expect(tracker.get(kept.id)!.verificationCount).toBe(count + 5);
    });

    it('saves the counters together with the next real change', () => {
      const tracker = open();
      const kept = tracker.record(promise(true));
      tracker.verify();
      for (let i = 0; i < 3; i++) tracker.verify();
      const count = tracker.get(kept.id)!.verificationCount;
      const other = tracker.record({ userRequest: 'new', agentResponse: 'ok', type: 'behavioral', behavioralRule: 'x' });

      const reopened = open();
      expect(reopened.get(kept.id)!.verificationCount).toBe(count);
      expect(reopened.get(other.id)).toBeTruthy();
    });

    it('a crash before that loses only counters: every promise and its status is still there', () => {
      const tracker = open();
      const kept = tracker.record(promise(true));
      const other = tracker.record({ userRequest: 'new', agentResponse: 'ok', type: 'behavioral', behavioralRule: 'x' });
      tracker.verify();
      for (let i = 0; i < 3; i++) tracker.verify();

      const reopened = open(); // the first tracker never saved again
      expect(reopened.get(kept.id)).toMatchObject({ status: 'verified', userRequest: 'keep it true' });
      expect(reopened.get(other.id)).toMatchObject({ status: 'pending' });
    });

    it('after a restart another machine still gets the next real change', () => {
      const tracker = open();
      tracker.record(promise(true));
      tracker.verify();
      for (let i = 0; i < 3; i++) tracker.verify();
      const seen = tracker.getReplicationAdvert()!; // how far the other machine has read

      const reopened = open();
      const fresh = reopened.record({ userRequest: 'new', agentResponse: 'ok', type: 'behavioral', behavioralRule: 'x' });
      const page = buildCommitmentsSyncPage(
        { incarnation: seen.incarnation, sinceSeq: seen.replicationSeq },
        { ownMachineId: 'm_test', records: reopened.getAll(), advert: reopened.getReplicationAdvert()! },
      );
      expect(page.records.map(r => r.id)).toEqual([fresh.id]);
    });

    it('a changed result is saved at once, in both directions', () => {
      const tracker = open();
      const kept = tracker.record(promise(true));
      tracker.verify();
      tracker.verify();

      setAutoApply(false);
      const broken = open(); // no write guard is set, so nothing is corrected by itself
      expect(broken.verifyOne(kept.id)).toMatchObject({ passed: false });
      expect(open().get(kept.id)!.status).toBe('violated');

      setAutoApply(true);
      expect(open().verifyOne(kept.id)).toMatchObject({ passed: true });
      expect(open().get(kept.id)!.status).toBe('verified');
    });
  });

  it('still persists a normal single mutate immediately (no batching outside a sweep)', async () => {
    const tracker = new CommitmentTracker({ stateDir, liveConfig: new LiveConfig(stateDir) });
    const c = tracker.record({ userRequest: 'x', agentResponse: 'ok', type: 'behavioral', behavioralRule: 'do x' });

    const realWrite = fs.writeFileSync.bind(fs);
    let storeWrites = 0;
    const spy = vi.spyOn(fs, 'writeFileSync').mockImplementation(((p: any, ...rest: any[]) => {
      if (isStoreWrite(p)) storeWrites++;
      return (realWrite as any)(p, ...rest);
    }) as typeof fs.writeFileSync);

    await tracker.mutate(c.id, cur => ({ ...cur, verificationCount: cur.verificationCount + 1 }));

    spy.mockRestore();
    // A lone mutate outside verify() persists immediately (batching is sweep-scoped).
    expect(storeWrites).toBe(1);
  });
});
