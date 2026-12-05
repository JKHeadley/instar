/**
 * Unit — the Pi guard's launch member, operator-settings read and notice record, the one-shot and
 * RPC builders, pipe-mode support and the rollback deletion step (docs/specs/pi-pretool-guard.md
 * §2.3, §2.4, §4.1, §5).
 */
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  COMMAND_GUARD_READ_FIX_MARKER,
  PI_ADAPTER_PROTOCOL_MARKER,
  claimPiSettingsNotice,
  piGuardExtensionPath,
  piSettingsNoticeText,
  preparePiGuardLaunch,
  readPiOperatorSettings,
  renderPiGuardExtension,
} from '../../src/providers/adapters/pi-cli/guardExtension.js';
import { buildPiOneShotArgv } from '../../src/providers/adapters/pi-cli/transport/piSpawn.js';
import { pipeModeSupported } from '../../src/providers/adapters/engineSessionHooks.js';
import { enginePretoolAdapterPath, isEngineGuardHooksRefusedError } from '../../src/core/engineGuardHooks.js';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const roots: string[] = [];
const GUARD = (new PostUpdateMigrator({ stateDir: '/tmp/no-state', projectDir: '/tmp/no-proj', port: 4042, projectName: 'x', hasTelegram: false } as never) as unknown as { getDangerousCommandGuard(): string }).getDangerousCommandGuard();
function freshHome(opts: { adapter?: string | null; guard?: string } = {}): string {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'pi-launch-'));
  roots.push(home);
  const adapter = enginePretoolAdapterPath(home);
  fs.mkdirSync(path.dirname(adapter), { recursive: true });
  if (opts.adapter !== null) fs.writeFileSync(adapter, opts.adapter ?? PostUpdateMigrator.getEnginePretoolAdapter());
  fs.writeFileSync(path.join(path.dirname(adapter), 'dangerous-command-guard.sh'), opts.guard ?? GUARD);
  return home;
}

afterAll(() => {
  for (const r of roots) SafeFsExecutor.safeRmSync(r, { recursive: true, force: true, operation: 'pi-guard-launch.test:cleanup' });
});

const NODE = process.execPath;
const launch = (home: string, argv: string[] = ['pi']) => preparePiGuardLaunch({ agentHome: home, nodePath: NODE, engineVersion: '0.78.1', argv });

function refusal(fn: () => unknown): string {
  try { fn(); } catch (err) {
    expect(isEngineGuardHooksRefusedError(err)).toBe(true);
    return (err as { detail: string }).detail;
  }
  throw new Error('expected a refusal');
}

