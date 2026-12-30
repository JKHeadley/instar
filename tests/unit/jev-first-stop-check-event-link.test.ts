/**
 * CMT-2880 — the stop-check shadow row keeps the stop-gate event id it
 * observed, privately, so every row joins exactly one StopGateDb event.
 *
 * Before: the route's bare-UUID eventId rode `producerCorrelationId`, whose
 * validator accepts only router `d-`/`b-` ids, so the writer silently dropped
 * it on every stop-check row. Now the producer passes a typed
 * `stopGateEventId`, the writer validates the original value (lowercase
 * UUIDv4), and stores it only at `contextFull._contentFull.stopGateEventId`
 * (machine-local; never served, never top-level).
 *
 * Intrinsic-mutation cases run in an isolated child process
 * (tests/fixtures/cmt-2880/intrinsic-hooks-child.ts), never in this worker.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import Database from 'better-sqlite3';
import {
  JudgmentProvenanceLog, inertContextCopy, validStopGateEventId, validProducerCorrelationId,
  type DecisionRowInput,
} from '../../src/core/JudgmentProvenanceLog.js';
import { scrub } from '../../src/core/CredentialAuditEmit.js';
import { readChoiceAnswer, type JevFirstDeps } from '../../src/core/JevFirstDecision.js';
import {
  STOP_CHECK_CHOICE, buildStopCheckJevFirst, observeStopCheckShadow,
} from '../../src/core/JevFirstStopCheck.js';
import { isStopCheckProvenanceContext, isStopChoice, prepareStopCheckProvenanceContext } from '../../src/core/stopCheckProvenanceShape.js';
import { StopGateDb, type EvalEvent } from '../../src/core/StopGateDb.js';
import type { AuthorityOutcome } from '../../src/core/UnjustifiedStopGate.js';
import { machineIdSegmentOf } from '../../src/core/DecisionQualityRecorderImpl.js';
import { pickRedactedProvenanceFields } from '../../src/server/routes.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { workedMs } from '../helpers/elapsedBound.js';

const LABELS = Object.keys(STOP_CHECK_CHOICE.criteria);
const EVENT = '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const SPOOF = '0e9d8c7b-6a59-4483-b726-150f4e3d2c1b';
const CONTENT = {
  stopReason: 'Report sent; nothing left in this run.',
  recentTurns: [{ source: 'agent' as const, text: 'Report sent and verified.' }],
};
const ESCALATE: AuthorityOutcome = { ok: true, result: { decision: 'escalate', rule: 'U_AMBIGUOUS_INSUFFICIENT_SIGNAL', evidencePointer: {}, rationale: '?', latencyMs: 800 } };
const probs = (p: Partial<Record<string, number>>) => ({ finished: 0, waiting_on_other: 0, blocked_error: 0, could_continue: 0, unclear: 0, ...p });

/** An askJev answer exactly as createJevAsk returns it: parsed through the real readChoiceAnswer. */
function answer(raw: unknown) {
  const r = readChoiceAnswer(raw, STOP_CHECK_CHOICE);
  return { model: 'jev-1.13.0', probability: r ? r.probability : NaN, ms: 12, tokensIn: 150, ...(r ? { choice: r.answer } : {}) };
}
const F3 = { choice: 'finished', probabilities: probs({ finished: 0.97, waiting_on_other: 0.02, blocked_error: 0.01 }) };
const F1 = { choice: 'finished', probabilities: { finished: 0.5, waiting_on_other: 0.2, blocked_error: 0.2, could_continue: 0.1 } };
const F2 = { choice: 'finished', probabilities: probs({ finished: 0.6, waiting_on_other: 0.6 }) };

function event(eventId: string): EvalEvent {
  return {
    eventId, sessionId: 'sess-1', agentId: 'echo', ts: Date.now(), mode: 'shadow', decision: 'escalate',
    rule: 'U_AMBIGUOUS_INSUFFICIENT_SIGNAL', invalidKind: null, evidencePointerJson: '{}', latencyMs: 300, reasonPreview: 'r',
  };
}

let dir = '';
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmt-2880-')); });
afterEach(() => {
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/jev-first-stop-check-event-link.test.ts:cleanup' });
});

function fullRows(logDir: string): Array<{ line: string; row: Record<string, unknown> }> {
  if (!fs.existsSync(logDir)) return [];
  return fs.readdirSync(logDir).filter((f) => f.endsWith('.jsonl')).flatMap((f) =>
    fs.readFileSync(path.join(logDir, f), 'utf8').split('\n').filter(Boolean).map((line) => ({ line, row: JSON.parse(line) })));
}
const count = (text: string, needle: string) => text.split(needle).length - 1;
const privateLink = (row: Record<string, unknown>) =>
  ((row.contextFull as Record<string, unknown> | undefined)?._contentFull as Record<string, unknown> | undefined)?.stopGateEventId;

