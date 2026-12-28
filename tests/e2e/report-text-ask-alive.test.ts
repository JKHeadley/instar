/**
 * "Send this report" on the production server: the owner's own message starts it, the question goes into the owner's
 * private chat, and only the owner's tap, proven by the lifeline, lets the words leave. The report is invented; Telegram
 * and the relay are lists, so nothing can reach anybody.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { FeedbackManager } from '../../src/core/FeedbackManager.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { ensureLifelineIngressSecret, LIFELINE_SECRET_HEADER, LIFELINE_INGRESS_CALLER_HEADER, LIFELINE_INGRESS_CALLER_SERVER_SELF } from '../../src/core/LifelineIngressSecret.js';
import { createMockSessionManager } from '../helpers/setup.js';
import type { InstarConfig } from '../../src/core/types.js';

const AUTH = 'report-ask-e2e', OWNER = 4242, GROUP = -1009, ID = 'fb-0a1b2c3d-4e5', COLLECTOR = 'ab'.repeat(32);

describe('asking before a report’s words leave — production wiring', () => {
  let dir: string; let stateDir: string; let server: AgentServer; let outbox: any; let relay: { connectionState: string; publicKey: Buffer; on: () => void };
  let calls: Array<{ m: string; p: Record<string, any> }>; let left: Array<Record<string, any>>; let n: number; let closed: boolean; let people: number;
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${AUTH}`);
  const ask = (messageId = 'm1', id = ID) => auth(request(server.getApp()).post(`/feedback/${id}/ask-to-send`)).send({ topicId: 7, confirmingMessageId: messageId });
  const back = () => auth(request(server.getApp()).post(`/feedback/${ID}/take-back`)).send({});
  const look = () => auth(request(server.getApp()).get(`/feedback/${ID}`));
  const said = () => calls.filter((c) => c.m === 'sendMessage').map((c) => c.p);
  const toast = () => calls.filter((c) => c.m === 'answerCallbackQuery').at(-1)?.p.text;
  const buttons = () => said().at(-1)!.reply_markup.inline_keyboard[0].map((b: { callback_data: string }) => b.callback_data) as string[];
  const tap = (data: string, over: object = {}, o: { secret?: boolean; self?: boolean } = {}) => {
    let r = auth(request(server.getApp()).post('/internal/telegram-callback'));
    if (o.secret !== false) r = r.set(LIFELINE_SECRET_HEADER, ensureLifelineIngressSecret(stateDir));
    if (o.self) r = r.set(LIFELINE_INGRESS_CALLER_HEADER, LIFELINE_INGRESS_CALLER_SERVER_SELF);
    return r.send({ callbackQueryId: `q${n++}`, data, fromUserId: OWNER, fromIsBot: false, chatId: OWNER, chatType: 'private', messageId: 70, ...over });
  };

  beforeEach(async () => {
    dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'report-ask-e2e-'))); stateDir = path.join(dir, '.instar');
    for (const d of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
    calls = []; left = []; n = 1; closed = false; people = 1;
    const feedbackFile = path.join(stateDir, 'feedback.json');
    fs.writeFileSync(feedbackFile, JSON.stringify([{ id: ID, type: 'feature', title: 'An invented title', description: 'Invented words for the collector.', agentName: 'e2e', instarVersion: '9.8.7', nodeVersion: 'v24.0.0', os: 'test', submittedAt: '2026-12-01T00:00:00Z', forwarded: false }]));
    const telegram = Object.create(TelegramAdapter.prototype) as TelegramAdapter;
    Object.assign(telegram, {
      config: { token: 'invented', chatId: String(GROUP), ownerUserId: OWNER }, outboundRelay: null,
      selectivity: { confirmsOperator: (topic: number, id: string) => topic === 7 && ['m1', 'm2'].includes(id) },
      apiCall: async (m: string, p: Record<string, unknown>) => { if (closed && m === 'sendMessage') throw new Error('403 forbidden'); calls.push({ m, p }); return { message_id: 70 }; },
    });
    relay = { connectionState: 'connected', publicKey: Buffer.from('cd'.repeat(32), 'hex'), on: () => {} };
    const { ReportTextOutbox } = await import('../../src/threadline/ReportTextOutbox.js');
    const feedbackConfig = { enabled: true, webhookUrl: 'https://reports.example.invalid/', feedbackFile }; // No such place exists, and without a decision nothing goes to an address by itself.
    const feedback = new FeedbackManager(feedbackConfig);
    outbox = new ReportTextOutbox({ stateDir, version: '9.9.9', receiver: () => COLLECTOR, maySend: () => true, report: (id) => feedback.get(id) });
    outbox.connect((_key: string, op: string, body: Record<string, unknown>) => { left.push({ op, ...body }); });
    server = new AgentServer({
      config: {
        projectName: 'report-ask', projectDir: dir, stateDir, port: 0, authToken: AUTH, developmentAgent: true, version: '9.9.9',
        sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5_000 },
        scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {}, monitoring: {}, feedback: feedbackConfig,
      } as unknown as InstarConfig,
      sessionManager: Object.assign(createMockSessionManager() as any, { on: () => undefined }), state: new StateManager(stateDir),
      feedback, telegram, reportTextOutbox: outbox, threadlineRelayClient: relay as never, reachablePeople: { count: () => people } as never,
    } as never);
  });
  afterEach(async () => { await server.stop(); SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/report-text-ask-alive.test.ts' }); });

  it('asks in the private chat, sends after the owner’s tap, says how it ended, and takes it back on a word', async () => {
    const asked = await ask();
    expect(asked.status, JSON.stringify(asked.body)).toBe(200);
    expect(asked.body.asked).toBe(true);
    expect(said().map((p) => p.chat_id)).toEqual([OWNER, OWNER]);
    expect(said()[0]).toMatchObject({ text: expect.stringContaining('Invented words for the collector.'), _formatMode: 'legacy-passthrough', link_preview_options: { is_disabled: true } });
    expect(left).toEqual([]);

    expect((await tap(buttons()[0])).body).toEqual({ ok: true, reportTextTap: true });
    expect(left).toMatchObject([{ op: 'report-text', reportId: ID, text: 'Invented words for the collector.', aiMayRead: true }]);
    expect(calls.find((c) => c.m === 'editMessageReplyMarkup')?.p).toMatchObject({ chat_id: OWNER, reply_markup: { inline_keyboard: [] } });
    expect((await look()).body).toMatchObject({ words: { state: 'sending' }, delivery: { text: 'Not sent by itself. What the owner approved stands under words.' } });

    outbox.receipt(COLLECTOR, { reportId: ID, digest: left[0].digest, state: 'kept' });
    await vi.waitFor(() => expect(said().at(-1)).toMatchObject({ chat_id: OWNER, text: `Report ${ID}: The words have arrived.` }));
    expect((await look()).body.words).toEqual({ state: 'kept', text: 'The words have arrived.' });

    expect((await back()).body.words.state).toBe('withdrawing');
    expect(left.at(-1)).toMatchObject({ op: 'report-text-withdraw', reportId: ID });
  });

  it('a tap that is not proven, not the owner’s or not in the private chat sends nothing', async () => {
    await ask();
    const yes = buttons()[0];
    await tap(yes, {}, { secret: false });
    await tap(yes, {}, { self: true });
    await tap(yes, { fromUserId: 1 });
    await tap(yes, { chatId: GROUP });
    expect(toast()).toBe('Only the owner can do this.');
    expect([left, outbox.list()]).toEqual([[], []]);
    await tap(buttons()[1]);
    expect(toast()).toBe('Not sent. It stays here.');
    expect([left, outbox.list()]).toEqual([[], []]);
  });

  it('asks only on the owner’s own fresh message, once for each', async () => {
    expect((await ask('someone-else')).body.error).toBe('owner-message-required');
    expect(calls).toEqual([]);
    expect((await ask('m1')).status).toBe(200);
    expect((await ask('m1')).body.error).toBe('owner-message-required');
    expect((await ask('m2')).status).toBe(200);
    expect((await request(server.getApp()).post(`/feedback/${ID}/ask-to-send`).send({})).status).toBe(401);
    expect((await ask('m1', 'nonsense')).status).toBe(400);
    expect((await back()).status).toBe(404);
  });

  it('says why when it cannot ask, and the same message can then be used again', async () => {
    relay.connectionState = 'disconnected';
    expect((await ask()).body).toEqual({ asked: false, message: expect.stringContaining('not the one that is connected') });
    relay.connectionState = 'connected'; people = 2;
    expect((await ask()).body.message).toContain('More people than you');
    people = 1; closed = true;
    const r = await ask();
    expect([r.status, r.body.asked]).toEqual([409, false]);
    expect(r.body.message).toContain('tap “Start”');
    closed = false;
    expect((await ask()).status).toBe(200);
    expect(left).toEqual([]);
  });
});
