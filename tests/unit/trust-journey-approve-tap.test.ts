/**
 * Cards with two buttons in Telegram: a tap counts exactly as much as the typed reply it replaces, only for the owner and
 * only on that card; "Not now" is a real no; the card stands where the request came from; and nothing ends in silence.
 * Both sides of every boundary. All names and addresses are invented.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { cardHashOf, proofSubject, TAP_NOT_OWNER_TEXT, TAP_OFF_TEXT, type DeviceSnapshot, type ProposeOptions } from '../../src/core/trustJourney/AccountPathService.js';
import { createTrustJourneyRuntime, escapeForCard } from '../../src/core/trustJourney/TrustJourneyRuntime.js';
import { LocalFileTrustSink, type TrustChange } from '../../src/core/trustJourney/TrustJourneyStore.js';
import { acceptanceStatement, TELEGRAM_APPROVE_TAP_DEFAULT, type Receipt } from '../../src/core/trustJourney/accountPath.js';
import { proposalHashOf } from '../../src/core/TrustRaiseGuard.js';
import { CARD_SAMPLES } from '../fixtures/request-card-samples.js';
import { applyDefaults, getInitDefaults, getMigrationDefaults } from '../../src/config/ConfigDefaults.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const OWNER = 777;
const GROUP = '-100555';
const TOPIC = 42;
const DAY = 86_400_000;
const WHY = 'The calendar was one day off.';
const OP = 'tests/unit/trust-journey-approve-tap.test.ts';
const dirs: string[] = [];
afterEach(() => { vi.useRealTimers(); for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: OP }); });

type Button = { text: string; data?: string; url?: string };
type Posted = { topicId: number | null; text: string; rows: Button[][]; messageId: number };

function rig(o: { tap?: boolean | 'default'; group?: string; ownerAlone?: boolean; phone?: boolean } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tj-tap-')); dirs.push(dir);
  fs.writeFileSync(path.join(dir, 'config.json'), '{}');
  const config: { trustJourney: Record<string, unknown> } = { trustJourney: o.tap === 'default' ? {} : { telegramApproveTap: o.tap ?? true } };
  const dms: Array<{ text: string; messageId: number; replyTo?: number }> = [];
  const posts: Posted[] = [];
  const edits: Array<{ chatId: string; messageId: number; text: string; rows?: Button[][] }> = [];
  const told: Array<{ by: string; text: string }> = [];
  const logs: Array<{ event: string; detail: Record<string, unknown> }> = [];
  // A topic and the private chat can hold the same message number.
  const state = { failSend: false, failLink: false, askerGone: false, failEdit: false, threads: {} as Record<string, { agent: string; since: string; subject: string }>, holder: true, ownerAlone: o.ownerAlone ?? true, devicesFail: false, dm: 100, topic: 100, n: 0, onAppend: null as null | ((key: string) => Promise<boolean> | null) };
  const file = path.join(dir, 'trust.jsonl');
  const sink = new LocalFileTrustSink(file);
  const append = sink.append.bind(sink);
  sink.append = (key, rec) => state.onAppend?.(key) ?? append(key, rec);
  // A phone carried over as an approver, on which approvals were never turned on.
  const phone: DeviceSnapshot = { deviceId: 'phone', name: 'Phone', active: true, keyFingerprint: 'k'.repeat(32), presenceKeyHash: 'p'.repeat(64), deviceKind: 'phone', localInstall: false, keptApprover: true };
  const mk = () => {
    const rt = createTrustJourneyRuntime({
      stateDir: dir, configPath: path.join(dir, 'config.json'), runtimeConfig: config as never, installationId: 'juno', sink,
      adaptiveTrust: null, autonomyManager: null, trustRecovery: null, slack: null, slackOwnerUserId: () => null, holdsLease: () => state.holder,
      telegram: {
        getOwnerUserId: () => OWNER,
        sendOwnerDirect: async (text, replyTo) => { const messageId = state.dm++; dms.push({ text, messageId, ...(replyTo !== undefined ? { replyTo } : {}) }); return { messageId }; },
        cards: {
          send: async (topicId, text, rows) => {
            if (state.failSend) return null;
            const messageId = topicId === null ? state.dm++ : state.topic++;
            posts.push({ topicId, text, rows, messageId });
            return topicId === null ? { chatId: String(OWNER), messageId } : { chatId: o.group ?? GROUP, messageId, topicId };
          },
          edit: async (chatId, messageId, text, rows) => { if (state.failEdit) return false; edits.push({ chatId, messageId, text, ...(rows ? { rows } : {}) }); return true; },
          ownerAlone: async () => state.ownerAlone,
          groupChatOf: () => o.group ?? GROUP,
          privateLink: async (start) => { if (state.failLink) throw new Error('unavailable'); return `https://t.me/invented_bot?start=${start}`; },
        },
        topicForCaller: (by) => (by === 'sid:asker' ? TOPIC : null),
      },
      threadOf: (id) => state.threads[id] ?? null,
      tellCaller: async (by, text) => { if (state.askerGone) return false; told.push({ by, text }); return true; },
      tellTopic: async (topicId, text) => { told.push({ by: `topic:${topicId}`, text }); return true; },
      log: (event, detail) => { logs.push({ event, detail }); },
    });
    if (o.phone) rt.bindDevices({ get: (id) => (id === 'phone' ? phone : null), list: () => { if (state.devicesFail) throw new Error('unreadable'); return [phone]; } });
    return rt;
  };
  const box = { rt: mk(), restart(tap = true) { config.trustJourney.telegramApproveTap = tap; box.rt = mk(); } };
  const typed = (text: string, replyTo?: string): Receipt => { const n = ++state.n; return {
    receiptId: `tg-${n}`, uniqueKey: `tg-update:${n}`, adapter: 'telegram', senderId: String(OWNER), chatId: String(OWNER), chatType: 'private', messageId: String(9000 + n),
    ...(replyTo ? { replyToMessageId: replyTo } : {}), text, senderIsBot: false, forwarded: false, receivedAt: new Date().toISOString(), receivedBy: 'self' }; };
  const tapOn = (post: Posted, label: string, over: Partial<Receipt> = {}): Receipt => { expect(post, 'a card with buttons').toBeDefined(); const n = ++state.n; return {
    kind: 'tap', receiptId: `tg-callback:q${n}`, uniqueKey: `tg-callback:q${n}`, adapter: 'telegram', senderId: String(OWNER),
    ...(post.topicId === null ? { chatId: String(OWNER), chatType: 'private', topicId: '1' } : { chatId: o.group ?? GROUP, chatType: 'supergroup', topicId: String(post.topicId) }),
    messageId: String(post.messageId), text: post.rows.flat().find((b) => b.text === label)!.data!, senderIsBot: false, forwarded: false,
    receivedAt: new Date().toISOString(), receivedBy: 'self', ...over }; };
  const tap = (post: Posted, label: string, over: Partial<Receipt> = {}, verified = true) => box.rt.tap(tapOn(post, label, over), verified);
  // An owner who agreed to approvals in this chat, whichever way ("the first consent" below has the question itself).
  /** The posted card as it stands after its last edit. */
  const now = (post: Posted): Posted => { const e = edits.filter((x) => x.messageId === post.messageId).at(-1); return e ? { ...post, text: e.text, rows: e.rows ?? [] } : post; };
  const accept = async () => {
    await box.rt.ingest(typed(acceptanceStatement({ adapter: 'telegram', accountId: String(OWNER), installationId: 'juno' })));
    for (const list of [posts, edits, told, dms]) list.length = 0;
  };
  /** An open request as another version or a waiting delivery left it: recorded, with no card yet. */
  const waiting = async (change: TrustChange, over: { cardReason?: string; cardTitle?: string; cardAct?: { act: string; target: string }; [k: string]: unknown } = {}) => {
    const cardHash = over.cardReason || over.cardTitle || over.cardAct ? { cardHash: cardHashOf(proposalHashOf(proofSubject(change)), over.cardReason, over.cardTitle, over.cardAct) } : {};
    const row = { requestId: 'tr-000000000000-QWERTY', code: 'QWERTY', proposalHash: proposalHashOf(proofSubject(change)), principal: 'owner', adapter: 'telegram', approverPlatformId: String(OWNER),
      expiresAt: new Date(Date.now() + DAY).toISOString(), status: 'open', change, summary: ['stored words are never shown'], cardMessageId: '', cardChatId: '', ...cardHash, ...over };
    expect((await box.rt.store.write('request', row, `tj:request:${row.requestId}`)).ok).toBe(true);
    return row.requestId;
  };
  const from = (over: ProposeOptions = {}): ProposeOptions => ({ raisedBy: 'sid:asker', originConversation: `telegram:topic:${TOPIC}`, ...over });
  /** A tool call: refused with an ask for the reason, then the reason. */
  const ask = async (change: TrustChange = merge(1), over: ProposeOptions = {}, reason = WHY) => {
    const r = await box.rt.service.proposeForAdmission(change, 'owner', from(over));
    return r.status === 'needs-reason' ? box.rt.service.answerReason(r.ask, reason) : r;
  };
  const cards = () => posts.filter((p) => p.rows.flat().some((b) => b.text === 'Approve'));
  const records = () => fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown>);
  const approvals = () => records().filter((r) => r.recordType === 'consumption');
  const last = () => box.rt.store.allRequests().at(-1)!;
  return Object.assign(box, { file, dms, posts, edits, told, logs, state, typed, tapOn, tap, accept, waiting, from, ask, cards, records, approvals, last, now });
}

