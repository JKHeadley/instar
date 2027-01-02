import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ISSUES_TOPIC_OFFSET } from '../../src/messaging/telegramTopicSpace.js';
import { TelegramOriginHoldError } from '../../src/messaging/telegram-origin/types.js';

/**
 * Regression tests for server-down notification rate limiting.
 *
 * The "server down" Telegram notification should:
 * 1. Send at most one notification per outage (existing behavior)
 * 2. Enforce a cross-outage cooldown (30 min) so flap cycles
 *    (down→up→down) during overnight Power Nap don't spam the user
 *
 * Drives the real TelegramLifeline through its supervisor's serverDown/serverUp events;
 * Telegram sends, downloads and server calls are replaced.
 */

const START = Date.parse('2026-03-30T01:00:00Z');
const MINUTE = 60_000;

describe('server-down notification rate limiting', () => {
  let dir: string;
  let savedHome: string | undefined;
  let sent: string[];

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'server-down-limit-'));
    fs.mkdirSync(path.join(dir, '.instar'), { recursive: true });
    fs.writeFileSync(path.join(dir, '.instar', 'config.json'), JSON.stringify({
      agentName: 'test', port: 4999, authToken: 'tok',
      messaging: [{ type: 'telegram', enabled: true, config: { token: '123:test-token', chatId: '-100123' } }],
    }));
    const cliDir = path.join(dir, 'home', '.claude', 'local');
    fs.mkdirSync(cliDir, { recursive: true });
    fs.writeFileSync(path.join(cliDir, 'claude'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    savedHome = process.env['HOME'];
    process.env['HOME'] = path.join(dir, 'home');
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(START);
    sent = [];
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    if (savedHome === undefined) delete process.env['HOME']; else process.env['HOME'] = savedHome;
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/server-down-notification-rate-limit' });
  });

  /** A lifeline process on this agent's state directory; a second call is a restart. */
  async function startLifeline() {
    const { _resetFrameworkBinaryCache } = await import('../../src/core/Config.js');
    _resetFrameworkBinaryCache();
    const { TelegramLifeline } = await import('../../src/lifeline/TelegramLifeline.js');
    const lifeline = new TelegramLifeline(dir) as unknown as {
      supervisor: EventEmitter;
      processUpdate(update: unknown): Promise<void>;
      checkRestartNotices(): Promise<void>;
      queue: { queuePath: string; length: number };
    };
    Object.assign(lifeline, {
      polling: true,
      sendToTopic: async (_topicId: number, text: string) => { sent.push(text); },
      forwardToServer: async () => false,
      downloadPhoto: async () => 'sample.jpg',
      downloadDocument: async () => 'sample.pdf',
      proveIngressSecret: async () => {},
      replayQueue: async () => {},
    });
    return {
      queue: lifeline.queue,
      healthy: (value: boolean) => Object.defineProperty(lifeline.supervisor, 'healthy', { configurable: true, value }),
      duringHandover: (then: () => void) => Object.assign(lifeline, { forwardToServer: async () => { then(); return false; } }),
      polling: (value: boolean) => Object.assign(lifeline, { polling: value }),
      restarting: () => lifeline.supervisor.emit('serverRestarting', 0),
      write: (id: number, topic = 42, payload: object = { text: 'A sample question' }) =>
        lifeline.processUpdate({ update_id: id, message: {
          message_id: id, message_thread_id: topic, date: Math.floor(Date.now() / 1000),
          chat: { id: -100123 }, from: { id: 7, first_name: 'Test' }, ...payload,
        } }),
      check: async (minutes: number) => {
        vi.setSystemTime(START + minutes * MINUTE);
        await lifeline.checkRestartNotices();
      },
      down: (minutes: number) => {
        vi.setSystemTime(START + minutes * MINUTE);
        lifeline.supervisor.emit('serverDown', 'Health check failed');
      },
      up: () => { lifeline.supervisor.emit('serverUp'); },
    };
  }

  const first = "I'm restarting and will be back in a moment. Your message is safe, and I'll answer it then.";
  const later = "This is taking longer than usual. Your message is still safe, and I'll answer as soon as I'm back.";

  it('acknowledges two failed handoffs once during a restart while health still looks good', async () => {
    const life = await startLifeline();
    life.healthy(true);
    life.restarting();
    await life.write(1);
    vi.setSystemTime(START + 20_000);
    await life.write(2);
    expect(life.queue.length).toBe(2);
    expect(sent).toEqual([first]);
    life.healthy(false);
    await life.check(5);
    expect(sent).toEqual([first, later]);
  });

  it('keeps the healthy handoff notice when no restart was announced', async () => {
    const life = await startLifeline();
    life.healthy(true);
    await life.write(1);
    expect(sent).toEqual([
      'I’m having trouble handing this message to the active session. It is safely queued and will retry automatically.',
    ]);
  });

  it('acknowledges each topic once across media and a lifeline restart', async () => {
    const life = await startLifeline();
    await life.write(1, 42, { photo: [{ file_id: 'photo' }] });
    await life.write(2, 43, { document: { file_id: 'file', file_name: 'sample.pdf' } });
    await life.write(3);
    vi.setSystemTime(START + 3 * MINUTE);
    const restored = await startLifeline();
    await restored.write(4);
    await restored.write(5, 43);
    expect(restored.queue.length).toBe(5);
    expect(sent).toHaveLength(2);
    expect(sent).toEqual([first, first]);
  });

  it('allows a fresh notice immediately after recovery', async () => {
    const life = await startLifeline();
    await life.write(1);
    life.up();
    await life.write(2);
    expect(sent).toHaveLength(2);
  });

  it('makes no promise when the queue cannot be written but retains the message for replay', async () => {
    const life = await startLifeline();
    fs.mkdirSync(life.queue.queuePath);
    await life.write(1);
    expect(life.queue.length).toBe(1);
    expect(sent).toEqual([]);
  });

  it('sends one follow-up after five minutes even without more input', async () => {
    const life = await startLifeline();
    life.down(0);
    sent.length = 0;
    vi.setSystemTime(START + MINUTE);
    await life.write(1);
    expect(sent).toEqual([first]);
    const restored = await startLifeline();
    await restored.check(4);
    expect(sent).toEqual([first]);
    await restored.check(5);
    expect(sent).toEqual([first, later]);
    const again = await startLifeline();
    await again.check(10);
    await again.write(2);
    expect(sent).toEqual([first, later]);
    await again.write(3, 43);
    await again.write(4, 43);
    expect(sent).toEqual([first, later, "This restart is taking longer than usual. Your message is safe, and I'll answer as soon as I'm back."]);
  });

  it('says nothing more once another computer has taken over the chat', async () => {
    const life = await startLifeline();
    await life.write(1);
    await life.write(2, 43);
    expect(sent).toEqual([first, first]);
    life.polling(false);
    await life.check(5);
    await life.check(20);
    expect(sent).toEqual([first, first]);
    expect(life.queue.length).toBe(2);
  });

  it('says nothing when another computer takes over the chat while the message is handed over', async () => {
    const life = await startLifeline();
    life.duringHandover(() => { life.healthy(false); life.polling(false); });
    life.healthy(true);
    await life.write(1);
    await life.check(5);
    expect(sent).toEqual([]);
    expect(life.queue.length).toBe(1);
  });

  it('a photo and a file get the restart sentence too when the server goes away during the handover', async () => {
    const life = await startLifeline();
    life.duringHandover(() => life.healthy(false));
    life.healthy(true);
    await life.write(1, 42, { photo: [{ file_id: 'photo' }] });
    life.healthy(true);
    await life.write(2, 43, { document: { file_id: 'file', file_name: 'sample.pdf' } });
    expect(sent).toEqual([first, first]);
  });

  it('cancels the follow-up when the server returns after three minutes', async () => {
    const life = await startLifeline();
    await life.write(1);
    vi.setSystemTime(START + 3 * MINUTE);
    life.up();
    expect(sent).toEqual([first]);
    await (await startLifeline()).check(6);
    expect(sent).toEqual([first]);
  });

  it('sends the first notification and suppresses a duplicate within the same outage', async () => {
    const lifeline = await startLifeline();
    lifeline.down(0);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain('Server went down: Health check failed');

    // Past the cooldown but still the same outage: only the per-outage rule can hold it back.
    lifeline.down(31);
    expect(sent).toHaveLength(1);
  });

  it('suppresses notification after flap within cooldown window', async () => {
    const lifeline = await startLifeline();
    lifeline.down(0);
    lifeline.up();
    lifeline.down(15);
    expect(sent).toHaveLength(1);
  });

  it('allows notification after cooldown window expires', async () => {
    const lifeline = await startLifeline();
    lifeline.down(0);
    lifeline.up();
    lifeline.down(31);
    expect(sent).toHaveLength(2);
  });

  it('handles rapid flap cycles (Power Nap pattern)', async () => {
    const lifeline = await startLifeline();
    // Overnight: the server goes down and up every 15 minutes for 3 hours.
    for (let cycle = 0; cycle < 12; cycle++) {
      lifeline.down(cycle * 15);
      lifeline.up();
    }
    // t=0 (send), t=15 (suppress), t=30 (send), ... = 6, not 12.
    expect(sent).toHaveLength(6);
  });

  it('persists and restores cooldown state across restarts', async () => {
    (await startLifeline()).down(0);

    const restarted = await startLifeline();
    restarted.up();
    restarted.down(10);
    expect(sent).toHaveLength(1);
    restarted.up();
    restarted.down(31);
    expect(sent).toHaveLength(2);
  });

  it('reaches the topic the server saved meanwhile when the Lifeline topic is gone, and only once', async () => {
    const { _resetFrameworkBinaryCache } = await import('../../src/core/Config.js');
    _resetFrameworkBinaryCache();
    const { TelegramLifeline } = await import('../../src/lifeline/TelegramLifeline.js');
    const lifeline = new TelegramLifeline(dir) as unknown as { sendToTopic(topicId: number, text: string): Promise<void>; lifelineTopicId: number };
    lifeline.lifelineTopicId = 2;
    const file = path.join(dir, '.instar', 'config.json');
    const saved = JSON.parse(fs.readFileSync(file, 'utf-8'));
    saved.messaging[0].config.lifelineTopicId = 77;
    fs.writeFileSync(file, JSON.stringify(saved));
    const arrived: number[] = [], asked: number[] = [];
    let lost = true;
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    Object.assign(lifeline, {
      apiCall: async (_method: string, params: { message_thread_id: number }) => {
        asked.push(params.message_thread_id);
        // With the durable send store the refusal arrives as a held message that carries only its class.
        if (params.message_thread_id === 2) throw Object.assign(new TelegramOriginHoldError('telegram-400', 'op-1', 'known-failed'), { topicRefusal: 'thread-gone' as const });
        if (params.message_thread_id !== 77) throw new Error('Telegram API error (400): Bad Request: message thread not found');
        arrived.push(params.message_thread_id);
        if (lost) throw new Error('This operation was aborted');
      },
    });
    await lifeline.sendToTopic(2, 'The answer to this one is lost');
    expect(asked).toEqual([2, 77]); // it may have arrived: no second send
    expect(errors).toHaveBeenCalledTimes(1);
    lost = false; arrived.length = 0; errors.mockClear();
    // Other people read the issues group: a number of theirs, saved or as the alerts topic, is not used.
    const hub = path.join(dir, '.instar', 'state', 'agent-attention-topic.json');
    const save = (topicId: number) => { saved.messaging[0].config.lifelineTopicId = topicId; fs.writeFileSync(file, JSON.stringify(saved)); };
    save(ISSUES_TOPIC_OFFSET + 7);
    fs.mkdirSync(path.dirname(hub), { recursive: true });
    fs.writeFileSync(hub, String(ISSUES_TOPIC_OFFSET + 9));
    await lifeline.sendToTopic(2, 'Not for them');
    expect(asked.filter((id) => id > ISSUES_TOPIC_OFFSET)).toEqual([]);
    save(77);
    await lifeline.sendToTopic(2, 'Server went down');
    await lifeline.sendToTopic(5, 'to a conversation that is gone');
    expect(arrived).toEqual([77]);
    expect(lifeline.lifelineTopicId).toBe(77);
    expect(errors).toHaveBeenCalledTimes(1); // only the other conversation
  });
});
