/** Quiet agent chats: when an old chat may stand folded in the owner's list, and that a chat is listed once. */
import { describe, it, expect } from 'vitest';
import { KnownTopicDates, readTopicHistory, silentSince } from '../../src/server/quietAgentChats.js';

const NOW = Date.parse('2026-06-30T12:00:00.000Z');
const daysAgo = (n: number) => new Date(NOW - n * 86_400_000).toISOString();

describe('silentSince', () => {
  it('ends with anything written after the records were read, or when the log cannot know it', () => {
    const silent = (checkedAt: unknown, last: string | null, from: string | null = daysAgo(60)) => silentSince(checkedAt, last, from, NOW);
    expect(silent(daysAgo(2), null)).toBe(true);
    expect(silent(daysAgo(2), daysAgo(3))).toBe(true);
    expect(silent(daysAgo(2), daysAgo(2))).toBe(true);
    expect(silent(daysAgo(2), daysAgo(1))).toBe(false);
    expect(silent(daysAgo(2), 'soon')).toBe(false);
    expect(silent(daysAgo(2), null, daysAgo(2))).toBe(true);
    expect(silent(daysAgo(2), null, daysAgo(1))).toBe(false); // the log begins after the reading
    expect(silent(daysAgo(2), null, null)).toBe(false);
    for (const checked of [undefined, 5, '2026-06-01', daysAgo(-1)]) expect(silent(checked, null)).toBe(false);
  });
});

describe('what another machine says about its log', () => {
  it('counts only when it is whole', () => {
    expect(readTopicHistory({ humans: [42], inUse: [] })).toEqual({ humans: new Set([42]), inUse: new Set() });
    for (const raw of [undefined, null, {}, { humans: [42] }, { humans: ['42'], inUse: [] }, { humans: [1.5], inUse: [] }]) {
      expect(readTopicHistory(raw)).toBeNull();
    }
  });
});

describe('KnownTopicDates', () => {
  it('knows the newest date any machine gave for a chat', () => {
    const dates = new KnownTopicDates();
    dates.learn(42, daysAgo(20));
    dates.learn(42, daysAgo(30));
    dates.learn(42, null);
    expect([null, daysAgo(25), daysAgo(5)].map((own) => dates.newest(42, own))).toEqual([daysAgo(20), daysAgo(20), daysAgo(5)]);
    expect(dates.newest(44, null)).toBeNull();
  });
});