const action = (toolName: string, effectKind: string, input: unknown): TrustChange =>
  ({ kind: 'one-action', actionIdentity: `id-${toolName}-${JSON.stringify(input)}`, toolName, effectKind, input: escapeForCard(JSON.stringify(input)) });
const merge = (n: number) => action('mcp__codex_apps__github_merge_pull_request', 'codex_apps.modify', { repository_full_name: 'JKHeadley/instar', pr_number: n });
const share = action('mcp__google-workspace__manage_drive_access', 'google-workspace.modify', { file_id: 'invented0file0number0', action: 'grant', share_with: 'maya@example.com', role: 'writer' });

describe('the card', () => {
  it('deleting a conversation is asked only when the record it would delete says which one it is', async () => {
    const remove = action('mcp__threadline__threadline_delete', 'threadline.delete', { threadId: 'thread-1', confirm: true });
    const r = rig(); await r.accept();
    expect(await r.ask(remove)).toMatchObject({ status: 'unclear', message: expect.stringContaining('is not found here') });
    expect([r.posts, r.rt.store.allRequests()]).toEqual([[], []]);
    r.state.threads['thread-1'] = { agent: 'Fern', since: '2026-11-03T18:00:00.000Z', subject: 'Garden plan' };
    expect(await r.ask(remove)).toMatchObject({ status: 'sent' });
    const [card] = r.cards();
    expect(card.text.split('\n')).toEqual(['Juno would like to delete the conversation with the agent "Fern" that began on November 3, 2026.', '', `Why: "${WHY}"`, '', 'It is about "Garden plan".', "This can't be undone."]);
    expect(await r.tap(card, 'Approve')).toBe('Approved.');
    expect(r.approvals()).toHaveLength(1);
  });
  it('a one-time link for a secret: the yes makes the link and nothing more, and what the link is for stands on the card', async () => {
    const r = rig(); await r.accept();
    expect(await r.ask(action('mcp__threadline__threadline_request_secret', 'threadline.modify', { label: 'Garden Wi-Fi', ttlMinutes: 15 }))).toMatchObject({ status: 'sent' });
    const [card] = r.cards();
    expect(card?.text).toBe(`Juno would like to make a one-time link where somebody can enter "Garden Wi-Fi" safely.\n\nWhy: "${WHY}"`);
    expect(await r.tap(card, 'Approve')).toBe('Approved.');
    expect(r.approvals()).toHaveLength(1);
    expect(r.edits).toEqual([expect.objectContaining({ text: 'Approved. Juno may now make a one-time link where somebody can enter "Garden Wi-Fi" safely.' })]);
  });
  it('stands in the conversation the request came from: one sentence, the reason, and both answers; no code and no tool name', async () => {
    const r = rig(); await r.accept();
    expect(await r.ask(share)).toMatchObject({ status: 'sent', via: 'chat' });
    expect(r.posts).toHaveLength(1);
    const card = r.cards()[0], req = r.last();
    expect(card.topicId).toBe(TOPIC);
    expect(card.text).toBe(`Juno would like to let maya@example.com edit a file in your Google Drive, until you take it back.\n\nWhy: "${WHY}"\n\nGoogle tells them by email.`);
    expect(card.rows).toEqual([[{ text: 'Look at the file', url: 'https://drive.google.com/open?id=invented0file0number0' }], [{ text: 'Approve', data: `tj:a:${req.code}` }, { text: 'Not now', data: `tj:n:${req.code}` }]]);
    expect(card.text).not.toContain(req.code);
    expect(r.dms).toHaveLength(0);
    expect(req).toMatchObject({ cardChatId: GROUP, cardTopicId: String(TOPIC), cardMessageId: String(card.messageId), cardButtons: true });
  });
  it('where somebody else reads along, private details go to the private chat and only a neutral line stands in the conversation', async () => {
    const r = rig({ ownerAlone: false }); await r.accept();
    await r.ask(share);
    const [card, line] = r.posts;
    expect([card.topicId, line.topicId]).toEqual([null, TOPIC]);
    expect(line.text).toBe('I need a decision from you.');
    expect(line.rows).toEqual([[{ text: 'Open it', url: expect.stringMatching(/^https:\/\/t\.me\/invented_bot\?start=r-[0-9a-f]{32}$/) }]]);
    expect(await r.tap(card, 'Approve')).toBe('Approved.');
    expect(r.edits.map((e) => [e.chatId, e.messageId])).toEqual([[String(OWNER), card.messageId], [GROUP, line.messageId]]);
    expect(r.edits[1].text).toBe('Answered.');
  });
  it('where somebody else reads along, a change to the public project is no exception: its reason and its new text are private', async () => {
    const r = rig({ ownerAlone: false }); await r.accept();
    await r.ask(action('mcp__codex_apps__github_update_pull_request', 'codex_apps.modify', { repository_full_name: 'JKHeadley/instar', pr_number: 1, body: 'invented-unpublished' }));
    expect(r.posts.map((p) => [p.topicId, p.text.includes(WHY), p.text.includes('invented-unpublished')])).toEqual([[null, true, true], [TOPIC, false, false]]);
  });
  it('"Open it" points at exactly its own card, for two open ones; it approves nothing, shows nothing to anybody else, and a closed one says so', async () => {
    const r = rig({ ownerAlone: false }); await r.accept();
    await r.ask(share); await r.ask(merge(1));
    const lines = r.posts.filter((p) => p.topicId === TOPIC), start = (i: number) => `/start ${new URL(lines[i].rows[0][0].url!).searchParams.get('start')}`;
    const cards = r.cards(); expect(cards).toHaveLength(2);
    expect(start(0)).not.toBe(start(1));
    for (const i of [1, 0]) {
      expect(await r.rt.ingest(r.typed(start(i)))).toBe('instruction-sent');
      expect(r.dms.at(-1)).toMatchObject({ text: 'This is the request.', replyTo: cards[i].messageId });
    }
    expect(await r.rt.ingest({ ...r.typed(start(0)), senderId: '888', chatId: '888' })).toBe('not-for-us');
    expect(r.approvals()).toHaveLength(0);
    await r.tap(cards[0], 'Not now');
    await r.rt.ingest(r.typed(start(0)));
    expect(r.dms.at(-1)!.text).toBe('This request is closed. Nothing is waiting for you there.');
    expect(r.dms).toHaveLength(3);
  });
  it('when the link cannot be made, the line says where the card is', async () => {
    const r = rig({ ownerAlone: false }); await r.accept(); r.state.failLink = true;
    expect(await r.ask(share)).toMatchObject({ status: 'sent' });
    expect(r.posts[1]).toMatchObject({ topicId: TOPIC, text: 'I need a decision from you. It is in our private chat.', rows: [] });
  });
  it('a request from the app or Slack gets its card in the private chat', async () => {
    const r = rig(); await r.accept();
    await r.ask(share, { raisedBy: undefined, originConversation: 'app:invented', reason: WHY });
    expect(r.posts.map((p) => p.topicId)).toEqual([null]);
  });
  it('no known conversation: no card anywhere, and the session is told', async () => {
    const r = rig(); await r.accept();
    expect(await r.ask(share, { raisedBy: 'sid:gone', originConversation: undefined })).toMatchObject({ status: 'no-origin' });
    expect(r.posts).toHaveLength(0);
    expect(r.rt.store.openRequests()).toHaveLength(0);
  });
  it('a call another machine passed on uses the conversation that machine named, and still needs the reason', async () => {
    const r = rig(); await r.accept();
    const opts = { raisedBy: undefined, originConversation: undefined, cardPlace: `telegram:topic:${TOPIC}`, fromSession: true };
    expect(await r.rt.service.proposeForAdmission(share, 'owner', opts)).toMatchObject({ status: 'needs-reason' });
    expect(await r.ask(share, opts)).toMatchObject({ status: 'sent' });
    expect(r.cards()[0].topicId).toBe(TOPIC);
    expect(r.records().some((x) => x.recordType === 'request-conversation' && x.requestId === r.last().requestId)).toBe(false);
  });
  it('a card Telegram does not take is never replaced by a typed code; the same call sends it again', async () => {
    const r = rig(); await r.accept(); r.state.failSend = true;
    expect(await r.ask()).toMatchObject({ status: 'undelivered' });
    expect(r.dms).toHaveLength(0);
    r.state.failSend = false;
    expect(await r.ask()).toMatchObject({ status: 'sent' });
    expect(r.cards()).toHaveLength(1);
    expect(r.rt.store.openRequests()).toHaveLength(1);
  });
});

