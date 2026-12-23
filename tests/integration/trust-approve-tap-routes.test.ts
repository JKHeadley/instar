/**
 * Tier-2 integration: decision 5 amendment, Change B over HTTP. A pull request call asks; its card is posted in a topic
 * with one Approve button; the owner's tap, forwarded by the lifeline, admits that exact call once. A forward the
 * lifeline did not prove, the server's own re-forward, an incomplete one and another person's tap admit nothing.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ensureLifelineIngressSecret, LIFELINE_SECRET_HEADER, LIFELINE_INGRESS_CALLER_HEADER, LIFELINE_INGRESS_CALLER_SERVER_SELF } from '../../src/core/LifelineIngressSecret.js';
import { AdaptiveTrust } from '../../src/core/AdaptiveTrust.js';
import { ExternalOperationGate, AUTONOMY_PROFILES } from '../../src/core/ExternalOperationGate.js';
import { createTrustJourneyRuntime, type TrustAccountPathRuntime } from '../../src/core/trustJourney/TrustJourneyRuntime.js';
import { acceptanceStatement } from '../../src/core/trustJourney/accountPath.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';

const AUTH = 'tj-tap-token';
const OWNER = 555001;
const GROUP = -100555;
const MERGE = 'mcp__codex_apps__github__merge_pull_request';
let tmp: string; let stateDir: string; let app: express.Express; let runtime: TrustAccountPathRuntime;
let calls: Array<{ m: string; p: Record<string, any> }>; let n: number;

function boot(tap?: boolean) {
  calls = [];
  // The real adapter methods over a recorded Bot API.
  const tg = Object.create(TelegramAdapter.prototype) as TelegramAdapter;
  Object.assign(tg, {
    config: { chatId: String(GROUP), ownerUserId: OWNER }, topicSpace: () => ({ mainChatId: String(GROUP) }),
    apiCall: async (m: string, p: Record<string, unknown>) => { calls.push({ m, p }); return { message_id: 700 + calls.length }; },
    onTopicMessage: () => {}, logInboundMessage: () => {}, dispatchAgentMessageHook: async () => false, isAuthorizedSender: () => true,
    sendToTopic: async () => ({}), getLifelineTopicId: () => 3, stop: async () => {},
  });
  const trust = new AdaptiveTrust({ stateDir });
  let imported = false;
  runtime = createTrustJourneyRuntime({
    stateDir, configPath: path.join(stateDir, 'config.json'), runtimeConfig: tap === undefined ? {} : { trustJourney: { telegramApproveTap: tap } }, installationId: 'tj', machineId: 'm1',
    adaptiveTrust: trust, autonomyManager: null, trustRecovery: null, slack: null, slackOwnerUserId: () => null, holdsLease: () => true,
    telegram: { getOwnerUserId: () => OWNER, sendOwnerDirect: (text, replyTo) => tg.sendOwnerApproval(text, replyTo), sendTopicCard: (t, text, o) => tg.sendTopicCard(t, text, o), topicForCaller: () => null },
    legacyImport: { gateEnabled: true, gateServices: ['legacysvc'], readOnlyServices: [], logServices: () => [], mcpServers: () => [], alreadyImported: () => imported, markImported: () => { imported = true; return true; } },
  });
  tg.onTrustAccountPathTap = (t, verified) => runtime.tap(t, verified);
  const ctx = {
    config: { projectName: 'tj', projectDir: tmp, stateDir, port: 0, authToken: AUTH, sessions: {} as never, scheduler: {} as never },
    sessionManager: { listRunningSessions: () => [] }, state: { getJobState: () => null, getSession: () => null, queryEvents: () => [] },
    telegram: tg, adaptiveTrust: trust, trustAccountPath: runtime, startTime: new Date(),
    operationGate: new ExternalOperationGate({ stateDir, autonomyDefaults: AUTONOMY_PROFILES.collaborative, services: {}, readOnlyServices: [] }),
  } as unknown as RouteContext;
  app = express(); app.use(express.json()); app.use('/', createRoutes(ctx));
}

beforeEach(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tj-tap-routes-'));
  stateDir = path.join(tmp, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
  n = 1;
  ProcessIntegrity.reset(); ProcessIntegrity.initialize('1.3.500', null);
  boot();
  await runtime.importLegacyAndWriteFallback();
});
afterEach(() => { ProcessIntegrity.reset(); SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/integration/trust-approve-tap-routes.test.ts' }); });

const evaluate = (tool_name: string, tool_input: Record<string, unknown>) => request(app).post('/operations/evaluate').set('Authorization', `Bearer ${AUTH}`)
  .send({ service: 'codex_apps', mutability: 'modify', reversibility: 'irreversible', description: 'x', itemCount: 1, tool_name, tool_input });
const accept = async () => {
  const uniqueKey = `tg-update:${n++}`;
  expect(await runtime.ingest({ receiptId: uniqueKey, uniqueKey, adapter: 'telegram', senderId: String(OWNER), chatId: String(OWNER), chatType: 'private', messageId: '9000',
    text: acceptanceStatement({ adapter: 'telegram', accountId: String(OWNER), installationId: 'tj' }), senderIsBot: false, forwarded: false, receivedAt: new Date().toISOString(), receivedBy: 'self' })).toBe('acceptance-recorded');
};
function tap(over: Record<string, unknown> = {}, o: { secret?: boolean; self?: boolean } = {}) {
  const req = runtime.store.allRequests()[0];
  let r = request(app).post('/internal/telegram-callback').set('Authorization', `Bearer ${AUTH}`);
  if (o.secret !== false) r = r.set(LIFELINE_SECRET_HEADER, ensureLifelineIngressSecret(stateDir));
  if (o.self) r = r.set(LIFELINE_INGRESS_CALLER_HEADER, LIFELINE_INGRESS_CALLER_SERVER_SELF);
  return r.send({ callbackQueryId: `q${n++}`, data: `tj:a:${req.code}`, fromUserId: OWNER, fromIsBot: false, chatId: GROUP, chatType: 'supergroup', messageId: Number(req.cardMessageId), ...over });
}
const toast = () => calls.filter((c) => c.m === 'answerCallbackQuery').at(-1)?.p.text as string | undefined;
const input = { repository_full_name: 'JKHeadley/instar', pr_number: 12 };

describe('the Approve tap over HTTP', () => {
  it('a refused stranger\'s tap, then the owner\'s: the exact call runs once, a second or changed call asks again', async () => {
    await accept();
    expect((await evaluate(MERGE, input)).body.action).toBe('ask');
    const card = calls.find((c) => c.p.reply_markup)!;
    expect(card.p).toMatchObject({ chat_id: String(GROUP) });
    expect(card.p.text).toContain('Merge pull request #12 on JKHeadley/instar.');
    expect((await tap({ fromUserId: 42 })).status).toBe(200);
    expect(toast()).toBe('Only the owner can approve this.');
    expect(runtime.store.openRequests()).toHaveLength(1);
    expect((await tap()).body).toEqual({ ok: true, trustTap: true });
    expect(toast()).toBe('Approved.');
    expect((await evaluate(MERGE, { ...input, pr_number: 13 })).body.action).toBe('ask');
    expect((await evaluate(MERGE, input)).body).toMatchObject({ action: 'proceed', trust: { verdict: 'proceed-once' } });
    expect((await evaluate(MERGE, input)).body.action).toBe('ask');
  });

  it('an unproven, server-self, bot or incomplete forward approves nothing', async () => {
    await accept(); await evaluate(MERGE, input);
    await tap({}, { secret: false });
    await tap({}, { self: true });
    await tap({ fromIsBot: true });
    for (const missing of ['fromUserId', 'chatId', 'chatType', 'messageId']) await tap({ [missing]: undefined });
    expect(runtime.store.openRequests()).toHaveLength(1);
    expect((await evaluate(MERGE, input)).body.action).toBe('ask');
  });

  it('switched off: the card is typed and private, and a tap gets the fixed answer', async () => {
    boot(false);
    await runtime.importLegacyAndWriteFallback(); await accept(); await evaluate(MERGE, input);
    expect(calls.some((c) => c.p.reply_markup)).toBe(false);
    await tap({ chatId: OWNER, chatType: 'private' });
    expect(toast()).toBe('This button is not turned on. Send approve and the code to me in our private chat instead.');
    expect(runtime.store.openRequests()).toHaveLength(1);
  });
});
