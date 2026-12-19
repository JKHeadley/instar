// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * The production SessionManager spawn paths for the engine pre-tool guards
 * (docs/specs/engine-guard-hooks-agy-gemini.md §2.3, §2.4), with tmux mocked at node:child_process
 * (the pattern of session-manager-confined-spawn.test.ts):
 *  - an Antigravity job spawn writes the work-home hook before launch, and a refusal releases the
 *    quota reservation and fails the job by name;
 *  - an interactive Antigravity refusal tells the conversation in plain words;
 *  - a Gemini interactive spawn runs the launch check before the tmux window and carries its
 *    launch variables; a refusal tells the conversation and opens no window.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const mockTmuxSessions = new Set<string>();
const newSessionArgvs: string[][] = [];
/** When true, `tmux show-environment -g` fails as it does before any tmux server exists. */
const tmuxServer = { down: false };

vi.mock('node:child_process', () => {
  const handle = (args?: string[]) => {
    if (!args) return '';
    if (args[0] === 'new-session') {
      newSessionArgvs.push([...args]);
      const sIdx = args.indexOf('-s');
      if (sIdx >= 0 && args[sIdx + 1]) mockTmuxSessions.add(args[sIdx + 1]);
      return '';
    }
    if (args[0] === 'kill-session') {
      const target = args[2]?.replace(/^=/, '').replace(/:$/, '');
      if (target) mockTmuxSessions.delete(target);
      return '';
    }
    if (args[0] === 'has-session') {
      const target = args[2]?.replace(/^=/, '').replace(/:$/, '');
      if (target && !mockTmuxSessions.has(target)) throw new Error('no session');
      return '';
    }
    if (args[0] === 'show-environment') { if (tmuxServer.down) throw new Error('no server running'); return ''; }
    if (args[0] === 'display-message') return 'node||node';
    return '';
  };
  return {
    // The implementation is passed to vi.fn() itself: afterEach's vi.restoreAllMocks() resets a
    // vi.fn() to its constructor implementation, so a .mockImplementation() here would be dropped
    // after the first test (every tmux call then returns undefined and has-session "succeeds").
    execFileSync: vi.fn((_cmd: string, args?: string[]) => handle(args)),
    execFile: vi.fn(
      (_cmd: string, args: string[], _opts: unknown, cb?: (e: Error | null, r: { stdout: string }) => void) => {
        if (typeof _opts === 'function') cb = _opts as typeof cb;
        try { const out = handle(args); if (cb) cb(null, { stdout: String(out) }); }
        catch (e) { if (cb) cb(e as Error, { stdout: '' }); }
      },
    ),
  };
});

import { SessionManager } from '../../src/core/SessionManager.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { SessionManagerConfig } from '../../src/core/types.js';
import { EngineGuardHooksRefusedError, isEngineGuardHooksRefusedError } from '../../src/core/engineGuardHooks.js';
import { ENGINE_PRETOOL_GUARDS } from '../../src/providers/adapters/engineSessionHooks.js';
import { antigravityQuotaGate } from '../../src/providers/adapters/antigravity-cli/quotaFailover.js';
import { agyHooksConfigPath as reviewHooksPath } from '../../src/providers/adapters/antigravity-cli/workHomeHooks.js';
import { agyTokenPath } from '../../src/providers/adapters/antigravity-cli/config.js';
import { agyHooksConfigPath } from '../../src/providers/adapters/antigravity-cli/workHomeHooks.js';
import { geminiProjectSettingsPath } from '../../src/providers/adapters/gemini-cli/geminiGuardHooks.js';
import { installEnginePretoolAdapter } from '../helpers/enginePretoolAdapterFixture.js';

const AGY = '/usr/local/bin/agy';
const GEMINI = '/usr/local/bin/gemini';

let tmpDir: string;
let slot: string;
let workHome: string;

function writeAdapter(): void {
  installEnginePretoolAdapter(tmpDir);
}

