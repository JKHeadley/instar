/**
 * Project Momentum S10 routes over real HTTP (docs/specs/project-momentum-s10-continuation.md §2, §4.3, §6, §7.4), with a
 * real S10 runtime (buildS10Runtime: the real delivery ledger, intake and binding modes) on a temp state dir and fake
 * session-layer handles. Covered:
 * - POST /work/projects/:key/momentum/stopgap-wake: bearer, body, paused/parked, the S10 wake (source stopgap) and the
 *   refused key press, draining (both refused), and the S7 / unenrolled legacy behaviour (legacyStopgapExecute);
 * - GET /work/projects/momentum/enrolled: flag off with nothing draining is exactly the pre-S10 answer, a draining
 *   binding stays listed with the flag off, and S10 active lists every binding with its mode;
 * - the S10 wake-request: names the open episode and opens none; `alreadyWoken` is ignored without a delivery row;
 * - GET /work/projects/:key/momentum carries `continuation` only when S10 is active or the binding is not `s7`.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { mountProjectMomentumStopgapRoutes } from '../../src/server/projectMomentumStopgapRoutes.js';
import { mountProjectMomentumRoutes } from '../../src/server/projectMomentumRoutes.js';
import { buildS10Runtime, legacyStopgapExecute, type S10Runtime } from '../../src/server/projectMomentumS10Runtime.js';
import { S10_DEFAULTS } from '../../src/core/MomentumContinuation.js';
import { s10EpisodeKey, stopgapDeliveryId } from '../../src/core/MomentumWakeReceipt.js';
import { projectMomentumStoreSchema, momentumRecordKey, type MomentumRecordType } from '../../src/core/ProjectMomentumRecords.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';
import type { WakeRequestPlan } from '../../src/core/MomentumStopgapBridge.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const TOKEN = 'test-token';
const auth = { Authorization: `Bearer ${TOKEN}` };
const MIN = 60_000;
const KEY = 'telegram:150870'; // S10 binding (enrolled)
const KEY_D = 'telegram:150871'; // draining binding (enrolled)
const KEY_7 = 'telegram:150872'; // S7, not enrolled
const KEY_NONE = 'telegram:150873'; // no live session
const vctx = { countDroppedField: () => {}, countJailReject: () => {} };

/** The momentum union in memory, every row through the real store validator (the journal's receive path). */
function memoryUnion(origin = 'm1') {
  const entries: MomentumUnionEntry[] = [];
  let logical = 0;
  const put = (type: string, writerRole: string, conversationKey: string, keyParts: string[], body: Record<string, unknown>): { outcome: string } => {
    const raw = { recordType: type, writerRole, conversationKey, recordKey: momentumRecordKey(type as MomentumRecordType, conversationKey, keyParts), op: 'put', hlc: { physical: Date.now(), logical: ++logical, node: origin }, body };
    const v = projectMomentumStoreSchema.validate(raw, vctx);
    if (!v) return { outcome: 'dropped:schema' };
    entries.push({ origin, data: { ...raw, ...v } });
    return { outcome: 'emitted' };
  };
  return {
    entries, put,
    union: () => ({ complete: true, entries }),
    write: (r: { type: string; conversationKey: string; keyParts: string[]; body: Record<string, unknown> }) => put(r.type, 'server', r.conversationKey, r.keyParts, r.body),
  };
}

const node = (key: string) => ({ conversationKey: key, nodeId: 'n1', parentId: null, title: 'Ship S10', result: 'PR merged', check: { type: 'pr-merged', spec: '4200' }, target: '2026-12-30T00:00:00Z', forecast: 'soon', status: 'active', confidence: 'high', dependsOn: [] });

