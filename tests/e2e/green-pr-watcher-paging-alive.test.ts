// safe-fs-allow: test file — temporary cleanup uses SafeFsExecutor.
/**
 * Tier-3 lifecycle: the production watcher started as server.ts starts it, over 155 open PRs on
 * main. Its routes answer 200, its listing reads every page, and it reaches the green ranked
 * 155th (watcher paging, 2026-12-13 Pacific) exactly once. Once heads are stable, an acting
 * pass makes at most AUTO_VERIFY_REQUESTS_PER_PASS automatic verify requests into the real
 * LocalVerifyService.request, each costing two PR views and one branch read; the next pass
 * continues the stored cycle; a corrupt check on a later page stops everything.
 */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import request from 'supertest'; import { afterEach, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { OPEN_PR_LIST_PAGE_SIZE } from '../../src/monitoring/greenPrOpenPrList.js';
import { AUTO_VERIFY_REQUESTS_PER_PASS, VERIFY_HEAD_STABLE_MS, mainOnlyUnknown } from '../../src/monitoring/GreenPrAutoMerger.js';
import { watcherPagingFixture } from '../helpers/watcher-paging-fixture.js';

const clean: Array<() => void> = []; afterEach(() => { for (const fn of clean.splice(0)) fn(); });
it('started watcher lists past the first 100 open PRs and merges the 155th once', async () => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'watcher-paging-alive-'))), f = watcherPagingFixture(home);
  clean.push(() => { f.watcher.stop(); SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'watcher-paging-alive' }); });
  f.watcher.start(); expect(f.watcher.configurationView().ok).toBe(true);
  expect((await request(f.app).get('/green-pr-automerge')).status).toBe(200);
  expect((await request(f.app).post('/green-pr-automerge/tick')).status).toBe(200);
  const second = await request(f.app).post('/green-pr-automerge/tick');
  expect(second.status).toBe(200);
  expect(second.body).toMatchObject({ acted: true });
  expect(f.attempts.map((a) => a.pr)).toEqual([155]);
  expect(f.listPages()).toBeGreaterThanOrEqual(2 * Math.ceil(155 / OPEN_PR_LIST_PAGE_SIZE));
  expect(f.auditLines().filter((l) => l.event === 'list-read').length).toBeGreaterThanOrEqual(2);
  // Past the stable window ~100 own heads have no record: one pass requests only the budget.
  f.clock.t += VERIFY_HEAD_STABLE_MS;
  const requests = f.verifyRequests.length;
  expect(f.seamReads()).toEqual({ prView: 0, isPrOpen: 0, baseHead: 0 });
  expect((await request(f.app).post('/green-pr-automerge/tick')).status).toBe(200);
  expect(f.verifyRequests.length - requests).toBe(AUTO_VERIFY_REQUESTS_PER_PASS);
  expect(f.seamReads()).toEqual({ prView: 3, isPrOpen: 3, baseHead: 3 });
  expect(f.verifyResults.map((r) => r.result)).toEqual(Array(3).fill(expect.objectContaining({ ok: true, status: 'queued' })));
  const firstThree = f.verifyRequests.slice(requests);
  expect(f.deps.loadState().verifyCycle?.length).toBeGreaterThan(0);
  // The next pass continues the stored cycle: three new heads, never one served on the last pass.
  f.clock.t += 10 * 60_000;
  expect((await request(f.app).post('/green-pr-automerge/tick')).status).toBe(200);
  const nextThree = f.verifyRequests.slice(requests + 3);
  expect(nextThree).toHaveLength(3);
  expect(nextThree.some((n) => firstThree.includes(n))).toBe(false);
  // A corrupt check on the last page: the tick fails as a list failure, no request, no attempt.
  f.fault(Math.ceil(155 / OPEN_PR_LIST_PAGE_SIZE), 'corrupt-check');
  f.clock.t += 10 * 60_000;
  const before = f.verifyRequests.length, attempts = f.attempts.length;
  const failed = await request(f.app).post('/green-pr-automerge/tick');
  expect(failed.status).toBe(200);
  expect(failed.body).toMatchObject({ acted: false, reason: 'list-failed' });
  expect(f.verifyRequests.length).toBe(before);
  expect(f.attempts.length).toBe(attempts);
  // PR 155 already merged. The last malformed check belongs to PR 154.
  expect(f.alerts).toEqual([expect.objectContaining({ summary: expect.stringContaining('#154') })]);
  const beforeClear = f.clears.length;
  await f.deps.refetchHandoffPr!(41);
  expect(f.clears).toHaveLength(beforeClear);
  f.clearFaults();
  f.clock.t += 10 * 60_000;
  expect((await request(f.app).post('/green-pr-automerge/tick')).status).toBe(200);
  expect(f.clears.slice(beforeClear)).toEqual([f.alerts[0].id]);
});

it("the server's own line asks as if by hand only on a main that is unknown, and only for a head without a record", () => {
  // The fixture above holds a copy of this line. This case runs the line that is really in server.ts.
  const source = fs.readFileSync(path.resolve('src/commands/server.ts'), 'utf8');
  const line = /^ +requestVerify: (\(pr, at\) => svc\.request\(.+\)),$/m.exec(source)?.[1];
  expect(line).toBeDefined();
  expect(source).toMatch(/^ +mainState: \(\) => svc\.mainHealth\(\),$/m);
  const unknown = { state: 'main-suspect', redHead: null, reason: 'boot-unknown' };
  const at = { head: 'a'.repeat(40), base: 'main' };
  const explicit = (main: object, record: object | null, where?: typeof at) => {
    let got: unknown;
    const svc = { mainHealth: () => main, getRecord: (pr: number, head: string, base: string) => (pr === 7 && head === at.head && base === 'main' ? record : null),
      request: (pr: number, o: { explicit: boolean }) => { got = [pr, o.explicit]; } };
    (new Function('svc', 'mainOnlyUnknown', `return ${line}`)(svc, mainOnlyUnknown) as (pr: number, at?: object) => void)(7, where);
    return got;
  };
  expect(explicit(unknown, null, at)).toEqual([7, true]);
  expect(explicit(unknown, null)).toEqual([7, false]);
  expect(explicit(unknown, { outcome: 'failure' }, at)).toEqual([7, false]);
  expect(explicit({ ...unknown, redHead: 'f'.repeat(40) }, null, at)).toEqual([7, false]);
  expect(explicit({ state: 'healthy', redHead: null, reason: 'green' }, null, at)).toEqual([7, false]);
});
