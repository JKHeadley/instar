/**
 * Planned gaps in the Local Verify dispatcher (src/localVerify/LocalVerifyService.ts, the
 * `plannedGapAdmission` seam over PlannedGapStore.isAdmissionBlocked), Tier 1.
 *  - the window holds a PR start on this machine; the drain holds a run that would cross the
 *    window's start and lets one that finishes before it go;
 *  - a ladder car (the merge-throughput label level) is held by the window only, never the drain;
 *  - a `main` verify is held only by a gap that holds main;
 *  - a reservation for a peer inside a gap is not made;
 *  - the gap's end starts the held run with no other event (the armed wake);
 *  - a running check is never cancelled;
 *  - one `planned-gap-deferred` row per gap, PR and head; a seam that throws admits, audited once;
 *  - peer selection passes over a held entry to the next eligible one;
 *  - this machine's gap id comes from the shared accessor (identity id, else m_host_<hostname>), read live.
 * Real fs in a temp state dir; the child, gh, the peer and the clock are fakes
 * (tests/helpers/operatorQueueHarness.ts). The binding gaps are given straight to decideAdmission,
 * the same pure decision the store's isAdmissionBlocked returns.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { MachineIdentityManager } from '../../../src/core/MachineIdentity.js';
import { localVerifyMachineId } from '../../../src/localVerify/localVerifyMachineId.js';
import { MAIN_FAIR_SHARE_MS, MERGE_THROUGHPUT_LABEL } from '../../../src/localVerify/LocalVerifyService.js';
import { PLANNED_GAP_DEFERRED_EVENT, decideAdmission, type PlannedGap } from '../../../src/localVerify/PlannedGapStore.js';
import { MIN, T0, cleanupHarnessDirs, harness, headOf, sha, view } from '../../helpers/operatorQueueHarness.js';

afterEach(() => cleanupHarnessDirs());

type H = ReturnType<typeof harness>;
const iso = (t: number) => new Date(t).toISOString();
const go = async (h: H) => { h.setHolders([]); await h.svc.tick(); await h.settle(); };

/** A binding gap on `machine`: window [start, start + 20 min), drain from `drainFrom`. */
function gap(machine: string, start: number, over: Partial<PlannedGap> = {}): PlannedGap {
  return {
    id: 'PG-dispatch', machine, startAt: iso(start), endAt: iso(start + 20 * MIN), drainFrom: iso(start - 60 * MIN), holdsMain: false,
    purpose: 'Fixture window', bookedBy: 'line-operator', approvalMessageId: 'msg-1', chiefBasisMessageId: null,
    durationMinutes: 15, durationSource: 'declared', marginMinutes: 5, drainBasis: 'default-60-minutes', createdAt: iso(T0 - 60 * MIN), releasedAt: null,
    ...over,
  };
}

/** Wire the seam to these binding gaps; returns the list so a test can change it. */
function withGaps(h: H, gaps: PlannedGap[]): PlannedGap[] {
  h.seams.plannedGapAdmission = (q) => decideAdmission(gaps, q);
  return gaps;
}

const deferred = (h: H) => h.auditsOf(PLANNED_GAP_DEFERRED_EVENT);

