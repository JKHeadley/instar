/**
 * The Chief of Staff's own Telegram topic (docs/specs/chief-of-staff-topic.md §1.4, Migration):
 * dark ⇒ nothing created or pinned; standby never mints; the holder creates once, records the id and
 * pins the greeting; a changed displayName renames exactly once; a reused topic is recorded, not
 * duplicated; rollback unpins and keeps the topic; re-enable re-pins; Telegram failures never throw.
 */
import { describe, it, expect, vi } from 'vitest';
import { ensureChiefOfStaffTopic, chiefOfStaffTopicTitle, CHIEF_OF_STAFF_GREETING, CHIEF_OF_STAFF_CHECKS_ONLY_GREETING, CHIEF_OF_STAFF_TOPIC_STATE_KEY, CHIEF_OF_STAFF_TOPIC_NAME_STATE_KEY, CHIEF_OF_STAFF_TOPIC_PINNED_STATE_KEY, type ChiefOfStaffTopicTelegram, type ChiefOfStaffTopicState } from '../../src/messaging/ChiefOfStaffTopic.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { createTempProject } from '../helpers/setup.js';

function fakeState(initial: Record<string, unknown> = {}, readOnly = false): ChiefOfStaffTopicState & { data: Record<string, unknown> } {
  const data = { ...initial };
  return { data, readOnly, get: <T,>(k: string) => (k in data ? (data[k] as T) : null), set: (k, v) => { if (readOnly) throw new Error('read-only'); data[k] = v; } };
}
function fakeTelegram(over: Partial<ChiefOfStaffTopicTelegram> & { reuse?: boolean } = {}) {
  const calls: string[] = [];
  let next = 500;
  const t: ChiefOfStaffTopicTelegram & { calls: string[] } = {
    calls,
    findOrCreateForumTopic: async (name) => { calls.push(`create:${name}`); return { topicId: 777, name, reused: over.reuse === true }; },
    editForumTopic: async (id, name) => { calls.push(`rename:${id}:${name}`); return true; },
    sendGreeting: async (id) => { calls.push(`send:${id}`); return { messageId: ++next }; },
    pinTopicMessage: async (id, m) => { calls.push(`pin:${id}:${m}`); return true; },
    unpinTopicMessages: async (id) => { calls.push(`unpin:${id}`); return true; },
    ...over,
  };
  return t;
}
const on = { enabled: () => true, displayName: () => undefined };

