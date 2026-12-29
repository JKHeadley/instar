import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { authMiddleware } from '../../src/server/middleware.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { LANES } from '../../src/localVerify/inventory.js';
import { executionKey } from '../../src/localVerify/record.js';
import { projectLocal } from '../../src/localVerify/statusProjection.js';
import { cleanupHarnessDirs, harness, headOf, MIN, REPO, sha, type Harness } from '../helpers/operatorQueueHarness.js';

const base = 11;
const dependent = 22;
const originalMain = sha('b');
const landedMain = sha('e');
const baseTree = sha('c');
const combinedTree = sha('d');
const credential = 'local-fixture-only';
const lanes = LANES.filter(l => l.gating).map(({ name }) => ({
  name, gating: true, files: 1, tests: 1, passed: 1, failed: 0, skipped: 0, todo: 0, seconds: 1,
}));

const services: Harness[] = [];
afterEach(() => {
  for (const h of services.splice(0)) h.svc.shutdown();
  cleanupHarnessDirs();
});

function fixture(stateDir?: string) {
  const h = harness({ prs: [base, dependent, 33], peer: true, stateDir });
  services.push(h);
  const app = express();
  app.use(authMiddleware(credential), express.json());
  app.use(createRoutes({
    config: { projectName: 'echo', projectDir: h.stateDir, stateDir: h.stateDir, port: 0 },
    localVerify: h.svc, sessionManager: { listRunningSessions: () => [] },
    state: { getJobState: () => null, getSession: () => null }, startTime: new Date(),
  } as unknown as RouteContext));
  const http = request(app);
  const post = (body: object) => http.post('/local-verify').set('Authorization', 'Bearer ' + credential).send(body);
  const get = () => http.get(`/local-verify/record?pr=${dependent}&head=${headOf(dependent)}&base=main`)
    .set('Authorization', 'Bearer ' + credential);
  const completed: number[] = [];
  h.seams.onRecord = rec => { completed.push(rec.pr); };
  // Admission asks both: is live main in the base head, and is the base head in the dependent head.
  h.seams.isAncestor = async (ancestor, descendant) =>
    (ancestor === originalMain && descendant === headOf(base)) ||
    (ancestor === headOf(base) && descendant === headOf(dependent));
  const merged = vi.fn(async (pr: number, main: string, head: string) =>
    pr === base && main === landedMain && head === headOf(base));
  h.seams.mergedPr = merged;
  h.seams.commitInfo = async commit => commit === landedMain ? { tree: baseTree, parents: [originalMain], subject: 'Base landed' } : null;
  h.seams.prospectiveMergeTree = async pr => pr === dependent ? {
    state: 'OPEN', baseRefName: 'main', baseSha: landedMain, headSha: headOf(dependent),
    mergeable: 'MERGEABLE', commitSha: sha('f'), parents: [landedMain, headOf(dependent)], tree: combinedTree,
  } : null;
  return { h, http, post, get, completed, merged };
}

type Fixture = ReturnType<typeof fixture>;

async function startPair(f: Fixture) {
  const { h, post } = f;
  h.setHolders([9001]);
  await post({ pr: base }).expect(202);
  await h.runTimers();
  expect(h.peer.runs().map(r => r.pr)).toEqual([base]);
  h.setHolders([]);
  await post({ pr: dependent, stackOnPr: base }).expect(202);
  await h.settle();
  expect(h.startedPrs()).toEqual([dependent]);
}

function projection(h: Harness, main: string) {
  return projectLocal({
    repo: REPO, pr: { number: dependent, eligible: true, floor: 'local', headSha: headOf(dependent), baseRefName: 'main' },
    record: h.svc.getRecord(dependent, headOf(dependent), 'main'), verifying: false,
    mainHealth: { state: 'healthy', mainHeadSha: main },
  }).state;
}

async function expectHidden(f: Fixture, testedBase: string) {
  await f.get().expect(404);
  expect(projection(f.h, landedMain)).toBe('pending');
  // Reuse is keyed by execution inputs across PRs. A same-PR request alone could mask a leaked cache entry.
  expect(f.h.svc['execIndex'].has(executionKey(headOf(dependent), testedBase))).toBe(false);
  expect(f.completed).not.toContain(dependent);
}

async function finishDependent(f: Fixture) {
  await startPair(f);
  const testedBase = f.h.inputOf(0).baseSha;
  await f.h.finishAs(0, 'success', { mergeTree: combinedTree, lanes });
  await f.h.svc.tick();
  expect(f.h.svc.stackedInfo()).toContainEqual(expect.objectContaining({ pr: dependent, basePr: base, provisional: true }));
  await expectHidden(f, testedBase);
  return testedBase;
}

