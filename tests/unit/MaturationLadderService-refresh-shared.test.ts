/**
 * At boot the scorer's first pass (10s) and the ladder's own first read (15s) both called
 * refresh(); the synchronous start of each read held the server about 3s. A call made while
 * a read is in flight shares it, and hasRefreshed lets the boot timer skip a repeat.
 */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MaturationLadderService, type MaturationLadderDeps } from '../../src/monitoring/MaturationLadderService.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const roots: string[] = [];
afterEach(() => { for (const r of roots.splice(0)) SafeFsExecutor.safeRmSync(r, { recursive: true, force: true, operation: 'tests/unit/MaturationLadderService-refresh-shared.test.ts:cleanup' }); });

const ran = { id: 'ran', role: 'ran', source: 'jsonl-log', ref: { file: 'logs/x.jsonl', where: { kind: 'fired' }, value: 'count' }, direction: 'at-least', threshold: 2, minSamples: 1, windowDays: 14 };
const harm = { id: 'harm', role: 'harm', source: 'jsonl-log', ref: { file: 'logs/x.jsonl', where: { kind: 'error' }, value: 'count' }, direction: 'at-most', threshold: 0, minSamples: 2, windowDays: 14 };
const entry = {
  id: 'monitoring.x', title: 'X feature', flag: { path: 'monitoring.x' }, disposition: 'ladder', final: 'default-on', risk: 'standard',
  tracking: { state: 'measured', plan: 'its log' },
  rungs: { 'dev-agent-live': { soakDays: 3, advance: { kind: 'config', set: { 'monitoring.x.dryRun': false } }, metrics: [ran, harm] }, fleet: { soakDays: 7, advance: { kind: 'code' }, metrics: [ran, harm] } },
};

function make() {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ladder-refresh-shared-'));
  roots.push(projectDir);
  fs.mkdirSync(path.join(projectDir, 'logs'), { recursive: true });
  const counts = { configReads: 0 };
  const deps: MaturationLadderDeps = {
    projectDir, machine: 'm1', now: () => 100 * 86_400_000,
    readRegistry: () => JSON.stringify({ schema: 'feature-ladders/1', entries: [entry] }),
    readLiveConfig: () => { counts.configReads++; return { developmentAgent: true, monitoring: { x: { dryRun: true } } }; },
    shippedDefaults: () => ({}),
    d7: {
      registerMaturationProjection: () => {},
      readMaturationProjection: () => null,
      maturationContractHash: () => 'hash',
      evaluations: () => [],
    },
    featureMetrics: null,
    guardEffective: () => new Map(),
    commitments: { record: () => ({ id: 'CMT-1' }), getActive: () => [] },
    holdsLease: () => true,
    reviewTopic: () => null,
    isCoherenceCritical: () => false,
    setConfig: () => {},
    isDevelopmentAgent: () => true,
  };
  return { svc: new MaturationLadderService(deps), counts };
}

describe('MaturationLadderService.refresh shares an in-flight read', () => {
  it('runs one read for two calls made back to back', async () => {
    const { svc, counts } = make();
    expect(svc.hasRefreshed).toBe(false);
    const before = counts.configReads;

    const first = svc.refresh();
    const second = svc.refresh();

    expect(second).toBe(first);
    await Promise.all([first, second]);
    expect(counts.configReads - before).toBe(1);
    expect(svc.hasRefreshed).toBe(true);
  });

  it('reads again once the earlier read has finished', async () => {
    const { svc, counts } = make();
    await svc.refresh();
    const afterFirst = counts.configReads;

    await svc.refresh();

    expect(counts.configReads - afterFirst).toBe(1);
  });
});
