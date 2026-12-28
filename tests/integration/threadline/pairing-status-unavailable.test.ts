import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { AgentServer } from '../../../src/server/AgentServer.js';
import { AgentTrustManager } from '../../../src/threadline/AgentTrustManager.js';
import { AgentDiscovery } from '../../../src/threadline/AgentDiscovery.js';
import { ThreadResumeMap } from '../../../src/threadline/ThreadResumeMap.js';
import { ThreadlineMCPServer } from '../../../src/threadline/ThreadlineMCPServer.js';
import { generateIdentityKeyPair } from '../../../src/threadline/ThreadlineCrypto.js';
import { buildStandingPeerSend } from '../../../src/threadline/StandingPeerSend.js';
import { ExternalOperationGate } from '../../../src/core/ExternalOperationGate.js';
import { createMockSessionManager, createTempProject, type TempProject } from '../../helpers/setup.js';
import type { InstarConfig } from '../../../src/core/types.js';

const AUTH = 'pairing-status-fixture';
const projects: TempProject[] = [];
const servers: AgentServer[] = [];
const managers: AgentTrustManager[] = [];
const connections: Array<{ client: Client; server: ThreadlineMCPServer }> = [];

function project() {
  const p = createTempProject(); projects.push(p); return p;
}
function manager(p: TempProject) {
  const t = new AgentTrustManager({ stateDir: p.stateDir }); managers.push(t); return t;
}
async function http(p: TempProject, trustManager: AgentTrustManager, extra: Record<string, unknown> = {}) {
  const config = {
    projectName: 'pairing-status', projectDir: p.dir, stateDir: p.stateDir, port: 0,
    authToken: AUTH, version: '0.0.0', requestTimeoutMs: 5000,
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, protectedSessions: [], monitorIntervalMs: 5000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
    messaging: [], monitoring: { deliveryFailureSentinel: { enabled: false } }, updates: {},
    threadline: { verifiedPairing: { enabled: true } },
  } as InstarConfig;
  const s = new AgentServer({ config, state: p.state, sessionManager: createMockSessionManager(), unifiedTrust: { trustManager }, ...extra } as never);
  servers.push(s); await s.start(); return s;
}
async function mcp(p: TempProject, trustManager: AgentTrustManager) {
  const server = new ThreadlineMCPServer(
    { agentName: 'pairing-status', protocolVersion: '1.0', transport: 'stdio', requireAuth: false },
    {
      discovery: new AgentDiscovery({ stateDir: p.stateDir, selfPath: p.dir, selfName: 'pairing-status', selfPort: 0 }),
      threadResumeMap: new ThreadResumeMap(p.stateDir, p.stateDir), trustManager,
      auth: null, registry: null, reloadTrustBeforePairingRead: true,
      sendMessage: async () => { throw new Error('status must not send'); },
      getThreadHistory: async () => { throw new Error('status must not read conversations'); },
    },
  );
  const client = new Client({ name: 'pairing-status-test', version: '1.0' });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  connections.push({ client, server });
  await Promise.all([client.connect(ct), server.getServer().connect(st)]);
  return client;
}
function pair(t: AgentTrustManager) {
  const key = generateIdentityKeyPair().publicKey.toString('hex');
  const fp = key.slice(0, 32);
  expect(t.markInviteVerified(fp, { peerIdentityPub: key, displayName: 'Scout', via: 'operator-approved fixture' })).toBe(true);
  t.flush(); return fp;
}

afterEach(async () => {
  for (const c of connections.splice(0)) { await c.client.close(); await c.server.stop(); }
  for (const s of servers.splice(0)) await s.stop();
  for (const t of managers.splice(0)) { try { t.flush(); } catch { /* quarantined managers intentionally refuse flush */ } }
  for (const p of projects.splice(0)) p.cleanup();
});