describe('ensureChiefOfStaffTopic', () => {
  it('dark: nothing created, nothing pinned, nothing recorded', async () => {
    const t = fakeTelegram(); const s = fakeState();
    expect(await ensureChiefOfStaffTopic(t, s, { enabled: () => false, displayName: () => undefined })).toEqual({ outcome: 'dark' });
    expect(t.calls).toEqual([]); expect(s.data).toEqual({});
  });
  it('an unreadable gate reads as OFF', async () => {
    const t = fakeTelegram(); const s = fakeState();
    expect(await ensureChiefOfStaffTopic(t, s, { enabled: () => { throw new Error('config'); }, displayName: () => undefined })).toEqual({ outcome: 'dark' });
    expect(t.calls).toEqual([]);
  });
  it('standby with nothing recorded never mints; it waits to adopt', async () => {
    const t = fakeTelegram(); const s = fakeState({}, true);
    expect(await ensureChiefOfStaffTopic(t, s, on)).toEqual({ outcome: 'standby-awaiting-adoption' });
    expect(t.calls).toEqual([]);
  });
  it('the holder creates once, records the id + title, sends and pins the greeting; the next boot is a no-op', async () => {
    const t = fakeTelegram(); const s = fakeState();
    const r = await ensureChiefOfStaffTopic(t, s, on);
    expect(r).toEqual({ outcome: 'created', topicId: 777, pinned: true });
    expect(s.data[CHIEF_OF_STAFF_TOPIC_STATE_KEY]).toBe(777);
    expect(s.data[CHIEF_OF_STAFF_TOPIC_NAME_STATE_KEY]).toBe(chiefOfStaffTopicTitle(undefined));
    expect(s.data[CHIEF_OF_STAFF_TOPIC_PINNED_STATE_KEY]).toBe(true);
    expect(t.calls).toEqual([`create:${chiefOfStaffTopicTitle(undefined)}`, 'send:777', 'pin:777:501']);
    expect(await ensureChiefOfStaffTopic(t, s, on)).toEqual({ outcome: 'present', topicId: 777 });
    expect(t.calls).toHaveLength(3);
  });
  it('sends the greeting it is given, else the usual one; the one for an ordinary agent promises no restarts', async () => {
    const first = async (greeting?: string) => {
      const sent: string[] = [];
      await ensureChiefOfStaffTopic(fakeTelegram({ sendGreeting: async (_id, text) => { sent.push(text); return { messageId: 1 }; } }), fakeState(), { ...on, ...(greeting ? { greeting } : {}) });
      return sent;
    };
    expect(await first()).toEqual([CHIEF_OF_STAFF_GREETING]);
    expect(await first(CHIEF_OF_STAFF_CHECKS_ONLY_GREETING)).toEqual([CHIEF_OF_STAFF_CHECKS_ONLY_GREETING]);
    expect(CHIEF_OF_STAFF_CHECKS_ONLY_GREETING).not.toContain('restarts work');
    expect(CHIEF_OF_STAFF_CHECKS_ONLY_GREETING).toContain('I start no stalled work again unless you tell me to');
    expect(CHIEF_OF_STAFF_CHECKS_ONLY_GREETING).toContain('If work stalls, you see it on the Work page; I do not write to you about it.');
  });
  it('a topic that already exists by name is reused, not duplicated', async () => {
    const t = fakeTelegram({ reuse: true }); const s = fakeState();
    expect(await ensureChiefOfStaffTopic(t, s, on)).toEqual({ outcome: 'reused', topicId: 777, pinned: true });
  });
  it('a changed displayName renames exactly once and keeps the emoji', async () => {
    const t = fakeTelegram(); const s = fakeState();
    await ensureChiefOfStaffTopic(t, s, on);
    const renamed = { enabled: () => true, displayName: () => 'COO' };
    expect(await ensureChiefOfStaffTopic(t, s, renamed)).toEqual({ outcome: 'renamed', topicId: 777 });
    expect(t.calls.filter((c) => c.startsWith('rename:'))).toEqual(['rename:777:🧭 COO']);
    expect(await ensureChiefOfStaffTopic(t, s, renamed)).toEqual({ outcome: 'present', topicId: 777 });
    expect(t.calls.filter((c) => c.startsWith('rename:'))).toHaveLength(1);
  });
  it('rollback: feature off with a recorded topic ⇒ unpinned, topic kept; re-enable re-pins', async () => {
    const t = fakeTelegram(); const s = fakeState();
    await ensureChiefOfStaffTopic(t, s, on);
    const off = { enabled: () => false, displayName: () => undefined };
    expect(await ensureChiefOfStaffTopic(t, s, off)).toEqual({ outcome: 'unpinned', topicId: 777 });
    expect(s.data[CHIEF_OF_STAFF_TOPIC_STATE_KEY]).toBe(777); expect(s.data[CHIEF_OF_STAFF_TOPIC_PINNED_STATE_KEY]).toBe(false);
    expect(await ensureChiefOfStaffTopic(t, s, off)).toEqual({ outcome: 'kept-dark', topicId: 777 });
    expect(t.calls.filter((c) => c.startsWith('unpin:'))).toHaveLength(1);
    expect(await ensureChiefOfStaffTopic(t, s, on)).toEqual({ outcome: 'present', topicId: 777 });
    expect(s.data[CHIEF_OF_STAFF_TOPIC_PINNED_STATE_KEY]).toBe(true);
    expect(t.calls.filter((c) => c.startsWith('pin:'))).toHaveLength(2);
  });
  it('a standby with the feature off and an adopted id writes nothing', async () => {
    const t = fakeTelegram(); const s = fakeState({ [CHIEF_OF_STAFF_TOPIC_STATE_KEY]: 777, [CHIEF_OF_STAFF_TOPIC_PINNED_STATE_KEY]: true }, true);
    expect(await ensureChiefOfStaffTopic(t, s, { enabled: () => false, displayName: () => undefined })).toEqual({ outcome: 'kept-dark', topicId: 777 });
    expect(t.calls).toEqual([]);
  });
  it('Telegram failures never throw: create failure is reported; a held greeting defers the pin; a failed pin is retried next boot', async () => {
    const s1 = fakeState();
    const r1 = await ensureChiefOfStaffTopic(fakeTelegram({ findOrCreateForumTopic: async () => { throw new Error('429'); } }), s1, on);
    expect(r1).toEqual({ outcome: 'failed', reason: '429' }); expect(s1.data).toEqual({});
    const s2 = fakeState();
    let t = Date.parse('2026-11-10T00:00:00Z');
    const onAt = { ...on, now: () => t };
    const held = fakeTelegram({ sendGreeting: async () => ({}) });
    expect(await ensureChiefOfStaffTopic(held, s2, onAt)).toEqual({ outcome: 'created', topicId: 777, pinned: false });
    expect(s2.data[CHIEF_OF_STAFF_TOPIC_PINNED_STATE_KEY]).toBeUndefined();
    // next boot within 24h: NO second greeting (one held copy, not one per boot)
    const again = fakeTelegram();
    t += 3_600_000;
    expect(await ensureChiefOfStaffTopic(again, s2, onAt)).toEqual({ outcome: 'present', topicId: 777 });
    expect(again.calls.filter((c) => c.startsWith('send:'))).toEqual([]);
    // after 24h the greeting is sent again, delivered this time, and pinned
    t += 24 * 3_600_000;
    expect(await ensureChiefOfStaffTopic(again, s2, onAt)).toEqual({ outcome: 'present', topicId: 777 });
    expect(again.calls.filter((c) => c.startsWith('send:'))).toHaveLength(1);
    expect(s2.data[CHIEF_OF_STAFF_TOPIC_PINNED_STATE_KEY]).toBe(true);
    // a delivered greeting whose PIN failed: the next boot pins the STORED id without sending a second greeting
    const s3 = fakeState();
    const pinFails = fakeTelegram({ pinTopicMessage: async () => false });
    expect(await ensureChiefOfStaffTopic(pinFails, s3, on)).toEqual({ outcome: 'created', topicId: 777, pinned: false });
    const retry = fakeTelegram();
    expect(await ensureChiefOfStaffTopic(retry, s3, on)).toEqual({ outcome: 'present', topicId: 777 });
    expect(retry.calls).toEqual(['pin:777:501']); // the stored greeting id, no send
  });
  it('the title is the emoji + the display name, bounded', () => {
    expect(chiefOfStaffTopicTitle('  ')).toBe('🧭 Chief of Staff');
    expect(chiefOfStaffTopicTitle('x'.repeat(200)).length).toBeLessThanOrEqual(100);
  });
});

