/**
 * One Decision Card, release A (shared card contract §2): the console PIN never settles a decision card.
 *
 * The agent can read the dashboard PIN, so a PIN tap on a decision card would be the agent recording the owner's
 * decision itself. Every PIN route that writes a tap is driven over HTTP against a real WorkBoardService:
 *   - POST /work-board/cards/:id/tap                       (any action except withdraw-approval)
 *   - POST /work-board/not-started/approve                 (the bulk approve)
 *   - POST /work-board/not-started/approve-and-widen       (the bulk approve that also raises the policy request)
 * Each refuses with `phone-only-card`, and the card is unchanged. The owner's phone path (performOwnerTap with a
 * presence principal, which the phone route calls) still records an answer that is exactly one of the options.
 *
 * No route writes `decision` in this release, so the decision card is built by writing its record into the store
 * directly; a `decision` field in a waiting-on body is shown to be ignored.
 */
import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createMandatePinCheck } from '../../src/server/mandatePin.js';
import { registerWorkBoardRoutes, performOwnerTap, type WorkBoardRouteDeps } from '../../src/server/workBoardRoutes.js';
import { WorkBoardService, resolveWorkBoardSettings } from '../../src/core/WorkBoardService.js';
import { workCardRecordStoreSchema, buildRecord, sha256Hex, type UnionEntry, type CardDecision } from '../../src/core/WorkCardStore.js';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';

const PIN = '424242';
const OPTIONS = ['Keep holding', 'Let the Chief of Staff close'];
const ASK = { recommendation: 'Keep holding until the review.', whyYou: 'Only you decide how projects close.' };
const CARD = { title: 'Close policy', need: 'Choose how held projects close', doneWhen: [{ id: 'd1', text: 'Recorded' }], outward: false, ...ASK };

function setup() {
  const journal: UnionEntry[] = [];
  let clock = Date.parse('2026-12-08T20:00:00Z'); let logical = 0;
  const settings = resolveWorkBoardSettings({});
  const svc = new WorkBoardService({
    machineId: 'm_self',
    emit: (_k, build) => {
      const hlc: HlcTimestamp = { physical: (clock += 1000), logical: logical++, node: 'm_self' };
      const data = build(hlc, 'm_self'); if (!data) return { outcome: 'skipped' };
      if (!workCardRecordStoreSchema.validate(data, { countDroppedField: () => {}, countJailReject: () => {} } as never)) return { outcome: 'dropped:invalid' };
      journal.push({ data, origin: 'm_self' });
      return { outcome: 'emitted', seq: journal.length, hlc };
    },
    loadUnion: () => journal, now: () => clock, settings: () => settings, ownerPersonKey: () => 'justin',
    detectCredential: () => null, dayOf: (ms) => ({ day: new Date(ms).toISOString().slice(0, 10), resetsAt: '' }), displayName: (k) => k,
  });
  const requirePin = createMandatePinCheck({ dashboardPin: () => PIN });
  const routeDeps: WorkBoardRouteDeps = {
    enabled: () => true, svc: () => svc, controller: () => null, settings: () => settings,
    caller: () => ({ kind: 'bearer' }),
    ownerPersonKey: () => 'justin',
    requirePin: (req, res, message) => requirePin(req, res, { message }),
    displayName: (k) => k,
    appendLine: async () => {}, ensureConversation: async () => {}, removeConversation: async () => {},
    behind: () => null, lastWrittenOn: () => null, repliedAfterQuestion: () => false, brokenAttachments: () => [], when: (iso) => iso,
    saveSettings: () => true,
  };
  const app = express();
  app.use(express.json());
  const router = express.Router();
  registerWorkBoardRoutes(router, routeDeps);
  app.use(router);

  const card = () => {
    const r = svc.createCard({ kind: 'agent' }, CARD); if (!r.ok) throw new Error('create');
    const c = svc.view(r.cardId)!.card;
    return { id: r.cardId, titleHash: sha256Hex(c.title) };
  };
  /** Write a decision question straight into the store, as release B's server writer will. */
  const askDecision = (cardId: string): string => {
    clock += 1000;
    const d: CardDecision = { kind: 'purpose-close-policy', action: { target: 'purpose-review', params: { policy: 'close' }, version: 1 }, level: 1, expiresAt: new Date(clock + 7 * 86_400_000).toISOString() };
    const data = buildRecord('waiting-on', cardId, { by: { kind: 'agent' }, at: new Date(clock).toISOString(), principal: { personKey: 'justin' }, question: { text: 'How should held projects close?', options: OPTIONS }, writer: { via: 'bearer' }, decision: d })({ physical: clock, logical: logical++, node: 'm_self' }, 'm_self')!;
    expect(workCardRecordStoreSchema.validate(data, { countDroppedField: () => {}, countJailReject: () => {} } as never)).not.toBeNull();
    journal.push({ data, origin: 'm_self' });
    svc.apply([{ data, origin: 'm_self' }]);
    return String(data.recordKey);
  };
  return { app, svc, routeDeps, card, askDecision };
}

