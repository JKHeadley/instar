/**
 * When the Codex delivery reader is switched off, messages of the last minutes are typed after the start;
 * older ones are closed and their senders told, never left lying as "delivered" and never typed days later.
 * Seen on the Studio: 69 messages queued on 30 Nov to 5 Dec 2026 were still lying there on 25 Dec.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InboundDeliveryStore, loadOrCreateDeliveryHmacKey } from '../../src/core/InboundDeliveryStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import type { StageBActivationStatus } from '../../src/core/StageBActivationGate.js';
import { StateManager } from '../../src/core/StateManager.js';
import { closeQueuedAtSwitchOff, replayEarlierSessionCloseouts, typeQueuedAtSwitchOff } from '../../src/messaging/earlierSessionCloseout.js';
import type { MessageEnvelope } from '../../src/messaging/types.js';

const ID = '0f6c2a9e-1b2c-4d3e-8f90-123456789abc';
let dir: string;
let stateDir: string;
beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'reader-off-')));
  stateDir = path.join(dir, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
});
afterEach(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/codex-reader-switch-off.test.ts' }));

/** Queue texts the way the running reader does, then close the book as a stopped server would. */
function queue(rows: Array<{ conversationId: string; text: string }>, minutesAgo = 20): string[] {
  let at = Date.now() - minutesAgo * 60_000;
  const store = InboundDeliveryStore.open(stateDir, { now: () => at++ });
  const hmacKey = loadOrCreateDeliveryHmacKey(stateDir);
  const ids = rows.map((r) => store.prepare({ conversationId: r.conversationId, incarnation: 'codex-x', framework: 'codex-cli', envelope: r.text, hmacKey }).deliveryId);
  store.close();
  return ids;
}
function start(reason: StageBActivationStatus['reason']): SessionManager {
  return new SessionManager({
    tmuxPath: '/usr/bin/true', claudePath: '/usr/bin/true', projectDir: dir, projectName: 'reader-off',
    maxSessions: 1, protectedSessions: [], completionPatterns: [],
  }, new StateManager(stateDir), {
    stageBActivation: { configured: null, pendingActivation: false, active: false, reason, artifactDigest: null },
  });
}
function stateOf(conversationId: string, deliveryId: string): string | undefined {
  const store = InboundDeliveryStore.open(stateDir);
  try { return store.get(conversationId, deliveryId)?.transportState; } finally { store.close(); }
}
function messageStore() {
  const at = new Date().toISOString();
  let saved = {
    message: { id: ID },
    delivery: { phase: 'delivered', transitions: [{ from: 'received', to: 'delivered', at, reason: 'queued for session codex-x: accepted by its delivery queue, not typed yet' }] },
  } as unknown as MessageEnvelope;
  return { get: async (id: string) => (id === ID ? saved : null), updateEnvelope: async (e: MessageEnvelope) => { saved = e; }, read: () => saved };
}
const agentText = (id: string) => `[AGENT MESSAGE] from: echo/x\nMessage ID: ${id}\nbody`;

