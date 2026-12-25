/**
 * Tier-2: a Telegram reply that links one everyday work card carries Approve and Hold, and the owner's tap, forwarded by
 * the lifeline, settles exactly that card on the REAL Work Board. A forward the lifeline did not prove, the server's own
 * re-forward, another person and another chat change nothing.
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
import { TAP_TEXT } from '../../src/server/workCardTelegramTap.js';

const AUTH = 'wb-tap-token';
const OWNER = 555001;
const GROUP = -1001234567890;
const ORIGIN = 'https://agent.example-tunnel.dev';
let tmp: string; let stateDir: string; let app: express.Express; let svc: WorkBoardService; let n: number;
let sent: Array<{ text: string; buttons: Array<{ text: string; data: string }> }>;
let calls: Array<{ m: string; p: Record<string, any> }>;

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'wb-tap-'))); stateDir = path.join(tmp, '.instar'); fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
  ProcessIntegrity.reset(); ProcessIntegrity.initialize('1.3.500', null);
  n = 1; sent = []; calls = [];
  const journal: UnionEntry[] = []; let logical = 0;
  const settings = resolveWorkBoardSettings({ maxAgentCardsPerDay: 200, softOpenCards: 30 });
  svc = new WorkBoardService({
    machineId: 'm_a',
    emit: (_key, build) => {
      const hlc: HlcTimestamp = { physical: Date.now(), logical: logical++, node: 'm_a' };
      const data = build(hlc, 'm_a');
      if (!data) return { outcome: 'skipped' };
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
    telegram, tunnel: { url: ORIGIN }, workBoard: () => ({ svc, controller: null, when: (iso: string) => iso, ensureConversation: async () => {}, appendLine: async () => {}, removeConversation: async () => {} }), startTime: new Date(),
  } as unknown as RouteContext;
  app = express(); app.use(express.json()); app.use('/', createRoutes(ctx));
});
afterEach(() => { ProcessIntegrity.reset(); SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/integration/work-card-telegram-tap-routes.test.ts' }); });

function card(over: Record<string, unknown> = {}): string {
  const r = svc.createCard({ kind: 'agent' }, { title: 'Restart the test machine', need: 'It is stuck', doneWhen: [{ id: 'd1', text: 'It answers again', certify: 'agent-may-certify' }], outward: true, act: 'restart', recommendation: 'Yes: it is ours.', ...over });
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r.cardId;
}
const link = (id: string, origin = ORIGIN) => `${origin}/dashboard/console/#/work/board?card=${id}`;
const reply = async (text: string) => { const r = await request(app).post('/telegram/reply/42').set('Authorization', `Bearer ${AUTH}`).send({ text }); expect(r.status, JSON.stringify(r.body)).toBe(200); return sent.at(-1)!.buttons; };
function tap(data: string, over: Record<string, unknown> = {}, o: { secret?: boolean; self?: boolean } = {}) {
  let r = request(app).post('/internal/telegram-callback').set('Authorization', `Bearer ${AUTH}`);
  if (o.secret !== false) r = r.set(LIFELINE_SECRET_HEADER, ensureLifelineIngressSecret(stateDir));
  if (o.self) r = r.set(LIFELINE_INGRESS_CALLER_HEADER, LIFELINE_INGRESS_CALLER_SERVER_SELF);
  return r.send({ callbackQueryId: `q${n++}`, data, fromUserId: OWNER, fromIsBot: false, chatId: GROUP, chatType: 'supergroup', topicId: 42, messageId: 701, ...over });
}
const toast = () => calls.filter((c) => c.m === 'answerCallbackQuery').at(-1)?.p.text as string | undefined;

describe('a reply that links a work card', () => {
  it('carries the buttons for one everyday card, and the owner\'s tap approves it', async () => {
    const id = card();
    const [approve, hold] = await reply(`The test machine is stuck. I would restart it: ${link(id)}`);
    expect([approve?.text, hold?.text]).toEqual(['Approve', 'Hold']);
    expect(sent[0].text).toContain('Approve and Hold are for the card “Restart the test machine” (a restart).');
    expect((await tap(approve.data)).body).toEqual({ ok: true, workCardTap: true });
    expect(toast()).toBe(TAP_TEXT.didApprove);
    expect(svc.view(id)!.card.approvalValid).toBe(true);
    expect(svc.view(id)!.card.taps.map((t) => (t.by as { proof?: string }).proof)).toEqual(['telegram']);
    expect(calls.find((c) => c.m === 'editMessageReplyMarkup')?.p.reply_markup.inline_keyboard).toEqual([[{ text: '✓ Approved', callback_data: 'wb:x' }]]);
    await tap(hold.data);
    expect(toast()).toBe(TAP_TEXT.decided);
    expect(svc.view(id)!.card.approvalValid).toBe(true);
  });

  it('carries none for a sensitive card, an unnamed act, two cards, another dashboard or no card', async () => {
    const id = card();
    expect(await reply(`Access: ${link(card({ act: 'lasting-access' }))}`)).toEqual([]);
    expect(await reply(`Unnamed: ${link(card({ act: undefined }))}`)).toEqual([]);
    expect(await reply(`Two: ${link(id)} and ${link(card())}`)).toEqual([]);
    expect(await reply(`Elsewhere: ${link(id, 'https://other.example-tunnel.dev')}`)).toEqual([]);
    expect(await reply('Nothing is waiting for you.')).toEqual([]);
    expect(sent.some((m) => m.text.includes('Approve and Hold are for'))).toBe(false);
  });

  it('changes nothing for an unproven or re-forwarded tap, another person, another chat or an edited card', async () => {
    const id = card(); const [approve] = await reply(`One question: ${link(id)}`);
    await tap(approve.data, {}, { secret: false });
    await tap(approve.data, {}, { self: true });
    expect(svc.view(id)!.card.taps).toEqual([]);
    await tap(approve.data, { fromUserId: 42 }); expect(toast()).toBe(TAP_TEXT.notOwner);
    await tap(approve.data, { chatId: -1009 }); expect(toast()).toBe(TAP_TEXT.otherChat);
    await tap(approve.data, { topicId: 43 }); expect(toast()).toBe(TAP_TEXT.changed);
    svc.edit({ kind: 'agent' }, id, { need: 'Something else' });
    await tap(approve.data); expect(toast()).toBe(TAP_TEXT.changed);
    expect(svc.view(id)!.card.taps).toEqual([]);
  });
});
