// safe-fs-allow: test file — temp dirs via mkdtemp/rm only.
// safe-git-allow: test file — no git calls.
/**
 * e2e (docs/specs/access-evidence-observe.md, Testing "End-to-end"): access evidence is ALIVE on
 * the production init path. The `action-evidence` kind is registered the way server.ts does it, a
 * real CoherenceJournal, ReplicatedRecordEmitter (with the store flag resolved on) and
 * ReplicatedPeerStreamReader carry it, and the runtime is built by the SAME builder server.ts
 * calls (wireAccessEvidence) and served by the REAL router:
 *  - enabled: all four routes answer 200/201, a write emits one journal entry, the gate answer
 *    carries the evidence, and the store, observer and classifier are real (not null, not no-ops:
 *    the classifier's own queue reaches the provider and its answer lands as a class);
 *  - a peer's journal entry, pulled into this machine's peer stream, is applied by the feeder;
 *  - disabled: nothing is constructed and all four routes answer 503 access-evidence-off.
 * Plus WIRED source checks that server.ts gates, registers, builds, starts and plumbs it.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ReplicatedKindRegistry } from '../../src/core/ReplicatedRecordEnvelope.js';
import { CoherenceJournal } from '../../src/core/CoherenceJournal.js';
import { ReplicatedRecordEmitter } from '../../src/core/ReplicatedRecordEmitter.js';
import { ReplicatedPeerStreamReader } from '../../src/core/ReplicatedPeerStreamReader.js';
import { HybridLogicalClock } from '../../src/core/HybridLogicalClock.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ActionEvidenceStore } from '../../src/core/ActionEvidenceStore.js';
import { AccessEvidenceObserver } from '../../src/core/AccessEvidenceObserver.js';
import { AccessAskClassifier } from '../../src/core/AccessAskClassifier.js';
import { ACCESS_EVIDENCE_ALL_OWNERS, wireAccessEvidence, type AccessEvidenceRuntime } from '../../src/core/accessEvidenceWiring.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { ExternalOperationGate, AUTONOMY_PROFILES } from '../../src/core/ExternalOperationGate.js';
import type { IntelligenceProvider } from '../../src/core/types.js';

const OP = 'tests/e2e/access-evidence-alive.test.ts';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const KIND = 'action-evidence';
const AUTH = 'ae-alive-token';
const RECORD = {
  accountRef: { poolAccountId: 'acct-1' },
  service: 'acme',
  operation: 'rename-app',
  resourceScope: 'app:portal',
  evidenceKind: 'capability-check',
  outcome: 'available',
  toolResultRef: 'transcript:sess-1/toolu_01abc',
};

/** A provider that answers the classifier's coded prompt with a well-formed ask. */
function askProvider() {
  const calls: string[] = [];
  const provider = {
    evaluate: vi.fn(async (prompt: string) => {
      calls.push(prompt);
      const code = /the code ([0-9a-f]{16})/.exec(prompt)?.[1] ?? '';
      return `${code} ${JSON.stringify({ asksThirdParty: true, asksForAccess: false, target: 'vendor-or-support', service: 'acme', confidence: 0.9, askCount: 1 })}`;
    }),
  } as unknown as IntelligenceProvider;
  return { provider, calls };
}

