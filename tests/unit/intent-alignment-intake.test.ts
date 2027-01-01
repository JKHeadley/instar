/**
 * User Intent Alignment: identity, intake, promise capture and the ledger fold
 * (docs/specs/user-intent-alignment.md §3, §4, §11). Real store and key store on a temp dir; only the model is faked.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ExternalOperationGate } from '../../src/core/ExternalOperationGate.js';
import { IntelligenceRouter } from '../../src/core/IntelligenceRouter.js';
import { startUserIntentAlignment } from '../../src/intentAlignment/runtime.js';
import { IntentStore } from '../../src/intentAlignment/IntentStore.js';
import { SourceKeyStore, newSourceKey, seal } from '../../src/intentAlignment/SealedQuotes.js';
import { IntentIntake } from '../../src/intentAlignment/IntentIntake.js';
import { identifySource, type IdentifyDeps } from '../../src/intentAlignment/identifySource.js';
import { fromTelegram, fromApp, fromSlack } from '../../src/intentAlignment/IntentCatchUp.js';
import type { Tier } from '../../src/intentAlignment/IntentJudges.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const OWNER_TG = 111;
const MEMBER_TG = 222;
const deps: IdentifyDeps = {
  machineId: 'm1',
  ownerPersonKey: () => 'owner-p',
  deviceRecord: (id) => (id === 'dev-owner' ? { status: 'active', role: 'owner' } : id === 'dev-revoked' ? { status: 'active', role: 'owner', revokedAt: '2026-11-01T00:00:00Z' } : null),
  telegramOwnerId: () => OWNER_TG,
  teamPersonForTelegramId: (id) => (id === MEMBER_TG ? 'member-p' : null),
  slackOwnerId: () => 'UOWNER',
  teamPersonForSlackId: () => null,
};

const message = (p: string): string => /<<<MESSAGE\n([\s\S]*?)\n>>>MESSAGE/.exec(p)?.[1] ?? '';
const firstCandidate = (p: string): string | null => /<<<CANDIDATES\n(ir-[0-9a-f]+)/.exec(p)?.[1] ?? null;

let dir: string; let store: IntentStore; let keys: SourceKeyStore; let intake: IntentIntake;
let calls: Array<{ tier: Tier; component: string }>; let judge: (prompt: string, tier: Tier, component: string) => string;
let now: number;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uia-intake-'));
  store = new IntentStore({ stateDir: dir, machineId: 'm1', now: () => now });
  keys = new SourceKeyStore(dir);
  calls = []; now = Date.parse('2026-12-02T18:00:00.000Z');
  judge = (p, _t, component) => {
    const text = message(p);
    if (component.startsWith('intent-intake')) {
      if (/never mind/i.test(text)) return JSON.stringify({ asks: [{ kind: 'withdrawal', id: firstCandidate(p), quotes: [], reason: 'drops it' }] });
      if (/thanks/i.test(text)) return JSON.stringify({ asks: [{ kind: 'conversation', quotes: [] }] });
      return JSON.stringify({ asks: [{ kind: 'new-request', id: null, quotes: [text.split('.')[0]], priorityWords: [], timing: null, dueAt: null, projectTag: null, reason: 'asks' }] });
    }
    if (component === 'intent-capture') {
      const reply = /<<<MESSAGE\n([\s\S]*?)\n>>>MESSAGE/.exec(p)?.[1] ?? /<<<REPLY\n([\s\S]*?)\n>>>REPLY/.exec(p)?.[1] ?? '';
      return JSON.stringify({ items: [{ id: firstCandidate(p), quote: reply.split('.')[0], claim: false, statedTime: null }] });
    }
    return '{}';
  };
  intake = new IntentIntake({
    store, keys, identify: deps, scrub: (t) => t, now: () => now, timeZone: () => 'America/Los_Angeles', isConfined: (ck) => ck === 'telegram:99',
    ask: async (p, tier, component) => { calls.push({ tier, component }); return judge(p, tier, component); },
    defer: (fn) => fn(), enabled: () => true,
  });
});
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/intent-alignment-intake.test.ts' }); });

const tg = (messageId: number, text: string, over: Record<string, unknown> = {}) => fromTelegram({ messageId, topicId: 42, text, fromUser: true, timestamp: new Date(now + messageId * 1000).toISOString(), telegramUserId: OWNER_TG, forwarded: false, ...over } as never)!;

describe('identifySource', () => {
  it('telegram: only the owner id with forwarded === false is the owner; a forwarded or unmarked row is not', () => {
    expect(identifySource(tg(1, 'x').identifyRow, deps).person).toEqual({ personKey: 'owner-p', isOwner: true });
    expect(identifySource(tg(1, 'x', { forwarded: true }).identifyRow, deps)).toMatchObject({ person: null, reason: 'forwarded' });
    expect(identifySource(tg(1, 'x', { forwarded: undefined }).identifyRow, deps)).toMatchObject({ person: null, reason: 'unproven-provenance' });
    expect(identifySource(tg(1, 'x', { telegramUserId: MEMBER_TG }).identifyRow, deps).person).toEqual({ personKey: 'member-p', isOwner: false });
    expect(identifySource(tg(1, 'x', { telegramUserId: 333 }).identifyRow, deps)).toMatchObject({ person: null, reason: 'no-requester' });
    expect(identifySource(tg(1, 'x', { fromUser: false }).identifyRow, deps)).toMatchObject({ reason: 'agent-row' });
    expect(identifySource(tg(1, 'x', { rowOrigin: 'relay' }).identifyRow, deps)).toMatchObject({ reason: 'relay-row' });
  });
  it('app: an active device proves the sender; a revoked or unknown device does not', () => {
    const app = (deviceId: string) => fromApp({ eventId: 'e1', kind: 'message', conversationKey: 'c-1', at: new Date(now).toISOString(), machineId: 'm1', role: 'operator', text: 'hi', origin: { deviceId } })!;
    expect(identifySource(app('dev-owner').identifyRow, deps).person?.isOwner).toBe(true);
    expect(identifySource(app('dev-revoked').identifyRow, deps)).toMatchObject({ reason: 'unproven-provenance' });
    expect(identifySource(app('dev-nope').identifyRow, deps)).toMatchObject({ reason: 'unproven-provenance' });
  });
  it('slack: the configured owner id; a bot row is the agent', () => {
    const sl = (user: string, fromUser = true) => fromSlack({ messageId: '1.000001', channelId: 'C1', text: 'x', fromUser, timestamp: new Date(now).toISOString(), platformUserId: user } as never)!;
    expect(identifySource(sl('UOWNER').identifyRow, deps).person?.isOwner).toBe(true);
    expect(identifySource(sl('UOTHER').identifyRow, deps)).toMatchObject({ reason: 'no-requester' });
    expect(identifySource(sl('UOWNER', false).identifyRow, deps)).toMatchObject({ reason: 'agent-row' });
  });
});

describe('the words before a message', () => {
  type Row = { who: 'person' | 'agent'; text: string | null };
  /** `rows` newest first; a null text is a row whose words are gone. Every key is counted, none is a file. */
  const look = (rows: Row[]) => {
    const key = newSourceKey(); const opened = vi.spyOn(keys, 'get').mockReturnValue(key);
    const all = rows.map((r, i) => ({ who: r.who, conversationKey: 'telegram:42', at: new Date(now - (i + 1) * 60_000).toISOString(), sourceKey: `row-${i}`, sealedText: r.text === null ? null : seal(key, r.text) }));
    const fold = { receipts: all.filter((r) => r.who === 'person'), replies: all.filter((r) => r.who === 'agent') };
    const got = (intake as unknown as { contextFor(k: string, at: string, f: unknown): { lines: Array<{ who: string; text: string }>; omitted: number } }).contextFor('telegram:42', new Date(now).toISOString(), fold);
    const count = opened.mock.calls.length; opened.mockRestore();
    return { ...got, opened: count };
  };
  const many = (n: number, text: (i: number) => string): Row[] => Array.from({ length: n }, (_, i) => ({ who: i % 2 ? 'person' : 'agent', text: text(i) }));

  it('opens a few rows of a long conversation, not all of them, and still counts the rest as left out', () => {
    const short = look(many(3000, (i) => `Row ${i}`));
    expect(short.lines).toHaveLength(12); expect(short.lines.at(-1)).toEqual({ who: 'agent', text: 'Row 0' }); expect(short.lines[0]).toEqual({ who: 'person', text: 'Row 11' });
    expect(short.omitted).toBe(2988); expect(short.opened).toBe(12);
    const long = look(many(3000, () => 'The roses need water. '.repeat(40)));
    expect(long.lines).toHaveLength(4); expect(long.omitted).toBe(2996); expect(long.opened).toBe(100);
  });
  it('keeps our last message behind long ones of the person, also when that means looking further', () => {
    const got = look([...Array.from({ length: 150 }, (): Row => ({ who: 'person', text: 'Please look at the hedge. '.repeat(30) })), { who: 'agent', text: 'May I cut the hedge?' }, ...many(50, () => 'Later. '.repeat(700))]);
    expect(got.lines[0]).toEqual({ who: 'agent', text: 'May I cut the hedge?' }); expect(got.omitted).toBe(201 - got.lines.length);
  });
  it('a short conversation reads as before, and words that are gone count as left out', () => {
    const got = look([{ who: 'agent', text: 'Done.' }, { who: 'person', text: null }, { who: 'person', text: 'Paint the gate.' }]);
    expect(got).toEqual({ lines: [{ who: 'person', text: 'Paint the gate.' }, { who: 'agent', text: 'Done.' }], omitted: 1, opened: 3 });
  });
});

