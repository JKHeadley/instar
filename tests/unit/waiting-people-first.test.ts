/** Conversations of a gone machine in which a person waits move first (StaleOwnerReleaseEngine peopleFirst, leaderTail). */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { peopleFirst } from '../../src/core/StaleOwnerReleaseEngine.js';
import { personMessageInTail, type PersonMessage, type TailEntry } from '../../src/core/leaderTail.js';
import { NeverSilentStore } from '../../src/monitoring/neverSilent/NeverSilentStore.js';

const now = Date.parse('2026-12-30T12:00:00Z');
const hour = 60 * 60_000;
const order = (keys: string[], read?: () => PersonMessage[]) => peopleFirst(keys, (k) => k, read, now);
const msg = (sessionKey: string, hoursAgo: number, waiting = false): PersonMessage => ({ sessionKey, at: now - hoursAgo * hour, waiting });

describe('the order', () => {
  it('is who waits, who wrote within a day, the rest, each group as it stood', () => {
    expect(order(['a', 'b', 'c', 'd', 'e', 'f'], () => [msg('f', 30, true), msg('d', 1, true), msg('e', 2), msg('b', 23), msg('c', 25)]))
      .toEqual(['d', 'f', 'b', 'e', 'a', 'c']);
  });

  it('counts the best of several messages of one conversation', () => {
    expect(order(['a', 'b'], () => [msg('b', 3, true), msg('b', 1), msg('b', 25)])).toEqual(['b', 'a']);
  });

  it('does not count as waiting what another reading knows as answered', () => {
    const answered = { ...msg('a', 2), answeredAt: now - 1.5 * hour };
    expect(order(['a', 'b'], () => [msg('a', 2, true), answered, msg('b', 1, true)])).toEqual(['b', 'a']);
    expect(order(['a', 'b'], () => [msg('a', 1, true), answered, msg('b', 1, true)])).toEqual(['a', 'b']);
  });

  it('stays as it stood without a reading, and when the reading fails', () => {
    expect(order(['b', 'a'])).toEqual(['b', 'a']);
    expect(order(['b', 'a'], () => { throw new Error('unreadable'); })).toEqual(['b', 'a']);
  });
});