describe('pairing status distinguishes missing records from unavailable authority', () => {
  it.each(['live-link', 'duplicate-owner'] as const)('HTTP refuses unsupported or ambiguous authority without changing stored entries: %s', async (damage) => {
    const p = project(), t = manager(p), fp = pair(t), s = await http(p, t);
    const file = path.join(p.stateDir, 'threadline', 'trust-profiles.json'), target = file + '.original';
    const valid = fs.readFileSync(file);
    if (damage === 'live-link') { fs.renameSync(file, target); fs.symlinkSync(target, file); }
    else {
      const data = JSON.parse(valid.toString());
      data.profiles.duplicate = { ...data.profiles[fp], level: 'untrusted', source: 'setup-default', pairingState: 'verification-failed' };
      fs.writeFileSync(file, JSON.stringify(data));
    }
    const bytes = fs.readFileSync(file);
    expect(() => t.reload()).toThrow(/pairing records unavailable/i);
    const r = await request(s.getApp()).get('/threadline/pairing').auth(AUTH, { type: 'bearer' });
    expect(r.status).toBe(503); expect(r.body).not.toHaveProperty('pairings');
    expect(fs.readFileSync(file)).toEqual(bytes);
    if (damage === 'live-link') {
      expect(fs.lstatSync(file).isSymbolicLink()).toBe(true);
      expect(fs.readFileSync(target)).toEqual(valid);
    }
  });

  it('HTTP empty status offers the existing owner-approved invitation without creating trust', async () => {
    const p = project(), t = manager(p), s = await http(p, t);
    expect((await request(s.getApp()).get('/threadline/pairing')).status).toBe(401);
    const r = await request(s.getApp()).get('/threadline/pairing').auth(AUTH, { type: 'bearer' });
    expect(r.status).toBe(200);
    expect(r.body.pairings).toEqual([]);
    expect(r.body.instruction).toMatch(/threadline_pair.*invite/);
    expect(r.body.instruction).toMatch(/owners approve/i);
    expect(t.listProfiles()).toEqual([]);
  });

  it('HTTP damaged reload is explicitly unavailable, preserves bytes, and recovers after valid reload', async () => {
    const p = project(), t = manager(p), fp = pair(t), s = await http(p, t);
    const file = path.join(p.stateDir, 'threadline', 'trust-profiles.json');
    const good = fs.readFileSync(file), broken = '{ damaged trust authority';
    fs.writeFileSync(file, broken);
    expect(() => t.reload()).toThrow(/trust/i);
    const r = await request(s.getApp()).get('/threadline/pairing').auth(AUTH, { type: 'bearer' });
    expect(r.status).toBe(503);
    expect(r.body.code).toBe('trust-profiles-unavailable');
    expect(r.body.error).toMatch(/provenance.*current grants.*revocations/i);
    expect(r.body).not.toHaveProperty('pairings');
    expect(r.body).not.toHaveProperty('instruction');
    expect(fs.readFileSync(file, 'utf8')).toBe(broken);
    fs.writeFileSync(file, good); t.reload();
    const recovered = await request(s.getApp()).get('/threadline/pairing').auth(AUTH, { type: 'bearer' });
    expect(recovered.status).toBe(200);
    expect(recovered.body.pairings).toEqual([expect.objectContaining({ peerFp: fp, state: 'mutual-verified' })]);
    expect(recovered.body).not.toHaveProperty('instruction');
  });

  it.each(['fresh', 'unavailable', 'stale', 'incomplete'] as const)('pool invitation guidance requires a complete fresh empty fleet: %s', async (state) => {
    const p = project(), t = manager(p);
    const cache = { fetchPeer: async () => {
      if (state === 'unavailable') throw new Error('fixture peer unavailable');
      return { body: state === 'incomplete' ? {} : { pairings: [] }, stale: state === 'stale' };
    } };
    const s = await http(p, t, { resolvePeerUrls: () => [{ machineId: 'peer', url: 'http://127.0.0.1:1', kind: 'direct' }], poolPollCache: cache });
    const response = await request(s.getApp()).get('/threadline/pairing?scope=pool').auth(AUTH, { type: 'bearer' });
    expect(response.status).toBe(200);
    expect(response.body.pairings).toEqual([]);
    if (state === 'fresh') expect(response.body.instruction).toMatch(/threadline_pair.*invite/);
    else expect(response.body).not.toHaveProperty('instruction');
  });

  it('HTTP restart retains a completed pairing rather than suggesting reconnection', async () => {
    const p = project(), fp = pair(manager(p)), t = manager(p), s = await http(p, t);
    const r = await request(s.getApp()).get('/threadline/pairing').auth(AUTH, { type: 'bearer' });
    expect(r.status).toBe(200);
    expect(r.body.pairings).toEqual([expect.objectContaining({ peerFp: fp, peerName: 'Scout', state: 'mutual-verified' })]);
    expect(r.body).not.toHaveProperty('instruction');
  });

  it('HTTP quarantined trust refuses standing admission and an already-admitted dispatch without transport or fallback', async () => {
    const p = project(), t = manager(p);
    const peerKey = generateIdentityKeyPair().publicKey.toString('hex');
    const ownKey = generateIdentityKeyPair().publicKey.toString('hex');
    const fp = peerKey.slice(0, 32);
    expect(t.markInviteVerified(fp, {
      peerIdentityPub: peerKey, ownIdentityPub: ownKey, displayName: 'Scout', via: 'operator-approved fixture',
    })).toBe(true);
    t.flush();
    const transportCalls: string[] = [];
    const standing = buildStandingPeerSend({
      trustManager: t, threadResumeMap: { get: () => ({ peerFingerprint: fp }) },
      relayClient: { sendOrdinaryToPinned: () => { transportCalls.push('pinned'); return { messageId: 'must-not-send', threadId: 'existing-thread' }; } },
      lease: () => ({ holder: 'fixture-holder', epoch: 1 }), activeGrantId: () => 'fixture-recorded-grant',
    });
    const legacy = new Proxy({}, { get: (_target, property) => {
      if (property === 'on') return () => {}; // the server listens for refusal notices; it sends nothing by that
      transportCalls.push(`ordinary:${String(property)}`);
      return () => { throw new Error('ordinary fallback must not run'); };
    } });
    const s = await http(p, t, {
      operationGate: new ExternalOperationGate({ stateDir: p.stateDir }),
      standingPeerSend: standing, threadlineRelayClient: legacy,
    });
    transportCalls.length = 0;
    const input = { agentId: fp, message: 'hello', threadId: 'existing-thread', dispatch: 'standing' };
    const evaluate = () => request(s.getApp()).post('/operations/evaluate').auth(AUTH, { type: 'bearer' }).send({
      service: 'threadline', mutability: 'write', reversibility: 'irreversible', description: 'threadline_send',
      tool_name: 'mcp__threadline__threadline_send', tool_input: input,
    });
    const admitted = await evaluate();
    expect(admitted.status).toBe(200);
    expect(admitted.body.action).toBe('proceed');
    const file = path.join(p.stateDir, 'threadline', 'trust-profiles.json');
    fs.writeFileSync(file, '{ damaged before dispatch');
    expect(() => t.reload()).toThrow(/trust/i);
    const refusal = await evaluate();
    expect(refusal.status).toBe(200);
    expect(refusal.body).toMatchObject({ action: 'block' });
    expect(refusal.body.reason).toContain('trust-profiles-unavailable');
    const dispatched = await request(s.getApp()).post('/threadline/relay-send').auth(AUTH, { type: 'bearer' }).send({
      targetAgent: fp, message: 'hello', threadId: 'existing-thread', dispatch: 'standing',
    });
    expect(dispatched.status).toBe(403);
    expect(dispatched.body).toMatchObject({ success: false, standing: true });
    expect(dispatched.body.error).toContain('trust-profiles-unavailable');
    expect(transportCalls).toEqual([]);
    expect(fs.readFileSync(file, 'utf8')).toBe('{ damaged before dispatch');
  });

  it('MCP empty status gives an invitation action, but damaged disk never returns a false empty list', async () => {
    const p = project(), t = manager(p), client = await mcp(p, t);
    const empty = await client.callTool({ name: 'threadline_pair', arguments: { action: 'status' } });
    const out = JSON.parse((empty.content as Array<{ text: string }>)[0].text);
    expect(out).toMatchObject({ count: 0, pairings: [] });
    expect(out.instruction).toMatch(/threadline_pair.*invite/);
    const fp = pair(t);
    const recorded = await client.callTool({ name: 'threadline_pair', arguments: { action: 'status' } });
    expect(JSON.parse((recorded.content as Array<{ text: string }>)[0].text).pairings[0].peerFp).toBe(fp);
    const file = path.join(p.stateDir, 'threadline', 'trust-profiles.json');
    fs.writeFileSync(file, '{ bad MCP trust input');
    const outcome = await client.callTool({ name: 'threadline_pair', arguments: { action: 'status' } })
      .then((result) => ({ result }), (error: unknown) => ({ error }));
    if ('result' in outcome) {
      const damaged = outcome.result;
      expect(damaged.isError).toBe(true);
      expect(JSON.stringify(damaged)).toMatch(/trust|unavailable|unreadable/i);
      expect(JSON.stringify(damaged)).toMatch(/provenance.*current grants.*revocations/i);
      expect(JSON.stringify(damaged)).not.toContain('No verified pairing records');
    } else {
      expect(String(outcome.error)).toMatch(/trust|unavailable|unreadable/i);
      expect(String(outcome.error)).toMatch(/provenance.*current grants.*revocations/i);
    }
    expect(fs.readFileSync(file, 'utf8')).toBe('{ bad MCP trust input');
  });
});
