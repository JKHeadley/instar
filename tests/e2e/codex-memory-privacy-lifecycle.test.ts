/**
 * Codex readiness on the production memory wiring and HTTP paths. The binary
 * probe is an explicit seam here; actual OS denial/reply evidence is a separate
 * live fixture. A fake Claude version must not clear Codex member admission.
 */
import { afterAll, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { createHash, randomUUID } from 'node:crypto';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { MultiMachineCoordinator } from '../../src/core/MultiMachineCoordinator.js';
import { SingleInstanceLock } from '../../src/core/SingleInstanceLock.js';
import { loadMachineSigner } from '../../src/core/AppRecordSignatures.js';
import { sealCodexSingleHostCustody, readCodexSingleHostCustodySnapshot, CODEX_SINGLE_HOST_SEAL, CODEX_SINGLE_HOST_PIN } from '../../src/core/codexSingleHostCustody.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { wireMemoryPrivacy } from '../../src/users/wireMemoryPrivacy.js';
import type { InstarConfig, Session } from '../../src/core/types.js';
import { wireScopedRuntimeCustody } from '../../src/server/scopedRuntimeCustodyWiring.js';
import { buildNeverSilent, type NeverSilentWiringInput } from '../../src/monitoring/neverSilent/neverSilentWiring.js';
import { recordCodexMemoryCompletion, writeCodexMemoryPrivateJson } from '../../src/core/codexMemoryRuntime.js';
import { AppConversationService } from '../../src/core/AppConversationService.js';
import { ConversationRegistry } from '../../src/core/ConversationRegistry.js';
import { MobileChatRequestStore } from '../../src/core/MobileChatRequests.js';
import type { ScopedRuntimeRow } from '../../src/core/PendingInboundStore.js';

const token = 'codex-memory-lifecycle-fixture-token';
const roots: string[] = [];
const servers: AgentServer[] = [];
const instanceLocks: SingleInstanceLock[] = [];
const coordinators: MultiMachineCoordinator[] = [];

afterAll(async () => {
  for (const server of servers) await server.stop();
  for (const coordinator of coordinators) coordinator.stop();
  for (const lock of instanceLocks) lock.release();
  for (const dir of roots) SafeFsExecutor.safeRmSync(dir, {
    recursive: true, force: true, operation: 'tests/e2e/codex-memory-privacy-lifecycle.test.ts',
  });
});

async function boot(codexReady: boolean, options: { codexCustodyReady?: () => boolean } = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'codex-memory-e2e-')));
  roots.push(root);
  const projectDir = path.join(root, 'agent');
  const stateDir = path.join(projectDir, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
  const identities = new MachineIdentityManager(stateDir, { detectFriendlyName: () => 'Lifecycle fixture' });
  const identity = await identities.generateIdentity({ name: 'Lifecycle fixture', role: 'awake' });
  fs.writeFileSync(path.join(stateDir, 'users.json'), JSON.stringify([
    { id: 'pat', name: 'Pat', orgRole: 'owner', channels: [], permissions: [], slackUserId: 'U1' },
    { id: 'sam', name: 'Sam', channels: [], permissions: [], slackUserId: 'U2' },
  ]));
  const claudeShim = path.join(root, 'claude-version-only');
  fs.writeFileSync(claudeShim, '#!/bin/sh\necho "2.1.318 (Claude Code)"\n', { mode: 0o755 });
  const config = {
    projectName: 'codex-memory-e2e', projectDir, stateDir, port: 0, authToken: token,
    requestTimeoutMs: 10_000, version: '0.0.0',
    sessions: { framework: 'codex-cli', claudePath: claudeShim, maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [] },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
    messaging: [{ type: 'slack', config: { authorizedUserIds: ['U1', 'U2'] } }], monitoring: {}, updates: { autoApply: false },
    memoryPrivacy: { enabled: true, ownerUserId: 'pat', codexSingleHostCustody: { provision: true, requestId: 'lifecycle-explicit-request-1234' } },
    multiMachine: { enabled: false, autoFailover: false, sessionPool: { enabled: false } },
  } as unknown as InstarConfig;
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify(config), { mode: 0o600 });
  const instanceLock = new SingleInstanceLock({ stateDir, env: {} });
  expect((await instanceLock.acquire()).acquired).toBe(true); instanceLocks.push(instanceLock);
  const authority = () => ({ stateDir, config, instanceLock });
  // Provision once while the actual instance lock is held, before scoped sessions or PIS exist.
  expect(fs.readdirSync(path.join(stateDir, 'state')).some(name => name.startsWith('pending-inbound'))).toBe(false);
  const admission = sealCodexSingleHostCustody(authority());
  const snapshot = () => readCodexSingleHostCustodySnapshot(authority());
  const coordinator = new MultiMachineCoordinator(new StateManager(stateDir), { stateDir,
    multiMachine: config.multiMachine, singleHostCustodySnapshot: snapshot });
  coordinators.push(coordinator);
  expect(coordinator.start()).toBe('awake'); expect(coordinator.enabled).toBe(false);
  expect(coordinator.identity?.machineId).toBe(identity.machineId);
  expect(loadMachineSigner(stateDir)?.machineId()).toBe(admission.machineId);
  // Borrow the real status and audience methods so the HTTP response cannot
  // silently diverge from the wiring's effective-framework capability check.
  const sessionManager = Object.assign(new EventEmitter(), {
    config: { framework: 'codex-cli' },
    memoryPrivacyWiring: null as unknown,
    listRunningSessions: () => [], getSession: () => null,
    setMemoryPrivacy(wiring: unknown) { this.memoryPrivacyWiring = wiring; },
    retireSessionsForAudienceChange: async () => [], retireSessionUnlessAudience: async () => true,
    memoryPrivacyStatus() { return SessionManager.prototype.memoryPrivacyStatus.call(this as never); },
    scopedSessionsReady(framework?:string) { return SessionManager.prototype.scopedSessionsReady.call(this as never,framework); },
    scopedSessionCustodyCurrent(session:Session) { return SessionManager.prototype.scopedSessionCustodyCurrent.call(this as never,session); },
    memoryAudienceKind(input: Parameters<SessionManager['memoryAudienceKind']>[0]) {
      return SessionManager.prototype.memoryAudienceKind.call(this as never, input);
    },
  });
  const codexProbe = vi.fn(async () => codexReady);
  const genericProbe = vi.fn(async () => true);
  const memoryInput: Parameters<typeof wireMemoryPrivacy>[0] = {
    projectDir, stateDir, projectName: config.projectName, instarRoot: path.join(root, 'instar'),
    framework: () => sessionManager.config.framework,
    memoryPrivacy: () => ({ enabled: true, ownerUserId: 'pat' }),
    messaging: () => config.messaging as never, slackBotUserId: () => 'B',
    sessionManager: sessionManager as unknown as SessionManager,
    claudePath: claudeShim, codexPath: path.join(root, 'codex-fixture'),
    probe: genericProbe, codexProbe,
    codexCustodyReady: () => snapshot() !== null && (options.codexCustodyReady?.() ?? true),
    codexCustodySnapshot: snapshot,
  };
  const wiring = wireMemoryPrivacy(memoryInput);
  await wiring.ready;
  const server = new AgentServer({
    config, state: new StateManager(stateDir), sessionManager: sessionManager as unknown as SessionManager,
    memoryPrivacy: wiring.privacy, reachablePeople: wiring.reachablePeople,
  });
  servers.push(server);
  return { app: server.getApp(), wiring, sessionManager, codexProbe, genericProbe, root, stateDir, projectDir, config,
    admission, snapshot, authority, coordinator, restartWiring: () => wireMemoryPrivacy(memoryInput) };
}