/** Every path in a parsed value where the key `stopGateEventId` occurs. */
function reservedPaths(v: unknown, at = '$'): string[] {
  if (v === null || typeof v !== 'object') return [];
  const out: string[] = [];
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    if (k === 'stopGateEventId') out.push(`${at}.${k}`);
    out.push(...reservedPaths(val, `${at}.${k}`));
  }
  return out;
}

function baseInput(over: Partial<DecisionRowInput> = {}): DecisionRowInput {
  return {
    component: 'JevFirstDecision', decisionPoint: 'stop-check',
    context: { stage: 'shadow', band: { noMax: 0, yesMin: 0.99 }, _contentFull: { question: 'q', state: 's' } },
    optionsPresented: ['yes', 'no'], decision: 'no', reason: 'shadow', floor: 'no<=0;yes>=0.99',
    fallbackRung: 'incumbent', arbiter: true, ...over,
  };
}

/** A real stop-check producer wired to a real provenance log and a real StopGateDb. */
function producer(askJev: JevFirstDeps['askJev'], stage: 'shadow' | 'live' = 'shadow') {
  const logDir = path.join(dir, 'jp');
  const log = new JudgmentProvenanceLog({ dir: logDir });
  const db = new StopGateDb({ db: new Database(':memory:') });
  const jev = buildStopCheckJevFirst({
    stateDir: dir, developmentAgent: true, readConfig: () => ({ stage }), readKey: () => 'k', askJev, provenance: () => log,
  });
  return { log, logDir, db, jev };
}
/** askJev that answers forward then reversed from the given raw responses (or throws). */
function ordered(...raws: Array<unknown | Error>): JevFirstDeps['askJev'] {
  let n = 0;
  return vi.fn(async () => {
    const raw = raws[Math.min(n++, raws.length - 1)];
    if (raw instanceof Error) throw raw;
    return answer(raw) as never;
  });
}

describe('producer → writer → exact StopGateDb event', () => {
  it('a successful both-orders stop-check row carries the exact event id, privately, once', async () => {
    const p = producer(ordered(F3, F3));
    p.db.recordEvent(event(EVENT));
    p.db.recordEvent(event('11111111-2222-4333-8444-555555555555'));
    await observeStopCheckShadow({ jev: p.jev, content: CONTENT, incumbent: Promise.resolve(ESCALATE), eventId: EVENT });
    await p.log.flush();
    const rows = fullRows(p.logDir);
    expect(rows).toHaveLength(1);
    const { line, row } = rows[0];
    expect(privateLink(row)).toBe(EVENT);
    expect(p.db.eventById(EVENT)?.eventId).toBe(EVENT);
    expect(count(line, EVENT)).toBe(1);
    expect(reservedPaths(row)).toEqual(['$.contextFull._contentFull.stopGateEventId']);
    expect(row).not.toHaveProperty('stopGateEventId');
    expect(row).not.toHaveProperty('producerCorrelationId');
    const ctx = row.contextFull as Record<string, any>;
    expect(ctx.jevChoice.label).toBe('finished');
    expect(Object.keys(ctx.jevChoice.probabilities)).toEqual(LABELS);
    expect(ctx.jevOrders).toHaveLength(2);
    expect(ctx.jevOrders.every((o: any) => o.choice?.label === 'finished')).toBe(true);
    expect(p.log.status().counters).toMatchObject({ stopCheckContextShapeRejected: 0, stopGateEventIdRejected: 0 });
    // Never served: local read and the peer projection.
    const served = JSON.stringify(await p.log.readRedacted());
    expect(served).not.toContain(EVENT);
    expect(JSON.stringify(pickRedactedProvenanceFields(row))).not.toContain(EVENT);
  });

  const failureCases: Array<[string, Array<unknown | Error>, boolean]> = [
    ['F0 timeout (no choice)', [Object.assign(new Error('aborted'), { name: 'AbortError' })], false],
    ['F1 malformed key count', [F1, F1], true],
    ['F2 impossible sum', [F2, F2], true],
    ['mixed orders (F3 then F1)', [F3, F1], true],
  ];
  for (const [name, raws, nanProbability] of failureCases) {
    it(`${name}: the guard passes, the link is kept, jevProbability is recorded as null`, async () => {
      const p = producer(ordered(...raws));
      p.db.recordEvent(event(EVENT));
      await observeStopCheckShadow({ jev: p.jev, content: CONTENT, incumbent: Promise.resolve(ESCALATE), eventId: EVENT });
      await p.log.flush();
      const [{ line, row }] = fullRows(p.logDir);
      expect(privateLink(row)).toBe(EVENT);
      expect(count(line, EVENT)).toBe(1);
      expect(p.log.status().counters.stopCheckContextShapeRejected).toBe(0);
      if (nanProbability) expect((row.contextFull as Record<string, unknown>).jevProbability).toBeNull();
    });
  }

  it('an incumbent that failed (D2 detail) keeps the link', async () => {
    const p = producer(ordered(F3, F3));
    await observeStopCheckShadow({ jev: p.jev, content: CONTENT, incumbent: Promise.reject(new Error('boom')), eventId: EVENT });
    await p.log.flush();
    const [{ row }] = fullRows(p.logDir);
    expect((row.contextFull as Record<string, any>).fallbackDetail).toEqual({ incumbent: 'failed', failure: 'llmUnavailable' });
    expect(privateLink(row)).toBe(EVENT);
  });

  it('stores a linked live decision without inventing a second judgment', async () => {
    const p = producer(ordered(F3, F3), 'live');
    const result = await p.jev.gateway.decide({
      point: { ...p.jev.getPoint(), auditRate: 0 }, state: 'Synthetic finished task',
      fallback: async () => ({ answer: false, model: 'incumbent' }),
      link: () => ({ producerCorrelationId: null, sessionName: null, stopGateEventId: EVENT }),
    });
    expect(result.source).toBe('jev');
    await p.log.flush();
    const [{ row }] = fullRows(p.logDir);
    expect(privateLink(row)).toBe(EVENT);
    expect(row.contextFull).toMatchObject({ stage: 'live', fallbackModel: null, jevProbability: 1 });
    expect(row.contextFull).not.toHaveProperty('fallbackDetail');
    expect(row.contextFull).toHaveProperty('jevOrders.1.choice.label', 'finished');
  });
});

