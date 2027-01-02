/**
 * Project Momentum S10 capture, end to end below the HTTP layer (docs/specs/project-momentum-s10-continuation.md §2, §3,
 * §4.1, §4.2, §5, §7.2; the "Integration" paragraph of Replay and test cases).
 *
 * The real capture runtime (buildCaptureRuntime: the durable turn-end queue, the Claude `subscribeStop` path and the
 * Codex rollout poll) and the real S10 runtime (buildS10Runtime: the delivery ledger, the intake, the receipt matcher)
 * run on a temp state dir against a fixture Claude transcript and a fixture Codex rollout. Every Momentum record goes
 * through the real store validator into an in-memory union (the journal's receive path). The Chief of Staff attempt
 * path is the real ChiefOfStaffActionProtocol on an in-memory journal, its executor injecting through the S10 intake.
 *
 * Covered: the queue line carries the scan; the `wake-receipt` precedes the turn's `momentum-freshness`; the reservation
 * is consumed; a second Chief of Staff attempt is refused `momentum-outstanding`; the fold applies the chain from the
 * chain link the receipt wrote; the downgrade skip (an S12b-era validator refuses the S10 types, and with the gate
 * closed no S10 shape is written); the inbound delivery store disabled (no rollout lookup: the Codex binding stays s7).
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SessionInjectionLock, S10_LIMITS } from '../../src/core/MomentumDeliveryReservation.js';
import { buildS10Runtime, type S10Runtime, type S10RuntimeDeps } from '../../src/server/projectMomentumS10Runtime.js';
import { buildCaptureRuntime, captureSourceReadings } from '../../src/server/projectMomentumCaptureRuntime.js';
import { clampS10Config } from '../../src/core/MomentumContinuation.js';
import { replicatedMode } from '../../src/core/MomentumS10.js';
import { s10EpisodeKey } from '../../src/core/MomentumWakeReceipt.js';
import { openEpisode } from '../../src/core/MomentumCaptureService.js';
import { projectMomentumStoreSchema, momentumRecordKey, isS10RecordType, S10_RECORD_TYPES, type MomentumRecordType } from '../../src/core/ProjectMomentumRecords.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';
import type { SourceReading } from '../../src/core/MomentumWaitCheck.js';
import { ChiefOfStaffActionProtocol, type CosProtocolDeps } from '../../src/core/ChiefOfStaffActionProtocol.js';
import { chiefOfStaffRecordStoreSchema, buildBindingPut, buildChainLinkEvent, chainLinkRecordKey, foldBindingState, foldProjectCheckState, type UnionEntry } from '../../src/core/ChiefOfStaffStore.js';
import { checkStateConfigFor, CHIEF_OF_STAFF_LOOP_DEFAULTS } from '../../src/core/ChiefOfStaffLoop.js';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import { featureEvidence } from '../../src/monitoring/FeatureEvidenceLog.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const KEY_C = 'telegram:5001'; // Claude session
const KEY_X = 'telegram:5002'; // Codex session
const SID = '0b5e6c1d-7a2f-4c3e-9d10-aa11bb22cc33';
const W = 'a1b2c3d4e5f60718293a4b5c6d7e8f90'; // a Momentum wake id
const vctx = { countDroppedField: () => {}, countJailReject: () => {} };
const iso = (t: number) => new Date(t).toISOString();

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
  return { entries, put, union: () => ({ complete: true, entries }), write: (r: { type: string; conversationKey: string; keyParts: string[]; body: Record<string, unknown> }) => put(r.type, 'server', r.conversationKey, r.keyParts, r.body) };
}

/** The Chief of Staff journal in memory, every row through the real CoS store validator. */
class CosJournal {
  entries: UnionEntry[] = [];
  clock = 1000;
  seq = 0;
  emit = (recordKey: string, build: (hlc: HlcTimestamp, origin: string) => Record<string, unknown> | null): { outcome: string; seq?: number } => {
    const hlc: HlcTimestamp = { physical: Date.now() + ++this.clock, logical: 0, node: 'm1' };
    const data = build(hlc, 'm1');
    if (!data) return { outcome: 'dropped' };
    const v = chiefOfStaffRecordStoreSchema.validate(data, vctx);
    if (!v) return { outcome: 'dropped:schema' };
    this.entries.push({ data: { ...v, recordKey, hlc, op: 'put', origin: 'm1' }, origin: 'm1' });
    return { outcome: 'emitted', seq: ++this.seq };
  };
}
const BINDING_HLC: HlcTimestamp = { physical: 1, logical: 0, node: 'm1' };

