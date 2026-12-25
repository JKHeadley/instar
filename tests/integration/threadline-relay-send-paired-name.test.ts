/**
 * A send by the NAME of an agent whose pairing was verified on this machine addresses that
 * agent's fingerprint and owns its thread, so the answer stays in the conversation that asked.
 *
 * Found 2026-12-24: a thread opened by name was marked ownerless, and three answers of the paired
 * agent were moved to new threads and answered by a session that knew nothing of the question.
 * No nicknames list exists here: with a nickname the send was already right.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createRoutes } from '../../src/server/routes.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { AgentTrustManager } from '../../src/threadline/AgentTrustManager.js';
import { ThreadResumeMap } from '../../src/threadline/ThreadResumeMap.js';

const PAIRED = 'aa11aa11aa11aa11aa11aa11aa11aa11';
const OTHER = 'bb22bb22bb22bb22bb22bb22bb22bb22';

const profile = (fingerprint: string, agent: string, pairingState?: string, source = 'mutual-verified') => ({
  agent, fingerprint, level: 'trusted', source, ...(pairingState ? { pairingState } : {}),
  history: { messagesReceived: 0, messagesResponded: 0, successfulInteractions: 0, failedInteractions: 0, lastInteraction: '', streakSinceIncident: 0 },
  allowedOperations: ['message'], blockedOperations: [], createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z',
});

describe('/threadline/relay-send by the name of a paired agent', () => {
  let dir: string;
  let server: Server | undefined;
  let sent: string[];
  let threads: ThreadResumeMap;

  beforeEach(() => { dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'paired-name-'))); sent = []; });
  afterEach(async () => {
    if (server) await new Promise<void>((r) => server!.close(() => r()));
    server = undefined;
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/threadline-relay-send-paired-name.test.ts:cleanup' });
  });

  /** Sends to `targetAgent`; the directory always answers OTHER, so only the pairing can give PAIRED. */
  async function sendTo(targetAgent: string, profiles: ReturnType<typeof profile>[]) {
    const stateDir = path.join(dir, '.instar');
    for (const d of ['state/sessions', 'state/jobs', 'logs', 'threadline']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ projectName: 'echo-test' }));
    fs.writeFileSync(path.join(stateDir, 'threadline', 'trust-profiles.json'), JSON.stringify({ profiles: Object.fromEntries(profiles.map((p) => [p.fingerprint, p])), updatedAt: '2026-12-01T00:00:00.000Z' }));
    threads = new ThreadResumeMap(stateDir, dir);
    const client = {
      connectionState: 'connected',
      resolveAgent: async () => OTHER,
      sendAuto(recipient: string) { sent.push(recipient); return 'msg-stub'; },
      sendAutoWithThread(recipient: string, _m: string, t?: string) { return { messageId: this.sendAuto(recipient), threadId: t ?? 'thread-stub' }; },
      awaitRelayAck: async () => null, banSuspected: false, noteUnconfirmedSettled() {},
    };
    const app = express();
    app.use(express.json());
    app.use(createRoutes({
      config: { projectDir: dir, stateDir, projectName: 'echo-test', port: 4042 }, state: new StateManager(stateDir),
      threadlineRelayClient: client, threadResumeMap: threads, startTime: new Date(),
      unifiedTrust: { trustManager: new AgentTrustManager({ stateDir }) },
    } as never));
    server = await new Promise<Server>((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
    const res = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/threadline/relay-send`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetAgent, message: 'a question', waitForReply: false }),
    });
    return { status: res.status, body: await res.json() as { threadId: string; error?: string } };
  }

  it('goes to the paired fingerprint and owns the thread', async () => {
    const r = await sendTo('Heron', [profile(PAIRED, 'heron', 'mutual-verified')]);
    expect(r.status).toBe(200);
    expect(sent).toEqual([PAIRED]);
    expect(threads.ownership(r.body.threadId).owner).toBe(PAIRED);
  });

  it('is refused when two paired agents bear the name, and sends nothing', async () => {
    const r = await sendTo('heron', [profile(PAIRED, 'heron', 'mutual-verified'), profile(OTHER, 'Heron', 'mutual-verified')]);
    expect(r.status).toBe(409);
    expect(r.body.error).toContain(PAIRED);
    expect(r.body.error).toContain(OTHER);
    expect(sent).toEqual([]);
  });

  it.each([
    ['an unpaired profile', undefined, 'user-granted'],
    ['a pairing only copied from another machine', 'identity-verified', 'setup-default'],
    ['a pairing still waiting for the owner', 'pending-verification', 'setup-default'],
    ['a pairing state without its trust source', 'mutual-verified', 'user-granted'],
  ])('%s does not count: the thread stays without an owner', async (_name, state, source) => {
    const r = await sendTo('heron', [profile(PAIRED, 'heron', state, source)]);
    expect(r.status).toBe(200);
    expect(sent).toEqual([OTHER]);
    expect(threads.ownership(r.body.threadId).owner).toBeNull();
  });

  it('a paired agent cannot take another name later', () => {
    const stateDir = path.join(dir, '.instar');
    fs.mkdirSync(path.join(stateDir, 'threadline'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'threadline', 'trust-profiles.json'), JSON.stringify({ profiles: { [PAIRED]: profile(PAIRED, 'heron', 'mutual-verified') }, updatedAt: '2026-12-01T00:00:00.000Z' }));
    const trust = new AgentTrustManager({ stateDir });
    trust.getOrCreateProfileByFingerprint(PAIRED, 'someone-else');
    expect(trust.resolveVerifiedPeerByName('someone-else')).toBeNull();
    expect(trust.resolveVerifiedPeerByName('heron')).toMatchObject({ fingerprint: PAIRED });
  });
});
