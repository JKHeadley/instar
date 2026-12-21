import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { LocalVerifyService } from '../../src/localVerify/LocalVerifyService.js';
import { registerLocalVerifyRoutes } from '../../src/localVerify/localVerifyRoutes.js';
import { MainCreditBudget } from '../../src/localVerify/mainCreditBudget.js';
import { computePolicyHash } from '../../src/localVerify/policy.js';

it('restores the original baseline and spent credit but still queues an unproven head over HTTP', async () => {
  const stateDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lv-proven-main-')));
  const dir = path.join(stateDir, 'state', 'local-verify');
  const runtime = { repo: 'owner/project', machineId: 'studio', nodeVersion: process.version,
    verifierVersion: 'fixture', policyHash: computePolicyHash() };
  const completedAt = Date.parse('2026-12-21T12:00:00Z');
  const head = 'b'.repeat(40);
  const service = new LocalVerifyService({
    ...runtime, stateDir, agentHome: stateDir, expectedGhLogin: 'echo', operatorGhLogin: 'owner',
    remoteUrl: 'https://github.com/owner/project.git', nodePath: process.execPath, mainEntry: '/fixture/run.js',
    protectedList: [], baseEnv: {}, nice: false,
  }, {
    now: () => completedAt + 60_000, prView: async () => null, isPrOpen: async () => false, baseHead: async () => head,
    spawnRun: () => { throw new Error('The only slot is occupied'); },
    foreignSuiteHolders: () => [{ pid: 90123 }], suiteCapacity: () => 1, setTimer: () => {},
    isGroupAlive: () => false, killGroup: () => {}, readProcessArgs: async () => null,
  });
  try {
    const prior = new MainCreditBudget(dir, () => ({ ...runtime, now: completedAt + 1000,
      lease: { holds: true, holder: runtime.machineId, epoch: null } }));
    expect(prior.establish(completedAt)).toBe(true);
    expect(prior.reserve(completedAt, 0)).toBe(true);
    fs.writeFileSync(path.join(dir, 'main-health.json'), JSON.stringify({
      v: 1, machineId: runtime.machineId, state: 'healthy', redHead: null, lastGreenHead: 'a'.repeat(40),
      reason: 'green', updatedAt: new Date(completedAt).toISOString(),
    }));
    await service.boot();
    service.noteMainHead(head);
    await service.settle();
    const app = express();
    registerLocalVerifyRoutes(app, { service: () => service });
    const { body } = await request(app).get('/local-verify').expect(200);
    expect(body.queue).toMatchObject([{ kind: 'main', headSha: head }]);
    expect(service['recoveredBalance']).toEqual({ baselineAt: completedAt, credits: 1 });
    expect(service.mainHealth()).toMatchObject({
      lastGreenHead: 'a'.repeat(40), localBaseline: { completedAt: null, credits: 0, due: true },
    });
  } finally {
    service.shutdown();
    SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'local-verify-proven-main.test.ts' });
  }
});
