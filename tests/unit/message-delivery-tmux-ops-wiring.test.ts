/**
 * Wiring: the server's MessageDelivery reaches SessionManager's framework-aware
 * inject for a codex-cli session.
 *
 * The behaviour half builds MessageDelivery exactly as server.ts does
 * (`new MessageDelivery(new MessageFormatter(), createMessageDeliveryTmuxOps({ sessionManager, tmuxBin }))`)
 * and delivers a real envelope: a codex-cli session's text arrives at
 * `sessionManager.sendInput` (the public funnel into rawInject) and no
 * keystroke is typed by the delivery layer itself; a claude-code session's text
 * is typed directly and never reaches `sendInput`.
 *
 * The anchor half pins that server.ts still builds its tmux operations from
 * this factory, because the server's boot path cannot be started in a unit test.
 */
import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { MessageDelivery } from '../../src/messaging/MessageDelivery.js';
import { PendingInjectStore } from '../../src/core/PendingInjectStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import { MessageFormatter } from '../../src/messaging/MessageFormatter.js';
import { createMessageDeliveryTmuxOps, type MessageDeliverySessionManager } from '../../src/messaging/messageDeliveryTmuxOps.js';
import type { MessageEnvelope } from '../../src/messaging/types.js';

function envelope(session: string): MessageEnvelope {
  const now = new Date().toISOString();
  return {
    schemaVersion: 1,
    message: {
      id: `msg-${crypto.randomUUID()}`,
      from: { agent: 'sender', session: 'session-1', machine: 'test-machine' },
      to: { agent: 'test-agent', session, machine: 'local' },
      type: 'info', priority: 'medium', subject: 'Review request',
      body: 'Please pick up the review of the delivery change.',
      createdAt: now, ttlMinutes: 30,
    },
    transport: { relayChain: [], originServer: 'http://localhost:3000', nonce: `${crypto.randomUUID()}:${now}`, timestamp: now },
    delivery: { phase: 'queued', transitions: [], attempts: 0 },
  } as MessageEnvelope;
}

function fakeSessionManager(framework: string | undefined): MessageDeliverySessionManager & { sendInput: ReturnType<typeof vi.fn> } {
  return {
    listRunningSessions: () => [],
    isSessionAlive: () => true,
    isConfinedWriteRefused: () => false,
    frameworkForSession: () => framework,
    sendInput: vi.fn().mockReturnValue(true),
  };
}

