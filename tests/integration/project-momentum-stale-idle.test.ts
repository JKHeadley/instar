/**
 * A frozen assessment must not take away the only wake (docs/specs/project-momentum-registry-additions.md §5.3, §7).
 *
 * The real wake-request route over HTTP, the real plan, the real apply step (buildCaptureRuntime) and the real S10 intake
 * (buildS10Runtime: its ledger and binding modes) on one in-memory union whose rows pass the real store validator. Only
 * the last step out is a recorder: `routed` for the message router (S7), `typed` for the session input (S10). Nothing here
 * runs an assessment, so the assessing part stays frozen for the whole case.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { mountProjectMomentumStopgapRoutes } from '../../src/server/projectMomentumStopgapRoutes.js';
import { buildCaptureRuntime } from '../../src/server/projectMomentumCaptureRuntime.js';
import { buildS10Runtime } from '../../src/server/projectMomentumS10Runtime.js';
import { S10_DEFAULTS } from '../../src/core/MomentumContinuation.js';
import { projectMomentumStoreSchema, momentumRecordKey, type MomentumRecordType } from '../../src/core/ProjectMomentumRecords.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const MIN = 60_000;
const KEY = 'telegram:5';
const auth = { Authorization: 'Bearer test-token' };
const open: Array<() => void> = [];
afterEach(() => { for (const close of open.splice(0)) close(); vi.restoreAllMocks(); });

type Turn = 'idle' | 'running' | 'unknown';

/** One project, enrolled 25 minutes ago unless said otherwise, whose session has been idle for 25 minutes. The server has run for two hours. */
function world(o: { s10?: boolean; enrolledMin?: number | null } = {}) {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'pm-stale-'));
  const entries: MomentumUnionEntry[] = [];
  let logical = 0;
  const put = (type: string, writerRole: string, conversationKey: string, keyParts: string[], body: Record<string, unknown>, physical = Date.now()): { outcome: string } => {
    if (type === 'wake-intent' && state.loseIntent === body.state) return { outcome: 'dropped:disk' };
    const raw = { recordType: type, writerRole, conversationKey, recordKey: momentumRecordKey(type as MomentumRecordType, conversationKey, keyParts), op: 'put', hlc: { physical, logical: ++logical, node: 'm1' }, body };
    const v = projectMomentumStoreSchema.validate(raw, { countDroppedField: () => {}, countJailReject: () => {} });
    if (!v) return { outcome: 'dropped:schema' };
    entries.push({ origin: 'm1', data: { ...raw, ...v } });
    return { outcome: 'emitted' };
  };
  const write = (r: { type: string; conversationKey: string; keyParts: string[]; body: Record<string, unknown> }) => put(r.type, 'server', r.conversationKey, r.keyParts, r.body);
  const state = { complete: true, turn: 'idle' as Turn, paused: false, parked: false, live: true, routerOk: true, loseIntent: '', loseReply: '', gate: o.s10 === true, startedAt: Date.now() - 120 * MIN as number | null, beforeSend: async () => {} };
  const union = () => ({ complete: state.complete, entries: [...entries] });
  const routed: string[] = []; const typed: string[] = [];
  const sessions = () => (state.live ? [{ id: 'inc-1', tmuxSession: 'agent-one', telegramTopicId: 5, framework: 'claude-code', startedAt: new Date(Date.now() - 3_600_000).toISOString() }] : []);
  const cap = buildCaptureRuntime({
    stateDir: dir, enabled: () => true, holdsLease: () => true, union, write, subscribeStop: () => {},
    runningSessions: sessions, readers: {}, scrub: (t) => ({ text: t }), checkpointRef: () => null,
    linkedProgressAttempt: () => ({ key: 'owner-local', attemptKey: null }), cosClaim: null,
    isOwnerPaused: () => state.paused, isParked: () => state.parked, intervalMs: 3 * MIN,
  });
  const s10 = buildS10Runtime({
    stateDir: dir, machineId: 'm1', enabled: () => true, gateOpen: () => state.gate, holdsLease: () => false, union, write,
    runningSessions: sessions, sessionWorkState: async () => 'idle', capturePane: () => '', sendKey: () => true,
    typeInto: (_tmux, _topic, text) => { typed.push(text); return true; },
    routerSend: async (_to, _machine, _subject, body) => { await state.beforeSend(); if (!state.routerOk) return false; routed.push(body); if (state.loseReply === 'throw') throw new Error('reply lost'); return true; },
    cos: { isOwnerPaused: () => state.paused, isParked: () => state.parked }, config: () => S10_DEFAULTS,
  });
  if (o.s10) s10.ledger.setMode(KEY, 's10');
  open.push(() => { cap.stop(); s10.stop(); SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/project-momentum-stale-idle.test.ts' }); });

  /** The routes mounted anew on the same records: nothing the first mounting held in memory survives. */
  const mount = () => {
    const app = express(); app.use(express.json());
    const router = express.Router();
    mountProjectMomentumStopgapRoutes(router, {
      enabled: () => true, ready: () => true, bearerOk: (req) => req.header('authorization') === auth.Authorization,
      readUnion: union, intervalMs: 3 * MIN, turnState: async () => state.turn, isOwnerPaused: () => state.paused,
      ...(state.startedAt === null ? {} : { startedAt: () => state.startedAt! }),
      apply: cap.applyWakeRequest,
      s10: () => ({
        ...s10,
        stopgapRoute: async (key: string, req: Parameters<typeof s10.stopgapRoute>[1]) => {
          const r = await s10.stopgapRoute(key, req);
          if (state.loseReply === 'intake') throw new Error('reply lost');
          return state.loseReply === 'reply' ? { status: 503, body: { error: 'owner-no-answer' } } : r;
        },
      }),
    });
    app.use(router);
    return app;
  };
  let app = mount();
  const remount = () => { app = mount(); };

  const idleStartMs = Date.now() - 25 * MIN;
  const enrolledAt = Date.now() - (o.enrolledMin ?? 25) * MIN;
  if (o.enrolledMin !== null) expect(put('milestone-node', 'project-session', KEY, ['node', 'n1'], { conversationKey: KEY, nodeId: 'n1', parentId: null, title: 't', result: 'r', check: { type: 'pr-merged', spec: '7' }, target: '2027-01-30T00:00:00Z', forecast: 'f', status: 'active', confidence: 'medium', dependsOn: [] }, enrolledAt).outcome).toBe('emitted');
  /** The last look, `overdueMin` minutes past its next one (null: it scheduled no next look). */
  const assessed = (verdict: string, overdueMin: number | null) => {
    const next = overdueMin === null ? null : Date.now() - overdueMin * MIN;
    const at = (next ?? Date.now() - 20 * MIN) - 3 * MIN;
    expect(put('momentum-freshness', 'server', KEY, ['freshness'], { conversationKey: KEY, at, lastTurnEndAt: at, verdict, stalledNodes: verdict === 'stalled' ? ['n1'] : [], nextAssessmentAt: next }, Math.max(at, enrolledAt + 1)).outcome).toBe('emitted');
  };
  /** The last look `ago` minutes ago, with the next one planned `nextIn` minutes from now. */
  const lookedAt = (ago: number, nextIn: number) => {
    const at = Date.now() - ago * MIN;
    expect(put('momentum-freshness', 'server', KEY, ['freshness'], { conversationKey: KEY, at, lastTurnEndAt: at, verdict: 'progress', stalledNodes: [], nextAssessmentAt: Date.now() + nextIn * MIN }, at).outcome).toBe('emitted');
  };
  const heartbeat = (ago = 0, passComplete = true) => put('momentum-state', 'server', 'momentum:agent', ['heartbeat'], { kind: 'heartbeat', at: new Date(Date.now() - ago * MIN).toISOString(), passComplete }, Date.now() - ago * MIN);
  const openEpisodeRow = (key = `${KEY}@1`) => expect(write({ type: 'stop-record', conversationKey: KEY, keyParts: ['stop', key], body: { episodeKey: key, conversationKey: KEY, idleStartMs, turnEnds: 1, lastTurnEndMs: idleStartMs, stalledNodes: ['n1'], wakeIntentId: null, closedAtMs: null } }).outcome).toBe('emitted');
  const intent = (body: Record<string, unknown>) => expect(write({ type: 'wake-intent', conversationKey: KEY, keyParts: ['wake', String(body.id)], body: { episodeKey: `${KEY}@1`, conversationKey: KEY, attempt: 1, mintedAt: Date.now() - 10 * MIN, sentAt: Date.now() - 10 * MIN, checkBackAt: Date.now() - 7 * MIN, reason: null, ...body } }).outcome).toBe('emitted');
  const ask = (body: Record<string, unknown> = { staleIdle: true }) => request(app).post(`/work/projects/${KEY}/momentum/wake-request`).set(auth).send({ idleStartMs, ...body });
  const wakeIntake = (body: Record<string, unknown>) => request(app).post(`/work/projects/${KEY}/momentum/stopgap-wake`).set(auth).send(body);
  const rows = (type: string) => entries.filter((e) => e.data.recordType === type).map((e) => e.data.body as Record<string, unknown>);
  return { state, remount, assessed, lookedAt, heartbeat, openEpisodeRow, intent, ask, wakeIntake, rows, routed, typed, idleStartMs };
}

const idleKey = (idleStartMs: number) => `${KEY}@${Math.floor(idleStartMs / MIN)}`;

/** The three ways the look goes missing while the script sees an idle session. */
const FROZEN: Array<[string, (w: ReturnType<typeof world>) => void]> = [
  ['R21: frozen before the first look', (w) => { w.heartbeat(); }],
  ['R43: frozen after one look, the server otherwise alive', (w) => { w.assessed('progress', 20); w.heartbeat(); }],
  ['R24: the heartbeat is missing too', (w) => { w.assessed('progress', 20); }],
];

describe('an idle session whose assessment is overdue', () => {
  for (const [name, freeze] of FROZEN) {
    for (const withEpisode of [false, true]) {
      it(`${name}, ${withEpisode ? 'with' : 'without'} an open episode: exactly one wake, also when asked again`, async () => {
        const w = world(); freeze(w);
        if (withEpisode) w.openEpisodeRow();
        const episodeKey = withEpisode ? `${KEY}@1` : idleKey(w.idleStartMs);
        const r = await w.ask();
        expect(r.status).toBe(200);
        expect(r.body).toEqual({ action: 'wake-delivered', episodeKey, mode: 's7', delivery: 'router-accepted', recorded: true });
        expect(w.routed).toHaveLength(1);
        // The text says what to do and carries this episode's marks; it is never empty.
        expect(w.routed[0]).toContain('continue the next step');
        expect(w.routed[0]).toContain(`[momentum-episode ${episodeKey}]`);
        expect(w.rows('stop-record')).toHaveLength(1);
        // Held before the send, then sent: one attempt, two records.
        const [held, sent] = w.rows('wake-intent');
        expect(held).toMatchObject({ episodeKey, state: 'minted', reason: 'stopgap-direct', attempt: 1 });
        expect(sent).toMatchObject({ id: held.id, episodeKey, state: 'sent', reason: 'stopgap-direct', attempt: 1 });
        expect(w.rows('wake-intent')).toHaveLength(2);
        expect(w.routed[0]).toContain(`[momentum-wake ${String(w.rows('wake-intent')[0].id)}]`);
        // The answer was lost on the way and the script asks again.
        const again = await w.ask();
        expect(again.status).toBe(409);
        expect(again.body).toEqual({ error: 'already-sent' });
        expect(w.routed).toHaveLength(1);
      });
    }
  }

  it('a lost answer: asked again later while the first wake is being worked on, nothing more goes out', async () => {
    const w = world(); w.assessed('progress', 20); w.openEpisodeRow();
    // The first wake went out more than its check-back ago; the answer never reached the script.
    w.intent({ id: 'aaaaaaaa', state: 'sent', reason: 'stopgap-direct' });
    w.state.turn = 'running';
    expect((await w.ask()).body).toEqual({ error: 'turn-running' });
    expect(w.routed).toHaveLength(0);
    // Only a session that is idle again gets the next attempt.
    w.state.turn = 'idle';
    expect((await w.ask()).body).toMatchObject({ action: 'wake-delivered', episodeKey: `${KEY}@1` });
    expect(w.rows('wake-intent').at(-1)).toMatchObject({ attempt: 2, state: 'sent' });
    expect(w.routed).toHaveLength(1);
  });

  it('two requests at once: one wake', async () => {
    const w = world(); w.assessed('progress', 20);
    let release = () => {}; let arrived = () => {};
    const held = new Promise<void>((r) => { release = r; });
    const reached = new Promise<void>((r) => { arrived = r; });
    w.state.beforeSend = async () => { arrived(); await held; };
    const first = w.ask().then((r) => r);
    await reached;
    const second = await w.ask();
    release();
    expect((await first).body).toMatchObject({ action: 'wake-delivered' });
    expect(second.body).toMatchObject({ error: 'already-sent' });
    expect(w.routed).toHaveLength(1);
  });

  it('a send that fails is no wake and spends no attempt; the next request delivers', async () => {
    const w = world(); w.assessed('progress', 20);
    w.state.routerOk = false;
    const failed = await w.ask();
    expect(failed.status).toBe(503);
    expect(failed.body).toMatchObject({ error: 'send-failed' });
    expect(w.rows('wake-intent').at(-1)).toMatchObject({ state: 'declined', attempt: 1 });
    w.state.routerOk = true;
    expect((await w.ask()).body).toMatchObject({ action: 'wake-delivered', episodeKey: idleKey(w.idleStartMs) });
    expect(w.rows('wake-intent').at(-1)).toMatchObject({ state: 'sent', attempt: 1 });
    expect(w.routed).toHaveLength(1);
    expect(w.rows('stop-record')).toHaveLength(1);
  });

  it('a wake that went out but could not be recorded as sent stays protected, also when the routes are mounted anew on the same records', async () => {
    const w = world(); w.assessed('progress', 20);
    w.state.loseIntent = 'sent';
    expect((await w.ask()).body).toMatchObject({ action: 'wake-delivered', recorded: false });
    w.state.loseIntent = '';
    expect((await w.ask()).body).toEqual({ error: 'already-sent' });
    w.remount();
    expect((await w.ask()).body).toEqual({ error: 'already-sent' });
    expect(w.routed).toHaveLength(1);
  });

  it('a send whose reply is lost stays held: asked again before the check-back, nothing more goes out', async () => {
    // The router took the message and then threw; the owning machine delivered and its reply never came back.
    for (const [lose, error] of [['throw', 'send-unconfirmed'], ['reply', 'owner-no-answer'], ['intake', 'stopgap-intake-failed']] as const) {
      const w = world(); w.assessed('progress', 20);
      w.state.loseReply = lose;
      const r = await w.ask();
      expect(r.status).toBe(503);
      expect(r.body.error).toBe(error);
      expect(w.routed).toHaveLength(1);
      expect(w.rows('wake-intent').at(-1)).toMatchObject({ state: 'minted', attempt: 1 });
      w.state.loseReply = '';
      expect((await w.ask()).body).toEqual({ error: 'already-sent' });
      expect(w.routed).toHaveLength(1);
    }
  });

  it('an attempt that cannot be held in the records is not sent', async () => {
    const w = world(); w.assessed('progress', 20);
    w.state.loseIntent = 'minted';
    const r = await w.ask();
    expect(r.status).toBe(503);
    expect(r.body).toMatchObject({ error: 'not-recorded' });
    expect(w.routed).toHaveLength(0);
  });

  it('a project parked for many requests has lost no attempt when it is released', async () => {
    const w = world(); w.assessed('progress', 20); w.state.parked = true;
    for (let i = 0; i < 8; i++) expect((await w.ask()).body).toMatchObject({ error: 'parked' });
    w.state.parked = false;
    expect((await w.ask()).body).toMatchObject({ action: 'wake-delivered' });
    expect(w.rows('wake-intent').at(-1)).toMatchObject({ state: 'sent', attempt: 1 });
    expect(w.routed).toHaveLength(1);
  });
});

describe('a dead heartbeat with the next look still ahead', () => {
  for (const s10 of [false, true]) {
    for (const withEpisode of [false, true]) {
      it(`${s10 ? 'S10' : 'S7'}, ${withEpisode ? 'with' : 'without'} an open episode: nothing at 29 minutes, one wake at 31, none when asked again`, async () => {
        for (const beat of [29, 31]) {
          const w = world({ s10, enrolledMin: 90 }); w.lookedAt(31, 29); w.heartbeat(beat);
          if (withEpisode) w.openEpisodeRow();
          const r = await w.ask();
          const out = () => w.routed.length + w.typed.length;
          if (beat === 29) {
            if (withEpisode) expect(r.body).toMatchObject({ action: 'use-episode' }); else expect(r.body).toEqual({ error: 'not-stalled' });
            expect(out()).toBe(0);
            continue;
          }
          expect(r.body).toMatchObject({ action: 'wake-delivered', mode: s10 ? 's10' : 's7' });
          expect((await w.ask()).body).toMatchObject({ error: 'already-sent' });
          expect(out()).toBe(1);
        }
      });
    }
  }

  it('a project that is not enrolled is refused and nothing is sent', async () => {
    const w = world({ enrolledMin: null }); w.heartbeat(40);
    const r = await w.ask();
    expect(r.status).toBe(409);
    expect(r.body).toEqual({ error: 'not-enrolled' });
    expect(w.routed).toHaveLength(0);
  });

  it('a project that is really not enrolled is woken through the owning intake: once per request, no Momentum record, and a parked or paused one stays quiet', async () => {
    const w = world({ enrolledMin: null });
    const body = { action: 'wake', seq: w.idleStartMs, idleStartMs: w.idleStartMs, subject: 'Project progress check', body: 'made-up next step' };
    w.state.parked = true;
    expect((await w.wakeIntake(body)).body).toEqual({ error: 'parked' });
    w.state.parked = false; w.state.paused = true;
    expect((await w.wakeIntake(body)).body).toEqual({ error: 'paused' });
    w.state.paused = false;
    expect(w.routed).toHaveLength(0);
    const r = await w.wakeIntake(body);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ action: 'wake', mode: 's7' });
    expect(w.routed).toEqual(['made-up next step']);
    expect(w.rows('stop-record')).toHaveLength(0);
    expect(w.rows('wake-intent')).toHaveLength(0);
  });
});

