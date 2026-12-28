import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { InboundDeliveryStore } from '../../src/core/InboundDeliveryStore.js';
import { MomentumRolloutLookup } from '../../src/core/MomentumRolloutLookup.js';

/** How the database answers the very query the lookup runs. */
function planOf(l: MomentumRolloutLookup): string {
  l.latestRolloutPath('7', 0, 'echo-x');
  const db = (l as unknown as { db: Database.Database }).db;
  const prepare = db.prepare;
  let asked = '';
  db.prepare = ((sql: string) => { asked = sql; return prepare.call(db, sql); }) as typeof db.prepare;
  l.latestRolloutPath('7', 0, 'echo-x');
  db.prepare = prepare;
  return (db.prepare(`EXPLAIN QUERY PLAN ${asked}`).all('7', 'echo-x', 0) as Array<{ detail: string }>).map((r) => r.detail).join('; ');
}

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
    expect(planOf(l)).toContain('conversation_id=? AND incarnation=?');
    expect(planOf(l)).not.toContain('TEMP B-TREE');
    l.close(); store.close();
  });

  it('a store from before the index gets it when it is opened, and gives the same rollout', () => {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-rl-'));
    let store = InboundDeliveryStore.open(stateDir);
    store.prepare({ conversationId: '7', deliveryId: 'a', incarnation: 'echo-x', framework: 'codex-cli', envelope: 'x', hmacKey: 'k' });
    store.bindRolloutBaseline('7', 'a', '/tmp/rollout-a.jsonl', 'rid-a', 0);
    store.close();
    const old = new Database(path.join(stateDir, 'state', 'inbound-delivery.sqlite'));
    old.exec('DROP INDEX IF EXISTS idx_inbound_delivery_newest');
    old.close();
    store = InboundDeliveryStore.open(stateDir);
    const l = new MomentumRolloutLookup(stateDir);
    expect(l.latestRolloutPath('7', 0, 'echo-x')).toBe('/tmp/rollout-a.jsonl');
    expect(planOf(l)).toContain('conversation_id=? AND incarnation=?');
    l.close(); store.close();
  });

  it('no store is no rollout, never an error', () => {
    expect(new MomentumRolloutLookup(fs.mkdtempSync(path.join(os.tmpdir(), 'pm-rl-'))).latestRolloutPath('7', 0, 'x')).toBeNull();
  });
});
