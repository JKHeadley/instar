import fs from 'node:fs';
import { it, expect, describe } from 'vitest';
import { isPeerUrlAllowedForCredentials } from '../../src/server/peerUrlGuard.js';
import { graphPeerUrlAllowlist, ConversationGraphDefault } from '../../src/server/ConversationGraphDefault.js';

describe('graph-peer-url-allowlist wiring', () => {
  it('reads multiMachine.peerUrlAllowlist from the loaded config, keeping any existing suffixes', () => {
    expect(graphPeerUrlAllowlist({})).toBeUndefined();
    expect(graphPeerUrlAllowlist({ multiMachine: {} })).toBeUndefined();
    expect(graphPeerUrlAllowlist({ multiMachine: { peerUrlAllowlist: ['corp.example', 'tail064b16.ts.net'] } })).toEqual(['corp.example', 'tail064b16.ts.net']);
    expect(graphPeerUrlAllowlist({ multiMachine: { peerUrlAllowlist: 'tail064b16.ts.net' } })).toBeUndefined();
    expect(graphPeerUrlAllowlist({ multiMachine: { peerUrlAllowlist: [1] } })).toBeUndefined();
  });

  it('a pre-existing suffix distinct from ours reaches the guard exactly as configured', () => {
    const list = graphPeerUrlAllowlist({ multiMachine: { peerUrlAllowlist: ['corp.example'] } });
    expect(isPeerUrlAllowedForCredentials({ url: 'https://m.corp.example', kind: 'cloudflare' }, list).ok).toBe(true);
    expect(isPeerUrlAllowedForCredentials({ url: 'https://m5.tail064b16.ts.net:8443', kind: 'cloudflare' }, list).ok).toBe(false);
  });

  it('server start-up passes the helper, read per call, into the graph default', () => {
    const source = fs.readFileSync('src/commands/server.ts', 'utf8');
    expect(source).toContain('new ConversationGraphDefault({peerUrlAllowlist:()=>graphPeerUrlAllowlist(config),');
    const graph = fs.readFileSync('src/server/ConversationGraphDefault.ts', 'utf8');
    expect(graph).toContain('ConversationGraphReplicationRuntime.open({...native,...(this.options.peerUrlAllowlist?{peerUrlAllowlist:()=>this.options.peerUrlAllowlist?.()}:{}),');
  });

  it('the guard accepts only our tailnet suffix, only over https', () => {
    const ours = ['tail064b16.ts.net'];
    expect(isPeerUrlAllowedForCredentials({ url: 'https://m5.tail064b16.ts.net:8443', kind: 'cloudflare' }, ours).ok).toBe(true);
    expect(isPeerUrlAllowedForCredentials({ url: 'https://m5.tail064b16.ts.net:8443', kind: 'cloudflare' }).ok).toBe(false);
    expect(isPeerUrlAllowedForCredentials({ url: 'https://x.tailother9.ts.net', kind: 'cloudflare' }, ours).ok).toBe(false);
    expect(isPeerUrlAllowedForCredentials({ url: 'https://xtail064b16.ts.net', kind: 'cloudflare' }, ours).ok).toBe(false);
    expect(isPeerUrlAllowedForCredentials({ url: 'http://m5.tail064b16.ts.net', kind: 'cloudflare' }, ours).ok).toBe(false);
  });
});

describe('member-loss planning on its own probe (part two, items 5-6)', () => {
  const planning = (outcomes: Map<string, string>, roster: string[] = ['L', 'A', 'B']) => {
    const fake = Object.create(ConversationGraphDefault.prototype) as Record<string, unknown>;
    fake.native = { identity: { loadIdentity: () => ({ machineId: 'L' }) } };
    fake.roster = () => roster.map((machineId) => ({ machineId }));
    fake.publication = () => ({});
    fake.custodyAuthorityValue = {};
    fake.synchronizeFrontiers = async () => outcomes;
    fake.frontier = () => ({ assertNoForeignNegativeEvidence: () => undefined });
    return (removed: string[]) => (ConversationGraphDefault.prototype.assertMemberLossPlanningFresh as (r: string[]) => Promise<void>).call(fake, removed);
  };
  it('refuses when a KEPT machine was policy-blocked while removing another', async () => {
    await expect(planning(new Map([['A', 'unavailable'], ['B', 'policy-blocked']]))(['A'])).rejects.toThrow('graph-loss-planning-route-not-allowed');
  });
  it('refuses a removal target with no probe result, or no candidate', async () => {
    await expect(planning(new Map([['B', 'answered']]))(['A'])).rejects.toThrow('graph-loss-planning-target-unprobed');
    await expect(planning(new Map([['A', 'no-candidates']]))(['A'])).rejects.toThrow('graph-loss-planning-target-unprobed');
  });
  it('does not call a removal target unprobed when the loss already revoked it (outside the roster), or when it is this machine', async () => {
    // execution/resume: the native step revoked A first, so A left roster() and has no probe result
    await expect(planning(new Map([['B', 'answered']]), ['L', 'B'])(['A'])).resolves.toBeUndefined();
    // removing this machine is left to planning's own roster check (member-loss-plan-roster-invalid)
    await expect(planning(new Map([['A', 'answered'], ['B', 'answered']]))(['L'])).resolves.toBeUndefined();
  });
  it('passes when every probed machine answered or was only unreachable', async () => {
    await expect(planning(new Map([['A', 'unavailable'], ['B', 'answered']]))(['A'])).resolves.toBeUndefined();
  });
});
