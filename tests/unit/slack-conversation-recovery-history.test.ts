import { mirrorPrefix } from '../../src/core/deviceClientWording.js';
import { buildSlackSessionText } from '../../src/core/platformMediaForSession.js';
import { reconstructSlackMessage } from '../../src/core/SlackForwardBridge.js';
import { describe, expect, it, vi } from 'vitest';
import { SlackAdapter } from '../../src/messaging/slack/SlackAdapter.js';
import { ChannelManager } from '../../src/messaging/slack/ChannelManager.js';

describe('Slack recovery history routing', () => {
  const messages = [
    { ts: '100.0', channel: 'C1', user: 'person', text: 'channel turn' },
    { ts: '101.0', channel: 'C1', user: 'person', text: 'thread root', thread_ts: '101.0' },
    { ts: '102.0', channel: 'C1', user: 'person', text: 'thread reply', thread_ts: '101.0' },
    { ts: '103.0', channel: 'C1', user: 'bot', text: 'thread answer', thread_ts: '101.0' },
  ];

  function adapter(cached: typeof messages) {
    const a = Object.create(SlackAdapter.prototype) as SlackAdapter;
    (a as any).isThreadRoutingEnabled = () => true;
    (a as any).getChannelMessages = () => cached;
    return a;
  }

  it('excludes unrelated thread replies from the channel conversation', async () => {
    const a = adapter(messages);
    expect((await a.getConversationMessagesWithFallback('C1')).map(m => m.text))
      .toEqual(['channel turn', 'thread root']);
  });

  it('uses conversations.replies after restart when no thread messages are cached', async () => {
    const api = { call: vi.fn(async () => ({ messages: messages.slice(1) })) };
    const a = adapter(messages.slice(0, 2));
    (a as any).channelManager = new ChannelManager(api as any, 'test');
    expect((await a.getConversationMessagesWithFallback('C1:101.0')).map(m => m.text))
      .toEqual(['thread root', 'thread reply', 'thread answer']);
    expect(api.call).toHaveBeenCalledWith('conversations.replies', { channel: 'C1', ts: '101.0', limit: 30 });
  });

  it('fetches earlier thread context even when the new inbound reply is cached', async () => {
    const api = { call: vi.fn(async () => ({ messages: messages.slice(1) })) };
    const a = adapter(messages.slice(2, 3));
    (a as any).channelManager = new ChannelManager(api as any, 'test');
    expect((await a.getConversationMessagesWithFallback('C1:101.0')).map(m => m.text))
      .toEqual(['thread root', 'thread reply', 'thread answer']);
    expect(api.call).toHaveBeenCalledOnce();
  });
});

