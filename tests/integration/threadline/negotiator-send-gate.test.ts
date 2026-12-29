/**
 * Integration test — the negotiator lease/voice send gate over the REAL
 * /threadline/relay-send route (Robustness Phase 1, D-B/G1), plus the
 * GET /threadline/negotiator read route.
 *
 * Spec test plan (Integration tier):
 *  - enforce + foreign live lease → content WITHHELD (holding); only the fixed
 *    holding notice reaches the peer; NO awaiting-ack record is created for it
 *  - the owner session's send is delivered normally (content reaches the peer)
 *  - dry-run observes a foreign lease but still sends the content
 *  - GET /threadline/negotiator → 200, bearer-gated, paginated, own-data-only
 *  - commitment-class advisory surfaces on the send response (signal only)
 *
 * We POST directly to /threadline/relay-send so we control `originSessionName`
 * (the server-authoritative owning session, normally INSTAR_SESSION_NAME).
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import { createRoutes } from '../../../src/server/routes.js';
import { StateManager } from '../../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { ConversationStore } from '../../../src/threadline/ConversationStore.js';
import { A2ADeliveryTracker } from '../../../src/threadline/A2ADeliveryTracker.js';
import { buildInteractiveLaunch } from '../../../src/core/frameworkSessionLaunch.js';
import { sendMessageViaHttp } from '../../../src/threadline/mcp-http-client.js';
import type { InstarConfig } from '../../../src/core/types.js';

const AUTH = 'test-negotiator-gate';
const OWNER_SESSION = 'echo-topic-12476';
const WARM_SESSION = 'echo-warm-99';

describe('Threadline negotiator send-gate (integration)', () => {
  let projectDir: string;
  let stateDir: string;
  let server: Server;
  let port: number;
  let conversationStore: ConversationStore;
  let a2aDeliveryTracker: A2ADeliveryTracker;
  let sentAuto: Array<{ rid: string; text: string; threadId?: string }>;
  let liveSessions: string[];
  let alerts: Array<{ id: string; priority: string; summary: string }>;

  function buildApp(singleNegotiator: Record<string, unknown>): express.Express {
    const config = {
      projectDir, stateDir, projectName: 'echo', port: 4042, authToken: AUTH,
      threadline: { singleNegotiator },
    } as unknown as InstarConfig;

    const ctx = {
      config,
      state: new StateManager(stateDir),
      conversationStore,
      a2aDeliveryTracker,
      meshSelfId: 'machine-a',
      sessionManager: {
        getCachedRunningSessions: () => ({ count: liveSessions.length, sessions: liveSessions.map((s) => ({ tmuxSession: s })) }),
        listRunningSessions: () => liveSessions.map((s) => ({ tmuxSession: s })),
      },
      threadlineRelayClient: {
        connectionState: 'connected',
        resolveAgent: async () => 'targetfp00112233445566778899aabbcc',
        sendAutoWithThread(r: string, m: string, t?: string) { return { messageId: (this as any).sendAuto(r, m, t), threadId: t ?? 'thread-stub' }; }, awaitRelayAck: async (_id: string, _ms: number) => null, banSuspected: false, noteUnconfirmedSettled() {}, sendAuto: (rid: string, text: string, threadId?: string) => { sentAuto.push({ rid, text, threadId }); return `msg-${sentAuto.length}`; },
      },
      telegram: { createAttentionItem: async (item: { id: string; priority: string; summary: string }) => { alerts.push(item); } },
      startTime: new Date(),
    };
    const router = createRoutes(ctx as never);
    const app = express();
    app.use(express.json());
    app.use(router);
    return app;
  }

  async function listen(app: express.Express): Promise<void> {
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => { port = (server.address() as { port: number }).port; resolve(); });
    });
  }

  async function relaySend(body: Record<string, unknown>): Promise<{ status: number; json: Record<string, unknown> }> {
    const res = await fetch(`http://127.0.0.1:${port}/threadline/relay-send`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    return { status: res.status, json: await res.json() as Record<string, unknown> };
  }

  beforeEach(() => {
    projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'negotiator-gate-'));
    stateDir = path.join(projectDir, '.instar');
    fs.mkdirSync(path.join(stateDir, 'threadline'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ projectName: 'echo' }));
    conversationStore = new ConversationStore(stateDir);
    a2aDeliveryTracker = A2ADeliveryTracker.openMemory();
    sentAuto = [];
    alerts = [];
    liveSessions = [OWNER_SESSION, WARM_SESSION];
  });

  afterEach(async () => {
    if (server) await new Promise<void>((r) => server.close(() => r()));
    a2aDeliveryTracker.close();
    SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'negotiator-send-gate:cleanup' });
  });

  it('ENFORCE: a warm (non-owner) session is HELD — content withheld, only the holding notice reaches the peer', async () => {
    await listen(buildApp({ enabled: true, dryRun: false }));
    // The owner session already holds the lease on this thread.
    await conversationStore.acquireOrRenewLease('thread-1', { ownerSessionName: OWNER_SESSION, ownerMachineId: 'machine-a' }, { ttlMs: 90000 });

    // The WARM session tries to "lock W1 for Fri 10:00, see you at the gate".
    const { json } = await relaySend({
      targetAgent: 'Dawn', threadId: 'thread-1', originSessionName: WARM_SESSION,
      message: 'locked W1 for Fri 10:00, see you at the gate',
    });

    // Content was WITHHELD.
    expect(json.success).toBe(true);
    expect(json.held).toBe(true);
    expect(json.accepted).toBe(false);
    expect(json.delivered).toBe(false);
    expect(json.deliveryOutcome).toBe('holding');
    // Only the fixed holding notice reached the peer — NOT the warm session's content.
    expect(sentAuto.length).toBe(1);
    expect(sentAuto[0].text).toContain('holding notice');
    expect(sentAuto[0].text).not.toContain('locked W1');
    // FD-11: the holding notice created NO awaiting-ack record on the sender side.
    expect(a2aDeliveryTracker.pending().length).toBe(0);
  });

  it('OWNER: the lease-holding session is the voice — content is submitted to the relay', async () => {
    await listen(buildApp({ enabled: true, dryRun: false }));
    await conversationStore.acquireOrRenewLease('thread-1', { ownerSessionName: OWNER_SESSION, ownerMachineId: 'machine-a' }, { ttlMs: 90000 });

    const { json } = await relaySend({
      targetAgent: 'Dawn', threadId: 'thread-1', originSessionName: OWNER_SESSION,
      message: 'real owner content',
    });

    expect(json.success).toBe(true);
    expect(json.accepted).toBe(false);
    expect(json.delivered).toBe(false);
    expect(json.deliveryPath).toBe('relay');
    expect(json.deliveryOutcome).toBe('submitted to relay; no relay acknowledgement within 3s');
    expect(json.relayStatus).toBe('unconfirmed');
    expect(sentAuto.length).toBe(1);
    expect(sentAuto[0].text).toBe('real owner content'); // real content was submitted, not a notice
  });

  it('DRY-RUN: a foreign lease is observed but the content still sends', async () => {
    await listen(buildApp({ enabled: true, dryRun: true }));
    await conversationStore.acquireOrRenewLease('thread-1', { ownerSessionName: OWNER_SESSION, ownerMachineId: 'machine-a' }, { ttlMs: 90000 });

    const { json } = await relaySend({
      targetAgent: 'Dawn', threadId: 'thread-1', originSessionName: WARM_SESSION,
      message: 'warm content under dry-run',
    });

    expect(json.success).toBe(true);
    expect(json.held).toBeUndefined(); // not withheld in dry-run
    expect(sentAuto.length).toBe(1);
    expect(sentAuto[0].text).toBe('warm content under dry-run'); // real content sent
  });

  /** One letter as the helper of a Codex session sends it: Codex hands it only the variables its launch names. */
  function sendFromCodex(sessionName: string, message: string) {
    const { argv } = buildInteractiveLaunch('codex-cli', {
      binaryPath: '/usr/local/bin/codex', codexThreadlineMcp: { command: 'node', args: ['helper.js'] },
    });
    const key = 'mcp_servers.threadline.env_vars=';
    const named = JSON.parse(argv.find((a) => a.startsWith(key))?.slice(key.length) ?? '[]') as string[];
    const helperName = named.includes('INSTAR_SESSION_NAME') ? sessionName : undefined;
    const params = { targetAgent: 'Dawn', threadId: 'thread-codex', message } as Parameters<typeof sendMessageViaHttp>[0];
    return sendMessageViaHttp(params, port, AUTH, helperName);
  }

  it('CODEX: a letter of a Codex session is checked under the name of that session and goes out', async () => {
    await listen(buildApp({ enabled: true, dryRun: false }));

    const sent = await sendFromCodex(OWNER_SESSION, 'the plan is ready');

    expect(sent.success).toBe(true);
    expect(sent.held).toBeUndefined();
    expect(sentAuto.map((s) => s.text)).toEqual(['the plan is ready']);
    expect(conversationStore.readLease('thread-codex')?.ownerSessionName).toBe(OWNER_SESSION);
    expect(alerts).toEqual([]);
  });

  it('CODEX: a second Codex session is told who speaks, and its letter goes out once that session is gone', async () => {
    await listen(buildApp({ enabled: true, dryRun: false }));
    await sendFromCodex(OWNER_SESSION, 'the plan is ready');

    const kept = await sendFromCodex(WARM_SESSION, 'another plan');
    expect(kept).toMatchObject({ held: true, accepted: false, delivered: false });
    expect(kept.note).toContain(OWNER_SESSION);
    expect(sentAuto.map((s) => s.text)).not.toContain('another plan');

    liveSessions = [WARM_SESSION];
    const again = await sendFromCodex(WARM_SESSION, 'another plan');
    expect(again.held).toBeUndefined();
    expect(sentAuto.at(-1)?.text).toBe('another plan');
    expect(alerts).toEqual([]);
  });

  it('NO NAME: a letter that names no session still goes out and still raises the alert', async () => {
    await listen(buildApp({ enabled: true, dryRun: false }));
    await conversationStore.acquireOrRenewLease('thread-1', { ownerSessionName: OWNER_SESSION, ownerMachineId: 'machine-a' }, { ttlMs: 90000 });

    const { json } = await relaySend({ targetAgent: 'Dawn', threadId: 'thread-1', message: 'sent by a script' });

    expect(json.success).toBe(true);
    expect(json.held).toBeUndefined();
    expect(sentAuto.map((s) => s.text)).toEqual(['sent by a script']);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ id: 'threadline-negotiator-failopen:thread-1', priority: 'HIGH' });
    expect(alerts[0].summary).toContain('no-owner-session-identity');
  });

  it('commitment-class prose surfaces an advisory nudge (signal only — still sends)', async () => {
    await listen(buildApp({ enabled: false }));
    const { json } = await relaySend({
      targetAgent: 'Dawn', threadId: 'thread-2', originSessionName: OWNER_SESSION,
      message: "yep, go ahead — let's schedule the cutover",
    });
    expect(json.success).toBe(true);
    expect(typeof json.advisory).toBe('string');
    expect(json.advisory as string).toMatch(/mandate|reviewexchange/i);
  });

  it('GET /threadline/negotiator is bearer-gated, 200, paginated, own-data-only', async () => {
    await listen(buildApp({ enabled: true, dryRun: true }));
    await conversationStore.acquireOrRenewLease('thread-1', { ownerSessionName: OWNER_SESSION, ownerMachineId: 'machine-a' }, { ttlMs: 90000 });

    const noAuth = await fetch(`http://127.0.0.1:${port}/threadline/negotiator`);
    expect(noAuth.status).toBe(401);

    const ok = await fetch(`http://127.0.0.1:${port}/threadline/negotiator`, { headers: { Authorization: `Bearer ${AUTH}` } });
    expect(ok.status).toBe(200);
    const body = await ok.json() as { enabled: boolean; dryRun: boolean; leases: Array<Record<string, unknown>>; total: number };
    expect(body.enabled).toBe(true);
    expect(body.dryRun).toBe(true);
    expect(body.total).toBe(1);
    expect(body.leases[0]).toMatchObject({ threadId: 'thread-1', owner: OWNER_SESSION, epoch: 1 });
  });
});
