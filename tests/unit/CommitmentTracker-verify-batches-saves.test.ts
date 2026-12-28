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
import { BackupManager } from '../../src/core/BackupManager.js';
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

  describe('a large store', () => {
    const storeFile = () => path.join(stateDir, 'state', 'commitments.json');
    const lines = () => `${storeFile()}.changes.jsonl`;
    const open = () => new CommitmentTracker({ stateDir, liveConfig: new LiveConfig(stateDir) });
    const promise = (rule: string) => ({ userRequest: rule, agentResponse: 'ok', type: 'behavioral' as const, behavioralRule: rule });
    /** A store of about 300 KB, written whole once by the tracker that is returned; it holds `first`. */
    const large = () => {
      open().record({ ...promise('large'), behavioralRule: 'r'.repeat(300_000) });
      const tracker = open();
      const first = tracker.record(promise('first'));
      return { tracker, first };
    };

    it('a change is added as one line, the store itself stays untouched, and a crash after it loses nothing', () => {
      const { tracker, first } = large();
      const whole = fs.readFileSync(storeFile());

      const second = tracker.record(promise('second'));
      tracker.withdraw(first.id, 'no longer needed');

      expect(fs.readFileSync(storeFile()).equals(whole)).toBe(true);
      expect(fs.readFileSync(lines(), 'utf-8').trim().split('\n')).toHaveLength(2);
      const reopened = open(); // the first tracker never stopped
      expect(reopened.getAll()).toEqual(tracker.getAll());
      expect(reopened.get(second.id)).toMatchObject({ status: 'pending' });
      expect(reopened.get(first.id)).toMatchObject({ status: 'withdrawn' });
      expect(reopened.getReplicationAdvert()).toEqual(tracker.getReplicationAdvert());
    });

    it('a clean stop, or the first change after ten minutes, leaves one whole file that an older version can read', () => {
      const { tracker } = large();
      const ids = () => (JSON.parse(fs.readFileSync(storeFile(), 'utf-8')).commitments as Array<{ id: string }>).map((c) => c.id);
      const second = tracker.record(promise('second'));
      expect(ids()).not.toContain(second.id);
      tracker.stop();
      expect(ids()).toContain(second.id);
      expect(fs.existsSync(lines())).toBe(false);

      const third = tracker.record(promise('third'));
      const later = Date.now() + 10 * 60_000;
      vi.spyOn(Date, 'now').mockReturnValue(later);
      const fourth = tracker.record(promise('fourth'));
      expect(ids()).toEqual(expect.arrayContaining([third.id, fourth.id]));
      expect(fs.existsSync(lines())).toBe(false);
    });

    it('a line cut off by a crash loses only itself, and its file is set aside', () => {
      const { tracker } = large();
      const second = tracker.record(promise('second'));
      const third = tracker.record(promise('third'));
      const [a, b] = fs.readFileSync(lines(), 'utf-8').trim().split('\n');
      fs.writeFileSync(lines(), `${a}\n${b}`); // all but the line end
      vi.spyOn(console, 'warn').mockImplementation(() => {});

      const reopened = open();
      expect(reopened.get(second.id)).toBeTruthy();
      expect(reopened.get(third.id)).toBeNull();
      expect(reopened.getAll()).toHaveLength(tracker.getAll().length - 1);
      expect(reopened.getReplicationAdvert()!.incarnation).not.toBe(tracker.getReplicationAdvert()!.incarnation); // peers read everything again
      reopened.record(promise('fourth'));
      expect(fs.readFileSync(`${lines()}.unused`, 'utf-8')).toContain(a);
      expect(open().getAll()).toEqual(reopened.getAll());
    });

    it('lines left behind by an earlier whole file never change newer rows', () => {
      const { tracker, first } = large();
      tracker.setPriority(first.id, 'low', 'old');
      const old = fs.readFileSync(lines());
      tracker.withdraw(first.id, 'done');
      tracker.stop(); // one whole file again; a crash before the lines were removed would leave them here
      fs.writeFileSync(lines(), old);
      vi.spyOn(console, 'warn').mockImplementation(() => {});

      expect(open().get(first.id)).toMatchObject({ status: 'withdrawn' });
    });

    it('a change that cannot be added is refused and taken back, and the next one is saved', () => {
      const { tracker, first } = large();
      const append = vi.spyOn(fs, 'appendFileSync').mockImplementationOnce(() => { throw Object.assign(new Error('full'), { code: 'ENOSPC' }); });
      expect(() => tracker.record(promise('second'))).toThrow();
      append.mockRestore();
      expect(tracker.getAll()).toHaveLength(2);

      tracker.withdraw(first.id, 'done');
      expect(open().getAll()).toEqual(tracker.getAll());
    });

    it('a first line that breaks off in the middle never swallows the change after it', () => {
      const { tracker, first } = large();
      const append = vi.spyOn(fs, 'appendFileSync').mockImplementationOnce((file) => {
        fs.writeFileSync(file as string, '{"base":"half');
        throw Object.assign(new Error('full'), { code: 'ENOSPC' });
      });
      expect(() => tracker.record(promise('refused'))).toThrow();
      append.mockRestore();
      tracker.withdraw(first.id, 'done'); // whole
      tracker.record(promise('second')); // one line

      expect(open().getAll()).toEqual(tracker.getAll());
    });

    it('a missing file of lines is noticed: every other machine reads again from the start', () => {
      const { tracker } = large();
      tracker.record(promise('second'));
      SafeFsExecutor.safeRmSync(lines(), { operation: 'tests/unit/CommitmentTracker-verify-batches-saves.test.ts:lost-lines' });
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

      expect(open().getReplicationAdvert()!.incarnation).not.toBe(tracker.getReplicationAdvert()!.incarnation);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('older than the last ones written here'));
    });

    it('a restored store does not get newer lines on top', () => {
      const { tracker } = large();
      const backups = new BackupManager(stateDir, { includeFiles: ['state/commitments.json'] });
      const { id, files } = backups.createSnapshot('manual');
      expect(files).toEqual(['state/commitments.json']); // written whole a moment ago: no lines yet
      const second = tracker.record(promise('second'));
      vi.spyOn(console, 'warn').mockImplementation(() => {});

      backups.restoreSnapshot(id);
      expect(open().get(second.id)).toBeNull();
    });

    it('every backup holds the store and its lines, also one that does not name them', () => {
      const { tracker } = large();
      tracker.record(promise('second'));
      const files = (includeFiles: string[]) => new BackupManager(stateDir, { includeFiles }).createSnapshot('manual').files;
      const both = ['state/commitments.json.changes.jsonl', 'state/commitments.json'];
      expect(files(['state/commitments.json'])).toEqual(both);
      expect(files(['config-notes.md'])).toEqual(both);
    });
  });
});