const node = (key: string, run: string) => ({ conversationKey: key, nodeId: 'n1', parentId: null, title: 'Ship', result: 'CI green', check: { type: 'ci-green', spec: run }, target: '2026-12-30T00:00:00Z', forecast: 'soon', status: 'active', confidence: 'high', dependsOn: [] });
const claudeUser = (promptId: string, text: string, at: number) => JSON.stringify({ type: 'user', sessionId: SID, promptId, timestamp: iso(at), message: { role: 'user', content: text } }) + '\n';
const claudeAssistant = (at: number) => JSON.stringify({ type: 'assistant', sessionId: SID, timestamp: iso(at), message: { role: 'assistant', content: [{ type: 'text', text: 'ok' }] } }) + '\n';
const codexEv = (type: string, payload: Record<string, unknown>, at: number) => JSON.stringify({ type, timestamp: iso(at), payload }) + '\n';
const codexTurn = (turnId: string, text: string, openAt: number, endAt: number) =>
  codexEv('event_msg', { type: 'task_started', turn_id: turnId }, openAt)
  + codexEv('response_item', { type: 'message', role: 'user', content: [{ type: 'input_text', text }] }, openAt)
  + codexEv('event_msg', { type: 'task_complete', turn_id: turnId, last_agent_message: 'done' }, endAt);

interface World {
  session: { id: string; tmuxSession: string };
  dir: string; u: ReturnType<typeof memoryUnion>; s10: S10Runtime; cap: ReturnType<typeof buildCaptureRuntime>;
  stop: (payload: Record<string, unknown>) => void; transcript: string; rollout: string;
  typed: Array<{ tmux: string; text: string }>; frames: string[]; cos: CosJournal;
  fp: Record<string, string>; evAt: Record<string, number>;
  claim: (text: string, typed?: { momentumWakeId?: string; momentumEpisodeKey?: string }) => Promise<{ outcome: string; reason?: string }>;
}
const worlds: World[] = [];

