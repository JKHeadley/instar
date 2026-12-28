/**
 * A pool peer that refuses this machine's credentials (403 "Invalid auth token")
 * still looks live and idle, so placement kept choosing it and every start there
 * failed silently (2026-12-11, Mama PC). poolPeerFetch now records each
 * authenticated reply's auth outcome; placement skips a refused peer with a plain
 * reason; one alert per refused peer, re-armed after recovery.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { poolPeerFetch, signedPoolRouteGet, installPoolRouteGet } from '../../src/server/poolPeerFetch.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import { previewPlacement } from '../../src/core/heavyWorkPlacement.js';
import { decideAgentSessionPlacement } from '../../src/core/agentSessionPlacement.js';
import {
  peerAuthRefusals, isAuthRefusal, PeerAuthRefusalRegistry, degradationAlertSink, PEER_AUTH_FEATURE_PREFIX, type PeerAuthAlertSink,
} from '../../src/core/peerAuthRefusals.js';
import type { MachineCapacity } from '../../src/core/types.js';

const GIB = 1024 ** 3;

function row(id: string, cores: number, memGiB: number, lpc: number, over: Partial<MachineCapacity> = {}): MachineCapacity {
  return {
    machineId: id, nickname: id, online: true, clockSkewStatus: 'ok', activeSessionCount: 1, maxSessions: 10,
    loadReport: { bootId: 'b', seq: 1, sampleAgeMs: 0, platform: 'darwin', cores, totalMemBytes: memGiB * GIB, loadPerCore: lpc, cpuIdlePct: 50, memAvailablePct: 50, memPressureNative: 'normal', eventLoopLagP99Ms: 1, sessionsActive: 1, sessionsMax: 10, spawnCapSaturated: false, testRunnerSaturated: false, verdict: 'ok', uptimeS: 10 },
    loadReportAgeMs: 5_000, loadVerdict: 'ok', ...over,
  } as MachineCapacity;
}

function recordingSink(): PeerAuthAlertSink & { raised: string[]; cleared: string[] } {
  const raised: string[] = [];
  const cleared: string[] = [];
  return { raised, cleared, raise: (id) => { raised.push(id); }, clear: (id) => { cleared.push(id); } };
}

function reply(status: number, body: unknown): typeof fetch {
  return (async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })) as unknown as typeof fetch;
}
function throwing(err: Error): typeof fetch {
  return (async () => { throw err; }) as unknown as typeof fetch;
}

const peer = { machineId: 'mama', url: 'http://mama:4042', kind: 'tailscale' };
const authed = { headers: { Authorization: 'Bearer t' } };
const call = (f: typeof fetch, init: RequestInit = authed) => poolPeerFetch(undefined, peer, '/subscription-pool', init, f).catch(() => null);

let sink: ReturnType<typeof recordingSink>;
beforeEach(() => { peerAuthRefusals.resetForTesting(); sink = recordingSink(); peerAuthRefusals.setSinkForTesting(sink); });
afterEach(() => { peerAuthRefusals.resetForTesting(); });

describe('isAuthRefusal — only the auth middleware answers count', () => {
  it('401 and the bad-token / agent-id 403s are auth refusals', () => {
    expect(isAuthRefusal(401, null)).toBe(true);
    expect(isAuthRefusal(403, { error: 'Invalid auth token' })).toBe(true);
    expect(isAuthRefusal(403, { error: 'agent_id_mismatch', expected: 'x' })).toBe(true);
  });
  it('a route 403, a 500 and a 2xx are not', () => {
    expect(isAuthRefusal(403, { error: 'step-up-required' })).toBe(false);
    expect(isAuthRefusal(403, null)).toBe(false);
    expect(isAuthRefusal(500, { error: 'Invalid auth token' })).toBe(false);
    expect(isAuthRefusal(200, {})).toBe(false);
  });
});

describe('poolPeerFetch records the auth outcome of authenticated calls', () => {
  it('a 403 bad-token reply marks the peer refused, and the caller still gets the reply body', async () => {
    const res = await call(reply(403, { error: 'Invalid auth token' }));
    expect(res?.status).toBe(403);
    expect(await res!.json()).toEqual({ error: 'Invalid auth token' });
    expect(peerAuthRefusals.get('mama')).toMatchObject({ status: 403 });
  });
  it('a later 2xx authenticated call clears it', async () => {
    await call(reply(403, { error: 'Invalid auth token' }));
    await call(reply(200, { ok: true }));
    expect(peerAuthRefusals.get('mama')).toBeNull();
  });
  it('a 500, a route 403 and a timeout do NOT mark the peer refused', async () => {
    await call(reply(500, { error: 'boom' }));
    await call(reply(403, { error: 'Starting a placed helper requires the X-Instar-Request: 1 intent header' }));
    const t = new Error('timed out'); t.name = 'TimeoutError';
    await call(throwing(t));
    await call(throwing(Object.assign(new Error('fetch failed'), { cause: { code: 'ECONNREFUSED' } })));
    expect(peerAuthRefusals.get('mama')).toBeNull();
    expect(sink.raised).toEqual([]);
  });
  it('a 401 to a call WITHOUT credentials records nothing', async () => {
    await call(reply(401, { error: 'Missing or invalid Authorization header' }), {});
    expect(peerAuthRefusals.get('mama')).toBeNull();
  });
});

describe('one alert per refused peer, re-armed after recovery', () => {
  it('repeated refusals raise once; recovery clears; a new refusal raises again', async () => {
    await call(reply(403, { error: 'Invalid auth token' }));
    await call(reply(403, { error: 'Invalid auth token' }));
    await call(reply(401, { error: 'Missing or invalid Authorization header' }));
    expect(sink.raised).toEqual(['mama']);
    await call(reply(200, {}));
    expect(sink.cleared).toEqual(['mama']);
    await call(reply(200, {}));
    expect(sink.cleared).toEqual(['mama']);
    await call(reply(403, { error: 'Invalid auth token' }));
    expect(sink.raised).toEqual(['mama', 'mama']);
  });
  it('the registry stays bounded', () => {
    const r = new PeerAuthRefusalRegistry(recordingSink());
    for (let i = 0; i < PeerAuthRefusalRegistry.MAX_PEERS + 10; i++) r.recordRefused(`m${i}`, 403, i);
    expect(r.get('m0')).toBeNull();
    expect(r.get(`m${PeerAuthRefusalRegistry.MAX_PEERS + 9}`)).not.toBeNull();
  });
});

describe('the alert says only what does not work', () => {
  const T0 = Date.parse('2026-12-26T18:00:00Z');
  const FRESH = PeerAuthRefusalRegistry.SIGNED_READ_FRESH_MS;
  /** A registry whose sink keeps the order of what a person would be told. */
  const told = () => {
    const log: string[] = [];
    const reg = new PeerAuthRefusalRegistry({ raise: (id, _n, scope) => { log.push(`${id}:${scope}`); }, clear: (id) => { log.push(`${id}:over`); } });
    return { reg, log };
  };

  it('a signed read after the refusal narrows the alert to actions, once, and the refusal stays for placement', () => {
    const { reg, log } = told();
    reg.recordRefused('mama', 403, T0);
    reg.recordSignedRead('mama', T0 + 1_000);
    reg.recordSignedRead('mama', T0 + 2_000);
    reg.recordRefused('mama', 403, T0 + 3_000);
    expect(log).toEqual(['mama:calls', 'mama:over', 'mama:actions']);
    expect(reg.get('mama')).toMatchObject({ status: 403 });
  });
  it('a refusal while signed reads get through names the actions alone from the start', () => {
    const { reg, log } = told();
    reg.recordSignedRead('mama', T0);
    reg.recordRefused('mama', 403, T0 + 1_000);
    expect(log).toEqual(['mama:actions']);
  });
  it('an old signed success does not hide a new fault: just inside the limit it counts, past it the whole alert is back', () => {
    const { reg, log } = told();
    reg.recordSignedRead('mama', T0);
    reg.recordRefused('mama', 403, T0 + FRESH);
    expect(log).toEqual(['mama:actions']);
    reg.recordRefused('mama', 403, T0 + FRESH + 1);
    expect(log).toEqual(['mama:actions', 'mama:over', 'mama:calls']);
  });
  it('a refused signed read brings the whole alert back at once; one that only failed changes nothing', async () => {
    let answer: { ok: boolean; status: number; result?: unknown; reason?: string } = { ok: true, status: 200, result: { ok: true, status: 200, body: '{}' } };
    installPoolRouteGet(async () => answer);
    const read = () => signedPoolRouteGet('mama', '/orders?scope=local&after=').catch(() => null);
    const scopes: string[] = [];
    peerAuthRefusals.setSinkForTesting({ raise: (_i, _n, scope) => { scopes.push(scope); }, clear: () => {} });
    try {
      peerAuthRefusals.recordRefused('mama', 403);
      await read();
      expect(scopes).toEqual(['calls', 'actions']);
      answer = { ok: false, status: 504, reason: 'timeout' };
      await read();
      expect(scopes).toEqual(['calls', 'actions']);
      // Every way the other machine says "not you" (MeshRpc.statusForReason).
      for (const [status, reason] of [[403, 'claim-unauthorized'], [401, 'unknown-sender'], [401, 'signature-invalid'], [401, 'wrong-recipient']] as const) {
        scopes.length = 0;
        answer = { ok: false, status, reason };
        await read();
        expect([reason, ...scopes]).toEqual([reason, 'calls']);
        answer = { ok: true, status: 200, result: { ok: true, status: 200, body: '{}' } };
        await read();
        expect([reason, ...scopes]).toEqual([reason, 'calls', 'actions']);
      }
    } finally { installPoolRouteGet(null); }
  });
  it('a machine nobody gets into keeps the whole alert: a refused signed read proves nothing', async () => {
    installPoolRouteGet(async () => ({ ok: false, status: 403, reason: 'claim-unauthorized' }));
    try {
      await call(reply(403, { error: 'Invalid auth token' }), { ...authed, method: 'POST' });
      await expect(signedPoolRouteGet('mama', '/orders?scope=local&after=')).rejects.toThrow('claim-unauthorized');
      await call(reply(403, { error: 'Invalid auth token' }), { ...authed, method: 'POST' });
      expect(sink.raised).toEqual(['mama']);
      expect(sink.cleared).toEqual([]);
    } finally { installPoolRouteGet(null); }
  });
  it('while signed reads get through the refusal is only written to the log; without them it is alarmed', () => {
    const reported: Array<{ feature: string; impact: string; reason: string }> = [];
    const spy = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation((e) => { reported.push(e as never); });
    const written: string[] = [];
    const log = vi.spyOn(console, 'log').mockImplementation((line) => { written.push(String(line)); });
    try {
      degradationAlertSink.raise('m_x', 'Desk PC', 'actions');
      expect(reported).toEqual([]);
      expect(written).toEqual(['[pool] Desk PC turned down a call by the older sign-in method; its signed reads get through']);
      degradationAlertSink.raise('m_x', 'Desk PC', 'calls');
    } finally { spy.mockRestore(); log.mockRestore(); }
    expect(reported.map((e) => e.feature)).toEqual([`${PEER_AUTH_FEATURE_PREFIX}m_x`]);
    expect(reported[0].impact).toContain('pool reads leave it out');
  });
});

