import fs from 'node:fs';
import path from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { cleanupHarnessDirs, harness, headOf, sha } from '../../helpers/operatorQueueHarness.js';

afterEach(cleanupHarnessDirs);

it('keeps a low-space change queued without reserving a slot, then admits at the exact floor', async () => {
  const h = harness({ prs: [1] });
  let free = 99;
  const priority: boolean[] = [];
  h.seams.setSuitePriority = active => { priority.push(active); };
  h.seams.localStartDisk = { minimumKiB: 100, availableKiB: () => free };
  await h.svc.request(1);
  await h.svc.tick();
  expect(h.startedPrs()).toEqual([]);
  expect(priority).not.toContain(true);
  expect(h.queued()).toEqual([1]);
  expect(h.auditsOf('local-start-declined')).toEqual([expect.objectContaining({
    pr: 1, headSha: headOf(1), minimumKiB: 100, availableKiB: 99, reason: 'below-floor',
  })]);
  free = 100;
  await h.svc.tick();
  expect(h.startedPrs()).toEqual([1]);
  free = 0;
  await h.svc.tick();
  expect(h.svc.snapshot().inFlight?.pr).toBe(1);
});

it('lets the peer take the same queued change while local space stays low', async () => {
  const h = harness({ prs: [1], peer: true });
  h.seams.localStartDisk = { minimumKiB: 100, availableKiB: () => 0 };
  await h.svc.request(1);
  await h.runTimers();
  expect(h.startedPrs()).toEqual([]);
  expect(h.peer.runs().map(r => r.pr)).toEqual([1]);
});

it('rechecks free space after the protected main read', async () => {
  const h = harness({ prs: [] });
  let free = 101;
  h.seams.localStartDisk = { minimumKiB: 100, availableKiB: () => free };
  h.seams.readMainForDispatch = async () => { free = 99; return sha('e'); };
  h.svc.noteMainHead(sha('e'));
  await h.svc.tick();
  await h.settle();
  expect(h.startedPrs()).toEqual([]);
  expect(free).toBe(99);
  expect(h.queued()).toContain(0);
  expect(h.auditsOf('local-start-declined')).toHaveLength(1);
});

it('declines an unreadable measurement and retries on the next tick', async () => {
  const h = harness({ prs: [1] });
  h.seams.localStartDisk = { minimumKiB: 100, availableKiB: () => { throw new Error('statfs failed'); } };
  await h.svc.request(1);
  expect(h.queued()).toEqual([1]);
  expect(h.auditsOf('local-start-declined')[0]).toMatchObject({ reason: 'space-unreadable', availableKiB: null });
  h.seams.localStartDisk.availableKiB = () => 101;
  await h.svc.tick();
  expect(h.startedPrs()).toEqual([1]);
});

it('wires the installed disk reader into the production coordinator', () => {
  const server = fs.readFileSync(path.join(process.cwd(), 'src/commands/server.ts'), 'utf8');
  expect(server).toMatch(/wiring\.buildLocalVerifyService\(\{\s*localFreeKiB: wiring\.localVerifyFreeKiB,/);
});
