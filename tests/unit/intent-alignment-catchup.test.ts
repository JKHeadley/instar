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
import { IntentCatchUp, fromApp } from '../../src/intentAlignment/IntentCatchUp.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

/** How many old receipts one step may rescue. */
const PER_STEP = 10;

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

  it('an app message with a file waits for our answer; one whose text is the spoken words does not', () => {
    const ev = (eventId: string, text: string, attachments: object[]) => fromApp({ eventId, kind: 'media-message', conversationKey: 'c1', at: new Date(now).toISOString(), machineId: 'm1', role: 'operator', text, attachments, origin: { deviceId: 'dev-1' } } as never)!;
    intake.receipt(ev('e1', 'Please repair it', [{ kind: 'image' }]));
    now += 60_000;
    intake.receipt(ev('e2', 'Water the fern', [{ kind: 'audio', transcript: 'Water the fern' }]));
    expect(store.fold(false).receipts.map((r) => r.attachment ?? null)).toEqual(['waiting', null]);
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

  it('after a boot, receipts stamped no-requester are re-identified once the owner resolves; strangers stay unproven', async () => {
    let owner: string | null = null;
    const local = new IntentIntake({ store, keys: new SourceKeyStore(dir), identify: { ...deps, ownerPersonKey: () => owner }, scrub: (t) => t, now: () => now, timeZone: () => 'UTC', isConfined: () => false, ask: async () => { throw new Error('offline'); }, defer: (fn) => fn(), enabled: () => true });
    const stranger = `${JSON.stringify({ messageId: 9, topicId: 42, text: 'hi', fromUser: true, timestamp: new Date(now).toISOString(), telegramUserId: 999, forwarded: false })}\n`;
    fs.writeFileSync(log, line(1, 'one') + line(2, 'two') + stranger);
    new IntentCatchUp({ store, intake: local, machineId: 'm1', now: () => now, telegramLogPath: () => log, slackLogPath: () => null }).step();
    expect(store.fold(false).receipts).toHaveLength(3);
    expect(store.fold(false).receipts.every((r) => r.identityReason === 'no-requester')).toBe(true);
    const cursorBefore = store.fold(false).cursors.find((x) => x.log === 'telegram')!.offset;
    owner = 'owner-p'; // the fix: the owner now resolves without a team record
    const c = new IntentCatchUp({ store, intake: local, machineId: 'm1', now: () => now, telegramLogPath: () => log, slackLogPath: () => null });
    c.step();
    const byId = new Map(store.fold(false).receipts.map((r) => [r.nativeId, r]));
    expect(byId.get('1')).toMatchObject({ identity: 'verified', requester: 'owner-p', role: 'owner', backfill: true, identityReason: 'no-requester' }); // the kept reason marks it as old
    expect(byId.get('9')).toMatchObject({ identity: 'unproven', identityReason: 'no-requester', requester: null });
    expect(store.fold(false).receipts).toHaveLength(3); // nothing receipted twice
    expect(store.fold(false).cursors.find((x) => x.log === 'telegram')!.offset).toBe(cursorBefore); // the cursor is untouched
    c.step(); // the sweep runs once per boot
    expect(store.fold(false).receipts.filter((r) => r.identity === 'verified')).toHaveLength(2);
    await local.queue.drain();
  });

  /** A ledger written while nobody could be recognised as the owner, and the same intake once the owner resolves. */
  function stampedWithoutOwner(rows: string): { intake: IntentIntake; keys: SourceKeyStore; catchUp: (mayRescue?: () => boolean) => IntentCatchUp } {
    let owner: string | null = null; const keys = new SourceKeyStore(dir);
    const local = new IntentIntake({ store, keys, identify: { ...deps, ownerPersonKey: () => owner }, scrub: (t) => t, now: () => now, timeZone: () => 'UTC', isConfined: () => false, ask: async () => { throw new Error('offline'); }, defer: (fn) => fn(), enabled: () => true });
    const catchUp = (mayRescue?: () => boolean) => new IntentCatchUp({ store, intake: local, machineId: 'm1', now: () => now, telegramLogPath: () => log, slackLogPath: () => null, ...(mayRescue ? { mayRescue } : {}) });
    fs.writeFileSync(log, rows);
    catchUp().step();
    owner = 'owner-p';
    return { intake: local, keys, catchUp };
  }
  const verified = () => store.fold(false).receipts.filter((r) => r.identity === 'verified').length;
  const raw = (id: number, over: Record<string, unknown>) => `${JSON.stringify({ messageId: id, topicId: 42, text: `row ${id}`, fromUser: true, timestamp: new Date(now + id).toISOString(), telegramUserId: 111, forwarded: false, ...over })}\n`;

  it('rescues a few receipts per step without folding the ledger for each one, and a second boot finds nothing more', () => {
    const count = 2 * PER_STEP + 3;
    const { catchUp } = stampedWithoutOwner(Array.from({ length: count }, (_, i) => line(i + 1, `ask ${i + 1}`)).join(''));
    expect(store.fold(false).receipts).toHaveLength(count);
    const c = catchUp();
    const seen: number[] = [];
    for (let i = 0; i < 4; i++) {
      const folds = store.stats.folds;
      c.step();
      expect(store.stats.folds - folds).toBeLessThan(PER_STEP); // not one per rescued receipt
      seen.push(verified());
    }
    expect(seen).toEqual([PER_STEP, 2 * PER_STEP, count, count]);
    expect(store.fold(false).receipts).toHaveLength(count);
    const before = JSON.stringify(store.fold(false).receipts);
    catchUp().step();
    expect(JSON.stringify(store.fold(false).receipts)).toBe(before);
  });

  it('waits while it may not rescue, then goes on where it stopped', () => {
    const { catchUp } = stampedWithoutOwner(Array.from({ length: PER_STEP + 2 }, (_, i) => line(i + 1, `ask ${i + 1}`)).join(''));
    let may = false;
    const c = catchUp(() => may);
    c.step();
    expect(verified()).toBe(0);
    may = true; c.step();
    expect(verified()).toBe(PER_STEP);
    may = false; c.step();
    expect(verified()).toBe(PER_STEP);
    may = true; c.step();
    expect(verified()).toBe(PER_STEP + 2);
  });

  it('proof stays with identifySource: only a direct message of the owner is rescued, and a forgotten one stays forgotten', () => {
    const rows = [
      raw(1, {}), raw(2, { telegramUserId: 999 }), raw(3, { forwarded: true }), raw(4, { forwarded: undefined }),
      raw(5, { rowOrigin: 'relay' }), raw(6, { fromUser: false }), raw(7, { eventId: 'ev-7', via: 'mobile-device', deviceId: 'dev-unknown' }), raw(8, { telegramUserId: undefined }), raw(9, {}),
    ];
    const { catchUp, keys } = stampedWithoutOwner(rows.join(''));
    keys.revoke(store.fold(false).receipts.find((r) => r.nativeId === '9')!.sourceKey);
    const c = catchUp();
    c.step(); c.step();
    expect(store.fold(false).receipts.filter((r) => r.identity === 'verified').map((r) => r.nativeId)).toEqual(['1']);
    expect(store.fold(false).receipts.some((r) => r.nativeId === '5' || r.nativeId === '6')).toBe(false); // relayed and the agent's own: no entry
  });
});
