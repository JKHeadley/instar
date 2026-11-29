/**
 * S11 brief intake, custody, revalidation and sender (docs/specs/project-momentum-s11-purpose-review.md §6, §8, F15).
 * Each `S11 case N` names the spec's replay case it covers.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { PurposeDeliveryRows, PurposeCustody, supersessionCounts, type CustodyEntry } from '../../src/core/PurposeDeliveryStore.js';
import { envelopeHash } from '../../src/core/PurposeDeliveryMatcher.js';
import {
  PurposeBriefIntake, PurposeBriefSender, answerBriefCurrent, acceptCurrentAnswer, briefSupersededBy, purposeBriefHandler,
  HANDOFF_LIMIT_MS, type IntakeDeps, type CurrentAnswer, type BriefToSend,
} from '../../src/core/PurposeBriefIntake.js';
import { canonicalJson, validatePurposeBody } from '../../src/core/PurposeReviewRecords.js';
import type { MeshCommand } from '../../src/core/MeshRpc.js';

const ENV = 'Purpose review brief\nThe purpose, in the owner’s words: ship the purpose review for every agent.';
const HOLDER = 'm-studio';
const SELF = 'm-mini';

interface World { dir: string; now: number; transcript: string; lease: { holder: string; epoch: number } | null; limited: boolean; menu: boolean; current: CurrentAnswer; injected: string[]; records: Array<{ type: string; body: Record<string, unknown> }>; seen: Set<string>; sessions: Map<string, string>; bound: boolean; nextSlot: number | null; injectThrows: boolean; marker: boolean }

function world(): World {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'purpose-intake-'));
  const transcript = path.join(dir, 'transcript.jsonl');
  fs.writeFileSync(transcript, '');
  return { dir, now: 1_000_000, transcript, lease: { holder: HOLDER, epoch: 7 }, limited: false, menu: false, current: { kind: 'answer', stands: true, reason: null }, injected: [], records: [], seen: new Set(), sessions: new Map([['sess', 'claude-code']]), bound: true, nextSlot: 1_000_000 + 4 * 3_600_000, injectThrows: false, marker: false };
}

function intakeFor(w: World, rows = new PurposeDeliveryRows(w.dir), custody = new PurposeCustody(w.dir)) {
  const d: IntakeDeps = {
    selfMachineId: SELF, rows, custody,
    pullLease: () => w.lease,
    seenReplicated: (id) => w.seen.has(id),
    writeRecord: (type, body) => { validatePurposeBody(type, body, SELF); w.records.push({ type, body }); if (type === 'purpose-intake-seen') w.seen.add(String(body.briefId)); return { outcome: 'emitted' }; },
    sessionFramework: (s) => w.sessions.get(s) ?? null,
    transcriptPath: () => w.transcript,
    sessionExists: (s) => w.sessions.has(s),
    boundTo: () => w.bound,
    usageLimited: () => w.limited,
    paneShowsMenu: () => w.menu,
    askCurrent: async () => w.current,
    inject: async (_s, text) => {
      if (w.injectThrows) throw new Error('tmux gone');
      w.injected.push(text);
      fs.appendFileSync(w.transcript, JSON.stringify({ type: 'user', message: { role: 'user', content: text } }) + '\n');
    },
    nextSlotAt: () => w.nextSlot,
    retryWindowEnd: () => w.now + 8 * 3_600_000,
    strandedDraftMarker: () => w.marker,
    now: () => w.now,
  };
  return { intake: new PurposeBriefIntake(d), rows, custody };
}

function brief(over: Partial<Extract<MeshCommand, { type: 'purposeBrief' }>> = {}): Extract<MeshCommand, { type: 'purposeBrief' }> {
  return { type: 'purposeBrief', briefId: 'brief:telegram:1:s1:drift:own', slotId: 's1', epoch: 7, destinationSession: 'sess', conversationKey: 'telegram:1', envelope: ENV, envelopeHash: envelopeHash(ENV), recordRevision: 3, builtFrom: { epoch: 7, ownerMachine: SELF, audienceAccess: 'a1', recordRevision: 3 }, ...over };
}

let w: World;
beforeEach(() => { w = world(); });

describe('S11 brief intake', () => {
  it('S11 case 55: acceptance is `accepted`, a completed hand-off is `handed-off`, and neither is delivered until the receipt', async () => {
    const { intake, rows, custody } = intakeFor(w);
    expect(intake.handle(brief(), HOLDER)).toEqual({ outcome: 'accepted', briefId: brief().briefId });
    expect(rows.get(brief().briefId)!.state).toBe('accepted');
    expect(custody.get(brief().briefId)!.state).toBe('held');
    // Screen text (a Codex "Press tab to queue a message" tip) is never consulted as delivery: only the transcript is.
    w.transcript = path.join(w.dir, 'empty.jsonl'); fs.writeFileSync(w.transcript, '');
    const { intake: i2 } = intakeFor(w, rows, custody);
    w.injectThrows = false;
    await i2.custodyPass();
    expect(custody.get(brief().briefId)!.state).toBe('handed-off');
    expect(w.records.filter((r) => r.type === 'purpose-delivery-receipt').length).toBe(1); // the inject wrote to this transcript
  });

  it('S11 case 56: consumed and then responded each write a replicated receipt about this machine', async () => {
    const { intake, rows } = intakeFor(w);
    intake.handle(brief(), HOLDER);
    await intake.custodyPass();
    expect(rows.get(brief().briefId)!.state).toBe('consumed');
    fs.appendFileSync(w.transcript, JSON.stringify({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'on it' }] } }) + '\n');
    intake.matchPass();
    expect(rows.get(brief().briefId)!.state).toBe('responded');
    const receipts = w.records.filter((r) => r.type === 'purpose-delivery-receipt');
    expect(receipts.map((r) => r.body.state)).toEqual(['consumed', 'responded']);
    expect(receipts.every((r) => r.body.machineId === SELF)).toBe(true);
  });

  it('S11 case 57: a Codex destination is matched by S11 itself; an untrackable destination is refused with its reason', async () => {
    w.sessions.set('cx', 'codex-cli');
    const roll = path.join(w.dir, 'rollout.jsonl'); fs.writeFileSync(roll, '');
    const { intake, rows } = intakeFor(w);
    const d = (intake as unknown as { d: IntakeDeps }).d;
    d.transcriptPath = (s) => (s === 'cx' ? roll : w.transcript);
    d.inject = async (_s, text) => { fs.appendFileSync(roll, JSON.stringify({ type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text }] } }) + '\n'); };
    intake.handle(brief({ destinationSession: 'cx' }), HOLDER);
    await intake.custodyPass();
    expect(rows.get(brief().briefId)!.state).toBe('consumed');
    w.sessions.set('gem', 'gemini-cli');
    expect(intake.handle(brief({ briefId: 'b-gem', destinationSession: 'gem' }), HOLDER)).toMatchObject({ outcome: 'refused', reason: 'untrackable-framework' });
    expect(intake.handle(brief({ briefId: 'b-none', destinationSession: 'nobody' }), HOLDER)).toMatchObject({ outcome: 'refused', reason: 'no-such-session' });
  });

  it('S11 case 59: a usage-limit notice or a menu holds the entry with nothing typed; it is handed off once clear; the next slot supersedes it; the 2-minute limit never times out a held entry', async () => {
    const { intake, custody } = intakeFor(w);
    intake.handle(brief(), HOLDER);
    w.limited = true;
    await intake.custodyPass();
    w.now += 10 * 60_000; await intake.custodyPass();
    expect(custody.get(brief().briefId)!.state).toBe('held');
    expect(w.injected).toEqual([]);
    w.limited = false; w.menu = true; await intake.custodyPass();
    expect(custody.get(brief().briefId)!.state).toBe('held');
    w.menu = false; await intake.custodyPass();
    expect(custody.get(brief().briefId)!.state).toBe('handed-off');
    expect(w.injected).toHaveLength(1);
    // A second brief still stuck at the next slot closes as superseded.
    intake.handle(brief({ briefId: 'b2' }), HOLDER);
    w.limited = true; w.now = w.nextSlot!;
    await intake.custodyPass();
    expect(custody.get('b2')).toMatchObject({ state: 'superseded', reason: 'next-slot-reached' });
  });

  it('S11 case 67: a brief is not handed to a session that lost the project', async () => {
    const { intake, custody } = intakeFor(w);
    intake.handle(brief(), HOLDER);
    w.bound = false;
    await intake.custodyPass();
    expect(custody.get(brief().briefId)).toMatchObject({ state: 'superseded', reason: 'ownership' });
    expect(w.injected).toEqual([]);
  });

  it('S11 case 68: a crash after the custody commit recovers the entry and hands it off exactly once; custody alone is not delivery', async () => {
    const a = intakeFor(w);
    a.intake.handle(brief(), HOLDER);
    // restart: new store handles over the same files
    const b = intakeFor(w, new PurposeDeliveryRows(w.dir), new PurposeCustody(w.dir));
    expect(b.intake.boot()).toEqual({ notAccepted: 0, reconciled: 0, unknown: 0 });
    expect(b.rows.get(brief().briefId)!.state).toBe('accepted');
    await b.intake.custodyPass();
    await b.intake.custodyPass();
    expect(w.injected).toHaveLength(1);
    expect(b.custody.get(brief().briefId)!.state).toBe('handed-off');
    expect(b.rows.get(brief().briefId)!.state).toBe('consumed');
  });

  it('S11 case 69: an ambiguous hand-off is reconciled from the transcript, else stays unknown and is never re-submitted', async () => {
    const a = intakeFor(w);
    a.intake.handle(brief(), HOLDER);
    a.custody.startHandoff(brief().briefId, w.now);
    fs.appendFileSync(w.transcript, JSON.stringify({ type: 'user', message: { role: 'user', content: ENV } }) + '\n');
    expect(intakeFor(w, a.rows, a.custody).intake.boot().reconciled).toBe(1);
    expect(a.custody.get(brief().briefId)!.state).toBe('handed-off');

    const w2 = world(); const b = intakeFor(w2);
    b.intake.handle(brief(), HOLDER);
    b.custody.startHandoff(brief().briefId, w2.now);
    expect(b.intake.boot().unknown).toBe(1);
    await b.intake.custodyPass();
    expect(b.custody.get(brief().briefId)).toMatchObject({ state: 'unknown', reason: 'ambiguous-handoff' });
    expect(w2.injected).toEqual([]);
  });

  it('S11 case 70: an entry not handed off 2 minutes after handoff-started closes as unknown', async () => {
    const { intake, custody } = intakeFor(w);
    intake.handle(brief(), HOLDER);
    w.injectThrows = true;
    await intake.custodyPass();
    expect(custody.get(brief().briefId)!.state).toBe('handoff-started');
    w.now += HANDOFF_LIMIT_MS + 1;
    await intake.custodyPass();
    expect(custody.get(brief().briefId)).toMatchObject({ state: 'unknown', reason: 'handoff-time-limit' });
  });

  it('S11 case 71: after an ownership move the retry with the same id is dropped by the new owner through the seen record', () => {
    const a = intakeFor(w);
    a.intake.handle(brief(), HOLDER);
    expect(w.records.find((r) => r.type === 'purpose-intake-seen')!.body).toMatchObject({ machineId: SELF, briefId: brief().briefId });
    // Machine B (fresh stores) holds A's replicated seen record; the lease moved to epoch 8.
    const wB = world(); wB.seen = w.seen; wB.lease = { holder: HOLDER, epoch: 8 };
    const b = intakeFor(wB);
    expect(b.intake.handle(brief({ epoch: 8 }), HOLDER)).toEqual({ outcome: 'duplicate', briefId: brief().briefId });
    expect(b.custody.list()).toEqual([]);
  });

  it('S11 case 72: a non-holder or a stale epoch cannot reach custody; with the runtime off the handler refuses', () => {
    const { intake, custody } = intakeFor(w);
    expect(intake.handle(brief(), 'm-laptop')).toMatchObject({ outcome: 'refused', reason: 'not-holder-at-epoch' });
    expect(intake.handle(brief({ epoch: 6 }), HOLDER)).toMatchObject({ outcome: 'refused', reason: 'not-holder-at-epoch' });
    w.lease = null;
    expect(intake.handle(brief(), HOLDER)).toMatchObject({ outcome: 'refused', reason: 'lease-unreadable' });
    expect(custody.list()).toEqual([]);
    expect(purposeBriefHandler(() => null)(brief(), HOLDER, {} as never)).toMatchObject({ outcome: 'refused', reason: 'purpose-review-off' });
  });

  it('S11 case 97: a crash between the two writes marks the row not-accepted at boot; the retry reuses it and hands off once', async () => {
    const rows = new PurposeDeliveryRows(w.dir);
    rows.upsertAccepted({ briefId: brief().briefId, slotId: 's1', destinationSession: 'sess', conversationKey: 'telegram:1', framework: 'claude-code', envelopeHash: envelopeHash(ENV) }, w.now);
    const b = intakeFor(w, rows, new PurposeCustody(w.dir));
    expect(b.intake.boot().notAccepted).toBe(1);
    expect(rows.get(brief().briefId)!.state).toBe('not-accepted');
    expect(w.seen.size).toBe(0);
    expect(b.intake.handle(brief(), HOLDER).outcome).toBe('accepted');
    expect(rows.list()).toHaveLength(1);
    await b.intake.custodyPass(); await b.intake.custodyPass();
    expect(w.injected).toHaveLength(1);
  });

  it('S11 case 108: a week of briefs leaves S11 rows only in its own files; nothing that sets the rollback floor', async () => {
    const { intake } = intakeFor(w);
    for (let day = 0; day < 7; day++) {
      intake.handle(brief({ briefId: `b-${day}`, slotId: `s-${day}` }), HOLDER);
      await intake.custodyPass();
      fs.appendFileSync(w.transcript, JSON.stringify({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'ok' }] } }) + '\n');
      intake.matchPass();
    }
    const files = fs.readdirSync(w.dir).filter((f) => f.endsWith('.db'));
    expect(files.sort()).toEqual(['purpose-custody.db', 'purpose-delivery.db']);
    expect(fs.existsSync(path.join(w.dir, 'state', 'codex-lifecycle-downgrade-floor.json'))).toBe(false);
  });

  it('S11 case 111: a held brief is superseded by revalidation for each changed fact; an unreachable holder keeps it held; the next slot closes it', async () => {
    for (const reason of ['direction-revision', 'ownership', 'audience-access', 'epoch']) {
      const wx = world(); const { intake, custody } = intakeFor(wx);
      intake.handle(brief(), HOLDER);
      wx.limited = true; await intake.custodyPass();
      wx.limited = false; wx.current = { kind: 'answer', stands: false, reason };
      await intake.custodyPass();
      expect(custody.get(brief().briefId)).toMatchObject({ state: 'superseded', reason });
      expect(wx.injected).toEqual([]);
    }
    const wu = world(); const u = intakeFor(wu);
    u.intake.handle(brief(), HOLDER);
    wu.current = { kind: 'unreachable' };
    await u.intake.custodyPass();
    expect(u.custody.get(brief().briefId)!.state).toBe('held');
    wu.now = wu.nextSlot!; await u.intake.custodyPass();
    expect(u.custody.get(brief().briefId)).toMatchObject({ state: 'superseded', reason: 'next-slot-reached' });
    expect(briefSupersededBy({ builtFrom: { epoch: 7, ownerMachine: 'a', audienceAccess: 'x', recordRevision: 2 }, current: { epoch: 7, ownerMachine: 'a', audienceAccess: 'x', recordRevision: 2, quotesMatch: false, unjudgedOwnerMessages: false } })).toBe('direction-revision');
  });

  it('S11 case 130: supersessions by reason over a replayed week sit beside the hand-offs', async () => {
    const { intake, custody } = intakeFor(w);
    const reasons = ['epoch', 'ownership', null, 'epoch', null, 'direction-revision', null];
    for (let i = 0; i < reasons.length; i++) {
      intake.handle(brief({ briefId: `wk-${i}` }), HOLDER);
      w.current = reasons[i] ? { kind: 'answer', stands: false, reason: reasons[i] } : { kind: 'answer', stands: true, reason: null };
      await intake.custodyPass();
    }
    expect(supersessionCounts(custody.list())).toEqual({ superseded: { epoch: 2, ownership: 1, 'direction-revision': 1 }, handedOff: 3 });
  });
});

describe('S11 purposeBriefCurrent', () => {
  const keys = crypto.generateKeyPairSync('ed25519');
  const other = crypto.generateKeyPairSync('ed25519');
  const sign = (k: crypto.KeyObject) => (c: string) => crypto.sign(null, Buffer.from(c), k).toString('base64');
  const pubs: Record<string, crypto.KeyObject> = { [HOLDER]: keys.publicKey, 'm-laptop': other.publicKey };
  const verify = (c: string, s: string, m: string) => !!pubs[m] && crypto.verify(null, Buffer.from(c), pubs[m], Buffer.from(s, 'base64'));
  const facts = { builtFrom: { epoch: 7, ownerMachine: SELF, audienceAccess: 'a1', recordRevision: 3 }, current: { epoch: 7, ownerMachine: SELF, audienceAccess: 'a1', recordRevision: 3, quotesMatch: true, unjudgedOwnerMessages: false } };

  it('S11 case 129: an answer signed by a machine the freshly pulled lease does not name is ignored; the holder’s own answer decides', () => {
    const cmd = { type: 'purposeBriefCurrent' as const, briefId: 'b1', requestNonce: 'n-1' };
    const forged = answerBriefCurrent(cmd, { selfMachineId: 'm-laptop', holdsLease: () => true, currentEpoch: () => 7, facts: () => ({ ...facts, current: { ...facts.current, recordRevision: 9 } }), sign: sign(other.privateKey) });
    expect(acceptCurrentAnswer(forged, { lease: { holder: HOLDER, epoch: 7 }, requestNonce: 'n-1', verify })).toEqual({ kind: 'unreachable' });
    const real = answerBriefCurrent(cmd, { selfMachineId: HOLDER, holdsLease: () => true, currentEpoch: () => 7, facts: () => facts, sign: sign(keys.privateKey) });
    expect(acceptCurrentAnswer(real, { lease: { holder: HOLDER, epoch: 7 }, requestNonce: 'n-1', verify })).toEqual({ kind: 'answer', stands: true, reason: null });
    // a replayed answer for another request, or a tampered one, is unreachable
    expect(acceptCurrentAnswer(real, { lease: { holder: HOLDER, epoch: 7 }, requestNonce: 'n-2', verify })).toEqual({ kind: 'unreachable' });
    const tampered = { ...(real as { answer: Record<string, unknown>; signature: string }), answer: { ...(real as { answer: Record<string, unknown> }).answer, stands: false } };
    expect(acceptCurrentAnswer(tampered, { lease: { holder: HOLDER, epoch: 7 }, requestNonce: 'n-1', verify })).toEqual({ kind: 'unreachable' });
    expect(answerBriefCurrent(cmd, { selfMachineId: HOLDER, holdsLease: () => false, currentEpoch: () => 7, facts: () => facts, sign: sign(keys.privateKey) })).toEqual({ refused: 'not-holder' });
    expect(typeof canonicalJson((real as { answer: unknown }).answer)).toBe('string');
  });
});

describe('S11 brief sender', () => {
  function sender(over: Partial<ConstructorParameters<typeof PurposeBriefSender>[0]> = {}, answer: unknown = { outcome: 'accepted' }) {
    const written: Array<Record<string, unknown>> = []; const sent: MeshCommand[] = [];
    const s = new PurposeBriefSender({
      mode: () => 'dispatch', resolveDestination: () => ({ machineId: SELF, session: 'sess' }),
      send: async (_m, c) => { sent.push(c); return { ok: true, result: answer }; },
      writeBrief: (b) => { validatePurposeBody('purpose-brief', b); written.push(b); return { outcome: 'emitted' }; },
      receiptFor: () => null, now: () => 1_000, ...over,
    });
    return { s, written, sent };
  }
  const b: BriefToSend = { briefId: 'brief-1', slotId: 's1', conversationKey: 'telegram:1', audience: 'own', stage: 'drift', epoch: 7, recordRevision: 3, envelope: ENV, builtFrom: { epoch: 7, ownerMachine: SELF, audienceAccess: 'a1', recordRevision: 3 }, nextSlotAt: 5_000 };

  it('observe mode sends nothing and records not-sent-observe', async () => {
    const { s, sent } = sender({ mode: () => 'observe' });
    expect((await s.send(b)).state).toBe('not-sent-observe');
    expect(sent).toEqual([]);
  });

  it('S11 case 57: an untrackable destination is recorded as couldn’t send, with the intake’s reason', async () => {
    const { s } = sender({}, { outcome: 'refused', reason: 'untrackable-framework' });
    expect(await s.send(b)).toEqual({ state: 'couldnt-send', reason: 'untrackable-framework' });
  });

  it('S11 case 114: a refusal by the intake is an explicit failure, retried with the same brief id', async () => {
    let n = 0;
    const { s, sent } = sender({ send: async (_m, c) => { sent.push(c); n++; return { ok: true, result: n === 1 ? { outcome: 'refused', reason: 'not-holder-at-epoch' } : { outcome: 'accepted' } }; } });
    expect((await s.send(b)).state).toBe('failed');
    expect((await s.send({ ...b, priorState: 'failed' })).state).toBe('accepted');
    expect(sent.map((c) => (c as { briefId: string }).briefId)).toEqual(['brief-1', 'brief-1']);
  });

  it('an unknown brief is never re-sent; a receipt reconciles before sending', async () => {
    const { s, sent } = sender();
    expect((await s.send({ ...b, priorState: 'unknown' })).state).toBe('unknown');
    expect((await s.send({ ...b, priorState: 'attempted' })).state).toBe('unknown');
    expect(sent).toEqual([]);
    const r = sender({ receiptFor: () => 'consumed' });
    expect((await r.s.send({ ...b, priorState: 'unknown' })).state).toBe('delivered');
    expect(r.sent).toEqual([]);
  });

  it('S11 case 112: a held-budget brief is superseded at the next slot and never sent late', async () => {
    const { s, sent } = sender();
    expect((await s.send({ ...b, heldBudget: true })).state).toBe('held-budget');
    const late = sender({ now: () => 6_000 });
    expect(await late.s.send({ ...b, priorState: 'held-budget' })).toEqual({ state: 'superseded', reason: 'next-slot-reached' });
    expect([...sent, ...late.sent]).toEqual([]);
  });

  it('a destination no session owns is couldn’t send, never typed elsewhere', async () => {
    const { s, sent } = sender({ resolveDestination: () => null });
    expect(await s.send(b)).toEqual({ state: 'couldnt-send', reason: 'no-owning-session' });
    expect(sent).toEqual([]);
  });

  it('a send with no answer is unknown, never retried', async () => {
    const { s } = sender({ send: async () => { throw new Error('timeout'); } });
    expect((await s.send(b)).state).toBe('unknown');
  });
});

void (null as unknown as CustodyEntry);