describe('access evidence — alive on the production init path', () => {
  const dirs: string[] = [];
  const runtimes: AccessEvidenceRuntime[] = [];
  const journals: CoherenceJournal[] = [];
  afterEach(() => {
    for (const r of runtimes.splice(0)) r.stop();
    for (const j of journals.splice(0)) { try { j.close(); } catch { /* already closed */ } }
    for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: OP });
  });

  async function boot(machineId: string, enabled: boolean, intelligence: IntelligenceProvider | null = null) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ae-alive-')); dirs.push(root);
    const stateDir = path.join(root, '.instar');
    fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
    const config = { developmentAgent: true, accessEvidence: { enabled, classifierDailyCapCents: 50 } };
    const registry = new ReplicatedKindRegistry();
    // Exactly server.ts's registration statement (inside its gate).
    const { ACTION_EVIDENCE_KIND_REGISTRATION } = await import('../../src/core/ActionEvidenceReplicatedStore.js');
    registry.register(ACTION_EVIDENCE_KIND_REGISTRATION);
    const journal = new CoherenceJournal({ stateDir, machineId, flushIntervalMs: 20 });
    journal.open();
    journal.setReplicatedKindRegistry(registry);
    journals.push(journal);
    const reader = new ReplicatedPeerStreamReader({ stateDir, registry, selfMachineId: machineId });
    const clock = new HybridLogicalClock({ node: machineId, now: () => Date.now() });
    const emitter = new ReplicatedRecordEmitter({
      journal, clock, registry, origin: machineId,
      stores: () => ({ actionEvidence: { enabled: true } }),
      loadWitness: (store, recordKey) => reader.loadWitness(store, recordKey),
    });
    const runtime = wireAccessEvidence({
      config, stateDir, machineId, clock,
      accounts: { profileAccounts: () => [], poolAccountIds: () => ['acct-1'] },
      intelligence,
      emitter,
      awaitDurableSeq: (seq) => journal.awaitDurableSeq(KIND, seq, 5_000),
      peerStreams: reader,
    });
    if (runtime) { runtime.start(); runtimes.push(runtime); }
    const ctx = {
      config: { projectName: 'echo', projectDir: root, stateDir, port: 0, authToken: AUTH, sessions: {}, scheduler: {} },
      sessionManager: { listRunningSessions: () => [] }, state: { getJobState: () => null, getSession: () => null, queryEvents: () => [] },
      operationGate: new ExternalOperationGate({ stateDir, autonomyDefaults: AUTONOMY_PROFILES.collaborative, services: {}, readOnlyServices: [] }),
      // The same shape server.ts hands AgentServer (`_accessEvidenceRoutes`).
      accessEvidence: () => (runtime ? { store: runtime.store, observer: runtime.observer, machineId: runtime.machineId, owner: () => ACCESS_EVIDENCE_ALL_OWNERS } : null),
      startTime: new Date(),
    } as unknown as RouteContext;
    const app = express();
    app.use(express.json());
    app.use('/', createRoutes(ctx));
    return { app, runtime, journal, stateDir };
  }

  it('enabled: the four routes answer, the write rides the journal, and the parts are real', async () => {
    const { provider, calls } = askProvider();
    const a = await boot('m_alive', true, provider);
    expect(a.runtime).not.toBeNull();
    const rt = a.runtime!;
    expect(rt.store).toBeInstanceOf(ActionEvidenceStore);
    expect(rt.observer).toBeInstanceOf(AccessEvidenceObserver);
    expect(rt.classifier).toBeInstanceOf(AccessAskClassifier);
    expect(typeof rt.lookup.lookupByActionRef).toBe('function');

    const auth = { Authorization: `Bearer ${AUTH}` };
    const w = await request(a.app).post('/access-evidence').set(auth).send(RECORD);
    expect(w.status).toBe(201);
    const id = w.body.record.id as string;
    await rt.store.idle();
    a.journal.flush();
    expect(a.journal.readTail(KIND as never, 10).entries).toHaveLength(1);

    const r = await request(a.app).get('/access-evidence?service=acme').set(auth);
    expect(r.status).toBe(200);
    expect(r.body.count).toBe(1);
    // The lookup the observer reads is the store, in memory.
    expect(rt.lookup.lookupByActionRef({ id })).toMatchObject({ id, freshness: 'fresh', verification: 'claimed' });
    expect(rt.lookup.freshCountsByService(ACCESS_EVIDENCE_ALL_OWNERS)).toEqual([{ service: 'acme', claimed: 1, unverified: 0 }]);

    const g = await request(a.app).post('/operations/evaluate').set(auth)
      .send({ service: 'acme', mutability: 'modify', reversibility: 'reversible', description: 'rename app on acme' });
    expect(g.status).toBe(200);
    expect(g.body.accessEvidence).toMatchObject({ service: 'acme', freshCount: 1 });

    // The classifier is real: an observed ask reaches the provider through its own queue,
    // and its answer lands as a class.
    rt.observer.observeMessage({
      decisionPoint: 'agent-send', route: '/messages/send', conversationKey: 'sess-1', verdict: 'none',
      text: 'Could your support team rename our app?', owner: ACCESS_EVIDENCE_ALL_OWNERS,
      actionRef: { id }, requestKind: 'delegated-ask',
    });
    await rt.observer.whenIdle();
    expect(calls).toHaveLength(1);
    const s = await request(a.app).get('/access-evidence/observations/summary').set(auth);
    expect(s.status).toBe(200);
    expect(s.body.rawAttempts.total).toBe(2);
    expect(s.body.rawAttempts.byDecisionPoint['agent-send'].classes['ask-covered-claimed'].count).toBe(1);
    expect(rt.queue.getDailySpendCents()).toBeGreaterThan(0);

    const rv = await request(a.app).post(`/access-evidence/${id}/revoke`).set(auth).send({ reason: 'permission removed' });
    expect(rv.status).toBe(201);
    expect(rv.body.freshness).toBe('revoked');
  });

  it('a peer record pulled into the peer stream is applied by the feeder', async () => {
    const peer = await boot('m_peer', true);
    const local = await boot('m_local', true);
    const w = await request(peer.app).post('/access-evidence').set('Authorization', `Bearer ${AUTH}`).send(RECORD);
    expect(w.status).toBe(201);
    await peer.runtime!.store.idle();
    peer.journal.flush();
    const peerStream = path.join(peer.stateDir, 'state', 'coherence-journal', `m_peer.${KIND}.jsonl`);
    expect(fs.existsSync(peerStream)).toBe(true);
    const peersDir = path.join(local.stateDir, 'state', 'coherence-journal', 'peers');
    fs.mkdirSync(peersDir, { recursive: true });
    fs.copyFileSync(peerStream, path.join(peersDir, `m_peer.${KIND}.jsonl`));

    const fed = await local.runtime!.feedReplicasNow();
    expect(fed?.get('m_peer')).toMatchObject({ applied: 1, rejected: 0 });
    const rows = local.runtime!.store.query({ service: 'acme' });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ origin: 'm_peer', authority: 'remote-advisory' });
    // A second pass is a no-op (the stream position moved).
    expect((await local.runtime!.feedReplicasNow())?.size ?? 0).toBe(0);
  });

  it('disabled: nothing is constructed and every route answers 503 access-evidence-off', async () => {
    const off = await boot('m_off', false);
    expect(off.runtime).toBeNull();
    const auth = { Authorization: `Bearer ${AUTH}` };
    for (const res of [
      await request(off.app).post('/access-evidence').set(auth).send(RECORD),
      await request(off.app).get('/access-evidence').set(auth),
      await request(off.app).post('/access-evidence/0123456789abcdef01234567/revoke').set(auth).send({ reason: 'x' }),
      await request(off.app).get('/access-evidence/observations/summary').set(auth),
    ]) {
      expect(res.status).toBe(503);
      expect(res.body).toEqual({ error: 'access-evidence-off' });
    }
    const g = await request(off.app).post('/operations/evaluate').set(auth)
      .send({ service: 'acme', mutability: 'modify', reversibility: 'reversible', description: 'rename app on acme' });
    expect(g.status).toBe(200);
    expect(g.body).not.toHaveProperty('accessEvidence');
  });

  it('WIRED: server.ts calls accessEvidenceBoot, which gates, registers, builds, starts and plumbs it; routes.ts mounts it', () => {
    const server = fs.readFileSync(path.join(ROOT, 'src/commands/server.ts'), 'utf8');
    // server.ts makes two plain calls (its startServer body is at TS2563's control-flow limit);
    // the gate, build, start and plumbing live in accessEvidenceBoot.
    expect(server).toContain('await accessEvidenceBoot.registerAccessEvidenceKind(replicatedKindRegistry, config);');
    expect(server).toContain('const _accessEvidenceRuntime = await accessEvidenceBoot.bootAccessEvidence({');
    expect(server).toContain('journal: coherenceJournal, peerStreams: replicatedPeerStreamReader');
    expect(server).toContain('intelligence: sharedIntelligence, emitter: replicatedRecordEmitter');
    expect(server).toContain('accessEvidenceBoot.accessEvidenceRouteDeps(_accessEvidenceRuntime)');
    const boot = fs.readFileSync(path.join(ROOT, 'src/core/accessEvidenceBoot.ts'), 'utf8');
    expect(boot).toMatch(/if \(!resolveDevAgentGate\(config\.accessEvidence\?\.enabled, config\)\) return;\n\s+const \{ ACTION_EVIDENCE_KIND_REGISTRATION \}[^\n]*\n\s+registry\.register\(ACTION_EVIDENCE_KIND_REGISTRATION/);
    expect(boot).toContain('if (!resolveDevAgentGate(config.accessEvidence?.enabled, config)) return null;');
    expect(boot).toContain('wiring.wireAccessEvidence({');
    expect(boot).toContain('runtime?.start();');
    expect(boot).toContain("journal.awaitDurableSeq('action-evidence', seq, 5_000)");
    expect(boot).toContain('peerStreams: input.peerStreams ?? null');
    expect(boot).toContain('intelligence: input.intelligence ?? null');
    expect(server).toContain('accessEvidence: _accessEvidenceRoutes');
    const agentServer = fs.readFileSync(path.join(ROOT, 'src/server/AgentServer.ts'), 'utf8');
    expect(agentServer).toContain('accessEvidence: options.accessEvidence ?? null');
    const routes = fs.readFileSync(path.join(ROOT, 'src/server/routes.ts'), 'utf8');
    expect(routes).toContain('mountAccessEvidenceRoutes(router, () => ctx.accessEvidence?.() ?? null');
    expect(routes).toContain("route: '/messages/send',");
    expect(routes).toContain("route: '/threadline/relay-send',");
  });
});
