import { handleOwnerModelOrder } from '../../src/core/ownerModelOrder.js';
/**
 * E2E lifecycle — Topic Profile (TOPIC-PROFILE-SPEC §5/§10/§12).
 *
 * Tier 3 of the Testing Integrity Standard. Tests the complete PRODUCTION path:
 *   Phase 1 — Feature is alive: the /topic-profile routes are wired into a real
 *             AgentServer composed the SAME way src/commands/server.ts composes it
 *             (real TopicProfileStore + TopicProfileResolver + TopicProfileWriteSurface
 *             + ProfileConfirmSlots; regime resolved through resolveDevAgentGate exactly
 *             like production — an empty config yields the shipped fleet regime
 *             enabled:false/dryRun:true). Proves GET returns 200 (not 503), i.e.
 *             ctx.topicProfile is a REAL bundle, not null.
 *   Phase 2 — The full write → read → durable-persistence lifecycle over the live
 *             server: a §5.2(d) framework write lands LIVE under the fleet regime,
 *             survives on disk in state/topic-profiles.json, and regenerates the
 *             legacy topic-frameworks.json mirror.
 *   Phase 3 — The dark arm: an AgentServer with NO topicProfile bundle serves 503
 *             (never a crash), and load-bearing boundary invariants hold (intent
 *             header required; key clamp; unbound-topic refusal).
 *
 * WIRING-INTEGRITY per the standard: the injected bundle delegates to the real
 * store (durable file proof), and the late-bound boundOperator closure reads the
 * SAME TopicOperatorStore instance the server's routes write — mirroring the
 * production _agentServerRef pattern.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import request from 'supertest';
import { loadConfig } from '../../src/core/Config.js';
import { AgentServer } from '../../src/server/AgentServer.js';
import { effectiveFrameworkModelDefaults } from '../../src/core/frameworkModelDefaults.js';
import { buildCoherenceFlags } from '../../src/core/machineCoherenceManifest.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { TopicProfileStore } from '../../src/core/TopicProfileStore.js';
import { TopicProfileResolver } from '../../src/core/TopicProfileResolver.js';
import { TopicProfileWriteSurface } from '../../src/core/topicProfileWriteSurface.js';
import { ProfileConfirmSlots } from '../../src/core/topicProfileIngress.js';
import { handleProfileProposalReply } from '../../src/core/handleProfileProposalReply.js';
import { resolveDevAgentGate } from '../../src/core/devAgentGate.js';
import { createMockSessionManager } from '../helpers/setup.js';
import type { InstarConfig } from '../../src/core/types.js';

const AUTH_TOKEN = 'test-topic-profile-e2e';
const auth = () => ({ Authorization: `Bearer ${AUTH_TOKEN}` });
const TOPIC = '19437';

describe('Topic Profile E2E lifecycle', () => {
  let tmpDir: string;
  let stateDir: string;
  let server: AgentServer;
  let app: ReturnType<AgentServer['getApp']>;
  let respawns: string[];
  let config: InstarConfig;
  let confirmSlots: ProfileConfirmSlots;
  let surface: TopicProfileWriteSurface;
  let liveOrder = false;
  let store: TopicProfileStore;

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'topic-profile-e2e-'));
    stateDir = path.join(tmpDir, '.instar');
    fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'state', 'jobs'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({
      port: 0,
      projectName: 'topic-profile-e2e',
      sessions: { frameworkDefaultModels: { 'pi-cli': 'openai/gpt-5.5' } },
    }));

    config = {
      projectName: 'topic-profile-e2e',
      agentName: 'E2E Agent',
      projectDir: tmpDir,
      stateDir,
      port: 0,
      authToken: AUTH_TOKEN,
    } as InstarConfig;

    // ── Mirror of the src/commands/server.ts composition block ──
    store = new TopicProfileStore({
      stateFilePath: path.join(stateDir, 'state', 'topic-profiles.json'),
      legacyFrameworksPath: path.join(stateDir, 'state', 'topic-frameworks.json'),
      isDryRun: () => true,
    });
    const resolver = new TopicProfileResolver({
      store,
      defaultFramework: () => 'claude-code',
      configTopicFrameworks: () => ({}),
      configProfileDefaults: () => ({}),
      frameworkDefaultModels: () => effectiveFrameworkModelDefaults(config.sessions?.frameworkDefaultModels),
      tierEscalationConfig: () => undefined,
      localModelBinding: () => null,
      frameworkBinaryPath: (framework) => framework === 'codex-cli' ? process.execPath : null,
      codexModelSupported: () => true,
    });
    confirmSlots = new ProfileConfirmSlots({ ttlMs: () => 300_000, proposalTtlMs: () => 1_800_000 });
    respawns = [];
    surface = new TopicProfileWriteSurface({
      store,
      resolver,
      // Production regime resolution verbatim: enabled rides the dev-agent dark
      // gate (no developmentAgent in this config → the shipped FLEET regime).
      regime: () => ({
        enabled: liveOrder || resolveDevAgentGate(undefined, config as { developmentAgent?: boolean }),
        dryRun: !liveOrder,
      }),
      // Late-bound to the server's OWN TopicOperatorStore — same instance the
      // /topic-operator routes write (the production _agentServerRef pattern).
      boundOperator: (topicKey) => {
        const op = server?.getTopicOperatorStore()?.getOperator(topicKey) ?? null;
        return op ? { platform: op.platform, uid: op.uid } : null;
      },
      localModelBinding: () => null,
      legacyFrameworkRespawn: async (k) => { respawns.push(k); return { respawned: true }; },
      orchestrator: null,
      disclose: async () => { /* no platform adapter in this harness */ },
      audit: () => 'seq-e2e',
    });

    server = new AgentServer({
      config,
      sessionManager: createMockSessionManager() as any,
      state: new StateManager(stateDir),
      topicProfile: { store, resolver, surface, confirmSlots },
    });
    app = server.getApp();
  });

  afterAll(async () => {
    try { await (server as unknown as { stop?: () => Promise<void> }).stop?.(); } catch { /* ignore */ }
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'topic-profile-lifecycle' });
  });

  it('reports the saved persistent level when an owner order changes a fallback session', async () => {
    const text = 'All sessions using opus 4.8 should swap immediately to opus 5.5';
    const now = Date.now();
    const entry = { topicId: 8, messageId: 52, text, fromUser: true, telegramUserId: 777,
      timestamp: new Date(now).toISOString(), forwarded: false, authorship: 'human' };
    await store.mutate(932, { framework: 'claude-code', model: 'claude-opus-4-8', updatedBy: 'operator' });
    await store.replaceEntry(932, { current: { ...store.resolve(932)!, thinkingMode: 'persistent' as never } });
    liveOrder = true;
    try {
      const response = await handleOwnerModelOrder({ text, source: 8, messageId: 52, sender: '777', surface, stateDir,
        citation: { ownerUid: () => '777', verifiedOperatorUid: () => '777', now: () => now, findMessage: () => ({ entry }) },
        sessions: () => [{ topic: '932', generation: 'first', framework: 'claude-code', model: 'claude-opus-4-8' }],
        snapshot: () => 'local' });
      expect(response).toContain('Persistent thinking stays saved for topics 932');
      expect(store.resolve(932)).toMatchObject({ model: 'claude-opus-5-5', thinkingMode: 'persistent' });
    } finally { liveOrder = false; }
  });

  it('applies the authenticated order once, preserving other sessions and the existing conversation', async () => {
    const text = 'All sessions using opus 4.8 should swap immediately to opus 5.5';
    const now = Date.now();
    const entry = {topicId:8,messageId:45,text,fromUser:true,telegramUserId:777,
      timestamp:new Date(now).toISOString(),forwarded:false,authorship:'human'};
    const session = {topic:'923',generation:'first',framework:'claude-code',model:'claude-opus-4-8'};
    const sessions = [session,{...session,topic:'924',model:'claude-opus-4-7'},{...session,topic:'925'}];
    const input = {text,source:8,messageId:45,sender:'777',surface,stateDir,
      citation:{ownerUid:()=>'777',verifiedOperatorUid:()=>'777',now:()=>now,findMessage:()=>({entry})},
      sessions:()=>sessions, snapshot:(topic:string)=>topic==='925'?null:'local'};
    expect(await handleOwnerModelOrder(input)).toBeNull();
    liveOrder = true;
    try {
      for (const patch of [{forwarded:true},{authorship:'agent'},{telegramUserId:8},
          {text:'hello'},{timestamp:new Date(now-86400001).toISOString()}]) {
        expect(await handleOwnerModelOrder({...input,citation:{...input.citation,
          findMessage:()=>({entry:{...entry,...patch}})}})).toBeNull();
      }
      expect(await handleOwnerModelOrder(input)).toContain('next launch');
      const again = await handleOwnerModelOrder({...input,messageId:46,
        citation:{...input.citation,findMessage:()=>({entry:{...entry,messageId:46}})}});
      expect(again).toContain('scheduled switch can still restart');
      expect(again).not.toContain('next launch');
      sessions.push({...session,topic:'926'});
      expect(await handleOwnerModelOrder(input)).toContain('already received');
      const read = await request(app).get('/topic-profile/923').set(auth());
      expect(read.status).toBe(200);
      expect(read.body.pin.model).toBe('claude-opus-5-5');
      for (const id of ['924','925','926']) {
        expect((await request(app).get('/topic-profile/'+id).set(auth())).body.pin).toBeNull();
      }
      expect(respawns).toEqual([]);
    } finally { liveOrder = false; }
  });

  // ── Phase 1: feature is alive on the production AgentServer boot path ──

  it('GET /topic-profile/:topicId returns 200 (route wired, bundle not null) with the resolved default', async () => {
    const res = await request(app).get(`/topic-profile/${TOPIC}`).set(auth());
    expect(res.status).toBe(200);
    expect(res.body.resolved.framework).toBe('claude-code');
    expect(res.body.pin).toBeNull();
  });

  it('accepts a capitalized phone reply through the booted profile bundle and persists the change', async () => {
    const target = 19999;
    server.getTopicOperatorStore()?.setAuthenticatedOperator(
      target, { platform: 'telegram', uid: '7812716706', displayName: 'Justin' },
      { kind: 'authenticated-inbound', ingress: 'telegram-polling', authorization: 'telegram-is-authorized-sender', senderUid: '7812716706', messageId: 'tg-profile-phone-e2e' },
    );
    const rendered = surface.renderProposalEcho(target, { framework: 'codex-cli' }, 'Phone Test');
    expect(rendered.ok).toBe(true);
    if (!rendered.ok) return;
    const sent = confirmSlots.proposals.begin(String(target), String(target), rendered.patch, rendered.echo, 'standalone');
    expect(sent.ok).toBe(true);
    if (!sent.ok) return;
    confirmSlots.proposals.complete(String(target), sent.request.id, sent.attemptId, 100);
    const outcome = await handleProfileProposalReply({
      requests: confirmSlots.proposals, surface, source: String(target), text: 'Yes',
      messageId: 101, replyTo: 100, forwarded: false,
      principal: { kind: 'operator', platform: 'telegram', uid: '7812716706' },
      eligible: () => true, placement: () => 'standalone', name: () => 'Phone Test',
    });
    expect(outcome.result?.ok, JSON.stringify(outcome)).toBe(true);
    const read = await request(app).get(`/topic-profile/${target}`).set(auth());
    expect(read.status).toBe(200);
    expect(read.body.pin.framework).toBe('codex-cli');
  });

  // ── Phase 2: write → read → durable persistence over the live server ──

  it('binds an operator, then a §5.2(d) framework write lands LIVE under the shipped fleet regime', async () => {
    const bind = server.getTopicOperatorStore()?.setAuthenticatedOperator(
      Number(TOPIC),
      { platform: 'telegram', uid: '7812716706', displayName: 'Justin' },
      { kind: 'authenticated-inbound', ingress: 'telegram-polling', authorization: 'telegram-is-authorized-sender', senderUid: '7812716706', messageId: 'tg-profile-e2e' },
    );
    expect(bind?.uid).toBe('7812716706');

    const write = await request(app)
      .post(`/topic-profile/${TOPIC}`)
      .set(auth())
      .set('X-Instar-Request', '1')
      .send({ framework: 'codex-cli' });
    expect(write.status).toBe(200);
    expect(write.body.ok).toBe(true);
    expect(write.body.appliedLive).toContain('framework');

    const read = await request(app).get(`/topic-profile/${TOPIC}`).set(auth());
    expect(read.status).toBe(200);
    expect(read.body.pin.framework).toBe('codex-cli');
    expect(read.body.resolved.framework).toBe('codex-cli');
    expect(read.body.resolved.model).toBe('gpt-6.2-sol');
    expect(config.sessions?.frameworkDefaultModels).toBeUndefined();
  });

  function loadOperatorDefault(defaultModel: string) {
    const file = path.join(stateDir, 'config.json');
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    saved.sessions.frameworkDefaultModels['codex-cli'] = defaultModel;
    // loadConfig refuses to load when the configured framework's CLI is not
    // installed, and CI runners have no Claude CLI. Point the binary path at
    // a file that exists so the test exercises model resolution, not the host.
    saved.sessions.frameworkBinaryPaths = {
      ...(saved.sessions.frameworkBinaryPaths ?? {}),
      'claude-code': process.execPath,
    };
    fs.writeFileSync(file, JSON.stringify(saved));
    config.sessions = loadConfig(tmpDir).sessions;
  }

  it('resolves an exact Codex pin loaded from the operator config file', async () => {
    loadOperatorDefault('gpt-6.1-sol');
    const profile = await request(app).get(`/topic-profile/${TOPIC}`).set(auth());
    expect(profile.status).toBe(200);
    expect(profile.body.resolved.model).toBe('gpt-6.1-sol');
    expect(buildCoherenceFlags({ boot: config })['defaultModel.codex-cli']).toBe('gpt-6-1-sol');
    expect(config.sessions?.frameworkDefaultModels).toEqual({
      'codex-cli': 'gpt-6.1-sol',
      'pi-cli': 'openai/gpt-5.5',
    });
  });

  it('resolves a Codex family selected in the operator config file', async () => {
    loadOperatorDefault('latest:astra');
    const profile = await request(app).get(`/topic-profile/${TOPIC}`).set(auth());
    expect(profile.status).toBe(200);
    expect(profile.body.resolved.model).toBe('gpt-6.3-astra');
    expect(buildCoherenceFlags({ boot: config })['defaultModel.codex-cli']).toBe('latest-astra');
  });

  it('refuses a bearer model-default write and preserves the saved and loaded pins', async () => {
    loadOperatorDefault('latest:astra');
    const file = path.join(stateDir, 'config.json');
    const saved = fs.readFileSync(file, 'utf8');

    const patch = await request(app).patch('/config')
      .set(auth())
      .set('X-Instar-Request', '1')
      .send({ sessions: { frameworkDefaultModels: { 'codex-cli': 'latest:sol' } } });
    expect(patch.status).toBe(400);
    expect(patch.body.fenced).toContain('sessions.frameworkDefaultModels');
    expect(fs.readFileSync(file, 'utf8')).toBe(saved);

    const profile = await request(app).get(`/topic-profile/${TOPIC}`).set(auth());
    expect(profile.body.resolved.model).toBe('gpt-6.3-astra');
  });

  it('durably persisted the pin to state/topic-profiles.json and regenerated the legacy mirror', () => {
    const file = path.join(stateDir, 'state', 'topic-profiles.json');
    expect(fs.existsSync(file)).toBe(true);
    const stored = JSON.parse(fs.readFileSync(file, 'utf-8'));
    const entry = stored.topics?.[TOPIC] ?? stored[TOPIC];
    expect(JSON.stringify(entry)).toContain('codex-cli');

    const mirror = path.join(stateDir, 'state', 'topic-frameworks.json');
    expect(fs.existsSync(mirror)).toBe(true);
    expect(fs.readFileSync(mirror, 'utf-8')).toContain('codex-cli');
  });

  it('a second store instance over the same state file reads the pin back (restart survival)', () => {
    const reloaded = new TopicProfileStore({
      stateFilePath: path.join(stateDir, 'state', 'topic-profiles.json'),
      legacyFrameworksPath: path.join(stateDir, 'state', 'topic-frameworks.json'),
      isDryRun: () => true,
    });
    expect(reloaded.get(TOPIC)?.current?.framework).toBe('codex-cli');
  });

  // ── Phase 3: boundary invariants + the dark arm ──

  it('refuses a write without the X-Instar-Request intent header (403)', async () => {
    const res = await request(app)
      .post(`/topic-profile/${TOPIC}`)
      .set(auth())
      .send({ framework: 'claude-code' });
    expect(res.status).toBe(403);
  });

  it('identity-security-creation-provenance: the creation record route answers through the production wiring', async () => {
    const res = await request(app).get('/topic-creation-provenance/987654').set(auth());
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ topicId: 987654, provenance: null });
  });

  it('identity-security-creation-provenance: the propose lane (and so confirmIn) needs Telegram; on this server it is refused before anything is armed', async () => {
    const res = await request(app).post('/topic-profile/987654/propose').set(auth()).set('X-Instar-Request', '1')
      .send({ model: 'sonnet', confirmIn: 1 });
    expect(res.status).toBe(409);
    expect(String(res.body.error)).toContain('Propose-confirm needs a platform-bound numeric topic');
  });

  it('refuses a write for a topic with no bound operator (403 no-bound-operator)', async () => {
    const res = await request(app)
      .post('/topic-profile/555')
      .set(auth())
      .set('X-Instar-Request', '1')
      .send({ framework: 'codex-cli' });
    expect(res.status).toBe(403);
    expect(res.body.reason).toBe('no-bound-operator');
  });

  it('clamps malformed topic keys at the route boundary (400)', async () => {
    const res = await request(app).get('/topic-profile/not-a-topic').set(auth());
    expect(res.status).toBe(400);
  });

  it('an AgentServer with NO topicProfile bundle serves 503, never a crash (dark arm)', async () => {
    const darkTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'topic-profile-e2e-dark-'));
    const darkState = path.join(darkTmp, '.instar');
    fs.mkdirSync(path.join(darkState, 'state', 'sessions'), { recursive: true });
    fs.writeFileSync(path.join(darkState, 'config.json'), JSON.stringify({ port: 0, projectName: 'dark' }));
    const dark = new AgentServer({
      config: {
        projectName: 'dark', agentName: 'Dark', projectDir: darkTmp,
        stateDir: darkState, port: 0, authToken: AUTH_TOKEN,
      } as InstarConfig,
      sessionManager: createMockSessionManager() as any,
      state: new StateManager(darkState),
    });
    try {
      const res = await request(dark.getApp()).get(`/topic-profile/${TOPIC}`).set(auth());
      expect(res.status).toBe(503);
    } finally {
      try { await (dark as unknown as { stop?: () => Promise<void> }).stop?.(); } catch { /* ignore */ }
      SafeFsExecutor.safeRmSync(darkTmp, { recursive: true, force: true, operation: 'topic-profile-lifecycle' });
    }
  });
});
