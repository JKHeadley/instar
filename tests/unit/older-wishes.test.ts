/**
 * Unit — notes from before wishes were judged at their first mention are judged once (spec §3.5a): which note is
 * asked, what counts as its original, what a missing answer does, and what the gate does with the result. The two
 * models are stand-ins; the store, the log, the gate and the preferences are the real ones. All sentences are invented.
 */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { CorrectionLedger, type CorrectionRecord } from '../../src/monitoring/CorrectionLedger.js';
import { CorrectionAnalyzer, DEFAULT_CORRECTION_GATES } from '../../src/monitoring/CorrectionAnalyzer.js';
import { CorrectionLoopDriver, type CorrectionLoopDeps } from '../../src/monitoring/CorrectionLoopDriver.js';
import { PreferencesManager } from '../../src/core/PreferencesManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

interface Runner { run(): Promise<void> }
/** Loaded by address, so that every case fails by itself, not the whole file, where the module is missing. */
async function older(deps: object): Promise<Runner> {
  const url = pathToFileURL(path.join(process.cwd(), 'src', 'monitoring', 'olderWishes.ts')).href;
  const mod = await import(/* @vite-ignore */ url).catch(() => null) as { OlderWishes: new (d: object) => Runner } | null;
  expect(mod, 'older notes are judged').not.toBeNull();
  return new mod!.OlderWishes(deps);
}

const OWNER = 42;
const SAID = '2026-03-02T10:00:00.000Z';
const NOTED = '2026-03-02T10:00:05.000Z';
const SONNET = { model: 'claude-sonnet-test', framework: 'claude-code' };
const four = (over: Record<string, string> = {}) => JSON.stringify([{ id: '1', lasting: 'yes', permission: 'no', alone: 'yes', added: 'no', ...over }]);
const holds = (duration = 'lasting', end = '') => JSON.stringify({ learning: 'x', kind: 'user-preference', severity: 'correction', duration, end, llm_confidence: 0.9, scrubbed_summary: 'x' });

let dir: string;
let ledger: CorrectionLedger;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'older-wishes-'));
  ledger = new CorrectionLedger({ dbPath: ':memory:', machineId: 'test' });
});
afterEach(() => {
  vi.useRealTimers();
  ledger.close();
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'older-wishes-test' });
});

function note(learning: string, over: { weight?: number; topicId?: number; at?: string } = {}): CorrectionRecord {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(over.at ?? NOTED) });
  const record = ledger.record({ kind: 'user-preference', learning, scrubbedSummary: 's', deterministicWeight: over.weight ?? 3, topicId: over.topicId ?? 7 })!;
  vi.useRealTimers();
  return record;
}
const message = (messageId: number, text: string, over: object = {}) =>
  JSON.stringify({ messageId, topicId: 7, text, fromUser: true, timestamp: SAID, telegramUserId: OWNER, ...over });

