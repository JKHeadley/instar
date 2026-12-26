/**
 * The verified signer that started a thread, kept in the real store: it survives a restart,
 * another signer never takes its place, and rows without it read as before.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ConversationStore } from '../../src/threadline/ConversationStore.js';
import { ThreadResumeMap, type ThreadResumeEntry } from '../../src/threadline/ThreadResumeMap.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

class RunningSessions extends ThreadResumeMap {
  protected override sessionAlive(): boolean { return true; }
}

describe('ThreadResumeMap — the signer that started a thread', () => {
  const signer = 'a1'.repeat(16);
  const other = 'b2'.repeat(16);
  let dir: string;
  const open = () => new RunningSessions(dir, dir, undefined, new ConversationStore(dir));
  /** Read from disk each time, as after a restart. */
  const kept = (id: string) => new ConversationStore(dir).get(id)?.localSignerFingerprint ?? null;
  const row = (): ThreadResumeEntry => {
    const now = new Date().toISOString();
    return {
      uuid: 'made-up', sessionName: 'made-up-session', createdAt: now, savedAt: now, lastAccessedAt: now,
      remoteAgent: 'alice', subject: 's', state: 'active', pinned: false, messageCount: 1,
    };
  };

  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'local-signer-')); });
  afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/ThreadResumeMap-local-signer.test.ts' }); });

  it('is there after a restart, and a later save that says nothing about it keeps it', () => {
    open().save('t', row(), signer);
    const again = open();
    expect(kept('t')).toBe(signer);
    again.save('t', { ...row(), messageCount: 2 });
    expect(kept('t')).toBe(signer);
  });

  it('comes only from a start: an entry neither shows nor brings one', () => {
    const map = open();
    map.save('t', { ...row(), localSignerFingerprint: signer } as ThreadResumeEntry);
    expect(kept('t')).toBeNull();
    map.save('s', row(), signer);
    expect(JSON.stringify(map.get('s'))).not.toContain(signer);
  });

  it('is never replaced: a fresh start by anybody else drops it for good, however often it is saved', () => {
    for (const next of [other, null]) {
      const id = `t-${next}`;
      const map = open();
      map.save(id, row(), signer);
      for (const by of [next, next, signer, other]) {
        map.save(id, row(), by);
        expect(kept(id)).toBeNull();
      }
    }
  });

  it('is dropped when this agent hands the thread on to another agent, not when it only learns the key', () => {
    const map = open();
    map.save('learned', row(), signer);
    for (let i = 0; i < 2; i++) map.save('learned', { ...row(), remoteAgent: signer });
    expect(map.get('learned')?.remoteAgent).toBe(signer);
    expect(kept('learned')).toBe(signer);
    // The same signer starts it afresh, once more under its name.
    map.save('learned', row(), signer);
    expect(map.get('learned')?.remoteAgent).toBe('alice');
    expect(kept('learned')).toBe(signer);
    // A whole entry given another peer, with a new transcript id or without.
    for (const uuid of ['made-up', 'another']) {
      const id = `copied-${uuid}`;
      map.save(id, row(), signer);
      const whole = map.get(id)!;
      expect(kept(id)).toBe(signer);
      for (let i = 0; i < 2; i++) {
        map.save(id, { ...whole, uuid, remoteAgent: 'bruno' });
        expect(open().get(id)?.remoteAgent).toBe('bruno');
        expect(kept(id)).toBeNull();
      }
    }
    map.save('t', row(), signer);
    for (const peer of [other, other, 'alice']) {
      map.save('t', { ...row(), remoteAgent: peer });
      expect(map.get('t')?.remoteAgent).toBe(peer);
      expect(kept('t')).toBeNull();
    }
  });

  it('a row without it reads as before, and a version that does not know a field keeps it', () => {
    const map = open();
    map.save('plain', row());
    expect(kept('plain')).toBeNull();
    const store = new ConversationStore(dir);
    store.mutateSync('plain', (draft) => ({ ...draft, fieldOfALaterVersion: 'kept' }) as typeof draft);
    open().save('plain', { ...row(), messageCount: 3 });
    expect(new ConversationStore(dir).get('plain')).toMatchObject({ messageCount: 3, fieldOfALaterVersion: 'kept' });
  });
});
