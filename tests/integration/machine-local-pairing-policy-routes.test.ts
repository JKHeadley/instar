/**
 * Machine-local pairing policy, server enforcement over the full HTTP pipeline
 * (docs/specs/threadline-machine-local-pairing-policy.md, enforcement items 1, 2 and 6, and the
 * readback).
 *
 * A real AgentServer and real routes on a throwaway state dir. The policy is the real reader over
 * real host files in that dir. What is faked: the invite engine (a stub store, so the route can be
 * reached without a relay) and the update checker / auto-updater (their typed refusal is what the
 * route maps; the guard that produces it is unit-tested in pairing-policy-server.test.ts).
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { AgentServer } from '../../src/server/AgentServer.js';
import { HandshakeManager } from '../../src/threadline/HandshakeManager.js';
import { createTempProject, createMockSessionManager } from '../helpers/setup.js';
import type { TempProject } from '../helpers/setup.js';
import type { InstarConfig } from '../../src/core/types.js';
import { pairingPolicyPaths, _resetDefaultPairingPolicyEngineForTests } from '../../src/threadline/MachineLocalPairingPolicy.js';
import { setPairingPolicyServerReporter } from '../../src/threadline/pairingPolicyServer.js';

const AUTH = 'policy-auth';
const IID = 'a'.repeat(32);
const FP = 'b'.repeat(32);

function writeJson(file: string, obj: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(obj));
}

/** Every file under a folder with its size and mtime (a GET must change none of it). */
function tree(dir: string): string {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else { const st = fs.statSync(p); out.push(`${path.relative(dir, p)}:${st.size}:${st.mtimeMs}`); }
    }
  };
  walk(dir);
  return out.sort().join('\n');
}