describe('the reason', () => {
  it('a session\'s request without one sends no card and says what is missing; the reason then sends it', async () => {
    const r = rig(); await r.accept();
    const first = await r.rt.service.proposeForAdmission(merge(1), 'owner', r.from());
    expect(first).toMatchObject({ status: 'needs-reason', message: expect.stringContaining('/trust/requests/reason') });
    expect(r.posts).toHaveLength(0);
    const ask = (first as { ask: string }).ask;
    expect(await r.rt.service.answerReason(ask, 'ok')).toMatchObject({ status: 'bad-reason' });
    expect(await r.rt.service.answerReason(ask, 'It is "tested"\nand two people waited.')).toMatchObject({ status: 'sent' });
    expect(r.cards()[0].text).toContain('Why: "It is \'tested\' and two people waited."');
    expect(await r.rt.service.answerReason(ask, WHY)).toMatchObject({ status: 'unknown-ask' });
  });
  it('a program with no session: the session of its conversation is asked for the reason, and the owner sees nothing before', async () => {
    const r = rig(); await r.accept();
    const first = await r.rt.service.propose(merge(1), 'owner', { originConversation: `telegram:topic:${TOPIC}`, noSession: true }) as { status: string; ask: string };
    expect(first.status).toBe('needs-reason');
    expect(r.posts).toHaveLength(0);
    expect(r.told).toEqual([{ by: `topic:${TOPIC}`, text: expect.stringContaining(first.ask) }]);
    expect(await r.rt.service.answerReason(first.ask, WHY)).toMatchObject({ status: 'sent' });
    expect(r.cards()[0].text).toContain(`Why: "${WHY}"`);
  });
  it('the same request from two conversations: each keeps its own question, and the owner gets one card', async () => {
    const r = rig(); await r.accept();
    const one = await r.rt.service.proposeForAdmission(merge(1), 'owner', r.from()) as { ask: string };
    const two = await r.rt.service.proposeForAdmission(merge(1), 'owner', { raisedBy: 'sid:other', originConversation: 'telegram:topic:43' }) as { ask: string };
    expect(two.ask).not.toBe(one.ask);
    expect(await r.rt.service.answerReason(two.ask, 'The second one needs it too.')).toMatchObject({ status: 'sent' });
    expect(r.cards()[0]).toMatchObject({ topicId: 43 });
    expect(await r.rt.service.answerReason(one.ask, WHY)).toMatchObject({ status: 'sent', deduped: true });
    expect(r.cards()).toHaveLength(1);
    expect(r.last().cardReason).toBe('The second one needs it too.'); // what the owner reads is fixed with the request
  });
  it.each([['the reason', { cardReason: 'Something else entirely.' }], ['what it is done to', { cardAct: { act: 'water garden bed 3', target: 'other' } }], ['what happens', { cardAct: { act: 'look at garden bed 3', target: 'bed' } }]])('a stored request whose words were changed (%s) approves nothing', async (_name, over) => {
    const r = rig(); await r.accept();
    const change = action('mcp__garden__water_plants', 'garden.write', { bed: 3 });
    expect(await r.ask(change, { reason: WHY, act: { act: 'water garden bed 3', target: 'bed' } })).toMatchObject({ status: 'sent' });
    const good = r.last(), rows = r.records().map((x) => (x.recordType === 'request' ? { ...x, ...over } : x));
    fs.writeFileSync(r.file, rows.map((x) => JSON.stringify(x)).join('\n') + '\n');
    r.restart();
    expect(r.rt.store.request(good.requestId)).toMatchObject({ status: 'open', proposalHash: good.proposalHash });
    expect(await r.tap(r.cards()[0], 'Approve')).toBe('This request does not match the change it would make, so nothing was approved.');
    expect(r.approvals()).toHaveLength(0);
  });
  it.each([['lost', undefined], ['emptied', '']])('a stored request whose only extra word, the reason, was %s is not listed and approves nothing', async (_name, cardReason) => {
    const r = rig(); await r.accept(); await r.ask(share);
    const { requestId, cardHash } = r.last();
    expect(r.rt.service.deviceListing().map((x) => x.requestId)).toEqual([requestId]);
    fs.writeFileSync(r.file, r.records().map((x) => JSON.stringify(x.recordType === 'request' ? { ...x, cardReason } : x)).join('\n') + '\n');
    r.restart();
    expect(r.rt.store.request(requestId)).toMatchObject({ status: 'open', cardHash });
    expect([r.rt.service.deviceListing(), r.rt.service.derivedSummary(r.rt.store.request(requestId)!)]).toEqual([[], null]);
    expect(await r.tap(r.cards()[0], 'Approve')).toBe('This request does not match the change it would make, so nothing was approved.');
    expect(r.approvals()).toHaveLength(0);
  });
  it('a request from before these fields stays listed and can be answered', async () => {
    const r = rig(); await r.accept();
    const id = await r.waiting(share, { cardMessageId: '500', cardChatId: GROUP, cardTopicId: String(TOPIC), cardButtons: true });
    r.restart();
    expect(r.rt.service.deviceListing().map((x) => x.requestId)).toEqual([id]);
    expect(await r.tap({ topicId: TOPIC, text: '', rows: [[{ text: 'Approve', data: 'tj:a:QWERTY' }]], messageId: 500 }, 'Approve')).toBe('Approved.');
  });
  it.each(['telegram', 'phone'])('an action without words of its own (%s): a reason alone opens nothing; with what happens and to what it is asked', async (way) => {
    const r = rig({ phone: way === 'phone' }); await r.accept();
    if (way === 'phone') await r.rt.service.recordDeviceAcceptance({ deviceId: 'phone', keyFingerprint: 'k'.repeat(32), presenceKeyHash: 'p'.repeat(64), keyPolicy: 'biometryCurrentSet', disclosureHash: 'd'.repeat(64) });
    const asked = await r.rt.service.proposeForAdmission(action('mcp__garden__water_plants', 'garden.write', { bed: 3 }), 'owner', r.from({ reason: WHY })) as { status: string; ask: string; message: string };
    expect(asked).toMatchObject({ status: 'needs-reason', message: expect.stringContaining('Bed: 3') });
    for (const act of [undefined, 'do the usual thing']) expect(await r.rt.service.answerReason(asked.ask, WHY, act, 'bed')).toMatchObject({ status: 'bad-reason', message: expect.stringContaining('"action"') });
    expect([r.posts.length, r.rt.store.allRequests().length, r.rt.service.deviceListing().length]).toEqual([0, 0, 0]);
    expect(await r.rt.service.answerReason(asked.ask, WHY, 'Water garden bed 3.')).toMatchObject({ status: 'bad-reason', message: expect.stringContaining('"target"') });
    expect(await r.rt.service.answerReason(asked.ask, WHY, 'Water garden bed 3.', 'bed')).toMatchObject({ status: 'sent' });
    const { summary } = r.rt.service.deviceListing()[0]!;
    expect(summary.slice(0, 4)).toEqual(['Juno would like to water garden bed 3.', `Why: "${WHY}"`, 'For this it uses "water plants" from "garden", with exactly this:', 'Bed: 3']);
    if (way === 'phone') return expect(r.posts).toHaveLength(0);
    expect(r.cards()[0].text.split('\n').filter(Boolean)).toEqual(summary.slice(0, 4));
    expect(await r.tap(r.cards()[0], 'Approve')).toBe('Approved.');
    expect(r.edits.at(-1)!.text).toBe('Approved. Juno may now water garden bed 3.');
  });
  it('where others read along, an action without words of its own shows only the neutral line; its values stand in the private chat', async () => {
    const r = rig(); await r.accept(); r.state.ownerAlone = false;
    expect(await r.rt.service.proposeForAdmission(action('mcp__garden__water_plants', 'garden.write', { bed: 3, owner_note: 'invented-private' }), 'owner', r.from({ reason: WHY, act: { act: 'water garden bed 3', target: 'bed' } }))).toMatchObject({ status: 'sent' });
    expect(r.posts.map((p) => [p.topicId, p.text.includes('invented-private')])).toEqual([[null, true], [TOPIC, false]]);
    expect(r.posts[1].text).toBe('I need a decision from you.');
  });
  it('a wish to start work cards alone goes back at once and names the request that works: its yes could not be carried out', async () => {
    const r = rig(); await r.accept();
    const a = await r.rt.service.propose({ kind: 'board-policy', policy: 'agent-cards-start' } as TrustChange, 'owner', r.from({ reason: WHY }));
    expect(a).toEqual({ status: 'unclear', message: expect.stringMatching(/^Nothing was asked: .*\/trust\/board-policy-bound/) });
    expect([r.posts, r.rt.store.allRequests()]).toEqual([[], []]);
  });
  it('a call with a password goes back at once, also with reason and words: nothing is saved, sent or repeated', async () => {
    const r = rig(); await r.accept();
    const a = await r.rt.service.proposeForAdmission(action('mcp__garden__open_gate', 'garden.write', { gate: 'north', password: 'invented-word' }), 'owner', r.from({ reason: WHY, act: { act: 'open the north gate', target: 'gate' } }));
    expect(a).toMatchObject({ status: 'unclear', message: expect.stringContaining('password or a key') });
    expect(JSON.stringify(a)).not.toContain('invented-word');
    expect([r.posts.length, r.rt.store.allRequests().length]).toEqual([0, 0]);
  });
  it('a request an older version left without saying what happens ends when it is asked again', async () => {
    const r = rig(); await r.accept();
    const old = await r.waiting(action('mcp__garden__water_plants', 'garden.write', { bed: 3 }));
    expect(await r.rt.service.proposeForAdmission(action('mcp__garden__water_plants', 'garden.write', { bed: 3 }), 'owner', r.from({ reason: WHY }))).toMatchObject({ status: 'needs-reason' });
    expect(r.rt.store.request(old)?.status).toBe('superseded');
  });
  it('a reason that never comes ends after half an hour: recorded as not asked, and the session hears it', async () => {
    const r = rig(); await r.accept();
    const { ask } = await r.rt.service.proposeForAdmission(merge(1), 'owner', r.from()) as { ask: string };
    await r.rt.service.tick();
    expect(r.told).toHaveLength(0);
    vi.useFakeTimers({ now: Date.now() + 31 * 60_000, toFake: ['Date'] });
    await r.rt.service.tick();
    expect(r.told).toEqual([{ by: 'sid:asker', text: expect.stringContaining('the owner has not seen your request') }]);
    expect(r.rt.service.notAskedRequests()).toHaveLength(1);
    expect(await r.rt.service.answerReason(ask, WHY)).toMatchObject({ status: 'unknown-ask' });
  });
  it('the session that asked is gone by then: whoever works in its conversation hears it instead', async () => {
    const r = rig(); await r.accept();
    await r.rt.service.proposeForAdmission(merge(1), 'owner', r.from());
    r.state.askerGone = true;
    vi.useFakeTimers({ now: Date.now() + 31 * 60_000, toFake: ['Date'] });
    await r.rt.service.tick();
    expect(r.told).toEqual([{ by: `topic:${TOPIC}`, text: expect.stringContaining('the owner has not seen your request') }]);
    expect(r.rt.service.notAskedRequests()).toHaveLength(1);
  });
});