function world(o: { gate?: boolean; rolloutLookup?: boolean; guard?: Partial<S10RuntimeDeps> } = {}): World {
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? os.tmpdir(), 'pm-s10-capture-'));
  const stateDir = path.join(dir, '.instar');
  const configHome = path.join(dir, 'claude-home');
  const cwd = path.join(dir, 'proj');
  fs.mkdirSync(cwd, { recursive: true });
  // `<configHome>/projects/<cwd encoded: every non-alphanumeric character → '-'>/<claudeSessionId>.jsonl`
  const projDir = path.join(configHome, 'projects', path.resolve(cwd).replace(/[^a-zA-Z0-9]/g, '-'));
  fs.mkdirSync(projDir, { recursive: true });
  const transcript = path.join(projDir, `${SID}.jsonl`);
  fs.writeFileSync(transcript, '');
  const rolloutDir = path.join(dir, 'codex', 'sessions');
  fs.mkdirSync(rolloutDir, { recursive: true });
  const rollout = path.join(rolloutDir, 'rollout-1.jsonl');
  fs.writeFileSync(rollout, codexEv('session_meta', { id: 'x' }, Date.now() - 60_000));

  const u = memoryUnion();
  for (const [k, run] of [[KEY_C, '9001'], [KEY_X, '9002']] as const) expect(u.put('milestone-node', 'project-session', k, ['n1'], node(k, run)).outcome).toBe('emitted');
  const fp: Record<string, string> = { '9001': 'C1', '9002': 'X1' };
  const evAt: Record<string, number> = {};
  const readers: Partial<Record<string, (ref: string) => Promise<SourceReading>>> = {
    'ci-run': async (ref) => ({ ok: true, fingerprint: fp[ref] ?? 'none', state: 'completed', ...(typeof evAt[ref] === 'number' ? { eventAt: evAt[ref] } : {}) }),
  };
  const startedAt = iso(Date.now() - 3_600_000);
  const sessions = [
    { id: 'inc-c', tmuxSession: 'echo-c', telegramTopicId: 5001, framework: 'claude-code', startedAt },
    { id: 'inc-x', tmuxSession: 'echo-x', telegramTopicId: 5002, framework: 'codex-cli', startedAt },
  ];
  const typed: World['typed'] = []; const frames: string[] = [];
  const cos = new CosJournal();
  for (const conversationKey of [KEY_C, KEY_X]) {
    const build = buildBindingPut({
      conversationKey, goal: 'Ship', checkCadenceHours: 24,
      doneDefinition: [{ id: 'ci', kind: 'deterministic', text: 'CI green' }],
      linked: {}, confirmedBy: 'owner', confirmedAt: iso(Date.now()),
    });
    cos.entries.push({ origin: 'm1', data: build(BINDING_HLC, 'm1')! });
  }
  const gate = o.gate ?? true;
  let qp: ((k: string) => boolean) | null = null;
  const s10 = buildS10Runtime({
    stateDir, machineId: 'm1', enabled: () => true, gateOpen: () => gate, holdsLease: () => false, union: u.union, write: u.write,
    runningSessions: () => sessions, sessionWorkState: async () => 'idle',
    claudeRecord: (tmux) => (tmux === 'echo-c' ? { claudeSessionId: SID, configHome, cwd } : null),
    captureCodexFrame: (tmux) => { frames.push(tmux); return null; },
    capturePane: () => null,
    typeInto: (tmux, _t, text) => { typed.push({ tmux, text }); return true; },
    readSources: (ids) => captureSourceReadings(readers, ids),
    linkedSourceIds: (k) => (k === KEY_X ? ['ci-run:9002'] : ['ci-run:9001']),
    cos: {
      recordChainLink: (k, link) => cos.emit(chainLinkRecordKey(k, link.attemptKey), buildChainLinkEvent(k, BINDING_HLC, link, iso(Date.now()))),
      isOwnerPaused: () => false, isParked: () => false,
    },
    config: () => clampS10Config({ chainSkewSeconds: 5 }),
    queuePending: (k) => (qp ? qp(k) : true),
    ...o.guard,
  });
  let stopCb: ((p: Record<string, unknown>) => void) | null = null;
  const cap = buildCaptureRuntime({
    stateDir, enabled: () => true, holdsLease: () => false, union: u.union, write: u.write,
    subscribeStop: (cb) => { stopCb = cb; }, runningSessions: () => sessions, sessionWorkState: async () => 'idle',
    readers, scrub: (t) => ({ text: t }), checkpointRef: () => null, cosClaim: null, isOwnerPaused: () => false, isParked: () => false,
    intervalMs: 180_000, machineId: 'm1', recordLinkedProgress: () => ({ outcome: 'disabled' }),
    latestRolloutPath: (conv) => (o.rolloutLookup !== false && conv === '5002' ? rollout : null),
    s10: {
      captureDeps: s10.captureDeps, claudeStop: s10.claudeStop, noteRollout: s10.noteRollout,
      wake: { gateOpen: s10.active, mode: (entries, k) => (s10.ledger.mode(k) !== 's7' ? s10.ledger.mode(k) : replicatedMode(entries, k)) },
      bindQueue: (f) => { qp = f; }, bindTickOne: () => {},
    },
  });
  // The Chief of Staff attempt path, as server.ts wires it: the held-delivery pre-check reads the S10 runtime, and the
  // executor's inject reserves through the S10 intake.
  const deps: CosProtocolDeps = {
    enabled: () => true, now: () => Date.now(), machineId: 'm1',
    journal: { emit: cos.emit, awaitDurable: async () => {}, flush: () => {}, loadUnion: () => cos.entries.slice(), loadUnionComplete: () => cos.entries.slice(), loadMomentumEvidence: () => cos.entries.slice() },
    lease: { currentHolder: () => 'm1', freshRenewalWithin: () => true, ttlMs: 30_000, currentEpoch: () => 7, holdsLease: () => true },
    ownerOf: () => 'm1', sign: (c) => `sig(${c})`, verify: (c, s) => s === `sig(${c})`,
    runRegistry: { stateFor: () => 'none', findByIdempotencyKey: () => null },
    reconcilerCondition: () => 'healthy', resumeQueueHolds: () => false, moveInProgress: () => false, operatorStoppedSince: () => false,
    operatorLeaseLive: () => true, actionGate: () => ({ nextActionAllowedAt: null, newestCheckAgeMs: 1000 }), laggingFoldMs: 30 * 60_000,
    withConversationLock: async (_k, fn) => fn(),
    executors: {
      startRun: async () => { throw new Error('not used'); },
      inject: async ({ conversationKey, idempotencyKey, text, momentumWakeId, momentumEpisodeKey }) => {
        const r = await s10.cosInject({ conversationKey, idempotencyKey, text, tmux: 'echo-x', ...(momentumWakeId ? { momentumWakeId } : {}), ...(momentumEpisodeKey ? { momentumEpisodeKey } : {}) });
        if (!r) throw new Error('not-an-s10-binding');
        return r;
      },
      liveSession: () => true,
    },
    momentumHeld: (k) => s10.heldForCos(k),
    route: async () => { throw new Error('single machine'); },
    maxRunHours: 4,
  };
  const protocol = new ChiefOfStaffActionProtocol(deps);
  const w: World = {
    session: sessions[0]!, dir, u, s10, cap, transcript, rollout, typed, frames, cos, fp, evAt,
    stop: (p) => { expect(stopCb).not.toBeNull(); stopCb!(p); },
    claim: (text, typed = {}) => protocol.claim({ conversationKey: KEY_X, action: 'restart-inject', payload: { text, ...typed } }) as Promise<{ outcome: string; reason?: string }>,
  };
  worlds.push(w);
  return w;
}

