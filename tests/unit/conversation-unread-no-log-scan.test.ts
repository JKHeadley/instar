/**
 * The unread count never waits on the Telegram message log: a topic that is not in memory reads as
 * "unread, number unknown", and an unchanged topic is answered from the count cache without loading rows.
 */
import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ConversationReadMarkerStore } from '../../src/core/ConversationReadMarkers.js';
import { ConversationUnreadService, type Reader, type TelegramRowLike } from '../../src/core/ConversationUnreadService.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { ResolvedPerson } from '../../src/core/MobilePeople.js';

const dirs: string[] = [];
afterAll(() => { for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/conversation-unread-no-log-scan.test.ts' }); });
const owner: ResolvedPerson = { ok: true, role: 'owner', userId: null, name: 'Justin', telegramUserId: 42 };
const reader: Reader = { key: 'owner', person: owner, viaDevice: true };
const t = (ms: number) => new Date(ms).toISOString();

function service(history: (topicId: number, limit: number) => TelegramRowLike[] | null, version: () => number) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unread-no-scan-'));
  dirs.push(dir);
  const store = new ConversationReadMarkerStore({ stateDir: dir });
  store.markCatchUpSettled();
  store.setBaseline('owner', 0);
  const svc = new ConversationUnreadService({
    store, enabled: () => true, machineId: () => 'm1', app: null,
    telegram: { history, version, exists: (id) => id === 7 },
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
