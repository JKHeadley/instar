/**
 * The owner's written word decides a project without a second tap (docs/specs/cos-owner-pause-record.md §3.2a): clear
 * words that nothing later touches pause, resume, close or reopen at once; anything else sends the button as before.
 * Every project, message and document here is made up, and nothing is sent anywhere.
 */
import { describe, it, expect, vi } from 'vitest';
import { workedMs } from '../helpers/elapsedBound.js';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import { chiefOfStaffRecordStoreSchema, buildBindingPut, buildLifecycleEvent, foldBindingState, type UnionEntry } from '../../src/core/ChiefOfStaffStore.js';
import * as source from '../../src/core/cosOwnerPauseSource.js';
import { ChiefOfStaffLoop, CHIEF_OF_STAFF_LOOP_DEFAULTS, clampLoopConfig, planDue, boundProjects, type ChiefOfStaffLoopDeps, type EvidenceBundle, type PauseAsk } from '../../src/core/ChiefOfStaffLoop.js';
import * as word from '../../src/core/cosOwnerWord.js';

const CK = 'telegram:4242';
const NAME = '🌿 Garden Planner 2.0';
const T0 = Date.parse('2026-12-20T18:00:00Z');
const WROTE = '2026-11-03T18:00:00.000Z';
/** Every conversation has a name; only the first one is a tracked project. */
const NAMES = [
  { key: CK, name: NAME }, { key: 'telegram:5151', name: '🪁 Kite Club' }, { key: 'telegram:6161', name: 'Paper Boats North' },
  { key: 'telegram:6262', name: 'Paper Boats South' }, { key: 'telegram:7171', name: 'test' }, { key: 'telegram:8181', name: 'Garden Photos' },
];
const DOC = '11111111-2222-4333-8444-555555555555';
const ctx = () => ({ countDroppedField: () => {}, countJailReject: () => {} });

type Reply = { ok: boolean; status?: number; reason?: string; askId?: string; button?: string; decided?: { line: string; told: boolean; already: boolean } };
type Later = (key: string, since: string, except?: string) => Promise<string[] | null>;
/** The calls under test, with the arguments this change adds. */
type Calls = {
  requestOwnerPause: (key: string, action: string, marker: string, opts?: { note?: string; quiet?: boolean }) => Promise<Reply>;
  ownerOrder: (input: { conversationKey: string; text: string; messageId: string }) => Promise<{ kind: string; here?: boolean; reason?: string }>;
  bindPauseSourceCheck: (check: (marker: string) => Promise<unknown>, later?: Later) => void;
  closedProjects: () => ReadonlyMap<string, number>;
  closedProjectTimes: () => ReadonlyMap<string, number>;
};

interface World {
  entries: UnionEntry[]; now: number; refuse: boolean; durable: () => Promise<void>; sent: Array<{ text: string; id: string }>; told: string[]; tellFails: boolean; asksOn: boolean;
  asks: Record<string, PauseAsk>; later: string[] | null; laterIn: Record<string, string[] | null>; ended: string[]; work: string; names: Array<{ key: string; name: string }>; sources: Map<string, unknown>; loop: Omit<ChiefOfStaffLoop, keyof Calls> & Calls; emit: (key: string, build: (hlc: HlcTimestamp, origin: string) => Record<string, unknown> | null) => { outcome: string; seq?: number };
}