describe('every PIN route refuses a tap on a decision card', () => {
  it('the console tap route refuses an answer, an approve and a hold with phone-only-card', async () => {
    const t = setup();
    const c = t.card();
    const qid = t.askDecision(c.id);
    const before = t.svc.view(c.id)!.card;
    for (const body of [
      { action: 'answer', questionId: qid, answer: OPTIONS[0], titleHash: c.titleHash },
      { action: 'approve', materialHash: before.materialHash, titleHash: c.titleHash },
      { action: 'hold' },
    ]) {
      const r = await request(t.app).post(`/work-board/cards/${c.id}/tap`).send({ pin: PIN, ...body });
      expect(r.status, body.action).toBe(403);
      expect(r.body.error).toBe('phone-only-card');
    }
    const after = t.svc.view(c.id)!.card;
    expect(after.taps).toHaveLength(0);
    expect(after.openQuestion?.id).toBe(qid);
  });

  it('the bulk approve and approve-and-widen routes refuse a decision card and still approve a plain card', async () => {
    for (const route of ['/work-board/not-started/approve', '/work-board/not-started/approve-and-widen']) {
      const t = setup();
      const dc = t.card(); t.askDecision(dc.id);
      const plain = t.card();
      const cards = [dc, plain].map((c) => ({ id: c.id, materialHash: t.svc.view(c.id)!.card.materialHash, titleHash: c.titleHash }));
      const r = await request(t.app).post(route).send({ pin: PIN, cards });
      expect(r.status, route).toBe(200);
      expect(r.body.results).toEqual(expect.arrayContaining([
        expect.objectContaining({ id: dc.id, status: 403, error: 'phone-only-card' }),
        expect.objectContaining({ id: plain.id, status: 200, approved: true }),
      ]));
      expect(t.svc.view(dc.id)!.card.taps).toHaveLength(0);
      expect(t.svc.view(dc.id)!.card.approvalValid).toBe(false);
      expect(t.svc.view(plain.id)!.card.taps.some((x) => x.action === 'approve')).toBe(true);
    }
  });

  it('a card with an ordinary question (no decision) is still answered with the PIN (unchanged)', async () => {
    const t = setup();
    const c = t.card();
    const q = t.svc.setWaitingOn({ kind: 'agent' }, c.id, { principal: { personKey: 'justin' }, question: { text: 'Which?', options: OPTIONS } });
    if (!q.ok) throw new Error('q');
    const r = await request(t.app).post(`/work-board/cards/${c.id}/tap`).send({ pin: PIN, action: 'answer', questionId: q.questionId, answer: 'free text', titleHash: c.titleHash });
    expect(r.status).toBe(200);
  });
});

describe('the owner\'s phone settles a decision card', () => {
  it('a presence tap through performOwnerTap records an option and refuses anything else', async () => {
    const t = setup();
    const c = t.card();
    const qid = t.askDecision(c.id);
    const presence = { kind: 'person' as const, personKey: 'justin', proof: 'presence' as const, isOwner: true };
    const bad = await performOwnerTap(t.routeDeps, t.svc, c.id, { action: 'answer', questionId: qid, answer: 'maybe', titleHash: c.titleHash }, presence);
    expect(bad).toMatchObject({ status: 400, body: { error: 'not-an-option' } });
    const ok = await performOwnerTap(t.routeDeps, t.svc, c.id, { action: 'answer', questionId: qid, answer: OPTIONS[0], titleHash: c.titleHash }, presence);
    expect(ok.status).toBe(200);
    const q = t.svc.view(c.id)!.card.questions.find((x) => x.id === qid)!;
    expect(q).toMatchObject({ state: 'answered', answer: OPTIONS[0] });
  });
});

describe('no route writes decision in this release', () => {
  it('a waiting-on record body carrying decision is written without it', async () => {
    const t = setup();
    const c = t.card();
    const d = { kind: 'purpose-close-policy', action: { target: 'x', params: {}, version: 1 }, level: 1, expiresAt: '2027-01-01T00:00:00.000Z' };
    const r = await request(t.app).post(`/work-board/cards/${c.id}/records`).send({ kind: 'waiting-on', principal: { personKey: 'justin' }, question: { text: 'Which?', options: OPTIONS, decision: d }, decision: d });
    expect(r.status).toBe(200);
    const v = t.svc.view(c.id)!.card;
    expect(v.openQuestion).not.toBeNull();
    expect(v.openQuestion?.decision).toBeUndefined();
    expect(v.decision).toBeUndefined();
  });
});
