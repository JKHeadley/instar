/** Quiet agent chats: when an old chat may stand folded in the owner's list, and that a chat is listed once. */
import { describe, it, expect } from 'vitest';
import { KnownTopicDates, PeerChatFacts, readTopicHistory, silentSince, topicsKeptOpen, type PeerChatAnswer } from '../../src/server/quietAgentChats.js';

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

describe('topicsKeptOpen', () => {
  const none = { notices: [], promises: [], cards: [], placedByOwner: new Set<string>() };
  it('names the chats with an open question and those the owner placed, and nothing at all when a source is unreadable', () => {
    expect([...topicsKeptOpen({
      notices: [{ open: true, topicId: 41, contextTopicIds: [42] }, { open: false, topicId: 43 }, { open: true }],
      promises: [{ blockedOn: 'user-input', topicId: 44 }, { blockedOn: 'user-authorization', topicId: 45 }, { blockedOn: 'external', topicId: 46 }, { topicId: 47 }],
      cards: [{ status: 'needs-approval', conversationKey: 'telegram:48' }, { status: 'done', conversationKey: 'telegram:49' }, { status: 'needs-approval', conversationKey: 'app:42' }, { status: 'needs-approval', conversationKey: null }],
      placedByOwner: new Set(['telegram:50', 'app:51']),
    })!].sort()).toEqual([41, 42, 44, 45, 48, 50]);
    expect(topicsKeptOpen(none)).toEqual(new Set());
    expect(topicsKeptOpen({ ...none, cards: null })).toBeNull();
    expect(topicsKeptOpen({ ...none, placedByOwner: null })).toBeNull();
  });
});

describe('PeerChatFacts', () => {
  const page = (over: object = {}): PeerChatAnswer => ({ rows: [{ id: 42, lastActivity: daysAgo(20), keep: false }], history: { humans: new Set(), inUse: new Set() }, lastAt: daysAgo(20), next: null, unreadBehind: false, ...over });
  const first = async (answer: (cursor: string | null) => PeerChatAnswer) => {
    const asked: Array<string | null> = [];
    const facts = new PeerChatFacts(() => NOW);
    const look = () => facts.look(['m_second'], daysAgo(5), async (_id, cursor) => { asked.push(cursor); return answer(cursor); }, async () => new Set([44]));
    expect(look()).toBeNull();
    await new Promise((r) => setImmediate(r));
    return { says: look(), asked };
  };
  it('keeps a chat with a person\'s line, a session or something unread there, and gives its newest date', async () => {
    const { says } = await first(() => page({ rows: [{ id: 42, lastActivity: daysAgo(20), keep: false }, { id: 43, lastActivity: null, keep: true }], history: { humans: new Set([45]), inUse: new Set([46]) } }));
    expect([42, 43, 44, 45, 46, 47].map((id) => says!(id).keep)).toEqual([false, true, true, true, true, false]);
    expect(says!(42).newest).toBe(daysAgo(20));
  });
  it('reads a list to its end; of one too long for that it vouches for the rest only when nothing unread or newer stood behind', async () => {
    expect((await first((c) => page({ next: c ? null : 'more' }))).asked).toEqual([null, 'more']);
    for (const [over, keepsUnseen] of [[{ unreadBehind: true }, true], [{ lastAt: daysAgo(1) }, true], [{}, false]] as const) {
      const { says, asked } = await first(() => page({ next: 'more', ...over }));
      expect(asked).toHaveLength(8);
      expect([42, 47].map((id) => says!(id).keep)).toEqual([false, keepsUnseen]);
    }
  });
  it('waits for no silent machine and none that holds nothing, but knows nothing after a refusal or an unread log', async () => {
    for (const a of ['silent', 'nothing', page({ history: undefined })] as PeerChatAnswer[]) expect((await first(() => a)).says!(42).keep).toBe(false);
    for (const a of ['refused', page({ history: null })] as PeerChatAnswer[]) expect((await first(() => a)).says).toBeNull();
  });
});