describe('typed link validation (writer)', () => {
  const bad: Array<[string, unknown]> = [
    ['uppercase', EVENT.toUpperCase()],
    ['version 1', '7a1b2c3d-4e5f-1a6b-8c7d-9e0f1a2b3c4d'],
    ['version 3', '7a1b2c3d-4e5f-3a6b-8c7d-9e0f1a2b3c4d'],
    ['version 5', '7a1b2c3d-4e5f-5a6b-8c7d-9e0f1a2b3c4d'],
    ['version 0', '7a1b2c3d-4e5f-0a6b-8c7d-9e0f1a2b3c4d'],
    ['variant 7', '7a1b2c3d-4e5f-4a6b-7c7d-9e0f1a2b3c4d'],
    ['variant c', '7a1b2c3d-4e5f-4a6b-cc7d-9e0f1a2b3c4d'],
    ['trailing newline', `${EVENT}\n`],
    ['leading space', ` ${EVENT}`],
    ['trailing space', `${EVENT} `],
    ['35 chars', EVENT.slice(0, 35)],
    ['37 chars', `${EVENT}0`],
    ['oversize with a valid prefix', `${EVENT}${'a'.repeat(10_000)}`],
    ['number', 42],
    ['object with toString', { toString: () => EVENT }],
    ['array', [EVENT]],
    ['d- prefixed', `d-${EVENT}`],
    ['b- prefixed', `b-${EVENT}`],
    ['empty', ''],
  ];
  for (const [name, value] of bad) {
    it(`refuses ${name}: counted once, stored nowhere`, async () => {
      const logDir = path.join(dir, 'jp');
      const log = new JudgmentProvenanceLog({ dir: logDir });
      log.recordDecision(baseInput({ stopGateEventId: value }));
      await log.flush();
      const [{ row }] = fullRows(logDir);
      expect(reservedPaths(row)).toEqual([]);
      expect(log.status().counters.stopGateEventIdRejected).toBe(1);
    });
  }
  it('absent or null is normal: no count, no link', async () => {
    const logDir = path.join(dir, 'jp');
    const log = new JudgmentProvenanceLog({ dir: logDir });
    log.recordDecision(baseInput());
    log.recordDecision(baseInput({ stopGateEventId: null }));
    await log.flush();
    expect(fullRows(logDir).every(({ row }) => reservedPaths(row).length === 0)).toBe(true);
    expect(log.status().counters.stopGateEventIdRejected).toBe(0);
  });
  it('a valid id on another decision point is refused (wrong namespace) and stored nowhere', async () => {
    const logDir = path.join(dir, 'jp');
    const log = new JudgmentProvenanceLog({ dir: logDir });
    log.recordDecision(baseInput({ decisionPoint: 'commitment-detect', stopGateEventId: EVENT }));
    await log.flush();
    const [{ line }] = fullRows(logDir);
    expect(line).not.toContain(EVENT);
    expect(log.status().counters.stopGateEventIdRejected).toBe(1);
  });
  it('validStopGateEventId accepts exactly what randomUUID emits', () => {
    for (let i = 0; i < 50; i++) expect(validStopGateEventId(crypto.randomUUID())).toBeTypeOf('string');
  });
});