describe('the first minutes after a start of the server', () => {
  /** The server was down for forty minutes: the look and the heartbeat are from before. */
  const afterPause = (startedMinAgo: number) => { const w = world({ enrolledMin: 300 }); w.state.startedAt = Date.now() - startedMinAgo * MIN; w.remount(); w.lookedAt(45, -40); w.heartbeat(43); return w; };

  it('asked at once: no wake, and mounting the routes again does not change the start', async () => {
    const w = afterPause(1);
    expect((await w.ask()).body).toEqual({ error: 'not-stalled' });
    w.remount();
    expect((await w.ask()).body).toEqual({ error: 'not-stalled' });
    expect(w.routed).toHaveLength(0);
    expect(w.rows('stop-record')).toHaveLength(0);
  });

  it('the first completed pass ends the pause; one that skipped projects does not', async () => {
    const w = afterPause(4);
    w.heartbeat(1, false);
    expect((await w.ask()).body).toEqual({ error: 'not-stalled' });
    w.heartbeat(0, true);
    expect((await w.ask()).body).toMatchObject({ action: 'wake-delivered' });
    expect(w.routed).toHaveLength(1);
  });

  it('a first pass that never answers: one wake after four intervals', async () => {
    const w = afterPause(13);
    expect((await w.ask()).body).toMatchObject({ action: 'wake-delivered' });
    expect((await w.ask()).body).toEqual({ error: 'already-sent' });
    expect(w.routed).toHaveLength(1);
  });

  it('without a given start the routes use the start of the process', async () => {
    const w = afterPause(1); w.state.startedAt = null; w.remount();
    const uptime = vi.spyOn(process, 'uptime').mockReturnValue(60);
    expect((await w.ask()).body).toEqual({ error: 'not-stalled' });
    uptime.mockReturnValue(3600);
    expect((await w.ask()).body).toMatchObject({ action: 'wake-delivered' });
    expect(w.routed).toHaveLength(1);
  });
});

