import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRoutes } from '../../src/server/routes.js';
import { StateManager } from '../../src/core/StateManager.js';
import { ListenerSessionManager } from '../../src/threadline/ListenerSessionManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const PEER = 'a'.repeat(32);
let dir: string, app: express.Express, listener: ListenerSessionManager;
const binding = { sessionName: 'fictional-warm', remoteAgent: PEER };
beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'send-result-parity-'));
  const stateDir = path.join(dir, '.instar');
  fs.mkdirSync(path.join(stateDir, 'threadline'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
  listener = new ListenerSessionManager(stateDir, 'fictional-token');
  listener.appendCanonicalInboxEntry({ from: PEER, senderName: 'Fictional Peer', trustLevel: 'trusted',
    threadId: 'warm-work', text: 'fictional question', messageId: 'current', senderAuthenticated: true });
  const relay = {
    connectionState: 'connected', banSuspected: false,
    resolveAgent: async () => PEER,
    sendAutoWithThread: (_peer: string, _text: string, threadId: string) => ({ messageId: 'sent', threadId }),
    awaitRelayAck: async () => ({ status: 'delivered' }),
    noteUnconfirmedSettled() {},
  };
  app = express(); app.use(express.json());
  app.use(createRoutes({
    config: { projectName: 'fictional-sender', projectDir: dir, stateDir, port: 0 },
    state: new StateManager(stateDir), startTime: new Date(),
    sessionManager: { listRunningSessions: () => [], getSession: () => null },
    threadlineRelayClient: relay, listenerManager: listener,
    threadResumeMap: { get: (id: string) => id === 'warm-work' ? binding : null, claimOwner: () => true, markOwnerless() {} },
  } as never));
});
afterAll(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'send-result-parity-cleanup' }));
function record(kind: string, status: number, body: unknown) {
  // The unchanged-source and extracted-source receipts compare this exact status/body.
  console.log('SEND_RESULT_PARITY ' + JSON.stringify({ kind, status, body }));
}

describe('HTTP status and body stay unchanged when the send returns a plain result', () => {
  it('sent', async () => {
    const res = await request(app).post('/threadline/relay-send').send({ targetAgent: PEER, message: 'fictional answer', threadId: 'ordinary-work', waitForReply: false });
    record('sent', res.status, res.body);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true, accepted: true, delivered: false, messageId: 'sent', threadId: 'ordinary-work',
      resolvedAgent: PEER, deliveryPath: 'relay',
      deliveryOutcome: "handed to the peer's relay connection; not yet confirmed read",
      relayStatus: 'delivered', topicLinkageStamped: false,
    });
  });
  it('refused', async () => {
    const res = await request(app).post('/threadline/relay-send').send({ message: 'fictional answer' });
    record('refused', res.status, res.body);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ success: false, error: 'Missing required fields: targetAgent, message' });
  });
  it('stale reference', async () => {
    const res = await request(app).post('/threadline/relay-send').send({ targetAgent: PEER, message: 'fictional answer', threadId: 'warm-work', originSessionName: binding.sessionName, inReplyTo: 'stale' });
    record('stale reference', res.status, res.body);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ success: false, error: 'Warm Threadline replies require inReplyTo for the current inbound message.' });
  });
  it('conflict', async () => {
    expect(listener.tryClaimReply('current', 'another-worker')).toBe(true);
    try {
      const res = await request(app).post('/threadline/relay-send').send({ targetAgent: PEER, message: 'fictional answer', threadId: 'warm-work', originSessionName: binding.sessionName, inReplyTo: 'current' });
      record('conflict', res.status, res.body);
      expect(res.status).toBe(409);
      expect(res.body).toEqual({ success: false, error: 'A reply for this inbound message is already in flight.' });
    } finally { listener.releaseReplyClaim('current', 'another-worker'); }
  });
});
