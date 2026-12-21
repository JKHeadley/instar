/**
 * Tier-3: green pull request auto-merge at the fleet rung (maturation brief
 * 2026-12-16/18), on the production path. Configs go through the update path
 * (applyDefaults: a saved false is kept, a missing value gets the new default),
 * and the boot decision
 * server.ts makes is replayed:
 *   - a plain install (no instar checkout) stays inert: no watcher;
 *   - a non-development agent with a checkout and a login is not built either
 *     (the spec's scoped-GitHub-App precondition, enforced in code);
 *   - a development agent without expectedGhLogin is on but unarmed: never started;
 *   - an armed agent (production deps from buildGreenPrDeps + the real latch
 *     store) is alive over the real routes, registers its guard runtime, and its
 *     halt seam closes the merge gate that only the operator's PIN reopens.
 */
import { describe, it, expect, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { applyDefaults, getMigrationDefaults } from '../../src/config/ConfigDefaults.js';
import { buildGreenPrDeps, buildGuardLatchStore, greenPrBootDecision, isAnalyzableGreenPrRepo, type GreenPrWiringOpts } from '../../src/monitoring/greenPrAutomergeWiring.js';
import { GreenPrAutoMerger } from '../../src/monitoring/GreenPrAutoMerger.js';
import { GuardRegistry } from '../../src/monitoring/GuardRegistry.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';

const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'green-pr-automerge-fleet-default-lifecycle.test.ts' }); });

const PIN = '424242';

function home(): { home: string; stateDir: string } {
  const h = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gpr-fleet-e2e-')));
  dirs.push(h);
  const stateDir = path.join(h, '.instar');
  fs.mkdirSync(stateDir);
  return { home: h, stateDir };
}

function wiringOpts(h: string, stateDir: string, login: string): GreenPrWiringOpts {
  const ghExec = async (args: string[]) => {
    if (args[0] === 'pr' && args[1] === 'list') return { stdout: '[]', stderr: '', code: 0 };
    if (args[0] === 'api' && args[1] === 'graphql') return { stdout: JSON.stringify({ data: { viewer: { login: login || 'me' }, repository: { pullRequests: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] } } } }), stderr: '', code: 0 };
    return { stdout: '', stderr: '', code: 0 };
  };
  return {
    repoPath: h, safeMergePath: path.join(h, 'safe-merge.mjs'), stateDir, machineId: 'm1',
    repo: 'JKHeadley/instar', agentNamespace: 'echo', expectedGhLogin: login,
    mergeTimeoutMs: 1_500_000, mergeKillGraceMs: 60_000,
    holdsLease: () => true, leaseEpoch: () => 1, postAttentionAggregate: async () => {},
    auditPath: path.join(h, 'logs', 'green-pr-automerge.jsonl'), ghExec,
  } as GreenPrWiringOpts;
}

function app(stateDir: string, h: string, watcher: GreenPrAutoMerger | null, latches: ReturnType<typeof buildGuardLatchStore> | null): express.Express {
  const a = express();
  a.use(express.json());
  a.use(createRoutes({
    config: { projectName: 'echo', projectDir: h, stateDir, port: 0, dashboardPin: PIN } as never,
    sessionManager: { listRunningSessions: () => [] } as never,
    state: { getJobState: () => null, getSession: () => null } as never,
    greenPrAutoMerger: watcher, guardLatchStore: latches, startTime: new Date(),
  } as unknown as RouteContext));
  return a;
}