describe('placement skips a refused peer and says why', () => {
  // mama is the idle machine placement would otherwise choose for standard work.
  const caps = [row('studio', 16, 64, 0.9), row('mama', 16, 64, 0.1)];

  it('without a refusal the idle peer is chosen', () => {
    const p = previewPlacement({ capacities: caps, selfMachineId: 'studio', workWeight: 'standard' });
    expect(p.decision.chosenMachine).toBe('mama');
    expect(p.machines.find((m) => m.machineId === 'mama')).toMatchObject({ eligible: true });
  });
  it('a refused peer is not chosen, and its row says why in plain words', () => {
    peerAuthRefusals.recordRefused('mama', 403, Date.parse('2026-12-11T07:34:00Z'));
    for (const weight of ['standard', 'heavy'] as const) {
      const p = previewPlacement({ capacities: caps, selfMachineId: 'studio', workWeight: weight });
      expect(p.decision.chosenMachine).not.toBe('mama');
      const r = p.machines.find((m) => m.machineId === 'mama')!;
      expect(r.eligible).toBe(false);
      expect(r.why).toBe("refuses this machine's calls: its last authenticated call was refused (403) at 2026-12-11T07:34:00.000Z");
    }
  });
  it('after a successful call the same peer is eligible and chosen again', () => {
    peerAuthRefusals.recordRefused('mama', 403);
    peerAuthRefusals.recordAccepted('mama');
    const p = previewPlacement({ capacities: caps, selfMachineId: 'studio', workWeight: 'standard' });
    expect(p.decision.chosenMachine).toBe('mama');
  });
  it('the alert names the machine by its nickname once placement has seen it', () => {
    const named: Array<string | null> = [];
    peerAuthRefusals.setSinkForTesting({ raise: (_id, nick) => { named.push(nick); }, clear: () => {} });
    previewPlacement({ capacities: [row('studio', 16, 64, 0.9), row('mama', 16, 64, 0.1, { nickname: 'Mama PC' })], selfMachineId: 'studio', workWeight: 'standard' });
    peerAuthRefusals.recordRefused('mama', 403);
    expect(named).toEqual(['Mama PC']);
  });
  it('agent-session placement also refuses a refused peer', () => {
    const busySelf = [row('studio', 16, 64, 3, { loadVerdict: 'saturated' }), row('mama', 16, 64, 0.1)];
    const before = decideAgentSessionPlacement({ capacities: busySelf, selfMachineId: 'studio', workWeight: 'standard' });
    peerAuthRefusals.recordRefused('mama', 403);
    const after = decideAgentSessionPlacement({ capacities: busySelf, selfMachineId: 'studio', workWeight: 'standard' });
    expect(after.target).toBeNull();
    expect(after.peers.find((p) => p.machineId === 'mama')).toMatchObject({ eligible: false, reason: 'refuses-this-machine-calls' });
    // The boundary's other side: the same pool placed the work on mama before the refusal.
    expect(before.target).toBe('mama');
  });
});