describe('local start', () => {
  it('the window holds a PR start; one deferred row names the gap, PR and head', async () => {
    const h = harness({ prs: [1] });
    withGaps(h, [gap('m1', T0 - 5 * MIN)]);
    h.setHolders([9001]);
    await h.svc.request(1);
    await go(h);
    await go(h);
    expect(h.startedPrs()).toEqual([]);
    expect(h.queued()).toEqual([1]); // keeps its place
    expect(deferred(h)).toEqual([expect.objectContaining({ gapId: 'PG-dispatch', pr: 1, head: headOf(1), machine: 'm1', phase: 'window' })]);
  });

  it('a gap on another machine holds nothing here', async () => {
    const h = harness({ prs: [1] });
    withGaps(h, [gap('m_other', T0 - 5 * MIN)]);
    await h.svc.request(1);
    await go(h);
    expect(h.startedPrs()).toEqual([1]);
    expect(deferred(h)).toEqual([]);
  });

  it('the drain holds a run that would cross the window start (60-minute estimate)', async () => {
    const h = harness({ prs: [1] });
    withGaps(h, [gap('m1', T0 + 30 * MIN)]);
    h.setHolders([9001]);
    await h.svc.request(1);
    await go(h);
    expect(h.startedPrs()).toEqual([]);
    expect(deferred(h)).toEqual([expect.objectContaining({ pr: 1, phase: 'drain' })]);
  });

  it('the drain lets a run start that is expected to finish before the window', async () => {
    const h = harness({ prs: [1] });
    withGaps(h, [gap('m1', T0 + 90 * MIN, { drainFrom: iso(T0 - 10 * MIN) })]);
    await h.svc.request(1);
    await go(h);
    expect(h.startedPrs()).toEqual([1]);
    expect(deferred(h)).toEqual([]);
  });

  it('a ladder car is not held by the drain, only by the window', async () => {
    const drain = harness({ prs: [1, 2] });
    drain.views[1] = view(1, { labels: [{ name: MERGE_THROUGHPUT_LABEL }] });
    withGaps(drain, [gap('m1', T0 + 30 * MIN)]);
    drain.setHolders([9001]);
    await drain.svc.request(2); // ordinary, queued first
    await drain.svc.request(1); // the ladder car
    await go(drain);
    expect(drain.startedPrs()).toEqual([1]);
    expect(deferred(drain).map((r) => r.pr)).toEqual([2]);

    const win = harness({ prs: [1] });
    win.views[1] = view(1, { labels: [{ name: MERGE_THROUGHPUT_LABEL }] });
    withGaps(win, [gap('m1', T0 - 5 * MIN)]);
    win.setHolders([9001]);
    await win.svc.request(1);
    await go(win);
    expect(win.startedPrs()).toEqual([]);
    expect(deferred(win)).toEqual([expect.objectContaining({ pr: 1, phase: 'window' })]);
  });

  it('a main verify is not held unless the gap holds main', async () => {
    // As the operator-front scene does: a main verify that is due (its oldest unverified merge is old enough).
    const free = harness({ prs: [1], watermark: { oldestUnverifiedAt: T0 } });
    (free.svc as unknown as { localMainBaselineAt: number }).localMainBaselineAt = T0;
    free.setHolders([9001]);
    free.svc.noteMainHead(sha('e'));
    await free.svc.request(1);
    free.advance(MAIN_FAIR_SHARE_MS);
    withGaps(free, [gap('m1', free.now() - 5 * MIN)]);
    await go(free);
    expect(free.startedPrs()).toEqual([0]); // main ran; PR 1 is the one held
    expect(deferred(free).map((r) => r.pr)).toEqual([1]);

    const held = harness({ watermark: { oldestUnverifiedAt: T0 } });
    (held.svc as unknown as { localMainBaselineAt: number }).localMainBaselineAt = T0;
    held.setHolders([9001]);
    held.svc.noteMainHead(sha('e'));
    held.advance(MAIN_FAIR_SHARE_MS);
    withGaps(held, [gap('m1', held.now() - 5 * MIN, { holdsMain: true })]);
    await go(held);
    expect(held.startedPrs()).toEqual([]);
    expect(deferred(held)).toEqual([expect.objectContaining({ pr: 0, phase: 'window' })]);
  });

  it("the gap's end starts the held run with no other event", async () => {
    const h = harness({ prs: [1] });
    withGaps(h, [gap('m1', T0 - 5 * MIN)]);
    h.setHolders([9001]);
    await h.svc.request(1);
    await go(h);
    expect(h.startedPrs()).toEqual([]);
    h.advance(15 * MIN + 1); // the window [T0-5, T0+15) is over
    await h.runTimers(); // the wake armed at the gap's end pumps the queue
    await h.settle();
    expect(h.startedPrs()).toEqual([1]);
  });

  it('a running check is never cancelled when a gap begins', async () => {
    const h = harness({ prs: [1, 2] });
    const killGroup = vi.fn();
    h.seams.killGroup = killGroup;
    const gaps = withGaps(h, []);
    await h.svc.request(1);
    await go(h);
    expect(h.startedPrs()).toEqual([1]);
    gaps.push(gap('m1', T0 - 1 * MIN)); // the gap is now live
    await h.svc.request(2);
    await go(h);
    expect(killGroup).not.toHaveBeenCalled();
    await h.finishAs(0, 'success');
    expect(h.svc.getRecord(1, headOf(1), 'main')?.outcome).toBe('success'); // the running check finished and counted
    expect(h.startedPrs()).toEqual([1]); // PR 2 waits for the gap's end
    expect(deferred(h).map((r) => r.pr)).toEqual([2]);
  });

  it('one deferred row per gap, PR and head across many decisions', async () => {
    const h = harness({ prs: [1, 2] });
    withGaps(h, [gap('m1', T0 - 5 * MIN)]);
    h.setHolders([9001]);
    await h.svc.request(1);
    await h.svc.request(2);
    for (let i = 0; i < 4; i++) await go(h);
    expect(deferred(h).map((r) => [r.gapId, r.pr, r.head])).toEqual([['PG-dispatch', 1, headOf(1)], ['PG-dispatch', 2, headOf(2)]]);
  });

  it('a gap check that throws admits, and is audited once', async () => {
    const h = harness({ prs: [1, 2] });
    h.seams.plannedGapAdmission = () => { throw new Error('record unreadable'); };
    h.setHolders([9001]);
    await h.svc.request(1);
    await h.svc.request(2);
    await go(h);
    expect(h.startedPrs()).toEqual([1]);
    expect(h.auditsOf('planned-gap-check-error')).toEqual([expect.objectContaining({ detail: 'record unreadable', decision: 'admitted' })]);
  });
});