describe('green PR auto-merge fleet default (production path)', () => {
  it('the update path keeps a saved false, gives an agent with no saved value the new default, and that agent merges nothing until armed', async () => {
    const { home: h, stateDir } = home();
    // A saved `false` (old default or deliberate off: indistinguishable) is kept.
    const saved: Record<string, unknown> = { projectName: 'fleet-agent', monitoring: { greenPrAutoMerge: { enabled: false, expectedGhLogin: '' } } };
    applyDefaults(saved, getMigrationDefaults('standalone'));
    expect((saved.monitoring as { greenPrAutoMerge: Record<string, unknown> }).greenPrAutoMerge.enabled).toBe(false);
    // No saved value: the add-missing defaults give it the new default.
    const config: Record<string, unknown> = { projectName: 'fleet-agent' };
    applyDefaults(config, getMigrationDefaults('standalone'));
    const gp = (config.monitoring as { greenPrAutoMerge: Record<string, unknown> }).greenPrAutoMerge;
    expect(gp.enabled).toBe(true);

    // Plain install: no checkout → server.ts builds no watcher → routes 503.
    const opts = wiringOpts(h, stateDir, '');
    expect(isAnalyzableGreenPrRepo(opts.repoPath, opts.safeMergePath)).toBe(false);
    expect(greenPrBootDecision({ analyzableRepo: isAnalyzableGreenPrRepo(opts.repoPath, opts.safeMergePath), developmentAgent: config.developmentAgent, agentNamespace: 'fleet-agent' })).toBe('no-repo');
    expect((await request(app(stateDir, h, null, null)).get('/green-pr-automerge')).status).toBe(503);

    // Make it a real checkout: a fleet (non-development) agent with a login still gets no watcher.
    fs.mkdirSync(path.join(h, '.git'));
    fs.mkdirSync(path.join(h, 'scripts'));
    fs.writeFileSync(path.join(h, 'scripts', 'safe-merge.mjs'), '');
    fs.writeFileSync(opts.safeMergePath, '');
    expect(isAnalyzableGreenPrRepo(opts.repoPath, opts.safeMergePath)).toBe(true);
    expect(greenPrBootDecision({ analyzableRepo: true, developmentAgent: config.developmentAgent, agentNamespace: 'fleet-agent' })).toBe('not-development-agent');
    // A second development agent is not built either; only the pinned one is.
    expect(greenPrBootDecision({ analyzableRepo: true, developmentAgent: true, agentNamespace: 'fleet-agent' })).toBe('not-authorized-agent');
    expect(greenPrBootDecision({ analyzableRepo: true, developmentAgent: true, agentNamespace: 'echo' })).toBe('build');

    // A development agent's checkout but no login: constructed, refused as exactly the unarmed case, never started.
    const latches = buildGuardLatchStore(opts);
    const watcher = new GreenPrAutoMerger(buildGreenPrDeps(opts, latches), { ...gp, agentNamespace: 'echo', repo: 'JKHeadley/instar' } as never);
    expect(watcher.configurationIssues).toEqual(['expectedGhLogin is empty']);
    watcher.start();
    expect(watcher.guardStatus().enabled).toBe(false);
    const res = await request(app(stateDir, h, watcher, latches)).get('/green-pr-automerge');
    expect(res.status).toBe(200);
    expect(res.body.configuration.identityConfigured).toBe(false);
    watcher.stop();
  });

  it('an armed agent is alive, registers its guard runtime, and its halt seam closes the gate until the PIN', async () => {
    const { home: h, stateDir } = home();
    const opts = wiringOpts(h, stateDir, 'EchoOfDawn');
    const latches = buildGuardLatchStore(opts);
    const deps = buildGreenPrDeps(opts, latches);
    // Wiring integrity: the production deps carry a real halt, not a no-op.
    expect(typeof deps.haltMerging).toBe('function');

    const watcher = new GreenPrAutoMerger(deps, { agentNamespace: 'echo', repo: 'JKHeadley/instar', enabled: true, expectedGhLogin: 'EchoOfDawn', dryRun: true } as never);
    expect(watcher.configurationOk).toBe(true);
    watcher.start();
    try {
      const registry = new GuardRegistry();
      registry.register('monitoring.greenPrAutoMerge.enabled', () => watcher.guardStatus());
      const read = registry.read('monitoring.greenPrAutoMerge.enabled');
      expect(read.kind).toBe('ok');
      expect(read.kind === 'ok' && read.status.enabled).toBe(true);

      const a = app(stateDir, h, watcher, latches);
      const alive = await request(a).get('/green-pr-automerge');
      expect(alive.status).toBe(200);
      expect(alive.body.gate.mergeAllowed).toBe(true);

      const latchId = deps.haltMerging!('merged-at-unexpected-head: PR #4242');
      expect(latchId).toBeTruthy();
      const halted = await request(a).get('/green-pr-automerge');
      expect(halted.body.gate.mergeAllowed).toBe(false);
      expect(halted.body.gate.reason).toBe('rollback');
      // A tick under the stop does nothing.
      expect((await request(a).post('/green-pr-automerge/tick')).body.reason).toBe('disabled:rollback');

      expect((await request(a).post('/green-pr-automerge/enable').send({})).status).toBe(403);
      expect((await request(a).post('/green-pr-automerge/enable').send({ pin: PIN })).status).toBe(200);
      expect((await request(a).get('/green-pr-automerge')).body.gate.mergeAllowed).toBe(true);
    } finally {
      watcher.stop();
    }
  });
});