/** The file with the ids, the log, two stand-in models, and the real gate behind `askGate`. */
async function set(refs: unknown, log: string[], opts: { first?: () => Promise<string>; second?: string; served?: object; available?: () => boolean; owner?: () => number; asked?: () => void } = {}) {
  const file = path.join(dir, 'older-wishes.json');
  if (refs !== undefined) fs.writeFileSync(file, typeof refs === 'string' ? refs : JSON.stringify(refs));
  fs.writeFileSync(path.join(dir, 'log.jsonl'), `${log.join('\n')}\n`);
  const prefs = new PreferencesManager(dir);
  const deps: CorrectionLoopDeps = {
    addAction: () => ({ id: 'a' }), createInitiative: async () => ({ id: 'i' }), feedbackLoopbackPost: async () => true,
    recordPreference: (p) => { prefs.recordPreference(p); }, attentionRoute: async () => true,
  };
  const driver = new CorrectionLoopDriver(ledger, new CorrectionAnalyzer(ledger, { ...DEFAULT_CORRECTION_GATES, firstMention: true }), deps);
  const distill = vi.fn(opts.first ?? (async () => holds()));
  const judge = vi.fn(async (_prompt: string) => { opts.asked?.(); return { text: opts.second ?? four(), served: opts.served ?? SONNET }; });
  const words: string[] = [];
  const audit = vi.fn((e: { decision: string; detail?: string }) => { words.push(`${e.decision} ${e.detail ?? ''}`.trim()); });
  const askGate = vi.fn(async () => { await driver.route({ firstMentionOnly: true }); });
  const wishes = await older({
    file, messageLog: path.join(dir, 'log.jsonl'), ledger, owner: opts.owner ?? (() => OWNER), distill, judge, available: opts.available ?? (() => true), askGate, audit,
  });
  const stored = () => prefs.read().preferences.map((p) => ({ learning: p.learning, recordedAt: p.recordedAt, topicId: (p as { topicId?: number }).topicId }));
  return { wishes, distill, judge, words, askGate, stored, driver, prefs };
}
const ref = (n: CorrectionRecord, messageId = 41, topicId = 7) => ({ id: n.id, topicId, messageId });
const WISH = 'Write recipes in grams.';
const ORIGINAL = message(41, 'Always write recipes in grams');