function openS10Episode(u: ReturnType<typeof memoryUnion>, key: string, turnId: string): string {
  const ep = s10EpisodeKey(key, turnId);
  const at = Date.now() - 20 * MIN;
  expect(u.write({ type: 'stop-record', conversationKey: key, keyParts: ['stop', ep], body: {
    episodeKey: ep, conversationKey: key, idleStartMs: at, turnEnds: 1, lastTurnEndMs: at, stalledNodes: ['n1'], wakeIntentId: null, closedAtMs: null,
    lastEventId: 'ev-1', excerpt: null, checkpointRef: null, triggeringTurnId: turnId, mode: 's10', stall: { turnEndAt: at, state: 'open' },
  } }).outcome).toBe('emitted');
  return ep;
}

interface Harness {
  dir: string; u: ReturnType<typeof memoryUnion>; rt: S10Runtime;
  state: { gate: boolean; enabled: boolean; paused: Set<string>; parked: Set<string>; pane: string | null };
  typed: Array<{ tmux: string; topic: number; text: string }>; keys: Array<{ tmux: string; key: string }>; routed: unknown[][];
}
const harnesses: Harness[] = [];

function harness(): Harness {
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'pm-s10-routes-'));
  const u = memoryUnion();
  const state: Harness['state'] = { gate: true, enabled: true, paused: new Set(), parked: new Set(), pane: '' };
  const typed: Harness['typed'] = []; const keys: Harness['keys'] = []; const routed: unknown[][] = [];
  const startedAt = new Date(Date.now() - 3_600_000).toISOString();
  const sessions = [
    { id: 'inc-1', tmuxSession: 'echo-pm1', telegramTopicId: 150870, framework: 'claude-code', startedAt },
    { id: 'inc-2', tmuxSession: 'echo-pm2', telegramTopicId: 150871, framework: 'claude-code', startedAt },
    { id: 'inc-3', tmuxSession: 'echo-pm3', telegramTopicId: 150872, framework: 'codex-cli', startedAt },
  ];
  const rt = buildS10Runtime({
    stateDir: dir, machineId: 'm1', enabled: () => state.enabled, gateOpen: () => state.gate, holdsLease: () => false,
    union: u.union, write: u.write, runningSessions: () => sessions, sessionWorkState: async () => 'idle',
    capturePane: () => state.pane, sendKey: (tmux, key) => { keys.push({ tmux, key }); return true; },
    typeInto: (tmux, topic, text) => { typed.push({ tmux, topic, text }); return true; },
    routerSend: async (...a) => { routed.push(a); return true; },
    cos: { isOwnerPaused: (k) => state.paused.has(k), isParked: (k) => state.parked.has(k) },
    config: () => S10_DEFAULTS,
  });
  for (const k of [KEY, KEY_D]) expect(u.put('milestone-node', 'project-session', k, ['n1'], node(k)).outcome).toBe('emitted');
  const h = { dir, u, rt, state, typed, keys, routed };
  harnesses.push(h);
  return h;
}

afterEach(() => {
  for (const h of harnesses.splice(0)) { h.rt.stop(); SafeFsExecutor.safeRmSync(h.dir, { recursive: true, force: true, operation: 'tests/integration/project-momentum-s10-routes.test.ts' }); }
});