describe('authenticated stacked Local Verify requests', () => {
  it('uses only the explicit stack route to overlap a local parent with its peer child', async () => {
    const { h, post, get } = fixture();
    h.svc.setRoutineMainDispatch(() => ({
      enabled: true, groupPr: base, preferredPeerMachineId: 'peer1', allowPeerStackOnLocal: true,
    }));
    h.svc.noteMainHead(originalMain, false);
    await post({ pr: base }).expect(202);
    await h.runTimers();
    expect(h.startedPrs()).toEqual([base]);
    await post({ pr: 33 }).expect(202);
    await h.runTimers();
    expect(h.peer.runs()).toEqual([]);
    await post({ pr: dependent, stackOnPr: base }).expect(202);
    await h.runTimers();
    expect(h.peer.runs()).toMatchObject([{ pr: dependent, stackPin: {
      basePr: base, baseHeadSha: headOf(base), headSha: headOf(dependent), observedMainSha: originalMain,
    } }]);
    await get().expect(404);
  });

  it('requires authentication for both request shapes and still serves ordinary results', async () => {
    const f = fixture();
    for (const body of [{ pr: dependent }, { pr: dependent, stackOnPr: base }]) {
      await f.http.post('/local-verify').send(body).expect(401);
    }
    expect(f.h.startedPrs()).toEqual([]);
    expect(f.h.queued()).toEqual([]);
    await f.post({ pr: dependent }).expect(202);
    await f.h.finishAs(0, 'success', { lanes });
    await f.get().expect(200);
    expect((await f.post({ pr: dependent }).expect(200)).body.status).toBe('recorded');
    expect(f.h.startedPrs()).toEqual([dependent]);
  });

  it('refuses a self dependency, malformed dependency or supplied base SHA before admission', async () => {
    const f = fixture();
    for (const stackOnPr of [dependent, 0, -1, 1.5, '11', [base], null]) {
      await f.post({ pr: dependent, stackOnPr }).expect(400);
    }
    for (const body of [{ pr: dependent }, { pr: dependent, stackOnPr: base }]) {
      await f.post({ ...body, baseSha: headOf(base) }).expect(400);
    }
    await f.post({ pr: dependent, stackOnPr: base }).expect(409);
    expect(f.h.startedPrs()).toEqual([]);
    expect(f.h.queued()).toEqual([]);
  });

  it('accepts an active base on the other lane and refuses to use its dependent as another base', async () => {
    const f = fixture();
    await startPair(f);
    const response = await f.post({ pr: 33, stackOnPr: dependent }).expect(409);
    expect(response.body).toEqual({ ok: false, code: 'stack-nested' });
    expect(f.h.queued()).not.toContain(33);
    expect(f.h.startedPrs()).not.toContain(33);
  });

  it('keeps provisional success hidden on repeated requests, journal replay and restart', async () => {
    const f = fixture();
    const testedBase = await finishDependent(f);
    expect((await f.post({ pr: dependent }).expect(202)).body.status).toBe('stacked-pending');
    await f.h.svc.rebuildIndex();
    await expectHidden(f, testedBase);
    f.h.svc.shutdown();
    const restarted = fixture(f.h.stateDir);
    await restarted.h.svc.boot();
    await restarted.h.settle();
    await expectHidden(restarted, testedBase);
  });

  it.each(['confirmed', 'different PR merged', 'different main tree', 'different prospective tree'] as const)(
    'requires a landed parent before credit or ordinary verification: %s', async scenario => {
      const f = fixture();
      const testedBase = await finishDependent(f);
      // The peer loses the base attempt. Finish its retry locally to get a real indexed base green.
      // It came back with another version, so it takes no new work.
      f.h.peer.setStatus({ inFlight: null, verifierVersion: '0.9.0', policyHash: 'f'.repeat(64), slotBusy: false });
      f.h.peer.setResult(() => ({ state: 'unknown' }));
      f.h.advance(MIN);
      await f.h.svc.tick();
      f.h.advance(3 * MIN);
      await f.h.svc.tick();
      await f.h.runTimers();
      expect(f.h.startedPrs()).toEqual([dependent, base]);
      await f.h.finishAs(1, 'success', { mergeTree: baseTree, lanes });
      await f.h.svc.tick();
      await expectHidden(f, testedBase);
      expect(f.merged).not.toHaveBeenCalled();
      f.h.open[base] = false;
      f.h.setBase('main', landedMain);
      f.h.views[dependent].baseRefOid = landedMain;
      if (scenario === 'different PR merged') f.merged.mockResolvedValue(false);
      if (scenario === 'different main tree') {
        f.h.seams.commitInfo = async () => ({ subject: 'Different contents', parents: [originalMain], tree: sha('8') });
      }
      if (scenario === 'different prospective tree') {
        const prospective = f.h.seams.prospectiveMergeTree!;
        f.h.seams.prospectiveMergeTree = async pr => {
          const p = await prospective(pr);
          return p && { ...p, tree: sha('9') };
        };
      }
      await f.h.svc.tick();
      await f.h.settle();
      expect(f.merged).toHaveBeenCalledWith(base, landedMain, headOf(base));
      if (scenario === 'confirmed') {
        const { body } = await f.get().expect(200);
        expect(body.record).toMatchObject({ pr: dependent, headSha: headOf(dependent), baseSha: testedBase, mergeTree: combinedTree });
        expect(projection(f.h, landedMain)).toBe('success');
        expect(f.completed.filter(pr => pr === dependent)).toEqual([dependent]);
        expect(f.h.startedPrs()).toEqual([dependent, base]);
      } else if (scenario === 'different PR merged') {
        await expectHidden(f, testedBase);
        const held = await f.post({ pr: dependent }).expect(409);
        expect(held.body).toMatchObject({ ok: false, code: 'stack-dependency-held' });
        await f.h.settle();
        expect(f.h.startedPrs()).toEqual([dependent, base]);
        expect(f.h.queued()).not.toContain(dependent);
        await expectHidden(f, testedBase);
      } else {
        await expectHidden(f, testedBase);
        expect(f.h.startedPrs()).toEqual([dependent, base, dependent]);
        expect(f.h.inputOf(2)).toMatchObject({ pr: dependent, headSha: headOf(dependent), baseSha: landedMain });
        await f.h.finishAs(2, 'success', { lanes });
        expect((await f.get().expect(200)).body.record.baseSha).toBe(landedMain);
      }
    },
  );
});
