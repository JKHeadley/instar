/**
 * Tier-2: a Telegram reply that links several everyday work cards names them in a list and carries one button for exactly
 * those. The owner's tap, forwarded by the lifeline with the message it stands under, runs the ordinary approval of each on
 * the REAL Work Board; a list, a card or a message that is no longer the same changes nothing.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ensureLifelineIngressSecret, LIFELINE_SECRET_HEADER, LIFELINE_INGRESS_CALLER_HEADER, LIFELINE_INGRESS_CALLER_SERVER_SELF } from '../../src/core/LifelineIngressSecret.js';
import { WorkBoardService, resolveWorkBoardSettings } from '../../src/core/WorkBoardService.js';
import { workCardRecordStoreSchema, type UnionEntry } from '../../src/core/WorkCardStore.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { canonicalJson, sha256Hex } from '../../src/core/WorkCardStore.js';
import { formatForTelegram } from '../../src/messaging/TelegramMarkdownFormatter.js';

const AUTH = 'wb-list-token';
const OWNER = 555001;
const GROUP = -1001234567890;
const ORIGIN = 'https://agent.example-tunnel.dev';
let tmp: string; let stateDir: string; let app: express.Express; let svc: WorkBoardService; let n: number; let writesLeft: number; let onLine: () => void;
let sent: Array<{ text: string; buttons: Array<{ text: string; data: string }> }>;
let calls: Array<{ m: string; p: Record<string, any> }>;

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'wb-list-'))); stateDir = path.join(tmp, '.instar'); fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
  ProcessIntegrity.reset(); ProcessIntegrity.initialize('1.3.500', null);
  n = 1; sent = []; calls = []; writesLeft = Infinity; onLine = () => {};
  const journal: UnionEntry[] = []; let logical = 0;
  const settings = resolveWorkBoardSettings({ maxAgentCardsPerDay: 200, softOpenCards: 30 });
  svc = new WorkBoardService({
    machineId: 'm_a',
    emit: (_key, build) => {
      const hlc: HlcTimestamp = { physical: Date.now(), logical: logical++, node: 'm_a' };
      const data = build(hlc, 'm_a');
      if (!data) return { outcome: 'skipped' };
      if (writesLeft-- <= 0) return { outcome: 'dropped:disk' };
      if (!workCardRecordStoreSchema.validate(data, { countDroppedField: () => {}, countJailReject: () => {} } as never)) return { outcome: 'dropped:invalid' };
      journal.push({ data, origin: 'm_a' });
      return { outcome: 'emitted', seq: journal.length, hlc };
    },
    loadUnion: () => journal, now: () => Date.now(), settings: () => settings, ownerPersonKey: () => 'owner', detectCredential: () => null,
    dayOf: (ms) => ({ day: new Date(ms).toISOString().slice(0, 10), resetsAt: new Date(Math.ceil(ms / 86_400_000) * 86_400_000).toISOString() }), displayName: (k) => k,
  });
  // The adapter's real tap method over a recorded Bot API; the reply route sees only what it needs to send.
  const tg = Object.create(TelegramAdapter.prototype) as TelegramAdapter;
  Object.assign(tg, {
    config: { chatId: String(GROUP) },
    apiCall: async (m: string, p: Record<string, unknown>) => { calls.push({ m, p }); return { message_id: 700 }; },
  });
  const telegram = {
    getOwnerUserId: () => OWNER, getChatId: () => String(GROUP),
    set onWorkCardTap(f: TelegramAdapter['onWorkCardTap']) { tg.onWorkCardTap = f; },
    handleWorkCardTap: (t: Parameters<TelegramAdapter['handleWorkCardTap']>[0]) => tg.handleWorkCardTap(t),
    sendToTopic: async (topicId: number, text: string, o?: { inlineButtons?: Array<{ text: string; data: string }> }) => { sent.push({ text, buttons: o?.inlineButtons ?? [] }); return { messageId: 700 + sent.length, topicId }; },
    getTopicHistory: () => [],
  };
  const ctx = {
    config: { projectName: 'wb', projectDir: tmp, stateDir, port: 0, authToken: AUTH, developmentAgent: true, workBoard: { enabled: true }, messaging: [{ type: 'telegram', config: { chatId: String(GROUP) } }], sessions: {}, scheduler: {} },
    sessionManager: { listRunningSessions: () => [], clearInjectionTracker: () => {} }, state: { getJobState: () => null, getSession: () => null, queryEvents: () => [] },
    telegram, tunnel: { url: ORIGIN }, workBoard: () => ({ svc, controller: null, when: (iso: string) => iso, ensureConversation: async () => {}, appendLine: async () => { onLine(); }, removeConversation: async () => {} }), startTime: new Date(),
  } as unknown as RouteContext;
  app = express(); app.use(express.json()); app.use('/', createRoutes(ctx));
});
afterEach(() => { ProcessIntegrity.reset(); SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/integration/work-card-named-tasks-routes.test.ts' }); });

const link = (id: string, origin = ORIGIN) => `${origin}/dashboard/console/#/work/board?card=${id}`;
function card(title: string, over: Record<string, unknown> = {}): string {
  const r = svc.createCard({ kind: 'agent' }, { title, need: 'It is part of the garden work', doneWhen: [{ id: 'd1', text: 'Done', certify: 'agent-may-certify' }], outward: false, act: 'work', ...over });
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r.cardId;
}
const garden = () => ['Water the beds', 'Mow the lawn', 'Paint the fence'].map((t) => card(t));
const ask = (ids: string[]) => `The garden work needs these steps:\n${ids.map((id) => `- [Open the task](${link(id)})`).join('\n')}`;

type Tapped = { text: string; entities: Array<Record<string, unknown>> };
/** The message as Telegram shows it and hands it back with a tap: formatted by the real formatter, links as entities, the sender's line below. */
function shown(text: string): Tapped {
  const html = `${formatForTelegram(text).text}\n\necho · example`; const entities: Tapped['entities'] = []; let out = ''; let open: { url: string; offset: number } | null = null;
  const plain = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  for (const part of html.split(/(<[^>]+>)/)) {
    const a = /^<a href="([^"]+)">$/.exec(part);
    if (a) open = { url: plain(a[1]), offset: out.length };
    else if (part === '</a>' && open) { entities.push({ type: 'text_link', url: open.url, offset: open.offset, length: out.length - open.offset }); open = null; }
    else if (!part.startsWith('<')) out += plain(part);
  }
  for (const m of out.matchAll(/https?:\/\/\S+/g)) entities.push({ type: 'url', offset: m.index, length: m[0].length });
  return { text: out, entities };
}
async function send(text: string) {
  const r = await request(app).post('/telegram/reply/42').set('Authorization', `Bearer ${AUTH}`).send({ text }); expect(r.status, JSON.stringify(r.body)).toBe(200);
  const m = sent.at(-1)!; return { text: m.text, buttons: m.buttons, message: shown(m.text) };
}
/** `card` is how the lifeline hands on the message a tapped button stands under. */
async function tap(data: string, card: unknown, over: Record<string, unknown> = {}, o: { secret?: boolean } = {}) {
  const from = calls.length; let r = request(app).post('/internal/telegram-callback').set('Authorization', `Bearer ${AUTH}`);
  if (o.secret !== false) r = r.set(LIFELINE_SECRET_HEADER, ensureLifelineIngressSecret(stateDir));
  await r.send({ callbackQueryId: `q${n++}`, data, fromUserId: OWNER, fromIsBot: false, chatId: GROUP, chatType: 'supergroup', topicId: 42, messageId: 701, card, ...over });
  const mine = calls.slice(from);
  return { toast: mine.find((c) => c.m === 'answerCallbackQuery')?.p.text as string | undefined, row: mine.find((c) => c.m === 'editMessageReplyMarkup')?.p.reply_markup.inline_keyboard as unknown };
}
const approved = (ids: string[]) => ids.map((id) => svc.view(id)!.card.approvalValid);
const taps = (ids: string[]) => ids.map((id) => svc.view(id)!.card.taps.length);
const CHANGED = 'One of these tasks has changed or was already decided since this message, so nothing was approved. Open each one with its link above.';
const DECIDED = 'These tasks are already decided, so nothing changed. Open them to change that.';
/** The three tasks, sent; the button must be there before anything is tapped. */
async function sentList(ids = garden(), before = '') {
  const m = await send(before + ask(ids)); expect(m.buttons.map((b) => b.text)).toEqual([`Approve these ${ids.length}`]);
  return { ids, data: m.buttons[0].data, message: m.message, text: m.text };
}