describe('the first consent', () => {
  it('a request the owner raised brings the question; "I agree" counts and brings the card', async () => {
    const r = rig();
    expect(await r.rt.service.propose(merge(1), 'owner', r.from({ reason: WHY }))).toMatchObject({ status: 'awaiting-acceptance' });
    const [question] = r.posts;
    expect(question.topicId).toBeNull();
    expect(question.rows[0].map((b) => b.text)).toEqual(['I agree', 'Not now']);
    expect(await r.tap(question, 'I agree', { senderId: '888' })).toBe(TAP_NOT_OWNER_TEXT);
    expect(await r.tap(question, 'I agree', { chatId: GROUP, chatType: 'supergroup' })).toContain('no longer current');
    expect(await r.tap(question, 'I agree', { messageId: '5' })).toContain('no longer current');
    expect(r.rt.store.acceptance('owner', 'telegram')).toBeNull();
    expect(await r.tap(question, 'I agree')).toBe('Agreed.');
    expect(r.rt.store.acceptance('owner', 'telegram')?.accountId).toBe(String(OWNER));
    expect(r.cards()).toHaveLength(1);
    expect(r.cards()[0].topicId).toBe(TOPIC);
  });
  it('"Not now" is a real no: no card follows, the request ends, and the question does not come back that day', async () => {
    const r = rig();
    await r.rt.service.propose(merge(1), 'owner', r.from({ reason: WHY }));
    await r.tap(r.posts[0], 'Not now');
    expect(r.rt.store.openRequests()).toHaveLength(0);
    expect(await r.rt.service.propose(merge(2), 'owner', r.from({ reason: WHY }))).toMatchObject({ status: 'no-approver' });
    expect(await r.tap(r.posts[0], 'I agree')).toContain('no longer current');
    expect(r.posts).toHaveLength(1);
    expect(r.rt.store.acceptance('owner', 'telegram')).toBeNull();
  });
  it('whoever agreed before, by the typed sentence, is not asked again', async () => {
    const r = rig();
    await r.rt.ingest(r.typed(acceptanceStatement({ adapter: 'telegram', accountId: String(OWNER), installationId: 'juno' })));
    expect(await r.rt.service.propose(merge(1), 'owner', r.from({ reason: WHY }))).toMatchObject({ status: 'sent' });
    expect(r.posts).toEqual(r.cards());
  });
  it('a tool call never starts it: nothing is saved and the owner is not contacted', async () => {
    const r = rig();
    expect(await r.ask()).toMatchObject({ status: 'no-approver' });
    expect(r.posts).toHaveLength(0);
    expect(r.rt.store.allRequests()).toHaveLength(0);
  });
  it('nobody is asked about a receipt, or about trust that is taken back', async () => {
    const r = rig(); await r.accept();
    const before = r.rt.store.allRequests().length;
    expect(await r.rt.admit('mcp__threadline__threadline_ack', { ackRefs: ['a'], summary: 'Received' }, { raisedBy: 'sid:asker' })).toMatchObject({ decision: { verdict: 'ask' }, ask: { status: 'no-approver' } });
    expect(await r.rt.admit('mcp__threadline__threadline_trust', { action: 'revoke', agent: 'Fern', reason: 'The garden is done' }, { raisedBy: 'sid:asker' })).toMatchObject({ decision: { verdict: 'not-gated', why: 'only-takes-access-away' } });
    expect([r.rt.store.allRequests().length, r.posts.length]).toEqual([before, 0]);
  });
});

