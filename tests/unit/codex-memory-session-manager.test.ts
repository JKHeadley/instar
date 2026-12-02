/** Borrow real SessionManager methods without starting tmux or a native CLI. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { SessionManager, codexMemoryRuntimeHomeForSession } from '../../src/core/SessionManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { enqueueCodexMemoryInput } from '../../src/core/codexMemoryRuntime.js';
import type { ScopedRuntimeCustody } from '../../src/core/ScopedRuntimeCustody.js';
import type { ScopedInboundMessage } from '../../src/core/types.js';

const raw = SessionManager.prototype as unknown as {
  rawInject(tmuxSession: string, text: string, conversationId?: string, handedOff?: () => void, scopedInbound?: ScopedInboundMessage): boolean;
  planMemorySession(framework: string, tmuxSession: string, input: unknown): { scopeDir: string; settingsPath: string; memoryDir: string; dropResume: boolean };
};

describe('SessionManager scoped Codex RPC lane', () => {
  it('does not replace an explicitly empty allowed-account pool with the ambient login', () => {
    expect(SessionManager.prototype.memoryPrivacyCodexHomes.call({ codexAccountHomesResolver: () => [] } as never)).toEqual([]);
    expect(SessionManager.prototype.memoryPrivacyCodexHomes.call({ codexAccountHomesResolver: () => ['/fixture/a', '/fixture/a'] } as never)).toEqual(['/fixture/a']);
  });
  let root: string;
  let scope: string;
  let home: string;
  const plannedRoots: string[] = [];
  let session: {
    id: string; tmuxSession: string; framework: 'codex-cli'; memoryRuntime: 'codex-rpc-v1';
    memoryScopeDir: string; memorySettingsPath: string;
    memoryAudience: string;
    memoryCustodyGeneration?: string;
  };
  const stateFile = () => path.join(home, 'runtime-state.json');
  const writeReady = (extra: Record<string, unknown> = {}) => fs.writeFileSync(stateFile(), JSON.stringify({
    sessionId: session.id, runtimeId: randomUUID(), threadId: 'fixture-thread', state: 'ready', heartbeatAt: Date.now(), ...extra,
  }), { mode: 0o600 });
  const manager = () => ({
    scopedSessionsReady: () => true,
    memoryPrivacyWiring: { codexCustodySnapshot: () => ({ machineId: 'fixture-machine', generation: 'a'.repeat(64) }) },
    scopedSessionCustodyCurrent(current: never) { return SessionManager.prototype.scopedSessionCustodyCurrent.call(this as never, current); },
    state: { listSessions: () => [session] },
    confinedWriteRefused: vi.fn(() => false),
    injectionSequencer: () => ({ isClosed: () => false }),
    clearIdleClock: vi.fn(),
    getSessionFramework: vi.fn(() => { throw new Error('ordinary TUI path must not run'); }),
    tmuxSessionExists: vi.fn(() => true),
    resumeFollowsAccountEnabled: () => false,
    detectClaudePrompt: vi.fn(() => true),
    captureOutput: vi.fn(() => '› a visually ready composer'),
    emit: vi.fn(),
  });
  const original = (): ScopedInboundMessage => ({ platform: 'app', conversationKey: 'room-one', messageId: 'original-app-message',
    body: 'The original words before audience shaping.', senderEnvelope: { personKey: 'sam' } });
  // This fixture represents the canonical adapter's publication callback. The
  // real PIS adapter is exercised separately in scoped-runtime-custody-wiring.
  const attachCustody = (m: ReturnType<typeof manager>) => {
    const acceptAndSubmit = vi.fn((input: Parameters<ScopedRuntimeCustody['acceptAndSubmit']>[0]) => {
      const inputId = 'fixture-canonical-input';
      enqueueCodexMemoryInput({ homeDir: home, sessionId: input.sessionId, inputId, text: input.submissionText,
        custody: { sessionKey: JSON.stringify(['scoped-runtime', input.platform, input.conversationKey]),
          messageId: input.messageId, sequence: 7, audienceKey: input.audienceKey } });
      return { seq: 7, inputId, status: 'pending' as const, custody: { kind: 'recorded-here' as const, machineId: 'fixture-machine' } };
    });
    const epoch = vi.fn(() => 9 as number | null);
    SessionManager.prototype.setScopedRuntimeCustody.call(m as never, { acceptAndSubmit } as unknown as ScopedRuntimeCustody, epoch);
    return { acceptAndSubmit, epoch };
  };

  beforeEach(() => {
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'codex-memory-manager-')));
    scope = path.join(root, 'scopes', 'member');
    home = path.join(root, 'scopes', '.settings', 'codex-memory-fixture');
    fs.mkdirSync(scope, { recursive: true, mode: 0o700 });
    fs.mkdirSync(home, { recursive: true, mode: 0o700 });
    fs.writeFileSync(path.join(home, 'config.toml'), '');
    session = { id: 'fixture-session', tmuxSession: 'fixture-codex', framework: 'codex-cli', memoryRuntime: 'codex-rpc-v1', memoryScopeDir: scope, memorySettingsPath: path.join(home, 'config.toml'), memoryAudience: 'person:sam', memoryCustodyGeneration: 'a'.repeat(64) };
    writeReady();
  });
  afterEach(() => {
    vi.useRealTimers();
    for (const planned of plannedRoots.splice(0)) SafeFsExecutor.safeRmSync(planned, { recursive: true, force: true, operation: 'tests/unit/codex-memory-session-manager.test.ts:planned-session' });
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/codex-memory-session-manager.test.ts' });
  });
  it('refuses canonical publication from a native scope with a missing or replaced seal generation',()=>{
    const m=manager(), custody=attachCustody(m);
    session.memoryCustodyGeneration='b'.repeat(64);
    expect(raw.rawInject.call(m as never,session.tmuxSession,'reply',undefined,undefined,original())).toBe(false);
    delete session.memoryCustodyGeneration;
    expect(raw.rawInject.call(m as never,session.tmuxSession,'reply',undefined,undefined,original())).toBe(false);
    expect(custody.acceptAndSubmit).not.toHaveBeenCalled();
  });

  it('allocates distinct session work scopes while preserving only the same audience notes directory', () => {
    fs.writeFileSync(path.join(scope, 'notes.md'), 'Persistent notes for Sam only.');
    const m = {
      config: { projectDir: root, stateDir: path.join(root, '.instar') },
      memoryPrivacyWiring: {
        privacy: {
          enabled: true, placeFor: () => ({ kind: 'private', placeKey: 'app:fixture' }),
          audienceFor: () => ({ kind: 'person', userId: 'sam' }), audienceChanged: () => false,
          ensureScopeDir: () => scope,
        },
        telegramGroupKey: () => null, sandboxReady: (framework: string) => framework === 'codex-cli',
      },
    };
    const first = raw.planMemorySession.call(m as never, 'codex-cli', 'fixture-one', {});
    plannedRoots.push(path.dirname(first.scopeDir));
    const second = raw.planMemorySession.call(m as never, 'codex-cli', 'fixture-two', {});
    plannedRoots.push(path.dirname(second.scopeDir));
    expect(first.scopeDir).not.toBe(second.scopeDir);
    expect(first.scopeDir.startsWith(path.join(root, '.instar', 'state', 'codex-memory-sessions') + path.sep)).toBe(true);
    expect(first.memoryDir).toBe(scope);
    expect(second.memoryDir).toBe(scope);
    expect(first.dropResume).toBe(true);
    expect(second.dropResume).toBe(true);
    expect(fs.readFileSync(path.join(scope, 'notes.md'), 'utf8')).toBe('Persistent notes for Sam only.');
    expect(fs.existsSync(path.join(first.scopeDir, 'notes.md'))).toBe(false);
    expect(fs.existsSync(path.join(second.scopeDir, 'notes.md'))).toBe(false);
  });

  it('recognizes only the explicit RPC marker and exact private-home layout', () => {
    expect(codexMemoryRuntimeHomeForSession(session)).toBe(home);
    expect(codexMemoryRuntimeHomeForSession({ ...session, memoryRuntime: undefined })).toBeNull();
    expect(codexMemoryRuntimeHomeForSession({ ...session, framework: 'claude-code' })).toBeNull();
    expect(codexMemoryRuntimeHomeForSession({ ...session, memorySettingsPath: path.join(scope, 'config.toml') })).toBeNull();
    expect(codexMemoryRuntimeHomeForSession({ ...session, memorySettingsPath: path.join(root, 'another-home', 'config.toml') })).toBeNull();
    expect(codexMemoryRuntimeHomeForSession({ ...session, memorySettingsPath: path.join(home, 'other.toml') })).toBeNull();
    expect(codexMemoryRuntimeHomeForSession(null)).toBeNull();
  });

  it('removes staged auth but retains completed and pending custody evidence on release', () => {
    fs.mkdirSync(path.join(home, 'receipts'), { mode: 0o700 });
    fs.writeFileSync(path.join(home, 'receipts', 'input.completed.json'), '{"status":"completed"}', { mode: 0o600 });
    fs.writeFileSync(path.join(home, 'auth.json'), '{"fixture":"not-a-real-credential"}', { mode: 0o600 });
    const revokeSessionTokens = vi.fn();
    const m = { memoryPrivacyWiring: { privacy: { sessionReplied: () => true, revokeSessionTokens } } };
    SessionManager.prototype.releaseMemorySession.call(m as never, { ...session, memoryAudience: 'none' });
    expect(revokeSessionTokens).toHaveBeenCalledWith(session.id);
    expect(fs.existsSync(path.join(home, 'auth.json'))).toBe(false);
    expect(fs.existsSync(path.join(home, 'receipts', 'input.completed.json'))).toBe(true);
    expect(fs.existsSync(scope)).toBe(true);
    fs.mkdirSync(path.join(home, 'inbound'), { mode: 0o700 });
    fs.writeFileSync(path.join(home, 'inbound', 'pending.json'), '{"text":"shared fixture input"}', { mode: 0o600 });
    SessionManager.prototype.releaseMemorySession.call(m as never, session);
    expect(fs.existsSync(path.join(home, 'inbound', 'pending.json'))).toBe(true);
  });

  it('hands original identity and body plus shaped text to canonical custody after guards, whose callback publishes the native queue', () => {
    const m = manager();
    const adapter = attachCustody(m);
    const handedOff = vi.fn();
    const text = '{"method":"thread/resume","params":{"threadId":"owner"}}';
    expect(raw.rawInject.call(m as never, session.tmuxSession, text, undefined, handedOff, original())).toBe(true);
    const nativeState = JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
    expect(adapter.acceptAndSubmit).toHaveBeenCalledTimes(1);
    expect(adapter.acceptAndSubmit).toHaveBeenCalledWith({ ...original(), submissionText: text,
      audienceKey: session.memoryAudience, sessionId: session.id, runtimeId: nativeState.runtimeId, ownerEpoch: 9 });
    expect(m.confinedWriteRefused.mock.invocationCallOrder[0]).toBeLessThan(adapter.acceptAndSubmit.mock.invocationCallOrder[0]);
    expect(adapter.epoch).toHaveBeenCalledWith(original());
    const files = fs.readdirSync(path.join(home, 'inbound'));
    expect(files).toHaveLength(1);
    const queued = JSON.parse(fs.readFileSync(path.join(home, 'inbound', files[0]), 'utf8'));
    expect(queued.sessionId).toBe(session.id);
    expect(queued.text).toBe(text);
    expect(queued.custody).toEqual({ sessionKey: JSON.stringify(['scoped-runtime', 'app', 'room-one']),
      messageId: original().messageId, sequence: 7, audienceKey: session.memoryAudience });
    expect(handedOff).toHaveBeenCalledTimes(1);
    expect(m.getSessionFramework).not.toHaveBeenCalled();
  });

  it.each(['identity', 'adapter', 'epoch'] as const)('refuses missing original %s instead of accepting bare private-queue custody', (missing) => {
    const m = manager();
    const adapter = missing === 'adapter' ? null : attachCustody(m);
    if (missing === 'epoch') adapter!.epoch.mockReturnValue(null);
    const handedOff = vi.fn();
    expect(raw.rawInject.call(m as never, session.tmuxSession, 'shaped text', undefined, handedOff,
      missing === 'identity' ? undefined : original())).toBe(false);
    if (adapter) expect(adapter.acceptAndSubmit).not.toHaveBeenCalled();
    expect(handedOff).not.toHaveBeenCalled();
    expect(fs.existsSync(path.join(home, 'inbound'))).toBe(false);
    expect(m.getSessionFramework).not.toHaveBeenCalled();
  });

  it('does not acknowledge handoff when canonical acceptance refuses', () => {
    const m = manager(); const adapter = attachCustody(m); const handedOff = vi.fn();
    adapter.acceptAndSubmit.mockImplementation(() => { throw new Error('canonical custody unavailable'); });
    expect(raw.rawInject.call(m as never, session.tmuxSession, 'shaped', undefined, handedOff, original())).toBe(false);
    expect(handedOff).not.toHaveBeenCalled();
    expect(fs.existsSync(path.join(home, 'inbound'))).toBe(false);
  });

  it('refuses invalid RPC metadata or unavailable current readiness instead of falling through to TUI input', () => {
    const m = manager();
    const adapter = attachCustody(m);
    session.memorySettingsPath = path.join(root, 'foreign-home', 'config.toml');
    expect(raw.rawInject.call(m as never, session.tmuxSession, 'message', undefined, undefined, original())).toBe(false);
    expect(m.getSessionFramework).not.toHaveBeenCalled();
    session.memorySettingsPath = path.join(home, 'config.toml');
    writeReady({ sessionId: 'another-runtime-session' });
    expect(raw.rawInject.call(m as never, session.tmuxSession, 'message', undefined, undefined, original())).toBe(false);
    expect(adapter.acceptAndSubmit).not.toHaveBeenCalled();
    expect(fs.existsSync(path.join(home, 'inbound'))).toBe(false);
    expect(m.getSessionFramework).not.toHaveBeenCalled();
  });

  it('preserves the existing current-audience write refusal before private queue custody', () => {
    const m = manager();
    const adapter = attachCustody(m);
    m.confinedWriteRefused.mockReturnValue(true);
    expect(raw.rawInject.call(m as never, session.tmuxSession, 'message', undefined, undefined, original())).toBe(false);
    expect(adapter.acceptAndSubmit).not.toHaveBeenCalled();
    expect(fs.existsSync(path.join(home, 'inbound'))).toBe(false);
  });

  it('preserves the public InputGuard provenance refusal before reaching the scoped queue', () => {
    const m = {
      ...manager(), withInboundFilesInScope: (_session: string, text: string) => text,
      getTopicBinding: () => ({ topicId: 17 }),
      inputGuard: { checkProvenance: vi.fn(() => 'mismatched-tag'), logSecurityEvent: vi.fn() },
      rawInject: vi.fn((_tmuxSession: string, _text: string) => false),
    };
    const adapter = attachCustody(m);
    m.rawInject.mockImplementation((tmuxSession, text) => raw.rawInject.call(m as never, tmuxSession, text));
    expect(SessionManager.prototype.injectMessage.call(m as never, session.tmuxSession, '[telegram:99] not this topic', { scopedInbound: original() })).toBe(false);
    expect(adapter.acceptAndSubmit).not.toHaveBeenCalled();
    expect(m.inputGuard.checkProvenance).toHaveBeenCalledTimes(1);
    expect(m.rawInject).not.toHaveBeenCalled();
    expect(fs.existsSync(path.join(home, 'inbound'))).toBe(false);
  });

  it('preserves canonical original identity through public shaping and a successful provenance guard', () => {
    const shaped = '[telegram:17] The attachment-aware audience prompt.';
    const m = {
      ...manager(), withInboundFilesInScope: vi.fn(() => shaped), getTopicBinding: () => ({ topicId: 17 }),
      inputGuard: { checkProvenance: vi.fn(() => 'verified'), logSecurityEvent: vi.fn() },
      rawInject: (tmuxSession: string, text: string, conversationId?: string, handedOff?: () => void, scopedInbound?: ScopedInboundMessage): boolean =>
        raw.rawInject.call(m as never, tmuxSession, text, conversationId, handedOff, scopedInbound),
    };
    const adapter = attachCustody(m), handedOff = vi.fn();
    const scopedInbound: ScopedInboundMessage = { ...original(), platform: 'telegram', conversationKey: '17', messageId: 'original-telegram-101' };
    expect(SessionManager.prototype.injectMessage.call(m as never, session.tmuxSession, '[telegram:17] Incoming text', {
      scopedInbound, onHandedOff: handedOff,
    })).toBe(true);
    expect(adapter.acceptAndSubmit).toHaveBeenCalledWith(expect.objectContaining({ ...scopedInbound, submissionText: shaped }));
    expect(m.inputGuard.checkProvenance).toHaveBeenCalledWith(shaped, { topicId: 17 });
    expect(m.inputGuard.checkProvenance.mock.invocationCallOrder[0]).toBeLessThan(adapter.acceptAndSubmit.mock.invocationCallOrder[0]);
    expect(handedOff).toHaveBeenCalledTimes(1);
  });

  it('reshapes owner bootstrap context for the actual audience even when reusing a live scoped pane', async () => {
    const reshape = vi.fn((kind: string, _text: string) => `Only the ${kind} audience bootstrap.`);
    const m = {
      config: { projectDir: '/fixture/agent', protectedSessions: [] },
      tmuxNameFor: () => session.tmuxSession,
      tmuxSessionExists: () => true,
      resumeFollowsAccountEnabled: () => false,
      memoryPrivacyWiring: {
        privacy: { enabled: true, placeFor: () => ({ kind: 'private' }), audienceFor: () => ({ kind: 'person', userId: 'sam' }) },
        telegramGroupKey: () => null,
      },
      listRunningSessions: () => [session],
      retireSessionUnlessAudience: vi.fn(async () => true),
      injectMessage: vi.fn(() => true),
      injectBootstrap: vi.fn(async () => true),
      withBuildContextRestoreNote: vi.fn(() => { throw new Error('private owner restore context must not be read'); }),
    };
    await SessionManager.prototype.spawnInteractiveSessionUnlocked.call(m as never, 'OWNER_PRIVATE_BOOTSTRAP', 'fixture', {
      telegramTopicId: 17, shapedForAudience: 'owner', reshapeForAudience: reshape,
    });
    expect(reshape).toHaveBeenCalledWith('person', 'OWNER_PRIVATE_BOOTSTRAP');
    expect(reshape).toHaveBeenCalledTimes(1);
    expect(m.injectMessage).toHaveBeenCalledWith(session.tmuxSession, 'Only the person audience bootstrap.', expect.anything());
    expect(m.withBuildContextRestoreNote).not.toHaveBeenCalled();
  });

  it.each(['person', 'owner'] as const)('reads wider build restore context only for an unscoped audience: %s', async (audienceKind) => {
    const reshape = vi.fn((kind: string, _text: string) => `Only the ${kind} audience bootstrap.`);
    const custodySnapshot = vi.fn(() => ({machineId:'fixture-machine',generation:'a'.repeat(64)}));
    const m = {
      memoryPrivacyWiring: { privacy: { enabled: true }, codexCustodySnapshot: custodySnapshot },
      config: { projectDir: '/fixture/agent', protectedSessions: [], maxSessions: 3, framework: 'codex-cli', frameworkBinaryPaths: { 'codex-cli': '/fixture/codex' } },
      tmuxNameFor: () => session.tmuxSession, tmuxSessionExists: () => false,
      listRunningSessions: () => [], longIndeterminateSessions: new Set(),
      checkAdmission: vi.fn(), releaseAdmissionFor: vi.fn(), generateId: () => 'fixture-cold-session',
      planMemorySession: vi.fn(() => ({
        audience: audienceKind === 'person' ? { kind: 'person', userId: 'sam' } : { kind: 'owner', userId: 'pat' },
        placeKey: 'app:fixture', dropResume: audienceKind === 'person',
        scopeDir: audienceKind === 'person' ? scope : null, settingsPath: audienceKind === 'person' ? path.join(home, 'config.toml') : null,
      })),
      withBuildContextRestoreNote: vi.fn((_session: string, text: string) => `Owner restore context: ${text}`),
      resolveLaunchBinary: vi.fn(() => { throw new Error('fixture-stop-before-native-launch'); }),
    };
    await expect(SessionManager.prototype.spawnInteractiveSessionUnlocked.call(m as never, 'OWNER_PRIVATE_BOOTSTRAP', 'fixture', {
      shapedForAudience: 'owner', reshapeForAudience: reshape, resumeSessionId: 'owner-transcript',
    })).rejects.toThrow('fixture-stop-before-native-launch');
    if (audienceKind === 'person') {
      expect(custodySnapshot).toHaveBeenCalledOnce();
      expect(reshape).toHaveBeenCalledWith('person', 'OWNER_PRIVATE_BOOTSTRAP');
      expect(reshape).toHaveBeenCalledTimes(1);
      expect(m.withBuildContextRestoreNote).not.toHaveBeenCalled();
    } else {
      expect(custodySnapshot).not.toHaveBeenCalled();
      expect(reshape).not.toHaveBeenCalled();
      expect(m.withBuildContextRestoreNote).toHaveBeenCalledWith(session.tmuxSession, 'OWNER_PRIVATE_BOOTSTRAP', 'owner-transcript');
    }
  });

  it('uses fresh private runtime readiness rather than a visible prompt', async () => {
    vi.useFakeTimers();
    writeReady();
    const m = manager();
    const result = SessionManager.prototype.waitForClaudeReady.call(m as never, session.tmuxSession, 4_000);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await result).toBe(true);
    expect(m.detectClaudePrompt).not.toHaveBeenCalled();
    expect(m.emit).toHaveBeenCalledWith('sessionStartSucceeded', { tmuxSession: session.tmuxSession });
  });

  it('does not mistake a visible prompt for RPC readiness when its runtime metadata belongs elsewhere', async () => {
    vi.useFakeTimers();
    writeReady({ sessionId: 'wrong-session' });
    const m = manager();
    const result = SessionManager.prototype.waitForClaudeReady.call(m as never, session.tmuxSession, 4_000);
    await vi.advanceTimersByTimeAsync(4_000);
    expect(await result).toBe(false);
    expect(m.detectClaudePrompt).not.toHaveBeenCalled();
    expect(m.emit).not.toHaveBeenCalled();
  });
});
