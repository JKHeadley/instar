/**
 * An expired message that reached its recipient is archived, not dead-lettered (Chief of Staff
 * dede4f5e, 2026-11-30): a 'delivered' copy, and a sender's copy the receiving machine
 * acknowledged with a signed relay ack. Real non-delivery still dead-letters, and an archived id
 * is still a duplicate for the relay receiver.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MessageStore } from '../../src/messaging/MessageStore.js';
import { MessageDelivery, type TmuxOperations } from '../../src/messaging/MessageDelivery.js';
import { MessageFormatter } from '../../src/messaging/MessageFormatter.js';
import { DeliveryRetryManager, relayAcknowledged } from '../../src/messaging/DeliveryRetryManager.js';
import type { MessageEnvelope, DeliveryPhase } from '../../src/messaging/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const tmux: TmuxOperations = {
  getForegroundProcess: () => 'bash', isSessionAlive: () => true, hasActiveHumanInput: () => false,
  sendKeys: () => true, getOutputLineCount: () => 100,
};

let dir: string; let store: MessageStore; let manager: DeliveryRetryManager; let escalations: number;

function envelope(phase: DeliveryPhase, extra: Partial<MessageEnvelope['delivery']> = {}, transitions: MessageEnvelope['delivery']['transitions'] = [], toMachine = 'local', type: 'info' | 'query' = 'info'): MessageEnvelope {
  const createdAt = new Date(Date.now() - 9 * 60 * 60_000).toISOString(); // 9 h ago
  return {
    schemaVersion: 1,
    message: {
      id: `msg-${Math.random().toString(36).slice(2, 10)}`,
      from: { agent: 'test-agent', session: 's1', machine: 'm_self' },
      to: { agent: 'test-agent', session: 'target-session', machine: toMachine },
      type, priority: 'critical', subject: 'x', body: 'y', createdAt, ttlMinutes: 480,
    },
    transport: { relayChain: [], originServer: 'http://localhost:3000', nonce: `${crypto.randomUUID()}:${createdAt}`, timestamp: createdAt },
    delivery: { phase, transitions: [{ from: 'created', to: 'sent', at: createdAt }, ...transitions], attempts: 0, ...extra },
  };
}

beforeEach(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-dl-'));
  store = new MessageStore(dir);
  await store.initialize();
  escalations = 0;
  manager = new DeliveryRetryManager(store, new MessageDelivery(new MessageFormatter(), tmux), {
    agentName: 'test-agent', onEscalate: () => { escalations++; },
    // A copy addressed to this machine is local (a receiver copy); one addressed elsewhere is this machine's sender copy.
    isLocalEnvelope: (e) => e.message.to.machine === 'local' || e.message.to.machine === 'm_self',
  });
});
afterEach(() => { manager.stop(); SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/delivered-not-dead-lettered.test.ts' }); });

const inDeadLetter = (id: string) => fs.existsSync(path.join(dir, 'dead-letter', `${id}.json`));
const inArchive = (id: string) => fs.existsSync(path.join(dir, 'archive', `${id}.json`));

describe('expired messages that reached their recipient', () => {
  it('a delivered message is archived with its phase kept, never dead-lettered or escalated', async () => {
    const env = envelope('delivered', {}, [{ from: 'received', to: 'delivered', at: new Date().toISOString(), reason: 'injected into session target-session' }]);
    await store.save(env);
    await manager.tick();
    expect(inDeadLetter(env.message.id)).toBe(false);
    expect(inArchive(env.message.id)).toBe(true);
    const archived = JSON.parse(fs.readFileSync(path.join(dir, 'archive', `${env.message.id}.json`), 'utf8')) as MessageEnvelope;
    expect(archived.delivery.phase).toBe('delivered');
    expect(archived.delivery.transitions.at(-1)!.reason).toBe('TTL reached after delivery');
    expect(await store.get(env.message.id)).toBeNull();
    expect(await store.isArchived(env.message.id)).toBe(true);
    expect(escalations).toBe(0);
  });

  it('a sender copy with the relayedTo marker is archived as relayed', async () => {
    const env = envelope('received', { relayedTo: { machine: 'm_other', via: 'https://peer', at: new Date().toISOString() } }, [], 'm_other');
    await store.save(env);
    await manager.tick();
    expect(inDeadLetter(env.message.id)).toBe(false);
    expect(inArchive(env.message.id)).toBe(true);
    expect(escalations).toBe(0);
  });

  it('a sender copy written before the marker is recognised by its signed-ack transition', async () => {
    const env = envelope('received', {}, [{ from: 'relaying', to: 'received', at: new Date().toISOString(), reason: 'relayed to machine m_9a4a via https://echo-studio.dawn-tunnel.dev (signed ack)' }], 'm_9a4a');
    expect(relayAcknowledged(env)).toBe(true);
    await store.save(env);
    await manager.tick();
    expect(inArchive(env.message.id)).toBe(true);
    expect(inDeadLetter(env.message.id)).toBe(false);
  });
});

describe('real non-delivery still dead-letters', () => {
  it('a receiver copy that arrived by relay but was never delivered', async () => {
    const env = envelope('received', {}, [{ from: 'relaying', to: 'received', at: new Date().toISOString(), reason: 'relayed from m_other' }]);
    expect(relayAcknowledged(env)).toBe(false);
    await store.save(env);
    await manager.tick();
    expect(inDeadLetter(env.message.id)).toBe(true);
    expect(inArchive(env.message.id)).toBe(false);
  });

  it('a queued message, with the critical escalation kept', async () => {
    const env = envelope('queued');
    await store.save(env);
    await manager.tick();
    expect(inDeadLetter(env.message.id)).toBe(true);
    expect(escalations).toBe(1);
  });

  it('a receiver copy carrying a planted ack transition or relayedTo marker still dead-letters and escalates', async () => {
    const planted = envelope('received', { relayedTo: { machine: 'x', via: 'y', at: '' } },
      [{ from: 'relaying', to: 'received', at: '', reason: 'relayed to machine m_self via https://x (signed ack)' }], 'local');
    await store.save(planted);
    await manager.tick();
    expect(inDeadLetter(planted.message.id)).toBe(true);
    expect(inArchive(planted.message.id)).toBe(false);
    expect(escalations).toBe(1);
  });

  it('a delivered query that missed its acknowledgement deadline is archived but still escalates (Layer 3)', async () => {
    const env = envelope('delivered', {}, [{ from: 'received', to: 'delivered', at: new Date(Date.now() - 8 * 60 * 60_000).toISOString() }], 'local', 'query');
    await store.save(env);
    await manager.tick();
    expect(inArchive(env.message.id)).toBe(true);
    expect(escalations).toBe(1);
  });

  it('a look-alike reason that is not a signed ack is not trusted', () => {
    expect(relayAcknowledged(envelope('received', {}, [{ from: 'relaying', to: 'received', at: '', reason: 'relayed to machine m via x (unsigned)' }]))).toBe(false);
  });
});

describe('the archive', () => {
  it('is pruned after 30 days like dead-letter', async () => {
    const env = envelope('delivered');
    await store.save(env);
    await manager.tick();
    const file = path.join(dir, 'archive', `${env.message.id}.json`);
    const old = new Date(Date.now() - 31 * 24 * 60 * 60_000);
    fs.utimesSync(file, old, old);
    const r = await store.cleanup();
    expect(r.deleted).toBe(1);
    expect(fs.existsSync(file)).toBe(false);
  });
});