function world(): World {
  let clock = 1; let seq = 0;
  const w = { entries: [], now: T0, refuse: false, durable: async () => {}, sent: [], told: [], tellFails: false, asksOn: true, asks: {}, later: [], laterIn: {}, ended: [], work: 'ended', names: NAMES, sources: new Map() } as unknown as World;
  w.emit = (recordKey, build) => {
    if (w.refuse) return { outcome: 'refused' };
    const hlc: HlcTimestamp = { physical: ++clock, logical: 0, node: 'm_a' };
    const data = build(hlc, 'm_a'); if (!data) return { outcome: 'dropped' };
    const v = chiefOfStaffRecordStoreSchema.validate(data, ctx()); if (!v) return { outcome: 'dropped:schema' };
    w.entries.push({ data: { ...v, recordKey, hlc, op: 'put', origin: 'm_a' }, origin: 'm_a' });
    return { outcome: 'emitted', seq: ++seq };
  };
  const config = clampLoopConfig({ ...CHIEF_OF_STAFF_LOOP_DEFAULTS });
  const bundle: EvidenceBundle = { conversationKey: CK, items: [], netDiffLines: 0, mergedPrsSinceLastCheck: 0, doneItems: {}, liveSession: false, conversationTail: [], lastOwnerMessageAt: null, lastAgentMessageAt: null } as unknown as EvidenceBundle;
  const deps = {
    now: () => w.now, machineId: 'm_a', enabled: () => true, holdsLease: () => true, config: () => config,
    journal: { emit: w.emit, loadUnion: () => w.entries.slice(), awaitDurable: () => w.durable() },
    verifyRenewal: () => true, gather: async () => bundle, judge: async () => null,
    protocol: { claim: async () => ({ outcome: 'rejected' }), standDown: () => null, settleOpenIntent: async () => 'lost', operatorLeaseLive: () => true },
    mirrorInitiativeStatus: () => { throw new Error('a close by his word completes nothing'); },
    sendNote: async () => {}, sendImmediate: async () => {}, statusUrl: () => null, localHour: () => 8, projectTitle: () => NAME,
    pauseAsk: {
      receivesCallbacks: () => true, asksEnabled: () => w.asksOn, ownerName: () => 'Owner', olderMachines: () => ['Old Box'], conversationName: () => NAME,
      store: { load: () => JSON.parse(JSON.stringify(w.asks)), save: (a: Record<string, PauseAsk>) => { w.asks = JSON.parse(JSON.stringify(a)); } },
      send: async (text: string, button: { id: string }) => { w.sent.push({ text, id: button.id }); return { chatId: '-100', messageId: 900 + w.sent.length }; },
      tell: async (key: string, text: string) => { if (w.tellFails) throw new Error('not reachable'); w.told.push(`${key} ${text}`); return true; },
      conversations: () => w.names, loggedAt: (_conversation: string, id: string) => (id === '0' ? null : WROTE), endWork: (key: string) => { w.ended.push(key); return w.work; },
    },
  } as unknown as ChiefOfStaffLoopDeps;
  w.loop = new ChiefOfStaffLoop(deps) as unknown as World['loop'];
  w.loop.bindPauseSourceCheck(async (marker) => w.sources.get(marker) ?? { ok: false, reason: 'not-found' }, async (key) => (key in w.laterIn ? w.laterIn[key] : w.later));
  w.emit(`binding:${CK}`, buildBindingPut({ conversationKey: CK, goal: 'Plan the garden', checkCadenceHours: 24, doneDefinition: [{ id: 'pr', kind: 'deterministic', text: 'PR merged' }], linked: { repos: ['o/r'], branches: ['b'] }, confirmedBy: 'owner', confirmedAt: '2026-11-01T00:00:00.000Z' } as never));
  return w;
}
let next = 100;
function message(w: World, text: string, at = WROTE, conversation = '4242'): string {
  const marker = `[source: telegram ${conversation}/${++next} ${at.slice(0, 10)}]`;
  w.sources.set(marker, { ok: true, ref: { channel: 'telegram', conversation, message: String(next), date: at.slice(0, 10) }, marker, at, ownerText: text });
  return marker;
}
function comment(w: World, marked: string, text: string, later: string[] = [], at = WROTE): string {
  const marker = `[source: document ${DOC}/owner:c${++next} version 4]`;
  w.sources.set(marker, { ok: true, ref: null, marker, at, ownerText: text, comment: { key: `${DOC}/owner:c${next}`, marked, later } });
  return marker;
}
const state = (w: World) => foldBindingState(w.entries).get(CK)!;
const written = (w: World) => w.entries.filter((e) => e.data.recordType === 'binding-lifecycle').map((e) => e.data);
const tap = (w: World) => { const [id, a] = Object.entries(w.asks)[0]; return w.loop.ownerTap(w.sent[w.sent.length - 1].id, 'owner-tap', { chatId: a.chatId, messageId: a.askMessageId }).then((r) => ({ id, r })); };