describe('intake', () => {
  it('keeps a lasting permission separate and still requires a person for spending and credential changes', async () => {
    const questions = [
      { service: 'supplies', description: 'Buy a new printing plate' },
      { service: 'access', description: 'Replace the print room access key' },
    ];
    const decisions = async () => {
      const gate = new ExternalOperationGate({ stateDir: dir, services: {
        supplies: { permissions: ['write'], requireApproval: ['write'] },
        access: { permissions: ['write'], requireApproval: ['write'] },
      } });
      return Promise.all(questions.map(q => gate.evaluate({ ...q, mutability: 'write', reversibility: 'irreversible' })));
    };
    const expected = questions.map(() => ({ action: 'block', needsPerson: true }));
    expect(await decisions()).toMatchObject(expected);
    intake.receipt(tg(1, 'Set up the print room'));
    await intake.queue.drain();
    const original = [...store.fold(false).requests.values()][0];
    let prompt = '';
    judge = (p) => {
      prompt = p;
      return JSON.stringify({ asks: [{ kind: 'standing-rule', id: firstCandidate(p), quotes: [message(p)] }] });
    };
    intake.receipt(tg(2, 'You may handle all future print room requests'));
    await intake.queue.drain();
    const requests = new IntentStore({ stateDir: dir, machineId: 'm1', now: () => now }).fold(false).requests;
    expect(firstCandidate(prompt)).toBe(original.id);
    expect(requests.get(original.id)).toEqual(original);
    expect([...requests.values()].filter(r => r.id !== original.id)).toMatchObject([{ standingRule: true, state: 'standing-rule' }]);
    expect(await decisions()).toMatchObject(expected);
    expect(prompt).toContain('a yes to a whole kind of thing from now on');
    expect(prompt).toContain('a yes to one single thing is go-ahead or answer-or-approval');
  });

  it('files the owner\'s request with his sealed words, once per message', async () => {
    intake.receipt(tg(1, 'Rename the Phones page to Devices. Soon please'));
    intake.receipt(tg(1, 'Rename the Phones page to Devices. Soon please')); // a retry of the same row
    await intake.queue.drain();
    const f = store.fold(false);
    expect(f.receipts).toHaveLength(1);
    expect(f.requests.size).toBe(1);
    const r = [...f.requests.values()][0];
    expect(r).toMatchObject({ requester: 'owner-p', role: 'owner', state: 'open', places: ['telegram:42'] });
    expect(intake.summaryOf(r, f)).toBe('Rename the Phones page to Devices');
    // The ledger on disk never holds the words in the clear.
    expect(fs.readFileSync(path.join(dir, 'state', 'intent-alignment', 'ledger.jsonl'), 'utf8')).not.toContain('Phones page');
    expect(calls[0]).toEqual({ tier: 'frontier', component: 'intent-intake' });
  });

  it('an unproven sender gets a receipt for coverage but is never classified', async () => {
    intake.receipt(tg(1, 'Delete everything', { telegramUserId: 333 }));
    await intake.queue.drain();
    const f = store.fold(false);
    expect(f.receipts[0]).toMatchObject({ requester: null, identity: 'unproven', identityReason: 'no-requester' });
    expect(f.requests.size).toBe(0);
    expect(calls).toHaveLength(0);
  });

  it('a member\'s words never touch the owner\'s request', async () => {
    intake.receipt(tg(1, 'Rename the Phones page to Devices'));
    await intake.queue.drain();
    const ownerReq = [...store.fold(false).requests.values()][0];
    // A member saying "never mind" has no candidates of his own, so it cannot withdraw the owner's request.
    intake.receipt(tg(2, 'never mind', { telegramUserId: MEMBER_TG }));
    await intake.queue.drain();
    expect(store.fold(false).requests.get(ownerReq.id)?.state).toBe('open');
  });

  it('a withdrawal acts only after the frontier re-judge confirms it', async () => {
    intake.receipt(tg(1, 'Rename the Phones page to Devices'));
    await intake.queue.drain();
    const id = [...store.fold(false).requests.keys()][0];
    const w = intake.receipt(tg(2, 'never mind'))!;
    await intake.queue.drain();
    expect(store.fold(false).requests.get(id)?.state).toBe('open');
    await intake.classify(w.sourceKey, true);
    expect(store.fold(false).requests.get(id)?.state).toBe('withdrawn');
    expect(calls.at(-1)).toEqual({ tier: 'frontier', component: 'intent-intake-rejudge' });
  });

  it('a judge that keeps failing goes to the frontier re-judge, then records an unknown request (never dropped)', async () => {
    judge = () => 'not json';
    intake.receipt(tg(1, 'Something important'));
    await intake.queue.drain();
    const f = store.fold(false);
    expect(f.receipts[0].status).toBe('unknown');
    expect([...f.requests.values()][0].state).toBe('unknown');
    expect(calls.map(c => c.tier)).toEqual(['frontier', 'frontier', 'frontier', 'frontier']);
    expect(calls.filter(c => c.component === 'intent-intake-rejudge')).toHaveLength(1);
  });

  it('keeps a blank answer pending through a timeout and retries on the same tier', async () => {
    const normal = judge;
    judge = () => '   ';
    intake.receipt(tg(1, 'Arrange the display shelves'));
    await intake.queue.drain();
    expect(store.fold(false).receipts[0]).toMatchObject({ status: 'pending', attempts: 0 });
    judge = () => { throw new Error('timeout'); };
    now += 10 * 60_000;
    intake.enqueueClassify(store.fold(false).receipts[0], 'review');
    await intake.queue.drain();
    expect(store.fold(false).receipts[0]).toMatchObject({ status: 'pending', attempts: 0 });
    judge = normal;
    now += 10 * 60_000;
    intake.enqueueClassify(store.fold(false).receipts[0], 'review');
    await intake.queue.drain();
    expect(store.fold(false).receipts[0].status).toBe('judged');
    expect(calls).toEqual(Array(3).fill({ tier: 'frontier', component: 'intent-intake' }));
  });

  it('retries an unanswered first reading on the timer only after ten minutes', async () => {
    const normal = judge;
    judge = () => { throw new Error('timeout'); };
    intake.receipt(tg(1, 'Prepare the exhibit labels'));
    await intake.queue.drain();
    judge = normal;
    now += 10 * 60_000 - 1;
    expect(intake.wakeWaiting()).toBe(0);
    intake.enqueueClassify(store.fold(false).receipts[0], 'review');
    await intake.queue.drain();
    expect(calls).toHaveLength(1);
    now++;
    expect(intake.wakeWaiting()).toBe(1);
    await intake.queue.drain();
    expect(store.fold(false).receipts[0].status).toBe('judged');
    expect(calls).toHaveLength(2);
    now += 10 * 60_000;
    expect(intake.wakeWaiting()).toBe(0);
  });

  it('a model refusal (budget) defers: the receipt stays pending', async () => {
    intake = new IntentIntake({ store, keys, identify: deps, scrub: (t) => t, now: () => now, timeZone: () => 'UTC', isConfined: () => false, ask: async () => { throw new Error('intent-budget-deferred'); }, defer: (fn) => fn(), enabled: () => true });
    intake.receipt(tg(1, 'Rename the Phones page'));
    await intake.queue.drain();
    expect(store.fold(false).receipts[0]).toMatchObject({ status: 'pending', attempts: 0 });
    expect(intake.stats.deferredBudget).toBe(1);
  });

  it('captures the agent\'s promise against the open request in that chat', async () => {
    intake.receipt(tg(1, 'Rename the Phones page to Devices'));
    await intake.queue.drain();
    const id = [...store.fold(false).requests.keys()][0];
    intake.receipt(tg(2, 'I will rename it in the next build. More soon', { fromUser: false }));
    await intake.queue.drain();
    const r = store.fold(false).requests.get(id)!;
    expect(calls.at(-1)).toEqual({ tier: 'frontier', component: 'intent-capture' });
    expect(r.promises).toHaveLength(1);
    expect(r.promises[0]).toMatchObject({ claim: false, dueAt: null });
  });

  it('an agent reply in a chat with nothing open is not receipted', () => {
    expect(intake.receipt(tg(5, 'Hello there', { fromUser: false }))).toBeNull();
  });

  describe('a message that extends an earlier request', () => {
    const says = (kind: string) => (p: string): string => JSON.stringify({ asks: [{ kind, id: firstCandidate(p), quotes: [message(p)], priorityWords: [], timing: null, dueAt: null, projectTag: null, reason: 'about it' }] });
    const setState = (requestId: string, state: 'open' | 'done' | 'withdrawn'): void => {
      store.put({
        t: 'state', requestId, state, checkedAt: new Date(now).toISOString(), lastOutcomeChangeAt: null, outcomeHash: null, inputHash: 'x',
        evidence: [], expectedAt: null, rank: null, rankReason: null, link: { project: null, card: null, commitment: null }, ownerSession: null,
        fallback: false, challengeHoldHash: null,
      });
      expect(store.fold(false).requests.get(requestId)?.state).toBe(state);
    };
    const first = async (): Promise<string> => {
      intake.receipt(tg(1, 'Rename the Phones page to Devices'));
      await intake.queue.drain();
      const id = [...store.fold(false).requests.keys()][0];
      judge = says('more-of');
      return id;
    };

    it.each(['done', 'withdrawn'] as const)('is a request of its own when that one is %s', async (state) => {
      const id = await first();
      setState(id, state);
      const second = intake.receipt(tg(2, 'And show the battery there'))!;
      await intake.queue.drain();
      const check = (): void => {
        const fold = store.fold(false);
        const all = [...fold.requests.values()];
        expect(all.map((r) => [r.id === id, r.state])).toEqual([[true, state], [false, 'open']]);
        expect(all.map((r) => r.sources.map((s) => s.kind))).toEqual([['new-request'], ['new-request']]);
        // It names the closed one, so the connection is not lost.
        expect(fold.receipts.find((r) => r.sourceKey === second.sourceKey)!.asks).toMatchObject([{ requestId: all[1].id, targetId: id }]);
      };
      check();
      // Judged a second time about the same earlier request, it is still one request.
      judge = (p) => says('more-of')(p).replace(/"id":"ir-[0-9a-f]+"/, `"id":"${id}"`);
      await intake.classify(second.sourceKey, true);
      check();
    });

    it.each(['check-in', 'answer-or-approval', 'confirmed-done', 'conversation'])('makes no request out of a message about a closed one that asks for nothing new (%s)', async (kind) => {
      const id = await first();
      setState(id, 'done');
      judge = says(kind);
      intake.receipt(tg(2, 'How did that go'));
      await intake.queue.drain();
      expect([...store.fold(false).requests.values()].map((r) => [r.id, r.state])).toEqual([[id, 'done']]);
    });

    it('stays with that one while it is open, also when the message is judged again after it was closed', async () => {
      const id = await first();
      setState(id, 'open');
      const second = intake.receipt(tg(2, 'And show the battery there'))!;
      await intake.queue.drain();
      setState(id, 'done');
      await intake.classify(second.sourceKey, true);
      const all = [...store.fold(false).requests.values()];
      expect(all.map((r) => r.id)).toEqual([id]);
      expect(all[0].sources.map((s) => s.kind)).toEqual(['new-request', 'more-of']);
    });
  });

  it('a confined conversation marks its request confined', async () => {
    intake.receipt(fromTelegram({ messageId: 1, topicId: 99, text: 'Private ask here', fromUser: true, timestamp: new Date(now).toISOString(), telegramUserId: OWNER_TG, forwarded: false } as never)!);
    await intake.queue.drain();
    expect([...store.fold(false).requests.values()][0].confined).toBe(true);
  });

  it('a tombstoned source is never receipted again', () => {
    const rc = intake.receipt(tg(1, 'Rename the Phones page'))!;
    store.put({ t: 'tombstone', sourceKey: rc.sourceKey, at: new Date(now).toISOString() });
    keys.revoke(rc.sourceKey);
    const again = new IntentStore({ stateDir: dir, machineId: 'm1' });
    const i2 = new IntentIntake({ store: again, keys, identify: deps, scrub: (t) => t, timeZone: () => 'UTC', isConfined: () => false, ask: async () => '{}', defer: (fn) => fn(), enabled: () => true });
    expect(i2.receipt(tg(1, 'Rename the Phones page'))).toBeNull();
  });

  it('switched off, accept() writes nothing', () => {
    const off = new IntentIntake({ store, keys, identify: deps, scrub: (t) => t, timeZone: () => 'UTC', isConfined: () => false, ask: async () => '{}', defer: (fn) => fn(), enabled: () => false });
    off.accept(tg(1, 'Rename the Phones page'));
    expect(store.fold(false).receipts).toHaveLength(0);
  });

  describe('a message that came with an attachment', () => {
    const answer = (p: string): string | null => /<<<ANSWER\n([\s\S]*?)\n>>>ANSWER/.exec(p)?.[1] ?? null;
    /** Like the model: clear only when an answer says what the picture shows, and then it quotes the answer. */
    const seeing = (kind = 'new-request') => (p: string, t: Tier, c: string): string => {
      if (!c.startsWith('intent-intake')) return '{"items":[]}';
      const a = answer(p); const own = message(p).replace(/\[[^\]]*\]/g, '').trim();
      const shown = a && /the kettle leaks/.test(a);
      if (a !== null && !shown) return JSON.stringify({ attachment: 'unclear', asks: [{ kind: 'conversation', quotes: [] }] });
      return JSON.stringify({ ...(a ? { attachment: 'clear' } : {}), asks: [{ kind, id: kind === 'more-of' ? firstCandidate(p) : null, quotes: own ? [own] : [], ...(a ? { understood: ['the kettle leaks'] } : {}), priorityWords: [], timing: null, dueAt: null, projectTag: null, reason: 'asks' }] });
    };
    const ours = (id: number, text: string) => intake.receipt(tg(id, text, { fromUser: false, telegramUserId: undefined }));
    const minutes = (n: number): void => { now += n * 60_000; };
    const of = (id: number) => store.fold(false).receipts.find((r) => r.nativeId === String(id))!;
    const requests = () => { const f = store.fold(false); return [...f.requests.values()].map((r) => intake.summaryOf(r, f)); };
    beforeEach(() => { judge = seeing(); });

    it('waits for the answer that shows what it was about, and a mere receipt is not one', async () => {
      intake.receipt(tg(1, '[photo] Please repair it'));
      await intake.queue.drain();
      expect(calls).toHaveLength(0);
      expect(of(1)).toMatchObject({ status: 'pending', attachment: 'waiting', asks: [] });
      ours(2, 'Got it, looking at your picture.');
      await intake.queue.drain();
      expect(of(1)).toMatchObject({ status: 'pending', attachment: 'waiting', answersRead: 1 });
      const before = calls.length;
      intake.wakeWaiting(); await intake.queue.drain();
      expect(calls).toHaveLength(before); // the same answer is not read twice
      ours(3, 'I see it: the kettle leaks.');
      await intake.queue.drain();
      expect(of(1)).toMatchObject({ status: 'judged', attachment: 'read' });
      expect(requests()).toEqual(['Please repair it / (with an attachment, about which the agent wrote: "the kettle leaks")']);
    });

    it('is a marked request of its own, without a model, when nobody answers in time, also after a restart', async () => {
      intake.receipt(tg(1, '[photo] Please repair it'));
      intake.receipt(tg(60, '[photo]'));
      await intake.queue.drain();
      minutes(32);
      const again = new IntentStore({ stateDir: dir, machineId: 'm1', now: () => now });
      const i2 = new IntentIntake({ store: again, keys, identify: deps, scrub: (t) => t, now: () => now, timeZone: () => 'UTC', isConfined: () => false, ask: async () => { throw new Error('no model may be asked'); }, defer: (fn) => fn(), enabled: () => true });
      expect(i2.wakeWaiting()).toBe(2);
      await i2.queue.drain();
      const f = again.fold(false);
      expect(f.receipts.map((r) => [r.status, r.attachment])).toEqual([['judged', 'unread'], ['judged', 'unread']]);
      expect([...f.requests.values()].map((r) => i2.summaryOf(r, f)).sort()).toEqual(['(attachment not read)', 'Please repair it / (attachment not read)']);
      expect(i2.wakeWaiting()).toBe(0);
    });

    it('never quotes our words as the person\'s', async () => {
      judge = (p, _t, c) => (c.startsWith('intent-intake') ? JSON.stringify({ attachment: 'clear', asks: [{ kind: 'new-request', quotes: ['the kettle leaks'], understood: ['the kettle leaks'] }] }) : '{"items":[]}');
      intake.receipt(tg(1, '[photo] Please repair it'));
      await intake.queue.drain();
      ours(2, 'I see it: the kettle leaks.');
      await intake.queue.drain();
      expect(of(1).status).not.toBe('pending');
      expect(requests().join()).not.toContain('the kettle leaks');
    });

    it('marks the main request when the last receipt is an album part', async () => {
      const see = judge;
      let prompt = '';
      judge = (p, t, c) => {
        if (c === 'intent-capture') prompt = p;
        return see(p, t, c);
      };
      intake.receipt(tg(1, '[photo] Please repair it'));
      intake.receipt(tg(2, '[photo]'));
      await intake.queue.drain();
      ours(3, 'I see it: the kettle leaks.');
      await intake.queue.drain();
      expect(of(2).partOf).toBe(of(1).sourceKey);
      expect(prompt).toContain(of(1).asks[0].requestId + ' [open, answered here]');
    });

    it('takes the pictures of an album as one message, in either order', async () => {
      intake.receipt(tg(1, '[photo]'));
      intake.receipt(tg(2, '[photo] Please repair it'));
      intake.receipt(tg(3, '[photo]'));
      expect([1, 2, 3].map((n) => of(n).partOf ?? null)).toEqual([of(2).sourceKey, null, of(2).sourceKey]);
      await intake.queue.drain();
      ours(4, 'I see it: the kettle leaks.');
      await intake.queue.drain();
      expect(requests()).toHaveLength(1);
      expect(calls.filter((c) => c.component.startsWith('intent-intake'))).toHaveLength(1);
    });

    it('judges words again with the picture that follows them within seconds', async () => {
      intake.receipt(tg(1, 'Please repair it'));
      await intake.queue.drain();
      expect(of(1)).toMatchObject({ status: 'judged' });
      intake.receipt(tg(2, '[photo]'));
      // Its verdict stands until a better one comes: another message may be put with its request meanwhile.
      expect(of(1)).toMatchObject({ status: 'judged', attachment: 'unread', answersRead: 0 });
      ours(3, 'I see it: the kettle leaks.');
      await intake.queue.drain();
      expect(of(1).earlier).toHaveLength(1);
      expect(requests()).toEqual(['Please repair it / (with an attachment, about which the agent wrote: "the kettle leaks")']);
    });

    it('a second look that fails is tried again later, one that gives nothing usable is not', async () => {
      intake.receipt(tg(1, 'Please repair it'));
      await intake.queue.drain();
      minutes(40); // the row of the picture comes late
      intake.receipt({ ...tg(2, '[photo]'), at: new Date(Date.parse(of(1).at) + 1000).toISOString() });
      const usual = judge;
      judge = (p, t, c) => { if (c.startsWith('intent-intake')) throw new Error('provider down'); return usual(p, t, c); };
      ours(3, 'I see it: the kettle leaks.');
      await intake.queue.drain();
      expect(of(1).attachment).toBe('unread');
      expect(intake.wakeWaiting()).toBe(0);
      minutes(11);
      judge = (p, t, c) => (c.startsWith('intent-intake') ? 'not json' : usual(p, t, c));
      expect(intake.wakeWaiting()).toBe(1);
      await intake.queue.drain();
      expect(of(1)).toMatchObject({ attachment: 'unread', answersRead: 1 });
      minutes(11);
      expect(intake.wakeWaiting()).toBe(0);
      judge = usual;
      ours(4, 'As I said: the kettle leaks.');
      await intake.queue.drain();
      expect(of(1).attachment).toBe('read');
    });

    it('a promise of ours stands at the older request when the second verdict puts the message with that one', async () => {
      const say = (kind: string) => (p: string, t: Tier, c: string): string => (c === 'intent-capture' ? JSON.stringify({ items: [{ id: firstCandidate(p), quote: 'the kettle leaks', claim: false, statedTime: null }] })
        : JSON.stringify({ attachment: 'clear', asks: [{ kind, id: kind === 'more-of' ? firstCandidate(p) : null, quotes: [], understood: ['the kettle leaks'], priorityWords: [], timing: null, dueAt: null, projectTag: null, reason: 'asks' }] }));
      judge = (p, t, c) => (c === 'intent-capture' ? say('')(p, t, c) : JSON.stringify({ asks: [{ kind: 'new-request', quotes: [message(p)], priorityWords: [], timing: null, dueAt: null, projectTag: null, reason: 'asks' }] }));
      intake.receipt(tg(1, 'Mend the kitchen'));
      await intake.queue.drain();
      const kitchen = [...store.fold(false).requests.keys()][0];
      intake.receipt(tg(100, '[photo]'));
      await intake.queue.drain();
      judge = say('new-request');
      ours(101, 'I see it: the kettle leaks.');
      await intake.queue.drain();
      const own = of(100).asks[0].requestId!;
      const rp = store.fold(false).replies[0];
      store.put({ ...rp, promises: [{ ...rp.promises[0], requestId: own }] });
      store.put({ ...rp, sourceKey: `${rp.sourceKey}-later`, nativeId: '900', at: new Date(Date.parse(rp.at) + 2 * 3_600_000).toISOString(), promises: [{ ...rp.promises[0], requestId: own }] }); // promised two hours later
      judge = say('more-of');
      intake.judgeAgain(of(100).sourceKey);
      await intake.queue.drain();
      expect(store.fold(false).requests.has(own)).toBe(false);
      expect(store.fold(false).replies.map((r) => r.promises)).toMatchObject([[{ requestId: kitchen, movedFrom: own }], [{ requestId: kitchen, movedFrom: own }]]);
    });

    it('judges a message without an attachment at once, with the words it always had', async () => {
      let seen = '';
      const plain_ = judge; judge = (p, t, c) => { seen = p; return plain_(p, t, c); };
      intake.receipt(tg(1, 'Please repair the kettle'));
      await intake.queue.drain();
      expect(calls).toHaveLength(1);
      expect(seen).not.toMatch(/ANSWER|attachment/);
    });

    it('judged again, a message leaves the wrong request, keeps the verdict before, and takes our promise with it', async () => {
      judge = (p) => JSON.stringify({ asks: [{ kind: 'new-request', quotes: [message(p)], priorityWords: [], timing: null, dueAt: null, projectTag: null, reason: 'asks' }] });
      intake.receipt(tg(1, 'Water the fern'));
      await intake.queue.drain();
      const fern = [...store.fold(false).requests.keys()][0];
      // As it stands in a record of before: filed under the fern by the mark alone.
      intake.receipt(tg(100, '[photo] Please repair it'));
      const { attachment: _a, ...old } = of(100); void _a;
      store.put({ ...old, status: 'judged', attempts: 1, asks: [{ kind: 'more-of', targetId: fern }] });
      judge = (p, t, c) => (c === 'intent-capture' ? JSON.stringify({ items: [{ id: firstCandidate(p), quote: 'the kettle leaks', claim: false, statedTime: null }] }) : seeing()(p, t, c));
      ours(101, 'I see it: the kettle leaks.');
      await intake.queue.drain();
      expect(store.fold(false).replies[0].promises).toMatchObject([{ requestId: fern }]);
      const rp = store.fold(false).replies[0];
      store.put({ ...rp, sourceKey: `${rp.sourceKey}-later`, nativeId: '900', at: new Date(Date.parse(rp.at) + 2 * 3_600_000).toISOString(), promises: [{ ...rp.promises[0], requestId: fern }] });
      expect(intake.judgeAgain(of(100).sourceKey)).toBe('queued');
      await intake.queue.drain();
      const id = of(100).asks[0].requestId!;
      expect(id).not.toBe(fern);
      expect(of(100).earlier).toMatchObject([{ asks: [{ kind: 'more-of', targetId: fern }] }]);
      // The fern is still there: what we promised about it hours later stays with it.
      expect(store.fold(false).replies.map((r) => r.promises)).toMatchObject([[{ requestId: id, movedFrom: fern }], [{ requestId: fern }]]);
      expect(store.fold(false).requests.get(fern)!.sources).toHaveLength(1);
    });

    it('a useful answer after the wait lifts the mark, once', async () => {
      intake.receipt(tg(1, '[photo] Please repair it'));
      await intake.queue.drain();
      minutes(32); intake.wakeWaiting(); await intake.queue.drain();
      expect(of(1).attachment).toBe('unread');
      ours(2, 'Good morning, looking now.');
      await intake.queue.drain();
      expect(of(1)).toMatchObject({ attachment: 'unread', answersRead: 1 });
      ours(3, 'I see it: the kettle leaks.');
      await intake.queue.drain();
      expect(of(1).attachment).toBe('read');
      expect(requests()).toEqual(['Please repair it / (with an attachment, about which the agent wrote: "the kettle leaks")']);
      const before = calls.length;
      ours(4, 'Repaired.');
      expect(intake.wakeWaiting()).toBe(0);
      await intake.queue.drain();
      expect(calls.slice(before).some((c) => c.component.startsWith('intent-intake'))).toBe(false);
    });

    it.each(['[photo] Please repair it', '[The user sent a photo, but it could not be downloaded.]\nPlease repair it'])('a picture sent later belongs to the message it was missing from (%s)', async (text) => {
      intake.receipt(tg(1, text));
      await intake.queue.drain();
      ours(2, 'The picture did not load.');
      await intake.queue.drain();
      minutes(32); intake.wakeWaiting(); await intake.queue.drain();
      expect(of(1).attachment).toBe('unread');
      const usual = judge;
      judge = (p, t, c) => (c.startsWith('intent-intake') && message(p).includes('This was it') ? JSON.stringify({ attachment: 'clear', completes: 'Please repair it', asks: [{ kind: 'answer-or-approval', id: null, quotes: [] }] }) : usual(p, t, c));
      intake.receipt(tg(3, '[photo] This was it'));
      await intake.queue.drain();
      ours(4, 'I see it: the kettle leaks.');
      await intake.queue.drain();
      expect(of(3).partOf).toBe(of(1).sourceKey);
      expect(requests()).toEqual(['Please repair it / (with an attachment, about which the agent wrote: "the kettle leaks")']);
    });

    it('a picture whose own request others build on by now keeps it, also when it belongs to an earlier message', async () => {
      const asks = (kind: string, id: string | null, more: object = {}) => JSON.stringify({ asks: [{ kind, id, quotes: [], priorityWords: [], timing: null, dueAt: null, projectTag: null, reason: 'asks' }], ...more });
      intake.receipt(tg(1, '[photo] Please repair it'));
      await intake.queue.drain();
      intake.receipt(tg(100, '[photo] This was it'));
      await intake.queue.drain();
      minutes(150); intake.wakeWaiting(); await intake.queue.drain();
      const own = of(100).asks[0].requestId!;
      expect(of(100).attachment).toBe('unread');
      const { attachment: _a, ...other } = of(1); void _a;
      store.put({ ...other, sourceKey: `${other.sourceKey}-other`, nativeId: '900', at: new Date(Date.parse(of(100).at) + 60_000).toISOString(), asks: [{ kind: 'more-of', targetId: own }] });
      judge = () => asks('answer-or-approval', null, { attachment: 'clear', completes: 'Please repair it' });
      ours(101, 'I see it: the kettle leaks.');
      await intake.queue.drain();
      expect(of(100).partOf).toBeUndefined();
      expect(store.fold(false).requests.get(own)!.sources).toHaveLength(2);
    });

    it('a request that other messages build on is not taken away; a picture beside it joins it', async () => {
      judge = (p) => JSON.stringify({ asks: [{ kind: firstCandidate(p) ? 'more-of' : 'new-request', id: firstCandidate(p), quotes: [message(p)], priorityWords: [], timing: null, dueAt: null, projectTag: null, reason: 'asks' }] });
      intake.receipt(tg(1, 'Water the fern'));
      await intake.queue.drain();
      const fern = [...store.fold(false).requests.keys()][0];
      intake.receipt(tg(2, '[photo]'));
      const { attachment: _a, partOf: _p, ...alone } = of(2); void _a; void _p;
      store.put({ ...alone, status: 'judged', asks: [{ kind: 'more-of', targetId: fern }] });
      const { attachment: _b, ...words } = of(1); void _b;
      store.put({ ...words, status: 'judged', asks: [{ kind: 'new-request', requestId: fern, sealed: store.fold(false).requests.get(fern)!.sources[0] ? of(1).asks[0].sealed : undefined }] });
      intake.receipt(tg(90, 'And the palm'));
      await intake.queue.drain();
      judge = () => JSON.stringify({ attachment: 'clear', asks: [{ kind: 'conversation', quotes: [] }] });
      ours(91, 'I see it: the kettle leaks.');
      expect(intake.judgeAgain(of(2).sourceKey)).toBe('queued');
      await intake.queue.drain();
      expect(of(2)).toMatchObject({ partOf: of(1).sourceKey, earlier: [{ asks: [{ targetId: fern }] }] });
      expect(of(1).asks[0].requestId).toBe(fern);
    });
  });

  /** The person's go-ahead to our message, answered as the model does: it can only name an offer that it was shown. */
  const goAhead = async (ourMessage: string, offers: string[]) => {
    const before = judge;
    judge = (p, t, c) => {
      if (!c.startsWith('intent-intake') || message(p) !== 'Yes') return before(p, t, c);
      const shown = /<<<EARLIER\n([\s\S]*?)\n>>>EARLIER/.exec(p)?.[1] ?? '';
      const seen = offers.some((o) => shown.includes(o));
      return JSON.stringify({ asks: [{ kind: seen ? 'go-ahead' : 'answer-or-approval', id: null, quotes: ['Yes'], proposed: offers }] });
    };
    intake.receipt(tg(1, 'Show the garden page. Soon please'));
    await intake.queue.drain();
    intake.receipt(tg(2, ourMessage, { fromUser: false, telegramUserId: undefined }));
    intake.receipt(tg(3, 'Yes'));
    await intake.queue.drain();
    const f = store.fold(false);
    const asked = [...f.requests.values()].filter((r) => r.sources.some((x) => x.sourceKey.endsWith(':3')));
    return asked.map((r) => intake.summaryOf(r, f));
  };

  it('keeps a yes to work we offered as a request, also when the offer stands at the end of a long message', async () => {
    const offer = 'may I water the tomatoes every evening?';
    expect(await goAhead(`${'The garden page is ready. '.repeat(80)}**One question:** ${offer}`, [offer])).toEqual([`Yes / (the agent had offered: "${offer}")`]);
  });

  it('says so when a yes leaves open which offer it means, and never shows an offer we did not make', async () => {
    const [a, b] = ['paint the fence green', 'move the bench'];
    expect(await goAhead(`I could ${a} or ${b}.`, [a, b, 'sell the shed'])).toEqual([`Yes / (the agent had offered several things, and which one is meant is open: "${a}" or "${b}")`]);
  });
});