function makeManager(framework: 'antigravity-cli' | 'gemini-cli'): { manager: SessionManager; notices: Array<{ text: string; key: string }> } {
  const stateDir = path.join(tmpDir, 'state');
  fs.mkdirSync(stateDir, { recursive: true });
  const state = new StateManager(stateDir);
  const config: SessionManagerConfig = {
    tmuxPath: '/usr/bin/tmux',
    claudePath: '/usr/local/bin/claude',
    frameworkBinaryPaths: { 'claude-code': '/usr/local/bin/claude', 'gemini-cli': GEMINI, 'antigravity-cli': AGY },
    projectName: 'proj',
    projectDir: tmpDir,
    maxSessions: 10,
    protectedSessions: [],
    completionPatterns: ['has been automatically paused'],
    framework,
    enabledFrameworks: [framework],
    authToken: 'instar-real-token',
  } as SessionManagerConfig;
  const manager = new SessionManager(config, state, { bindMaintenanceTickForTesting: () => { /* not driven */ } });
  (manager as unknown as { waitForClaudeReadyWithRetry: () => Promise<boolean> }).waitForClaudeReadyWithRetry = async () => true;
  (manager as unknown as { currentMemoryPressure: () => string }).currentMemoryPressure = () => 'normal';
  const notices: Array<{ text: string; key: string }> = [];
  manager.setAgyUserNotifier((_t, text, key) => { notices.push({ text, key }); });
  return { manager, notices };
}

beforeEach(() => {
  tmpDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'guard-spawn-')));
  slot = path.join(tmpDir, 'accounts', 'antigravity-cli-1');
  workHome = path.join(slot, 'tools');
  fs.mkdirSync(path.dirname(agyTokenPath(workHome)), { recursive: true });
  fs.writeFileSync(agyTokenPath(workHome), 'present'); // existence only, as production checks
  mockTmuxSessions.clear();
  newSessionArgvs.length = 0;
  tmuxServer.down = false;
});
afterEach(() => {
  vi.restoreAllMocks();
  SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/engine-guard-spawn-path.test.ts' });
});

describe('Antigravity job spawn (production spawnSession)', () => {
  function placeOnSlot(manager: SessionManager): void {
    manager.setAntigravityPlacementResolver(() => ({ kind: 'antigravity', configHome: slot, accountId: 'acct-1', reservationId: 'res-1', basis: 'reading' }) as never);
  }

  it('writes the work-home hook before the job launches', async () => {
    writeAdapter();
    const { manager } = makeManager('antigravity-cli');
    placeOnSlot(manager);
    try { await manager.spawnSession({ name: 'agy-job', prompt: 'do it', framework: 'antigravity-cli' } as never); } catch { /* later launch gates are not under test */ }
    const hooks = JSON.parse(fs.readFileSync(agyHooksConfigPath(workHome), 'utf8')) as Record<string, unknown>;
    expect(Object.keys(hooks)).toEqual(['instar-guards']);
  });

  it('a refusal releases the quota reservation and fails the job with the named cause', async () => {
    // No adapter file: the writer refuses.
    const release = vi.spyOn(antigravityQuotaGate(), 'release');
    const { manager } = makeManager('antigravity-cli');
    placeOnSlot(manager);
    const err = await manager.spawnSession({ name: 'agy-job', prompt: 'do it', framework: 'antigravity-cli' } as never).catch((e) => e);
    expect(isEngineGuardHooksRefusedError(err)).toBe(true);
    expect(release).toHaveBeenCalledWith('acct-1', 'res-1', expect.any(Number));
    expect(newSessionArgvs).toHaveLength(0);
  });
});

describe('Antigravity interactive refusal notice', () => {
  it('tells the conversation in plain words, releases the reservation and rethrows', () => {
    const { manager, notices } = makeManager('antigravity-cli');
    let released = false;
    const call = () => (manager as unknown as {
      ensureEngineWorkHomeHooks(f: string, h: string, r: () => void, t?: { telegramTopicId?: number }): void;
    }).ensureEngineWorkHomeHooks('antigravity-cli', workHome, () => { released = true; }, { telegramTopicId: 42 });
    expect(call).toThrow(EngineGuardHooksRefusedError);
    expect(released).toBe(true);
    expect(notices).toHaveLength(1);
    expect(notices[0].text).toMatch(/could not start because its safety checks could not be set up/);
  });

  it('a job refusal (no conversation target) sends no notice', () => {
    const { manager, notices } = makeManager('antigravity-cli');
    expect(() => (manager as unknown as { ensureEngineWorkHomeHooks(f: string, h: string, r: () => void): void })
      .ensureEngineWorkHomeHooks('antigravity-cli', workHome, () => {})).toThrow(EngineGuardHooksRefusedError);
    expect(notices).toHaveLength(0);
  });
});