describe('Slack reply context', () => {
  const root = { ts: '11.1', user: 'UBOT', channel: 'C1', text: 'Which   kite?\nBlue or red?' };
  const reply = { ts: '55.1', user: 'UREADER', channel: 'C1', text: 'Blue.', thread_ts: root.ts };
  const prefix = '[slack:C1]';
  const expected = '[slack:C1] [replying to your earlier message: "Which kite? Blue or red?"]\nBlue.';

  function history(rows: (typeof root)[]) {
    const call = vi.fn();
    const adapter = Object.assign(Object.create(SlackAdapter.prototype), {
      getBotUserId: () => root.user,
      channelHistory: new Map([['C1', { toArray: () => rows }]]),
      apiClient: { call },
    }) as SlackAdapter;
    return { adapter, call };
  }

  it('puts the cached bot opener next to the short reply without reading Slack', async () => {
    const { adapter, call } = history([root, reply]);
    expect(await buildSlackSessionText(adapter, 'C1', root.ts, reply.ts, prefix, reply.text)).toBe(expected);
    expect(call).not.toHaveBeenCalled();
  });

  it('recovers the exact bot opener beyond the channel window on a forwarded reply', async () => {
    const noise = Array.from({ length: 31 }, (_, i) => ({ ...root, ts: `${i + 12}.1`, text: 'Another thread' }));
    const cached = history([root, ...noise, reply]);
    expect(await buildSlackSessionText(cached.adapter, 'C1', root.ts, reply.ts, prefix, reply.text)).toBe(expected);
    expect(cached.call).not.toHaveBeenCalled();
    const { adapter, call } = history([...noise, reply]);
    call.mockResolvedValue({ messages: [root, reply] });
    const message = reconstructSlackMessage({ sessionKey: 'C1', messageId: 'slack-55.1', text: reply.text, slackParentTs: root.ts });
    expect(message.metadata?.threadTs).toBeUndefined();
    expect(message.metadata?.slackParentTs).toBe(root.ts);
    expect(await buildSlackSessionText(adapter, message.channel.identifier, message.metadata?.slackParentTs,
      undefined, prefix, message.content)).toBe(expected);
    expect(message.content).toBe(reply.text);
    expect(call).toHaveBeenCalledOnce();
    expect(call).toHaveBeenCalledWith('conversations.replies',
      { channel: 'C1', ts: root.ts, limit: 1 }, { maxRetries: 0, timeoutMs: 2000 });
  });

  it('keeps unrelated authors, root events and unavailable history out of the reply', async () => {
    const { adapter, call } = history([]);
    const render = (ts: string) => buildSlackSessionText(adapter, 'C1', root.ts, ts, prefix, reply.text);
    expect(await render(root.ts)).toBe('[slack:C1] Blue.');
    expect(call).not.toHaveBeenCalled();
    for (const other of [{ user: 'UOTHER' }, { ts: '12.1' }, { channel: 'C2' }]) {
      call.mockResolvedValueOnce({ messages: [{ ...root, ...other }] });
      expect(await render(reply.ts)).toBe('[slack:C1] Blue.');
    }
    call.mockRejectedValueOnce(new Error('history unavailable'));
    expect(await render(reply.ts)).toBe('[slack:C1] Blue.');
  });

  it('bounds the masked quote and keeps Slack mentions and quote delimiters inert', async () => {
    const { adapter } = history([root]);
    adapter.isAuthorized = () => false;
    adapter.inboundCredentialMasker = () => 'masked <!here> "]\n' + 'x'.repeat(350);
    const text = await adapter.ownThreadRootQuote('C1', root.ts, reply.ts);
    expect(text).toHaveLength(300);
    expect(text).toMatch(/^masked &lt;!here&gt; &quot;&#93; x+…$/);
  });

  it('omits phone and dashboard words mirrored by the bot', async () => {
    for (const client of ['phone', 'browser'] as const) {
      const line = mirrorPrefix(client, 'Kite Club');
      const icon = client === 'phone' ? ':iphone:' : ':computer:';
      const cached = history([{ ...root, text: line + ': Launch now.' }]);
      expect(await cached.adapter.ownThreadRootQuote('C1', root.ts, reply.ts)).toBeNull();
      const { adapter, call } = history([]);
      call.mockResolvedValue({ messages: [{ ...root, text: icon + line.slice(line.indexOf(' ')) }] });
      expect(await adapter.ownThreadRootQuote('C1', root.ts, reply.ts)).toBeNull();
    }
  });

  it('keeps two replies in channel order during a slow first lookup', async () => {
    const { adapter, call } = history([]);
    let release!: () => void;
    const wait = new Promise<void>(resolve => { release = resolve; });
    call.mockImplementationOnce(async () => { await wait; return { messages: [root] }; })
      .mockResolvedValue({ messages: [root] });
    const order: string[] = [];
    const send = (channel: string, ts: string, body: string) =>
      buildSlackSessionText(adapter, channel, root.ts, ts, prefix, body).then(() => order.push(body));
    const first = send('C1', '55.1', 'Blue.');
    const second = send('C1', '55.2', 'Red.');
    try {
      await send('C2', '56.1', 'Green.');
    } finally {
      release();
    }
    await Promise.all([first, second]);
    expect(order).toEqual(['Green.', 'Blue.', 'Red.']);
  });
});
