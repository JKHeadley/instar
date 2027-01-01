// safe-git-allow: test file — SafeFsExecutor.safeRmSync is per-test tmpdir cleanup only.
/**
 * Tier-3 E2E (feature is alive) (docs/specs/pr-description-route.md section 7): a real AgentServer
 * with the trust store on a real CoherenceJournal through the replicated emitter (the sink server.ts uses).
 * With the card switched on, a long body-only description update produces a `pr-description-diff` card rather
 * than `too-large`; the approved edit dispatches; the readback reader is running and its records are durable
 * through the journal; the readiness reader publishes its record and the guard-readiness route answers from
 * it (F6: no copy file); the raw-edit route records; the resolve route answers (not 503); the canary routes answer
 * and refuse on a server that is not a fixture (F5 containment), writing nothing.
 */
import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { InstarConfig } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { CoherenceJournal } from '../../src/core/CoherenceJournal.js';
import { ReplicatedKindRegistry } from '../../src/core/ReplicatedRecordEnvelope.js';
import { ReplicatedRecordEmitter } from '../../src/core/ReplicatedRecordEmitter.js';
import { ReplicatedPeerStreamReader } from '../../src/core/ReplicatedPeerStreamReader.js';
import { HybridLogicalClock } from '../../src/core/HybridLogicalClock.js';
import { AdaptiveTrust } from '../../src/core/AdaptiveTrust.js';
import { ExternalOperationGate, AUTONOMY_PROFILES } from '../../src/core/ExternalOperationGate.js';
import { createTrustJourneyRuntime, journalSink } from '../../src/core/trustJourney/TrustJourneyRuntime.js';
import { TRUST_GRANT_KIND_REGISTRATION, TRUST_JOURNEY_STORE_KEY } from '../../src/core/trustJourney/TrustJourneyStore.js';
import { acceptanceStatement } from '../../src/core/trustJourney/accountPath.js';
import { PrDescriptionReadback } from '../../src/core/trustJourney/prDescriptionReadback.js';
import { PrDescriptionReadiness } from '../../src/core/trustJourney/prDescriptionReadiness.js';
import { PrDescriptionCanary } from '../../src/core/trustJourney/prDescriptionCanary.js';
import { bodySha, type LiveRead } from '../../src/core/trustJourney/prDescriptionDiff.js';
import { ProcessIntegrity } from '../../src/core/ProcessIntegrity.js';

const AUTH = 'pr-description-e2e-token';
const OWNER = 424242;
const tmpDirs: string[] = [];
afterAll(() => { for (const d of tmpDirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/pr-description-route-alive.test.ts' }); });

function mkConfig() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pr-description-e2e-')); tmpDirs.push(tmpDir);
  const stateDir = path.join(tmpDir, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'e2e', agentName: 'E2E' }));
  const config = {
    projectName: 'e2e', projectDir: tmpDir, stateDir, port: 0, authToken: AUTH, requestTimeoutMs: 10000, version: '0.0.0',
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], monitoring: {}, updates: {},
  } as unknown as InstarConfig;
  return { config, stateDir };
}

function journalRig(stateDir: string) {
  const reg = new ReplicatedKindRegistry(); reg.register(TRUST_GRANT_KIND_REGISTRATION);
  const journal = new CoherenceJournal({ stateDir, machineId: 'm1', flushIntervalMs: 1_000_000 } as never);
  journal.open(); journal.setReplicatedKindRegistry(reg);
  let t = Date.parse('2026-11-16T08:00:00Z');
  const emitter = new ReplicatedRecordEmitter({ journal, clock: new HybridLogicalClock({ node: 'm1', now: () => (t += 1000) }), registry: reg, origin: 'm1', stores: () => ({ [TRUST_JOURNEY_STORE_KEY]: { enabled: true } }), loadWitness: () => undefined });
  const streams = new ReplicatedPeerStreamReader({ stateDir, registry: reg, selfMachineId: 'm1', autoRebuild: false });
  const sink = journalSink({
    emit: (k, b) => { const r = emitter.emit(TRUST_JOURNEY_STORE_KEY, k, b as never); journal.flush(); return { outcome: r.outcome, ...(r.seq !== undefined ? { seq: r.seq } : {}) }; },
    awaitDurable: async () => { journal.flush(); },
    loadUnion: () => {
      journal.flush();
      const out: Array<{ recordKey: string; data: Record<string, unknown> }> = [];
      for (const byOrigin of streams.loadAllOriginRecords(TRUST_JOURNEY_STORE_KEY).values()) for (const r of byOrigin) out.push({ recordKey: r.envelope.recordKey, data: { ...r.data } });
      return out;
    },
  });
  return { journal, sink };
}