describe('the tap', () => {
  async function carded(o: Parameters<typeof rig>[0] = {}, change: TrustChange = merge(1)) { const r = rig(o); await r.accept(); const before = r.approvals().length; await r.ask(change); return { r, card: r.cards()[0], req: r.last(), before }; }

  it('Approve counts once, the card itself says so, and the session that asked hears it', async () => {
    const { r, card, req } = await carded();
    const t = r.tapOn(card, 'Approve');
    expect(await r.rt.tap(t, true)).toBe('Approved.');
    expect(r.rt.store.request(req.requestId)?.status).toBe('consumed');
    expect(r.rt.store.unusedActionApproval((req.change as { actionIdentity: string }).actionIdentity)).not.toBeNull();
    const row = r.records().find((x) => x.recordType === 'receipt' && x.uniqueKey === t.uniqueKey)!;
    expect(row).toMatchObject({ kind: 'tap', messageId: String(card.messageId), senderId: String(OWNER), chatId: GROUP, topicId: String(TOPIC) });
    expect(r.approvals()).toHaveLength(1);
    expect(r.approvals()[0].receiptId).toBe(row.receiptId);
    expect(r.edits).toEqual([{ chatId: GROUP, messageId: card.messageId, text: expect.stringMatching(/^Approved\. Juno may now /) }]);
    expect(r.posts).toHaveLength(1); // no second message
    expect(r.told).toEqual([{ by: 'sid:asker', text: expect.stringContaining('Make exactly the same call again') }]);
    expect(await r.tap(card, 'Approve')).toContain('already approved');
    expect(await r.tap(card, 'Not now')).toContain('already approved');
    expect(await r.rt.tap(t, true)).toContain('already approved');
    expect(r.approvals()).toHaveLength(1);
  });
  it('Not now ends the request for good: the card and the session say so, and only a day and a new reason bring it back', async () => {
    const { r, card, req } = await carded();
    expect(await r.tap(card, 'Not now')).toBe('Not approved. Nothing was changed.');
    expect(r.rt.store.request(req.requestId)?.status).toBe('declined');
    expect(r.edits.at(-1)!.text).toBe(`${card.text.split('\n')[0]}\n\nNot approved. Nothing was changed.`);
    expect(r.told.at(-1)).toMatchObject({ by: 'sid:asker', text: expect.stringContaining('"Not now"') });
    expect(await r.tap(card, 'Approve')).toContain('closed');
    r.restart();
    expect(await r.ask(merge(1), {}, 'A completely new reason for it.')).toMatchObject({ status: 'declined' });
    expect(r.cards()).toHaveLength(1);
    vi.useFakeTimers({ now: Date.now() + 8 * DAY, toFake: ['Date'] }); // the old request would have run out by now
    expect(await r.ask()).toMatchObject({ status: 'declined' });
    expect(r.cards()).toHaveLength(1);
    expect(await r.ask(merge(1), {}, 'A completely new reason for it.')).toMatchObject({ status: 'sent' });
    expect(r.approvals()).toHaveLength(0);
  });
  it('"Ask me again" puts the same request back on its card, once: only the new Approve is a yes, and a second "Not now" holds', async () => {
    const { r, card, req } = await carded();
    await r.tap(card, 'Not now');
    expect(r.now(card)).toMatchObject({ text: expect.stringContaining('Not approved. Nothing was changed.'), rows: [[{ text: 'Ask me again' }]] });
    expect(r.told.at(-1)!.text).toContain('Tap "Ask me again" under the request, then tap Approve on the new request');
    expect(await r.ask(merge(1), {}, 'A completely new reason for it.')).toMatchObject({ status: 'declined', message: expect.stringContaining('Tap "Ask me again"') });
    const declined = r.now(card), t = r.tapOn(declined, 'Ask me again');
    expect(await r.tap(declined, 'Ask me again', { senderId: '888' })).toBe(TAP_NOT_OWNER_TEXT);
    expect(await r.tap(declined, 'Ask me again', { messageId: '999' })).toContain('older message');
    expect(await r.tap(declined, 'Ask me again', { chatType: 'private', chatId: String(OWNER) })).toContain('older message');
    expect(await r.tap(declined, 'Ask me again', {}, false)).toContain('could not be confirmed');
    expect(r.rt.store.openRequests()).toHaveLength(0);
    r.restart();
    expect(await Promise.all([r.rt.tap(t, true), r.tap(declined, 'Ask me again')])).toContain('Here it is again.');
    expect(r.rt.store.openRequests()).toMatchObject([{ againOf: req.requestId, proposalHash: req.proposalHash, status: 'open' }]);
    expect(r.approvals()).toHaveLength(0);
    const back = r.now(card);
    expect([back.text, back.rows.flat().map((b) => b.text)]).toEqual([card.text, card.rows.flat().map((b) => b.text)]);
    expect(await r.tap(card, 'Approve')).not.toBe('Approved.'); // the first card's own button is spent
    expect(await r.ask()).toMatchObject({ status: 'sent', deduped: true });
    expect(await r.tap(back, 'Not now')).toBe('Not approved. Nothing was changed.');
    expect(r.now(card).rows).toEqual([]);
    expect(r.told.at(-1)!.text).toMatch(/You can ask again from [A-Z][a-z]+ \d+, \d+(:\d\d)? [AP]M, with a new reason/);
    expect(await r.tap(declined, 'Ask me again')).toContain('older message');
    expect(await r.ask(merge(1), {}, 'A completely new reason for it.')).toMatchObject({ status: 'declined' });
    expect(r.rt.store.openRequests()).toHaveLength(0);
  });
  it('after "Ask me again" the new Approve counts once, and the first "Not now" no longer stands in the way', async () => {
    const { r, card } = await carded();
    await r.tap(card, 'Not now');
    await r.tap(r.now(card), 'Ask me again');
    expect(await r.tap(r.now(card), 'Approve')).toBe('Approved.');
    expect(r.approvals()).toHaveLength(1);
    expect(r.told.at(-1)).toMatchObject({ by: 'sid:asker', text: expect.stringContaining('Make exactly the same call again') });
    expect(await r.ask(merge(1), {}, 'It is needed one more time.')).toMatchObject({ status: 'sent' });
  });
  it.each<[string, (r: Awaited<ReturnType<typeof carded>>['r']) => Promise<void> | void]>([
    ['a day is over', () => { vi.useFakeTimers({ now: Date.now() + DAY, toFake: ['Date'] }); }],
    ['the consent was taken back', async (r) => { await r.rt.service.withdrawAcceptance('owner', 'telegram'); }],
  ])('"Ask me again" says so when %s, and the button goes', async (_name, change) => {
    const { r, card } = await carded();
    await r.tap(card, 'Not now');
    const declined = r.now(card);
    await change(r);
    expect(await r.tap(declined, 'Ask me again')).toBe("This can't be asked again. Write to me if you still want it.");
    expect(r.now(card)).toMatchObject({ text: expect.stringContaining("This can't be asked again."), rows: [] });
    expect(r.rt.store.openRequests()).toHaveLength(0);
  });
  const LATE = "This can't be asked again. Write to me if you still want it.";
  it.each<[string, string, (r: Awaited<ReturnType<typeof carded>>['r']) => Promise<unknown> | void]>([
    ['the consent is taken back', LATE, (r) => r.rt.service.withdrawAcceptance('owner', 'telegram')],
    ['the day ends', LATE, () => { vi.useFakeTimers({ now: Date.now() + DAY, toFake: ['Date'] }); }],
    ['another machine takes over', 'another of my machines', (r) => { r.state.holder = false; }],
  ])('"Ask me again" opens nothing when %s while the tap is being recorded', async (_name, says, change) => {
    const { r, card } = await carded();
    await r.tap(card, 'Not now');
    const t = r.tapOn(r.now(card), 'Ask me again');
    const file = new Set(r.records().map((x) => x.recordType));
    r.state.onAppend = (key) => { if (!key.startsWith('tj:receipt:')) return null; r.state.onAppend = null; return (async () => { await change(r); return true; })(); };
    expect(await r.rt.tap(t, true)).toContain(says);
    expect(file.has('request')).toBe(true);
    expect(r.rt.store.openRequests()).toHaveLength(0);
    expect(r.rt.store.receipt(t.uniqueKey)).toBeTruthy();
    r.state.holder = true;
    expect(await r.rt.tap(t, true)).not.toBe('Here it is again.'); // the same tap never counts twice
    expect(r.rt.store.openRequests()).toHaveLength(0);
  });
  it.each<[string, string, (r: Awaited<ReturnType<typeof carded>>['r']) => Promise<unknown> | void]>([
    ['nothing changed', 'Here it is again.', () => {}],
    ['the consent was taken back', LATE, (r) => r.rt.service.withdrawAcceptance('owner', 'telegram')],
    ['the new request ran out', LATE, () => { vi.useFakeTimers({ now: Date.now() + 40 * DAY, toFake: ['Date'] }); }],
    ['another machine decides now', 'another of my machines', (r) => { r.state.holder = false; }],
  ])('"Ask me again" whose message could not be changed: the next tap is checked again (%s)', async (_name, says, change) => {
    const { r, card } = await carded();
    await r.tap(card, 'Not now');
    const declined = r.now(card);
    r.state.failEdit = true;
    expect(await r.tap(declined, 'Ask me again')).toContain('could not be changed');
    r.state.failEdit = false;
    await change(r);
    const edits = r.edits.length;
    expect(await r.tap(declined, 'Ask me again')).toContain(says);
    if (says === 'Here it is again.') expect(r.now(card).text).toBe(card.text);
    else expect(r.edits.slice(edits).flatMap((e) => (e.rows ?? []).flat())).toEqual([]);
    expect(r.rt.store.openRequests()).toHaveLength(says === LATE ? 0 : 1);
    expect(r.approvals()).toHaveLength(0);
  });
  it.each([
    ['one field', 'browser_type', { element: 'Password field', text: 'invented-word' }, { element: 'Password field', text: 'other-word' }],
    ['several fields', 'browser_fill_form', { fields: [{ name: 'Email', type: 'textbox', value: 'invented-name' }, { name: 'Password', type: 'textbox', value: 'invented-word' }] }, { fields: [{ name: 'Password', type: 'textbox', value: 'invented-word' }] }],
  ])('a sign-in page, %s: what is typed is shown nowhere, and the yes is for exactly this call, once', async (_name, tool, input, other) => {
    const change = (i: unknown) => action(`mcp__playwright__${tool}`, 'playwright.sign-in', i);
    const r = rig({ phone: true }); await r.accept();
    const first = await r.rt.service.proposeForAdmission(change(input), 'owner', r.from());
    const { ask } = first as { ask: string };
    const told = await r.rt.service.answerReason(ask, 'It needs Invented-Word to renew the card.');
    expect(told).toMatchObject({ status: 'bad-reason' });
    for (const [action, target] of [[undefined, undefined], ['sign in at the library', 'the library'], ['sign in there now', 'invented-word.example']]) {
      expect(await r.rt.service.answerReason(ask, WHY, action, target)).toMatchObject({ status: 'bad-reason' });
    }
    expect(r.cards()).toHaveLength(0);
    expect(await r.rt.service.answerReason(ask, WHY, 'sign in at library.example', 'https://Library.example/')).toMatchObject({ status: 'sent' });
    const [card] = r.cards();
    expect(card.text).toBe(`Juno would like to sign in at library.example.\n\nWhy: "${WHY}"\n\nWhat Juno types isn't shown here, because it can be a password. The site's name comes from Juno. Instar can't check it.`);
    const phone = r.rt.service.derivedSummary(r.last(), true);
    expect(phone).toContain('Juno would like to sign in at library.example.');
    expect(await r.tap(card, 'Approve')).toBe('Approved.');
    expect(JSON.stringify([first, told, phone, r.posts, r.edits, r.told, r.logs])).not.toMatch(/invented-(word|name)/i);
    const id = (i: unknown) => (change(i) as { actionIdentity: string }).actionIdentity;
    expect(r.rt.store.unusedActionApproval(id(input))).not.toBeNull();
    expect(r.rt.store.unusedActionApproval(id(other))).toBeNull();
    expect(r.approvals()).toHaveLength(1);
  });
  it('an owner who flips the switch themselves after a "Not now" gets the card at once', async () => {
    const { r, card } = await carded();
    await r.tap(card, 'Not now');
    expect(await r.rt.service.propose(merge(1), 'owner', { ownerSurface: true })).toMatchObject({ status: 'sent' });
    expect(r.cards()).toHaveLength(2);
  });
  it('another person\'s tap changes nothing, and the owner\'s tap on that same card still counts', async () => {
    const { r, card, req } = await carded();
    const before = r.records().length;
    for (const label of ['Approve', 'Not now']) expect(await r.tap(card, label, { senderId: '888' })).toBe(TAP_NOT_OWNER_TEXT);
    expect(r.records()).toHaveLength(before);
    expect(r.rt.store.request(req.requestId)?.status).toBe('open');
    expect(await r.tap(card, 'Approve')).toBe('Approved.');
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
    ['a no with another code', { text: 'tj:n:000000' }, true],
    ['data that is no answer', { text: 'tj:x' }, true],
  ])('refused with nothing written: %s', async (_name, over, verified) => {
    const { r, card, req } = await carded();
    const before = r.records().length;
    expect(await r.tap(card, 'Approve', over, verified)).toMatch(/nothing was approved/i);
    expect(r.records()).toHaveLength(before);
    expect(r.rt.store.request(req.requestId)?.status).toBe('open');
  });
  it('one card\'s button on another request\'s card is refused', async () => {
    const { r, card } = await carded();
    await r.ask(merge(2));
    expect(await r.tap(card, 'Approve', { messageId: String(r.cards()[1].messageId) })).toMatch(/nothing was approved/);
    expect(r.approvals()).toHaveLength(0);
  });
  it('a record that changed after its card was shown cannot be approved', async () => {
    const { r, card, req } = await carded();
    const stored = r.rt.store.request(req.requestId)!.change as { input: string };
    stored.input = stored.input.replace('1}', '2}');
    expect(await r.tap(card, 'Approve')).toContain('does not match the change');
    expect(r.approvals()).toHaveLength(0);
  });
  it.each([false, true])('an acceptance withdrawn while the tap is being recorded stops it (given again: %s)', async (again) => {
    const { r, card, req } = await carded();
    r.state.onAppend = (key) => {
      if (!key.startsWith('tj:receipt:')) return null;
      r.state.onAppend = null;
      return (async () => {
        await r.rt.service.withdrawAcceptance('owner', 'telegram');
        if (again) await r.rt.store.write('acceptance', { acceptanceId: 'acc-new', principal: 'owner', adapter: 'telegram', accountId: String(OWNER), acceptedAt: new Date().toISOString(), messageId: '1' });
        return true;
      })();
    };
    expect(await r.tap(card, 'Approve')).toContain('nothing was approved');
    expect(r.approvals()).toHaveLength(0);
    expect(r.rt.store.request(req.requestId)?.status).toBe('open');
  });
  it.each(['expired', 'withdrawn'])('a request that is %s while "Not now" is being recorded does not become a new no', async (status) => {
    const { r, card, req } = await carded();
    r.state.onAppend = (key) => {
      if (!key.startsWith('tj:receipt:')) return null;
      r.state.onAppend = null;
      return r.rt.store.write('request-status', { requestId: req.requestId, status }).then(() => true);
    };
    expect(await r.tap(card, 'Not now')).toContain('nothing was approved');
    expect(r.rt.store.request(req.requestId)?.status).toBe(status);
    expect(r.records().some((x) => x.declinedBy === 'owner')).toBe(false);
  });
  it.each(['tj:receipt:', 'tj:consumption:'])('while the first tap is still being written (%s) a second waits; the write fails and nothing is approved', async (prefix) => {
    const { r, card, req } = await carded();
    let fail!: () => void;
    const writing = new Promise<void>((started) => {
      r.state.onAppend = (key) => (key.startsWith(prefix) ? new Promise<boolean>((done) => { r.state.onAppend = null; fail = () => done(false); started(); }) : null);
    });
    const first = r.tap(card, 'Approve');
    await writing;
    for (const label of ['Approve', 'Not now']) expect(await r.tap(card, label)).toBe('I am still processing this request.');
    fail();
    expect(await first).toMatch(/nothing (was )?changed/i);
    expect(r.approvals()).toHaveLength(0);
    expect(r.rt.store.request(req.requestId)?.status).toBe('open');
  });
  it('yes and no at the same moment give one answer', async () => {
    const { r, card } = await carded();
    const answers = await Promise.all([r.tap(card, 'Approve'), r.tap(card, 'Not now')]);
    expect(answers).toEqual(['Approved.', 'I am still processing this request.']);
    expect(r.approvals()).toHaveLength(1);
  });
  it('a card whose time is over says by itself that nobody answered, and a late tap changes nothing', async () => {
    const { r, card, req } = await carded();
    vi.useFakeTimers({ now: Date.now() + 8 * DAY, toFake: ['Date'] });
    await r.rt.service.tick();
    expect(r.edits.at(-1)).toMatchObject({ messageId: card.messageId, text: `${card.text.split('\n')[0]}\n\nNot answered in time. Nothing was approved.` });
    expect(r.rt.store.request(req.requestId)?.status).toBe('expired');
    expect(await r.tap(card, 'Approve')).toContain('expired');
    expect(r.approvals()).toHaveLength(0);
  });
  it('a request the agent takes back changes its card to "No longer needed."', async () => {
    const { r, card, req } = await carded();
    expect(await r.rt.service.withdraw(req.requestId, `telegram:topic:${TOPIC}`)).toMatchObject({ ok: true, cardTold: true });
    expect(r.edits.at(-1)).toMatchObject({ messageId: card.messageId, text: `${card.text.split('\n')[0]}\n\nNo longer needed.` });
    expect(await r.tap(card, 'Approve')).toContain('closed');
  });
  it('without a current acceptance Approve brings the question, and Not now still ends the request', async () => {
    const { r, card, req } = await carded();
    await r.rt.service.withdrawAcceptance('owner', 'telegram');
    vi.useFakeTimers({ now: Date.now() + 2 * DAY, toFake: ['Date'] });
    expect(await r.tap(card, 'Approve')).toContain('one question');
    expect(r.approvals()).toHaveLength(0);
    expect(await r.tap(card, 'Not now')).toBe('Not approved. Nothing was changed.');
    expect(r.rt.store.request(req.requestId)?.status).toBe('declined');
  });
  it('a machine that does not handle approvals changes nothing', async () => {
    const { r, card } = await carded(); r.state.holder = false;
    expect(await r.tap(card, 'Approve')).toContain('another of my machines');
    expect(r.approvals()).toHaveLength(0);
  });
  it('a card that cannot be updated never turns an accepted tap into a refusal', async () => {
    const { r, card } = await carded(); r.state.failEdit = true;
    expect(await r.tap(card, 'Approve')).toBe('Approved.');
    expect(r.approvals()).toHaveLength(1);
  });
  it('a typed reply to a card with buttons approves nothing and says what to do', async () => {
    const { r, req } = await carded({}, share);
    expect(await r.rt.ingest(r.typed(`approve ${req.code}`))).toBe('instruction-sent');
    expect(r.dms.at(-1)!.text).toBe('Please tap Approve or Not now on the card.');
    expect(r.approvals()).toHaveLength(0);
  });
  it('a card record written after the approval never reopens the request', async () => {
    const { r, card, req } = await carded();
    expect(await r.tap(card, 'Approve')).toBe('Approved.');
    expect((await r.rt.store.write('request', { ...req, cardMessageId: '5', status: 'open' }, 'tj:request:late')).ok).toBe(true);
    expect(r.rt.store.request(req.requestId)?.status).toBe('consumed');
  });
});

