/**
 * Unit tests for MessageStore — file-based message persistence.
 *
 * Tests:
 * - Initialization (directory creation, index rebuild)
 * - Save and retrieve envelopes
 * - Delivery state updates with monotonic enforcement
 * - Inbox/outbox queries with filters
 * - Dead-letter queue management
 * - Deduplication (reject duplicate message IDs)
 * - Cleanup (expired messages, stale data)
 * - Crash recovery (rebuild from store files)
 * - Edge cases (corrupt files, missing dirs)
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { MessageStore } from '../../src/messaging/MessageStore.js';
import { VALID_TRANSITIONS } from '../../src/messaging/types.js';
import type {
  MessageEnvelope,
  MessageThread,
  AgentMessage,
  DeliveryState,
} from '../../src/messaging/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

// ── Helpers ──────────────────────────────────────────────────────

function createTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'instar-msgstore-test-'));
}

function cleanup(dir: string): void {
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/message-store.test.ts:36' });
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

function makeThread(overrides?: Partial<MessageThread>): MessageThread {
  const now = new Date().toISOString();
  return {
    id: `thr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    subject: 'Test thread',
    participants: [{
      agent: 'test-agent',
      session: 'test-session',
      joinedAt: now,
      lastMessageAt: now,
    }],
    createdAt: now,
    lastMessageAt: now,
    messageCount: 1,
    status: 'active',
    messageIds: [`msg-${Date.now()}`],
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

// ── Tests ────────────────────────────────────────────────────────

describe('MessageStore', () => {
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

  it('reuses retry metadata and notices delivery writes and external replacements', async () => {
    const direct = makeEnvelope({ id: 'retry-direct', createdAt: '2026-11-26T00:00:00.000Z' });
    const broadcast = makeEnvelope({
      id: 'retry-broadcast',
      to: { ...direct.message.to, agent: '*' },
      createdAt: '2026-11-27T00:00:00.000Z',
    });
    direct.delivery.phase = 'queued';
    await store.save(direct);
    await store.save(broadcast);

    const readFile = vi.spyOn(fs.promises, 'readFile');
    try {
      const first = await store.queryRetryInbox('target-agent');
      expect(first.map(entry => entry.message.id)).toEqual(['retry-broadcast', 'retry-direct']);
      expect(readFile).toHaveBeenCalledTimes(2);
      expect(await store.queryRetryInbox('target-agent')).toEqual(first);
      expect(readFile).toHaveBeenCalledTimes(2);

      await store.updateDelivery(direct.message.id, { ...direct.delivery, phase: 'failed' });
      readFile.mockClear(); // a change reads its letter itself
      expect((await store.queryRetryInbox('target-agent'))[1].delivery.phase).toBe('failed');
      expect(readFile).toHaveBeenCalledTimes(1);

      const file = path.join(tmpDir, 'store', 'retry-direct.json');
      const original = fs.statSync(file);
      const replacement = file + '.replacement';
      direct.delivery.phase = 'queued';
      fs.writeFileSync(replacement, JSON.stringify(direct, null, 2));
      expect(fs.statSync(replacement).size).toBe(original.size);
      fs.utimesSync(replacement, original.atime, original.mtime);
      fs.renameSync(replacement, file);
      expect((await store.queryRetryInbox('target-agent'))[1].delivery.phase).toBe('queued');
      expect(readFile).toHaveBeenCalledTimes(2);

      await store.deadLetter(direct.message.id, 'fixture retirement');
      expect((await store.queryRetryInbox('target-agent')).map(entry => entry.message.id)).toEqual(['retry-broadcast']);
      expect(readFile).toHaveBeenCalledTimes(2);
    } finally {
      readFile.mockRestore();
    }
  });

  it('does not look again at a message that was read, and still sees the others', async () => {
    const seen = makeEnvelope({ id: 'retry-seen' });
    seen.delivery.phase = 'read';
    const waiting = makeEnvelope({ id: 'retry-waiting' });
    waiting.delivery.phase = 'delivered';
    await store.save(seen);
    await store.save(waiting);
    const ids = async () => (await store.queryRetryInbox('target-agent')).map(entry => entry.message.id);
    expect(await ids()).toEqual(['retry-waiting']);

    const stat = vi.spyOn(fs.promises, 'stat');
    try {
      const looked = () => stat.mock.calls.map(([file]) => path.basename(String(file)));
      expect(await ids()).toEqual(['retry-waiting']);
      expect(looked()).toEqual(['retry-waiting.json']);

      // Read in the meantime: found once more, then left alone as well.
      await store.updateDelivery('retry-waiting', { ...waiting.delivery, phase: 'read' });
      expect(await ids()).toEqual([]);
      stat.mockClear();
      expect(await ids()).toEqual([]);
      expect(looked()).toEqual([]);

      await store.save(makeEnvelope({ id: 'retry-new' }));
      expect(await ids()).toEqual(['retry-new']);
    } finally {
      stat.mockRestore();
    }
  });

  it('has no transition that leads out of read, which the retry inbox relies on', () => {
    expect(VALID_TRANSITIONS.filter(([from]) => from === 'read')).toEqual([]);
  });

  it('returns an empty retry inbox before the store directory exists', async () => {
    const absent = new MessageStore(path.join(tmpDir, 'absent-store'));
    expect(await absent.queryRetryInbox('target-agent')).toEqual([]);
  });

  it('skips corrupt envelopes and picks up a repaired file on the next scan', async () => {
    const envelope = makeEnvelope({ id: 'retry-repaired' });
    const file = path.join(tmpDir, 'store', 'retry-repaired.json');
    fs.writeFileSync(file, '{');
    expect(await store.queryRetryInbox('target-agent')).toEqual([]);

    fs.writeFileSync(file, JSON.stringify(envelope));
    expect((await store.queryRetryInbox('target-agent')).map(entry => entry.message.id)).toEqual(['retry-repaired']);
  });

  describe('read letters move out of the big folder after two days', () => {
    const old = new Date(Date.now() - 3 * 24 * 60 * 60_000);
    const first = (id: string) => path.join(tmpDir, 'store', `${id}.json`);
    const shelf = (id: string) => path.join(tmpDir, 'store', id.slice(0, 2), `${id}.json`);
    const put = (id: string, phase = 'read', changed = old, file = id) => {
      const envelope = makeEnvelope({ id });
      envelope.delivery.phase = phase as MessageEnvelope['delivery']['phase'];
      fs.writeFileSync(first(file), JSON.stringify(envelope));
      fs.utimesSync(first(file), changed, changed);
      return envelope;
    };
    afterEach(() => { vi.restoreAllMocks(); });

    it('lists the folder once for many passes and still knows every new letter', async () => {
      const list = vi.spyOn(fs.promises, 'readdir');
      expect(await store.queryRetryInbox('target-agent')).toEqual([]);
      await store.save(makeEnvelope({ id: 'later-1' }));
      expect((await store.queryRetryInbox('target-agent')).map(e => e.message.id)).toEqual(['later-1']);
      expect(list).toHaveBeenCalledTimes(1);

      const now = performance.now();
      vi.spyOn(performance, 'now').mockReturnValue(now + 61 * 60_000);
      put('placed-by-hand', 'delivered');
      expect((await store.queryRetryInbox('target-agent')).map(e => e.message.id).sort()).toEqual(['later-1', 'placed-by-hand']);
      expect(list).toHaveBeenCalledTimes(2);
    });

    it('moves only letters that were read and are old, and leaves strange names alone', async () => {
      const stays = ['received', 'queued', 'relaying', 'delivered', 'failed', 'expired'];
      for (const phase of stays) put(`aa-${phase}`, phase);
      put('aa-old');
      put('aa-new', 'read', new Date());
      put('-strange');
      put('aa-inside', 'read', old, 'aa-other-name');
      fs.writeFileSync(first('aa-broken'), '{');
      await store.queryRetryInbox('target-agent');

      expect(fs.readdirSync(path.join(tmpDir, 'store', 'aa'))).toEqual(['aa-old.json']);
      expect(fs.existsSync(first('aa-old'))).toBe(false);
      for (const id of [...stays.map(phase => `aa-${phase}`), 'aa-new', '-strange', 'aa-other-name', 'aa-broken']) {
        expect(fs.existsSync(first(id)), id).toBe(true);
      }
    });

    it('finds, changes and lists a moved letter as before, and takes no second copy of it', async () => {
      const moved = put('ab-moved');
      fs.appendFileSync(path.join(tmpDir, 'index', 'inbox.jsonl'), `${JSON.stringify({ ...moved.message, from: moved.message.from.agent, to: moved.message.to.agent, phase: 'sent' })}\n`);
      await store.queryRetryInbox('target-agent');
      expect(await store.get('ab-moved')).toEqual(moved);
      expect(await store.exists('ab-moved')).toBe(true);
      expect(await store.saveIfAbsent(makeEnvelope({ id: 'ab-moved' }))).toBe(false);
      await store.save(makeEnvelope({ id: 'ab-moved' }));
      const changed = { ...moved, message: { ...moved.message, subject: 'changed on the shelf' } };
      await store.updateEnvelope(changed);
      expect(await store.queryInbox('target-agent')).toEqual([changed]);
      expect(await store.queryInbox('target-agent', { limit: 5 })).toEqual([changed]);
      expect(fs.existsSync(first('ab-moved'))).toBe(false);
      expect(fs.existsSync(shelf('ab-moved'))).toBe(true);

      await store.deadLetter('ab-moved', 'fixture retirement');
      expect(await store.get('ab-moved')).toBeNull();
      expect(await store.isDeadLettered('ab-moved')).toBe(true);
    });

    it('a letter read, changed or listed during its move is whole and in one place', async () => {
      const moved = put('ac-moving');
      const real = fs.promises.rename;
      let go!: () => void;
      const gate = new Promise<void>((resolve) => { go = resolve; });
      let started!: () => void;
      const moving = new Promise<void>((resolve) => { started = resolve; });
      vi.spyOn(fs.promises, 'rename').mockImplementationOnce(async (from, to) => { started(); await gate; return real(from, to); });
      const pass = store.queryRetryInbox('target-agent');
      await moving;
      const changed = { ...moved, message: { ...moved.message, subject: 'changed meanwhile' } };
      const change = store.updateEnvelope(changed);
      const read = store.get('ac-moving');
      const list = store.queryInbox('target-agent');
      go();
      await Promise.all([pass, change]);
      expect(await read).toEqual(changed);
      expect((await list).map(e => e.message.id)).toEqual(['ac-moving']);
      expect(fs.existsSync(first('ac-moving'))).toBe(false);
      expect(JSON.parse(fs.readFileSync(shelf('ac-moving'), 'utf8'))).toEqual(changed);
    });

    it('a move never replaces a file that is there already', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      put('ae-twice');
      fs.mkdirSync(path.dirname(shelf('ae-twice')));
      fs.writeFileSync(shelf('ae-twice'), 'the other one');
      await store.queryRetryInbox('target-agent');
      expect(fs.readFileSync(shelf('ae-twice'), 'utf8')).toBe('the other one');
      expect(fs.existsSync(first('ae-twice'))).toBe(true);
    });

    it('a refused move leaves the letter where it is, and a change that waited is written there', async () => {
      const kept = put('ad-kept');
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      let change: Promise<void> | undefined;
      const changed = { ...kept, message: { ...kept.message, subject: 'changed meanwhile' } };
      vi.spyOn(fs.promises, 'rename').mockImplementationOnce(async () => {
        change = store.updateEnvelope(changed);
        throw Object.assign(new Error('refused'), { code: 'EACCES' });
      });
      expect(await store.queryRetryInbox('target-agent')).toEqual([]);
      await change;
      expect(await store.get('ad-kept')).toEqual(changed);
      expect(fs.existsSync(first('ad-kept'))).toBe(true);
      expect(warn).toHaveBeenCalledTimes(1);
    });
  });

  // ── Initialization ──────────────────────────────────────────────

  describe('initialization', () => {
    it('creates required directory structure', () => {
      expect(fs.existsSync(path.join(tmpDir, 'store'))).toBe(true);
      expect(fs.existsSync(path.join(tmpDir, 'index'))).toBe(true);
      expect(fs.existsSync(path.join(tmpDir, 'dead-letter'))).toBe(true);
      expect(fs.existsSync(path.join(tmpDir, 'pending'))).toBe(true);
      expect(fs.existsSync(path.join(tmpDir, 'threads'))).toBe(true);
      expect(fs.existsSync(path.join(tmpDir, 'drop'))).toBe(true);
      expect(fs.existsSync(path.join(tmpDir, 'outbound'))).toBe(true);
    });

    it('survives re-initialization on existing directory', async () => {
      const envelope = makeEnvelope();
      await store.save(envelope);

      // Re-initialize — should not lose data
      const store2 = new MessageStore(tmpDir);
      await store2.initialize();
      const retrieved = await store2.get(envelope.message.id);
      expect(retrieved).not.toBeNull();
      expect(retrieved!.message.id).toBe(envelope.message.id);
      await store2.destroy();
    });
  });

  // ── Save & Retrieve ─────────────────────────────────────────────

  describe('save and retrieve', () => {
    it('saves an envelope and retrieves it by ID', async () => {
      const envelope = makeEnvelope();
      await store.save(envelope);

      const retrieved = await store.get(envelope.message.id);
      expect(retrieved).not.toBeNull();
      expect(retrieved!.message.id).toBe(envelope.message.id);
      expect(retrieved!.message.subject).toBe(envelope.message.subject);
      expect(retrieved!.schemaVersion).toBe(1);
    });

    it('returns null for non-existent message', async () => {
      const result = await store.get('nonexistent-id');
      expect(result).toBeNull();
    });

    it('persists all envelope fields', async () => {
      const envelope = makeEnvelope({
        type: 'alert',
        priority: 'critical',
        subject: 'Security alert',
        body: 'Something happened',
        payload: { key: 'value', nested: { a: 1 } },
        threadId: 'thread-123',
        inReplyTo: 'msg-previous',
      });
      envelope.transport.signature = 'test-sig';
      envelope.transport.signedBy = 'machine-1';

      await store.save(envelope);
      const retrieved = await store.get(envelope.message.id);

      expect(retrieved!.message.type).toBe('alert');
      expect(retrieved!.message.priority).toBe('critical');
      expect(retrieved!.message.payload).toEqual({ key: 'value', nested: { a: 1 } });
      expect(retrieved!.message.threadId).toBe('thread-123');
      expect(retrieved!.transport.signature).toBe('test-sig');
    });

    it('reports existence correctly', async () => {
      const envelope = makeEnvelope();
      expect(await store.exists(envelope.message.id)).toBe(false);

      await store.save(envelope);
      expect(await store.exists(envelope.message.id)).toBe(true);
    });
  });

  // ── Deduplication ──────────────────────────────────────────────

  describe('deduplication', () => {
    it('rejects duplicate message IDs', async () => {
      const envelope = makeEnvelope();
      await store.save(envelope);

      // Saving the same envelope again should not throw but should be a no-op
      await store.save(envelope);

      // There should still be only one file
      const files = fs.readdirSync(path.join(tmpDir, 'store'));
      const matchingFiles = files.filter(f => f.includes(envelope.message.id));
      expect(matchingFiles).toHaveLength(1);
    });
  });

  // ── Delivery State Updates ─────────────────────────────────────

  describe('delivery state updates', () => {
    it('updates delivery phase', async () => {
      const envelope = makeEnvelope();
      await store.save(envelope);

      const newDelivery: DeliveryState = {
        phase: 'sent',
        transitions: [
          { from: 'created', to: 'sent', at: new Date().toISOString() },
        ],
        attempts: 1,
      };
      await store.updateDelivery(envelope.message.id, newDelivery);

      const retrieved = await store.get(envelope.message.id);
      expect(retrieved!.delivery.phase).toBe('sent');
      expect(retrieved!.delivery.transitions).toHaveLength(1);
    });

    it('preserves message content during delivery update', async () => {
      const envelope = makeEnvelope({
        subject: 'Important subject',
        body: 'Do not lose this body',
      });
      await store.save(envelope);

      await store.updateDelivery(envelope.message.id, {
        phase: 'delivered',
        transitions: [
          { from: 'created', to: 'sent', at: new Date().toISOString() },
          { from: 'sent', to: 'delivered', at: new Date().toISOString() },
        ],
        attempts: 2,
      });

      const retrieved = await store.get(envelope.message.id);
      expect(retrieved!.message.subject).toBe('Important subject');
      expect(retrieved!.message.body).toBe('Do not lose this body');
    });
  });

  // ── Inbox & Outbox Queries ─────────────────────────────────────

  describe('inbox queries', () => {
    it('yields during the inbox scan and skips files that cannot be parsed', async () => {
      const envelope = makeEnvelope();
      await store.save(envelope);
      fs.writeFileSync(path.join(tmpDir, 'store', 'corrupt.json'), '{');
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      fs.writeFileSync(path.join(tmpDir, 'store', 'second-corrupt.json'), '{');
      const syncDirectoryRead = vi.spyOn(fs, 'readdirSync');
      const syncFileRead = vi.spyOn(fs, 'readFileSync');
      const asyncDirectoryRead = vi.spyOn(fs.promises, 'readdir');
      try {
        const result = store.queryInbox(envelope.message.to.agent);
        expect(asyncDirectoryRead).toHaveBeenCalledWith(path.join(tmpDir, 'store'));
        expect(await result).toEqual([envelope]);
        expect(syncDirectoryRead).not.toHaveBeenCalled();
        expect(syncFileRead).not.toHaveBeenCalled();
        expect(await store.queryInbox(envelope.message.to.agent)).toEqual([envelope]);
        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn).toHaveBeenCalledWith(
          '[MessageStore] Skipped 2 inbox envelope file(s) that could not be read or parsed',
        );
      } finally {
        warn.mockRestore();
        syncDirectoryRead.mockRestore();
        syncFileRead.mockRestore();
        asyncDirectoryRead.mockRestore();
      }
    });

    it('returns messages addressed to the agent', async () => {
      const envelope = makeEnvelope({ to: { agent: 'my-agent', session: 'best', machine: 'local' } });
      await store.save(envelope);

      const results = await store.queryInbox('my-agent');
      expect(results.length).toBeGreaterThanOrEqual(1);
      expect(results.some(e => e.message.id === envelope.message.id)).toBe(true);
    });

    it('does not return messages for other agents', async () => {
      const envelope = makeEnvelope({ to: { agent: 'other-agent', session: 'best', machine: 'local' } });
      await store.save(envelope);

      const results = await store.queryInbox('my-agent');
      expect(results.some(e => e.message.id === envelope.message.id)).toBe(false);
    });

    it('filters by message type', async () => {
      const alert = makeEnvelope({ type: 'alert', to: { agent: 'my-agent', session: 'best', machine: 'local' } });
      const info = makeEnvelope({ type: 'info', to: { agent: 'my-agent', session: 'best', machine: 'local' } });
      await store.save(alert);
      await store.save(info);

      const results = await store.queryInbox('my-agent', { type: 'alert' });
      expect(results.every(e => e.message.type === 'alert')).toBe(true);
    });

    it('filters by priority', async () => {
      const high = makeEnvelope({ priority: 'high', to: { agent: 'my-agent', session: 'best', machine: 'local' } });
      const low = makeEnvelope({ priority: 'low', to: { agent: 'my-agent', session: 'best', machine: 'local' } });
      await store.save(high);
      await store.save(low);

      const results = await store.queryInbox('my-agent', { priority: 'high' });
      expect(results.every(e => e.message.priority === 'high')).toBe(true);
    });

    it('respects limit parameter', async () => {
      for (let i = 0; i < 5; i++) {
        await store.save(makeEnvelope({ to: { agent: 'my-agent', session: 'best', machine: 'local' } }));
      }

      const results = await store.queryInbox('my-agent', { limit: 3 });
      expect(results).toHaveLength(3);
    });
  });

  describe('outbox queries', () => {
    it('returns messages sent by the agent', async () => {
      const envelope = makeEnvelope({ from: { agent: 'my-agent', session: 'test', machine: 'local' } });
      await store.save(envelope);

      const results = await store.queryOutbox('my-agent');
      expect(results.some(e => e.message.id === envelope.message.id)).toBe(true);
    });
  });

  // ── Dead-Letter Queue ──────────────────────────────────────────

  describe('dead-letter queue', () => {
    it('moves a message to dead-letter with reason', async () => {
      const envelope = makeEnvelope();
      await store.save(envelope);

      await store.deadLetter(envelope.message.id, 'TTL expired');

      // Should no longer be in active store
      const fromStore = await store.get(envelope.message.id);
      expect(fromStore).toBeNull();

      // Should exist in dead-letter directory
      const dlFiles = fs.readdirSync(path.join(tmpDir, 'dead-letter'));
      expect(dlFiles.some(f => f.includes(envelope.message.id))).toBe(true);
    });

    it('records failure reason in dead-lettered envelope', async () => {
      const envelope = makeEnvelope();
      await store.save(envelope);
      await store.deadLetter(envelope.message.id, 'Max retries exceeded');

      const dlPath = path.join(tmpDir, 'dead-letter', `${envelope.message.id}.json`);
      const dlEnvelope = JSON.parse(fs.readFileSync(dlPath, 'utf-8'));
      expect(dlEnvelope.delivery.phase).toBe('dead-lettered');
      expect(dlEnvelope.delivery.failureReason).toBe('Max retries exceeded');
    });
  });

  // ── Statistics ──────────────────────────────────────────────────

  describe('statistics', () => {
    it('returns stats with volume data', async () => {
      await store.save(makeEnvelope());
      await store.save(makeEnvelope());

      const stats = await store.getStats();
      expect(stats.volume).toBeDefined();
      expect(stats.volume.sent.total).toBeGreaterThanOrEqual(0);
    });
  });

  // ── Cleanup ────────────────────────────────────────────────────

  describe('cleanup', () => {
    it('returns cleanup results', async () => {
      const result = await store.cleanup();
      expect(result).toHaveProperty('deleted');
      expect(result).toHaveProperty('deadLettered');
      expect(typeof result.deleted).toBe('number');
      expect(typeof result.deadLettered).toBe('number');
    });
  });

  // ── Edge Cases ─────────────────────────────────────────────────

  describe('edge cases', () => {
    it('handles corrupt message file gracefully', async () => {
      // Write corrupt JSON to store
      const corruptPath = path.join(tmpDir, 'store', 'corrupt-msg.json');
      fs.writeFileSync(corruptPath, 'not valid json {{{');

      // Should not throw on get
      const result = await store.get('corrupt-msg');
      expect(result).toBeNull();
    });

    it('handles empty store directory', async () => {
      const results = await store.queryInbox('any-agent');
      expect(results).toEqual([]);
    });

    it('handles updateDelivery for non-existent message', async () => {
      // Should not throw
      await expect(
        store.updateDelivery('nonexistent', { phase: 'sent', transitions: [], attempts: 0 }),
      ).rejects.toThrow();
    });
  });

  // ── queryDeadLetters ──────────────────────────────────────────

  describe('queryDeadLetters', () => {
    it('returns empty array when no dead-lettered messages', async () => {
      const results = await store.queryDeadLetters();
      expect(results).toEqual([]);
    });

    it('returns dead-lettered messages after deadLetter()', async () => {
      const env = makeEnvelope({ type: 'alert', priority: 'high' });
      env.delivery.phase = 'sent';
      await store.save(env);
      await store.deadLetter(env.message.id, 'TTL expired');

      const results = await store.queryDeadLetters();
      expect(results.length).toBe(1);
      expect(results[0].message.id).toBe(env.message.id);
      expect(results[0].delivery.phase).toBe('dead-lettered');
      expect(results[0].delivery.failureReason).toBe('TTL expired');
    });

    it('filters by type', async () => {
      const alert = makeEnvelope({ type: 'alert' });
      alert.delivery.phase = 'sent';
      await store.save(alert);
      await store.deadLetter(alert.message.id, 'expired');

      const info = makeEnvelope({ type: 'info' });
      info.delivery.phase = 'sent';
      await store.save(info);
      await store.deadLetter(info.message.id, 'expired');

      const results = await store.queryDeadLetters({ type: 'alert' });
      expect(results.length).toBe(1);
      expect(results[0].message.type).toBe('alert');
    });

    it('filters by priority', async () => {
      const high = makeEnvelope({ priority: 'high' });
      high.delivery.phase = 'sent';
      await store.save(high);
      await store.deadLetter(high.message.id, 'expired');

      const low = makeEnvelope({ priority: 'low' });
      low.delivery.phase = 'sent';
      await store.save(low);
      await store.deadLetter(low.message.id, 'expired');

      const results = await store.queryDeadLetters({ priority: 'high' });
      expect(results.length).toBe(1);
      expect(results[0].message.priority).toBe('high');
    });

    it('respects limit and offset', async () => {
      for (let i = 0; i < 5; i++) {
        const env = makeEnvelope();
        env.delivery.phase = 'sent';
        await store.save(env);
        await store.deadLetter(env.message.id, `expired-${i}`);
      }

      const page1 = await store.queryDeadLetters({ limit: 2, offset: 0 });
      expect(page1.length).toBe(2);

      const page2 = await store.queryDeadLetters({ limit: 2, offset: 2 });
      expect(page2.length).toBe(2);

      // No overlap
      const ids1 = new Set(page1.map(m => m.message.id));
      const ids2 = new Set(page2.map(m => m.message.id));
      for (const id of ids2) {
        expect(ids1.has(id)).toBe(false);
      }
    });

    it('sorts by most recent first', async () => {
      const older = makeEnvelope();
      older.delivery.phase = 'sent';
      await store.save(older);
      await store.deadLetter(older.message.id, 'old');

      // Small delay to ensure different timestamps
      await new Promise(resolve => setTimeout(resolve, 10));

      const newer = makeEnvelope();
      newer.delivery.phase = 'sent';
      await store.save(newer);
      await store.deadLetter(newer.message.id, 'new');

      const results = await store.queryDeadLetters();
      expect(results.length).toBeGreaterThanOrEqual(2);
      // Most recent should be first
      expect(results[0].message.id).toBe(newer.message.id);
    });

    it('skips corrupt dead-letter files', async () => {
      const valid = makeEnvelope();
      valid.delivery.phase = 'sent';
      await store.save(valid);
      await store.deadLetter(valid.message.id, 'valid');

      // Write corrupt file to dead-letter dir
      const corruptPath = path.join(tmpDir, 'dead-letter', 'corrupt.json');
      fs.writeFileSync(corruptPath, 'not valid json {{{');

      const results = await store.queryDeadLetters();
      expect(results.length).toBe(1);
      expect(results[0].message.id).toBe(valid.message.id);
    });

    /** Dead-lettered files as the store writes them; the later the number, the more recent. */
    const fillDeadLetters = (count: number) => Array.from({ length: count }, (_, i) => {
      const env = makeEnvelope();
      env.delivery.phase = 'dead-lettered';
      env.delivery.transitions.push({ from: 'expired', to: 'dead-lettered', at: new Date(Date.UTC(2026, 0, 1) + i * 1000).toISOString() });
      fs.writeFileSync(path.join(tmpDir, 'dead-letter', `${env.message.id}.json`), JSON.stringify(env));
      return env.message.id;
    });

    it('lets the server answer in between while a large folder is read, with the same order and page', async () => {
      const ids = fillDeadLetters(2000).reverse();
      let turns = 0;
      let reading = true;
      const turn = () => { turns++; if (reading) setImmediate(turn); };
      setImmediate(turn);
      const results = await store.queryDeadLetters();
      reading = false;
      expect(turns).toBeGreaterThan(20);
      expect(results.map(e => e.message.id)).toEqual(ids);
      const page = await store.queryDeadLetters({ limit: 3, offset: 1998 });
      expect(page.map(e => e.message.id)).toEqual(ids.slice(1998));
    });

    it('leaves out a file that disappears between the listing and its reading', async () => {
      const [first, second, third] = fillDeadLetters(3);
      const readdir = fs.promises.readdir.bind(fs.promises) as (dir: string) => Promise<string[]>;
      const listing = vi.spyOn(fs.promises, 'readdir').mockImplementationOnce((async (dir: string) => {
        const names = await readdir(dir);
        SafeFsExecutor.safeUnlinkSync(path.join(tmpDir, 'dead-letter', `${second}.json`), { operation: 'tests/unit/message-store.test.ts:disappearing-file' });
        return names;
      }) as never);
      try {
        expect((await store.queryDeadLetters()).map(e => e.message.id)).toEqual([third, first]);
        expect(listing).toHaveBeenCalledOnce();
      } finally {
        listing.mockRestore();
      }
    });
  });

  // ── Thread Management ──────────────────────────────────────────

  describe('SEC-127: ids that are not plain file names', () => {
    const UNSAFE = ['../escape', '../../outside', '/tmp/abs', 'a/b', 'a\\b', '..', '.', '', 'x\u0000y', 'y'.repeat(230), '\u00e9'.repeat(120)];

    it('saveThread refuses an unsafe thread id and writes nothing outside threads/', async () => {
      for (const id of UNSAFE) {
        await expect(store.saveThread(makeThread({ id }))).rejects.toThrow(/unsafe thread id/);
      }
      expect(fs.existsSync(path.join(tmpDir, 'escape.json'))).toBe(false);
      expect(fs.existsSync(path.join(path.dirname(tmpDir), 'outside.json'))).toBe(false);
    });

    it('getThread with a traversal id returns null instead of reading the outside file', async () => {
      fs.writeFileSync(path.join(tmpDir, 'secret.json'), JSON.stringify(makeThread({ id: 'secret' })));
      expect(await store.getThread('../secret')).toBeNull();
      expect(await store.getThread('../../secret')).toBeNull();
    });

    it('archiveThread with a traversal id moves nothing', async () => {
      const outside = path.join(tmpDir, 'keep.json');
      fs.writeFileSync(outside, '{}');
      await store.archiveThread('../keep');
      expect(fs.existsSync(outside)).toBe(true);
      expect(fs.existsSync(path.join(tmpDir, 'threads', 'archive', 'keep.json'))).toBe(false);
    });

    it('save refuses a message whose id would leave store/; get, exists and deadLetter stay inside', async () => {
      await expect(store.save(makeEnvelope({ id: '../planted' }))).rejects.toThrow(/unsafe message id/);
      expect(fs.existsSync(path.join(tmpDir, 'planted.json'))).toBe(false);
      fs.writeFileSync(path.join(tmpDir, 'planted.json'), JSON.stringify(makeEnvelope({ id: 'planted' })));
      expect(await store.get('../planted')).toBeNull();
      expect(await store.exists('../planted')).toBe(false);
      await store.deadLetter('../planted', 'x');
      expect(fs.existsSync(path.join(tmpDir, 'planted.json'))).toBe(true);
      await expect(store.updateDelivery('../planted', { phase: 'sent', transitions: [], attempts: 0 })).rejects.toThrow(/not found/);
    });

    it('getDeadLettered reads a given-up message and changes nothing; get and the inbox stay without it', async () => {
      const env = makeEnvelope({ id: 'given-up-1' });
      await store.save(env);
      expect(await store.getDeadLettered('given-up-1')).toBeNull();
      await store.deadLetter('given-up-1', 'a made-up reason');
      const file = path.join(tmpDir, 'dead-letter', 'given-up-1.json');
      const before = fs.readFileSync(file, 'utf-8');
      expect(await store.getDeadLettered('given-up-1')).toMatchObject({ message: { id: 'given-up-1' }, delivery: { phase: 'dead-lettered', failureReason: 'a made-up reason' } });
      expect(fs.readFileSync(file, 'utf-8')).toBe(before);
      expect(await store.get('given-up-1')).toBeNull();
      expect(await store.exists('given-up-1')).toBe(false);
      expect(await store.queryInbox(env.message.to.agent)).toEqual([]);
      expect(await store.getDeadLettered('unknown-1')).toBeNull();
    });

    it('getDeadLettered never looks outside dead-letter/', async () => {
      fs.writeFileSync(path.join(tmpDir, 'planted.json'), JSON.stringify(makeEnvelope({ id: 'planted' })));
      expect(await store.getDeadLettered('../planted')).toBeNull();
    });

    it('saveIfAbsent refuses an unsafe id and isDeadLettered never looks outside dead-letter/', async () => {
      await expect(store.saveIfAbsent(makeEnvelope({ id: '../planted' }))).rejects.toThrow(/unsafe message id/);
      expect(fs.existsSync(path.join(tmpDir, 'planted.json'))).toBe(false);
      fs.writeFileSync(path.join(tmpDir, 'planted.json'), '{}');
      expect(await store.isDeadLettered('../planted')).toBe(false);
      const env = makeEnvelope({ id: 'fresh-1' });
      expect(await store.saveIfAbsent(env)).toBe(true);
      expect(await store.saveIfAbsent(env)).toBe(false);
    });

    it('ordinary ids still work: UUIDs, msg-/thr- ids and ids with dots or colons', async () => {
      for (const id of [crypto.randomUUID(), 'thr-1-abc', 'relay:peer.thread_1', 'a..b']) {
        await store.saveThread(makeThread({ id }));
        expect((await store.getThread(id))?.id).toBe(id);
      }
      const env = makeEnvelope({ id: 'msg-ok.1' });
      await store.save(env);
      expect((await store.get('msg-ok.1'))?.message.id).toBe('msg-ok.1');
      expect(MessageStore.isSafeFileId('a..b')).toBe(true);
      expect(MessageStore.isSafeFileId('../a')).toBe(false);
      expect(MessageStore.MAX_FILE_ID_BYTES).toBe(229);
      expect(MessageStore.isSafeFileId('y'.repeat(229))).toBe(true);
      expect(MessageStore.isSafeFileId('m'.repeat(128))).toBe(true); // the longest wire message id
    });
  });

  describe('thread management', () => {
    it('saveThread creates a thread file', async () => {
      const thread = makeThread();
      await store.saveThread(thread);

      const loaded = await store.getThread(thread.id);
      expect(loaded).not.toBeNull();
      expect(loaded!.id).toBe(thread.id);
      expect(loaded!.subject).toBe(thread.subject);
    });

    it('saveThread overwrites existing thread', async () => {
      const thread = makeThread();
      await store.saveThread(thread);

      thread.messageCount = 5;
      thread.status = 'stale';
      await store.saveThread(thread);

      const loaded = await store.getThread(thread.id);
      expect(loaded!.messageCount).toBe(5);
      expect(loaded!.status).toBe('stale');
    });

    it('getThread returns null for non-existent thread', async () => {
      const result = await store.getThread('nonexistent-thread-id');
      expect(result).toBeNull();
    });

    it('listThreads returns all threads', async () => {
      const t1 = makeThread({ status: 'active' });
      const t2 = makeThread({ status: 'resolved' });
      const t3 = makeThread({ status: 'stale' });
      await store.saveThread(t1);
      await store.saveThread(t2);
      await store.saveThread(t3);

      const all = await store.listThreads();
      expect(all.length).toBe(3);
    });

    it('listThreads filters by status', async () => {
      const t1 = makeThread({ status: 'active' });
      const t2 = makeThread({ status: 'resolved' });
      await store.saveThread(t1);
      await store.saveThread(t2);

      const active = await store.listThreads('active');
      expect(active.length).toBe(1);
      expect(active[0].status).toBe('active');
    });

    it('listThreads sorts by most recent activity first', async () => {
      const older = makeThread({ lastMessageAt: '2025-01-01T00:00:00.000Z' });
      const newer = makeThread({ lastMessageAt: '2026-01-01T00:00:00.000Z' });
      await store.saveThread(older);
      await store.saveThread(newer);

      const threads = await store.listThreads();
      expect(threads[0].id).toBe(newer.id);
    });

    it('archiveThread moves thread to archive directory', async () => {
      const thread = makeThread();
      await store.saveThread(thread);

      await store.archiveThread(thread.id);

      // Should still be findable (getThread checks archive)
      const loaded = await store.getThread(thread.id);
      expect(loaded).not.toBeNull();
      expect(loaded!.id).toBe(thread.id);

      // Should not be in the active listing
      const active = await store.listThreads();
      expect(active.find(t => t.id === thread.id)).toBeUndefined();
    });

    it('archiveThread is no-op for non-existent thread', async () => {
      // Should not throw
      await store.archiveThread('nonexistent');
    });

    it('getStats includes thread counts', async () => {
      const t1 = makeThread({ status: 'active' });
      const t2 = makeThread({ status: 'resolved' });
      await store.saveThread(t1);
      await store.saveThread(t2);

      const stats = await store.getStats();
      expect(stats.threads.active).toBe(1);
      expect(stats.threads.resolved).toBe(1);
      expect(stats.threads.stale).toBe(0);
    });

    it('skips corrupt thread files in listThreads', async () => {
      const valid = makeThread();
      await store.saveThread(valid);

      // Write corrupt file
      const corruptPath = path.join(tmpDir, 'threads', 'corrupt.json');
      fs.writeFileSync(corruptPath, 'not json {{{');

      const threads = await store.listThreads();
      expect(threads.length).toBe(1);
    });
  });

  // ── markManyUndelivered (SpawnRequestManager dispose handoff) ──
  describe('markManyUndelivered', () => {
    async function saveWithPhase(phase: DeliveryState['phase']): Promise<string> {
      const env = makeEnvelope();
      env.delivery.phase = phase;
      await store.save(env);
      return env.message.id;
    }

    it('transitions queued messages to undelivered', async () => {
      const id = await saveWithPhase('queued');
      const updated = await store.markManyUndelivered([id]);
      expect(updated).toBe(1);
      const after = await store.get(id);
      expect(after?.delivery.phase).toBe('undelivered');
      expect(after?.delivery.transitions.at(-1)).toMatchObject({
        from: 'queued',
        to: 'undelivered',
        reason: 'SpawnRequestManager dispose handoff',
      });
    });

    it('transitions received messages to undelivered', async () => {
      const id = await saveWithPhase('received');
      const updated = await store.markManyUndelivered([id]);
      expect(updated).toBe(1);
      expect((await store.get(id))?.delivery.phase).toBe('undelivered');
    });

    it('skips messages in terminal phases without incrementing count', async () => {
      const delivered = await saveWithPhase('delivered');
      const read = await saveWithPhase('read');
      const expired = await saveWithPhase('expired');
      const failed = await saveWithPhase('failed');

      const updated = await store.markManyUndelivered([delivered, read, expired, failed]);
      expect(updated).toBe(0);
      expect((await store.get(delivered))?.delivery.phase).toBe('delivered');
      expect((await store.get(read))?.delivery.phase).toBe('read');
    });

    it('skips missing message IDs silently', async () => {
      const real = await saveWithPhase('queued');
      const updated = await store.markManyUndelivered([real, 'does-not-exist']);
      expect(updated).toBe(1);
    });

    it('skips messages already in undelivered without re-transitioning', async () => {
      const id = await saveWithPhase('undelivered');
      const before = (await store.get(id))?.delivery.transitions.length ?? 0;
      const updated = await store.markManyUndelivered([id]);
      expect(updated).toBe(0);
      const after = (await store.get(id))?.delivery.transitions.length ?? 0;
      expect(after).toBe(before);
    });

    it('processes large batches across multiple chunks', async () => {
      const ids: string[] = [];
      for (let i = 0; i < 120; i++) {
        ids.push(await saveWithPhase('queued'));
      }
      const updated = await store.markManyUndelivered(ids, 50);
      expect(updated).toBe(120);
      for (const id of ids) {
        expect((await store.get(id))?.delivery.phase).toBe('undelivered');
      }
    });

    it('is resilient to corrupt files mid-batch', async () => {
      const good1 = await saveWithPhase('queued');
      const good2 = await saveWithPhase('queued');
      // Insert a corrupt file that would parse-fail
      const corrupt = makeEnvelope();
      corrupt.delivery.phase = 'queued';
      await store.save(corrupt);
      fs.writeFileSync(path.join(tmpDir, 'store', `${corrupt.message.id}.json`), 'not valid json{{{');

      const updated = await store.markManyUndelivered([good1, corrupt.message.id, good2]);
      expect(updated).toBe(2);
      expect((await store.get(good1))?.delivery.phase).toBe('undelivered');
      expect((await store.get(good2))?.delivery.phase).toBe('undelivered');
    });
  });

  // ── Saving without holding up the server ───────────────────────

  describe('saving while the disk is slow', () => {
    const fileOf = (id: string): string => path.join(tmpDir, 'store', `${id}.json`);
    const onDisk = (id: string): MessageEnvelope => JSON.parse(fs.readFileSync(fileOf(id), 'utf-8')) as MessageEnvelope;
    const leftovers = (): string[] => fs.readdirSync(path.join(tmpDir, 'store')).filter((name) => !name.endsWith('.json'));
    const indexLines = (id: string): number => fs.readFileSync(path.join(tmpDir, 'index', 'inbox.jsonl'), 'utf-8').split('\n').filter((line) => line.includes(id)).length;
    const inPhase = (env: MessageEnvelope, phase: DeliveryState['phase']): DeliveryState => ({ ...env.delivery, phase });

    /** Holds every move of a finished file into place until it is let go, as a slow disk does. */
    function slowDisk() {
      const real = fs.promises.rename;
      let letGo!: () => void;
      const gate = new Promise<void>((resolve) => { letGo = resolve; });
      const moves = vi.spyOn(fs.promises, 'rename').mockImplementation(async (from, to) => { await gate; return real(from, to); });
      return { moves, letGo: () => letGo() };
    }
    /** Whether a promise has settled after everything that can go on has gone on. */
    async function settled(work: Promise<unknown>): Promise<boolean> {
      let done = false;
      void work.then(() => { done = true; }, () => { done = true; });
      for (let turn = 0; turn < 20; turn++) await new Promise((resolve) => setImmediate(resolve));
      return done;
    }
    afterEach(() => { vi.restoreAllMocks(); });

    it('says a letter is saved only once it is on the disk, also to a second save of the same letter, and writes it once', async () => {
      const env = makeEnvelope();
      const id = env.message.id;
      const disk = slowDisk();
      const saves = [store.save(env), store.save(env)];
      await vi.waitFor(() => expect(disk.moves).toHaveBeenCalled());
      const claim = store.saveIfAbsent(env);
      expect(await settled(Promise.race([...saves, claim]))).toBe(false);
      expect(await store.exists(id)).toBe(false);

      disk.letGo();
      await Promise.all(saves);
      expect(await claim).toBe(false);
      expect(onDisk(id)).toEqual(env);
      expect(disk.moves).toHaveBeenCalledTimes(1);
      expect(indexLines(id)).toBe(1);
    });

    it('keeps the order of changes to one letter, writes those that wait together, and a read waits for them', async () => {
      const env = makeEnvelope();
      const id = env.message.id;
      await store.save(env);
      const disk = slowDisk();
      const changes = [store.updateDelivery(id, inPhase(env, 'sent'))];
      await vi.waitFor(() => expect(disk.moves).toHaveBeenCalled());
      changes.push(store.updateDelivery(id, inPhase(env, 'received')), store.updateDelivery(id, inPhase(env, 'delivered')));
      const read = store.get(id);
      expect(await settled(read)).toBe(false);
      expect(onDisk(id).delivery.phase).toBe('created');

      disk.letGo();
      await Promise.all(changes);
      expect((await read)?.delivery.phase).toBe('delivered');
      expect(onDisk(id).delivery.phase).toBe('delivered');
      expect(disk.moves).toHaveBeenCalledTimes(2);
    });

    it('tells the sender when a change could not be written, and keeps the letter as it was', async () => {
      const env = makeEnvelope();
      const id = env.message.id;
      await store.save(env);
      const full = Object.assign(new Error('no space left on device'), { code: 'ENOSPC' });
      vi.spyOn(fs.promises, 'rename').mockRejectedValueOnce(full);
      await expect(store.updateDelivery(id, inPhase(env, 'sent'))).rejects.toBe(full);
      expect((await store.get(id))?.delivery.phase).toBe('created');
      expect(leftovers()).toEqual([]);

      const fresh = makeEnvelope();
      vi.spyOn(fs.promises, 'writeFile').mockRejectedValueOnce(full);
      await expect(store.save(fresh)).rejects.toBe(full);
      expect(await store.exists(fresh.message.id)).toBe(false);
      await store.save(fresh);
      expect(onDisk(fresh.message.id)).toEqual(fresh);
    });

    it('a read that a change of the same letter overtakes gives the new state; one of another letter does not repeat it', async () => {
      const env = makeEnvelope();
      const other = makeEnvelope();
      const id = env.message.id;
      await store.save(env);
      const real = fs.promises.readFile;
      let letGo!: () => void;
      const gate = new Promise<void>((resolve) => { letGo = resolve; });
      // The first read has the old text in hand and is slow to give it.
      const reads = vi.spyOn(fs.promises, 'readFile').mockImplementationOnce((async (file: string, encoding: 'utf-8') => {
        const old = await real(file, encoding);
        await gate;
        return old;
      }) as unknown as typeof fs.promises.readFile);
      const read = store.get(id);
      await store.updateDelivery(id, inPhase(env, 'read'));
      letGo();
      expect((await read)?.delivery.phase).toBe('read');

      reads.mockClear();
      const quiet = store.get(id);
      await store.save(other);
      expect((await quiet)?.delivery.phase).toBe('read');
      expect(reads.mock.calls.filter(([file]) => file === fileOf(id))).toHaveLength(1);
    });

    it('a letter that is moved away does not come back through a write still under way', async () => {
      const env = makeEnvelope();
      const id = env.message.id;
      await store.save(env);
      const disk = slowDisk();
      const change = store.updateDelivery(id, inPhase(env, 'failed'));
      await vi.waitFor(() => expect(disk.moves).toHaveBeenCalled());
      const away = store.deadLetter(id, 'expired');
      disk.letGo();
      await Promise.all([change, away]);
      expect(await store.exists(id)).toBe(false);
      expect((await store.getDeadLettered(id))?.delivery.failureReason).toBe('expired');
    });
  });
});
