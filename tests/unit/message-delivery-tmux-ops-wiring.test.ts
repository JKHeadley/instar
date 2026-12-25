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