describe('matching a reply to its requests', () => {
  async function ask(id: number, words: string, topicId = 42) {
    const row = intake.receipt(tg(id, words, { topicId }))!;
    await intake.queue.drain();
    return store.fold(false).receipts.find((r) => r.sourceKey === row.sourceKey)!.asks[0].requestId!;
  }

  it('marks only the last earlier message here and follows its merged request', async () => {
    const first = await ask(1, 'Sort the clay samples');
    const other = await ask(2, 'Clean the kiln');
    const alias = await ask(3, 'Group the clay by colour');
    const third = store.fold(false).receipts[2];
    store.put({ ...third, asks: [...third.asks, { kind: 'more-of', targetId: other }] });
    await ask(4, 'Label the shelves', 43);
    const later = await ask(6, 'Fire the bowls');
    store.put({ t: 'merge', fromId: alias, intoId: first, at: new Date(now).toISOString(), reason: 'same samples' });
    const prompts: string[] = [];
    judge = (p) => { prompts.push(p); return '{"items":[]}'; };
    for (const id of [5, 0]) {
      intake.receipt(tg(id, 'I can start.', { fromUser: false }));
      await intake.queue.drain();
    }
    expect(prompts[0]).toContain(first + ' [open, answered here]');
    expect(prompts[0]).toContain(other + ' [open, answered here]');
    expect(prompts[0]).not.toContain(later);
    expect(prompts[0].split(', answered here]')).toHaveLength(3);
    expect(prompts).toHaveLength(1); // No request existed for the earlier reply.
    intake.receipt(tg(7, 'I can begin.', { fromUser: false, timestamp: new Date(now + 1000).toISOString() }));
    await intake.queue.drain();
    expect(prompts[1]).toContain(first + ' [open]'); // Equal time is eligible but not an earlier turn.
    expect(prompts[1]).not.toContain(', answered here]');
  });

  it('keeps the two matching instructions together before the empty verdict', async () => {
    await ask(1, 'Pack the glaze jars');
    let prompt = '';
    judge = (p) => { prompt = p; return '{"items":[]}'; };
    intake.receipt(tg(2, 'I can pack them.', { fromUser: false }));
    await intake.queue.drain();
    const lines = prompt.split('\n');
    const end = lines.indexOf('If the reply promises or claims nothing about a candidate, return an empty list.');
    const expected = [
      `Go through the reply sentence by sentence: a long reply can hold several promises and claims, each for another candidate. Give each to the candidate that asks for exactly that work, not to one that only shares its subject.`,
      `Candidates marked "answered here" are what the person's last message before this reply was about, so a short reply like "on it" means those. This is a hint, not a rule.`,
    ];
    expect(lines.slice(end - 2, end)).toEqual(expected);
    for (const line of expected) expect(lines.filter((s) => s === line)).toHaveLength(1);
  });

  it('defers a failed capture and retries only at the frontier tier on the next attempt', async () => {
    await ask(1, 'Weigh the clay');
    const original = judge;
    judge = () => { throw new Error('provider unavailable'); };
    const row = intake.receipt(tg(2, 'I will weigh it.', { fromUser: false }))!;
    await intake.queue.drain();
    expect(store.fold(false).replies[0]).toMatchObject({ status: 'pending', promises: [] });
    expect(calls.map((c) => c.tier)).toEqual(['frontier', 'frontier']);
    judge = original;
    await intake.capture(row.sourceKey);
    expect(calls.map((c) => c.tier)).toEqual(['frontier', 'frontier', 'frontier']);
    expect(store.fold(false).replies[0].promises).toHaveLength(1);
  });

  it('limits only capture to one capable provider and discards a late answer', async () => {
    const options: unknown[] = [];
    let finish!: () => void;
    const rt = startUserIntentAlignment({
      config: { stateDir: dir, port: 0, userIntentAlignment: { enabled: true } },
      machineId: 'm1', identity: deps, sessions: () => [], isConfined: () => false, timers: false, now: () => now,
      intelligence: { defaultFramework: 'codex-cli', subscriptionOn: () => true, evaluate: async (p, opts) => {
        options.push(opts);
        if (!p.includes('<<<REPLY')) return judge(p, 'frontier', 'intent-intake');
        await new Promise<void>((resolve) => { finish = resolve; });
        return judge(p, 'frontier', 'intent-capture');
      } },
    });
    try {
      rt.intake.receipt(tg(1, 'Count the cups'));
      await rt.intake.queue.drain();
      expect(options[0]).toMatchObject({ model: 'capable', timeoutMs: 60_000 });
      expect(options[0]).not.toHaveProperty('singleSubscription');
      rt.intake.receipt(tg(3, 'Sort the saucers'));
      await rt.intake.queue.drain();
      await rt.review.rank(rt.store.fold(false));
      expect(options[2]).toMatchObject({ model: 'capable' });
      expect(options[2]).not.toHaveProperty('timeoutMs');
      expect(options[2]).not.toHaveProperty('singleSubscription');
      options.length = 0;
      vi.useFakeTimers();
      rt.intake.receipt(tg(2, 'I will count them.', { fromUser: false }));
      await vi.advanceTimersByTimeAsync(60_001);
      const idle = rt.intake.queue.idle();
      finish?.();
      await vi.advanceTimersByTimeAsync(1);
      expect(options).toHaveLength(1);
      expect(options[0]).toMatchObject({ model: 'capable', timeoutMs: 60_000, singleSubscription: true, strictModelPin: true, pinnedFramework: 'codex-cli' });
      expect(idle).toBe(true);
      expect(rt.store.fold(false).replies[0]).toMatchObject({ status: 'pending', promises: [] });
    } finally { vi.useRealTimers(); rt.stop(); }
  });

  it('refuses a substitute model and leaves a missing provider pending without a swap', async () => {
    let available = false;
    let attempts = 0;
    const rt = startUserIntentAlignment({
      config: { stateDir: dir, port: 0, userIntentAlignment: { enabled: true } },
      machineId: 'm1', identity: deps, sessions: () => [], isConfined: () => false, timers: false, now: () => now,
      intelligence: { defaultFramework: 'codex-cli', subscriptionOn: () => available, evaluate: async (p, opts) => {
        if (!p.includes('<<<REPLY')) return judge(p, 'frontier', 'intent-intake');
        attempts++;
        opts?.onModel?.({ model: 'stand-in', fastPaused: true });
        return judge(p, 'frontier', 'intent-capture');
      } },
    });
    try {
      rt.intake.receipt(tg(1, 'Wrap the saucer'));
      await rt.intake.queue.drain();
      const rp = rt.intake.receipt(tg(2, 'I will wrap it.', { fromUser: false }))!;
      await rt.intake.queue.drain();
      expect(attempts).toBe(0);
      available = true;
      await rt.intake.capture(rp.sourceKey);
      expect(attempts).toBe(1);
      expect(rt.store.fold(false).replies[0]).toMatchObject({ status: 'pending', promises: [] });
    } finally { rt.stop(); }
  });

  async function legacy() {
    const wrong = await ask(1, 'Paint the jug');
    const right = await ask(2, 'Paint the tray');
    intake.receipt(tg(3, 'I will paint the tray.', { fromUser: false }));
    await intake.queue.drain();
    const row = store.fold(false).replies[0];
    const link = { originMachineId: 'm1', id: 'clay' };
    const old = { ...row, promises: [{ ...row.promises[0], requestId: wrong, commitment: link }] };
    Reflect.deleteProperty(old, 'firstPromises');
    store.put(old);
    calls.length = 0;
    return { old, wrong, right, link };
  }

  async function step(allowed = true) {
    const wake: (budget: () => boolean) => number = intake.wakeWaiting.bind(intake);
    wake(() => allowed);
    await intake.queue.drain();
  }

  async function mixedReply(extra: string[] = []) {
    const closed = await ask(1, 'Glaze the blue cups');
    const open = await ask(2, 'Glaze the green cups');
    const unrelated = await ask(3, 'Glaze the red cups');
    const blue = { id: closed, quote: 'I will glaze the blue cups', claim: false };
    const green = { id: open, quote: 'I will glaze the green cups', claim: false };
    judge = () => JSON.stringify({ items: [blue, green] });
    intake.receipt(tg(4, [blue.quote, green.quote, ...extra].join('. '), { fromUser: false }));
    await intake.queue.drain();
    const old = { ...store.fold(false).replies[0] };
    Reflect.deleteProperty(old, 'firstPromises');
    store.put(old);
    for (const rc of store.fold(false).receipts) {
      const targetId = rc.asks[0].requestId;
      if (targetId === closed || targetId === unrelated) {
        store.put({ ...rc, rejudged: true, asks: [...rc.asks, { kind: 'withdrawal', targetId }] });
      }
    }
    return { old, closed, open, unrelated, blue, green };
  }

  it('shows only the tied closed request and preserves its verdict without renewing the open tie', async () => {
    const { old, closed, unrelated, blue } = await mixedReply();
    let prompt = '';
    judge = (p) => { prompt = p; return JSON.stringify({ items: [blue] }); };
    await step();
    expect(prompt).toContain(closed + ' [withdrawn]');
    expect(prompt).not.toContain(unrelated);
    expect(store.fold(false).replies[0]).toMatchObject({ firstPromises: old.promises, promises: [old.promises[0]] });
  });

  it('allows the open request to receive a quote already tied to the closed one', async () => {
    const { old, open, blue } = await mixedReply();
    judge = () => JSON.stringify({ items: [{ ...blue, id: open, claim: true }] });
    await step();
    expect(store.fold(false).replies[0]).toMatchObject({
      firstPromises: old.promises, promises: [old.promises[0], { requestId: open, claim: true }],
    });
  });

  it('renews the open verdict when the same answer includes a closed request', async () => {
    const { old, open, blue, green } = await mixedReply();
    judge = () => JSON.stringify({ items: [{ ...blue, claim: true }, { ...green, claim: true }] });
    await step();
    expect(store.fold(false).replies[0]).toMatchObject({
      firstPromises: old.promises, promises: [old.promises[0], { requestId: open, claim: true }],
    });
  });

  it('discards closed answers before counting the twenty stored promises', async () => {
    const extra = Array.from({ length: 19 }, (_, n) => 'I will finish blue cup ' + (n + 1));
    const { old, open, blue, green } = await mixedReply(extra);
    judge = () => JSON.stringify({ items: [...extra.map((quote) => ({ ...blue, quote })), { ...green, claim: true }] });
    await step();
    expect(store.fold(false).replies[0]).toMatchObject({
      firstPromises: old.promises, promises: [old.promises[0], { requestId: open, claim: true }],
    });
  });

  it('discards a second reading when another write replaces the reply during the call', async () => {
    const { old, right } = await legacy();
    const replacement = { ...old, promises: [{ ...old.promises[0], requestId: right }] };
    judge = () => {
      store.put(replacement);
      return '{"items":[]}';
    };
    await step();
    expect(store.fold(false).replies[0]).toEqual(replacement);
  });

  it('moves an old tie only within budget and remembers the first verdict across restart', async () => {
    const { old, wrong, right } = await legacy();
    judge = () => JSON.stringify({ items: [{ id: right, quote: 'I will paint the tray', claim: false }] });
    await step(false);
    expect(calls).toHaveLength(0);
    await step();
    expect(store.fold(false).requests.get(wrong)!.promises).toEqual([]);
    expect(store.fold(false).replies[0]).toMatchObject({ firstPromises: old.promises, promises: [{ requestId: right, commitment: null }] });
    store = new IntentStore({ stateDir: dir, machineId: 'm1', now: () => now });
    intake = new IntentIntake({ store, keys: new SourceKeyStore(dir), identify: deps, scrub: (s) => s, enabled: () => true,
      timeZone: () => 'UTC', isConfined: () => false, ask: async (_p, tier, component) => { calls.push({ tier, component }); return '{}'; } });
    await step();
    expect(store.fold(false).replies[0]).toMatchObject({ firstPromises: old.promises });
    expect(calls).toEqual([{ tier: 'frontier', component: 'intent-capture' }]);
  });

  it('keeps the commitment when the same quote still belongs to the same request', async () => {
    const { old, wrong, link } = await legacy();
    judge = () => JSON.stringify({ items: [{ id: wrong, quote: 'I will paint the tray', claim: false }] });
    await step();
    expect(store.fold(false).replies[0]).toMatchObject({ firstPromises: old.promises, promises: [{ requestId: wrong, commitment: link }] });
  });

  it('leaves the first verdict active on failure or unreadable output', async () => {
    const { old } = await legacy();
    judge = () => { throw new Error('busy'); };
    await step();
    expect(calls).toHaveLength(1);
    expect(store.fold(false).replies[0]).toEqual(old);
    judge = () => 'broken';
    now += 30 * 60_000;
    await step();
    expect(calls).toHaveLength(2);
    expect(store.fold(false).replies[0].promises).toEqual(old.promises);
  });

  it('skips closed requests and fresh captures but retires an unsupported open tie', async () => {
    const { old, wrong, right } = await legacy();
    const rc = store.fold(false).receipts[0];
    store.put({ ...rc, rejudged: true, asks: [...rc.asks, { kind: 'withdrawal', targetId: wrong }] });
    expect(store.fold(false).requests.get(wrong)!.state).toBe('withdrawn');
    judge = () => '{"items":[]}';
    await step();
    expect(calls).toHaveLength(0);
    const open = { ...old.promises[0], requestId: right };
    store.put({ ...old, promises: [...old.promises, open] });
    await step();
    expect(store.fold(false).replies[0]).toMatchObject({ promises: old.promises, firstPromises: [...old.promises, open] });
    expect(store.fold(false).requests.get(right)!.promises).toEqual([]);
    judge = () => JSON.stringify({ items: [{ id: right, quote: 'I will sand it', claim: false }] });
    intake.receipt(tg(4, 'I will sand it.', { fromUser: false }));
    await intake.queue.drain();
    now += 30 * 60_000;
    await step();
    expect(calls).toHaveLength(2);
  });

  it('pins capture to the routed subscription and defers when it signs out', async () => {
    let signedIn = true;
    const engines: string[] = [];
    const router = new IntelligenceRouter({
      defaultFramework: 'claude-code',
      defaultProvider: { frameworkId: 'claude-code', singleSubscription: true, evaluate: async () => {
        engines.push('claude-code');
        return '{"items":[]}';
      } },
      resolveConfig: () => ({ default: 'codex-cli' }),
      buildProvider: (framework) => framework === 'codex-cli' ? {
        frameworkId: framework,
        get singleSubscription() { return signedIn; },
        evaluate: async (p) => {
          engines.push(framework);
          return p.includes('<<<REPLY') ? judge(p, 'frontier', 'intent-capture') : judge(p, 'frontier', 'intent-intake');
        },
      } : null,
    });
    const rt = startUserIntentAlignment({
      config: { stateDir: dir, port: 0, userIntentAlignment: { enabled: true } },
      machineId: 'm1', identity: deps, sessions: () => [], isConfined: () => false, timers: false, now: () => now,
      intelligence: router,
    });
    try {
      rt.intake.receipt(tg(1, 'Box the jars'));
      await rt.intake.queue.drain();
      engines.length = 0;
      rt.intake.receipt(tg(2, 'I will box the jars.', { fromUser: false }));
      await rt.intake.queue.drain();
      expect(engines).toEqual(['codex-cli']);
      expect(rt.store.fold(false).replies[0].promises).toHaveLength(1);
      signedIn = false;
      rt.intake.receipt(tg(3, 'I will wrap each jar.', { fromUser: false }));
      await rt.intake.queue.drain();
      expect(engines).toEqual(['codex-cli']);
      expect(rt.store.fold(false).replies[1]).toMatchObject({ status: 'pending', promises: [] });
    } finally { rt.stop(); }
  });

  it('excludes later requests on both readings and preserves a tie outside the pool', async () => {
    const { old, right } = await legacy();
    const later = await ask(6, 'Paint the tray again');
    const excluded = { ...old.promises[0], requestId: later };
    store.put({ ...old, promises: [...old.promises, excluded] });
    const prompts: string[] = [];
    judge = (p) => { prompts.push(p); return '{"items":[]}'; };
    intake.receipt(tg(5, 'I can paint it.', { fromUser: false }));
    await intake.queue.drain();
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).not.toContain(later);
    await step();
    expect(prompts).toHaveLength(2);
    for (const prompt of prompts) {
      expect(prompt).toContain(right);
      expect(prompt).not.toContain(later);
    }
    expect(store.fold(false).replies[0].promises).toEqual([excluded]);
  });

  it('spaces old attempts by thirty minutes even after failure and advances to the next reply', async () => {
    const { old } = await legacy();
    intake.receipt(tg(4, 'I will paint the jug.', { fromUser: false }));
    await intake.queue.drain();
    const second = { ...store.fold(false).replies[1] };
    Reflect.deleteProperty(second, 'firstPromises');
    store.put(second);
    const prompts: string[] = [];
    judge = (p) => { prompts.push(p); throw new Error('offline'); };
    await step();
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain('I will paint the tray.');
    await step();
    expect(prompts).toHaveLength(1);
    now += 30 * 60_000 - 1;
    await step();
    expect(prompts).toHaveLength(1);
    now++;
    await step();
    expect(prompts).toHaveLength(2);
    expect(prompts[1]).toContain('I will paint the jug.');
    expect(store.fold(false).replies[0]).toEqual(old);
  });
});