describe('machine-local pairing policy routes (full HTTP pipeline)', () => {
  let project: TempProject | null = null;
  let server: AgentServer | null = null;
  let base = '';
  const revoked: string[] = [];

  afterEach(async () => {
    await server?.stop();
    project?.cleanup();
    server = null;
    project = null;
    revoked.length = 0;
    setPairingPolicyServerReporter(undefined);
    _resetDefaultPairingPolicyEngineForTests();
  });

  async function boot(opts: {
    policy?: { pairing: 'allow' | 'refuse'; relay: 'allow' | 'never-acquire' };
    marker?: boolean;
    threadline?: Record<string, unknown>;
    installRefusal?: boolean;
  } = {}) {
    _resetDefaultPairingPolicyEngineForTests();
    project = createTempProject();
    const config = {
      projectName: 'pp', projectDir: project.dir, stateDir: project.stateDir, port: 0, authToken: AUTH,
      requestTimeoutMs: 5000, version: '0.9.81', developmentAgent: true,
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
      messaging: [], monitoring: {}, updates: {}, users: [],
      threadline: opts.threadline ?? { relayEnabled: false, verifiedPairing: { enabled: true } },
    } as InstarConfig;
    fs.writeFileSync(path.join(project.stateDir, 'config.json'), JSON.stringify(config, null, 2));
    const p = pairingPolicyPaths(project.stateDir);
    if (opts.policy) writeJson(p.policy, { schema: 1, pairing: opts.policy.pairing, relay: opts.policy.relay, reason: 'test', setAt: '2026-12-08T00:00:00Z' });
    if (opts.marker) writeJson(p.marker, { schema: 1, generation: 'c'.repeat(32), enrolledAt: '2026-12-08T00:00:00Z', by: 'Stewardship GO-1' });

    // A stub invite engine: enough for the routes to reach their policy check and, for the
    // tightening routes, to complete.
    const pairingInvites = {
      flow: {}, handshake: {},
      store: { revoke: (iid: string) => { revoked.push(iid); return true; } },
      events: { on() { /* none */ } },
    };
    const refusal = { code: 'machine-pairing-policy-refuses', httpStatus: 403 };
    const updateChecker = {
      canRollback: () => true,
      rollback: async () => (opts.installRefusal
        ? { success: false, previousVersion: '1.3.2216', restoredVersion: '1.3.2000', message: 'refused', refusal }
        : { success: true, previousVersion: '1.3.2216', restoredVersion: '1.3.2215', message: 'ok' }),
      applyUpdate: async () => (opts.installRefusal
        ? { success: false, previousVersion: '1.3.2216', newVersion: '1.3.2000', message: 'refused', restartNeeded: false, healthCheck: 'skipped', refusal }
        : { success: true, previousVersion: '1.3.2216', newVersion: '1.3.2217', message: 'ok', restartNeeded: true, healthCheck: 'skipped' }),
    };
    server = new AgentServer({
      config, sessionManager: createMockSessionManager() as never, state: project.state,
      handshakeManager: new HandshakeManager(project.stateDir, 'pp'),
      pairingInvites: pairingInvites as never,
      updateChecker: updateChecker as never,
    } as never);
    await server.start();
    const port = (server as unknown as { server: { address(): { port: number } } }).server.address().port;
    base = `http://127.0.0.1:${port}`;
  }

  const call = async (method: string, p: string, body?: unknown, bearer = true) => {
    const r = await fetch(`${base}${p}`, {
      method,
      headers: { 'Content-Type': 'application/json', Connection: 'close', ...(bearer ? { Authorization: `Bearer ${AUTH}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: r.status, body: (await r.json().catch(() => null)) as Record<string, unknown> };
  };
  const diskConfig = () => JSON.parse(fs.readFileSync(path.join(project!.stateDir, 'config.json'), 'utf-8'));

  // ── readback ──

  it('readback: bearer required; a never-enrolled host reads allow/allow, source none', async () => {
    await boot();
    expect((await call('GET', '/threadline/pairing/policy', undefined, false)).status).toBe(401);
    const r = await call('GET', '/threadline/pairing/policy');
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({
      requiredMode: false, pairing: 'allow', relay: 'allow', source: 'none', pendingTransition: null,
      relayHeld: false, holdsLease: true, daemonReported: 'absent',
      catchUp: { replicationCatchUpRequired: false, replicationMissingRange: null },
    });
    for (const k of ['machineId', 'generation', 'enrolledAt', 'enrolledByText', 'problem', 'observation', 'lastUnenrollment', 'readAt']) {
      expect(r.body).toHaveProperty(k);
    }
  });

  it('readback: GET never writes, even on an enrolled host whose marker is not yet latched', async () => {
    await boot({ policy: { pairing: 'refuse', relay: 'never-acquire' }, marker: true });
    // The policy's own folders (the server writes logs elsewhere in the state dir on its own).
    const machineDir = pairingPolicyPaths(project!.stateDir).machineDir;
    const before = tree(machineDir);
    const r = await call('GET', '/threadline/pairing/policy');
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ requiredMode: true, pairing: 'refuse', relay: 'never-acquire', pendingTransition: 'latch' });
    await call('GET', '/threadline/pairing/policy');
    expect(tree(machineDir)).toBe(before);
    expect(fs.existsSync(pairingPolicyPaths(project!.stateDir).localDir)).toBe(false);
  });

  it('readback: an invalid policy file reads with null schema fields and names the problem', async () => {
    await boot();
    writeJson(pairingPolicyPaths(project!.stateDir).policy, { schema: 1, pairing: 'maybe' });
    const r = await call('GET', '/threadline/pairing/policy');
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ source: 'invalid', generation: null, enrolledAt: null, observation: null });
    expect(typeof r.body.problem).toBe('string');
  });

  // ── pairing enable ──

  it('enable: 403 machine-pairing-policy-refuses, and the config is not written', async () => {
    await boot({ policy: { pairing: 'refuse', relay: 'never-acquire' } });
    const before = fs.readFileSync(path.join(project!.stateDir, 'config.json'), 'utf-8');
    const r = await call('POST', '/threadline/pairing/enable', { sessionId: 'x' });
    expect(r.status).toBe(403);
    expect(r.body).toMatchObject({ error: 'machine-pairing-policy-refuses', action: 'pairing-enable' });
    expect(fs.readFileSync(path.join(project!.stateDir, 'config.json'), 'utf-8')).toBe(before);
    expect(fs.existsSync(path.join(project!.stateDir, 'state', 'restart-requested.json'))).toBe(false);
  });

  it('enable: a relay-only withhold (pairing allowed, relay never-acquire) still refuses', async () => {
    await boot({ policy: { pairing: 'allow', relay: 'never-acquire' } });
    const r = await call('POST', '/threadline/pairing/enable', {});
    expect(r.status).toBe(403);
    expect(r.body.error).toBe('machine-pairing-policy-refuses');
  });

  it('enable: an unauthenticated call is 401 before the policy is read', async () => {
    await boot({ policy: { pairing: 'refuse', relay: 'never-acquire' } });
    expect((await call('POST', '/threadline/pairing/enable', {}, false)).status).toBe(401);
  });

  // ── raising routes vs tightening routes ──

  it('raising routes refuse: create invite, approve, finish, own-agent, start', async () => {
    await boot({ policy: { pairing: 'refuse', relay: 'never-acquire' } });
    const cases: Array<[string, string, string]> = [
      ['POST', '/threadline/pairing/invites', 'invite-create'],
      ['POST', `/threadline/pairing/invites/${IID}/approve`, 'invite-approve'],
      ['POST', `/threadline/pairing/invites/${IID}/finish`, 'invite-finish'],
      ['POST', `/threadline/pairing/invites/${IID}/own-agent`, 'invite-own-agent'],
      ['POST', `/threadline/pairing/${FP}/start`, 'pairing-start'],
    ];
    for (const [method, p, action] of cases) {
      const r = await call(method, p, {});
      expect({ p, status: r.status }).toEqual({ p, status: 403 });
      expect(r.body).toMatchObject({ error: 'machine-pairing-policy-refuses', action });
    }
  });

  it('revoking an invite (tightening) is allowed under a refusing policy', async () => {
    await boot({ policy: { pairing: 'refuse', relay: 'never-acquire' } });
    const r = await call('DELETE', `/threadline/pairing/invites/${IID}`);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ ok: true, state: 'revoked' });
    expect(revoked).toEqual([IID]);
  });

  it('a never-enrolled host behaves as today: create invite is not refused by the policy', async () => {
    await boot();
    const r = await call('POST', '/threadline/pairing/invites', {});
    expect(r.body?.error).not.toBe('machine-pairing-policy-refuses');
    const e = await call('POST', '/threadline/pairing/enable', {});
    expect(e.body?.error).not.toBe('machine-pairing-policy-refuses');
  });

  // ── config fence ──

  it('config fence: turning verified pairing, the relay or the listener ON is refused; nothing written', async () => {
    await boot({ policy: { pairing: 'refuse', relay: 'never-acquire' }, threadline: { relayEnabled: false, verifiedPairing: { enabled: false } } });
    const before = fs.readFileSync(path.join(project!.stateDir, 'config.json'), 'utf-8');
    for (const patch of [
      { threadline: { relayEnabled: true } },
      { threadline: { verifiedPairing: { enabled: true } } },
    ]) {
      const r = await call('PATCH', '/config', patch);
      expect(r.status).toBe(403);
      expect(r.body.error).toBe('machine-pairing-policy-refuses');
    }
    // The listener object is already operator-only (SEC-151 origin and routing fence), which runs
    // first and refuses with 400; the policy fence behind it is defence in depth. Either way: refused.
    const listener = await call('PATCH', '/config', { threadline: { listener: { enabled: true } } });
    expect([400, 403]).toContain(listener.status);
    expect(fs.readFileSync(path.join(project!.stateDir, 'config.json'), 'utf-8')).toBe(before);
  });

  it('config fence: dropping verifiedPairing.enabled on a development agent counts as turning it on', async () => {
    await boot({ policy: { pairing: 'refuse', relay: 'never-acquire' }, threadline: { relayEnabled: false, verifiedPairing: { enabled: false } } });
    const r = await call('PATCH', '/config', { threadline: { verifiedPairing: {} } });
    expect(r.status).toBe(403);
    expect(r.body.fenced).toEqual(['threadline.verifiedPairing.enabled']);
  });

  it('config fence: narrowing is allowed, an unrelated threadline write on an enrolled host is allowed, updates.autoApply is not fenced', async () => {
    await boot({ policy: { pairing: 'refuse', relay: 'never-acquire' }, threadline: { relayEnabled: true, verifiedPairing: { enabled: true } } });
    const off = await call('PATCH', '/config', { threadline: { relayEnabled: false } });
    expect(off.status).toBe(200);
    expect(diskConfig().threadline.relayEnabled).toBe(false);
    const unrelated = await call('PATCH', '/config', { threadline: { visibility: 'unlisted' } });
    expect(unrelated.status).toBe(200);
    const auto = await call('PATCH', '/config', { updates: { autoApply: true } });
    expect(auto.status).toBe(200);
    expect(diskConfig().updates.autoApply).toBe(true);
  });

  it('config fence: a never-enrolled host may turn the relay on as today', async () => {
    await boot({ threadline: { relayEnabled: false } });
    const r = await call('PATCH', '/config', { threadline: { relayEnabled: true } });
    expect(r.status).toBe(200);
    expect(diskConfig().threadline.relayEnabled).toBe(true);
  });

  // ── update routes ──

  it('update routes map a typed install refusal to 403 machine-pairing-policy-refuses', async () => {
    await boot({ installRefusal: true });
    const rb = await call('POST', '/updates/rollback', {});
    expect(rb.status).toBe(403);
    expect(rb.body).toMatchObject({ error: 'machine-pairing-policy-refuses', success: false });
    const ap = await call('POST', '/updates/apply', {});
    expect(ap.status).toBe(403);
    expect(ap.body).toMatchObject({ error: 'machine-pairing-policy-refuses', success: false });
  });

  it('update routes without a refusal answer as before', async () => {
    await boot();
    const rb = await call('POST', '/updates/rollback', {});
    expect(rb.status).toBe(200);
    expect(rb.body).toMatchObject({ success: true });
  });
});
