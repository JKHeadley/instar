// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * Tier-3 E2E "feature is alive" lifecycle test for Secure A2A Verified Pairing
 * (docs/specs/secure-a2a-verified-pairing.md §6 — the single most important test).
 *
 * Boots the REAL AgentServer on the production boot path (mirroring
 * tests/e2e/threadline-negotiator-alive.test.ts: a real AgentServer + StateManager,
 * with the production-shaped dependency — here the real AgentTrustManager injected
 * via `unifiedTrust`, exactly as server.ts does). Then it drives the FULL feature
 * end-to-end to prove it is wired, not unit-green-only:
 *
 *   1. Production init → `threadline.verifiedPairing.enabled = true` (explicit, so the
 *      dev-gate honors it regardless of developmentAgent).
 *   2. The pairing routes are ALIVE (200, never 503) — list/detail.
 *   3. Two in-process agents derive the SAME SAS from a shared secret (the handshake
 *      output), recorded as a pending-verification pairing on the real trust manager.
 *   4. The operator-PIN verify route flips the pairing to `mutual-verified`
 *      (markMutualVerified — the SOLE writer; the agent Bearer token alone cannot).
 *   5. A credential-share to the verified peer is ALLOWED (encrypted path).
 *   6. A credential-share to a NON-verified peer is REFUSED (fail-closed, FD9).
 *   7. A credential to a verified peer over the PLAINTEXT-only path is REFUSED
 *      (a credential must traverse the encrypted+signed path, §3.5).
 *
 * If this file is hit by a better-sqlite3 NODE_MODULE_VERSION ABI mismatch in the
 * worktree, that is an environment artifact (the worktree symlinks instar-main's
 * node_modules); it builds fresh and passes in CI. This test deliberately avoids any
 * sqlite-backed store so it stays clean of that artifact.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import express from 'express';
import request from 'supertest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { MemoryPrivacy } from '../../src/users/MemoryPrivacy.js';
import { AgentServer } from '../../src/server/AgentServer.js';
import { ExternalOperationGate } from '../../src/core/ExternalOperationGate.js';
import { buildStandingPeerSend } from '../../src/threadline/StandingPeerSend.js';
import { StateManager } from '../../src/core/StateManager.js';
import * as pinModule from '../../src/threadline/encryptToPinned.js';
import { AgentTrustManager } from '../../src/threadline/AgentTrustManager.js';
import { HandshakeManager } from '../../src/threadline/HandshakeManager.js';
import {
  assertCanShareCredential,
  evaluateOutboundCredentialShare,
} from '../../src/threadline/CredentialShareGate.js';
import {
  generateIdentityKeyPair,
  deriveSASv2,
  deriveSasBitsV2,
  deriveSasFingerprintV2,
  derivePairingIdV2,
} from '../../src/threadline/ThreadlineCrypto.js';
import { computeFingerprint } from '../../src/threadline/client/MessageEncryptor.js';
import { ThreadLog } from '../../src/threadline/ThreadLog.js';
import { ListenerSessionManager } from '../../src/threadline/ListenerSessionManager.js';
import type { InstarConfig } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

function createMockSessionManager() {
  return {
    listRunningSessions: () => [],
    getCachedRunningSessions: () => ({ count: 0, sessions: [] }),
    getSession: () => null,
  };
}

interface Peer {
  idPub: Buffer;
  idPriv: Buffer;
  fp: string;
}
function makePeer(): Peer {
  const kp = generateIdentityKeyPair();
  return { idPub: kp.publicKey, idPriv: kp.privateKey, fp: computeFingerprint(kp.publicKey) };
}

// Encrypted-path probe stub (the §3.5 "this peer has an encrypted+signed channel" oracle).
// `isChannelBoundToPairing` stands in for the real X25519-binding check (exercised for real in
// threadline-pairing-v2-relay-agents.test.ts).
const encryptedPath = (known: boolean) => ({ hasEncryptedSendPath: () => known, isChannelBoundToPairing: () => known, ...(known ? { sendCredentialToPinned: () => ({ messageId: 'm', threadId: 't' }) } : {}) });

const AUTH = 'test-e2e-verified-pairing';
const DASHBOARD_PIN = '654321';