describe('preparePiGuardLaunch', () => {
  it('writes the extension when missing, leaves it when equal, rewrites it when different', () => {
    const home = freshHome();
    const ext = piGuardExtensionPath(home);
    expect(launch(home).extensionState).toBe('written');
    expect(fs.readFileSync(ext, 'utf8')).toBe(renderPiGuardExtension());
    expect(launch(home).extensionState).toBe('unchanged');
    fs.writeFileSync(ext, '// tampered\n');
    expect(launch(home).extensionState).toBe('written');
    expect(fs.readFileSync(ext, 'utf8')).toBe(renderPiGuardExtension());
  });

  it('never writes the adapter', () => {
    const home = freshHome();
    const adapter = enginePretoolAdapterPath(home);
    const before = fs.readFileSync(adapter, 'utf8');
    launch(home);
    expect(fs.readFileSync(adapter, 'utf8')).toBe(before);
  });

  it('returns the argv and the three variables', () => {
    const home = freshHome();
    const r = launch(home);
    expect(r.argv).toEqual(['--offline', '-ne', '-e', piGuardExtensionPath(home)]);
    expect(r.envOverrides).toEqual({ INSTAR_AGENT_HOME: home, INSTAR_ENGINE_VERSION: '0.78.1', INSTAR_GUARD_NODE: NODE });
  });

  it('accepts a launch already carrying --offline and -ne/--no-extensions, adding neither twice', () => {
    const home = freshHome();
    expect(launch(home, ['pi', '--offline']).argv).toEqual(['-ne', '-e', piGuardExtensionPath(home)]);
    expect(launch(home, ['pi', '-ne']).argv).toEqual(['--offline', '-e', piGuardExtensionPath(home)]);
    expect(launch(home, ['pi', '--no-extensions', '--offline']).argv).toEqual(['-e', piGuardExtensionPath(home)]);
  });

  it.each([['-e'], ['--extension'], ['--extension=/x.js'], ['--no-builtin-tools'], ['-nbt']])('refuses a launch already carrying %s', (flag) => {
    const home = freshHome();
    expect(refusal(() => launch(home, ['pi', flag, 'x']))).toMatch(/would undo the guard/);
  });

  it('refuses when the adapter is missing', () => {
    expect(refusal(() => launch(freshHome({ adapter: null })))).toMatch(/adapter is missing/);
  });

  it('refuses an adapter without the Pi protocol marker (an older adapter)', () => {
    const old = PostUpdateMigrator.getEnginePretoolAdapter().replace(`${PI_ADAPTER_PROTOCOL_MARKER}\n`, '');
    expect(refusal(() => launch(freshHome({ adapter: old })))).toMatch(/does not speak this release's Pi protocol/);
  });

  it('refuses a command guard from before this release (an update that wrote the adapter but not the guard)', () => {
    const old = GUARD.split(COMMAND_GUARD_READ_FIX_MARKER).join('could not parse');
    expect(refusal(() => launch(freshHome({ guard: old })))).toMatch(/command guard .* is from before this release/);
  });

  it('the shipped guard carries the read-fix text', () => {
    expect(GUARD).toContain(COMMAND_GUARD_READ_FIX_MARKER);
  });

  it('the shipped adapter carries the marker near its top', () => {
    expect(PostUpdateMigrator.getEnginePretoolAdapter().split('\n').slice(0, 8)).toContain(PI_ADAPTER_PROTOCOL_MARKER);
  });

  it('refuses when no node is found, or the agent home is relative', () => {
    const home = freshHome();
    expect(refusal(() => preparePiGuardLaunch({ agentHome: home, nodePath: null, engineVersion: 'x', argv: ['pi'] }))).toMatch(/no node/);
    expect(refusal(() => preparePiGuardLaunch({ agentHome: 'relative', nodePath: NODE, engineVersion: 'x', argv: ['pi'] }))).toMatch(/not an absolute path/);
  });

  it('refuses when the extension folder cannot be written', () => {
    if (process.getuid && process.getuid() === 0) return; // root ignores folder permissions
    const home = freshHome();
    const dir = path.dirname(piGuardExtensionPath(home));
    fs.chmodSync(dir, 0o555);
    try {
      expect(refusal(() => launch(home))).toMatch(/could not be written/);
    } finally { fs.chmodSync(dir, 0o755); }
  });
});

describe('readPiOperatorSettings (presence only)', () => {
  let home: string;
  let launchFolder: string;
  let piDir: string;
  beforeEach(() => {
    home = freshHome();
    launchFolder = path.join(home, 'work');
    piDir = path.join(home, 'pi-config');
    fs.mkdirSync(launchFolder, { recursive: true });
    fs.mkdirSync(piDir, { recursive: true });
  });
  const read = (env: NodeJS.ProcessEnv = { PI_CODING_AGENT_DIR: piDir }) => readPiOperatorSettings({ launchFolder, env, homedir: home });

  it('nothing configured → no kinds, nothing unknown', () => {
    expect(read()).toEqual({ kinds: [], unknown: [] });
  });

  it('finds a global extension folder, a settings package, a prefix and a shell path, reading only presence', () => {
    fs.mkdirSync(path.join(piDir, 'extensions'));
    fs.writeFileSync(path.join(piDir, 'extensions', 'mine.ts'), 'export default () => {}');
    fs.writeFileSync(path.join(piDir, 'settings.json'), JSON.stringify({ packages: ['npm:some-pkg'], shellCommandPrefix: 'secret-prefix-value' }));
    fs.mkdirSync(path.join(launchFolder, '.pi'));
    fs.writeFileSync(path.join(launchFolder, '.pi', 'settings.json'), JSON.stringify({ shellPath: '/bin/zsh', extensions: ['./x.ts'] }));
    const r = read();
    expect(r.kinds).toEqual(['extensions', 'packages', 'shell-command-prefix', 'shell-path']);
    expect(JSON.stringify(r)).not.toContain('secret-prefix-value');
    expect(r.unknown).toEqual([]);
  });

  it('resolves PI_CODING_AGENT_DIR from the environment it is given, else ~/.pi/agent', () => {
    fs.mkdirSync(path.join(home, '.pi', 'agent', 'extensions'), { recursive: true });
    fs.writeFileSync(path.join(home, '.pi', 'agent', 'extensions', 'a.ts'), '');
    expect(read({}).kinds).toEqual(['extensions']);
    expect(read().kinds).toEqual([]);
  });

  it('an unreadable settings file is unknown, never "nothing found"', () => {
    fs.writeFileSync(path.join(piDir, 'settings.json'), '{ not json');
    expect(read().unknown).toEqual(['global-settings']);
  });

  it('the notice names what was found and offers the model move only for extensions or packages', () => {
    expect(piSettingsNoticeText(['shell-path'])).not.toMatch(/models\.json/);
    const t = piSettingsNoticeText(['extensions', 'shell-command-prefix']);
    expect(t).toMatch(/your own Pi extensions and your shell command prefix/);
    expect(t).toMatch(/models\.json/);
  });
});

describe('claimPiSettingsNotice', () => {
  it('sends once per machine per set of kinds, and records only after a delivery', () => {
    const home = freshHome();
    let sent = 0;
    const ok = () => { sent += 1; return true; };
    expect(claimPiSettingsNotice(home, 'm1', ['extensions'], () => false)).toBe(false);
    expect(claimPiSettingsNotice(home, 'm1', ['extensions'], ok)).toBe(true);
    expect(claimPiSettingsNotice(home, 'm1', ['extensions'], ok)).toBe(false);
    expect(sent).toBe(1);
    expect(claimPiSettingsNotice(home, 'm1', ['extensions', 'packages'], ok)).toBe(true);
    expect(claimPiSettingsNotice(home, 'm2', ['extensions'], ok)).toBe(true);
    expect(claimPiSettingsNotice(home, 'm1', [], ok)).toBe(false);
    expect(sent).toBe(3);
  });
});

describe('one-shot and RPC calls, pipe mode', () => {
  it('the one-shot argv carries --offline, --no-tools and -ne, with the prompt last', () => {
    for (const model of [undefined, 'some/model']) {
      const argv = buildPiOneShotArgv(model, '--looks-like-a-flag');
      expect(argv).toEqual(expect.arrayContaining(['--offline', '--no-tools', '-ne']));
      expect(argv.at(-1)).toBe('--looks-like-a-flag');
      expect(argv.filter((a) => a === '--looks-like-a-flag')).toHaveLength(1);
    }
  });

  it('the RPC client starts Pi with --offline, --no-tools and -ne, and refuses a bash request without writing to Pi', async () => {
    const { PiRpcClient } = await import('../../src/providers/adapters/pi-cli/transport/rpcClient.js');
    const home = freshHome();
    const argvFile = path.join(home, 'argv.json');
    const stdinFile = path.join(home, 'stdin.txt');
    const fake = path.join(home, 'fake-pi.js');
    fs.writeFileSync(fake, `#!${process.execPath}\nrequire('node:fs').writeFileSync(${JSON.stringify(argvFile)}, JSON.stringify(process.argv.slice(2)));\nprocess.stdin.on('data', (c) => require('node:fs').appendFileSync(${JSON.stringify(stdinFile)}, c));\nsetTimeout(() => process.exit(0), 1500);\n`, { mode: 0o755 });
    const client = PiRpcClient.spawn({ binaryPath: fake, cwd: home } as never);
    const r = await client.request({ type: 'bash', command: 'echo hi' });
    expect(r.success).toBe(false);
    expect(String(r.error)).toMatch(/refused/);
    await new Promise((res) => setTimeout(res, 500));
    expect(JSON.parse(fs.readFileSync(argvFile, 'utf8'))).toEqual(expect.arrayContaining(['--mode', 'rpc', '--offline', '--no-tools', '-ne']));
    expect(fs.existsSync(stdinFile) ? fs.readFileSync(stdinFile, 'utf8') : '').not.toContain('echo hi');
    await client.close();
  });

  it('pipe mode is supported only for Claude Code and Codex', () => {
    expect(pipeModeSupported('claude-code')).toBe(true);
    expect(pipeModeSupported('codex-cli')).toBe(true);
    expect(pipeModeSupported(undefined)).toBe(true); // the server's default framework is Claude Code
    for (const other of ['pi-cli', 'antigravity-cli', 'gemini-cli']) expect(pipeModeSupported(other)).toBe(false);
  });
});