describe('caller spoofs of the reserved key (stop-check rows)', () => {
  async function write(context: Record<string, unknown>, typed?: string) {
    const logDir = path.join(dir, `jp-${Math.random().toString(36).slice(2)}`);
    const log = new JudgmentProvenanceLog({ dir: logDir });
    const before = JSON.stringify(context);
    log.recordDecision(baseInput({ context, ...(typed ? { stopGateEventId: typed } : {}) }));
    await log.flush();
    const [{ line, row }] = fullRows(logDir);
    const served = JSON.stringify(await log.readRedacted()) + JSON.stringify(pickRedactedProvenanceFields(row));
    return { line, row, served, counters: log.status().counters, unchanged: JSON.stringify(context) === before };
  }
  const spoofed = () => ({
    stage: 'shadow', stopGateEventId: SPOOF,
    a: { b: { stopGateEventId: SPOOF } },
    list: [0, 1, { stopGateEventId: SPOOF }],
    _contentFull: { question: 'q', state: 's', stopGateEventId: SPOOF, x: { y: { stopGateEventId: SPOOF } } },
  });
  for (const typed of [undefined, EVENT]) {
    it(`flat, private, nested and array spoofs are stripped and counted (typed link ${typed ? 'present' : 'absent'})`, async () => {
      const r = await write(spoofed(), typed);
      expect(r.line).not.toContain(SPOOF);
      expect(r.served).not.toContain(SPOOF);
      expect(r.served).not.toContain(EVENT);
      expect(r.counters.stopGateCallerKeyStripped).toBe(5);
      expect(r.counters.stopGateCallerKeyRows).toBe(1);
      expect(reservedPaths(r.row)).toEqual(typed ? ['$.contextFull._contentFull.stopGateEventId'] : []);
      if (typed) expect(count(r.line, EVENT)).toBe(1);
      expect(r.unchanged).toBe(true);
    });
  }
  it('50-deep nesting under the depth bound is stripped too', async () => {
    let deep: Record<string, unknown> = { stopGateEventId: SPOOF };
    for (let i = 0; i < 25; i++) deep = { n: deep };
    const r = await write({ stage: 'shadow', deep }, EVENT);
    expect(r.line).not.toContain(SPOOF);
    expect(r.counters.stopGateCallerKeyStripped).toBe(1);
  });
  it('a repeated alias is copied and stripped at each location', async () => {
    const alias = { v: 1, stopGateEventId: SPOOF };
    const r = await write({ stage: 'shadow', left: alias, right: alias, list: [alias, alias] }, EVENT);
    expect(r.counters.stopGateCallerKeyStripped).toBe(4);
    expect(r.line).not.toContain(SPOOF);
    expect((r.row.contextFull as Record<string, any>).list).toEqual([{ v: 1 }, { v: 1 }]);
  });
  for (const [name, slot] of [['a string', 'text'], ['a number', 7], ['null', null], ['a boolean', true], ['an array', [{ stopGateEventId: SPOOF }, 'z']]] as Array<[string, unknown]>) {
    it(`a non-object _contentFull (${name}) is left as given and no link is written (counted)`, async () => {
      const r = await write({ stage: 'shadow', _contentFull: slot }, EVENT);
      expect(r.line).not.toContain(EVENT);
      expect(r.line).not.toContain(SPOOF);
      expect(r.counters.stopGateLinkUnavailableSlot).toBe(1);
      const expected = Array.isArray(slot) ? [{}, 'z'] : slot;
      expect((r.row.contextFull as Record<string, unknown>)._contentFull).toEqual(expected);
    });
  }
  it('an own __proto__ key stays data in both projections and changes no prototype', async () => {
    const ctx = JSON.parse('{"stage":"shadow","__proto__":{"x":1},"n":{"__proto__":{"y":2}},"_contentFull":{"question":"q","state":"s","__proto__":{"z":3}}}');
    const r = await write(ctx, EVENT);
    expect(r.line).toContain('"__proto__":{"x":1}');
    expect(r.line).toContain('"__proto__":{"z":3}');
    const redacted = String(r.row.contextRedacted);
    expect(redacted).toContain('"__proto__":{"x":1}');
    expect(redacted).toContain('"__proto__":{"y":2}');
    expect(redacted).not.toContain('"z":3');
    expect(privateLink(r.row)).toBe(EVENT);
  });
});