describe('Secure A2A Verified Pairing E2E lifecycle (feature is alive)', () => {
  let tmpDir: string;
  let stateDir: string;
  let server: AgentServer;
  let app: express.Express;
  let trustManager: AgentTrustManager;
  let memoryPrivacy: MemoryPrivacy;
  const pinnedSubmissions: Array<{ fp: string; message: string }> = [];

  // The local agent and the peer it pairs with (Dawn).
  const self = makePeer();
  const peer = makePeer();
  // A second, NON-verified peer (the fail-closed control).
  const stranger = makePeer();

  // Shared-secret-derived SAS for the self↔peer handshake (computed inline at
  // handshake completion per FD4 — never persisted).
  const sasWords = deriveSASv2(self.idPub, peer.idPub);
  const sasFingerprint = deriveSasFingerprintV2(deriveSasBitsV2(self.idPub, peer.idPub));
  const pairingId = derivePairingIdV2(self.idPub, peer.idPub);

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'verified-pairing-e2e-'));
    stateDir = path.join(tmpDir, '.instar');
    fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'threadline'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
    fs.writeFileSync(
      path.join(stateDir, 'config.json'),
      JSON.stringify({ port: 0, projectName: 'e2e', agentName: 'E2E' }),
    );

    const config: InstarConfig = {
      projectName: 'e2e',
      projectDir: tmpDir,
      stateDir,
      port: 0,
      authToken: AUTH,
      dashboardPin: DASHBOARD_PIN,
      requestTimeoutMs: 10000,
      version: '0.0.0',
      sessions: {
        claudePath: '/usr/bin/echo',
        maxSessions: 3,
        defaultMaxDurationMinutes: 30,
        protectedSessions: [],
        monitorIntervalMs: 5000,
      },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
      messaging: [],
      monitoring: {},
      updates: {},
      // The feature flag is set EXPLICITLY true so the dev-gate honors it
      // regardless of developmentAgent (the route uses resolveDevAgentGate).
      threadline: { verifiedPairing: { enabled: true, dryRun: false, credentialShareEnforced: true } },
    } as InstarConfig;

    // Mirror production: a REAL AgentTrustManager wired via `unifiedTrust`.
    trustManager = new AgentTrustManager({ stateDir });
    memoryPrivacy = new MemoryPrivacy({
      stateDir, instarRoot: path.join(tmpDir, 'instar-root'), agentId: 'e2e',
      config: () => ({ enabled: true }), users: () => [], reachable: () => ({}),
    });
    server = new AgentServer({
      config,
      memoryPrivacy,
      threadResumeMap: { get: (id: string) => id === 'fixture-thread' ? { peerFingerprint: peer.fp } : null },
      sessionManager: createMockSessionManager() as never,
      state: new StateManager(stateDir),
      unifiedTrust: { trustManager } as never,
      handshakeManager: new HandshakeManager(stateDir, 'e2e'),
      operationGate: new ExternalOperationGate({ stateDir }),
      threadLog: new ThreadLog(stateDir),
      listenerManager: new ListenerSessionManager(stateDir, AUTH),
      standingPeerSend: buildStandingPeerSend({
        trustManager,
        threadResumeMap: { get: (threadId) => threadId === 'fixture-thread' ? { peerFingerprint: peer.fp } : null },
        relayClient: {
          sendOrdinaryToPinned: (fp, _key, message) => {
            pinnedSubmissions.push({ fp, message });
            return { messageId: 'pinned-probe', threadId: 'pinned-thread' };
          },
        },
        lease: () => ({ holder: 'fixture', epoch: 1 }),
        activeGrantId: () => 'fixture-owner-policy',
      }),
    } as never);
    await server.start();
    app = server.getApp();

    // ── Step 3: the two in-process agents complete a handshake. Both ends derive
    // the SAME SAS from the same shared secret (deterministic, FD2). Record the
    // pending pairing on the REAL trust manager (the post-handshake state).
    const peerSas = deriveSASv2(peer.idPub, self.idPub);
    // SAS is order-independent (salt = sort(idPubA‖idPubB)) — both sides agree.
    expect(peerSas).toEqual(sasWords);
    trustManager.recordPendingVerification(peer.fp, {
      pairingId,
      peerIdentityPub: peer.idPub.toString('hex'),
      sasWords,
      sasFingerprint,
      ownFp: self.fp,
      displayName: 'dawn',
    });
  });

  it('leaves one note for the agent when an accepted invitation has waited three days', async () => {
    const { SharedStateLedger } = await import('../../src/core/SharedStateLedger.js');
    const dir = path.join(tmpDir, 'waiting-invite');
    const manager = new AgentTrustManager({ stateDir: dir });
    const key = makePeer().idPub.toString('hex');
    expect(manager.recordInviteAccepted(key.slice(0, 32), { peerIdentityPub: key })).toBe(true);
    const due = Date.parse(manager.getProfileByFingerprint(key.slice(0, 32))!.pairingRecordedAt!) + 72 * 60 * 60_000;
    const ledger = new SharedStateLedger({ stateDir: dir, config: {}, salt: 'fixture' });
    // Optional call: without the reminder this case says what is missing, the empty ledger.
    await manager.remindUnfinishedInvites?.(ledger, () => true, due);
    expect((await ledger.recent()).map((entry) => entry.subject)).toEqual(['Unfinished Threadline pairing']);
  });

  it('records one internal reminder at three days across standby and restart and skips closed, paused and undated invitations', async () => {
    const { SharedStateLedger } = await import('../../src/core/SharedStateLedger.js');
    const dir = path.join(tmpDir, 'aged-invites');
    const open = () => new AgentTrustManager({ stateDir: dir });
    const notes = () => new SharedStateLedger({ stateDir: dir, config: {}, salt: 'fixture' });
    const manager = open();
    const accept = () => {
      const key = makePeer().idPub.toString('hex');
      const fp = key.slice(0, 32);
      expect(manager.recordInviteAccepted(fp, { peerIdentityPub: key })).toBe(true);
      return { key, fp };
    };
    const finished = accept();
    expect(manager.markInviteVerified(finished.fp, { peerIdentityPub: finished.key, via: 'fixture' })).toBe(true);
    expect(manager.demoteInvitePairing(accept().fp, 'duplicate')).toBe(true);
    delete manager.getProfileByFingerprint(accept().fp)!.pairingRecordedAt;
    const pending = accept();
    const profile = manager.getProfileByFingerprint(pending.fp)!;
    const before = { level: profile.level, source: profile.source };
    const due = Date.parse(profile.pairingRecordedAt!) + 72 * 60 * 60_000;
    const ledger = notes();
    expect(await manager.remindUnfinishedInvites(ledger, () => true, due - 1)).toBe(0);
    expect(await manager.remindUnfinishedInvites(ledger, () => false, due)).toBe(0);
    expect(await manager.remindUnfinishedInvites(ledger, () => true, due)).toBe(1);
    const restarted = open();
    expect(await restarted.remindUnfinishedInvites(notes(), () => true, due + 1)).toBe(0);
    expect(restarted.getProfileByFingerprint(pending.fp)).toMatchObject({ ...before, pairingState: 'invite-accepted' });
    expect(await notes().recent()).toEqual([expect.objectContaining({
      kind: 'note', summary: expect.stringContaining('first check that no new invitation is already open'),
      dedupKey: expect.stringContaining(pending.fp),
    })]);
  });

  afterAll(async () => {
    await server.stop();
    SafeFsExecutor.safeRmSync(tmpDir, {
      recursive: true,
      force: true,
      operation: 'tests/e2e/threadline-verified-pairing-alive.test.ts',
    });
  });

  it('authenticated health distinguishes a missing invite at takeover from recovery', async () => {
    expect(pinModule).toHaveProperty('InvitePins');
    const invited = makePeer();
    const other = path.join(tmpDir, 'outbound-origin');
    fs.mkdirSync(path.join(other, 'threadline'), { recursive: true });
    const origin = new AgentTrustManager({ stateDir: other });
    const key = invited.idPub.toString('hex');
    expect(origin.markInviteVerified(invited.fp, { peerIdentityPub: key, via: 'fixture' })).toBe(true);
    origin.flush();
    const pair = crypto.generateKeyPairSync('ed25519');
    const common = {
      active: () => true, enabled: () => undefined, allowed: () => true,
      sign: (text: string) => crypto.sign(null, Buffer.from(text), pair.privateKey).toString('base64'),
      verify: (_id: string, text: string, sig: string) =>
        crypto.verify(null, Buffer.from(text), pair.publicKey, Buffer.from(sig, 'base64')),
    };
    const a = new pinModule.InvitePins({ ...common, self: 'a', stateDir: other, trust: origin });
    const b = new pinModule.InvitePins({ ...common, self: 'b', stateDir, trust: trustManager });
    const health = async () => (await request(app).get('/threadline/health')
      .set('Authorization', `Bearer ${AUTH}`).expect(200)).body.outboundInvitePins;
    expect(await health()).toMatchObject({ state: 'unknown', known: 0 });
    const first = b.begin('a')!;
    await b.receive('a', first, a.advertise('b', first), async () => undefined);
    expect(await health()).toMatchObject({ state: 'degraded', missing: 1 });
    const next = b.begin('a')!;
    await b.receive('a', next, a.advertise('b', next), async page => a.serve('b', page));
    expect(await health()).toMatchObject({ state: 'covered', missing: 0 });
    expect(trustManager.getProfileByFingerprint(invited.fp)).toBeNull();
  });

  it('GET /threadline/pairing is ALIVE (200, not 503/404) when enabled', async () => {
    const res = await request(app).get('/threadline/pairing').set('Authorization', `Bearer ${AUTH}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.pairings)).toBe(true);
    const p = res.body.pairings.find((x: { peerFp: string }) => x.peerFp === peer.fp);
    expect(p).toBeDefined();
    expect(p.state).toBe('pending-verification');
    // SAS words NEVER appear on the list route. Assert on the FIELD and on the
    // joined 6-word phrase — never a lone word: SAS words come from a 2048-word
    // common-English list, and a single word can legitimately collide with other
    // response content (observed 2026-07-02: sasWords[0] === 'setup' false-
    // positived against trustSource 'setup-default').
    expect(p.sasWords).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toContain(sasWords.join(' '));
    expect(JSON.stringify(res.body)).not.toContain(JSON.stringify(sasWords).slice(1, -1));
  });

  it('GET /threadline/pairing/:peerFp WITH a valid PIN surfaces the SAS while pending (§3.9)', async () => {
    const res = await request(app)
      .get(`/threadline/pairing/${peer.fp}`)
      .set('Authorization', `Bearer ${AUTH}`)
      .send({ pin: DASHBOARD_PIN });
    expect(res.status).toBe(200);
    expect(res.body.pairing.sasWords).toEqual(sasWords);
  });

  it('credential-share to the pending (not-yet-verified) peer is REFUSED — fail-closed', () => {
    const d = evaluateOutboundCredentialShare(trustManager, encryptedPath(true), peer.fp);
    expect(d.allow).toBe(false);
    expect(d.reason).toBe('peer-not-mutually-verified');
  });

  it('the operator-PIN verify route flips the pairing to mutual-verified (markMutualVerified, FD7)', async () => {
    const res = await request(app)
      .post(`/threadline/pairing/${peer.fp}/verify`)
      .set('Authorization', `Bearer ${AUTH}`)
      .send({ words: sasWords, pin: DASHBOARD_PIN });
    expect(res.status).toBe(200);
    expect(res.body.state).toBe('mutual-verified');
    // The REAL trust manager state mutated through the SOLE writer.
    const profile = trustManager.getProfileByFingerprint(peer.fp);
    expect(profile?.pairingState).toBe('mutual-verified');
    expect(profile?.source).toBe('mutual-verified');
  });

  it('admits ordinary messages after pairing without giving a scoped conversation the agent credential’s reach', async () => {
    const scoped = memoryPrivacy.issueSessionToken('fixture-session', { kind: 'owner' }, 'telegram:topic:42');
    const evaluate = (token: string, tool_name: string, extra: Record<string, string>) =>
      request(app).post('/operations/evaluate').auth(token, { type: 'bearer' }).set('X-Instar-Request', '1')
        .send({ service: 'threadline', mutability: 'modify', reversibility: 'reversible', description: 'Threadline send',
          tool_name, tool_input: { agentId: peer.fp, message: 'Are the changes ready?', ...extra } });
    const reply = { threadId: 'fixture-thread', inReplyTo: 'fixture-question' };
    const tool = 'mcp__threadline__threadline_send';
    const denied = await evaluate(scoped, tool, reply);
    expect(denied.status).toBe(403);
    expect(denied.body.error).toBe('not-available-to-this-session');
    for (const name of [tool, 'threadline_send']) {
      for (const input of [{}, reply] as Record<string, string>[]) {
        const r = await evaluate(AUTH, name, input);
        expect(r.status).toBe(200);
        expect(r.body.action).toBe('proceed');
      }
    }
    expect(pinnedSubmissions).toEqual([]);
  });

  it('says that the answered message could not be verified when a reply to a paired agent is refused', async () => {
    const res = await request(app).post('/threadline/relay-send').set({ Authorization: `Bearer ${AUTH}`, 'X-Instar-Request': '1' })
      .send({ targetAgent: peer.fp, message: 'Thanks, noted.', threadId: 'thread-elsewhere', inReplyTo: 'fixture-question' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('inReplyTo must name an authenticated inbound on this thread. '
      + 'This machine could not verify the message you are answering in this thread. Nothing was sent. Do not retry.');
    expect(pinnedSubmissions).toEqual([]);
  });

  it('wires the verified standing send through AgentServer and confines it to the paired key', async () => {
    const auth = { Authorization: `Bearer ${AUTH}`, 'X-Instar-Request': '1' };
    const evaluate = (agentId: string) => request(app).post('/operations/evaluate').set(auth)
      .send({ service: 'threadline', mutability: 'modify', reversibility: 'reversible', description: 'Threadline send',
        tool_name: 'mcp__threadline__threadline_send',
        tool_input: { agentId, message: 'fixture message', threadId: 'fixture-thread', dispatch: 'standing' } });

    expect((await evaluate(stranger.fp)).body.action).toBe('block');
    expect((await evaluate(peer.fp)).body.action).toBe('proceed');
    const body = { targetAgent: peer.fp, message: 'fixture message', threadId: 'fixture-thread', dispatch: 'standing' };
    const unauthenticated = await request(app).post('/threadline/relay-send').set('X-Instar-Request', '1').send(body);
    expect(unauthenticated.status).toBe(401);
    expect(pinnedSubmissions).toEqual([]);
    const sent = await request(app).post('/threadline/relay-send').set(auth).send(body);
    expect(sent.status).toBe(200);
    expect(sent.body).toMatchObject({ accepted: false, delivered: false, deliveryOutcome: 'submitted-locally', deliveryPath: 'standing-pinned' });
    expect(pinnedSubmissions).toEqual([{ fp: peer.fp, message: 'fixture message' }]);
  });

  it('credential-share to the VERIFIED peer is now ALLOWED (encrypted path)', () => {
    const d = evaluateOutboundCredentialShare(trustManager, encryptedPath(true), peer.fp);
    expect(d.allow).toBe(true);
    expect(d.reason).toBeUndefined();
    // assertCanShareCredential (the agent-facing READ) agrees.
    expect(assertCanShareCredential(trustManager, peer.fp).allow).toBe(true);
  });

  it('credential-share to the verified peer over the PLAINTEXT-only path is REFUSED (§3.5)', () => {
    const d = evaluateOutboundCredentialShare(trustManager, encryptedPath(false), peer.fp);
    expect(d.allow).toBe(false);
    expect(d.reason).toBe('credential-requires-encrypted-path');
  });

  it('credential-share to a NON-verified stranger is REFUSED (fail-closed, FD9)', () => {
    const d = evaluateOutboundCredentialShare(trustManager, encryptedPath(true), stranger.fp);
    expect(d.allow).toBe(false);
    expect(d.reason).toBe('peer-not-mutually-verified');
  });

  it('the routes 503 when the feature flag is OFF (byte-identical legacy behavior)', async () => {
    // A fresh server with the flag explicitly OFF — proves the dark posture.
    const offDir = fs.mkdtempSync(path.join(os.tmpdir(), 'verified-pairing-off-'));
    const offState = path.join(offDir, '.instar');
    fs.mkdirSync(path.join(offState, 'state', 'sessions'), { recursive: true });
    fs.mkdirSync(path.join(offState, 'threadline'), { recursive: true });
    fs.mkdirSync(path.join(offState, 'logs'), { recursive: true });
    fs.writeFileSync(path.join(offState, 'config.json'), JSON.stringify({ port: 0 }));
    const offTm = new AgentTrustManager({ stateDir: offState });
    const offServer = new AgentServer({
      config: {
        projectName: 'e2e-off', projectDir: offDir, stateDir: offState, port: 0, authToken: AUTH,
        requestTimeoutMs: 10000, version: '0.0.0',
        sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
        scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
        messaging: [], monitoring: {}, updates: {},
        // Explicit false — NOT developmentAgent, so the dev-gate resolves OFF.
        threadline: { verifiedPairing: { enabled: false } },
      } as InstarConfig,
      sessionManager: createMockSessionManager() as never,
      state: new StateManager(offState),
      unifiedTrust: { trustManager: offTm } as never,
    } as never);
    await offServer.start();
    const offApp = offServer.getApp();
    try {
      const res = await request(offApp).get('/threadline/pairing').set('Authorization', `Bearer ${AUTH}`);
      expect(res.status).toBe(503);
    } finally {
      await offServer.stop();
      SafeFsExecutor.safeRmSync(offDir, { recursive: true, force: true, operation: 'tests/e2e/threadline-verified-pairing-alive.test.ts:off' });
    }
  });
});
