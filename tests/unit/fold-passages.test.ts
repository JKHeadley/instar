/**
 * Unit — the passages of a practice fold's quiz, read from the conversation's own transcript
 * (context-budget-layered-summaries §10): only the live context (after the last compaction, before
 * this run's handoff request), without earlier practice handoffs and helpers' side lines, filtered
 * for secrets; matched to the finished stretches by time.
 */
import { afterAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { passagesByStretch, readLivePassages } from '../../src/monitoring/foldPassages.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'passages-'));
afterAll(() => { SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/fold-passages.test.ts' }); });

const at = (minute: number) => new Date(Date.UTC(2026, 10, 20, 10, minute)).toISOString();
const said = (uuid: string, text: string, minute: number, over = {}) => ({ type: 'assistant', uuid, timestamp: at(minute), message: { content: [{ type: 'text', text }] }, ...over });
const boundary = (over = {}) => ({ type: 'system', subtype: 'compact_boundary', uuid: 'b', timestamp: at(0), ...over });
let n = 0;
const transcript = (rows: object[]) => { const f = path.join(root, `t-${n++}.jsonl`); fs.writeFileSync(f, rows.map((r) => `${JSON.stringify(r)}\n`).join('')); return f; };
const read = (rows: object[], o: Partial<Parameters<typeof readLivePassages>[1]> = {}) => readLivePassages(transcript(rows), { fromEntry: 'last', windows: [], scrub: (t) => t, ...o });
const texts = async (...a: Parameters<typeof read>) => (await read(...a))?.entries.map((e) => e.text);

describe('readLivePassages', () => {
  it('reads from the last compaction up to the entry before the handoff request, and no further', async () => {
    const rows = [said('a', 'long gone', 1), boundary(), said('c', 'gone too', 2), boundary(), said('d', 'the lantern is green', 3), { type: 'system', uuid: 'last', timestamp: at(4) }, said('h', 'the handoff', 5), boundary(), said('i', 'later work', 6)];
    // The last entry may be a line that carries no passage itself.
    expect(await texts(rows)).toEqual(['the lantern is green']);
  });

  it('a passage that only mentions a compaction, or a helper\'s own, does not cut', async () => {
    expect(await texts([said('a', 'we saw a compact_boundary here', 1), boundary({ isSidechain: true }), said('last', 'done', 2)])).toEqual(['we saw a compact_boundary here', 'done']);
  });

  it('leaves out earlier practice handoffs and the side lines of helpers', async () => {
    const rows = [said('a', 'real work', 1), said('p1', 'practice note', 2), said('p2', 'practice end', 3), said('b', 'more work', 4), said('q1', 'broken practice', 5), said('s', 'helper line', 7, { isSidechain: true }), said('last', 'done', 8)];
    const windows = [{ fromEntry: 'a', toEntry: 'p2' }, { fromEntry: 'b', closedAt: Date.parse(at(6)) }];
    expect(await texts(rows, { windows })).toEqual(['real work', 'more work', 'done']);
  });

  it('is null without the entry it must stop at, for a missing file and above the size limit', async () => {
    expect(await read([said('a', 'x', 1), said('b', 'names last in its text', 2)])).toBeNull();
    expect(await readLivePassages(path.join(root, 'none.jsonl'), { fromEntry: 'last', windows: [], scrub: (t) => t })).toBeNull();
    expect(await read([said('last', 'y'.repeat(500), 1)], { maxChars: 400 })).toBeNull();
    // What lies before the last compaction does not count toward the limit.
    expect(await texts([said('a', 'y'.repeat(500), 1), said('b', 'z', 1), boundary(), said('last', 'done', 2)], { maxChars: 400 })).toEqual(['done']);
  });

  it('filters every passage, and leaves out and counts what the filter withholds or fails on', async () => {
    const scrub = (t: string) => { if (t === 'breaks') throw new Error('no filter'); return t === 'huge' ? '' : t.replace('violet-9', '[REDACTED]'); };
    const r = await read([said('a', 'the word is violet-9', 1), said('b', 'breaks', 2), said('last', 'huge', 3)], { scrub });
    expect(r).toMatchObject({ leftOut: 2, entries: [{ entryId: 'a', text: 'the word is [REDACTED]' }] });
  });

  it('lets the server answer others while it works through a large conversation', async () => {
    const file = transcript([...Array.from({ length: 40 }, (_, i) => said(`e${i}`, 'z'.repeat(100_000), i)), said('last', 'done', 50)]);
    let turns = 0;
    let running = true;
    const count = () => { if (running) { turns++; setImmediate(count); } };
    let filtering = 0;
    let turnsAtFirstFilter = 0;
    count();
    const r = await readLivePassages(file, { fromEntry: 'last', windows: [], scrub: (t) => { if (filtering++ === 0) turnsAtFirstFilter = turns; return t; } });
    running = false;
    expect(r!.entries).toHaveLength(41);
    expect(turns - turnsAtFirstFilter).toBeGreaterThanOrEqual(5); // four million characters, a pause at least every half million
  });
});

describe('passagesByStretch', () => {
  const entry = (entryId: string, timestamp: string | null) => ({ entryId, kind: 'agent-prose' as const, text: entryId, messageIds: [], isError: false, hasFilePath: false, timestamp, toolName: null });
  const messages = [{ messageId: 1, at: at(10) }, { messageId: 900_000, at: at(20) }, { messageId: 3, at: at(30) }, { messageId: 4, at: null }, { messageId: 5, at: at(50) }];
  const ids = (r: ReturnType<typeof passagesByStretch>) => [...r.spans.map((s) => s.entries.map((e) => e.entryId)), r.rest.map((e) => e.entryId)];

  it('puts each entry into one stretch by time, and everything else into the rest', () => {
    const finished = [{ fromMessageId: 1, toMessageId: 900_000, outcome: 'one' }, { fromMessageId: 3, toMessageId: 4, outcome: 'two' }];
    const all = [entry('before', at(5)), entry('one', at(10)), entry('one-b', at(29)), entry('two', at(30)), entry('two-b', at(49)), entry('after', at(50)), entry('no-time', null)];
    expect(ids(passagesByStretch(all, finished, messages))).toEqual([['one', 'one-b'], ['two', 'two-b'], ['before', 'after', 'no-time']]);
  });

  it('a stretch to the newest message runs to the end; one with an unknown message or time holds nothing', () => {
    const all = [entry('x', at(59))];
    expect(ids(passagesByStretch(all, [{ fromMessageId: 5, toMessageId: 5, outcome: '' }], messages))).toEqual([['x'], []]);
    expect(ids(passagesByStretch(all, [{ fromMessageId: 4, toMessageId: 5, outcome: '' }, { fromMessageId: 1, toMessageId: 77, outcome: '' }], messages))).toEqual([[], [], ['x']]);
  });
});