/** Each sign that Telegram could read as formatting, by itself. */
const SIGNS = ['Keep items < 5 days', 'Keep items > 5 days', 'Restart worker_2', 'Plant 2 * 3 rows', 'Open gate a|b', 'Use the \\ path', 'Move to [shed', 'Move to shed]', 'Wait ~5 days', 'Run `rm'];

describe('one yes for the tasks a message names', () => {
  it('names the three tasks and approves exactly those with one tap; the same tap again starts nothing', async () => {
    const other = card('Order new seeds'); const h = await sentList();
    expect(h.text.endsWith('\n\nDo you approve these 3 tasks? Your tap covers only them:\n1. “Water the beds”\n2. “Mow the lawn”\n3. “Paint the fence”')).toBe(true);
    expect(Buffer.byteLength(h.data)).toBeLessThanOrEqual(64);
    expect(await tap(h.data, h.message)).toEqual({ toast: 'All 3 are approved. The work can start.', row: [[{ text: '✓ 3 approved', callback_data: 'wb:x' }]] });
    expect(approved(h.ids)).toEqual([true, true, true]); expect(approved([other])).toEqual([false]);
    expect(h.ids.map((id) => (svc.view(id)!.card.approvedBy?.by as { proof?: string }).proof)).toEqual(['telegram', 'telegram', 'telegram']);
    expect((await tap(h.data, h.message)).toast).toBe(DECIDED); expect(taps(h.ids)).toEqual([1, 1, 1]);
  });

  it('two taps in the same moment approve each task once', async () => {
    const h = await sentList(); await Promise.all([tap(h.data, h.message), tap(h.data, h.message)]);
    expect(taps(h.ids)).toEqual([1, 1, 1]);
    const said = calls.filter((c) => c.m === 'answerCallbackQuery').map((c) => c.p.text); expect(said).toHaveLength(2); expect(said).toEqual(expect.arrayContaining(['All 3 are approved. The work can start.', DECIDED]));
  });

  it('keeps a pairing, work that leaves the team and a sensitive act out, and says so', async () => {
    const own = garden().slice(0, 2);
    const out = [card('Pair the new phone', { act: 'pairing' }), card('Send the plan to the neighbour', { outward: true }), card('Store the gate code', { act: 'secret' })];
    const m = await send(ask([out[0], own[0], out[1], own[1], out[2]]));
    expect(m.buttons.map((b) => b.text)).toEqual(['Approve these 2']);
    expect(m.text).toContain('Your tap covers only them:\n1. “Water the beds”\n2. “Mow the lawn”\n\nNot included: “Pair the new phone”. It needs its own approval. Open it with its link above.\n\nNot included: “Send the plan to the neighbour”.');
    expect(m.text).toContain('Not included: “Store the gate code”.');
    expect((await tap(m.buttons[0].data, m.message)).toast).toBe('Both are approved. The work can start.');
    expect(approved(own)).toEqual([true, true]); expect(taps(out)).toEqual([0, 0, 0]);
  });

  it('still approves the named tasks after he decided one that is not included, by its own link', async () => {
    const own = garden(); const out = card('Send the plan to the neighbour', { outward: true });
    const m = await send(ask([...own, out])); expect(m.buttons.map((b) => b.text)).toEqual(['Approve these 3']);
    svc.tap({ kind: 'person', personKey: 'owner', proof: 'pin', isOwner: true }, out, { action: 'approve', materialHash: svc.view(out)!.card.materialHash });
    expect((await tap(m.buttons[0].data, m.message)).toast).toBe('All 3 are approved. The work can start.');
    expect(approved(own)).toEqual([true, true, true]); expect(taps([out])).toEqual([1]);
  });

  it.each(SIGNS)('a title that would not stand as written gets no button, alone or in a list: %s', async (title) => {
    const id = card(title); const list = await send(ask([id, card('Mow the lawn'), card('Water the beds')]));
    expect(list.buttons).toEqual([]); expect(list.text).not.toContain('Do you approve these');
    const alone = await send(`One question: ${link(id)}`); expect(alone.buttons).toEqual([]); expect(alone.text).not.toContain('Decline are for');
  });

  it('shows every other title exactly, after the real formatting', async () => {
    const titles = ['Set a & b (50% off), "today"', 'Paint #2: red/blue - now!', 'Größe prüfen']; const h = await sentList(titles.map((t) => card(t)));
    for (const [i, t] of titles.entries()) expect(h.message.text).toContain(`${i + 1}. “${t}”`);
    expect((await tap(h.data, h.message)).toast).toBe('All 3 are approved. The work can start.');
  });

  it.each(SIGNS)('an Approve button sent before this rule does not approve such a title; Hold still holds: %s', async (title) => {
    // The two buttons as they were sent before: the same card id and the same digest, which does not know what the line showed.
    const id = card(title); const v = svc.view(id)!.card;
    const digest = sha256Hex(canonicalJson([v.materialHash, v.lastMaterialIdx, v.taps.map((t) => t.id), 42])).slice(0, 38);
    expect((await tap(`wb:a:${id}:${digest}`, undefined)).toast).toBe('This card needs your approval in the app. Open it with the link in the message.');
    expect(taps([id])).toEqual([0]);
    expect((await tap(`wb:h:${id}:${digest}`, undefined)).toast).toBe('On hold. Nothing starts until you release it.');
  });

  it('a button sent before this rule still approves a card with a plain title', async () => {
    const id = card('Water the beds'); const v = svc.view(id)!.card; const digest = sha256Hex(canonicalJson([v.materialHash, v.lastMaterialIdx, [], 42])).slice(0, 38);
    expect((await tap(`wb:a:${id}:${digest}`, undefined)).toast).toBe('Approved. The work can start.');
  });

  it('stands for the project the tasks belonged to: moved together before the tap, or one moved between two writes, they are not approved', async () => {
    const own = ['Water the beds', 'Mow the lawn', 'Paint the fence'].map((t) => card(t, { projectKey: 'telegram:7' })); const move = (id: string) => { const r = svc.edit({ kind: 'agent' }, id, { projectKey: 'telegram:8' }); expect(r.ok).toBe(true); };
    const h = await sentList(own); own.forEach(move);
    expect((await tap(h.data, h.message)).toast).toBe(CHANGED); expect(taps(own)).toEqual([0, 0, 0]);
    const next = await sentList(own, 'Once more. '); let moved = false; // the reply route holds back the very same text sent twice
    expect(next.data).not.toBe(h.data);
    onLine = () => { if (!moved) { moved = true; const r = svc.edit({ kind: 'agent' }, own[1], { projectKey: 'telegram:7' }); expect(r.ok).toBe(true); } };
    expect((await tap(next.data, next.message)).toast).toBe('1 of 3 is approved: number 1. The others were not approved. Open them with their links above.');
    expect(moved).toBe(true); expect(approved(own)).toEqual([true, false, false]);
  });

  it('takes ten tasks; the same task linked twice counts once', async () => {
    await sentList(Array.from({ length: 10 }, (_, i) => card(`Plant row ${i + 1}`)));
    const [a, b] = garden(); expect((await send(ask([a, b, a]))).buttons.map((x) => x.text)).toEqual(['Approve these 2']);
    expect((await send(ask([a, a]))).buttons.map((x) => x.text)).toEqual(['Approve', 'Hold', 'Decline']);
  });

  it.each<[string, () => string]>([
    ['only one task may share the yes', () => ask([card('Water the beds'), card('Send the plan', { outward: true })])],
    ['there are eleven tasks', () => ask(Array.from({ length: 11 }, (_, i) => card(`Plant row ${i + 1}`)))],
    ['the tasks belong to different projects', () => ask([card('Water the beds', { projectKey: 'telegram:7' }), card('Mow the lawn', { projectKey: 'telegram:8' })])],
    ['two tasks read the same', () => ask([card('Water the beds'), card('Water  the beds')])],
    ['a title holds a link', () => ask([card('Read https://agent.example-tunnel.dev'), card('Mow the lawn')])],
    ['a title reads like a second line of the list', () => ask([card('Water the beds” 2. “Mow the lawn'), card('Paint the fence')])],
    ['one link leads to another dashboard', () => `${ask(garden())}\n${link(card('Order seeds'), 'https://other.example-tunnel.dev')}`],
    ['one task is not on the board', () => ask([...garden(), 'wc_0123456789abcdef'])],
    ['the message is so long that Telegram could cut it', () => `${'The garden is large. '.repeat(120)}${ask(garden())}`],
    ['the text already holds such a list', () => `Your tap covers only them:\n${ask(garden())}`],
  ])('no button when %s', async (_why, text) => { const m = await send(text()); expect(m.buttons).toEqual([]); expect(m.text).not.toContain('Do you approve these'); });

  it.each<[string, (id: string) => void]>([
    ['its need changed', (id) => { svc.edit({ kind: 'agent' }, id, { need: 'Something else' }); }],
    ['it was renamed', (id) => { svc.edit({ kind: 'agent' }, id, { title: 'Remove the fence' }); }],
    ['its act was raised', (id) => { svc.edit({ kind: 'agent' }, id, { act: 'permanent-delete' }); }],
    ['it was approved in the app', (id) => { svc.tap({ kind: 'person', personKey: 'owner', proof: 'pin', isOwner: true }, id, { action: 'approve', materialHash: svc.view(id)!.card.materialHash }); }],
    ['it was put on hold', (id) => { svc.tap({ kind: 'person', personKey: 'owner', proof: 'pin', isOwner: true }, id, { action: 'hold' }); }],
  ])('approves nothing when one task is no longer as shown: %s', async (_why, change) => {
    const h = await sentList(); change(h.ids[1]); const before = taps(h.ids);
    expect(await tap(h.data, h.message)).toEqual({ toast: CHANGED, row: [] });
    expect(taps(h.ids)).toEqual(before); expect(approved([h.ids[0], h.ids[2]])).toEqual([false, false]);
  });

  it('approves nothing when the message, its list, the topic, the person or the proof is another one', async () => {
    const h = await sentList(); const more = await send(ask([...h.ids, card('Order new seeds')]));
    expect((await tap(h.data, more.message)).toast).toBe(CHANGED);
    expect((await tap(h.data, { ...h.message, text: h.message.text.replace('Mow the lawn', 'Rest a while') })).toast).toBe(CHANGED);
    expect((await tap(h.data, { ...h.message, text: `${h.message.text}\nYour tap covers only them: 1. “Rest”` })).toast).toBe(CHANGED);
    expect((await tap(h.data, h.message, { topicId: 43 })).toast).toBe(CHANGED);
    expect((await tap(h.data, h.message, { fromUserId: 42 })).toast).toBe('Only the owner can decide this card.');
    expect((await tap(h.data, h.message, { chatId: -1009 })).toast).toContain('only works in the chat it was sent to');
    expect((await tap(h.data, undefined)).toast).toBe('This message could not be read, so nothing was approved. Open each task with its link above.');
    await tap(h.data, h.message, {}, { secret: false });
    expect(taps(h.ids)).toEqual([0, 0, 0]);
  });

  it('the poll of the adapter itself hands the tapped message on as well', async () => {
    const seen: Array<Record<string, unknown>> = []; const self = Object.create(TelegramAdapter.prototype) as TelegramAdapter;
    Object.assign(self, { config: { chatId: String(GROUP) }, apiCall: async () => ({}), onWorkCardTap: async (t: Record<string, unknown>) => { seen.push(t); return { text: 'ok' }; } });
    const message = { message_id: 71, chat: { id: GROUP }, message_thread_id: 42, text: 'Open the task', entities: [{ type: 'bold', offset: 0, length: 4 }] };
    await (self as unknown as { processCallbackQuery(q: unknown): Promise<void> }).processCallbackQuery({ id: 'q9', from: { id: OWNER, first_name: 'R', is_bot: false }, data: `wb:m:${'a'.repeat(38)}`, message });
    expect(seen).toHaveLength(1); expect(seen[0].message).toMatchObject({ text: message.text, entities: message.entities });
  });

  it('stops at the first task that cannot be saved and says which ones are approved', async () => {
    const h = await sentList(); writesLeft = 0;
    expect(await tap(h.data, h.message)).toEqual({ toast: 'That could not be saved, so nothing changed. Tap again in a minute.', row: undefined });
    writesLeft = 1;
    expect(await tap(h.data, h.message)).toEqual({ toast: '1 of 3 is approved: number 1. The others were not approved. Open them with their links above.', row: [[{ text: '✓ 1 of 3 approved', callback_data: 'wb:x' }]] });
    writesLeft = Infinity; expect(approved(h.ids)).toEqual([true, false, false]);
    const g = await sentList(['Rake the leaves', 'Trim the hedge', 'Sweep the path'].map((t) => card(t))); writesLeft = 2;
    expect((await tap(g.data, g.message)).toast).toBe('2 of 3 are approved: numbers 1 and 2. The other one was not approved. Open it with its link above.');
  });
});
