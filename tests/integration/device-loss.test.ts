import { it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { OwnerRecordSync } from '../../src/core/ownerRecordSync.js';
import { OwnerRecordStore } from '../../src/core/ownerRecordStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'loss-sync-'));
afterEach(() => SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/integration/device-loss.test.ts:cleanup' }));

it('a returning peer learns both events in order and confirms on its next signed pull', async () => {
  const source = '../../src/core/deviceLoss.js';
  const { DeviceLoss } = await import(source);
  const nodes = new Map<string, OwnerRecordSync>();
  const received: unknown[] = [];
  function add(id: string, peer: string) {
    const instarDir = path.join(root, id);
    const loss = new DeviceLoss(instarDir);
    const store = new OwnerRecordStore({ instarDir, agentId: 'example', self: () => null,
      registeredKey: () => null, verifyFirstOwnerProof: () => false });
    store.load();
    const sync = new OwnerRecordSync({
      ...{ deviceLoss: loss }, store, agentId: 'example', selfMachineId: () => id, peers: () => [peer],
      isLeaseHolder: () => false, splitBrain: () => false, degrade: () => {},
      send: async (to, cmd) => {
        const other = nodes.get(to);
        if (!other) return { ok: false };
        if (cmd.type === 'owner-record-pull') return { ok: true, result: other.handlePull(id, cmd) };
        received.push(cmd);
        return { ok: true, result: other.handlePush(id, cmd) };
      },
    });
    nodes.set(id, sync);
    return { loss, sync };
  }
  const a = add('a', 'b');
  a.loss.change('report', () => true);
  await (a.sync as any).pushDeviceNotices();
  a.loss.change('withdraw', () => true);
  expect(a.loss.pending(['b'])).toEqual(['b']);
  const b = add('b', 'a');
  await b.sync.tick();
  expect(received).toEqual([{ type: 'owner-record-push', entries: [], deviceNotices: a.loss.history() }]);
  expect(b.loss.received('a')).toBeTruthy();
  expect(b.loss.history()).toEqual([]);
  expect(a.loss.pending(['b'])).toEqual(['b']);
  await b.sync.tick();
  expect(a.loss.pending(['b'])).toEqual([]);
  expect(received).toHaveLength(1);
  expect(b.sync.handlePush('guest', received[0] as never).ok).toBe(false);
  expect(b.loss.received('guest')).toBeUndefined();
});
