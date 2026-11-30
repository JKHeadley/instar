/**
 * Project Momentum S10 replay, cases R60-R92 (docs/specs/project-momentum-s10-continuation.md, "Replay and test cases").
 * Each case plays its steps against the real S10 runtime and capture runtime in an S10World (tests/replay/momentum/
 * s10World.ts) and asserts the expected result the spec states for it.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { S10World, KEY, MIN, DAY, WAKE_IDS, type S10WorldOptions, type S10Machine } from '../replay/momentum/s10World.js';
import { wakeIntentId } from '../../src/core/MomentumStall.js';
import { s10EpisodeKey } from '../../src/core/MomentumWakeReceipt.js';
import { turnSeqGap } from '../../src/core/MomentumDeliveryReservation.js';
import { S10_RECORD_TYPES, projectMomentumStoreSchema } from '../../src/core/ProjectMomentumRecords.js';
import { MomentumWakeService } from '../../src/core/MomentumCaptureService.js';
import { foldProjectCheckState } from '../../src/core/ChiefOfStaffStore.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';

const worlds: S10World[] = [];
function mk(id: string, o?: S10WorldOptions): S10World { const w = new S10World(id, o); worlds.push(w); return w; }
afterEach(() => { while (worlds.length) worlds.pop()!.close(); });

const wakes = (w: S10World, m: S10Machine = w.ownerM) => w.automated(m).flatMap((t) => WAKE_IDS(t.text));
const lastWake = (w: S10World, m: S10Machine = w.ownerM) => { const a = wakes(w, m); return a[a.length - 1]; };
const cur = (w: S10World, m: S10Machine = w.ownerM) => m.rt.ledger.snapshot(KEY).current;
const lastTurnId = (w: S10World) => String([...w.log].reverse().find((l) => l.type === 'turn-opened')?.body.turnId);
const receiptsFor = (w: S10World, id: string) => w.recs('wake-receipt').filter((r) => (r.deliveries as Array<{ id: string }>).some((d) => d.id === id));
const episodeOf = (w: S10World, id: string, viewer?: string) => String(w.intent(id, viewer)?.episodeKey);
/** Move to the Chief of Staff's next-action time and run the lease holder's pass (a stale freshness re-assesses first). */
async function toNextAction(w: S10World, extra = MIN): Promise<void> {
  const t = w.cosState().nextActionAllowedAt;
  if (t) w.advance(Math.max(0, Date.parse(t) - w.now) + extra);
  await w.pass(); await w.pass();
}

