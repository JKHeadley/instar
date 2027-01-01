/**
 * Unit tests for JudgmentProvenanceLog — durable decision-content log
 * (ownership-gated-spawn-and-judgment-within-floors spec §3.5).
 *
 * Covers: decision-row schema, write-time credential redaction (contextFull
 * machine-local vs contextRedacted served), the 64KB row clamp, deterministic
 * sampling (arbiter rows always written), outcome annotation, retention sweep
 * via SafeFsExecutor, and readRedacted limit/sinceMs filters.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  JudgmentProvenanceLog,
  PROVENANCE_ROW_BYTE_CLAMP,
} from '../../src/core/JudgmentProvenanceLog.js';
import type { DecisionRowInput, ProvenanceRow } from '../../src/core/JudgmentProvenanceLog.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const T0 = Date.parse('2026-07-10T12:00:00.000Z');
const TODAY = '2026-07-10';

let tmpDir: string;
let fakeNow: number;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jpl-test-'));
  fakeNow = T0;
});
afterEach(() => {
  SafeFsExecutor.safeRmSync(tmpDir, {
    recursive: true,
    force: true,
    operation: 'tests/unit/JudgmentProvenanceLog.test.ts:afterEach',
  });
});

function makeLog(opts: Partial<ConstructorParameters<typeof JudgmentProvenanceLog>[0]> = {}) {
  return new JudgmentProvenanceLog({ dir: tmpDir, now: () => fakeNow, ...opts });
}

function decisionInput(over: Partial<DecisionRowInput> = {}): DecisionRowInput {
  return {
    component: 'SpawnAdmission',
    decisionPoint: 'may-this-machine-spawn-for-this-topic',
    context: { sessionKey: '123', callsite: 'telegram-cold-spawn' },
    optionsPresented: ['spawn', 'forward'],
    decision: 'spawn',
    reason: 'this machine owns the conversation',
    floor: 'admission-table-a-e',
    fallbackRung: 'deterministic',
    ...over,
  };
}

function readDayRows(day = TODAY): ProvenanceRow[] {
  const file = path.join(tmpDir, `${day}.jsonl`);
  return fs
    .readFileSync(file, 'utf-8')
    .split('\n')
    .filter((l) => l.trim().length > 0)
    .map((l) => JSON.parse(l) as ProvenanceRow);
}

describe('recordDecision', () => {
  it('writes one decision row with the full §3.5 schema', async () => {
    const log = makeLog();
    const id = log.recordDecision(decisionInput());
    expect(id).toMatch(/^jp-/);
    await log.flush();

    const rows = readDayRows();
    expect(rows).toHaveLength(1);
    const row = rows[0];
    expect(row.id).toBe(id);
    expect(row.ts).toBe(new Date(T0).toISOString());
    expect(row.kind).toBe('decision');
    expect(row.component).toBe('SpawnAdmission');
    expect(row.decisionPoint).toBe('may-this-machine-spawn-for-this-topic');
    expect(row.contextFull).toEqual({ sessionKey: '123', callsite: 'telegram-cold-spawn' });
    expect(typeof row.contextRedacted).toBe('string');
    expect(row.optionsPresented).toEqual(['spawn', 'forward']);
    expect(row.decision).toBe('spawn');
    expect(row.reason).toBe('this machine owns the conversation');
    expect(row.floor).toBe('admission-table-a-e');
    expect(row.fallbackRung).toBe('deterministic');
  });
});

describe('redaction (write-time scrub; machine-local full context)', () => {
  const TOKEN = 'sk-ant-oat01-' + 'a'.repeat(40);

  it('contextRedacted does NOT carry the raw token; contextFull DOES (machine-local honesty)', async () => {
    const log = makeLog();
    log.recordDecision(decisionInput({ context: { note: `bearer ${TOKEN} in flight` } }));
    await log.flush();

    const row = readDayRows()[0];
    expect(row.contextRedacted).not.toContain(TOKEN);
    expect(JSON.stringify(row.contextFull)).toContain(TOKEN);
  });

  it('readRedacted rows NEVER carry contextFull and DO carry contextRedacted', async () => {
    const log = makeLog();
    log.recordDecision(decisionInput({ context: { note: TOKEN } }));
    const rows = await log.readRedacted();
    expect(rows).toHaveLength(1);
    expect('contextFull' in rows[0]).toBe(false);
    expect(typeof rows[0].contextRedacted).toBe('string');
    expect(rows[0].contextRedacted).not.toContain(TOKEN);
  });
});

describe('the first characters of an answer stay on this machine', () => {
  it.each(['stop-check', 'messaging-tone-gate'])('%s: the local row keeps them, the served one does not', async (decisionPoint) => {
    const log = makeLog();
    log.recordDecision(decisionInput({ decisionPoint, context: { size: 7, rawResponseHead: '{"pass":true} the violet kettle', callerRef: 'c-1' } }));
    const [served] = await log.readRedacted();
    expect(JSON.parse(served.contextRedacted!)).toEqual({ size: 7, callerRef: 'c-1' });
    expect(readDayRows()[0].contextFull).toEqual({ size: 7, rawResponseHead: '{"pass":true} the violet kettle', callerRef: 'c-1' });
    expect(readDayRows()[0].contextRedacted).not.toContain('kettle');
  });

  it('an older row is cleaned when it is read, whole or cut inside the answer, and its file stays as it is', async () => {
    const said = 'a "violet" kettle \\ on\nthe shelf';
    const whole = [{ rawResponseHead: said }, { rawResponseHead: said, size: 7 }, { size: 7, rawResponseHead: said }, { size: 7, rawResponseHead: said, callerRef: 'c-1' }];
    const only = JSON.stringify({ size: 7, rawResponseHead: said });
    const cut = Array.from({ length: said.length }, (_, n) => only.slice(0, only.indexOf('"a ') + 2 + n));
    const mention = JSON.stringify({ note: 'the key "rawResponseHead":"x" is only named here' });
    const texts = [...whole.map((c) => JSON.stringify(c)), mention, ...cut];
    const file = path.join(tmpDir, `${TODAY}.jsonl`);
    const stored = texts.map((contextRedacted, n) => JSON.stringify({ id: `jp-${n}`, ts: new Date(T0 + n).toISOString(), kind: 'decision', contextRedacted })).join('\n') + '\n';
    fs.writeFileSync(file, stored);
    const served = (await makeLog().readRedacted()).map((r) => r.contextRedacted!).reverse();
    expect(served.slice(0, 5)).toEqual(['{}', '{"size":7}', '{"size":7}', '{"size":7,"callerRef":"c-1"}', mention]);
    expect(new Set(served.slice(5))).toEqual(new Set(['{"size":7']));
    expect(fs.readFileSync(file, 'utf-8')).toBe(stored);
  });

  it('a served context that is no text is left out', async () => {
    fs.writeFileSync(path.join(tmpDir, `${TODAY}.jsonl`), JSON.stringify({ id: 'jp-1', ts: new Date(T0).toISOString(), kind: 'decision', contextRedacted: { rawResponseHead: 'the violet kettle' } }) + '\n');
    expect(await makeLog().readRedacted()).toEqual([{ id: 'jp-1', ts: new Date(T0).toISOString(), kind: 'decision' }]);
  });

  it('the count of verdicts reads the local answer, also when the served text was cut, and the old place in older rows', async () => {
    const file = path.resolve('scripts/evaluation/tone_gate_verdict.mjs');
    const mod = await import(/* @vite-ignore */ file).catch(() => null) as { verdictFromRow(row: unknown): unknown } | null;
    expect(mod).not.toBeNull();
    const log = makeLog();
    log.recordDecision(decisionInput({ decisionPoint: 'messaging-tone-gate', context: { note: 'kettle '.repeat(400), rawResponseHead: '{"pass":true,"rule":""}' } }));
    await log.flush();
    const row = readDayRows()[0];
    expect(() => JSON.parse(row.contextRedacted!)).toThrow();
    expect(mod!.verdictFromRow(row)).toEqual({ verdict: 'PASS', rule: '' });
    const older = { contextRedacted: JSON.stringify({ rawResponseHead: '{"pass":false,"rule":"B2_KETTLE"}' }) };
    expect(mod!.verdictFromRow(older)).toEqual({ verdict: 'BLOCK', rule: 'B2_KETTLE' });
    expect(mod!.verdictFromRow({ contextRedacted: '{"rawResponseHead":"{' })).toEqual({ verdict: 'unreadable' });
  });
});