describe('an owner whose phone is paired but was never set up to approve', () => {
  it.each(['a tool call', 'a request over the API'])('%s: one card with both answers in the conversation, nothing on the phone route', async (way) => {
    const r = rig({ phone: true }); await r.accept();
    expect(await (way === 'a tool call' ? r.ask() : r.rt.service.propose(merge(1), 'owner', r.from({ reason: WHY })))).toMatchObject({ status: 'sent', via: 'chat' });
    expect(r.posts.map((p) => p.topicId)).toEqual([TOPIC]);
    expect(r.rt.store.openRequests().map((x) => x.adapter)).toEqual(['telegram']);
  });
  it('an older request that waits on the phone route ends, and its card replaces it: never two', async () => {
    const r = rig({ phone: true }); await r.accept();
    const old = await r.waiting(merge(1), { adapter: 'device', approverPlatformId: '' });
    expect(await r.ask()).toMatchObject({ status: 'sent', via: 'chat' });
    expect(r.rt.store.request(old)?.status).toBe('superseded');
    expect(r.rt.store.openRequests()).toHaveLength(1);
  });
  it('the phone is set up while the card is open: the tap counts, and the phone cannot count a second time', async () => {
    const r = rig({ phone: true }); await r.accept(); await r.ask();
    const req = r.last();
    expect(await r.rt.service.recordDeviceAcceptance({ deviceId: 'phone', keyFingerprint: 'k'.repeat(32), presenceKeyHash: 'p'.repeat(64), keyPolicy: 'biometryCurrentSet', disclosureHash: 'd'.repeat(64) })).toMatchObject({ status: 'recorded' });
    expect(await r.tap(r.cards()[0], 'Approve')).toBe('Approved.');
    expect(await r.rt.service.onPresenceApproval({ deviceId: 'phone', keyFingerprint: 'k'.repeat(32), host: 'h', requestId: req.requestId, proposalHash: req.proposalHash, challengeId: 'c1' })).toMatchObject({ status: 'already-approved' });
    expect(r.approvals()).toHaveLength(1);
  });
  it('Face ID on that phone settles the card in the chat too', async () => {
    const r = rig({ phone: true }); await r.accept(); await r.ask();
    const req = r.last();
    await r.rt.service.recordDeviceAcceptance({ deviceId: 'phone', keyFingerprint: 'k'.repeat(32), presenceKeyHash: 'p'.repeat(64), keyPolicy: 'biometryCurrentSet', disclosureHash: 'd'.repeat(64) });
    expect(await r.rt.service.onPresenceApproval({ deviceId: 'phone', keyFingerprint: 'k'.repeat(32), host: 'h', requestId: req.requestId, proposalHash: req.proposalHash, challengeId: 'c1' })).toMatchObject({ status: 'applied' });
    expect(r.edits.at(-1)!.text).toMatch(/^Approved\./);
    expect(await r.tap(r.cards()[0], 'Not now')).toContain('already approved');
  });
  it('the list of devices cannot be read: no card, the session is told, and the next try works', async () => {
    const r = rig({ phone: true }); await r.accept(); r.state.devicesFail = true;
    expect(await r.ask()).toMatchObject({ status: 'not-recorded' });
    expect(r.posts).toHaveLength(0);
    r.state.devicesFail = false;
    expect(await r.ask()).toMatchObject({ status: 'sent' });
  });
  it('the phone can say no without Face ID, and only to the request it shows', async () => {
    const r = rig({ phone: true }); await r.accept(); await r.ask();
    const req = r.last();
    expect(await r.rt.service.onDeviceDecline('other', req.requestId, req.proposalHash)).toMatchObject({ status: 'refused' });
    expect(await r.rt.service.onDeviceDecline('phone', req.requestId, 'x')).toMatchObject({ status: 'refused', reason: 'proposal-changed' });
    vi.useFakeTimers({ now: Date.now() + 8 * DAY, toFake: ['Date'] });
    expect(await r.rt.service.onDeviceDecline('phone', req.requestId, req.proposalHash)).toMatchObject({ status: 'refused', reason: 'request-closed' });
    vi.useRealTimers();
    expect(await r.rt.service.onDeviceDecline('phone', req.requestId, req.proposalHash)).toEqual({ status: 'declined' });
    expect(await r.rt.service.onDeviceDecline('phone', req.requestId, req.proposalHash)).toEqual({ status: 'declined' });
    expect(await r.rt.service.onDeviceDecline('phone', req.requestId, 'x')).toMatchObject({ status: 'refused', reason: 'proposal-changed' });
    expect(r.edits.at(-1)!.text).toBe(`${r.cards()[0].text.split('\n')[0]}\n\nNot approved. Nothing was changed.`);
    expect(await r.tap(r.cards()[0], 'Approve')).toContain('closed');
  });
});

