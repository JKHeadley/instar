/** Conversations of a gone machine in which a person waits move first (StaleOwnerReleaseEngine peopleFirst, leaderTail). */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { peopleFirst } from '../../src/core/StaleOwnerReleaseEngine.js';
import { personMessageInTail, type PersonMessage, type TailEntry } from '../../src/core/leaderTail.js';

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

  it('never takes a message of an agent or a job for a person', () => {
    for (const more of [{ fromUser: false }, { authorship: 'agent-signed' }, { provenance: 'automation' }, { rowOrigin: 'relay' }]) {
      expect(personMessageInTail('700', [row(5, more)], now)).toEqual([]);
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
