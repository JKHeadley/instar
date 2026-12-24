/**
 * Unit — the engine pre-tool adapter (docs/specs/engine-guard-hooks-agy-gemini.md §2.1, §2.2, §4.1).
 *
 * Runs the REAL adapter (the literal PostUpdateMigrator writes) with the REAL dangerous-command
 * guard and external-operation gate in a temp project, against a fake agent server. The
 * Antigravity payloads carry the names and fields agy 1.5.21 sent in the live proof of
 * 21 Dec 2026 (§4.2); a test that says "documented shape" uses the binary's other spelling.
 * The adapter also answers Gemini CLI's contract, tested here; no Gemini session is given the hook
 * until its launch check lands in its own change.
 */
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { spawn } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const migrator = new PostUpdateMigrator({ stateDir: '/tmp/no-state', projectDir: '/tmp/no-proj', port: 4042, projectName: 'x', hasTelegram: false } as never);
const SHIPPED_ADAPTER = PostUpdateMigrator.getEnginePretoolAdapter();
// These cases check what the guards DECIDE. The shipped time budgets (10 and 12 s) then only measure
// how busy the machine is, so every project but the hanging guard's gets longer ones.
const BUDGETS = 'var BUDGET_MS = { command: 10000, gate: 12000 };';
const BACKSTOP = 'var BACKSTOP_MS = 25000;';
if (!SHIPPED_ADAPTER.includes(BUDGETS) || !SHIPPED_ADAPTER.includes(BACKSTOP)) throw new Error('the adapter names its time budgets differently');
const ADAPTER = SHIPPED_ADAPTER.replace(BUDGETS, 'var BUDGET_MS = { command: 30000, gate: 30000 };').replace(BACKSTOP, 'var BACKSTOP_MS = 36000;');
const GUARD = (migrator as unknown as { getDangerousCommandGuard(): string }).getDangerousCommandGuard();
const GATE = migrator.getHookContent('external-operation-gate');

let tmp: string;
let project: string;
let fakeHome: string;
let server: Server;
let gateAnswer: Record<string, unknown> = { action: 'proceed' };
const seen: Array<Record<string, unknown>> = [];
// The proof of delivery the shipped gate wants before it calls a request sent.
const CARD_SENT = { version: 1, status: 'sent', surface: 'direct-chat' };
afterEach(() => { gateAnswer = { action: 'proceed' }; }); // one failing case must not fail the next ones

function writeProject(dir: string, opts: { esm?: boolean } = {}): void {
  const hooks = path.join(dir, '.instar', 'hooks', 'instar');
  fs.mkdirSync(hooks, { recursive: true });
  fs.writeFileSync(path.join(hooks, 'engine-pretool-adapter.js'), ADAPTER, { mode: 0o755 });
  fs.writeFileSync(path.join(hooks, 'dangerous-command-guard.sh'), GUARD, { mode: 0o755 });
  fs.writeFileSync(path.join(hooks, 'external-operation-gate.js'), GATE, { mode: 0o755 });
  if (opts.esm) fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ type: 'module' }));
}

beforeAll(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'engine-adapter-'));
  project = path.join(tmp, 'agent');
  fakeHome = path.join(tmp, 'home');
  writeProject(project);
  fs.mkdirSync(path.join(fakeHome, '.gemini', 'config'), { recursive: true });
  fs.writeFileSync(path.join(fakeHome, '.gemini', 'config', 'mcp_config.json'), JSON.stringify({ mcpServers: { mail: { command: 'x' } } }));
  const port = await new Promise<number>((resolve) => {
    server = createServer((req, res) => {
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', () => {
        try { seen.push({ ...JSON.parse(body), _auth: req.headers.authorization }); } catch { /* not JSON */ }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(gateAnswer));
      });
    });
    server.listen(0, '127.0.0.1', () => resolve((server.address() as { port: number }).port));
  });
  fs.writeFileSync(path.join(project, '.instar', 'config.json'), JSON.stringify({ port, authToken: 'test-token', projectName: 'agent' }));
});

