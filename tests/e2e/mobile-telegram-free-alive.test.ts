/**
 * Feature-is-alive proof for pairing and push WITHOUT Telegram (docs/specs/mobile-native-
 * conversations.md §4.4, §4.7 — increment 3, and the spec's E2E): an AgentServer booted on a
 * development agent with NO Telegram and NO Slack. The operator unlocks the dashboard with the
 * PIN (a real operator session), a phone redeems a pairing link and is told to confirm on the
 * dashboard, the dashboard's operator-only route shows the code, the phone confirms with it
 * (`approvedVia: "dashboard-pin"`), registers for push, creates a conversation and sends a signed
 * message; the session's `app-reply.sh` answer is accepted, a push goes out for it, and history
 * shows both with `originVerified: "verified"` and the dashboard approval method.
 * Wiring integrity: the push service is the real one built on the production path; the app
 * conversation service's push hook delegates to it.
 */
import { describe, it, expect, afterAll, vi } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { markNewAgent, readDeliveredFirstResult } from '../../src/recommended/offerPrerequisites.js';
import { OnlineBackupWatch } from '../../src/monitoring/OnlineBackupWatch.js';
import { NO_BACKUP_TEXT } from '../../src/monitoring/NoOnlineBackupReminder.js';
import { wireReadMarkerStore } from '../../src/core/ConversationReadMarkersWiring.js';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { InitiativeTracker } from '../../src/core/InitiativeTracker.js';
import { createMockSessionManager, waitFor } from '../helpers/setup.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { InstarConfig } from '../../src/core/types.js';
import { canonicalString } from '../../src/core/MobileDeviceKeys.js';
import { createConversationBindAuth } from '../../src/core/conversationBindToken.js';
import { MobilePushService } from '../../src/core/MobilePush.js';
import { makeDevice } from '../helpers/mobileDevice.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import type { MachineKeyLookup, MachineSigner } from '../../src/core/AppRecordSignatures.js';
import { RecommendedServicesLedger } from '../../src/recommended/RecommendedServicesLedger.js';
import { reportVoiceUnreadable } from '../../src/core/VoiceTranscription.js';

const HOST = 'echo-notelegram-e2e.example.dev';
const PIN = '482913';
const servers: AgentServer[] = [];
const dirs: string[] = [];
const { privateKey: choiceKey } = crypto.generateKeyPairSync('ed25519');
const signer: MachineSigner = {
  machineId: () => 'm_e2e', signerKeyHash: () => 'h',
  sign: (p: string) => ({ machineId: 'm_e2e', signerKeyHash: 'h', sig: crypto.sign(null, Buffer.from(p), choiceKey).toString('base64') }) as ReturnType<MachineSigner['sign']>,
};
const choices = (stateDir: string, now?: () => Date) => new RecommendedServicesLedger({ stateDir, signer, now, keyLookup: (() => ({ status: 'unknown' })) as unknown as MachineKeyLookup });

afterAll(async () => {
  for (const s of servers) await s.stop();
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/mobile-telegram-free-alive.test.ts' });
});

