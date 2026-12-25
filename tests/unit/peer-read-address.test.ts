/**
 * An address that may not receive this machine's token stops only the reads that send the token.
 * A signed read sends none, so a machine with such an address is still read, by the views and by the disk watcher.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createDiskSteward } from '../../src/monitoring/diskSteward/wiring.js';
import { installPoolRouteGet, peerReadAllowed, poolRouteGoesSigned } from '../../src/server/poolPeerFetch.js';
import { readPeerJobs } from '../../src/server/notificationPoolRead.js';
import type { DuePost } from '../../src/monitoring/DiskSteward.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const REFUSED = 'http://100.64.0.9:4042'; // plain http in the range where no token is ever sent
/** The files that read other machines through poolPeerFetch. */
const READERS = [
  'commands/server.ts',
  'core/ConversationUnreadService.ts',
  'core/JobCoverageMonitor.ts',
  'core/JobPortableSync.ts',
  'core/attribution/peerFanout.ts',
  'monitoring/diskSteward/peerRead.ts',
  'server/AgentServer.ts',
  'server/conversationGraphHistoryRoutes.ts',
  'server/desktopPeerRopeFetch.ts',
  'server/jobCostRoutes.ts',
  'server/jobTriageRoutes.ts',
  'server/machineMaintenancePool.ts',
  'server/maturationBoardRoutes.ts',
  'server/mobileConversationRoutes.ts',
  'server/mobileConversationSearchRoutes.ts',
  'server/mobileMediaHolderProxy.ts',
  'server/mobilePairingRoutes.ts',
  'server/mobileSlackHolderProxy.ts',
  'server/notificationPoolRead.ts',
  'server/notificationRoutes.ts',
  'server/poolFanOut.ts',
  'server/quotaPacingRoutes.ts',
  'server/routes.ts',
];
const folders: string[] = [];
afterEach(() => {
  installPoolRouteGet(null);
  vi.unstubAllGlobals();
  for (const p of folders.splice(0)) SafeFsExecutor.safeRmSync(p, { recursive: true, force: true, operation: 'tests/unit/peer-read-address.test.ts' });
});

const signedAnswer = (body: unknown) => async () => ({ ok: true, status: 200, result: { ok: true, status: 200, body: JSON.stringify(body) } });

describe('which machines may be read', () => {
  it('a refused address stops a read with the token, and only that', () => {
    const peer = { url: REFUSED, kind: 'tailscale' as const };
    expect(peerReadAllowed(peer, '/jobs')).toBe(false);
    expect(peerReadAllowed({ url: 'http://192.168.1.9:4042', kind: 'lan' }, '/jobs')).toBe(true);
    installPoolRouteGet(signedAnswer({}));
    expect(peerReadAllowed(peer, '/jobs')).toBe(true);
    expect(peerReadAllowed(peer, '/config')).toBe(false);
  });

  it('the job lists of such a machine are read signed, and without the signed mesh nothing is sent', async () => {
    const dial = vi.fn(); vi.stubGlobal('fetch', dial);
    const ctx = { config: { authToken: 'own-token' }, resolvePeerUrls: () => [{ machineId: 'm_peer', url: REFUSED, kind: 'tailscale' }] } as never;
    expect(await readPeerJobs(ctx)).toEqual({ jobs: [], unavailable: ['m_peer'] });
    installPoolRouteGet(signedAnswer({ jobs: [{ slug: 'nightly' }] }));
    expect(await readPeerJobs(ctx)).toEqual({ jobs: [{ slug: 'nightly', name: 'nightly', enabled: true, machineId: 'm_peer' }], unavailable: [] });
    expect(dial).not.toHaveBeenCalled();
  });

  it('no read that goes signed is stopped first by the address check for tokens', () => {
    installPoolRouteGet(signedAnswer({}));
    const stopped: string[] = [];
    for (const f of READERS) {
      const text = fs.readFileSync(new URL(`../../src/${f}`, import.meta.url), 'utf8');
      for (const m of text.matchAll(/poolPeerFetch\([^'`;]*?'(\/[^']+)'/g)) {
        // A command to another machine (method: …) always carries the token, so the check belongs in front of it.
        const isRead = !/method:/.test(text.slice(m.index, text.indexOf(';', m.index)));
        if (isRead && poolRouteGoesSigned(m[1]) && text.slice(0, m.index).split('\n').slice(-6).some((l) => l.includes('!isPeerUrlAllowedForCredentials(') && !l.includes('poolRouteGoesSigned('))) stopped.push(`${f}: ${m[1]}`);
      }
    }
    expect(stopped).toEqual([]);
  });
});

describe('the disk watcher', () => {
  async function lead(signedMesh: boolean, withAck: boolean) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'peer-address-')); folders.push(tmp);
    const due: DuePost = {
      postId: 'peer-low', machineId: 'm_peer', machineName: 'Peer', kind: 'alert', level: 'warn', critical: false,
      episodeStart: Date.now(), stage: 0, createdAt: Date.now(), free: 90 * 1024 ** 3, total: 900 * 1024 ** 3,
      change24h: null, daysToFloor: null, cleared: [], cacheReclaimableBytes: 0, reaperArmed: false,
      pruneEnabled: false, cleanupNotHelping: false, failures: 0, nextAttemptAt: 0,
    };
    if (signedMesh) installPoolRouteGet(signedAnswer({ machine: { id: 'm_peer' }, duePost: due }));
    const dial = vi.fn(); vi.stubGlobal('fetch', dial);
    const sent = vi.fn(async () => ({}));
    const signedAck = vi.fn(async () => ({ ok: true, result: { ok: true } }));
    const wired = createDiskSteward({
      readConfig: () => ({ diskSteward: { prune: { enabled: false } }, developmentAgent: false }),
      stateDir: path.join(tmp, '.instar'), agentHome: tmp, agentName: 'test', machineId: 'm_self', machineName: () => 'Self',
      isHolder: () => true, authToken: 'own-token', ...(withAck ? { signedAck } : {}),
      peers: () => [{ machineId: 'm_peer', url: REFUSED, kind: 'tailscale', allowed: false }],
      getTopicId: () => 123, setTopicId: () => {}, canCreateTopic: () => false, sendToTopic: sent,
    });
    try { await wired.steward.tick(); } finally { wired.steward.stop(); }
    return { dial, sent, signedAck };
  }

  it('sends the warning of a machine whose address may not receive the token, and sends it none', async () => {
    const r = await lead(true, true);
    expect(r.sent).toHaveBeenCalledTimes(1);
    expect(r.signedAck.mock.calls).toEqual([['m_peer', 'peer-low', 'posted']]);
    expect(r.dial).not.toHaveBeenCalled();
  });

  it('never falls back to the token for the acknowledgement', async () => {
    const r = await lead(true, false);
    expect(r.sent).toHaveBeenCalledTimes(1);
    expect(r.dial).not.toHaveBeenCalled();
  });

  it('CONTROL: without the signed mesh such a machine is not asked', async () => {
    const r = await lead(false, false);
    expect(r.sent).not.toHaveBeenCalled();
    expect(r.dial).not.toHaveBeenCalled();
  });
});
