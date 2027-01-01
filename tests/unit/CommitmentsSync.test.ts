// safe-git-allow: test fixture cleanup uses fs.rmSync on tmp dirs only.
// safe-fs-allow: test fixture cleanup uses fs.rmSync on tmp dirs only.
/**
 * Tier-1 unit tests for CommitmentsSync (P1.5a) —
 * COMMITMENTS-COHERENCE-SPEC §3.1 (composite identity), §3.2 (paged deltas,
 * incarnation fencing, first-hop with teeth, redaction), §3.3 (merge).
 *
 * Plus the CommitmentTracker P1.5 bookkeeping: replicationSeq bumps on
 * state-meaningful mutations and NOT on beacon bookkeeping; legacy
 * backfill seeds a full first pull; rewind re-mints the incarnation;
 * origin stamping at creation.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  clampReplicatedRow,
  buildCommitmentsSyncPage,
  MAX_TIED_GROUP_PAGE_BYTES,
  CommitmentReplicaStore,
  mergeCommitmentViews,
  resolveBareId,
  compositeKey,
  type ReplicatedCommitment,
} from '../../src/core/CommitmentsSync.js';
import { CommitmentTracker, type Commitment } from '../../src/monitoring/CommitmentTracker.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { projectCommitmentDeadlines, type OrderBlock } from '../../src/orders/orderModel.js';
import { summarizeCommitments } from '../../src/server/mobileOpsRoutes.js';

let tmpDir: string;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'commitments-sync-test-'));
});

afterEach(() => {
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {
    /* best-effort */
  }
});

function fakeCommitment(over: Partial<Commitment> = {}): Commitment {
  return {
    id: 'CMT-001',
    type: 'follow-up',
    status: 'pending',
    userRequest: 'do the thing',
    createdAt: '2026-06-06T00:00:00.000Z',
    correctionCount: 0,
    correctionHistory: [],
    escalated: false,
    version: 0,
    ...over,
  } as Commitment;
}

const ADVERT = { incarnation: 'inc-1', replicationSeq: 10 };

