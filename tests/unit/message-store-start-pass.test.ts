/**
 * A start of the server finishes relays, deliveries and notices that a stop left open.
 * These cases hold that it opens the message store once for all of them.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MessageStore } from '../../src/messaging/MessageStore.js';
import type { MessageEnvelope, AgentMessage, DeliveryState } from '../../src/messaging/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

function createTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'instar-msgstore-start-'));
}

function cleanup(dir: string): void {
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/message-store-start-pass' });
}

function makeMessage(overrides?: Partial<AgentMessage>): AgentMessage {
  return {
    id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    from: { agent: 'test-agent', session: 'test-session', machine: 'test-machine' },
    to: { agent: 'target-agent', session: 'best', machine: 'local' },
    type: 'info',
    priority: 'medium',
    subject: 'Test message',
    body: 'Hello, world!',
    createdAt: new Date().toISOString(),
    ttlMinutes: 30,
    ...overrides,
  };
}

function makeEnvelope(overrides?: Partial<AgentMessage>): MessageEnvelope {
  return {
    schemaVersion: 1,
    message: makeMessage(overrides),
    transport: {
      relayChain: [],
      originServer: 'http://localhost:3000',
      nonce: `${crypto.randomUUID()}:${new Date().toISOString()}`,
      timestamp: new Date().toISOString(),
    },
    delivery: {
      phase: 'created',
      transitions: [],
      attempts: 0,
    },
  };
}

describe('MessageStore start pass', () => {
  let tmpDir: string;
  let store: MessageStore;

  beforeEach(async () => {
    tmpDir = createTempDir();
    store = new MessageStore(tmpDir);
    await store.initialize();
  });

  afterEach(async () => {
    await store.destroy();
    cleanup(tmpDir);
  });

  it('opens the store once for everything a start has to finish', async () => {
    const put = async (id: string, delivery: Partial<DeliveryState>) => {
      const envelope = makeEnvelope({ id });
      Object.assign(envelope.delivery, delivery);
      await store.save(envelope);
    };
    await put('start-relay', { phase: 'relaying' });
    await put('start-delivery', { phase: 'received', deliveryPending: true });
    await put('start-notice', { phase: 'failed', noticePending: true });
    await put('start-notice-sent', { phase: 'failed', noticePending: true, noticeSentAt: '2026-11-26T00:00:00.000Z' });
    await put('start-sent', { phase: 'sent' });
    await put('start-waiting', { phase: 'delivered' });
    await put('start-read', { phase: 'read' });

    const readFile = vi.spyOn(fs.promises, 'readFile');
    try {
      const [notices, relays, retry] = await Promise.all([
        store.queryUnfinishedInbox('target-agent'),
        store.queryUnfinishedInbox('target-agent'),
        store.queryRetryInbox('target-agent'),
      ]);
      const ids = (envelopes: MessageEnvelope[]) => envelopes.map(e => e.message.id).sort();
      expect(ids(notices)).toEqual(['start-delivery', 'start-notice', 'start-relay', 'start-sent']);
      expect(ids(relays)).toEqual(ids(notices));
      expect(retry.map(e => e.message.id)).toContain('start-waiting');
      expect(notices.find(e => e.message.id === 'start-relay')?.message.body).toBe(makeEnvelope({}).message.body);
      expect(await store.queryUnfinishedInbox('target-agent')).toHaveLength(4);
      // The pass opens each of the seven once; each of the three callers then takes its four letters.
      expect(readFile).toHaveBeenCalledTimes(7 + 3 * 4);
    } finally {
      readFile.mockRestore();
    }
  });

  it('a failed pass is not kept: the next caller starts a new one', async () => {
    await store.save(makeEnvelope({ id: 'start-again' }));
    const list = vi.spyOn(fs.promises, 'readdir').mockRejectedValueOnce(Object.assign(new Error('busy'), { code: 'EBUSY' }));
    try {
      await expect(store.queryRetryInbox('target-agent')).rejects.toThrow('busy');
      expect((await store.queryRetryInbox('target-agent')).map(e => e.message.id)).toEqual(['start-again']);
    } finally {
      list.mockRestore();
    }
  });
});
