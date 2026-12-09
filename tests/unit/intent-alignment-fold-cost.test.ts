/**
 * IntentStore fold cost (CMT-2921, repair PR 1): the request-tracking fold ran on the main thread
 * several times per message and about eight times per review pass, and every call re-read the peer
 * journals and serialised every record just to build its cache key. These tests pin the repaired
 * contract:
 *   - fold(false) never re-reads the peer journals once it has read them;
 *   - fold(true) re-reads them, but an unchanged ledger is not folded again;
 *   - any own write or peer change is seen by the next fold (no stale cache);
 *   - the cached fold always equals a fresh fold over the same records.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { IntentStore, SLOW_FOLD_MS } from '../../src/intentAlignment/IntentStore.js';
import { INTENT_REQUEST_STORE } from '../../src/intentAlignment/IntentRecords.js';
import { foldLedger } from '../../src/intentAlignment/IntentLedger.js';
import type { ReceiptRecord, IntentRecord } from '../../src/intentAlignment/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

let dir: string;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uia-fold-')); });
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/intent-alignment-fold-cost.test.ts' }); });

function receipt(n: number, over: Partial<ReceiptRecord> = {}): ReceiptRecord {
  return {
    t: 'receipt', sourceKey: `telegram:default:telegram_42:${n}`, provider: 'telegram', conversationKey: 'telegram:42', nativeId: String(n),
    at: new Date(Date.UTC(2026, 11, 2, 10, 0, n)).toISOString(), aliases: [], identity: 'verified', requester: 'owner-1', role: 'owner',
    textHash: 'a'.repeat(64), status: 'judged', attempts: 0, rejudged: false,
    asks: [{ kind: 'new-request', requestId: `ir-${n}`, projectTag: null, dueAt: null, priorityWeight: 0 }],
    confined: false, backfill: false, identityPasses: 0, ...over,
  };
}

type Rep = { origin: string; data: Record<string, unknown>; hlcPhysical: number; hlcLogical?: number; hlcNode?: string };

function peerSource() {
  const rows: Rep[] = [];
  let reads = 0;
  return {
    rows,
    reads: () => reads,
    loadReplicas: (store: string): Rep[] => { reads++; return store === INTENT_REQUEST_STORE ? rows.map((r) => ({ ...r })) : []; },
  };
}

describe('IntentStore fold cost', () => {
  it('fold(false) reads the peer journals once, then reuses that read', () => {
    const peers = peerSource();
    const s = new IntentStore({ stateDir: dir, machineId: 'm1', loadReplicas: peers.loadReplicas });
    s.fold(false);
    const afterFirst = peers.reads();
    expect(afterFirst).toBeGreaterThan(0);
    for (let i = 0; i < 5; i++) { s.put(receipt(i)); s.fold(false); }
    expect(peers.reads()).toBe(afterFirst);
    expect(s.fold(false).requests.size).toBe(5);
  });

  it('fold(true) re-reads peers but does not fold an unchanged ledger again', () => {
    const peers = peerSource();
    const s = new IntentStore({ stateDir: dir, machineId: 'm1', loadReplicas: peers.loadReplicas });
    s.put(receipt(1));
    const first = s.fold(true);
    const folds = s.stats.folds;
    // The counter exists (old code had none, and undefined === undefined would pass).
    expect(typeof folds).toBe('number');
    expect(folds).toBeGreaterThan(0);
    for (let i = 0; i < 8; i++) expect(s.fold(true)).toBe(first);
    expect(s.stats.folds).toBe(folds);
    expect(peers.reads()).toBeGreaterThan(8);
  });

  it('an own write is seen by the next fold, with or without a peer refresh', () => {
    const s = new IntentStore({ stateDir: dir, machineId: 'm1', loadReplicas: peerSource().loadReplicas });
    expect(s.fold(false).requests.has('ir-1')).toBe(false);
    s.put(receipt(1));
    expect(s.fold(false).requests.has('ir-1')).toBe(true);
    s.put(receipt(2));
    expect(s.fold(true).requests.has('ir-2')).toBe(true);
  });

  it('a peer change is seen by fold(true), including an update with a newer write time', () => {
    const peers = peerSource();
    const s = new IntentStore({ stateDir: dir, machineId: 'm1', loadReplicas: peers.loadReplicas });
    expect(s.fold(true).requests.size).toBe(0);
    peers.rows.push({ origin: 'm2', data: { rec: receipt(7) }, hlcPhysical: 10 });
    expect(s.fold(true).requests.get('ir-7')?.state).toBe('open');
    peers.rows[0] = { origin: 'm2', data: { rec: receipt(7, { asks: [{ kind: 'standing-rule', requestId: 'ir-7', projectTag: null, dueAt: null, priorityWeight: 0 }] }) }, hlcPhysical: 11 };
    expect(s.fold(true).requests.get('ir-7')?.standingRule).toBe(true);
    // fold(false) keeps the last peer read: it sees the update now that fold(true) has read it.
    expect(s.fold(false).requests.get('ir-7')?.standingRule).toBe(true);
  });

  it('a peer rewrite in the same millisecond (only the logical counter moves) is still seen', () => {
    const peers = peerSource();
    const s = new IntentStore({ stateDir: dir, machineId: 'm1', loadReplicas: peers.loadReplicas });
    peers.rows.push({ origin: 'm2', data: { rec: receipt(8) }, hlcPhysical: 50, hlcLogical: 0, hlcNode: 'm2' });
    expect(s.fold(true).requests.get('ir-8')?.standingRule).toBeFalsy();
    peers.rows[0] = { origin: 'm2', data: { rec: receipt(8, { asks: [{ kind: 'standing-rule', requestId: 'ir-8', projectTag: null, dueAt: null, priorityWeight: 0 }] }) }, hlcPhysical: 50, hlcLogical: 1, hlcNode: 'm2' };
    expect(s.fold(true).requests.get('ir-8')?.standingRule).toBe(true);
  });

  it('own-origin and invalid replicas are still ignored', () => {
    const peers = peerSource();
    peers.rows.push({ origin: 'm1', data: { rec: receipt(3) }, hlcPhysical: 1 }, { origin: 'm2', data: { rec: { t: 'garbage' } }, hlcPhysical: 2 });
    const s = new IntentStore({ stateDir: dir, machineId: 'm1', loadReplicas: peers.loadReplicas });
    expect(s.fold(true).requests.size).toBe(0);
  });

  it('the cached fold always equals a fresh fold over the same records (random sequences)', () => {
    let seed = 12345;
    const rand = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
    for (let round = 0; round < 20; round++) {
      const roundDir = fs.mkdtempSync(path.join(dir, 'r-'));
      const peers = peerSource();
      const s = new IntentStore({ stateDir: roundDir, machineId: 'm1', loadReplicas: peers.loadReplicas });
      let hlc = 1;
      // The peer rows as of the store's last peer read (its first fold, or any fold(true)).
      let seen: Rep[] | null = null;
      for (let step = 0; step < 40; step++) {
        const n = rand(12);
        const pick = rand(4);
        if (pick === 0) s.put(receipt(n, { at: new Date(Date.UTC(2026, 11, 2, 10, rand(60), n)).toISOString() }));
        // Peer writes often share a physical time; the logical counter tells them apart.
        else if (pick === 1) { const same = rand(2) === 0; peers.rows.push({ origin: 'm2', data: { rec: receipt(100 + n, { at: new Date(Date.UTC(2026, 11, 2, 11, rand(60), n)).toISOString() }) }, hlcPhysical: same ? hlc : ++hlc, hlcLogical: step, hlcNode: 'm2' }); }
        else if (pick === 2) s.put({ t: 'merge', fromId: `ir-${n}`, intoId: `ir-${rand(12)}`, at: new Date(Date.UTC(2026, 11, 3)).toISOString(), reason: 'same' } as unknown as IntentRecord);
        const refresh = rand(2) === 0;
        if (refresh || seen === null) seen = peers.rows.map((r) => ({ ...r }));
        const cached = s.fold(refresh);
        // fold(false) must equal a fresh fold over the CURRENT own logs and the peer rows of the last read.
        if (!refresh) {
          const snap = seen;
          const asOfLastRead = new IntentStore({ stateDir: roundDir, machineId: 'm1', loadReplicas: (st: string) => (st === INTENT_REQUEST_STORE ? snap.map((r) => ({ ...r })) : []) });
          expect(JSON.stringify([...cached.requests.entries()])).toBe(JSON.stringify([...foldLedger(asOfLastRead.all(true)).requests.entries()]));
        }
        // A fresh store over the same logs and the same peer rows, folded once with nothing cached.
        const fresh = new IntentStore({ stateDir: roundDir, machineId: 'm1', loadReplicas: peers.loadReplicas });
        const expected = refresh ? foldLedger(fresh.all(true)) : null;
        if (expected) {
          expect([...cached.requests.keys()].sort()).toEqual([...expected.requests.keys()].sort());
          expect(cached.receipts.map((r) => r.sourceKey)).toEqual(expected.receipts.map((r) => r.sourceKey));
        }
      }
      // After a final refresh the cached fold equals the fresh one exactly.
      const finalFresh = new IntentStore({ stateDir: roundDir, machineId: 'm1', loadReplicas: peers.loadReplicas });
      expect(JSON.stringify([...s.fold(true).requests.entries()])).toBe(JSON.stringify([...foldLedger(finalFresh.all(true)).requests.entries()]));
    }
  });
});

/**
 * Slow-fold warning (CMT-3248): a single fold over SLOW_FOLD_MS (50 ms) is counted and logged once,
 * so a regression of the CMT-2921 repair shows up without anyone timing by hand. The clock is injected:
 * each real fold reads it exactly twice (start, end); a cached fold reads it not at all.
 */