describe('PR description route E2E (feature is alive)', () => {
  it('a long body-only update gets a diff card; the approved edit dispatches; readback and readiness run through the journal', async () => {
    const { config, stateDir } = mkConfig();
    (config as unknown as { trustJourney: Record<string, unknown> }).trustJourney = { prDescriptionCard: true };
    ProcessIntegrity.reset(); ProcessIntegrity.initialize('1.3.500', null);
    const rig = journalRig(stateDir);
    const trust = new AdaptiveTrust({ stateDir });
    const lines = Array.from({ length: 60 }, (_, i) => `Line ${i + 1} of a realistic pull request description, long enough to matter.`);
    const OLD = lines.join('\n');
    const NEW = lines.map((l, i) => (i === 30 ? `${l} Revised.` : l)).join('\n');
    let live: LiveRead = { ok: true, pr: { title: 'E2E', body: OLD, state: 'open' } };
    const sent: Array<{ text: string; messageId: number }> = [];
    let id = 500;
    const runtime = createTrustJourneyRuntime({
      stateDir, configPath: path.join(stateDir, 'config.json'), runtimeConfig: config as never, installationId: 'pr-e2e', sink: rig.sink,
      adaptiveTrust: trust, autonomyManager: null, trustRecovery: null,
      telegram: { getOwnerUserId: () => OWNER, sendOwnerDirect: async (text) => { const messageId = id++; sent.push({ text, messageId }); return { messageId }; } },
      slack: null, slackOwnerUserId: () => null, holdsLease: () => true, machineId: 'm1',
      githubReader: async () => live,
    });
    const readback = new PrDescriptionReadback({ store: runtime.store, holdsLease: () => true, read: (r, n, ms) => runtime.readPullRequest(r, n, ms), raiseAttention: async () => {}, });
    const readiness = new PrDescriptionReadiness({ store: runtime.store, holdsLease: () => true, machineId: 'm1', currentHolder: () => 'm1', cardOn: () => true, guardOn: () => true,
      approvalPathAvailable: async () => !!runtime.store.acceptance('owner', 'telegram'), protectedRepositories: () => ['jkheadley/instar'],
      readRepository: async () => ({ ok: true }), stateDir, degrade: () => {} });
    runtime.prDescription.readback = readback;
    runtime.prDescription.readiness = readiness;
    const server = new AgentServer({ config, sessionManager: { listRunningSessions: () => [{ id: 'sess-e2e', tmuxSession: 'test-e2e' }], getSession: () => null } as never, // round 11: the caller runs here under a server-issued id
      state: new StateManager(stateDir), adaptiveTrust: trust, trustAccountPath: runtime,
      operationGate: new ExternalOperationGate({ stateDir, autonomyDefaults: AUTONOMY_PROFILES.collaborative }) });
    await server.start();
    try {
      const app = server.getApp();
      const auth = { Authorization: `Bearer ${AUTH}` };
      const call = { repository_full_name: 'JKHeadley/instar', pr_number: 12, body: NEW };
      const evaluate = () => request(app).post('/operations/evaluate').set(auth).send({ service: 'codex_apps', mutability: 'modify', reversibility: 'reversible',
        description: 'pr description e2e', tool_name: 'mcp__codex_apps__github_update_pull_request', tool_input: call, sessionName: 'test-e2e', sessionId: 'sess-e2e' });
      const receipt = (text: string, n: number, replyTo?: string) => ({
        receiptId: `tg-${n}`, adapter: 'telegram' as const, senderId: String(OWNER), chatId: String(OWNER), chatType: 'private',
        messageId: String(9000 + n), ...(replyTo ? { replyToMessageId: replyTo } : {}), text, senderIsBot: false, forwarded: false,
        uniqueKey: `tg-update:${n}`, receivedAt: new Date().toISOString(), receivedBy: 'self',
      });
      expect(await runtime.ingest(receipt(acceptanceStatement({ adapter: 'telegram', accountId: String(OWNER), installationId: 'pr-e2e' }), 1))).toBe('acceptance-recorded');
      const first = await evaluate();
      expect(first.body.action).toBe('ask');
      expect(first.body.result).not.toBe('too-large');
      expect(runtime.store.openRequests().map((r) => r.change.kind)).toEqual(['pr-description-diff']);
      const card = sent.find((m) => m.text.includes('would like to change the text of a proposed change to Instar: "E2E".'))!;
      expect(card.text).toContain('+ Line 31 of a realistic pull request description, long enough to matter. Revised.');
      const code = /approve ([0-9A-Z]{6})/.exec(card.text)![1];
      expect(await runtime.ingest(receipt(`approve ${code}`, 2, String(card.messageId)))).toBe('approved');
      expect((await evaluate()).body.trust.verdict).toBe('proceed-once');

      // The readback reader runs: the edit lands, it records match, durable through the journal.
      const [pending] = runtime.store.pendingDescriptionReadbacks();
      expect(pending).toMatchObject({ newBodySha: bodySha(NEW), oldBodySha: bodySha(OLD), caller: 'sid:sess-e2e' });
      live = { ok: true, pr: { title: 'E2E', body: NEW, state: 'open' } };
      const later = new PrDescriptionReadback({ store: runtime.store, holdsLease: () => true, read: (r, n, ms) => runtime.readPullRequest(r, n, ms), raiseAttention: async () => {}, now: () => Date.now() + 2 * 60_000 });
      await later.tick();
      expect(runtime.store.readback(pending.approvalId)?.result).toBe('match');
      const replayed = createTrustJourneyRuntime({ stateDir, configPath: path.join(stateDir, 'config.json'), runtimeConfig: config as never, installationId: 'pr-e2e', sink: rig.sink,
        adaptiveTrust: trust, autonomyManager: null, trustRecovery: null, telegram: null, slack: null, slackOwnerUserId: () => null, holdsLease: () => true });
      expect(replayed.store.readback(pending.approvalId)?.result).toBe('match');
      expect(replayed.store.descriptionReadables().map((x) => x.approvalId)).toEqual([pending.approvalId]);

      // The readiness reader publishes through the journal; the guard asks the server, never a file. Readiness is per
      // repository and needs a current end-to-end canary match (F4), so one is recorded first.
      expect((await runtime.store.write('pr-description-canary', { runId: 'e2e-canary-1', repository: 'JKHeadley/instar', prNumber: 12, result: 'match',
        steps: ['card', 'approve', 'dispatch', 'readback'], approvalId: pending.approvalId }, 'tj:pr-description-canary:jkheadley~instar#12:e2e-canary-1')).ok).toBe(true);
      await readiness.tick();
      expect(fs.existsSync(path.join(stateDir, 'state', 'pr-description-guard-readiness.json'))).toBe(false);
      expect((await request(app).get('/github/pr-description/guard-readiness?repo=JKHeadley/instar')).status).toBe(401);
      const ready = await request(app).get('/github/pr-description/guard-readiness?repo=JKHeadley/instar').set(auth);
      expect(ready.status).toBe(200);
      expect(ready.body).toEqual({ ready: true, reason: 'ready' });
      const raw = await request(app).post('/github/pr-description/raw-edit-record').set(auth).send({ kind: 'unverified-raw-edit', repo: 'unknown', commandSha256: 'd'.repeat(64) });
      expect(raw.status).toBe(200);
      expect(raw.body).toEqual({ recorded: true });
      expect(runtime.store.rawEdits()).toHaveLength(1);
      expect(replayed.store.descriptionReadiness()).toBeNull(); // read at its own load; a fresh load sees it:
      const reloaded = createTrustJourneyRuntime({ stateDir, configPath: path.join(stateDir, 'config.json'), runtimeConfig: config as never, installationId: 'pr-e2e', sink: rig.sink,
        adaptiveTrust: trust, autonomyManager: null, trustRecovery: null, telegram: null, slack: null, slackOwnerUserId: () => null, holdsLease: () => true });
      expect(reloaded.store.descriptionReadiness()).toMatchObject({ ready: true, holder: 'm1' });

      // The canary routes are alive, and refuse here: this server is not a fixture (live name, real HOME, wildcard bind).
      runtime.prDescription.canary = new PrDescriptionCanary({
        store: runtime.store, holdsLease: () => true, canaryOn: () => true, cardOn: () => true, target: () => ({ repository: 'JKHeadley/instar', prNumber: 12 }),
        fixture: () => ({ projectName: 'echo', home: os.homedir(), accountHome: os.homedir(), stateDir, host: '0.0.0.0', multiMachineEnabled: false, meshTransportEnabled: false, liveProjectNames: [] }),
        readRepository: async () => ({ ok: true }), degrade: () => {},
      });
      expect((await request(app).get('/github/pr-description/canary/preflight')).status).toBe(401);
      const pre = await request(app).get('/github/pr-description/canary/preflight').set(auth);
      expect(pre.status).toBe(409);
      expect(pre.body.refusals).toEqual(expect.arrayContaining(['projectName-is-a-live-agent', 'home-is-the-real-home', 'listener-not-loopback']));
      const settled = await request(app).post('/github/pr-description/canary/settle').set(auth).send({ runId: 'e2e-refused-run', final: true });
      expect(settled.status).toBe(409);
      // The scripted demo-owner approval and the read-only status route are alive and refuse here the same way.
      expect((await request(app).post('/github/pr-description/canary/approve').send({ runId: 'e2e-refused-run', requestId: 'x' })).status).toBe(401);
      expect((await request(app).post('/github/pr-description/canary/approve').set(auth).send({ runId: 'e2e-refused-run', requestId: 'x' })).body).toMatchObject({ error: 'canary-refused' });
      expect((await request(app).get('/github/pr-description/canary/status?repo=JKHeadley/instar')).status).toBe(401);
      expect((await request(app).get('/github/pr-description/canary/status?repo=JKHeadley/instar').set(auth)).status).toBe(409);
      expect(runtime.store.canaryRecords('JKHeadley/instar').map((r) => r.runId)).toEqual(['e2e-canary-1']);
      // The Chief's results list is alive (200, not 503) and bearer-gated.
      expect((await request(app).get('/github/pr-description/readback/results')).status).toBe(401);
      const results = await request(app).get('/github/pr-description/readback/results').set(auth);
      expect(results.status).toBe(200);
      expect(results.body).toMatchObject({ windowDays: 7, open: [], closed: [] });

      // The resolve route is alive (answers, not 503).
      expect((await request(app).post(`/github/pr-description/readback/${pending.approvalId}/resolve`).send({ reason: 'no-longer-wanted', capability: 'e'.repeat(32) })).status).toBe(401);
      const resolve = await request(app).post(`/github/pr-description/readback/${pending.approvalId}/resolve`).set(auth).send({ reason: 'no-longer-wanted', capability: 'e'.repeat(32) });
      expect(resolve.status).toBe(409);
      expect(resolve.body.error).toBe('nothing-to-close');
    } finally { await server.stop(); rig.journal.close(); ProcessIntegrity.reset(); }
  });
});
