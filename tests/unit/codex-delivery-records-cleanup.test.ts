/**
 * Finished delivery records are removed, so a look at the deliveries stays short. On 27 Dec 2026 a store with
 * the finished records of three weeks made most looks run out of time before they had read anything.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { InboundDeliveryStore, loadOrCreateDeliveryHmacKey } from '../../src/core/InboundDeliveryStore.js';
import { codexFollowupFixture } from '../helpers/codexFollowupFixture.js';

vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  const { withCodexFollowupTerminal } = await import('../helpers/codexFollowupTerminal.js');
  return withCodexFollowupTerminal(actual);
});

const DAY = 24 * 60 * 60 * 1000;
let f: ReturnType<typeof codexFollowupFixture>;
beforeEach(() => { f = codexFollowupFixture(); });
afterEach(() => { vi.restoreAllMocks(); f.cleanup(); });

function add(count: number, daysAgo: number, finished: boolean, conversationId = 'old-topic'): string[] {
  const store = InboundDeliveryStore.open(f.project.stateDir, { now: () => Date.now() - daysAgo * DAY });
  const hmacKey = loadOrCreateDeliveryHmacKey(f.project.stateDir);
  try {
    return Array.from({ length: count }, (_, i) => {
      const { deliveryId } = store.prepare({ conversationId, incarnation: 'pooled-session', framework: 'codex-cli', envelope: `text ${i}`, hmacKey });
      if (finished) store.transition(conversationId, deliveryId, 'prepared', 'dispatch-failed');
      return deliveryId;
    });
  } finally { store.close(); }
}
const rows = (store: InboundDeliveryStore): string[] => (store as unknown as { db: { prepare(sql: string): { all(): Array<{ id: string }> } } })
  .db.prepare('SELECT delivery_id AS id FROM inbound_delivery ORDER BY created_at').all().map((r) => r.id);

it('removes old finished records before the first look, in more than one pass, and keeps recent and waiting ones', () => {
  add(620, 20, true);
  const recent = add(3, 0, true, 'recent-topic');
  const waiting = add(2, 20, false);
  expect(rows(f.boot().store).sort()).toEqual([...recent, ...waiting].sort());
});

it('a server that ended in the middle of the clean-up finishes it at the next start', () => {
  add(620, 20, true);
  const waiting = add(1, 0, false);
  const half = InboundDeliveryStore.open(f.project.stateDir, { gcBudgetMs: 60_000 });
  expect(half.gc().deletedRows).toBe(500);
  half.close();
  expect(rows(f.boot().store)).toEqual(waiting);
});

it('looks again while it runs, and a clean-up that fails leaves the looks going', async () => {
  const { manager, store } = f.boot();
  const gc = vi.spyOn(store, 'gc').mockImplementationOnce(() => { throw new Error('database is locked'); });
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const due = manager as unknown as { deliveryCleanupDueAt: number };
  due.deliveryCleanupDueAt = 0;
  manager.startMonitoring(50);
  await vi.waitFor(() => expect(warn.mock.calls.flat().join(' ')).toContain('Finished delivery records could not be removed'), 10_000);
  const old = add(1, 20, true);
  due.deliveryCleanupDueAt = 0;
  await vi.waitFor(() => expect(rows(store)).not.toContain(old[0]), 10_000);
  expect(gc.mock.calls.length).toBeLessThanOrEqual(3); // an hour apart, not at every look
});
