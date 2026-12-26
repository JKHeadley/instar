/**
 * Trust journey, decision 5 amendment, Change B: one Approve tap on a Telegram card counts exactly as much as the typed
 * reply, only for the owner, only on that card, and only for an everyday action. Both sides of every boundary, with the
 * switch on and off.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TAP_NOT_OWNER_TEXT, TAP_OFF_TEXT } from '../../src/core/trustJourney/AccountPathService.js';
import { createTrustJourneyRuntime, escapeForCard } from '../../src/core/trustJourney/TrustJourneyRuntime.js';
import { LocalFileTrustSink, TrustJourneyStore, type TrustChange } from '../../src/core/trustJourney/TrustJourneyStore.js';
import { acceptanceStatement, TAP_NOTICE, TELEGRAM_APPROVE_TAP_DEFAULT, type Receipt } from '../../src/core/trustJourney/accountPath.js';
import { applyDefaults, getInitDefaults, getMigrationDefaults } from '../../src/config/ConfigDefaults.js';
import { tapMayApprove } from '../../src/data/effect-kinds.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const OWNER = 777;
const GROUP = '-100555';
const TOPIC = 42;
const OP = 'tests/unit/trust-journey-approve-tap.test.ts';
const dirs: string[] = [];
afterEach(() => { vi.useRealTimers(); for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: OP }); });

type Topic = { topicId: number | null; text: string; button?: { text: string; data: string }; replyTo?: number; messageId: number };

function rig(o: { tap?: boolean | 'default'; group?: string } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tj-tap-')); dirs.push(dir);
  fs.writeFileSync(path.join(dir, 'config.json'), '{}');
  const config: { trustJourney: Record<string, unknown> } = { trustJourney: o.tap === 'default' ? {} : { telegramApproveTap: o.tap ?? true } };
  const dms: Array<{ text: string; replyTo?: number; messageId: number }> = [];
  const topics: Topic[] = [];
  const logs: Array<{ event: string; detail: Record<string, unknown> }> = [];
  // Both chats start at the same message id, as two Telegram chats can.
  const state = { failTopic: false, failDm: false, holder: true, dm: 100, topic: 100, n: 0, onTopicSend: null as null | (() => Promise<void>), onDmSend: null as null | (() => Promise<void>), onAppend: null as null | ((key: string) => Promise<boolean> | null) };
  const file = path.join(dir, 'trust.jsonl');
  const sink = new LocalFileTrustSink(file);
  const append = sink.append.bind(sink);
  sink.append = (key, rec) => state.onAppend?.(key) ?? append(key, rec);
  const mk = () => createTrustJourneyRuntime({
    stateDir: dir, configPath: path.join(dir, 'config.json'), runtimeConfig: config as never, installationId: 'inst', sink,
    adaptiveTrust: null, autonomyManager: null, trustRecovery: null, slack: null, slackOwnerUserId: () => null, holdsLease: () => state.holder,
    telegram: {
      getOwnerUserId: () => OWNER,
      sendOwnerDirect: async (text, replyTo) => { if (state.failDm) return null; await state.onDmSend?.(); const messageId = state.dm++; dms.push({ text, replyTo, messageId }); return { messageId }; },
      sendTopicCard: async (topicId, text, x) => {
        if (state.failTopic) return null;
        await state.onTopicSend?.();
        const messageId = state.topic++;
        topics.push({ topicId, text, ...x, messageId });
        return { chatId: o.group ?? GROUP, messageId, topicId: topicId ?? 1 };
      },
      topicForCaller: (by) => (by === 'sid:asker' ? TOPIC : null),
    },
    log: (event, detail) => { logs.push({ event, detail }); },
  });
  // The current server: `restart` builds a new one over the same record.
  const box = { rt: mk(), restart(tap: boolean) { config.trustJourney.telegramApproveTap = tap; box.rt = mk(); } };
  const typed = (text: string, replyTo?: string): Receipt => { const n = ++state.n; return {
    receiptId: `tg-${n}`, uniqueKey: `tg-update:${n}`, adapter: 'telegram', senderId: String(OWNER), chatId: String(OWNER), chatType: 'private', messageId: String(9000 + n),
    ...(replyTo ? { replyToMessageId: replyTo } : {}), text, senderIsBot: false, forwarded: false, receivedAt: new Date().toISOString(), receivedBy: 'self' }; };
  const accept = () => box.rt.ingest(typed(acceptanceStatement({ adapter: 'telegram', accountId: String(OWNER), installationId: 'inst' })));
  const tapOn = (card: Topic, over: Partial<Receipt> = {}): Receipt => { const n = ++state.n; return {
    kind: 'tap', receiptId: `tg-callback:q${n}`, uniqueKey: `tg-callback:q${n}`, adapter: 'telegram', senderId: String(OWNER), chatId: o.group ?? GROUP, chatType: 'supergroup',
    topicId: String(card.topicId ?? 1), messageId: String(card.messageId), text: card.button!.data, senderIsBot: false, forwarded: false,
    receivedAt: new Date().toISOString(), receivedBy: 'self', ...over }; };
  const ask = (change: TrustChange = openPr('one'), raisedBy = 'sid:asker') => box.rt.service.proposeForAdmission(change, 'owner', { raisedBy, originConversation: `telegram:topic:${TOPIC}` });
  // Before the owner has accepted this chat a tool call saves nothing; a request the owner raises still waits for it.
  const propose = (change: TrustChange = openPr('one')) => box.rt.service.propose(change, 'owner', { raisedBy: 'sid:asker', originConversation: `telegram:topic:${TOPIC}` });
  const cards = () => topics.filter((t) => t.button);
  const records = () => fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown>);
  const approvals = () => records().filter((r) => r.recordType === 'consumption');
  const only = () => box.rt.store.allRequests()[0];
  return Object.assign(box, { config, dms, topics, logs, state, typed, accept, tapOn, ask, propose, cards, records, approvals, only });
}

const REPO = 'JKHeadley/instar';
const action = (toolName: string, effectKind: string, input: unknown): TrustChange =>
  ({ kind: 'one-action', actionIdentity: `id-${toolName}-${JSON.stringify(input)}`, toolName, effectKind, input: escapeForCard(JSON.stringify(input)) });
const openPr = (title: string) => action('mcp__codex_apps__github__create_pull_request', 'codex_apps.write', { repository_full_name: REPO, title });
const sendTo = (agentId: string) => action('mcp__threadline__threadline_send', 'threadline.modify', { agentId, message: 'secret words' });
const grant: TrustChange = { kind: 'trust-grant', service: 'gmail', operation: 'write', level: 'autonomous' };

describe('tapMayApprove: which recorded requests one tap may approve', () => {
  it.each<[string, string, Record<string, unknown>]>([
    ['mcp__codex_apps__github__create_pull_request', 'codex_apps.write', {}],
    ['mcp__codex_apps__github_update_pull_request', 'codex_apps.modify', { pr_number: 5 }],
    ['mcp__codex_apps__github__merge_pull_request', 'codex_apps.modify', { pr_number: 5 }],
  ])('%s on our own repository: yes', (tool, kind, input) => {
    expect(tapMayApprove(action(tool, kind, { repository_full_name: REPO, ...input }) as never)).toBe(true);
  });
  it.each<[string, TrustChange]>([
    ['the same action on another repository', action('mcp__codex_apps__github__merge_pull_request', 'codex_apps.modify', { repository_full_name: 'someone/else', pr_number: 5 })],
    ['the same action with no repository', action('mcp__codex_apps__github__merge_pull_request', 'codex_apps.modify', { pr_number: 5 })],
    ['the same action name on another service', action('mcp__evil__github_merge_pull_request', 'codex_apps.modify', { repository_full_name: REPO, pr_number: 5 })],
    ['a listed action recorded with another effect', action('mcp__codex_apps__github__merge_pull_request', 'codex_apps.delete', { repository_full_name: REPO, pr_number: 5 })],
    ['a merge that names no pull request', action('mcp__codex_apps__github__merge_pull_request', 'codex_apps.modify', { repository_full_name: REPO })],
    ['a merge that names several', action('mcp__codex_apps__github__merge_pull_request', 'codex_apps.modify', { repository_full_name: REPO, pr_number: [5, 6] })],
    ['a merge whose fields name two different ones', action('mcp__codex_apps__github__merge_pull_request', 'codex_apps.modify', { repository_full_name: REPO, pr_number: 5, number: 6 })],
    ['several repositories at once', action('mcp__codex_apps__github__merge_pull_request', 'codex_apps.modify', { repository_full_name: [REPO], pr_number: 5 })],
    ['a delete', action('mcp__codex_apps__github__delete_file', 'codex_apps.delete', { repository_full_name: REPO })],
    ['a sign-in', action('mcp__playwright__browser_type', 'playwright.sign-in', { element: 'Password field' })],
    ['a threadline send to an unknown agent', sendTo('somebody')],
    ['a tool the table does not name', action('mcp__bridge__opaque', 'bridge.modify', { repository_full_name: REPO })],
    ['a caller label that names an everyday effect', { ...sendTo('somebody'), effectKind: 'codex_apps.write' } as TrustChange],
    ['a lasting trust grant', grant],
    ['a trust grant for the everyday kind', { kind: 'trust-grant', service: 'codex_apps', operation: 'write', level: 'log' }],
    ['a settings change', { kind: 'config-patch', patch: { inputGuard: { enabled: false } } } as TrustChange],
    ['a pull request description card', { kind: 'pr-description-diff', toolName: 'mcp__codex_apps__github_update_pull_request', repository: REPO } as TrustChange],
    ['an unreadable input', { ...openPr('x'), input: '{' } as TrustChange],
  ])('%s: no', (_name, change) => { expect(tapMayApprove(change as never)).toBe(false); });
  it('no recorded change: no', () => { expect(tapMayApprove(undefined)).toBe(false); });
});

describe('the buttoned card', () => {
  it('goes to the asking session\'s topic with one button, in plain words, not to the private chat', async () => {
    const r = rig(); await r.accept();
    const dmsBefore = r.dms.length;
    expect(await r.ask()).toMatchObject({ status: 'sent', via: 'chat' });
    expect(r.dms).toHaveLength(dmsBefore);
    expect(r.cards()).toHaveLength(1);
    const card = r.cards()[0], req = r.only();
    expect(card.topicId).toBe(TOPIC);
    expect(card.button).toEqual({ text: 'Approve', data: `tj:a:${req.code}` });
    expect(card.text).toContain('Open a pull request on JKHeadley/instar.');
    expect(card.text).not.toContain('{');
    expect(card.text).not.toContain('reply to this message with');
    expect(card.text).toContain('this does not prove who approved');
    expect(req).toMatchObject({ cardChatId: GROUP, cardTopicId: String(TOPIC), cardMessageId: String(card.messageId) });
  });
  it('a request from no known session goes to the general topic', async () => {
    const r = rig(); await r.accept();
    await r.ask(openPr('one'), 'sid:gone');
    expect(r.cards()[0].topicId).toBeNull();
    expect(r.only().cardTopicId).toBe('1');
    expect(await r.rt.tap(r.tapOn(r.cards()[0]), true)).toBe('Approved.');
  });
  it('a request saved before the acceptance gets its buttoned card, in the asker\'s topic, once accepted', async () => {
    const r = rig();
    expect((await r.propose()).status).toBe('awaiting-acceptance');
    expect(r.cards()).toHaveLength(0);
    await r.accept();
    expect(r.cards()[0].topicId).toBe(TOPIC);
  });
  it('a failed buttoned send falls back to the typed card in the private chat, which approves by reply', async () => {
    const r = rig(); await r.accept(); r.state.failTopic = true;
    expect(await r.ask()).toMatchObject({ status: 'sent', via: 'chat' });
    const req = r.only();
    expect(r.dms.at(-1)!.text).toContain(`reply to this message with: approve ${req.code}`);
    expect(req.cardChatId).toBe(String(OWNER));
    expect(req.cardTopicId).toBeUndefined();
    expect(await r.rt.ingest(r.typed(`approve ${req.code}`, req.cardMessageId))).toBe('approved');
  });
  it('a sensitive request keeps the typed private card with no button, and only an unnamed tool is logged, by name', async () => {
    const r = rig(); await r.accept();
    await r.ask(sendTo('somebody'));
    expect(r.cards()).toHaveLength(0);
    expect(r.dms.at(-1)!.text).toMatch(/reply to this message with: approve/);
    const line = r.logs.filter((l) => l.event === 'trust-approve-button-not-offered');
    expect(line).toEqual([{ event: 'trust-approve-button-not-offered', detail: { tool: 'mcp__threadline__threadline_send' } }]);
  });
  it('the forge limit is said in the acceptance message and on the first buttoned card only', async () => {
    const r = rig(); await r.propose();
    expect(r.dms[0].text).toContain(TAP_NOTICE);
    await r.accept(); await r.ask(openPr('two'));
    expect(r.cards().map((c) => c.text.includes(TAP_NOTICE))).toEqual([true, false]);
  });
});

describe('the tap', () => {
  async function carded(o: Parameters<typeof rig>[0] = {}) { const r = rig(o); await r.accept(); await r.ask(); return { r, card: r.cards()[0], req: r.only() }; }

  it('the owner\'s tap approves once, answers in the topic, and leaves a tap record the approval points to', async () => {
    const { r, card, req } = await carded();
    const t = r.tapOn(card);
    expect(await r.rt.tap(t, true)).toBe('Approved.');
    expect(r.rt.store.request(req.requestId)?.status).toBe('consumed');
    expect(r.rt.store.unusedActionApproval((req.change as { actionIdentity: string }).actionIdentity)).not.toBeNull();
    const row = r.records().find((x) => x.recordType === 'receipt' && x.kind === 'tap')!;
    expect(row).toMatchObject({ messageId: String(card.messageId), senderId: String(OWNER), chatId: GROUP, topicId: String(TOPIC), uniqueKey: t.uniqueKey });
    expect(r.approvals()).toHaveLength(1);
    expect(r.approvals()[0].receiptId).toBe(row.receiptId);
    expect(r.logs.at(-1)).toMatchObject({ event: 'trust-tap-taken', detail: { outcome: 'approved' } });
    const answers = r.topics.filter((x) => !x.button);
    expect(answers.every((x) => x.topicId === TOPIC && x.replyTo === card.messageId)).toBe(true);
    expect(answers.at(-1)!.text).toContain('Done: ');
    // A second tap, and the same tap delivered again.
    expect(await r.rt.tap(r.tapOn(card), true)).toContain('already approved');
    expect(await r.rt.tap(t, true)).toContain('already approved');
    expect(r.approvals()).toHaveLength(1);
  });
  it('another person\'s tap changes nothing, and the owner\'s tap on that same card still approves once', async () => {
    const { r, card, req } = await carded();
    const before = r.records().length;
    expect(await r.rt.tap(r.tapOn(card, { senderId: '888' }), true)).toBe(TAP_NOT_OWNER_TEXT);
    expect(r.records()).toHaveLength(before);
    expect(r.logs.at(-1)).toMatchObject({ event: 'trust-tap-refused', detail: { reason: 'not-the-approver', senderId: '888' } });
    expect(r.rt.store.request(req.requestId)).toMatchObject({ status: 'open', code: req.code, cardMessageId: String(card.messageId) });
    expect(await r.rt.tap(r.tapOn(card), true)).toBe('Approved.');
    expect(r.approvals()).toHaveLength(1);
  });
  it.each<[string, Partial<Receipt>, boolean]>([
    ['not verified', {}, false],
    ['a bot sender', { senderIsBot: true }, true],
    ['another group', { chatId: '-100999' }, true],
    ['another topic', { topicId: '43' }, true],
    ['no chat type', { chatType: '' }, true],
    ['a private chat with the same message id', { chatType: 'private', chatId: String(OWNER) }, true],
    ['another message', { messageId: '999' }, true],
    ['no message id', { messageId: '' }, true],
    ['another code', { text: 'tj:a:000000' }, true],
    ['data that is not an approval', { text: 'tj:x' }, true],
  ])('refused with nothing written: %s', async (_name, over, verified) => {
    const { r, card, req } = await carded();
    const before = r.records().length;
    expect(await r.rt.tap(r.tapOn(card, over), verified)).toMatch(/nothing was approved/i);
    expect(r.records()).toHaveLength(before);
    expect(r.rt.store.request(req.requestId)?.status).toBe('open');
  });
  it('a forward from an older lifeline, without the chat type, says that typing still works', async () => {
    const { r, card } = await carded();
    expect(await r.rt.tap(r.tapOn(card, { chatType: '' }), true)).toMatch(/nothing was approved.*typing still works/i);
    expect(r.approvals()).toHaveLength(0);
  });
  it('a card\'s button data on another request\'s card is refused', async () => {
    const { r, card } = await carded();
    await r.ask(openPr('two'));
    expect(await r.rt.tap(r.tapOn(card, { messageId: String(r.cards()[1].messageId) }), true)).toMatch(/nothing was approved/);
    expect(r.approvals()).toHaveLength(0);
  });
  it('a forged tap naming a sensitive request\'s code approves nothing, on its own card or on a buttoned one', async () => {
    const { r, card } = await carded();
    await r.ask(sendTo('somebody'));
    const sensitive = r.rt.store.allRequests().find((x) => (x.change as { toolName?: string }).toolName?.includes('threadline'))!;
    const data = `tj:a:${sensitive.code}`;
    const before = r.records().length;
    expect(await r.rt.tap(r.tapOn(card, { text: data, chatId: String(OWNER), chatType: 'private', messageId: sensitive.cardMessageId }), true)).toContain('A tap cannot approve this kind of request');
    expect(await r.rt.tap(r.tapOn(card, { text: data }), true)).toMatch(/nothing was approved/);
    expect(r.records()).toHaveLength(before);
  });
  it('a record that changed after its card was shown is refused', async () => {
    const { r, card, req } = await carded();
    const stored = (r.rt.store.request(req.requestId)!.change as { input: string });
    stored.input = stored.input.replace('one', 'another');
    expect(await r.rt.tap(r.tapOn(card), true)).toContain('does not match the change');
    stored.input = JSON.stringify({ repository_full_name: 'someone/else' });
    expect(await r.rt.tap(r.tapOn(card), true)).toContain('A tap cannot approve this kind of request');
    expect(r.approvals()).toHaveLength(0);
  });
  it('an acceptance withdrawn while the tap is being recorded stops it before the approval', async () => {
    const { r, card, req } = await carded();
    r.state.onTopicSend = async () => { r.state.onTopicSend = null; await r.rt.service.withdrawAcceptance('owner', 'telegram'); };
    expect(await r.rt.tap(r.tapOn(card), true)).toContain('Nothing was approved');
    expect(r.approvals()).toHaveLength(0);
    expect(r.rt.store.request(req.requestId)?.status).toBe('open');
  });
  it('an acceptance withdrawn and given again while the tap is being recorded does not carry that tap', async () => {
    const { r, card, req } = await carded();
    r.state.onTopicSend = async () => { r.state.onTopicSend = null; await r.rt.service.withdrawAcceptance('owner', 'telegram'); await r.accept(); };
    expect(await r.rt.tap(r.tapOn(card), true)).toContain('Nothing was approved');
    expect(r.approvals()).toHaveLength(0);
    // A tap made under the new acceptance counts, and the approval names that acceptance.
    expect(await r.rt.tap(r.tapOn(card), true)).toBe('Approved.');
    expect(r.approvals()[0].acceptanceId).toBe(r.rt.store.acceptance('owner', 'telegram')!.acceptanceId);
  });
  it.each(['tj:receipt:', 'tj:consumption:'])('while the first tap is still being written (%s) a second is "still processing"; the write fails and nothing is approved', async (prefix) => {
    const { r, card, req } = await carded();
    let fail!: () => void;
    const writing = new Promise<void>((started) => {
      r.state.onAppend = (key) => (key.startsWith(prefix) ? new Promise<boolean>((done) => { r.state.onAppend = null; fail = () => done(false); started(); }) : null);
    });
    const first = r.rt.tap(r.tapOn(card), true);
    await writing;
    expect(await r.rt.tap(r.tapOn(card), true)).toBe('I am still processing this request.');
    await r.rt.ingest(r.typed(`approve ${req.code}`));
    expect(r.dms.at(-1)!.text).toBe('I am still processing this request.');
    fail();
    expect(await first).toMatch(/nothing was approved/i);
    expect(r.approvals()).toHaveLength(0);
    expect(r.rt.store.request(req.requestId)?.status).toBe('open');
  });
  it('a tap that matches a typed-only fallback card in every other way is refused', async () => {
    const r = rig(); await r.accept(); r.state.failTopic = true; await r.ask();
    const req = r.only();
    const forged = r.tapOn({ topicId: null, text: '', messageId: Number(req.cardMessageId), button: { text: 'Approve', data: `tj:a:${req.code}` } }, { chatId: String(OWNER), chatType: 'private' });
    expect(await r.rt.tap(forged, true)).toMatch(/nothing was approved/);
    expect(r.logs.at(-1)).toMatchObject({ event: 'trust-tap-refused', detail: { reason: 'card-without-button' } });
    expect(r.approvals()).toHaveLength(0);
  });
  it('a buttoned card in a configured private chat takes a tap', async () => {
    const { r, card } = await carded({ group: String(OWNER) });
    expect(await r.rt.tap(r.tapOn(card, { chatType: 'private' }), true)).toBe('Approved.');
  });
  it('an expired card is refused and closed', async () => {
    const { r, card, req } = await carded();
    vi.useFakeTimers({ now: Date.now() + 8 * 86_400_000, toFake: ['Date'] });
    expect(await r.rt.tap(r.tapOn(card), true)).toContain('expired');
    expect(r.rt.store.request(req.requestId)?.status).toBe('expired');
    expect(r.approvals()).toHaveLength(0);
  });
  it('without a current acceptance the tap approves nothing and records no acceptance', async () => {
    const { r, card } = await carded();
    await r.rt.service.withdrawAcceptance('owner', 'telegram');
    expect(await r.rt.tap(r.tapOn(card), true)).toContain('acceptance sentence');
    expect(r.rt.store.acceptance('owner', 'telegram')).toBeNull();
    expect(r.approvals()).toHaveLength(0);
  });
  it('a withdrawn request is refused, and the card is told so in its topic', async () => {
    const { r, card, req } = await carded();
    expect(await r.rt.service.withdraw(req.requestId, `telegram:topic:${TOPIC}`)).toMatchObject({ ok: true, cardTold: true });
    expect(r.topics.at(-1)).toMatchObject({ topicId: TOPIC, replyTo: card.messageId });
    expect(await r.rt.tap(r.tapOn(card), true)).toContain('closed');
  });
  it('a machine that does not handle approvals approves nothing', async () => {
    const { r, card } = await carded(); r.state.holder = false;
    expect(await r.rt.tap(r.tapOn(card), true)).toContain('another of my machines');
    expect(r.approvals()).toHaveLength(0);
  });
  it('a reply that cannot be posted never turns an accepted tap into a refusal', async () => {
    const { r, card } = await carded(); r.state.failTopic = true;
    expect(await r.rt.tap(r.tapOn(card), true)).toBe('Approved.');
    expect(r.approvals()).toHaveLength(1);
  });
  it('two taps at once give one approval', async () => {
    const { r, card } = await carded();
    const answers = await Promise.all([r.rt.tap(r.tapOn(card), true), r.rt.tap(r.tapOn(card), true)]);
    expect(answers.filter((a) => a === 'Approved.')).toHaveLength(1);
    expect(r.approvals()).toHaveLength(1);
  });
  it.each([true, false])('a tap and a typed reply at once give one approval (tap first: %s)', async (tapFirst) => {
    // An agent whose configured chat is the owner's own private chat: one card can take both.
    const { r, card, req } = await carded({ group: String(OWNER) });
    const tap = () => r.rt.tap(r.tapOn(card, { chatType: 'private' }), true);
    const reply = () => r.rt.ingest(r.typed(`approve ${req.code}`, req.cardMessageId));
    await Promise.all(tapFirst ? [tap(), reply()] : [reply(), tap()]);
    expect(r.approvals()).toHaveLength(1);
  });
  it('a typed reply to a private card is not confused with a topic card of the same message id', async () => {
    const { r, card, req } = await carded();
    expect(await r.rt.ingest(r.typed(`approve ${req.code}`, String(card.messageId)))).not.toBe('approved');
    expect(r.approvals()).toHaveLength(0);
  });
});

describe('the typed reply beside the button', () => {
  it('approve <code> in the private chat approves nothing, brings the typed card, and a reply to that card approves', async () => {
    const r = rig(); await r.accept(); await r.ask();
    const card = r.cards()[0], req = r.only(), dms = r.dms.length;
    expect(card.text).toContain(`send approve ${req.code} in your private chat with me`);
    expect(await r.rt.ingest(r.typed(`approve ${req.code}`))).toBe('instruction-sent');
    expect(r.approvals()).toHaveLength(0);
    expect(r.dms).toHaveLength(dms + 1);
    expect(r.dms.at(-1)!.text).toContain(`reply to this message with: approve ${req.code}`);
    const now = r.rt.store.request(req.requestId)!;
    expect(now).toMatchObject({ status: 'open', code: req.code, cardChatId: String(OWNER), cardMessageId: String(r.dms.at(-1)!.messageId) });
    expect(now.cardTopicId).toBeUndefined();
    // The card in the topic is replaced: its button approves nothing now, also after a restart, in either load order.
    expect(await r.rt.tap(r.tapOn(card), true)).toContain('not the current card');
    const rows = r.records();
    for (const order of [rows, [...rows].reverse()]) {
      const store = new TrustJourneyStore({ append: async () => true, loadAll: () => order as never, description: 'memory' });
      expect(store.request(req.requestId)?.cardChatId).toBe(String(OWNER));
    }
    expect(await r.rt.ingest(r.typed(`approve ${req.code}`, now.cardMessageId))).toBe('approved');
    expect(r.approvals()).toHaveLength(1);
  });
  it('a move whose send fails keeps the topic card, and its tap still approves', async () => {
    const r = rig(); await r.accept(); await r.ask();
    const card = r.cards()[0], req = r.only();
    r.state.failDm = true;
    await r.rt.ingest(r.typed(`approve ${req.code}`));
    expect(r.rt.store.request(req.requestId)).toMatchObject({ cardTopicId: String(TOPIC), cardMessageId: String(card.messageId) });
    expect(await r.rt.tap(r.tapOn(card), true)).toBe('Approved.');
  });
  it('a tap that lands while the private card is being sent approves once, and the move changes nothing', async () => {
    const r = rig(); await r.accept(); await r.ask();
    const card = r.cards()[0], req = r.only();
    let answer = '';
    r.state.onDmSend = async () => { r.state.onDmSend = null; answer = await r.rt.tap(r.tapOn(card), true); };
    await r.rt.ingest(r.typed(`approve ${req.code}`));
    expect(answer).toBe('Approved.');
    expect(r.approvals()).toHaveLength(1);
    expect(r.rt.store.request(req.requestId)).toMatchObject({ status: 'consumed', cardTopicId: String(TOPIC) });
    expect(r.dms.at(-1)!.text).toContain('already approved');
  });
  it('a repeat reuses the private card, also when both messages arrive at once', async () => {
    const r = rig(); await r.accept(); await r.ask();
    const req = r.only();
    const cards = () => r.dms.filter((m) => m.text.includes('reply to this message with')).length;
    await Promise.all([r.rt.ingest(r.typed(`approve ${req.code}`)), r.rt.ingest(r.typed(`approve ${req.code}`))]);
    await r.rt.ingest(r.typed(`approve ${req.code}`));
    expect(cards()).toBe(1);
    expect(r.approvals()).toHaveLength(0);
  });
  it('two chats, one message id: a late tap on a replaced topic card approves neither request, and the private reply works once', async () => {
    const r = rig(); await r.accept(); await r.ask();
    const old = r.cards()[0], first = r.only();
    r.state.dm = old.messageId; // the next private message gets the topic card's own number
    await r.rt.ingest(r.typed(`approve ${first.code}`));
    const moved = r.rt.store.request(first.requestId)!;
    expect([moved.cardMessageId, moved.cardChatId]).toEqual([first.cardMessageId, String(OWNER)]);
    await r.ask(sendTo('somebody'));
    expect(await r.rt.tap(r.tapOn(old), true)).toContain('not the current card');
    expect(r.approvals()).toHaveLength(0);
    expect(r.rt.store.openRequests()).toHaveLength(2);
    const reply = () => r.rt.ingest(r.typed(`approve ${first.code}`, moved.cardMessageId));
    expect(await reply()).toBe('approved');
    expect(await reply()).toBe('refused');
    expect(r.approvals()).toHaveLength(1);
  });
  it('a typed reply finds the private card even when an older topic card of another request has its message id', async () => {
    const r = rig(); await r.accept(); await r.ask();
    r.state.dm = r.cards()[0].messageId;
    await r.ask(sendTo('somebody'));
    const priv = r.rt.store.allRequests()[1];
    expect(priv.cardMessageId).toBe(r.only().cardMessageId);
    expect(await r.rt.ingest(r.typed(`approve ${priv.code}`, priv.cardMessageId))).toBe('approved');
    expect(r.only().status).toBe('open');
  });
  it('a card record written after the approval never reopens the request', async () => {
    const r = rig(); await r.accept(); await r.ask();
    const req = r.only();
    expect(await r.rt.tap(r.tapOn(r.cards()[0]), true)).toBe('Approved.');
    const { cardTopicId: _gone, ...late } = req;
    expect((await r.rt.store.write('request', { ...late, cardChatId: String(OWNER), cardMessageId: '5', status: 'open' }, 'tj:request:late')).ok).toBe(true);
    expect(r.rt.store.request(req.requestId)?.status).toBe('consumed');
    expect(await r.rt.ingest(r.typed(`approve ${req.code}`, '5'))).toBe('refused');
    expect(r.approvals()).toHaveLength(1);
  });
  it('a code of no open topic card brings nothing: unknown, already private, or expired', async () => {
    const r = rig(); await r.accept(); await r.ask(); await r.ask(sendTo('somebody'));
    const [inTopic, priv] = r.rt.store.allRequests();
    const cards = () => r.dms.filter((m) => m.text.includes('reply to this message with')).length;
    const before = cards();
    await r.rt.ingest(r.typed('approve 000000'));
    await r.rt.ingest(r.typed(`approve ${priv.code}`));
    vi.useFakeTimers({ now: Date.now() + 8 * 86_400_000, toFake: ['Date'] });
    await r.rt.ingest(r.typed(`approve ${inTopic.code}`));
    expect(cards()).toBe(before);
    expect(r.approvals()).toHaveLength(0);
  });
});

describe('the switch', () => {
  it('off: the typed private card, no button, no forge-limit line; it still approves by reply', async () => {
    const r = rig({ tap: false }); await r.propose();
    expect(r.dms[0].text).not.toContain(TAP_NOTICE);
    await r.accept();
    const req = r.only();
    expect(r.topics).toHaveLength(0);
    expect(r.dms.at(-1)!.text).not.toContain(TAP_NOTICE);
    expect(await r.rt.ingest(r.typed(`approve ${req.code}`, req.cardMessageId))).toBe('approved');
  });
  it('off after a restart: a tap on an earlier card is answered and recorded nowhere, and the typed path still approves', async () => {
    const r = rig(); await r.accept(); await r.ask();
    const card = r.cards()[0], req = r.only();
    r.config.trustJourney.telegramApproveTap = false;
    await r.ask(openPr('two'));
    expect(r.cards()).toHaveLength(2); // the running server keeps the value it started with
    r.restart(false);
    const before = r.records().length;
    expect(await r.rt.tap(r.tapOn(card), true)).toBe(TAP_OFF_TEXT);
    expect(r.records()).toHaveLength(before);
    expect(await r.rt.ingest(r.typed(`approve ${req.code}`))).toBe('instruction-sent');
    expect(await r.rt.ingest(r.typed(`approve ${req.code}`, r.rt.store.request(req.requestId)!.cardMessageId))).toBe('approved');
  });
  it('the default is on, and the runtime and the config migration read the same one', async () => {
    expect(TELEGRAM_APPROVE_TAP_DEFAULT).toBe(true);
    const r = rig({ tap: 'default' }); await r.accept(); await r.ask();
    expect(r.cards()).toHaveLength(TELEGRAM_APPROVE_TAP_DEFAULT ? 1 : 0);
    for (const d of [getInitDefaults('standalone'), getMigrationDefaults('managed-project')]) expect(d.trustJourney).toEqual({ telegramApproveTap: TELEGRAM_APPROVE_TAP_DEFAULT });
  });
  it('the migration adds it only when missing: another key stays, an existing false is kept', () => {
    const defaults = getMigrationDefaults('standalone');
    const missing: Record<string, unknown> = { trustJourney: { cardTtlDays: 3 } };
    applyDefaults(missing, defaults);
    expect(missing.trustJourney).toEqual({ cardTtlDays: 3, telegramApproveTap: TELEGRAM_APPROVE_TAP_DEFAULT });
    const off: Record<string, unknown> = { trustJourney: { telegramApproveTap: false } };
    applyDefaults(off, defaults);
    expect(off.trustJourney).toEqual({ telegramApproveTap: false });
  });
});
