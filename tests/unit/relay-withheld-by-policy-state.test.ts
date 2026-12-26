/**
 * The `withheld-by-policy` relay state (docs/specs/threadline-machine-local-pairing-policy.md,
 * "What the agent loses, and how it is shown"): on public `/threadline/health` `relay.state`, in the
 * agent-state union, and at every caller that branches on those states, so a withheld agent is never
 * treated as reachable or as an unknown outage. Both sides of each boundary.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { resolveRelayHealth } from '../../src/threadline/ThreadlineEndpoints.js';
import { resolveAgentRelayStatus, type AgentRelayStatus } from '../../src/threadline/agentRelayStatus.js';
import { buildChannelDefinitions } from '../../src/core/instarChannels.js';
import { createHttpRelayDiscoverer } from '../../src/threadline/mcp-http-client.js';
import { relayModel } from '../../dashboard/console/agents-model.js';

const fingerprint = 'a'.repeat(32);

afterEach(() => { vi.unstubAllGlobals(); });

describe('resolveRelayHealth: withheld-by-policy', () => {
  it('a non-standby client the policy withholds reads withheld-by-policy (recoverable), not a loss state', () => {
    const r = resolveRelayHealth(() => ({ connectionState: 'disconnected', lastEvent: { event: 'disconnected', ts: '2026-12-08T00:00:00Z', terminal: false }, withheldByPolicy: true }));
    expect(r.report).toEqual({ state: 'withheld-by-policy', recoverable: true });
    expect(r.status).toBe('degraded');
  });

  it('a standby that withholds is reported as standby (the agent state comes from the lease holder)', () => {
    const r = resolveRelayHealth(() => ({ connectionState: 'disconnected', lastEvent: null, standby: true, withheldByPolicy: true }));
    expect(r.report.state).toBe('standby');
  });

  it('a live connection is reported connected (the tick closes a mismatched socket within one tick)', () => {
    const r = resolveRelayHealth(() => ({ connectionState: 'connected', lastEvent: null, withheldByPolicy: true }));
    expect(r.report.state).toBe('connected');
  });

  it('without the flag, the existing states are unchanged', () => {
    expect(resolveRelayHealth(() => ({ connectionState: 'disconnected', lastEvent: null })).report.state).toBe('never-connected');
    expect(resolveRelayHealth(() => ({ connectionState: 'disconnected', lastEvent: null, withheldByPolicy: false })).report.state).toBe('never-connected');
  });

  it('the report carries only the enum value: no policy detail crosses the public route', () => {
    const r = resolveRelayHealth(() => ({ connectionState: 'disconnected', lastEvent: null, withheldByPolicy: true }));
    expect(Object.keys(r.report).sort()).toEqual(['recoverable', 'state']);
  });
});

describe('resolveAgentRelayStatus: the agent state union', () => {
  const base = { localConnected: false, localMachineId: 'mini', localName: 'Mini', fingerprint };

  it('the local lease holder withholding reads withheld-by-policy, naming this machine, without probing', async () => {
    const s = await resolveAgentRelayStatus({ ...base, localWithheldByPolicy: true, leaseHolderMachineId: 'mini', peers: [{ machineId: 'studio', url: 'https://studio.example' }], fetchHealth: async () => { throw new Error('must not probe'); } });
    expect(s.state).toBe('withheld-by-policy');
    expect(s.throughMachineId).toBe('mini');
  });

  it('a local withhold on a machine that is NOT the lease holder does not decide; the holder is probed', async () => {
    const s = await resolveAgentRelayStatus({ ...base, localWithheldByPolicy: true, leaseHolderMachineId: 'studio', peers: [{ machineId: 'studio', nickname: 'Studio', url: 'https://studio.example' }], fetchHealth: async () => ({ fingerprint, relay: { state: 'connected' } }) });
    expect(s.state).toBe('reachable');
    expect(s.throughMachine).toBe('Studio');
  });

  it('a verified lease-holder peer reporting withheld-by-policy reads withheld-by-policy, not unreachable or unknown', async () => {
    const s = await resolveAgentRelayStatus({ ...base, leaseHolderMachineId: 'm5', peers: [{ machineId: 'm5', nickname: 'M5', url: 'https://m5.example' }], fetchHealth: async () => ({ fingerprint, relay: { state: 'withheld-by-policy' } }) });
    expect(s.state).toBe('withheld-by-policy');
    expect(s.throughMachine).toBe('M5');
  });

  it('a withheld report from a peer that is not the lease holder is not taken', async () => {
    const s = await resolveAgentRelayStatus({ ...base, leaseHolderMachineId: 'studio', peers: [{ machineId: 'm5', url: 'https://m5.example' }], fetchHealth: async () => ({ fingerprint, relay: { state: 'withheld-by-policy' } }) });
    expect(s.state).toBe('unreachable');
  });

  it('a withheld report with the wrong identity is not trusted', async () => {
    const s = await resolveAgentRelayStatus({ ...base, peers: [{ machineId: 'm5', url: 'https://m5.example' }], fetchHealth: async () => ({ fingerprint: 'b'.repeat(32), relay: { state: 'withheld-by-policy' } }) });
    expect(s.state).toBe('unknown');
  });

  it('a live holder elsewhere wins over a withheld report', async () => {
    const s = await resolveAgentRelayStatus({ ...base, peers: [{ machineId: 'm5', url: 'https://m5.example' }, { machineId: 'studio', url: 'https://studio.example' }], fetchHealth: async (url: string) => ({ fingerprint, relay: { state: url.includes('studio') ? 'connected' : 'withheld-by-policy' } }) });
    expect(s.state).toBe('reachable');
    expect(s.throughMachineId).toBe('studio');
  });
});

describe('channel report when another machine holds the relay connection', () => {
  const agent: AgentRelayStatus = {
    state: 'reachable', throughMachine: 'Pine', throughMachineId: 'pine',
    reason: 'A peer holds the connection.',
    ifMachineAway: 'The relay pauses until another machine takes over.',
    peersChecked: 1, peersUnknown: 0,
  };
  const cases = [
    { local: { ready: true, connected: true }, sentence: "This machine's own server client is connected." },
    { local: { ready: false, connected: false }, sentence: "This machine's own server client is not connected." },
    { local: null, sentence: 'This machine has no server client at the moment.' },
  ];

  function probe(local: typeof cases[number]['local']) {
    const defs = buildChannelDefinitions({
      agentRelayStatus: async () => agent, relayStatus: () => local,
      mutualSshConstructed: () => false, mutualSshEnabled: () => false,
      peerHttp: async () => ({ reachable: false, haveCredential: false, detail: '' }),
    });
    return defs.find(d => d.id === 'threadline-relay')!.probe();
  }

  const original = 'Agent reachable through Pine; The relay pauses until another machine takes over.';
  it.each(cases)('adds the local status: $sentence', async ({ local, sentence }) => {
    expect((await probe(local)).detail).toBe(`${original} ${sentence}`);
  });

  it('keeps the agent verdict, direction, machine and absence warning in all three cases', async () => {
    for (const { local } of cases) {
      const result = await probe(local);
      expect(result.state).toBe('working');
      expect(result.direction).toBe('bidirectional');
      expect(result.detail.startsWith(original)).toBe(true);
    }
  });
});

describe('callers treat withheld as withheld', () => {
  const withheld: AgentRelayStatus = {
    state: 'withheld-by-policy', throughMachine: 'Mini', throughMachineId: 'mini',
    reason: 'The machine currently in charge does not hold the pairing keys, so it keeps the agent-to-agent relay closed on purpose.',
    ifMachineAway: 'The relay reopens by itself when a machine that may hold it is back in charge.',
    peersChecked: 0, peersUnknown: 0,
  };

  it('the channel registry: not working, not unknown, and says why', async () => {
    const defs = buildChannelDefinitions({
      agentRelayStatus: async () => withheld,
      relayStatus: () => null, mutualSshConstructed: () => false, mutualSshEnabled: () => false,
      peerHttp: async () => ({ reachable: false, haveCredential: false, detail: '' }),
    });
    const relay = defs.find((d) => d.id === 'threadline-relay')!;
    const r = await relay.probe();
    expect(r.state).not.toBe('working');
    expect(r.state).not.toBe('unknown');
    expect(r.detail).toMatch(/on purpose/);
  });

  it('the MCP discover proxy names the state instead of reading it as unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ agent: { state: 'withheld-by-policy' } }) })));
    const d = createHttpRelayDiscoverer(1, 'tok');
    await expect(d.discover()).rejects.toThrow(/withheld-by-policy/);
    expect(d.connectionState).toBe('withheld-by-policy');
  });

  it('the MCP discover proxy still reads an unknown agent as unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ agent: { state: 'unknown' } }) })));
    const d = createHttpRelayDiscoverer(1, 'tok');
    await expect(d.discover()).rejects.toThrow(/unavailable/);
  });

  it('the console names the withheld state in plain words, not as a retrying disconnect', () => {
    const m = relayModel({ ok: true, status: 200, data: { relay: { state: 'withheld-by-policy', recoverable: true } } });
    expect(m.state).toBe('withheld-by-policy');
    expect(m.connected).toBe(false);
    expect(m.word).toMatch(/on purpose/);
    expect(m.word).not.toMatch(/retrying/);
  });

});