describe('peer reservation', () => {
  it('a peer inside a binding gap is offered nothing; after the gap it is', async () => {
    const h = harness({ prs: [1], peer: true });
    withGaps(h, [gap('peer1', T0 - 5 * MIN)]);
    h.setHolders([9001]); // this machine cannot start it either
    await h.svc.request(1);
    await h.runTimers();
    expect(h.peer.runs()).toEqual([]);
    expect(deferred(h)).toEqual([expect.objectContaining({ pr: 1, machine: 'peer1', phase: 'window' })]);
    h.advance(15 * MIN + 1);
    await h.runTimers();
    expect(h.peer.runs().map((r) => r.pr)).toEqual([1]);
  });
});

describe('peer candidate selection', () => {
  it('a drain-held ordinary entry ahead of a merge-throughput entry: the latter is reserved for the peer', async () => {
    const h = harness({ prs: [1, 2], peer: true });
    h.views[1] = view(1, { labels: [{ name: MERGE_THROUGHPUT_LABEL }] });
    h.setHolders([9001]); // this machine cannot start either
    await h.svc.request(2); // ordinary, queued first
    h.advance(95 * MIN); // aged to the throughput level: it now ranks ahead of the labelled PR (first come first served)
    await h.svc.request(1); // the merge-throughput entry
    expect(h.queued()).toEqual([2, 1]);
    withGaps(h, [gap('peer1', h.now() + 30 * MIN)]); // peer1 is in the drain
    await h.runTimers();
    expect(h.peer.runs().map((r) => r.pr)).toEqual([1]);
    expect(deferred(h)).toEqual([expect.objectContaining({ pr: 2, machine: 'peer1', phase: 'drain' })]);
  });
});

describe("this machine's id for gaps (one shared accessor)", () => {
  const dirs: string[] = [];
  afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'plannedGapDispatch.test.ts' }); });
  const writeIdentity = (stateDir: string, machineId: string) => {
    const p = new MachineIdentityManager(stateDir).identityPath;
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify({ machineId }));
  };

  it('no identity: m_host_<hostname> (the service fallback); an identity made later is used at once', () => {
    const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvgapid-')));
    dirs.push(d);
    expect(localVerifyMachineId(d, () => 'studio')).toBe('m_host_studio');
    writeIdentity(d, 'm_paired');
    expect(localVerifyMachineId(d, () => 'studio')).toBe('m_paired');
  });

  it('the dispatcher asks about the id the accessor gives, including one that appears after boot', async () => {
    const h = harness({ prs: [1] });
    h.seams.plannedGapSelfMachineId = () => localVerifyMachineId(h.stateDir, () => 'studio');
    withGaps(h, [gap('m_paired', T0 - 5 * MIN)]); // booked under the id the route now shows
    h.setHolders([9001]);
    await h.svc.request(1);
    expect(deferred(h)).toEqual([]); // no identity yet: this machine is m_host_studio, not gapped
    writeIdentity(h.stateDir, 'm_paired'); // paired after the service booted (cfg.machineId stays m1)
    await go(h);
    expect(h.startedPrs()).toEqual([]);
    expect(deferred(h)).toEqual([expect.objectContaining({ pr: 1, machine: 'm_paired', phase: 'window' })]);
  });
});
