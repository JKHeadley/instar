// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * Tier-3 E2E "feature is alive" test for the Work Board (docs/specs/work-board-asks.md §4–§7).
 *
 * Boots the REAL AgentServer on the production init path: once with no runtime (the feature is
 * off: every route answers an honest 503), and once with a REAL WorkBoardRuntime over a real
 * CoherenceJournal, the real ReplicatedRecordEmitter and the real ReplicatedPeerStreamReader.
 * Then one card's whole life through the real routes: proposed by the agent, a tap refused for
 * the agent's token, approved with the PIN, handed to the agent, asked and answered, evidenced,
 * claimed, confirmed, reopened; a stale tap refused; and a restart (a fresh index from the
 * journal, across a rotation) that still shows the approval.
 */
import { feedbackLink, feedbackRepo, secondLink, report } from '../fixtures/feedbackCardRepo.js';
import { describe, it, expect, afterAll, vi } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { InstarConfig } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';
import { GitStateManager } from '../../src/core/GitStateManager.js';
import { gitPush } from '../../src/commands/git.js';
import { CoherenceJournal, type JournalKind } from '../../src/core/CoherenceJournal.js';
import { ReplicatedKindRegistry } from '../../src/core/ReplicatedRecordEnvelope.js';
import { ReplicatedRecordEmitter } from '../../src/core/ReplicatedRecordEmitter.js';
import { ReplicatedPeerStreamReader } from '../../src/core/ReplicatedPeerStreamReader.js';
import { HybridLogicalClock } from '../../src/core/HybridLogicalClock.js';
import { WORK_CARD_KIND_REGISTRATION, WORK_CARD_RECORD_KIND, WORK_BOARD_STORE_KEY, sha256Hex, type UnionEntry } from '../../src/core/WorkCardStore.js';
import { WorkBoardRuntime } from '../../src/core/WorkBoardRuntime.js';
import { IntentReads } from '../../src/intentAlignment/IntentReads.js';
import { workCardJournalFiles } from '../../src/core/BackupManager.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { ensureLifelineIngressSecret, LIFELINE_SECRET_HEADER } from '../../src/core/LifelineIngressSecret.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { deviceKeyHashOf, identityKeyLookup, loadMachineSigner, signReceipt } from '../../src/core/AppRecordSignatures.js';
import { MobileDeviceKeyLedger } from '../../src/core/MobileDeviceKeyLedger.js';
import { canonicalString } from '../../src/core/MobileDeviceKeys.js';
import { presenceMessage } from '../../src/server/mobileConsoleTicket.js';
import { markApproverForTest } from '../../src/server/mobileApprover.js';
import { makeDevice } from '../helpers/mobileDevice.js';

// Only one case sets this: a computer that allows too few processes, whatever computer runs the test.
const ceiling = vi.hoisted(() => ({ low: false }));
vi.mock('../../src/core/ProcessCeilingCheck.js', async (original) => {
  const real = await original<typeof import('../../src/core/ProcessCeilingCheck.js')>();
  return { ...real, evaluateProcessCeiling: (input: Parameters<typeof real.evaluateProcessCeiling>[0]) => real.evaluateProcessCeiling(
    ceiling.low ? { ...input, platform: 'darwin', effective: 100, plistCeilings: [], plistPresent: true } : input) };
});

const AUTH = 'test-e2e-work-board';
const PIN = '482913';
const tmpDirs: string[] = [];

function mkConfig(enabled: boolean): { config: InstarConfig; stateDir: string } {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'work-board-alive-e2e-')); tmpDirs.push(tmpDir);
  const stateDir = path.join(tmpDir, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'e2e', agentName: 'E2E' }));
  const config = {
    projectName: 'e2e', projectDir: tmpDir, stateDir, port: 0, authToken: AUTH, dashboardPin: PIN, requestTimeoutMs: 10000, version: '0.0.0',
    workBoard: { enabled },
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], monitoring: {}, updates: {},
  } as unknown as InstarConfig;
  return { config, stateDir };
}
const sm = () => ({ listRunningSessions: () => [], getSession: () => null }) as never;
const auth = () => ({ Authorization: `Bearer ${AUTH}` });

