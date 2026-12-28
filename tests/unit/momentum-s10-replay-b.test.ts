/**
 * Project Momentum S10 replay, cases R93-R122 (docs/specs/project-momentum-s10-continuation.md, "Replay and test cases").
 * Each case plays its steps against the real S10 runtime and capture runtime in an S10World (tests/replay/momentum/
 * s10World.ts) and asserts the expected result the spec states for it.
 *
 * The Echo-home stopgap script (`.instar/scripts/project-wall-idle-check.py`) is not in this repository: for R112, R120 and
 * R122 the script's half (it sends nothing and presses no key itself; with the server unreachable it acts on nothing and
 * its alarm note names each stuck composer) is covered by the Echo-home diff. These cases test the server side: the
 * `stopgap-wake` intake (stopgapRoute / stopgapExecute), legacyStopgapExecute and the enrolled listing.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { S10World, KEY, MIN, HOUR, DAY, OWNER_ID, WAKE_IDS, type S10WorldOptions, type S10Machine } from '../replay/momentum/s10World.js';
import { episodeKeyForTurn } from '../../src/core/MomentumS10.js';
import { s10EpisodeKey } from '../../src/core/MomentumWakeReceipt.js';
import { wakeIntentId } from '../../src/core/MomentumStall.js';
import { turnSeqGap, decideRelease } from '../../src/core/MomentumDeliveryReservation.js';
import { chainEvidence } from '../../src/core/MomentumContinuation.js';
import { MomentumSendLog, attributeSends } from '../../src/core/MomentumSendLog.js';
import { legacyComposerHoldsText } from '../../src/server/projectMomentumS10Runtime.js';
import { withLiteralSendSource, noteLiteralSend } from '../../src/core/tmuxLiteralSend.js';

const worlds: S10World[] = [];
function mk(id: string, o?: S10WorldOptions): S10World { const w = new S10World(id, o); worlds.push(w); return w; }
afterEach(() => { while (worlds.length) worlds.pop()!.close(); });

const wakes = (w: S10World, m: S10Machine = w.ownerM) => w.automated(m).flatMap((t) => WAKE_IDS(t.text));
const lastWake = (w: S10World, m: S10Machine = w.ownerM) => { const a = wakes(w, m); return a[a.length - 1]; };
const cur = (w: S10World, m: S10Machine = w.ownerM) => m.rt.ledger.snapshot(KEY).current;
const receiptsFor = (w: S10World, id: string) => w.recs('wake-receipt').filter((r) => (r.deliveries as Array<{ id: string }>).some((d) => d.id === id));
const episodeOf = (w: S10World, id: string, viewer?: string) => String(w.intent(id, viewer)?.episodeKey);
const automatedRows = (m: S10Machine) => m.rt.sendLog.rows(null, 0).filter((r) => r.kind === 'automated');
const iso = (w: S10World) => new Date(w.now).toISOString();
async function toNextAction(w: S10World, extra = MIN): Promise<void> {
  const t = w.cosState().nextActionAllowedAt;
  if (t) w.advance(Math.max(0, Date.parse(t) - w.now) + extra);
  await w.pass(); await w.pass();
}
/** An owner message logged at the intake (an inbound send), without landing it anywhere (the case writes its record). */
const inbound = (text: string, messageId: string) => withLiteralSendSource({ source: 'unreserved', kind: 'inbound', messageId, fromUserId: OWNER_ID }, () => noteLiteralSend('echo-proj', text));
const BG_TOOL_USE = (w: S10World) => ({ type: 'assistant', uuid: crypto.randomUUID(), timestamp: iso(w), message: { role: 'assistant', content: [{ type: 'tool_use', id: `tu-${crypto.randomBytes(3).toString('hex')}`, name: 'Bash', input: { command: 'npm run dev', run_in_background: true } }] } });

