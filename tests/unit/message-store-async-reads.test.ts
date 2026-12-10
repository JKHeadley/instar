/**
 * MessageStore outbox, stats and retention cleanup must not read the store
 * synchronously: with thousands of message files a synchronous scan holds the
 * server's main thread for the whole scan.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { MessageStore } from '../../src/messaging/MessageStore.js';
import type { MessageEnvelope } from '../../src/messaging/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

function makeEnvelope(id: string, fromAgent: string): MessageEnvelope {
  const now = new Date().toISOString();
  return {
    schemaVersion: 1,
    message: {
      id,
      from: { agent: fromAgent, session: 'test-session', machine: 'test-machine' },
      to: { agent: 'target-agent', session: 'best', machine: 'local' },
      type: 'info',
      priority: 'medium',
      subject: 'Test message',
      body: 'Hello',
      createdAt: now,
      ttlMinutes: 30,
    },
    transport: {
      relayChain: [],
      originServer: 'http://localhost:3000',
      nonce: `${id}:${now}`,
      timestamp: now,
    },
    delivery: {
      phase: 'sent',
      transitions: [{ from: 'created', to: 'sent', at: now }],
      attempts: 1,
    },
  };
}

describe('MessageStore async reads', () => {
  let tmpDir: string;
  let store: MessageStore;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-msgstore-async-'));
    store = new MessageStore(tmpDir);
    await store.initialize();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/message-store-async-reads.test.ts' });
  });

  it('queryOutbox returns the sender\'s messages without a synchronous store read', async () => {
    const mine = makeEnvelope('out-mine', 'my-agent');
    await store.save(mine);
    await store.save(makeEnvelope('out-other', 'other-agent'));
    fs.writeFileSync(path.join(tmpDir, 'store', 'corrupt.json'), '{');
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const syncDirectoryRead = vi.spyOn(fs, 'readdirSync');
    const syncFileRead = vi.spyOn(fs, 'readFileSync');

    expect(await store.queryOutbox('my-agent')).toEqual([mine]);
    expect(syncDirectoryRead).not.toHaveBeenCalled();
    expect(syncFileRead).not.toHaveBeenCalled();
  });

  it('getStats counts sent messages without a synchronous read of the message files', async () => {
    await store.save(makeEnvelope('stat-1', 'my-agent'));
    await store.save(makeEnvelope('stat-2', 'my-agent'));
    const syncFileRead = vi.spyOn(fs, 'readFileSync');

    const stats = await store.getStats();
    expect(stats.volume.sent.total).toBe(2);
    expect(stats.volume.received.total).toBe(0);
    expect(syncFileRead).not.toHaveBeenCalled();
  });

  it('cleanup deletes only expired .json files from dead-letter and archive, without a synchronous directory walk', async () => {
    const archiveDir = path.join(tmpDir, 'archive');
    const deadLetterDir = path.join(tmpDir, 'dead-letter');
    fs.mkdirSync(archiveDir, { recursive: true });
    const old = new Date(Date.now() - 31 * 24 * 60 * 60_000);
    const write = (dir: string, name: string, expired: boolean): string => {
      const file = path.join(dir, name);
      fs.writeFileSync(file, '{}');
      if (expired) fs.utimesSync(file, old, old);
      return file;
    };
    const oldArchived = write(archiveDir, 'old.json', true);
    const freshArchived = write(archiveDir, 'fresh.json', false);
    const oldOther = write(archiveDir, 'old.txt', true);
    const oldDead = write(deadLetterDir, 'old-dead.json', true);
    const freshDead = write(deadLetterDir, 'fresh-dead.json', false);
    const syncDirectoryRead = vi.spyOn(fs, 'readdirSync');

    expect(await store.cleanup()).toEqual({ deleted: 2, deadLettered: 0 });
    expect(syncDirectoryRead).not.toHaveBeenCalled();
    syncDirectoryRead.mockRestore();

    expect(fs.existsSync(oldArchived)).toBe(false);
    expect(fs.existsSync(oldDead)).toBe(false);
    expect(fs.existsSync(freshArchived)).toBe(true);
    expect(fs.existsSync(oldOther)).toBe(true);
    expect(fs.existsSync(freshDead)).toBe(true);
  });

  it('cleanup returns zero when the archive directory does not exist yet', async () => {
    expect(await store.cleanup()).toEqual({ deleted: 0, deadLettered: 0 });
  });
});