describe('server MessageDelivery → SessionManager inject wiring', () => {
  it('a codex-cli delivery is typed by SessionManager.sendInput, not by the delivery layer', async () => {
    const sm = fakeSessionManager('codex-cli');
    const exec = vi.fn((_f: string, args: string[]) => (args[0] === 'list-panes' ? 'bash\n' : args[0] === 'capture-pane' ? 'x\n' : ''));
    const delivery = new MessageDelivery(new MessageFormatter(), createMessageDeliveryTmuxOps({ sessionManager: sm, tmuxBin: '/usr/bin/tmux', exec }));

    const env = envelope('codex-target');
    const result = await delivery.deliverToSession('codex-target', env);

    expect(result.success).toBe(true);
    expect(sm.sendInput).toHaveBeenCalledTimes(1);
    expect(sm.sendInput).toHaveBeenCalledWith('codex-target', new MessageFormatter().formatInline(env.message));
    expect(exec.mock.calls.filter(([, args]) => args[0] === 'send-keys')).toEqual([]);
  });

  it('a delivery asks tmux which program runs, and never reads the screen', async () => {
    const exec = vi.fn((_f: string, args: string[]) => (args[0] === 'list-panes' ? 'bash\n' : ''));
    const delivery = new MessageDelivery(new MessageFormatter(), createMessageDeliveryTmuxOps({ sessionManager: fakeSessionManager('claude-code'), tmuxBin: '/usr/bin/tmux', exec }));

    expect((await delivery.deliverToSession('claude-target', envelope('claude-target'))).success).toBe(true);
    expect([...new Set(exec.mock.calls.map(([, args]) => args[0]))]).toEqual(['list-panes', 'send-keys']);
  });

  it('a running agent program is asked for once: its name already shows that the session is alive', async () => {
    const isSessionAlive = vi.fn(() => true);
    const exec = vi.fn((_f: string, args: string[]) => (args[0] === 'list-panes' ? 'claude\n' : ''));
    const delivery = new MessageDelivery(new MessageFormatter(), createMessageDeliveryTmuxOps({
      sessionManager: { ...fakeSessionManager('claude-code'), isSessionAlive }, tmuxBin: '/usr/bin/tmux', exec,
    }));

    expect((await delivery.deliverToSession('claude-target', envelope('claude-target'))).success).toBe(true);
    expect(exec.mock.calls.filter(([, args]) => args[0] === 'list-panes')).toHaveLength(1);
    expect(isSessionAlive).not.toHaveBeenCalled();
  });

  it.each(['bash', 'unknown'])('a pane that shows "%s" is still judged by the full check, and an ended session gets nothing typed', async (shown) => {
    const isSessionAlive = vi.fn(() => false);
    const exec = vi.fn((_f: string, args: string[]) => (args[0] === 'list-panes' ? `${shown}\n` : ''));
    const delivery = new MessageDelivery(new MessageFormatter(), createMessageDeliveryTmuxOps({
      sessionManager: { ...fakeSessionManager('claude-code'), isSessionAlive }, tmuxBin: '/usr/bin/tmux', exec,
    }));

    expect(await delivery.deliverToSession('ended', envelope('ended'))).toMatchObject({ success: false, failureReason: 'Session not alive', shouldRetry: true });
    expect(isSessionAlive).toHaveBeenCalledTimes(1);
    expect(exec.mock.calls.filter(([, args]) => args[0] === 'send-keys')).toEqual([]);
  });

  it('a dead pane never shows the name of the program that ended in it', async () => {
    const exec = vi.fn((_f: string, _args: string[]) => 'unknown\n');
    await createMessageDeliveryTmuxOps({ sessionManager: fakeSessionManager('claude-code'), tmuxBin: '/usr/bin/tmux', exec }).getForegroundProcess('ended');
    expect(exec.mock.calls[0][1]).toContain('#{?pane_dead,unknown,#{pane_current_command}}');
  });

  describe('the question before typing does not hold up the server', () => {
    const typed = (exec: ReturnType<typeof vi.fn>) => exec.mock.calls.filter(([, args]) => args[0] === 'send-keys' && args.includes('-l')).map(([, args]) => String(args.at(-1)));
    const build = (over: Partial<MessageDeliverySessionManager> = {}) => {
      const answers: Array<(program: string) => void> = [];
      const exec = vi.fn((_f: string, args: string[]) => (args[0] === 'list-panes' ? 'claude\n' : ''));
      const ask = vi.fn(() => new Promise<string>((resolve) => { answers.push((program) => resolve(`${program}\n`)); }));
      const delivery = new MessageDelivery(new MessageFormatter(), createMessageDeliveryTmuxOps({
        sessionManager: { ...fakeSessionManager('claude-code'), ...over }, tmuxBin: '/usr/bin/tmux', exec, ask,
      }));
      return { answers, exec, ask, delivery };
    };
    const letter = (session: string, body: string) => { const env = envelope(session); env.message.body = body; return env; };

    it('nothing blocking is started while the answer is on its way, and a second letter keeps its place behind the first', async () => {
      const { answers, exec, ask, delivery } = build();
      const first = delivery.deliverToSession('one', letter('one', 'the first letter'));
      const second = delivery.deliverToSession('one', letter('one', 'the second letter'));
      const elsewhere = delivery.deliverToSession('two', letter('two', 'another session'));
      await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(2));
      expect(exec).not.toHaveBeenCalled();

      answers[1]('claude');
      expect((await elsewhere).success).toBe(true);
      answers[0]('claude');
      expect((await first).success).toBe(true);
      await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(3));
      answers[2]('claude');
      expect((await second).success).toBe(true);
      expect(typed(exec).map((text) => ['another session', 'the first letter', 'the second letter'].find((body) => text.includes(body))))
        .toEqual(['another session', 'the first letter', 'the second letter']);
      expect(exec.mock.calls.some(([, args]) => args[0] === 'list-panes')).toBe(false);
    });

    it('a menu that opens between the question and the typing still stops every key', async () => {
      let menuOpen = false;
      const { answers, exec, ask, delivery } = build({ holdForOpenMenu: () => (menuOpen ? 'refused' : 'free') });
      const result = delivery.deliverToSession('one', envelope('one'));
      await vi.waitFor(() => expect(ask).toHaveBeenCalled());
      menuOpen = true;
      answers[0]('claude');
      expect((await result).success).toBe(false);
      expect(exec).not.toHaveBeenCalled();
    });

    it('a session replaced between the question and the typing gets nothing typed', async () => {
      let id = 'before';
      const { answers, exec, ask, delivery } = build({ listRunningSessions: () => [{ tmuxSession: 'one', id }] });
      const env = envelope('one'); env.delivery.resolvedSessionId = 'before';
      const result = delivery.deliverToSession('one', env);
      await vi.waitFor(() => expect(ask).toHaveBeenCalled());
      id = 'after';
      answers[0]('claude');
      expect(await result).toMatchObject({ success: false, failureReason: 'resolved-session-ended' });
      expect(exec).not.toHaveBeenCalled();
    });

    it('an answer that took too long is not trusted: the pane is asked directly', async () => {
      const clock = vi.spyOn(performance, 'now').mockReturnValueOnce(0).mockReturnValueOnce(1_001);
      const exec = vi.fn((_f: string, _args: string[]) => 'zsh\n');
      const ops = createMessageDeliveryTmuxOps({ sessionManager: fakeSessionManager('claude-code'), tmuxBin: '/usr/bin/tmux', exec, ask: async () => 'claude\n' });
      try { expect(await ops.getForegroundProcess('one')).toBe('zsh'); } finally { clock.mockRestore(); }
      expect(exec).toHaveBeenCalledTimes(1);
    });

    it('an unanswered question reads as unknown, and an ended session gets nothing typed', async () => {
      const exec = vi.fn(() => '');
      const delivery = new MessageDelivery(new MessageFormatter(), createMessageDeliveryTmuxOps({
        sessionManager: { ...fakeSessionManager('claude-code'), isSessionAlive: () => false }, tmuxBin: '/usr/bin/tmux', exec,
        ask: async () => { throw new Error('timed out'); },
      }));
      expect(await delivery.deliverToSession('one', envelope('one'))).toMatchObject({ success: false, failureReason: 'Session not alive', shouldRetry: true });
      expect(exec).not.toHaveBeenCalled();
    });
  });

  it('a failed codex inject surfaces as an unconfirmed delivery (boolean contract kept)', async () => {
    const sm = fakeSessionManager('codex-cli');
    sm.sendInput.mockReturnValue(false);
    const exec = vi.fn((_f: string, args: string[]) => (args[0] === 'list-panes' ? 'bash\n' : ''));
    const delivery = new MessageDelivery(new MessageFormatter(), createMessageDeliveryTmuxOps({ sessionManager: sm, tmuxBin: '/usr/bin/tmux', exec }));

    const result = await delivery.deliverToSession('codex-target', envelope('codex-target'));
    expect(result.success).toBe(false);
    expect(result.outcomeUnknown).toBe(true);
  });

  it('a claude-code delivery is typed directly with one Enter and never reaches sendInput', async () => {
    const sm = fakeSessionManager('claude-code');
    const exec = vi.fn((_f: string, args: string[]) => (args[0] === 'list-panes' ? 'bash\n' : ''));
    const delivery = new MessageDelivery(new MessageFormatter(), createMessageDeliveryTmuxOps({ sessionManager: sm, tmuxBin: '/usr/bin/tmux', exec }));

    const result = await delivery.deliverToSession('claude-target', envelope('claude-target'));
    expect(result.success).toBe(true);
    expect(sm.sendInput).not.toHaveBeenCalled();
    const sends = exec.mock.calls.filter(([, args]) => args[0] === 'send-keys').map(([, args]) => args);
    expect(sends.filter((a) => a[a.length - 1] === 'Enter')).toHaveLength(1);
    expect(sends[sends.length - 1]).toEqual(['send-keys', '-t', '=claude-target:', 'Enter']);
  });

  it('whether a session still waits for its first message is asked of SessionManager, which reads the pending record', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'first-message-pending-'));
    try {
      const store = new PendingInjectStore(dir);
      const sm = {
        ...fakeSessionManager('claude-code'),
        isFirstMessagePending: (name: string) => SessionManager.prototype.isFirstMessagePending.call({ pendingInjects: store } as unknown as SessionManager, name),
      };
      const delivery = new MessageDelivery(new MessageFormatter(), createMessageDeliveryTmuxOps({ sessionManager: sm, tmuxBin: '/usr/bin/tmux', exec: vi.fn(() => '') }));

      expect(delivery.isFirstMessagePending('starting')).toBe(false);
      store.record({ tmuxSession: 'starting', initialMessage: 'hello' });
      expect(delivery.isFirstMessagePending('starting')).toBe(true);
      expect(delivery.isFirstMessagePending('another')).toBe(false);
      store.clear('starting');
      expect(delivery.isFirstMessagePending('starting')).toBe(false);
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/message-delivery-tmux-ops-wiring.test.ts' });
    }
  });

  it('server.ts builds its MessageDelivery tmux operations from the factory', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../../src/commands/server.ts'), 'utf-8');
    expect(src).toMatch(/const tmuxOps: TmuxOperations = \{\s*\.\.\.createMessageDeliveryTmuxOps\(\{ sessionManager, tmuxBin \}\),\s*onDelivered:/);
    expect(src).toContain('new MessageDelivery(messageFormatter, tmuxOps)');
    // No second, inline copy of the send body that could drift from the factory.
    expect(src).not.toMatch(/sendKeys\(tmuxSession: string, text: string\): boolean \{/);
  });
});