describe('buildCommitmentsSyncPage — tied lastMutatedSeq groups never split', () => {
  const big = 'x'.repeat(400);
  const tied = (n: number, seq = 1) =>
    Array.from({ length: n }, (_, i) => fakeCommitment({ id: `CMT-T${String(i).padStart(3, '0')}`, lastMutatedSeq: seq, userRequest: big }));

  it('keeps the peer promise and its first hundred distinct intact message identifiers', () => {
    const ids = Array.from({ length: 101 }, (_, i) => String(i + 1));
    const row = { ...fakeCommitment(), originMachineId: 'm_a' };
    const clamp = (value: unknown) => clampReplicatedRow({ ...row, answersMessages: value as string[] });
    expect(clamp([null, {}, '', ' ', 'x'.repeat(201), '1', ...ids])).toMatchObject({ id: row.id, answersMessages: ids.slice(0, 100) });
    expect(clamp(ids.slice(0, 11)).answersMessages).toEqual(ids.slice(0, 11));
    expect(clamp('bad').id).toBe(row.id);
    expect(clamp('bad').answersMessages).toBeUndefined();
  });

  it('a pull from 0 ships the whole tied group even past the page cap (the 960-legacy-records skip)', () => {
    const records = tied(6); // ~6 x 600 B, cap fits about 1.5 of them
    const page = buildCommitmentsSyncPage({ sinceSeq: 0 }, { ownMachineId: 'm_a', records, advert: ADVERT, syncPageBytes: 900 });
    expect(page.records).toHaveLength(6);
    expect(page.nextSinceSeq).toBe(1);
    expect(page.done).toBe(true);
  });

  it('multipage replay over tied and distinct seqs converges to every record', () => {
    const records = [
      ...tied(5, 1),
      fakeCommitment({ id: 'CMT-A', lastMutatedSeq: 2, userRequest: big }),
      ...tied(4, 3).map((c, i) => ({ ...c, id: `CMT-U${i}` })),
      fakeCommitment({ id: 'CMT-B', lastMutatedSeq: 4, userRequest: big }),
    ];
    const deps = { ownMachineId: 'm_a', records, advert: ADVERT, syncPageBytes: 900 };
    let cursor = 0;
    const got = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const page = buildCommitmentsSyncPage({ sinceSeq: cursor, incarnation: 'inc-1' }, deps);
      for (const r of page.records) got.add(r.id);
      // A page ends only on a group boundary: no record at the cursor's seq is left unserved.
      const left = records.filter((r) => (r.lastMutatedSeq ?? 1) === page.nextSinceSeq && !got.has(r.id));
      expect(left).toEqual([]);
      cursor = page.nextSinceSeq;
      if (page.done) break;
    }
    expect([...got].sort()).toEqual(records.map((r) => r.id).sort());
  });

  it('a page that already holds records stops BEFORE a tied group that would pass the cap', () => {
    const records = [fakeCommitment({ id: 'CMT-A', lastMutatedSeq: 1, userRequest: big }), ...tied(4, 2)];
    const page = buildCommitmentsSyncPage({ sinceSeq: 0 }, { ownMachineId: 'm_a', records, advert: ADVERT, syncPageBytes: 900 });
    expect(page.records.map((r) => r.id)).toEqual(['CMT-A']);
    expect(page.nextSinceSeq).toBe(1);
    expect(page.done).toBe(false);
  });

  it('a tied group larger than the ceiling is refused without advancing the cursor', () => {
    const huge = 'y'.repeat(Math.ceil(MAX_TIED_GROUP_PAGE_BYTES / 2) + 1024);
    const records = [0, 1, 2].map((i) => fakeCommitment({ id: `CMT-H${i}`, lastMutatedSeq: 7, userRequest: huge }));
    const page = buildCommitmentsSyncPage({ sinceSeq: 3, incarnation: 'inc-1' }, { ownMachineId: 'm_a', records, advert: ADVERT });
    expect(page.tiedGroupTooLarge).toBe(true);
    expect(page.records).toEqual([]);
    expect(page.nextSinceSeq).toBe(3);
    expect(page.done).toBe(false);
  });

  it('one oversize record still ships alone (unchanged rule)', () => {
    const records = [fakeCommitment({ id: 'CMT-O', lastMutatedSeq: 2, userRequest: 'z'.repeat(5000) })];
    const page = buildCommitmentsSyncPage({ sinceSeq: 0 }, { ownMachineId: 'm_a', records, advert: ADVERT, syncPageBytes: 900 });
    expect(page.records.map((r) => r.id)).toEqual(['CMT-O']);
    expect(page.done).toBe(true);
  });

  it('a peer whose cursor already passed skipped tied records replays to the full set after the one-time repair', () => {
    const records = tied(6);
    // Before the fix the peer got two records, then its cursor moved to 1.
    const peer = new CommitmentReplicaStore({ stateDir: tmpDir });
    const firstTwo = buildCommitmentsSyncPage({ sinceSeq: 0 }, { ownMachineId: 'm_a', records, advert: ADVERT }).records.slice(0, 2);
    peer.applyPage('m_a', { incarnation: 'inc-1', replicationSeq: 1, records: firstTwo, nextSinceSeq: 1, done: true });
    // Same incarnation: the fixed paging alone serves nothing past seq 1.
    expect(buildCommitmentsSyncPage({ sinceSeq: 1, incarnation: 'inc-1' }, { ownMachineId: 'm_a', records, advert: ADVERT }).records).toEqual([]);
    // The repair re-minted the incarnation: the peer is fenced and replays from 0.
    const repaired = { incarnation: 'inc-2', replicationSeq: 1 };
    let cur = peer.cursorFor('m_a');
    let page = buildCommitmentsSyncPage({ sinceSeq: cur.sinceSeq, incarnation: cur.incarnation }, { ownMachineId: 'm_a', records, advert: repaired });
    expect(page.incarnationChanged).toBe(true);
    peer.applyPage('m_a', page);
    cur = peer.cursorFor('m_a');
    page = buildCommitmentsSyncPage({ sinceSeq: cur.sinceSeq, incarnation: cur.incarnation }, { ownMachineId: 'm_a', records, advert: repaired });
    peer.applyPage('m_a', page);
    const held = peer.allReplicas().find((r) => r.ownerMachineId === 'm_a')!.records.map((r) => r.id).sort();
    expect(held).toEqual(records.map((r) => r.id).sort());
  });
  it('a fence and a refused first page against a populated replica keep the previous rows readable', () => {
    const peer = new CommitmentReplicaStore({ stateDir: tmpDir });
    const old = tied(3).map((c) => ({ ...c, originMachineId: 'm_a' }) as ReplicatedCommitment);
    peer.applyPage('m_a', { incarnation: 'inc-1', replicationSeq: 1, records: old, nextSinceSeq: 1, done: true });
    // The owner re-minted: the fence arrives, then the first page is refused (tied group too large) or the fetch fails.
    peer.applyPage('m_a', { incarnation: 'inc-2', replicationSeq: 1, records: [], nextSinceSeq: 0, done: false, incarnationChanged: true });
    const ids = () => peer.allReplicas().find((r) => r.ownerMachineId === 'm_a')!.records.map((r) => r.id).sort();
    expect(ids()).toEqual(old.map((r) => r.id).sort()); // not emptied by the fence
    // The pull loop never applies a refused page; a fresh store instance (restart) still reads the old rows.
    const reopened = new CommitmentReplicaStore({ stateDir: tmpDir });
    expect(reopened.cursorFor('m_a')).toEqual({ sinceSeq: 0, incarnation: 'inc-2' });
    expect(reopened.allReplicas().find((r) => r.ownerMachineId === 'm_a')!.records).toHaveLength(3);
    // A partial replay keeps them; the completed replay drops only rows the new incarnation did not re-send.
    reopened.applyPage('m_a', { incarnation: 'inc-2', replicationSeq: 2, records: [old[0]], nextSinceSeq: 1, done: false });
    expect(reopened.allReplicas()[0].records).toHaveLength(3);
    const fresh = { ...old[1], lastMutatedSeq: 2 } as ReplicatedCommitment;
    reopened.applyPage('m_a', { incarnation: 'inc-2', replicationSeq: 2, records: [fresh], nextSinceSeq: 2, done: true });
    expect(reopened.allReplicas()[0].records.map((r) => r.id).sort()).toEqual([old[0].id, old[1].id].sort());
  });
});

