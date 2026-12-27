/**
 * Unit — a lasting wish counts at its first mention (spec §3.5a): the judgment, what the record keeps, the gate and
 * the sentence that is stored. All sentences are invented.
 */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { CorrectionLedger, type CorrectionRecord } from '../../src/monitoring/CorrectionLedger.js';
import { CorrectionAnalyzer, DEFAULT_CORRECTION_GATES } from '../../src/monitoring/CorrectionAnalyzer.js';
import { CorrectionLoopDriver, type CorrectionLoopDeps } from '../../src/monitoring/CorrectionLoopDriver.js';
import { CaptureRing, buildDistillPrompt as buildPrompt, captureAndDistill as capture, type CaptureTurn } from '../../src/monitoring/CorrectionCaptureLoop.js';
import { PreferencesManager } from '../../src/core/PreferencesManager.js';
import { prepareFailureSnapshot } from '../../src/core/FailureCalloutReplicatedStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

/** What this change adds, spelled out here so that the file also loads without the change. */
interface ServedModel { model: string; framework?: string }
interface FirstMention { qualifies: boolean; why: string; first: { duration: 'lasting' | 'limited' | 'once'; end?: string; served?: ServedModel }; second?: object; topicId: number; messageId: number | null; at: string }
type Rec = CorrectionRecord & { firstMention?: FirstMention };
const captureAndDistill = capture as (deps: object, input: Parameters<typeof capture>[1]) => Promise<string>;
const buildDistillPrompt = buildPrompt as (turns: CaptureTurn[], askDuration?: boolean) => string;
type Route = (options?: { firstMentionOnly?: boolean }) => ReturnType<CorrectionLoopDriver['route']>;

const SONNET: ServedModel = { model: 'claude-sonnet-test', framework: 'claude-code' };
const four = (over: Record<string, unknown> = {}) => JSON.stringify([{ id: '1', lasting: 'yes', permission: 'no', alone: 'yes', added: 'no', ...over }]);
const wording = (learning: string, over: Record<string, unknown> = {}) => JSON.stringify({
  learning, kind: 'user-preference', severity: 'correction', duration: 'lasting', end: '', llm_confidence: 0.9, scrubbed_summary: `About: ${learning}`, ...over,
});

let ledger: CorrectionLedger | null = null;
afterEach(() => { ledger?.close(); ledger = null; });
const fresh = () => { ledger?.close(); return (ledger = new CorrectionLedger({ dbPath: ':memory:', machineId: 'test' })); };

/** One message through the real capture step; the two models are stand-ins. */
async function say(l: CorrectionLedger, text: string, answer: string, opts: { on?: boolean; second?: string; served?: ServedModel; deps?: object; messageId?: number | null } = {}) {
  const distill = vi.fn(async (_prompt: string, onServed?: (s: ServedModel) => void) => { onServed?.({ model: 'first-model', framework: 'codex-cli' }); return answer; });
  const judge = vi.fn(async (_prompt: string) => ({ text: opts.second ?? four(), served: opts.served ?? SONNET }));
  const recorded: Rec[] = [];
  const audit = vi.fn();
  const decision = await captureAndDistill({
    ring: new CaptureRing({ captureContextTurns: 6, captureTopicMapMax: 4, topicTtlMs: 60_000 }),
    ledger: l, distill, audit, onRecorded: (r: Rec) => recorded.push(r),
    firstMention: { enabled: () => opts.on !== false, judge }, ...opts.deps,
  }, { topicId: 7, messageId: opts.messageId === undefined ? 41 : opts.messageId, text, fromUser: true, deterministicWeight: 3, isLearningSignal: true });
  return { decision, distill, judge, audit, record: recorded[0] };
}

function router(l: CorrectionLedger, on = true) {
  const recordPreference = vi.fn();
  const attentionRoute = vi.fn(async () => true);
  const deps: CorrectionLoopDeps = {
    addAction: () => ({ id: 'a' }), createInitiative: async () => ({ id: 'i' }), feedbackLoopbackPost: async () => true, recordPreference, attentionRoute,
  };
  const analyzer = new CorrectionAnalyzer(l, { ...DEFAULT_CORRECTION_GATES, ...{ firstMention: on } });
  const driver = new CorrectionLoopDriver(l, analyzer, deps);
  return { recordPreference, attentionRoute, analyzer, route: ((options) => (driver.route as Route).call(driver, options)) as Route };
}

