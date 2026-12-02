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
    l.close(); store.close();
  });

  it('no store is no rollout, never an error', () => {
    expect(new MomentumRolloutLookup(fs.mkdtempSync(path.join(os.tmpdir(), 'pm-rl-'))).latestRolloutPath('7', 0, 'x')).toBeNull();
  });
});
