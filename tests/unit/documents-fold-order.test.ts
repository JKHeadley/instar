/**
 * orderRows keeps the exact order of its original form (spec §3.4) after its inner loop stopped
 * building a key string per comparison. Harm prevented: a changed order would change what a
 * document's fold shows on some machine and not on another.
 */
import { describe, expect, it } from 'vitest';
import { docSaw, orderRows } from '../../src/documents/fold.js';
import { rowKeyOf, type DocRow } from '../../src/documents/rows.js';

const DOC = '11111111-1111-4111-8111-111111111111';

/** Only the fields the ordering reads. */
function row(origin: string, seq: number, docDeps: Record<string, number> = {}, incarnation = 'i1'): DocRow {
  return { docId: DOC, origin, incarnation, seq, docDeps } as unknown as DocRow;
}

/** The ordering as it was written before the change, kept here as the reference. */
function referenceOrder(rows: ReadonlyArray<DocRow>): DocRow[] {
  const tieKey = (r: DocRow): string => `${r.origin}\u0000${r.incarnation}\u0000${String(r.seq).padStart(15, '0')}`;
  const unique = new Map<string, DocRow>();
  for (const r of rows) if (!unique.has(rowKeyOf(r))) unique.set(rowKeyOf(r), r);
  const all = [...unique.values()].sort((a, b) => (tieKey(a) < tieKey(b) ? -1 : tieKey(a) > tieKey(b) ? 1 : 0));
  const placed: DocRow[] = [];
  const done = new Set<string>();
  while (placed.length < all.length) {
    let progressed = false;
    for (const r of all) {
      if (done.has(rowKeyOf(r))) continue;
      const ready = all.every((o) => o === r || done.has(rowKeyOf(o)) || !docSaw(r, o));
      if (ready) { placed.push(r); done.add(rowKeyOf(r)); progressed = true; break; }
    }
    if (!progressed) {
      for (const r of all) if (!done.has(rowKeyOf(r))) { placed.push(r); done.add(rowKeyOf(r)); }
    }
  }
  return placed;
}

/** A small fixed-seed generator, so a failure repeats. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 0x100000000; };
}

const keys = (rows: DocRow[]): string[] => rows.map((r) => rowKeyOf(r));

describe('orderRows', () => {
  it('orders one machine\'s rows by seq, whatever order they arrive in', () => {
    const rows = Array.from({ length: 300 }, (_, i) => row('m_a', i + 1));
    const shuffled = [...rows].reverse();
    expect(keys(orderRows(shuffled))).toEqual(keys(rows));
  });

  it('puts a row after every row it had seen on another machine', () => {
    // m_a sorts first, but its second row saw m_b's first two rows.
    const rows = [row('m_a', 1), row('m_a', 2, { 'm_b/i1': 2 }), row('m_b', 1), row('m_b', 2), row('m_b', 3, { 'm_a/i1': 1 })];
    expect(keys(orderRows(rows))).toEqual(['m_a/i1#1', 'm_b/i1#1', 'm_b/i1#2', 'm_a/i1#2', 'm_b/i1#3']);
  });

  it('keeps the tie order for rows whose vectors form a cycle', () => {
    const rows = [row('m_a', 1, { 'm_b/i1': 1 }), row('m_b', 1, { 'm_a/i1': 1 }), row('m_c', 1)];
    expect(keys(orderRows(rows))).toEqual(keys(referenceOrder(rows)));
  });

  it('matches the original ordering on generated documents with several machines, duplicates and cycles', () => {
    const next = rng(20261208);
    const origins = ['m_a', 'm_b', 'm_c'];
    for (let round = 0; round < 60; round++) {
      const rows: DocRow[] = [];
      const held: Record<string, number> = {};
      const count = 1 + Math.floor(next() * 40);
      for (let i = 0; i < count; i++) {
        const origin = origins[Math.floor(next() * origins.length)];
        const incarnation = next() < 0.1 ? 'i2' : 'i1';
        const stream = `${origin}/${incarnation}`;
        held[stream] = (held[stream] ?? 0) + 1;
        const deps: Record<string, number> = {};
        for (const [other, seq] of Object.entries(held)) {
          if (other === stream || next() < 0.4) continue;
          // Mostly what it could really have seen; sometimes a row that does not exist yet (a cycle).
          deps[other] = next() < 0.1 ? seq + 2 : 1 + Math.floor(next() * seq);
        }
        rows.push(row(origin, held[stream], deps, incarnation));
      }
      // The same row twice, and a random arrival order.
      const arrived = [...rows, rows[Math.floor(next() * rows.length)]].sort(() => next() - 0.5);
      expect(keys(orderRows(arrived))).toEqual(keys(referenceOrder(arrived)));
    }
  });

  it('keeps the first duplicate and orders gaps numerically even across the tie key width', () => {
    const first = row('m_a', 9, { 'm_b/i1': 42 });
    const rows = [row('m_a', 1e15), first, row('m_a', 9), row('m_b', 42), row('m_a', 9e14)];
    expect(orderRows(rows)).toEqual(referenceOrder(rows));
    expect(orderRows(rows)[1]).toBe(first);
  });

  it('checks dependencies in proportion to rows times streams on long documents', () => {
    let reads = 0;
    const rows: DocRow[] = [];
    const expected: DocRow[] = [];
    for (let i = 1; i <= 1024; i++) {
      const a = row('m_a', i * 3, { 'm_b/i1': i });
      const b = row('m_b', i, { 'm_a/i1': (i - 1) * 3 });
      rows.push(a, b);
      expected.push(b, a);
    }
    for (const r of rows) {
      const deps = r.docDeps;
      Object.defineProperty(r, 'docDeps', { get() { reads++; return deps; } });
    }
    expect(keys(orderRows(rows.reverse()))).toEqual(keys(expected));
    expect(reads).toBeLessThanOrEqual(2 * rows.length * 2);
  });
});