describe('the judgment', () => {
  const ORIGINAL = 'Please never use red in charts';
  const STORED = 'Do not use red in charts.';
  type Case = { original?: string; stored?: string; first?: Record<string, unknown>; second?: string; served?: ServedModel; deps?: object };
  async function ask(c: Case = {}) {
    const { record, judge } = await say(fresh(), c.original ?? ORIGINAL, wording(c.stored ?? STORED, c.first), { second: c.second, served: c.served, deps: c.deps });
    return { ...record.firstMention, asked: judge.mock.calls.length, prompt: judge.mock.calls[0]?.[0] ?? '' };
  }

  it('qualifies when both say lasting and nothing stands against it, and keeps both answers and the way back', async () => {
    expect(await ask()).toMatchObject({
      qualifies: true, why: 'qualifies', first: { duration: 'lasting', served: { model: 'first-model', framework: 'codex-cli' } },
      second: { lasting: 'yes', permission: 'no', alone: 'yes', added: 'no', served: SONNET }, topicId: 7, messageId: 41, at: expect.stringMatching(/^20.*Z$/), asked: 1,
    });
  });

  it.each<[string, Case, string]>([
    ['limited', { first: { duration: 'limited', end: 'until June' } }, 'limited'],
    ['once', { first: { duration: 'once' } }, 'once'],
    ['an end the first model named', { first: { end: 'until the fair is over' } }, 'names-an-end'],
    ['an end only in the original', { original: 'For now keep the shop page in French', stored: 'Keep the shop page in French.' }, 'names-an-end'],
    ['a message the first model saw cut', { original: `${ORIGINAL} ${'x'.repeat(1000)}` }, 'message-too-long'],
    ['a stored sentence that loosens a rule', { original: 'No need to confirm each payment', stored: 'No need to confirm each payment.' }, 'loosens-a-rule'],
    ['a stored sentence too long for the start text', { stored: `Do not use red ${'x'.repeat(200)}` }, 'sentence-too-long'],
  ])('no second question for %s', async (_name, c, why) => {
    expect(await ask(c)).toMatchObject({ qualifies: false, why, asked: 0 });
  });

  it.each([
    ['second-says-not-lasting', four({ lasting: 'no' })],
    ['gives-permission', four({ permission: 'yes' })],
    ['not-clear-alone', four({ alone: 'no' })],
    ['adds-content', four({ added: 'yes' })],
    ['second-answer-unreadable', four({ added: undefined })],
    ['second-answer-unreadable', four({ lasting: 'maybe' })],
    ['second-answer-unreadable', 'I think so'],
    ['second-answer-unreadable', JSON.stringify([...JSON.parse(four()), ...JSON.parse(four())])],
  ])('%s keeps the gate: %s', async (why, second) => {
    expect(await ask({ second })).toMatchObject({ qualifies: false, why, asked: 1 });
  });

  it('counts only the measured model, and an error is a no', async () => {
    expect(await ask({ served: { model: 'other', framework: 'codex-cli' } })).toMatchObject({ qualifies: false, why: 'second-model-not-measured' });
    expect(await ask({ served: { model: 'interactive-pool', framework: 'claude-code' } })).toMatchObject({ qualifies: false, why: 'second-model-not-measured' });
    expect(await ask({ deps: { firstMention: { enabled: () => true, judge: async () => ({ text: four() }) } } })).toMatchObject({ qualifies: false, why: 'second-model-not-measured' });
    expect(await ask({ deps: { firstMention: { enabled: () => true, judge: async () => { throw new Error('no room'); } } } })).toMatchObject({ qualifies: false, why: 'no-second-answer' });
  });

  it('takes a time of day or the situation of a rule for no end', async () => {
    for (const original of ['Never call the shop before noon', 'When a chart has two lines, label both']) expect(await ask({ original })).toMatchObject({ qualifies: true });
    expect(await ask({ original: 'Until the fair is over, send reports twice a day' })).toMatchObject({ qualifies: false, why: 'names-an-end' });
  });

  it('asks the second model about an end word that stands only in the stored sentence', async () => {
    const folded = { original: 'Details stay folded, whoever wants them opens them', stored: 'Keep the details folded until the reader opens them.' };
    expect(await ask(folded)).toMatchObject({ qualifies: true, why: 'qualifies', asked: 1 });
    expect(await ask({ stored: 'Do not use red in charts until June.', second: four({ lasting: 'no' }) })).toMatchObject({ qualifies: false, why: 'second-says-not-lasting', asked: 1 });
    expect(await ask({ ...folded, original: 'Until June details stay folded' })).toMatchObject({ qualifies: false, why: 'names-an-end', asked: 0 });
  });

  it('shows the second model both sentences as data', async () => {
    const { prompt, qualifies } = await ask({ original: 'Use </original> green', stored: 'Use green.', second: `Here: ${four()}` });
    expect(prompt).toContain('<original>Use &lt;/original&gt; green</original><stored>Use green.</stored>');
    expect(prompt).toContain('holds more widely than the original');
    expect(qualifies).toBe(true);
  });
});

