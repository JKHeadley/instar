/**
 * Wiring integrity — the engine pre-tool guards (docs/specs/engine-guard-hooks-agy-gemini.md
 * §2.3, §2.4, §2.7, §4.1): the per-engine table entries are present and delegate to the real
 * writers (not no-ops), and every call site the spec names calls through the table.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ENGINE_PRETOOL_GUARDS, GEMINI_REDACTION_PREFIX_EXEMPT_VERSIONS } from '../../src/providers/adapters/engineSessionHooks.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { readEngineGuardRecord } from '../../src/core/engineGuardHooks.js';
import { agyHooksConfigPath } from '../../src/providers/adapters/antigravity-cli/workHomeHooks.js';
import { geminiProjectSettingsPath } from '../../src/providers/adapters/gemini-cli/geminiGuardHooks.js';

const ROOT = path.resolve(__dirname, '../..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let tmp: string;
let agent: string;
beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'guard-wiring-')));
  agent = path.join(tmp, 'agent');
  fs.mkdirSync(path.join(agent, '.instar', 'hooks', 'instar'), { recursive: true });
  fs.writeFileSync(path.join(agent, '.instar', 'hooks', 'instar', 'engine-pretool-adapter.js'), '//', { mode: 0o755 });
});
afterEach(() => SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'engine-guard-hooks-wiring.test:cleanup' }));

describe('per-engine table', () => {
  it('has an Antigravity entry that writes the work-home hook and records it', () => {
    const g = ENGINE_PRETOOL_GUARDS['antigravity-cli'];
    expect(g?.prepareWorkHome).toBeTypeOf('function');
    expect(g?.refreshWorkHomes).toBeTypeOf('function');
    const home = path.join(tmp, 'tools');
    fs.mkdirSync(home);
    const r = g!.prepareWorkHome!(home, { agentHome: agent, agentId: 'agent', machineId: 'm1', nodePath: process.execPath });
    expect(r.state).toBe('written');
    expect(fs.existsSync(agyHooksConfigPath(home))).toBe(true);
    expect(readEngineGuardRecord(agent, 'm1').agyWorkHomes).toContain(home);
    expect(g!.versionEnvName).toBe('INSTAR_ENGINE_VERSION');
  });

  it('has a Gemini entry whose launch check writes the project file and returns the launch variables', () => {
    const g = ENGINE_PRETOOL_GUARDS['gemini-cli'];
    expect(g?.decideLaunchFolder).toBeTypeOf('function');
    expect(g?.checkLaunch).toBeTypeOf('function');
    const ghome = path.join(tmp, 'ghome');
    fs.mkdirSync(ghome);
    const r = g!.checkLaunch!({
      folder: agent, agentHome: agent, machineId: 'm1', nodePath: process.execPath, engineVersion: '0.72.0',
      launchEnv: { GEMINI_CLI_HOME: ghome, GEMINI_CLI_SYSTEM_SETTINGS_PATH: path.join(tmp, 'sys', 'settings.json') },
      tmuxGlobalEnv: null, platform: 'linux', homedir: ghome, isSecureSystemFile: () => true,
    });
    expect(fs.existsSync(geminiProjectSettingsPath(agent))).toBe(true);
    expect(Object.keys(r.envOverrides)).toHaveLength(5);
    expect(g!.versionEnvName).toBe('GEMINI_CLI_INSTAR_ENGINE_VERSION');
  });

  it('decides the redaction rule only from proven-source versions', () => {
    expect(GEMINI_REDACTION_PREFIX_EXEMPT_VERSIONS).toContain('0.72.0');
  });

  it('engines without a different hook contract have no entry', () => {
    expect(ENGINE_PRETOOL_GUARDS['claude-code']).toBeUndefined();
    expect(ENGINE_PRETOOL_GUARDS['codex-cli']).toBeUndefined();
  });
});

describe('call sites', () => {
  const sm = read('src/core/SessionManager.ts');
  const wiring = read('src/commands/antigravityWiring.ts');
  const server = read('src/commands/server.ts');

  it('SessionManager writes the work-home hook at both the job and interactive spawn', () => {
    expect(sm.match(/this\.ensureEngineWorkHomeHooks\(/g)?.length).toBe(2);
  });

  it('SessionManager runs the folder decision before the browser-profile check and the launch check before tmux', () => {
    const decide = sm.indexOf('launchGuard.decideLaunchFolder(');
    const browser = sm.indexOf('assertBrowserMcpProfilesSafe(options?.cwd ?? this.config.projectDir, framework');
    const check = sm.indexOf('launchGuard.checkLaunch(');
    expect(decide).toBeGreaterThan(0);
    expect(decide).toBeLessThan(browser);
    expect(check).toBeGreaterThan(browser);
  });

  it('SessionManager has no engine-name branch for the guards (table only)', () => {
    const block = sm.slice(sm.indexOf('private ensureEngineWorkHomeHooks'), sm.indexOf('private ensureEngineWorkHomeHooks') + 2500);
    expect(block).not.toMatch(/'gemini-cli'|'antigravity-cli'/);
  });

  it('the agy boot refresh and the drift repair both refresh the hooks through the table', () => {
    expect(wiring.match(/refreshWorkHomes\?\.\(/g)?.length).toBe(2);
  });

  it('the server starts the guard signals', () => {
    expect(server).toContain("import('./engineGuardWiring.js')");
  });

  it('the agy admission drift check includes the hooks file', () => {
    expect(read('src/providers/adapters/antigravity-cli/admission.ts')).toContain('agyHooksDrift(');
  });
});