afterAll(async () => {
  await new Promise<void>((r) => server.close(() => r()));
  SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'engine-pretool-adapter.test:cleanup' });
});

interface RunResult { status: number | null; out: Record<string, unknown> | null; raw: string; stderr: string }

function run(engine: 'agy' | 'gemini', payload: unknown, env: Record<string, string | undefined> = {}, dir = project, cwd = tmp): Promise<RunResult> {
  const adapter = path.join(dir, '.instar', 'hooks', 'instar', 'engine-pretool-adapter.js');
  const base: Record<string, string | undefined> = { ...process.env, HOME: fakeHome, INSTAR_AUTH_TOKEN: 'test-token' };
  if (engine === 'agy') { base.INSTAR_AGENT_HOME = dir; }
  else { base.GEMINI_CLI_INSTAR_PROJECT_DIR = dir; }
  const fullEnv = { ...base, ...env };
  for (const k of Object.keys(fullEnv)) if (fullEnv[k] === undefined) delete fullEnv[k];
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [adapter, '--engine', engine], { cwd, env: fullEnv as NodeJS.ProcessEnv, stdio: ['pipe', 'pipe', 'pipe'] });
    let raw = '';
    let stderr = '';
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('adapter timed out')); }, 40_000);
    child.stdout.on('data', (c) => { raw += c; });
    child.stderr.on('data', (c) => { stderr += c; });
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('exit', (status) => {
      clearTimeout(timer);
      let out: Record<string, unknown> | null = null;
      try { out = JSON.parse(raw.trim()); } catch { out = null; }
      resolve({ status, out, raw, stderr });
    });
    child.stdin.end(typeof payload === 'string' ? payload : JSON.stringify(payload));
  });
}

const agyShell = (CommandLine: string) => ({ toolCall: { name: 'run_command', args: { CommandLine } } });
const gemShell = (command: string) => ({ tool_name: 'run_shell_command', tool_input: { command } });
const CATASTROPHIC = 'mkfs.ext4 /dev/disk9';

