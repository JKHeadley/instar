// safe-fs-allow: test fixture teardown uses SafeFsExecutor.safeRmSync on tmp dirs only.
/**
 * Unit — ReplicatedPeerStreamReader (WS2 send-side, §3.3/§3.4 — the union-read +
 * witness + loadOwnEntries source).
 *
 * Proves the reader materializes the union's per-origin records from the OWN journal
 * stream (written by CoherenceJournal) AND a PEER replica stream (written by
 * JournalSyncApplier under first-hop binding) — folding to the latest per
 * (origin, recordKey) by HLC, keeping a tombstone — and that loadWitness returns the
 * MAX held HLC and loadOwnEntries serves only this machine's own entries.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

import { CoherenceJournal } from '../../src/core/CoherenceJournal.js';
import { JournalSyncApplier, type ApplyBatchStream } from '../../src/core/JournalSyncApplier.js';
import { ReplicatedPeerStreamReader } from '../../src/core/ReplicatedPeerStreamReader.js';
import { ReplicatedStoreReader } from '../../src/core/ReplicatedStoreReader.js';
import { ConflictStore } from '../../src/core/ConflictStore.js';
import { DroppedOriginRegistry } from '../../src/core/RollbackUnmerge.js';
import { ReplicatedKindRegistry } from '../../src/core/ReplicatedRecordEnvelope.js';
import {
  LEARNING_KIND_REGISTRATION,
  LEARNING_RECORD_KIND,
  LEARNING_STORE_KEY,
  buildLearningRecordData,
  buildLearningTombstoneData,
  deriveLearningRecordKey,
} from '../../src/core/LearningsReplicatedStore.js';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import type { JournalEntry, JournalFs } from '../../src/core/CoherenceJournal.js';
import type { LearningEntry, LearningSource } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ReplicatedRecordEmitter, type ReplicatedRecordEmitterClock } from '../../src/core/ReplicatedRecordEmitter.js';
import type { OriginRecord } from '../../src/core/UnionReader.js';

const SELF = 'm_self';
const PEER = 'm_peer';

function reg(): ReplicatedKindRegistry {
  const r = new ReplicatedKindRegistry();
  r.register(LEARNING_KIND_REGISTRATION);
  return r;
}
function hlc(physical: number, node: string, logical = 0): HlcTimestamp {
  return { physical, logical, node };
}
function learning(over: Partial<LearningEntry> = {}): LearningEntry {
  return {
    id: 'LRN-001', title: 'tmux colon', category: 'ops',
    description: 'desc', source: { discoveredAt: '2026-06-15T00:00:00.000Z' },
    tags: [], applied: false, ...over,
  };
}
const SRC: LearningSource = { discoveredAt: '2026-06-15T00:00:00.000Z' };

/** Apply a peer learning-record as a first-hop-bound journal batch (writes peers/<PEER>...). */
function applyPeerRecord(applier: JournalSyncApplier, data: Record<string, unknown>, seq: number): void {
  const entry: JournalEntry = { seq, ts: new Date(2026, 5, 15).toISOString(), machine: PEER, kind: LEARNING_RECORD_KIND, data };
  const batch: ApplyBatchStream[] = [{ kind: LEARNING_RECORD_KIND, incarnation: 'inc-peer', entries: [entry] }];
  applier.apply(PEER, batch);
}

function attachWitnessObservers(
  journal: CoherenceJournal,
  applier: JournalSyncApplier,
  readerRef: () => ReplicatedPeerStreamReader,
): void {
  journal.setReplicatedRecordCommitObserver((kind, entries) => readerRef().observeCommittedEntries(kind, entries));
  applier.setReplicatedRecordCommitObserver((_sender, kind, entries) => readerRef().observeCommittedEntries(kind, entries));
}

function maxHlc(records: OriginRecord[]): HlcTimestamp | undefined {
  let max: HlcTimestamp | undefined;
  for (const r of records) {
    if (!max || r.envelope.hlc.physical > max.physical || (r.envelope.hlc.physical === max.physical && r.envelope.hlc.logical > max.logical)) {
      max = r.envelope.hlc;
    }
  }
  return max;
}

function countingFs(): { io: JournalFs; reads: () => number; reset: () => void } {
  let readCount = 0;
  const io = { ...fs } as unknown as JournalFs;
  io.readSync = (...args: Parameters<typeof fs.readSync>) => {
    readCount++;
    return fs.readSync(...args);
  };
  return {
    io,
    reads: () => readCount,
    reset: () => { readCount = 0; },
  };
}