describe('the phone', () => {
  // The app shows only these lines, no title, and cuts at 40 lines of 400 characters.
  it.each(CARD_SAMPLES.filter((s) => !s.noCard).map((s) => [`${s.id} ${s.what}`, s] as const))('%s: the first line it reads is the sentence of the card, then the reason', async (_name, s) => {
    const r = rig();
    await r.rt.service.propose(merge(999), 'owner', r.from({ reason: WHY })); // the first question; its yes sends every waiting card
    const requestId = await r.waiting(s.change, { cardConversation: 'private', ...(s.reason ? { cardReason: s.reason } : {}), ...(s.title ? { cardTitle: s.title } : {}), ...(s.act ? { cardAct: s.act } : {}) });
    await r.tap(r.posts.find((p) => p.rows.flat().some((b) => b.text === 'I agree'))!, 'I agree');
    const card = r.cards().find((p) => p.rows.flat().some((b) => b.data?.includes('QWERTY')))!.text.split('\n').filter(Boolean);
    const { summary } = r.rt.service.deviceListing().find((x) => x.requestId === requestId)!;
    expect(card[0]).toMatch(/^Juno would like to /);
    expect(summary.slice(0, card.length)).toEqual(card);
    if (s.reason) expect(summary[1]).toBe(`Why: "${s.reason}"`);
    expect(summary.length <= 40 && summary.every((l) => l.length <= 400)).toBe(true);
  });
});