describe('the copy the last leader sent', () => {
  const row = (minutesAgo: number, more: Partial<TailEntry> = {}): TailEntry =>
    ({ messageId: 7, text: 'when is the ferry?', fromUser: true, timestamp: new Date(now - minutesAgo * 60_000).toISOString(), telegramUserId: 5, ...more });

  it('tells who waits from who has an answer', () => {
    expect(personMessageInTail('700', [row(5)], now)).toEqual([{ sessionKey: '700', at: now - 5 * 60_000, waiting: true }]);
    expect(personMessageInTail('700', [row(5), row(4, { fromUser: false })], now)).toMatchObject([{ waiting: false }]);
    expect(personMessageInTail('700', [row(5, { via: 'mobile-device' })], now)).toMatchObject([{ at: now - 5 * 60_000, waiting: true }]);
  });

  it('still counts a person who has waited for hours, for a day at most', () => {
    expect(personMessageInTail('700', [row(61)], now)).toMatchObject([{ waiting: true }]);
    expect(personMessageInTail('700', [row(300), row(90)], now)).toMatchObject([{ at: now - 90 * 60_000, waiting: true }]);
    expect(personMessageInTail('700', [row(300), row(200, { fromUser: false })], now)).toMatchObject([{ waiting: false }]);
    expect(personMessageInTail('700', [row(25 * 60)], now)).toMatchObject([{ waiting: false }]);
  });

  it('says when an answer or a stop came, so that an older list is corrected', () => {
    const stopped = personMessageInTail('700', [row(30), row(20, { messageId: 8, text: 'stop' })], now);
    expect(stopped).toMatchObject([{ waiting: false, answeredAt: now - 20 * 60_000 }]);
    const own = { sessionKey: '700', at: now - 20 * 60_000 + 40, waiting: true }; // the same stop, listed a moment later
    expect(order(['700', '701'], () => [own, ...stopped, msg('701', 1, true)])).toEqual(['701', '700']);
  });

  it('uses an answer although the message of the person has left the copy', () => {
    const only = personMessageInTail('700', [row(30, { fromUser: false })], now);
    expect(order(['700', '701'], () => [msg('700', 1, true), ...only, msg('701', 1, true)])).toEqual(['701', '700']);
  });

  it('counts a person who writes right behind an answer', () => {
    const behind = personMessageInTail('701', [row(5, { fromUser: false }), { ...row(5), timestamp: new Date(now - 5 * 60_000 + 3_000).toISOString() }], now);
    expect(order(['700', '701'], () => [msg('700', 1), ...behind])).toEqual(['701', '700']);
  });

  describe('beside the list this computer keeps itself', () => {
    const minutes = (m: number) => now - m * 60_000;
    const asked = (...ago: number[]) => {
      const store = new NeverSilentStore(fs.mkdtempSync(path.join(os.tmpdir(), 'waiting-first-')), () => now);
      for (const m of ago) store.accept({ platform: 'telegram', conversationKey: '700', inboundMessageId: `m${m}`, text: 'when is the ferry?', deadlineMs: hour, at: minutes(m) });
      return store;
    };
    const rows = (store: NeverSilentStore) => store.personMessages().map(({ conversationKey, ...m }) => ({ sessionKey: conversationKey, ...m }));

    it.each([30, 180])('uses an answer only that list knows, %i minutes after the question', (ago) => {
      const store = asked(ago);
      store.recordReply('telegram', '700', minutes(ago - 1));
      for (const earlier of [[], [row(ago + 60, { fromUser: false })]]) {
        const copy = personMessageInTail('700', [...earlier, row(ago)], now);
        expect(order(['700', '701'], () => [...rows(store), ...copy, msg('701', 1, true)])).toEqual(['701', '700']);
      }
    });

    it('keeps a new question behind that answer in front', () => {
      const store = asked(180);
      store.recordReply('telegram', '700', minutes(179));
      store.accept({ platform: 'telegram', conversationKey: '700', inboundMessageId: 'next', text: 'and the next one?', deadlineMs: hour, at: minutes(179) + 3_000 });
      expect(order(['701', '700'], () => [...rows(store), msg('701', 1)])).toEqual(['700', '701']);
    });

    it('takes the time from an answer, not from a message that was let go', () => {
      const store = asked(180, 120);
      store.releaseMessages('telegram', '700', ['m180'], 'no longer needed');
      expect(rows(store).map((m) => [m.waiting, m.answeredAt])).toEqual([[false, undefined], [true, undefined]]);
      store.recordReply('telegram', '700', minutes(100));
      expect(rows(store).map((m) => [m.waiting, m.answeredAt])).toEqual([[false, minutes(100)], [false, minutes(100)]]);
    });
  });

  it('never takes a message of an agent or a job for a person', () => {
    for (const more of [{ fromUser: false }, { authorship: 'agent-signed' }, { provenance: 'automation' }, { rowOrigin: 'relay' }]) {
      expect(personMessageInTail('700', [row(5, more)], now).filter((m) => m.waiting || Number.isFinite(m.at))).toEqual([]);
    }
  });
});

it('the server hands both readings to the engine', () => {
  const src = fs.readFileSync(path.join(process.cwd(), 'src/commands/server.ts'), 'utf8');
  const block = src.slice(src.indexOf('_staleOwnerEngine = new StaleOwnerReleaseEngine({'));
  const wired = block.slice(block.indexOf('personMessages: () => ['), block.indexOf('ownerLiveness:'));
  expect(wired).toContain('neverSilentPersonMessages()');
  expect(wired).toContain('personMessageInTail(');
});
