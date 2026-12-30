/**
 * A2A inbound message-id ledger — E2E "feature is alive" tier
 * (docs/specs/a2a-inbound-id-ledger.md).
 *
 * Production initialization path:
 *  - the controller is built with the exact `buildInboundIdLedgerController`
 *    server.ts calls at the inbound-queue sweep site (dev gate, live config),
 *    and opens the real on-disk file at boot;
 *  - a real in-repo RelayServer + the real `bootstrapThreadline` relay client
 *    deliver a peer's message, and the relay `gate-passed` consumer runs through
 *    the same `runRelayInboundWithLedger` server.ts uses — the row is written
 *    before the hand-off and a redelivered copy is re-admitted with the notice;
 *  - a real AgentServer serves the capability per probe and the read route
 *    (200, not 503); the prune runs; a backup snapshot excludes the file;
 *  - two real servers: an id handed off on server A and resent (resend:true) to
 *    server B is delivered on B with the "another of my machines" notice via
 *    the annotate-only peer read over real HTTP; with A stopped it is delivered
 *    with the plain resent-copy notice.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RelayServer } from '../../../src/threadline/relay/RelayServer.js';
import { RelayClient } from '../../../src/threadline/client/RelayClient.js';
import { computeFingerprint, deriveX25519PublicKey } from '../../../src/threadline/client/MessageEncryptor.js';
import { generateIdentityKeyPair } from '../../../src/threadline/ThreadlineCrypto.js';
import { bootstrapThreadline } from '../../../src/threadline/ThreadlineBootstrap.js';
import { HandshakeManager } from '../../../src/threadline/HandshakeManager.js';
import { InboundMessageGate } from '../../../src/threadline/InboundMessageGate.js';
import {
  buildInboundIdLedgerController,
  resolveInboundIdLedgerPath,
  RESENT_COPY_NOTICE,
  PEER_HANDOFF_NOTICE,
  type InboundIdLedgerController,
} from '../../../src/threadline/InboundIdLedger.js';
import { A2ADeliveryTracker } from '../../../src/threadline/A2ADeliveryTracker.js';
import { recordInboundAck } from '../../../src/threadline/recordInboundAck.js';
import { ThreadLog } from '../../../src/threadline/ThreadLog.js';
import { ConversationStore } from '../../../src/threadline/ConversationStore.js';
import { ThreadMessageRecorder } from '../../../src/threadline/recordThreadMessage.js';
import { classifyRelayIngress, recordGatePassedIngress } from '../../../src/threadline/relayIngressHistory.js';
import { A2ARedeliverySentinel, createOutboxRedeliver } from '../../../src/monitoring/A2ARedeliverySentinel.js';
import { runRelayInboundWithLedger, createPeerHandoffAnnotator, admitRelayInbound } from '../../../src/threadline/inboundIdLedgerWiring.js';
import { AgentServer } from '../../../src/server/AgentServer.js';
import { BackupManager } from '../../../src/core/BackupManager.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { createTempProject, createMockSessionManager } from '../../helpers/setup.js';
import type { TempProject } from '../../helpers/setup.js';
import type { InstarConfig } from '../../../src/core/types.js';
import { useHermeticHome } from '../../setup/hermetic-home.js';

// HOME → temp for every test here: bootstrapThreadline() writes the user-scope
// ~/.claude.json, and this file must never touch the operator's real one.
useHermeticHome();

const waitFor = async (cond: () => boolean, ms = 10_000): Promise<void> => {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > ms) throw new Error('timed out waiting for condition');
    await new Promise((r) => setTimeout(r, 50));
  }
};

function configFor(project: TempProject, name: string, auth: string): InstarConfig {
  return {
    projectName: name, projectDir: project.dir, stateDir: project.stateDir, port: 0, authToken: auth,
    requestTimeoutMs: 5000, version: '0.9.81', developmentAgent: true,
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
    messaging: [], monitoring: {}, updates: {}, users: [],
    threadline: { relayEnabled: false, inboundIdLedger: { retentionDays: 14 } },
  } as InstarConfig;
}

function productionController(config: InstarConfig): InboundIdLedgerController {
  // Exactly the server.ts construction (live block read; enabled omitted uses the runtime default).
  return buildInboundIdLedgerController({
    stateDir: config.stateDir,
    agentId: config.projectName,
    developmentAgent: config.developmentAgent,
    readBlock: () => config.threadline?.inboundIdLedger,
  });
}

describe('inbound-id ledger — production path is alive', () => {
  let relay: RelayServer;
  let relayUrl: string;
  let tmp: string;
  let stateDir: string;
  let boot: Awaited<ReturnType<typeof bootstrapThreadline>>;
  let controller: InboundIdLedgerController;
  let tracker: A2ADeliveryTracker;
  let history: ThreadLog;
  let recorder: ThreadMessageRecorder;
  let projectA: TempProject;
  let projectB: TempProject;
  let serverA: AgentServer;
  let serverB: AgentServer;
  let controllerA: InboundIdLedgerController;
  let controllerB: InboundIdLedgerController;
  let urlA = '';
  const handled: Array<{ notice: string | null }> = [];

  beforeAll(async () => {
    relay = new RelayServer({
      port: 0,
      rateLimitConfig: { perAgentPerMinute: 1000, perAgentPerHour: 10000, perIPPerMinute: 10000, globalPerMinute: 50000, discoveryPerMinute: 100, authAttemptsPerMinute: 100 },
      abuseDetectorConfig: { sybilFirstHourLimit: 10000, sybilSecondHourLimit: 10000, spamUniqueRecipientsPerMinute: 10000 },
    });
    await relay.start();
    relayUrl = `ws://127.0.0.1:${relay.address!.port}/v1/connect`;

    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'inbound-ledger-alive-'));
    stateDir = path.join(tmp, 'state');
    const projectDir = path.join(tmp, 'project');
    fs.mkdirSync(stateDir, { recursive: true });
    fs.mkdirSync(projectDir, { recursive: true });
    const kp = generateIdentityKeyPair();
    fs.writeFileSync(path.join(stateDir, 'identity.json'), JSON.stringify({
      publicKey: kp.publicKey.toString('base64'), privateKey: kp.privateKey.toString('base64'),
      privateKeyEncryption: 'none', createdAt: new Date().toISOString(),
    }));

    // Boot order: the ledger opens before the relay starts delivering.
    controller = buildInboundIdLedgerController({
      stateDir, agentId: 'ledger-agent', developmentAgent: true, readBlock: () => ({ retentionDays: 14 }),
    });
    expect(controller.current()).not.toBeNull();
    expect(fs.existsSync(resolveInboundIdLedgerPath(stateDir, 'ledger-agent'))).toBe(true);

    tracker = A2ADeliveryTracker.openMemory();
    history = new ThreadLog(stateDir);
    recorder = new ThreadMessageRecorder({ threadLog: history, conversationStore: new ConversationStore(stateDir), headCacheCoalesceMs: 0 });
    boot = await bootstrapThreadline({ agentName: 'ledger-agent', stateDir, projectDir, port: 4040, relayEnabled: true, relayUrl });
    expect(boot.relayClient?.connectionState).toBe('connected');
    boot.relayClient!.on('gate-passed', (decision) => {
      void runRelayInboundWithLedger(
        decision,
        { ledger: () => controller.current(), tracker: () => tracker, extractMessageId: (m) => InboundMessageGate.extractMessageId(m as never) },
        async (ticket, notice) => {
          const content = decision.message?.content;
          const classification = classifyRelayIngress(decision.message);
          recordGatePassedIngress(recorder, decision, classification, 'thread-invented');
          recordInboundAck({ a2aDeliveryTracker: tracker }, {
            threadId: decision.message?.threadId,
            authenticatedPeerFingerprint: decision.message?.from,
            ...(content && typeof content === 'object' && Object.prototype.hasOwnProperty.call(content, 'inReplyTo')
              ? { inReplyTo: (content as { inReplyTo: unknown }).inReplyTo } : {}),
            ...(content && typeof content === 'object' && Object.prototype.hasOwnProperty.call(content, 'inReplyToIds')
              ? { inReplyToIds: (content as { inReplyToIds: unknown }).inReplyToIds } : {}),
          }, { admission: ticket, receiptOnly: classification.isAutoAck || !!classification.kindedAck });
          if (classification.isAutoAck || classification.kindedAck) { ticket?.recordNoReply(); return; }
          handled.push({ notice }); ticket?.recordHandoff('listener');
        },
      );
    });

    // Two real servers for the cross-machine annotation.
    projectA = createTempProject();
    projectB = createTempProject();
    const cfgA = configFor(projectA, 'machine-a', 'tok-a');
    const cfgB = configFor(projectB, 'machine-b', 'tok-b');
    controllerA = productionController(cfgA);
    controllerB = productionController(cfgB);
    serverA = new AgentServer({ config: cfgA, sessionManager: createMockSessionManager() as never, state: projectA.state, inboundIdLedger: controllerA, handshakeManager: new HandshakeManager(projectA.stateDir, 'machine-a') } as never);
    serverB = new AgentServer({ config: cfgB, sessionManager: createMockSessionManager() as never, state: projectB.state, inboundIdLedger: controllerB } as never);
    await serverA.start();
    await serverB.start();
    const addr = (serverA as unknown as { server: { address(): { port: number } } }).server.address();
    urlA = `http://127.0.0.1:${addr.port}`;
  }, 30_000);

  afterAll(async () => {
    await serverA?.stop();
    await serverB?.stop();
    controllerA?.close();
    controllerB?.close();
    await boot?.shutdown();
    controller?.close();
    tracker?.close();
    await relay.stop();
    projectA?.cleanup();
    projectB?.cleanup();
    SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/e2e/threadline/inbound-id-ledger-alive.test.ts' });
  });

  it('a real relay delivery is recorded before the hand-off; a redelivered copy is re-admitted with the notice', async () => {
    const peerId = generateIdentityKeyPair();
    const peerFp = computeFingerprint(peerId.publicKey);
    const peer = new RelayClient(
      { relayUrl, name: `ledger-peer-${process.pid}`, framework: 'test', capabilities: ['conversation'], version: '1.0.0', visibility: 'public' },
      { fingerprint: peerFp, publicKey: peerId.publicKey, privateKey: peerId.privateKey, x25519PublicKey: deriveX25519PublicKey(peerId.privateKey), createdAt: new Date().toISOString() },
      { acquireAllowed: () => true },
    );
    await peer.connect();
    tracker.recordSent({ messageId: 'older-question', peerFp, threadId: 'question-thread', sentAt: '2020-01-01T00:00:00.000Z' });
    tracker.recordSent({ messageId: 'exact-question', peerFp, threadId: 'question-thread', sentAt: '2020-01-01T00:01:00.000Z' });
    const messageId = `e2e-${Date.now()}`;
    peer.sendMessage({
      from: peerFp, to: boot.relayClient!.fingerprint!, threadId: 'thread-e2e', messageId,
      payload: Buffer.from(JSON.stringify({ text: 'hello over the relay', type: 'chat', inReplyTo: 'exact-question' })).toString('base64'),
      timestamp: new Date().toISOString(),
    } as never);
    const key = `unverified:${peerFp}`;
    await waitFor(() => controller.current()!.getRow(key, messageId)?.disposition === 'handed-off');
    expect(controller.current()!.getRow(key, messageId)).toMatchObject({ ingress: 'relay-unknown-sender', path: 'listener', readmissions: 0 });
    expect(handled[handled.length - 1].notice).toBeNull();
    expect(tracker.get('exact-question')?.state).toBe('acked');
    expect(tracker.get('older-question')?.state).toBe('awaiting-ack');

    // A relay-flushed queued copy of the same id (the relay refuses a live same-id
    // resend inside its replay window, so re-emit the gate-passed frame it would
    // produce): a non-durable hand-off is delivered again, labelled.
    boot.relayClient!.emit('gate-passed', {
      action: 'pass', reason: 'relay-authenticated', trustLevel: 'verified', fingerprint: peerFp,
      message: { from: peerFp, threadId: 'thread-e2e', messageId, content: { content: 'hello over the relay' }, timestamp: '' },
    });
    await waitFor(() => (controller.current()!.getRow(key, messageId)?.readmissions ?? 0) === 1);
    await waitFor(() => handled.length >= 2);
    expect(handled[handled.length - 1].notice).toBe(RESENT_COPY_NOTICE);
    peer.disconnect();
  });

  it('the production reply checks suppress retry of two questions after a real unreferenced relay answer', async () => {
    const readerModule = '../../../src/threadline/' + 'ThreadReplyReconciler.js';
    const { createThreadReplyChecks } = await import(readerModule);
    const id = generateIdentityKeyPair();
    const fp = computeFingerprint(id.publicKey);
    const peer = new RelayClient(
      { relayUrl, name: `history-peer-${process.pid}`, framework: 'test', capabilities: ['conversation'], version: '1.0.0', visibility: 'public' },
      { fingerprint: fp, publicKey: id.publicKey, privateKey: id.privateKey, x25519PublicKey: deriveX25519PublicKey(id.privateKey), createdAt: new Date().toISOString() },
      { acquireAllowed: () => true },
    );
    await peer.connect();
    try {
      const threadId = 'thread-history-proof';
      const sentAt = '2020-01-01T00:00:00.000Z';
      for (const messageId of ['history-a', 'history-b']) {
        tracker.recordSent({ messageId, peerFp: fp, threadId, sentAt });
        history.append({ threadId, messageId, direction: 'outbound', peerFingerprint: fp,
          contentDigest: messageId, textRef: { kind: 'inline', text: 'Invented question.' }, createdAt: sentAt });
      }
      peer.sendMessage({ from: fp, to: boot.relayClient!.fingerprint!, threadId, messageId: 'history-combined',
        payload: Buffer.from(JSON.stringify({ text: 'Invented combined response.', type: 'chat' })).toString('base64'),
        timestamp: new Date().toISOString() } as never);
      await waitFor(() => controller.current()!.getRow(`unverified:${fp}`, 'history-combined')?.disposition === 'handed-off');
      const checks = createThreadReplyChecks({ threadLog: history, inboundLedger: controller.current(), tracker });
      expect(checks.reconcileReply(tracker.get('history-a')!).kind).toBe('unknown');
      expect(checks.reconcileReply(tracker.get('history-b')!).kind).toBe('unknown');
      expect(checks.peerMayBeReportedSilent(fp)).toBe(false);
      peer.sendMessage({ from: fp, to: boot.relayClient!.fingerprint!, threadId, messageId: 'history-exact-receipt',
        payload: Buffer.from(JSON.stringify({ text: 'Invented receipt.', type: 'ack', inReplyTo: 'history-a' })).toString('base64'),
        timestamp: new Date().toISOString() } as never);
      await waitFor(() => controller.current()!.getRow(`unverified:${fp}`, 'history-exact-receipt')?.disposition === 'no-reply');
      expect(checks.reconcileReply(tracker.get('history-a')!).kind).toBe('received');
      expect(checks.reconcileReply(tracker.get('history-b')!).kind).toBe('unknown');
      let sent = 0, warned = 0;
      const sentinel = new A2ARedeliverySentinel({ tracker, ...checks,
        redeliver: () => { sent++; return true; }, raiseAttention: () => { warned++; } }, { enabled: true, ttlMs: 1000, maxAttempts: 1 });
      await sentinel.tick();
      expect([sent, warned]).toEqual([0, 0]);
      expect(tracker.get('history-a')?.state).toBe('awaiting-ack');
      expect(tracker.get('history-b')?.state).toBe('awaiting-ack');
    } finally { peer.disconnect(); }
  });

  it('a real relay reply naming the fresh resend settles its original row only', async () => {
    const id = generateIdentityKeyPair();
    const fp = computeFingerprint(id.publicKey);
    const peer = new RelayClient(
      { relayUrl, name: `copy-peer-${process.pid}`, framework: 'test', capabilities: ['conversation'], version: '1.0.0', visibility: 'public' },
      { fingerprint: fp, publicKey: id.publicKey, privateKey: id.privateKey, x25519PublicKey: deriveX25519PublicKey(id.privateKey), createdAt: new Date().toISOString() },
      { acquireAllowed: () => true },
    );
    await peer.connect();
    try {
      tracker.recordSent({ messageId: 'copy-older', peerFp: fp, threadId: 'copy-work', sentAt: '2020-01-01T00:00:00.000Z' });
      tracker.recordSent({ messageId: 'copy-question', peerFp: fp, threadId: 'copy-work', sentAt: '2020-01-01T00:01:00.000Z' });
      let copyId = '';
      const redeliver = createOutboxRedeliver({
        readOutboxEntry: () => ({ text: 'fictional resend', threadId: 'copy-work' }),
        sendAuto: (...args) => boot.relayClient!.sendAuto(...args),
        recordRedelivery: (entry, freshId) => {
          copyId = freshId;
          tracker.recordRedeliveryCopy(entry.messageId, freshId, entry.peerFp, entry.threadId);
        },
      });
      expect(redeliver(tracker.get('copy-question')!)).toBe(true);
      expect(copyId).not.toBe('');
      const answerId = `copy-answer-${Date.now()}`;
      peer.sendMessage({
        from: fp, to: boot.relayClient!.fingerprint!, threadId: 'copy-work', messageId: answerId,
        payload: Buffer.from(JSON.stringify({ text: 'fictional reply', type: 'chat', inReplyTo: copyId })).toString('base64'),
        timestamp: new Date().toISOString(),
      } as never);
      await waitFor(() => controller.current()!.getRow(`unverified:${fp}`, answerId)?.disposition === 'handed-off');
      expect(tracker.get('copy-question')?.state).toBe('acked');
      expect(tracker.get('copy-older')?.state).toBe('awaiting-ack');
    } finally { peer.disconnect(); }
  });

  it('a real relay combined reply settles its named list and a repeated copy cannot expand it', async () => {
    const id = generateIdentityKeyPair();
    const fp = computeFingerprint(id.publicKey);
    const peer = new RelayClient(
      { relayUrl, name: `list-peer-${process.pid}`, framework: 'test', capabilities: ['conversation'], version: '1.0.0', visibility: 'public' },
      { fingerprint: fp, publicKey: id.publicKey, privateKey: id.privateKey, x25519PublicKey: deriveX25519PublicKey(id.privateKey), createdAt: new Date().toISOString() },
      { acquireAllowed: () => true },
    );
    await peer.connect();
    try {
      for (const messageId of ['list-first', 'list-second', 'list-unrelated']) {
        tracker.recordSent({ messageId, peerFp: fp, threadId: 'list-work', sentAt: '2020-01-01T00:00:00.000Z' });
      }
      const answerId = 'list-answer';
      peer.sendMessage({
        from: fp, to: boot.relayClient!.fingerprint!, threadId: 'list-work', messageId: answerId,
        payload: Buffer.from(JSON.stringify({ text: 'fictional combined reply', type: 'chat',
          inReplyTo: 'list-first', inReplyToIds: ['list-first', 'list-second'] })).toString('base64'),
        timestamp: new Date().toISOString(),
      } as never);
      const key = `unverified:${fp}`;
      await waitFor(() => controller.current()!.getRow(key, answerId)?.disposition === 'handed-off');
      expect(tracker.get('list-first')?.state).toBe('acked');
      expect(tracker.get('list-second')?.state).toBe('acked');
      expect(tracker.get('list-unrelated')?.state).toBe('awaiting-ack');
      boot.relayClient!.emit('gate-passed', {
        action: 'pass', reason: 'relay-authenticated', trustLevel: 'verified', fingerprint: fp,
        message: { from: fp, threadId: 'list-work', messageId: answerId,
          content: { content: 'fictional repeated reply', inReplyTo: 'list-first', inReplyToIds: ['list-first', 'list-unrelated'] }, timestamp: '' },
      });
      await waitFor(() => {
        const row = controller.current()!.getRow(key, answerId);
        return row?.readmissions === 1 && row.disposition === 'handed-off';
      });
      expect(tracker.get('list-unrelated')?.state).toBe('awaiting-ack');
    } finally { peer.disconnect(); }
  });

  it('opens the ledger on the first boot of an ordinary agent with no ledger setting', () => {
    const cfg = configFor(projectB, 'fresh-agent', 'test-token');
    cfg.developmentAgent = false;
    delete cfg.threadline!.inboundIdLedger;
    const fresh = productionController(cfg);
    try {
      expect(fresh.current()).not.toBeNull();
      expect(fs.existsSync(resolveInboundIdLedgerPath(cfg.stateDir, cfg.projectName))).toBe(true);
    } finally {
      fresh.close();
    }
  });

  it('the server advertises the capability per probe and serves the read route (200, not 503)', async () => {
    const health = await (await fetch(`${urlA}/threadline/health`)).json() as { capabilities?: string[]; protocolVersion?: number };
    expect(health.capabilities).toEqual(['inbound-id-ledger']);
    expect(health.protocolVersion).toBe(2);
    const read = await fetch(`${urlA}/a2a/inbound-ids?id=nothing`, { headers: { Authorization: 'Bearer tok-a' } });
    expect(read.status).toBe(200);
    const authed = await (await fetch(`${urlA}/health`, { headers: { Authorization: 'Bearer tok-a' } })).json() as { threadline?: { inboundIdLedger?: Record<string, unknown> } };
    expect(authed.threadline?.inboundIdLedger).toMatchObject({ operational: true, ledgerError: 0 });
  });

  it('the prune runs against the real file and a backup snapshot excludes it', () => {
    const l = controllerA.current()!;
    expect(l.runPruneTick()).toBe(0);
    const bm = new BackupManager(projectA.stateDir, { includeFiles: ['state/'] });
    const snap = bm.createSnapshot('manual');
    expect(snap.files.some((f) => f.includes('a2a-inbound-ids.'))).toBe(false);
  });

  it('an id handed off on server A and resent to server B carries the "another of my machines" notice; with A stopped, the plain notice', async () => {
    const fp = 'f'.repeat(32);
    const onA = controllerA.current()!.admit({ senderKey: fp, messageId: 'x-1', ingress: 'relay', threadId: 'thread-x' });
    if (onA.kind === 'admitted') { onA.ticket.recordHandoff('cold'); onA.ticket.finish(); }

    const annotateB = createPeerHandoffAnnotator({
      peers: () => [{ machineId: 'machine-a', url: urlA }],
      isUrlAllowed: () => true,
      authToken: 'tok-a',
      agentId: 'machine-a',
    });
    const deliver = async (id: string) => {
      const adm = await admitRelayInbound(controllerB.current(), { senderKey: fp, messageId: id, ingress: 'relay', threadId: 'thread-x', resend: true }, () => {});
      expect(adm.action).toBe('deliver');
      if (adm.action !== 'deliver') return null;
      const peerSaid = adm.needsPeerAnnotation ? await annotateB(fp, id) : false;
      adm.ticket.recordHandoff('cold');
      adm.ticket.finish();
      return { peerSaid, notice: peerSaid ? `${RESENT_COPY_NOTICE}; ${PEER_HANDOFF_NOTICE}` : adm.notice };
    };

    const first = await deliver('x-1');
    expect(first?.peerSaid).toBe(true);
    expect(first?.notice).toContain(PEER_HANDOFF_NOTICE);
    expect(controllerB.current()!.getRow(fp, 'x-1')?.disposition).toBe('handed-off'); // delivered on B, never suppressed

    await serverA.stop();
    const onA2 = controllerA.current()!.admit({ senderKey: fp, messageId: 'x-2', ingress: 'relay' });
    if (onA2.kind === 'admitted') { onA2.ticket.recordHandoff('cold'); onA2.ticket.finish(); }
    const second = await deliver('x-2');
    expect(second?.peerSaid).toBe(false);
    expect(second?.notice).toBe(RESENT_COPY_NOTICE);
  });
});
