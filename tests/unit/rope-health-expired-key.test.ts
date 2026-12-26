/**
 * The daily digest about the machines' connections: a key that has expired is not a key that expires in 0 days,
 * and it does not hide the next one that can still be renewed in time.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RopeHealthMonitor } from '../../src/monitoring/RopeHealthMonitor.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const NOW = Date.parse('2026-12-02T12:00:00Z');
const folders: string[] = [];
afterEach(() => { for (const folder of folders.splice(0)) SafeFsExecutor.safeRmSync(folder, { recursive: true, force: true, operation: 'tests/unit/rope-health-expired-key.test.ts' }); });

/** What the digest and the status say when this machine's key and those of its peers end in so many days. */
async function read(self: number, ...peers: number[]) {
  const folder = mkdtempSync(path.join(os.tmpdir(), 'rope-key-')); folders.push(folder);
  const ends = (days: number) => ({ KeyExpiry: new Date(NOW + days * 86_400_000).toISOString() });
  const monitor = new RopeHealthMonitor({
    snapshot: () => [], selfMachineId: 'example', listPeers: () => [], readHeartbeatAtMs: () => null, raiseAttention: () => undefined,
    execTailscaleStatusJson: async () => JSON.stringify({ BackendState: 'Running', Self: ends(self), Peer: Object.fromEntries(peers.map((days, i) => [`k${i}`, ends(days)])) }),
    stateFilePath: path.join(folder, 'state', 'rope-health.json'), now: () => NOW,
  }, { keyExpiryCheckIntervalMs: 0, writeDebounceMs: 0 });
  monitor.evaluate();
  for (let turn = 0; turn < 50 && !monitor.status().keyExpiry.available; turn++) await new Promise((resolve) => setImmediate(resolve));
  const { digest, keyExpiry } = monitor.status();
  return { digest, keyExpiry };
}

describe('an expired key in the digest', () => {
  it('a peer that has been gone for 87 days is not reported every day', async () => {
    const { digest, keyExpiry } = await read(200, -86.8);
    expect(digest).toBeNull();
    expect(keyExpiry.warn).toBe(false);
    expect(keyExpiry.soonest!.inDays).toBe(200);
  });

  it('it does not hide the peer whose key expires next week', async () => {
    const { digest } = await read(200, -86.8, 7.5);
    expect(digest).toBe('A Tailscale key (a peer machine) expires in 7 days — re-authenticate before it drops the rope.');
  });

  it('a peer key of the last days is called expired, beside the next one', async () => {
    const { digest, keyExpiry } = await read(5.5, -3.2, -60);
    expect(digest).toBe('A Tailscale key (a peer machine) expired 3 days ago — re-authenticate to bring its rope back.'
      + ' A Tailscale key (this machine) expires in 5 days — re-authenticate before it drops the rope.');
    expect(keyExpiry.expired!.inDays).toBe(-3.2);
  });

  it("this machine's own expired key stays in the digest, however old", async () => {
    expect((await read(-0.5, -0.2, 200)).digest).toContain('(this machine) expired less than a day ago');
    expect((await read(-86.8, -1.5, 200)).digest).toContain('(this machine) expired 86 days ago');
  });
});

describe('what stays', () => {
  it('a key that expires soon is announced, one far away is not', async () => {
    expect((await read(200, 13.9)).digest).toBe('A Tailscale key (a peer machine) expires in 13 days — re-authenticate before it drops the rope.');
    expect((await read(200, 14.1)).digest).toBeNull();
  });
});