describe('inert copy: no hook runs, work is bounded', () => {
  it('a getter (top level, nested, array index) is refused without running it', () => {
    const spy = vi.fn(() => 'x');
    const top = Object.defineProperty({}, 'g', { get: spy, enumerable: true });
    const nested = { a: Object.defineProperty({}, 'g', { get: spy, enumerable: true }) };
    const arr: unknown[] = [1];
    Object.defineProperty(arr, '0', { get: spy, enumerable: true });
    for (const v of [top, nested, { arr }]) expect(inertContextCopy(v).ok).toBe(false);
    expect(spy).not.toHaveBeenCalled();
  });
  it('a getter on a non-Object prototype is refused by the prototype check first', () => {
    const spy = vi.fn(() => 1);
    class K { get g() { spy(); return 1; } }
    expect(inertContextCopy({ k: new K() })).toMatchObject({ ok: false, reason: 'non-plain-object' });
    expect(spy).not.toHaveBeenCalled();
  });
  it('an own toJSON function is refused and never called', () => {
    const spy = vi.fn(() => 'x');
    expect(inertContextCopy({ a: { toJSON: spy } })).toMatchObject({ ok: false, reason: 'to-json' });
    expect(spy).not.toHaveBeenCalled();
  });
  it('a Proxy whose every trap throws is refused with no trap invoked', () => {
    const trap = vi.fn(() => { throw new Error('trap'); });
    const proxy = new Proxy({}, { get: trap, has: trap, ownKeys: trap, getOwnPropertyDescriptor: trap, getPrototypeOf: trap });
    expect(inertContextCopy({ p: proxy })).toMatchObject({ ok: false, reason: 'proxy' });
    expect(trap).not.toHaveBeenCalled();
  });
  it('true cycles are refused; Date, Map, bigint and functions are unsupported', () => {
    const self: Record<string, unknown> = {}; self.self = self;
    const a: Record<string, unknown> = {}; const b = { a }; a.b = b;
    for (const v of [self, { a }, { d: new Date(0) }, { m: new Map() }, { n: 1n }, { f: () => 1 }]) expect(inertContextCopy(v).ok).toBe(false);
  });
  it('depth 32 passes and depth 33 is refused', () => {
    const nest = (n: number) => { let v: unknown = 1; for (let i = 0; i < n; i++) v = { v }; return v; };
    expect(inertContextCopy(nest(31)).ok).toBe(true);
    expect(inertContextCopy(nest(33))).toMatchObject({ ok: false, reason: 'depth-bound' });
  });
  it('a wide object is refused from its key count, before any descriptor is read', () => {
    const spy = vi.fn(() => 1);
    const wide: Record<string, unknown> = {};
    Object.defineProperty(wide, 'k0', { get: spy, enumerable: true });
    for (let i = 1; i <= 50_000; i++) wide[`k${i}`] = 0;
    expect(inertContextCopy(wide)).toMatchObject({ ok: false, reason: 'work-bound' });
    expect(spy).not.toHaveBeenCalled();
    const near: Record<string, unknown> = {};
    for (let i = 0; i < 49_999; i++) near[`k${i}`] = 0;
    expect(inertContextCopy({ near, sib: { a: 1, b: 2 } })).toMatchObject({ ok: false, reason: 'work-bound' });
  });
  it('symbol and non-enumerable keys are charged although they are skipped', () => {
    const o: Record<string | symbol, unknown> = {};
    for (let i = 0; i < 40_000; i++) o[Symbol(`s${i}`)] = 0;
    for (let i = 0; i <= 10_001; i++) Object.defineProperty(o, `h${i}`, { value: 0, enumerable: false });
    expect(inertContextCopy(o)).toMatchObject({ ok: false, reason: 'work-bound' });
  });
  it('a sparse array is refused from its length; holes are charged and become null', () => {
    const huge: unknown[] = []; huge.length = 1e9;
    expect(workedMs(() => {
      expect(inertContextCopy({ huge })).toMatchObject({ ok: false, reason: 'work-bound' });
    })).toBeLessThan(1_000);
    const holey: unknown[] = []; holey.length = 10; holey[3] = 'x';
    const r = inertContextCopy({ holey });
    expect(r.ok && JSON.stringify(r.value)).toBe(JSON.stringify({ holey: [null, null, null, 'x', null, null, null, null, null, null] }));
  });
  it('the string budget is enforced', () => {
    expect(inertContextCopy({ s: 'x'.repeat(256_001) })).toMatchObject({ ok: false, reason: 'size-bound' });
  });
  it('an unsupported stop-check context takes the fixed fallback and counts the lost link', async () => {
    const logDir = path.join(dir, 'jp');
    const log = new JudgmentProvenanceLog({ dir: logDir });
    log.recordDecision(baseInput({ context: { a: { toJSON: () => SPOOF } }, stopGateEventId: EVENT }));
    await log.flush();
    const [{ line, row }] = fullRows(logDir);
    expect(row.contextFull).toBe('[unserializable-context]');
    expect(row.contextRedacted).toBe('[unserializable-context]');
    expect(line).not.toContain(EVENT);
    expect(log.status().counters.stopGateLinkUnavailableUnsupportedContext).toBe(1);
  });
});

