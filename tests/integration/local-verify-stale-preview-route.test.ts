/**
 * Tier-2 tests for the stale merge preview proof through the real routes
 * (docs/specs/local-verify-stale-preview-proof.md): GET /local-verify reports the switch and its
 * decisions under `stacked.stalePreview`; with the switch off a stale preview keeps the dependent's
 * green hidden; with it on, an authenticated stacked request whose parent landed while GitHub's
 * preview stayed stale is credited once, on live main, with no repeat run.
 */

import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { authMiddleware } from '../../src/server/middleware.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { LANES } from '../../src/localVerify/inventory.js';
import type { IndependentMergeResult } from '../../src/localVerify/stalePreviewProof.js';
import { cleanupHarnessDirs, harness, headOf, MIN, sha, type Harness } from '../helpers/operatorQueueHarness.js';

const base = 4655;
const dependent = 4656;
const originalMain = sha('b'); // 370643e4
const landedMain = sha('e'); // de7b971c
const baseTree = sha('c'); // f651f1c3
const combinedTree = sha('d'); // ea62c407
const stalePreview = sha('8'); // e85bac71
const credential = 'local-fixture-only';
const lanes = LANES.filter(l => l.gating).map(({ name }) => ({
  name, gating: true, files: 1, tests: 1, passed: 1, failed: 0, skipped: 0, todo: 0, seconds: 1,
}));

const services: Harness[] = [];
afterEach(() => {
  for (const h of services.splice(0)) h.svc.shutdown();
  cleanupHarnessDirs();
});

function fixture(enabled: boolean) {
  const h = harness({ prs: [base, dependent], peer: true });
  services.push(h);
  const app = express();
  app.use(authMiddleware(credential), express.json());
  app.use(createRoutes({
    config: { projectName: 'echo', projectDir: h.stateDir, stateDir: h.stateDir, port: 0 },
    localVerify: h.svc, sessionManager: { listRunningSessions: () => [] },
    state: { getJobState: () => null, getSession: () => null }, startTime: new Date(),
  } as unknown as RouteContext));
  const http = request(app);
  const auth = (r: request.Test) => r.set('Authorization', 'Bearer ' + credential);
  const completed: number[] = [];
  h.seams.onRecord = rec => { completed.push(rec.pr); };
  h.seams.isAncestor = async (ancestor, descendant) =>
    (ancestor === originalMain && descendant === headOf(base)) || (ancestor === headOf(base) && descendant === headOf(dependent));
  h.seams.mergedPr = async (pr, main, head) => pr === base && main === landedMain && head === headOf(base);
  h.seams.commitInfo = async commit => commit === landedMain ? { tree: baseTree, parents: [originalMain], subject: 'group (#4655)' } : null;
  // GitHub's preview stays on the pre-landing main (first parent), with the tested tree.
  h.seams.prospectiveMergeTree = async pr => pr === dependent ? {
    state: 'OPEN', baseRefName: 'main', baseSha: originalMain, headSha: headOf(dependent),
    mergeable: 'MERGEABLE', commitSha: stalePreview, parents: [originalMain, headOf(dependent)], tree: combinedTree,
  } : null;
  const independent = vi.fn(async (): Promise<IndependentMergeResult> => ({
    ok: true, tree: combinedTree, mergeBase: originalMain, mainParents: [originalMain], childHasBaseHead: true, usedAlternates: true, ms: 900,
  }));
  h.seams.independentMergeTree = independent;
  h.svc.setStalePreviewProofEnabled(() => enabled);
  return { h, http, auth, completed, independent };
}

async function provisionalThenLanded(f: ReturnType<typeof fixture>) {
  const { h, http, auth } = f;
  h.setHolders([9001]);
  await auth(http.post('/local-verify')).send({ pr: base }).expect(202);
  await h.runTimers();
  h.setHolders([]);
  await auth(http.post('/local-verify')).send({ pr: dependent, stackOnPr: base }).expect(202);
  await h.settle();
  await h.finishAs(0, 'success', { mergeTree: combinedTree, lanes });
  await h.svc.tick();
  // The base attempt on the peer is lost; its retry finishes here as a real indexed green.
  // The peer came back with another version, so it takes no new work.
  h.peer.setStatus({ inFlight: null, verifierVersion: '0.9.0', policyHash: 'f'.repeat(64), slotBusy: false });
  h.peer.setResult(() => ({ state: 'unknown' }));
  h.advance(MIN);
  await h.svc.tick();
  h.advance(3 * MIN);
  await h.svc.tick();
  await h.runTimers();
  await h.finishAs(1, 'success', { mergeTree: baseTree, lanes });
  await h.svc.tick();
  h.open[base] = false;
  h.setBase('main', landedMain);
}

describe('GET /local-verify stacked.stalePreview', () => {
  it('requires authentication and reports the switch off by default', async () => {
    const f = fixture(false);
    await f.http.get('/local-verify').expect(401);
    const { body } = await f.auth(f.http.get('/local-verify')).expect(200);
    expect(body.stacked.stalePreview).toMatchObject({ enabled: false, proven: 0, refused: 0, fallbacksAfterStale: 0, last: null });
  });

  it('off: a stale preview keeps the dependent hidden and never runs the calculation', async () => {
    const f = fixture(false);
    await provisionalThenLanded(f);
    await f.h.svc.tick();
    await f.h.settle();
    await f.auth(f.http.get(`/local-verify/record?pr=${dependent}&head=${headOf(dependent)}&base=main`)).expect(404);
    expect(f.independent).not.toHaveBeenCalled();
    const { body } = await f.auth(f.http.get('/local-verify')).expect(200);
    expect(body.stacked.stalePreview.enabled).toBe(false);
    expect(body.stacked.stalePreview.reasons.disabled).toBeGreaterThanOrEqual(1);
    expect(body.stacked.stalePreview.proven).toBe(0);
    expect(f.completed).not.toContain(dependent);
  });

  it('on: the dependent is credited once on live main, no repeat run, and the decision is reported', async () => {
    const f = fixture(true);
    await provisionalThenLanded(f);
    await f.h.svc.tick();
    await f.h.settle();
    const { body: rec } = await f.auth(f.http.get(`/local-verify/record?pr=${dependent}&head=${headOf(dependent)}&base=main`)).expect(200);
    expect(rec.record).toMatchObject({ pr: dependent, headSha: headOf(dependent), mergeTree: combinedTree });
    expect(f.independent).toHaveBeenCalledTimes(1);
    expect(f.independent).toHaveBeenCalledWith({ mainSha: landedMain, headSha: headOf(dependent), ancestorSha: headOf(base) });
    expect(f.completed.filter(pr => pr === dependent)).toEqual([dependent]);
    expect(f.h.startedPrs()).toEqual([dependent, base]); // no repeat run of the dependent
    const { body } = await f.auth(f.http.get('/local-verify')).expect(200);
    expect(body.stacked.stalePreview).toMatchObject({ enabled: true, proven: 1, last: { pr: dependent, outcome: 'proven' } });
    expect(body.stacked.open).toEqual([]);
  });
});
