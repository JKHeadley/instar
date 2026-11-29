/**
 * S11 routes over HTTP (docs/specs/project-momentum-s11-purpose-review.md §6, §9): the pr-link and pre-push reading
 * routes stamp the session and project from the bind token, never from the body, and answer 503 with the gate closed.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import { mountPurposeReviewRoutes, type PurposeReviewRouteDeps } from '../../src/server/purposeReviewRoutes.js';
import { projectMomentumStoreSchema } from '../../src/core/ProjectMomentumRecords.js';
import { purposeReviewHub } from '../../src/server/purposeReviewRuntime.js';

const KEY = 'telegram:149855';
const emitted: Array<{ recordKey: string; data: Record<string, unknown> }> = [];

function app(over: Partial<PurposeReviewRouteDeps> = {}) {
  const a = express();
  a.use(express.json());
  const r = express.Router();
  mountPurposeReviewRoutes(r, {
    bearerOk: (req) => req.header('authorization') === 'Bearer t',
    selfMachineId: 'm-studio',
    lookups: {
      verifyBindToken: (t) => (t === 'good' ? { sessionName: 'echo-alignment', bootstrapConversationIds: [149855], mintedAt: new Date(Date.now()).toISOString() } : null),
      runningSession: () => ({ startedAt: new Date(Date.now() - 1000).toISOString() }),
      conversationKeyForId: (id) => `telegram:${id}`,
      bindingFor: () => ({ closed: false }),
    },
    emit: (_store, recordKey, build) => {
      const data = build({ physical: 1, logical: 0, node: 'm-studio' } as never, 'm-studio');
      if (!data) return { outcome: 'refused' };
      emitted.push({ recordKey, data });
      return { outcome: 'emitted' };
    },
    prCreatedAt: async () => Date.parse('2026-11-29T10:00:00Z'),
    prePushReading: async () => ({ outcome: 'emitted' }),
    coverage: () => ({ nextSlotOverdueMs: 0, uninstrumentedPaths: ['threadline'] }),
    gateOpen: () => true,
    ...over,
  });
  a.use(r);
  return a;
}

beforeEach(() => { emitted.length = 0; purposeReviewHub.resetForTests(); });

describe('S11 purpose review routes', () => {
  it('records a pr-link stamped from the route; the body cannot name the machine, session or project', async () => {
    const res = await request(app()).post(`/work/projects/${KEY}/momentum/purpose/pr-link`).set('X-Instar-Bind-Token', 'good')
      .send({ pr: 4120, headSha: 'abcdef1', machineId: 'm-forged', sessionName: 'forged', conversationKey: 'telegram:1' });
    expect(res.status).toBe(202);
    expect(emitted).toHaveLength(1);
    const body = emitted[0].data.body as Record<string, unknown>;
    expect(body).toMatchObject({ machineId: 'm-studio', sessionName: 'echo-alignment', conversationKey: KEY, pr: 4120, headSha: 'abcdef1' });
    // The record passes the receive validator, including the origin check.
    expect(projectMomentumStoreSchema.validate(emitted[0].data, { countDroppedField: () => {}, countJailReject: () => {}, origin: 'm-studio' })).not.toBeNull();
    expect(projectMomentumStoreSchema.validate(emitted[0].data, { countDroppedField: () => {}, countJailReject: () => {}, origin: 'm-laptop' })).toBeNull();
  });

  it('refuses another session’s project and a missing or bad token', async () => {
    expect((await request(app()).post('/work/projects/telegram:777/momentum/purpose/pr-link').set('X-Instar-Bind-Token', 'good').send({ pr: 1, headSha: 'abcdef1' })).status).toBe(403);
    expect((await request(app()).post(`/work/projects/${KEY}/momentum/purpose/pr-link`).send({ pr: 1, headSha: 'abcdef1' })).status).toBe(401);
    expect((await request(app()).post(`/work/projects/${KEY}/momentum/purpose/pr-link`).set('X-Instar-Bind-Token', 'bad').send({ pr: 1, headSha: 'abcdef1' })).status).toBe(401);
    expect((await request(app()).post(`/work/projects/${KEY}/momentum/purpose/pr-link`).set('X-Instar-Bind-Token', 'good').send({ pr: 0, headSha: 'zz' })).status).toBe(400);
    expect(emitted).toHaveLength(0);
  });

  it('answers 503 on both session routes while the gate is closed (the hub default is closed)', async () => {
    const closed = app({ gateOpen: undefined });
    expect((await request(closed).post(`/work/projects/${KEY}/momentum/purpose/pr-link`).set('X-Instar-Bind-Token', 'good').send({ pr: 1, headSha: 'abcdef1' })).status).toBe(503);
    expect((await request(closed).post(`/work/projects/${KEY}/momentum/purpose/pre-push-reading`).set('X-Instar-Bind-Token', 'good').send({})).status).toBe(503);
    expect(emitted).toHaveLength(0);
  });

  it('runs the pre-push reading for the bound session', async () => {
    let seen: [string, string] | null = null;
    const res = await request(app({ prePushReading: async (tmux, k) => { seen = [tmux, k]; return { outcome: 'emitted' }; } })).post(`/work/projects/${KEY}/momentum/purpose/pre-push-reading`).set('X-Instar-Bind-Token', 'good').send({ conversationKey: 'telegram:1' });
    expect(res.status).toBe(200);
    expect(seen).toEqual(['echo-alignment', KEY]);
  });

  it('serves coverage to the bearer only', async () => {
    expect((await request(app()).get('/work/projects/momentum/purpose/coverage')).status).toBe(401);
    const ok = await request(app()).get('/work/projects/momentum/purpose/coverage').set('Authorization', 'Bearer t');
    expect(ok.body).toMatchObject({ enabled: true, uninstrumentedPaths: ['threadline'] });
  });
});

describe('S11 attribution routes (§5)', () => {
  it('S11 case 107 (route half): the adjudication route records the assigned adjudicator\'s grade and refuses a party or anyone else', async () => {
    const calls: unknown[] = [];
    const a = app({ recordAdjudication: (b) => { calls.push(b); return b.adjudicator === 'chief-of-staff' ? { status: 200, body: { recorded: true } } : { status: 403, body: { error: 'adjudicator-is-a-party' } }; } });
    expect((await request(a).post('/work/projects/momentum/purpose/adjudications').send({ subjectRef: 'rb/x', adjudication: 'right', adjudicator: 'chief-of-staff' })).status).toBe(401);
    expect((await request(a).post('/work/projects/momentum/purpose/adjudications').set('Authorization', 'Bearer t').send({ subjectRef: 'rb/x', adjudication: 'right', adjudicator: 'chief-of-staff' })).status).toBe(200);
    expect((await request(a).post('/work/projects/momentum/purpose/adjudications').set('Authorization', 'Bearer t').send({ subjectRef: 'rb/x', adjudication: 'wrong', adjudicator: 'standing-project' })).status).toBe(403);
    expect(calls).toHaveLength(2);
  });

  it('serves the attribution report to the bearer, and both routes are off with the gate closed', async () => {
    const a = app({ attribution: () => ({ perPath: { 'telegram-reply': { sampleSize: 10, disagreementRate: 0.1 } }, uninstrumented: ['threadline'] }) });
    expect((await request(a).get('/work/projects/momentum/purpose/attribution').set('Authorization', 'Bearer t')).body).toMatchObject({ enabled: true, uninstrumented: ['threadline'] });
    const off = app({ gateOpen: () => false, recordAdjudication: () => ({ status: 200, body: {} }) });
    expect((await request(off).get('/work/projects/momentum/purpose/attribution').set('Authorization', 'Bearer t')).body).toEqual({ enabled: false });
    expect((await request(off).post('/work/projects/momentum/purpose/adjudications').set('Authorization', 'Bearer t').send({})).status).toBe(503);
  });
});
