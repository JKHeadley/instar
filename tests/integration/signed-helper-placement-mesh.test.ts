/**
 * signed-helper-placement — a helper placed between two real HTTP servers whose API tokens
 * differ, through createRoutes, a real MeshRpcDispatcher (Ed25519, recipient binding, nonce
 * store) and a real MeshRpcClient.
 *
 * The receiving machine's HTTP routes demand its OWN token, so a placement that travelled by
 * bearer would be refused: a started helper proves no shared token was needed. The fixtures
 * here are the ones that need the real envelope checks: wrong recipient, unauthorized sender
 * (unregistered or forged, and registered-but-not-authorized by the receiver), a replayed
 * envelope, a lost reply, a capacity refusal, both switches off by default, and the placement
 * route sending over the mesh only while SENDING is on and only to a peer that advertises.
 */
import { describe, it, expect, afterEach } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';

import { createRoutes } from '../../src/server/routes.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { MeshRpcDispatcher, signEnvelope, type MeshCommand, type MeshEnvelope } from '../../src/core/MeshRpc.js';
import { MeshRpcClient } from '../../src/core/MeshRpcClient.js';
import { generateSigningKeyPair, sign, verify } from '../../src/core/MachineIdentity.js';
import {
  HelperPlacementLedger, HelperPlacementReceiver, forwardSignedPlacement, signedPlacementReceivePolicy,
  type HelperPlacementCommand, type HelperPlacementPayload,
} from '../../src/core/signedHelperPlacement.js';
import { getInitDefaults } from '../../src/config/ConfigDefaults.js';
import type { ForwardOutcome } from '../../src/core/heavyWorkPlacement.js';
import { peerAuthRefusals } from '../../src/core/peerAuthRefusals.js';

const STUDIO = 'm_studio';
const MINI = 'm_mini';
const LAPTOP = 'm_laptop';
const STRANGER = 'm_stranger';
const keys = Object.fromEntries([STUDIO, MINI, LAPTOP, STRANGER].map((id) => {
  const kp = generateSigningKeyPair();
  return [id, { priv: kp.privateKey, pub: kp.publicKey }];
}));
const base = () => (process.env.TMPDIR && !process.env.TMPDIR.includes('/.') ? process.env.TMPDIR : os.tmpdir());
const OP = 'tests/integration/signed-helper-placement-mesh.test.ts';

type Srv = { url: string; close: () => Promise<void>; dir: string };
const open: Srv[] = [];
afterEach(async () => { while (open.length) await open.pop()!.close(); peerAuthRefusals.resetForTesting(); });

function listen(app: express.Express, dir: string): Promise<Srv> {
  return new Promise((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => {
      const s: Srv = {
        url: `http://127.0.0.1:${(srv.address() as AddressInfo).port}`, dir,
        close: () => new Promise<void>((r) => srv.close(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: OP }); r(); })),
      };
      open.push(s);
      resolve(s);
    });
  });
}

/** Only this machine's own token opens its HTTP routes; /mesh/rpc is signed instead. */
const requireToken = (token: string): express.RequestHandler => (req, res, next) => {
  if (req.path === '/mesh/rpc') { next(); return; }
  if (req.headers.authorization !== `Bearer ${token}`) { res.status(401).json({ error: 'Invalid auth token' }); return; }
  next();
};

interface Receiving { srv: Srv; admitted: HelperPlacementPayload[]; senders: string[]; ledgerFile: string }

