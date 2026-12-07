/**
 * User Intent Alignment catch-up over this machine's own logs (docs/specs/user-intent-alignment.md §3, §5):
 * cursor per log, only new bytes on the next step, a rotated file rescanned without duplicates, Telegram rows older
 * than the 30-day verification window skipped, and app events only when this machine accepted them.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { IntentStore } from '../../src/intentAlignment/IntentStore.js';
import { SourceKeyStore } from '../../src/intentAlignment/SealedQuotes.js';
import { IntentIntake } from '../../src/intentAlignment/IntentIntake.js';
import { IntentCatchUp } from '../../src/intentAlignment/IntentCatchUp.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

let dir: string; let log: string; let store: IntentStore; let intake: IntentIntake; let now: number;
const deps = { machineId: 'm1', ownerPersonKey: () => 'owner-p', deviceRecord: (id: string) => (id === 'dev-1' ? { status: 'active' } : null), telegramOwnerId: () => 111, teamPersonForTelegramId: () => null, slackOwnerId: () => null, teamPersonForSlackId: () => null };
const line = (id: number, text: string, ageDays = 0) => `${JSON.stringify({ messageId: id, topicId: 42, text, fromUser: true, timestamp: new Date(now - ageDays * 86_400_000 + id).toISOString(), telegramUserId: 111, forwarded: false })}\n`;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uia-catchup-'));
  log = path.join(dir, 'telegram-messages.jsonl');
  now = Date.parse('2026-12-02T18:00:00.000Z');
  store = new IntentStore({ stateDir: dir, machineId: 'm1', now: () => now });
  // The model is never reached here: a deferred (pending) receipt is enough for coverage.
  intake = new IntentIntake({ store, keys: new SourceKeyStore(dir), identify: deps, scrub: (t) => t, now: () => now, timeZone: () => 'UTC', isConfined: () => false, ask: async () => { throw new Error('offline'); }, defer: (fn) => fn(), enabled: () => true });
});
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/intent-alignment-catchup.test.ts' }); });

describe('IntentCatchUp', () => {
  it('receipts the log once, then only what was appended; skips rows outside the verification window', async () => {
    fs.writeFileSync(log, line(1, 'one') + line(2, 'two') + line(3, 'too old', 40) + '{"torn":');
    const c = new IntentCatchUp({ store, intake, machineId: 'm1', now: () => now, telegramLogPath: () => log, slackLogPath: () => null });
    expect(c.step().receipted).toBe(2);
    expect(c.step().receipted).toBe(0);
    // The torn line is completed later (the writer finished it) and a row is appended.
    fs.writeFileSync(log, line(1, 'one') + line(2, 'two') + line(3, 'too old', 40) + line(4, 'four'));
    expect(c.step().receipted).toBe(1);
    expect(store.fold(false).cursors.find((x) => x.log === 'telegram')?.lastMessageId).toBe('4');
    await intake.queue.drain();
    expect(store.fold(false).receipts.every((r) => r.backfill)).toBe(true);
  });

  it('a rotated log is rescanned from the start without duplicate receipts', () => {
    fs.writeFileSync(log, line(1, 'one') + line(2, 'two'));
    const c = new IntentCatchUp({ store, intake, machineId: 'm1', now: () => now, telegramLogPath: () => log, slackLogPath: () => null });
    c.step();
    SafeFsExecutor.safeRmSync(log, { force: true, operation: 'tests/unit/intent-alignment-catchup.test.ts' });
    fs.writeFileSync(log, line(2, 'two') + line(5, 'five'));
    expect(c.step().receipted).toBe(1);
    expect(store.fold(false).receipts).toHaveLength(3);
    expect(c.stats.rescans).toBe(1);
    // Rows written to the old file after our last read may be gone: this machine records the interval.
    const cur = store.fold(false).cursors.find((x) => x.log === 'telegram')!;
    expect(cur.unverifiedSince).toBe(new Date(now).toISOString());
    expect(cur.unverifiedUntil).toBe(new Date(now).toISOString());
    expect(cur.machineId).toBe('m1');
  });

  it('app events are taken only when this machine accepted them', () => {
    const events = [
      { row: 2, canonicalKey: 'c1', eventId: 'e2', ev: { eventId: 'e2', kind: 'message', conversationKey: 'c1', at: new Date(now).toISOString(), machineId: 'm1', role: 'operator', text: 'mine', origin: { deviceId: 'dev-1' } } },
      { row: 1, canonicalKey: 'c1', eventId: 'e1', ev: { eventId: 'e1', kind: 'message', conversationKey: 'c1', at: new Date(now - 1000).toISOString(), machineId: 'm2', role: 'operator', text: 'a peer took this', origin: { deviceId: 'dev-1' } } },
    ];
    const c = new IntentCatchUp({
      store, intake, machineId: 'm1', now: () => now, telegramLogPath: () => null, slackLogPath: () => null,
      appIndexPage: (before) => (before === null ? events.map(({ row, canonicalKey, eventId }) => ({ row, canonicalKey, eventId })) : []),
      appEvent: (_k, id) => (events.find((e) => e.eventId === id)?.ev as never) ?? null,
    });
    expect(c.step().receipted).toBe(1);
    expect(c.step().receipted).toBe(0);
    const rc = store.fold(false).receipts;
    expect(rc).toHaveLength(1);
    expect(rc[0]).toMatchObject({ provider: 'app', conversationKey: 'app:c1', identity: 'verified', requester: 'owner-p' });
  });
});