describe('oversize stop-check rows', () => {
  it('tier 1: the head is built without the link or any spoof; the link survives at its private path', async () => {
    const logDir = path.join(dir, 'jp');
    const log = new JudgmentProvenanceLog({ dir: logDir });
    log.recordDecision(baseInput({
      context: { stage: 'shadow', stopGateEventId: SPOOF, n: { stopGateEventId: SPOOF }, _contentFull: { question: 'q', state: 'x'.repeat(70_000), stopGateEventId: SPOOF } },
      stopGateEventId: EVENT,
    }));
    await log.flush();
    const [{ line, row }] = fullRows(logDir);
    expect(row.truncated).toBe(true);
    const ctx = row.contextFull as Record<string, any>;
    expect(ctx.head).not.toContain(EVENT);
    expect(ctx.head).not.toContain(SPOOF);
    expect(ctx._contentFull.stopGateEventId).toBe(EVENT);
    expect(count(line, EVENT)).toBe(1);
    expect(count(line, SPOOF)).toBe(0);
    const served = JSON.stringify(await log.readRedacted()) + JSON.stringify(pickRedactedProvenanceFields(row));
    expect(served).not.toContain(EVENT);
  });
  it('tier 2 (skeleton): no context, no link, counted as unavailable', async () => {
    const logDir = path.join(dir, 'jp');
    const log = new JudgmentProvenanceLog({ dir: logDir });
    log.recordDecision(baseInput({ reason: 'a long stated reason '.repeat(3_500), stopGateEventId: EVENT }));
    await log.flush();
    const [{ line, row }] = fullRows(logDir);
    expect(row).not.toHaveProperty('contextFull');
    expect(line).not.toContain(EVENT);
    expect(log.status().counters.stopGateLinkUnavailableClamped).toBe(1);
  });
});

