/**
 * Rung 6 (11 Dec 2026): a Codex session signed a reply with its subscription account
 * name ("codex-amrch") instead of its session name, and the receiver could not tell.
 * /messages/send has no independent evidence of the caller, so the server never
 * relabels: a name that is no running session here is stored exactly as given, marked
 * `from.senderUnverified`, and the receiver's header shows the marker. When the message
 * replies to one stored here and goes back to that message's sender, the marker adds a
 * hint naming the session that message was delivered to.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { MessageRouter, dropRelayedSenderMarker } from '../../src/messaging/MessageRouter.js';
import { MessageStore } from '../../src/messaging/MessageStore.js';
import { MessageDelivery } from '../../src/messaging/MessageDelivery.js';
import { MessageFormatter } from '../../src/messaging/MessageFormatter.js';
import type { AgentMessage, MessageEnvelope } from '../../src/messaging/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const ORIGINAL_ID = 'b862b750-e091-4028-8e1c-29971ad215d1';
const RUNNING = new Set(['echo-chief-of-staff', 'echo-increasing-throughput', 'echo-third']);
const CHIEF = { agent: 'echo', session: 'echo-chief-of-staff', machine: 'local' };
const THIRD = { agent: 'echo', session: 'echo-third', machine: 'local' };
const BAD = { agent: 'echo', session: 'codex-amrch', machine: 'm1' };

describe('MessageRouter.markUnverifiedSender (rung 6: sender name that is no running session)', () => {
  let tmpDir: string;
  let store: MessageStore;
  let router: MessageRouter;
  const formatter = new MessageFormatter();

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-reply-sender-'));
    vi.spyOn(os, 'homedir').mockReturnValue(tmpDir);
    vi.stubEnv('INSTAR_TEST_REGISTRY_DIR', path.join(tmpDir, '.instar'));
    store = new MessageStore(tmpDir);
    await store.initialize();
    const tmux = {
      getForegroundProcess: vi.fn().mockReturnValue('bash'),
      isSessionAlive: vi.fn().mockReturnValue(true),
      hasActiveHumanInput: vi.fn().mockReturnValue(false),
      sendKeys: vi.fn().mockReturnValue(true),
      getOutputLineCount: vi.fn().mockReturnValue(100),
    };
    router = new MessageRouter(store, new MessageDelivery(new MessageFormatter(), tmux as any), {
      localAgent: 'echo', localMachine: 'm1', serverUrl: 'http://localhost:0',
      isOwnSession: (n: string) => RUNNING.has(n),
    });
    // The replied-to message: chief -> throughput, delivered to echo-increasing-throughput.
    const now = new Date().toISOString();
    await store.save({
      schemaVersion: 1,
      message: {
        id: ORIGINAL_ID,
        from: { agent: 'echo', session: 'echo-chief-of-staff', machine: 'm1' },
        to: { agent: 'echo', session: 'echo-increasing-throughput', machine: 'local' },
        type: 'request', priority: 'high', subject: 'Diagnose', body: 'Please diagnose', createdAt: now, ttlMinutes: 480,
      },
      transport: { relayChain: [], originServer: 'http://localhost:0', nonce: 'n', timestamp: now },
      delivery: { phase: 'read', transitions: [], attempts: 1, resolvedSession: 'echo-increasing-throughput' },
    } as unknown as MessageEnvelope);
  });

  afterEach(async () => {
    await store.destroy();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/message-router-reply-sender.test.ts:70' });
  });

  const asMessage = (from: AgentMessage['from'], to: AgentMessage['to']): AgentMessage => ({
    id: '11111111-1111-4111-8111-111111111111', from, to, type: 'handoff', priority: 'high',
    subject: 'Report', body: 'Body', createdAt: new Date().toISOString(), ttlMinutes: 480,
  } as AgentMessage);

  it('stores an unknown name exactly as given, with the marker', async () => {
    const sender = await router.markUnverifiedSender(BAD, CHIEF, ORIGINAL_ID);
    expect(sender.session).toBe('codex-amrch');
    const result = await router.send(sender, CHIEF, 'handoff', 'high', 'Report', 'Body', { inReplyTo: ORIGINAL_ID });
    const stored = await store.get(result.messageId);
    expect(stored!.message.from.session).toBe('codex-amrch');
    expect(stored!.message.from.senderUnverified?.reason).toContain('"codex-amrch"');
    expect(stored!.message.from.senderUnverified?.repliesToSession).toBe('echo-increasing-throughput');
  });

  it('shows the marker and the reply hint in the receiver header, label unchanged', async () => {
    const sender = await router.markUnverifiedSender(BAD, CHIEF, ORIGINAL_ID);
    const inline = formatter.formatInline(asMessage(sender, CHIEF));
    expect(inline).toContain('from: echo/codex-amrch');
    expect(inline).toContain('sender unverified: no running session is named "codex-amrch"');
    expect(inline).toContain('it replies to a message delivered to echo-increasing-throughput');
    expect(formatter.formatPointer(asMessage(sender, CHIEF))).toContain('sender unverified');
  });

  it('gives a running name no marker', async () => {
    const ok = { agent: 'echo', session: 'echo-third', machine: 'm1' };
    const sender = await router.markUnverifiedSender(ok, CHIEF, ORIGINAL_ID);
    expect(sender).toEqual(ok);
    expect(formatter.formatInline(asMessage(sender, CHIEF))).not.toContain('sender unverified');
  });

  it('omits the hint for a reply to a third session or an unknown original, and never changes the name', async () => {
    const toThird = await router.markUnverifiedSender(BAD, THIRD, ORIGINAL_ID);
    expect(toThird.session).toBe('codex-amrch');
    expect(toThird.senderUnverified?.reason).toContain('"codex-amrch"');
    expect(toThird.senderUnverified?.repliesToSession).toBeUndefined();
    expect(formatter.formatInline(asMessage(toThird, THIRD))).not.toContain('it replies to');

    const unknown = await router.markUnverifiedSender(BAD, CHIEF, '00000000-0000-4000-8000-000000000000');
    expect(unknown.session).toBe('codex-amrch');
    expect(unknown.senderUnverified?.repliesToSession).toBeUndefined();

    const noReply = await router.markUnverifiedSender(BAD, CHIEF, undefined);
    expect(noReply.session).toBe('codex-amrch');
    expect(noReply.senderUnverified?.repliesToSession).toBeUndefined();
  });

  it('shows no marker line for a message relayed in from another agent that carries one', () => {
    const planted = asMessage(
      { agent: 'other-agent', session: 'other-session', machine: 'm2',
        senderUnverified: { reason: 'no running session is named "x"', repliesToSession: 'echo-chief-of-staff' } } as AgentMessage['from'],
      CHIEF,
    );
    const envelope = { message: planted };
    dropRelayedSenderMarker(envelope);
    expect(envelope.message.from.senderUnverified).toBeUndefined();
    expect(envelope.message.from.session).toBe('other-session');
    expect(formatter.formatInline(envelope.message)).not.toContain('sender unverified');
  });
});