describe('Gemini interactive spawn (production spawnInteractiveSession)', () => {
  const entry = ENGINE_PRETOOL_GUARDS['gemini-cli']!;
  const original = entry.checkLaunch!;
  afterEach(() => { entry.checkLaunch = original; });

  it('runs the launch check before the tmux window and launches with its variables', async () => {
    writeAdapter();
    const ghome = path.join(tmpDir, 'ghome');
    fs.mkdirSync(ghome);
    const calls: string[] = [];
    // The real check, pointed at test settings layers instead of this machine's.
    entry.checkLaunch = (input) => {
      calls.push(input.folder);
      expect(newSessionArgvs).toHaveLength(0);
      return original({
        ...input,
        launchEnv: { ...input.launchEnv, GEMINI_CLI_HOME: ghome, GEMINI_CLI_SYSTEM_SETTINGS_PATH: path.join(tmpDir, 'sys', 'settings.json') },
        platform: 'linux', homedir: ghome, isSecureSystemFile: () => true,
      });
    };
    const { manager } = makeManager('gemini-cli');
    try { await manager.spawnInteractiveSession('hello', 'gem-session', { framework: 'gemini-cli', telegramTopicId: 7 } as never); } catch { /* later steps are not under test */ }
    expect(calls).toEqual([tmpDir]);
    expect(fs.existsSync(geminiProjectSettingsPath(tmpDir))).toBe(true);
    const argv = newSessionArgvs.at(-1) ?? [];
    const env = argv.filter((_a, i) => argv[i - 1] === '-e');
    expect(env).toContain('GEMINI_CLI_TRUST_WORKSPACE=true');
    expect(env).toContain(`GEMINI_CLI_INSTAR_PROJECT_DIR=${tmpDir}`);
  });

  it('a refusal tells the conversation and opens no tmux window', async () => {
    entry.checkLaunch = () => { throw new EngineGuardHooksRefusedError('Gemini CLI', 'This Gemini session could not start: test reason.', 'test detail'); };
    const { manager, notices } = makeManager('gemini-cli');
    const err = await manager.spawnInteractiveSession('hello', 'gem-session', { framework: 'gemini-cli', telegramTopicId: 7 } as never).catch((e) => e);
    expect(isEngineGuardHooksRefusedError(err)).toBe(true);
    expect(notices.map((n) => n.text)).toContain('This Gemini session could not start: test reason.');
    expect(newSessionArgvs).toHaveLength(0);
  });
});

describe('Antigravity interactive refusal through the production spawn', () => {
  it('spawnInteractiveSession: a hooks refusal releases the session placement, tells the conversation, opens no window', async () => {
    // No adapter file: the writer refuses.
    const release = vi.spyOn(antigravityQuotaGate(), 'release');
    const { manager, notices } = makeManager('antigravity-cli');
    manager.setAntigravitySessionPlanner(() => ({ kind: 'antigravity', accountId: 'acct-1', reservationId: 'res-1', home: workHome, launch: {} }) as never);
    const err = await manager.spawnInteractiveSession('hello', 'agy-session', { framework: 'antigravity-cli', telegramTopicId: 9 } as never).catch((e) => e);
    expect(isEngineGuardHooksRefusedError(err)).toBe(true);
    expect(release).toHaveBeenCalledWith('acct-1', 'res-1', expect.any(Number));
    expect(notices.some((n) => /safety checks could not be set up/.test(n.text))).toBe(true);
    expect(newSessionArgvs).toHaveLength(0);
    expect(fs.existsSync(reviewHooksPath(path.join(slot, 'toolless')))).toBe(false);
  });
});

describe('Gemini launch check with no tmux server yet', () => {
  const entry = ENGINE_PRETOOL_GUARDS['gemini-cli']!;
  const original = entry.checkLaunch!;
  afterEach(() => { entry.checkLaunch = original; delete process.env.GEMINI_RESTRICTED_MODE; });

  it('falls back to this process\'s environment: an inherited restricted mode refuses', async () => {
    writeAdapter();
    tmuxServer.down = true;
    process.env.GEMINI_RESTRICTED_MODE = 'true';
    let seenEnv: ReadonlyMap<string, string> | null = null;
    entry.checkLaunch = (input) => { seenEnv = input.tmuxGlobalEnv; return original(input); };
    const { manager, notices } = makeManager('gemini-cli');
    const err = await manager.spawnInteractiveSession('hello', 'gem-session', { framework: 'gemini-cli', telegramTopicId: 7 } as never).catch((e) => e);
    expect(seenEnv).not.toBeNull();
    expect((seenEnv as unknown as Map<string, string>).get('GEMINI_RESTRICTED_MODE')).toBe('true');
    expect(isEngineGuardHooksRefusedError(err)).toBe(true);
    expect(notices.some((n) => n.text.includes('GEMINI_RESTRICTED_MODE'))).toBe(true);
    expect(newSessionArgvs).toHaveLength(0);
  });
});
