import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CreationPlacementSnapshot, SHOWN_BEHIND_MAX_MS, creationPlacementSourceVersion } from '../../src/core/CreationPlacementSnapshot.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { buildTreePut, buildTreeTombstone, foldTreeState, type UnionEntry } from '../../src/core/ChiefOfStaffStore.js';
const turn = () => new Promise<void>(resolve => setImmediate(resolve));
/** A record of places as the journal keeps it: every write gives it another version. */
function record() {
  const entries: UnionEntry[] = [];
  let clock = 0, fails = false, enabled = true, now = 0;
  const write = (build: ReturnType<typeof buildTreePut>) => {
    const hlc = { physical: ++clock, logical: 0, node: 'm_a' };
    entries.push({ data: { ...build(hlc, 'm_a')!, hlc }, origin: 'm_a' });
  };
  const cache = new CreationPlacementSnapshot({ enabled: () => enabled, version: () => `v${entries.length}`, load: () => (fails ? null : entries.slice()), now: () => now });
  const places = () => new Map([...foldTreeState(entries)].map(([key, node]) => [key, node.parentConversationKey]));
  return { cache, places, shown: () => cache.shown(places), put: (chat: string, parent: string | null) => write(buildTreePut(chat, parent)),
    takeBack: (chat: string) => write(buildTreeTombstone(chat, '2026-01-01T00:00:00.000Z')),
    fail: () => { fails = true; }, off: () => { enabled = false; }, later: (ms: number) => { now += ms; } };
}

describe('complete creation placement snapshot', () => {
  it('never invokes a complete loader on the HTTP read, caches unchanged sources and invalidates pending writes', async () => {
    let version = 'v1'; const load = vi.fn(() => []);
    const cache = new CreationPlacementSnapshot({ enabled: () => true, version: () => version, load, now: () => 0 });
    expect(cache.get().complete).toBe(false); expect(load).not.toHaveBeenCalled();
    await turn(); expect(cache.get().complete).toBe(true); expect(load).toHaveBeenCalledTimes(1);
    cache.get(); expect(load).toHaveBeenCalledTimes(1);
    version = 'pending-v2'; expect(cache.get().complete).toBe(false);
    await turn(); expect(cache.get().version).toBe('pending-v2'); expect(load).toHaveBeenCalledTimes(2);
  });
  it('a refresh (the Chief tick) with an unchanged source does not read again; a changed source does', async () => {
    let version = 'v1'; const load = vi.fn(() => []);
    const cache = new CreationPlacementSnapshot({ enabled: () => true, version: () => version, load, now: () => 0 });
    cache.refresh(); await turn(); expect(load).toHaveBeenCalledTimes(1);
    cache.refresh(); await turn(); expect(load).toHaveBeenCalledTimes(1); expect(cache.get().complete).toBe(true);
    version = 'v2'; cache.refresh(); await turn(); expect(load).toHaveBeenCalledTimes(2); expect(cache.get().version).toBe('v2');
  });
  it('does not publish a view when the source changed during complete read, and existing cadence can retry failure', async () => {
    let version = 'v1'; let fail = true;
    const cache = new CreationPlacementSnapshot({ enabled: () => true, version: () => version, load: () => { if (fail) { version = 'v2'; return null; } return []; }, now: () => 0 });
    cache.get(); await turn(); expect(cache.get().complete).toBe(false); await turn();
    fail = false; cache.refresh(); await turn(); expect(cache.get().complete).toBe(true);
  });
  it('configuration-off is unavailable, even after a complete cached empty tree', async () => {
    let enabled = true;
    const cache = new CreationPlacementSnapshot({ enabled: () => enabled, version: () => 'v1', load: () => [], now: () => 0 });
    cache.refresh(); await turn(); expect(cache.get().complete).toBe(true);
    enabled = false; expect(cache.get().complete).toBe(false);
  });
  it('a stable unflushed placement queue cannot publish a complete durable snapshot', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'creation-pending-'));
    try {
      let highWaterSeq = 1;
      const version = () => creationPlacementSourceVersion(dir, [{ kind: 'chief-of-staff-record', lastSeq: 2, highWaterSeq }]);
      const load = vi.fn(() => []);
      const cache = new CreationPlacementSnapshot({ enabled: () => true, version, load, now: () => 0 });
      cache.get(); await turn();
      expect(cache.get().complete).toBe(false); expect(load).not.toHaveBeenCalled();
      highWaterSeq = 2; cache.get(); await turn(); expect(cache.get().complete).toBe(true);
    } finally { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'test-creation-pending' }); }
  });
  it('a list keeps the places after a write, a moved chat at its new one, while a decision is told unknown', async () => {
    const r = record(); r.put('telegram:2', 'telegram:1'); r.put('telegram:3', 'telegram:1'); r.put('telegram:4', 'telegram:1');
    r.cache.refresh(); await turn();
    const before = r.shown().version;
    r.put('telegram:3', 'telegram:9'); r.takeBack('telegram:4');
    expect(r.cache.get().complete).toBe(false);
    const shown = r.shown();
    expect([shown.complete, [...shown.parents]]).toEqual([true, [['telegram:2', 'telegram:1'], ['telegram:3', 'telegram:9']]]);
    expect(shown.version).not.toBe(before);
    await turn();
    expect(r.shown()).toBe(r.cache.get()); expect(r.cache.get().complete).toBe(true);
  });
  it('a write that moves no chat leaves the shown view and its version as they are', async () => {
    const r = record(); r.put('telegram:2', 'telegram:1'); r.cache.refresh(); await turn();
    const before = r.shown(); r.put('telegram:2', 'telegram:1');
    expect(r.shown()).toBe(before);
  });
  it('a failed read, a minute without a new one, or the Chief of Staff off: a list is told unknown too', async () => {
    const failed = record(); failed.put('telegram:2', 'telegram:1'); failed.cache.refresh(); await turn();
    failed.fail(); failed.put('telegram:3', 'telegram:1');
    expect(failed.shown().complete).toBe(true); await turn(); expect(failed.shown().complete).toBe(false);
    const late = record(); late.put('telegram:2', 'telegram:1'); late.cache.refresh(); await turn();
    late.put('telegram:3', 'telegram:1'); expect(late.shown().complete).toBe(true);
    late.later(SHOWN_BEHIND_MAX_MS + 1); expect(late.shown().complete).toBe(false);
    const off = record(); off.put('telegram:2', 'telegram:1'); off.cache.refresh(); await turn();
    off.off(); expect(off.shown().complete).toBe(false);
  });
  it('strict source identity notices new peers and archived Chief files but ignores unrelated streams', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'creation-source-version-'));
    try {
      const root = path.join(dir, 'state', 'coherence-journal'); fs.mkdirSync(root, { recursive: true });
      const initial = creationPlacementSourceVersion(dir, []);
      fs.writeFileSync(path.join(root, 'local.app-conversation-event.jsonl'), '{}');
      expect(creationPlacementSourceVersion(dir, [])).toBe(initial);
      fs.mkdirSync(path.join(root, 'peers'));
      fs.writeFileSync(path.join(root, 'peers', 'peer.chief-of-staff-record.1.jsonl'), '{}');
      expect(creationPlacementSourceVersion(dir, [])).not.toBe(initial);
      expect(creationPlacementSourceVersion(dir, [{ kind: 'chief-of-staff-record', lastSeq: 1 }])).not.toBe(creationPlacementSourceVersion(dir, []));
    } finally { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'test-creation-placement-source' }); }
  });
});