/** The receiving machine (the Mini): its own token, the verb registered, a real receiver and ledger. */
async function receivingMachine(o: { peers?: string[]; admit?: (p: HelperPlacementPayload, n: number) => ForwardOutcome | Promise<ForwardOutcome>; enabled?: boolean; handler?: boolean; allowedOrigins?: string[]; config?: unknown; signsReceipts?: boolean } = {}): Promise<Receiving> {
  const dir = fs.mkdtempSync(path.join(base(), 'shp-r-'));
  const admitted: HelperPlacementPayload[] = [];
  const senders: string[] = [];
  const ledgerFile = path.join(dir, 'helper-placement-requests.json');
  // A caller that names a config must supply one: an undefined import once fell through to the
  // enabled fixture below and read as a default-off receiver starting a helper (Mini run 734).
  if ('config' in o && (o.config === undefined || o.config === null)) throw new Error('receivingMachine: config was named but is undefined');
  const receiver = new HelperPlacementReceiver({
    // The real config reader: receiving on, and the receiver lists the origins and weights it accepts.
    policy: () => signedPlacementReceivePolicy((o.config ?? { multiMachine: { placement: { signedPlacement: { receive: { enabled: o.enabled ?? true, allowedOrigins: o.allowedOrigins ?? [STUDIO, LAPTOP], allowedWorkWeights: ['light', 'standard'] } } } } }) as never),
    selfMachineId: MINI,
    bootId: 'boot-mini',
    ledger: new HelperPlacementLedger(ledgerFile, MINI),
    admit: async (p) => {
      admitted.push(p);
      return o.admit ? o.admit(p, admitted.length) : { kind: 'started', status: 201, body: { id: `mini-sess-${admitted.length}`, tmuxSession: `echo-${p.name}`, name: p.name } };
    },
    findSession: () => null,
    // Identity follow-up 05:14: terminal answers carry a receipt signed with the Mini's own key.
    ...(o.signsReceipts ? { signReceipt: (c: string) => sign(c, keys[MINI].priv) } : {}),
  });
  const seen = new Set<string>();
  const peers = o.peers ?? [STUDIO, LAPTOP];
  const dispatcher = new MeshRpcDispatcher({
    verify: {
      selfMachineId: MINI,
      verify: (c, s, sender) => !!keys[sender] && verify(c, s, keys[sender].pub),
      isRegisteredPeer: (s) => peers.includes(s),
      seenNonce: (s, n) => seen.has(`${s}:${n}`),
      now: () => Date.now(),
    },
    // Nobody here holds the router lease: the verb must not depend on a role.
    rbac: { routerHolder: () => null, ownerOf: () => null, placementTargetOf: () => null },
    recordNonce: (s, n) => seen.add(`${s}:${n}`),
    handlers: o.handler === false ? {} : {
      'helper-placement': (c: MeshCommand, sender: string) => { senders.push(sender); return receiver.handle(c, sender); },
    },
  });
  const ctx = { config: { authToken: 'mini-token', stateDir: dir, port: 0, projectDir: dir }, stateDir: dir, meshRpcDispatcher: dispatcher, meshSelfId: MINI } as never;
  const app = express();
  app.use(express.json({ limit: '12mb' }));
  app.use(requireToken('mini-token'));
  app.use(createRoutes(ctx));
  return { srv: await listen(app, dir), admitted, senders, ledgerFile };
}

let nonce = 0;
const clientFor = (signer: string, selfId = signer) => new MeshRpcClient({ selfMachineId: selfId, sign: (c) => sign(c, keys[signer].priv), nonce: () => `n${++nonce}`, now: () => Date.now() });
const body = { name: 'placed-helper', prompt: 'do the work', workWeight: 'standard' };
const noSleep = async () => {};
const post = async (url: string, env: MeshEnvelope) => {
  const r = await fetch(`${url}/mesh/rpc`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(env) });
  return { status: r.status, body: await r.json() as { result?: unknown; reason?: string } };
};
const command = (requestId = 'integration-request-000001'): HelperPlacementCommand => ({ type: 'helper-placement', requestId, name: 'placed-helper', prompt: 'do the work', workWeight: 'standard' });
/** The real shipped defaults (what init and every update write), never a hand-built copy. */
const shippedDefaults = (): Record<string, unknown> => getInitDefaults('standalone');
type SP = { multiMachine: { placement: { signedPlacement: { send: { enabled: boolean }; receive: { enabled: boolean; allowedOrigins: string[]; allowedWorkWeights: string[] } } } } };
const receiveOn = (d: Record<string, unknown>, origins: string[]) => {
  const r = (d as SP).multiMachine.placement.signedPlacement.receive;
  Object.assign(r, { enabled: true, allowedOrigins: origins, allowedWorkWeights: ['standard'] });
  return d;
};
const sendOn = (d: Record<string, unknown>) => { (d as SP).multiMachine.placement.signedPlacement.send.enabled = true; return d; };

