/**
 * Standing owner-approved Threadline sends through the REAL routes (StandingPeerSend), gate to
 * dispatch, against a fake per-peer grant. Proves: an admitted request is sent once on the pinned
 * key; every refused standing request makes ZERO transport calls and never enters the ordinary
 * (legacy) path; ordinary traffic without the discriminator is untouched by the standing code.
 * No live relay, no real grant, nothing enabled in production (the server passes no grant yet).
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import { createRoutes } from '../../src/server/routes.js';
import { ExternalOperationGate } from '../../src/core/ExternalOperationGate.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { buildStandingPeerSend, identityKeyDigest, standingSendActionId, type StandingPeerSendContext } from '../../src/threadline/StandingPeerSend.js';
import { sendMessageViaHttp } from '../../src/threadline/mcp-http-client.js';
import { RequiredAckService } from '../../src/threadline/requiredAckService.js';
import { computeFingerprint } from '../../src/threadline/client/MessageEncryptor.js';

const PUB = 'ab'.repeat(32);
const FP = computeFingerprint(Buffer.from(PUB, 'hex'));
const PUB2 = 'cd'.repeat(32);
const FP2 = computeFingerprint(Buffer.from(PUB2, 'hex'));

function profile(pub: string, over: Record<string, unknown> = {}) {
  return {
    agent: 'peer', level: 'trusted', source: 'mutual-verified', pairingState: 'mutual-verified', pairingMethod: 'sas',
    peerIdentityPub: pub, pairingId: 'p1', verifiedAt: '2026-11-30T00:00:00Z', ...over,
  };
}

let dir: string;
let server: Server;
let base: string;
let pinnedCalls: unknown[];
let auditRows: unknown[];
let legacyCalls: string[];
let profiles: Record<string, Record<string, unknown>>;
let granted: boolean;
let standingCtx: StandingPeerSendContext;
let operationGate: ExternalOperationGate;

let pinnedThrows: boolean;
async function start(withStanding: boolean, extra: { peer?: string; config?: Record<string, unknown>; ctx?: Record<string, unknown>; readOnlyServices?: string[] } = {}): Promise<void> {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'standing-routes-'));
  const stateDir = path.join(dir, '.instar');
  for (const d of ['state/sessions', 'state/jobs', 'logs', 'threadline']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ projectName: 'standing-test' }));
  pinnedCalls = []; legacyCalls = []; auditRows = [];
  profiles = { [FP]: profile(PUB), [FP2]: profile(PUB2) };
  granted = true;
  pinnedThrows = false;
  // The ordinary relay client: every access to it is recorded, so entering the legacy path shows.
  const legacyRelay = new Proxy({}, { get: (_t, prop) => { legacyCalls.push(String(prop)); return () => { throw new Error('legacy path entered'); }; } });
  const standing = standingCtx = buildStandingPeerSend({
    trustManager: { getProfileByFingerprint: (fp) => profiles[fp] as never },
    threadResumeMap: { get: (id) => (id === 't1' ? { peerFingerprint: FP } : id === 't-other' ? { peerFingerprint: FP2 } : null) },
    relayClient: { sendOrdinaryToPinned: (fp, pub, content, threadId) => { if (pinnedThrows) throw new Error('SENTINEL-transport-detail token=abc123 body=hello'); pinnedCalls.push({ fp, pub, content, threadId }); return { messageId: 'pm1', threadId: threadId ?? 'nt' }; } },
    lease: () => ({ holder: 'm_studio', epoch: 7 }),
    auditSubmitted: (row) => auditRows.push(row),
    // The fake scoped grant: only FP, only its current key.
    activeGrantId: (peer) => (granted && peer.fp === FP && peer.keyDigest === identityKeyDigest(PUB) ? 'g1' : null),
  });
  operationGate = new ExternalOperationGate({ stateDir, readOnlyServices: extra.readOnlyServices });
  const app = express();
  app.use(express.json());
  if (extra.peer) app.use((_req, res, next) => { res.locals.memorySession = { placeKey: 'agent:' + extra.peer }; next(); });
  app.use(createRoutes({
    config: { projectDir: dir, stateDir, projectName: 'standing-test', port: 4042, ...(extra.config ?? {}) },
    state: new StateManager(stateDir),
    operationGate,
    threadlineRelayClient: legacyRelay,
    standingPeerSend: withStanding ? standing : null,
    startTime: new Date(),
    ...(extra.ctx ?? {}),
  } as never));
  await new Promise<void>((resolve) => { server = app.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${(server.address() as { port: number }).port}`; resolve(); }); });
}

afterEach(async () => {
  if (server) await new Promise<void>((r) => server.close(() => r()));
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/threadline-standing-send-routes.test.ts' });
});

const post = (p: string, body: unknown) => fetch(`${base}${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const gate = (input: Record<string, unknown>) => post('/operations/evaluate', {
  service: 'threadline', mutability: 'write', reversibility: 'irreversible', description: 'threadline_send',
  tool_name: 'mcp__threadline__threadline_send', tool_input: input,
}).then((r) => r.json() as Promise<{ action: string; reason: string }>);
const send = (body: Record<string, unknown>) => post('/threadline/relay-send', body) as
  Promise<Omit<Response, 'json'> & { json(): Promise<{ error?: string }> }>;
const input = { agentId: FP, message: 'hello', threadId: 't1', dispatch: 'standing' };
const body = { targetAgent: FP, message: 'hello', threadId: 't1', waitForReply: false, timeoutSeconds: 120, originSessionName: 'echo-x', dispatch: 'standing' };

describe('standing sends through the real routes', () => {
  beforeEach(() => start(true));

  it('gate admits, dispatch sends once on the pinned key, a replay is refused; the legacy path is never entered', async () => {
    expect(await gate(input)).toMatchObject({ action: 'proceed' });
    const r1 = await send(body);
    expect(r1.status).toBe(200);
    expect(await r1.json()).toMatchObject({ success: true, accepted: false, delivered: false, deliveryOutcome: 'submitted-locally', deliveryPath: 'standing-pinned', messageId: 'pm1' });
    expect(auditRows).toEqual([{ fp: FP, pairingId: 'p1', messageId: 'pm1' }]);
    expect(pinnedCalls).toEqual([{ fp: FP, pub: PUB, content: 'hello', threadId: 't1' }]);
    const r2 = await send(body);
    expect(r2.status).toBe(403);
    expect((await r2.json()).error).toContain('no-admission');
    expect(pinnedCalls).toHaveLength(1);
    expect(legacyCalls).toEqual([]);
  });

  it.each([
    ['never admitted (restart)', async () => undefined, 'no-admission'],
    ['a paired but ungranted peer', async () => undefined, 'no-grant-for-this-peer', { targetAgent: FP2, threadId: 't-other' }],
    ['revoked after admission', async () => { await gate(input); profiles[FP] = profile(PUB, { pairingState: 'revoked' }); }, 'not-mutual-verified'],
    ['grant withdrawn after admission', async () => { await gate(input); granted = false; }, 'no-grant-for-this-peer'],
    ['key rotated after admission', async () => { await gate(input); profiles[FP] = profile(PUB2); }, 'key-does-not-match-address'],
    ['altered with a non-default option', async () => { await gate(input); }, 'unsupported-value:waitForReply', { waitForReply: true }],
    ['altered with a reply target', async () => { await gate(input); }, 'unsupported-field:inReplyTo', { inReplyTo: 'm9' }],
    ['a thread of another peer', async () => { await gate(input); }, 'thread-of-another-peer', { threadId: 't-other' }],
  ])('%s: refused with zero transport calls, never the legacy path', async (_l, setup, reason, change: object = {}) => {
    await (setup as () => Promise<void>)();
    const r = await send({ ...body, ...change });
    expect(r.status).toBe(403);
    expect((await r.json()).error).toContain(reason as string);
    expect(pinnedCalls).toHaveLength(0);
    expect(legacyCalls).toEqual([]);
  });

  it('SEC-164: a fake secret is refused at the gate, and even a force-admitted one reaches the pinned send only masked', async () => {
    const secret = 'ghp_' + 'A'.repeat(36);
    expect((await gate({ ...input, message: `token ${secret}` })).reason).toContain('hard-gate:secret-in-message');
    // Force an admission for the raw text (as if the gate had admitted it) to prove the route masks.
    const d = standingCtx.deps;
    d.admissions.admit({ actionId: standingSendActionId({ fp: FP, keyDigest: identityKeyDigest(PUB), message: `token ${secret}`, threadId: 't1' }),
      fp: FP, keyDigest: identityKeyDigest(PUB), grantId: 'g1', pairingId: 'p1', holder: 'm_studio', leaseEpoch: 7 });
    const r = await send({ ...body, message: `token ${secret}` });
    expect(r.status).toBe(200);
    expect(pinnedCalls).toHaveLength(1);
    expect(JSON.stringify(pinnedCalls[0])).not.toContain(secret);
    expect(legacyCalls).toEqual([]);
  });

  it('control: an ordinary message without a secret is sent unchanged', async () => {
    await gate(input);
    await send(body);
    expect(pinnedCalls).toEqual([{ fp: FP, pub: PUB, content: 'hello', threadId: 't1' }]);
  });

  it('refuses missing thread before the transport can pick an older affinity', async () => {
    expect(await gate({ ...input, threadId: undefined })).toMatchObject({ action: 'block', reason: 'explicit-thread-required' });
    const attempted = await send({ ...body, threadId: undefined });
    expect(attempted.status).toBe(403);
    expect((await attempted.json()).error).toContain('explicit-thread-required');
    expect(pinnedCalls).toEqual([]);
    expect(legacyCalls).toEqual([]);
  });

  it('rechecks the global restriction at dispatch and refuses a new admission', async () => {
    expect(await gate(input)).toMatchObject({ action: 'proceed' });
    operationGate.updateAutonomyDefaults({ low: 'block', medium: 'log', high: 'approve', critical: 'block' });
    expect(await gate(input)).toMatchObject({ action: 'block', reason: 'global-operation-restricted' });
    expect((await send(body)).status).toBe(403);
    expect(pinnedCalls).toHaveLength(0);
  });

  it('an unsupported standing request is refused by the pre-check before any ordinary step (no reply claim, no resolution)', async () => {
    const r = await send({ ...body, inReplyTo: 'm1' });
    expect(r.status).toBe(403);
    expect((await r.json()).error).toContain('unsupported-field:inReplyTo');
    const r2 = await send({ ...body, targetAgent: 'peer-name' });
    expect((await r2.json()).error).toContain('address-not-full-fingerprint');
    expect(legacyCalls).toEqual([]);
  });

  it('both MCP transports: the shared send helper carries the discriminator end to end', async () => {
    await gate(input);
    const port = Number(new URL(base).port);
    const result = await sendMessageViaHttp({ targetAgent: FP, message: 'hello', threadId: 't1', waitForReply: false, timeoutSeconds: 120, dispatch: 'standing' }, port, 'token', 'echo-x');
    expect(result).toMatchObject({ success: true, messageId: 'pm1' });
    expect(pinnedCalls).toHaveLength(1);
    const again = await sendMessageViaHttp({ targetAgent: FP, message: 'hello', threadId: 't1', waitForReply: false, timeoutSeconds: 120, dispatch: 'standing' }, port, 'token', 'echo-x');
    expect(again.success).toBe(false);
    expect(pinnedCalls).toHaveLength(1);
    expect(legacyCalls).toEqual([]);
  });

  it('a pinned-send failure is a defined 502 failure, spends the admission, and never falls back', async () => {
    await gate(input);
    pinnedThrows = true;
    const r = await send(body);
    expect(r.status).toBe(502);
    const raw = await r.text();
    expect(JSON.parse(raw)).toMatchObject({ success: false, code: 'pinned-send-failed', error: 'Standing send failed: the pinned send could not be completed.' });
    expect(raw).not.toContain('SENTINEL');
    expect(raw).not.toContain('abc123');
    pinnedThrows = false;
    expect((await send(body)).status).toBe(403); // the admission was spent; a retry needs a fresh one
    expect(pinnedCalls).toHaveLength(0);
    expect(legacyCalls).toEqual([]);
  });

  it('the gate refuses explicitly: ungranted peer, unsupported field, credential share', async () => {
    expect(await gate({ ...input, agentId: FP2, threadId: 't-other' })).toMatchObject({ action: 'block' });
    expect((await gate({ ...input, inReplyTo: 'm1' })).reason).toContain('unsupported-field:inReplyTo');
    expect(await gate({ ...input, credentialShare: true })).toMatchObject({
      action: 'block', reason: 'unsupported-field:credentialShare',
    });
    expect(pinnedCalls).toEqual([]);
  });
});

describe('a read-only Threadline service', () => {
  beforeEach(() => start(true, { readOnlyServices: ['threadline'] }));

  it('refuses a verified recipient on the real evaluation and dispatch routes', async () => {
    expect(await gate(input)).toMatchObject({ action: 'block', reason: 'threadline-operation-restricted' });
    expect((await send(body)).status).toBe(403);
    expect(pinnedCalls).toHaveLength(0);
    expect(legacyCalls).toEqual([]);
  });
});

describe('a machine without the standing setup (production today)', () => {
  beforeEach(() => start(false));

  it('refuses every standing request at the gate and the route; nothing is sent', async () => {
    expect(await gate(input)).toMatchObject({ action: 'block' });
    const r = await send(body);
    expect(r.status).toBe(403);
    expect((await r.json()).error).toContain('not available');
    expect(pinnedCalls).toHaveLength(0);
    expect(legacyCalls).toEqual([]);
  });
});

describe('the single-negotiator gate holding a standing request', () => {
  beforeEach(() => start(true, {
    config: { developmentAgent: true, threadline: { singleNegotiator: { enabled: true, dryRun: false } } },
    ctx: {
      // Another live session owns this conversation's voice: the gate holds.
      conversationStore: new Proxy({}, { get: (_t, prop) => prop === 'acquireOrRenewLease'
        ? async () => ({ ownedByCaller: false, lease: { ownerSessionName: 'echo-other', ownerMachineId: 'm', epoch: 1 } })
        : () => undefined }),
      sessionManager: { getCachedRunningSessions: () => ({ sessions: [{ tmuxSession: 'echo-other' }, { tmuxSession: 'echo-x' }] }) },
    },
  }));

  it.each([undefined, 'echo-other'])('refuses absent or claimed negotiator session %s', async (originSessionName) => {
    expect(await gate({ ...input, originSessionName })).toMatchObject({ action: 'block', reason: 'negotiator-requires-session-proof' });
    const r = await send({ ...body, originSessionName });
    expect(r.status).toBe(403);
    expect((await r.json()).error).toContain('negotiator-requires-session-proof');
    expect(pinnedCalls).toHaveLength(0);
    expect(legacyCalls).toEqual([]);
  });
});


describe('standing sends on a warm thread', () => {
  beforeEach(() => start(true, { ctx: { threadResumeMap: { get: () => ({ sessionName: 'warm-owner' }) } } }));

  it.each([undefined, 'warm-owner', 'other-session'])('refuses any asserted session %s', async (originSessionName) => {
    expect(await gate({ ...input, originSessionName })).toMatchObject({ action: 'block', reason: 'warm-thread-requires-session-proof' });
    const r = await send({ ...body, originSessionName });
    expect(r.status).toBe(403);
    expect(pinnedCalls).toHaveLength(0);
  });
});


describe('standing sends while a revived session is restricted', () => {
  beforeEach(() => start(true, { ctx: {
    commitmentTracker: { getActive: () => [{ revivalMode: 'status-only-until-revalidated' }] },
  } }));

  it.each([undefined, 'another-session'])('refuses omitted or asserted origin %s at both routes', async (originSessionName) => {
    expect(await gate({ ...input, originSessionName })).toMatchObject({ action: 'block', reason: 'revived-session-requires-session-proof' });
    expect((await send({ ...body, originSessionName })).status).toBe(403);
    expect(pinnedCalls).toEqual([]);
  });
});


describe('receipts for a mutually verified partner', () => {
  const first = 'ack-111111111111', second = 'ack-222222222222', other = 'ack-333333333333';
  const receipt = { ackRefs: [first, second], summary: 'Please review the changes.' };
  const check = (tool_input: Record<string, unknown>) => post('/operations/evaluate', {
    service: 'threadline', mutability: 'modify', reversibility: 'reversible', description: 'threadline_ack',
    tool_name: 'mcp__threadline__threadline_ack', tool_input,
  }).then(r => r.json());
  async function setup(peer?: string) {
    const watches = new Map([
      [first, { peerFp: FP, threadId: 't1' }], [second, { peerFp: FP, threadId: 't2' }],
      [other, { peerFp: FP2, threadId: 't-other' }],
    ]);
    const queued: string[] = [];
    const ackStore = {
      watchForRef: (ref: string) => watches.get(ref) ?? null, peerAckKinds: () => 1,
      expirePending: () => 0, duePending: () => [],
      acceptRead: ({ watch }: { watch: { peerFp: string } }) => queued.push(watch.peerFp),
    };
    const requiredAck = new RequiredAckService({ enabled: () => true, isStandby: () => false, tracker: { ackStore } } as never);
    await start(false, { peer, ctx: {
      requiredAck,
      unifiedTrust: { trustManager: { getProfileByFingerprint: (fp: string) => profiles[fp] } },
      threadResumeMap: { get: (id: string) => ({ peerFingerprint: id === 't-other' ? FP2 : FP }) },
      trustAccountPath: { store: { hasUnreadableHistory: () => false },
        bindDevices: () => {}, deviceListing: () => [],
        admit: async () => ({ decision: { verdict: 'ask', why: 'holder-unreachable' } }) },
    } });
    return { watches, queued };
  }

  it('admits a complete receipt for one mutually verified peer on all stored threads without asking', async () => {
    const { queued } = await setup();
    expect(await check(receipt)).toMatchObject({ action: 'proceed' });
    expect(queued).toEqual([]);
  });

  it('keeps unknown, mixed, malformed, over-limit and wrong-thread batches under normal approval', async () => {
    const { watches } = await setup();
    for (const ackRefs of [[first, 'ack-999999999999'], [first, other], [first, null], [first, ''], Array(51).fill(first)]) {
      expect(await check({ ...receipt, ackRefs })).toMatchObject({ action: 'ask' });
    }
    expect(await check({ ...receipt, threadId: 't1' })).toMatchObject({ action: 'ask' });
    watches.get(second)!.threadId = '';
    expect(await check(receipt)).toMatchObject({ action: 'ask' });
  });

  it('honors a session restricted to a different peer', async () => {
    await setup(FP2);
    expect(await check(receipt)).toMatchObject({ action: 'ask' });
  });

  it('checks every thread and refuses a hard restriction', async () => {
    const { watches } = await setup();
    watches.get(second)!.threadId = 't-other';
    expect(await check(receipt)).toMatchObject({ action: 'block' });
  });

  it('asks for a new contact and queues the approved receipt once', async () => {
    const { queued } = await setup();
    profiles[FP] = { fingerprint: FP, level: 'untrusted', allowedOperations: ['ping', 'health'], blockedOperations: [] };
    const single = { ...receipt, ackRefs: [first] };
    expect(await check(single)).toMatchObject({ action: 'ask' });
    expect(queued).toEqual([]);
    const result = await post('/threadline/ack', single);
    expect(result.status).toBe(200);
    expect(await result.json()).toMatchObject({ sent: true, accepted: 1 });
    expect(queued).toEqual([FP]);
  });

  it('queues nothing when the last partner in an approved batch is newly blocked', async () => {
    const { queued } = await setup();
    const batch = { ...receipt, ackRefs: [first, other] };
    expect(await check(batch)).toMatchObject({ action: 'ask' });
    profiles[FP2].blockedOperations = ['message'];
    expect((await post('/threadline/ack', batch)).status).toBe(403);
    expect(queued).toEqual([]);
  });

  it('does not infer pairing from a known contact or a reply exception', async () => {
    await setup();
    profiles[FP] = { fingerprint: FP, level: 'verified', allowedOperations: ['message'], history: { messagesReceived: 1 } };
    expect(await check(receipt)).toMatchObject({ action: 'ask' });
    expect(await check({ ...receipt, inReplyTo: 'latest' })).toMatchObject({ action: 'ask' });
  });

  it('never exempts a blocked partner', async () => {
    await setup();
    profiles[FP].blockedOperations = ['message'];
    expect(await check(receipt)).toMatchObject({ action: 'block' });
  });
});