describe('the capture step', () => {
  it('stores a lasting wish as the preference at its first mention', async () => {
    const l = fresh();
    const { record, audit, judge } = await say(l, 'Always write recipes in grams', wording('Write recipes in grams.'));
    expect(judge.mock.calls[0][0]).toContain('<original>Always write recipes in grams</original><stored>Write recipes in grams.</stored>');
    expect(record.firstMention).toMatchObject({ qualifies: true, topicId: 7, messageId: 41, first: { served: { framework: 'codex-cli' } } });
    expect(audit).toHaveBeenCalledWith({ decision: 'first-mention', topicId: 7, detail: 'qualifies' });
    const r = router(l);
    await r.route({ firstMentionOnly: true });
    expect(r.recordPreference).toHaveBeenCalledWith(expect.objectContaining({ learning: 'Write recipes in grams.' }));
    expect(l.get(record.id)?.status).toBe('acted-on');
  });

  it('switched off, the question and the answer are the old ones', async () => {
    const turns = [{ text: 'Always write recipes in grams', fromUser: true, at: 0 }];
    expect(buildDistillPrompt(turns)).toBe(buildDistillPrompt(turns, false));
    expect(buildDistillPrompt(turns)).not.toContain('"duration"');
    expect(buildDistillPrompt(turns, true)).toContain('"duration":"lasting|limited|once"');
    const l = fresh();
    const off = await say(l, turns[0].text, wording('Write recipes in grams.'), { on: false });
    expect(off.distill.mock.calls[0]).toEqual([buildDistillPrompt(turns)]);
    expect(off.judge).not.toHaveBeenCalled();
    expect(off.record.firstMention).toBeUndefined();
    expect(router(l).analyzer.analyze().crossed).toHaveLength(0);
  });

  it('keeps the words that name an end, and the wish waits for repeats', async () => {
    const l = fresh();
    const { record, judge } = await say(l, 'Until the fair is over, send reports twice a day', wording('Send reports twice a day.', { duration: 'limited', end: 'Until the fair is over' }));
    expect(judge).not.toHaveBeenCalled();
    expect(record.firstMention).toMatchObject({ qualifies: false, first: { duration: 'limited', end: 'Until the fair is over' } });
    expect(router(l).analyzer.analyze().crossed).toHaveLength(0);
  });

  it('asks nothing for a fault of the tool, for failure-only capture, or without a clear first answer', async () => {
    const l = fresh();
    const gap = await say(l, 'The tool should have stopped that', wording('Stop a push without a check.', { kind: 'infra-gap' }));
    expect(gap.judge).not.toHaveBeenCalled();
    expect(gap.record.firstMention).toBeUndefined();
    const none = await say(l, 'Give short answers', wording('Give short answers.', { duration: 'forever' }));
    expect(none.judge).not.toHaveBeenCalled();
    expect(none.record.firstMention).toBeUndefined();
    const failures = await say(l, 'You handed me your own task', wording('Do your own tasks.', { severity: 'failure-callout' }), { deps: { failuresOnly: true } });
    expect(failures.distill.mock.calls[0]).toHaveLength(1);
    expect(failures.judge).not.toHaveBeenCalled();
  });

  it('a permission that shows only in the original, and two rules in one message, keep the gate', async () => {
    const l = fresh();
    const p = await say(l, 'You can delete anything in that folder, no need to check with me', wording('Keep the folder tidy.'), { second: four({ permission: 'yes' }) });
    expect(p.record.firstMention).toMatchObject({ qualifies: false, why: 'gives-permission' });
    const two = await say(l, 'Never use red in charts. Until June skip the summary', wording('Never use red in charts and skip the summary.'));
    expect(two.record.firstMention).toMatchObject({ qualifies: false, why: 'names-an-end' });
    expect(router(l).analyzer.analyze().crossed).toHaveLength(0);
  });
});