describe('messages queued when the Codex reader is switched off', () => {
  it('marks the agent message failed for its sender and owes the person one line per conversation', async () => {
    const [agent, person] = queue([
      { conversationId: 'topic-1', text: agentText(ID) },
      { conversationId: 'topic-2', text: '[telegram:2 "x" from A] please look at this' },
    ]);
    const manager = start('evidence-withdrawn');
    const messages = messageStore();
    const rowState = (c: string, d: string) => manager.inboundDeliveryTransportState(c, d);
    const out = await replayEarlierSessionCloseouts(stateDir, messages, rowState);
    expect(out).toEqual({ recorded: 1, notices: [{ sessionKey: 'topic-2', deliveryId: person }], unattributed: [] });
    expect(messages.read().delivery.phase).toBe('failed');
    expect(messages.read().delivery.failureReason).toMatch(/^closed, never typed: .*codex-x/);
    expect([stateOf('topic-1', agent), stateOf('topic-2', person)]).toEqual(['dispatch-failed', 'dispatch-failed']);
  });

  it('says nothing to a person about an agent message it cannot attribute', async () => {
    queue([{ conversationId: 'topic-1', text: agentText('11111111-2222-4333-8444-555555555555') }]);
    const manager = start('explicitly-disabled');
    const out = await replayEarlierSessionCloseouts(stateDir, messageStore(), (c, d) => manager.inboundDeliveryTransportState(c, d));
    expect(out).toEqual({ recorded: 0, notices: [], unattributed: [] });
  });

  it('tells the person about a start message, which can carry their latest words', async () => {
    const [id] = queue([{ conversationId: 'topic-3', text: "[IMPORTANT: Read /x — it contains the user's latest message.]" }]);
    const manager = start('explicitly-disabled');
    const out = await replayEarlierSessionCloseouts(stateDir, messageStore(), (c, d) => manager.inboundDeliveryTransportState(c, d));
    expect(out.notices).toEqual([{ sessionKey: 'topic-3', deliveryId: id }]);
  });

  it('closes each message once and still owes the notice when the server stopped before sending it', async () => {
    const [id] = queue([{ conversationId: 'topic-2', text: 'hello' }]);
    start('explicitly-disabled');
    const second = start('explicitly-disabled');
    const out = await replayEarlierSessionCloseouts(stateDir, messageStore(), (c, d) => second.inboundDeliveryTransportState(c, d));
    expect(out.notices).toEqual([{ sessionKey: 'topic-2', deliveryId: id }]);
    const lines = fs.readFileSync(path.join(stateDir, 'logs', 'stale-prepared-closeout.jsonl'), 'utf8').trim().split('\n');
    expect(lines).toHaveLength(2);
  });

  it.each(['not-pending-restart', 'startup-schema-failed', 'artifact-missing', 'artifact-shape-invalid', 'artifact-signature-invalid', 'artifact-binding-mismatch'] as const)(
    'closes nothing when the reader is off only for this start (%s)', (reason) => {
    const [id] = queue([{ conversationId: 'topic-2', text: 'hello' }]);
    start(reason);
    expect(stateOf('topic-2', id)).toBe('prepared');
  });

  /** Start with the reader off and type what waits, as the server does after the boot replay. */
  function typeAfterStart(alive = true) {
    const manager = start('explicitly-disabled');
    vi.spyOn(manager, 'tmuxSessionExists').mockReturnValue(alive);
    const inject = vi.spyOn(manager, 'injectMessage').mockReturnValue(true);
    const closed: unknown[] = [];
    manager.on('codexEarlierSessionRowClosed', (row) => closed.push(row));
    return { manager, typed: manager.typeWaitingAtSwitchOff(), texts: inject.mock.calls.map(([, text]) => text), closed };
  }
  const replay = (manager: SessionManager, messages = messageStore()) =>
    replayEarlierSessionCloseouts(stateDir, messages, (c, d) => manager.inboundDeliveryTransportState(c, d));

  it('types the messages of the last minutes once, oldest first, and reports none of them as lost', async () => {
    queue([{ conversationId: 'topic-1', text: agentText(ID) }, { conversationId: 'topic-2', text: 'second' }, { conversationId: 'topic-1', text: 'third' }], 3);
    const first = typeAfterStart();
    expect(first.typed).toBe(3);
    expect(first.texts).toEqual([agentText(ID), 'second', 'third']);
    expect(first.closed).toEqual([]);
    const second = typeAfterStart();
    expect(second.texts).toEqual([]);
    const messages = messageStore();
    expect(await replay(second.manager, messages)).toEqual({ recorded: 0, notices: [], unattributed: [] });
    expect(messages.read().delivery.phase).toBe('delivered');
  });

  it('a server that stops before typing them types them after the next start', () => {
    queue([{ conversationId: 'topic-1', text: 'hello' }], 3);
    start('explicitly-disabled');
    expect(typeAfterStart().texts).toEqual(['hello']);
  });

  it('closes one whose session is gone and hands it on, so its sender is told', () => {
    const [id] = queue([{ conversationId: 'topic-1', text: agentText(ID) }], 3);
    const { typed, texts, closed } = typeAfterStart(false);
    expect([typed, texts]).toEqual([0, []]);
    expect(closed).toEqual([{ conversationId: 'topic-1', deliveryId: id, incarnation: 'codex-x', messageId: ID, agentOnly: true }]);
    expect(stateOf('topic-1', id)).toBe('dispatch-failed');
  });

  it('a server that stops in the middle of typing one never types it twice and reports it', async () => {
    const [id] = queue([{ conversationId: 'topic-1', text: 'hello' }], 3);
    const store = InboundDeliveryStore.open(stateDir);
    const hmacKey = loadOrCreateDeliveryHmacKey(stateDir);
    try {
      const { waiting } = closeQueuedAtSwitchOff(stateDir, store, hmacKey);
      expect(() => typeQueuedAtSwitchOff(stateDir, store, hmacKey, waiting, () => { throw new Error('stopped'); }, () => undefined)).toThrow('stopped');
    } finally { store.close(); }
    const next = typeAfterStart();
    expect(next.texts).toEqual([]);
    expect((await replay(next.manager)).unattributed).toMatchObject([{ deliveryId: id }]);
  });
});