describe('ACT-896 deferral-pattern internal projection', () => {
  it('reads content-free observations from canonical tone provenance only', async () => {
    const log = makeLog();
    log.recordDecision(decisionInput({
      decisionPoint: 'messaging-tone-gate',
      context: {
        candidate: { sha256: 'a'.repeat(64), bytes: 20, chars: 20 },
        deferralShapeDetected: true,
      },
    }));
    log.recordDecision(decisionInput({
      decisionPoint: 'some-other-gate',
      context: {
        candidate: { sha256: 'b'.repeat(64) },
        deferralShapeDetected: true,
      },
    }));

    expect(await log.readDeferralPatternObservations()).toEqual([{
      observedAt: T0,
      deferralShapeDetected: true,
      candidateSha256: 'a'.repeat(64),
    }]);
  });

  it('skips malformed/truncated contexts and honors the exact since boundary', async () => {
    const log = makeLog();
    log.recordDecision(decisionInput({
      decisionPoint: 'messaging-tone-gate',
      context: { candidate: { sha256: 'c'.repeat(64) }, deferralShapeDetected: false },
    }));
    log.recordDecision(decisionInput({
      decisionPoint: 'messaging-tone-gate',
      context: { candidate: { sha256: 'not-a-hash' }, deferralShapeDetected: true },
    }));

    expect(await log.readDeferralPatternObservations({ sinceMs: T0 })).toEqual([{
      observedAt: T0,
      deferralShapeDetected: false,
      candidateSha256: 'c'.repeat(64),
    }]);
    expect(await log.readDeferralPatternObservations({ sinceMs: T0 + 1 })).toEqual([]);
  });
});

