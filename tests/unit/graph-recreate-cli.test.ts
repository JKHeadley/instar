/**
 * graph-owner-groups-recreate §2.5 through the real per-machine CLI steps on a temporary agent home:
 * hold → stay-down → set-aside → config, then undo puts every folder, secret and config value back exactly,
 * and lifts the hold and the stay-down marker. Repeating set-aside after it finished changes nothing.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runGraphRecreate } from '../../src/commands/graphRecreate.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { SecretStore } from '../../src/core/SecretStore.js';
import { GENESIS_HOLD_FILE, UNDONE_FILE } from '../../src/core/GraphGenesisHold.js';
import { STAY_DOWN_FILE, reconcileAfterStayDown, readStayDown } from '../../src/core/GraphOwnerRecreateStayDown.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { captureOwnerEvents } from '../../src/core/GraphOwnerRecreatePlan.js';

describe('instar graph-recreate: set-aside and undo on one machine', () => {
  let stateDir: string;
  beforeEach(async () => {
    stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'graph-recreate-cli-'));
    await new MachineIdentityManager(stateDir).generateIdentity({ name: 'cli fixture' });
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ projectName: 'echo', multiMachine: { conversationGraph: { readEnabled: true } } }));
    fs.mkdirSync(path.join(stateDir, 'conversation-graph'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'conversation-graph', 'publication.json'), '{"old":true}');
    fs.mkdirSync(path.join(stateDir, 'state', 'conversation-graph-source'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'state', 'conversation-graph-source', 'e1.source.json'), '{"owner":"event"}');
    const secrets = new SecretStore({ stateDir });
    secrets.set('conversation_graph_owned_publication', { v: 1, old: true });
    secrets.set('conversation_graph_custody_agent_id', 'echo');
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => { vi.restoreAllMocks(); SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/unit/graph-recreate-cli.test.ts' }); });

  it('sets aside, writes config, and undo restores everything exactly', async () => {
    const run = 'recreate-cli-1', H = 'e'.repeat(64);
    expect(await runGraphRecreate('hold', { stateDir, on: true })).toBe(0);
    expect(fs.existsSync(path.join(stateDir, GENESIS_HOLD_FILE))).toBe(true);
    expect(await runGraphRecreate('set-aside', { stateDir, runId: run })).toBe(1); // refused before stay-down
    expect(await runGraphRecreate('stay-down', { stateDir, runId: run })).toBe(0);
    expect(fs.existsSync(path.join(stateDir, STAY_DOWN_FILE))).toBe(true);
    expect(await runGraphRecreate('set-aside', { stateDir, runId: run })).toBe(0);
    expect(fs.existsSync(path.join(stateDir, 'conversation-graph'))).toBe(false);
    expect(fs.existsSync(path.join(stateDir, 'state', 'conversation-graph-source'))).toBe(false);
    let secrets = new SecretStore({ stateDir });
    expect(secrets.get('conversation_graph_owned_publication')).toBeUndefined();
    expect(secrets.get('conversation_graph_custody_agent_id')).toBe('echo'); // kept by design
    // repeating it is a no-op, never a second move over the backups
    expect(await runGraphRecreate('set-aside', { stateDir, runId: run })).toBe(0);
    expect(await runGraphRecreate('config', { stateDir, runId: run, members: 'm_b,m_a', manifestHash: H })).toBe(0);
    // the member stays down after config: the supervisor must still honour its marker (review round 3)
    expect(readStayDown(stateDir).state).toBe('active');
    const cg = JSON.parse(fs.readFileSync(path.join(stateDir, 'config.json'), 'utf8')).multiMachine.conversationGraph;
    expect(cg).toMatchObject({ genesisMembers: ['m_a', 'm_b'], genesisApprovalManifestHash: H, readEnabled: true, correctionsEnabled: true });

    expect(await runGraphRecreate('undo', { stateDir })).toBe(0);
    expect(fs.readFileSync(path.join(stateDir, 'conversation-graph', 'publication.json'), 'utf8')).toBe('{"old":true}');
    expect(fs.readFileSync(path.join(stateDir, 'state', 'conversation-graph-source', 'e1.source.json'), 'utf8')).toBe('{"owner":"event"}');
    secrets = new SecretStore({ stateDir });
    expect(secrets.get('conversation_graph_owned_publication')).toEqual({ v: 1, old: true });
    expect(JSON.parse(fs.readFileSync(path.join(stateDir, 'config.json'), 'utf8')).multiMachine.conversationGraph).toEqual({ readEnabled: true });
    expect(fs.existsSync(path.join(stateDir, GENESIS_HOLD_FILE))).toBe(false);
    expect(fs.existsSync(path.join(stateDir, STAY_DOWN_FILE))).toBe(false);
  });

  it('on a machine holding owner changes: set-aside refuses until a recorded recheck matches; pending owner changes and a running server refuse', async () => {
    const run = 'recreate-cli-2', src = path.join(stateDir, 'state', 'conversation-graph-source');
    fs.writeFileSync(path.join(src, `${'a'.repeat(64)}.source.json`), JSON.stringify({ coreType: 'graph-event', core: { principal: 'owner:echo', op: 'create-effort' }, packet: { agentId: 'echo', eventId: 'ev-1' } }));
    const planFile = path.join(stateDir, 'plan.json');
    fs.writeFileSync(planFile, JSON.stringify({ sourceHash: captureOwnerEvents(src, 'owner:echo').sourceHash }));
    expect(await runGraphRecreate('stay-down', { stateDir, runId: run })).toBe(0);
    expect(await runGraphRecreate('set-aside', { stateDir, runId: run })).toBe(1);           // no recheck yet
    expect(fs.existsSync(src)).toBe(true);
    // a server still running here refuses the recheck and the moves
    fs.mkdirSync(path.join(stateDir, 'local'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'local', 'server-instance.lock'), JSON.stringify({ pid: process.pid, hostname: os.hostname(), heartbeat: Date.now() }));
    expect(await runGraphRecreate('recheck-source', { stateDir, plan: planFile })).toBe(1);
    SafeFsExecutor.safeUnlinkSync(path.join(stateDir, 'local', 'server-instance.lock'), { operation: 'test' });
    // an owner change recorded but not yet saved refuses the recheck
    const queued = path.join(stateDir, 'state', 'conversation-graph-intake', 'queued-owner-intents');
    fs.mkdirSync(queued, { recursive: true }); fs.writeFileSync(path.join(queued, 'q1.json'), '{}');
    expect(await runGraphRecreate('recheck-source', { stateDir, plan: planFile })).toBe(1);
    SafeFsExecutor.safeUnlinkSync(path.join(queued, 'q1.json'), { operation: 'test' });
    expect(await runGraphRecreate('recheck-source', { stateDir, plan: planFile })).toBe(0);
    // an owner edit landing after the recheck is still caught at set-aside
    fs.writeFileSync(path.join(src, `${'b'.repeat(64)}.source.json`), JSON.stringify({ coreType: 'graph-event', core: { principal: 'owner:echo', op: 'set-effort-title' }, packet: { agentId: 'echo', eventId: 'ev-2' } }));
    expect(await runGraphRecreate('set-aside', { stateDir, runId: run })).toBe(1);
    expect(fs.existsSync(src)).toBe(true);
    SafeFsExecutor.safeUnlinkSync(path.join(src, `${'b'.repeat(64)}.source.json`), { operation: 'test' });
    expect(await runGraphRecreate('set-aside', { stateDir, runId: run })).toBe(0);
    expect(fs.existsSync(src)).toBe(false);
  });

  it('undo after this machine started on the new config refuses without --rollback, keeps everything, and rollback keeps the fresh data', async () => {
    const run = 'recreate-cli-3';
    expect(await runGraphRecreate('stay-down', { stateDir, runId: run })).toBe(0);
    expect(await runGraphRecreate('set-aside', { stateDir, runId: run })).toBe(0);
    fs.mkdirSync(path.join(stateDir, 'conversation-graph'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'conversation-graph', 'publication.json'), '{"fresh":true}');
    expect(await runGraphRecreate('undo', { stateDir })).toBe(1);
    expect(fs.readFileSync(path.join(stateDir, 'conversation-graph', 'publication.json'), 'utf8')).toBe('{"fresh":true}');
    expect(await runGraphRecreate('undo', { stateDir, rollback: true })).toBe(0);
    expect(fs.readFileSync(path.join(stateDir, 'conversation-graph', 'publication.json'), 'utf8')).toBe('{"old":true}');
    const kept = path.join(stateDir, 'state', 'graph-owner-recreate', 'kept', run, 'folders');
    const freshCopy = fs.readdirSync(kept).find(n => n.startsWith('conversation-graph.fresh-'))!;
    expect(fs.readFileSync(path.join(kept, freshCopy, 'publication.json'), 'utf8')).toBe('{"fresh":true}');
    expect(await runGraphRecreate('reset', { stateDir })).toBe(0);
    expect(await runGraphRecreate('stay-down', { stateDir, runId: 'recreate-cli-4' })).toBe(0); // a fresh run can start
  });

  it('a stay-down overrun undoes every step before the server may start, and records the undo for this run', async () => {
    const run = 'recreate-cli-5';
    expect(await runGraphRecreate('hold', { stateDir, on: true })).toBe(0);
    expect(await runGraphRecreate('stay-down', { stateDir, runId: run })).toBe(0);
    expect(await runGraphRecreate('set-aside', { stateDir, runId: run })).toBe(0);
    expect(fs.existsSync(path.join(stateDir, 'conversation-graph'))).toBe(false);
    const identity = new MachineIdentityManager(stateDir);
    expect(reconcileAfterStayDown(stateDir, { encryptionPublicKeyBase64: identity.loadIdentity().encryptionPublicKey, encryptionPrivateKey: identity.loadEncryptionKey() })).toBe('undone');
    expect(fs.readFileSync(path.join(stateDir, 'conversation-graph', 'publication.json'), 'utf8')).toBe('{"old":true}');
    expect(new SecretStore({ stateDir }).get('conversation_graph_owned_publication')).toEqual({ v: 1, old: true });
    expect(JSON.parse(fs.readFileSync(path.join(stateDir, UNDONE_FILE), 'utf8'))).toMatchObject({ runId: run, cause: 'stay-down-overrun' });
    expect(fs.existsSync(path.join(stateDir, GENESIS_HOLD_FILE))).toBe(false);
    expect(fs.existsSync(path.join(stateDir, STAY_DOWN_FILE))).toBe(false);
  });
});