describe('a clear message in the project\'s own conversation', () => {
  it('pauses at once: no button, one line with the undo word, and the record names a message, never a tap', async () => {
    const w = world();
    const r = await w.loop.requestOwnerPause(CK, 'pause', message(w, 'Please pause this project now'));
    expect(r).toMatchObject({ ok: true, decided: { told: true, already: false } });
    expect(w.sent).toHaveLength(0);
    expect(w.told).toEqual([`${CK} 🌿 Garden Planner 2.0 is paused, as you wrote on 3 November: “Please pause this project now”. Write “resume” here to undo it.`]);
    expect(written(w)).toHaveLength(1);
    expect(written(w)[0]).toMatchObject({ event: 'owner-word-pause', by: 'owner-message', at: WROTE, who: 'Owner', quote: 'Please pause this project now' });
    expect(state(w).pausedBy).toMatchObject({ who: 'Owner', at: WROTE, quote: 'Please pause this project now' });
    expect(planDue(boundProjects(w.entries), new Map(), new Set([CK]), T0, 30)).toHaveLength(0);
  });
  it('every word must be known; a pause may also give its reason', async () => {
    const clear: Array<[string, string]> = [
      ['pause', 'pause'], ['ok, pause the Garden Planner 2.0 project now until the new tools are here', 'pause'], ['Let’s pause this for now', 'pause'],
      ['keep this paused', 'pause'], ['PAUSE the project, please!', 'pause'], ['close this because it is finished', 'close'],
    ];
    for (const [text, action] of clear) {
      const w = world();
      expect((await w.loop.requestOwnerPause(CK, action, message(w, text))).decided, text).toBeTruthy();
    }
    const unclear = [
      'ok', 'do not pause this', "don't pause this", 'should we pause?', 'pause this until when?', 'the pause button looks wrong', 'if it fails pause it', 'pause it yet',
      'the work paused', 'pause and close it', 'pause the other project', 'pause 🚫', 'Pause this.\nThe build is broken', 'stop', 'resume',
    ];
    for (const text of [...unclear, 'pause this because it is late. Actually keep it open', 'pause this for now! No, go on']) {
      const w = world();
      const r = await w.loop.requestOwnerPause(CK, 'pause', message(w, text));
      expect([r.button, r.decided, w.sent.length, written(w).length], text).toEqual(['words-not-clear', undefined, 1, 0]);
      expect(w.sent[0].id).toMatch(/^cos:p:/);
    }
    // A reason never turns the act round, and the owner reads the whole sentence in the line.
    const why = world();
    await why.loop.requestOwnerPause(CK, 'pause', message(why, 'pause this because we close the other one'));
    expect([!!state(why).pausedBy, state(why).closed, why.told[0].includes('“pause this because we close the other one”')]).toEqual([true, false, true]);
    const w = world();
    expect((await w.loop.requestOwnerPause(CK, 'close', message(w, 'close it until friday'))).button).toBe('words-not-clear');
  });
  it('sends the button when a later message may change it, when later messages cannot be read, or when it stands elsewhere', async () => {
    const cases: Array<[string[] | null, string | undefined]> = [
      [['thanks', 'please go on with it'], 'later-words'], [['No'], 'later-words'], [['never mind'], 'later-words'], [['Wait, one thing first'], 'later-words'], [['thanks', 'ok, no'], 'later-words'], [['hmm, let me think'], 'later-words'], [['thanks', 'I changed my mind'], 'later-words'], [['keep it running'], 'later-words'], [['should we pause?'], 'later-words'], [null, 'later-words-unreadable'],
      [['yes, pause it', 'how tall is the hedge'], undefined], [['Thank you!', 'how tall is the hedge'], undefined],
    ];
    for (const [later, why] of cases) {
      const w = world(); w.later = later;
      const r = await w.loop.requestOwnerPause(CK, 'pause', message(w, 'pause this'));
      expect([r.button, !!r.decided, w.sent.length], String(later)).toEqual([why, !why, why ? 1 : 0]);
    }
    const thrown = world(); thrown.loop.bindPauseSourceCheck(async (m) => thrown.sources.get(m), async () => { throw new Error('unreadable'); });
    expect((await thrown.loop.requestOwnerPause(CK, 'pause', message(thrown, 'pause this'))).button).toBe('later-words-unreadable');
    // On a document line every later entry must agree; the conversation's next message may be about something else.
    for (const [entries, why] of [[['thanks'], undefined], [['thanks', 'hmm, let me think'], 'later-words']] as Array<[string[], string | undefined]>) {
      const w = world(); w.later = ['how tall is the hedge'];
      expect((await w.loop.requestOwnerPause(CK, 'close', comment(w, `${NAME}: close`, 'agreed', entries))).button, entries.join()).toBe(why);
    }
    // A goal confirmed after the message is the newer decision.
    const newer = world();
    newer.emit(`binding:${CK}`, buildBindingPut({ conversationKey: CK, goal: 'Plant the garden', checkCadenceHours: 24, doneDefinition: [{ id: 'pr', kind: 'deterministic', text: 'PR merged' }], linked: { repos: ['o/r'], branches: ['b'] }, confirmedBy: 'owner', confirmedAt: new Date(Date.parse(WROTE) + 60_000).toISOString() } as never));
    expect((await newer.loop.requestOwnerPause(CK, 'close', message(newer, 'close this project'))).button).toBe('older-than-last-decision');
    const other = world();
    expect((await other.loop.requestOwnerPause(CK, 'pause', message(other, 'pause this', WROTE, '5151'))).button).toBe('other-conversation');
  });
  it('decides once: two calls at the same moment, and a repeat after he has undone it', async () => {
    const w = world(); const m = message(w, 'pause this');
    const both = await Promise.all([w.loop.requestOwnerPause(CK, 'pause', m), w.loop.requestOwnerPause(CK, 'pause', m)]);
    expect(both.map((r) => r.decided?.already).sort()).toEqual([false, true]);
    expect([written(w).length, w.told.length, w.sent.length]).toEqual([1, 1, 0]);
    expect((await w.loop.requestOwnerPause(CK, 'resume', message(w, 'resume', '2026-11-04T18:00:00.000Z'))).decided?.already).toBe(false);
    expect(state(w).pausedBy).toBeNull();
    expect((await w.loop.requestOwnerPause(CK, 'pause', m)).decided?.already).toBe(true);
    expect(state(w).pausedBy).toBeNull();
    expect([written(w).length, w.told.length, w.sent.length]).toEqual([2, 2, 0]);
    // An older word of his never wins over a newer decision: that one gets the button.
    expect((await w.loop.requestOwnerPause(CK, 'pause', message(w, 'pause it', '2026-11-02T18:00:00.000Z'))).button).toBe('older-than-last-decision');
    expect((await w.loop.requestOwnerPause(CK, 'pause', message(w, 'pause it', '2026-11-05T18:00:00.000Z'))).decided?.already).toBe(false);
  });
  it('a refused write changes nothing and says so; a line that could not be sent is reported as not told', async () => {
    const w = world(); w.refuse = true;
    expect(await w.loop.requestOwnerPause(CK, 'pause', message(w, 'pause this'))).toEqual({ ok: false, status: 503, reason: 'write-failed' });
    expect(w.told).toHaveLength(0); w.refuse = false;
    w.tellFails = true;
    expect((await w.loop.requestOwnerPause(CK, 'pause', message(w, 'pause this'))).decided).toMatchObject({ told: false, already: false });
    w.asksOn = false;
    for (const action of ['pause', 'close']) expect((await w.loop.requestOwnerPause(CK, action, message(w, action))).reason).toBe('asks-off');
    expect((await w.loop.requestOwnerPause(CK, 'resume', message(w, 'resume', '2026-11-04T18:00:00.000Z'))).decided).toBeTruthy();
  });
});