describe('64KB per-row clamp', () => {
  it('a ~100KB context is truncated + flagged, and the row on disk stays under the clamp', async () => {
    const log = makeLog();
    log.recordDecision(decisionInput({ context: { huge: 'x'.repeat(100_000) } }));
    await log.flush();

    const file = path.join(tmpDir, `${TODAY}.jsonl`);
    const line = fs
      .readFileSync(file, 'utf-8')
      .split('\n')
      .filter((l) => l.trim().length > 0)[0];
    expect(Buffer.byteLength(line, 'utf8')).toBeLessThanOrEqual(PROVENANCE_ROW_BYTE_CLAMP);
    const row = JSON.parse(line) as ProvenanceRow;
    expect(row.truncated).toBe(true);
    expect((row.contextFull as { truncated?: boolean }).truncated).toBe(true);
  });
});

describe('deterministic sampling', () => {
  it('sampling 0: non-arbiter rows return null and write nothing', async () => {
    const log = makeLog({ sampling: 0 });
    expect(log.recordDecision(decisionInput())).toBeNull();
    expect(log.recordDecision(decisionInput())).toBeNull();
    await log.flush();
    expect(fs.existsSync(path.join(tmpDir, `${TODAY}.jsonl`))).toBe(false);
    expect(log.status().counters.decisionsSampledOut).toBe(2);
  });

  it('sampling 0: arbiter rows are ALWAYS written', async () => {
    const log = makeLog({ sampling: 0 });
    const id = log.recordDecision(decisionInput({ arbiter: true }));
    expect(id).not.toBeNull();
    await log.flush();
    const rows = readDayRows();
    expect(rows).toHaveLength(1);
    expect(rows[0].arbiter).toBe(true);
  });

  it('sampling 1: every row is written', async () => {
    const log = makeLog({ sampling: 1 });
    const ids = [log.recordDecision(decisionInput()), log.recordDecision(decisionInput()), log.recordDecision(decisionInput())];
    expect(ids.every((i) => typeof i === 'string')).toBe(true);
    await log.flush();
    expect(readDayRows()).toHaveLength(3);
  });
});