describe('Project Momentum S10 replay R93-R122', () => {
  it('R93: a lease successor that never saw W1\'s intent re-mints the same id; the owner\'s reserve returns W1\'s existing state, nothing is typed twice, and a stale retry after consumption types nothing', async () => {
    const w = mk('R93', { machines: ['m-o', 'm-h1', 'm-h2'] });
    w.lease = 'm-h1';
    w.ownerM.pane.mode = 'hold';
    w.lagRule = (node) => node === 'm-h1'; w.cosLag.add('m-h1'); // nothing H1 writes ever replicates
    await w.turn('start of work'); // O captures; H1 mints W1 and asks O to reserve and inject it
    const w1 = lastWake(w);
    expect(w1).toBeTruthy();
    w.crash('m-h1'); w.lease = 'm-h2';
    await w.pass('m-h2'); // H2 finds no W1 intent and mints attempt 1 again, under the same deterministic id
    const h2Recorded = w.intent(w1, 'm-h2')?.state ?? null;
    expect(w.typedCount(w1)).toBe(1);
    // Extended: the receipt consumes W1, another delivery X is reserved and consumed, then a stale retry of W1 arrives.
    w.lease = 'nobody';
    w.submitBox(); w.ownerM.pane.mode = 'auto';
    await w.finishTurn();
    expect(w.ownerM.rt.ledger.outcomeOf(w1)).toBe('consumed');
    const x = 'a'.repeat(32);
    expect((await w.dispatch(x)).outcome).toBe('delivered');
    await w.finishTurn();
    expect(w.ownerM.rt.ledger.outcomeOf(x)).toBe('consumed');
    const typedBefore = w.ownerM.pane.typed.length;
    const text = w.claims.find((c) => WAKE_IDS(c.text).includes(w1))!.text;
    const retry = await w.ownerM.rt.cosInject({ conversationKey: KEY, idempotencyKey: `${KEY}:1:96`, text, tmux: 'echo-proj', momentumWakeId: w1 });
    expect(retry?.refused).toBeTruthy();
    expect(w.ownerM.pane.typed.length).toBe(typedBefore);
    expect(w.typedCount(w1)).toBe(1);
    expect(h2Recorded).toBe('sent');
  });

  it('R94: a paused dispatcher\'s reservation is cancelled by two idle reads (generation g+1); Momentum\'s W1 is g+2; the dispatcher\'s inject(D1, g) is refused stale-generation, no key typed', async () => {
    const w = mk('R94');
    w.lease = 'nobody';
    await w.turn('start of work');
    const d1 = 'b'.repeat(32);
    const r = await w.dispatchReserveOnly(d1);
    expect(r.outcome).toBe('reserved');
    const g = (r as { generation: number }).generation;
    await w.twoReads();
    expect(cur(w)).toMatchObject({ deliveryId: d1, state: 'cancelled' });
    expect(w.ownerM.rt.ledger.snapshot(KEY).generation).toBe(g + 1);
    w.lease = 'm-a'; await w.pass();
    const w1 = lastWake(w);
    expect(cur(w)).toMatchObject({ deliveryId: w1, generation: g + 2 });
    const late = await w.dispatchInject(d1, g);
    expect(w.automated()).toHaveLength(1);
    expect(late).toMatchObject({ outcome: 'refused', reason: 'stale-generation' });
  });

  it('R95: a productive chain of 12 steps: each continuation goes out at its Stop with hold reason chain; 12 chain links, none in floorWakesInWindow', async () => {
    const w = mk('R95');
    await w.turn('start of work'); // first stall: W1
    for (let i = 0; i < 12; i++) await w.finishTurn({ progress: true }); // 12 woken productive turns (no pass, no reassessment)
    await w.finishTurn(); // the 13th wake's turn consumes it
    expect(w.chainLinks().size).toBe(12);
    const st = w.ownerM.rt.stallsFor(KEY)!;
    expect(st.answered.filter((a) => a.holdReason === 'chain')).toHaveLength(12);
    expect(w.cosState().floorWakesInWindow).toBe(0);
    expect(w.automated()).toHaveLength(13);
    const opened = w.recs('stop-record').filter((s) => s.closedAtMs === null && s.progressThisTurn === true);
    expect(opened.length).toBeGreaterThanOrEqual(12);
  });

  it('R95 (round 6): two short consecutive turns: each consumed receipt settles its wake at once, the next turn end opens a new episode, two real pane sends, no episode-recently-woken drop', async () => {
    const s = mk('R95-short');
    await s.turn('start of work');
    const w1 = lastWake(s);
    await s.finishTurn({ progress: true, durationMs: 3 * MIN });
    const w2 = lastWake(s);
    expect(w2).not.toBe(w1);
    expect(s.intent(w1)).toMatchObject({ state: 'turn-started', reason: 'receipt' });
    await s.finishTurn({ durationMs: 3 * MIN });
    expect(s.intent(w2)).toMatchObject({ state: 'turn-started', reason: 'receipt' });
    expect(episodeOf(s, w1)).not.toBe(episodeOf(s, w2));
    expect(automatedRows(s.ownerM)).toHaveLength(2);
    expect(s.ev('episode-recently-woken')).toBe(0);
  });

  it('uses the saved event key for a missing turn and preserves real turn keys exactly', () => {
    const event = { id: crypto.randomUUID(), conversationKey: KEY, tmuxSession: 'fixture', framework: 'claude-code',
      at: Date.now(), lastMessage: null, claudeSessionId: null };
    const real = '  known-turn  ';
    expect(episodeKeyForTurn(KEY, { ...event, turnId: real })).toBe(s10EpisodeKey(KEY, real));
    for (const turnId of [undefined, '', '   ', 'unknown']) {
      expect(episodeKeyForTurn(KEY, { ...event, turnId })).toBe(s10EpisodeKey(KEY, event.id));
    }
  });

  it('a fresh stall after a second unidentified turn reaches the action gate once', async () => {
    const w = mk('fresh-after-gap');
    w.parked = true;
    await w.closeTurn();
    await w.turn();
    w.advance(MIN);
    await w.closeTurn();
    expect(w.recs('wake-intent')).toHaveLength(0);
    w.parked = false;
    await w.pass();
    await w.pass();
    expect(wakes(w)).toEqual([wakeIntentId(w.episode()!.episodeKey, 1)]);
  });

  it('replaying the same unidentified stop before and after restart keeps one episode', async () => {
    const w = mk('repeat-gap');
    w.parked = true;
    await w.closeTurn();
    const first = w.episode()!.episodeKey;
    const queue = path.join(w.ownerM.stateDir, 'project-momentum', 'turn-ends', 'turn-ends.jsonl');
    const line = fs.readFileSync(queue, 'utf8').trim();
    expect(JSON.parse(line).turnId).toBe('unknown');
    for (const restart of [false, true]) {
      if (restart) w.restart(w.ownerM.id);
      fs.appendFileSync(queue, line + '\n');
      await w.drain();
      expect(w.episode()!.episodeKey).toBe(first);
      expect(w.recs('stop-record')).toHaveLength(1);
    }
    w.parked = false;
    w.paused = true;
    await w.pass();
    expect(w.recs('wake-intent')).toHaveLength(0);
  });

  it('keeps refusing a wake when freshness names a different event', async () => {
    const w = mk('stale-gap');
    w.parked = true;
    await w.closeTurn();
    const fresh = w.entries.filter(e => e.data.recordType === 'momentum-freshness').at(-1)!.data.body as Record<string, unknown>;
    w.advance(1);
    expect(w.writeRecord('momentum-freshness', 'server', KEY, ['freshness'],
      { ...fresh, eventId: crypto.randomUUID() }).outcome).toBe('emitted');
    w.parked = false;
    await w.pass();
    expect(w.recs('wake-intent')).toHaveLength(0);
    expect(wakes(w)).toHaveLength(0);
  });

  it('R95 (post-cap): two stops in one calendar minute get two episode keys from their turn ids; a replayed stop repeats its key and id, reserve returns consumed; exactly 2 sends', async () => {
    const q = mk('R95-minute');
    const m = q.ownerM;
    const t1 = q.openTurn(m, 'start of work'); q.advance(5_000);
    const stop1 = q.now;
    await q.closeTurn(); // S1
    const wa = lastWake(q);
    const ea = episodeOf(q, wa);
    q.advance(20_000);
    const stop2 = q.now;
    await q.closeTurn(); // W_a's turn, under 60 seconds: S2, the same minute
    expect(Math.floor(stop1 / MIN)).toBe(Math.floor(stop2 / MIN));
    const eb = q.episode()!.episodeKey;
    expect(eb).not.toBe(ea);
    expect(q.chainLinks().size).toBe(0);
    await toNextAction(q); // W_b goes out under ordinary pacing
    expect(lastWake(q)).toBe(wakeIntentId(eb, 1));
    // Replay S1 through the queue.
    const qf = path.join(m.stateDir, 'project-momentum', 'turn-ends', 'turn-ends.jsonl');
    const line = fs.readFileSync(qf, 'utf8').split('\n').find((l) => l.includes(`"turnId":"${t1}"`))!;
    fs.appendFileSync(qf, line + '\n');
    await q.drain();
    const res = await m.rt.ledger.withBinding(KEY, () => m.rt.ledger.reserve({ bindingKey: KEY, deliveryId: wa, source: 'momentum' }));
    expect(res).toEqual({ outcome: 'terminal', state: 'consumed' });
    await q.pass(); await q.pass();
    expect(automatedRows(m)).toHaveLength(2);
  });

  it('R95b: a session with no earlier attempt makes progress on its own and ends with a runnable node: a wake at that Stop (hold none). Variant: Codex starts a queued turn at once; the intake drops before typing', async () => {
    const w = mk('R95b');
    w.paused = true; await w.turn('first look'); w.paused = false; // the baseline turn (paused: no episode)
    await w.turn('working on it', { progress: true });
    const ep = w.recs('stop-record').filter((s) => s.closedAtMs === null).pop()!;
    expect(ep.progressThisTurn).toBe(true);
    const w1 = lastWake(w);
    expect(w1).toBeTruthy();
    expect(w.intent(w1)?.holdReason).toBe('none');
    const v = mk('R95b-codex', { framework: 'codex-cli' });
    v.paused = true; await v.turn('first look'); v.paused = false;
    const m = v.ownerM;
    v.openTurn(m, 'working on it'); v.advance(2 * MIN); v.progress(); v.advance(2 * MIN);
    m.pane.codexQueue.push('a queued owner message');
    await v.closeTurn(); // Codex completes the turn and starts the queued one at once
    expect(v.automated()).toHaveLength(0);
    expect(cur(v)).toMatchObject({ state: 'cancelled', cancelReason: 'turn-running' });
    expect(v.intents()[0]).toMatchObject({ state: 'refused', reason: 'turn-running' });
  });

  it('R95c: right after a Stop the screen reads working, but the newest record is the triggering turn end: no drop, one send at once. Variants: a real newer turn drops (refused, 20-second re-run); an unread Codex task_started drops', async () => {
    const w = mk('R95c');
    w.ownerM.pane.workState = 'working';
    w.openTurn(w.ownerM, 'start of work'); w.advance(2 * MIN);
    const stopAt = w.now;
    await w.closeTurn();
    expect(w.automated()).toHaveLength(1);
    expect(Number(w.recs('wake-intent').find((x) => x.state === 'sent')?.sentAt) - stopAt).toBeLessThan(1000); // within seconds
    // A newer record shows a real new turn.
    const v = mk('R95c-newer');
    v.lease = 'nobody';
    await v.turn('start of work');
    v.openTurn(v.ownerM, 'the owner already wrote again');
    v.lease = 'm-a'; await v.pass();
    expect(v.automated()).toHaveLength(0);
    expect(cur(v)).toMatchObject({ state: 'cancelled', cancelReason: 'turn-running' });
    expect(v.intents()[0]).toMatchObject({ state: 'refused', reason: 'turn-running' });
    const ticks = () => v.log.filter((l) => l.type === 'cos-claim').length;
    const before = ticks();
    v.advance(20_000); await v.settle(); // the 20-second recheck re-runs the key: the turn still runs, dropped again
    expect(ticks()).toBe(before + 1);
    expect(v.automated()).toHaveLength(0);
    await v.finishTurn(); // the turn ends: one send
    expect(v.automated()).toHaveLength(1);
    // Post-cap 2: Codex has written a queued turn's task_started, unread by the 30-second poller.
    const c = mk('R95c-codex', { framework: 'codex-cli' });
    c.lease = 'nobody';
    await c.turn('start of work');
    c.raw({ timestamp: iso(c), type: 'event_msg', payload: { type: 'task_started', turn_id: 't-queued' } });
    c.ownerM.pane.working = true;
    c.lease = 'm-a'; await c.pass();
    expect(c.automated()).toHaveLength(0);
    expect(cur(c)).toMatchObject({ state: 'cancelled', cancelReason: 'turn-running' });
  });

  it('R96: the chain reaches 24 chain-admitted wakes in a rolling day; the next stall falls back to the 1-hour floor and carries admittedBy floor; the chain resumes once the day frees a slot', async () => {
    const w = mk('R96');
    await w.turn('start of work');
    for (let i = 0; i < 25; i++) await w.finishTurn({ progress: true });
    const chained = () => w.intentsOf().filter((i) => i.admittedBy === 'chain').length;
    expect(chained()).toBe(24);
    expect(w.cosState()).toMatchObject({ allowedBy: 'floor', chainedInDay: 24 });
    const floorBefore = w.cosState().floorWakesInWindow;
    const before = w.automated().length;
    await toNextAction(w);
    expect(w.automated().length).toBe(before + 1);
    expect(w.intentsOf().pop()!.admittedBy).toBe('floor');
    expect(w.intent(lastWake(w))?.holdReason).toBe('repeat-wake-floor');
    expect(chained()).toBe(24);
    expect(w.cosState().floorWakesInWindow).toBe(floorBefore + 1);
    await w.finishTurn({ progress: true }); // the floor wake's turn is productive: a chain link
    const firstChained = w.intentsOf().find((i) => i.admittedBy === 'chain')!;
    w.advance(Date.parse(String(firstChained.claimedAt)) + DAY - w.now + MIN);
    expect(w.cosState().allowedBy).toBe('chain');
    await w.pass(); await w.pass();
    expect(w.intentsOf().pop()!.admittedBy).toBe('chain');
  });

  it('R97: a woken turn with no linked change breaks the chain: no chain-link, the next wake waits one cadence (restart-backoff); a later productive consumed turn restarts it', async () => {
    const w = mk('R97');
    await w.turn('start of work');
    await w.finishTurn({ progress: true }); // chain: W2 at once
    const w2 = lastWake(w);
    await w.finishTurn(); // W2's turn: no linked change
    expect(w.chainLinks().size).toBe(1);
    const st = w.cosState();
    expect(st.allowedBy).toBe('backoff');
    const k2 = w.intentsOf().pop()!;
    expect(Date.parse(st.nextActionAllowedAt!) - Date.parse(String(k2.claimedAt))).toBe(DAY);
    await toNextAction(w);
    const w3 = lastWake(w);
    expect(w3).not.toBe(w2);
    expect(w.intent(w3)?.holdReason).toBe('restart-backoff');
    const n = w.automated().length;
    await w.finishTurn({ progress: true }); // W3's turn makes progress: the chain starts again
    expect(w.chainLinks().size).toBe(2);
    expect(w.automated().length).toBe(n + 1);
    expect(w.intent(lastWake(w))?.holdReason).toBe('chain');
  });

  it('R98: 10 non-chain floor wakes in 7 days turn the floor off: the 11th non-chain stall after progress waits a full cadence, not parked; chained wakes that week are unaffected', async () => {
    const w = mk('R98');
    await w.turn('start of work');
    for (let i = 0; i < 10; i++) { await w.finishTurn({ progress: true, eventAt: null }); await toNextAction(w, 1000); }
    expect(w.intentsOf().filter((i) => i.admittedBy === 'floor')).toHaveLength(10);
    await w.finishTurn({ progress: true, eventAt: null });
    const st = w.cosState();
    expect(st.floorWakesInWindow).toBe(10);
    expect(st.allowedBy).toBe('backoff');
    expect(st.parked).toBe(false);
    const last = w.intentsOf().pop()!;
    expect(Date.parse(st.nextActionAllowedAt!) - Date.parse(String(last.claimedAt))).toBe(DAY);
    await toNextAction(w);
    await w.finishTurn({ progress: true }); // an ordered linked change: a chain link
    // The chain link admits the next attempt at that turn end, and the turn-end trigger sends it at once, so the newest
    // attempt is the chained one (the fold's allowedBy now describes the attempt after it).
    expect(w.intentsOf().pop()!.admittedBy).toBe('chain');
  });

  it('R99: a tickOne arriving while the timer pass is inside the key is marked dirty and re-run once; the wake goes out from the re-run, exactly once. At a working Stop with the triggering turn end freshest, the working hold is skipped', async () => {
    const w = mk('R99');
    w.lease = 'nobody';
    await w.turn('start of work');
    w.advance(20 * MIN); // the freshness is stale: the pass re-assesses first
    w.lease = 'm-a';
    w.armReadGate();
    const wake = w.m('m-a').cap.wake;
    const p = wake.tick();
    await new Promise((r) => setImmediate(r));
    expect(await wake.tickOne(KEY)).toBeNull();
    expect(w.automated()).toHaveLength(0);
    w.releaseRead();
    await p; await w.settle();
    expect(w.automated()).toHaveLength(1);
    expect(w.recs('wake-intent').filter((x) => x.state === 'sent')).toHaveLength(1);
    const v = mk('R99-working');
    v.ownerM.pane.workState = 'working';
    await v.turn('start of work');
    expect(v.automated()).toHaveLength(1);
  });

  it('R100: W1 delivered on A; the session resumes on B where turnSeq restarts at 1: no gap across machines, a missing number within B\'s own sequence reads unknown', async () => {
    const w = mk('R100', { framework: 'codex-cli', machines: ['m-a', 'm-b'] });
    w.ownerM.pane.mode = 'hold';
    await w.turn('start of work');
    await w.turn('another step');
    const aRows = w.m('m-a').rt.ledger.snapshot(KEY).localReceipts;
    expect(aRows.length).toBeGreaterThan(0);
    w.moveSession('m-a', 'm-b', true);
    const b = w.m('m-b');
    await w.turn('on B', { m: b });
    await w.turn('again on B', { m: b });
    const bRows = b.rt.ledger.snapshot(KEY).localReceipts.filter((r) => r.captureMachineId === 'm-b');
    expect(bRows.map((r) => r.turnSeq)).toEqual([1, 2]);
    expect(turnSeqGap([...aRows, ...bRows])).toBe(false);
    const gap = [...bRows, { ...bRows[1], turnId: 'b-x', turnSeq: 4, turnEndAt: w.now }];
    expect(turnSeqGap(gap)).toBe(true);
    const r = b.rt.ledger.held(KEY)!;
    const reads = [{ at: w.now - 3 * MIN, obs: 'cleared' as const, idle: true }, { at: w.now, obs: 'cleared' as const, idle: true }];
    expect(decideRelease({ r: { ...r, reads }, now: w.now, readSpacingMs: 3 * MIN, capturedSince: gap, queuePending: false, sampledEnd: 10, captureCursor: 10, escalationFinished: false }).action).toBe('outcome-unknown');
  });

  it('R101: an inject that fails before any key is inject-failed and released; a later re-send of the same id is not dropped. A failure after typing began leaves delivering, decided by the input reads', async () => {
    const w = mk('R101');
    w.ownerM.pane.refuseType = true;
    await w.turn('start of work');
    const w1 = String(w.intents()[0].id);
    expect(cur(w)).toMatchObject({ deliveryId: w1, state: 'inject-failed' });
    expect(w.typedCount(w1)).toBe(0);
    w.ownerM.pane.refuseType = false;
    const r = await w.ownerM.rt.cosInject({ conversationKey: KEY, idempotencyKey: `${KEY}:1:93`, text: w.claims[0].text, tmux: 'echo-proj', momentumWakeId: w1 });
    expect(r?.refused).toBeUndefined();
    expect(w.typedCount(w1)).toBe(1);
    expect(w.ev('duplicate-wake')).toBe(0);
    const v = mk('R101-typing');
    v.ownerM.pane.throwAfterType = true;
    await v.turn('start of work');
    expect(cur(v)?.state).toBe('delivering');
    v.ownerM.pane.throwAfterType = false;
    await v.twoReads();
    expect(cur(v)?.state).toBe('cancelled');
  });

  it('R102: 30 turn ends for one key within 10 seconds on a non-holder: one mesh nudge in flight, the rest merged; the holder runs tickOne at most twice; the timer pass still covers the key', async () => {
    const w = mk('R102', { machines: ['m-a', 'm-b'] });
    w.lease = 'm-b';
    w.ownerM.pane.mode = 'hold';
    await w.turn('start of work');
    const w1 = lastWake(w);
    w.advance(11_000);
    let open!: () => void;
    w.meshGate = new Promise<void>((r) => { open = r; });
    const mark = w.log.length;
    for (let i = 0; i < 30; i++) { w.ownerM.rt.trigger(KEY); w.advance(300); }
    const since = () => w.log.slice(mark);
    expect(since().filter((l) => l.type === 'mesh' && l.body.type === 'momentum-turn-end')).toHaveLength(1);
    open(); w.meshGate = null;
    await w.settle();
    const ticks = since().filter((l) => l.type === 'tick-one' && l.body.machine === 'm-b').length;
    expect(ticks).toBeGreaterThanOrEqual(1);
    expect(ticks).toBeLessThanOrEqual(2);
    await w.pass('m-b');
    expect(w.typedCount(w1)).toBe(1);
  });

  it('R103: a normal Momentum wake through the executor with key K is one reservation (id W, alias K, source momentum), consumed once, zero double-nudge, one injection', async () => {
    const w = mk('R103');
    await w.turn('start of work');
    const w1 = lastWake(w);
    const k = w.claims.find((c) => c.outcome === 'started')!.intentKey!;
    expect(cur(w)).toMatchObject({ deliveryId: w1, source: 'momentum', aliases: [k] });
    await w.finishTurn();
    const rc = receiptsFor(w, w1);
    expect(rc).toHaveLength(1);
    expect(rc[0].deliveries).toHaveLength(1);
    expect(cur(w)?.state).toBe('consumed');
    expect(w.ev('double-nudge')).toBe(0);
    expect(w.typedCount(w1)).toBe(1);
    expect(w.automated()).toHaveLength(1);
  });

  it('R104: a turn end captured but still in the queue past both cleared reads: W1 is not cancelled; the receipt then consumes it and no W2 is minted', async () => {
    const w = mk('R104');
    await w.turn('start of work');
    const w1 = lastWake(w);
    const e0 = episodeOf(w, w1);
    w.advance(2 * MIN);
    await w.closeTurn({ drain: false });
    await w.twoReads();
    expect(cur(w)?.state).toBe('delivered');
    await w.drain();
    expect(cur(w)).toMatchObject({ deliveryId: w1, state: 'consumed' });
    expect(w.latestWakeFor(e0)).toMatchObject({ attempt: 1, state: 'turn-started' });
  });

  async function takeoverSetup(id: string): Promise<{ w: S10World; n: S10Machine; w1: string }> {
    const w = mk(id, { framework: 'codex-cli', machines: ['m-o', 'm-n', 'm-l'] });
    w.lease = 'nobody';
    await w.turn('start of work'); // O: the binding is s10 (its read model replicates), E0 opens
    w.lagRule = (node, type) => node === 'm-o' && type === 'delivery-reservation'; // O's later reservation rows never replicate
    w.ownerM.pane.mode = 'hold';
    w.lease = 'm-l'; await w.pass('m-l'); // L mints W1, O reserves and types it
    const w1 = lastWake(w, w.m('m-o'));
    w.crash('m-o');
    const n = w.m('m-n');
    w.startSession(n); // the session now runs on N; ownership still names O
    await w.guard('m-n');
    return { w, n, w1 };
  }

  it('R105: O types W1 and crashes before its reservation replicates; N refuses every reserve with reservation-unknown until fenced, then adopts W1 as delivering, cancels it by its own reads, and delivers W2 (one injection)', async () => {
    const { w, n, w1 } = await takeoverSetup('R105');
    expect(w1).toBeTruthy();
    const unfenced = await n.rt.cosInject({ conversationKey: KEY, idempotencyKey: `${KEY}:1:94`, text: `[momentum-wake ${'f'.repeat(32)}]`, tmux: 'echo-proj', momentumWakeId: 'f'.repeat(32) });
    expect(w.automated(n)).toHaveLength(0);
    w.owner = 'm-n'; // the takeover record fences O
    await w.guard('m-n');
    expect(n.rt.ledger.held(KEY)).toMatchObject({ deliveryId: w1, state: 'delivering', adopted: true });
    w.advance(3 * MIN); await w.guard('m-n');
    expect(cur(w, n)).toMatchObject({ deliveryId: w1, state: 'cancelled' });
    await w.pass('m-l');
    expect(w.intent(w1, 'm-l')?.state).toBe('lost');
    await toNextAction(w);
    expect(w.automated(n)).toHaveLength(1);
    expect(unfenced?.refused).toBe('reservation-unknown');
  });

  it('R105 (variant): no fence within 10 minutes: the binding stays held, a delivery-stuck request with takeover-unfenced is raised, nothing is typed', async () => {
    const { w, n } = await takeoverSetup('R105-unfenced');
    w.advance(11 * MIN);
    await w.guard('m-n');
    expect(w.automated(n)).toHaveLength(0);
    expect(w.recs('cos-request').filter((r) => r.cause === 'delivery-stuck' && r.subCause === 'takeover-unfenced')).toHaveLength(1);
  });

  for (const [id, fw] of [['R106', 'codex-cli'], ['R106b', 'claude-code']] as const) {
    it(`${id} (${fw}): three unknown reads in a row record held-unresolved (input-unreadable), reservation kept; no exact match so no clear, a respawn; two cleared reads cancel W1; W2 once. A readable read in between resets the count`, async () => {
      const w = mk(id, { framework: fw });
      const m = w.ownerM;
      m.pane.mode = 'hold';
      await w.turn('start of work');
      const w1 = lastWake(w);
      const e0 = episodeOf(w, w1);
      m.pane.unreadable = true;
      await w.guard(); w.advance(3 * MIN); await w.guard();
      expect(cur(w)?.heldUnresolved).toBeNull();
      w.advance(3 * MIN); await w.guard();
      expect(w.recs('cos-request').filter((r) => r.cause === 'delivery-stuck' && r.subCause === 'input-unreadable')).toHaveLength(1);
      expect(w.ownerM.pane.keys).not.toContain('C-u');
      expect(w.log.some((l) => l.type === 'respawn')).toBe(true);
      expect(cur(w)?.deliveryId).toBe(w1);
      w.advance(3 * MIN); await w.guard(); w.advance(3 * MIN); await w.guard();
      expect(cur(w)).toMatchObject({ deliveryId: w1, state: 'cancelled' });
      await w.pass();
      await toNextAction(w);
      expect(w.typedCount(wakeIntentId(e0, 2))).toBe(1);
      // A readable read in between resets the count.
      const v = mk(`${id}-reset`, { framework: fw });
      v.ownerM.pane.mode = 'hold';
      await v.turn('start of work');
      v.ownerM.pane.unreadable = true;
      await v.guard(); v.advance(3 * MIN); await v.guard();
      v.ownerM.pane.unreadable = false; v.advance(3 * MIN); await v.guard();
      v.ownerM.pane.unreadable = true; v.advance(3 * MIN); await v.guard(); v.advance(3 * MIN); await v.guard();
      expect(cur(v)?.heldUnresolved).toBeNull();
      expect(v.recs('cos-request')).toHaveLength(0);
    });
  }

  it('R107: the gate closes while W1 sits in the composer: draining refuses the stopgap and a Chief of Staff restart; one automated send until W1 is consumed; then s7 and S7 sends only. Send-log traces with receipts suppressed differ. Flag-off: the list keeps the binding draining, the stopgap\'s wake and Enter are refused, the list empties only after W1 settles', async () => {
    const w = mk('R107');
    const m = w.ownerM;
    m.pane.mode = 'hold';
    await w.turn('start of work');
    w.gate = false;
    await w.guard();
    expect(m.rt.ledger.mode(KEY)).toBe('draining');
    expect((await w.stopgap('wake')).body.error).toBe('draining');
    const cos = await m.rt.cosInject({ conversationKey: KEY, idempotencyKey: `${KEY}:1:95`, text: 'Your project looks stalled. Continue with your next step.', tmux: 'echo-proj' });
    expect(cos?.refused).toBe('draining');
    expect(w.automated()).toHaveLength(1);
    w.submitBox(); m.pane.mode = 'auto';
    await w.finishTurn();
    expect(cur(w)?.state).toBe('consumed');
    expect(w.recs('wake-receipt')).toHaveLength(0); // no gated row while the gate is closed: the local matcher consumed it
    expect(m.rt.ledger.mode(KEY)).toBe('s7');
    expect(await m.rt.cosInject({ conversationKey: KEY, idempotencyKey: `${KEY}:1:92`, text: 'next', tmux: 'echo-proj' })).toBeNull(); // the S7 path
    // Two traces with every receipt suppressed: the send log alone tells them apart.
    const trace = (name: string, sends: number[], turns: Array<[number, number]>) => {
      const log = new MomentumSendLog(fs.mkdtempSync(path.join(os.tmpdir(), `s10-${name}-`)), () => true);
      sends.forEach((at, i) => log.observe({ target: 'echo-proj', text: `[momentum-wake ${String(i).repeat(32).slice(0, 32)}]`, tag: { source: 'reserved', deliveryId: `${i}`.repeat(32).slice(0, 32) }, at }));
      return attributeSends(log.rows('echo-proj', 0), turns.flatMap(([o, e]) => [{ session: 'echo-proj', kind: 'open' as const, at: o }, { session: 'echo-proj', kind: 'end' as const, at: e }]));
    };
    expect(trace('a', [1000, 2000], [[3000, 4000]]).doubleSends).toBe(1);
    expect(trace('b', [1000, 4000], [[2000, 3000], [5000, 6000]]).doubleSends).toBe(0);
    // Post-cap: projectMomentum.enabled is turned off while W1 is still in the composer.
    const f = mk('R107-flag');
    f.ownerM.pane.mode = 'hold';
    await f.turn('start of work');
    f.flag = false;
    await f.guard();
    const list = await f.route('get', '/work/projects/momentum/enrolled');
    expect(list.body).toMatchObject({ enabled: true, keys: [KEY], bindings: [{ key: KEY, mode: 'draining' }] });
    const sw = await f.route('post', `/work/projects/${KEY}/momentum/stopgap-wake`, { action: 'wake', seq: 1 });
    const se = await f.route('post', `/work/projects/${KEY}/momentum/stopgap-wake`, { action: 'enter', seq: 2 });
    expect(sw.body.error).toBe('draining');
    expect(se.body.error).toBe('draining');
    expect(f.ownerM.pane.keys).toEqual([]);
    f.ownerM.pane.box = ''; // the repair clears the box
    f.advance(3 * MIN); await f.twoReads();
    expect(cur(f)?.state).toBe('cancelled');
    await f.guard();
    expect((await f.route('get', '/work/projects/momentum/enrolled')).body).toEqual({ enabled: false, keys: [] });
  });

  it('R108: four eligible stalls (answered in 2 min; held 45 min then repaired; open 40 min while parked; ended at 35 min by the owner): one latency, open ages with reasons, unanswered fraction 3/4', async () => {
    const w = mk('R108');
    const t0 = w.now;
    const put = (ek: string, stall: Record<string, unknown>) => w.writeRecord('stop-record', 'server', KEY, ['stop', ek], {
      episodeKey: ek, idleStartMs: stall.turnEndAt, turnEnds: 1, lastTurnEndMs: stall.turnEndAt, stalledNodes: ['n1'], wakeIntentId: null,
      closedAtMs: stall.state === 'open' ? null : stall.closedAt, lastEventId: 'e', excerpt: null, checkpointRef: null, mode: 's10', stall,
    });
    expect(put('e-answered', { turnEndAt: t0, state: 'answered', closedAt: t0 + 2 * MIN, latencyMs: 2 * MIN, kind: 'new-turn', holdReason: 'none', source: 'momentum' }).outcome).toBe('emitted');
    put('e-stuck', { turnEndAt: t0 + 5 * MIN, state: 'open' });
    put('e-owner', { turnEndAt: t0 + 10 * MIN, state: 'owner-resumed', closedAt: t0 + 45 * MIN });
    put('e-parked', { turnEndAt: t0 + 20 * MIN, state: 'open' });
    w.advance(60 * MIN); w.parked = true;
    const st = w.ownerM.rt.stallsFor(KEY)!;
    expect(st.answered).toEqual([expect.objectContaining({ latencyMs: 2 * MIN })]);
    expect(st.unansweredAt30).toEqual({ eligible: 4, unanswered: 3, fraction: 0.75 });
    expect(st.open.map((o) => [o.episodeKey, o.ageMs])).toEqual([['e-stuck', 55 * MIN], ['e-parked', 40 * MIN]]);
    expect(st.open.find((o) => o.episodeKey === 'e-parked')?.holdReason).toBe('parked');
  });

  it('R109: a Claude turn ends with a live subagent: background-hold, no reservation; its task-notification turn is assessed (done: no wake; runnable: a wake at its Stop). Variant: still live after an hour, the wake goes out at the bound', async () => {
    const setup = async (id: string) => {
      const w = mk(id);
      const m = w.ownerM;
      w.openTurn(m, 'start of work'); w.advance(MIN);
      m.subagents = [{ agentId: 'a1', startedAt: w.now }]; w.advance(MIN);
      await w.closeTurn();
      return { w, m };
    };
    const notification = async (w: S10World, m: S10Machine) => {
      m.subagents = [];
      m.pane.working = true; m.turnId = 'p-note';
      w.raw({ type: 'user', sessionId: m.claudeSessionId, promptId: 'p-note', uuid: crypto.randomUUID(), timestamp: iso(w), origin: { kind: 'task-notification' }, message: { role: 'user', content: '<task-notification>done</task-notification>' } });
      await w.finishTurn();
    };
    const { w, m } = await setup('R109');
    expect((w.episode() as unknown as { backgroundHold?: { kind: string } }).backgroundHold?.kind).toBe('subagent');
    expect(w.ev('background-hold')).toBe(1);
    await w.pass();
    expect(w.automated()).toHaveLength(0);
    expect(cur(w)).toBeNull();
    await notification(w, m); // runnable work and no progress: a wake at its Stop
    expect(w.automated()).toHaveLength(1);
    const d = await setup('R109-done');
    d.w.nodeDone();
    await notification(d.w, d.m); // the node is done: no wake
    expect(d.w.automated()).toHaveLength(0);
    const v = await setup('R109-bound');
    v.w.advance(58 * MIN); await v.w.pass();
    expect(v.w.automated()).toHaveLength(0);
    v.w.advance(3 * MIN); await v.w.pass(); await v.w.pass();
    expect(v.w.automated()).toHaveLength(1);
  });

  it('R110: a woken turn ends with a background task it started still live and no linked change: background-live; not counted in restartsWithoutProgress; not doubled; no chain-link; not toward park', async () => {
    const w = mk('R110');
    await w.turn('start of work');
    const m = w.ownerM;
    w.advance(MIN); m.subagents = [{ agentId: 'b1', startedAt: w.now }];
    await w.finishTurn();
    const k1 = w.intentsOf()[0];
    expect(w.cosEvents('background-live').map((e) => e.attemptKey)).toEqual([k1.recordKey]);
    const st = w.cosState();
    expect(st.restartsWithoutProgress).toBe(0);
    expect(st.parked).toBe(false);
    expect(w.chainLinks().size).toBe(0);
    expect(Date.parse(st.nextActionAllowedAt!) - Date.parse(String(k1.claimedAt))).toBeLessThanOrEqual(DAY);
  });

  it('R111: a turn opened by the owner\'s message ends with runnable work: held 5 minutes (owner-turn-hold). (a) the owner writes again at minute 3: no wake. (b) nothing happens: the wake at minute 5', async () => {
    const b = mk('R111-b');
    b.ownerSays('please look at the failing test');
    b.advance(2 * MIN); await b.closeTurn();
    const ep = b.episode() as unknown as { ownerTurnHoldUntil?: number; lastTurnEndMs: number };
    expect(ep.ownerTurnHoldUntil).toBe(ep.lastTurnEndMs + 5 * MIN);
    expect(b.ev('owner-turn-hold')).toBe(1);
    expect(b.automated()).toHaveLength(0);
    b.advance(4 * MIN); await b.pass();
    expect(b.automated()).toHaveLength(0);
    b.advance(MIN + 1000); await b.pass();
    expect(b.automated()).toHaveLength(1);
    const a = mk('R111-a');
    a.ownerSays('please look at the failing test');
    a.advance(2 * MIN); await a.closeTurn();
    a.advance(3 * MIN); a.ownerSays('one more thing about it'); // a new turn opens
    a.advance(2 * MIN + 1000); await a.pass();
    a.advance(MIN); await a.pass();
    expect(a.automated()).toHaveLength(0);
  });

  it('R112 (server side): when the server returns, the stopgap\'s wake goes through stopgap-wake with source stopgap, one reservation at a time; parked or owner-paused projects are refused', async () => {
    // The script half (no send and no key press while the server is unreachable, whatever mode it last saw; the alarm
    // note) is covered by the Echo-home diff.
    const w = mk('R112');
    w.lease = 'nobody';
    w.ownerM.pane.mode = 'hold';
    await w.turn('start of work');
    const s1 = await w.route('post', `/work/projects/${KEY}/momentum/stopgap-wake`, { action: 'wake', seq: 1 });
    expect(s1.status).toBe(200);
    expect(cur(w)).toMatchObject({ source: 'stopgap', deliveryId: s1.body.deliveryId });
    const s2 = await w.route('post', `/work/projects/${KEY}/momentum/stopgap-wake`, { action: 'wake', seq: 2 });
    expect(s2.body.error).toBe('momentum-outstanding');
    w.paused = true;
    expect((await w.route('post', `/work/projects/${KEY}/momentum/stopgap-wake`, { action: 'wake', seq: 3 })).body.error).toBe('paused');
    w.paused = false; w.parked = true;
    expect((await w.stopgap('wake')).body.error).toBe('parked');
    expect(w.automated()).toHaveLength(1);
  });

  it('R113: W1 and the owner\'s text share the box (no exact match): before the respawn the owner\'s pending message is re-queued; a consumed queued_command message is not; the new pane receives M2 only, W1 ends cancelled', async () => {
    const w = mk('R113');
    const m = w.ownerM;
    m.pane.mode = 'hold';
    await w.turn('start of work');
    const w1 = lastWake(w);
    inbound('M0: what is the status?', 'msg-m0'); w.openTurn(m, 'M0: what is the status?'); // an owner-opened turn
    w.advance(MIN);
    inbound('M1: and the CI run?', 'msg-m1');
    w.raw({ type: 'attachment', sessionId: m.claudeSessionId, uuid: crypto.randomUUID(), timestamp: iso(w), attachment: { type: 'queued_command', prompt: 'M1: and the CI run?' } }); // consumed in this turn
    await w.finishTurn();
    w.ownerSays('M2: also check the deploy', 'msg-m2'); // lands in the box beside W1
    expect(m.pane.box).toContain(`[momentum-wake ${w1}]`);
    expect(m.pane.box).toContain('M2:');
    m.pane.escalationFinished = true;
    await w.guard();
    expect(w.log.some((l) => l.type === 'respawn')).toBe(true);
    expect(w.requeued.map((q) => q.messageId.split(':respawn:')[0])).toEqual(['msg-m2']);
    const mark = w.ownerM.pane.typed.length;
    w.deliverRequeued();
    const fresh = w.ownerM.pane.typed.slice(mark).map((t) => t.text);
    expect(fresh).toEqual(['M2: also check the deploy']);
    await w.finishTurn(); // M2's turn in the new pane
    await w.twoReads();
    expect(cur(w)).toMatchObject({ deliveryId: w1, state: 'cancelled' });
  });

  it('R114: a delivered W1 whose turn end was skipped after five tries (scan unknown): (a) gate closed, two idle cleared reads, an empty queue and capture through the sampled offset end it outcome-unknown with no respawn, and the binding switches to s7; (b) gate open, the intent settles uncertain and W2 goes out under the backoff', async () => {
    const skip = async (w: S10World) => { w.refuse.set('wake-receipt', 5); await w.finishTurn(); for (let i = 0; i < 4; i++) await w.drain(); };
    const a = mk('R114-a');
    await a.turn('start of work');
    await skip(a);
    a.gate = false;
    await a.twoReads();
    expect(cur(a)?.state).toBe('outcome-unknown');
    expect(a.log.some((l) => l.type === 'respawn')).toBe(false);
    await a.guard();
    expect(a.ownerM.rt.ledger.mode(KEY)).toBe('s7');
    const b = mk('R114-b');
    await b.turn('start of work');
    const w1 = lastWake(b);
    const e0 = episodeOf(b, w1);
    await skip(b);
    await b.twoReads();
    expect(cur(b)?.state).toBe('outcome-unknown');
    await b.pass();
    expect(b.intent(w1)).toMatchObject({ state: 'uncertain', reason: 'outcome-unknown' });
    await toNextAction(b);
    const w2 = wakeIntentId(e0, 2);
    expect(lastWake(b)).toBe(w2);
    await b.finishTurn();
    expect(cur(b)).toMatchObject({ deliveryId: w2, state: 'consumed' });
    const st = b.ownerM.rt.stallsFor(KEY)!;
    expect(st.unansweredAt30.unanswered).toBeGreaterThan(0);
    expect(st.outcomeUnknown).toBeGreaterThan(0);
  });

  it('R115: the chain window\'s ordered evidence: a new in-window change writes a chain-link; a change after turnEndAt, a missing baseline, a change before delivering+ε, or one in the skew band does not; a change already in the baseline is none', async () => {
    // In the window: a chain link.
    const a = mk('R115-a');
    await a.turn('start of work');
    await a.finishTurn({ progress: true });
    expect(a.chainLinks().size).toBe(1);
    // A CI run completes after the Stop but before the queue drains: event time after turnEndAt, chain-order-unknown.
    const b = mk('R115-b');
    await b.turn('start of work');
    b.advance(2 * MIN);
    await b.closeTurn({ drain: false });
    b.advance(10_000); b.progress();
    await b.drain();
    expect(b.chainLinks().size).toBe(0);
    expect(b.ev('chain-order-unknown')).toBe(1);
    expect(b.cosState().allowedBy).not.toBe('chain');
    // The baseline read failed (or the delivery was adopted after a takeover): no baseline, chain-order-unknown.
    const c = mk('R115-c');
    c.lease = 'nobody';
    await c.turn('start of work');
    const fp = c.sources['ci-run:777'].fp;
    c.sources['ci-run:777'] = { fp: null, eventAt: null };
    c.lease = 'm-a'; await c.pass();
    expect(cur(c)?.baseline).toBeNull();
    c.sources['ci-run:777'] = { fp, eventAt: null };
    await c.finishTurn({ progress: true });
    expect(c.chainLinks().size).toBe(0);
    expect(c.ev('chain-order-unknown')).toBe(1);
    // The window's edges, on one delivery at t=0 and a turn end at t=10 minutes (ε = 30 s).
    const ev = (eventAt: number, o: { kind?: 'new-turn' | 'queued-mid-turn'; markerAt?: number; baseline?: Record<string, string> } = {}) => chainEvidence({
      baseline: o.baseline ?? { 'ci-run:777': 'v0' }, current: new Map([['ci-run:777', 'v1']]), eventAt: new Map([['ci-run:777', eventAt]]),
      deliveringAt: 0, markerAt: o.markerAt ?? 0, kind: o.kind ?? 'new-turn', turnEndAt: 10 * MIN, skewMs: 30_000,
    });
    expect(ev(10_000)).toBe('chain-order-unknown'); // a CI run between the baseline read and delivering + ε
    expect(ev(10 * MIN - 10_000)).toBe('chain-order-unknown'); // a commit 10 s before turnEndAt: the skew band
    expect(ev(2 * MIN)).toBe('chain'); // 2 min after delivering, well before turnEndAt
    expect(ev(2 * MIN, { kind: 'queued-mid-turn', markerAt: 3 * MIN })).toBe('chain-order-unknown'); // before the queued marker
    expect(ev(4 * MIN, { kind: 'queued-mid-turn', markerAt: 3 * MIN })).toBe('chain');
    expect(ev(4 * MIN, { kind: 'queued-mid-turn', markerAt: 3 * MIN, baseline: { 'ci-run:777': 'v1' } })).toBe('no-change'); // already in the baseline
  });

  it('R116: the stopgap read the binding as s7; the owner promotes it to s10 and delivers W1; the stopgap\'s wake and Enter arrive at stopgap-wake and are refused; one automated send, no stopgap keystroke', async () => {
    const w = mk('R116');
    const before = await w.route('get', '/work/projects/momentum/enrolled');
    expect(before.body.bindings).toEqual([{ key: KEY, mode: 's7' }]);
    w.ownerM.pane.mode = 'hold';
    await w.turn('start of work');
    expect(w.ownerM.rt.ledger.mode(KEY)).toBe('s10');
    const sw = await w.route('post', `/work/projects/${KEY}/momentum/stopgap-wake`, { action: 'wake', seq: 1 });
    const se = await w.route('post', `/work/projects/${KEY}/momentum/stopgap-wake`, { action: 'enter', seq: 2 });
    expect(sw.body.error).toBe('momentum-outstanding');
    expect(se.body.error).toBe('key-press-refused');
    expect(automatedRows(w.ownerM)).toHaveLength(1);
    expect(w.ownerM.pane.keys).toEqual([]);
  });

  it('R117: the Codex poller is stalled with W1\'s task_complete unread: two idle cleared reads and an empty queue, but the sampled rollout end is past the cursor, so W1 is not cancelled; the resumed poller\'s receipt consumes it', async () => {
    const w = mk('R117', { framework: 'codex-cli' });
    await w.turn('start of work');
    const w1 = lastWake(w);
    const e0 = episodeOf(w, w1);
    w.advance(2 * MIN);
    await w.closeTurn({ poll: false, drain: false });
    await w.twoReads();
    expect(cur(w)?.state).toBe('delivered');
    await w.drain();
    expect(cur(w)).toMatchObject({ deliveryId: w1, state: 'consumed' });
    expect(w.latestWakeFor(e0)).toMatchObject({ attempt: 1, state: 'turn-started' });
  });

  it('R118: a persistent background shell holds the first Stop once and the wake goes out at the bound; later Stops do not hold; a woken turn that ended with it live writes background-live, then background-live-void, and the attempt counts again', async () => {
    const w = mk('R118');
    const m = w.ownerM;
    w.openTurn(m, 'start the dev server and keep going'); w.advance(MIN);
    w.raw(BG_TOOL_USE(w)); w.advance(MIN);
    await w.closeTurn();
    expect((w.episode() as unknown as { backgroundHold?: { kind: string } }).backgroundHold?.kind).toBe('background-task');
    w.advance(58 * MIN); await w.pass();
    expect(w.automated()).toHaveLength(0);
    w.advance(3 * MIN); await w.pass(); await w.pass();
    expect(w.automated()).toHaveLength(1); // at the bound
    await w.finishTurn(); // W1's turn ends with the shell still live: no hold at this later Stop
    expect((w.episode() as unknown as { backgroundHold?: unknown }).backgroundHold).toBeUndefined();
    // A woken turn that started it and ended with it live.
    const v = mk('R118-woken');
    await v.turn('start of work');
    v.advance(MIN); v.raw(BG_TOOL_USE(v));
    await v.finishTurn();
    const k1 = String(v.intentsOf()[0].recordKey);
    expect(v.cosEvents('background-live').map((e) => e.attemptKey)).toEqual([k1]);
    expect(v.cosState().restartsWithoutProgress).toBe(0);
    v.advance(HOUR + MIN); await v.pass(); await v.pass();
    expect(v.cosEvents('background-live-void').map((e) => e.attemptKey)).toEqual([k1]);
    expect(v.cosState().restartsWithoutProgress).toBe(1);
  });

  it('R119: the gate closes with W1 delivered, the composer empty and the session idle, then the rollout is lost for good: after 3 read-spacings held-unresolved (capture-unavailable), owner messages re-enqueued under derived ids, a respawn, W1 outcome-unknown and its intent uncertain; the drain finishes, nothing typed twice', async () => {
    const w = mk('R119', { framework: 'codex-cli' });
    const m = w.ownerM;
    m.pane.mode = 'drop';
    await w.turn('start of work');
    const w1 = lastWake(w);
    m.pane.mode = 'auto';
    w.advance(1000);
    inbound('M1: one more thing', 'msg-m1');
    w.gate = false;
    SafeFsExecutor.safeRmSync(m.rolloutPath, { force: true, operation: 'tests/unit/momentum-s10-replay-b.test.ts' });
    await w.guard(); w.advance(3 * MIN); await w.guard(); w.advance(3 * MIN); await w.guard();
    expect(w.log.some((l) => l.type === 'respawn')).toBe(true);
    expect(w.requeued.map((q) => q.messageId)).toEqual([expect.stringMatching(/^msg-m1:respawn:[0-9a-f]+$/)]);
    expect(cur(w)?.state).toBe('outcome-unknown');
    await w.guard();
    expect(m.rt.ledger.mode(KEY)).toBe('s7');
    expect(w.typedCount(w1)).toBe(1);
    w.advance(3 * MIN); await w.pass();
    // The pool gate is closed here (a machine without S10), so `uncertain`, an S10 shape an older peer refuses, is not
    // written: the intent settles `lost` with reason outcome-unknown, paced the same (backoff, never the chain).
    expect(w.intent(w1)).toMatchObject({ state: 'lost', reason: 'outcome-unknown' });
  });

  it('R120: the stopgap\'s list omits P; Momentum then enrolls P, promotes it to s10 and delivers W1; the stopgap\'s wake and Enter go to stopgap-wake and are refused; zero script keystrokes, one automated send', async () => {
    const w = mk('R120', { enroll: false });
    const list = await w.route('get', '/work/projects/momentum/enrolled');
    expect(list.body.keys).toEqual([]);
    w.node();
    w.ownerM.pane.mode = 'hold';
    await w.turn('start of work');
    expect(w.ownerM.rt.ledger.mode(KEY)).toBe('s10');
    const sw = await w.route('post', `/work/projects/${KEY}/momentum/stopgap-wake`, { action: 'wake', seq: 1 });
    const se = await w.route('post', `/work/projects/${KEY}/momentum/stopgap-wake`, { action: 'enter', seq: 2 });
    expect(sw.body.error).toBe('momentum-outstanding');
    expect(se.body.error).toBe('key-press-refused');
    expect(w.ownerM.pane.keys).toEqual([]);
    expect(automatedRows(w.ownerM)).toHaveLength(1);
  });

  it('R121: with the durable inbound queue off, a draining W1 that needs a respawn (present, no exact match) with owner text in the box takes no respawn; held-unresolved, a delivery-stuck request saying the queue is off; no automated nudge; clearing the box by hand settles W1 and the drain finishes', async () => {
    const w = mk('R121', { durableQueue: false });
    const m = w.ownerM;
    m.pane.mode = 'hold';
    await w.turn('start of work');
    w.ownerSays('M1: a note for later', 'msg-m1');
    w.gate = false;
    m.pane.escalationFinished = true;
    await w.guard();
    expect(m.rt.ledger.mode(KEY)).toBe('draining');
    expect(w.log.some((l) => l.type === 'respawn')).toBe(false);
    expect((await w.stopgap('wake')).body.error).toBe('draining');
    expect(w.automated()).toHaveLength(1);
    expect(cur(w)?.heldUnresolved).not.toBeNull();
    // The pool gate is closed, so the delivery-stuck request is not replicated: it is kept on the owning machine and
    // reported there (an older peer would refuse the row).
    expect(w.recs('cos-request').filter((r) => r.cause === 'delivery-stuck')).toHaveLength(0);
    const local = fs.readFileSync(path.join(m.stateDir, 'project-momentum', 'reservations', 'local-repair-requests.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown>);
    expect(local.filter((r) => r.cause === 'delivery-stuck' && r.subCause === 'queue-off' && r.step === 'queue-off')).toHaveLength(1);
    m.pane.box = ''; m.pane.escalationFinished = false; // the repair clears the box by hand
    w.advance(3 * MIN); await w.twoReads();
    expect(cur(w)?.state).toBe('cancelled');
    await w.guard();
    expect(m.rt.ledger.mode(KEY)).toBe('s7');
  });

  it('R122 (server side): an unwatched Codex project whose composer held text: when the server returns, the stopgap\'s Enter goes through stopgap-wake and the intake runs the legacy behaviour (read the composer, press Enter)', async () => {
    // The script half (no key press and no post while the server is unreachable; the alarm note naming the session,
    // machine and idle minutes) is covered by the Echo-home diff.
    const w = mk('R122', { framework: 'codex-cli', enroll: false });
    w.ownerM.pane.box = '[telegram:150870] the owner\'s message, still in the composer';
    const r = await w.route('post', `/work/projects/${KEY}/momentum/stopgap-wake`, { action: 'enter', seq: 1 });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ action: 'enter', pressed: true, key: 'Enter', mode: 's7' });
    expect(w.ownerM.pane.keys).toEqual(['Enter']);
    // An empty composer: read, nothing pressed.
    const e = mk('R122-empty', { framework: 'codex-cli', enroll: false });
    const re = await e.route('post', `/work/projects/${KEY}/momentum/stopgap-wake`, { action: 'enter', seq: 1 });
    expect(re.body).toMatchObject({ pressed: false, mode: 's7' });
    expect(e.ownerM.pane.keys).toEqual([]);
    expect(legacyComposerHoldsText('history\n\n› [telegram:150870] held text\n\n  gpt · /w · Main\n')).toBe(true);
  });
});