/** The routes as routes.ts mounts them: the S10 surface when Momentum is built here, else the legacy executor. */
function app(h: Harness, o: { s10?: boolean; legacy?: boolean; routePaused?: boolean | 'throws'; applied?: WakeRequestPlan[] } = {}) {
  const a = express();
  a.use(express.json());
  const router = express.Router();
  const bearerOk = (req: express.Request) => req.header('authorization') === `Bearer ${TOKEN}`;
  const sessions = () => [{ tmuxSession: 'echo-pm3', telegramTopicId: 150872 }, { tmuxSession: 'echo-pm1', telegramTopicId: 150870 }];
  mountProjectMomentumStopgapRoutes(router, {
    enabled: () => h.state.enabled, ready: () => true, bearerOk, readUnion: h.u.union, intervalMs: 3 * MIN, turnState: async () => 'idle',
    isOwnerPaused: () => { if (o.routePaused === 'throws') throw new Error('unreadable'); return o.routePaused === true; },
    apply: (_k, plan) => { o.applied?.push(plan); return { outcome: 'emitted' }; },
    s10: () => (o.s10 === false ? null : h.rt),
    ...(o.legacy === false ? {} : {
      legacyStopgap: async (key: string, sreq: Parameters<typeof legacyStopgapExecute>[1]) => {
        const m = /^telegram:(\d+)$/.exec(key);
        const s = m ? sessions().find((x) => x.telegramTopicId === Number(m[1])) : undefined;
        if (!s) return { status: 409, body: { error: 'session-not-on-this-machine' } };
        return legacyStopgapExecute({ tmuxSession: s.tmuxSession, capturePane: () => h.state.pane, sendKey: (t, k) => { h.keys.push({ tmux: t, key: k }); return true; }, routerSend: async (...x) => { h.routed.push(x); return true; } }, sreq);
      },
    }),
  });
  mountProjectMomentumRoutes(router, { enabled: () => h.state.enabled, syncOn: () => true, readUnion: h.u.union, bearerOk, s10: () => (o.s10 === false ? null : h.rt) });
  a.use(router);
  return a;
}

const wake = (a: express.Express, key: string, body: Record<string, unknown>, withAuth = true) => {
  const q = request(a).post(`/work/projects/${key}/momentum/stopgap-wake`);
  return (withAuth ? q.set(auth) : q).send(body);
};

