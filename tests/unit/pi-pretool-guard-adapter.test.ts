/**
 * Unit — the engine pre-tool adapter under `--engine pi`, and the shared command guard's input read
 * (docs/specs/pi-pretool-guard.md §2.1, §4.1).
 *
 * Runs the REAL adapter (the literal PostUpdateMigrator writes) with the REAL dangerous-command
 * guard in a temp project, the parent test's pattern. The payload shape is the one Instar's own Pi
 * extension writes: { tool_name, tool_input }.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { PI_ADAPTER_PROTOCOL, PI_GUARD_KNOWN_TOOLS, renderPiGuardExtension } from '../../src/providers/adapters/pi-cli/guardExtension.js';

const migrator = new PostUpdateMigrator({ stateDir: '/tmp/no-state', projectDir: '/tmp/no-proj', port: 4042, projectName: 'x', hasTelegram: false } as never);
const ADAPTER = PostUpdateMigrator.getEnginePretoolAdapter();
const GUARD = (migrator as unknown as { getDangerousCommandGuard(): string }).getDangerousCommandGuard();
const GATE = migrator.getHookContent('external-operation-gate');
const CATASTROPHIC = 'mkfs.ext4 /dev/disk9';

let tmp: string;
let project: string;

function writeProject(dir: string, opts: { safetyLevel?: number; guard?: string } = {}): string {
  const hooks = path.join(dir, '.instar', 'hooks', 'instar');
  fs.mkdirSync(hooks, { recursive: true });
  fs.writeFileSync(path.join(hooks, 'engine-pretool-adapter.js'), ADAPTER, { mode: 0o755 });
  fs.writeFileSync(path.join(hooks, 'dangerous-command-guard.sh'), opts.guard ?? GUARD, { mode: 0o755 });
  fs.writeFileSync(path.join(hooks, 'external-operation-gate.js'), GATE, { mode: 0o755 });
  const cfg: Record<string, unknown> = { port: 1, authToken: 'test-token', projectName: 'agent' };
  if (opts.safetyLevel !== undefined) cfg.safety = { level: opts.safetyLevel };
  fs.writeFileSync(path.join(dir, '.instar', 'config.json'), JSON.stringify(cfg));
  return dir;
}

beforeAll(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pi-adapter-'));
  project = writeProject(path.join(tmp, 'agent'));
});

afterAll(() => {
  SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'pi-pretool-guard-adapter.test:cleanup' });
});

interface RunResult { status: number | null; out: Record<string, unknown> | null; raw: string }

function run(payload: unknown, opts: { dir?: string; env?: Record<string, string | undefined>; signalAfterMs?: number; signal?: NodeJS.Signals; rawPayload?: boolean } = {}): Promise<RunResult> {
  const dir = opts.dir ?? project;
  // Instar's Pi extension names its protocol in every call.
  if (!opts.rawPayload && payload && typeof payload === 'object') payload = { instar_protocol: PI_ADAPTER_PROTOCOL, ...(payload as object) };
  const adapter = path.join(dir, '.instar', 'hooks', 'instar', 'engine-pretool-adapter.js');
  const env: Record<string, string | undefined> = { ...process.env, INSTAR_AGENT_HOME: dir, INSTAR_ENGINE_VERSION: '0.78.1', INSTAR_AUTH_TOKEN: 'test-token', ...opts.env };
  for (const k of Object.keys(env)) if (env[k] === undefined) delete env[k];
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [adapter, '--engine', 'pi'], { cwd: tmp, env: env as NodeJS.ProcessEnv, stdio: ['pipe', 'pipe', 'pipe'] });
    let raw = '';
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('adapter timed out')); }, 40_000);
    child.stdout.on('data', (c) => { raw += c; });
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('exit', (status) => {
      clearTimeout(timer);
      let out: Record<string, unknown> | null = null;
      try { out = JSON.parse(raw.trim()); } catch { out = null; }
      resolve({ status, out, raw });
    });
    if (opts.signalAfterMs !== undefined) setTimeout(() => child.kill(opts.signal ?? 'SIGTERM'), opts.signalAfterMs);
    child.stdin.end(typeof payload === 'string' ? payload : JSON.stringify(payload));
  });
}

const bash = (command: string) => ({ tool_name: 'bash', tool_input: { command } });

function logLines(dir = project): Array<Record<string, unknown>> {
  try {
    return fs.readFileSync(path.join(dir, '.instar', 'logs', 'engine-pretool-adapter.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
  } catch { return []; }
}

function alive(pid: number): boolean {
  try { process.kill(pid, 0); return true; } catch { return false; }
}

describe('adapter --engine pi', () => {
  it('a destructive bash command is denied by the real guard', async () => {
    const r = await run(bash(CATASTROPHIC));
    expect(r.status).toBe(0);
    expect(r.out?.decision).toBe('deny');
    expect(String(r.out?.reason)).toContain('BLOCKED');
    expect(logLines().at(-1)).toMatchObject({ engine: 'pi', verdict: 'deny', reason: 'command-guard', version: '0.78.1' });
  });

  it('a harmless command is allowed', async () => {
    const r = await run(bash('ls -la'));
    expect(r.out).toEqual({ decision: 'allow' });
  });

  it('bash with no command is denied (shell-text-missing)', async () => {
    const r = await run({ tool_name: 'bash', tool_input: {} });
    expect(r.out?.decision).toBe('deny');
    expect(logLines().at(-1)?.reason).toBe('adapter-error:shell-text-missing');
  });

  it('bash with a second key differing from command only in case is denied, in either order (shell-text-ambiguous)', async () => {
    for (const input of [{ Command: 'ls', command: CATASTROPHIC }, { command: CATASTROPHIC, Command: 'ls' }, { command: 'ls', COMMAND: 'ls' }]) {
      const r = await run({ tool_name: 'bash', tool_input: input });
      expect(r.out?.decision).toBe('deny');
      expect(logLines().at(-1)?.reason).toBe('adapter-error:shell-text-ambiguous');
    }
  });

  it('bash with only a case-variant key (not the command Pi runs) is denied (shell-text-missing)', async () => {
    const r = await run({ tool_name: 'bash', tool_input: { Command: 'ls' } });
    expect(r.out?.decision).toBe('deny');
    expect(logLines().at(-1)?.reason).toBe('adapter-error:shell-text-missing');
  });

  it('an unknown tool with two command-shaped fields is denied rather than checked on one of them', async () => {
    const r = await run({ tool_name: 'shell_new', tool_input: { cmd: 'ls', command: CATASTROPHIC } });
    expect(r.out?.decision).toBe('deny');
    expect(logLines().at(-1)?.reason).toBe('adapter-error:shell-text-ambiguous');
  });

  it('each known file tool is allowed without a guard', async () => {
    for (const name of PI_GUARD_KNOWN_TOOLS) {
      const r = await run({ tool_name: name, tool_input: { path: 'x' } });
      expect(r.out).toEqual({ decision: 'allow' });
      expect(logLines().at(-1)?.reason).toBe('known-other');
    }
  });

  it('an mcp_ name is denied', async () => {
    const r = await run({ tool_name: 'mcp_mail_send', tool_input: {} });
    expect(r.out?.decision).toBe('deny');
  });

  it('an unknown tool with a command field goes to the command guard; without one it is allowed and signalled', async () => {
    const d = await run({ tool_name: 'shell_new', tool_input: { command: CATASTROPHIC } });
    expect(d.out?.decision).toBe('deny');
    const a = await run({ tool_name: 'paint', tool_input: { colour: 'red' } });
    expect(a.out?.decision).toBe('allow');
    expect(logLines().at(-1)).toMatchObject({ reason: 'not-covered', tool: 'paint' });
  });

  it('a call without the extension protocol, or with another one, is denied', async () => {
    const none = await run(bash('ls'), { rawPayload: true });
    expect(none.out?.decision).toBe('deny');
    expect(logLines().at(-1)?.reason).toBe('adapter-error:protocol');
    const other = await run({ ...bash('ls'), instar_protocol: 'pi-0' }, { rawPayload: true });
    expect(other.out?.decision).toBe('deny');
  });

  it('input that is not JSON is denied; a missing agent home is denied', async () => {
    expect((await run('not json')).out?.decision).toBe('deny');
    expect((await run(bash('ls'), { env: { INSTAR_AGENT_HOME: undefined } })).out?.decision).toBe('deny');
  });

  it('safety level 2: the guidance comes back with the allow, logged allowed-guidance-returned', async () => {
    const dir = writeProject(path.join(tmp, 'level2'), { safetyLevel: 2 });
    const r = await run(bash(['rm', '-rf', './build'].join(' ')), { dir });
    expect(r.out?.decision).toBe('allow');
    expect(String(r.out?.guidance)).toMatch(/^=== SELF-VERIFICATION REQUIRED ===/);
    expect(logLines(dir).at(-1)?.reason).toBe('allowed-guidance-returned');
  });

  it.each([['SIGTERM', 'deadline:extension'], ['SIGINT', 'aborted']] as const)('%s while the guard runs: deny %s, guard stopped', async (sig, reason) => {
    const pidFile = path.join(tmp, `guard-${sig}.pid`);
    const dir = writeProject(path.join(tmp, `sleepy-${sig}`), { guard: `#!/bin/bash\necho $$ > '${pidFile}'\nexec sleep 300\n` });
    const r = await run(bash('ls'), { dir, signalAfterMs: 700, signal: sig });
    expect(r.out?.decision).toBe('deny');
    expect(logLines(dir).at(-1)?.reason).toBe(reason);
    await new Promise((res) => setTimeout(res, 300));
    expect(alive(Number(fs.readFileSync(pidFile, 'utf8').trim()))).toBe(false);
  }, 20_000);

  it('the guard gets the command on stdin only, never as an argument', async () => {
    const seen = path.join(tmp, 'seen');
    const dir = writeProject(path.join(tmp, 'argcheck'), { guard: `#!/bin/bash\necho "$#" > '${seen}.argc'\ncat > '${seen}.stdin'\nexit 0\n` });
    const r = await run(bash('echo a-private-value'), { dir });
    expect(r.out?.decision).toBe('allow');
    expect(fs.readFileSync(`${seen}.argc`, 'utf8').trim()).toBe('0');
    expect(fs.readFileSync(`${seen}.stdin`, 'utf8')).toContain('echo a-private-value');
  });

  it('commands over 128 KiB: the harmless one is allowed, the destructive one denied by its rule', async () => {
    const pad = ` # ${'x'.repeat(140 * 1024)}`;
    const ok = await run(bash(`ls${pad}`));
    expect(ok.out).toEqual({ decision: 'allow' });
    const bad = await run(bash(`${CATASTROPHIC}${pad}`));
    expect(bad.out?.decision).toBe('deny');
    expect(String(bad.out?.reason)).toContain('Catastrophic');
  }, 30_000);

  it('the adapter and the extension carry the same known-tool list', () => {
    const list = JSON.stringify(PI_GUARD_KNOWN_TOOLS);
    expect(ADAPTER).toContain(`known: ${list}`);
    expect(renderPiGuardExtension()).toContain(`var KNOWN = new Set(${list});`);
  });
});

describe('the shared command guard reads input it can parse, and blocks what it cannot', () => {
  let shim: string;
  let shimNodeOk: string;
  let guardFile: string;
  const payload = (command: string) => JSON.stringify({ tool_name: 'Bash', tool_input: { command } });

  beforeAll(() => {
    shim = path.join(tmp, 'shim-none');
    shimNodeOk = path.join(tmp, 'shim-python-only');
    for (const d of [shim, shimNodeOk]) fs.mkdirSync(d, { recursive: true });
    const broken = '#!/bin/sh\nexit 127\n';
    fs.writeFileSync(path.join(shim, 'python3'), broken, { mode: 0o755 });
    fs.writeFileSync(path.join(shim, 'node'), broken, { mode: 0o755 });
    fs.writeFileSync(path.join(shimNodeOk, 'python3'), broken, { mode: 0o755 });
    guardFile = path.join(project, '.instar', 'hooks', 'instar', 'dangerous-command-guard.sh');
  });

  function guard(args: string[], input: string, pathPrefix?: string) {
    return spawnSync('bash', [guardFile, ...args], {
      input, encoding: 'utf8', cwd: project,
      env: { ...process.env, CLAUDE_PROJECT_DIR: project, PATH: pathPrefix ? `${pathPrefix}:${process.env.PATH}` : process.env.PATH },
    });
  }

  it('python3 and node both unusable: stdin input is blocked', () => {
    const r = guard([], payload('ls'), shim);
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/could not read this command's hook input/);
  });

  it('python3 and node both unusable: an argument is still checked normally', () => {
    expect(guard(['ls'], '', shim).status).toBe(0);
    expect(guard([CATASTROPHIC], '', shim).status).toBe(2);
  });

  it('python3 unusable, node present: stdin input is checked normally', () => {
    expect(guard([], payload('ls'), shimNodeOk).status).toBe(0);
    const d = guard([], payload(CATASTROPHIC), shimNodeOk);
    expect(d.status).toBe(2);
    expect(d.stderr).toContain('Catastrophic');
  });

  it('a tool_input that is not an object is blocked by both parsers', () => {
    expect(guard([], JSON.stringify({ tool_input: 'x' })).status).toBe(2);
    expect(guard([], JSON.stringify({ tool_input: 'x' }), shimNodeOk).status).toBe(2);
  });

  it('parseable input with no command passes; empty input passes (Claude passes an argument)', () => {
    expect(guard([], JSON.stringify({ tool_input: {} })).status).toBe(0);
    expect(guard([], '').status).toBe(0);
  });

  it('Codex\'s cmd field is read through the new path', () => {
    const r = guard([], JSON.stringify({ tool_name: 'exec_command', tool_input: { cmd: CATASTROPHIC } }), shimNodeOk);
    expect(r.status).toBe(2);
  });

  it('the update copy and the setup copy read input with the same text', () => {
    const block = (file: string): string => {
      const s = fs.readFileSync(path.join(__dirname, '..', '..', file), 'utf8');
      const a = s.indexOf('# Hook input that cannot be read is blocked');
      const b = s.indexOf('INSTAR_DIR="\\${CLAUDE_PROJECT_DIR', a);
      expect(a).toBeGreaterThan(0);
      expect(b).toBeGreaterThan(a);
      return s.slice(a, b);
    };
    expect(block('src/commands/init.ts')).toBe(block('src/core/PostUpdateMigrator.ts'));
  });
});
