/**
 * The bulk PIN approve routes refuse a phone-only card, as the single-card PIN tap route already does.
 *
 * A phone-only card (project-apps-sandbox §3.4, a custom app's version card) is the owner's phone's to settle.
 * The agent can read the dashboard PIN, so a PIN approve of such a card would be the agent recording the owner's
 * decision. Driven over HTTP against a real WorkBoardService:
 *   - POST /work-board/not-started/approve
 *   - POST /work-board/not-started/approve-and-widen
 * Each gives the phone-only card a per-card `403 phone-only-card` result and no tap, names it in `skipped` with one
 * plain `skippedMessage` line, and still approves a plain card in the same request.
 */
import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createMandatePinCheck } from '../../src/server/mandatePin.js';
import { registerWorkBoardRoutes, type WorkBoardRouteDeps } from '../../src/server/workBoardRoutes.js';
import { WorkBoardService, resolveWorkBoardSettings } from '../../src/core/WorkBoardService.js';
import { workCardRecordStoreSchema, sha256Hex, type UnionEntry } from '../../src/core/WorkCardStore.js';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';

const PIN = '424242';
const CARD = { title: 'App version 2', need: 'Approve the new app version', doneWhen: [{ id: 'd1', text: 'Running' }], outward: false, recommendation: 'Approve it.', whyYou: 'Only you approve app versions.' };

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
  const phoneOnly = new Set<string>();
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
    phoneOnlyCard: (id) => phoneOnly.has(id),
  };
  const app = express();
  app.use(express.json());
  const router = express.Router();
  registerWorkBoardRoutes(router, routeDeps);
  app.use(router);
  const card = () => {
    const r = svc.createCard({ kind: 'agent' }, CARD); if (!r.ok) throw new Error('create');
    return { id: r.cardId, titleHash: sha256Hex(svc.view(r.cardId)!.card.title) };
  };
  return { app, svc, phoneOnly, card };
}

describe('the bulk PIN approve routes skip a phone-only card', () => {
  for (const route of ['/work-board/not-started/approve', '/work-board/not-started/approve-and-widen']) {
    it(`${route} refuses the phone-only card, says so in one line, and approves the plain card`, async () => {
      const t = setup();
      const po = t.card(); t.phoneOnly.add(po.id);
      const plain = t.card();
      const cards = [po, plain].map((c) => ({ id: c.id, materialHash: t.svc.view(c.id)!.card.materialHash, titleHash: c.titleHash }));
      const r = await request(t.app).post(route).send({ pin: PIN, cards });
      expect(r.status).toBe(200);
      expect(r.body.results).toEqual(expect.arrayContaining([
        expect.objectContaining({ id: po.id, status: 403, error: 'phone-only-card' }),
        expect.objectContaining({ id: plain.id, status: 200, approved: true }),
      ]));
      expect(r.body.skipped).toEqual([po.id]);
      expect(r.body.skippedMessage).toBe('1 card was not approved: only your phone can approve it, in the Instar app with Face ID.');
      expect(t.svc.view(po.id)!.card.taps).toHaveLength(0);
      expect(t.svc.view(plain.id)!.card.taps.some((x) => x.action === 'approve')).toBe(true);
    });
  }

  it('a request with no phone-only card carries no skipped line (unchanged)', async () => {
    const t = setup();
    const plain = t.card();
    const r = await request(t.app).post('/work-board/not-started/approve').send({ pin: PIN, cards: [{ id: plain.id, materialHash: t.svc.view(plain.id)!.card.materialHash, titleHash: plain.titleHash }] });
    expect(r.status).toBe(200);
    expect(r.body.skipped).toBeUndefined();
    expect(r.body.skippedMessage).toBeUndefined();
  });

  it('the single-card PIN tap route refuses the same card (the check the bulk routes now share)', async () => {
    const t = setup();
    const po = t.card(); t.phoneOnly.add(po.id);
    const r = await request(t.app).post(`/work-board/cards/${po.id}/tap`).send({ pin: PIN, action: 'approve', materialHash: t.svc.view(po.id)!.card.materialHash, titleHash: po.titleHash });
    expect(r.status).toBe(403);
    expect(r.body.error).toBe('phone-only-card');
  });
});