describe('a helper placed over the signed mesh between machines with different tokens', () => {
  it('starts on the receiver with no shared token, and the origin is the verified sender', async () => {
    const mini = await receivingMachine();
    // The bearer hop this replaces is refused by the receiver's own token check.
    const bearer = await fetch(`${mini.srv.url}/sessions/spawn`, { method: 'POST', headers: { Authorization: 'Bearer studio-token', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    expect(bearer.status).toBe(401);
    const client = clientFor(STUDIO);
    const out = await forwardSignedPlacement({ machineId: MINI, body, sleep: noSleep, send: (id, c, t) => client.send({ machineId: id, url: mini.srv.url }, c, 0, { timeoutMs: t }) });
    expect(out).toMatchObject({ kind: 'started', status: 201, body: { id: 'mini-sess-1', tmuxSession: 'echo-placed-helper', placedVia: 'signed' } });
    expect(mini.admitted).toEqual([{ name: 'placed-helper', prompt: 'do the work', workWeight: 'standard' }]);
    expect(mini.senders).toEqual([STUDIO]);
    const rows = Object.values((JSON.parse(fs.readFileSync(mini.ledgerFile, 'utf8')) as { rows: Record<string, { origin: string; state: string }> }).rows);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ origin: STUDIO, state: 'started' });
  });

  it('wrong recipient: an envelope signed for another machine is refused and admits nothing', async () => {
    const mini = await receivingMachine();
    const forLaptop = signEnvelope({ sender: STUDIO, recipient: LAPTOP, command: command(), epoch: 0, nonce: 'wr-1', timestamp: Date.now() }, (c) => sign(c, keys[STUDIO].priv));
    const r = await post(mini.srv.url, forLaptop);
    expect(r.status).toBe(401);
    expect(r.body.reason).toBe('wrong-recipient');
    // Rewriting the recipient breaks the signature.
    const r2 = await post(mini.srv.url, { ...forLaptop, recipient: MINI });
    expect(r2.status).toBe(401);
    expect(r2.body.reason).toBe('signature-invalid');
    expect(mini.admitted).toHaveLength(0);
    expect(fs.existsSync(mini.ledgerFile)).toBe(false);
  });

  it('unauthorized sender: an unregistered machine, and a registered name signed with another key, are refused', async () => {
    const mini = await receivingMachine();
    const stranger = clientFor(STRANGER);
    const a = await stranger.send({ machineId: MINI, url: mini.srv.url }, command(), 0);
    expect(a).toMatchObject({ ok: false, status: 401, reason: 'unknown-sender' });
    const forged = clientFor(STRANGER, STUDIO); // claims to be the Studio, signs with the stranger's key
    const b = await forged.send({ machineId: MINI, url: mini.srv.url }, command(), 0);
    expect(b).toMatchObject({ ok: false, status: 401, reason: 'signature-invalid' });
    expect(mini.admitted).toHaveLength(0);
    // The sender reads both as definite refusals: nothing started, nothing retried.
    let calls = 0;
    const out = await forwardSignedPlacement({ machineId: MINI, body, sleep: noSleep, send: (id, c, t) => { calls++; return stranger.send({ machineId: id, url: mini.srv.url }, c, 0, { timeoutMs: t }); } });
    expect(out).toMatchObject({ kind: 'refused', status: 401, code: 'mesh:unknown-sender' });
    expect(calls).toBe(1);
  });

  it('unauthorized sender: a registered machine with a valid signature that the receiver did not list is refused, no row, nothing started', async () => {
    const mini = await receivingMachine({ allowedOrigins: [LAPTOP] });
    const r = await clientFor(STUDIO).send({ machineId: MINI, url: mini.srv.url }, command(), 0);
    expect(r).toMatchObject({ ok: true, status: 200, result: { ok: false, status: 'refused', code: 'origin-not-authorized' } });
    expect(mini.admitted).toHaveLength(0);
    expect(fs.existsSync(mini.ledgerFile)).toBe(false);
    // Scope: a listed origin asking for a weight the receiver did not list.
    const heavy = await clientFor(LAPTOP).send({ machineId: MINI, url: mini.srv.url }, { ...command(), workWeight: 'heavy' }, 0);
    expect(heavy.result).toMatchObject({ ok: false, status: 'refused', code: 'scope-not-authorized' });
    expect(mini.admitted).toHaveLength(0);
  });

  it('both controls off by default: a receiver on the shipped defaults refuses every placement', async () => {
    const defaults = shippedDefaults();
    // Guard the control itself: these are the real shipped values, receiving off.
    expect(signedPlacementReceivePolicy(defaults as never).enabled).toBe(false);
    const mini = await receivingMachine({ config: defaults });
    const r = await clientFor(STUDIO).send({ machineId: MINI, url: mini.srv.url }, command(), 0);
    // The command did travel by the signed verb (the handler saw the verified sender) and was refused there.
    expect(r).toMatchObject({ ok: true, status: 200 });
    expect(r.result).toMatchObject({ ok: false, status: 'refused', code: 'signed-placement-off' });
    expect(mini.senders).toEqual([STUDIO]);
    expect(mini.admitted).toHaveLength(0);
    expect(fs.existsSync(mini.ledgerFile)).toBe(false);
  });

  it('positive control: the same shipped defaults with only receiving switched on and the origin listed start one helper', async () => {
    const mini = await receivingMachine({ config: receiveOn(shippedDefaults(), [STUDIO]) });
    const client = clientFor(STUDIO);
    const out = await forwardSignedPlacement({ machineId: MINI, body, sleep: noSleep, send: (id, c, t) => client.send({ machineId: id, url: mini.srv.url }, c, 0, { timeoutMs: t }) });
    expect(out).toMatchObject({ kind: 'started', status: 201, body: { placedVia: 'signed' } });
    expect(mini.senders).toEqual([STUDIO]);
    expect(mini.admitted).toHaveLength(1);
  });

  it('replay: the same signed envelope sent twice is refused the second time, and one helper started', async () => {
    const mini = await receivingMachine();
    const env = signEnvelope({ sender: STUDIO, recipient: MINI, command: command(), epoch: 0, nonce: 'replay-1', timestamp: Date.now() }, (c) => sign(c, keys[STUDIO].priv));
    const first = await post(mini.srv.url, env);
    expect(first.status).toBe(200);
    expect(first.body.result).toMatchObject({ ok: true, status: 'started', duplicate: false });
    const second = await post(mini.srv.url, env);
    expect(second.status).toBe(409);
    expect(second.body.reason).toBe('replayed-nonce');
    expect(mini.admitted).toHaveLength(1);
  });

  it('duplicate: the same request in a fresh envelope answers the recorded outcome; other fields under that id are refused', async () => {
    const mini = await receivingMachine();
    const client = clientFor(STUDIO);
    const peer = { machineId: MINI, url: mini.srv.url };
    const first = await client.send(peer, command(), 0);
    const again = await client.send(peer, command(), 0);
    expect(first.result).toMatchObject({ ok: true, status: 'started', sessionId: 'mini-sess-1', duplicate: false });
    expect(again.result).toMatchObject({ ok: true, status: 'started', sessionId: 'mini-sess-1', duplicate: true });
    const changed = await client.send(peer, { ...command(), prompt: 'something else' }, 0);
    expect(changed.result).toMatchObject({ ok: false, status: 'refused', code: 'request-id-reused' });
    // Another registered machine using the same id is its own request, bound to its own origin.
    const other = await clientFor(LAPTOP).send(peer, command(), 0);
    expect(other.result).toMatchObject({ ok: true, status: 'started', sessionId: 'mini-sess-2', duplicate: false });
    expect(mini.admitted).toHaveLength(2);
    expect(mini.senders).toEqual([STUDIO, STUDIO, STUDIO, LAPTOP]);
  });

  it('lost reply: the answer never reaches the sender, the retry carries the same id, and exactly one helper started', async () => {
    const mini = await receivingMachine();
    const client = clientFor(STUDIO);
    let n = 0;
    const out = await forwardSignedPlacement({
      machineId: MINI, body, sleep: noSleep,
      send: async (id, c, t) => {
        const res = await client.send({ machineId: id, url: mini.srv.url }, c, 0, { timeoutMs: t });
        if (++n === 1) throw new Error('reply lost on the way back');
        return res;
      },
    });
    expect(n).toBe(2);
    expect(out).toMatchObject({ kind: 'started', body: { id: 'mini-sess-1' } });
    expect(mini.admitted).toHaveLength(1);
  });

  it('capacity refusal: the receiver\'s own admission decides, the sender gets the code, and nothing is retried', async () => {
    const mini = await receivingMachine({ admit: () => ({ kind: 'refused', status: 409, body: { error: 'Max sessions (10) reached with 10 running', code: 'session-capacity-refused' }, code: 'session-capacity-refused' }) });
    const client = clientFor(STUDIO);
    let calls = 0;
    const out = await forwardSignedPlacement({ machineId: MINI, body, sleep: noSleep, send: (id, c, t) => { calls++; return client.send({ machineId: id, url: mini.srv.url }, c, 0, { timeoutMs: t }); } });
    expect(out).toMatchObject({ kind: 'refused', status: 409, code: 'session-capacity-refused' });
    expect(calls).toBe(1);
    expect(mini.admitted).toHaveLength(1);
  });

  it('signed receipt over the real mesh: a recorded refusal verifies against the receiver\'s registered key; an unsigned receiver\'s does not', async () => {
    const refuse = () => ({ kind: 'refused' as const, status: 409, body: { error: 'busy', code: 'session-capacity-refused' }, code: 'session-capacity-refused' });
    const receipts = { origin: STUDIO, verify: (c: string, sig: string, id: string) => !!keys[id] && verify(c, sig, keys[id].pub) };
    const client = clientFor(STUDIO);
    const signing = await receivingMachine({ signsReceipts: true, admit: refuse });
    const a = await forwardSignedPlacement({ machineId: MINI, body, sleep: noSleep, receipts, send: (id, c, t) => client.send({ machineId: id, url: signing.srv.url }, c, 0, { timeoutMs: t }) });
    expect(a).toMatchObject({ kind: 'refused', code: 'session-capacity-refused', authenticated: true, recorded: true });
    const unsigned = await receivingMachine({ admit: refuse });
    const b = await forwardSignedPlacement({ machineId: MINI, body, sleep: noSleep, receipts, send: (id, c, t) => client.send({ machineId: id, url: unsigned.srv.url }, c, 0, { timeoutMs: t }) });
    expect(b).toMatchObject({ kind: 'refused', code: 'session-capacity-refused' });
    expect((b as { authenticated?: boolean }).authenticated).toBeUndefined();
    // A typed mesh rejection is never signed by the receiver: unauthenticated.
    const old = await receivingMachine({ handler: false, signsReceipts: true });
    const c = await forwardSignedPlacement({ machineId: MINI, body, sleep: noSleep, receipts, send: (id, cmd, t) => client.send({ machineId: id, url: old.srv.url }, cmd, 0, { timeoutMs: t }) });
    expect(c).toMatchObject({ kind: 'refused', code: 'mesh:no-handler' });
    expect((c as { authenticated?: boolean }).authenticated).toBeUndefined();
  });

  it('a receiver with the switch off, or without the handler, refuses and the sender never falls back', async () => {
    const off = await receivingMachine({ enabled: false });
    const client = clientFor(STUDIO);
    const a = await forwardSignedPlacement({ machineId: MINI, body, sleep: noSleep, send: (id, c, t) => client.send({ machineId: id, url: off.srv.url }, c, 0, { timeoutMs: t }) });
    expect(a).toMatchObject({ kind: 'refused', code: 'signed-placement-off' });
    expect(off.admitted).toHaveLength(0);
    const old = await receivingMachine({ handler: false });
    const b = await forwardSignedPlacement({ machineId: MINI, body, sleep: noSleep, send: (id, c, t) => client.send({ machineId: id, url: old.srv.url }, c, 0, { timeoutMs: t }) });
    expect(b).toMatchObject({ kind: 'refused', status: 501, code: 'mesh:no-handler' });
  });
});

describe('the placement route sends over the mesh, and only to a peer that advertises the verb', () => {
  const GIB = 1024 ** 3;
  function capacity(id: string, online: boolean, flags: Record<string, unknown> | undefined) {
    return {
      machineId: id, nickname: id, online, clockSkewStatus: 'ok', activeSessionCount: 1, maxSessions: 10,
      loadReport: { bootId: 'b', seq: 1, sampleAgeMs: 0, platform: 'darwin', cores: 16, totalMemBytes: 64 * GIB, loadPerCore: 0.1, cpuIdlePct: 80, memAvailablePct: 60, memPressureNative: 'normal', eventLoopLagP99Ms: 5, sessionsActive: 1, sessionsMax: 10, spawnCapSaturated: false, testRunnerSaturated: false, verdict: 'ok', uptimeS: 100 },
      loadReportAgeMs: 5_000, loadVerdict: 'ok', loadAvg: 1.6, hardware: { cores: 16, totalMemBytes: 64 * GIB },
      ...(flags ? { seamlessnessFlags: flags } : {}),
    };
  }

  async function studio(o: { mini: Receiving; enabled: boolean; advertised: boolean; config?: Record<string, unknown> }): Promise<{ srv: Srv; meshCalls: MeshCommand[]; placeHelper: () => Promise<{ status: number; body: Record<string, unknown> }> }> {
    const dir = fs.mkdtempSync(path.join(base(), 'shp-s-'));
    const client = clientFor(STUDIO);
    const meshCalls: MeshCommand[] = [];
    // This machine is offline to its own registry, so the only candidate is the peer.
    const rows = [capacity(STUDIO, false, undefined), capacity(MINI, true, o.advertised ? { signedHelperPlacement: true } : {})];
    const ctx = {
      config: { authToken: 'studio-token', projectName: 'echo', stateDir: dir, port: 0, projectDir: dir, multiMachine: { placement: { signedPlacement: { send: { enabled: o.enabled } } } }, ...(o.config ?? {}) },
      stateDir: dir,
      meshSelfId: STUDIO,
      // The registry the origin checks a receipt against: each machine's REGISTERED signing key.
      coordinator: { managers: { identityManager: { getSigningPublicKeyPem: (id: string) => keys[id]?.pub ?? null } } },
      // The bearer route's address book knows the Mini too: a bearer hop would be possible, and must not happen.
      resolvePeerUrls: () => [{ machineId: MINI, url: o.mini.srv.url, kind: 'lan' }],
      meshSignedRead: (machineId: string, c: MeshCommand, timeoutMs: number) => { meshCalls.push(c); return client.send({ machineId, url: o.mini.srv.url }, c, 0, { timeoutMs }); },
      machinePoolRegistry: { getCapacities: () => rows, getCapacity: (id: string) => rows.find((r) => r.machineId === id) ?? null },
      state: { findSessionByTmux: () => null, listSessions: () => [] },
    } as never;
    const app = express();
    app.use(express.json({ limit: '12mb' }));
    app.use(createRoutes(ctx));
    const srv = await listen(app, dir);
    const placeHelper = async () => {
      const r = await fetch(`${srv.url}/pool/heavy-work/spawn`, {
        method: 'POST', headers: { Authorization: 'Bearer studio-token', 'Content-Type': 'application/json', 'X-Instar-Request': '1' },
        body: JSON.stringify({ name: 'placed-helper', prompt: 'do the work', workWeight: 'standard' }),
      });
      return { status: r.status, body: await r.json() as Record<string, unknown> };
    };
    return { srv, meshCalls, placeHelper };
  }

  it('sending on, peer advertises: the helper starts on the peer by the signed verb (start proven by its receipt)', async () => {
    const mini = await receivingMachine({ signsReceipts: true });
    const s = await studio({ mini, enabled: true, advertised: true });
    const r = await s.placeHelper();
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ ok: true, outcome: 'started', machine: MINI, sessionName: 'echo-placed-helper' });
    expect(s.meshCalls.map((c) => c.type)).toEqual(['helper-placement']);
    expect(mini.admitted).toHaveLength(1);
    expect(mini.senders).toEqual([STUDIO]);
  });

  it('sending on, peer does not advertise: it is not a candidate and nothing is sent by any route', async () => {
    const mini = await receivingMachine();
    const s = await studio({ mini, enabled: true, advertised: false });
    const r = await s.placeHelper();
    expect(r.status).toBe(409);
    expect(r.body).toMatchObject({ ok: false, code: 'heavy-work-no-machine' });
    expect((r.body.machines as Array<{ machineId: string; why: string }>).find((m) => m.machineId === MINI)?.why).toBe('no-signed-placement');
    expect(s.meshCalls).toHaveLength(0);
    expect(mini.admitted).toHaveLength(0);
  });

  it('sending off: the route behaves as before (the bearer forward, refused here by the peer\'s own token)', async () => {
    const mini = await receivingMachine();
    const s = await studio({ mini, enabled: false, advertised: true });
    const r = await s.placeHelper();
    expect(r.status).toBe(502);
    expect(r.body).toMatchObject({ ok: false, outcome: 'refused', targetStatus: 401 });
    expect(s.meshCalls).toHaveLength(0);
    expect(mini.admitted).toHaveLength(0);
  });

  it('default-off control over the route: an origin on the shipped defaults never uses the signed verb (legacy bearer hop only)', async () => {
    const mini = await receivingMachine({ signsReceipts: true });
    // `enabled: true` is overridden by the shipped placement block, so the switches are the shipped ones.
    const s = await studio({ mini, enabled: true, advertised: true, config: { multiMachine: { placement: (shippedDefaults() as SP).multiMachine.placement } } });
    const r = await s.placeHelper();
    expect(s.meshCalls).toHaveLength(0);
    expect(mini.senders).toHaveLength(0);
    expect(r.body).toMatchObject({ ok: false, outcome: 'refused', targetStatus: 401 });
    expect(mini.admitted).toHaveLength(0);
  });

  it('positive control over the route: the shipped defaults with only sending switched on use the signed verb and start one helper', async () => {
    const mini = await receivingMachine({ signsReceipts: true });
    const s = await studio({ mini, enabled: false, advertised: true, config: { multiMachine: { placement: (sendOn(shippedDefaults()) as SP).multiMachine.placement } } });
    const r = await s.placeHelper();
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ ok: true, outcome: 'started', machine: MINI });
    expect(s.meshCalls.map((c) => c.type)).toEqual(['helper-placement']);
    expect(mini.senders).toEqual([STUDIO]);
    expect(mini.admitted).toHaveLength(1);
  });

  it('receiving on but sending off on the origin: nothing travels by the signed verb (the switches are independent)', async () => {
    const mini = await receivingMachine();
    const s = await studio({ mini, enabled: false, advertised: true, config: { multiMachine: { placement: { signedPlacement: { receive: { enabled: true, allowedOrigins: [MINI], allowedWorkWeights: ['standard'] } } } } } });
    await s.placeHelper();
    expect(s.meshCalls).toHaveLength(0);
    expect(mini.admitted).toHaveLength(0);
  });

  it('capacity refusal over the route with a signed receipt: answered refused, the origin starts nothing locally', async () => {
    const mini = await receivingMachine({ signsReceipts: true, admit: () => ({ kind: 'refused', status: 409, body: { error: 'Max sessions (10) reached', code: 'session-capacity-refused' }, code: 'session-capacity-refused' }) });
    const s = await studio({ mini, enabled: true, advertised: true });
    const r = await s.placeHelper();
    expect(r.status).toBe(502);
    expect(r.body).toMatchObject({ ok: false, outcome: 'refused', targetCode: 'session-capacity-refused' });
    expect(s.meshCalls).toHaveLength(1);
    expect(mini.admitted).toHaveLength(1);
  });

  it('unsigned refusal over the route: held as unconfirmed, the same request id is asked once more, still one admission', async () => {
    const mini = await receivingMachine({ admit: () => ({ kind: 'refused', status: 409, body: { error: 'Max sessions (10) reached', code: 'session-capacity-refused' }, code: 'session-capacity-refused' }) });
    const s = await studio({ mini, enabled: true, advertised: true });
    const r = await s.placeHelper();
    expect(r.status).toBe(504);
    expect(r.body).toMatchObject({ ok: false, outcome: 'unconfirmed', detail: 'refusal-not-authenticated:session-capacity-refused' });
    expect(s.meshCalls.map((c) => (c as HelperPlacementCommand).requestId)).toHaveLength(2);
    const ids = new Set(s.meshCalls.map((c) => (c as HelperPlacementCommand).requestId));
    expect(ids.size).toBe(1);
    expect(mini.admitted).toHaveLength(1);
  });

  it('Identity 05:44: an UNSIGNED start over the route is never reported started: 504 start-not-authenticated, one same-id re-ask, one admission', async () => {
    const mini = await receivingMachine();
    const s = await studio({ mini, enabled: true, advertised: true });
    const r = await s.placeHelper();
    expect(r.status).toBe(504);
    expect(r.body).toMatchObject({ ok: false, outcome: 'unconfirmed', detail: 'start-not-authenticated' });
    expect(s.meshCalls).toHaveLength(2);
    expect(new Set(s.meshCalls.map((c) => (c as HelperPlacementCommand).requestId)).size).toBe(1);
    expect(mini.admitted).toHaveLength(1);
  });

  it('Identity 05:44: a start whose receipt is signed by a key that is not the receiver\'s registered key is never reported started', async () => {
    const mini = await receivingMachine({ signsReceipts: true });
    const saved = keys[MINI];
    keys[MINI] = { priv: saved.priv, pub: keys[STRANGER].pub };
    try {
      const s = await studio({ mini, enabled: true, advertised: true });
      const r = await s.placeHelper();
      expect(r.status).toBe(504);
      expect(r.body).toMatchObject({ outcome: 'unconfirmed', detail: 'start-not-authenticated' });
      expect(mini.admitted).toHaveLength(1);
    } finally { keys[MINI] = saved; }
  });

  it('a receipt signed by a key that is not the receiver\'s registered key authenticates nothing', async () => {
    const mini = await receivingMachine({ signsReceipts: true, admit: () => ({ kind: 'refused', status: 409, body: { error: 'busy', code: 'session-capacity-refused' }, code: 'session-capacity-refused' }) });
    // The origin's registry holds a different key for the Mini: the receipt cannot verify.
    const saved = keys[MINI];
    keys[MINI] = { priv: saved.priv, pub: keys[STRANGER].pub };
    try {
      const s = await studio({ mini, enabled: true, advertised: true });
      const r = await s.placeHelper();
      expect(r.status).toBe(504);
      expect(r.body).toMatchObject({ outcome: 'unconfirmed' });
    } finally { keys[MINI] = saved; }
  });
});
