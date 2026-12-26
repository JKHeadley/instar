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

  it('a start that ends after the thread went to somebody else leaves peer, session and signer alone', () => {
    const map = open();
    const started = { ...row(), sessionName: 'late', uuid: 'late' };
    const cases: Array<[string, () => void, ThreadResumeEntry]> = [
      ['was kept', () => map.save('was kept', row(), signer), { ...row(), remoteAgent: 'bruno', sessionName: 'of-bruno', uuid: 'b' }],
      ['had no signer', () => map.save('had no signer', row()), { ...row(), remoteAgent: 'bruno', sessionName: 'of-bruno', uuid: 'b' }],
      ['had no record', () => {}, { ...row(), remoteAgent: 'bruno', sessionName: 'of-bruno', uuid: 'b' }],
      ['same other peer, new session', () => map.save('same other peer, new session', { ...row(), remoteAgent: 'bruno' }), { ...row(), remoteAgent: 'bruno', sessionName: 'of-bruno', uuid: 'b' }],
    ];
    for (const [id, before, newer] of cases) {
      before();
      const began = map.startingPoint(id);
      map.save(id, newer);
      expect(map.save(id, started, signer, began), id).toBe(false);
      expect(map.get(id), id).toMatchObject({ remoteAgent: 'bruno', sessionName: 'of-bruno', uuid: 'b' });
      expect(kept(id), id).toBeNull();
    }
  });

  it('another signer with the same name keeps its thread and its session', () => {
    for (const [id, before] of [['no record', false], ['no signer', true]] as const) {
      const map = open();
      if (before) map.save(id, row());
      const began = map.startingPoint(id);
      map.save(id, { ...row(), sessionName: 'of-the-other-alice', uuid: 'b' }, other, map.startingPoint(id));
      expect(map.save(id, { ...row(), sessionName: 'late', uuid: 'late' }, signer, began), id).toBe(false);
      expect(open().get(id), id).toMatchObject({ sessionName: 'of-the-other-alice', uuid: 'b' });
      expect(kept(id), id).toBe(other);
    }
  });

  it('a start is saved as before when nobody else took the thread', () => {
    const map = open();
    const started = { ...row(), sessionName: 'late', uuid: 'late' };
    const cases: Array<[string, () => void, () => void]> = [
      ['new', () => {}, () => {}],
      ['kept', () => map.save('kept', row(), signer), () => {}],
      ['only counted', () => map.save('only counted', row(), signer), () => map.save('only counted', { ...row(), messageCount: 5 })],
      ['key learned', () => map.save('key learned', row(), signer), () => map.save('key learned', { ...row(), remoteAgent: signer, uuid: 'x' })],
      ['an older peer, untouched', () => map.save('an older peer, untouched', { ...row(), remoteAgent: 'bruno' }), () => {}],
    ];
    for (const [id, before, meanwhile] of cases) {
      before();
      const began = map.startingPoint(id);
      meanwhile();
      expect(map.save(id, started, signer, began), id).toBe(true);
      expect(map.get(id), id).toMatchObject({ remoteAgent: 'alice', sessionName: 'late', uuid: 'late' });
      expect(kept(id), id).toBe(signer);
    }
  });

  it('an expired record of another agent does not hold up a start', () => {
    const map = open();
    map.save('t', { ...row(), remoteAgent: 'bruno' });
    // Aged on disk: a write through the store would have cleared it away.
    const file = path.join(dir, 'threadline', 'conversations.json');
    const all = JSON.parse(fs.readFileSync(file, 'utf8'));
    all.conversations.t.lastActivityAt = '2020-01-01T00:00:00.000Z';
    fs.writeFileSync(file, JSON.stringify(all));
    const later = open();
    expect(new ConversationStore(dir).get('t')).toBeNull();
    expect(JSON.parse(fs.readFileSync(file, 'utf8')).conversations.t.remoteAgent).toBe('bruno');
    expect(later.save('t', row(), signer, later.startingPoint('t'))).toBe(true);
    expect(later.get('t')?.remoteAgent).toBe('alice');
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