describe('POST /work/projects/:key/momentum/stopgap-wake (s10 §6)', () => {
  it('needs the bearer token, a well-formed key and a well-formed body', async () => {
    const h = harness(); const a = app(h);
    expect((await wake(a, KEY, { action: 'wake', seq: 1 }, false)).status).toBe(401);
    expect((await wake(a, 'bogus', { action: 'wake', seq: 1 })).status).toBe(400);
    for (const bad of [{}, { action: 'wake' }, { action: 'push', seq: 1 }, { action: 'wake', seq: -1 }, { action: 'wake', seq: 1.5 }, { action: 'enter', seq: 'x' }]) {
      const r = await wake(a, KEY, bad);
      expect(r.status).toBe(400);
      expect(r.body).toEqual({ error: 'bad-request' });
    }
    expect(h.typed).toHaveLength(0);
    expect(h.keys).toHaveLength(0);
  });

  it('refuses a paused project (also when the pause is unreadable) and a parked one, typing nothing', async () => {
    const h = harness();
    for (const routePaused of [true, 'throws'] as const) {
      const r = await wake(app(h, { routePaused }), KEY, { action: 'wake', seq: 1 });
      expect(r.status).toBe(409);
      expect(r.body).toEqual({ error: 'paused' });
    }
    h.state.paused.add(KEY);
    expect((await wake(app(h), KEY, { action: 'wake', seq: 1 })).body).toEqual({ error: 'paused' });
    h.state.paused.clear(); h.state.parked.add(KEY);
    const parked = await wake(app(h), KEY, { action: 'enter', seq: 1 });
    expect(parked.status).toBe(409);
    expect(parked.body).toEqual({ error: 'parked' });
    expect(h.typed).toHaveLength(0);
    expect(h.keys).toHaveLength(0);
    expect(h.routed).toHaveLength(0);
  });

  it('S10 binding: the wake is reserved with source stopgap and typed once; a key press is refused', async () => {
    const h = harness(); const a = app(h);
    expect(h.rt.ledger.setMode(KEY, 's10')).toBe('s10');
    const ep = openS10Episode(h.u, KEY, 'p1');
    const r = await wake(a, KEY, { action: 'wake', seq: 3, body: 'Do your next step now.' });
    expect(r.status).toBe(200);
    const id = stopgapDeliveryId(ep, 3);
    expect(r.body).toEqual({ action: 'wake', mode: 's10', deliveryId: id });
    const cur = h.rt.ledger.snapshot(KEY).current!;
    expect(cur).toMatchObject({ deliveryId: id, source: 'stopgap', episodeKey: ep, state: 'delivered' });
    expect(cur.deliveringAt).not.toBeNull();
    expect(h.typed).toHaveLength(1);
    expect(h.typed[0].tmux).toBe('echo-pm1');
    expect(h.typed[0].text).toContain(`[momentum-wake ${id}]`);
    expect(h.typed[0].text).toContain(`[momentum-episode ${ep}]`);
    // The replicated read model is written (gated, the gate is open).
    expect(h.u.entries.some((e) => e.data.recordType === 'delivery-reservation' && (e.data.body as { deliveryId?: string }).deliveryId === id)).toBe(true);
    // A key press is the sentinel's and the repair path's job, never the stopgap's.
    for (const action of ['enter', 'tab']) {
      const k = await wake(a, KEY, { action, seq: 4 });
      expect(k.status).toBe(409);
      expect(k.body).toEqual({ error: 'key-press-refused', mode: 's10' });
    }
    expect(h.keys).toHaveLength(0);
    // The same seq again is the same delivery (typed once); another seq is refused while one is held.
    expect((await wake(a, KEY, { action: 'wake', seq: 3 })).status).toBe(200);
    const other = await wake(a, KEY, { action: 'wake', seq: 5 });
    expect(other.status).toBe(409);
    expect(other.body).toEqual({ error: 'momentum-outstanding', mode: 's10' });
    expect(h.typed).toHaveLength(1);
    expect(h.routed).toHaveLength(0);
  });

  it('S10 binding with no open episode is not-stalled, and nothing is typed', async () => {
    const h = harness();
    h.rt.ledger.setMode(KEY, 's10');
    const r = await wake(app(h), KEY, { action: 'wake', seq: 1 });
    expect(r.status).toBe(409);
    expect(r.body).toEqual({ error: 'not-stalled', mode: 's10' });
    expect(h.typed).toHaveLength(0);
  });

  it('draining binding: the wake and the key press are both refused draining', async () => {
    const h = harness(); const a = app(h);
    h.rt.ledger.setMode(KEY_D, 's10');
    expect(h.rt.ledger.reserve({ bindingKey: KEY_D, deliveryId: 'abcdef0123456789', source: 'momentum' }).outcome).toBe('reserved');
    expect(h.rt.ledger.setMode(KEY_D, 's7')).toBe('draining');
    for (const action of ['wake', 'enter', 'tab']) {
      const r = await wake(a, KEY_D, { action, seq: 1 });
      expect(r.status).toBe(409);
      expect(r.body).toEqual({ error: 'draining', mode: 'draining' });
    }
    expect(h.typed).toHaveLength(0);
    expect(h.keys).toHaveLength(0);
    expect(h.routed).toHaveLength(0);
  });

  it('S7 / unenrolled: the legacy behaviour (wake through the agent message, Enter only when the composer holds text)', async () => {
    const h = harness(); const a = app(h);
    const w = await wake(a, KEY_7, { action: 'wake', seq: 1, subject: 'Project Alignment check', body: 'idle with open work' });
    expect(w.status).toBe(200);
    expect(w.body).toEqual({ action: 'wake', mode: 's7' });
    expect(h.routed).toEqual([['echo-pm3', 'local', 'Project Alignment check', 'idle with open work']]);
    expect(h.typed).toHaveLength(0); // no reservation, no intake typing
    expect(h.rt.ledger.snapshot(KEY_7).current).toBeNull();
    // An empty composer: no key.
    h.state.pane = 'some output\n\n› \n  gpt-5 · 40% left · ~/proj\n';
    const empty = await wake(a, KEY_7, { action: 'enter', seq: 2 });
    expect(empty.body).toEqual({ action: 'enter', pressed: false, mode: 's7' });
    expect(h.keys).toHaveLength(0);
    // The composer holds a stuck wake: Enter.
    h.state.pane = 'some output\n\n› [telegram:150872] idle with open work\n  gpt-5 · 40% left · ~/proj\n';
    const held = await wake(a, KEY_7, { action: 'enter', seq: 3 });
    expect(held.body).toEqual({ action: 'enter', pressed: true, key: 'Enter', mode: 's7' });
    expect(h.keys).toEqual([{ tmux: 'echo-pm3', key: 'Enter' }]);
    // An unreadable pane takes no action.
    h.state.pane = null;
    expect((await wake(a, KEY_7, { action: 'enter', seq: 4 })).body).toEqual({ error: 'pane-unreadable' });
    expect(h.keys).toHaveLength(1);
  });

  it('S10 inactive (the gate closed): an s7 binding answers the legacy way through the same route', async () => {
    const h = harness(); h.state.gate = false;
    const r = await wake(app(h), KEY, { action: 'wake', seq: 1, body: 'x' });
    expect(r.body).toEqual({ action: 'wake', mode: 's7' });
    expect(h.typed).toHaveLength(0);
    expect(h.routed).toHaveLength(1);
  });

  it('a session with no live session here is refused; Momentum not built here takes the legacy executor, or 503 without one', async () => {
    const h = harness();
    expect((await wake(app(h), KEY_NONE, { action: 'wake', seq: 1 })).body).toEqual({ error: 'no-live-session' });
    const legacy = await wake(app(h, { s10: false }), KEY_7, { action: 'wake', seq: 1, body: 'b' });
    expect(legacy.body).toEqual({ action: 'wake', mode: 's7' });
    const none = await wake(app(h, { s10: false, legacy: false }), KEY_7, { action: 'wake', seq: 1 });
    expect(none.status).toBe(503);
    expect(none.body).toEqual({ error: 'stopgap-intake-unavailable' });
  });
});