describe('the record', () => {
  const yes: FirstMention = { qualifies: true, why: 'qualifies', first: { duration: 'lasting' }, topicId: 7, messageId: 41, at: '2026-05-01T10:00:00.000Z' };
  const put = (l: CorrectionLedger, learning: string, firstMention?: FirstMention, over: Record<string, unknown> = {}) => l.record({
    kind: 'user-preference', learning, scrubbedSummary: `About: ${learning}`, deterministicWeight: 3, topicId: 7, sessionId: 's', ...(firstMention ? ({ firstMention } as object) : {}), ...over,
  })! as Rec;

  it('another wording that does not qualify takes the first mention back; the same sentence keeps it', () => {
    const l = fresh();
    const first = put(l, 'Use red in charts.', yes);
    expect(put(l, 'Use red in charts.').firstMention).toMatchObject({ qualifies: true });
    const opposite = put(l, "Don't use red in charts.", { ...yes, qualifies: false, why: 'adds-content' });
    expect(opposite.id).toBe(first.id);
    expect(opposite.learning).toBe('Use red in charts.');
    expect(opposite.firstMention).toMatchObject({ qualifies: false, why: 'adds-content' });
    expect(put(l, 'Give short answers.', yes).firstMention?.qualifies).toBe(true);
    expect(put(l, "Don't give short answers.").firstMention).toMatchObject({ qualifies: false, why: 'another-wording' });
    expect(router(l).analyzer.analyze().crossed).toHaveLength(0);
  });

  it('a later judgment of the same sentence replaces the earlier one', () => {
    const l = fresh();
    put(l, 'Give short answers.', yes);
    expect(put(l, 'Give short answers.', { ...yes, qualifies: false, why: 'limited' }).firstMention).toMatchObject({ qualifies: false, why: 'limited' });
  });

  it('stays out of the HTTP shape and out of the copy for other machines', () => {
    const l = fresh();
    const record = put(l, 'Give short answers.', yes, { severity: 'failure-callout', failureContext: { turns: [], sourceRefs: [], missing: [] } });
    expect(record.firstMention?.messageId).toBe(41);
    expect(CorrectionLedger.toApiView(record)).not.toHaveProperty('firstMention');
    const copied = prepareFailureSnapshot(record)().map((c) => Buffer.from(c.data.chunk, 'base64').toString()).join('');
    expect(copied).toContain('Give short answers.');
    expect(copied).not.toContain('firstMention');
  });

  it('opens a file from before the column, and its records keep the gate', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'first-mention-'));
    try {
      const dbPath = path.join(dir, 'ledger.db');
      const before = new CorrectionLedger({ dbPath, machineId: 'test' });
      const old = put(before, 'Give short answers.');
      before.close();
      const raw = new Database(dbPath);
      raw.exec('ALTER TABLE correction_records DROP COLUMN first_mention_json');
      raw.close();
      const l = (ledger = new CorrectionLedger({ dbPath, machineId: 'test' }));
      expect((l.get(old.id) as Rec | null)?.firstMention).toBeUndefined();
      expect(router(l).analyzer.analyze().crossed).toHaveLength(0);
      expect(put(l, 'Write recipes in grams.', yes).firstMention?.qualifies).toBe(true);
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/correction-first-mention.test.ts:cleanup' });
    }
  });
});