describe('annotateOutcome', () => {
  it('appends an outcome row referencing the decision row id', async () => {
    const log = makeLog();
    const id = log.recordDecision(decisionInput());
    log.annotateOutcome(id as string, 'SpawnAdmission', { ownerReturned: true, resendSeen: false });
    await log.flush();

    const rows = readDayRows();
    const outcome = rows.find((r) => r.kind === 'outcome');
    expect(outcome).toBeDefined();
    expect(outcome?.decisionId).toBe(id);
    expect(outcome?.component).toBe('SpawnAdmission');
    expect(outcome?.outcome).toEqual({ ownerReturned: true, resendSeen: false });
    expect(log.status().counters.outcomesWritten).toBe(1);
  });
});

describe('retention sweep (SafeFsExecutor.safeUnlink — tmpdir is outside the source tree)', () => {
  it('deletes day files older than retention while today survives', async () => {
    const staleFile = path.join(tmpDir, '2020-01-01.jsonl');
    fs.writeFileSync(staleFile, JSON.stringify({ id: 'jp-old', ts: '2020-01-01T00:00:00.000Z', kind: 'decision' }) + '\n');
    // A non-matching file must be left alone by the sweep.
    const strayFile = path.join(tmpDir, 'notes.txt');
    fs.writeFileSync(strayFile, 'keep me');

    const log = makeLog({ retentionDays: 14 });
    log.recordDecision(decisionInput());
    await log.flush();

    expect(fs.existsSync(staleFile)).toBe(false);
    expect(fs.existsSync(strayFile)).toBe(true);
    expect(fs.existsSync(path.join(tmpDir, `${TODAY}.jsonl`))).toBe(true);
  });
});

