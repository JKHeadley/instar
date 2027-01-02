// An older peer can still have a queued update when the owner upgrades first.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRoutes } from '../../src/server/routes.js';
import type { RouteContext } from '../../src/server/routes.js';
import { generateAgentToken, deleteAgentToken } from '../../src/messaging/AgentTokenManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const PROJECT_NAME = 'attention-remote-ack-test';
let AUTH = '';

interface FakeItem {
  id: string;
  priority: string;
  status: string;
}

interface CtxOpts {
  meshSelfId?: string | null;
  items?: FakeItem[];
  /** capture of the last updateAttentionStatus call on THIS ctx (receiver side). */
  updates?: Array<{ id: string; status: string }>;
}

function buildCtx(tmpDir: string, opts: CtxOpts = {}): RouteContext {
  const items = new Map<string, FakeItem>((opts.items ?? []).map((i) => [i.id, i]));
  const updates = opts.updates ?? [];
  return {
    config: {
      projectName: PROJECT_NAME,
      projectDir: tmpDir,
      stateDir: path.join(tmpDir, '.instar'),
      port: 0,
      authToken: AUTH,
    } as never,
    telegram: {
      getAttentionItem: (id: string) => items.get(id),
      getAttentionItems: () => Array.from(items.values()),
      updateAttentionStatus: async (id: string, status: string) => {
        const it = items.get(id);
        if (!it) return false;
        it.status = status;
        updates.push({ id, status });
        return true;
      },
    } as never,
    meshSelfId: opts.meshSelfId ?? 'm_self',
    machinePoolRegistry: { getCapacity: () => null, getCapacities: () => [] } as never,
    listPoolMachines: () => [],
    resolvePeerUrls: null,
    state: { getJobState: () => null, getSession: () => null, listSessions: () => [] } as never,
    sessionManager: null, scheduler: null, relationships: null, feedback: null, dispatches: null,
    updateChecker: null, autoUpdater: null, autoDispatcher: null, quotaTracker: null,
    publisher: null, viewer: null, tunnel: null, evolution: null, watchdog: null,
    triageNurse: null, topicMemory: null, discoveryEvaluator: null, startTime: new Date(),
    mentorRunner: null, currentInboundByTopic: new Map(),
  } as unknown as RouteContext;
}

function mount(tmpDir: string, opts: CtxOpts = {}): express.Express {
  const app = express();
  app.use(express.json());
  app.use('/', createRoutes(buildCtx(tmpDir, opts)));
  return app;
}

const auth = () => ({ Authorization: `Bearer ${AUTH}` });

describe('Attention during a rolling update', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-rack-'));
    AUTH = generateAgentToken(PROJECT_NAME);
  });
  afterEach(async () => {
    deleteAgentToken(PROJECT_NAME);
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'test-cleanup' });
  });

  it('refuses an old completion for an escalated item until the owner acts directly', async () => {
    const updates: Array<{ id: string; status: string }> = [];
    const app = mount(tmpDir, { items: [{ id: 'task', priority: 'HIGH', status: 'OPEN' }], updates });
    const finish = () => request(app).patch('/attention/task').set(auth());
    const stale = await finish().set('X-Instar-Remote-Ack', 'peer').send({ status: 'DONE' });
    expect(stale.status).toBe(425);
    expect(stale.body.error).toBe('stale-superseded');
    expect(updates).toEqual([]);
    const direct = await finish().send({ status: 'DONE' });
    expect(direct.status).toBe(200);
    expect(updates).toEqual([{ id: 'task', status: 'DONE' }]);
  });
});
