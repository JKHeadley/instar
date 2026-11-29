/**
 * The operator's extra trusted https hosts (`multiMachine.peerUrlAllowlist`) reach the
 * peer checks that used to ignore them: attribution fan-out, job triage pool reads,
 * machine maintenance pool reads, the desktop peer gate and its rope fetch, job
 * coverage and portable job sync. Without the allowlist each still refuses the same
 * address, so nothing widens for an agent that has not configured one.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { PeerFanout } from '../../src/core/attribution/peerFanout.js';
import { createJobTriagePoolFetcher } from '../../src/server/jobTriageRoutes.js';
import { fetchMaintenancePool } from '../../src/server/machineMaintenancePool.js';
import { desktopPeerUrlAllowed } from '../../src/server/DesktopPeerUrlGate.js';
import { fetchDesktopPeerOverRopes } from '../../src/server/desktopPeerRopeFetch.js';
import { JobCoverageMonitor } from '../../src/core/JobCoverageMonitor.js';
import { JobCoverageStore } from '../../src/core/JobCoverage.js';
import { JobPortableSync } from '../../src/core/JobPortableSync.js';

// An https host outside the built-in patterns: refused by default, admitted when the operator lists it.
const ALLOWED_HOST = 'peer.operator-example.org';
const URL_ = `https://${ALLOWED_HOST}`;
const ALLOW = ['operator-example.org'];
const ok = () => Response.json({ ok: true });

describe('attribution peer fan-out', () => {
  const ask = (allow?: readonly string[]) => {
    const fetchImpl = vi.fn(async () => ok());
    const fanout = new PeerFanout({ peers: () => [{ machineId: 'm-1', url: URL_, kind: 'last-known-url' }], authToken: () => 't', fetchImpl: fetchImpl as never, peerUrlAllowlist: () => allow });
    return { fetchImpl, answers: fanout.getAll('/attribution/find?scope=local') };
  };
  it('asks an operator-allowed https peer', async () => {
    const { fetchImpl, answers } = ask(ALLOW);
    expect((await answers)[0]).toMatchObject({ machine: 'm-1', answered: true });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });
  it('still refuses it without the allowlist, without dialling', async () => {
    const { fetchImpl, answers } = ask(undefined);
    expect(await answers).toEqual([{ machine: 'm-1', answered: false }]);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('job triage pool reads', () => {
  const read = (allow?: readonly string[]) => {
    const fetchPeer = vi.fn(async () => Response.json({ cooldowns: {}, sessions: [] }));
    return { fetchPeer, result: createJobTriagePoolFetcher({ resolvePeerUrls: () => [{ machineId: 'm-1', url: URL_ }], authToken: 't', fetchPeer, peerUrlAllowlist: () => allow })('/jobs/triage') };
  };
  it('reads an operator-allowed https peer', async () => {
    const { fetchPeer, result } = read(ALLOW);
    expect((await result).failed).toEqual([]);
    expect(fetchPeer).toHaveBeenCalledOnce();
  });
  it('still rejects it without the allowlist', async () => {
    const { fetchPeer, result } = read(undefined);
    expect((await result).failed).toEqual([{ machineId: 'm-1', reason: 'url-rejected' }]);
    expect(fetchPeer).not.toHaveBeenCalled();
  });
});

describe('machine maintenance pool reads', () => {
  const read = (allow?: readonly string[]) => {
    const fetchPeer = vi.fn(async () => Response.json({ machine: 'm-1' }));
    return { fetchPeer, result: fetchMaintenancePool({ peers: [{ machineId: 'm-1', url: URL_, kind: 'last-known-url' }], authToken: 't', fetchPeer, peerUrlAllowlist: allow }, 'status') };
  };
  it('reads an operator-allowed https peer', async () => {
    const { fetchPeer, result } = read(ALLOW);
    expect((await result).failed).toEqual([]);
    expect(fetchPeer).toHaveBeenCalledOnce();
  });
  it('still rejects it without the allowlist', async () => {
    const { fetchPeer, result } = read(undefined);
    expect((await result).failed).toEqual([{ machineId: 'm-1', reason: 'url-rejected' }]);
    expect(fetchPeer).not.toHaveBeenCalled();
  });
});

describe('desktop peer gate and rope fetch', () => {
  const noTailnet = async () => { throw new Error('no daemon'); };
  it('the gate admits an operator-allowed https peer and refuses it without the list', async () => {
    expect(await desktopPeerUrlAllowed({ url: `${URL_}/`, kind: 'last-known-url' }, noTailnet, ALLOW)).toBe(true);
    expect(await desktopPeerUrlAllowed({ url: `${URL_}/`, kind: 'last-known-url' }, noTailnet)).toBe(false);
  });
  it('the rope fetch passes the list to its default gate', async () => {
    const send = (allow?: readonly string[]) => {
      const fetchImpl = vi.fn(async () => ok());
      const run = fetchDesktopPeerOverRopes({
        machineId: `m_${'e'.repeat(32)}`, ropes: [{ url: URL_, kind: 'last-known-url' }], path: '/api/desktop/setup',
        init: { method: 'POST', body: '{}', redirect: 'manual' }, budgetMs: 2_000, connectCheckCapMs: 500,
        fetchImpl: fetchImpl as never, connectCheck: async () => true, peerUrlAllowlist: allow,
      });
      return { fetchImpl, run };
    };
    const allowed = send(ALLOW);
    expect((await allowed.run).rope.url).toBe(URL_);
    const refused = send(undefined);
    await expect(refused.run).rejects.toThrow();
    expect(refused.fetchImpl).not.toHaveBeenCalled();
  });
});

const PEER_ID = `m_${'f'.repeat(32)}`;
const SELF_ID = `m_${'a'.repeat(32)}`;
const tempState = () => fs.mkdtempSync(path.join(os.tmpdir(), 'peer-allowlist-'));
// A registry with one active peer. Past the URL check, the peer key is missing, so a run that got
// through the check stops at the very next step with a different, recognisable reason.
const identityManager = {
  loadIdentity: () => ({ machineId: SELF_ID }),
  loadRegistry: () => ({ machines: { [PEER_ID]: { status: 'active', revokedAt: null } } }),
  getSigningPublicKeyPem: () => null,
  loadRemoteIdentity: () => { throw new Error('past-the-url-check'); },
} as never;

describe('job coverage', () => {
  const pollReason = async (allow?: readonly string[]) => {
    const stateDir = tempState();
    const monitor = new JobCoverageMonitor({
      stateDir, jobsFile: path.join(stateDir, 'jobs.json'), projectDir: stateDir, port: 1, authToken: 't', identityManager,
      isAwake: () => true, peerUrls: () => [{ machineId: PEER_ID, url: URL_, kind: 'last-known-url' }],
      peerUrlAllowlist: () => allow, alert: async () => {}, now: () => 1_000,
    });
    await monitor.poll();
    return new JobCoverageStore(stateDir).read()[PEER_ID]?.error;
  };
  it('gets past the URL check for an operator-allowed https peer', async () => {
    expect(await pollReason(ALLOW)).toBe('identity-unverifiable');
  });
  it('still refuses it without the allowlist', async () => {
    expect(await pollReason(undefined)).toBe('url-refused');
  });
});

describe('portable job sync', () => {
  const pull = (allow?: readonly string[]) => {
    const stateDir = tempState();
    const sync = new JobPortableSync({ stateDir, projectDir: stateDir, identityManager, authToken: 't', peerUrlAllowlist: () => allow });
    return sync.pollPeer({ machineId: PEER_ID, url: URL_, kind: 'last-known-url' },
      { slug: 'data-scout', schedule: '0 9 * * *', enabled: true, portable: true } as never, `00000000000a:${'a'.repeat(64)}`);
  };
  it('gets past the URL check for an operator-allowed https peer', async () => {
    await expect(pull(ALLOW)).rejects.toThrow('past-the-url-check');
  });
  it('still refuses it without the allowlist', async () => {
    await expect(pull(undefined)).rejects.toThrow('url-refused');
  });
});

describe('production wiring', () => {
  // Every construction site hands the live config value through; a missed site silently keeps the old refusal.
  const src = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf-8');
  const LIST = /\(\w+\.config\.multiMachine as \{ peerUrlAllowlist\?: string\[\] \} \| undefined\)\?\.peerUrlAllowlist|\(config\.multiMachine as \{ peerUrlAllowlist\?: string\[\] \} \| undefined\)\?\.peerUrlAllowlist/;
  // The match must be the object property itself (`peerUrlAllowlist: ...`), so an unrelated read of the setting nearby cannot satisfy it.
  const PROP = new RegExp(`peerUrlAllowlist: (?:\\(\\) => )?(?:${LIST.source})`);
  const near = (text: string, anchor: string, span = 900) => { const at = text.indexOf(anchor); expect(at, anchor).toBeGreaterThan(-1); expect(text.indexOf(anchor, at + 1), `${anchor} appears once`).toBe(-1); return text.slice(at, at + span); };
  it('routes.ts passes it to job portable sync, job coverage and the maintenance pool', () => {
    const routes = src('src/server/routes.ts');
    for (const anchor of ['new JobPortableSync({', 'new JobCoverageMonitor({', 'fetchMaintenancePool({']) expect(near(routes, anchor)).toMatch(PROP);
  });
  it('AgentServer.ts passes it to job triage, the desktop broker, both desktop calls and attribution', () => {
    const server = src('src/server/AgentServer.ts');
    for (const anchor of ['createJobTriagePoolFetcher({', 'new DesktopMeshBroker({', "path: '/api/desktop/setup'", "path: '/api/desktop/availability'", 'return new AttributionRuntime({']) expect(near(server, anchor, 1600)).toMatch(PROP);
  });
  it('the attribution runtime and desktop broker forward it', () => {
    expect(src('src/core/attribution/attributionRuntime.ts')).toMatch(/peerUrlAllowlist: deps\.peerUrlAllowlist/);
    expect(src('src/server/DesktopMeshBroker.ts')).toMatch(/peerUrlAllowlist: this\.d\.peerUrlAllowlist\?\.\(\)/);
  });
  it('job coverage and portable sync apply it at their peer checks', () => {
    expect(src('src/core/JobCoverageMonitor.ts')).toMatch(/isPeerUrlAllowedForCredentials\(\{ url: peer\.url, kind: peer\.kind \}, this\.options\.peerUrlAllowlist\?\.\(\)\)/);
    expect(src('src/core/JobPortableSync.ts')).toMatch(/isPeerUrlAllowedForCredentials\(\{ url: peer\.url, kind: peer\.kind \}, this\.options\.peerUrlAllowlist\?\.\(\)\)/);
  });
});
