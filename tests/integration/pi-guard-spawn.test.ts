// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * The production SessionManager spawn paths for Pi's pre-tool guard
 * (docs/specs/pi-pretool-guard.md §2.3, §4.1), with tmux mocked at node:child_process as in the
 * parent's tests/unit/engine-guard-spawn-path.test.ts:
 *  - an interactive Pi session, a resumed one and a Pi job carry `--offline -ne -e <extension>`
 *    right after the binary and the guard's variables, and the extension is written first;
 *  - a Pi job needs no agy work home;
 *  - with the adapter missing, the spawn is refused before any tmux window, and an interactive
 *    spawn tells its conversation.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const mockTmuxSessions = new Set<string>();
const newSessionArgvs: string[][] = [];

vi.mock('node:child_process', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:child_process')>();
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
    if (args[0] === 'show-environment') return '';
    if (args[0] === 'display-message') return 'node||node';
    if (args[0] === '--version') return '0.78.1';
    return '';
  };
  return {
    ...real,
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
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { isEngineGuardHooksRefusedError } from '../../src/core/engineGuardHooks.js';
import { piGuardExtensionPath, renderPiGuardExtension } from '../../src/providers/adapters/pi-cli/guardExtension.js';
import { installEnginePretoolAdapter } from '../helpers/enginePretoolAdapterFixture.js';

const PI = '/usr/local/bin/pi';
let tmpDir: string;

function writeGuardFiles(): void {
  installEnginePretoolAdapter(tmpDir);
  const guard = (new PostUpdateMigrator({ stateDir: path.join(tmpDir, '.instar'), projectDir: tmpDir, port: 4042, projectName: 'proj', hasTelegram: false } as never) as unknown as { getDangerousCommandGuard(): string }).getDangerousCommandGuard();
  fs.writeFileSync(path.join(tmpDir, '.instar', 'hooks', 'instar', 'dangerous-command-guard.sh'), guard, { mode: 0o755 });
}

function makeManager(): { manager: SessionManager; notices: Array<{ text: string; key: string }> } {
  const stateDir = path.join(tmpDir, 'state');
  fs.mkdirSync(stateDir, { recursive: true });
  const state = new StateManager(stateDir);
  const config: SessionManagerConfig = {
    tmuxPath: '/usr/bin/tmux',
    claudePath: '/usr/local/bin/claude',
    frameworkBinaryPaths: { 'claude-code': '/usr/local/bin/claude', 'pi-cli': PI },
    projectName: 'proj',
    projectDir: tmpDir,
    maxSessions: 10,
    protectedSessions: [],
    completionPatterns: ['has been automatically paused'],
    framework: 'pi-cli',
    enabledFrameworks: ['pi-cli'],
    authToken: 'instar-real-token',
  } as SessionManagerConfig;
  const manager = new SessionManager(config, state, { bindMaintenanceTickForTesting: () => { /* not driven */ } });
  (manager as unknown as { waitForClaudeReadyWithRetry: () => Promise<boolean> }).waitForClaudeReadyWithRetry = async () => true;
  (manager as unknown as { currentMemoryPressure: () => string }).currentMemoryPressure = () => 'normal';
  const notices: Array<{ text: string; key: string }> = [];
  manager.setAgyUserNotifier((_t, text, key) => { notices.push({ text, key }); });
  return { manager, notices };
}

/** The Pi binary's position in the launched command, and what follows it. */
function piArgs(): string[] {
  const argv = newSessionArgvs.at(-1) ?? [];
  const joined = argv.join(' ');
  const at = joined.indexOf(PI);
  expect(at, `pi binary in: ${joined}`).toBeGreaterThanOrEqual(0);
  return joined.slice(at + PI.length).trim().split(/\s+/).map((s) => s.replace(/^'|'$/g, ''));
}
function envOf(): string[] {
  const argv = newSessionArgvs.at(-1) ?? [];
  return argv.filter((_a, i) => argv[i - 1] === '-e');
}
function expectGuarded(): void {
  const args = piArgs();
  // Inserted right after the binary; --offline is added only when the launch lacks it (jobs carry it already).
  const at = args.indexOf('-e');
  expect(args.slice(0, at)).toContain('-ne');
  expect(args[at + 1]).toBe(piGuardExtensionPath(tmpDir));
  expect(args.filter((a) => a === '--offline')).toHaveLength(1);
  expect(fs.readFileSync(piGuardExtensionPath(tmpDir), 'utf8')).toBe(renderPiGuardExtension());
  expect(envOf().some((e) => e.startsWith('INSTAR_AGENT_HOME='))).toBe(true);
}

beforeEach(() => {
  tmpDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pi-guard-spawn-')));
  mockTmuxSessions.clear();
  newSessionArgvs.length = 0;
});
afterEach(() => {
  vi.restoreAllMocks();
  SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/integration/pi-guard-spawn.test.ts' });
});

describe('Pi spawns carry the guard (production SessionManager paths)', () => {
  it('an interactive session', async () => {
    writeGuardFiles();
    const { manager } = makeManager();
    try { await manager.spawnInteractiveSession('hello', 'pi-session', { framework: 'pi-cli', telegramTopicId: 7 } as never); } catch { /* later steps are not under test */ }
    expectGuarded();
  });

  it('a resumed session keeps the guard and its session id', async () => {
    writeGuardFiles();
    const { manager } = makeManager();
    const id = '0b7e6a52-6c1f-4d55-9b7e-3a1f2c9d8e01';
    try { await manager.spawnInteractiveSession('hello', 'pi-resumed', { framework: 'pi-cli', telegramTopicId: 7, resumeSessionId: id } as never); } catch { /* later steps are not under test */ }
    expectGuarded();
    expect(piArgs()).toContain(id);
  });

  it('a job, with no agy work home anywhere', async () => {
    writeGuardFiles();
    const { manager } = makeManager();
    try { await manager.spawnSession({ name: 'pi-job', prompt: 'do it', framework: 'pi-cli' } as never); } catch { /* later launch gates are not under test */ }
    expectGuarded();
    expect(fs.existsSync(path.join(tmpDir, 'accounts'))).toBe(false);
  });
});

describe('Pi spawn refusals', () => {
  it('interactive: a missing adapter refuses before any window and tells the conversation', async () => {
    const { manager, notices } = makeManager();
    const err = await manager.spawnInteractiveSession('hello', 'pi-session', { framework: 'pi-cli', telegramTopicId: 7 } as never).catch((e) => e);
    expect(isEngineGuardHooksRefusedError(err)).toBe(true);
    expect(newSessionArgvs).toHaveLength(0);
    expect(notices).toHaveLength(1);
  });

  it('job: a missing adapter refuses before any window and sends no notice', async () => {
    const { manager, notices } = makeManager();
    const err = await manager.spawnSession({ name: 'pi-job', prompt: 'do it', framework: 'pi-cli' } as never).catch((e) => e);
    expect(isEngineGuardHooksRefusedError(err)).toBe(true);
    expect(newSessionArgvs).toHaveLength(0);
    expect(notices).toHaveLength(0);
  });
});
