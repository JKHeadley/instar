/**
 * User Intent Alignment: identity, intake, promise capture and the ledger fold
 * (docs/specs/user-intent-alignment.md §3, §4, §11). Real store and key store on a temp dir; only the model is faked.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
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
    expect(calls[0]).toEqual({ tier: 'fast', component: 'intent-intake' });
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
    expect(calls.filter((c) => c.tier === 'frontier')).toHaveLength(1);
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
