/**
 * A message refused for rate says when the relay takes messages again. A real relay, a real client and the
 * real POST /threadline/relay-send. The messaging tool shows a refused sender only `error`, so the time is read there.
 */
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createRoutes } from '../../../src/server/routes.js';
import { StateManager } from '../../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { RelayServer } from '../../../src/threadline/relay/RelayServer.js';
import { RelayClient } from '../../../src/threadline/client/RelayClient.js';
import { ThreadlineClient } from '../../../src/threadline/client/ThreadlineClient.js';
import { computeFingerprint, deriveX25519PublicKey } from '../../../src/threadline/client/MessageEncryptor.js';
import { generateIdentityKeyPair } from '../../../src/threadline/ThreadlineCrypto.js';
import { sendMessageViaHttp } from '../../../src/threadline/mcp-http-client.js';
import { ThreadlineMCPServer } from '../../../src/threadline/ThreadlineMCPServer.js';
import type { RelayVerdict } from '../../../src/threadline/relayVerdict.js';

const TOKEN = 'example-token';
const MINUTE = 60_000;
const TODAY = 'not delivered: relay refused (rate-limited). Tracked; do not resend now.';
let relay: RelayServer;
let sender: ThreadlineClient;
let recipient: RelayClient;
let server: Server;
let port: number;
let dir: string;

/** The relay first saw the sender this long ago; a new agent may send nothing here in its first two hours. */
const seenBefore = (ms: number) =>
  (relay.abuseDetector as unknown as { firstSeen: Map<string, number> }).firstSeen.set(sender.fingerprint!, Date.now() - ms);
const send = async () => {
  const res = await fetch(`http://127.0.0.1:${port}/threadline/relay-send`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN}` },
    body: JSON.stringify({ targetAgent: 'example-peer', message: 'hello' }),
  });
  return { status: res.status, body: await res.json() as Record<string, any> };
};
/** What an agent reads after it called the messaging tool. */
const toolAnswer = async () => {
  const tool = new ThreadlineMCPServer({ agentName: 'example-sender', protocolVersion: '1.0.0', transport: 'stdio', requireAuth: false }, {
    sendMessage: (params: Parameters<typeof sendMessageViaHttp>[0]) => sendMessageViaHttp(params, port, TOKEN),
  } as any);
  const [near, far] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'example', version: '1.0.0' });
  await Promise.all([client.connect(near), tool.getServer().connect(far)]);
  try {
    const result = await client.callTool({ name: 'threadline_send', arguments: { agentId: 'example-peer', message: 'hello', waitForReply: false } });
    return { isError: result.isError, text: (result.content as Array<{ text: string }>)[0].text };
  } finally { await client.close(); await tool.stop(); }
};
/** What the client makes of a refusal frame, whatever the relay wrote into it. */
const verdictOf = (frame: Record<string, unknown>) => {
  let seen: RelayVerdict | undefined;
  sender.once('relay-verdict', (v: RelayVerdict) => { seen = v; });
  (sender as unknown as { relayClient: { emit: (name: string, f: unknown) => void } }).relayClient
    .emit('ack', { type: 'ack', messageId: 'example', status: 'rejected', ...frame });
  return seen;
};

beforeAll(async () => {
  relay = new RelayServer({
    port: 0,
    rateLimitConfig: { perAgentPerMinute: 2, perAgentPerHour: 1000, perIPPerMinute: 1000, globalPerMinute: 1000, discoveryPerMinute: 100, authAttemptsPerMinute: 100 },
    abuseDetectorConfig: { sybilFirstHourLimit: 0, sybilSecondHourLimit: 0 },
  });
  await relay.start();
  const relayUrl = `ws://127.0.0.1:${relay.address!.port}/v1/connect`;
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'relay-retry-time-'));
  const keys = generateIdentityKeyPair();
  recipient = new RelayClient(
    { relayUrl, name: 'example-peer', framework: 'test', capabilities: ['conversation'], version: '1.0.0', visibility: 'public' },
    { fingerprint: computeFingerprint(keys.publicKey), publicKey: keys.publicKey, privateKey: keys.privateKey, x25519PublicKey: deriveX25519PublicKey(keys.privateKey), createdAt: new Date().toISOString() },
    { acquireAllowed: () => true },
  );
  await recipient.connect();
  sender = new ThreadlineClient({ acquireAllowed: () => true, name: 'example-sender', relayUrl, visibility: 'public', stateDir: path.join(dir, 'threadline') });
  await sender.connect();
  await sender.resolveAgent('example-peer');
  const config = { projectDir: dir, stateDir: dir, projectName: 'example-sender', port: 4040, authToken: TOKEN };
  const app = express();
  app.use(express.json());
  app.use(createRoutes({ config, state: new StateManager(dir), threadlineRelayClient: sender, startTime: new Date() } as any));
  await new Promise<void>((resolve) => { server = app.listen(0, '127.0.0.1', () => { port = (server.address() as { port: number }).port; resolve(); }); });
});