/** With `restartIn`, the same agent starts again on what it saved. */
async function boot(telegram?: Record<string, unknown>, restartIn?: string) {
  const dir = restartIn ?? fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'notg-e2e-'));
  if (!restartIn) dirs.push(dir);
  const stateDir = path.join(dir, '.instar');
  for (const d of ['state/sessions', 'state/jobs', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
  if (!restartIn) {
    fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
    await new MachineIdentityManager(stateDir).generateIdentity({ name: 'e2e machine' });
  }
  const config = {
    projectName: 'notg-e2e', projectDir: dir, stateDir, port: 0, authToken: 'e2e-token', developmentAgent: true, dashboardPin: PIN,
    mobilePairing: { multiRoute: { enabled: false } },
    tunnel: { enabled: true, type: 'named', token: 'x', hostname: HOST },
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5_000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {},
    threadline: { ownerName: 'Justin' },
    recommendedServices: { offers: { enabled: false } }, // the first list has its own cases; here only the question after a problem
  } as unknown as InstarConfig;
  const sessionManager = createMockSessionManager() as any;
  sessionManager.on = () => undefined;
  const spawned: string[] = [];
  sessionManager.spawnInteractiveSession = async (message: string) => { spawned.push(message); return 'app-session-1'; };
  sessionManager.injectMessage = () => true;
  const tunnel = { lifecycleState: { lastState: 'active', activeProvider: 'cloudflare-named' }, url: `https://${HOST}`, on: () => undefined } as any;
  // No `telegram` option (the default): this agent has no Telegram.
  const readMarkers = wireReadMarkerStore({ stateDir, emitter: null, peerStreams: null, ownMachineId: null, report: () => undefined, removalEvidence: () => false });
  readMarkers.markCatchUpSettled();
  const server = new AgentServer({ config, readMarkers, sessionManager, state: new StateManager(stateDir), initiativeTracker: new InitiativeTracker(stateDir), tunnel, recommendedServicesLedger: choices(stateDir), ...(telegram ? { telegram: telegram as any } : {}) });
  servers.push(server);
  return { server, dir, stateDir, spawned };
}

describe('pairing and push without Telegram — production wiring', () => {
  it('the Telegram page diff is alive through production authentication and preserves late arrivals', async () => {
    const rows = [{ messageId: 1, topicId: 7, text: 'future-dated row', timestamp: '2099-01-01T00:00:00Z', fromUser: true, sessionName: null }];
    const { server } = await boot({ getOwnerUserId: () => 4242, getTopicHistory: () => rows });
    const read = (query: string) => request(server.getApp()).get(`/telegram/topics/7/messages?limit=50${query}`)
      .set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'notg-e2e');
    const baseline = await read('&knownRows=');
    expect(baseline.status).toBe(200);
    expect(baseline.body.messages).toHaveLength(1);
    expect(baseline.body.changeFeed.rowHashes).toHaveLength(1);
    const known = encodeURIComponent(baseline.body.changeFeed.rowHashes.join(','));
    const idle = await read(`&knownRows=${known}`);
    expect(idle.status).toBe(200);
    expect(idle.body.messages).toEqual([]);
    rows.push({ messageId: 2, topicId: 7, text: 'late arrival', timestamp: '2020-01-01T00:00:00Z', fromUser: true, sessionName: null });
    const changed = await read(`&knownRows=${known}`);
    expect(changed.status).toBe(200);
    expect(changed.body.messages.map((m: { text: string }) => m.text)).toEqual(['late arrival']);
    expect(changed.body.changeFeed.rowHashes).toHaveLength(2);
    expect((await request(server.getApp()).get('/telegram/topics/7/messages?knownRows=')).status).toBe(401);
  });

  it('pairs through the dashboard, chats, and pushes the reply on an agent with no Telegram', async () => {
    const { server, dir, stateDir, spawned } = await boot();
    const app = server.getApp();
    const mp = server.mobilePairing!;
    // Wiring integrity: real components, no Telegram anywhere.
    expect(mp).not.toBeNull();
    expect(mp.nativeOn).toBe(true);
    expect(mp.deps.ownerDM).toBeTypeOf('function'); // built, but it has no adapter to send through
    expect(mp.deps.telegramOwnerPresent!()).toBe(false);
    expect(mp.approvalPath()).toBe('dashboard');
    expect(mp.push).toBeInstanceOf(MobilePushService);
    expect(server.appConversations!.pushHook).toBeTypeOf('function');

    mp.deps.fetchFn = (async (url: string) => {
      const u = new URL(url);
      const r = await request(app).get(u.pathname + u.search).set('Host', HOST);
      return { ok: r.status === 200, status: r.status, json: async () => r.body } as unknown as Response;
    }) as unknown as typeof fetch;
    const auth = (q: request.Test) => q.set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'notg-e2e');

    // 1. The operator unlocks the dashboard with the PIN: a real operator session.
    const unlock = await request(app).post('/dashboard/unlock').send({ pin: PIN });
    expect(unlock.status).toBe(200);
    const session = unlock.body.operatorSessionToken as string;
    expect(session).toBeTruthy();

    // 2. Mint a link; the phone redeems and is told to confirm on the dashboard.
    const m = await auth(request(app).post('/mobile/pairing-codes')).send({});
    expect(m.status).toBe(200);
    const dev = makeDevice();
    const r = await request(app).post('/mobile/pairing-codes/redeem').set('Host', HOST).send({ code: m.body.code, deviceName: 'e2e phone', devicePublicKey: dev.publicKey, codeFormats: ['word'] });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ status: 'pending', approval: 'dashboard', codeFormat: 'word' });
    const deviceId = r.body.deviceId as string;

    // 3. The code is on the dashboard only behind the operator session.
    expect((await auth(request(app).get('/mobile/pairing-approvals'))).status).toBe(403);
    const approvals = await auth(request(app).get('/mobile/pairing-approvals')).set('X-Instar-Operator-Session', session);
    expect(approvals.status).toBe(200);
    expect(approvals.body.approvals).toHaveLength(1);
    const code = approvals.body.approvals[0].code as string;
    expect(code).toMatch(/^[A-Z]{4,6}-\d{4}$/); // mobile-pairing-word-code: the opted-in phone gets a word code

    let lastTime = 0;
    const send = (method: 'GET' | 'POST', p: string, body?: unknown) => {
      const raw = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
      lastTime = Math.max(Date.now(), lastTime + 1);
      const time = String(lastTime);
      const sig = dev.sign(canonicalString(deviceId, HOST, method, p, time, raw));
      const q = method === 'GET' ? request(app).get(p) : request(app).post(p).set('Content-Type', 'application/json');
      q.set('X-Instar-Device', deviceId).set('X-Instar-Device-Time', time).set('X-Instar-Device-Sig', sig);
      return raw ? q.send(raw.toString()) : q;
    };
    expect((await send('POST', '/mobile/device/confirm', { code: code.toLowerCase() })).body.status).toBe('active');
    expect(mp.devices.get(deviceId)!.approvedVia).toBe('dashboard-pin');
    expect(mp.keyLedger!.rows().find((row) => row.type === 'activation')).toMatchObject({ approvedVia: 'dashboard-pin' });

    // 4. The phone registers for push through the real route.
    const reg = await send('POST', '/mobile/device/push', { token: 'c'.repeat(64), environment: 'sandbox', notifyTokenHash: 'd'.repeat(64), revision: 1 });
    expect(reg.status).toBe(200);

    // The production push service has no APNs key in this throwaway vault. Swap in one with a
    // recording transport over the SAME device registry, so the real hook → service → APNs path
    // is exercised end to end (the hook reads `pairing.push` at call time).
    const apns: Array<Record<string, any>> = [];
    const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    mp.push = new MobilePushService({
      stateDir, registry: mp.devices, agentId: 'notg-e2e', agentName: 'Notg-e2e', machineId: 'local', enabled: () => true,
      credentials: () => ({ keyPem: privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(), keyId: 'K1', teamId: 'T1' }),
      transport: async (_env, _token, _headers, body) => { apns.push(JSON.parse(body)); return { status: 200 }; },
    });

    markNewAgent(stateDir);
    // 5. Create a conversation, send a signed message, the session answers.
    const created = await send('POST', '/mobile/conversations', { title: 'Plans', requestId: `${Date.now()}-${crypto.randomUUID()}` });
    expect(created.status).toBe(200);
    const key = created.body.conversationKey as string;
    const sent = await send('POST', `/mobile/chat/app/${key}`, { text: 'What is on for Saturday?', requestId: `${Date.now()}-${crypto.randomUUID()}` });
    expect(sent.status).toBe(200);
    expect(spawned).toHaveLength(1);
    const alias = Number(/\[app:(-\d+) /.exec(spawned[0]!)![1]);
    expect(spawned[0]).toContain('(📱 signed)] What is on for Saturday?');
    const token = createConversationBindAuth(stateDir).mint('app-session-1', [alias]);
    const reply = await auth(request(app).post('/app/session-reply')).set('X-Instar-Bind-Token', token)
      .send({ conversationId: alias, text: 'Saturday is the farmers market at nine.' });
    expect(reply.status).toBe(200);

    // 6. The reply produced exactly one push naming the conversation, without its text.
    await new Promise((res) => setTimeout(res, 50));
    expect(apns).toHaveLength(1);
    expect(apns[0]!.aps.alert.body).toBe('New reply');
    expect(apns[0]!.instar).toMatchObject({ kind: 'reply', conversationKey: key, deviceId });
    expect(JSON.stringify(apns[0])).not.toContain('farmers market');

    // 7. History shows both, the operator message verified with the dashboard approval method.
    const hist = await send('GET', `/mobile/chat/app/${key}/messages`);
    expect(hist.status).toBe(200);
    expect(hist.body.messages.map((x: { role: string }) => x.role)).toEqual(['operator', 'agent']);
    expect(hist.body.messages[0].originVerified).toBe('verified');
    expect(hist.body.messages[0].originApprovedVia).toBe('dashboard-pin');
    // Only the signed owner display report for the bound reply counts.
    const mark = { ref: 'app:' + key, id: reply.body.eventId, atMs: Date.parse(hist.body.messages[1].at) };
    expect(readDeliveredFirstResult(stateDir)).toBeNull();
    await auth(request(app).post('/mobile/conversations/read?reader=owner')).send({ marks: [mark] }).expect(200);
    for (const id of ['missing', hist.body.messages[0].eventId]) {
      await send('POST', '/mobile/conversations/read', { marks: [{ ...mark, id }] });
      expect(readDeliveredFirstResult(stateDir)).toBeNull();
    }
    const shown = await send('POST', '/mobile/conversations/read', { marks: [mark] });
    expect(shown.body.results[0].ok).toBe(true);
    expect(readDeliveredFirstResult(stateDir)).toMatchObject({ carrier: 'app', conversationKey: key, messageId: reply.body.messageId });
    const destinationModule = '../../src/server/appServiceOffers.js';
    const { appOfferDestination, sendAppOwnerNotice } = await import(destinationModule);
    const svc = server.appConversations!;
    const destination = () => appOfferDestination(svc, mp);
    const target = destination()!;
    const receipt = target.send('The garden list is ready.', 'garden');
    expect(receipt).toBeTruthy();
    // Only the owner's own words are read for an offer, never the agent's reply or the list itself.
    const typed = svc.store.browseMessages(key, null, 20).messages.filter(m => m.role === 'operator');
    expect(typed.length).toBeGreaterThan(0);
    expect(target.ownMessages()).toEqual({ texts: typed.map(m => m.text), newest: typed.at(-1)!.eventId });
    expect(destination()!.send('The garden list is ready.', 'garden')).toBe(receipt);
    expect(svc.store.browseMessages(key, null, 10).messages.filter(m => m.messageId === receipt)).toHaveLength(1);
    const grants = vi.spyOn(mp.grants, 'all').mockReturnValue({ guest: { ownerConversations: true } } as never);
    expect(destination()).toBeNull();
    expect(target.send('Another list', 'more')).toBeNull();
    expect(target.ownMessages()).toBeNull();
    expect(sendAppOwnerNotice(svc, mp, 'garden', 'The garden has no spare key.')).toBeNull(); // never into a shared chat
    grants.mockRestore();
    // The same owner hears that the agent has no online backup: once, in the newest chat they wrote in, with a push.
    const empty = await send('POST', '/mobile/conversations', { title: 'Nobody wrote here', requestId: `${Date.now()}-${crypto.randomUUID()}` });
    expect(empty.status).toBe(200);
    const day = 86_400_000; let now = Date.now();
    const watch = new OnlineBackupWatch({ projectDir: dir, stateDir, gitBackup: undefined, speaks: () => true, now: () => now,
      send: async (words, episode) => { const appMessageId = sendAppOwnerNotice(svc, mp, episode, words); if (!appMessageId) throw new Error('nowhere'); return { appMessageId }; } });
    const toPhones = vi.spyOn(mp.push, 'onAppReply');
    await watch.tick();
    now += 4 * day; await watch.tick();
    now += day; await watch.tick();
    const reminders = (k: string) => svc.store.browseMessages(k, null, 50).messages.filter(x => x.text === NO_BACKUP_TEXT);
    expect(reminders(key)).toHaveLength(1);
    expect(reminders(empty.body.conversationKey)).toHaveLength(0);
    expect(toPhones.mock.calls).toEqual([[key, reminders(key)[0]!.messageId, false]]); // like any answer; it says how to answer, so a muted chat rings too
    toPhones.mockRestore();
    // The next week the owner has written in the other chat last: it goes there, and a repeat of the same notice adds nothing.
    const other = empty.body.conversationKey as string;
    svc.store.append({ kind: 'message', role: 'operator', conversationKey: other, messageId: 'garden-question', eventId: 'garden-question', text: 'And the beans?', at: new Date(Date.now() + 1_000).toISOString(), machineId: svc.deps.machineId() });
    now += 7 * day; await watch.tick();
    expect(reminders(other)).toHaveLength(1);
    expect(reminders(key)).toHaveLength(1);
    const announced = vi.spyOn(svc, 'onAgentReplyAppended');
    const twice = [1, 2].map(() => sendAppOwnerNotice(svc, mp, 'garden', 'The garden has no spare key.'));
    expect(twice[0]).toBe(twice[1]);
    expect(svc.store.browseMessages(other, null, 50).messages.filter(x => x.messageId === twice[0])).toHaveLength(1);
    expect(announced.mock.calls).toEqual([[other, twice[0]]]); // one push asked for
    // While another machine takes over, this one still serves the chat but no longer speaks in it.
    const lease = vi.spyOn(svc.deps, 'holdsLease').mockReturnValue(false);
    const served = vi.spyOn(svc, 'serves').mockReturnValue(true);
    expect(sendAppOwnerNotice(svc, mp, 'garden-later', 'The garden still has no spare key.')).toBeNull();
    expect(announced).toHaveBeenCalledTimes(1);
    served.mockRestore(); lease.mockRestore(); announced.mockRestore();

    // 8. The owner said no to a service, then meets the problem it fixes: after the next start the
    // question stands once in the private conversation, through the server's own wiring, and the no stands.
    const voice = 'voice-transcription';
    // Nothing reads voice notes here, whatever the computer that runs this has installed.
    for (const name of ['GROQ_API_KEY', 'OPENAI_API_KEY', 'INSTAR_WHISPER_MODEL']) vi.stubEnv(name, '');
    vi.stubEnv('XDG_DATA_HOME', path.join(dir, 'no-models'));
    choices(stateDir, () => new Date(Date.now() - 1000)).recordNo({ service: voice, shutdown: 'none', reason: 'cost', origin: 'first-offer' });
    reportVoiceUnreadable('app');
    expect(choices(stateDir).reofferRows('owner').map(row => row.state)).toEqual(['event']);
    servers.splice(servers.indexOf(server), 1);
    await server.stop();
    const again = await boot(undefined, dir);
    const asked = () => choices(stateDir).reofferRows('owner').filter(row => row.state === 'offered');
    await waitFor(() => asked().length > 0, 5_000);
    expect(asked()).toHaveLength(1);
    const questions = again.server.appConversations!.store.browseMessages(key, null, 20).messages.filter(m => m.text?.includes('Please write it to me, or say "set up voice notes"'));
    expect(questions.map(m => m.messageId)).toEqual([asked()[0]!.messageId]);
    expect(choices(stateDir).effective(voice).choice).toBe('no');

    // 9. Such a question arrived, its record was lost, and the owner said no again: the next start records the
    // delivery, so the rest period holds, and asks nothing.
    const vault = 'bitwarden';
    const book = choices(stateDir, () => new Date(Date.now() - 1000));
    book.recordNo({ service: vault, shutdown: 'none', reason: 'cost', origin: 'first-offer' });
    const problem = book.recordReofferEvent({ service: vault, owner: 'owner', kind: 'secret-lost', evidenceRef: 'start' });
    book.recordReofferPending(problem);
    const arrived = appOfferDestination(again.server.appConversations!, again.server.mobilePairing!)!.send('A question about the vault.', 'reoffer-' + problem.eventId);
    expect(arrived).toBeTruthy();
    choices(stateDir).recordNo({ service: vault, shutdown: 'none', reason: 'cost', origin: 'owner-surface' });
    servers.splice(servers.indexOf(again.server), 1);
    await again.server.stop();
    const third = await boot(undefined, dir);
    await waitFor(() => asked().some(row => row.service === vault), 5_000);
    expect(asked().find(row => row.service === vault)!.messageId).toBe(arrived);
    const later = third.server.appConversations!.store.browseMessages(key, null, 50).messages.map(m => m.text ?? '');
    expect(later.filter(text => text.includes('You said no to'))).toEqual([]);
    expect(later.filter(text => text.includes('say "set up voice notes"'))).toHaveLength(1);
    vi.unstubAllEnvs();
  });

  it('keeps the Telegram path when a Telegram adapter knows its owner (the production owner check)', async () => {
    // A stub adapter whose getOwnerUserId() returns a number: the production check wired in
    // AgentServer (telegramOwnerPresent) must see the owner and send the code to the private chat.
    const dms: string[] = [];
    const telegram = {
      getOwnerUserId: () => 4242,
      sendOwnerDMWithButton: async (text: string) => { dms.push(text); return 99; },
      createAttentionItem: async () => undefined,
    };
    const { server } = await boot(telegram);
    const app = server.getApp();
    const mp = server.mobilePairing!;
    expect(mp.nativeOn).toBe(true);
    expect(mp.deps.telegramOwnerPresent!()).toBe(true);
    expect(mp.approvalPath()).toBe('telegram');
    mp.deps.fetchFn = (async (url: string) => {
      const u = new URL(url);
      const r = await request(app).get(u.pathname + u.search).set('Host', HOST);
      return { ok: r.status === 200, status: r.status, json: async () => r.body } as unknown as Response;
    }) as unknown as typeof fetch;
    const m = await request(app).post('/mobile/pairing-codes').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'notg-e2e').send({});
    expect(m.status).toBe(200);
    const r = await request(app).post('/mobile/pairing-codes/redeem').set('Host', HOST).send({ code: m.body.code, deviceName: 'tg phone', devicePublicKey: makeDevice().publicKey });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ status: 'pending', approval: 'telegram' });
    expect(dms).toHaveLength(1);
    expect(dms[0]).toMatch(/is \d{3} \d{3}\./);
    // Nothing waits on the dashboard for a Telegram-path phone.
    const unlock = await request(app).post('/dashboard/unlock').send({ pin: PIN });
    const approvals = await request(app).get('/mobile/pairing-approvals').set('Authorization', 'Bearer e2e-token').set('X-Instar-AgentId', 'notg-e2e').set('X-Instar-Operator-Session', unlock.body.operatorSessionToken);
    expect(approvals.body).toEqual({ approval: 'telegram', approvals: [] });
  });
});