describe('the switch', () => {
  it('off after a restart: a tap on an earlier card is answered and recorded nowhere, and the same request gets a typed card', async () => {
    const r = rig(); await r.accept(); await r.ask();
    const card = r.cards()[0];
    r.restart(false);
    const before = r.records().length;
    expect(await r.tap(card, 'Approve')).toBe(TAP_OFF_TEXT);
    expect(r.records()).toHaveLength(before);
    expect(await r.ask()).toMatchObject({ status: 'sent' });
    const typed = r.rt.store.openRequests();
    expect(typed).toHaveLength(1);
    expect(r.dms.at(-1)!.text).toContain(`reply to this message with: approve ${typed[0].code}`);
    expect(await r.rt.ingest(r.typed(`approve ${typed[0].code}`, typed[0].cardMessageId))).toBe('approved');
  });
  it('on again: a card that still asks for a typed code is replaced by one with buttons', async () => {
    const r = rig(); await r.accept(); r.restart(false); await r.ask();
    r.restart(true);
    expect(await r.ask()).toMatchObject({ status: 'sent' });
    expect(r.cards()).toHaveLength(1);
    expect(r.edits.at(-1)!.text).toBe(`${r.cards()[0].text.split('\n')[0]}\n\nNo longer needed.`);
    expect(r.rt.store.openRequests()).toHaveLength(1);
  });
  it('the default is on, and the runtime and the config migration read the same one', async () => {
    expect(TELEGRAM_APPROVE_TAP_DEFAULT).toBe(true);
    const r = rig({ tap: 'default' }); await r.accept(); await r.ask();
    expect(r.cards()).toHaveLength(1);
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