describe('buildCommitmentsSyncPage — paged deltas (§3.2)', () => {
  it('serves only records past the EXCLUSIVE cursor, ordered, with done honesty', () => {
    const records = [
      fakeCommitment({ id: 'CMT-001', lastMutatedSeq: 2 }),
      fakeCommitment({ id: 'CMT-002', lastMutatedSeq: 5 }),
      fakeCommitment({ id: 'CMT-003', lastMutatedSeq: 3 }),
    ];
    const page = buildCommitmentsSyncPage({ sinceSeq: 2 }, { ownMachineId: 'm_a', records, advert: ADVERT });
    expect(page.records.map((r) => r.id)).toEqual(['CMT-003', 'CMT-002']); // seq order, exclusive of 2
    expect(page.nextSinceSeq).toBe(5);
    expect(page.done).toBe(true);
  });

  it('pages at the byte cap with at least one record per page; multi-page catch-up converges', () => {
    const big = 'x'.repeat(400);
    const records = [1, 2, 3, 4].map((i) =>
      fakeCommitment({ id: `CMT-00${i}`, lastMutatedSeq: i, userRequest: big }),
    );
    const deps = { ownMachineId: 'm_a', records, advert: ADVERT, syncPageBytes: 900 };
    let cursor = 0;
    const got: string[] = [];
    for (let i = 0; i < 10 && got.length < 4; i++) {
      const page = buildCommitmentsSyncPage({ sinceSeq: cursor, incarnation: 'inc-1' }, deps);
      got.push(...page.records.map((r) => r.id));
      cursor = page.nextSinceSeq;
      if (page.done) break;
    }
    expect(got).toEqual(['CMT-001', 'CMT-002', 'CMT-003', 'CMT-004']); // full catch-up over pages
  });

  it('a stale incarnation is fenced: incarnationChanged + re-pull from 0', () => {
    const page = buildCommitmentsSyncPage(
      { sinceSeq: 99, incarnation: 'inc-OLD' },
      { ownMachineId: 'm_a', records: [fakeCommitment()], advert: ADVERT },
    );
    expect(page.incarnationChanged).toBe(true);
    expect(page.records).toEqual([]);
    expect(page.nextSinceSeq).toBe(0);
  });

  it('serve-time stamping: legacy rows get the serving machine id; credential-shaped text ships REDACTED with the record intact', () => {
    const records = [
      fakeCommitment({ id: 'CMT-007', lastMutatedSeq: 3, userRequest: 'use api_key = "abcdef123456789012345" for the job' }),
    ];
    const page = buildCommitmentsSyncPage({ sinceSeq: 0 }, { ownMachineId: 'm_a', records, advert: ADVERT });
    const row = page.records[0];
    expect(row.originMachineId).toBe('m_a'); // legacy stamp
    expect(row.textRedacted).toBe(true);
    expect(row.userRequest).toContain('[redacted:'); // field redacted
    expect(row.id).toBe('CMT-007'); // record still replicates — closeability intact
  });

  it('redacts credential-shaped opt-out reasons while preserving the enrollment decision', () => {
    const records = [fakeCommitment({
      id: 'CMT-008',
      lastMutatedSeq: 4,
      beaconEnabled: false,
      followThroughOptOutReason: 'Already done; api_key = "abcdef123456789012345"',
    })];
    const page = buildCommitmentsSyncPage(
      { sinceSeq: 0 },
      { ownMachineId: 'm_a', records, advert: ADVERT },
    );
    const row = page.records[0];
    expect(row.textRedacted).toBe(true);
    expect(row.followThroughOptOutReason).toContain('[redacted:');
    expect(row.beaconEnabled).toBe(false);
  });
});