describe('the time of a closing', () => {
  it('is on record for a word and for a tap; a pause is no closing, and a reopening ends it', async () => {
    const w = world();
    await w.loop.requestOwnerPause(CK, 'pause', message(w, 'pause this'));
    expect(state(w).pausedBy).not.toBeNull();
    expect(w.loop.closedProjectTimes().size).toBe(0);
    await w.loop.requestOwnerPause(CK, 'close', message(w, 'close this', '2026-11-04T18:00:00.000Z'));
    expect([...w.loop.closedProjectTimes()]).toEqual([[CK, Date.parse('2026-11-04T18:00:00.000Z')]]);
    await w.loop.requestOwnerPause(CK, 'reopen', message(w, 'reopen', '2026-11-11T18:00:00.000Z'));
    expect(w.loop.closedProjectTimes().size).toBe(0);
    w.emit('lifecycle:tap', buildLifecycleEvent(CK, 'closed', state(w).bindingHlc!, 'owner-tap', '2026-11-12T18:00:00.000Z'));
    w.now += 3_000; // past the 2 s read memo
    expect([...w.loop.closedProjectTimes()]).toEqual([[CK, Date.parse('2026-11-12T18:00:00.000Z')]]);
  });
});

describe('his comment on a document line', () => {
  it('closes the project at once: gone from every list, never recorded as done, and one word opens it again', async () => {
    const w = world();
    const r = await w.loop.requestOwnerPause(CK, 'close', comment(w, `${NAME}: merge with another project (the seeds go to Garden Care, which has room for them), or close`, 'agreed'), { note: 'The rest went to Garden Care' });
    expect(r.decided).toMatchObject({ told: true });
    expect(w.told[0]).toBe(`${CK} 🌿 Garden Planner 2.0 is closed, as you agreed in your comment on 3 November. The rest went to Garden Care. Nothing is deleted, and this conversation stays. Write “reopen” here to undo it.`);
    expect(written(w)[0]).toMatchObject({ event: 'owner-word-close', by: 'owner-comment', note: 'The rest went to Garden Care' });
    expect(state(w).closed).toBe(true);
    expect([boundProjects(w.entries), w.loop.projectsSummary(), w.loop.projectsOverview()]).toEqual([[], [], []]);
    expect([...w.loop.closedProjects().keys()]).toEqual([CK]);
    expect(w.entries.filter((e) => e.data.recordType === 'check-event')).toHaveLength(0);
    expect((await w.loop.requestOwnerPause(CK, 'reopen', message(w, 'reopen', '2026-11-11T18:00:00.000Z'))).decided?.line).toContain('is open again');
    expect([state(w).closed, w.loop.closedProjects().size, boundProjects(w.entries).length]).toEqual([false, 0, 1]);
    expect(await w.loop.requestOwnerPause(CK, 'reopen', message(w, 'reopen', '2026-11-12T18:00:00.000Z'))).toEqual({ ok: false, status: 422, reason: 'not-closed' });
  });
  it('needs a line that names the project and the act, and a plain yes; quiet sends no line but returns it', async () => {
    const plain: Array<[string, string]> = [[`${NAME}: close`, 'agreed'], ['Garden Planner 2.0: close: every bed is planted and the notes are filed.', 'Yes.']];
    for (const [marked, text] of plain) {
      const w = world();
      const r = await w.loop.requestOwnerPause(CK, 'close', comment(w, marked, text), { quiet: true });
      expect([r.decided?.told, w.told.length, r.decided?.line.includes('is closed')], marked).toEqual([false, 0, true]);
    }
    const unclear: Array<[string, string]> = [
      ['The list looks good', 'agreed'], ['Other project: close', 'agreed'], [`${NAME}: closely watched`, 'agreed'], [`${NAME}: close?`, 'agreed'], [`${NAME}: close`, 'agreed?'],
      [`${NAME}: close`, 'not agreed'], [`${NAME}: close, or pause`, 'agreed'], [`${NAME}: close only if Ben agrees`, 'yes'], [`${NAME}: pause`, 'agreed'],
    ];
    for (const [marked, text] of unclear) {
      const w = world();
      const r = await w.loop.requestOwnerPause(CK, 'close', comment(w, marked, text));
      expect([r.button, w.sent.length, written(w).length], `${marked} / ${text}`).toEqual(['words-not-clear', 1, 0]);
    }
    const later = world();
    expect((await later.loop.requestOwnerPause(CK, 'close', comment(later, `${NAME}: close`, 'agreed', ['keep going for now']))).button).toBe('later-words');
  });
  it('when it is not clear, the button shows the line he marked, and his tap closes and reopens', async () => {
    const w = world();
    await w.loop.requestOwnerPause(CK, 'close', comment(w, `${NAME}: close?`, 'agreed'));
    expect(w.sent[0].text).toContain('“agreed” to the line “🌿 Garden Planner 2.0: close?”');
    expect(w.sent[0].id).toMatch(/^cos:c:/);
    expect(state(w).closed).toBe(false);
    expect((await tap(w)).r).toBe('closed');
    expect([state(w).closed, Object.keys(w.asks).length]).toEqual([true, 0]);
    await w.loop.requestOwnerPause(CK, 'reopen', message(w, 'can you open it up?', '2026-12-21T18:00:00.000Z'));
    expect(w.sent[1].id).toMatch(/^cos:o:/);
    w.now += 1000;
    expect((await tap(w)).r).toBe('reopened');
    expect(state(w).closed).toBe(false);
  });
});