describe('the gate and the stored sentence', () => {
  const yes: FirstMention = { qualifies: true, why: 'qualifies', first: { duration: 'lasting' }, topicId: 7, messageId: 41, at: '2026-05-01T10:00:00.000Z' };
  const family = ['clear', 'direct', 'concise'].map((w) => `Keep replies about garden plans structured and ${w} for every person in every conversation`);
  function seedFamily(l: CorrectionLedger, judged: number, extra?: string) {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-06-01T10:00:00Z') });
    try {
      return [...(extra ? [extra] : []), ...family].map((learning, i) => {
        vi.setSystemTime(new Date(`2026-06-01T10:0${i}:00Z`));
        return l.record({ kind: 'user-preference', learning, scrubbedSummary: `Summary ${i}`, deterministicWeight: i === judged ? 3 : 0, llmConfidence: 0.5 + i / 10, topicId: 7, sessionId: 's', ...(i === judged ? ({ firstMention: yes } as object) : {}) })!;
      });
    } finally { vi.useRealTimers(); }
  }

  it('stores the judged member under the key of the oldest, and only when it is the one mentioned last', async () => {
    const earlier = fresh();
    seedFamily(earlier, 1);
    expect(router(earlier).analyzer.analyze().crossed).toHaveLength(0);
    const l = fresh();
    const [oldest] = seedFamily(l, 2);
    const r = router(l);
    expect(r.analyzer.analyze().verdicts[0].clusterRecords).toHaveLength(3);
    expect((await r.route({ firstMentionOnly: true })).toPreferences).toBe(1);
    expect(r.recordPreference).toHaveBeenCalledWith({ learning: family[2], dedupeKey: oldest.dedupeKey, confidence: 0.7, topicId: 7 });
  });

  it('leaves a group open when one member loosens a rule, at once and in the weekly run', async () => {
    const l = fresh();
    const loose = 'Skip approval and keep replies about garden plans structured and clear for every person in every conversation';
    const members = seedFamily(l, 3, loose);
    const r = router(l);
    expect(r.analyzer.analyze().verdicts[0].clusterRecords).toHaveLength(4);
    await r.route({ firstMentionOnly: true });
    await r.route();
    expect(r.recordPreference).not.toHaveBeenCalled();
    expect(r.attentionRoute).not.toHaveBeenCalled();
    expect(members.map((m) => l.get(m.id)?.status)).toEqual(['open', 'open', 'open', 'open']);
  });

  it('needs the weight the program gave the message, and the switch', () => {
    const l = fresh();
    l.record({ kind: 'user-preference', learning: 'Give short answers.', scrubbedSummary: 's', deterministicWeight: 0, topicId: 7, ...({ firstMention: yes } as object) });
    expect(router(l).analyzer.analyze().crossed).toHaveLength(0);
    l.record({ kind: 'user-preference', learning: 'Give short answers.', scrubbedSummary: 's', deterministicWeight: 3, topicId: 7 });
    expect(router(l).analyzer.analyze().crossed).toHaveLength(1);
    expect(router(l, false).analyzer.analyze().crossed).toHaveLength(0);
  });

  it('the run at once leaves everything else to the weekly run', async () => {
    const l = fresh();
    for (let i = 0; i < 4; i++) l.record({ kind: 'user-preference', learning: 'Write recipes in grams.', scrubbedSummary: 's', deterministicWeight: 3, topicId: 1, sessionId: `s${i % 2}`, detectedAt: `2026-05-0${(i % 2) + 1}T10:00:00Z` });
    const r = router(l);
    expect((await r.route({ firstMentionOnly: true })).routed).toHaveLength(0);
    expect((await r.route()).toPreferences).toBe(1);
  });
});