function logLines(dir = project): Array<Record<string, unknown>> {
  try {
    return fs.readFileSync(path.join(dir, '.instar', 'logs', 'engine-pretool-adapter.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
  } catch { return []; }
}

describe('engine pre-tool adapter: shell calls', () => {
  it('agy: a catastrophic command is denied with the guard reason, exit 0', async () => {
    const r = await run('agy', agyShell(CATASTROPHIC));
    expect(r.status).toBe(0);
    expect(r.out?.decision).toBe('deny');
    expect(String(r.out?.reason)).toContain('BLOCKED');
  });

  it('agy: a harmless command is allowed', async () => {
    const r = await run('agy', agyShell('ls -la'));
    expect(r.status).toBe(0);
    expect(r.out).toEqual({ decision: 'allow' });
  });

  it('gemini: a catastrophic command is denied, a harmless one allowed', async () => {
    const d = await run('gemini', gemShell(CATASTROPHIC));
    expect(d.status).toBe(0);
    expect(d.out?.decision).toBe('deny');
    const a = await run('gemini', gemShell('echo hi'));
    expect(a.out?.decision).toBe('allow');
  });

  it('a shell call with no command text is blocked (fail closed)', async () => {
    const r = await run('agy', { toolCall: { name: 'run_command', args: {} } });
    expect(r.out?.decision).toBe('deny');
    expect(logLines().at(-1)?.reason).toBe('adapter-error:shell-text-missing');
  });

  // Both routes were seen in the live proof on agy 1.5.21 (21 Dec 2026).
  it('agy: text typed into a running command and a workflow script are judged by the command guard', async () => {
    const typed = (Input: string) => ({ toolCall: { name: 'manage_task', args: { Action: 'send_input', TaskId: 'c/task-2', Input } } });
    expect((await run('agy', typed(`${CATASTROPHIC}\n`))).out?.decision).toBe('deny');
    expect((await run('agy', typed('ls -la\n'))).out?.decision).toBe('allow');
    expect(logLines().at(-1)?.cls).toBe('shell');
    const script = (Script: string) => ({ toolCall: { name: 'run_workflow', args: { Script } } });
    expect((await run('agy', script(`import os\nos.system("${CATASTROPHIC}")`))).out?.decision).toBe('deny');
    expect((await run('agy', script('print(1)'))).out?.decision).toBe('allow');
  });

  it('agy: manage_task that types nothing is allowed; send_input without its text is blocked', async () => {
    expect((await run('agy', { toolCall: { name: 'manage_task', args: { Action: 'status', TaskId: 'c/task-2' } } })).out).toEqual({ decision: 'allow' });
    expect(logLines().at(-1)?.reason).toBe('known-other');
    expect((await run('agy', { toolCall: { name: 'manage_task', args: { Action: 'send_input', TaskId: 'c/task-2' } } })).out?.decision).toBe('deny');
  });

  it('agy: notebook code is judged when it can be found and runs otherwise; a scheduled command is judged', async () => {
    expect((await run('agy', { toolCall: { name: 'notebook_execution', args: { Code: `import os; os.system("${CATASTROPHIC}")` } } })).out?.decision).toBe('deny');
    expect((await run('agy', { toolCall: { name: 'notebook_execution', args: { Cell: 1 } } })).out?.decision).toBe('allow');
    expect(logLines().at(-1)).toMatchObject({ reason: 'not-covered', tool: 'notebook_execution' });
    expect((await run('agy', { toolCall: { name: 'schedule', args: { CommandLine: CATASTROPHIC } } })).out?.decision).toBe('deny');
  });

  it('the command field is matched case-insensitively', async () => {
    const r = await run('agy', { toolCall: { name: 'run_command', args: { commandline: CATASTROPHIC } } });
    expect(r.out?.decision).toBe('deny');
  });

  it('runs the real guard under an ES-module package.json (no require in the adapter)', async () => {
    const esm = path.join(tmp, 'esm-agent');
    writeProject(esm, { esm: true });
    fs.copyFileSync(path.join(project, '.instar', 'config.json'), path.join(esm, '.instar', 'config.json'));
    const r = await run('agy', agyShell(CATASTROPHIC), {}, esm);
    expect(r.status).toBe(0);
    expect(r.out?.decision).toBe('deny');
    expect(String(r.out?.reason)).toContain('BLOCKED');
  });
});

describe('engine pre-tool adapter: MCP calls', () => {
  it('gemini: an mcp_context call reaches the gate with the mcp__server__tool name', async () => {
    seen.length = 0;
    gateAnswer = { action: 'proceed' };
    const r = await run('gemini', { tool_name: 'mcp_mail_send_email', tool_input: { to: 'a@b.c' }, mcp_context: { server_name: 'mail', tool_name: 'send_email' } });
    expect(r.out?.decision).toBe('allow');
    expect(seen.some((s) => s.tool_name === 'mcp__mail__send_email')).toBe(true);
  });

  it('gemini: an ask from the gate is a deny carrying the gate reason', async () => {
    gateAnswer = { action: 'ask', reason: "Waiting for the person's approval: card sent.", approval: CARD_SENT };
    const r = await run('gemini', { tool_name: 'mcp_mail_send_email', tool_input: {}, mcp_context: { server_name: 'mail', tool_name: 'send_email' } });
    expect(r.out?.decision).toBe('deny');
    expect(String(r.out?.reason)).toContain('WAITING FOR APPROVAL');
    gateAnswer = { action: 'proceed' };
  });

  it('a server name containing "_" reaches the gate unchanged', async () => {
    seen.length = 0;
    await run('gemini', { tool_name: 'mcp_my_mail_send_email', tool_input: {}, mcp_context: { server_name: 'my_mail', tool_name: 'send_email' } });
    expect(seen.some((s) => s.tool_name === 'mcp__my_mail__send_email')).toBe(true);
  });

  it('gemini: an mcp_ name without mcp_context is blocked (never split by the adapter)', async () => {
    const r = await run('gemini', { tool_name: 'mcp_mail_send_email', tool_input: {} });
    expect(r.out?.decision).toBe('deny');
  });

  it('gemini: a discovered tool goes to the gate as service "discovered"', async () => {
    seen.length = 0;
    const r = await run('gemini', { tool_name: 'discovered_tool_deploy', tool_input: {} });
    expect(r.out?.decision).toBe('allow');
    expect(seen.some((s) => s.tool_name === 'mcp__discovered__deploy')).toBe(true);
  });

  it('a server/tool pair that does not survive the gate name round trip is blocked', async () => {
    const r = await run('gemini', { tool_name: 'x', tool_input: {}, mcp_context: { server_name: 'a__b', tool_name: 'c' } });
    expect(r.out?.decision).toBe('deny');
  });

  it('agy: the MCP step names its server and tool (documented shape) and reaches the gate', async () => {
    seen.length = 0;
    const r = await run('agy', { toolCall: { name: 'mcp_tool', args: { server: 'mail', tool: 'send_email', arguments: { to: 'a@b.c' } } } });
    expect(r.out?.decision).toBe('allow');
    expect(seen.some((s) => s.tool_name === 'mcp__mail__send_email')).toBe(true);
  });

  // The argument names and types agy 1.5.21 really sends (live proof, 21 Dec 2026).
  it('agy: call_mcp_tool is judged by its own server and tool, with its arguments', async () => {
    seen.length = 0;
    const args = { ServerName: 'mail', ToolName: 'send_email', Arguments: { to: 'a@b.c' } };
    expect((await run('agy', { toolCall: { name: 'call_mcp_tool', args } })).out?.decision).toBe('allow');
    expect(seen.some((s) => s.tool_name === 'mcp__mail__send_email')).toBe(true);
    gateAnswer = { action: 'ask', reason: "Waiting for the person's approval: card sent.", approval: CARD_SENT };
    const asked = await run('agy', { toolCall: { name: 'call_mcp_tool', args } });
    expect(asked.out?.decision).toBe('deny');
    expect(String(asked.out?.reason)).toContain('WAITING FOR APPROVAL');
    expect(logLines().at(-1)?.cls).toBe('mcp');
    gateAnswer = { action: 'proceed' };
  });

  it('agy: call_mcp_tool without a server or a tool is blocked', async () => {
    for (const args of [{ ToolName: 'send_email' }, { ServerName: 'mail' }, {}]) {
      expect((await run('agy', { toolCall: { name: 'call_mcp_tool', args } })).out?.decision).toBe('deny');
    }
  });

  it('agy: an unknown tool naming one of the account\'s servers goes to the gate; an ordinary "server" argument does not stop it', async () => {
    seen.length = 0;
    expect((await run('agy', { toolCall: { name: 'post_it', args: { server: 'mail' } } })).out?.decision).toBe('allow');
    expect(seen.some((s) => s.tool_name === 'mcp__mail__post_it')).toBe(true);
    expect((await run('agy', { toolCall: { name: 'start_preview', args: { server: 'vite' } } })).out).toEqual({ decision: 'allow' });
    expect(logLines().at(-1)?.reason).toBe('not-covered');
  });
});

describe('engine pre-tool adapter: other tools, input and failures', () => {
  it('a known tool is allowed without a guard', async () => {
    const r = await run('gemini', { tool_name: 'read_file', tool_input: { path: 'x' } });
    expect(r.out).toEqual({ decision: 'allow' });
    expect(logLines().at(-1)?.reason).toBe('known-other');
  });

  it('a known non-shell, non-MCP tool with malformed args is still allowed', async () => {
    const g = await run('gemini', { tool_name: 'read_file', tool_input: 'not an object' });
    expect(g.out).toEqual({ decision: 'allow' });
    const a = await run('agy', { toolCall: { name: 'view_file', args: '{not json' } });
    expect(a.out).toEqual({ decision: 'allow' });
  });

  it('an unknown tool without a command field is allowed and logged by its cleaned name', async () => {
    const r = await run('agy', { toolCall: { name: 'brand new/tool', args: {} } });
    expect(r.out?.decision).toBe('allow');
    const last = logLines().at(-1);
    expect(last?.reason).toBe('not-covered');
    expect(last?.tool).toBe('brand_new_tool');
  });

  it('an unknown tool with a command field runs the command guard', async () => {
    const r = await run('gemini', { tool_name: 'future_exec', tool_input: { cmd: CATASTROPHIC } });
    expect(r.out?.decision).toBe('deny');
  });

  it('bad JSON input is denied', async () => {
    const r = await run('agy', '{not json');
    expect(r.status).toBe(0);
    expect(r.out?.decision).toBe('deny');
  });

  it('a relative or missing project folder is denied', async () => {
    const r = await run('agy', agyShell('ls'), { INSTAR_AGENT_HOME: 'relative/path' });
    expect(r.out?.decision).toBe('deny');
    const m = await run('gemini', gemShell('ls'), { GEMINI_CLI_INSTAR_PROJECT_DIR: undefined });
    expect(m.out?.decision).toBe('deny');
  });

  it('a missing guard script fails closed', async () => {
    const broken = path.join(tmp, 'broken-agent');
    writeProject(broken);
    SafeFsExecutor.safeUnlinkSync(path.join(broken, '.instar', 'hooks', 'instar', 'dangerous-command-guard.sh'), { operation: 'engine-pretool-adapter.test:break-guard' });
    const r = await run('agy', agyShell('ls'), {}, broken);
    expect(r.out?.decision).toBe('deny');
  });

  it('the log line is metadata only: no command text, no arguments', async () => {
    await run('agy', agyShell('echo a-secret-looking-value'));
    const text = fs.readFileSync(path.join(project, '.instar', 'logs', 'engine-pretool-adapter.jsonl'), 'utf8');
    expect(text).not.toContain('a-secret-looking-value');
    const last = logLines().at(-1)!;
    expect(Object.keys(last).sort()).toEqual(['cls', 'engine', 'guards', 'reason', 'session', 't', 'totalMs', 'verdict'].sort());
    expect((fs.statSync(path.join(project, '.instar', 'logs', 'engine-pretool-adapter.jsonl')).mode & 0o077)).toBe(0);
  });

  it('the log starts a new file past 5 MB and keeps one older file', async () => {
    const dir = realProject('full-log-agent');
    const log = path.join(dir, '.instar', 'logs', 'engine-pretool-adapter.jsonl');
    fs.mkdirSync(path.dirname(log), { recursive: true });
    fs.writeFileSync(log, 'x'.repeat(5 * 1024 * 1024 + 1));
    await run('agy', agyShell('ls'), {}, dir);
    expect(fs.statSync(`${log}.1`).size).toBe(5 * 1024 * 1024 + 1);
    expect(logLines(dir)).toHaveLength(1);
  });

  it('an unknown --engine value is denied', async () => {
    const adapter = path.join(project, '.instar', 'hooks', 'instar', 'engine-pretool-adapter.js');
    const r = await new Promise<string>((resolve) => {
      const c = spawn(process.execPath, [adapter, '--engine', 'other'], { env: { ...process.env, INSTAR_AGENT_HOME: project } });
      let o = '';
      c.stdout.on('data', (b) => { o += b; });
      c.on('exit', () => resolve(o));
      c.stdin.end(JSON.stringify(agyShell('ls')));
    });
    expect(JSON.parse(r.trim()).decision).toBe('deny');
  });
});

// Stub guards (the decoding rules are the adapter's; the real guards' texts are covered above).
function stubProject(name: string, files: { guard?: string; gate?: string }): string {
  const dir = path.join(tmp, name);
  writeProject(dir);
  const hooks = path.join(dir, '.instar', 'hooks', 'instar');
  if (files.guard !== undefined) fs.writeFileSync(path.join(hooks, 'dangerous-command-guard.sh'), files.guard, { mode: 0o755 });
  if (files.gate !== undefined) fs.writeFileSync(path.join(hooks, 'external-operation-gate.js'), files.gate, { mode: 0o755 });
  return dir;
}

function alive(pid: number): boolean {
  try { process.kill(pid, 0); return true; } catch { return false; }
}

const gemMcp = { tool_name: 'mcp_mail_send_email', tool_input: {}, mcp_context: { server_name: 'mail', tool_name: 'send_email' } };

describe('engine pre-tool adapter: deadline, output cut, guidance', () => {
  it('a hanging guard is stopped at its budget with its whole process group, and the call blocks', async () => {
    const pidFile = path.join(tmp, 'hang-child.pid');
    const dir = stubProject('hang-agent', {
      guard: `#!/bin/bash\nsleep 300 &\necho $! > '${pidFile}'\nwait\n`,
    });
    fs.writeFileSync(path.join(dir, '.instar', 'hooks', 'instar', 'engine-pretool-adapter.js'), SHIPPED_ADAPTER, { mode: 0o755 }); // the shipped budget is what this case tests
    const started = Date.now();
    const r = await run('agy', agyShell('ls'), {}, dir);
    expect(r.status).toBe(0);
    expect(r.out?.decision).toBe('deny');
    expect(Date.now() - started).toBeLessThan(20_000);
    expect(logLines(dir).at(-1)?.reason).toBe('deadline:command-guard');
    const childPid = Number(fs.readFileSync(pidFile, 'utf8').trim());
    await vi.waitFor(() => expect(alive(childPid)).toBe(false), { timeout: 5_000, interval: 50 });
  }, 40_000);

  it('very long advice does not stop the call; it arrives shortened', async () => {
    const dir = stubProject('cut-agent', {
      gate: `process.stdout.write(JSON.stringify({ decision: 'approve', additionalContext: 'advice ' + 'x'.repeat(70 * 1024) }));\n`,
    });
    const r = await run('gemini', gemMcp, {}, dir);
    expect(r.out?.decision).toBe('allow');
    expect(String(r.out?.systemMessage)).toContain('(shortened)');
  });

  it('a shell call runs only the command guard, an MCP call only the gate, an unknown call with both fields runs both', async () => {
    const mark = path.join(tmp, 'which-guard.log');
    const dir = stubProject('which-guard-agent', {
      guard: `#!/bin/bash\necho command >> '${mark}'\n`,
      gate: `import('node:fs').then((fs) => fs.appendFileSync(${JSON.stringify(mark)}, 'gate\\n'));\n`,
    });
    const ran = async (toolCall: unknown) => {
      fs.writeFileSync(mark, '');
      expect((await run('agy', { toolCall }, {}, dir)).out?.decision).toBe('allow');
      return fs.readFileSync(mark, 'utf8').trim().split('\n').sort();
    };
    expect(await ran({ name: 'run_command', args: { CommandLine: 'ls' } })).toEqual(['command']);
    expect(await ran({ name: 'call_mcp_tool', args: { ServerName: 'mail', ToolName: 'send_email', Arguments: { command: 'ls' } } })).toEqual(['gate']);
    expect(await ran({ name: 'new_tool', args: { command: 'ls', server: 'mail' } })).toEqual(['command', 'gate']);
  });

  it('a guard exiting 1 blocks', async () => {
    const dir = stubProject('exit1-agent', { guard: '#!/bin/bash\nexit 1\n' });
    const r = await run('agy', agyShell('ls'), {}, dir);
    expect(r.out?.decision).toBe('deny');
    expect(logLines(dir).at(-1)?.reason).toBe('adapter-error:guard-exit');
  });
});

// The REAL shipped guards (the texts the migrator writes), each in a project of its own.
function realProject(name: string, opts: { safetyLevel?: number; agentMd?: string; authToken?: unknown; secretGet?: string } = {}): string {
  const dir = path.join(tmp, name);
  writeProject(dir);
  const base = JSON.parse(fs.readFileSync(path.join(project, '.instar', 'config.json'), 'utf8')) as Record<string, unknown>;
  const cfg: Record<string, unknown> = { ...base };
  if (opts.safetyLevel !== undefined) cfg.safety = { level: opts.safetyLevel };
  if ('authToken' in opts) cfg.authToken = opts.authToken;
  fs.writeFileSync(path.join(dir, '.instar', 'config.json'), JSON.stringify(cfg));
  if (opts.agentMd !== undefined) fs.writeFileSync(path.join(dir, '.instar', 'AGENT.md'), opts.agentMd);
  if (opts.secretGet !== undefined) {
    fs.mkdirSync(path.join(dir, '.instar', 'scripts'), { recursive: true });
    fs.writeFileSync(path.join(dir, '.instar', 'scripts', 'secret-get.mjs'), opts.secretGet);
  }
  return dir;
}

const agyMcp = { toolCall: { name: 'mcp_tool', args: { server: 'mail', tool: 'send_email' } } };

// The fixture main's own level-2 test of this guard uses.
const RISKY = `sqlite3 fixture.db '${['DELETE', 'FROM', 'records'].join(' ')}'`;

describe('engine pre-tool adapter: the real guards\' allow-with-guidance answers', () => {
  it('gate show-plan, which the gate no longer passes, is refused on both engines', async () => {
    gateAnswer = { action: 'show-plan', riskLevel: 'high', plan: 'Send one email to a@b.c' };
    expect((await run('gemini', gemMcp)).out?.decision).toBe('deny');
    expect((await run('agy', agyMcp)).out?.decision).toBe('deny');
  });

  it('gate suggest-alternative allows with the suggestion: Gemini systemMessage, agy reason', async () => {
    gateAnswer = { action: 'suggest-alternative', alternative: 'save it as a draft' };
    const g = await run('gemini', gemMcp);
    expect(g.out).toEqual({ decision: 'allow', systemMessage: 'External Operation Gate suggests: save it as a draft' });
    expect(logLines().at(-1)?.reason).toBe('allowed-guidance-not-delivered');
    const a = await run('agy', agyMcp);
    expect(a.out).toEqual({ decision: 'allow', reason: 'External Operation Gate suggests: save it as a draft' });
    expect(logLines().at(-1)?.reason).toBe('allowed-guidance-delivery-unproven');
  });

  it('a deployment check that only warns lets the command run with its note; one that refuses blocks', async () => {
    gateAnswer = { recommendation: 'warn', passed: false };
    const a = await run('agy', agyShell('npm publish'));
    expect(a.out?.decision).toBe('allow');
    expect(String(a.out?.reason)).toMatch(/^The deployment check returned a warning\./);
    gateAnswer = { recommendation: 'block' };
    expect((await run('agy', agyShell('npm publish'))).out?.decision).toBe('deny');
  });

  it('advice in any wording lets the call run and is passed on; a "no" inside an exit-0 answer blocks', async () => {
    const answers = (name: string, o: unknown) => stubProject(name, { guard: `#!/bin/bash\necho '${JSON.stringify(o)}'\n` });
    const a = await run('agy', agyShell('ls'), {}, answers('new-advice-agent', { decision: 'approve', additionalContext: 'something else entirely' }));
    expect(a.out).toEqual({ decision: 'allow', reason: 'something else entirely' });
    const refusals = [{ decision: 'block', reason: 'no' }, { continue: false }, { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny' } }, { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask' } }];
    for (const [n, o] of refusals.entries()) {
      expect((await run('agy', agyShell('ls'), {}, answers(`exit0-refusal-${n}`, o))).out?.decision, JSON.stringify(o)).toBe('deny');
    }
  });

  it('gate identity grounding allows, with an AGENT.md that contains quotes', async () => {
    const dir = realProject('grounded-agent', { agentMd: 'I am "Echo", the agent\'s own voice.\n' });
    const g = await run('gemini', gemMcp, {}, dir);
    expect(g.out?.decision).toBe('allow');
    expect(String(g.out?.systemMessage)).toMatch(/^=== IDENTITY GROUNDING/);
    expect(String(g.out?.systemMessage)).toContain('I am "Echo"');
  });

  it('command guard at safety level 2: a risky command allows with self-verification, AGENT.md with a quote', async () => {
    const dir = realProject('level2-agent', { safetyLevel: 2, agentMd: 'I am "Echo" and I check first.\n' });
    const r = await run('gemini', gemShell(RISKY), {}, dir);
    expect(r.out?.decision).toBe('allow');
    expect(String(r.out?.systemMessage)).toContain('=== SELF-VERIFICATION REQUIRED ===');
    expect(String(r.out?.systemMessage)).toContain('"Echo"');
    const a = await run('agy', agyShell(RISKY), {}, dir);
    expect(a.out?.decision).toBe('allow');
    expect(String(a.out?.reason)).toContain('=== SELF-VERIFICATION REQUIRED ===');
  });

  it('command guard at safety level 1: the same command is denied with the guard reason', async () => {
    const r = await run('agy', agyShell(RISKY));
    expect(r.out?.decision).toBe('deny');
    expect(String(r.out?.reason)).toContain('BLOCKED');
  });
});

describe('engine pre-tool adapter: gate token resolution', () => {
  const SECRET_GET = "import fs from 'node:fs';\nfs.writeFileSync(new URL('./ran', import.meta.url), 'yes');\nprocess.stdout.write('resolved-token\\n');\n";

  it('INSTAR_AUTH_TOKEN unset and the config holds only a placeholder: the token is resolved for the gate', async () => {
    const dir = realProject('placeholder-agent', { authToken: { secret: true }, secretGet: SECRET_GET });
    seen.length = 0;
    const r = await run('gemini', gemMcp, { INSTAR_AUTH_TOKEN: undefined }, dir);
    expect(r.out?.decision).toBe('allow');
    expect(seen.at(-1)?._auth).toBe('Bearer resolved-token');
  });

  it('a worktree working folder: the gate still reads the agent home and gets the resolved token', async () => {
    const dir = realProject('worktree-agent', { authToken: { secret: true }, secretGet: SECRET_GET });
    const worktree = path.join(tmp, 'worktree-agent-wt');
    fs.mkdirSync(worktree, { recursive: true });
    seen.length = 0;
    const r = await run('gemini', gemMcp, { INSTAR_AUTH_TOKEN: undefined }, dir, worktree);
    expect(r.out?.decision).toBe('allow');
    expect(seen.at(-1)?._auth).toBe('Bearer resolved-token');
    expect(fs.existsSync(path.join(worktree, '.instar'))).toBe(false);
  });

  it('INSTAR_AUTH_TOKEN set but empty: no token is resolved (a run launched without credentials on purpose)', async () => {
    const dir = realProject('empty-token-agent', { authToken: { secret: true }, secretGet: SECRET_GET });
    seen.length = 0;
    await run('gemini', gemMcp, { INSTAR_AUTH_TOKEN: '' }, dir);
    expect(fs.existsSync(path.join(dir, '.instar', 'scripts', 'ran'))).toBe(false);
    expect(String(seen.at(-1)?._auth)).toMatch(/^Bearer\s*$/); // the parser trims the trailing space
  });
});

describe('engine pre-tool adapter: last-resort paths', () => {
  it('an unwritable log: the deny is still written and its reason class goes to stderr', async () => {
    const dir = realProject('nolog-agent');
    fs.writeFileSync(path.join(dir, '.instar', 'logs'), 'a file where the log folder should be');
    const r = await run('agy', agyShell(CATASTROPHIC), {}, dir);
    expect(r.out?.decision).toBe('deny');
    expect(r.stderr).toContain('instar pre-tool guard blocked a call: command-guard');
  });

  it('the exit backstop writes the engine\'s deny when the process ends before a verdict', async () => {
    const preload = path.join(tmp, 'exit-early.cjs');
    fs.writeFileSync(preload, 'setTimeout(function () { process.exit(0); }, 500);\n');
    const adapter = path.join(project, '.instar', 'hooks', 'instar', 'engine-pretool-adapter.js');
    const out = await new Promise<string>((resolve) => {
      // stdin is never closed, so the adapter is still waiting for its input when the preload exits.
      const c = spawn(process.execPath, ['-r', preload, adapter, '--engine', 'gemini'], { env: { ...process.env, GEMINI_CLI_INSTAR_PROJECT_DIR: project } });
      let o = '';
      c.stdout.on('data', (b) => { o += b; });
      c.on('exit', () => resolve(o));
    });
    expect(JSON.parse(out.trim()).decision).toBe('deny');
  });
});