describe('GET /work/projects/momentum/enrolled (s10 §4.3)', () => {
  it('flag off with nothing draining is exactly the pre-S10 answer', async () => {
    const h = harness(); h.state.enabled = false;
    h.rt.ledger.mode(KEY); // a binding the ledger knows, in s7
    const r = await request(app(h)).get('/work/projects/momentum/enrolled').set(auth);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ enabled: false, keys: [] });
  });

  it('a draining binding stays listed with mode draining, with the flag off', async () => {
    const h = harness();
    h.rt.ledger.setMode(KEY_D, 's10');
    h.rt.ledger.reserve({ bindingKey: KEY_D, deliveryId: 'abcdef0123456789', source: 'momentum' });
    expect(h.rt.ledger.setMode(KEY_D, 's7')).toBe('draining');
    h.state.enabled = false;
    const r = await request(app(h)).get('/work/projects/momentum/enrolled').set(auth);
    expect(r.body.keys).toEqual([KEY_D]);
    expect(r.body.bindings).toEqual([{ key: KEY_D, mode: 'draining' }]);
  });

  it('S10 active: every enrolled binding is listed with its mode; the gate closed with nothing draining is the plain list', async () => {
    const h = harness();
    h.rt.ledger.setMode(KEY, 's10');
    const on = await request(app(h)).get('/work/projects/momentum/enrolled').set(auth);
    expect(on.body).toEqual({ enabled: true, keys: [KEY, KEY_D], bindings: [{ key: KEY, mode: 's10' }, { key: KEY_D, mode: 's7' }] });
    h.state.gate = false;
    const closed = await request(app(h)).get('/work/projects/momentum/enrolled').set(auth);
    expect(closed.body).toEqual({ enabled: true, keys: [KEY, KEY_D] });
    expect((await request(app(h)).get('/work/projects/momentum/enrolled')).status).toBe(401);
  });
});