describe('the producer closed-shape guard', () => {
  async function realContext(): Promise<Record<string, unknown>> {
    let captured: Record<string, unknown> | null = null;
    const jev = buildStopCheckJevFirst({
      stateDir: dir, developmentAgent: true, readConfig: () => undefined, readKey: () => 'k', askJev: ordered(F3, F3),
      provenance: () => ({ recordDecisionFlushed: (r: DecisionRowInput) => { captured = r.context; return 'jp-1'; } }) as never,
    });
    await observeStopCheckShadow({ jev, content: CONTENT, incumbent: Promise.resolve(ESCALATE), eventId: EVENT });
    return captured as unknown as Record<string, unknown>;
  }
  it('the label set is the five stop-check criteria (single source)', () => {
    expect(LABELS).toEqual(['finished', 'waiting_on_other', 'blocked_error', 'could_continue', 'unclear']);
    expect(isStopChoice({ label: 'finished', probabilities: { finished: 1, waiting_on_other: 0, blocked_error: 0, could_continue: 0 } }, LABELS)).toBe(false);
  });
  it('the real producer context passes', async () => {
    const ctx = await realContext();
    expect(isStopCheckProvenanceContext(ctx, LABELS)).toBe(true);
  });
  it('accepts every real choice form', () => {
    expect(isStopChoice(null, LABELS)).toBe(true);
    expect(isStopChoice({ label: null, probabilities: {} }, LABELS)).toBe(true);
    expect(isStopChoice({ label: null, probabilities: probs({ finished: 0.6, unclear: 0.6 }) }, LABELS)).toBe(true);
    expect(isStopChoice({ label: 'unclear', probabilities: probs({ unclear: 1 }) }, LABELS)).toBe(true);
  });
  const mutations: Array<[string, (c: Record<string, any>) => void]> = [
    ['an undeclared key', (c) => { c.extra = 1; }],
    ['an object as _contentFull.state', (c) => { c._contentFull = { question: 'q', state: { s: 1 } }; }],
    ['three orders', (c) => { c.jevOrders = [...c.jevOrders, c.jevOrders[0]]; }],
    ['an orders hole', (c) => { const o: unknown[] = []; o.length = 2; o[1] = c.jevOrders[1]; c.jevOrders = o; }],
    ['an order item extra key', (c) => { c.jevOrders = [{ ...c.jevOrders[0], x: 1 }, c.jevOrders[1]]; }],
    ['order "sideways"', (c) => { c.jevOrders = [{ ...c.jevOrders[0], order: 'sideways' }, c.jevOrders[1]]; }],
    ['a 17-key choice', (c) => { const p: Record<string, number> = {}; for (let i = 0; i < 17; i++) p[`l${i}`] = 0; c.jevChoice = { label: null, probabilities: p }; }],
    ['a label outside the set', (c) => { c.jevChoice = { ...c.jevChoice, label: 'done' }; }],
    ['a probabilities extra key', (c) => { c.jevChoice = { label: 'finished', probabilities: { ...c.jevChoice.probabilities, more: 0 } }; }],
    ['four probability keys', (c) => { const { unclear: _u, ...rest } = c.jevChoice.probabilities; c.jevChoice = { label: 'finished', probabilities: rest }; }],
    ['probability 1.5', (c) => { c.jevChoice = { label: 'finished', probabilities: { ...c.jevChoice.probabilities, finished: 1.5 } }; }],
    ['probability NaN', (c) => { c.jevChoice = { label: 'finished', probabilities: { ...c.jevChoice.probabilities, finished: NaN } }; }],
    ['probability "0.5"', (c) => { c.jevChoice = { label: 'finished', probabilities: { ...c.jevChoice.probabilities, finished: '0.5' } }; }],
    ['a probabilities getter', (c) => { const p = { ...c.jevChoice.probabilities }; Object.defineProperty(p, 'finished', { get: () => 1, enumerable: true }); c.jevChoice = { label: 'finished', probabilities: p }; }],
    ['a label with empty probabilities', (c) => { c.jevChoice = { label: 'finished', probabilities: {} }; }],
    ['choice as an array', (c) => { c.jevChoice = ['finished']; }],
    ['a band extra key', (c) => { c.band = { ...c.band, x: 1 }; }],
    ['noMax above yesMin', (c) => { c.band = { noMax: 0.9, yesMin: 0.5 }; }],
    ['a band getter', (c) => { const b = { noMax: 0 }; Object.defineProperty(b, 'yesMin', { get: () => 0.99, enumerable: true }); c.band = b; }],
    ['fallbackDetail extra key', (c) => { c.fallbackDetail = { ...c.fallbackDetail, x: 1 }; }],
    ['incumbent outside the set', (c) => { c.fallbackDetail = { incumbent: 'maybe', rule: c.fallbackDetail.rule }; }],
    ['an unknown rule', (c) => { c.fallbackDetail = { incumbent: 'escalate', rule: 'U_NOT_A_RULE' }; }],
    ['a D2 failure "time out!"', (c) => { c.fallbackDetail = { incumbent: 'failed', failure: 'time out!' }; }],
    ['a yes choice "maybe"', (c) => { c.jevYesChoices = ['finished', 'maybe']; }],
  ];
  for (const [name, mutate] of mutations) {
    it(`refuses ${name}`, async () => {
      const ctx = JSON.parse(JSON.stringify(await realContext()));
      mutate(ctx);
      expect(prepareStopCheckProvenanceContext(ctx, LABELS)).toBeNull();
    });
  }
  it('a refused context is written with the fallback context and no link (counted), and never throws', async () => {
    const logDir = path.join(dir, 'jp');
    const log = new JudgmentProvenanceLog({ dir: logDir });
    log.recordDecision(baseInput({ contextShapeRejected: true, stopGateEventId: EVENT }));
    await log.flush();
    const [{ line, row }] = fullRows(logDir);
    expect(row.contextFull).toBe('[unserializable-context]');
    expect(line).not.toContain(EVENT);
    expect(log.status().counters).toMatchObject({ stopCheckContextShapeRejected: 1, stopGateLinkUnavailableShape: 1 });
  });
});