describe('IntentStore slow-fold warning', () => {
  function steppedClock(...ticks: number[]) {
    let i = 0;
    return () => ticks[Math.min(i++, ticks.length - 1)];
  }

  it('a fold at or under 50 ms records nothing', () => {
    const lines: string[] = [];
    const s = new IntentStore({ stateDir: dir, machineId: 'm1', clock: steppedClock(1000, 1010, 2000, 2050), warn: (l) => lines.push(l) });
    s.put(receipt(1));
    s.fold(false); // 10 ms
    s.put(receipt(2));
    s.fold(false); // exactly 50 ms: not over the limit
    expect(SLOW_FOLD_MS).toBe(50);
    expect(s.stats.folds).toBe(2);
    expect(s.stats.slowFolds).toBe(0);
    expect(s.stats.lastSlowFoldMs).toBe(0);
    expect(lines).toEqual([]);
  });

  it('a fold over 50 ms records exactly once with its duration, and a cached repeat adds nothing', () => {
    const lines: string[] = [];
    const s = new IntentStore({ stateDir: dir, machineId: 'm1', clock: steppedClock(100, 175.4), warn: (l) => lines.push(l) });
    s.put(receipt(1));
    const first = s.fold(false); // 75.4 ms
    for (let i = 0; i < 3; i++) expect(s.fold(false)).toBe(first); // cached: not timed, not recorded again
    expect(s.stats.slowFolds).toBe(1);
    expect(s.stats.lastSlowFoldMs).toBe(75);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('75 ms');
  });

  it('a throwing warn never breaks the fold', () => {
    const s = new IntentStore({ stateDir: dir, machineId: 'm1', clock: steppedClock(0, 500), warn: () => { throw new Error('log down'); } });
    s.put(receipt(1));
    expect(s.fold(false).requests.has('ir-1')).toBe(true);
    expect(s.stats.slowFolds).toBe(1);
  });
});