describe('older wishes, judged once', () => {
  it('takes over a lasting wish with its own sentence and its own date, and says judged and stored apart', async () => {
    const n = note(WISH);
    const t = await set([ref(n)], [ORIGINAL]);
    await t.wishes.run();
    expect(t.judge.mock.calls[0][0]).toContain('<original>Always write recipes in grams</original><stored>Write recipes in grams.</stored>');
    expect(t.stored()).toEqual([{ learning: WISH, recordedAt: NOTED, topicId: 7 }]);
    expect(ledger.get(n.id)).toMatchObject({ status: 'acted-on', routedVia: 'recordPreference', deterministicWeight: 3, occurrenceCount: 1 });
    expect(t.words).toEqual(['older-wishes-read 1 with their original, 0 left as they are', `older-wish-lasting ${n.id} qualifies`, `older-wish-stored ${n.id}`]);
    expect(t.words.join(' ')).not.toContain('recipes');
  });

  it('a shown original stands in for a weight of 2; the weight stays, and without it the note stays open', async () => {
    const n = note(WISH, { weight: 2 });
    const t = await set([ref(n)], [ORIGINAL]);
    await t.wishes.run();
    expect(t.stored()).toHaveLength(1);
    expect(ledger.get(n.id)!.deterministicWeight).toBe(2);
    // The same two answers, but nobody looked up the original: the weight decides as before.
    const plain = ledger.record({ kind: 'user-preference', learning: 'Label both lines in charts.', scrubbedSummary: 's', deterministicWeight: 2, topicId: 7,
      firstMention: { qualifies: true, why: 'qualifies', first: { duration: 'lasting' }, topicId: 7, messageId: 44, at: SAID } } as Parameters<CorrectionLedger['record']>[0])!;
    await t.driver.route({ firstMentionOnly: true });
    expect(ledger.get(plain.id)!.status).toBe('open');
    expect(t.stored()).toHaveLength(1);
  });

  it('a later edit of the sentence makes the shown original void', async () => {
    const n = note(WISH, { weight: 2 });
    const t = await set([ref(n)], [ORIGINAL]);
    t.askGate.mockImplementation(async () => {
      const judged = ledger.get(n.id)!;
      const edited = { ...judged, learning: 'Write recipes in ounces.' };
      vi.spyOn(ledger, 'list').mockReturnValue([edited]);
      await t.driver.route({ firstMentionOnly: true });
    });
    await t.wishes.run();
    expect(t.stored()).toEqual([]);
    expect(t.words.at(-1)).toBe(`older-wish-waits ${n.id}`);
  });

  it.each<[string, Record<string, string>, string]>([
    ['gives a permission', { permission: 'yes' }, 'gives-permission'],
    ['adds to the message', { added: 'yes' }, 'adds-content'],
    ['is not lasting', { lasting: 'no' }, 'second-says-not-lasting'],
  ])('a sentence that %s is finished and not taken over', async (_name, over, why) => {
    const n = note(WISH);
    const t = await set([ref(n)], [ORIGINAL], { second: four(over) });
    await t.wishes.run();
    await t.wishes.run();
    expect(t.stored()).toEqual([]);
    expect(t.judge).toHaveBeenCalledTimes(1);
    expect(t.words).toContain(`older-wish-no ${n.id} ${why}`);
    expect(ledger.get(n.id)!.status).toBe('open');
  });

  it.each<[string, string[]]>([
    ['a message that is not in the log', []],
    ['a message of somebody else', [message(41, 'Always write recipes in grams', { telegramUserId: 5 })]],
    ['a forwarded message', [message(41, 'Always write recipes in grams', { forwarded: true })]],
    ['a message in another topic', [message(41, 'Always write recipes in grams', { topicId: 8 })]],
    ['a message written after the note', [message(41, 'Always write recipes in grams', { timestamp: '2026-03-02T10:00:06.000Z' })]],
    ['a message more than a day before the note', [message(41, 'Always write recipes in grams', { timestamp: '2026-03-01T10:00:00.000Z' })]],
    ['a message with no readable time', [message(41, 'Always write recipes in grams', { timestamp: 'soon' })]],
    ['two different messages under one number', [ORIGINAL, message(41, 'Always write recipes in ounces')]],
  ])('%s is no original: the note is left as it is and no model is asked', async (_name, log) => {
    const n = note(WISH);
    const t = await set([ref(n)], log);
    await t.wishes.run();
    expect(t.distill).not.toHaveBeenCalled();
    expect(ledger.get(n.id)).toEqual(n);
    expect(t.words).toEqual(['older-wishes-read 0 with their original, 1 left as they are']);
  });

  it('a note named with two different messages is left as it is; named twice the same way it counts once', async () => {
    const a = note(WISH);
    const b = note('Label both lines in charts.');
    const t = await set([ref(a), ref(a, 43), ref(b, 42), ref(b, 42)], [ORIGINAL, message(42, 'Label both lines in charts, always'), message(43, 'Grams please')]);
    await t.wishes.run();
    expect(t.stored().map((p) => p.learning)).toEqual(['Label both lines in charts.']);
    expect(ledger.get(a.id)).toEqual(a);
  });

  it('no answer is no result: nothing is kept, the note is asked again, and another one goes first', async () => {
    const a = note(WISH);
    const b = note('Label both lines in charts.');
    const answers = [() => Promise.reject(new Error('no room')), async () => 'I think so', async () => holds('once'), async () => holds('once')];
    const t = await set([ref(a), ref(b, 42)], [ORIGINAL, message(42, 'Label both lines in charts, always')], { first: () => answers.shift()!() });
    await t.wishes.run();
    expect([ledger.get(a.id), ledger.get(b.id)]).toEqual([a, b]);
    await t.wishes.run();
    expect(t.words.slice(1)).toEqual([`older-wish-later ${a.id} no-first-answer`, `older-wish-later ${b.id} first-answer-unreadable`, `older-wish-no ${a.id} once`, `older-wish-no ${b.id} once`]);
  });

  it('another model that steps in for the second question is no result, and after three tries the note rests', async () => {
    const n = note(WISH);
    const t = await set([ref(n)], [ORIGINAL], { served: { model: 'other' } });
    for (let i = 0; i < 6; i++) await t.wishes.run();
    expect(t.judge).toHaveBeenCalledTimes(3);
    expect(ledger.get(n.id)).toEqual(n);
    expect(t.stored()).toEqual([]);
  });

  it('a note that changes while the models answer is not judged with the old answer', async () => {
    const n = note(WISH);
    const t = await set([ref(n)], [ORIGINAL], { first: async () => { note(WISH); return holds(); } });
    await t.wishes.run();
    expect(t.words).toContain(`older-wish-later ${n.id} note-changed`);
    expect(t.stored()).toEqual([]);
  });

  it('asks five notes in one run, stops when no model is free, and does no more work after the last one', async () => {
    const names = ['Bread', 'Soup', 'Rice', 'Cake', 'Tea', 'Jam', 'Pasta'];
    const notes = names.map((name) => note(`${name} recipes come with ${name.toLowerCase()} pictures.`));
    const log = names.map((name, i) => message(60 + i, `${name} recipes always come with ${name.toLowerCase()} pictures`));
    let free = true;
    const t = await set(notes.map((n, i) => ref(n, 60 + i)), log, { first: async () => holds('once'), available: () => free });
    await t.wishes.run();
    expect(t.distill).toHaveBeenCalledTimes(5);
    free = false;
    await t.wishes.run();
    expect(t.distill).toHaveBeenCalledTimes(5);
    free = true;
    await t.wishes.run();
    expect(t.distill).toHaveBeenCalledTimes(7);
    await t.wishes.run();
    const late = note(WISH);
    fs.writeFileSync(path.join(dir, 'older-wishes.json'), JSON.stringify([ref(late, 60)]));
    await t.wishes.run();
    expect(t.distill).toHaveBeenCalledTimes(7);
  });

  it.each<[string, unknown, string]>([
    ['no file', undefined, 'older-wishes-none no file'],
    ['a damaged file', '[{"id":', 'older-wishes-none file unreadable'],
    ['a file that is no list', { id: 'x' }, 'older-wishes-none file unreadable'],
  ])('%s: nothing happens, said once', async (_name, refs, word) => {
    const n = note(WISH);
    const t = await set(refs, [ORIGINAL]);
    await t.wishes.run();
    await t.wishes.run();
    expect(t.words).toEqual([word]);
    expect(ledger.get(n.id)).toEqual(n);
  });

  it('an older wish never takes the place of a newer sentence, nor its date and conversation', async () => {
    const n = note(WISH);
    const t = await set([ref(n)], [ORIGINAL]);
    const newer = { learning: "Don't write recipes in grams.", recordedAt: '2026-06-01T00:00:00.000Z', topicId: 9 };
    t.prefs.recordPreference({ ...newer, dedupeKey: n.dedupeKey, confidence: 0.5 });
    await t.wishes.run();
    expect(ledger.get(n.id)!.status).toBe('acted-on');
    expect(t.stored()).toEqual([newer]);
  });

  it('a new owner counts at once: between two runs, and while the second model is asked', async () => {
    let owner = OWNER;
    const names = ['Bread', 'Soup', 'Rice', 'Cake', 'Tea', 'Jam', 'Pasta'];
    const notes = names.map((name) => note(`${name} recipes come with ${name.toLowerCase()} pictures.`));
    const log = names.map((name, i) => message(60 + i, `${name} recipes always come with ${name.toLowerCase()} pictures`));
    const t = await set(notes.map((n, i) => ref(n, 60 + i)), log, { first: async () => holds('once'), owner: () => owner });
    await t.wishes.run();
    owner = 43;
    await t.wishes.run();
    expect(t.distill).toHaveBeenCalledTimes(5);
    expect(t.words.at(-1)).toBe('older-wishes-read 0 with their original, 2 left as they are');

    owner = OWNER;
    const n = note(WISH);
    const u = await set([ref(n)], [ORIGINAL], { owner: () => owner, asked: () => { owner = 43; } });
    await u.wishes.run();
    expect(u.judge).toHaveBeenCalledTimes(1);
    expect(ledger.get(n.id)).toEqual(n);
    expect(u.words).toContain(`older-wish-later ${n.id} owner-changed`);
  });

  it('the server starts it beside the other correction timers', () => {
    const server = fs.readFileSync(path.join(process.cwd(), 'src', 'commands', 'server.ts'), 'utf8');
    expect(server).toContain('new OlderWishes({');
    expect(server).toContain("timedTick('server:olderWishes'");
  });
});