describe('CommitmentReplicaStore — receive side (§3.2)', () => {
  function servedRow(over: Partial<ReplicatedCommitment> = {}): ReplicatedCommitment {
    return { ...fakeCommitment(), originMachineId: 'm_peer', ...over } as ReplicatedCommitment;
  }

  describe('replica checkpoints', () => {
    const interval = 30 * 60_000;
    const file = () => path.join(tmpDir, 'state', 'commitment-replicas', 'm_peer.json');
    const fresh = () => new CommitmentReplicaStore({ stateDir: tmpDir, now: () => new Date(Date.now()) });
    const page = (seq: number) => ({
      incarnation: 'first', replicationSeq: seq, nextSinceSeq: seq, done: true,
      records: [servedRow({ id: 'row-' + seq, lastMutatedSeq: seq })],
    });

    beforeEach(() => { vi.useFakeTimers(); });
    afterEach(() => {
      vi.restoreAllMocks();
      vi.useRealTimers();
    });

    it('writes ten ordinary pages once and flushes the latest rows when the peer goes quiet', () => {
      const store = fresh();
      const rename = vi.spyOn(fs, 'renameSync');
      const writes = () => rename.mock.calls.filter(([, dest]) => dest === file()).length;
      for (let seq = 1; seq <= 10; seq++) {
        store.applyPage('m_peer', page(seq));
        expect(store.allReplicas()[0].records).toHaveLength(seq);
        expect(store.cursorFor('m_peer').sinceSeq).toBe(seq);
        expect(writes()).toBe(1);
        vi.advanceTimersByTime(60_000);
      }
      vi.advanceTimersByTime(interval - 10 * 60_000 - 1);
      expect(fresh().cursorFor('m_peer').sinceSeq).toBe(1);
      vi.advanceTimersByTime(1);
      expect(writes()).toBe(2);
      expect(fresh().allReplicas()[0].records).toHaveLength(10);
    });

    it('saves a compact first page before the rest arrives', () => {
      fresh().applyPage('m_peer', { ...page(1), done: false, replicationSeq: 2 });
      const raw = fs.readFileSync(file(), 'utf8');
      expect(raw).toBe(JSON.stringify(JSON.parse(raw)));
      expect(fresh().cursorFor('m_peer').sinceSeq).toBe(1);
    });

    it('keeps the reset and the full previous rows across a partial replay and commits the final pruning', () => {
      const store = fresh();
      store.applyPage('m_peer', page(1));
      store.applyPage('m_peer', page(2));
      store.applyPage('m_peer', { ...page(0), incarnation: 'next', incarnationChanged: true, records: [], done: false });
      const restart = fresh();
      expect(restart.cursorFor('m_peer')).toEqual({ incarnation: 'next', sinceSeq: 0 });
      expect(restart.allReplicas()[0].records).toHaveLength(2);
      restart.applyPage('m_peer', { ...page(3), incarnation: 'next', done: false, replicationSeq: 4 });
      const resume = fresh();
      expect(resume.cursorFor('m_peer').sinceSeq).toBe(3);
      expect(resume.allReplicas()[0].records).toHaveLength(3);
      resume.applyPage('m_peer', { ...page(4), incarnation: 'next' });
      vi.advanceTimersByTime(interval);
      expect(fresh().allReplicas()[0].records.map(r => r.id).sort()).toEqual(['row-3', 'row-4']);
    });

    it('keeps a failed first write readable and retries it without a directory entry', () => {
      const store = new CommitmentReplicaStore({ stateDir: tmpDir, logger: vi.fn() });
      vi.spyOn(fs, 'renameSync').mockImplementationOnce(() => { throw new Error('busy'); });
      expect(() => store.applyPage('m_peer', page(1))).toThrow('busy');
      expect(store.allReplicas()[0]?.records[0].id).toBe('row-1');
      vi.advanceTimersByTime(60_000);
      expect(fresh().cursorFor('m_peer').sinceSeq).toBe(1);
    });

    it('reports a failed timed rename and retries without another page', () => {
      const logger = vi.fn();
      const store = new CommitmentReplicaStore({ stateDir: tmpDir, logger });
      store.applyPage('m_peer', page(1));
      store.applyPage('m_peer', page(2));
      vi.spyOn(fs, 'renameSync').mockImplementationOnce(() => { throw new Error('disk busy'); });
      vi.advanceTimersByTime(interval);
      expect(logger).toHaveBeenCalledWith(expect.stringContaining('disk busy'));
      expect(fresh().cursorFor('m_peer').sinceSeq).toBe(1);
      expect(store.cursorFor('m_peer').sinceSeq).toBe(2);
      vi.advanceTimersByTime(60_000);
      expect(fresh().cursorFor('m_peer').sinceSeq).toBe(2);
    });
  });

  it('applies a page, persists atomically, survives a new instance (restart-proof)', () => {
    const a = new CommitmentReplicaStore({ stateDir: tmpDir });
    const r = a.applyPage('m_peer', { incarnation: 'inc-1', replicationSeq: 5, records: [servedRow()], nextSinceSeq: 5, done: true });
    expect(r.applied).toBe(1);
    const b = new CommitmentReplicaStore({ stateDir: tmpDir });
    expect(b.cursorFor('m_peer')).toEqual({ sinceSeq: 5, incarnation: 'inc-1' });
    expect(b.allReplicas()[0].records[0].id).toBe('CMT-001');
  });

  it('leaves out the copy of a withdrawn machine, keeps its file, and leaves out nobody else', () => {
    const store = new CommitmentReplicaStore({ stateDir: tmpDir });
    for (const m of ['m_gone', 'm_off', 'm_unlisted']) store.applyPage(m, { incarnation: 'inc-1', replicationSeq: 5, records: [{ ...servedRow(), originMachineId: m }], nextSinceSeq: 5, done: true });
    const registry = path.join(tmpDir, 'machines', 'registry.json');
    const owners = () => store.allReplicas().map((r) => r.ownerMachineId).sort();
    expect(owners()).toEqual(['m_gone', 'm_off', 'm_unlisted']); // no machine list: as before
    fs.mkdirSync(path.dirname(registry), { recursive: true });
    fs.writeFileSync(registry, JSON.stringify({ version: 1, machines: { m_gone: { status: 'revoked', revokedAt: '2026-01-02T00:00:00.000Z' }, m_off: { status: 'active', lastSeen: '2026-01-02T00:00:00.000Z' } } }));
    expect(owners()).toEqual(['m_off', 'm_unlisted']);
    expect(fs.existsSync(path.join(tmpDir, 'state', 'commitment-replicas', 'm_gone.json'))).toBe(true);
    fs.writeFileSync(registry, '{ broken');
    expect(owners()).toEqual(['m_gone', 'm_off', 'm_unlisted']); // an unreadable list leaves out nobody
  });

  it('an idle peer confirmed current by its advert reads as fresh, not hours stale (operator 2026-10-31)', () => {
    let t = Date.parse('2026-10-31T12:00:00Z');
    const store = new CommitmentReplicaStore({ stateDir: tmpDir, now: () => new Date(t) });
    store.applyPage('m_peer', { incarnation: 'inc-1', replicationSeq: 5, records: [servedRow()], nextSinceSeq: 5, done: true });
    t += 2 * 60 * 60 * 1000; // two quiet hours: nothing new to pull
    expect(store.allReplicas()[0].receivedAt).toBe('2026-10-31T12:00:00.000Z');
    expect(store.confirmCurrent('m_peer', { incarnation: 'inc-1', replicationSeq: 5 })).toBe(true);
    expect(store.allReplicas()[0].receivedAt).toBe('2026-10-31T14:00:00.000Z');
  });

  it('confirmCurrent refuses when the advert is ahead, the incarnation changed, or the replica is unknown', () => {
    const store = new CommitmentReplicaStore({ stateDir: tmpDir });
    store.applyPage('m_peer', { incarnation: 'inc-1', replicationSeq: 5, records: [servedRow()], nextSinceSeq: 5, done: true });
    expect(store.confirmCurrent('m_peer', { incarnation: 'inc-1', replicationSeq: 6 })).toBe(false);
    expect(store.confirmCurrent('m_peer', { incarnation: 'inc-2', replicationSeq: 5 })).toBe(false);
    expect(store.confirmCurrent('m_other', { incarnation: 'inc-1', replicationSeq: 0 })).toBe(false);
  });

  it('C1+C2: clamps out-of-enum owner/blockedOn on receive (untrusted-peer hardening, §4.1)', () => {
    const store = new CommitmentReplicaStore({ stateDir: tmpDir });
    // A peer (or corrupted row) sends garbage in the routing-significant enums.
    const evil = servedRow({
      id: 'CMT-007',
      owner: 'evil' as unknown as 'agent',
      blockedOn: 'whoknows' as unknown as 'none',
    });
    store.applyPage('m_peer', { incarnation: 'inc-1', replicationSeq: 5, records: [evil], nextSinceSeq: 5, done: true });
    const row = store.allReplicas()[0].records.find((c) => c.id === 'CMT-007');
    expect(row?.owner).toBe('agent'); // fail-safe default, never the un-handled value
    expect(row?.blockedOn).toBe('none');
  });

  it('C1+C2: preserves valid owner/blockedOn on receive', () => {
    const store = new CommitmentReplicaStore({ stateDir: tmpDir });
    const ok = servedRow({ id: 'CMT-008', owner: 'user', blockedOn: 'user-input' });
    store.applyPage('m_peer', { incarnation: 'inc-1', replicationSeq: 5, records: [ok], nextSinceSeq: 5, done: true });
    const row = store.allReplicas()[0].records.find((c) => c.id === 'CMT-008');
    expect(row?.owner).toBe('user');
    expect(row?.blockedOn).toBe('user-input');
  });

  it('FIRST-HOP WITH TEETH: rows claiming another machine are rejected + counted, never applied', () => {
    const store = new CommitmentReplicaStore({ stateDir: tmpDir });
    const r = store.applyPage('m_peer', {
      incarnation: 'inc-1',
      replicationSeq: 5,
      records: [servedRow(), servedRow({ id: 'CMT-099', originMachineId: 'm_third_party' })],
      nextSinceSeq: 5,
      done: true,
    });
    expect(r.applied).toBe(1);
    expect(r.forgedRows).toBe(1);
    expect(store.allReplicas()[0].records.map((c) => c.id)).toEqual(['CMT-001']);
  });

  it('incarnation change replaces the replica WHOLESALE (the restored-backup fence)', () => {
    const store = new CommitmentReplicaStore({ stateDir: tmpDir });
    store.applyPage('m_peer', { incarnation: 'inc-1', replicationSeq: 5, records: [servedRow()], nextSinceSeq: 5, done: true });
    const r = store.applyPage('m_peer', { incarnation: 'inc-2', replicationSeq: 1, records: [servedRow({ id: 'CMT-002' })], nextSinceSeq: 1, done: true });
    expect(r.replaced).toBe(true);
    const rows = store.allReplicas()[0].records;
    expect(rows.map((c) => c.id)).toEqual(['CMT-002']); // old rows gone, never merged
  });

  it('corrupt replica file → quarantined + fresh re-pull cursor, never silently merged', () => {
    const store = new CommitmentReplicaStore({ stateDir: tmpDir });
    store.applyPage('m_peer', { incarnation: 'inc-1', replicationSeq: 5, records: [servedRow()], nextSinceSeq: 5, done: true });
    const file = path.join(tmpDir, 'state', 'commitment-replicas', 'm_peer.json');
    fs.writeFileSync(file, '{not json');
    const fresh = new CommitmentReplicaStore({ stateDir: tmpDir });
    expect(fresh.cursorFor('m_peer')).toEqual({ sinceSeq: 0 }); // full re-pull
    const quarantined = fs.readdirSync(path.dirname(file)).filter((n) => n.includes('.corrupt-'));
    expect(quarantined).toHaveLength(1);
    fresh.applyPage('m_peer', { incarnation: 'rebuilt', replicationSeq: 1, records: [servedRow()], nextSinceSeq: 1, done: true });
    expect(new CommitmentReplicaStore({ stateDir: tmpDir }).cursorFor('m_peer')).toEqual({ incarnation: 'rebuilt', sinceSeq: 1 });
  });
});

