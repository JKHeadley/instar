/**
 * User Intent Alignment: identity, intake, promise capture and the ledger fold
 * (docs/specs/user-intent-alignment.md §3, §4, §11). Real store and key store on a temp dir; only the model is faked.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { IntentStore } from '../../src/intentAlignment/IntentStore.js';
import { SourceKeyStore } from '../../src/intentAlignment/SealedQuotes.js';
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

describe('a machine goes away with questions only it had taken in', () => {
  it('the next leading machine finds the unanswered one: not while the other may be alive, not an answered one, nor one that a living machine works on; a standby line answers nobody', async () => {
    const { TakeoverQuestions, TAKEOVER_SETTLE_MS } = await import('../../src/intentAlignment/takeoverQuestions.js');
    const copied: Array<{ origin: string; store: string; key: string; data: Record<string, unknown>; hlcPhysical: number }> = [];
    let seq = 0;
    const gone = new IntentStore({ stateDir: path.join(dir, 'gone'), machineId: 'm1', now: () => now, emit: (s, key, build) => {
      copied.push({ origin: 'm1', store: s, key, data: build(undefined as never, 'm1') as unknown as Record<string, unknown>, hlcPhysical: ++seq }); return { outcome: 'emitted' };
    } });
    const intakeThere = new IntentIntake({ store: gone, keys, identify: deps, scrub: (t) => t, now: () => now, timeZone: () => 'UTC', isConfined: () => false,
      ask: async () => JSON.stringify({ asks: [{ kind: 'conversation', quotes: [] }] }), defer: (fn) => fn(), enabled: () => true });
    intakeThere.accept(tg(1, 'Thanks, is the boat ready?', { topicId: 7 }));
    await intakeThere.queue.drain();
    intakeThere.accept(tg(2, 'Yes, it is.', { topicId: 7, fromUser: false }));
    intakeThere.accept(tg(3, 'And the garden?', { topicId: 8 }));
    intakeThere.accept(tg(4, '🔭 still working on it', { topicId: 8, fromUser: false }));

    const here = new IntentStore({ stateDir: path.join(dir, 'here'), machineId: 'm2', now: () => now, loadReplicas: (s) => copied.filter((r) => r.store === s) });
    const noted: string[] = [];
    let leads = false, m1 = { machineId: 'm1', online: true, lastHeardAt: now };
    let owner: { ownerMachineId: string; status: 'active'; timestamp: number } | null = null;
    const questions = new TakeoverQuestions({ store: here, holdsLease: () => leads, machines: () => [m1, { machineId: 'm2', online: true, lastHeardAt: now }], ownerOf: () => owner, now: () => now,
      note: (key, qs) => { noted.push(...qs.map((q) => `${key} ${q.nativeId}`)); } });
    now += 60_000; questions.step();
    leads = true; questions.step();
    now += TAKEOVER_SETTLE_MS; questions.step();
    expect(noted).toEqual([]);
    m1 = { ...m1, online: false };
    owner = { ownerMachineId: 'm2', status: 'active', timestamp: m1.lastHeardAt - 5_000 }; questions.step(); // m2 ran it all along
    expect(noted).toEqual([]);
    owner = { ownerMachineId: 'm1', status: 'active', timestamp: m1.lastHeardAt - 5_000 }; questions.step();
    owner = { ownerMachineId: 'm2', status: 'active', timestamp: now }; questions.step(); // moved to m2 when m1 was gone
    expect(noted).toEqual(['telegram:8 3', 'telegram:8 3']);
  });
});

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
