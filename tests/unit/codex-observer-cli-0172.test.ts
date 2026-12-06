import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { CodexDeliveryObserver } from '../../src/core/CodexDeliveryObserver.js';
import { InboundDeliveryStore } from '../../src/core/InboundDeliveryStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

// Codex CLI 0.172.0 writes two record types the observer did not know:
// a top-level `token_usage_record` on every turn and a developer-role
// `additional_tools` response item once per session. From 4 Dec 2026 17:29 PT
// every rollout stopped at its first such record, every delivery waited out its
// deadline, and each sweep still reported success. The fixture is a real
// 0.172.0 first turn with all message text replaced.
const KEY = 'cd'.repeat(32);
const SAMPLE = path.join(path.dirname(fileURLToPath(import.meta.url)), '../fixtures/codex-rollouts/cli-0.172.0-first-turn.jsonl');
let dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'codex-observer-cli-0172 cleanup' });
  dirs = [];
});

function dispatchedRollout(rolloutId: string, envelope: string) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-observer-0172-'));
  dirs.push(dir);
  const rollout = path.join(dir, 'rollout.jsonl');
  const [meta, ...rest] = fs.readFileSync(SAMPLE, 'utf8').trimEnd().split('\n');
  fs.writeFileSync(rollout, meta.replace('__ROLLOUT_ID__', rolloutId) + '\n');
  const store = InboundDeliveryStore.openMemory({ now: () => 1_000 });
  store.prepare({ conversationId: 'c1', deliveryId: 'd1', incarnation: 'tmux-1', framework: 'codex-cli', envelope, hmacKey: KEY });
  expect(store.bindRolloutBaseline('c1', 'd1', rollout, rolloutId, fs.statSync(rollout).size)).toBe(true);
  store.transition('c1', 'd1', 'prepared', 'dispatch-armed');
  store.transition('c1', 'd1', 'dispatch-armed', 'dispatch-started');
  store.transition('c1', 'd1', 'dispatch-started', 'dispatched');
  const turn = rest.map((line) => line.replace('__ENVELOPE__', envelope)).join('\n') + '\n';
  return { store, rollout, turn };
}

function observerFor(f: ReturnType<typeof dispatchedRollout>, rolloutId: string, stalls: Array<{ rolloutId: string; reason: string }>) {
  return new CodexDeliveryObserver({
    store: f.store, hmacKey: KEY, resolveRolloutPath: () => f.rollout, resolveRolloutId: () => rolloutId,
    capturePane: () => null, now: () => 1_000, onRolloutStalled: (s) => stalls.push(s),
  });
}

describe('CodexDeliveryObserver on Codex CLI 0.172.0 rollouts', () => {
  it('reads a real 0.172.0 turn past token_usage_record and additional_tools to responded', async () => {
    const f = dispatchedRollout('thread-0172', 'inbound envelope 0172');
    expect(f.turn).toContain('"type":"token_usage_record"');
    expect(f.turn).toContain('"type":"additional_tools"');
    fs.appendFileSync(f.rollout, f.turn);
    const stalls: Array<{ rolloutId: string; reason: string }> = [];
    const observer = observerFor(f, 'thread-0172', stalls);
    await observer.sweep();
    expect(f.store.get('c1', 'd1')).toMatchObject({ transportState: 'consumed', transcriptState: 'responded' });
    expect(stalls).toEqual([]);
    expect(observer.status()).toMatchObject({ stalledRollouts: 0, lastStallReason: null });
  });

  it('raises a named stall alarm once per new record type instead of a silent success', async () => {
    const f = dispatchedRollout('thread-future', 'envelope behind a future record');
    const future = JSON.stringify({ type: 'future_usage_record', payload: { turn_id: 't' } }) + '\n';
    fs.appendFileSync(f.rollout, future + f.turn);
    const stalls: Array<{ rolloutId: string; reason: string }> = [];
    const observer = observerFor(f, 'thread-future', stalls);
    await observer.sweep();
    expect(f.store.get('c1', 'd1')).toMatchObject({ transcriptState: 'unknown' });
    expect(stalls).toEqual([{ rolloutId: 'thread-future', reason: 'unrecognized record future_usage_record' }]);
    expect(observer.status()).toMatchObject({ stalledRollouts: 1, lastStallReason: 'unrecognized record future_usage_record' });

  });

  it('names unrecognized response items and event messages in the alarm', async () => {
    for (const [record, reason] of [
      [{ type: 'response_item', payload: { type: 'future_item', role: 'developer' } }, 'unrecognized response_item future_item'],
      [{ type: 'event_msg', payload: { type: 'future_event' } }, 'unrecognized event_msg future_event'],
    ] as const) {
      const f = dispatchedRollout('thread-kinds', 'envelope');
      fs.appendFileSync(f.rollout, JSON.stringify(record) + '\n');
      const stalls: Array<{ rolloutId: string; reason: string }> = [];
      await observerFor(f, 'thread-kinds', stalls).sweep();
      expect(stalls).toEqual([{ rolloutId: 'thread-kinds', reason }]);
    }
  });
});
