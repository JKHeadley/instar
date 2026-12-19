/**
 * Unit — the Gemini project-settings installer, the launch-folder decision and the launch check
 * (docs/specs/engine-guard-hooks-agy-gemini.md §2.3, §2.4, §4.1). Settings layers are written
 * into temp folders; the system layers are pointed at temp files through the launch variables
 * Gemini itself reads, so nothing outside the temp folder is touched.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';
import { readEngineGuardRecord, isEngineGuardHooksRefusedError, ENGINE_GUARD_HOOK_NAME } from '../../src/core/engineGuardHooks.js';
import {
  GEMINI_GUARD_HOOK_COMMAND,
  GEMINI_GUARD_LAUNCH_VARS,
  GEMINI_FOLDER_REDIRECT_NOTICE,
  checkGeminiLaunch,
  decideGeminiLaunchFolder,
  expandGeminiString,
  geminiProjectSettingsPath,
  installGeminiHooks,
  planGeminiProjectSettings,
  planGeminiProjectSettingsRemoval,
  readGeminiEngineVersion,
  _resetGeminiVersionCache,
  type GeminiLaunchCheckInput,
} from '../../src/providers/adapters/gemini-cli/geminiGuardHooks.js';

let tmp: string;
let agent: string;
let ghome: string;

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gemini-guard-')));
  agent = path.join(tmp, 'agent');
  ghome = path.join(tmp, 'ghome');
  fs.mkdirSync(path.join(agent, '.instar', 'hooks', 'instar'), { recursive: true });
  fs.writeFileSync(path.join(agent, '.instar', 'hooks', 'instar', 'engine-pretool-adapter.js'), '// adapter', { mode: 0o755 });
  fs.mkdirSync(path.join(ghome, '.gemini'), { recursive: true });
});
afterEach(() => {
  SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'installGeminiHooks.test:cleanup' });
});

function input(over: Partial<GeminiLaunchCheckInput> = {}): GeminiLaunchCheckInput {
  return {
    folder: agent,
    agentHome: agent,
    machineId: 'm-test',
    nodePath: process.execPath,
    engineVersion: '0.72.0',
    launchEnv: {
      GEMINI_CLI_HOME: ghome,
      GEMINI_CLI_SYSTEM_SETTINGS_PATH: path.join(tmp, 'sys', 'settings.json'),
    },
    tmuxGlobalEnv: null,
    redactionExemptsGeminiCliPrefix: true,
    platform: 'linux',
    homedir: ghome,
    isSecureSystemFile: () => true,
    ...over,
  };
}

function refusal(fn: () => unknown): string {
  try { fn(); } catch (err) {
    expect(isEngineGuardHooksRefusedError(err)).toBe(true);
    return (err as { detail: string }).detail;
  }
  throw new Error('expected a refusal');
}

describe('planGeminiProjectSettings / removal', () => {
  it('adds one BeforeTool group with the fixed command and keeps other keys', () => {
    const plan = planGeminiProjectSettings(JSON.stringify({ model: { name: 'x' } }));
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    const before = (plan.next.hooks as { BeforeTool: Array<{ hooks: Array<{ name: string; command: string }> }> }).BeforeTool;
    expect(before).toHaveLength(1);
    expect(before[0].hooks[0].name).toBe(ENGINE_GUARD_HOOK_NAME);
    expect(before[0].hooks[0].command).toBe(GEMINI_GUARD_HOOK_COMMAND);
    expect(plan.next.model).toEqual({ name: 'x' });
  });

  it('moves the Instar hook out of an operator group and keeps the operator hook', () => {
    const first = planGeminiProjectSettings(null);
    if (!first.ok) throw new Error('plan');
    const doc = first.next as { hooks: { BeforeTool: Array<{ matcher: string; hooks: unknown[] }> } };
    doc.hooks.BeforeTool[0].hooks.push({ type: 'command', name: 'mine', command: 'true' });
    const plan = planGeminiProjectSettings(JSON.stringify(doc));
    if (!plan.ok) throw new Error('plan');
    const groups = (plan.next.hooks as { BeforeTool: Array<{ hooks: Array<{ name: string }> }> }).BeforeTool;
    expect(groups).toHaveLength(2);
    expect(groups.flatMap((g) => g.hooks.map((h) => h.name)).sort()).toEqual(['instar-guards', 'mine']);
    expect(plan.changed).toBe(true);
  });

  it('is unchanged on a second plan (idempotent) and accepts comments', () => {
    const p1 = planGeminiProjectSettings('// comment\n{"a":1}');
    if (!p1.ok) throw new Error('plan');
    const p2 = planGeminiProjectSettings(p1.text);
    expect(p2.ok && p2.changed).toBe(false);
  });

  it('an unparsable file is reported, never overwritten', () => {
    expect(planGeminiProjectSettings('{nope').ok).toBe(false);
  });

  it('removal drops only the Instar group and keeps everything else', () => {
    const p = planGeminiProjectSettings(JSON.stringify({ keep: true }));
    if (!p.ok) throw new Error('plan');
    const r = planGeminiProjectSettingsRemoval(p.text);
    expect(r.ok && r.changed).toBe(true);
    if (r.ok) expect(r.next).toEqual({ keep: true });
  });
});

describe('installGeminiHooks', () => {
  it('writes, records the folder, and is unchanged the second time', () => {
    const a = installGeminiHooks(agent, { agentHome: agent, machineId: 'm-test' });
    expect(a.state).toBe('written');
    expect(fs.existsSync(geminiProjectSettingsPath(agent))).toBe(true);
    expect(installGeminiHooks(agent, { agentHome: agent, machineId: 'm-test' }).state).toBe('unchanged');
    expect(readEngineGuardRecord(agent, 'm-test').geminiFolders).toContain(agent);
  });

  it('keeps the settings file out of commits through info/exclude in a repository', () => {
    SafeGitExecutor.execSync(['init', '-q'], { cwd: agent, operation: 'installGeminiHooks.test:init' });
    installGeminiHooks(agent, { agentHome: agent, machineId: 'm-test' });
    const exclude = fs.readFileSync(path.join(agent, '.git', 'info', 'exclude'), 'utf8');
    expect(exclude).toContain('/.gemini/settings.json');
    installGeminiHooks(agent, { agentHome: agent, machineId: 'm-test' });
    expect(fs.readFileSync(path.join(agent, '.git', 'info', 'exclude'), 'utf8').split('/.gemini/settings.json').length).toBe(2);
  });

  it('refuses a settings file it cannot read as settings', () => {
    fs.mkdirSync(path.join(agent, '.gemini'), { recursive: true });
    fs.writeFileSync(geminiProjectSettingsPath(agent), '{broken');
    expect(refusal(() => installGeminiHooks(agent, { agentHome: agent, machineId: 'm-test' }))).toContain('cannot be read as settings');
  });
});

describe('decideGeminiLaunchFolder', () => {
  it('the agent home and folders inside it launch as asked', () => {
    const inside = path.join(agent, 'sub');
    fs.mkdirSync(inside);
    expect(decideGeminiLaunchFolder({ agentHome: agent }).redirected).toBe(false);
    expect(decideGeminiLaunchFolder({ agentHome: agent, requestedCwd: inside }).cwd).toBe(inside);
  });

  it('another folder launches in the agent home, drops the resume reference and carries the notice', () => {
    const other = path.join(tmp, 'other');
    fs.mkdirSync(other);
    const d = decideGeminiLaunchFolder({ agentHome: agent, requestedCwd: other, resumeSessionId: 'abc' });
    expect(d).toEqual({ cwd: agent, redirected: true, dropResume: true, notice: GEMINI_FOLDER_REDIRECT_NOTICE });
  });
});

describe('checkGeminiLaunch', () => {
  it('a clean machine passes: the file is written and the five launch variables returned', () => {
    const r = checkGeminiLaunch(input());
    expect(r.install.state).toBe('written');
    expect(r.envOverrides[GEMINI_GUARD_LAUNCH_VARS.trust]).toBe('true');
    expect(r.envOverrides[GEMINI_GUARD_LAUNCH_VARS.node]).toBe(process.execPath);
    expect(r.envOverrides[GEMINI_GUARD_LAUNCH_VARS.adapter]).toBe(path.join(agent, '.instar', 'hooks', 'instar', 'engine-pretool-adapter.js'));
    expect(r.envOverrides[GEMINI_GUARD_LAUNCH_VARS.projectDir]).toBe(agent);
    expect(r.envOverrides[GEMINI_GUARD_LAUNCH_VARS.version]).toBe('0.72.0');
  });

  it('an inherited restricted mode or trust=false refuses, writing nothing', () => {
    expect(refusal(() => checkGeminiLaunch(input({ tmuxGlobalEnv: new Map([['GEMINI_RESTRICTED_MODE', 'true']]) })))).toContain('GEMINI_RESTRICTED_MODE');
    expect(refusal(() => checkGeminiLaunch(input({ launchEnv: { ...input().launchEnv, GEMINI_CLI_TRUST_WORKSPACE: 'false' } })))).toContain('GEMINI_CLI_TRUST_WORKSPACE');
    expect(fs.existsSync(geminiProjectSettingsPath(agent))).toBe(false);
  });

  it('a DO_NOT_TRUST rule covering the folder refuses', () => {
    fs.writeFileSync(path.join(ghome, '.gemini', 'trustedFolders.json'), JSON.stringify({ [agent]: 'DO_NOT_TRUST' }));
    expect(refusal(() => checkGeminiLaunch(input()))).toContain('DO_NOT_TRUST');
  });

  it('hooksConfig.enabled false in the user layer refuses', () => {
    fs.writeFileSync(path.join(ghome, '.gemini', 'settings.json'), JSON.stringify({ hooksConfig: { enabled: false } }));
    expect(refusal(() => checkGeminiLaunch(input()))).toContain('hooksConfig.enabled');
  });

  it('a system layer that disables instar-guards refuses; an insecure system file is ignored as Gemini ignores it', () => {
    const sys = path.join(tmp, 'sys');
    fs.mkdirSync(sys, { recursive: true });
    fs.writeFileSync(path.join(sys, 'settings.json'), JSON.stringify({ hooksConfig: { disabled: ['instar-guards'] } }));
    expect(refusal(() => checkGeminiLaunch(input()))).toContain('hooksConfig.disabled');
    expect(checkGeminiLaunch(input({ isSecureSystemFile: () => false })).install.path).toBe(geminiProjectSettingsPath(agent));
  });

  it('a disabled entry written as a variable reference is expanded before the check', () => {
    fs.writeFileSync(path.join(ghome, '.gemini', 'settings.json'), JSON.stringify({ hooksConfig: { disabled: ['$OFF'] } }));
    expect(refusal(() => checkGeminiLaunch(input({ launchEnv: { ...input().launchEnv, OFF: 'instar-guards' } })))).toContain('hooksConfig.disabled');
  });

  it('a twin hook in another layer refuses', () => {
    fs.writeFileSync(path.join(ghome, '.gemini', 'settings.json'), JSON.stringify({ hooks: { BeforeTool: [{ matcher: '.*', hooks: [{ type: 'command', name: 'instar-guards', command: GEMINI_GUARD_HOOK_COMMAND }] }] } }));
    expect(refusal(() => checkGeminiLaunch(input()))).toContain('second instar-guards');
  });

  it('redaction on an unproven version refuses; on a version whose source exempts the prefix it passes', () => {
    fs.writeFileSync(path.join(ghome, '.gemini', 'settings.json'), JSON.stringify({ security: { environmentVariableRedaction: { enabled: true } } }));
    expect(refusal(() => checkGeminiLaunch(input({ redactionExemptsGeminiCliPrefix: false })))).toContain('environmentVariableRedaction');
    expect(checkGeminiLaunch(input()).install.state).toBe('written');
  });

  it('an unreadable user layer refuses', () => {
    fs.writeFileSync(path.join(ghome, '.gemini', 'settings.json'), '{not settings');
    expect(refusal(() => checkGeminiLaunch(input()))).toContain('cannot be read as settings');
  });

  it('no executable node, or a missing adapter, refuses', () => {
    expect(refusal(() => checkGeminiLaunch(input({ nodePath: null })))).toContain('no executable node');
    SafeFsExecutor.safeUnlinkSync(path.join(agent, '.instar', 'hooks', 'instar', 'engine-pretool-adapter.js'), { operation: 'installGeminiHooks.test:adapter' });
    expect(refusal(() => checkGeminiLaunch(input()))).toContain('adapter is missing');
  });
});

describe('helpers', () => {
  it('expandGeminiString follows Gemini: $NAME, ${NAME}, ${NAME:-default}, unresolved left as written', () => {
    expect(expandGeminiString('$A-${B}-${C:-dflt}-$D', { A: 'a', B: 'b' })).toEqual({ value: 'a-b-dflt-$D', unresolved: ['D'] });
  });

  it('readGeminiEngineVersion reads the nearest @google/gemini-cli package.json, else unknown', () => {
    _resetGeminiVersionCache();
    const pkg = path.join(tmp, 'pkg');
    fs.mkdirSync(path.join(pkg, 'dist'), { recursive: true });
    fs.writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({ name: '@google/gemini-cli', version: '0.72.0' }));
    fs.writeFileSync(path.join(pkg, 'dist', 'index.js'), '');
    expect(readGeminiEngineVersion(path.join(pkg, 'dist', 'index.js'))).toBe('0.72.0');
    expect(readGeminiEngineVersion(path.join(tmp, 'missing'))).toBe('unknown');
  });
});

describe('fail-closed and hands-off cases', () => {
  it('an unreadable .env with an unresolved hook-related reference refuses', () => {
    fs.writeFileSync(path.join(ghome, '.gemini', 'settings.json'), JSON.stringify({ hooksConfig: { disabled: ['$FROM_DOTENV'] } }));
    const env = path.join(agent, '.env');
    fs.writeFileSync(env, 'FROM_DOTENV=instar-guards\n', { mode: 0o000 });
    try {
      expect(refusal(() => checkGeminiLaunch(input()))).toContain('unreadable .env');
    } finally { fs.chmodSync(env, 0o600); }
  });

  it('never touches the user-level, system, system-defaults, trusted-folders or trusted-hooks files', () => {
    const sys = path.join(tmp, 'sys');
    fs.mkdirSync(sys, { recursive: true });
    const files: Record<string, string> = {
      [path.join(ghome, '.gemini', 'settings.json')]: '{"model":{"name":"user"}}',
      [path.join(sys, 'settings.json')]: '{"model":{"name":"system"}}',
      [path.join(sys, 'system-defaults.json')]: '{"ui":{}}',
      [path.join(ghome, '.gemini', 'trustedFolders.json')]: '{}',
      [path.join(ghome, '.gemini', 'trusted_hooks.json')]: '{"x":[]}',
    };
    for (const [f, text] of Object.entries(files)) fs.writeFileSync(f, text);
    const before = fs.readdirSync(path.join(ghome, '.gemini')).sort();
    checkGeminiLaunch(input());
    for (const [f, text] of Object.entries(files)) expect(fs.readFileSync(f, 'utf8'), f).toBe(text);
    expect(fs.readdirSync(path.join(ghome, '.gemini')).sort()).toEqual(before);
  });

  it('a worktree of the agent repository launches there and gets its own settings file', () => {
    SafeGitExecutor.execSync(['init', '-q'], { cwd: agent, operation: 'installGeminiHooks.test:init-wt' });
    // A linked worktree, laid out by hand exactly as git records one.
    const wt = path.join(tmp, 'agent-wt');
    const meta = path.join(agent, '.git', 'worktrees', 'agent-wt');
    fs.mkdirSync(meta, { recursive: true });
    fs.mkdirSync(wt);
    fs.writeFileSync(path.join(wt, '.git'), `gitdir: ${meta}\n`);
    fs.writeFileSync(path.join(meta, 'gitdir'), `${path.join(wt, '.git')}\n`);
    fs.writeFileSync(path.join(meta, 'commondir'), '../..\n');
    fs.writeFileSync(path.join(meta, 'HEAD'), 'ref: refs/heads/wt\n');
    const d = decideGeminiLaunchFolder({ agentHome: agent, requestedCwd: wt });
    expect(d.redirected).toBe(false);
    installGeminiHooks(wt, { agentHome: agent, machineId: 'm-test' });
    expect(fs.existsSync(geminiProjectSettingsPath(wt))).toBe(true);
    expect(fs.existsSync(geminiProjectSettingsPath(agent))).toBe(false);
    expect(readEngineGuardRecord(agent, 'm-test').geminiFolders).toContain(wt);
  });

  it('a settings file the repository already tracks is still written and reported once', () => {
    SafeGitExecutor.execSync(['init', '-q'], { cwd: agent, operation: 'installGeminiHooks.test:init-tracked' });
    fs.mkdirSync(path.join(agent, '.gemini'), { recursive: true });
    fs.writeFileSync(geminiProjectSettingsPath(agent), '{"model":{"name":"team"}}');
    SafeGitExecutor.execSync(['add', '.gemini/settings.json'], { cwd: agent, operation: 'installGeminiHooks.test:track' });
    const first = installGeminiHooks(agent, { agentHome: agent, machineId: 'm-test' });
    expect(first.state).toBe('written');
    expect(first.trackedFileChanged).toBe(true);
    expect(installGeminiHooks(agent, { agentHome: agent, machineId: 'm-test' }).trackedFileChanged).toBe(false);
  });

  it('a tracked file changed back by someone else is rewritten, but not reported a second time', () => {
    SafeGitExecutor.execSync(['init', '-q'], { cwd: agent, operation: 'installGeminiHooks.test:init-tracked2' });
    fs.mkdirSync(path.join(agent, '.gemini'), { recursive: true });
    fs.writeFileSync(geminiProjectSettingsPath(agent), '{"model":{"name":"team"}}');
    SafeGitExecutor.execSync(['add', '.gemini/settings.json'], { cwd: agent, operation: 'installGeminiHooks.test:track2' });
    expect(installGeminiHooks(agent, { agentHome: agent, machineId: 'm-test' }).trackedFileChanged).toBe(true);
    fs.writeFileSync(geminiProjectSettingsPath(agent), '{"model":{"name":"team"}}'); // e.g. a checkout restored it
    const again = installGeminiHooks(agent, { agentHome: agent, machineId: 'm-test' });
    expect(again.state).toBe('written');
    expect(again.trackedFileChanged).toBe(false);
  });

  it('a headless Gemini launch carries no guard launch variables', async () => {
    const { buildHeadlessLaunch } = await import('../../src/core/frameworkSessionLaunch.js');
    const spec = buildHeadlessLaunch('gemini-cli', { binaryPath: '/usr/local/bin/gemini', prompt: 'hi' } as never);
    for (const v of Object.values(GEMINI_GUARD_LAUNCH_VARS)) expect(spec.envOverrides[v], v).toBeUndefined();
  });
});