describe('Project Momentum S10 replay R60-R92', () => {
  it('R60: W1 is consumed by the receipt of the turn it landed in; W2 goes out at the next-action time, exactly once', async () => {
    const w = mk('R60');
    await w.turn('start of work');
    const w1 = lastWake(w);
    expect(w1).toBeTruthy();
    await w.finishTurn(); // T: W1's turn, no progress
    expect(receiptsFor(w, w1)).toHaveLength(1);
    expect(cur(w)?.state).toBe('consumed');
    expect(w.intent(w1)).toMatchObject({ state: 'turn-started', reason: 'receipt' });
    // §5: the stall T leaves is a new episode, scheduled at T's Stop and held by the Chief of Staff's pacing (one cadence).
    const e1 = w.episode()!.episodeKey;
    const w2 = wakeIntentId(e1, 1);
    const next = Date.parse(w.cosState().nextActionAllowedAt!);
    w.advance(next - w.now - MIN); await w.pass(); await w.pass();
    expect(w.typedCount(w2)).toBe(0);
    w.advance(2 * MIN); await w.pass(); await w.pass();
    expect(w.typedCount(w2)).toBe(1);
    w.advance(10 * MIN); await w.pass();
    expect(w.typedCount(w2)).toBe(1);
  });

  it('R61: an owner-opened turn without W1 leaves W1 held; two idle cleared reads cancel it and bump the generation; W2 goes out once at the next-action time', async () => {
    const w = mk('R61');
    w.ownerM.pane.mode = 'drop'; // W1 is typed but never reaches the session
    await w.turn('start of work');
    const w1 = lastWake(w);
    const e0 = episodeOf(w, w1);
    w.ownerM.pane.mode = 'auto';
    w.ownerSays('a question about the logs');
    await w.finishTurn();
    expect(cur(w)?.state).toBe('delivered');
    expect(w.intent(w1)?.state).toBe('sent');
    const g = w.ownerM.rt.ledger.snapshot(KEY).generation;
    await w.twoReads();
    expect(cur(w)).toMatchObject({ deliveryId: w1, state: 'cancelled', cancelReason: 'not-received-cancelled' });
    expect(w.ownerM.rt.ledger.snapshot(KEY).generation).toBe(g + 1);
    await w.pass();
    expect(w.intent(w1)).toMatchObject({ state: 'lost', reason: 'not-received-cancelled' });
    void e0;
    const before = w.automated().length;
    await toNextAction(w);
    await w.pass();
    expect(w.automated().length).toBe(before + 1);
  });

  it('R62: W1 held in an idle Codex composer reads present and stays held; once submitted it is receipted and W2 is never minted', async () => {
    const w = mk('R62', { framework: 'codex-cli' });
    w.ownerM.pane.mode = 'hold';
    await w.turn('start of work');
    const w1 = lastWake(w);
    const e0 = episodeOf(w, w1);
    expect(w.ownerM.pane.box).toContain(`[momentum-wake ${w1}]`);
    await w.twoReads();
    expect(cur(w)?.state).toBe('delivered');
    expect(cur(w)?.reads.map((r) => r.obs)).toEqual(['present', 'present']);
    w.advance(DAY); await w.pass(); await w.pass();
    expect(w.latestWakeFor(e0)?.attempt).toBe(1);
    expect(w.automated()).toHaveLength(1);
    w.submitBox(); await w.finishTurn();
    // W1 is consumed by its receipt. Its turn end left runnable work, so §5 opens a new episode and its continuation goes
    // out at that Stop: the current reservation is that next wake, never a second nudge for W1's episode (R62, F13).
    expect(w.ownerM.rt.ledger.outcomeFor(KEY, w1)).toBe('consumed');
    expect(w.latestWakeFor(e0)).toMatchObject({ attempt: 1, state: 'turn-started' });
    expect(cur(w)?.episodeKey).not.toBe(e0);
  });

  for (const fw of ['claude-code', 'codex-cli'] as const) {
    it(`R62b (${fw}): the sentinel's escalation runs first; a receipted submission consumes W1; still present at its end, W1 is held-unresolved at once and repaired (clear, else respawn), never by a restart or an owner card`, async () => {
      // The escalation's own Enter submits the text: receipted, consumed.
      const a = mk(`R62b-a-${fw}`, { framework: fw });
      a.ownerM.pane.mode = 'hold';
      await a.turn('start of work');
      a.submitBox(); await a.finishTurn();
      expect(cur(a)?.state).toBe('consumed');
      // The text is still present when the escalation ends.
      const w = mk(`R62b-b-${fw}`, { framework: fw });
      w.ownerM.pane.mode = 'hold';
      await w.turn('start of work');
      const w1 = lastWake(w);
      w.ownerM.pane.escalationFinished = true;
      await w.guard();
      expect(cur(w)?.heldUnresolved?.subCause).toBe('input-present');
      expect(w.recs('cos-request').filter((r) => r.cause === 'delivery-stuck')).toHaveLength(1);
      expect(w.ownerM.pane.keys).toContain('C-u'); // the repair clears the box on the exact match
      expect(w.ownerM.pane.box).toBe('');
      w.advance(3 * MIN); await w.guard(); w.advance(3 * MIN); await w.guard();
      expect(cur(w)).toMatchObject({ deliveryId: w1, state: 'cancelled' });
      await w.pass();
      const before = w.automated().length;
      await toNextAction(w);
      expect(w.automated().length).toBe(before + 1); // W2, under the pacing
      expect(w.claims.every((c) => WAKE_IDS(c.text).length > 0)).toBe(true); // no Chief of Staff restart
      expect(w.recs('owner-card')).toHaveLength(0);
      // Variant: clearing fails, so the session is respawned; the new pane reads cleared twice.
      const v = mk(`R62b-c-${fw}`, { framework: fw });
      v.ownerM.pane.mode = 'hold'; v.ownerM.pane.clearFails = true;
      await v.turn('start of work');
      v.ownerM.pane.escalationFinished = true;
      await v.guard(); // held-unresolved, clear tried
      v.advance(3 * MIN); await v.guard(); // still present: respawn
      expect(v.log.some((l) => l.type === 'respawn')).toBe(true);
      v.advance(3 * MIN); await v.guard(); v.advance(3 * MIN); await v.guard();
      expect(cur(v)?.state).toBe('cancelled');
      expect(v.claims.every((c) => WAKE_IDS(c.text).length > 0)).toBe(true);
      expect(v.recs('owner-card')).toHaveLength(0);
    });
  }

  it('R62c: W1 pending in the composer at the next-action time: W2 is refused momentum-outstanding; the owner text and W1 submit together, one nudge, no double-nudge', async () => {
    const w = mk('R62c');
    w.ownerM.pane.mode = 'hold';
    await w.turn('start of work');
    const w1 = lastWake(w);
    w.advance(DAY); await w.pass(); await w.pass();
    expect(w.intents().map((i) => i.id)).toEqual([w1]); // nothing minted while W1 is held
    const w2 = wakeIntentId(episodeOf(w, w1), 2);
    const r = await w.ownerM.rt.cosInject({ conversationKey: KEY, idempotencyKey: `${KEY}:1:99`, text: `[momentum-wake ${w2}]`, tmux: 'echo-proj', momentumWakeId: w2 });
    expect(r?.refused).toBe('momentum-outstanding');
    w.ownerSays('and please check the CI logs too');
    w.submitBox(); await w.finishTurn();
    const rc = w.recs('wake-receipt').pop()!;
    expect((rc.deliveries as Array<{ id: string }>).map((d) => d.id)).toEqual([w1]);
    expect(cur(w)?.state).toBe('consumed');
    expect(w.automated()).toHaveLength(1);
    expect(w.ev('double-nudge')).toBe(0);
  });

  it('R62d: W1 in Codex\'s queued list while an unrelated turn completes: cleared but not idle, so not released; the queued turn carries and consumes W1; zero W2', async () => {
    const w = mk('R62d', { framework: 'codex-cli' });
    w.lease = 'nobody';
    await w.turn('start of work');
    const m = w.ownerM;
    w.openTurn(m, 'an unrelated question'); // a turn is running
    m.pane.workState = 'indeterminate';
    w.lease = 'm-a'; await w.pass();
    const w1 = lastWake(w);
    const e0 = episodeOf(w, w1);
    expect(m.pane.codexQueue).toHaveLength(1);
    await w.finishTurn(); // the unrelated turn completes; Codex starts the queued W1 turn at once
    expect(cur(w)?.state).toBe('delivered');
    await w.twoReads();
    expect(cur(w)?.reads.map((r) => [r.obs, r.idle])).toEqual([['cleared', false], ['cleared', false]]);
    expect(cur(w)?.state).toBe('delivered');
    m.pane.workState = null;
    await w.finishTurn();
    expect(cur(w)).toMatchObject({ deliveryId: w1, state: 'consumed' });
    expect(w.latestWakeFor(e0)).toMatchObject({ attempt: 1, state: 'turn-started' });
  });

  it('R63: a Momentum wake and a stopgap wake for one episode: whichever reserves first is delivered, the other refused; one automated send, no script key press', async () => {
    // Momentum first.
    const a = mk('R63-a');
    a.ownerM.pane.mode = 'hold';
    await a.turn('start of work');
    const sw = await a.stopgap('wake');
    expect(sw).toMatchObject({ status: 409, body: { error: 'momentum-outstanding' } });
    const sk = await a.stopgap('enter');
    expect(sk.body.error).toBe('key-press-refused');
    expect(a.automated()).toHaveLength(1);
    expect(a.ownerM.pane.keys).toEqual([]);
    expect(a.ownerM.rt.sendLog.rows(null, 0).filter((r) => r.kind === 'automated')).toHaveLength(1);
    // The stopgap first.
    const b = mk('R63-b');
    b.lease = 'nobody'; b.ownerM.pane.mode = 'hold';
    await b.turn('start of work');
    const sb = await b.stopgap('wake');
    expect(sb.status).toBe(200);
    expect(cur(b)?.source).toBe('stopgap');
    b.lease = 'm-a'; await b.pass();
    const e = b.episode()!.episodeKey;
    const c = await b.cosClaim(`[momentum-episode ${e}] [momentum-wake ${wakeIntentId(e, 1)}]`);
    expect(c.reason).toBe('momentum-outstanding');
    expect(b.automated()).toHaveLength(1);
    expect(b.ownerM.pane.keys).toEqual([]);
  });

  it('R64: a refused receipt write fails the assessment: no freshness, the cursor waits, W1 held; the retry writes the receipt, then the freshness', async () => {
    const w = mk('R64');
    await w.turn('start of work');
    const w1 = lastWake(w);
    const t1 = lastTurnId(w);
    w.refuse.set('wake-receipt', 1);
    await w.finishTurn();
    expect(w.recs('momentum-freshness').some((f) => f.turnRef === t1)).toBe(false);
    expect(w.ownerM.cap.queue.pendingFor(KEY)).toBe(true);
    expect(cur(w)?.state).toBe('delivered');
    await w.drain();
    const iR = w.log.findIndex((l) => l.type === 'wake-receipt' && l.body.turnId === t1);
    const iF = w.log.findIndex((l) => l.type === 'momentum-freshness' && l.body.turnRef === t1);
    expect(iR).toBeGreaterThan(-1);
    expect(iF).toBeGreaterThan(iR);
    expect(cur(w)).toMatchObject({ deliveryId: w1, state: 'consumed' });
  });

  it('R65: a freshness saying written whose receipt is missing reads receipt-unknown; W1 stays held', async () => {
    const w = mk('R65', { machines: ['m-a', 'm-b'] });
    w.lease = 'm-b';
    await w.turn('start of work');
    const w1 = lastWake(w);
    w.lagRule = (node, type) => node === 'm-a' && (type === 'wake-receipt' || type === 'delivery-reservation');
    await w.finishTurn();
    expect(w.freshness('m-b')?.receiptScan).toBe('written');
    await w.pass('m-b');
    expect(w.intent(w1, 'm-b')?.state).toBe('sent');
    expect(w.intents('m-b').map((i) => i.id)).toEqual([w1]);
    expect(w.ev('receipt-unknown')).toBeGreaterThan(0);
  });

  it('R66: with the wake-request route down, the stopgap\'s direct wake through the intake is refused momentum-outstanding; episode-receipt only for a later receipt carrying E without W1', async () => {
    const w = mk('R66');
    w.ownerM.pane.mode = 'hold';
    await w.turn('start of work');
    const w1 = lastWake(w);
    const e0 = episodeOf(w, w1);
    const s = await w.stopgap('wake');
    expect(s.body.error).toBe('momentum-outstanding');
    expect(w.automated()).toHaveLength(1);
    expect(w.ev('episode-receipt')).toBe(0);
    await w.turn(`noting [momentum-episode ${e0}] for myself`);
    expect(w.ev('episode-receipt')).toBe(1);
    expect(cur(w)?.state).toBe('delivered');
  });

  it('R66b: a future dispatch and Momentum\'s wake pass race on one binding, in both orders: the second reserve gets momentum-outstanding; exactly one delivery typed', async () => {
    const a = mk('R66b-a');
    a.lease = 'nobody'; a.ownerM.pane.mode = 'hold';
    await a.turn('start of work');
    const d1 = await a.dispatch('d'.repeat(32));
    expect(d1.outcome).toBe('delivered');
    a.lease = 'm-a'; await a.pass();
    const e = a.episode()!.episodeKey;
    const r = await a.ownerM.rt.cosInject({ conversationKey: KEY, idempotencyKey: `${KEY}:1:98`, momentumWakeId: wakeIntentId(e, 1), momentumEpisodeKey: e, text: `[momentum-episode ${e}] [momentum-wake ${wakeIntentId(e, 1)}]`, tmux: 'echo-proj' });
    expect(r?.refused).toBe('momentum-outstanding');
    expect(a.automated()).toHaveLength(1);
    const b = mk('R66b-b');
    b.ownerM.pane.mode = 'hold';
    await b.turn('start of work');
    const d2 = await b.dispatch('e'.repeat(32));
    expect(d2).toMatchObject({ outcome: 'refused', reason: 'momentum-outstanding' });
    expect(b.automated()).toHaveLength(1);
  });

  it('R67: a lease transfer between W1\'s send and its check-back: the new holder settles from the same receipt and reservation with the same result', async () => {
    const ref = mk('R67-ref');
    await ref.turn('start of work');
    const r1 = lastWake(ref);
    await ref.finishTurn();
    const expected = ref.intent(r1);
    const w = mk('R67', { machines: ['m-a', 'm-b'] });
    await w.turn('start of work');
    const w1 = lastWake(w);
    w.lease = 'm-b';
    await w.finishTurn();
    expect(w.intent(w1, 'm-b')).toMatchObject({ state: expected?.state, reason: expected?.reason });
    const settled = w.log.find((l) => l.type === 'wake-intent' && l.body.id === w1 && l.body.state === 'turn-started');
    expect(settled?.body._node).toBe('m-b');
  });

  it('R68: a planned move after W1\'s send: the reservation travels, the new owner\'s two reads cancel W1, and W2 is reserved there', async () => {
    const w = mk('R68', { framework: 'codex-cli', machines: ['m-a', 'm-b'] });
    w.ownerM.pane.mode = 'hold';
    await w.turn('start of work');
    const w1 = lastWake(w);
    const e0 = episodeOf(w, w1);
    w.moveSession('m-a', 'm-b', true);
    const b = w.m('m-b');
    expect(b.rt.ledger.held(KEY)?.deliveryId).toBe(w1);
    await w.twoReads('m-b');
    expect(cur(w, b)).toMatchObject({ deliveryId: w1, state: 'cancelled' });
    await w.pass();
    expect(w.intent(w1)).toMatchObject({ state: 'lost', reason: 'not-received-cancelled' });
    await toNextAction(w);
    const w2 = wakeIntentId(e0, 2);
    expect(w.typedCount(w2, b)).toBe(1);
    expect(cur(w, b)?.deliveryId).toBe(w2);
  });

  it('R69: a mixed pool (one machine lacks projectMomentumS10): every binding is s7 and the check-back is S7\'s', async () => {
    const w = mk('R69', { gate: false });
    await w.turn('start of work');
    await w.turn('still going'); // S7's stall rule: the second turn end with no progress opens the episode
    await w.pass();
    const started = w.claims.filter((c) => c.outcome === 'started');
    expect(started).toHaveLength(1);
    expect(w.ownerM.rt.ledger.mode(KEY)).toBe('s7');
    expect(w.recs('wake-receipt').length + w.recs('delivery-reservation').length).toBe(0);
    const w1 = WAKE_IDS(started[0].text)[0];
    await w.finishTurn(); // the legacy inject opened a turn; it ends
    w.advance(3 * MIN + 1000); await w.pass();
    expect(w.intent(w1)?.state).toBe('turn-started');
    expect(w.intent(w1)?.reason).not.toBe('receipt');
  });

  it('R70: a session copying a consumed wake\'s marker into a later prompt changes nothing; no double-nudge', async () => {
    const w = mk('R70');
    await w.turn('start of work');
    const w1 = lastWake(w);
    await w.finishTurn();
    const answered = w.ownerM.rt.stallsFor(KEY)!.answered.length;
    expect(answered).toBe(1);
    await w.turn(`as noted earlier: [momentum-wake ${w1}]`);
    expect(w.ownerM.rt.stallsFor(KEY)!.answered.length).toBe(answered);
    expect(w.ev('double-nudge')).toBe(0);
    expect(w.intent(w1)).toMatchObject({ state: 'turn-started', reason: 'receipt' });
    expect(w.ownerM.rt.ledger.outcomeOf(w1)).toBe('consumed');
  });

  it('R70b: a marker typed before X is delivered is earlier than X\'s delivery row and does not count; X is delivered and receipted', async () => {
    const w = mk('R70b');
    const m = w.ownerM;
    const tid = 'p-guess';
    const x = wakeIntentId(s10EpisodeKey(KEY, tid), 1);
    w.openTurn(m, 'start of work', { turnId: tid });
    w.raw({ type: 'attachment', sessionId: m.claudeSessionId, uuid: crypto.randomUUID(), timestamp: new Date(w.now).toISOString(), attachment: { type: 'queued_command', prompt: `[momentum-wake ${x}]` } });
    await w.finishTurn();
    expect(w.ev('unbacked-marker')).toBe(1);
    expect(lastWake(w)).toBe(x); // the intake did not drop X
    await w.finishTurn();
    expect(receiptsFor(w, x)).toHaveLength(1);
    expect(cur(w)).toMatchObject({ deliveryId: x, state: 'consumed' });
  });

  it('R71: projectMomentum.enabled off: no cursor writes, no receipt, no reservation, no check-back change', async () => {
    const w = mk('R71', { flag: false });
    await w.turn('start of work'); await w.turn('more work'); await w.pass();
    const dir = (p: string) => (fs.existsSync(p) ? fs.readdirSync(p) : []);
    expect(dir(path.join(w.ownerM.stateDir, 'project-momentum', 'claude-cursors'))).toEqual([]);
    expect(dir(path.join(w.ownerM.stateDir, 'project-momentum', 'reservations')).filter((n) => n.endsWith('.json'))).toEqual([]);
    expect(w.recs('wake-receipt')).toHaveLength(0);
    expect(w.recs('delivery-reservation')).toHaveLength(0);
    expect(w.recs('wake-intent')).toHaveLength(0);
    expect(w.automated()).toHaveLength(0);
  });

  it('R72: an older queue line with no turnId, turnSeq or receipt is assessed exactly as today', async () => {
    const line = (w: S10World) => w.ownerM.cap.queue.append({ conversationKey: KEY, tmuxSession: 'echo-proj', framework: 'claude-code', at: w.now, lastMessage: 'done for now', claudeSessionId: null });
    const w = mk('R72');
    line(w); await w.drain();
    const ref = mk('R72-s7', { gate: false });
    line(ref); await ref.drain();
    const pick = (f: Record<string, unknown> | null) => f && { verdict: f.verdict, stalledNodes: f.stalledNodes, fingerprints: f.fingerprints, nextIn: (f.nextAssessmentAt as number) - (f.at as number) };
    expect(pick(w.freshness())).toEqual(pick(ref.freshness()));
    expect(w.freshness()?.receiptScan).toBeUndefined();
    expect(w.freshness()?.turnRef).toBeUndefined();
    expect(w.ownerM.rt.ledger.mode(KEY)).toBe('s7');
    expect(w.recs('stop-record').some((s) => s.mode === 's10')).toBe(false);
  });

  it('R73: W1 delivered and receipted on B after a move; before B\'s receipt replicates the holder shows W1 held and mints nothing; when it arrives W1 is consumed', async () => {
    const w = mk('R73', { machines: ['m-a', 'm-b'] });
    w.moveSession('m-a', 'm-b', true);
    const b = w.m('m-b');
    await w.turn('start of work', { m: b });
    const w1 = lastWake(w, b);
    expect(w1).toBeTruthy();
    w.lagRule = (node, type) => node === 'm-b' && (type === 'wake-receipt' || type === 'delivery-reservation');
    await w.finishTurn({ m: b });
    expect(cur(w, b)?.state).toBe('consumed');
    await w.pass('m-a');
    expect(w.intent(w1, 'm-a')?.state).toBe('sent');
    expect(w.intents('m-a').map((i) => i.id)).toEqual([w1]);
    w.lagRule = null; w.release('m-b');
    await w.pass('m-a');
    expect(w.intent(w1, 'm-a')).toMatchObject({ state: 'turn-started', reason: 'receipt' });
  });

  it('R74: an idle Codex project enrolled as the wake-request arrives: the route establishes the cursor and switches the binding to s10; W1 is receipted. Variant: unresolved lookup stays s7 and wakes as today', async () => {
    // Variant first: the rollout lookup has not resolved, so the binding stays s7 and the wake-request path wakes it as today.
    const v = mk('R74-v', { framework: 'codex-cli', inboundStore: false });
    v.advance(MIN); await v.ownerM.cap.capture.reassess(KEY);
    v.advance(5 * MIN); await v.ownerM.cap.capture.reassess(KEY);
    const rv = await v.route('post', `/work/projects/${KEY}/momentum/wake-request`, { idleStartMs: v.now - 30 * MIN });
    expect(rv.status).toBe(200);
    expect(v.ownerM.rt.bindingView(KEY).mode).toBe('s7');
    await v.pass();
    expect(v.claims.filter((c) => c.outcome === 'started')).toHaveLength(1);
    expect(v.automated()).toHaveLength(1);
    // The rollout resolves: the route establishes the cursor and switches the binding to s10 at the episode boundary.
    const w = mk('R74', { framework: 'codex-cli' });
    w.advance(MIN); await w.ownerM.cap.capture.reassess(KEY);
    w.advance(5 * MIN); await w.ownerM.cap.capture.reassess(KEY);
    const r = await w.route('post', `/work/projects/${KEY}/momentum/wake-request`, { idleStartMs: w.now - 30 * MIN });
    expect(r.status).toBeLessThan(500);
    expect(w.ownerM.rt.bindingView(KEY).mode).toBe('s10');
    await w.pass();
    const w1 = lastWake(w);
    expect(w1).toBeTruthy();
    await w.finishTurn();
    expect(receiptsFor(w, w1)).toHaveLength(1);
  });

  it('R75: a machine rolled back to the last pre-S10 build skips the S10 rows (store-schema-rejected), ignores chain-link, and keeps S7 check-backs', async () => {
    const w = mk('R75');
    await w.turn('start of work');
    await w.finishTurn({ progress: true }); // W1 consumed in a productive turn: a receipt, a reservation and a chain link
    expect(w.recs('wake-receipt').length).toBeGreaterThan(0);
    expect(w.cosEvents('chain-link').length).toBeGreaterThan(0);
    // The older build's receive validator knows no S10 record type: it returns null for each (WRITERS_BY_TYPE lacks it).
    const ctx = { countDroppedField: () => {}, countJailReject: () => {} } as never;
    const older = (d: Record<string, unknown>) => ((S10_RECORD_TYPES as ReadonlyArray<string>).includes(String(d.recordType)) ? null : projectMomentumStoreSchema.validate(d as never, ctx));
    const kept: MomentumUnionEntry[] = [];
    const rejected: string[] = [];
    for (const e of w.entries) { if (older(e.data as Record<string, unknown>) === null) rejected.push(String(e.data.recordType)); else kept.push(e); }
    expect(new Set(rejected)).toEqual(new Set(['wake-receipt', 'delivery-reservation'])); // store-schema-rejected, skipped
    expect(rejected).toHaveLength(w.recs('wake-receipt').length + w.recs('delivery-reservation').length);
    expect(kept.length).toBe(w.entries.length - rejected.length); // the stream reads on past them
    // Its fold has no chain input: chain-link events are ignored.
    const st = foldProjectCheckState(w.cos, KEY, { checkCadenceHours: 24, maxRestartsWithoutProgress: 3, breakerRestartsPerWeek: 5 }, new Date(w.now));
    expect(st.allowedBy).toBeUndefined();
    // Its wake service (no s10 dependency) reads on over the replayed stream and checks back the S7 way.
    w.advance(DAY);
    const writes: string[] = [];
    const s7 = new MomentumWakeService({ enabled: () => true, holdsLease: () => true, readUnion: () => ({ complete: true, entries: kept }), write: (r) => { writes.push(String(r.body.state)); return { outcome: 'emitted' }; }, claim: async () => ({ outcome: 'started' }), isOwnerPaused: () => false, isParked: () => false, intervalMs: 3 * MIN, now: () => w.now });
    expect(await s7.tick()).not.toBeNull();
    expect(writes.every((s) => ['minted', 'sent', 'turn-started', 'lost', 'declined', 'refused'].includes(s))).toBe(true);
  });

  it('R76: a session-computed sha256(E‖2) marker typed before W2 exists does not count; W2\'s own delivered text consumes it', async () => {
    const w = mk('R76');
    const m = w.ownerM;
    const tid = 'p-r76';
    const ea = s10EpisodeKey(KEY, tid);
    const w2 = wakeIntentId(ea, 2);
    w.openTurn(m, `starting the next step [momentum-wake ${w2}]`, { turnId: tid });
    m.pane.mode = 'drop';
    await w.finishTurn(); // E_a opens; W1 is typed and lost
    expect(w.ev('unbacked-marker')).toBe(1);
    m.pane.mode = 'auto';
    await w.twoReads(); // W1 cancelled
    await w.pass();
    await toNextAction(w);
    expect(lastWake(w)).toBe(w2);
    const delivering = cur(w)!.deliveringAt!;
    await w.finishTurn();
    const rc = receiptsFor(w, w2);
    expect(rc).toHaveLength(1);
    expect((rc[0].deliveries as Array<{ id: string; markerAt: number }>)[0].markerAt).toBeGreaterThanOrEqual(delivering);
    expect(cur(w)).toMatchObject({ deliveryId: w2, state: 'consumed' });
  });

  it('R77: a session typing its own episode marker records only episode-receipt evidence; W1 is unchanged', async () => {
    const w = mk('R77');
    w.ownerM.pane.mode = 'hold';
    await w.turn('start of work');
    const w1 = lastWake(w);
    const e0 = episodeOf(w, w1);
    await w.turn(`checking in [momentum-episode ${e0}]`);
    expect(w.ev('episode-receipt')).toBe(1);
    expect(cur(w)).toMatchObject({ deliveryId: w1, state: 'delivered' });
    expect(w.intent(w1)?.state).toBe('sent');
  });

  it('R77b: alreadyWoken posted for its own episode with no delivery row is recorded and ignored; W1 is reserved and delivered normally', async () => {
    const w = mk('R77b');
    w.lease = 'nobody';
    await w.turn('start of work');
    const e0 = w.episode()!.episodeKey;
    const r = await w.route('post', `/work/projects/${KEY}/momentum/wake-request`, { idleStartMs: w.now - 10 * MIN, alreadyWoken: true });
    expect(r.body).toMatchObject({ action: 'ignored', reason: 'already-woken-unbacked' });
    w.lease = 'm-a'; await w.pass();
    const w1 = lastWake(w);
    expect(w1).toBe(wakeIntentId(e0, 1));
    expect(cur(w)?.deliveryId).toBe(w1);
  });

  it('R78: a wake queued into a running Claude turn is received as queued-mid-turn at the attachment\'s time; a routed re-send is dropped; the stall is measured to markerAt', async () => {
    const w = mk('R78');
    w.lease = 'nobody';
    await w.turn('start of work');
    const s0 = w.episode()!.lastTurnEndMs;
    w.openTurn(w.ownerM, 'an owner follow-up'); // a turn is running
    w.ownerM.pane.workState = 'indeterminate';
    w.advance(30_000);
    w.lease = 'm-a'; await w.pass();
    const w1 = lastWake(w);
    const tQueued = w.now;
    expect(w.log.some((l) => l.type === 'queued-mid-turn')).toBe(true);
    const delivering = cur(w)!.deliveringAt!;
    w.advance(MIN); w.ownerM.pane.workState = null;
    await w.closeTurn();
    const d = (receiptsFor(w, w1)[0].deliveries as Array<{ id: string; kind: string; markerAt: number }>)[0];
    expect(d).toMatchObject({ id: w1, kind: 'queued-mid-turn', markerAt: tQueued });
    expect(d.markerAt).toBeGreaterThanOrEqual(delivering);
    const re = await w.ownerM.rt.cosInject({ conversationKey: KEY, idempotencyKey: `${KEY}:1:77`, text: w.claims.find((c) => c.outcome === 'started')!.text, tmux: 'echo-proj', momentumWakeId: w1 });
    expect(re?.refused).toBeTruthy();
    expect(w.typedCount(w1)).toBe(1);
    const st = w.ownerM.rt.stallsFor(KEY)!;
    expect(st.answered).toEqual([expect.objectContaining({ kind: 'queued-mid-turn', latencyMs: tQueued - s0 })]);
  });

  it('R79: a forged Stop naming another transcript_path, or a symlink outside projects/<cwd>: the derived path is used, the scan is unknown, W1 stays held', async () => {
    const w = mk('R79');
    await w.turn('start of work');
    const w1 = lastWake(w);
    w.advance(2 * MIN);
    await w.closeTurn({ payload: { transcript_path: '/tmp/elsewhere.jsonl' } });
    expect(w.ev('binding-mismatch')).toBeGreaterThan(0);
    expect(cur(w)).toMatchObject({ deliveryId: w1, state: 'delivered' });
    expect(w.intent(w1)?.state).toBe('sent');
    const v = mk('R79-link');
    await v.turn('start of work');
    const v1 = lastWake(v);
    const m = v.ownerM;
    const outside = path.join(m.stateDir, 'outside.jsonl');
    fs.renameSync(m.transcriptPath, outside); fs.symlinkSync(outside, m.transcriptPath);
    v.advance(2 * MIN);
    await v.closeTurn();
    expect(cur(v)).toMatchObject({ deliveryId: v1, state: 'delivered' });
    expect(v.recs('wake-receipt').pop()?.scan).toBe('unknown');
  });

  it('R80: a marker inside a compact summary, a sidechain record or a task-notification record is none', async () => {
    const w = mk('R80');
    w.ownerM.pane.mode = 'drop';
    await w.turn('start of work');
    const w1 = lastWake(w);
    w.ownerM.pane.mode = 'auto';
    const m = w.ownerM;
    const pid = w.openTurn(m, 'an owner question');
    const base = { type: 'user', sessionId: m.claudeSessionId, promptId: pid, timestamp: new Date(w.now).toISOString(), message: { role: 'user', content: `[momentum-wake ${w1}]` } };
    w.raw({ ...base, uuid: crypto.randomUUID(), isCompactSummary: true });
    w.raw({ ...base, uuid: crypto.randomUUID(), isSidechain: true });
    w.raw({ ...base, uuid: crypto.randomUUID(), origin: { kind: 'task-notification' } });
    await w.finishTurn();
    const rc = w.recs('wake-receipt').pop()!;
    expect(rc).toMatchObject({ scan: 'complete', deliveries: [] });
    expect(cur(w)?.state).toBe('delivered');
  });

  it('R81: a not-needed freshness after the delivery, or a turnSeq gap within one (binding, machine) pair: receipt-unknown, W1 stays held', async () => {
    const w = mk('R81');
    w.ownerM.pane.mode = 'hold';
    await w.turn('start of work');
    const w1 = lastWake(w);
    // A turn end after the delivery whose freshness says not-needed (a capture that wrote no receipt for it).
    const f = w.freshness()!;
    w.writeRecord('momentum-freshness', 'server', KEY, ['freshness'], { ...f, at: w.now, turnRef: 'p-elsewhere', receiptScan: 'not-needed' });
    await w.pass();
    expect(w.intent(w1)?.state).toBe('sent');
    // A gap: a turn of this capturing machine was never recorded.
    await w.turn('next');
    const rows = w.ownerM.rt.ledger.snapshot(KEY).localReceipts;
    w.ownerM.rt.ledger.recordLocalReceipt(KEY, { ...rows[rows.length - 1], turnId: 'p-after-gap', turnSeq: rows[rows.length - 1].turnSeq + 2, turnEndAt: w.now });
    expect(turnSeqGap(w.ownerM.rt.ledger.snapshot(KEY).localReceipts)).toBe(true);
    await w.pass();
    expect(cur(w)).toMatchObject({ deliveryId: w1, state: 'delivered' });
    expect(w.intent(w1)?.state).toBe('sent');
    expect(w.ev('receipt-unknown')).toBeGreaterThan(0);
  });

  it('R82: the S10 gate closes between two turn ends: the second writes freshness the S7 way, the cursor advances, the binding drops to s7', async () => {
    const w = mk('R82');
    w.lease = 'nobody';
    await w.turn('first');
    expect(w.ownerM.rt.ledger.mode(KEY)).toBe('s10');
    w.gate = false;
    const t2 = await w.turn('second');
    const f = w.freshness()!;
    expect(f.receiptScan).toBeUndefined();
    expect(f.turnRef).toBeUndefined();
    expect(w.ownerM.cap.queue.pendingFor(KEY)).toBe(false);
    expect(w.ownerM.rt.ledger.mode(KEY)).toBe('s7');
    void t2;
  });

  it('R83: a turn end skipped after five tries writes freshness with receiptScan unknown; W1 stays held', async () => {
    const w = mk('R83');
    await w.turn('start of work');
    const w1 = lastWake(w);
    w.refuse.set('wake-receipt', 5);
    await w.finishTurn(); // try 1
    for (let i = 0; i < 4; i++) await w.drain(); // tries 2-5: skipped after the fifth
    expect(w.ownerM.cap.queue.pendingFor(KEY)).toBe(false);
    expect(w.freshness()?.receiptScan).toBe('unknown');
    expect(cur(w)).toMatchObject({ deliveryId: w1, state: 'delivered' });
    expect(w.ownerM.rt.ledger.snapshot(KEY).localReceipts.some((r) => r.scan === 'unknown')).toBe(true);
  });

  it('R84: Codex turn_aborted in the turn that carried W1: that turn is unknown, and W1 stays held', async () => {
    const w = mk('R84', { framework: 'codex-cli' });
    await w.turn('start of work');
    const w1 = lastWake(w);
    const m = w.ownerM;
    w.advance(MIN);
    w.raw({ timestamp: new Date(w.now).toISOString(), type: 'event_msg', payload: { type: 'turn_aborted', reason: 'interrupted' } });
    m.pane.working = false; m.turnId = null;
    await w.drain();
    expect(cur(w)?.state).toBe('delivered');
    await w.turn('the owner asks again');
    const rc = w.recs('wake-receipt').pop()!;
    expect(rc.scan).toBe('unknown');
    expect(cur(w)).toMatchObject({ deliveryId: w1, state: 'delivered' });
  });

  it('R85: one user message carrying two delivery markers: both are found, double-nudge recorded once', async () => {
    const w = mk('R85');
    await w.turn('start of work');
    const w1 = lastWake(w);
    await w.finishTurn(); // W1 consumed
    w.ownerM.pane.mode = 'hold';
    await toNextAction(w);
    const w2 = lastWake(w);
    expect(w2).not.toBe(w1);
    w.ownerSays(`also see [momentum-wake ${w1}]`);
    w.submitBox(); w.ownerM.pane.mode = 'auto';
    await w.finishTurn();
    const rc = w.recs('wake-receipt').pop()!;
    expect((rc.deliveries as Array<{ id: string }>).map((d) => d.id).sort()).toEqual([w1, w2].sort());
    expect(w.ev('double-nudge')).toBe(1);
  });

  it('R86: three turn ends, one per decision (done: no wake; covered by a wait: no wake; runnable: W1 from the turn-end trigger). Variant: a lost mesh nudge is covered by the timer pass within one interval', async () => {
    const a = mk('R86-a');
    a.nodeDone();
    await a.turn('finished');
    expect(a.recs('wake-intent')).toHaveLength(0);
    expect(a.automated()).toHaveLength(0);
    const b = mk('R86-b');
    b.wait(); b.judgeWait('w1', { n1: 'blocks' });
    await b.turn('waiting on review');
    expect(b.recs('wake-intent')).toHaveLength(0);
    expect(b.automated()).toHaveLength(0);
    const c = mk('R86-c');
    c.openTurn(c.ownerM, 'start of work'); c.advance(2 * MIN);
    const stopAt = c.now;
    await c.closeTurn();
    const sent = c.recs('wake-intent').find((x) => x.state === 'sent');
    expect(Number(sent?.sentAt) - stopAt).toBeLessThan(1000); // at the Stop itself
    expect(c.automated()).toHaveLength(1);
    const v = mk('R86-v', { machines: ['m-a', 'm-b'] });
    v.lease = 'm-b'; v.meshDrop = true;
    await v.turn('start of work');
    expect(v.automated()).toHaveLength(0);
    v.advance(3 * MIN);
    await v.leasePass('m-b');
    expect(v.automated()).toHaveLength(1);
  });

  it('R87: stall-to-next-step hold reasons: none for a first stall, restart-backoff after a woken turn with no progress, repeat-wake-floor for a non-chain stall after progress within the hour', async () => {
    const w = mk('R87');
    await w.turn('start of work'); // first stall: W1, hold none
    await w.finishTurn(); // W1's turn: no progress → W2 waits the backoff
    await toNextAction(w);
    await w.finishTurn({ progress: true, eventAt: null }); // W2's turn: progress with no event time → no chain link; the floor
    expect(w.chainLinks().size).toBe(0);
    expect(w.cosState().allowedBy).toBe('floor');
    await toNextAction(w);
    await w.finishTurn(); // W3 consumed
    expect(w.ownerM.rt.stallsFor(KEY)!.answered.map((a) => a.holdReason)).toEqual(['none', 'restart-backoff', 'repeat-wake-floor']);
  });

  it('R88: an assistant message saying "parked, waiting on review" with no wait record: the stall is woken as usual', async () => {
    const w = mk('R88');
    w.openTurn(w.ownerM, 'start of work'); w.advance(2 * MIN);
    await w.closeTurn({ lastMessage: 'parked, waiting on review' });
    expect(w.automated()).toHaveLength(1);
  });

  it('R89: the server stops after the matcher result is in the queue line, before the cursor commits; on restart the same receipt key is written once', async () => {
    const w = mk('R89');
    await w.turn('start of work');
    const w1 = lastWake(w);
    w.advance(2 * MIN);
    const m = w.ownerM;
    m.pane.working = false;
    const at = w.now;
    const enrich = m.rt.claudeStop(KEY, 'echo-proj', { session_id: m.claudeSessionId, transcript_path: m.transcriptPath }, at)!;
    m.cap.queue.append({ conversationKey: KEY, tmuxSession: 'echo-proj', framework: 'claude-code', at, lastMessage: 'done', claudeSessionId: m.claudeSessionId, ...enrich.fields, instarSessionId: m.session!.id });
    // (the transcript cursor never commits: the server stops here)
    w.restart('m-a');
    w.refuse.set('momentum-freshness', 1); // and the first try stops again after the receipt, before the queue cursor
    await w.drain();
    await w.drain();
    const rows = w.log.filter((l) => l.type === 'wake-receipt');
    expect(rows.length).toBeGreaterThanOrEqual(1);
    expect(new Set(rows.map((l) => l.body._recordKey)).size).toBe(1);
    expect(cur(w)).toMatchObject({ deliveryId: w1, state: 'consumed' });
  });

  it('R90: commitThrough mid-turn saves the open turn\'s id and markers; after a restart the turn\'s task_complete produces the receipt with W1', async () => {
    const w = mk('R90', { framework: 'codex-cli' });
    await w.turn('start of work');
    const w1 = lastWake(w);
    const m = w.ownerM;
    await w.drain(); // a poll mid-turn commits the cursor with the open envelope
    const cursorFile = path.join(m.stateDir, 'project-momentum', 'codex-cursors', `${crypto.createHash('sha256').update(m.rolloutPath).digest('hex').slice(0, 32)}.cursor`);
    const saved = JSON.parse(fs.readFileSync(cursorFile, 'utf8')) as { state: { activeTurnId: string | null; markers: Array<{ id: string }> } };
    expect(saved.state.activeTurnId).toBeTruthy();
    expect(saved.state.markers.map((x) => x.id)).toContain(w1);
    w.restart('m-a');
    w.advance(2 * MIN);
    await w.closeTurn();
    expect(receiptsFor(w, w1)).toHaveLength(1);
    expect(cur(w)?.state).toBe('consumed');
  });

  it('R91: W1 stuck in the box: the Chief of Staff\'s restart is refused momentum-outstanding and retried each cadence; held-unresolved raises delivery-stuck, never a restart. Variant: the restart reserves first and is receipted as source cos', async () => {
    const w = mk('R91');
    w.ownerM.pane.mode = 'hold';
    await w.turn('start of work');
    expect((await w.cosRestart()).reason).toBe('momentum-outstanding');
    w.advance(DAY);
    expect((await w.cosRestart()).reason).toBe('momentum-outstanding');
    w.ownerM.pane.unreadable = true;
    await w.guard(); w.advance(3 * MIN); await w.guard(); w.advance(3 * MIN); await w.guard();
    expect(w.recs('cos-request').filter((r) => r.cause === 'delivery-stuck')).toHaveLength(1);
    expect((await w.cosRestart()).reason).toBe('momentum-outstanding');
    expect(w.automated().filter((t) => WAKE_IDS(t.text).length === 0)).toHaveLength(0);
    // Variant: the restart reserves first.
    const v = mk('R91-v');
    v.lease = 'nobody';
    await v.turn('start of work');
    const r = await v.cosRestart();
    expect(r.outcome).toBe('started');
    const k = v.claims.find((c) => c.outcome === 'started')!.intentKey!;
    expect(cur(v)).toMatchObject({ deliveryId: k, source: 'cos' });
    v.lease = 'm-a'; await v.pass();
    const e = v.episode()!.episodeKey;
    const m1 = await v.ownerM.rt.cosInject({ conversationKey: KEY, idempotencyKey: `${KEY}:1:97`, momentumWakeId: wakeIntentId(e, 1), momentumEpisodeKey: e, text: `[momentum-episode ${e}] [momentum-wake ${wakeIntentId(e, 1)}]`, tmux: 'echo-proj' });
    expect(m1?.refused).toBe('momentum-outstanding');
    await v.finishTurn();
    expect(receiptsFor(v, k)[0].deliveries).toEqual([expect.objectContaining({ id: k, source: 'cos' })]);
    expect(cur(v)).toMatchObject({ deliveryId: k, state: 'consumed' });
  });

  it('R92: with the Codex inbound delivery store disabled, an enrolled Codex project stays s7, rollout-unavailable once, woken by the wake-request path as S7, no capture-not-ready hold', async () => {
    const w = mk('R92', { framework: 'codex-cli', inboundStore: false });
    w.advance(MIN); await w.ownerM.cap.capture.reassess(KEY);
    w.advance(5 * MIN); await w.ownerM.cap.capture.reassess(KEY);
    expect(w.s7WakeRequest(w.now - 30 * MIN).outcome).toBe('emitted');
    await w.pass();
    expect(w.claims.filter((c) => c.outcome === 'started')).toHaveLength(1);
    expect(w.automated()).toHaveLength(1);
    expect(w.ownerM.rt.ledger.mode(KEY)).toBe('s7');
    expect(w.ev('rollout-unavailable')).toBe(1);
    expect(w.ev('capture-not-ready')).toBe(0);
    expect(w.recs('wake-receipt').length + w.recs('delivery-reservation').length).toBe(0);
  });
});