afterAll(async () => {
  if (server) await new Promise<void>((r) => server.close(() => r()));
  sender?.disconnect();
  recipient?.disconnect();
  await relay?.stop();
  if (dir) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/threadline/relay-refusal-retry-time.test.ts' });
});

describe('a refusal for rate names the time', () => {
  it('a new agent in its first hour: until the hour is over', async () => {
    seenBefore(25 * MINUTE);
    const { status, body } = await send();
    expect([status, body.relayReasonCode, body.retryLater]).toEqual([502, 'rate-limited', true]);
    expect(body.error).toBe(`${TODAY} The relay takes messages again in about 35 minutes.`);
    expect(body.retryAfterSec).toBeGreaterThan(34 * 60);
    expect(body.retryAfterSec).toBeLessThanOrEqual(35 * 60);
  });

  it('a new agent in its second hour: until the second hour is over; the messaging tool shows the sentence', async () => {
    seenBefore(90 * MINUTE);
    const { isError, text } = await toolAnswer();
    expect(isError).toBe(true);
    expect(text).toContain(`${TODAY} The relay takes messages again in about 30 minutes.`);
  });

  it('too many messages in a minute: the seconds until one is let through', async () => {
    seenBefore(48 * 60 * MINUTE);
    expect([(await send()).status, (await send()).status]).toEqual([200, 200]);
    const { status, body } = await send();
    expect(status).toBe(502);
    expect(body.error).toMatch(/^not delivered: relay refused \(rate-limited\)\. Tracked; do not resend now\. The relay takes messages again in about \d{1,2} seconds\.$/);
  });

  it('the client keeps a sensible number, in whole seconds', () => {
    expect(verdictOf({ reason: 'Rate limited (per_agent_hour)', retryAfterSec: 89.2 })?.retryAfterSec).toBe(90);
  });
});

describe('what stays', () => {
  it('an older relay names no time: the words are the ones of before', async () => {
    const real = relay.abuseDetector.checkSybilLimit;
    relay.abuseDetector.checkSybilLimit = () => ({ allowed: false, remaining: 0, reason: 'New agent rate limit: 10 messages in first hour' });
    try {
      const { status, body } = await send();
      expect([status, body.error, 'retryAfterSec' in body]).toEqual([502, TODAY, false]);
      const { text } = await toolAnswer();
      expect(text).toContain(TODAY);
      expect(text).not.toContain('again in about');
    } finally { relay.abuseDetector.checkSybilLimit = real; }
  });

  it('text, nonsense and more than a day count as not said, and a refusal for another reason has no time', () => {
    for (const odd of ['soon', '60', 0, -5, 86_401, 1e400, null, { s: 5 }]) {
      const v = verdictOf({ reason: 'Rate limited (per_agent_minute)', retryAfterSec: odd });
      expect([v?.reasonCode, v?.retryLater, v?.retryAfterSec], String(odd)).toEqual(['rate-limited', true, undefined]);
    }
    expect(verdictOf({ reason: 'Envelope too large (9 > 8)', retryAfterSec: 60 })?.retryAfterSec).toBeUndefined();
  });
});
