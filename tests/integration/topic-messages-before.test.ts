/**
 * GET /telegram/topics/:id/messages?before= — History scroll-back past the
 * current session's start reads the topic's older messages through the route.
 */
import { CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK } from '../../src/core/frameworkFacts.js';
import { routeStateDir } from '../helpers/routeStateDir.js';
import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';

function app(overrides: Record<string, unknown> = {}) {
  const calls: Array<{ fn: string; topicId: number; before?: number; limit: number }> = [];
  const telegram = {
    getTopicHistory: (topicId: number, limit: number) => { calls.push({ fn: 'recent', topicId, limit }); return [{ topicId, text: 'recent', timestamp: '2026-11-02T10:00:00.000Z', fromUser: true }]; },
    getTopicHistoryBefore: (topicId: number, before: number, limit: number) => { calls.push({ fn: 'before', topicId, before, limit }); return [{ topicId, text: 'older', timestamp: '2026-10-20T10:00:00.000Z', fromUser: true }]; },
  };
  const ctx = {
    config: { projectName: 'echo', projectDir: '/tmp', stateDir: routeStateDir(), port: 0, authToken: 't', sessions: {}, scheduler: {} },
    startTime: new Date(), scheduler: null,
    sessionManager: { listRunningSessions: () => [] },
    state: { getJobState: () => null, getSession: () => null, queryEvents: () => [] },
    telegram,
    ...overrides,
  } as unknown as RouteContext;
  const a = express();
  a.use(express.json());
  a.use(createRoutes(ctx));
  return { a, calls };
}

describe('turn evidence on the newest page', () => {
  it('changes the tag even on an empty delta and leaves quiet tags steady', async () => {
    const edge = { active: true, at: Date.now() };
    const { a } = app({
      telegram: { getSessionForTopic: () => 'shell', getTopicHistory: () => [], getTopicHistoryBefore: () => [] },
      state: { getJobState: () => null, getSession: () => null, queryEvents: () => [], findSessionByTmux: () => ({ id: 'first', status: 'running', framework: CLAUDE_CODE_FRAMEWORK }) },
      hookEventReceiver: { latestTurn: () => edge },
    });
    edge.at = Date.now();
    const url = '/telegram/topics/42/messages?scope=pool&knownRows=';
    const on = await request(a).get(url).expect(200);
    expect(on.body.messages).toEqual([]);
    expect(on.body.working).toEqual({ v: 1, freshForMs: 10_000 });
    edge.at -= 1500;
    await request(a).get(url).set('If-None-Match', on.headers.etag).expect(304);
    expect((await request(a).get('/telegram/topics/42/messages?before=42')).body.working).toBeUndefined();
    edge.active = false;
    const off = await request(a).get(url).set('If-None-Match', on.headers.etag).expect(200);
    expect(off.body.working).toBeUndefined();
    expect(off.headers.etag).toBeTruthy();
    expect((await request(a).get(url)).headers.etag).toBe(off.headers.etag);
  });

  it('forwards only the answering holder and never reuses its saved sign', async () => {
    let online = true;
    const { a } = app({
      meshSelfId: 'here', sessionOwnershipRegistry: { ownerOf: () => 'there' },
      resolvePeerUrls: () => ['there', 'other'].map(machineId => ({ machineId, kind: 'direct' })),
      meshSignedRead: async (machine: string) => {
        if (!online && machine === 'there') throw new Error('offline');
        return { ok: true, result: { ok: true, shape: 'pool', messages: [], working: {
          v: 1, freshForMs: machine === 'there' ? 6000 : 8000, extra: 'discard',
        } } };
      },
    });
    const url = '/telegram/topics/42/messages?scope=pool';
    expect((await request(a).get(url)).body.working).toEqual({ v: 1, freshForMs: 6000 });
    online = false;
    expect((await request(a).get(url)).body.working).toBeUndefined();
  });

  it('shares one fallback check and drops its result on session replacement', async () => {
    let calls = 0;
    let id = 'first';
    let status = 'running';
    const { a } = app({
      telegram: { getSessionForTopic: () => 'shell', getTopicHistory: () => [] },
      state: { findSessionByTmux: () => ({ id, status, framework: CODEX_CLI_FRAMEWORK }) },
      sessionManager: { checkSessionWorkState: async (_name: string, opts: { turnOnly: boolean }) => {
        calls++;
        return opts.turnOnly && id === 'first' ? 'working' : 'indeterminate';
      } },
    });
    const read = () => request(a).get('/telegram/topics/42/messages');
    expect((await read()).body.working?.v).toBe(1);
    expect((await read()).body.working?.v).toBe(1);
    expect(calls).toBe(1);
    status = 'completed';
    expect((await read()).body.working).toBeUndefined();
    status = 'running';
    id = 'replacement';
    expect((await read()).body.working).toBeUndefined();
  });
});

describe('topic messages scroll-back', () => {
  it('without before: the recent page, as before', async () => {
    const { a, calls } = app();
    const res = await request(a).get('/telegram/topics/127504/messages?limit=50');
    expect(res.status).toBe(200);
    expect(res.body.messages.map((m: { text: string }) => m.text)).toEqual(['recent']);
    expect(calls[0]).toMatchObject({ fn: 'recent', topicId: 127504, limit: 50 });
  });
  it('with before (ISO or epoch ms): older messages from the log', async () => {
    const { a, calls } = app();
    const iso = '2026-10-31T00:00:00.000Z';
    const r1 = await request(a).get(`/telegram/topics/127504/messages?limit=50&before=${encodeURIComponent(iso)}`);
    expect(r1.status).toBe(200);
    expect(r1.body.messages.map((m: { text: string }) => m.text)).toEqual(['older']);
    expect(calls[0]).toMatchObject({ fn: 'before', topicId: 127504, before: Date.parse(iso), limit: 50 });
    const r2 = await request(a).get(`/telegram/topics/127504/messages?before=${Date.parse(iso)}`);
    expect(r2.status).toBe(200);
    expect(calls[1]).toMatchObject({ fn: 'before', before: Date.parse(iso) });
  });
  it('a malformed before is refused, not ignored', async () => {
    const { a } = app();
    const res = await request(a).get('/telegram/topics/127504/messages?before=yesterday');
    expect(res.status).toBe(400);
  });
  it('supports the stable message-id tie breaker and refuses unbound or malformed ids', async () => {
    const { a } = app();
    const valid = await request(a).get('/telegram/topics/127504/messages?before=2026-10-31T00:00:00Z&beforeMessageId=42');
    expect(valid.status).toBe(200);
    expect(valid.body.historyCursorVersion).toBe(2);
    for (const query of ['beforeMessageId=42', 'before=2026-10-31T00:00:00Z&beforeMessageId=-1', 'before=2026-10-31T00:00:00Z&beforeMessageId=unknown']) {
      expect((await request(a).get(`/telegram/topics/127504/messages?${query}`)).status).toBe(400);
    }
  });
});