describe('mergeCommitmentViews + resolveBareId (§3.1/§3.3)', () => {
  it('keeps malformed and proposed replica Orders out of generic deadlines without losing the rows', () => {
    const now = new Date('2026-12-12T16:00:00Z');
    const dueAt = '2026-12-12T15:00:00.000Z';
    const createdAt = '2026-12-12T14:00:00Z';
    const order: OrderBlock = {
      orderId: 'ord_0123456789abcdef0123',
      issuer: { conversationKey: 'telegram:101', verified: true },
      assignee: { conversationKey: 'telegram:202' },
      expectedResult: 'bench refreshed',
      kind: 'routine',
      dueAt,
      createdAt,
      unconfirmed: true,
      history: [{
        eventId: 'create-fixture',
        kind: 'create',
        at: createdAt,
        originMachineId: 'm_b',
        actor: { conversationKey: 'telegram:101', verified: true },
      }],
    };
    const peer = (id: string, payload?: OrderBlock): ReplicatedCommitment => ({
      ...fakeCommitment({ id, createdAt, order: payload, hardDeadlineAt: dueAt, softDeadlineAt: dueAt }),
      originMachineId: 'm_b',
    });
    const rows = mergeCommitmentViews({
      ownMachineId: 'm_a',
      own: [],
      replicas: [{
        ownerMachineId: 'm_b',
        receivedAt: now.toISOString(),
        records: [
          peer('CMT-bad', { ...order, history: undefined } as unknown as OrderBlock),
          peer('CMT-proposal', order),
          peer('CMT-ordinary'),
        ],
      }],
      now: () => now,
    });
    const projected = rows.map(projectCommitmentDeadlines);
    expect(projected).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'CMT-bad', order: undefined, softDeadlineAt: undefined }),
      expect.objectContaining({ id: 'CMT-proposal', order: expect.objectContaining({ dueAt }), softDeadlineAt: undefined }),
      expect.objectContaining({ id: 'CMT-ordinary', softDeadlineAt: dueAt }),
    ]));
    expect(summarizeCommitments(rows, now.getTime()).commitments).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'CMT-bad', dueAt: null, overdue: false }),
      expect.objectContaining({ id: 'CMT-proposal', dueAt: null, overdue: false }),
      expect.objectContaining({ id: 'CMT-ordinary', dueAt, overdue: true }),
    ]));
  });

  it('cross-machine id collision: two CMT-007s merge as TWO rows; bare-id resolution is 409-ambiguous; ?origin resolves', () => {
    const rows = mergeCommitmentViews({
      ownMachineId: 'm_a',
      own: [fakeCommitment({ id: 'CMT-007', originMachineId: 'm_a' })],
      replicas: [{
        ownerMachineId: 'm_b',
        receivedAt: new Date().toISOString(),
        records: [{ ...fakeCommitment({ id: 'CMT-007' }), originMachineId: 'm_b' } as ReplicatedCommitment],
      }],
    });
    expect(rows).toHaveLength(2); // NEVER collapsed — the round-1 headline catch
    expect(resolveBareId(rows, 'CMT-007')).toBe('ambiguous');
    const resolved = resolveBareId(rows, 'CMT-007', 'm_b');
    expect(resolved).not.toBe('ambiguous');
    expect((resolved as { originMachineId: string }).originMachineId).toBe('m_b');
  });

  describe('same-origin collapse (fb-6a8328a1 — restored copies are not a collision)', () => {
    const peerCopy = (id: string, origin: string) => ({ ...fakeCommitment({ id }), originMachineId: origin } as ReplicatedCommitment);

    it('restored OWN copy + the ORIGIN\'s replica (both origin m_b): ?origin=m_b resolves to the origin replica, not ambiguous', () => {
      const rows = mergeCommitmentViews({
        ownMachineId: 'm_a',
        own: [fakeCommitment({ id: 'CMT-2056', originMachineId: 'm_b' })],
        replicas: [{ ownerMachineId: 'm_b', receivedAt: new Date().toISOString(), records: [peerCopy('CMT-2056', 'm_b')] }],
      });
      expect(rows).toHaveLength(1); // an exact twin is shown once: the row the origin published
      const r = resolveBareId(rows, 'CMT-2056', 'm_b', 'm_a');
      expect(r).not.toBe('ambiguous');
      expect((r as { viewSource: string }).viewSource).toBe('replica');
      expect((r as { replicaOwnerMachineId: string }).replicaOwnerMachineId).toBe('m_b');
      // Bare id (no origin) collapses too: every match names one origin.
      expect((resolveBareId(rows, 'CMT-2056', undefined, 'm_a') as { viewSource: string }).viewSource).toBe('replica');
    });

    it('a restored copy that differs in ANY stored field stays visible beside the origin\'s row, and routing still goes to the origin', () => {
      const versions: Array<Partial<Commitment>> = [{ version: 1 }, { status: 'withdrawn' }, { userRequest: 'do the thing [redacted]' }, { aFieldAddedLater: 'x' } as Partial<Commitment>];
      for (const over of versions) {
        const rows = mergeCommitmentViews({
          ownMachineId: 'm_a',
          own: [fakeCommitment({ id: 'CMT-2056', originMachineId: 'm_b' })],
          replicas: [{ ownerMachineId: 'm_b', receivedAt: new Date().toISOString(), records: [{ ...peerCopy('CMT-2056', 'm_b'), ...over }] }],
        });
        expect(rows.map((r) => r.viewSource)).toEqual(['own', 'replica']);
        // The call shape without ownMachineId keeps its old verdict.
        expect(resolveBareId(rows, 'CMT-2056', 'm_b')).toBe('ambiguous');
        expect((resolveBareId(rows, 'CMT-2056', 'm_b', 'm_a') as { replicaOwnerMachineId: string }).replicaOwnerMachineId).toBe('m_b');
      }
    });

    it('the row kept for an exact twin is the origin\'s, with its publisher, age and pending mark; the stores are not changed', () => {
      const now = new Date('2026-12-25T12:00:00Z');
      const own = [fakeCommitment({ id: 'CMT-2056', originMachineId: 'm_b', resolution: undefined })];
      const records = [peerCopy('CMT-2056', 'm_b')];
      const before = JSON.stringify({ own, records });
      const rows = mergeCommitmentViews({
        ownMachineId: 'm_a', own,
        replicas: [{ ownerMachineId: 'm_b', receivedAt: '2026-12-25T11:59:00Z', records }],
        pendingKeys: new Set([compositeKey('m_b', 'CMT-2056')]), now: () => now,
      });
      expect(rows).toEqual([{ ...records[0], viewSource: 'replica', stalenessMs: 60_000, replicaOwnerMachineId: 'm_b', pendingMutation: true }]);
      expect(JSON.stringify({ own, records })).toBe(before);
    });

    it('a restored copy stays when its origin published nothing: origin absent, or the same copy held only by a third machine', () => {
      const own = [fakeCommitment({ id: 'CMT-2056', originMachineId: 'm_b' })];
      expect(mergeCommitmentViews({ ownMachineId: 'm_a', own, replicas: [] }).map((r) => r.viewSource)).toEqual(['own']);
      const third = mergeCommitmentViews({
        ownMachineId: 'm_a', own,
        replicas: [{ ownerMachineId: 'm_c', receivedAt: new Date().toISOString(), records: [peerCopy('CMT-2056', 'm_b')] }],
      });
      expect(third).toHaveLength(2);
    });

    it('the phone\'s counts: an exact twin counts once, two versions count as two, the same number from two machines stays two', () => {
      const now = Date.parse('2026-06-06T01:00:00Z');
      const total = (own: Commitment[], record: ReplicatedCommitment) => summarizeCommitments(mergeCommitmentViews({
        ownMachineId: 'm_a', own, replicas: [{ ownerMachineId: 'm_b', receivedAt: new Date(now).toISOString(), records: [record] }], now: () => new Date(now),
      }), now).commitments.length;
      expect(total([fakeCommitment({ originMachineId: 'm_b' })], peerCopy('CMT-001', 'm_b'))).toBe(1);
      expect(total([fakeCommitment({ originMachineId: 'm_b', version: 3 })], peerCopy('CMT-001', 'm_b'))).toBe(2);
      expect(total([fakeCommitment({ originMachineId: 'm_a' })], peerCopy('CMT-001', 'm_b'))).toBe(2);
    });

    it('origin is US + a peer holds a copy of our record: resolves to our OWN row', () => {
      const rows = mergeCommitmentViews({
        ownMachineId: 'm_b',
        own: [fakeCommitment({ id: 'CMT-2056', originMachineId: 'm_b' })],
        replicas: [{ ownerMachineId: 'm_a', receivedAt: new Date().toISOString(), records: [peerCopy('CMT-2056', 'm_b')] }],
      });
      const r = resolveBareId(rows, 'CMT-2056', 'm_b', 'm_b');
      expect((r as { viewSource: string }).viewSource).toBe('own');
    });

    it('distinct origins stay ambiguous without ?origin (the round-1 collision guarantee holds)', () => {
      const rows = mergeCommitmentViews({
        ownMachineId: 'm_a',
        own: [fakeCommitment({ id: 'CMT-007', originMachineId: 'm_a' })],
        replicas: [{ ownerMachineId: 'm_b', receivedAt: new Date().toISOString(), records: [peerCopy('CMT-007', 'm_b')] }],
      });
      expect(resolveBareId(rows, 'CMT-007', undefined, 'm_a')).toBe('ambiguous');
    });

    it('copies held only by third parties (no row published by the origin) stay ambiguous — never guessed between', () => {
      const rows = mergeCommitmentViews({
        ownMachineId: 'm_a',
        own: [fakeCommitment({ id: 'CMT-9', originMachineId: 'm_gone' })],
        replicas: [{ ownerMachineId: 'm_c', receivedAt: new Date().toISOString(), records: [peerCopy('CMT-9', 'm_gone')] }],
      });
      expect(resolveBareId(rows, 'CMT-9', 'm_gone', 'm_a')).toBe('ambiguous');
    });
  });

  it('replica rows carry viewSource + stalenessMs; pendingMutation is COMPUTED from the ledger join', () => {
    const past = new Date(Date.now() - 120_000).toISOString();
    const rows = mergeCommitmentViews({
      ownMachineId: 'm_a',
      own: [],
      replicas: [{ ownerMachineId: 'm_b', receivedAt: past, records: [{ ...fakeCommitment(), originMachineId: 'm_b' } as ReplicatedCommitment] }],
      pendingKeys: new Set([compositeKey('m_b', 'CMT-001')]),
    });
    expect(rows[0].viewSource).toBe('replica');
    expect(rows[0].stalenessMs).toBeGreaterThanOrEqual(120_000);
    expect(rows[0].pendingMutation).toBe(true);
  });

  it('possibleDuplicateOf flags cross-machine same-topic open pairs (heuristic, both directions)', () => {
    const rows = mergeCommitmentViews({
      ownMachineId: 'm_a',
      own: [fakeCommitment({ id: 'CMT-003', topicId: 42, originMachineId: 'm_a' })],
      replicas: [{
        ownerMachineId: 'm_b',
        receivedAt: new Date().toISOString(),
        records: [{ ...fakeCommitment({ id: 'CMT-009', topicId: 42 }), originMachineId: 'm_b' } as ReplicatedCommitment],
      }],
    });
    expect(rows[0].possibleDuplicateOf).toEqual([compositeKey('m_b', 'CMT-009')]);
    expect(rows[1].possibleDuplicateOf).toEqual([compositeKey('m_a', 'CMT-003')]);
  });
});

