/**
 * Tier-1 unit + WIRING-INTEGRITY tests for ReplicatedStoreReader — the LOWEST
 * store-access funnel (WS2 replicated-store foundation, §7.2).
 *
 * Spec §12 #11 (wiring-integrity): every store read routes through the union-reader
 * primitive; the HLC/quarantine/snapshot deps are dependency-injected and NOT null
 * / NOT no-ops. Plus §12 #6 read side: a dropped origin is excluded from the union
 * LIVE — a surviving read resolves with ZERO refs to the dropped origin.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { ReplicatedStoreReader } from '../../src/core/ReplicatedStoreReader.js';
import { ReplicatedKindRegistry, type StoreFieldSchema } from '../../src/core/ReplicatedRecordEnvelope.js';
import { ConflictStore } from '../../src/core/ConflictStore.js';
import { DroppedOriginRegistry } from '../../src/core/RollbackUnmerge.js';
import type { OriginRecord } from '../../src/core/UnionReader.js';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';

function hlc(p: number, l: number, n: string): HlcTimestamp {
  return { physical: p, logical: l, node: n };
}
function oRec(origin: string, h: HlcTimestamp, observed?: HlcTimestamp): OriginRecord {
  return {
    origin,
    envelope: { recordKey: 'k', hlc: h, op: 'put', origin, ...(observed ? { observed } : {}) },
    data: { v: origin },
  };
}
function keyedRec(key: string, origin: string): OriginRecord {
  const rec = oRec(origin, hlc(1, 0, origin));
  return { ...rec, envelope: { ...rec.envelope, recordKey: key } };
}

const passSchema: StoreFieldSchema = { knownFields: ['v'], validate: (raw) => ({ v: (raw as { v?: unknown }).v }) };

let dir: string;
function buildReader(records: OriginRecord[], opts: { enabled?: boolean; dropped?: DroppedOriginRegistry; conflictStore?: ConflictStore } = {}) {
  const registry = new ReplicatedKindRegistry();
  registry.register({ kind: 'pref-record', store: 'pref', schema: passSchema });
  const dropped = opts.dropped ?? new DroppedOriginRegistry({ stateDir: dir });
  const conflictStore = opts.conflictStore ?? new ConflictStore({ stateDir: dir, now: () => new Date() });
  const reader = new ReplicatedStoreReader({
    registry,
    stores: { pref: { enabled: opts.enabled ?? true } },
    tierOf: () => 'high',
    loadOriginRecords: () => records,
    listRecordKeys: () => ['k'],
    droppedOrigins: dropped,
    conflictStore,
  });
  return { reader, dropped, conflictStore };
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reader-'));
});

describe('wiring-integrity (§12 #11)', () => {
  it('REFUSES construction with a null registry seam (not a no-op)', () => {
    expect(() => new ReplicatedStoreReader({
      registry: null as never,
      stores: {},
      tierOf: () => 'high',
      loadOriginRecords: () => [],
      listRecordKeys: () => [],
      droppedOrigins: new DroppedOriginRegistry({ stateDir: dir }),
      conflictStore: new ConflictStore({ stateDir: dir, now: () => new Date() }),
    })).toThrow(/registry/);
  });

  it('REFUSES construction with a non-function loadOriginRecords seam (not a no-op)', () => {
    expect(() => new ReplicatedStoreReader({
      registry: new ReplicatedKindRegistry(),
      stores: {},
      tierOf: () => 'high',
      loadOriginRecords: null as never,
      listRecordKeys: () => [],
      droppedOrigins: new DroppedOriginRegistry({ stateDir: dir }),
      conflictStore: new ConflictStore({ stateDir: dir, now: () => new Date() }),
    })).toThrow(/loadOriginRecords/);
  });
});

describe('read — routes through the union (§7.2)', () => {
  it('disabled store ⇒ strict no-op (no record)', () => {
    const { reader } = buildReader([oRec('A', hlc(1, 0, 'A'))], { enabled: false });
    expect(reader.read('pref', 'k').value).toBeNull();
  });

  it('single origin ⇒ that record', () => {
    const { reader } = buildReader([oRec('A', hlc(1, 0, 'A'))]);
    expect(reader.read('pref', 'k').value?.origin).toBe('A');
  });

  it('HIGH-impact concurrent ⇒ conflict recorded in the ledger (idempotent)', () => {
    const { reader, conflictStore } = buildReader([
      oRec('A', hlc(100, 0, 'A')),
      oRec('B', hlc(999, 0, 'B'), hlc(50, 0, 'B')), // concurrent
    ]);
    const u = reader.read('pref', 'k');
    expect(u.conflict).not.toBeNull();
    expect(conflictStore.listOpen()).toHaveLength(1);
    // re-read ⇒ no third copy
    reader.read('pref', 'k');
    expect(conflictStore.listOpen()).toHaveLength(1);
  });

  it('readAll returns every key through the funnel', () => {
    const { reader } = buildReader([oRec('A', hlc(1, 0, 'A'))]);
    const all = reader.readAll('pref');
    expect(all.get('k')?.value?.origin).toBe('A');
  });

  it('readAll uses the optional whole-store seam once and preserves union results', () => {
    const registry = new ReplicatedKindRegistry();
    registry.register({ kind: 'pref-record', store: 'pref', schema: passSchema });
    const dropped = new DroppedOriginRegistry({ stateDir: dir });
    let perRecord = 0;
    let wholeStore = 0;
    const records = new Map<string, OriginRecord[]>();
    for (let i = 0; i < 50; i++) records.set(`k-${i}`, [keyedRec(`k-${i}`, `A-${i}`)]);
    const reader = new ReplicatedStoreReader({
      registry, stores: { pref: { enabled: true } }, tierOf: () => 'high',
      loadOriginRecords: (store, key) => { perRecord++; return records.get(key) ?? []; },
      loadAllOriginRecords: (store) => { wholeStore++; return records; },
      listRecordKeys: () => [...records.keys()], droppedOrigins: dropped,
      conflictStore: new ConflictStore({ stateDir: dir, now: () => new Date() }),
    });
    const all = reader.readAll('pref');
    expect(all.size).toBe(50);
    expect(wholeStore).toBe(1);
    expect(perRecord).toBe(0);
    expect(all.get('k-17')?.value?.origin).toBe('A-17');
  });

  it('readAll gives the same results, order and open conflicts with and without the whole-store seam', () => {
    const rec = (key: string, origin: string, h: HlcTimestamp, extra: Partial<OriginRecord['envelope']> = {}): OriginRecord => ({
      origin, envelope: { recordKey: key, hlc: h, op: 'put', origin, ...extra }, data: { v: origin },
    });
    const records = new Map<string, OriginRecord[]>([
      ['plain', [rec('plain', 'A', hlc(1, 0, 'A'))]],
      ['conflict', [rec('conflict', 'A', hlc(100, 0, 'A')), rec('conflict', 'B', hlc(999, 0, 'B'), { observed: hlc(50, 0, 'B') })]],
      ['deleted', [rec('deleted', 'A', hlc(5, 0, 'A'), { op: 'delete' })]],
      ['rolled-back', [rec('rolled-back', 'C', hlc(7, 0, 'C'))]],
    ]);
    const run = (whole: boolean) => {
      const stateDir = fs.mkdtempSync(path.join(dir, 'same-'));
      const registry = new ReplicatedKindRegistry();
      registry.register({ kind: 'pref-record', store: 'pref', schema: passSchema });
      const dropped = new DroppedOriginRegistry({ stateDir });
      dropped.add('pref', 'C', '2026-12-25T00:00:00.000Z');
      const conflictStore = new ConflictStore({ stateDir, now: () => new Date(0) });
      const reader = new ReplicatedStoreReader({
        registry, stores: { pref: { enabled: true } }, tierOf: () => 'high', droppedOrigins: dropped, conflictStore,
        loadOriginRecords: (_store, key) => structuredClone(records.get(key) ?? []),
        listRecordKeys: () => [...records.keys()],
        ...(whole ? { loadAllOriginRecords: () => structuredClone(records) } : {}),
      });
      return { results: [...reader.readAll('pref')], open: conflictStore.listOpen().map((c) => c.recordKey) };
    };
    const whole = run(true);
    expect(whole).toEqual(run(false));
    expect(whole.open).toEqual(['conflict']);
    expect(whole.results.map(([key, union]) => [key, union.value?.origin ?? null])).toEqual([
      ['plain', 'A'], ['conflict', null], ['deleted', null], ['rolled-back', null],
    ]);
  });
});

describe('post-unmerge zero-dangling-refs (§12 #6 read side)', () => {
  it('a dropped origin is excluded from the union LIVE — surviving read reverts to remaining origin', () => {
    const dropped = new DroppedOriginRegistry({ stateDir: dir });
    const { reader } = buildReader([
      oRec('A', hlc(100, 0, 'A')),
      oRec('B', hlc(999, 0, 'B')), // B would win by HLC but is concurrent
    ], { dropped });
    // Before the drop: concurrent ⇒ conflict (value null).
    expect(reader.read('pref', 'k').value).toBeNull();
    // Drop B ⇒ the union recomputes live, A is the sole survivor.
    dropped.add('pref', 'B', new Date().toISOString());
    const after = reader.read('pref', 'k');
    expect(after.value?.origin).toBe('A'); // ZERO refs to dropped origin B
    expect(after.conflict).toBeNull();
  });

  it('dropping the ONLY other origin can leave "no record" cleanly', () => {
    const dropped = new DroppedOriginRegistry({ stateDir: dir });
    const { reader } = buildReader([oRec('B', hlc(1, 0, 'B'))], { dropped });
    dropped.add('pref', 'B', new Date().toISOString());
    expect(reader.read('pref', 'k').value).toBeNull();
  });
});