afterAll(() => { for (const d of tmpDirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/work-board-alive.test.ts' }); });

interface Rig { runtime: WorkBoardRuntime; journal: CoherenceJournal; lines: Array<{ key: string; id: string; text: string }>; briefs: string[]; conversations: Set<string>; removed: string[] }

function mkRuntime(stateDir: string, opts: { rotateBytes?: number } = {}): Rig {
  const reg = new ReplicatedKindRegistry(); reg.register(WORK_CARD_KIND_REGISTRATION);
  const journal = new CoherenceJournal({
    stateDir, machineId: 'm1', flushIntervalMs: 1_000_000,
    ...(opts.rotateBytes ? { retention: { [WORK_CARD_RECORD_KIND]: { maxFileBytes: opts.rotateBytes, rotateKeep: 0 } } } : {}),
  } as never);
  journal.open(); journal.setReplicatedKindRegistry(reg);
  let t = Date.parse('2026-11-12T20:00:00Z');
  const emitter = new ReplicatedRecordEmitter({ journal, clock: new HybridLogicalClock({ node: 'm1', now: () => (t += 1000) }), registry: reg, origin: 'm1', stores: () => ({ [WORK_BOARD_STORE_KEY]: { enabled: true } }), loadWitness: () => undefined });
  const streams = new ReplicatedPeerStreamReader({ stateDir, registry: reg, selfMachineId: 'm1', autoRebuild: false });
  const lines: Rig['lines'] = []; const briefs: string[] = []; const conversations = new Set<string>(); const removed: string[] = [];
  const runtime = new WorkBoardRuntime({
    // The rig stamps records with its own clock; the runtime reads the same clock, so no record ever looks days old
    // to the holder's quiet rule (agent-work-cards-default §3) while the test runs at wall-clock time.
    now: () => t,
    machineId: 'm1', enabled: () => true, rawSettings: () => ({}), saveSettings: () => true,
    emit: (k, b) => { const r = emitter.emit(WORK_BOARD_STORE_KEY, k, b); journal.flush(); return { outcome: r.outcome, ...(r.seq !== undefined ? { seq: r.seq } : {}), ...(r.hlc ? { hlc: r.hlc } : {}) }; },
    awaitDurable: async () => { journal.flush(); },
    loadUnion: () => {
      journal.flush();
      const out: UnionEntry[] = [];
      for (const byOrigin of streams.loadAllOriginRecords(WORK_BOARD_STORE_KEY).values()) for (const r of byOrigin) out.push({ data: { ...r.data, recordKey: r.envelope.recordKey, hlc: r.envelope.hlc, op: r.envelope.op, origin: r.origin }, origin: r.origin });
      return out;
    },
    journalBytes: () => 0,
    conversation: {
      create: (_id, key) => { conversations.add(key); }, exists: (key) => conversations.has(key),
      appendSystemLine: (key, id, text) => { if (!lines.some((l) => l.id === id)) lines.push({ key, id, text }); },
      remove: (key) => { conversations.delete(key); removed.push(key); },
      serves: () => true, aliasFor: () => 7, hasLiveSession: () => false,
      dispatchSystem: async (input) => { briefs.push(input.text); return { outcome: 'spawned' }; },
      injectLive: () => false, attachment: () => null, lastPersonMessageAt: () => null,
    },
    relayReady: () => true, capacityProbe: () => ({ ok: true }),
    ownerPersonKey: () => 'owner', displayName: () => 'Justin', timezone: () => 'America/Los_Angeles',
    detectCredential: (text) => (/sk-ant-[A-Za-z0-9]{10,}/.test(text) ? 'anthropic-api-key' : null),
    ledgerNote: () => {}, degradation: () => {}, leaseHolder: () => 'm1',
  });
  return { runtime, journal, lines, briefs, conversations, removed };
}

describe('Work Board E2E (feature is alive)', () => {
  it('keeps the card open until Mac joins Web and iPhone on main and then closes without a tap', () => {
    const { stateDir } = mkConfig(true);
    const rig = mkRuntime(stateDir);
    rig.runtime.start();
    try {
      const repo = feedbackRepo(stateDir);
      const svc = rig.runtime.svc;
      const need = 'Show labels on tabs.';
      const made = svc.createCard({ kind: 'agent', server: true }, {
        title: 'Tab labels', need, links: [secondLink, feedbackLink], outward: false,
        requester: { personKey: 'owner', isOwner: true }, requestTextHash: sha256Hex(need),
        doneWhen: [{ id: 'fix', text: 'Check the labels', certify: 'agent-may-certify' }],
      });
      if (!made.ok) throw new Error(made.error);
      const id = made.cardId;
      const evidence = () => svc.addEvidence({ kind: 'agent' }, id, { itemId: 'fix', text: 'Reviewed the tabs.' });
      const full = report(id).replace('2.4 | 2.4', '2.9 | 2.10').replace('tests/tabs.test.ts', 'Review only');
      repo.publish(full, undefined, full.replace(/^\| Mac .+$/m, ''));
      repo.writeSecondDraft(full);
      expect(evidence()).toMatchObject({ ok: true, message: expect.stringMatching(/DF-8766.*Mac/) });
      expect(svc.view(id)!.card).toMatchObject({ done: false, evidence: [expect.objectContaining({ itemId: 'fix' })], requestApproved: true });
      repo.publish(full, undefined, full);
      expect(evidence().ok).toBe(true);
      expect(svc.view(id)!.card).toMatchObject({ done: true, needsConfirm: false, taps: [] });
      expect(rig.lines).toEqual([]);
    } finally {
      vi.unstubAllEnvs();
      rig.runtime.stop();
      rig.journal.close();
    }
  }, 30_000);

  it('with the feature off every route answers an honest 503', async () => {
    const { config, stateDir } = mkConfig(false);
    const server = new AgentServer({ config, sessionManager: sm(), state: new StateManager(stateDir) });
    await server.start();
    try {
      for (const [m, p] of [['get', '/work-board'], ['get', '/work-board/cards/wc_0123456789abcdef'], ['post', '/work-board/cards'], ['post', '/work-board/cards/wc_0123456789abcdef/tap'], ['post', '/work-board/settings']] as const) {
        const r = await (request(server.getApp()) as unknown as Record<string, (p: string) => request.Test>)[m](p).set(auth()).send({});
        expect(r.status, `${m} ${p}`).toBe(503);
        expect(r.body.error).toBe('work-board-disabled');
      }
    } finally { await server.stop(); }
  });

  it('an everyday card is approved by the owner\'s Telegram tap on the booted server, and the approval hands it over', async () => {
    const { config, stateDir } = mkConfig(true);
    const rig = mkRuntime(stateDir);
    rig.runtime.start();
    const calls: Array<{ m: string; p: Record<string, unknown> }> = [];
    const telegram = Object.create(TelegramAdapter.prototype) as TelegramAdapter;
    Object.assign(telegram, {
      config: { chatId: '-100555' }, getOwnerUserId: () => 777, getChatId: () => '-100555', isAuthorizedSender: () => true, onTopicMessage: () => {}, logInboundMessage: () => {}, stop: async () => {},
      apiCall: async (m: string, body: Record<string, unknown>) => { calls.push({ m, p: body }); return {}; },
    });
    (config as unknown as { messaging: unknown[] }).messaging = [{ type: 'telegram', enabled: true, config: { chatId: '-100555' } }];
    const server = new AgentServer({ config, sessionManager: sm(), state: new StateManager(stateDir), telegram, workBoard: () => rig.runtime, workBoardLate: { ledgerNote: null, ownerPersonKey: null, displayName: null } });
    await server.start();
    try {
      const app = server.getApp();
      const made = await request(app).post('/work-board/cards').set(auth()).send({ title: 'Restart the test machine', need: 'It is stuck.', doneWhen: [{ id: 'd1', text: 'It answers', certify: 'agent-may-certify' }], outward: true, act: 'restart', recommendation: 'Yes.', whyYou: 'It stops a running test.' });
      expect(made.status, JSON.stringify(made.body)).toBe(201);
      const { cardId } = made.body as { cardId: string };
      const { workCardButtons } = await import('../../src/server/workCardTelegramTap.js');
      const data = workCardButtons(rig.runtime.svc.view(cardId), false, 42)[0].data;
      const tap = (n: string) => request(app).post('/internal/telegram-callback').set(auth()).set(LIFELINE_SECRET_HEADER, ensureLifelineIngressSecret(stateDir))
        .send({ callbackQueryId: n, data, fromUserId: 777, fromIsBot: false, chatId: -100555, chatType: 'supergroup', topicId: 42, messageId: 9 });
      const r = await tap('q1');
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      expect(r.body.workCardTap).toBe(true);
      expect(calls[0]).toMatchObject({ m: 'answerCallbackQuery', p: { text: 'Approved. The work can start.' } });
      const card = (await request(app).get(`/work-board/cards/${cardId}`).set(auth())).body.card as { approved: boolean; act: string };
      expect(card).toMatchObject({ approved: true, act: 'restart' });
      await rig.runtime.controller.tick();
      expect(rig.briefs.length).toBeGreaterThan(0);
      // The same tap delivered again has no second effect.
      expect((await tap('q1')).body.deduped).toBe(true);
      expect(rig.runtime.svc.view(cardId)!.card.taps).toHaveLength(1);
    } finally { await server.stop(); rig.runtime.stop(); rig.journal.close(); }
  });

  it('a copy goes to an address nobody can check only while the owner\'s yes stands, through the route and from the command line, also when the agent is stopped', async () => {
    const { config, stateDir } = mkConfig(true);
    const root = path.dirname(stateDir);
    const gitIn = (...args: string[]) => SafeGitExecutor.run(args, { cwd: root, operation: 'tests/e2e/work-board-alive.test.ts' }).trim();
    const shed = path.join(root, 'made-up', 'shed.git');
    fs.mkdirSync(path.dirname(shed));
    gitIn('init', '-q', '--bare', '-b', 'main', shed);
    // A made-up ssh that runs Git's own receiving end in the test folder: nothing goes over a network.
    fs.writeFileSync(path.join(root, 'ssh.sh'), `for last; do :; done; cd '${root}' && eval "$last"\n`);
    vi.stubEnv('GIT_SSH_COMMAND', `sh '${path.join(root, 'ssh.sh')}'`);
    vi.stubEnv('GIT_SSH_VARIANT', 'simple');
    const remote = 'git@github.com:made-up/shed.git';
    // What the made-up service answers a stranger: 404 tells nothing, 401 asks for a sign-in, 503 is no answer now.
    let answers = 404;
    const real = fetch;
    vi.stubGlobal('fetch', async (...a: Parameters<typeof fetch>) => (String(a[0]).startsWith('https://github.com/made-up/') ? new Response('', { status: answers }) : real(...a)));
    Object.assign(config, { git: { enabled: true, branch: 'main', remote } });
    const copy = new GitStateManager(stateDir); copy.init();
    const rig = mkRuntime(stateDir); rig.runtime.start();
    const server = new AgentServer({ config, sessionManager: sm(), state: new StateManager(stateDir), workBoard: () => rig.runtime, workBoardLate: { ledgerNote: null, ownerPersonKey: null, displayName: null } });
    await server.start();
    let running = true;
    const app = server.getApp();
    const port = (server as unknown as { server: { address(): { port: number } } }).server.address().port;
    // The command reads the whole configuration, which wants an agent program: one of its own, so that none has to be installed here.
    const program = path.join(root, 'claude');
    fs.writeFileSync(program, '#!/bin/sh\nexit 1\n', { mode: 0o755 });
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port, projectName: 'e2e', agentName: 'E2E', authToken: AUTH, sessions: { framework: 'claude-code', claudePath: program }, git: { enabled: true, branch: 'main', remote } }));
    let n = 0;
    /** Something new to send, one try, and whether it arrived. */
    const arrives = async (send: () => Promise<unknown>) => {
      fs.writeFileSync(path.join(stateDir, 'MEMORY.md'), `${++n}\n`);
      copy.commit(`save ${n}`);
      await send();
      const here = SafeGitExecutor.run(['rev-parse', 'HEAD'], { cwd: stateDir, operation: 'tests/e2e/work-board-alive.test.ts' }).trim();
      return gitIn('--git-dir', shed, 'for-each-ref', '--format=%(objectname)').includes(here);
    };
    const route = () => request(app).post('/git/push').set(auth()).send({ force: true });
    const said: string[] = [];
    const log = vi.spyOn(console, 'log').mockImplementation((...a) => { said.push(a.join(' ')); });
    const exit = vi.spyOn(process, 'exit').mockImplementation(() => { throw new Error('exit'); });
    const command = () => gitPush({ dir: root, confirm: true }).catch((e: Error) => { if (e.message !== 'exit') throw e; });
    const tap = async (body: Record<string, unknown>) => {
      const c = rig.runtime.svc.view(cardId)!.card;
      const r = await request(app).post(`/work-board/cards/${cardId}/tap`).set(auth()).send({ pin: PIN, materialHash: c.materialHash, titleHash: sha256Hex(c.title), ...body });
      expect(r.status, JSON.stringify(r.body)).toBe(200);
    };
    let cardId = '';
    try {
      expect(await arrives(route)).toBe(false);
      expect((await route()).body.error).toContain('the owner decides');
      expect(rig.runtime.svc.cardIds()).toHaveLength(1);
      cardId = rig.runtime.svc.cardIds()[0];
      expect(await arrives(command)).toBe(false);
      await tap({ action: 'approve' });
      expect(rig.runtime.svc.view(cardId)!.status).toBe('done');
      expect(rig.briefs).toHaveLength(0); // a yes starts no session
      expect(await arrives(route)).toBe(true);
      expect(await arrives(command)).toBe(true);
      expect((await request(app).post('/git/push').set(auth()).send({ force: true, to: 'git@garden-barn:shed.git' })).status).toBe(409);
      await tap({ action: 'reopen', claimId: rig.runtime.svc.view(cardId)!.card.currentClaim!.id });
      for (answers of [401, 503, 404]) {
        expect(await arrives(route)).toBe(false);
        expect(await arrives(command)).toBe(false);
      }
      await tap({ action: 'approve' });
      expect(await arrives(route)).toBe(true);
      await tap({ action: 'hold' });
      await server.stop(); running = false;
      expect(await arrives(command)).toBe(false);
      expect(said.at(-1)).toContain('their answer cannot be read right now');
    } finally {
      log.mockRestore(); exit.mockRestore(); vi.unstubAllEnvs(); vi.unstubAllGlobals();
      if (running) await server.stop();
      rig.runtime.stop(); rig.journal.close();
    }
  });

  it('signed in once with the PIN, or from the owner\'s phone, everyday cards need no PIN; the proof opens nothing else and ends with the PIN, the phone and the clock', async () => {
    const { config, stateDir } = mkConfig(true);
    const HOST = 'everyday-cards-e2e.example.dev';
    Object.assign(config, { developmentAgent: true, mobilePairing: { multiRoute: { enabled: false } }, tunnel: { enabled: true, type: 'named', token: 'x', hostname: HOST }, threadline: { ownerName: 'Sam' } });
    await new MachineIdentityManager(stateDir).generateIdentity({ name: 'e2e machine' });
    const rig = mkRuntime(stateDir); rig.runtime.start();
    const tunnel = { lifecycleState: { lastState: 'active', activeProvider: 'cloudflare-named' }, url: `https://${HOST}`, on: () => undefined } as never;
    // Before the server: its stores keep the clock they find when they are made.
    const real = Date.now.bind(Date); let ahead = 0;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => real() + ahead);
    const server = new AgentServer({ config, sessionManager: { ...(sm() as object), on: () => undefined } as never, state: new StateManager(stateDir), tunnel, workBoard: () => rig.runtime, workBoardLate: { ledgerNote: null, ownerPersonKey: null, displayName: null } });
    const app = server.getApp();
    try {
      const approve = async (headers: Record<string, string>, over: Record<string, unknown> = {}) => {
        const made = await request(app).post('/work-board/cards').set(auth()).send({ title: 'Tidy the list', need: 'Internal clean-up.', doneWhen: [{ id: 'd1', text: 'List tidy' }], outward: false, recommendation: 'Do it.', whyYou: 'It is your list.', ...over });
        expect(made.status, JSON.stringify(made.body)).toBe(201);
        return request(app).post(`/work-board/cards/${made.body.cardId}/tap`).set(auth()).set(headers).send({ action: 'approve', materialHash: made.body.card.materialHash, titleHash: made.body.card.titleHash });
      };
      const unlocked = await request(app).post('/dashboard/unlock').send({ pin: PIN });
      expect(unlocked.status, JSON.stringify(unlocked.body)).toBe(200);
      const byPin = { 'X-Instar-Operator-Session': unlocked.body.operatorSessionToken as string };
      expect((await approve(byPin)).body.card).toMatchObject({ approved: true, taps: [{ by: { proof: 'console PIN' } }] });
      expect((await approve(byPin)).status).toBe(200);
      expect((await approve(byPin, { outward: true })).body).toMatchObject({ error: 'person-required', proof: 'pin', why: 'outward' });
      expect((await approve({})).body).toMatchObject({ error: 'person-required', proof: 'sign-in' });

      // The owner's phone: Face ID signs, the ticket is redeemed once, and the page gets a proof of its own.
      const pairing = server.mobilePairing!; const dev = makeDevice(); const presence = makeDevice();
      const pending = pairing.devices.createPending({ deviceName: 'phone', label: null, publicKey: dev.publicKey, host: HOST });
      if (!pending.ok) throw new Error('pairing');
      const phoneId = pending.device.id;
      pairing.devices.applyConfirm(phoneId, { ok: true });
      markApproverForTest(pairing, phoneId, presence.publicKey);
      let t = Date.now();
      const send = (p: string, body: unknown) => {
        const raw = JSON.stringify(body); const time = String(++t);
        return request(app).post(p).set('Host', HOST).set('Content-Type', 'application/json').set('X-Instar-Device', phoneId).set('X-Instar-Device-Time', time)
          .set('X-Instar-Device-Sig', dev.sign(canonicalString(phoneId, HOST, 'POST', p, time, Buffer.from(raw)))).send(raw);
      };
      const signIn = async () => {
        const challenge = (await send('/mobile/console-ticket/challenge', {})).body.challenge as string;
        const minted = await send('/mobile/console-ticket', { challenge, presenceSig: presence.sign(presenceMessage(phoneId, HOST, challenge)) });
        expect(minted.status, JSON.stringify(minted.body)).toBe(200);
        const r = await request(app).post('/dashboard/console-ticket').set('Host', HOST).send({ ticket: minted.body.ticket });
        expect(r.body.operatorSessionToken).toBeUndefined();
        return { 'X-Instar-Everyday-Proof': r.body.everydayProof?.token as string };
      };
      const byPhone = await signIn();
      expect((await approve(byPhone)).body.card).toMatchObject({ approved: true, taps: [{ by: { proof: 'phone' } }] });
      expect((await approve(byPhone, { outward: true })).status).toBe(403);
      // It is no operator session: the header of the PIN sign-in does not take it.
      expect((await approve({ 'X-Instar-Operator-Session': byPhone['X-Instar-Everyday-Proof'] })).status).toBe(401);

      // 15 minutes from the sign-in, not renewed by the taps above.
      ahead = 15 * 60_000 + 1_000;
      for (const h of [byPin, byPhone]) expect((await approve(h)).body.error).toBe('operator-session-expired');
      t = Date.now();
      const again = await signIn();
      expect((await approve(again)).status).toBe(200);
      config.dashboardPin = '771144';
      for (const h of [byPin, again]) expect((await approve(h)).status).toBe(401);
      const last = await signIn();
      pairing.devices.revoke(phoneId);
      expect((await approve(last)).status).toBe(401);
    } finally { clock.mockRestore(); await server.stop(); rig.runtime.stop(); rig.journal.close(); }
  });

  it('a signed member can pass a card only while both people retain conversation access', async () => {
    const { config, stateDir } = mkConfig(true);
    const host = 'card-team.example.test';
    Object.assign(config, { developmentAgent: true, mobilePairing: { multiRoute: { enabled: false } },
      tunnel: { enabled: true, type: 'named', token: 'x', hostname: host } });
    await new MachineIdentityManager(stateDir).generateIdentity({ name: 'board fixture' });
    const rig = mkRuntime(stateDir); rig.runtime.start();
    const tunnel = { lifecycleState: { lastState: 'active', activeProvider: 'cloudflare-named' }, url: 'https://' + host, on: () => undefined } as never;
    const sessionManager = { ...(sm() as object), on: () => undefined,
      memoryPrivacyStatus: () => ({ enabled: true, sandboxReady: true, ownerUserId: 'owner' }) } as never;
    const server = new AgentServer({ config, sessionManager, state: new StateManager(stateDir), tunnel,
      workBoard: () => rig.runtime, workBoardLate: { ledgerNote: null, ownerPersonKey: null, displayName: null } });
    try {
      const pairing = server.mobilePairing!;
      const signer = loadMachineSigner(stateDir)!;
      pairing.keyLedger ??= new MobileDeviceKeyLedger({ stateDir, signer, keyLookup: identityKeyLookup(stateDir) });
      const pair = (userId?: string) => {
        const dev = makeDevice();
        const pending = pairing.devices.createPending({ deviceName: 'phone', label: null, host, publicKey: dev.publicKey,
          ...(userId ? { role: 'team' as const, userId } : {}) });
        if (!pending.ok) throw new Error('pairing');
        const id = pending.device.id;
        pairing.devices.applyConfirm(id, { ok: true });
        pairing.keyLedger!.recordActivation(pairing.devices.get(id)!, 'telegram-dm', new Date().toISOString());
        return { id, dev };
      };
      const owner = pair();
      const log = pairing.teamLog()!;
      const svc = rig.runtime.svc;
      const made = svc.createCard({ kind: 'agent' }, { title: 'Pack the samples', need: 'Choose packaging',
        doneWhen: [{ id: 'd1', text: 'Packed' }], outward: true, recommendation: 'Use foam.', whyYou: 'You know the sizes.' });
      if (!made.ok) throw new Error('create');
      const ref = made.conversationKey;
      const keyHash = deviceKeyHashOf(owner.dev.publicKey);
      log.appendMachineEvents([{ type: 'phone-bind', keyHash, deviceId: owner.id, boundTo: 'owner' }]);
      // Seed verified team rows. The board must resolve each person and grant again on every request.
      for (const personKey of ['reader-a', 'reader-b']) {
        const body = JSON.stringify({ events: [
          ...(personKey === 'reader-a' ? [{ type: 'team-on' }, { type: 'owner-pin', personKey: 'owner' }] : []),
          { type: 'person-add', personKey, name: personKey, role: 'member' }, { type: 'grant', personKey, ref, access: 'read' },
        ] });
        const receivedAt = new Date().toISOString();
        const timeMs = String(Date.parse(receivedAt));
        const pathWithQuery = '/mobile/team/invites';
        const signedOrigin = { deviceId: owner.id, host, method: 'POST' as const, pathWithQuery, timeMs, keyHash,
          publicKey: owner.dev.publicKey, bodyB64: Buffer.from(body).toString('base64'), bodySha256: sha256Hex(body),
          sig: owner.dev.sign(canonicalString(owner.id, host, 'POST', pathWithQuery, timeMs, Buffer.from(body))) };
        log.appendSignedRequest({ receivedAt, signedOrigin, receipt: signReceipt(signer, signedOrigin, receivedAt) });
        expect(pairing.teamStanding(personKey)?.tier).toBe('member');
        expect(log.grantOf(personKey, ref)).toBe('read');
      }
      const first = pair('reader-a'), second = pair('reader-b');
      const path = '/mobile/work-board/cards/' + made.cardId + '/owner';
      let tick = Date.now();
      const pass = (phone: typeof owner, previous: string | null, to: unknown) => {
        const body = JSON.stringify({ previous, to });
        const time = String(++tick);
        return request(server.getApp()).post(path).set('Host', host).set('Content-Type', 'application/json')
          .set('X-Instar-Device', phone.id).set('X-Instar-Device-Time', time)
          .set('X-Instar-Device-Sig', phone.dev.sign(canonicalString(phone.id, host, 'POST', path, time, Buffer.from(body)))).send(body);
      };
      const start = await pass(owner, null, { personKey: 'reader-a' });
      expect(start.status).toBe(200);
      const moved = await pass(first, start.body.recordId, { personKey: 'reader-b' });
      expect(moved.status).toBe(200);
      expect(svc.assignment(made.cardId)).toMatchObject({ id: moved.body.recordId, to: { personKey: 'reader-b' },
        by: { kind: 'person', personKey: 'reader-a', isOwner: false, proof: 'device' } });
      const count = svc.totalRecords();
      log.appendMachineEvents([{ type: 'lower', personKey: 'reader-a', ref }]);
      const denied = await pass(second, moved.body.recordId, { personKey: 'reader-a' });
      expect(denied.status).toBe(403);
      expect(denied.body.error).toBe('owner-access-required');
      expect(svc.totalRecords()).toBe(count);
      log.appendMachineEvents([{ type: 'lower', personKey: 'reader-b', ref }]);
      const hidden = await pass(second, moved.body.recordId, 'agent');
      expect(hidden.status).toBe(404);
      expect(hidden.body).toEqual({ error: 'not-found' });
      expect(svc.totalRecords()).toBe(count);
    } finally { await server.stop(); rig.runtime.stop(); rig.journal.close(); }
  });

  it('a card proposed, approved, briefed, asked, evidenced, finished and reopened through the real routes', async () => {
    const { config, stateDir } = mkConfig(true);
    const rig = mkRuntime(stateDir);
    rig.runtime.start();
    const late = { ledgerNote: null, ownerPersonKey: null, displayName: null };
    const server = new AgentServer({ config, sessionManager: sm(), state: new StateManager(stateDir), workBoard: () => rig.runtime, workBoardLate: late });
    await server.start();
    const app = server.getApp();
    try {
      expect((await request(app).get('/work-board')).status).toBe(401);

      // The agent proposes a card.
      // Without a recommendation and why-you, the agent's ASK is refused (work-board-cards-appear §2); an inward agent-work
      // card asks nothing and needs neither (agent-work-cards-default §1): it is accepted and reads `not-started`.
      const bare = await request(app).post('/work-board/cards').set(auth()).send({ title: 'Pick a venue', need: 'Choose one of three venues for the retreat.', doneWhen: [{ id: 'd1', text: 'Venue booked' }], outward: true });
      expect(bare.status).toBe(400);
      expect(bare.body.error).toBe('recommendation-required');
      const inward = await request(app).post('/work-board/cards').set(auth()).send({ title: 'Tidy the venue list', need: 'Internal clean-up.', doneWhen: [{ id: 'd1', text: 'List tidy', certify: 'agent-may-certify' }], outward: false });
      expect(inward.status, JSON.stringify(inward.body)).toBe(201);
      expect(inward.body.card.status).toBe('not-started');
      expect(inward.body.card.agentWork).toBe(true);
      const created = await request(app).post('/work-board/cards').set(auth()).send({ title: 'Pick a venue', need: 'Choose one of three venues for the retreat.', doneWhen: [{ id: 'd1', text: 'Venue booked' }], outward: true, recommendation: 'The lake house: closest for everyone.', whyYou: 'Only you know the budget.', covers: ['plan:INI-1'], source: { conversationKey: 'telegram:42', messageId: 'original-1' } });
      expect(created.status, JSON.stringify(created.body)).toBe(201);
      expect(created.body.card.whyYou).toBe('Only you know the budget.');
      expect(created.body.card.covers).toEqual(['plan:INI-1']);
      const id = created.body.cardId as string;
      expect(id).toMatch(/^wc_[0-9a-f]{16}$/);
      expect(created.body.card.status).toBe('needs-approval');
      expect(rig.conversations.has(created.body.conversationKey)).toBe(true);
      const linked = await request(app).get('/work-board').query({ forConversation: created.body.conversationKey }).set(auth()).expect(200);
      expect(linked.body).toEqual({ cardId: id, conversationKey: created.body.conversationKey });

      // The source projection is mounted on the actual production server, not a test-only route.
      const source = await request(app).get('/work-board?sourceConversationKey=telegram%3A42').set(auth());
      expect(source.status).toBe(200); expect(source.body.total).toBe(1);
      expect(source.body.cards.map((c: { id: string }) => c.id)).toEqual([id]);
      expect(source.body.nextPage).toBeNull();
      const otherSource = await request(app).get('/work-board?sourceConversationKey=telegram%3A4').set(auth());
      expect(otherSource.status).toBe(200); expect(otherSource.body.cards).toEqual([]);

      const assigned = await request(app).post(`/work-board/cards/${id}/records`).set(auth()).send({ kind: 'owner', previous: null, to: 'owner', pin: PIN });
      expect(assigned.status).toBe(200);
      const owned = await request(app).get(`/work-board/cards/${id}`).set(auth());
      expect(owned.body.card).toMatchObject({ ownerRevision: assigned.body.recordId, cardOwner: { personKey: expect.any(String) }, approved: false });

      // It is in the owner's first lane, and nothing was handed over.
      const board = await request(app).get('/work-board').set(auth());
      expect(board.status).toBe(200);
      expect(board.body.lanes[0].lane).toBe('waiting-on-you');
      expect(board.body.lanes[0].cards.map((c: { id: string }) => c.id)).toEqual([id]);
      // The request review finds the card on this page too.
      const reads = new IntentReads({ getLocal: async () => ({ status: board.status, body: board.body }), repo: 'JKHeadley/instar', devicesOf: () => [], documentsIn: () => [], documentTitle: () => null });
      expect((await reads.surface('work-board')).items).toContainEqual({ id, title: 'Pick a venue' });
      expect(board.body.waitingOnYou).toBe(1);
      expect(board.body.myBoard.sections[0]).toMatchObject({ reason: 'approval', words: 'Waiting for your approval', cardIds: [id], notStarted: 1 });
      await rig.runtime.controller.tick();
      expect(rig.briefs).toHaveLength(0);

      // The agent's token cannot tap; a wrong PIN cannot either.
      const hash = created.body.card.materialHash as string;
      const noPin = await request(app).post(`/work-board/cards/${id}/tap`).set(auth()).send({ action: 'approve', materialHash: hash });
      expect(noPin.status).toBe(403); expect(noPin.body.error).toBe('person-required');
      const badPin = await request(app).post(`/work-board/cards/${id}/tap`).set(auth()).send({ action: 'approve', materialHash: hash, pin: '000000' });
      expect(badPin.status).toBe(403);
      // The agent cannot write a tap or a pickup record through the records route.
      for (const kind of ['tap', 'dispatching', 'dispatched', 'policy']) {
        const r = await request(app).post(`/work-board/cards/${id}/records`).set(auth()).send({ kind, action: 'approve', materialHash: hash });
        expect(r.status, kind).toBe(400); expect(r.body.error).toBe('record-kind-not-allowed');
      }

      // A stale approval is refused; the current one starts the card.
      const stale = await request(app).post(`/work-board/cards/${id}/tap`).set(auth()).send({ action: 'approve', materialHash: 'f'.repeat(64), titleHash: created.body.card.titleHash, pin: PIN });
      expect(stale.status).toBe(409); expect(stale.body.error).toBe('stale-card');
      const approved = await request(app).post(`/work-board/cards/${id}/tap`).set(auth()).send({ action: 'approve', materialHash: hash, titleHash: created.body.card.titleHash, pin: PIN });
      expect(approved.status).toBe(200);
      expect(approved.body.card.approved).toBe(true);
      expect(rig.lines.some((l) => /^Work board: approved by .+ · /.test(l.text))).toBe(true);

      // The pickup hands a pointer brief to the session.
      await rig.runtime.controller.tick(); await rig.runtime.controller.tick();
      expect(rig.briefs).toHaveLength(1);
      expect(rig.briefs[0]).toContain(`GET /work-board/cards/${id}`);
      expect(rig.briefs[0]).not.toContain('Choose one of three venues');

      // Ask and answer.
      const asked = await request(app).post(`/work-board/cards/${id}/records`).set(auth()).send({ kind: 'waiting-on', principal: { personKey: 'owner' }, question: { text: 'Which venue?', options: ['A', 'B'] } });
      expect(asked.status).toBe(200);
      const answered = await request(app).post(`/work-board/cards/${id}/tap`).set(auth()).send({ action: 'answer', questionId: asked.body.questionId, answer: 'B', titleHash: created.body.card.titleHash, pin: PIN });
      expect(answered.status).toBe(200);
      await rig.runtime.controller.tick();
      expect(rig.briefs).toHaveLength(2);

      // A credential in evidence is refused at the door.
      const leaked = await request(app).post(`/work-board/cards/${id}/records`).set(auth()).send({ kind: 'evidence', itemId: 'd1', text: 'key sk-ant-abcdefghijklmnop' });
      expect(leaked.status).toBe(422); expect(leaked.body.error).toBe('credential-refused');

      const waitPath = `/work-board/cards/${inward.body.cardId}`;
      const link = await request(app).post(`${waitPath}/records`).set(auth()).send({ kind: 'blocked-by', blockerCardId: id });
      expect(link.status).toBe(200);
      const waitingFor = async () => (await request(app).get(waitPath).set(auth())).body.card.blockedBy;
      expect(await waitingFor()).toEqual([{ cardId: id, title: created.body.card.title }]);

      // Evidence, claim, confirm.
      const ev = await request(app).post(`/work-board/cards/${id}/records`).set(auth()).send({ kind: 'evidence', itemId: 'd1', text: 'Booked venue B, confirmation 4471' });
      expect(ev.status).toBe(200);
      const claim = await request(app).post(`/work-board/cards/${id}/records`).set(auth()).send({ kind: 'claimed-done' });
      expect(claim.status).toBe(200); expect(claim.body.needsConfirm).toBe(true);
      const card1 = await request(app).get(`/work-board/cards/${id}`).set(auth());
      expect(card1.body.card.status).toBe('claims-done');
      const confirmed = await request(app).post(`/work-board/cards/${id}/tap`).set(auth()).send({ action: 'confirm-done', claimId: claim.body.claimId, materialHash: hash, titleHash: created.body.card.titleHash, pin: PIN });
      expect(confirmed.status).toBe(200);
      expect(confirmed.body.card.status).toBe('done');
      expect(await waitingFor()).toBeUndefined();
      expect(confirmed.body.card.blocks).toBeUndefined();

      // The agent cannot unfinish it; the owner reopens it.
      const sneaky = await request(app).post(`/work-board/cards/${id}/records`).set(auth()).send({ kind: 'edited', need: 'Changed after the fact' });
      expect(sneaky.status).toBe(409); expect(sneaky.body.error).toBe('reopen-required');
      const reopened = await request(app).post(`/work-board/cards/${id}/tap`).set(auth()).send({ action: 'reopen', claimId: claim.body.claimId, pin: PIN });
      expect(reopened.status).toBe(200);
      expect(reopened.body.card.status).not.toBe('done');
      expect(await waitingFor()).toEqual([{ cardId: id, title: created.body.card.title }]);

      // An unknown card does not exist.
      expect((await request(app).get('/work-board/cards/wc_ffffffffffffffff').set(auth())).status).toBe(404);

      // Settings: a preview needs no PIN; a change does; a mistyped name is refused.
      const preview = await request(app).post('/work-board/settings').set(auth()).send({ preview: true, policy: 'outward-only' });
      expect(preview.status).toBe(200); expect(typeof preview.body.wouldStart).toBe('number');
      expect((await request(app).post('/work-board/settings').set(auth()).send({ policy: 'outward-only' })).status).toBe(403);
      const typo = await request(app).post('/work-board/settings').set(auth()).send({ softOpenCard: 5, pin: PIN });
      expect(typo.status).toBe(400); expect(typo.body.field).toBe('softOpenCard');
      // A policy sent with one bad setting changes nothing at all.
      const mixed = await request(app).post('/work-board/settings').set(auth()).send({ policy: 'outward-only', softOpenCards: 0, pin: PIN });
      expect(mixed.status).toBe(400);
      expect((await request(app).get('/work-board').set(auth())).body.policy).toBe('every-agent-card');
      // A permitting tap must name the title the person saw.
      const noTitle = await request(app).post(`/work-board/cards/${id}/tap`).set(auth()).send({ action: 'approve', materialHash: hash, pin: PIN });
      expect(noTitle.status).toBe(400); expect(noTitle.body.error).toBe('title-hash-required');
      const pol = await request(app).post('/work-board/settings').set(auth()).send({ policy: 'outward-only', pin: PIN });
      // A looser policy is a raise: the PIN is not the person's proof (trust-journey decision 4).
      expect(pol.status).toBe(403); expect(pol.body.error).toBe('operator-approval-required');
      expect((await request(app).get('/work-board').set(auth())).body.policy).toBe('every-agent-card');

      // Graduation: readable, nothing due on day 0, and the agent cannot write a record through /records.
      const grad = await request(app).get('/work-board/graduation').set(auth());
      expect(grad.status).toBe(200); expect(grad.body.due).toEqual([]); expect(grad.body.current.decision).toBe('measured');
      const pass = await request(app).post('/work-board/graduation/pass').set(auth()).send({});
      expect(pass.status).toBe(200); expect(pass.body.written).toEqual([]);
      expect((await request(app).post(`/work-board/cards/${id}/records`).set(auth()).send({ kind: 'graduation', day: 7 })).status).toBe(400);

      // The capability index knows the board.
      const caps = await request(app).get('/capabilities').set(auth());
      expect(JSON.stringify(caps.body)).toContain('/work-board');

      // The journal file is what the backup would include.
      rig.journal.flush();
      expect(workCardJournalFiles(stateDir).some((f) => f.endsWith('.work-card-record.jsonl'))).toBe(true);
    } finally { rig.runtime.stop(); await server.stop(); rig.journal.close(); }
  });

  it('a notice at the start that cannot be written leaves the server running and one line in the log', async () => {
    const { config, stateDir } = mkConfig(false);
    const telegram = Object.assign(Object.create(TelegramAdapter.prototype) as TelegramAdapter, {
      config: { chatId: '-100555' }, onTopicMessage: () => {}, stop: async () => {}, createAttentionItem: async () => { throw new Error('the list is read-only'); },
    });
    const uncaught: unknown[] = []; const note = (e: unknown) => { uncaught.push(e); };
    const warn = vi.spyOn(console, 'warn'); process.on('unhandledRejection', note); ceiling.low = true;
    let server: AgentServer | undefined;
    try {
      server = new AgentServer({ config, sessionManager: sm(), state: new StateManager(stateDir), telegram });
      await server.start();
      expect((await request(server.getApp()).get('/work-board').set(auth())).body.error).toBe('work-board-disabled');
      const lines = warn.mock.calls.map((c) => c.join(' ')).filter((l) => l.startsWith('[attention]'));
      expect(lines).toEqual(['[attention] the process-ceiling notice could not be written: the list is read-only']);
      expect(uncaught).toEqual([]);
    } finally { ceiling.low = false; process.off('unhandledRejection', note); warn.mockRestore(); await server?.stop(); }
  });

  it('three everyday tasks named in one Telegram message are approved by one tap on the booted server and handed over', async () => {
    const { config, stateDir } = mkConfig(true); const rig = mkRuntime(stateDir); rig.runtime.start();
    const origin = 'https://agent.example-tunnel.dev'; const toasts: unknown[] = []; const sent: Array<{ text: string; buttons: Array<{ text: string; data: string }> }> = [];
    const telegram = Object.create(TelegramAdapter.prototype) as TelegramAdapter;
    Object.assign(telegram, {
      outboundRelay: null, // as the real adapter starts: this machine sends by itself, so the message may carry a button
      config: { chatId: '-100555' }, getOwnerUserId: () => 777, getChatId: () => '-100555', isAuthorizedSender: () => true, onTopicMessage: () => {}, logInboundMessage: () => {}, getSessionForTopic: () => null, getTopicHistory: () => [], stop: async () => {},
      apiCall: async (m: string, body: Record<string, unknown>) => { if (m === 'answerCallbackQuery') toasts.push(body.text); return {}; },
      sendToTopic: async (topicId: number, text: string, o?: { inlineButtons?: Array<{ text: string; data: string }> }) => { sent.push({ text, buttons: o?.inlineButtons ?? [] }); return { messageId: 9, topicId }; },
    });
    (config as unknown as { messaging: unknown[] }).messaging = [{ type: 'telegram', enabled: true, config: { chatId: '-100555' } }];
    const server = new AgentServer({ config, sessionManager: { ...(sm() as object), clearInjectionTracker: () => undefined } as never, state: new StateManager(stateDir), telegram, tunnel: { url: origin, on: () => {} } as never, workBoard: () => rig.runtime, workBoardLate: { ledgerNote: null, ownerPersonKey: null, displayName: null } });
    await server.start();
    try {
      const app = server.getApp(); const ids: string[] = [];
      for (const title of ['Water the beds', 'Mow the lawn', 'Paint the fence']) {
        const made = await request(app).post('/work-board/cards').set(auth()).send({ title, need: 'It is part of the garden work.', doneWhen: [{ id: 'd1', text: 'Done', certify: 'agent-may-certify' }], outward: false, act: 'work', recommendation: 'Yes.', whyYou: 'It is your garden.' });
        expect(made.status, JSON.stringify(made.body)).toBe(201); ids.push(made.body.cardId);
      }
      const links = ids.map((id) => `${origin}/dashboard/console/#/work/board?card=${id}`);
      const r = await request(app).post('/telegram/reply/42').set(auth()).send({ text: `The garden work:\n${links.join('\n')}` });
      expect(r.status, JSON.stringify(r.body)).toBe(200); expect(sent[0].buttons.map((b) => b.text)).toEqual(['Approve these 3']);
      const text = sent[0].text; const entities = links.map((l) => ({ type: 'url', offset: text.indexOf(l), length: l.length }));
      const tapped = await request(app).post('/internal/telegram-callback').set(auth()).set(LIFELINE_SECRET_HEADER, ensureLifelineIngressSecret(stateDir))
        .send({ callbackQueryId: 'q7', data: sent[0].buttons[0].data, fromUserId: 777, fromIsBot: false, chatId: -100555, chatType: 'supergroup', topicId: 42, messageId: 9, card: { text, entities } });
      expect(tapped.body.workCardTap).toBe(true); expect(toasts).toEqual(['All 3 are approved. The work can start.']);
      for (const id of ids) expect((await request(app).get(`/work-board/cards/${id}`).set(auth())).body.card).toMatchObject({ approved: true });
      await rig.runtime.controller.tick(); expect(rig.briefs.length).toBeGreaterThan(0);
    } finally { await server.stop(); rig.runtime.stop(); rig.journal.close(); }
  });

  it('an approval that sits in a rotated archive still counts after a restart', async () => {
    const { stateDir } = mkConfig(true);
    const a = mkRuntime(stateDir, { rotateBytes: 1500 });
    a.runtime.start();
    const svc = a.runtime.svc;
    const owner = { kind: 'person' as const, personKey: 'owner', proof: 'pin' as const, isOwner: true };
    const c = svc.createCard({ kind: 'agent' }, { title: 'Rotation card', need: 'x'.repeat(600), doneWhen: [{ id: 'd1', text: 'done' }], outward: false });
    if (!c.ok) throw new Error('create');
    const tap = svc.tap(owner, c.cardId, { action: 'approve', materialHash: svc.view(c.cardId)!.card.materialHash });
    expect(tap.ok).toBe(true);
    // Push the approval into an archive with unrelated records.
    for (let i = 0; i < 12; i++) svc.createCard({ kind: 'agent' }, { title: `Filler ${i}`, need: 'y'.repeat(700), doneWhen: [{ id: 'd1', text: 'done' }], outward: false });
    a.journal.flush();
    a.runtime.stop(); a.journal.close();
    const archives = fs.readdirSync(path.join(stateDir, 'state', 'coherence-journal')).filter((n) => new RegExp(`\\.${WORK_CARD_RECORD_KIND}\\.\\d+\\.jsonl$`).test(n));
    expect(archives.length).toBeGreaterThan(0);

    const b = mkRuntime(stateDir, { rotateBytes: 1500 });
    b.runtime.start();
    try {
      const v = b.runtime.svc.view(c.cardId);
      expect(v).not.toBeNull();
      expect(v!.card.approvalValid).toBe(true);
      expect(b.runtime.svc.cardIds().length).toBe(13);
      // Live file and every archive are in the backup's list.
      const onDisk = fs.readdirSync(path.join(stateDir, 'state', 'coherence-journal')).filter((n) => n.includes(`.${WORK_CARD_RECORD_KIND}.`));
      expect(workCardJournalFiles(stateDir).length).toBe(onDisk.length);
      expect(onDisk.length).toBeGreaterThan(archives.length);
    } finally { b.runtime.stop(); b.journal.close(); }
  });
});

// The kind constant is a real journal kind (compile-time check).
const _kind: JournalKind = WORK_CARD_RECORD_KIND as JournalKind; void _kind;