describe('POST /work/projects/:key/momentum/wake-request for an S10 binding (s10 §2, §6, R77b)', () => {
  it('names the server\'s own open episode and opens none', async () => {
    const h = harness(); const applied: WakeRequestPlan[] = [];
    h.rt.ledger.setMode(KEY, 's10');
    const ep = openS10Episode(h.u, KEY, 'p1');
    const before = h.u.entries.length;
    const r = await request(app(h, { applied })).post(`/work/projects/${KEY}/momentum/wake-request`).set(auth).send({ idleStartMs: Date.now() - 25 * MIN });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ action: 'use-episode', episodeKey: ep, mode: 's10' });
    expect(applied).toHaveLength(0);
    expect(h.u.entries.length).toBe(before);
  });

  it('`alreadyWoken` is ignored without a delivery row for the episode, and honoured once the ledger holds one', async () => {
    const h = harness(); const applied: WakeRequestPlan[] = [];
    h.rt.ledger.setMode(KEY, 's10');
    const ep = openS10Episode(h.u, KEY, 'p1');
    const a = app(h, { applied });
    const unbacked = await request(a).post(`/work/projects/${KEY}/momentum/wake-request`).set(auth).send({ idleStartMs: Date.now() - 25 * MIN, alreadyWoken: true });
    expect(unbacked.body).toEqual({ action: 'ignored', reason: 'already-woken-unbacked', episodeKey: ep });
    expect(applied).toHaveLength(0);
    expect((await wake(a, KEY, { action: 'wake', seq: 1 })).status).toBe(200);
    const backed = await request(a).post(`/work/projects/${KEY}/momentum/wake-request`).set(auth).send({ idleStartMs: Date.now() - 25 * MIN, alreadyWoken: true });
    expect(backed.body).toEqual({ action: 'use-episode', episodeKey: ep, mode: 's10' });
    expect(applied).toHaveLength(0);
  });

  it('an s7 binding keeps the pre-S10 wake-request plan', async () => {
    const h = harness();
    const r = await request(app(h)).post(`/work/projects/${KEY}/momentum/wake-request`).set(auth).send({ idleStartMs: Date.now() - 25 * MIN });
    expect(r.body.action).not.toBe('use-episode');
    expect(r.body.mode).toBeUndefined();
  });
});

describe('GET /work/projects/:key/momentum `continuation` (s10 §2, §4.3, §7.4)', () => {
  it('absent with the gate closed and the binding in s7 (S12b exactly); present when S10 is active', async () => {
    const h = harness(); h.state.gate = false;
    const closed = await request(app(h)).get(`/work/projects/${KEY}/momentum`).set(auth);
    expect(closed.status).toBe(200);
    expect(closed.body).not.toHaveProperty('continuation');
    h.state.gate = true;
    const open = await request(app(h)).get(`/work/projects/${KEY}/momentum`).set(auth);
    expect(open.body.continuation).toMatchObject({ mode: 's7', held: null });
    expect(open.body.continuation.stalls).toMatchObject({ answered: [], open: [], outcomeUnknown: 0 });
  });

  it('present for a draining binding with the gate closed, with its held delivery', async () => {
    const h = harness();
    h.rt.ledger.setMode(KEY_D, 's10');
    h.rt.ledger.reserve({ bindingKey: KEY_D, deliveryId: 'abcdef0123456789', source: 'momentum' });
    h.rt.ledger.setMode(KEY_D, 's7');
    h.state.gate = false;
    const r = await request(app(h)).get(`/work/projects/${KEY_D}/momentum`).set(auth);
    expect(r.body.continuation).toMatchObject({ mode: 'draining', held: { source: 'momentum', state: 'reserved', heldUnresolved: null } });
  });

  it('absent when Momentum S10 is not built on this server', async () => {
    const h = harness();
    expect((await request(app(h, { s10: false })).get(`/work/projects/${KEY}/momentum`).set(auth)).body).not.toHaveProperty('continuation');
  });

  it('an S10 episode open in the union shows as an open stall', async () => {
    const h = harness();
    h.rt.ledger.setMode(KEY, 's10');
    const ep = openS10Episode(h.u, KEY, 'p1');
    const r = await request(app(h)).get(`/work/projects/${KEY}/momentum`).set(auth);
    expect(r.body.continuation.mode).toBe('s10');
    expect(r.body.continuation.stalls.open).toEqual([expect.objectContaining({ episodeKey: ep, holdReason: 'none' })]);
  });
});