/** The rename as the real adapter does it: what Telegram answers decides whether it is asked again. */
describe('the rename through the real Telegram adapter', () => {
  const token = '123456:topic-rename-fixture';
  const title = chiefOfStaffTopicTitle(undefined);
  /** A machine that took the topic over from another one: it knows the id, never the name it was given. */
  const adopted = () => fakeState({ [CHIEF_OF_STAFF_TOPIC_STATE_KEY]: 777, [CHIEF_OF_STAFF_TOPIC_PINNED_STATE_KEY]: true });
  async function withAdapter(run: (adapter: TelegramAdapter, warn: { mock: { calls: unknown[][] } }) => Promise<void>) {
    const project = createTempProject();
    const adapter = new TelegramAdapter({ token, chatId: '-100123' }, project.stateDir, { suppressLifelineAutoCreate: true });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try { await run(adapter, warn); } finally {
      warn.mockRestore(); vi.unstubAllGlobals();
      try { await adapter.stop(); } finally { project.cleanup(); }
    }
  }
  const through = (adapter: TelegramAdapter) => fakeTelegram({ editForumTopic: (id, name, color) => adapter.editForumTopic(id, name, color) });
  const refuse = (description: string) => {
    const wire = vi.fn(async () => new Response(JSON.stringify({ ok: false, error_code: 400, description }), { status: 400 }));
    vi.stubGlobal('fetch', wire);
    return wire;
  };

  it('a topic that already has the name counts as renamed and is not asked again', () => withAdapter(async (adapter, warn) => {
    const wire = refuse('Bad Request: TOPIC_NOT_MODIFIED');
    const s = adopted();
    expect(await ensureChiefOfStaffTopic(through(adapter), s, on)).toEqual({ outcome: 'renamed', topicId: 777 });
    expect(s.data[CHIEF_OF_STAFF_TOPIC_NAME_STATE_KEY]).toBe(title);
    expect(await ensureChiefOfStaffTopic(through(adapter), s, on)).toEqual({ outcome: 'present', topicId: 777 });
    expect(wire).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls.flat().join('\n')).not.toContain('editForumTopic failed');
  }));

  it('another refusal is logged with its reason, not recorded, and asked again', () => withAdapter(async (adapter, warn) => {
    const wire = refuse('Bad Request: not enough rights to manage topics');
    const s = adopted();
    expect(await ensureChiefOfStaffTopic(through(adapter), s, on)).toEqual({ outcome: 'present', topicId: 777 });
    expect(s.data[CHIEF_OF_STAFF_TOPIC_NAME_STATE_KEY]).toBeUndefined();
    const lines = warn.mock.calls.flat().join('\n');
    expect(lines).toContain('editForumTopic failed for topic 777');
    expect(lines).toContain('not enough rights to manage topics');
    await ensureChiefOfStaffTopic(through(adapter), s, on);
    expect(wire).toHaveBeenCalledTimes(2);
  }));

  it('the logged reason never holds the bot token', () => withAdapter(async (adapter, warn) => {
    vi.spyOn(adapter as never, 'apiCall' as never).mockRejectedValue(new Error(`Failed to parse URL from https://api.telegram.org/bot${token}/editForumTopic`) as never);
    expect(await adapter.editForumTopic(777, title)).toBe(false);
    const lines = warn.mock.calls.flat().join('\n');
    expect(lines).toContain('Failed to parse URL');
    expect(lines).not.toContain(token);
  }));
});