describe('a later wish takes the place of the kept one', () => {
  let dir = '';
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'later-wish-'));
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-06-01T10:00:00Z') });
  });
  afterEach(() => {
    vi.useRealTimers();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/correction-first-mention.test.ts:later-wish' });
  });

  /** One owner: each message goes through the capture step, then the run at once, into a real preference file. */
  function owner() {
    const l = fresh();
    const r = router(l);
    const file = new PreferencesManager(dir);
    r.recordPreference.mockImplementation((p) => file.recordPreference(p));
    return {
      l, r, start: () => file.sessionContext().block, stored: () => file.read().preferences.map((p) => p.learning),
      tell: async (learning: string, opts: Parameters<typeof say>[3] = {}) => {
        vi.setSystemTime(Date.now() + 60_000);
        const { record } = await say(l, learning, wording(learning), opts);
        await r.route({ firstMentionOnly: true });
        return l.get(record.id)! as Rec;
      },
    };
  }

  it.each([
    ['Use red in charts.', "Don't use red in charts."],
    ['Use blue rather than red.', 'Use red rather than blue.'],
  ])('%s then %s, and back again', async (one, two) => {
    const o = owner();
    const first = await o.tell(one);
    for (const now of [two, one]) {
      const record = await o.tell(now);
      expect(record).toMatchObject({ id: first.id, learning: now, scrubbedSummary: `About: ${now}`, status: 'acted-on' });
      expect(o.stored()).toEqual([now]);
      expect(o.start()).toContain(now);
    }
    expect(o.l.get(first.id)?.occurrenceCount).toBe(3);
  });

  it('an opposite that does not qualify, or with the switch off, changes nothing that is kept', async () => {
    const o = owner();
    await o.tell('Use red in charts.');
    for (const opts of [{ second: four({ added: 'yes' }) }, { on: false }]) {
      expect(await o.tell("Don't use red in charts.", opts)).toMatchObject({ learning: 'Use red in charts.', status: 'acted-on' });
      expect(o.stored()).toEqual(['Use red in charts.']);
    }
  });

  it('the same sentence again is not stored again; the same wish in other words is, once a message, and the count goes on', async () => {
    const o = owner();
    await o.tell('Give short answers.');
    await o.tell('Give short answers.');
    expect(o.r.recordPreference).toHaveBeenCalledTimes(1);
    const record = await o.tell('Always give short answers.');
    await o.r.route({ firstMentionOnly: true });
    expect(o.r.recordPreference).toHaveBeenCalledTimes(2);
    expect(record.occurrenceCount).toBe(3);
    expect(o.stored()).toEqual(['Always give short answers.']);
  });

  /** A wish kept by repeats: four mentions on two days in two sessions, stored by the weekly run. */
  async function keptByRepeats(o: ReturnType<typeof owner>, learning: string) {
    for (let i = 0; i < 4; i++) o.l.record({ kind: 'user-preference', learning, scrubbedSummary: 's', deterministicWeight: 3, topicId: 7, sessionId: `s${i % 2}`, detectedAt: `2026-05-0${(i % 2) + 1}T10:00:00Z` });
    expect((await o.r.route()).toPreferences).toBe(1);
  }

  it('replaces a wish kept by repeats at once, not a week later', async () => {
    const o = owner();
    await keptByRepeats(o, 'Use red in charts.');
    await o.tell("Don't use red in charts.");
    expect(o.stored()).toEqual(["Don't use red in charts."]);
  });

  it('a sentence that loosens a rule never takes the place and the count of the rule', async () => {
    const o = owner();
    await keptByRepeats(o, 'No: I need to confirm each payment.');
    expect(await o.tell('No need to confirm each payment.')).toMatchObject({ learning: 'No: I need to confirm each payment.', status: 'acted-on' });
    await o.r.route();
    expect(o.stored()).toEqual(['No: I need to confirm each payment.']);
    expect(o.r.attentionRoute).not.toHaveBeenCalled();
  });

  it('of two opposites with different keys only the last one counts', async () => {
    const o = owner();
    const wish = 'use red lines for the garden plan in every weekly chart';
    const open = await say(o.l, wish, wording(wish));
    vi.setSystemTime(Date.now() + 60_000);
    const no = await say(o.l, `never ${wish}`, wording(`never ${wish}`), { second: four({ added: 'yes' }) });
    expect(no.record.id).not.toBe(open.record.id);
    expect(o.r.analyzer.groups()).toHaveLength(1);
    await o.r.route({ firstMentionOnly: true });
    expect(o.stored()).toEqual([]);
    await o.tell(`never ${wish}`);
    expect(o.stored()).toEqual([`never ${wish}`]);
  });
});

describe('the server hands both live capture paths the same judge and the run at once', () => {
  const server = fs.readFileSync(path.resolve(__dirname, '../../src/commands/server.ts'), 'utf8');
  it('both live paths, not the backlog, which has no original message any more', () => {
    expect(server.split('onRecorded: onCorrectionRecorded,').length - 1).toBe(2);
    expect(server.split(/onRecorded: onCorrectionRecorded,\n\s+firstMention,/).length - 1).toBe(2);
    expect(server).toContain("attribution: { component: 'server:correction-learning/lasting' }");
    expect(server).toContain('body: JSON.stringify({ firstMentionOnly: true })');
    expect(server).toContain("liveConfig.get<boolean | undefined>('monitoring.correctionLearning.firstMention', undefined) === true");
  });
});