describe('a deletion clears the text that checks were shown', () => {
  const clear = (log: JudgmentProvenanceLog) => (log as { clearJudgedText?(): void }).clearJudgedText?.();
  const judged = (words: string, at: number) => decisionInput({
    decisionPoint: 'topic-intent-extract',
    context: { topicId: 7, captureVersion: 'judged-input-v1', _contentFull: { judged: { at, input: { message: words }, answer: `it says ${words}` } } },
  });
  const other = decisionInput({ context: { note: 'the green ladder\u2028stays', _contentFull: { replayParts: { message: 'a blue bucket' } } } });
  const files = () => fs.readdirSync(tmpDir).sort();
  const text = () => files().map((f) => fs.readFileSync(path.join(tmpDir, f), 'utf-8')).join('');

  it('written rows, waiting rows and a late answer lose it; every other row stays as it was', async () => {
    const log = makeLog();
    log.recordDecision(judged('the violet kettle', T0));
    log.recordDecision(other);
    await log.flush();
    const [, untouched] = text().split('\n');
    fs.writeFileSync(path.join(tmpDir, '2026-07-08.jsonl'), `${JSON.stringify(readDayRows()[0])}\n{"contextFull":{"_contentFull":{"judged":{"input":{"message":"a torn kettle\n`);

    log.recordDecision(judged('a waiting kettle', T0));
    clear(log);
    log.recordDecision(judged('a late kettle', T0));
    fakeNow = T0 + 5 * 60_000;
    log.recordDecision(judged('a kettle read just before', fakeNow));
    fakeNow = T0 + 11 * 60_000;
    log.recordDecision(judged('a fresh lantern', fakeNow));
    await log.close();

    expect(text()).not.toContain('kettle');
    expect(files()).toEqual(['2026-07-08.jsonl', `${TODAY}.jsonl`]);
    expect(text().split('\n')).toContain(untouched);
    const rows = readDayRows();
    expect(rows).toHaveLength(6);
    expect(rows[0]).toMatchObject({ decisionPoint: 'topic-intent-extract', decision: 'spawn', contextFull: { topicId: 7, captureVersion: 'capture-cleared' } });
    expect(rows[5].contextFull).toMatchObject({ _contentFull: { judged: { answer: 'it says a fresh lantern' } } });
  });

  it('one that could not finish is carried out at the next start', async () => {
    const log = makeLog();
    log.recordDecision(judged('the violet kettle', T0));
    await log.flush();
    const first = path.join(tmpDir, '2026-07-08.jsonl');
    const second = path.join(tmpDir, `${TODAY}.jsonl`);
    fs.copyFileSync(second, first);
    const inTheWay = [`${first}.clearing`, path.join(tmpDir, 'clear-judged-text')];
    for (const dir of inTheWay) fs.mkdirSync(dir);
    const free = (dir: string) => SafeFsExecutor.safeRmSync(dir, { recursive: true, operation: 'tests/unit/JudgmentProvenanceLog.test.ts:clearing' });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      clear(log);
      await log.close();
      // The first day is blocked; the second one is cleared all the same.
      expect(fs.readFileSync(second, 'utf-8')).not.toContain('kettle');
      expect(fs.readFileSync(first, 'utf-8')).toContain('kettle');
      // The next try writes the mark that could not be written before.
      free(inTheWay[1]);
      vi.advanceTimersByTime(30_000);
      await log.close();
      expect(fs.statSync(inTheWay[1]).isFile()).toBe(true);
    } finally { vi.useRealTimers(); }
    free(inTheWay[0]);
    await makeLog().close();
    expect(text()).not.toContain('kettle');
    expect(files()).toEqual(['2026-07-08.jsonl', `${TODAY}.jsonl`]);
    await makeLog().close();
    expect(readDayRows()).toHaveLength(1);
  });

  it('one that could not finish goes on by itself, also when a day is removed meanwhile', async () => {
    const log = makeLog();
    log.recordDecision(judged('the violet kettle', T0));
    await log.flush();
    const day = path.join(tmpDir, `${TODAY}.jsonl`);
    const removed = path.join(tmpDir, '2026-07-08.jsonl');
    fs.symlinkSync(path.join(tmpDir, 'nowhere'), removed);
    fs.mkdirSync(`${day}.clearing`);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      clear(log);
      await log.close();
      vi.advanceTimersByTime(30_000);
      await log.close();
      SafeFsExecutor.safeRmSync(`${day}.clearing`, { recursive: true, operation: 'tests/unit/JudgmentProvenanceLog.test.ts:clearing' });
      // The second wait is twice as long as the first.
      vi.advanceTimersByTime(59_999);
      await log.close();
      expect(fs.readFileSync(day, 'utf-8')).toContain('kettle');
      vi.advanceTimersByTime(1);
      await log.close();
      expect(fs.readFileSync(day, 'utf-8')).not.toContain('kettle');
    } finally { vi.useRealTimers(); }
    expect(files()).toEqual(['2026-07-08.jsonl', `${TODAY}.jsonl`]);
  });

  it('a try that still waits ends with the next deletion that succeeds, and text kept later stays', async () => {
    const log = makeLog();
    log.recordDecision(judged('the violet kettle', T0));
    await log.flush();
    const day = path.join(tmpDir, `${TODAY}.jsonl`);
    fs.mkdirSync(`${day}.clearing`);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      clear(log);
      await log.close();
      for (const wait of [30_000, 60_000, 120_000, 240_000, 480_000]) { vi.advanceTimersByTime(wait); await log.close(); }
      SafeFsExecutor.safeRmSync(`${day}.clearing`, { recursive: true, operation: 'tests/unit/JudgmentProvenanceLog.test.ts:clearing' });
      clear(log);
      await log.close();
      fakeNow = T0 + 11 * 60_000;
      log.recordDecision(judged('a fresh lantern', fakeNow));
      await log.close();
      vi.advanceTimersByTime(960_000);
      await log.close();
    } finally { vi.useRealTimers(); }
    expect(fs.readFileSync(day, 'utf-8')).not.toContain('kettle');
    expect(readDayRows()[1].contextFull).toMatchObject({ _contentFull: { judged: { answer: 'it says a fresh lantern' } } });
  });
});

describe('readRedacted filters', () => {
  it('honors limit (newest first) and sinceMs', async () => {
    const log = makeLog();
    log.recordDecision(decisionInput({ decision: 'first' }));
    fakeNow = T0 + 1_000;
    log.recordDecision(decisionInput({ decision: 'second' }));
    fakeNow = T0 + 2_000;
    log.recordDecision(decisionInput({ decision: 'third' }));

    const limited = await log.readRedacted({ limit: 2 });
    expect(limited.map((r) => r.decision)).toEqual(['third', 'second']);

    const since = await log.readRedacted({ sinceMs: T0 + 1_500 });
    expect(since.map((r) => r.decision)).toEqual(['third']);
  });
});
