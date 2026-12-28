import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { InboundDeliveryStore } from '../../src/core/InboundDeliveryStore.js';
import { MomentumRolloutLookup } from '../../src/core/MomentumRolloutLookup.js';

describe('MomentumRolloutLookup', () => {
  it('reads the rollout of the newest delivery to this session, bound since it started, from the real store', () => {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-rl-'));
    let now = 1_000;
    const store = InboundDeliveryStore.open(stateDir, { now: () => now });
    store.prepare({ conversationId: '7', deliveryId: 'a', incarnation: 'echo-x', framework: 'codex-cli', envelope: 'x', hmacKey: 'k' });
    now = 2_000;
    expect(store.bindRolloutBaseline('7', 'a', '/tmp/rollout-a.jsonl', 'rid-a', 0)).toBe(true);
    const l = new MomentumRolloutLookup(stateDir);
    // The spawn delivery was created before the session started (1,500) but bound after it: found.
    expect(l.latestRolloutPath('7', 1_500, 'echo-x')).toBe('/tmp/rollout-a.jsonl');
    expect(l.latestRolloutPath('7', 1_500, 'other')).toBeNull();
    expect(l.latestRolloutPath('7', 2_500, 'echo-x')).toBeNull();
    expect(l.latestRolloutPath('8', 0, 'echo-x')).toBeNull();
    // It walks back from the newest row and stops at the first match, instead of reading and sorting the whole conversation.
    const db = (l as unknown as { db: import('better-sqlite3').Database }).db;
    const prepare = db.prepare;
    let asked = '';
    db.prepare = ((sql: string) => { asked = sql; return prepare.call(db, sql); }) as typeof db.prepare;
    now = 3_000;
    store.prepare({ conversationId: '7', deliveryId: 'b', incarnation: 'echo-x', framework: 'codex-cli', envelope: 'y', hmacKey: 'k' });
    expect(store.bindRolloutBaseline('7', 'b', '/tmp/rollout-b.jsonl', 'rid-b', 0)).toBe(true);
    expect(l.latestRolloutPath('7', 1_500, 'echo-x')).toBe('/tmp/rollout-b.jsonl');
    db.prepare = prepare;
    const plan = (db.prepare(`EXPLAIN QUERY PLAN ${asked}`).all('7', 'echo-x', 0) as Array<{ detail: string }>).map((r) => r.detail).join('; ');
    expect(plan).toContain('conversation_id=?');
    expect(plan).not.toContain('TEMP B-TREE');
    l.close(); store.close();
  });

  it('no store is no rollout, never an error', () => {
    expect(new MomentumRolloutLookup(fs.mkdtempSync(path.join(os.tmpdir(), 'pm-rl-'))).latestRolloutPath('7', 0, 'x')).toBeNull();
  });
});