describe('unchanged paths', () => {
  it('d- and b- producerCorrelationIds are stored as before; a bare UUID is still dropped', async () => {
    const logDir = path.join(dir, 'jp');
    const log = new JudgmentProvenanceLog({ dir: logDir });
    const d = `d-m_03b30f-${EVENT}`;
    const b = `b-${EVENT}`;
    log.recordDecision(baseInput({ decisionPoint: 'prompt-detect', producerCorrelationId: d }));
    log.recordDecision(baseInput({ decisionPoint: 'prompt-detect', producerCorrelationId: b }));
    log.recordDecision(baseInput({ decisionPoint: 'prompt-detect', producerCorrelationId: EVENT }));
    await log.flush();
    const rows = fullRows(logDir).map((r) => r.row);
    expect(rows.map((r) => r.producerCorrelationId)).toEqual([d, b, undefined]);
    expect(validProducerCorrelationId(d)).toBe(d);
    expect(validProducerCorrelationId(EVENT)).toBeUndefined();
    expect(machineIdSegmentOf(d)).toBe('m_03b30f');
    expect(machineIdSegmentOf(b)).toBeNull();
  });
  it('annotateOutcome still routes d-/b- refs to correlationId and jp- refs to decisionId', async () => {
    const logDir = path.join(dir, 'jp');
    const log = new JudgmentProvenanceLog({ dir: logDir });
    log.annotateOutcome(`d-${EVENT}`, 'c', { ok: true });
    log.annotateOutcome(`b-${EVENT}`, 'c', { ok: true });
    log.annotateOutcome('jp-abc-1', 'c', { ok: true });
    await log.flush();
    const rows = fullRows(logDir).map((r) => r.row);
    expect(rows.map((r) => [r.correlationId, r.decisionId])).toEqual([[`d-${EVENT}`, undefined], [`b-${EVENT}`, undefined], [undefined, 'jp-abc-1']]);
  });
  it('a non-stop-check row keeps the original path byte-for-byte, spoof key and all', async () => {
    const logDir = path.join(dir, 'jp');
    const log = new JudgmentProvenanceLog({ dir: logDir });
    const context = JSON.parse(`{"when":"2026-12-07","__proto__":{"x":1},"stopGateEventId":"${SPOOF}","_contentFull":{"body":"b"}}`);
    log.recordDecision(baseInput({ decisionPoint: 'commitment-detect', context }));
    await log.flush();
    const [{ row }] = fullRows(logDir);
    const { _contentFull: _c, ...redactable } = context;
    expect(row.contextRedacted).toBe(JSON.stringify(scrub(redactable)).slice(0, 2_000));
    expect(JSON.stringify(row.contextFull)).toBe(JSON.stringify(context));
  });
  it('a malicious peer row cannot carry the link or any private field through the pool projection', () => {
    const peer = { id: 'jp-1', decisionPoint: 'stop-check', stopGateEventId: EVENT, contextFull: { _contentFull: { stopGateEventId: EVENT } }, _contentFull: { stopGateEventId: EVENT }, contextRedacted: '{}' };
    const projected = pickRedactedProvenanceFields(peer);
    expect(JSON.stringify(projected)).not.toContain(EVENT);
    expect(Object.keys(projected).sort()).toEqual(['contextRedacted', 'decisionPoint', 'id']);
  });
});

describe('inherited intrinsic hooks (isolated child process, never this worker)', () => {
  it('no toJSON or index accessor on a prototype reaches any persisted container, normal or clamped', () => {
    const require = createRequire(import.meta.url);
    const viteNode = require.resolve('vite-node/vite-node.mjs');
    const child = path.join(__dirname, '..', 'fixtures', 'cmt-2880', 'intrinsic-hooks-child.ts');
    const r = spawnSync(process.execPath, [viteNode, child, dir], { encoding: 'utf8', timeout: 60_000 });
    expect(r.status, r.stderr).toBe(0);
    const report = JSON.parse(r.stdout.trim().split('\n').pop() as string);
    expect(report.error).toBeUndefined();
    expect(report.calls).toEqual({ objectToJSON: 0, arrayToJSON: 0, indexGet: 0, indexSet: 0 });
    for (const which of [report.normal, report.clamped]) {
      expect(which.hooked).toBe(false);
      expect(which.linkCount).toBe(1);
      expect(which.spoofCount).toBe(0);
      expect(which.optionsPresented).toEqual(['yes', 'no']);
      expect(which.privateLink).toBe('3f1c2a4e-8b7d-4c6e-9a1b-2d3e4f5a6b7c');
    }
    expect(report.clamped.truncated).toBe(true);
    expect(report.clamped.head).not.toContain('3f1c2a4e-8b7d-4c6e-9a1b-2d3e4f5a6b7c');
    expect(report.index).toEqual({ ok: true, serialized: '{"list":[null,"b","c"]}', ownIndex0: true, protoIsNull: true });
  });
});
