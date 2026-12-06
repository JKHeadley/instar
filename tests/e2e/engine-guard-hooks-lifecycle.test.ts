/**
 * E2E Tier 3 — the engine pre-tool guards are alive on the production path
 * (docs/specs/engine-guard-hooks-agy-gemini.md §4.1):
 *  1. `instar init` installs the adapter beside the two guards it runs;
 *  2. the per-engine table writes an Antigravity work home's hooks file and a Gemini project
 *     settings file for that agent;
 *  3. the exact command each engine would run (the agy hooks.json command through `sh -c`, the
 *     Gemini settings command with the launch variables) blocks a catastrophic shell command
 *     and allows a harmless one, using the installed guard unchanged.
 * The engines themselves are not run here; the live proof on a throwaway agent (§4.2) covers that.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initProject } from '../../src/commands/init.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ENGINE_PRETOOL_GUARDS } from '../../src/providers/adapters/engineSessionHooks.js';
import { agyHooksConfigPath } from '../../src/providers/adapters/antigravity-cli/workHomeHooks.js';
import { geminiProjectSettingsPath } from '../../src/providers/adapters/gemini-cli/geminiGuardHooks.js';

let tmp: string;
let project: string;
const CATASTROPHIC = 'mkfs.ext4 /dev/disk9';
const originalCwd = process.cwd();

beforeAll(async () => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'engine-guard-e2e-')));
  process.chdir(tmp);
  try {
    await initProject({ name: 'guard-agent', skipPrereqs: true });
  } finally {
    process.chdir(originalCwd);
  }
  project = path.join(tmp, 'guard-agent');
}, 120_000);

afterAll(() => {
  SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'engine-guard-hooks-lifecycle.test:cleanup' });
});

function decision(stdout: string): Record<string, unknown> {
  return JSON.parse(stdout.trim().split('\n').pop() as string);
}

describe('engine pre-tool guards: alive end to end', () => {
  it('init installs the adapter next to both guards', () => {
    const hooks = path.join(project, '.instar', 'hooks', 'instar');
    for (const f of ['engine-pretool-adapter.js', 'dangerous-command-guard.sh', 'external-operation-gate.js']) {
      expect(fs.existsSync(path.join(hooks, f)), f).toBe(true);
    }
  });

  it('Antigravity: the work-home hook command blocks a catastrophic command and allows a harmless one', () => {
    const home = path.join(tmp, 'agy-tools');
    fs.mkdirSync(home);
    ENGINE_PRETOOL_GUARDS['antigravity-cli']!.prepareWorkHome!(home, { agentHome: project, agentId: 'guard-agent', machineId: 'm1', nodePath: process.execPath });
    const file = JSON.parse(fs.readFileSync(agyHooksConfigPath(home), 'utf8')) as Record<string, { PreToolUse: Array<{ hooks: Array<{ command: string }> }> }>;
    const command = file['instar-guards'].PreToolUse[0].hooks[0].command;
    const run = (cmd: string) => spawnSync('sh', ['-c', command], {
      input: JSON.stringify({ toolCall: { name: 'run_command', args: { CommandLine: cmd } } }),
      env: { ...process.env, HOME: home, INSTAR_AGENT_HOME: project }, encoding: 'utf8', timeout: 30_000,
    });
    const bad = run(CATASTROPHIC);
    expect(bad.status).toBe(0);
    expect(decision(bad.stdout).decision).toBe('deny');
    expect(decision(run('ls').stdout).decision).toBe('allow');
  });

  it('Gemini: the project hook command with the launch variables blocks a catastrophic command', () => {
    const ghome = path.join(tmp, 'ghome');
    fs.mkdirSync(ghome);
    const checked = ENGINE_PRETOOL_GUARDS['gemini-cli']!.checkLaunch!({
      folder: project, agentHome: project, machineId: 'm1', nodePath: process.execPath, engineVersion: '0.72.0',
      launchEnv: { GEMINI_CLI_HOME: ghome, GEMINI_CLI_SYSTEM_SETTINGS_PATH: path.join(tmp, 'sys', 'settings.json') },
      tmuxGlobalEnv: null, platform: 'linux', homedir: ghome, isSecureSystemFile: () => true,
    });
    const settings = JSON.parse(fs.readFileSync(geminiProjectSettingsPath(project), 'utf8')) as { hooks: { BeforeTool: Array<{ hooks: Array<{ command: string }> }> } };
    const command = settings.hooks.BeforeTool[0].hooks[0].command;
    const run = (cmd: string) => spawnSync('sh', ['-c', command], {
      input: JSON.stringify({ tool_name: 'run_shell_command', tool_input: { command: cmd } }),
      env: { ...process.env, ...checked.envOverrides }, encoding: 'utf8', timeout: 30_000,
    });
    const bad = run(CATASTROPHIC);
    expect(bad.status).toBe(0);
    expect(decision(bad.stdout).decision).toBe('deny');
    expect(decision(run('echo ok').stdout).decision).toBe('allow');
  });

  it('a hand-started Gemini run (no launch variables) is unaffected: the hook exits 0 silently', () => {
    const settings = JSON.parse(fs.readFileSync(geminiProjectSettingsPath(project), 'utf8')) as { hooks: { BeforeTool: Array<{ hooks: Array<{ command: string }> }> } };
    const env = { ...process.env };
    delete env.GEMINI_CLI_INSTAR_ADAPTER;
    const r = spawnSync('sh', ['-c', settings.hooks.BeforeTool[0].hooks[0].command], { input: '{}', env, encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(r.stdout.trim()).toBe('');
  });
});