describe('CommitmentTracker — P1.5 bookkeeping (§3.1/§3.2)', () => {
  function makeTracker(origin?: string): CommitmentTracker {
    return new CommitmentTracker({
      stateDir: tmpDir,
      liveConfig: new LiveConfig(tmpDir),
      ...(origin ? { originMachineId: origin } : {}),
    });
  }

  it('stamps originMachineId at creation; replicationSeq bumps on creation + state mutation', async () => {
    const t = makeTracker('m_self');
    const c = t.record({ userRequest: 'promise X', type: 'follow-up', source: 'manual' } as Parameters<CommitmentTracker['record']>[0]);
    expect(c.originMachineId).toBe('m_self');
    const seqAfterCreate = t.getReplicationAdvert()!.replicationSeq;
    expect(c.lastMutatedSeq).toBe(seqAfterCreate);
    await t.mutate(c.id, (d) => ({ ...d, status: 'delivered' as const }));
    expect(t.getReplicationAdvert()!.replicationSeq).toBeGreaterThan(seqAfterCreate);
  });

  it('beacon-bookkeeping writes do NOT bump replicationSeq (write-amplification guard)', async () => {
    const t = makeTracker('m_self');
    const c = t.record({ userRequest: 'promise Y', type: 'follow-up', source: 'manual' } as Parameters<CommitmentTracker['record']>[0]);
    const seq = t.getReplicationAdvert()!.replicationSeq;
    await t.mutate(c.id, (d) => ({ ...d, lastHeartbeatAt: new Date().toISOString(), heartbeatCount: 5, consecutiveUnchanged: 2 }));
    expect(t.getReplicationAdvert()!.replicationSeq).toBe(seq); // unchanged
  });

  it('legacy store backfill: seeds replicationSeq + incarnation + per-record lastMutatedSeq (full first pull)', () => {
    const storeDir = path.join(tmpDir, 'state');
    fs.mkdirSync(storeDir, { recursive: true });
    fs.writeFileSync(
      path.join(storeDir, 'commitments.json'),
      JSON.stringify({ version: 2, commitments: [fakeCommitment()], lastModified: new Date().toISOString() }),
    );
    const t = makeTracker();
    const advert = t.getReplicationAdvert();
    expect(advert).not.toBeNull();
    expect(advert!.replicationSeq).toBe(1);
    expect(advert!.incarnation).toBeTruthy();
    expect(t.getAll()[0].lastMutatedSeq).toBe(1); // serves on a from-0 pull
  });

  it('rewind detection: a store restored BELOW the meta high-water re-mints the incarnation', () => {
    const t1 = makeTracker('m_self');
    const c = t1.record({ userRequest: 'Z', type: 'follow-up', source: 'manual' } as Parameters<CommitmentTracker['record']>[0]);
    void c;
    const inc1 = t1.getReplicationAdvert()!.incarnation;
    // Simulate a backup-restore: rewind the store's replicationSeq below the
    // meta sidecar's high-water.
    const storeFile = path.join(tmpDir, 'state', 'commitments.json');
    const data = JSON.parse(fs.readFileSync(storeFile, 'utf-8'));
    data.replicationSeq = 1;
    fs.writeFileSync(storeFile, JSON.stringify(data));
    fs.writeFileSync(`${storeFile}.meta.json`, JSON.stringify({ highWaterSeq: 99 }));
    const t2 = makeTracker('m_self');
    expect(t2.getReplicationAdvert()!.incarnation).not.toBe(inc1); // re-minted
  });

  it('one-time tied-paging repair: a store saved before the fix re-mints its incarnation once, then it is stable', () => {
    const storeDir = path.join(tmpDir, 'state');
    fs.mkdirSync(storeDir, { recursive: true });
    const storeFile = path.join(storeDir, 'commitments.json');
    fs.writeFileSync(storeFile, JSON.stringify({
      version: 2, commitments: [fakeCommitment({ lastMutatedSeq: 1 })], lastModified: new Date().toISOString(),
      replicationSeq: 3, storeIncarnation: 'inc-before-fix',
    }));
    const t1 = makeTracker('m_self');
    const inc1 = t1.getReplicationAdvert()!.incarnation;
    expect(inc1).not.toBe('inc-before-fix'); // peers will replay from 0 once
    expect(t1.getReplicationAdvert()!.replicationSeq).toBe(3); // sequence untouched
    t1.record({ userRequest: 'save me', type: 'follow-up', source: 'manual' } as Parameters<CommitmentTracker['record']>[0]);
    const t2 = makeTracker('m_self');
    expect(t2.getReplicationAdvert()!.incarnation).toBe(inc1); // persisted: no second replay
  });

  it('the repair is written before it can be advertised: a restart before any ordinary save keeps the same incarnation', () => {
    const storeDir = path.join(tmpDir, 'state');
    fs.mkdirSync(storeDir, { recursive: true });
    const storeFile = path.join(storeDir, 'commitments.json');
    fs.writeFileSync(storeFile, JSON.stringify({
      version: 2, commitments: [fakeCommitment({ lastMutatedSeq: 1 })], lastModified: new Date().toISOString(),
      replicationSeq: 3, storeIncarnation: 'inc-before-fix',
    }));
    const inc1 = makeTracker('m_self').getReplicationAdvert()!.incarnation; // no record(), no mutate
    const onDisk = JSON.parse(fs.readFileSync(storeFile, 'utf-8'));
    expect(onDisk.storeIncarnation).toBe(inc1);
    expect(onDisk.tiedPagingRepair).toBe(1);
    expect(makeTracker('m_self').getReplicationAdvert()!.incarnation).toBe(inc1); // no second reset
  });

  it('a fresh store is born repaired (no needless replay on first restart)', () => {
    const t1 = makeTracker('m_self');
    t1.record({ userRequest: 'first', type: 'follow-up', source: 'manual' } as Parameters<CommitmentTracker['record']>[0]);
    const inc1 = t1.getReplicationAdvert()!.incarnation;
    expect(makeTracker('m_self').getReplicationAdvert()!.incarnation).toBe(inc1);
  });
});
