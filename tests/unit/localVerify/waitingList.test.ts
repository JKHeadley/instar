// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Tier-1 tests for the WaitingList module (fb-7fde7f49-8ee): order, liveness, the clock
 * stopping while `main` is unhealthy, the bounded size, and the heartbeat-based restore.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { WaitingList, WAITING_LIST_LIMITS } from '../../../src/localVerify/waitingList.js';

const MIN = 60_000;
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'waitingList.test.ts' }); });

function make(file?: string, start = 1_000_000_000_000) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvwl-')));
  dirs.push(dir);
  let t = start;
  const audits: Array<Record<string, unknown>> = [];
  const f = file ?? path.join(dir, 'waiting.json');
  const list = new WaitingList(f, () => t, (e) => audits.push(e));
  return { list, file: f, audits, advance: (ms: number) => { t += ms; }, now: () => t };
}

describe('WaitingList', () => {
  it('orders by first refusal and keeps it across repeat refusals', () => {
    const w = make();
    w.list.refused(7);
    w.advance(MIN);
    w.list.refused(3);
    w.advance(MIN);
    w.list.refused(7);
    expect(w.list.list().map((x) => [x.pr, x.refusals])).toEqual([[7, 2], [3, 1]]);
    expect(w.list.liveAhead(3).map((x) => x.pr)).toEqual([7]);
    expect(w.list.liveAhead(7)).toEqual([]);
    expect(w.list.liveAhead(99).map((x) => x.pr)).toEqual([7, 3]);
  });

  it('a waiter not offered within the stale window is never ahead of anyone', () => {
    const w = make();
    w.list.refused(1);
    w.advance(WAITING_LIST_LIMITS.staleAfterMs + 1);
    expect(w.list.liveAhead(2)).toEqual([]);
    w.list.refused(1); // offered again: live again, same place
    expect(w.list.liveAhead(2).map((x) => x.pr)).toEqual([1]);
  });

  it('the clock stops while main is unhealthy', () => {
    const w = make();
    w.list.refused(1);
    w.advance(10 * MIN);
    w.list.setHealthy(false);
    w.advance(5 * 60 * MIN);
    expect(w.list.list()[0].live).toBe(true);
    w.list.setHealthy(true);
    expect(w.list.list()[0].live).toBe(true);
    w.advance(WAITING_LIST_LIMITS.staleAfterMs - 10 * MIN + 1);
    expect(w.list.list()[0].live).toBe(false);
  });

  it('a waiter refused during the pause is never stamped in the future when main recovers', () => {
    const w = make();
    w.list.setHealthy(false);
    w.advance(4 * 60 * MIN);
    w.list.refused(9); // an explicit POST while main is red
    w.advance(MIN);
    w.list.setHealthy(true);
    expect(w.list.get(9)!.lastOfferedAt).toBeLessThanOrEqual(w.now());
    w.advance(WAITING_LIST_LIMITS.staleAfterMs + 1);
    expect(w.list.list()[0].live).toBe(false);
  });

  it('refuses new requests at capacity without evicting an existing waiter', () => {
    const w = make();
    for (let pr = 1; pr <= WAITING_LIST_LIMITS.maxWaiters; pr++) w.list.refused(pr);
    expect(w.list.refused(WAITING_LIST_LIMITS.maxWaiters + 1)).toBeNull();
    expect(w.list.size()).toBe(WAITING_LIST_LIMITS.maxWaiters);
    expect(w.list.get(1)).not.toBeNull();
  });

  it('restores with downtime added back; a stale waiter stays stale after a restart', () => {
    const w = make();
    w.list.refused(1);
    w.advance(WAITING_LIST_LIMITS.staleAfterMs + MIN); // 1 is stale before the stop
    w.list.refused(2);
    w.advance(WAITING_LIST_LIMITS.heartbeatMs);
    w.list.tick(); // heartbeat write
    const w2 = make(w.file, w.now() + 3 * 60 * MIN);
    w2.list.load();
    expect(w2.list.list().map((x) => [x.pr, x.live])).toEqual([[1, false], [2, true]]);
  });
  it('keeps the bound revision and explicit intent across a restart, and never drops an idle waiter', () => {
    const w = make();
    const head = { headSha: 'a'.repeat(40), baseRefName: 'main' };
    expect(w.list.refused(5, head, true)).toMatchObject({ pr: 5, head, explicit: true });
    w.advance(24 * 60 * MIN);
    w.list.tick();
    expect(w.list.get(5)).not.toBeNull();
    const w2 = make(w.file, w.now() + MIN);
    w2.list.load();
    expect(w2.list.get(5)).toMatchObject({ pr: 5, head, explicit: true });
    expect(w2.audits.some((a) => a.reason === 'idle')).toBe(false);
  });

  it('a new revision restarts the wait instead of inheriting the old place', () => {
    const w = make();
    w.list.refused(5, { headSha: 'a'.repeat(40), baseRefName: 'main' });
    const first = w.list.get(5)!.firstRefusedAt;
    w.advance(MIN);
    const moved = w.list.refused(5, { headSha: 'b'.repeat(40), baseRefName: 'main' })!;
    expect(moved.firstRefusedAt).toBe(first + MIN);
    expect(moved.refusals).toBe(1);
  });
});
