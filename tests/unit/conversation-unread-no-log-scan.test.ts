/**
 * The unread count never waits on the Telegram message log: a topic that is not in memory reads as
 * "unread, number unknown", and an unchanged topic is answered from the count cache without loading rows.
 */
import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ConversationReadMarkerStore, telegramRowId } from '../../src/core/ConversationReadMarkers.js';
import { ConversationUnreadService, type Reader, type TelegramRowLike } from '../../src/core/ConversationUnreadService.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { ResolvedPerson } from '../../src/core/MobilePeople.js';

const dirs: string[] = [];
afterAll(() => { for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/conversation-unread-no-log-scan.test.ts' }); });
const owner: ResolvedPerson = { ok: true, role: 'owner', userId: null, name: 'Justin', telegramUserId: 42 };
const reader: Reader = { key: 'owner', person: owner, viaDevice: true };
const t = (ms: number) => new Date(ms).toISOString();

function service(history: (topicId: number, limit: number) => TelegramRowLike[] | null, version: () => number, newest?: () => TelegramRowLike | null | undefined) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unread-no-scan-'));
  dirs.push(dir);
  const store = new ConversationReadMarkerStore({ stateDir: dir });
  store.markCatchUpSettled();
  store.setBaseline('owner', 0);
  const svc = new ConversationUnreadService({
    store, enabled: () => true, machineId: () => 'm1', app: null,
    telegram: { history, version, exists: (id) => id === 7, newest },
    ownerIdentity: () => ({ ownerName: 'Justin', telegramOwnerId: 42, slackOwnerUserId: null }),
    personOfReaderKey: (key) => (key === 'owner' ? owner : null),
    mayUse: () => true, authToken: () => 'tok', now: () => 5_000_000,
  });
  return svc;
}

describe('unread count and the Telegram log', () => {
  it('a topic that is not in memory shows unread without a number', () => {
    const svc = service(() => null, () => 0);
    expect(svc.rowFields(reader, { platform: 'telegram', id: 7, lastActivity: t(400) })).toEqual({ hasUnread: true, readUpTo: { atMs: 0, id: '' } });
    expect(svc.holdsRef('telegram:7')).toBe(true);
    expect(svc.holdsRef('telegram:8')).toBe(false);
    svc.stop();
  });

  it('the newest message alone gives the same yes or no as the count, without loading the rows', () => {
    const agent = (id: number, ms: number): TelegramRowLike => ({ messageId: id, timestamp: t(ms), fromUser: false });
    const person = (id: number, ms: number, more: object): TelegramRowLike => ({ messageId: id, timestamp: t(ms), fromUser: true, ...more });
    for (const [read, unread, last] of [
      [300, true, agent(2, 400)], [400, false, agent(2, 300)], [300, false, person(2, 400, { telegramUserId: 42 })],
      [300, true, person(2, 400, { telegramUserId: 43 })], [300, false, person(2, 400, { via: 'mobile-device', senderRole: 'owner' })],
      [300, true, person(2, 400, { via: 'mobile-device', senderRole: 'team' })],
    ] as const) {
      const rows = [agent(1, 100), last];
      let loads = 0;
      const svc = service((_id, limit) => { loads++; return rows.slice(-limit); }, () => 1, () => last);
      svc.store.advance('owner', 'telegram:7', { atMs: read, id: 'out:1' });
      const mark = svc.rowMark(reader, 7);
      expect(loads).toBe(0);
      expect(mark).toMatchObject({ hasUnread: unread });
      expect(mark).not.toHaveProperty('unreadCount');
      const counted = svc.rowFields(reader, { platform: 'telegram', id: 7, lastActivity: last.timestamp })!;
      const newestUnread = unread ? { atMs: 400, id: telegramRowId(last) } : undefined; // never the reader's own, and only while it is unread
      expect(mark).toEqual({ hasUnread: counted.hasUnread, readUpTo: counted.readUpTo, newestUnread });
      expect(counted.newestUnread).toEqual(newestUnread);
      svc.stop();
    }
  });

  it('says later while the newest message is not known, and leaves one without an id to the count', () => {
    for (const [newest, answer] of [
      [undefined, 'later'], [{ messageId: Number.NaN, timestamp: t(400), fromUser: false }, null], [null, { hasUnread: false, readUpTo: { atMs: 0, id: '' } }],
    ] as const) {
      const svc = service(() => { throw new Error('no log read'); }, () => 0, () => newest);
      expect(svc.rowMark(reader, 7)).toEqual(answer);
      svc.stop();
    }
    const svc = service(() => null, () => 0);
    expect(svc.rowMark(reader, 7)).toBeNull();
    svc.stop();
  });

  it('an unchanged topic is counted once; a new message loads the rows again', () => {
    const rows: TelegramRowLike[] = [{ messageId: 1, timestamp: t(100), fromUser: false }];
    let loads = 0;
    const svc = service((id, limit) => { loads++; return id === 7 ? rows.slice(-limit) : []; }, () => rows.length);
    expect(svc.countFor(reader, 'telegram:7')).toMatchObject({ count: 1, more: false });
    expect(svc.countFor(reader, 'telegram:7')).toMatchObject({ count: 1, more: false });
    expect(loads).toBe(1);
    rows.push({ messageId: 2, timestamp: t(200), fromUser: false });
    expect(svc.countFor(reader, 'telegram:7')).toMatchObject({ count: 2, more: false });
    expect(loads).toBe(2);
    svc.stop();
  });
});
