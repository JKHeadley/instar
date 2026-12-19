import express from 'express';
import request from 'supertest';
import { expect, it, vi } from 'vitest';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';

it('keeps public health independent of storage and bounds a slow authenticated read', async () => {
  const store = { healthAsync: vi.fn(async () => ({ count: 3, bytes: 50 })) };
  let complete!: (r: { blobs: number }) => void;
  const pending = new Promise<{ blobs: number }>(resolve => { complete = resolve; });
  const media = { healthAsync: vi.fn(() => pending) };
  const app = express();
  app.use(createRoutes({
    config: { projectName: 'test', projectDir: '/tmp', stateDir: '/tmp/.instar', sessions: {}, authToken: 'test-only' },
    sessionManager: { getCachedRunningSessions: () => ({ count: 0, sessions: [] }) },
    startTime: new Date(), scheduler: null, state: {}, appConversations: { store, media },
  } as unknown as RouteContext));
  const read = () => request(app).get('/health').set('Authorization', 'Bearer test-only');
  const anon = await request(app).get('/health');
  expect(anon.body.healthComponentMs).toBeUndefined();
  expect(media.healthAsync).not.toHaveBeenCalled();
  const [a, b] = await Promise.all([read(), read()]);
  for (const reply of [a, b]) {
    expect(reply.status).toBe(200);
    expect(reply.body.appConversations.count).toBe(3);
    expect(reply.body.appMedia).toBeUndefined();
  }
  complete({ blobs: 7 });
  const result = await read();
  expect(result.body.appMedia.blobs).toBe(7);
  expect(a.body.healthComponentMs.appWait).toBeGreaterThan(0);
  expect(result.body.healthComponentMs.app).toBeGreaterThanOrEqual(0);
  expect(media.healthAsync).toHaveBeenCalledTimes(1);
  expect(store.healthAsync).toHaveBeenCalledTimes(1);
  const after = await request(app).get('/health');
  expect(after.body.appMedia).toBeUndefined();
  expect(after.body.appHealthSamples).toBeUndefined();
});
