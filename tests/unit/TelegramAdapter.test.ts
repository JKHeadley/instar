import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { StateManager } from '../../src/core/StateManager.js';
import { systemTopicsHooks } from '../../src/commands/server.js';
import { ISSUES_TOPIC_OFFSET } from '../../src/messaging/telegramTopicSpace.js';

describe('TelegramAdapter', () => {
  let adapter: TelegramAdapter;
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-telegram-test-'));
    adapter = new TelegramAdapter({
      token: 'test-token-123',
      chatId: '-100123456',
      pollIntervalMs: 100,
    }, tmpDir);
  });

  afterEach(async () => {
    await adapter.stop();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/TelegramAdapter.test.ts:23' });
  });

  it('has correct platform name', () => {
    expect(adapter.platform).toBe('telegram');
  });

  it('sends messages via API', async () => {
    // Mock fetch
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true, result: { message_id: 1 } }),
    });
    vi.stubGlobal('fetch', mockFetch);

    await adapter.send({
      userId: 'test-user',
      content: 'Hello from test',
      channel: { type: 'telegram', identifier: '42' },
    });

    expect(mockFetch).toHaveBeenCalledOnce();
    const [url, options] = mockFetch.mock.calls[0];
    expect(url).toContain('bottest-token-123/sendMessage');
    const body = JSON.parse(options.body);
    expect(body.text).toBe('Hello from test');
    expect(body.chat_id).toBe('-100123456');
    expect(body.message_thread_id).toBe(42);

    vi.unstubAllGlobals();
  });

  it('sends without topic when no channel specified', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true, result: { message_id: 1 } }),
    });
    vi.stubGlobal('fetch', mockFetch);

    await adapter.send({
      userId: 'test-user',
      content: 'No topic',
    });

    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.message_thread_id).toBeUndefined();

    vi.unstubAllGlobals();
  });

  it('throws on API error', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => 'Unauthorized',
    });
    vi.stubGlobal('fetch', mockFetch);

    await expect(adapter.send({
      userId: 'test-user',
      content: 'fail',
    })).rejects.toThrow(/Telegram API error.*\(401\)/);

    vi.unstubAllGlobals();
  });

  it('does not expose bot token in error messages', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => 'Unauthorized',
    });
    vi.stubGlobal('fetch', mockFetch);

    try {
      await adapter.send({ userId: 'test-user', content: 'fail' });
    } catch (err) {
      const msg = (err as Error).message;
      expect(msg).toContain('[REDACTED]');
      expect(msg).not.toContain('test-token-123');
    }

    vi.unstubAllGlobals();
  });

  it('registers message handler', () => {
    const handler = vi.fn();
    adapter.onMessage(handler);
    // Handler is stored internally — tested via polling behavior
    expect(handler).not.toHaveBeenCalled();
  });

  it('resolveUser returns null (defers to UserManager)', async () => {
    const result = await adapter.resolveUser('12345');
    expect(result).toBeNull();
  });

  it('parses incoming messages from polling', async () => {
    const received: any[] = [];
    adapter.onMessage(async (msg) => {
      received.push(msg);
    });

    // Mock fetch for getUpdates then sendMessage
    // Track getUpdates calls separately so ensureLifelineTopic() calls don't offset the count
    let getUpdatesCallCount = 0;
    const mockFetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('getUpdates')) {
        getUpdatesCallCount++;
        if (getUpdatesCallCount === 1) {
          return {
            ok: true,
            json: async () => ({
              ok: true,
              result: [{
                update_id: 100,
                message: {
                  message_id: 42,
                  from: { id: 12345, first_name: 'Test', username: 'testuser' },
                  chat: { id: -100123456 },
                  message_thread_id: 99,
                  text: 'Hello world',
                  date: Math.floor(Date.now() / 1000),
                },
              }],
            }),
          };
        }
      }
      // Non-getUpdates calls (ensureLifelineTopic, etc.) and subsequent polls return empty
      return {
        ok: true,
        json: async () => ({ ok: true, result: [] }),
      };
    });
    vi.stubGlobal('fetch', mockFetch);
    // Bypass Lifeline topic verification so mock sequence is predictable
    vi.spyOn(adapter, 'ensureLifelineTopic').mockResolvedValue(null);

    await adapter.start();
    await new Promise(r => setTimeout(r, 300));
    await adapter.stop();

    expect(received).toHaveLength(1);
    expect(received[0].content).toBe('Hello world');
    expect(received[0].channel.type).toBe('telegram');
    expect(received[0].channel.identifier).toBe('99');
    expect(received[0].metadata.username).toBe('testuser');

    vi.unstubAllGlobals();
  });

  describe('a message to a Lifeline topic that is gone', () => {
    const GONE = 'Bad Request: message thread not found';
    let agent: TelegramAdapter;
    let home: string;
    /** Topics that refuse messages; the typing signal passes for them, as it can at Telegram. */
    let dead: Set<number>;
    let arrived: Array<{ topic: number; text: string }>;
    let calls: Array<{ method: string; topic?: number; chat?: string }>;
    let nextTopic: number;
    let createFails: string | null;
    let unclear: boolean;
    const calledFor = (method: string) => calls.filter((c) => c.method === method).length;
    const saved = () => JSON.parse(fs.readFileSync(path.join(home, 'config.json'), 'utf-8')).messaging[0].config;
    const savedTopic = () => saved().lifelineTopicId;

    /** An adapter on this agent's folder; a second call is a restart. */
    function boot(extra: Record<string, unknown> = {}) {
      agent = new TelegramAdapter({ token: 'test-token-123', chatId: '-100123456', pollIntervalMs: 100, lifelineTopicId: savedTopic(), lifelineFormerTopicIds: saved().lifelineFormerTopicIds, ...extra }, home);
      return agent;
    }

    beforeEach(() => {
      home = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'instar-lifeline-gone-')), 'agent');
      fs.mkdirSync(home);
      fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify({ messaging: [{ type: 'telegram', config: { lifelineTopicId: 2 } }] }));
      dead = new Set([2]); arrived = []; calls = []; nextTopic = 900; createFails = null; unclear = false;
      DegradationReporter.resetForTesting();
      vi.stubGlobal('fetch', vi.fn(async (url: string, options: { body: string }) => {
        const method = String(url).split('/').pop()!;
        const body = JSON.parse(options.body) as { chat_id?: string; message_thread_id?: number; text?: string };
        calls.push({ method, topic: body.message_thread_id, chat: body.chat_id });
        const refuse = (text: string) => ({ ok: false, status: 400, text: async () => text });
        const answer = (result: unknown) => ({ ok: true, status: 200, json: async () => ({ ok: true, result }) });
        if (method === 'sendMessage') {
          if (unclear) throw new Error('This operation was aborted');
          if (dead.has(body.message_thread_id!)) return refuse(GONE);
          arrived.push({ topic: body.message_thread_id!, text: body.text! });
          return answer({ message_id: arrived.length });
        }
        if (method === 'createForumTopic') return createFails ? refuse(createFails) : answer({ message_thread_id: nextTopic++, name: '🛡️ Lifeline' });
        return answer(true);
      }));
    });

    afterEach(async () => {
      await agent.stop();
      vi.unstubAllGlobals();
      DegradationReporter.resetForTesting();
      SafeFsExecutor.safeRmSync(path.dirname(home), { recursive: true, force: true, operation: 'tests/unit/TelegramAdapter.test.ts:lifeline-gone' });
    });

    it('goes once to the one alerts topic, and so does the next one', async () => {
      boot({ getAttentionHubTopicId: () => 50 });
      expect(await agent.ensureLifelineTopic()).toBe(2); // the typing signal passes: the start cannot see it
      await expect(agent.sendToTopic(2, 'Spending is high')).resolves.toMatchObject({ topicId: 50 });
      const refusedBefore = calls.filter((c) => c.method === 'sendMessage' && c.topic === 2).length;
      await agent.sendToTopic(2, 'Still high'); // a caller that kept the old number
      expect(arrived).toEqual([{ topic: 50, text: 'Spending is high' }, { topic: 50, text: 'Still high' }]);
      expect(calledFor('createForumTopic')).toBe(0);
      expect(savedTopic()).toBe(50);
      await agent.stop();
      await expect(boot().sendToTopic(2, 'An answer to the old conversation')).resolves.toMatchObject({ topicId: 50 });
      expect(calls.filter((c) => c.method === 'sendMessage' && c.topic === 2).length).toBe(refusedBefore);
    });

    it('a question with buttons goes there too', async () => {
      boot({ getAttentionHubTopicId: () => 50 });
      expect(await agent.sendOfferList(2, 'Let Robin in?', [{ text: 'Yes', data: 'y' }])).toBe(1);
      expect(arrived).toEqual([{ topic: 50, text: 'Let Robin in?' }]);
      // A tap counts only from the topic the card stands in, so the card names the living one.
      expect(await agent.sendTopicCard(2, 'Approve?', { button: { text: 'Approve', data: 'a' } })).toMatchObject({ topicId: 50 });
    });

    it('three at the same moment make one new topic, also after a restart', async () => {
      boot();
      await expect(Promise.all(['a', 'b', 'c'].map((text) => agent.sendToTopic(2, text)))).resolves.toHaveLength(3);
      expect(arrived.map((m) => m.text).sort()).toEqual(['a', 'b', 'c']);
      expect(new Set(arrived.map((m) => m.topic))).toEqual(new Set([900]));
      await agent.stop();
      // The number was not saved before the restart: the topic is found by its name.
      fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify({ messaging: [{ type: 'telegram', config: { lifelineTopicId: 2 } }] }));
      boot();
      await agent.sendToTopic(2, 'd');
      expect(arrived.at(-1)).toEqual({ topic: 900, text: 'd' });
      expect(calledFor('createForumTopic')).toBe(1);
    });

    it('no place found: the caller hears it, health shows it, and nothing repeats by itself', async () => {
      createFails = 'Bad Request: not enough rights to create a topic';
      boot();
      await expect(agent.sendToTopic(2, 'x')).rejects.toThrow(GONE);
      expect(calledFor('createForumTopic')).toBe(1);
      expect(DegradationReporter.getInstance().getEvents().filter((e) => e.feature === 'Telegram.Lifeline')).toMatchObject([{ internalOnly: true }]);
      await agent.stop();
      boot({ systemTopics: { canCreate: () => false } }); // a machine that does not serve
      await expect(agent.sendToTopic(2, 'x')).rejects.toThrow(GONE);
      expect(calledFor('createForumTopic')).toBe(1);
      await agent.stop();
      createFails = null; dead.add(900); // the new topic takes no message either: no further one is made
      boot();
      for (const text of ['a', 'b', 'c']) await expect(agent.sendToTopic(2, text)).rejects.toThrow(GONE);
      expect(calledFor('createForumTopic')).toBe(2);
    });

    it('an unclear outcome and another topic that is gone stay as they are', async () => {
      boot({ getAttentionHubTopicId: () => 50 });
      dead.add(7);
      await expect(agent.sendToTopic(7, 'to a closed conversation')).rejects.toThrow(GONE);
      unclear = true;
      await expect(agent.sendToTopic(2, 'maybe arrived')).rejects.toThrow();
      expect(calls.some((c) => c.topic === 50)).toBe(false);
      expect(savedTopic()).toBe(2);
    });

    it('never goes to the group that other people read', async () => {
      boot({ issuesChatId: '-100999', getAttentionHubTopicId: () => ISSUES_TOPIC_OFFSET + 7 });
      await expect(agent.sendToTopic(2, 'Spending is high')).resolves.toMatchObject({ topicId: 900 });
      expect(calls.filter((c) => c.chat === '-100999')).toEqual([]);
    });

    it('two machines at the same moment: only the one that serves makes a topic', async () => {
      expect(systemTopicsHooks).toBeTypeOf('function'); // the rule of the server itself, not a copy of it
      const machine = (name: string, standby: boolean) => {
        const dir = path.join(path.dirname(home), name), state = new StateManager(dir);
        fs.mkdirSync(dir);
        state.setReadOnly(standby);
        return new TelegramAdapter({ token: 'test-token-123', chatId: '-100123456', pollIntervalMs: 100, lifelineTopicId: 2, systemTopics: systemTopicsHooks(state) }, dir);
      };
      agent = machine('serves', false);
      const standby = machine('stands-by', true);
      const [refused, sent] = await Promise.allSettled([standby.sendToTopic(2, 'from the standby'), agent.sendToTopic(2, 'from the one that serves')]);
      expect(refused).toMatchObject({ status: 'rejected' }); // its caller hears that nothing arrived
      expect(sent).toMatchObject({ status: 'fulfilled', value: { topicId: 900 } });
      expect(arrived).toEqual([{ topic: 900, text: 'from the one that serves' }]);
      expect(calledFor('createForumTopic')).toBe(1);
      await standby.stop();
    });

    it('a living topic with a name of its own keeps it, also after a failed alarm', async () => {
      dead.clear();
      boot({ getAttentionHubTopicId: () => 50 });
      (agent as unknown as { topicToName: Map<number, string> }).topicToName.set(50, 'Garden plans').set(2, 'Holiday');
      expect(await agent.ensureLifelineTopic()).toBe(2);
      dead.add(2);
      await expect(agent.sendToTopic(2, 'x')).resolves.toMatchObject({ topicId: 50 });
      expect(await agent.ensureLifelineTopic()).toBe(50);
      expect(calledFor('editForumTopic')).toBe(0);
    });
  });

  it('isForumChat defaults to true', () => {
    expect(adapter.isForumChat).toBe(true);
  });

  describe('forum detection', () => {
    it('sets isForumChat to false when createForumTopic gets "not a forum" error', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        text: async () => 'Bad Request: the chat is not a forum',
      });
      vi.stubGlobal('fetch', mockFetch);

      await expect(adapter.createForumTopic('Test Topic')).rejects.toThrow();
      expect(adapter.isForumChat).toBe(false);

      vi.unstubAllGlobals();
    });

    it('ensureLifelineTopic returns null when chat is not a forum', async () => {
      // Force non-forum state
      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        text: async () => 'Bad Request: the chat is not a forum',
      });
      vi.stubGlobal('fetch', mockFetch);

      try { await adapter.createForumTopic('trigger'); } catch {}
      expect(adapter.isForumChat).toBe(false);

      const result = await adapter.ensureLifelineTopic();
      expect(result).toBeNull();

      vi.unstubAllGlobals();
    });

    it('ensureDashboardTopic returns null when chat is not a forum', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        text: async () => 'FORUM_REQUIRED',
      });
      vi.stubGlobal('fetch', mockFetch);

      try { await adapter.createForumTopic('trigger'); } catch {}

      const result = await adapter.ensureDashboardTopic({ leadMachine: true });
      expect(result).toBeNull();

      vi.unstubAllGlobals();
    });

    it('createForumTopic skips after forum detection', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        text: async () => 'Bad Request: the chat is not a forum',
      });
      vi.stubGlobal('fetch', mockFetch);

      // First call detects non-forum
      try { await adapter.createForumTopic('first'); } catch {}

      // Second call should throw immediately without hitting the API
      const callCountBefore = mockFetch.mock.calls.length;
      await expect(adapter.createForumTopic('second')).rejects.toThrow('Chat is not a forum');
      expect(mockFetch.mock.calls.length).toBe(callCountBefore); // No new API call

      vi.unstubAllGlobals();
    });
  });

  describe('poll offset loading', () => {
    it('loads legacy offset key', () => {
      // Write offset file with legacy "offset" key
      const offsetPath = path.join(tmpDir, 'lifeline-poll-offset.json');
      fs.writeFileSync(offsetPath, JSON.stringify({ offset: 42 }));

      // Create a new adapter that loads the offset
      const adapter2 = new TelegramAdapter({
        token: 'test-token-123',
        chatId: '-100123456',
        pollIntervalMs: 100,
      }, tmpDir);

      // The offset should be loaded (we can verify by checking it doesn't start from 0)
      // Since lastUpdateId is private, we verify indirectly — it shouldn't throw
      expect(adapter2.platform).toBe('telegram');
    });

    it('handles corrupted offset file gracefully', () => {
      const offsetPath = path.join(tmpDir, 'lifeline-poll-offset.json');
      fs.writeFileSync(offsetPath, 'not-json!!!');

      // Should not throw
      expect(() => {
        new TelegramAdapter({
          token: 'test-token-123',
          chatId: '-100123456',
          pollIntervalMs: 100,
        }, tmpDir);
      }).not.toThrow();
    });
  });

  it('start is idempotent', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true, result: [] }),
    });
    vi.stubGlobal('fetch', mockFetch);

    await adapter.start();
    await adapter.start(); // Second call should be no-op

    await new Promise(r => setTimeout(r, 50));
    await adapter.stop();

    vi.unstubAllGlobals();
  });

  describe('tokenless standby outbound relay (bug #7)', () => {
    it('sendToTopic on a TOKENLESS adapter routes through outboundRelay (not the API)', async () => {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-tg-relay-'));
      const standby = new TelegramAdapter({ token: '', chatId: '-100123456', pollIntervalMs: 100 }, tmp);
      const fetchSpy = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, result: { message_id: 1 } }) });
      vi.stubGlobal('fetch', fetchSpy);
      const relay = vi.fn(async (_topicId: number, _text: string) => ({ messageId: 999, topicId: _topicId }));
      standby.outboundRelay = relay;
      try {
        const res = await standby.sendToTopic(42, 'reply from a moved session');
        expect(relay).toHaveBeenCalledWith(42, 'reply from a moved session', {
          silent: undefined,
          kindMetadata: undefined,
          provenance: 'automation',
        });
        expect(res.messageId).toBe(999); // the relayed id, used for local bookkeeping
        expect(fetchSpy).not.toHaveBeenCalled(); // never hits the Telegram API directly
      } finally {
        vi.unstubAllGlobals();
        await standby.stop();
        SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/unit/TelegramAdapter.test.ts:relay1' });
      }
    });

    it('preserves explicit agent provenance through a tokenless relay', async () => {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-tg-relay-provenance-'));
      const standby = new TelegramAdapter({ token: '', chatId: '-100123456', pollIntervalMs: 100 }, tmp);
      const relay = vi.fn(async (_topicId: number) => ({ messageId: 1000, topicId: _topicId }));
      standby.outboundRelay = relay;
      try {
        await standby.sendToTopic(42, 'deliberate moved-session reply', { provenance: 'agent' });
        expect(relay).toHaveBeenCalledWith(42, 'deliberate moved-session reply', expect.objectContaining({
          provenance: 'agent',
        }));
      } finally {
        await standby.stop();
        SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/unit/TelegramAdapter.test.ts:relay-provenance' });
      }
    });

    it('a token-HOLDING adapter still uses the API directly (relay NOT consulted)', async () => {
      const fetchSpy = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true, result: { message_id: 7 } }) });
      vi.stubGlobal('fetch', fetchSpy);
      const relay = vi.fn(async () => ({ messageId: 999, topicId: 42 }));
      adapter.outboundRelay = relay; // adapter has token 'test-token-123'
      try {
        await adapter.sendToTopic(42, 'direct send');
        expect(fetchSpy).toHaveBeenCalled();
        expect(relay).not.toHaveBeenCalled();
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('a tokenless adapter whose relay returns null surfaces a failure (no silent drop)', async () => {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-tg-relay2-'));
      const standby = new TelegramAdapter({ token: '', chatId: '-100123456', pollIntervalMs: 100 }, tmp);
      standby.outboundRelay = vi.fn(async () => null); // relay could not deliver
      try {
        await expect(standby.sendToTopic(42, 'mute?')).rejects.toThrow(/relay failed/i);
      } finally {
        await standby.stop();
        SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/unit/TelegramAdapter.test.ts:relay2' });
      }
    });
  });
});