describe('what still refuses, with nothing sent', () => {
  const CONTROLS: Array<[string, (w: ReturnType<typeof world>) => void, number, string]> = [
    ['a fresh refusal: the look is not overdue', (w) => w.assessed('progress', 1), 409, 'not-stalled'],
    ['the last look set no next one: nothing runnable', (w) => w.assessed('idle', null), 409, 'not-stalled'],
    ['a busy session', (w) => { w.assessed('progress', 20); w.state.turn = 'running'; }, 409, 'turn-running'],
    ['a session this machine cannot see', (w) => { w.assessed('progress', 20); w.state.turn = 'unknown'; }, 409, 'turn-state-unknown'],
    ['a project its owner paused', (w) => { w.assessed('progress', 20); w.state.paused = true; }, 409, 'owner-paused'],
    ['a parked project', (w) => { w.assessed('progress', 20); w.state.parked = true; }, 409, 'parked'],
    ['no live session', (w) => { w.assessed('progress', 20); w.state.live = false; }, 409, 'no-live-session'],
    ['an unreadable record set', (w) => { w.assessed('progress', 20); w.state.complete = false; }, 409, 'momentum-evidence-unknown'],
    ['Momentum’s own wake is out', (w) => { w.assessed('progress', 20); w.openEpisodeRow(); w.intent({ id: 'aaaaaaaa', state: 'sent' }); }, 409, 'already-sent'],
    ['a wake refused minutes ago', (w) => { w.assessed('progress', 20); w.openEpisodeRow(); w.intent({ id: 'aaaaaaaa', state: 'refused', refusedAt: Date.now() - 5 * MIN }); }, 409, 'wake-refused'],
    ['all attempts spent', (w) => { w.assessed('progress', 20); w.openEpisodeRow(); w.intent({ id: 'aaaaaaaa', state: 'lost', attempt: 6 }); }, 409, 'attempts-spent'],
  ];
  for (const [name, arrange, status, error] of CONTROLS) {
    it(name, async () => {
      const w = world(); arrange(w);
      const sentBefore = w.rows('wake-intent').filter((x) => x.state === 'sent').length;
      const r = await w.ask();
      expect(r.status).toBe(status);
      expect(r.body.error).toBe(error);
      expect(w.routed).toHaveLength(0);
      expect(w.typed).toHaveLength(0);
      expect(w.rows('wake-intent').filter((x) => x.state === 'sent')).toHaveLength(sentBefore);
      expect(w.rows('wake-intent').at(-1)?.state).not.toBe('minted');
    });
  }

  it('a receipt never starts a wake, not even one that also says staleIdle', async () => {
    for (const body of [{ alreadyWoken: true }, { alreadyWoken: true, staleIdle: true }]) {
      const w = world(); w.assessed('progress', 20);
      expect((await w.ask(body)).body).toEqual({ error: 'not-stalled' });
      expect(w.routed).toHaveLength(0);
      expect(w.rows('stop-record')).toHaveLength(0);
    }
  });

  it('an older script without the new field is answered as before', async () => {
    const w = world(); w.assessed('progress', 20);
    expect((await w.ask({})).body).toEqual({ error: 'not-stalled' });
    w.openEpisodeRow();
    expect((await w.ask({})).body).toEqual({ action: 'use-episode', episodeKey: `${KEY}@1` });
    expect(w.routed).toHaveLength(0);
  });
});

