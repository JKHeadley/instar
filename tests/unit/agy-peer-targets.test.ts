/**
 * The Antigravity wiring sends the agent's bearer token to its other machines.
 * It must only use the mesh resolver's machines or addresses the shared peer-URL
 * guard trusts with credentials, report a refused address instead of skipping it
 * silently, treat a failed discovery read as its own outcome, and never follow a
 * redirect with the token. The holder handshake counts a machine it cannot ask as
 * unreachable (the paid run defers) and reads a status before its body.
 */
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import {
  agyCredentialedPeerTargets,
  agyNoRedirectFetch,
  AgyPeerRefusalLog,
  makeAgyPeerPost,
  agyHandshakeSelection,
  type AgyPeerSelection,
} from '../../src/providers/adapters/antigravity-cli/peerTargets.js';
import { makeAgyHolderAckFns } from '../../src/providers/adapters/antigravity-cli/creditVerificationHoldRoute.js';
import { beginAgyCreditVerificationHold } from '../../src/providers/adapters/antigravity-cli/admission.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TOKEN = 'test-token-not-a-secret';

const pool = [
  { machineId: 'self', lastKnownUrl: 'http://192.168.1.5:4042' },
  { machineId: 'lan', lastKnownUrl: 'http://192.168.1.9:4042' },
  { machineId: 'foreign-http', lastKnownUrl: 'http://203.0.113.7:4042' },
  { machineId: 'foreign-https', lastKnownUrl: 'https://evil.example.com' },
  { machineId: 'tunnel', lastKnownUrl: 'https://abc.trycloudflare.com' },
  { machineId: 'custom', lastKnownUrl: 'https://studio.my-tunnel.net' },
  { machineId: 'none', lastKnownUrl: null },
];
const sel = (over: Partial<Parameters<typeof agyCredentialedPeerTargets>[0]> = {}): AgyPeerSelection =>
  agyCredentialedPeerTargets({ readMesh: () => [], readPool: () => pool, selfId: 'self', ...over });
const ids = (s: AgyPeerSelection) => s.targets.map((p) => p.machineId);

describe('agyCredentialedPeerTargets', () => {
  it("uses exactly the mesh resolver's machines when it returns any, adding no registry address", () => {
    // A contract test: in production both lists come from the same active-machine read.
    const s = sel({ readMesh: () => [{ machineId: 'm', url: 'https://m.example.net' }] });
    expect(s).toEqual({ outcome: 'ok', targets: [{ machineId: 'm', url: 'https://m.example.net' }], refusals: [] });
  });

  it("carries the resolver's lower-priority rope refusals as diagnostics only", () => {
    const s = sel({ readMesh: () => [{ machineId: 'm', url: 'https://m.trycloudflare.com', ropeRefusals: [{ reason: 'cgnat-plaintext-unsupported' }] }] });
    expect(s.refusals).toEqual([{ machineId: 'm', reason: 'cgnat-plaintext-unsupported', source: 'mesh-rope' }]);
    expect(ids(s)).toEqual(['m']);
  });

  it('with no mesh machines, never targets a foreign host, and reports each refusal with the guard reason', () => {
    const s = sel();
    expect(ids(s)).not.toContain('foreign-http');
    expect(ids(s)).not.toContain('foreign-https');
    expect(s.refusals).toEqual([
      { machineId: 'foreign-http', reason: 'scheme-not-allowed', source: 'fallback' },
      { machineId: 'foreign-https', reason: 'host-not-allowlisted', source: 'fallback' },
      { machineId: 'custom', reason: 'host-not-allowlisted', source: 'fallback' },
    ]);
  });

  it('keeps the addresses the guard trusts: own network and known tunnels, never itself or an empty one', () => {
    expect(ids(sel())).toEqual(['lan', 'tunnel']);
  });

  it("honours the operator's peerUrlAllowlist", () => {
    expect(ids(sel({ extraHostSuffixes: ['my-tunnel.net'] }))).toEqual(['lan', 'tunnel', 'custom']);
  });

  it('a discovery read that throws is discovery-failed, not an empty list; a successful empty read is ok', () => {
    expect(sel({ readMesh: () => { throw new Error('mesh down'); } })).toEqual({ outcome: 'discovery-failed', targets: [], refusals: [] });
    expect(sel({ readPool: () => { throw new Error('registry unreadable'); } }).outcome).toBe('discovery-failed');
    expect(sel({ readPool: () => [] })).toEqual({ outcome: 'ok', targets: [], refusals: [] });
  });
});