describe('the record on other machines', () => {
  const base = { recordType: 'binding-lifecycle', conversationKey: CK, at: WROTE };
  it('a copy that kept only the base fields still decides; nobody but the owner\'s word may write it', async () => {
    const w = world(); const bindingHlc = state(w).bindingHlc!;
    const hlc = { physical: 50, logical: 0, node: 'm_b' };
    const put = (event: string, physical: number) => {
      const v = chiefOfStaffRecordStoreSchema.validate({ ...base, bindingHlc, event, by: 'owner-message' }, ctx());
      w.entries.push({ data: { ...v, recordKey: `lc:${physical}`, hlc: { ...hlc, physical }, op: 'put', origin: 'm_b' }, origin: 'm_b' });
    };
    put('owner-word-pause', 50); expect(state(w).pausedBy).toMatchObject({ who: 'owner', at: WROTE });
    put('owner-word-close', 51); expect(state(w).closed).toBe(true);
    put('owner-word-reopen', 52); expect(state(w).closed).toBe(false);
    put('owner-word-resume', 53); expect(state(w).pausedBy).toBeNull();
    const full = { ...base, bindingHlc, event: 'owner-word-close', by: 'owner-comment', who: 'Owner', quote: 'agreed', messageRef: 'm', askId: 'a'.repeat(16) };
    expect(chiefOfStaffRecordStoreSchema.validate(full, ctx())).toMatchObject({ event: 'owner-word-close', askId: 'a'.repeat(16) });
    for (const bad of [{ by: 'chief-of-staff' }, { by: 'owner-tap' }, { quote: '' }, { note: 'x'.repeat(201) }]) expect(chiefOfStaffRecordStoreSchema.validate({ ...full, ...bad }, ctx()), JSON.stringify(bad)).toBeNull();
  });
});

describe('the comment as the server reads it', () => {
  type Check = (deps: { comments: (doc: string) => unknown[] | null }, marker: string) => { ok: boolean; reason?: string; ownerText?: string; comment?: { later: string[] } };
  const row = { key: 'owner:c1', author: 'owner', quote: 'Garden: close', body: 'agreed', onVersionLabel: 4, at: WROTE, replies: [] as unknown[] };
  const check = (rows: unknown[] | null, marker = `[source: document ${DOC}/owner:c1 version 4]`) => (source as unknown as { checkOwnerCommentSource: Check }).checkOwnerCommentSource({ comments: () => rows }, marker);
  it('takes only the owner\'s own comment on the version he saw, and hands on what he wrote on that line since', () => {
    const later = '2026-11-04T18:00:00.000Z'; const earlier = '2026-11-02T18:00:00.000Z';
    const r = check([{ ...row, replies: [{ author: 'agent.x', body: 'pause', at: later }, { author: 'owner', body: 'go on', at: later }, { author: 'owner', body: 'no time', at: null }] },
      { ...row, key: 'owner:c2', body: 'wait', at: later }, { ...row, key: 'owner:c3', body: 'before', at: earlier }, { ...row, key: 'owner:c4', quote: 'Other: close', body: 'elsewhere', at: later }]);
    expect(r).toMatchObject({ ok: true, ownerText: 'agreed', comment: { later: ['go on', 'no time', 'wait'] } });
    const refused: Array<[unknown[] | null, string, string?]> = [
      [null, 'not-found'], [[], 'not-found'], [[{ ...row, author: 'p_ben' }], 'not-owner'], [[{ ...row, author: 'agent.x' }], 'not-owner'], [[{ ...row, onVersionLabel: 5 }], 'version-mismatch'],
      [[{ ...row, body: ' ' }], 'message-unreadable'], [[{ ...row, quote: null }], 'message-unreadable'], [[{ ...row, at: null }], 'message-unreadable'], [[row], 'marker-malformed', `[source: document ${DOC}/owner:c1]`],
    ];
    for (const [rows, reason, marker] of refused) expect(check(rows, marker), reason).toEqual({ ok: false, reason });
  });
});