describe('an S10 project', () => {
  for (const withEpisode of [false, true]) {
    it(`${withEpisode ? 'with' : 'without'} an open episode: typed once under the reservation, and never again for that episode`, async () => {
      const w = world({ s10: true }); w.assessed('progress', 20);
      if (withEpisode) w.openEpisodeRow();
      const episodeKey = withEpisode ? `${KEY}@1` : idleKey(w.idleStartMs);
      const r = await w.ask();
      expect(r.body).toEqual({ action: 'wake-delivered', episodeKey, mode: 's10', delivery: 'typed', recorded: true });
      expect(w.typed).toHaveLength(1);
      expect(w.typed[0]).toContain(`[momentum-episode ${episodeKey}]`);
      expect(w.routed).toHaveLength(0);
      expect(w.rows('delivery-reservation').length).toBeGreaterThan(0);
      // The held reservation is no second delivery.
      const again = await w.ask();
      expect(again.status).toBe(409);
      expect(again.body).toEqual({ error: 'already-sent', episodeKey });
      expect(w.typed).toHaveLength(1);
    });
  }

  it('an unbacked receipt is ignored as before, and a fresh look still only names the open episode', async () => {
    const w = world({ s10: true }); w.assessed('progress', 20); w.openEpisodeRow();
    expect((await w.ask({ alreadyWoken: true, staleIdle: true })).body).toMatchObject({ action: 'ignored', reason: 'already-woken-unbacked' });
    const f = world({ s10: true }); f.assessed('progress', 1); f.openEpisodeRow();
    expect((await f.ask()).body).toEqual({ action: 'use-episode', episodeKey: `${KEY}@1`, mode: 's10' });
    expect([...w.typed, ...f.typed]).toHaveLength(0);
  });
});
