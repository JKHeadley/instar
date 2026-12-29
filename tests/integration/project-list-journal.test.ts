import { expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import * as work from '../../src/server/workProjectsRoutes.js';
import { createMomentumUnionReader, type MomentumUnionRead } from '../../src/core/ProjectMomentumUnion.js';

it('shares one journal read between owner requests and renews it when the list expires', async () => {
  const app = express();
  const router = express.Router();
  app.use((req, _res, next) => {
    if (req.get('x-member')) Object.assign(req, { instarDevicePerson: { ok: true, role: 'team', tier: 'member', userId: 'p' } });
    next();
  });
  app.use(router);
  let now = Date.now();
  let calls = 0;
  const read = createMomentumUnionReader({ selfMachineId: 'local', peers: null,
    journal: { flush() {}, readKindComplete: () => { calls++; return { complete: true, entries: [] }; } } });
  const load = 'readListMomentum' in work ? work.readListMomentum as (fn: typeof read) => MomentumUnionRead : (fn: typeof read) => fn();
  const keys: string[] = [];
  work.mountProjectsRoutes(router, {
    now: () => now, bearerOk: (req) => req.get('authorization') === 'Bearer fixture',
    projects: () => [], boardFor: () => ({ status: 200, body: { lanes: [] } }),
    registryTopics: () => work.readRegistryTopics({
      tracker: { list: ({ status } = {}) => status ? [] : ['21', '22'].map(id => ({
        id, title: 'Garden ' + id, kind: 'project', status: 'active', telegramTopicId: id,
      })), readStatus: () => ({ loadError: null, dropped: 0 }) },
      closedProjects: () => new Map(), otherMachine: () => false, topicName: () => null, chiefOfStaffTopicId: null,
    }),
    appsFor: key => { keys.push(key); load(read); return null; },
  });
  const owner = (url: string) => request(app).get(url).set('Authorization', 'Bearer fixture').expect(200);
  const first = await owner('/work/projects');
  expect(keys.sort()).toEqual(['telegram:21', 'telegram:22']);
  expect(calls).toBe(1);
  expect((await owner('/mobile/work/projects')).body).toEqual(first.body);
  now += work.PROJECTS_CACHE_MS;
  const member = await request(app).get('/mobile/work/projects').set('x-member', '1').expect(200);
  expect(member.body).toEqual({ schemaVersion: 1, viewer: { role: 'member' }, projects: [], notInProject: [], sources: [], complete: true, couldNotCheck: [] });
  expect(calls).toBe(1);
  await owner('/mobile/work/projects');
  expect(calls).toBe(2);
  expect(keys).toHaveLength(4);
});