afterEach(() => {
  vi.restoreAllMocks();
  for (const w of worlds.splice(0)) { w.cap.stop(); w.s10.stop(); SafeFsExecutor.safeRmSync(w.dir, { recursive: true, force: true, operation: 'tests/integration/project-momentum-s10-capture.test.ts' }); }
});

const stopPayload = (w: World) => ({ instar_session: 'echo-c', instar_session_id: 'inc-c', session_id: SID, transcript_path: w.transcript, last_assistant_message: 'done' });
const queueLines = (w: World) => fs.readFileSync(path.join(w.dir, '.instar', 'project-momentum', 'turn-ends', 'turn-ends.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown>);
const ofType = (w: World, type: string, key: string) => w.u.entries.map((e, i) => ({ i, d: e.data })).filter((x) => x.d.recordType === type && x.d.conversationKey === key);
const bodyOf = (d: Record<string, unknown>) => d.body as Record<string, unknown>;

describe('a held delivery without transcript capture', () => {
  async function fixture(exact = false, queueOff = false) {
    const state = { work: 'idle' as 'working' | 'idle' | 'indeterminate' | 'unreadable', onCheck: () => {} };
    const restart = vi.fn(async () => ({ ok: true }));
    const enqueue = vi.fn(() => true);
    const press = vi.fn(() => true);
    let pane = '❯ ';
    const w = world({ guard: {
      sessionWorkState: async () => {
        state.onCheck();
        if (state.work === 'unreadable') throw new Error('work state unavailable');
        return state.work;
      },
      capturePane: () => pane, capturePaneAnsi: () => pane, sendKey: press,
      requeue: () => queueOff ? null : enqueue, respawn: restart,
    } });
    const { session, s10: rt } = w;
    const l = rt.ledger;
    l.setMode(KEY_C, 's10');
    await rt.cosInject({ conversationKey: KEY_C, tmux: session.tmuxSession, idempotencyKey: W, text: 'Inspect a fixture' });
    expect(l.held(KEY_C)?.state).toBe('delivered');
    if (exact) pane += w.typed[0]!.text;
    rt.sendLog.observe({ target: session.tmuxSession, text: 'A sample note', at: Date.now(),
      tag: { source: 'unreserved', kind: 'inbound', messageId: 'note' } });
    for (let i = 1; i < S10_LIMITS.captureUnavailableSpacings; i++) await rt.guardPass();
    expect(l.held(KEY_C)?.reads.at(-1)).toMatchObject({ obs: exact ? 'present' : 'cleared', exact });
    const restore = () => {
      const p = stopPayload(w);
      rt.claudeStop(KEY_C, p.instar_session, p, Date.now())!.commit();
    };
    const untouched = () => {
      expect(ofType(w, 'cos-request', KEY_C)).toHaveLength(0);
      expect(l.held(KEY_C)?.heldUnresolved).toBeNull();
      expect(l.held(KEY_C)?.repair).toBeUndefined();
      expect(l.pendingRequeue(KEY_C)).toBeNull();
      expect(press).not.toHaveBeenCalled();
      expect(enqueue).not.toHaveBeenCalled();
      expect(restart).not.toHaveBeenCalled();
    };
    return { state, session, rt, l, restore, untouched, press, restart, enqueue };
  }

  for (const work of ['working', 'indeterminate', 'unreadable'] as const) {
    it(`waits through repeated ${work} readings and recovers once idle`, async () => {
      const f = await fixture();
      f.state.work = work;
      for (let i = 0; i < 3; i++) { await f.rt.guardPass(); f.untouched(); }
      f.state.work = 'idle';
      await f.rt.guardPass();
      expect(f.restart).toHaveBeenCalledTimes(1);
      expect(f.enqueue).toHaveBeenCalledTimes(1);
      expect(f.l.snapshot(KEY_C).current?.repair?.respawnAttempts).toBe(1);
      expect(f.l.outcomeOf(W)).toBe('outcome-unknown');
    });
  }

  it('resets the missing capture count when the transcript returns during work', async () => {
    const f = await fixture();
    f.state.work = 'working';
    await f.rt.guardPass();
    expect(f.l.held(KEY_C)?.captureUnavailable).toBe(S10_LIMITS.captureUnavailableSpacings);
    f.restore();
    await f.rt.guardPass();
    expect(f.l.held(KEY_C)?.captureUnavailable).toBe(0);
    f.untouched();
  });

  for (const [action, change] of [
    ['queue-off report', 'work resumes'], ['queue-off report', 'capture returns'],
    ['clear', 'work resumes'], ['restart', 'work resumes'],
    ['clear', 'capture returns'], ['restart', 'capture returns'],
    ['restart', 'the session changes'], ['restart', 'the delivery changes'],
  ] as const) {
    it(`skips the request and ${action} when ${change} during the locked read`, async () => {
      const f = await fixture(action === 'clear', action === 'queue-off report');
      const lock = vi.spyOn(SessionInjectionLock.prototype, 'run');
      let locked = false;
      let reads = 0;
      f.state.onCheck = () => {
        if (++reads !== 2) return;
        const active = lock.mock.contexts[0] as SessionInjectionLock | undefined;
        locked = active?.held(f.session.tmuxSession) === true;
        if (change === 'work resumes') f.state.work = 'working';
        if (change === 'capture returns') f.restore();
        if (change === 'the session changes') f.session.id = 'replacement';
        if (change === 'the delivery changes') {
          f.l.consume(KEY_C, [W]);
          f.l.reserve({ bindingKey: KEY_C, deliveryId: 'other', source: 'cos' });
        }
      };
      await f.rt.guardPass();
      f.untouched();
      expect(locked).toBe(true);
      if (change === 'the delivery changes') expect(f.l.held(KEY_C)?.deliveryId).toBe('other');
      if (change === 'work resumes' && action === 'queue-off report') {
        f.state.work = 'idle';
        await f.rt.guardPass();
        expect(f.l.held(KEY_C)?.heldUnresolved?.subCause).toBe('queue-off');
        expect(f.restart).not.toHaveBeenCalled();
      }
      if (change === 'work resumes' && action === 'clear') {
        f.state.work = 'idle';
        await f.rt.guardPass();
        expect(f.press).toHaveBeenCalled();
        expect(f.restart).not.toHaveBeenCalled();
      }
      if (change === 'capture returns') {
        await f.rt.guardPass();
        expect(f.l.held(KEY_C)?.captureUnavailable).toBe(0);
        f.untouched();
      }
    });
  }
});

describe('S10 capture: receipts, reservations and the chain (Claude Stop path and Codex poll)', () => {
  it('two unidentified stops around a real turn open separate episodes', async () => {
    const w = world();
    const t = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(t);
    try {
      for (const step of [0, 1, 2]) {
        clock.mockReturnValue(t + step * 1000);
        if (step === 1) fs.appendFileSync(w.transcript, claudeUser('middle', 'fixture', t + 500));
        w.stop(stopPayload(w));
        expect(await w.cap.capture.drain()).toBe(1);
      }
      const events = queueLines(w);
      expect(events.map(e => e.turnId)).toEqual(['unknown', 'middle', 'unknown']);
      const opened = ofType(w, 'stop-record', KEY_C).map(x => bodyOf(x.d)).filter(s => s.closedAtMs === null);
      expect(opened.map(s => s.lastEventId)).toEqual(events.map(e => e.id));
      expect(opened[1].episodeKey).toBe(s10EpisodeKey(KEY_C, 'middle'));
      expect(opened[0].episodeKey).not.toBe(opened[2].episodeKey);
    } finally {
      clock.mockRestore();
    }
  });

  it('one marked, delivered prompt per framework: receipt first, reservation consumed, momentum-outstanding refused, chain applied', async () => {
    const w = world();
    // ── turn 1 on both bindings: each switches to S10 at its first turn end and opens an S10 episode ──
    expect(w.cap.codex!.poll()).toBe(0); // first look: the cursor is established at the rollout's end
    const t0 = Date.now();
    fs.appendFileSync(w.transcript, claudeUser('p1', 'start the work', t0 - 2_000) + claudeAssistant(t0 - 1_000));
    w.stop(stopPayload(w));
    fs.appendFileSync(w.rollout, codexTurn('T1', 'hello', t0 - 2_000, t0 - 1_000));
    expect(w.cap.codex!.poll()).toBe(1);
    expect(await w.cap.capture.drain()).toBe(2);
    expect(w.s10.ledger.mode(KEY_C)).toBe('s10');
    expect(w.s10.ledger.mode(KEY_X)).toBe('s10');
    const epC = openEpisode(w.u.entries, KEY_C)!;
    const epX = openEpisode(w.u.entries, KEY_X)!;
    expect(epC.episodeKey).toBe(s10EpisodeKey(KEY_C, 'p1'));
    expect(epX.episodeKey).toBe(s10EpisodeKey(KEY_X, 'T1'));
    // A turn end with nothing held and no marker writes no receipt; its freshness says not-needed.
    expect(ofType(w, 'wake-receipt', KEY_C)).toHaveLength(0);
    expect(bodyOf(ofType(w, 'momentum-freshness', KEY_C).at(-1)!.d).receiptScan).toBe('not-needed');

    // ── Claude: a Chief of Staff inject through the intake (source cos), then the next prompt carries its marker ──
    const K_C = 'telegram:5001:7:4242';
    expect(await w.s10.cosInject({ conversationKey: KEY_C, idempotencyKey: K_C, text: 'Check the build and post your next checkpoint.', tmux: 'echo-c' })).toEqual({ injectId: `echo-c:${K_C}` });
    expect(w.s10.ledger.snapshot(KEY_C).current).toMatchObject({ deliveryId: K_C, source: 'cos', state: 'delivered' });
    const typedC = w.typed.at(-1)!;
    expect(typedC.tmux).toBe('echo-c');
    const t1 = Date.now() + 1_000;
    fs.appendFileSync(w.transcript, claudeUser('p2', typedC.text, t1) + claudeAssistant(t1 + 500));
    w.stop(stopPayload(w));
    const lineC = queueLines(w).find((l) => l.turnId === 'p2')!;
    expect((lineC.receipt as { markers: Array<{ kind: string; id: string }> }).markers).toContainEqual(expect.objectContaining({ kind: 'cos', id: K_C }));
    expect(await w.cap.capture.drain()).toBe(1);
    const rC = ofType(w, 'wake-receipt', KEY_C);
    expect(rC).toHaveLength(1);
    expect(bodyOf(rC[0].d)).toMatchObject({ turnId: 'p2', scan: 'complete', binding: { kind: 'claude-session', claudeSessionId: SID }, deliveries: [{ id: K_C, source: 'cos', kind: 'new-turn' }] });
    const fC = ofType(w, 'momentum-freshness', KEY_C).find((x) => bodyOf(x.d).turnRef === 'p2')!;
    expect(bodyOf(fC.d).receiptScan).toBe('written');
    expect(rC[0].i).toBeLessThan(fC.i); // receipt first (§3 ordering)
    expect(w.s10.ledger.snapshot(KEY_C).current!.state).toBe('consumed');
    expect(w.s10.ledger.outcomeOf(K_C)).toBe('consumed');
    // The previous stall closed answered by that delivery.
    expect(w.s10.stallsFor(KEY_C)!.answered).toEqual([expect.objectContaining({ source: 'cos', kind: 'new-turn' })]);

    // ── Codex: a Momentum wake through the Chief of Staff attempt path, reserved by the executor's intake ──
    const first = await w.claim(`Do your next step. [momentum-episode ${epX.episodeKey}] [momentum-wake ${W}]`, { momentumWakeId: W, momentumEpisodeKey: epX.episodeKey });
    expect(first.outcome).toBe('started');
    const held = w.s10.ledger.snapshot(KEY_X).current!;
    expect(held).toMatchObject({ deliveryId: W, source: 'momentum', episodeKey: epX.episodeKey, state: 'delivered', triggeringTurnId: 'T1' });
    expect(held.aliases).toHaveLength(1);
    const K_X = held.aliases[0];
    expect(K_X.startsWith(`${KEY_X}:7:`)).toBe(true);
    expect(held.baseline).toMatchObject({ fingerprints: { 'ci-run:9002': 'X1' } });
    // The replicated read model now shows the held delivery.
    expect(w.s10.heldForCos(KEY_X)).toEqual({ deliveryId: W, aliases: [K_X] });
    // A second attempt (another delivery) is refused at the claim, before anything is written or typed.
    const typedBefore = w.typed.length;
    const second = await w.claim('Another nudge.');
    expect(second).toEqual({ outcome: 'rejected', reason: 'momentum-outstanding' });
    expect(w.typed.length).toBe(typedBefore);
    // The guard pass reads the session's input box through the fake pane (an unreadable frame holds the delivery).
    await w.s10.guardPass();
    expect(w.frames).toContain('echo-x');
    expect(w.s10.ledger.snapshot(KEY_X).current!.state).toBe('delivered');
    // The woken turn makes an ordered linked change: the source's event time sits inside the chain window.
    const typedX = w.typed.at(-1)!;
    expect(typedX.tmux).toBe('echo-x');
    expect(typedX.text).toContain(`[momentum-wake ${W}]`);
    const openAt = Date.now() + 1_000; const endAt = Date.now() + 10 * 60_000;
    w.fp['9002'] = 'X2'; w.evAt['9002'] = Date.now() + 5 * 60_000;
    fs.appendFileSync(w.rollout, codexTurn('T2', typedX.text, openAt, endAt));
    expect(w.cap.codex!.poll()).toBe(1);
    const lineX = queueLines(w).find((l) => l.turnId === 'T2')!;
    expect(lineX.rolloutPath).toBe(w.rollout);
    expect((lineX.receipt as { markers: Array<{ kind: string; id: string }> }).markers).toContainEqual(expect.objectContaining({ kind: 'wake', id: W }));
    expect(await w.cap.capture.drain()).toBe(1);
    const rX = ofType(w, 'wake-receipt', KEY_X);
    expect(rX).toHaveLength(1);
    expect(bodyOf(rX[0].d)).toMatchObject({ turnId: 'T2', framework: 'codex-cli', binding: { kind: 'codex-rollout' }, linkedProgress: true, deliveries: [{ id: W, source: 'momentum' }] });
    const fX = ofType(w, 'momentum-freshness', KEY_X).find((x) => bodyOf(x.d).turnRef === 'T2')!;
    expect(rX[0].i).toBeLessThan(fX.i);
    expect(w.s10.ledger.outcomeOf(W)).toBe('consumed');
    expect(w.s10.ledger.outcomeOf(K_X)).toBe('consumed');
    expect(w.s10.heldForCos(KEY_X)).toBeNull();
    const rep = ofType(w, 'delivery-reservation', KEY_X).at(-1)!;
    expect(bodyOf(rep.d)).toMatchObject({ deliveryId: W, state: 'consumed', mode: 's10', ownerMachineId: 'm1' });
    // The chain link is in the Chief of Staff journal, and the fold applies it only with the S10 gate's chain input.
    const link = w.cos.entries.find((e) => e.data.event === 'chain-link');
    expect(link?.data).toMatchObject({ attemptKey: K_X, turnEndAt: iso(endAt) });
    const now = new Date();
    const chained = foldProjectCheckState(w.cos.entries, KEY_X,
      checkStateConfigFor(CHIEF_OF_STAFF_LOOP_DEFAULTS, null, KEY_X, { s10GateOpen: true }), now,
      foldBindingState(w.cos.entries).get(KEY_X));
    expect(chained.allowedBy).toBe('chain');
    expect(chained.nextActionAllowedAt).toBe(iso(endAt));
    const s12 = foldProjectCheckState(w.cos.entries, KEY_X, checkStateConfigFor(CHIEF_OF_STAFF_LOOP_DEFAULTS, null, KEY_X, {}), now);
    expect(s12.allowedBy).toBeUndefined();
    expect(s12.nextActionAllowedAt).not.toBe(iso(endAt));
    expect(w.s10.stallsFor(KEY_X)!.answered).toEqual([expect.objectContaining({ source: 'momentum' })]);
  });

  it('downgrade skip: an S12b-era validator refuses the S10 record types; the other S10 rows still read', async () => {
    const w = world();
    expect(w.cap.codex!.poll()).toBe(0);
    fs.appendFileSync(w.transcript, claudeUser('p1', 'go', Date.now() - 1_000));
    w.stop(stopPayload(w));
    await w.cap.capture.drain();
    await w.s10.cosInject({ conversationKey: KEY_C, idempotencyKey: 'telegram:5001:7:99', text: 'nudge', tmux: 'echo-c' });
    fs.appendFileSync(w.transcript, claudeUser('p2', w.typed.at(-1)!.text, Date.now() + 1_000));
    w.stop(stopPayload(w));
    await w.cap.capture.drain();
    // A pre-S10 receiver: the store validator without the S10 types (an S12b build's WRITERS_BY_TYPE has no such key).
    const preS10 = (raw: Record<string, unknown>) => (isS10RecordType(raw.recordType) ? null : projectMomentumStoreSchema.validate(raw, vctx));
    const s10Rows = w.u.entries.filter((e) => isS10RecordType(e.data.recordType));
    expect(new Set(s10Rows.map((e) => e.data.recordType))).toEqual(new Set(S10_RECORD_TYPES));
    for (const e of s10Rows) { expect(preS10(e.data)).toBeNull(); expect(projectMomentumStoreSchema.validate(e.data, vctx)).not.toBeNull(); }
    for (const e of w.u.entries.filter((x) => !isS10RecordType(x.data.recordType))) expect(preS10(e.data)).not.toBeNull();
  });

  it('the S10 gate closed (a pre-S10 peer in the pool): no S10 shape is written and the binding stays s7', async () => {
    const w = world({ gate: false });
    fs.appendFileSync(w.transcript, claudeUser('p1', 'go', Date.now() - 1_000));
    w.stop(stopPayload(w));
    expect(await w.cap.capture.drain()).toBe(1);
    expect(w.s10.ledger.mode(KEY_C)).toBe('s7');
    expect(queueLines(w)[0].receipt).toBeUndefined(); // the S7 queue line
    expect(w.u.entries.some((e) => isS10RecordType(e.data.recordType))).toBe(false);
    const f = bodyOf(ofType(w, 'momentum-freshness', KEY_C).at(-1)!.d);
    expect(f).not.toHaveProperty('receiptScan');
    expect(f).not.toHaveProperty('turnRef');
    // The intake leaves an s7 binding to the legacy path, and the replicated read model shows nothing held.
    expect(await w.s10.cosInject({ conversationKey: KEY_C, idempotencyKey: 'telegram:5001:7:1', text: 'x', tmux: 'echo-c' })).toBeNull();
    expect(w.s10.heldForCos(KEY_C)).toBeNull();
    expect(w.typed).toHaveLength(0);
  });

  it('the inbound delivery store disabled (no rollout lookup): the Codex binding stays s7, with rollout-unavailable evidence', async () => {
    const spy = vi.spyOn(featureEvidence, 'record');
    const w = world({ rolloutLookup: false });
    fs.appendFileSync(w.rollout, codexTurn('T1', 'hello', Date.now() - 2_000, Date.now() - 1_000));
    expect(w.cap.codex!.poll()).toBe(0);
    expect(fs.existsSync(path.join(w.dir, '.instar', 'project-momentum', 'turn-ends', 'turn-ends.jsonl'))).toBe(false);
    expect(w.s10.establishFor(KEY_X)).toBe(false);
    expect(w.s10.captureDeps.decideMode(KEY_X, null, true)).toBe('s7');
    expect(w.s10.ledger.mode(KEY_X)).toBe('s7');
    expect(spy).toHaveBeenCalledWith('projectMomentum', expect.objectContaining({ reason: 'rollout-unavailable', subject: KEY_X }));
    expect(await w.s10.cosInject({ conversationKey: KEY_X, idempotencyKey: 'telegram:5002:7:1', text: 'x', tmux: 'echo-x' })).toBeNull();
    expect(w.u.entries.some((e) => e.data.recordType === 'delivery-reservation')).toBe(false);
  });
});
