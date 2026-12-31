// safe-fs-allow: test file — temp dirs only.
import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { MessagingToneGate } from '../../src/core/MessagingToneGate.js';
import type { IntelligenceProvider } from '../../src/core/types.js';
import { installDecisionQualityRecorder } from '../../src/core/DecisionQualityRecorderImpl.js';

const MINI = 'm-mini';
const SELF = 'm-studio';
const FOUR = ['fern@example.org', 'oak@example.org', 'pear@example.org', 'elm@example.org'];
const requestText = 'Please sign in to the garden portal and renew the garden membership.';

const closers: Array<() => Promise<void>> = [];
afterEach(async () => {
  installDecisionQualityRecorder(null);
  for (const c of closers.splice(0)) await c();
});

async function listen(handler: http.RequestListener): Promise<{ url: string; server: http.Server }> {
  const server = http.createServer(handler);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  closers.push(() => new Promise<void>((r) => server.close(() => r())));
  return { url: `http://127.0.0.1:${(server.address() as import('node:net').AddressInfo).port}`, server };
}

async function stubPeer(opts: { up?: () => boolean; machineId?: string } = {}) {
  const hits: string[] = [];
  const peer = await listen((req, res) => {
    hits.push(req.url ?? '');
    if (opts.up && !opts.up()) { res.statusCode = 500; res.end('{}'); return; }
    if (req.headers.authorization !== 'Bearer test') { res.statusCode = 401; res.end('{}'); return; }
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/subscription-pool') {
      res.end(JSON.stringify({ enabled: true, machineId: opts.machineId ?? MINI, count: 4, accounts: FOUR.map((e, i) => ({ id: `acct-${i}`, nickname: `acct-${i}`, email: e, provider: 'anthropic', status: 'active', loginCheck: 'ok' })) }));
      return;
    }
    if (req.url === '/playwright-profiles?view=accounts') {
      res.end(JSON.stringify({ machineId: opts.machineId ?? MINI, view: 'accounts', profiles: [{ id: 'p', accounts: FOUR.map((e) => ({ service: 'google', identity: e, owner: 'operator', lastAsserted: true, lastVerifiedAt: new Date().toISOString() })) }] }));
      return;
    }
    res.statusCode = 404; res.end('{}');
  });
  return { ...peer, hits };
}

/** A gate whose stub model answers per prompt: `judge(prompt)` → JSON verdict. */
function gateWith(judge: (prompt: string) => Record<string, unknown>) {
  const prompts: string[] = [];
  const provider = { evaluate: vi.fn(async (p: string) => { prompts.push(p); return JSON.stringify(judge(p)); }) } as unknown as IntelligenceProvider;
  return { gate: new MessagingToneGate(provider), prompts };
}

async function app(opts: { gate: MessagingToneGate; peerUrl?: string; config?: Record<string, unknown>; stateDir?: string }) {
  installDecisionQualityRecorder({ isRecordingLive: () => true } as never);
  const express = (await import('express')).default;
  const { createRoutes } = await import('../../src/server/routes.js');
  const stateDir = opts.stateDir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'sibling-reach-int-'));
  const sent: string[] = [];
  const router = createRoutes({
    config: { authToken: 'test', stateDir, projectDir: path.dirname(stateDir), port: 0, projectName: 'echo', developmentAgent: true, ...(opts.config ?? {}) },
    messagingToneGate: opts.gate,
    meshSelfId: SELF,
    resolvePeerUrls: () => (opts.peerUrl ? [{ machineId: MINI, url: opts.peerUrl, kind: 'lan' }] : []),
    listPoolMachines: () => [{ machineId: SELF }, { machineId: MINI, nickname: 'Mac Mini' }],
    machinePoolRegistry: { getCapacity: (id: string) => (id === MINI ? { nickname: 'Mac Mini', online: true } : null) },
    topicOperatorStore: { asVerifiedOperator: () => ({ uid: 'u', displayName: 'Op' }), all: () => ({}) },
    telegram: { sendToTopic: async (t: number, text: string) => { sent.push(text); return { messageId: sent.length, topicId: t }; } },
    sessionManager: { clearInjectionTracker: () => {} },
  } as never);
  const cache = (router as unknown as { siblingHoldings?: { refresh(): Promise<void>; stop(): void } }).siblingHoldings;
  closers.push(async () => cache?.stop());
  const e = express();
  e.use(express.json());
  e.use(router);
  const srv = await listen(e as unknown as http.RequestListener);
  const send = async (text: string, topic = 812) => {
    const r = await fetch(`${srv.url}/telegram/reply/${topic}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test' }, body: JSON.stringify({ text }) });
    return { status: r.status, body: (await r.json().catch(() => ({}))) as Record<string, unknown> };
  };
  return { cache, send, sent, url: srv.url, stateDir };
}

describe('Outbound review with an available peer', () => {
  it.each([
    ['B17_FALSE_BLOCKER', 'tone-gate-blocked'],
    ['B21_USER_TASK_SUBSTITUTION', 'tone-gate-advisory'],
  ])('keeps the local %s decision after exactly one review', async (rule, error) => {
    const peer = await stubPeer();
    const { gate, prompts } = gateWith(() => ({ pass: false, rule, issue: 'held access', suggestion: 'check the account' }));
    const a = await app({ gate, peerUrl: peer.url, config: { toneGate: { siblingReach: { enabled: true } } } });
    // Exercise an upgraded server whose old cache would already have a peer.
    await a.cache?.refresh();
    const r = await a.send(requestText);
    expect(r.status).toBe(422);
    expect(r.body.error).toBe(error);
    expect(a.sent).toEqual([]);
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).not.toContain('=== OTHER MACHINES');
    expect(r.body.otherMachine).toBeUndefined();
    expect(peer.hits).toEqual([]);
  });
});

describe('sibling-machine-reach — the peer-facing routes', () => {
  it('GET /playwright-profiles?view=accounts: agent bearer only, no dev gate, no vault, no file created', async () => {
    const { gate } = gateWith(() => ({ pass: true, rule: '', issue: '', suggestion: '' }));
    const a = await app({ gate, config: { developmentAgent: false } });
    const r = await fetch(`${a.url}/playwright-profiles?view=accounts`, { headers: { Authorization: 'Bearer test' } });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ machineId: SELF, view: 'accounts', profiles: [] });
    expect(fs.existsSync(path.join(a.stateDir, 'playwright-profiles.json'))).toBe(false);
    const full = await fetch(`${a.url}/playwright-profiles`, { headers: { Authorization: 'Bearer test' } });
    expect(full.status).toBe(503); // the full view stays dev-gated
  });

  it('GET /subscription-pool names the answering machine', async () => {
    const { gate } = gateWith(() => ({ pass: true, rule: '', issue: '', suggestion: '' }));
    const a = await app({ gate });
    const r = await fetch(`${a.url}/subscription-pool`, { headers: { Authorization: 'Bearer test' } });
    expect(await r.json()).toMatchObject({ machineId: SELF });
  });

  it('keeps explicit pool lookup independent of message review', async () => {
    const peer = await stubPeer();
    const { gate, prompts } = gateWith(() => ({ pass: true }));
    const a = await app({ gate, peerUrl: peer.url });
    const r = await fetch(a.url + '/subscription-pool?scope=pool', { headers: { Authorization: 'Bearer test' } });
    expect(r.status).toBe(200);
    const view = await r.json();
    expect(view).toMatchObject({ scope: 'pool', pool: { peersQueried: 1 } });
    expect(view).not.toHaveProperty('siblingReach');
    expect(prompts).toEqual([]);
  });
});