describe('AgyPeerRefusalLog', () => {
  const refused = (reason = 'scheme-not-allowed'): AgyPeerSelection => ({ outcome: 'ok', targets: [], refusals: [{ machineId: 'x', reason, source: 'fallback' }] });
  const clear: AgyPeerSelection = { outcome: 'ok', targets: [], refusals: [] };
  const failed: AgyPeerSelection = { outcome: 'discovery-failed', targets: [], refusals: [] };

  it('logs a refusal once while it persists, naming the machine and reason but never the address or token', () => {
    const lines: string[] = [];
    const log = new AgyPeerRefusalLog((l) => lines.push(l));
    log.observe(refused()); log.observe(refused()); log.observe(refused());
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('machine x');
    expect(lines[0]).toContain('scheme-not-allowed');
    expect(lines[0]).not.toContain(TOKEN);
    expect(lines[0]).not.toMatch(/https?:\/\//);
  });

  it('two same-reason refusals for one machine in one selection log one line', () => {
    const lines: string[] = [];
    const log = new AgyPeerRefusalLog((l) => lines.push(l));
    log.observe({ outcome: 'ok', targets: [], refusals: [
      { machineId: 'x', reason: 'cgnat-plaintext-unsupported', source: 'mesh-rope' },
      { machineId: 'x', reason: 'cgnat-plaintext-unsupported', source: 'mesh-rope' },
    ] });
    expect(lines).toHaveLength(1);
  });

  it('the same address refused first as a spare rope, then by the fallback (machine no longer asked), logs again', () => {
    const lines: string[] = [];
    const log = new AgyPeerRefusalLog((l) => lines.push(l));
    log.observe({ outcome: 'ok', targets: [], refusals: [{ machineId: 'x', reason: 'cgnat-plaintext-unsupported', source: 'mesh-rope' }] });
    log.observe({ outcome: 'ok', targets: [], refusals: [{ machineId: 'x', reason: 'cgnat-plaintext-unsupported', source: 'fallback' }] });
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('not asked');
  });

  it('a new reason for the same machine logs again', () => {
    const lines: string[] = [];
    const log = new AgyPeerRefusalLog((l) => lines.push(l));
    log.observe(refused('scheme-not-allowed')); log.observe(refused('host-not-allowlisted'));
    expect(lines).toHaveLength(2);
  });

  it('refusal, then a failed discovery, then the same refusal: one line (a failed read is no evidence it cleared)', () => {
    const lines: string[] = [];
    const log = new AgyPeerRefusalLog((l) => lines.push(l));
    log.observe(refused()); log.observe(failed); log.observe(refused());
    expect(lines).toHaveLength(1);
  });

  it('refusal, then a successful selection without it, then the same refusal: two lines (a new incident)', () => {
    const lines: string[] = [];
    const log = new AgyPeerRefusalLog((l) => lines.push(l));
    log.observe(refused()); log.observe(clear); log.observe(refused());
    expect(lines).toHaveLength(2);
  });
});

describe('agyNoRedirectFetch', () => {
  it('adds redirect: manual and keeps everything else', async () => {
    const seen: Array<[string, unknown]> = [];
    const f = agyNoRedirectFetch(async (url: string, init?: { headers?: Record<string, string> }) => { seen.push([url, init]); return 'r'; });
    await expect(f('https://x/y', { headers: { Authorization: 'Bearer t' } })).resolves.toBe('r');
    await f('https://x/z');
    expect(seen).toEqual([
      ['https://x/y', { headers: { Authorization: 'Bearer t' }, redirect: 'manual' }],
      ['https://x/z', { redirect: 'manual' }],
    ]);
  });
});

// ── The real request path: local sockets, real fetch ──────────────────────────
type Srv = { url: string; hits: string[]; close: () => Promise<void> };
const servers: Srv[] = [];
async function serve(handler: (req: http.IncomingMessage, res: http.ServerResponse) => void): Promise<Srv> {
  const hits: string[] = [];
  const s = http.createServer((req, res) => { hits.push(`${req.method} ${req.url}`); req.resume(); handler(req, res); });
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  const srv = { url: `http://127.0.0.1:${(s.address() as AddressInfo).port}`, hits, close: () => new Promise<void>((r) => { s.closeAllConnections(); s.close(() => r()); }) };
  servers.push(srv);
  return srv;
}
afterEach(async () => { while (servers.length) await servers.pop()!.close(); });

describe('real request path', () => {
  it('baseline (main behaviour): a token-bearing fetch without redirect: manual follows a redirect to another server', async () => {
    const b = await serve((_q, r) => { r.end('{}'); });
    const a = await serve((_q, r) => { r.writeHead(302, { Location: `${b.url}/elsewhere` }); r.end(); });
    await fetch(`${a.url}/internal-gemini/day-count`, { headers: { Authorization: `Bearer ${TOKEN}` } });
    expect(b.hits).toHaveLength(1); // the failure class this change closes
  });

  it('fixed: the no-redirect fetch and the handshake POST never reach the redirect target', async () => {
    const b = await serve((_q, r) => { r.end('{}'); });
    const a = await serve((_q, r) => { r.writeHead(307, { Location: `${b.url}/elsewhere` }); r.end('{"notHeldHere":true}'); });
    const get = agyNoRedirectFetch(fetch);
    const r1 = await get(`${a.url}/internal-gemini/day-count`, { headers: { Authorization: `Bearer ${TOKEN}` } });
    expect(r1.status).toBe(307);
    const r2 = await makeAgyPeerPost(TOKEN)(`${a.url}/hold`, { x: 1 });
    expect(r2).toEqual({ ok: false, status: 307, json: {} });
    expect(b.hits).toEqual([]);
  });

  it('a redirect whose body is left open returns promptly and releases the connection', async () => {
    let closed = false;
    const a = await serve((req, r) => { r.writeHead(302, { Location: 'http://127.0.0.1:9/x' }); r.write('{"partial'); req.socket.on('close', () => { closed = true; }); });
    const t0 = Date.now();
    expect(await makeAgyPeerPost(TOKEN)(`${a.url}/hold`, {})).toEqual({ ok: false, status: 302, json: {} });
    expect(Date.now() - t0).toBeLessThan(5_000);
    for (let i = 0; i < 50 && !closed; i++) await new Promise((r) => setTimeout(r, 20));
    expect(closed).toBe(true);
  });

  it("baseline (main behaviour): main's unguarded fallback rule dispatches to a refused address", () => {
    const mainRule = pool.filter((m) => m.machineId !== 'self' && m.lastKnownUrl).map((m) => m.machineId);
    expect(mainRule).toContain('foreign-http');
  });

  it('fixed: a refused registry machine gets no connection attempt; an accepted one gets the real handshake post', async () => {
    const ok = await serve((_q, r) => { r.setHeader('Content-Type', 'application/json'); r.end('{"held":true,"liveRuns":0}'); });
    const dispatched: string[] = [];
    const recording = (async (u: string | URL | Request, i?: RequestInit) => { dispatched.push(String(u)); return fetch(u, i); }) as typeof fetch;
    const s = agyCredentialedPeerTargets({
      readMesh: () => [],
      readPool: () => [{ machineId: 'refused', lastKnownUrl: 'http://203.0.113.7:4042' }, { machineId: 'local', lastKnownUrl: ok.url }],
      selfId: 'self',
    });
    const fns = makeAgyHolderAckFns({
      selfMachineId: 'self',
      peers: () => { throw new Error('select replaces peers'); },
      select: () => agyHandshakeSelection(s),
      post: makeAgyPeerPost(TOKEN, recording),
      accountEmail: () => 'a@example.com',
    });
    const acks = await fns.ackFromHolders({ holdId: 'h1', accountId: 'a', cdHash: 'cd', mode: 'headless', expiresAtMs: Date.now() + 60_000 } as never);
    expect(dispatched.every((u) => u.startsWith(ok.url))).toBe(true);
    expect(dispatched.some((u) => u.includes('203.0.113.7'))).toBe(false);
    expect(ok.hits).toHaveLength(1);
    expect(acks).toEqual([
      { machineId: 'refused', reachable: false, detail: 'not asked: address refused by the credential guard' },
      { machineId: 'local', reachable: true, holdDurable: true, liveRuns: 0 },
    ]);
  });
});

describe('holder handshake: one selection per handshake', () => {
  it('reads discovery once and turns a failed discovery into one unreachable holder', async () => {
    let reads = 0;
    const fns = makeAgyHolderAckFns({
      selfMachineId: 'self',
      peers: () => { throw new Error('select replaces peers'); },
      select: () => { reads += 1; return agyHandshakeSelection(agyCredentialedPeerTargets({ readMesh: () => { throw new Error('down'); }, readPool: () => pool, selfId: 'self' })); },
      post: async () => { throw new Error('nothing to ask'); },
      accountEmail: () => null,
    });
    const acks = await fns.ackFromHolders({ holdId: 'h', accountId: 'a', cdHash: 'cd', mode: 'headless', expiresAtMs: Date.now() + 60_000 } as never);
    expect(reads).toBe(1);
    expect(acks).toEqual([{ machineId: '(peer discovery)', reachable: false, detail: 'not asked: peer discovery failed' }]);
  });
});

describe('holder release re-checks each saved address', () => {
  it('an address no longer selected gets no release; a still-selected one does', async () => {
    const posted: string[] = [];
    let suffixes: string[] = ['my-tunnel.net'];
    const regPool = [{ machineId: 'custom', lastKnownUrl: 'https://studio.my-tunnel.net' }, { machineId: 'lan', lastKnownUrl: 'http://192.168.1.9:4042' }];
    const fns = makeAgyHolderAckFns({
      selfMachineId: 'self',
      peers: () => { throw new Error('select replaces peers'); },
      select: () => agyHandshakeSelection(agyCredentialedPeerTargets({ readMesh: () => [], readPool: () => regPool, selfId: 'self', extraHostSuffixes: suffixes })),
      post: async (url) => { posted.push(url); return { ok: true, status: 200, json: { held: true, liveRuns: 0 } }; },
      accountEmail: () => null,
    });
    await fns.ackFromHolders({ holdId: 'h', accountId: 'a', cdHash: 'cd', mode: 'headless', expiresAtMs: Date.now() + 60_000 } as never);
    expect(posted.filter((u) => u.includes('my-tunnel.net'))).toHaveLength(1);
    suffixes = []; // the operator removes the suffix before the release
    posted.length = 0;
    await fns.releaseHolders('h');
    expect(posted.some((u) => u.includes('my-tunnel.net'))).toBe(false);
    expect(posted.some((u) => u.startsWith('http://192.168.1.9:4042'))).toBe(true);
  });
});

describe('holder handshake: status before body', () => {
  const ackWith = async (status: number, body: string) => {
    const srv = await serve((_q, r) => { r.writeHead(status, { 'Content-Type': 'application/json', ...(status >= 300 && status < 400 ? { Location: 'http://127.0.0.1:9/x' } : {}) }); r.end(body); });
    const fns = makeAgyHolderAckFns({ selfMachineId: 'self', peers: () => [{ machineId: 'p', url: srv.url }], post: makeAgyPeerPost(TOKEN), accountEmail: () => null });
    return fns.ackFromHolders({ holdId: 'h', accountId: 'a', cdHash: 'cd', mode: 'headless', expiresAtMs: Date.now() + 60_000 } as never);
  };
  it('a 3xx with an unreadable body is unreachable', async () => {
    expect(await ackWith(302, 'not json at all')).toEqual([{ machineId: 'p', reachable: false, detail: 'redirect not followed' }]);
  });
  it('a 3xx carrying notHeldHere is still unreachable', async () => {
    expect(await ackWith(307, '{"notHeldHere":true}')).toEqual([{ machineId: 'p', reachable: false, detail: 'redirect not followed' }]);
  });
  it('a 404 (an older release with no hold route) is unreachable, even carrying notHeldHere', async () => {
    expect(await ackWith(404, '{"notHeldHere":true}')).toEqual([{ machineId: 'p', reachable: false, detail: 'no hold route (older release)' }]);
  });
  it('a 2xx notHeldHere drops out (not a holder)', async () => {
    expect(await ackWith(200, '{"notHeldHere":true}')).toEqual([]);
  });
  it('a 500 carrying notHeldHere does not drop out: reachable with no durable hold', async () => {
    expect(await ackWith(500, '{"notHeldHere":true}')).toEqual([{ machineId: 'p', reachable: true, holdDurable: false, liveRuns: 1 }]);
  });
});

describe('admission outcomes', () => {
  const home = () => fs.mkdtempSync(path.join(os.tmpdir(), 'agy-peer-targets-'));
  const begin = (acks: unknown[]) => {
    const now = 70_000_000;
    return beginAgyCreditVerificationHold({
      home: home(), accountId: 'a', cdHash: 'cd', mode: 'headless', nowMs: now,
      authority: { kind: 'owner-face-id', ref: 'card-1' }, wall: { atWall: true, observedAtMs: now, source: 'reader' },
      overflowSetting: 'on', localLiveRuns: 0, ackFromHolders: async () => acks as never,
    });
  };
  it('a machine not asked (refused address or failed discovery) defers the run', async () => {
    expect(await begin([{ machineId: 'refused', reachable: false, detail: 'not asked: address refused by the credential guard' }])).toMatchObject({ ok: false, why: 'holder-unreachable', deferred: true });
    expect(await begin([{ machineId: '(peer discovery)', reachable: false, detail: 'not asked: peer discovery failed' }])).toMatchObject({ ok: false, why: 'holder-unreachable', deferred: true });
  });
  it('a 500 answer refuses the run (holder-not-quiet), as today', async () => {
    expect(await begin([{ machineId: 'p', reachable: true, holdDurable: false, liveRuns: 1 }])).toMatchObject({ ok: false, why: 'holder-not-quiet' });
  });
});

describe('antigravityWiring has no unguarded fallback left', () => {
  it('reads no raw lastKnownUrl, routes every caller through one selection, and refuses redirects', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src', 'commands', 'antigravityWiring.ts'), 'utf8');
    expect(src).not.toMatch(/lastKnownUrl/);
    const tokenFetches = src.split('\n').filter((l) => /fetch\(/.test(l) && /Bearer \$\{config\.authToken/.test(l));
    expect(tokenFetches.length).toBeGreaterThanOrEqual(1);
    for (const l of tokenFetches) expect(l).toMatch(/redirect: 'manual'/);
    expect(src).toMatch(/fetchImpl: agyNoRedirectFetch\(/);
    expect(src).toMatch(/postImpl: \(url, init\) => fetch\(url, \{[^}]*redirect: 'manual'/);
    expect(src).toMatch(/const agyPeerPost = makeAgyPeerPost\(/);
    expect(src).toMatch(/select: agyHandshakeSelect,/);
    expect(src).toMatch(/const agyHandshakeSelect = \(\) => agyHandshakeSelection\(agyPeerSelectionFor\(L, config\)\)/);
    expect((src.match(/agyCredentialedPeerTargets\(/g) ?? []).length).toBe(1);
    const readings = fs.readFileSync(path.join(ROOT, 'src', 'providers', 'adapters', 'antigravity-cli', 'peerReadings.ts'), 'utf8');
    const start = readings.indexOf('const defaultPost = ');
    expect(start).toBeGreaterThan(-1);
    const defaultPost = readings.slice(start, readings.indexOf('\n\n', start));
    expect(defaultPost).toMatch(/redirect: 'manual'/);
  });
});
