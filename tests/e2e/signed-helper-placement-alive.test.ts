/**
 * Tier-3 "feature is alive" E2E for signed-helper-placement: through the REAL AgentServer
 * stack (auth middleware, real routes, real SessionManager/StateManager) with a real
 * MeshRpcDispatcher mounted at /mesh/rpc, a signed `helper-placement` command from a
 * registered peer reaches this machine's OWN POST /sessions/spawn over loopback with this
 * machine's own token and `X-Instar-Placed: 1` (the production admission seam), and a durable
 * request row is written. Also checks the production wiring in server.ts and the pieces that
 * reach every agent (awareness entry, ladder entry, fence class).
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import type { InstarConfig } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { boundAgentServerBase } from '../helpers/boundAgentServerBase.js';
import { MeshRpcDispatcher } from '../../src/core/MeshRpc.js';
import { MeshRpcClient } from '../../src/core/MeshRpcClient.js';
import { generateSigningKeyPair, sign, verify } from '../../src/core/MachineIdentity.js';
import { forwardHeavySpawn } from '../../src/core/heavyWorkPlacement.js';
import {
  HelperPlacementLedger, HelperPlacementReceiver, SIGNED_HELPER_PLACEMENT_FLAG_PATH, forwardSignedPlacement,
  signedPlacementReceivePolicy,
} from '../../src/core/signedHelperPlacement.js';
import { MESH_VERB_FENCE_CLASS } from '../../src/core/meshVerbFenceClass.js';
import { detectTmuxPath } from '../../src/core/Config.js';
import { usePrivateTmuxServer } from '../helpers/privateTmuxServer.js';

const STUDIO = 'm_studio';
const MINI = 'm_mini';
const OP = 'tests/e2e/signed-helper-placement-alive.test.ts';
usePrivateTmuxServer(detectTmuxPath(), OP);

describe('E2E: signed helper placement is ALIVE through the real AgentServer', () => {
  const TOKEN = 'mini-own-token';
  const studioKeys = generateSigningKeyPair();
  let dir: string;
  let server: AgentServer;
  let base: string;
  let ledgerFile: string;
  const admissions: Array<{ status: number | null; kind: string }> = [];

  beforeAll(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shp-alive-e2e-'));
    const stateDir = path.join(dir, '.instar');
    fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
    ledgerFile = path.join(stateDir, 'state', 'helper-placement-requests.json');
    const state = new StateManager(stateDir);
    const config = { projectName: 'shp-alive-e2e', projectDir: dir, stateDir, port: 0, authToken: TOKEN, multiMachine: { placement: { signedPlacement: { receive: { enabled: true, allowedOrigins: [STUDIO], allowedWorkWeights: ['light'] } } } } } as unknown as InstarConfig;
    // The same receiver server.ts builds: admission is this machine's own /sessions/spawn over loopback.
    const receiver = new HelperPlacementReceiver({
      policy: () => signedPlacementReceivePolicy(config as never),
      selfMachineId: MINI,
      bootId: 'boot-e2e',
      ledger: new HelperPlacementLedger(ledgerFile, MINI),
      admit: async (payload) => {
        const out = await forwardHeavySpawn({ url: base, authHeader: `Bearer ${TOKEN}`, headers: { 'X-Instar-AgentId': 'shp-alive-e2e', 'X-Instar-Placed': '1' }, body: { ...payload }, timeoutMs: 20_000 });
        admissions.push({ status: out.status, kind: out.kind });
        return out;
      },
      findSession: (name, sinceMs, untilMs) => {
        const s = state.listSessions().find((x) => x.name === name && Date.parse(x.startedAt) >= sinceMs && Date.parse(x.startedAt) <= untilMs);
        return s ? { id: s.id, tmuxSession: s.tmuxSession } : null;
      },
    });
    const seen = new Set<string>();
    const dispatcher = new MeshRpcDispatcher({
      verify: {
        selfMachineId: MINI,
        verify: (c, s, sender) => sender === STUDIO && verify(c, s, studioKeys.publicKey),
        isRegisteredPeer: (s) => s === STUDIO,
        seenNonce: (s, n) => seen.has(`${s}:${n}`),
        now: () => Date.now(),
      },
      rbac: { routerHolder: () => null, ownerOf: () => null, placementTargetOf: () => null },
      recordNonce: (s, n) => seen.add(`${s}:${n}`),
      handlers: { 'helper-placement': (c, sender) => receiver.handle(c, sender) },
    });
    server = new AgentServer({
      config,
      sessionManager: new SessionManager({ projectDir: dir, port: 0 }),
      state,
      meshSelfId: MINI,
      meshRpcDispatcher: dispatcher,
    } as never);
    await server.start();
    base = boundAgentServerBase(server);
  }, 20000);

  afterAll(async () => {
    // On a host with tmux the placement starts a real session: end it.
    try {
      const rows = Object.values((JSON.parse(fs.readFileSync(ledgerFile, 'utf8')) as { rows: Record<string, { tmuxSession?: string | null }> }).rows);
      for (const r of rows) if (r.tmuxSession) { try { execFileSync('tmux', ['kill-session', '-t', `=${r.tmuxSession}`], { timeout: 5_000 }); } catch { /* already gone */ } }
    } catch { /* no ledger: nothing started */ }
    await server?.stop();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: OP });
  });

  let nonce = 0;
  const client = new MeshRpcClient({ selfMachineId: STUDIO, sign: (c) => sign(c, studioKeys.privateKey), nonce: () => `e2e-${++nonce}`, now: () => Date.now() });

  it('a signed placement reaches this machine\'s own spawn route (not 503, not a mesh refusal) and is recorded durably', async () => {
    const out = await forwardSignedPlacement({
      machineId: MINI, requestId: 'e2e-request-id-000000001', attempts: 1, timeoutMs: 30_000,
      body: { name: 'shp-alive-helper', prompt: 'echo hi', workWeight: 'light' },
      send: (id, c, t) => client.send({ machineId: id, url: base }, c, 0, { timeoutMs: t }),
    });
    // The mesh accepted it and the receiver ran its ordinary admission exactly once.
    expect(admissions).toHaveLength(1);
    // The real route answered through the real auth middleware with this machine's own token:
    // never an auth refusal. The start itself may succeed (201) or be refused on a host without tmux.
    expect([401, 403, 503]).not.toContain(admissions[0].status);
    if (out.kind === 'refused') expect(String(out.code)).not.toMatch(/^mesh:/);
    const rows = Object.values((JSON.parse(fs.readFileSync(ledgerFile, 'utf8')) as { rows: Record<string, { origin: string; name: string; state: string }> }).rows);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ origin: STUDIO, name: 'shp-alive-helper' });
    if (out.kind === 'started') {
      expect(rows[0].state).toBe('started');
      expect(out.body).toMatchObject({ placedVia: 'signed' });
    }
  }, 60000);

  it('the same request again never reaches admission a second time once it has an outcome', async () => {
    const before = admissions.length;
    const row = Object.values((JSON.parse(fs.readFileSync(ledgerFile, 'utf8')) as { rows: Record<string, { state: string }> }).rows)[0];
    const res = await client.send({ machineId: MINI, url: base }, { type: 'helper-placement', requestId: 'e2e-request-id-000000001', name: 'shp-alive-helper', prompt: 'echo hi', workWeight: 'light' }, 0, { timeoutMs: 30_000 });
    expect(res.status).toBe(200);
    expect(admissions.length).toBe(before);
    if (row.state !== 'admitting') expect(res.result).toMatchObject({ duplicate: true });
  }, 60000);

  it('the bearer hop this replaces is refused by this machine: another machine\'s token opens nothing', async () => {
    const r = await fetch(`${base}/sessions/spawn`, { method: 'POST', headers: { Authorization: 'Bearer studio-own-token', 'Content-Type': 'application/json', 'X-Instar-Placed': '1' }, body: JSON.stringify({ name: 'x', prompt: 'p' }) });
    expect([401, 403]).toContain(r.status);
  });

  it('production wiring: server.ts registers the handler on the verified sender, advertises from the RECEIVE policy, binds the ledger to this machine, and admits over loopback', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src', 'commands', 'server.ts'), 'utf8');
    expect(src).toContain("'helper-placement': (cmd, sender) => _helperPlacement().handle(cmd, sender)");
    expect(src).toContain('signedHelperPlacement: signedPlacementReceiveAdvertised(config as never)');
    // The receiver factory lives in its own module (server.ts's startup function is at the TS2563
    // limit); server.ts builds it with this machine's own config, mesh id, identity and sessions.
    expect(src).toContain('const _helperPlacement = signedPlacementReceiverOnFirstUse({ config, meshSelfId, meshIdMgr, state });');
    const wiring = fs.readFileSync(path.join(process.cwd(), 'src', 'commands', 'signedPlacementBootWiring.ts'), 'utf8');
    expect(wiring).toContain('policy: () => signedPlacementReceivePolicy(config as never)');
    expect(wiring).not.toContain('signedPlacementSendEnabled');
    expect(wiring).toContain("'X-Instar-Placed': '1'");
    expect(wiring).toContain('authHeader: `Bearer ${config.authToken}`');
    expect(wiring).toContain("'helper-placement-requests.json'), meshSelfId)");
    // Identity 05:14: terminal answers are signed with THIS machine's mesh key.
    expect(wiring).toContain('signReceipt: (canonical) => signEd25519(canonical, meshIdMgr.loadSigningKey())');
    // The origin's routes read only the SENDING switch.
    const routes = fs.readFileSync(path.join(process.cwd(), 'src', 'server', 'routes.ts'), 'utf8');
    expect(routes).toContain('const signedPlacementOn = (): boolean => signedPlacementSendEnabled(ctx.config as never)');
    expect(routes).not.toContain('signedPlacementReceivePolicy');
    // The origin authenticates a receipt only against the peer's REGISTERED signing key, and
    // every signed send (placement and same-id reconcile) carries that verifier.
    expect(routes).toContain('getSigningPublicKeyPem(machineId)');
    expect(routes).toContain('receipts: { origin: ctx.meshSelfId, verify: placementReceiptVerify }');
  });

  it('a request outside this machine\'s placement scope is refused through the real stack, and nothing is admitted', async () => {
    const before = admissions.length;
    const res = await client.send({ machineId: MINI, url: base }, { type: 'helper-placement', requestId: 'e2e-request-id-000000002', name: 'shp-alive-helper-2', prompt: 'echo hi', workWeight: 'heavy' }, 0, { timeoutMs: 30_000 });
    expect(res.status).toBe(200);
    // STUDIO is listed, but only for light work: heavy is outside the placement scope.
    expect(res.result).toMatchObject({ ok: false, status: 'refused', code: 'scope-not-authorized' });
    expect(admissions.length).toBe(before);
  }, 60000);

  it('reaches every agent: awareness entry, ladder entry for the dark switch, and the verb is fenced as work', () => {
    const entry = fs.readFileSync(path.join(process.cwd(), 'src', 'data', 'awareness', 'signed-helper-placement.md'), 'utf8');
    expect(entry).toContain('placedVia');
    expect(entry).toContain('no-signed-placement');
    const ladders = fs.readFileSync(path.join(process.cwd(), 'src', 'data', 'feature-ladders.json'), 'utf8');
    expect(ladders).toContain(`"path": "${SIGNED_HELPER_PLACEMENT_FLAG_PATH}"`);
    expect(MESH_VERB_FENCE_CLASS['helper-placement'].cls).toBe('work');
  });
});