describe('ReplicatedPeerStreamReader', () => {
  let dir: string;
  let journal: CoherenceJournal;
  let applier: JournalSyncApplier;
  let reader: ReplicatedPeerStreamReader;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'psr-'));
    const registry = reg();
    journal = new CoherenceJournal({ stateDir: dir, machineId: SELF, flushIntervalMs: 1_000_000 });
    journal.open();
    journal.setReplicatedKindRegistry(registry);
    applier = new JournalSyncApplier({ stateDir: dir, replicatedRegistry: registry });
    reader = new ReplicatedPeerStreamReader({ stateDir: dir, registry, selfMachineId: SELF, autoRebuild: false });
    attachWitnessObservers(journal, applier, () => reader);
  });
  afterEach(() => {
    try { journal.close(); } catch { /* best-effort */ }
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/ReplicatedPeerStreamReader.test.ts' });
  });

  it('does not scan a large journal on the boot-critical constructor path', () => {
    const journalDir = path.join(dir, 'state', 'coherence-journal');
    fs.mkdirSync(journalDir, { recursive: true });
    const data = buildLearningRecordData({ record: learning(), hlc: hlc(1000, SELF), origin: SELF })!;
    const line = `${JSON.stringify({ seq: 1, ts: '2026-07-10T00:00:00.000Z', machine: SELF, kind: LEARNING_RECORD_KIND, data })}\n`;
    fs.writeFileSync(path.join(journalDir, `${SELF}.${LEARNING_RECORD_KIND}.jsonl`), line.repeat(25_000));
    const counted = countingFs();

    const bootReader = new ReplicatedPeerStreamReader({ stateDir: dir, registry: reg(), selfMachineId: SELF, fsImpl: counted.io });

    expect(counted.reads()).toBe(0);
    void bootReader;
  });

  it('materializes OWN + PEER records as distinct origins for the same recordKey', () => {
    // Same lesson learned on both machines ⇒ same recordKey, two origins.
    const rk = deriveLearningRecordKey('tmux colon', 'ops', SRC)!;
    journal.emitReplicatedRecord(LEARNING_RECORD_KIND, buildLearningRecordData({ record: learning(), hlc: hlc(1000, SELF), origin: SELF })!);
    journal.flush();
    applyPeerRecord(applier, buildLearningRecordData({ record: learning(), hlc: hlc(1500, PEER), origin: PEER })!, 1);

    const origins = reader.loadOriginRecords(LEARNING_STORE_KEY, rk);
    expect(origins).toHaveLength(2);
    expect(origins.map((o) => o.origin).sort()).toEqual([PEER, SELF].sort());
    expect(reader.listRecordKeys(LEARNING_STORE_KEY)).toEqual([rk]);
  });

  it('folds to the LATEST record per (origin, recordKey) by HLC', () => {
    const rk = deriveLearningRecordKey('tmux colon', 'ops', SRC)!;
    // Two OWN emits for the same key, the later (applied=true) at a higher HLC.
    journal.emitReplicatedRecord(LEARNING_RECORD_KIND, buildLearningRecordData({ record: learning({ applied: false }), hlc: hlc(1000, SELF), origin: SELF })!);
    journal.emitReplicatedRecord(LEARNING_RECORD_KIND, buildLearningRecordData({ record: learning({ applied: true }), hlc: hlc(2000, SELF), origin: SELF })!);
    journal.flush();

    const origins = reader.loadOriginRecords(LEARNING_STORE_KEY, rk);
    expect(origins).toHaveLength(1);
    expect(origins[0].envelope.hlc.physical).toBe(2000);
    expect(origins[0].data.applied).toBe(true);
  });

  it('keeps a tombstone (op:delete) as the latest record', () => {
    const rk = deriveLearningRecordKey('tmux colon', 'ops', SRC)!;
    journal.emitReplicatedRecord(LEARNING_RECORD_KIND, buildLearningRecordData({ record: learning(), hlc: hlc(1000, SELF), origin: SELF })!);
    journal.emitReplicatedRecord(LEARNING_RECORD_KIND, buildLearningTombstoneData({ title: 'tmux colon', category: 'ops', source: SRC, hlc: hlc(3000, SELF), origin: SELF, deletedAt: '2026-06-15T01:00:00.000Z' })!);
    journal.flush();

    const origins = reader.loadOriginRecords(LEARNING_STORE_KEY, rk);
    expect(origins).toHaveLength(1);
    expect(origins[0].envelope.op).toBe('delete');
  });

  it('loadWitness returns the MAX held HLC across origins (the observed source)', () => {
    const rk = deriveLearningRecordKey('tmux colon', 'ops', SRC)!;
    journal.emitReplicatedRecord(LEARNING_RECORD_KIND, buildLearningRecordData({ record: learning(), hlc: hlc(1000, SELF), origin: SELF })!);
    journal.flush();
    applyPeerRecord(applier, buildLearningRecordData({ record: learning(), hlc: hlc(2500, PEER), origin: PEER })!, 1);

    const witness = reader.loadWitness(LEARNING_STORE_KEY, rk);
    expect(witness?.physical).toBe(2500);
  });

  it('loadWitness is undefined for an unheld key (first write)', () => {
    expect(reader.loadWitness(LEARNING_STORE_KEY, 'never-seen')).toBeUndefined();
  });

  it('keeps the derived witness index correct across own and peer updates', () => {
    const rk = deriveLearningRecordKey('tmux colon', 'ops', SRC)!;
    journal.emitReplicatedRecord(LEARNING_RECORD_KIND, buildLearningRecordData({ record: learning({ applied: false }), hlc: hlc(1000, SELF), origin: SELF })!);
    journal.flush();
    expect(reader.loadWitness(LEARNING_STORE_KEY, rk)).toEqual(maxHlc(reader.loadOriginRecords(LEARNING_STORE_KEY, rk)));
    expect(reader.loadWitness(LEARNING_STORE_KEY, rk)?.physical).toBe(1000);

    applyPeerRecord(applier, buildLearningRecordData({ record: learning({ applied: false }), hlc: hlc(2500, PEER), origin: PEER })!, 1);
    expect(reader.loadWitness(LEARNING_STORE_KEY, rk)).toEqual(maxHlc(reader.loadOriginRecords(LEARNING_STORE_KEY, rk)));
    expect(reader.loadWitness(LEARNING_STORE_KEY, rk)?.physical).toBe(2500);

    journal.emitReplicatedRecord(LEARNING_RECORD_KIND, buildLearningRecordData({ record: learning({ applied: true }), hlc: hlc(3000, SELF), origin: SELF })!);
    journal.flush();
    expect(reader.loadWitness(LEARNING_STORE_KEY, rk)).toEqual(maxHlc(reader.loadOriginRecords(LEARNING_STORE_KEY, rk)));
    expect(reader.loadWitness(LEARNING_STORE_KEY, rk)?.physical).toBe(3000);
  });

  it('does not read journal bytes during an emit witness lookup once the index is built', async () => {
    const rk = deriveLearningRecordKey('tmux colon', 'ops', SRC)!;
    journal.emitReplicatedRecord(LEARNING_RECORD_KIND, buildLearningRecordData({ record: learning(), hlc: hlc(1000, SELF), origin: SELF })!);
    journal.flush();

    const counted = countingFs();
    const indexedReader = new ReplicatedPeerStreamReader({ stateDir: dir, registry: reg(), selfMachineId: SELF, fsImpl: counted.io, autoRebuild: false });
    expect(counted.reads()).toBe(0);
    await indexedReader.rebuildWitnessIndexAsync();
    expect(counted.reads()).toBeGreaterThan(0);
    counted.reset();

    const emitted: Record<string, unknown>[] = [];
    const emitter = new ReplicatedRecordEmitter({
      journal: { emitReplicatedRecord: (_kind, data) => { emitted.push(data); } },
      clock: { tick: () => hlc(2000, SELF) } satisfies ReplicatedRecordEmitterClock,
      registry: reg(),
      origin: SELF,
      stores: () => ({ learnings: { enabled: true } }),
      loadWitness: (store, recordKey) => indexedReader.loadWitness(store, recordKey),
    });
    emitter.emit(LEARNING_STORE_KEY, rk, (nextHlc, origin, observed) => ({
      ...buildLearningRecordData({ record: learning({ applied: true }), hlc: nextHlc, origin })!,
      ...(observed ? { observed } : {}),
    }));

    expect(emitted).toHaveLength(1);
    expect((emitted[0].observed as HlcTimestamp).physical).toBe(1000);
    expect(counted.reads()).toBe(0);
  });

  it('rebuilds the witness index from authoritative journal streams after in-memory loss', async () => {
    const rk = deriveLearningRecordKey('tmux colon', 'ops', SRC)!;
    journal.emitReplicatedRecord(LEARNING_RECORD_KIND, buildLearningRecordData({ record: learning(), hlc: hlc(1000, SELF), origin: SELF })!);
    journal.flush();
    applyPeerRecord(applier, buildLearningRecordData({ record: learning(), hlc: hlc(2500, PEER), origin: PEER })!, 1);

    const rebuilt = new ReplicatedPeerStreamReader({ stateDir: dir, registry: reg(), selfMachineId: SELF, autoRebuild: false });
    await rebuilt.rebuildWitnessIndexAsync();
    expect(rebuilt.loadWitness(LEARNING_STORE_KEY, rk)?.physical).toBe(2500);
  });

  it('loadOwnEntries serves only THIS machine\'s own entries; {} for a foreign origin', () => {
    journal.emitReplicatedRecord(LEARNING_RECORD_KIND, buildLearningRecordData({ record: learning(), hlc: hlc(1000, SELF), origin: SELF })!);
    journal.flush();

    const own = reader.loadOwnEntries(LEARNING_STORE_KEY, SELF);
    expect(own[LEARNING_RECORD_KIND]).toBeDefined();
    expect(own[LEARNING_RECORD_KIND].length).toBe(1);
    expect(own[LEARNING_RECORD_KIND][0].machine).toBe(SELF);
    // Single-origin: a request for a foreign origin returns nothing.
    expect(reader.loadOwnEntries(LEARNING_STORE_KEY, PEER)).toEqual({});
  });

  describe('fold cache', () => {
    const write = (id: string, physical: number, seq: number) => applyPeerRecord(applier,
      buildLearningRecordData({ record: learning({ id, title: id }), hlc: hlc(physical, PEER), origin: PEER })!, seq);
    const keys = () => reader.listRecordKeys(LEARNING_STORE_KEY);
    const counted = () => {
      const c = countingFs();
      return { c, r: new ReplicatedPeerStreamReader({ stateDir: dir, registry: reg(), selfMachineId: SELF, fsImpl: c.io, autoRebuild: false }) };
    };

    it('an unchanged store is read once, however many keys are asked for', () => {
      write('LRN-001', 1000, 1);
      const { c, r } = counted();
      const [key] = r.listRecordKeys(LEARNING_STORE_KEY);
      expect(c.reads()).toBeGreaterThan(0);
      c.reset();
      for (let i = 0; i < 5; i++) r.loadOriginRecords(LEARNING_STORE_KEY, key);
      r.loadAllOriginRecords(LEARNING_STORE_KEY);
      expect(c.reads()).toBe(0);
    });

    it('a full read through the union lists the stream folders once, not once per record', () => {
      for (let i = 0; i < 50; i++) write(`LRN-${100 + i}`, 1000 + i, i + 1);
      let listings = 0;
      const io = { ...fs } as unknown as JournalFs;
      io.readdirSync = ((...args: Parameters<typeof fs.readdirSync>) => { listings++; return fs.readdirSync(...args); }) as JournalFs['readdirSync'];
      const r = new ReplicatedPeerStreamReader({ stateDir: dir, registry: reg(), selfMachineId: SELF, fsImpl: io, autoRebuild: false });
      r.loadAllOriginRecords(LEARNING_STORE_KEY);
      const oneLoad = listings;
      expect(oneLoad).toBeGreaterThan(0);
      const union = new ReplicatedStoreReader({
        registry: reg(), stores: { [LEARNING_STORE_KEY]: { enabled: true } }, tierOf: () => 'high',
        loadOriginRecords: (store, key) => r.loadOriginRecords(store, key),
        loadAllOriginRecords: (store) => r.loadAllOriginRecords(store),
        listRecordKeys: (store) => r.listRecordKeys(store),
        droppedOrigins: new DroppedOriginRegistry({ stateDir: dir }),
        conflictStore: new ConflictStore({ stateDir: dir, now: () => new Date() }),
      });
      listings = 0;
      expect(union.readAll(LEARNING_STORE_KEY).size).toBe(50);
      expect(listings).toBe(oneLoad);
    });

    it('a write is seen by the very next read', () => {
      write('LRN-001', 1000, 1);
      expect(keys()).toHaveLength(1);
      write('LRN-002', 2000, 2);
      expect(keys()).toHaveLength(2);
    });

    it('a new peer stream file is seen', () => {
      expect(keys()).toHaveLength(0);
      write('LRN-001', 1000, 1);
      expect(keys()).toHaveLength(1);
    });

    it('what a caller changes never reaches the next caller', () => {
      write('LRN-001', 1000, 1);
      const [key] = keys();
      const first = reader.loadOriginRecords(LEARNING_STORE_KEY, key);
      (first[0].data as Record<string, unknown>).title = 'changed';
      first[0].envelope.origin = 'someone-else';
      reader.loadAllOriginRecords(LEARNING_STORE_KEY).get(key)![0].envelope.origin = 'someone-else';
      const again = reader.loadOriginRecords(LEARNING_STORE_KEY, key);
      expect(again[0].envelope.origin).toBe(PEER);
      expect((again[0].data as Record<string, unknown>).title).not.toBe('changed');
    });

    it('loadPeerOriginRecords returns peer records only, never this machine\'s own', () => {
      journal.emitReplicatedRecord(LEARNING_RECORD_KIND, buildLearningRecordData({ record: learning({ id: 'LRN-OWN', title: 'own' }), hlc: hlc(900, SELF), origin: SELF })!);
      journal.flush();
      write('LRN-001', 1000, 1);
      const peers = [...reader.loadPeerOriginRecords(LEARNING_STORE_KEY).values()].flat();
      expect(peers.map((r) => r.origin)).toEqual([PEER]);
      // The full read still sees both, so callers that need the union are unchanged.
      const all = [...reader.loadAllOriginRecords(LEARNING_STORE_KEY).values()].flat();
      expect(all.map((r) => r.origin).sort()).toEqual([PEER, SELF].sort());
    });

    it('an own append does not make the peer-only read re-read the journal', () => {
      write('LRN-001', 1000, 1);
      const { c, r } = counted();
      expect(r.loadPeerOriginRecords(LEARNING_STORE_KEY).size).toBe(1);
      c.reset();
      journal.emitReplicatedRecord(LEARNING_RECORD_KIND, buildLearningRecordData({ record: learning({ id: 'LRN-OWN', title: 'own' }), hlc: hlc(1100, SELF), origin: SELF })!);
      journal.flush();
      expect(r.loadPeerOriginRecords(LEARNING_STORE_KEY).size).toBe(1);
      expect(c.reads()).toBe(0);
      // A peer write is still seen by the very next peer-only read.
      write('LRN-002', 2000, 2);
      expect(r.loadPeerOriginRecords(LEARNING_STORE_KEY).size).toBe(2);
    });

    it('readNamingGaps takes only what was added, and reads a file written anew from its start', async () => {
      for (let i = 1; i <= 40; i++) write(`LRN-${i}`, 1000 + i, i);
      const file = path.join(dir, 'state', 'coherence-journal', 'peers', `${PEER}.${LEARNING_RECORD_KIND}.jsonl`);
      const first = fs.statSync(file).size;
      let bytes = 0;
      const io = { ...fs } as unknown as JournalFs;
      io.readSync = ((...args: Parameters<typeof fs.readSync>) => { const n = fs.readSync(...args); bytes += n; return n; }) as typeof fs.readSync;
      const r = new ReplicatedPeerStreamReader({ stateDir: dir, registry: reg(), selfMachineId: SELF, fsImpl: io, autoRebuild: false });
      const titles = async () => [...(await r.readNamingGaps(LEARNING_STORE_KEY, [PEER])).records.values()].flat().map((x) => x.data.title);
      expect(await titles()).toHaveLength(40);
      bytes = 0;
      expect(await titles()).toHaveLength(40);
      expect(bytes).toBe(0);
      write('LRN-41', 2000, 41);
      expect(await titles()).toHaveLength(41);
      expect(bytes).toBeLessThan(first / 4);
      // The same file, longer than before, with other content.
      const lines = fs.readFileSync(file, 'utf-8').trimEnd().split('\n');
      fs.writeFileSync(file, `${lines.slice(20).concat(lines.slice(20), lines.slice(20)).join('\n')}\n`);
      expect(await titles()).toHaveLength(21);
    });

    it('readNamingGaps sees a file rewritten at the same length, and one put in its place by a rename', async () => {
      write('LRN-001', 1000, 1); write('LRN-900', 1001, 2);
      const file = path.join(dir, 'state', 'coherence-journal', 'peers', `${PEER}.${LEARNING_RECORD_KIND}.jsonl`);
      const text = fs.readFileSync(file, 'utf-8');
      const [oldKey, newKey] = ['LRN-001', 'LRN-002'].map((id) => deriveLearningRecordKey(id, 'ops', SRC)!);
      const titles = async () => [...(await reader.readNamingGaps(LEARNING_STORE_KEY, [PEER])).records.values()].flat().map((x) => x.data.title).sort();
      expect(await titles()).toEqual(['LRN-001', 'LRN-900']);
      fs.writeFileSync(file, text.replaceAll('LRN-001', 'LRN-002').replaceAll(oldKey, newKey));
      fs.utimesSync(file, new Date(), new Date(Date.now() + 5000));
      expect(fs.statSync(file).size).toBe(Buffer.byteLength(text));
      expect(await titles()).toEqual(['LRN-002', 'LRN-900']);
      fs.writeFileSync(`${file}.tmp`, `${text}${text}`);
      fs.renameSync(`${file}.tmp`, file);
      expect(await titles()).toEqual(['LRN-001', 'LRN-900']);
    });

    it.each(['split', 'new'])('readNamingGaps has the whole answer when a peer file is %s while the others are read', async (what) => {
      write('LRN-001', 1000, 1);
      const file = path.join(dir, 'state', 'coherence-journal', 'peers', `${PEER}.${LEARNING_RECORD_KIND}.jsonl`);
      const added = file.replace(PEER, 'm_late');
      let done = false;
      const io = { ...fs } as unknown as JournalFs;
      io.readSync = ((...args: Parameters<typeof fs.readSync>) => {
        const n = fs.readSync(...args);
        if (!done) {
          done = true;
          if (what === 'split') { fs.renameSync(file, file.replace(/jsonl$/, '1700000000000.jsonl')); write('LRN-002', 2000, 2); }
          else fs.copyFileSync(file, added);
        }
        return n;
      }) as typeof fs.readSync;
      const r = new ReplicatedPeerStreamReader({ stateDir: dir, registry: reg(), selfMachineId: SELF, fsImpl: io, autoRebuild: false });
      const first = r.readNamingGaps(LEARNING_STORE_KEY, [PEER]);
      const second = r.readNamingGaps(LEARNING_STORE_KEY, [PEER, 'm_late']);
      expect((await first).missing).toEqual([]);
      expect((await first).records.size).toBe(what === 'split' ? 2 : 1);
      expect((await second).missing).toEqual(what === 'split' ? ['m_late'] : []);
    });

    it('readNamingGaps names a machine that sent nothing and one whose copy is torn, until it is whole again', async () => {
      write('LRN-001', 1000, 1);
      const file = path.join(dir, 'state', 'coherence-journal', 'peers', `${PEER}.${LEARNING_RECORD_KIND}.jsonl`);
      const whole = fs.readFileSync(file, 'utf-8');
      const missing = async () => (await reader.readNamingGaps(LEARNING_STORE_KEY, [PEER, 'm_silent'])).missing;
      expect(await missing()).toEqual(['m_silent']);
      fs.appendFileSync(file, whole.slice(0, 40));
      expect(await missing()).toEqual([PEER, 'm_silent']);
      fs.writeFileSync(file, whole + whole);
      expect(await missing()).toEqual(['m_silent']);
    });

    it('a failed read is not remembered as an empty store', () => {
      write('LRN-001', 1000, 1);
      const io = { ...fs } as unknown as JournalFs;
      let fail = true;
      const realRead = fs.readSync;
      io.readSync = ((...args: Parameters<typeof fs.readSync>) => {
        if (fail) throw new Error('EIO');
        return realRead(...args);
      }) as typeof fs.readSync;
      const r = new ReplicatedPeerStreamReader({ stateDir: dir, registry: reg(), selfMachineId: SELF, fsImpl: io, autoRebuild: false });
      expect(r.listRecordKeys(LEARNING_STORE_KEY)).toHaveLength(0);
      fail = false;
      expect(r.listRecordKeys(LEARNING_STORE_KEY)).toHaveLength(1);
    });
  });
});