describe('an order the server hears by itself (§3.2b)', () => {
  const read = (text: string, here = 'telegram:5151') => (word as unknown as { readOwnerOrder: (t: string, h: string, all: typeof NAMES) => { kind: string; key?: string; named?: boolean } }).readOwnerOrder(text, here, NAMES);
  /** The owner writes `text` in a conversation; the logged row is found under the same number. */
  const write = async (w: World, text: string, conversation = '5151') => {
    const messageId = /\/(\d+) /.exec(message(w, text, WROTE, conversation))![1];
    const result = await w.loop.ownerOrder({ conversationKey: `telegram:${conversation}`, text, messageId });
    // The lines to the owner are sent beside the answer: let the second one follow the first.
    for (let i = 0; i < 10; i++) await Promise.resolve();
    return result;
  };

  it('reads a plain pause of one project, whoever\'s conversation it stands in', () => {
    for (const text of ['Please pause the Garden Planner project', 'pause work on Garden Planner 2.0', 'pause the work in Garden Planner 2.0', 'pause 🌿 Garden Planner 2.0', 'stop the Garden Planner 2.0 work', 'Stop work on the Garden Planner project until the seeds are here']) {
      expect(read(text), text).toEqual({ kind: 'pause', key: CK, named: true });
    }
    for (const text of ['pause work here', 'please pause work here', 'lets pause here', 'Please pause this project', 'Please pause the work']) {
      expect(read(text), text).toEqual({ kind: 'pause', key: 'telegram:5151', named: false });
    }
  });
  it('takes no real stop, no question and no bare word for an order', () => {
    const none = ['Stop.', 'Kill it. Now.', 'pause', 'pause this', 'stop the test', 'Stop the deploy', 'STOP the deploy', 'Stop everything right now', 'Everyone stop working', 'emergency, stop the run',
      'Stop!! you are deleting the wrong folder', 'I need you to stop now, something is broken', 'please pause the music job tonight', 'do not pause this project', 'why is this project paused?', 'The Garden Planner looks nice'];
    for (const text of none) expect(read(text), text).toEqual({ kind: 'none' });
  });
  it('a name that fits several conversations is unclear; another project in no plain order is only mentioned', () => {
    expect(read('pause the Paper Boats project')).toEqual({ kind: 'unclear' });
    expect(read('pause Kite Club here and Garden Planner 2.0').kind).not.toBe('pause');
    for (const text of ['STOP, you are deleting the Garden Planner 2.0 folder!', 'should we pause Garden Planner 2.0?', 'pause the music project']) expect(read(text), text).toEqual({ kind: 'mention' });
    expect(read('STOP, you are deleting the Garden Planner 2.0 folder!', CK)).toEqual({ kind: 'none' });
    // One common word names a conversation only with "project" beside it.
    expect(read('pause the test project')).toEqual({ kind: 'pause', key: 'telegram:7171', named: true });
  });

  it('words that only happen to stand in some name are no name, not even in that conversation', () => {
    const names = [...NAMES, { key: 'telegram:9191', name: 'Please do not delete' }, { key: 'telegram:9292', name: 'Sent to the wrong topic' }];
    const by = (word as unknown as { readOwnerOrder: (t: string, h: string, all: typeof NAMES) => { kind: string } }).readOwnerOrder;
    for (const here of ['telegram:5151', 'telegram:9191', 'telegram:9292']) {
      for (const text of ['do not stop', 'STOP. Wrong topic', 'Garden Planner, stop']) expect(by(text, here, names), `${here} ${text}`).toEqual({ kind: 'none' });
    }
  });
  it('a pause with nothing but a part of another conversation\'s name is a mention: a judged stop then ends nothing here', () => {
    const names = [...NAMES, { key: 'telegram:9191', name: 'Please do not delete' }, { key: 'telegram:9393', name: 'Paper Lantern Workshop' }];
    const by = (word as unknown as { readOwnerOrder: (t: string, h: string, all: typeof NAMES) => { kind: string } }).readOwnerOrder;
    expect(by('pause paper lantern', 'telegram:5151', names)).toEqual({ kind: 'mention' });
    for (const [text, here] of [['pause paper lantern', 'telegram:9393'], ['pause, do not delete anything', 'telegram:5151'], ['stop paper lantern', 'telegram:5151']]) expect(by(text, here, names), text).toEqual({ kind: 'none' });
  });
  it('a long message among hundreds of names does not hold up the server', () => {
    const names = Array.from({ length: 600 }, (_, i) => ({ key: `telegram:${i}`, name: `Planner number ${i} for the garden of house ${i + 1}` }));
    const by = (word as unknown as { readOwnerOrder: (t: string, h: string, all: typeof NAMES) => { kind: string } }).readOwnerOrder;
    const long = Array.from({ length: 800 }, (_, i) => ['the', 'planner', 'for', 'garden', 'number', `${i}`][i % 6]).join(' ');
    // Before the search was bounded this took several seconds; the limit leaves a busy machine plenty of room.
    for (const text of [`${long} stop`, `stop the project ${long}`, long]) {
      expect(workedMs(() => { by(text, 'telegram:1', names); })).toBeLessThan(1_500);
    }
  });

  it('pauses the named project from another conversation, ends its work, and tells both places', async () => {
    const w = world();
    expect(await write(w, 'Please pause the Garden Planner 2.0 project')).toEqual({ kind: 'paused', here: false });
    expect([!!state(w).pausedBy, w.ended, w.sent.length]).toEqual([true, [CK], 0]);
    expect(w.told).toEqual([
      'telegram:5151 🌿 Garden Planner 2.0 is paused, as you wrote on 3 November: “Please pause the Garden Planner 2.0 project”. Write “resume” in that project\'s conversation to undo it.',
      // Others may read there, so the message from another conversation is not quoted.
      `${CK} 🌿 Garden Planner 2.0 is paused, as you wrote on 3 November in another conversation. Write “resume” here to undo it.`,
    ]);
  });
  it('without a name the project of this conversation is paused, and the caller ends its session', async () => {
    const w = world();
    expect(await write(w, 'please pause work here', '4242')).toEqual({ kind: 'paused', here: true });
    expect([!!state(w).pausedBy, w.ended, w.told.length]).toEqual([true, [], 1]);
  });
  it('enters nothing where the target is not one tracked project', async () => {
    const cases: Array<[string, string, string]> = [
      ['Please pause the work', '5151', 'none'], ['pause work here', '5151', 'none'], ['pause the Paper Boats project', '5151', 'unclear'], ['pause Kite Club', '4242', 'unclear'],
      // Named in its own conversation, which is no tracked project: the judge of stops keeps its word.
      ['Stop work on Kite Club', '5151', 'none'],
      // A part of a name that fits a tracked and an untracked conversation.
      ['pause the Garden project', '5151', 'unclear'], ['STOP, you are deleting the Garden Planner 2.0 folder!', '5151', 'mention'],
    ];
    for (const [text, conversation, kind] of cases) {
      const w = world();
      expect((await write(w, text, conversation)).kind, text).toBe(kind);
      expect([written(w).length, w.ended.length, w.told.length, w.sent.length], text).toEqual([0, 0, 0, 0]);
    }
  });
  it('a sentence that is not the owner\'s own logged message enters nothing', async () => {
    const w = world();
    const at = (messageId: string, text: string) => w.loop.ownerOrder({ conversationKey: 'telegram:5151', text, messageId });
    expect((await at('77', 'pause Garden Planner 2.0')).kind).toBe('unclear');
    expect((await at('0', 'pause Garden Planner 2.0')).kind).toBe('unclear');
    expect((await at('77', 'pause work here')).kind).toBe('none');
    w.asksOn = false;
    expect(await write(w, 'pause Garden Planner 2.0')).toEqual({ kind: 'none' });
    expect([written(w).length, w.ended.length]).toEqual([0, 0]);
  });
  it('a later word in either conversation holds it back', async () => {
    // Also behind a "thanks" in the other one.
    for (const [key, other] of [['telegram:5151', CK], [CK, 'telegram:5151']]) {
      const w = world(); w.laterIn[key] = ['hmm, let me think']; w.laterIn[other] = ['thanks'];
      expect((await write(w, 'pause Garden Planner 2.0')).kind, key).toBe('unclear');
      expect(written(w), key).toHaveLength(0);
    }
  });
  it('a pause older than the owner\'s last decision enters nothing and asks nobody', async () => {
    const w = world(); const old = /\/(\d+) /.exec(message(w, 'pause Garden Planner 2.0', '2026-11-02T18:00:00.000Z', '5151'))![1];
    await w.loop.requestOwnerPause(CK, 'pause', message(w, 'pause this', '2026-11-03T18:00:00.000Z'));
    await w.loop.requestOwnerPause(CK, 'resume', message(w, 'resume this', '2026-11-03T18:05:00.000Z'));
    const before = [written(w).length, w.sent.length];
    expect((await w.loop.ownerOrder({ conversationKey: 'telegram:5151', text: 'pause Garden Planner 2.0', messageId: old })).kind).toBe('unclear');
    expect([[written(w).length, w.sent.length], !!state(w).pausedBy]).toEqual([before, false]);
  });
  it('the same message again neither enters, ends nor tells twice', async () => {
    const w = world(); const text = 'pause Garden Planner 2.0';
    const messageId = /\/(\d+) /.exec(message(w, text, WROTE, '5151'))![1];
    for (let i = 0; i < 2; i++) expect(await w.loop.ownerOrder({ conversationKey: 'telegram:5151', text, messageId })).toEqual({ kind: 'paused', here: false });
    expect([written(w).length, w.ended.length, w.told.length]).toEqual([1, 1, 2]);
  });
  it('says so when the project\'s session runs on another machine or could not be ended', async () => {
    for (const [work, line] of [['elsewhere', 'Its session runs on another machine and goes on until it ends.'], ['failed', 'Its session could not be ended and goes on until it ends.']]) {
      const w = world(); w.work = work;
      expect(await write(w, 'pause Garden Planner 2.0')).toEqual({ kind: 'paused', here: false });
      expect(w.told[0]).toContain(line);
    }
  });
  it('a session cannot use "pause work here" or a close for another project', async () => {
    for (const [action, text] of [['pause', 'pause work here'], ['pause', 'pause Kite Club'], ['close', 'close Garden Planner 2.0'], ['resume', 'resume Garden Planner 2.0']]) {
      const w = world();
      if (action === 'resume') await w.loop.requestOwnerPause(CK, 'pause', message(w, 'pause this', '2026-11-02T18:00:00.000Z'));
      const before = written(w).length;
      expect((await w.loop.requestOwnerPause(CK, action, message(w, text, WROTE, '5151'))).button, text).toBe('other-conversation');
      expect(written(w), text).toHaveLength(before);
    }
  });
  it('one message pauses one project: named from its own conversation, another project gets no pause from the same words', async () => {
    const w = world(); const kites = 'telegram:5151';
    w.names = [{ key: CK, name: 'Garden Planner' }, { key: kites, name: 'Garden Planner Tests' }];
    w.emit(`binding:${kites}`, buildBindingPut({ conversationKey: kites, goal: 'Test the planner', checkCadenceHours: 24, doneDefinition: [{ id: 'pr', kind: 'deterministic', text: 'PR merged' }], linked: { repos: ['o/r'], branches: ['b'] }, confirmedBy: 'owner', confirmedAt: '2026-11-01T00:00:00.000Z' } as never));
    const marker = message(w, 'pause Garden Planner', WROTE, '5151');
    const other = await w.loop.requestOwnerPause(kites, 'pause', marker);
    expect([other.button, other.decided]).toEqual(['another-project-named', undefined]);
    expect((await w.loop.requestOwnerPause(CK, 'pause', marker)).decided).toBeTruthy();
    const paused = foldBindingState(w.entries);
    expect([!!paused.get(CK)?.pausedBy, !!paused.get(kites)?.pausedBy]).toEqual([true, false]);
  });
  it('an error in here never holds up a stop: it is judged as before', async () => {
    const w = world(); w.names = [{ key: 'telegram:5151', name: null as never }];
    expect(await write(w, 'pause Garden Planner 2.0')).toEqual({ kind: 'none' });
    expect(written(w)).toHaveLength(0);
  });
  it('a write that had begun and ends late is finished: the work ends and the owner reads it', async () => {
    vi.useFakeTimers();
    try {
      const w = world(); let release = (): void => {};
      w.durable = () => new Promise<void>((r) => { release = r; });
      const asked = write(w, 'pause Garden Planner 2.0');
      await vi.advanceTimersByTimeAsync(2_000);
      expect((await asked).kind).toBe('unclear');
      expect([w.ended.length, w.told.length]).toEqual([0, 0]);
      release(); await vi.advanceTimersByTimeAsync(1);
      expect([!!state(w).pausedBy, w.ended, w.told.length]).toEqual([true, [CK], 2]);
    } finally { vi.useRealTimers(); }
  });
  it('enters nothing any more once the stop has waited two seconds', async () => {
    vi.useFakeTimers();
    try {
      const w = world(); let release = (): void => {};
      w.loop.bindPauseSourceCheck(async (m) => { await new Promise<void>((r) => { release = r; }); return w.sources.get(m); }, async () => []);
      const asked = write(w, 'pause Garden Planner 2.0');
      await vi.advanceTimersByTimeAsync(2_000);
      expect((await asked).kind).toBe('unclear');
      release(); await vi.advanceTimersByTimeAsync(1);
      expect([written(w).length, w.ended.length]).toEqual([0, 0]);
    } finally { vi.useRealTimers(); }
  });
});