const memberMessage = { placeKey: 'slack:D2', placeKind: 'private' as const, senderKey: 'slack:U2', personId: 'sam' };

describe('Codex memory privacy is wired to readiness and admission', () => {
  it('a fake Claude version does not clear the live Codex status or team switch', async () => {
    const e = await boot(false);
    const status = await request(e.app).get('/memory-privacy').set('Authorization', `Bearer ${token}`);
    expect(status.status).toBe(200);
    expect(status.body).toMatchObject({ enabled: true, sandboxReady: false, blocker: 'codex-sandbox' });
    const team = await request(e.app).get('/team/people').set('Authorization', `Bearer ${token}`);
    expect(team.status).toBe(200);
    expect(team.body.teamSwitches).toEqual(expect.arrayContaining([expect.objectContaining({ setting: 'memory-privacy', on: false })]));
    expect(await e.wiring.tracker.onInbound(memberMessage)).toBe('unavailable');
    expect(e.codexProbe).toHaveBeenCalledTimes(1);
    expect(e.genericProbe).not.toHaveBeenCalled();
  });

  it('the verified Codex result clears the same switch that gates member delivery', async () => {
    const e = await boot(true);
    const status = await request(e.app).get('/memory-privacy').set('Authorization', `Bearer ${token}`);
    expect(status.status).toBe(200);
    expect(status.body).toMatchObject({ enabled: true, sandboxReady: true, blocker: null });
    const team = await request(e.app).get('/team/people').set('Authorization', `Bearer ${token}`);
    expect(team.status).toBe(200);
    expect(team.body.teamSwitches.map((line: { setting: string }) => line.setting)).not.toContain('memory-privacy');
    expect(await e.wiring.tracker.onInbound(memberMessage)).toBe('deliver');

    e.sessionManager.config.framework = 'claude-code';
    const changed = await request(e.app).get('/memory-privacy').set('Authorization', `Bearer ${token}`);
    expect(changed.body.sandboxReady).toBe(false);
    expect(await e.wiring.tracker.onInbound(memberMessage)).toBe('unavailable');
  });

  it('operates canonical custody through Never-Silent startup, app settlement and restart without replaying unknown work', async () => {
    // The explicit probe seam below certifies no OS/native behavior. This
    // lifecycle exercises actual PIS, private-artifact readers, the existing
    // consumer cadence and the real app request/delivery projection.
    let consumerAdmitted = false;
    const e = await boot(true, { codexCustodyReady: () => consumerAdmitted });
    const statusBefore = await request(e.app).get('/memory-privacy').set('Authorization', `Bearer ${token}`);
    expect(statusBefore.status).toBe(200); expect(statusBefore.body.sandboxReady).toBe(false);
    const teamBefore = await request(e.app).get('/team/people').set('Authorization', `Bearer ${token}`);
    expect(teamBefore.body.teamSwitches).toEqual(expect.arrayContaining([
      expect.objectContaining({ setting: 'memory-privacy', on: false }),
    ]));
    expect(await e.wiring.tracker.onInbound(memberMessage)).toBe('unavailable');

    const conversationKey = randomUUID(), deviceId = 'synthetic-phone', machineId = e.admission.machineId;
    const scopeDir = path.join(e.stateDir, 'state', 'codex-memory-sessions', 'synthetic-session', 'work');
    const homeDir = path.join(path.dirname(scopeDir), '.settings', 'codex-memory-synthetic');
    fs.mkdirSync(scopeDir, { recursive: true, mode: 0o700 });
    fs.mkdirSync(homeDir, { recursive: true, mode: 0o700 });
    fs.writeFileSync(path.join(homeDir, 'config.toml'), '# synthetic runtime; no native process or account', { mode: 0o600 });
    const runtimeId = 'synthetic-runtime', sessionId = 'synthetic-session';
    const session: Session = { id: sessionId, name: 'Synthetic Private Conversation', tmuxSession: 'synthetic-private',
      status: 'running', startedAt: new Date().toISOString(), framework: 'codex-cli', memoryRuntime: 'codex-rpc-v1',
      memoryScopeDir: scopeDir, memorySettingsPath: path.join(homeDir, 'config.toml'), memoryAudience: 'person:sam', memoryCustodyGeneration:e.admission.generation };
    const ready = () => writeCodexMemoryPrivateJson(path.join(homeDir, 'runtime-state.json'), {
      sessionId, runtimeId, threadId: 'synthetic-thread', state: 'ready', heartbeatAt: Date.now(),
    }, true);
    const openApp = () => {
      const registry = new ConversationRegistry({ stateDir: e.stateDir, machineId: () => machineId });
      const requests = new MobileChatRequestStore(e.stateDir);
      const service = new AppConversationService({ stateDir: e.stateDir, machineId: () => machineId, registry, requests,
        holdsLease: () => true, ownerName: () => 'Fixture owner', dispatch: () => null });
      return { registry, requests, service };
    };
    // Install the clock BEFORE constructing consumers: ScopedRuntimeCustody
    // and the app stores capture Date.now in their constructors. Installing it
    // later advances the timer while their persisted due checks stay in real time.
    // Network/nextTick/setImmediate remain real for the HTTP assertions.
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    let appRuntime = openApp();
    const prepareEmptyRuntime = vi.fn(async () => session);
    const terminal = vi.fn(async (row: ScopedRuntimeRow, state: string, receiptId: string) => {
      appRuntime.service.settleScopedRuntimeOutcome(row.data.conversationKey, row.messageId,
        state === 'answered' ? 'delivered' : state === 'permission-revoked' ? 'refused' : 'unknown', receiptId);
      return true;
    });
    const openCustody = () => wireScopedRuntimeCustody({
      stateDir: e.stateDir, agentId: e.config.projectName, machineId, enabled: () => e.snapshot() !== null,
      authority: () => { const fresh = e.snapshot(); return fresh ? { machineId: fresh.machineId, epoch: 1, generation: fresh.generation } : null; }, audience: () => 'person:sam', sessionById: (id) => id === session.id ? session : null,
      prepareEmptyRuntime, publishTerminal: terminal,
      sendNotice: async (row, text, noticeId) => {
        appRuntime.service.store.append({ eventId: noticeId, kind: 'message', messageId: noticeId,
          conversationKey: row.data.conversationKey, role: 'agent', text, at: new Date().toISOString(), machineId });
        return noticeId;
      }, sendIntentNotice: async () => null,
    });
    let custody = openCustody();
    const openWatcher = (): ReturnType<typeof buildNeverSilent> => {
      const input: NeverSilentWiringInput = {
        stateDir: e.stateDir, logsDir: path.join(e.stateDir, 'logs'), scopedCustody: custody.custody,
        config: () => ({ enabled: false, judge: false, actions: false, frameworkFallback: false,
          confidenceFloor: 0.8, noticeAfterMs: 120_000 }),
        sessionForTelegramTopic: () => null, sessionForSlackChannel: () => null, sessionFacts: () => null,
        isProtected: () => false, capturePane: () => null, poolAccounts: () => [], loginCheck: () => null,
        observeLoginExpired: async () => {}, repairStarted: () => false, swap: async () => ({ swapped: false }),
        profileFor: () => null, writeFramework: async () => false, respawnTopic: async () => false,
        readJevKey: () => null, refereeFor: () => null,
        sendTelegramNotice: vi.fn(async () => { throw new Error('scoped app work must not use a Telegram notice'); }),
        sendSlackNotice: vi.fn(async () => { throw new Error('scoped app work must not use a Slack notice'); }),
      };
      return buildNeverSilent(input);
    };
    let watcher = openWatcher();
    try {
      ready();
      const bootPass = vi.spyOn(custody.custody, 'runDue');
      watcher.start();
      expect(e.wiring.sandboxReady()).toBe(false);
      await vi.advanceTimersByTimeAsync(5000);
      expect(bootPass).toHaveBeenCalledTimes(1);
      SessionManager.prototype.setScopedRuntimeCustody.call(e.sessionManager as never, custody.custody, () => 1);
      consumerAdmitted = true;
      await e.wiring.reassess();
      const admitted = await request(e.app).get('/memory-privacy').set('Authorization', `Bearer ${token}`);
      expect(admitted.status).toBe(200); expect(admitted.body.sandboxReady).toBe(true);
      const team = await request(e.app).get('/team/people').set('Authorization', `Bearer ${token}`);
      expect(team.body.teamSwitches.map((item: { setting: string }) => item.setting)).not.toContain('memory-privacy');
      expect(await e.wiring.tracker.onInbound(memberMessage)).toBe('deliver');

      const requestId = `${Date.now()}-${randomUUID()}`, messageId = randomUUID();
      appRuntime.service.applyCreate(deviceId, `${Date.now() - 1}-${randomUUID()}`, conversationKey, 'Private lifecycle conversation');
      expect(appRuntime.requests.reserve(deviceId, requestId, 'original-request-hash', 0,
        { op: 'send', conversationKey, messageId }).kind).toBe('reserved');
      appRuntime.service.store.append({ eventId: 'original-app-event', kind: 'message', messageId, conversationKey,
        role: 'operator', text: 'Original app message', at: new Date().toISOString(), machineId });
      appRuntime.requests.finish(deviceId, requestId, { status: 202, body: { outcome: 'waiting', deliveryState: 'pending' } });
      const intake = { platform: 'app', conversationKey, messageId, body: 'Original app message',
        submissionText: 'Current audience-shaped app prompt', audienceKey: 'person:sam', sessionId, runtimeId, ownerEpoch: 1 };
      ready(); const accepted = custody.custody.acceptAndSubmit(intake);
      const row = custody.store.getScopedRuntime(accepted.seq)!, binding = row.data.binding!;
      expect(row.body).toBe(intake.body);
      expect(row.data.custodyGeneration).toBe(e.admission.generation);
      expect(appRuntime.service.store.deliveryState(messageId)).toBe('pending');
      expect(appRuntime.requests.get(deviceId, requestId)?.result?.status).toBe(202);
      expect(fs.readdirSync(path.join(homeDir, 'inbound'))).toEqual([`${binding.inputId}.json`]);
      const bound = { sessionKey: row.sessionKey, messageId, sequence: row.seq, audienceKey: row.data.audienceKey };
      const receipts = path.join(homeDir, 'receipts'); fs.mkdirSync(receipts, { mode: 0o700 });
      for (const state of ['submitted', 'accepted'] as const) writeCodexMemoryPrivateJson(path.join(receipts, `${binding.inputId}.${state}.json`), {
        id: binding.inputId, sessionId, runtimeId, threadId: 'synthetic-thread', turnId: state === 'submitted' ? null : 'synthetic-turn',
        status: state, recordedAt: Date.now(), custody: bound,
      }, false);
      recordCodexMemoryCompletion({ inputId: binding.inputId, inputDir: path.join(homeDir, 'inbound'), receiptDir: receipts,
        sessionId, runtimeId, threadId: 'synthetic-thread', turnId: 'synthetic-turn', custody: bound });
      const replies = path.join(homeDir, 'reply-events'); fs.mkdirSync(replies, { mode: 0o700 });
      const deliveryId = randomUUID();
      writeCodexMemoryPrivateJson(path.join(replies, `${binding.inputId}.${deliveryId}.json`), {
        inputId: binding.inputId, sessionId, runtimeId, turnId: 'synthetic-turn', custody: bound, deliveryId,
        status: 'sent', textHash: createHash('sha256').update('Synthetic reply').digest('hex'), recordedAt: Date.now(),
      }, false);
      // The existing 15s consumer, not a direct call to the adapter, performs settlement.
      vi.setSystemTime(Date.now() + 15_001); ready();
      expect(custody.store.listScopedRecoveryDue(Date.now()).map((item) => item.seq)).toContain(row.seq);
      await vi.advanceTimersByTimeAsync(15_000);
      expect(bootPass).toHaveBeenCalledTimes(2);
      expect(terminal).toHaveBeenCalledTimes(1);
      expect(appRuntime.service.store.deliveryState(messageId)).toBe('delivered');
      expect(appRuntime.requests.get(deviceId, requestId)?.result).toMatchObject({ status: 200,
        body: { outcome: 'delivered', receiptId: `scoped-custody:${row.seq}:answered` } });
      expect(custody.store.getScopedRuntime(row.seq)?.data.status).toBe('answered');

      // A second input has unknown native/delivery outcome. It survives the
      // consumer restart and cannot be replayed merely because its pane died.
      ready();
      appRuntime.service.store.append({ eventId: 'unresolved-app-event', kind: 'message', messageId: 'unresolved-original',
        conversationKey, role: 'operator', text: 'Keep this unresolved input', at: new Date().toISOString(), machineId });
      const unknown = custody.custody.acceptAndSubmit({ ...intake, messageId: 'unresolved-original', body: 'Keep this unresolved input' });
      const unknownBinding = custody.store.getScopedRuntime(unknown.seq)!.data.binding!;
      watcher.stop(); consumerAdmitted = false; custody.close();
      appRuntime.service.stop(); appRuntime.service.store.close(); await appRuntime.registry.close();
      appRuntime = openApp(); custody = openCustody(); watcher = openWatcher();
      expect(e.wiring.sandboxReady()).toBe(false);
      session.status = 'completed';
      vi.setSystemTime(Date.now() + 121_000);
      const restartedPass = vi.spyOn(custody.custody, 'runDue');
      watcher.start(); await vi.advanceTimersByTimeAsync(5000);
      expect(restartedPass).toHaveBeenCalledTimes(1);
      consumerAdmitted = true;
      expect(appRuntime.service.store.deliveryState(messageId)).toBe('delivered');
      expect(new MobileChatRequestStore(e.stateDir).get(deviceId, requestId)?.result?.status).toBe(200);
      expect(custody.store.getScopedRuntime(row.seq)?.data.status).toBe('answered');
      expect(custody.store.getScopedRuntime(unknown.seq)?.data.status).toBe('ambiguous');
      expect(custody.store.getScopedRuntime(unknown.seq)?.data.binding).toEqual(unknownBinding);
      expect(custody.store.getScopedRuntime(unknown.seq)?.body).toBe('Keep this unresolved input');
      expect(appRuntime.service.store.deliveryState('unresolved-original')).toBe('pending');
      expect(fs.readdirSync(path.join(homeDir, 'inbound'))).toEqual([`${unknownBinding.inputId}.json`]);
      expect(prepareEmptyRuntime).not.toHaveBeenCalled();
      expect(terminal).toHaveBeenCalledTimes(1);
    } finally {
      watcher.stop(); custody.close(); consumerAdmitted = false;
      appRuntime.service.stop(); appRuntime.service.store.close(); await appRuntime.registry.close();
      vi.useRealTimers(); vi.restoreAllMocks();
    }
  });

  it('fresh read-side boot does not recreate a missing seal over its retained durable generation pin', async () => {
    const e = await boot(true);
    expect(e.snapshot()).toEqual(e.admission);
    const pinFile = path.join(e.stateDir, CODEX_SINGLE_HOST_PIN), pinBefore = fs.readFileSync(pinFile);
    SafeFsExecutor.safeUnlinkSync(path.join(e.stateDir, CODEX_SINGLE_HOST_SEAL), {
      operation: 'codex-memory-lifecycle.synthetic-authority-interruption',
    });
    // Re-run actual startup wiring without calling the explicit provisioning entry.
    const restarted = e.restartWiring(); await restarted.ready;
    expect(e.snapshot()).toBeNull(); expect(restarted.sandboxReady()).toBe(false);
    expect(await restarted.tracker.onInbound(memberMessage)).toBe('unavailable');
    expect(fs.existsSync(path.join(e.stateDir, CODEX_SINGLE_HOST_SEAL))).toBe(false);
    expect(fs.readFileSync(pinFile)).toEqual(pinBefore);
    expect(() => sealCodexSingleHostCustody(e.authority())).toThrow();
    const status = await request(e.app).get('/memory-privacy').set('Authorization', `Bearer ${token}`);
    expect(status.status).toBe(200); expect(status.body.sandboxReady).toBe(false);
  });

});
