/**
 * Unit — Instar's Pi pre-tool guard extension (docs/specs/pi-pretool-guard.md §2.2, §4.1).
 *
 * Loads the REAL rendered extension (renderPiGuardExtension) with a fake `pi` object. Pi's own
 * module is replaced by a stub package beside the rendered file, so the test needs no Pi install;
 * the live proof (§4.2) runs the extension inside real Pi. Most cases use a fake adapter whose
 * answer is chosen by a marker word in the command; the leftover-child case uses the REAL adapter
 * and a stub guard.
 */
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { renderPiGuardExtension, PI_GUARD_KNOWN_TOOLS } from '../../src/providers/adapters/pi-cli/guardExtension.js';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

type Handler = (event: unknown, ctx?: unknown) => unknown;
interface Loaded { handlers: Record<string, Handler>; tool: Record<string, unknown> & { execute: (...a: unknown[]) => unknown } }

let tmp: string;
let home: string;
let extSeq = 0;
const envKeys = ['INSTAR_AGENT_HOME', 'INSTAR_GUARD_NODE', 'INSTAR_ENGINE_VERSION'] as const;
const savedEnv: Record<string, string | undefined> = {};

// Pi's module, stubbed: records what the extension asks of it.
const STUB_PI = `
export const calls = [];
export function createBashToolDefinition(cwd, opts) {
  calls.push({ fn: 'createBashToolDefinition', cwd, opts });
  return { name: 'bash', label: 'bash', description: 'stub', parameters: {}, execute: async (id, params) => ({ ran: params && params.command, cwd }) };
}
export function createLocalBashOperations() {
  return { exec: async (command, cwd, opts) => { calls.push({ fn: 'exec', command, cwd }); if (opts && opts.onData) opts.onData(Buffer.from('OUTPUT')); return { exitCode: 0 }; } };
}
`;

// The fake adapter: the marker word in the command decides its answer; every run is recorded.
const FAKE_ADAPTER = `
const fs = require('node:fs'); const path = require('node:path');
let d = ''; process.stdin.on('data', (c) => { d += c; }).on('end', () => {
  const runs = path.join(process.env.INSTAR_AGENT_HOME, 'runs.txt');
  fs.appendFileSync(runs, String(process.pid) + '\\n');
  let p = {}; try { p = JSON.parse(d); } catch {}
  if (p.instar_protocol !== 'pi-1') return void console.log(JSON.stringify({ decision: 'deny', reason: 'no protocol' }));
  const c = String((p.tool_input || {}).command || '');
  if (c.includes('DENYME')) return void console.log(JSON.stringify({ decision: 'deny', reason: 'refused by the guard' }));
  if (c.includes('GUIDEME')) return void console.log(JSON.stringify({ decision: 'allow', guidance: 'Check the tests first.' }));
  if (c.includes('EMPTY')) return;
  if (c.includes('TWOLINES')) return void console.log('{"decision":"allow"}\\n{"decision":"allow"}');
  if (c.includes('NOTJSON')) return void console.log('allow');
  if (c.includes('EXIT1')) process.exit(1);
  if (c.includes('SLOW')) { setInterval(() => {}, 1000); return; }
  if (c.includes('STUCK')) {
    process.on('SIGTERM', () => {}); process.on('SIGINT', () => {});
    const k = require('node:child_process').spawn('sleep', ['300'], { stdio: 'ignore' });
    fs.writeFileSync(path.join(process.env.INSTAR_AGENT_HOME, 'stuck-child.pid'), String(k.pid));
    setInterval(() => {}, 1000); return;
  }
  console.log(JSON.stringify({ decision: 'allow' }));
});
`;

function alive(pid: number): boolean {
  try { process.kill(pid, 0); return true; } catch { return false; }
}

/** Renders the extension (optionally with shorter time limits) into its own folder and loads it. */
async function load(opts: { deadlineMs?: number } = {}): Promise<Loaded> {
  let src = renderPiGuardExtension();
  if (opts.deadlineMs !== undefined) {
    expect(src).toContain('var DEADLINE_MS = 20000;');
    src = src.replace('var DEADLINE_MS = 20000;', `var DEADLINE_MS = ${opts.deadlineMs};`).replace('var KILL_GRACE_MS = 1000;', 'var KILL_GRACE_MS = 300;');
  }
  const dir = path.join(tmp, `ext-${++extSeq}`);
  const stub = path.join(dir, 'node_modules', '@earendil-works', 'pi-coding-agent');
  fs.mkdirSync(stub, { recursive: true });
  fs.writeFileSync(path.join(stub, 'package.json'), JSON.stringify({ name: '@earendil-works/pi-coding-agent', type: 'module', main: 'index.js' }));
  fs.writeFileSync(path.join(stub, 'index.js'), STUB_PI);
  const file = path.join(dir, 'pi-pretool-guard.mjs');
  fs.writeFileSync(file, src);
  const mod = await import(pathToFileURL(file).href) as { default: (pi: unknown) => void };
  const handlers: Record<string, Handler> = {};
  let tool: Loaded['tool'] | null = null;
  mod.default({ registerTool: (t: Loaded['tool']) => { tool = t; }, on: (n: string, f: Handler) => { handlers[n] = f; } });
  return { handlers, tool: tool! };
}

async function stubCalls(): Promise<Array<Record<string, unknown>>> {
  const dir = path.join(tmp, `ext-${extSeq}`, 'node_modules', '@earendil-works', 'pi-coding-agent', 'index.js');
  return (await import(pathToFileURL(dir).href) as { calls: Array<Record<string, unknown>> }).calls;
}

function logLines(): Array<Record<string, unknown>> {
  try {
    return fs.readFileSync(path.join(home, '.instar', 'logs', 'engine-pretool-adapter.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
  } catch { return []; }
}

function runs(): number {
  try { return fs.readFileSync(path.join(home, 'runs.txt'), 'utf8').trim().split('\n').filter(Boolean).length; } catch { return 0; }
}

const call = (command: string, id = 'c1') => ({ type: 'tool_call', toolName: 'bash', toolCallId: id, input: { command } });

beforeAll(() => {
  for (const k of envKeys) savedEnv[k] = process.env[k];
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pi-guard-ext-'));
  home = path.join(tmp, 'agent');
  fs.mkdirSync(path.join(home, '.instar', 'hooks', 'instar'), { recursive: true });
  fs.writeFileSync(path.join(home, '.instar', 'hooks', 'instar', 'engine-pretool-adapter.js'), FAKE_ADAPTER);
});

afterEach(() => {
  process.env.INSTAR_AGENT_HOME = home;
  process.env.INSTAR_GUARD_NODE = process.execPath;
  process.env.INSTAR_ENGINE_VERSION = '0.78.1';
});

afterAll(() => {
  for (const k of envKeys) { if (savedEnv[k] === undefined) delete process.env[k]; else process.env[k] = savedEnv[k]; }
  SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'pi-pretool-guard-extension.test:cleanup' });
});

describe('Pi guard extension: verdicts', () => {
  beforeAll(() => {
    process.env.INSTAR_AGENT_HOME = home;
    process.env.INSTAR_GUARD_NODE = process.execPath;
    process.env.INSTAR_ENGINE_VERSION = '0.78.1';
  });

  it('allow passes the call; deny blocks with the guard reason', async () => {
    const { handlers } = await load();
    expect(await handlers.tool_call(call('echo ok'), {})).toBeUndefined();
    expect(await handlers.tool_call(call('echo DENYME'), {})).toEqual({ block: true, reason: 'refused by the guard' });
  });

  it.each([
    ['EMPTY', 'answer'], ['TWOLINES', 'answer'], ['NOTJSON', 'answer'], ['EXIT1', 'exit'],
  ])('an adapter answer of %s blocks and is logged as an extension error', async (marker, kind) => {
    const { handlers } = await load();
    const r = await handlers.tool_call(call(`echo ${marker}`), {}) as { block: boolean; reason: string };
    expect(r.block).toBe(true);
    expect(logLines().at(-1)).toMatchObject({ engine: 'pi', verdict: 'deny', reason: `adapter-error:extension-${kind}`, version: '0.78.1' });
  });

  it('an adapter that cannot start blocks (start failure)', async () => {
    const { handlers } = await load();
    process.env.INSTAR_GUARD_NODE = path.join(tmp, 'no-such-node');
    const r = await handlers.tool_call(call('echo ok'), {}) as { block: boolean };
    expect(r.block).toBe(true);
    expect(logLines().at(-1)?.reason).toBe('adapter-error:extension-start');
  });

  it('no answer within the deadline blocks', async () => {
    const { handlers } = await load({ deadlineMs: 500 });
    const started = Date.now();
    const r = await handlers.tool_call(call('echo SLOW'), {}) as { block: boolean; reason: string };
    expect(r.block).toBe(true);
    expect(r.reason).toMatch(/did not answer within 20 seconds/);
    expect(Date.now() - started).toBeLessThan(5000);
  });

  it('a stuck adapter (ignores its signal, has a live child) is logged as unresponsive and its whole group ends', async () => {
    const { handlers } = await load({ deadlineMs: 800 });
    const before = logLines().length;
    const r = await handlers.tool_call(call('echo STUCK'), {}) as { block: boolean };
    expect(r.block).toBe(true);
    await new Promise((res) => setTimeout(res, 900));
    const lines = logLines().slice(before);
    expect(lines.filter((l) => l.reason === 'adapter-error:extension-unresponsive')).toHaveLength(1);
    const childPid = Number(fs.readFileSync(path.join(home, 'stuck-child.pid'), 'utf8'));
    expect(alive(childPid)).toBe(false);
  }, 20_000);

  it('a cancelled turn blocks and stops the adapter', async () => {
    const { handlers } = await load();
    const ac = new AbortController();
    const p = handlers.tool_call(call('echo SLOW'), { signal: ac.signal }) as Promise<{ block: boolean; reason: string }>;
    setTimeout(() => ac.abort(), 200);
    const r = await p;
    expect(r.block).toBe(true);
    expect(r.reason).toMatch(/turn was cancelled/);
  });

  it('known file tools never start the adapter; an unknown tool does', async () => {
    const { handlers } = await load();
    const n = runs();
    for (const name of PI_GUARD_KNOWN_TOOLS) {
      expect(await handlers.tool_call({ toolName: name, toolCallId: 'k', input: { path: 'x' } }, {})).toBeUndefined();
    }
    expect(runs()).toBe(n);
    await handlers.tool_call({ toolName: 'some_new_tool', toolCallId: 'u', input: {} }, {});
    expect(runs()).toBe(n + 1);
  });

  it.each([
    ['INSTAR_AGENT_HOME', undefined], ['INSTAR_AGENT_HOME', 'relative/home'],
    ['INSTAR_GUARD_NODE', undefined], ['INSTAR_GUARD_NODE', 'node'],
  ])('%s missing or relative (%s) blocks every call', async (key, value) => {
    const { handlers } = await load();
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
    const r = await handlers.tool_call(call('echo ok'), {}) as { block: boolean; reason: string };
    expect(r.block).toBe(true);
    expect(r.reason).toMatch(/cannot run/);
    const ub = await handlers.user_bash({ command: 'echo ok' }) as { result: { exitCode: number } };
    expect(ub.result.exitCode).toBe(1);
  });
});

describe('Pi guard extension: guidance goes ahead of the result', () => {
  it('the call runs and that call\'s result begins with the guidance', async () => {
    const { handlers } = await load();
    expect(await handlers.tool_call(call('echo GUIDEME', 'g1'), {})).toBeUndefined();
    const r = await handlers.tool_result({ toolCallId: 'g1', input: { command: 'echo GUIDEME' }, content: [{ type: 'text', text: 'out' }], isError: false }) as { content: Array<{ text: string }> };
    expect(r.content[0].text).toMatch(/notes for this command:\nCheck the tests first\./);
    expect(r.content[1].text).toBe('out');
    // Delivered once.
    expect(await handlers.tool_result({ toolCallId: 'g1', input: { command: 'echo GUIDEME' }, content: [] })).toBeUndefined();
  });

  it('a failed command\'s result still carries it; another id or the same id with another input does not', async () => {
    const { handlers } = await load();
    await handlers.tool_call(call('echo GUIDEME', 'g2'), {});
    expect(await handlers.tool_result({ toolCallId: 'other', input: { command: 'echo GUIDEME' }, content: [] })).toBeUndefined();
    const failed = await handlers.tool_result({ toolCallId: 'g2', input: { command: 'echo GUIDEME' }, content: [{ type: 'text', text: 'exit 1' }], isError: true }) as { content: Array<{ text: string }> };
    expect(failed.content[0].text).toMatch(/Check the tests first/);
    await handlers.tool_call(call('echo GUIDEME', 'g3'), {});
    expect(await handlers.tool_result({ toolCallId: 'g3', input: { command: 'echo something else' }, content: [] })).toBeUndefined();
  });

  it('a whole batch keeps its guidance until its results arrive; turn end clears what never ran', async () => {
    const { handlers } = await load();
    for (let i = 0; i < 30; i++) await handlers.tool_call(call('echo GUIDEME', `b${i}`), {});
    const first = await handlers.tool_result({ toolCallId: 'b0', input: { command: 'echo GUIDEME' }, content: [] }) as { content: Array<{ text: string }> };
    expect(first.content[0].text).toMatch(/Check the tests first/);
    await handlers.turn_end({});
    expect(await handlers.tool_result({ toolCallId: 'b1', input: { command: 'echo GUIDEME' }, content: [] })).toBeUndefined();
  }, 120_000);

  it('a denied call keeps nothing', async () => {
    const { handlers } = await load();
    await handlers.tool_call(call('echo DENYME', 'd1'), {});
    expect(await handlers.tool_result({ toolCallId: 'd1', input: { command: 'echo DENYME' }, content: [] })).toBeUndefined();
  });
});

describe('Pi guard extension: its own bash tool', () => {
  it('registers bash built with no options, and runs each call in the session folder (ctx.cwd)', async () => {
    const { tool } = await load();
    expect(tool.name).toBe('bash');
    const out = await tool.execute('t1', { command: 'pwd' }, undefined, undefined, { cwd: '/some/session/folder' }) as { cwd: string };
    expect(out.cwd).toBe('/some/session/folder');
    const made = (await stubCalls()).filter((c) => c.fn === 'createBashToolDefinition');
    expect(made.length).toBeGreaterThan(0);
    for (const c of made) expect(c.opts).toEqual({});
  });
});

describe('Pi guard extension: commands typed with "!"', () => {
  it('deny returns a blocked result; allow runs the original command, not the prefixed one', async () => {
    const { handlers } = await load();
    const d = await handlers.user_bash({ command: 'echo DENYME' }) as { result: { exitCode: number; output: string } };
    expect(d.result.exitCode).toBe(1);
    expect(d.result.output).toMatch(/blocked this command: refused by the guard/);
    const a = await handlers.user_bash({ command: 'echo ok' }) as { operations: { exec: (c: string, cwd: string, o: unknown) => Promise<unknown> } };
    await a.operations.exec('PREFIX; echo ok', '/w', {});
    const execs = (await stubCalls()).filter((c) => c.fn === 'exec');
    expect(execs.at(-1)).toMatchObject({ command: 'echo ok', cwd: '/w' });
  });

  it('guidance is printed ahead of the output and the command runs', async () => {
    const { handlers } = await load();
    const a = await handlers.user_bash({ command: 'echo GUIDEME' }) as { operations: { exec: (c: string, cwd: string, o: unknown) => Promise<unknown> } };
    const chunks: string[] = [];
    await a.operations.exec('echo GUIDEME', '/w', { onData: (b: Buffer) => chunks.push(b.toString()) });
    expect(chunks[0]).toMatch(/notes:\nCheck the tests first\./);
    expect(chunks[1]).toBe('OUTPUT');
  });

  it('an error inside the handler returns a blocked result instead of throwing', async () => {
    const { handlers } = await load();
    const evil = { get command(): string { throw new Error('boom'); } };
    const r = await handlers.user_bash(evil) as { result: { exitCode: number; output: string } };
    expect(r.result.exitCode).toBe(1);
    expect(r.result.output).toMatch(/hit an error/);
  });
});

describe('Pi guard extension with the REAL adapter', () => {
  it('a guard that times out with a sleeping child: the deny arrives on the guard budget and the child is gone', async () => {
    const real = path.join(tmp, 'real-agent');
    const hooks = path.join(real, '.instar', 'hooks', 'instar');
    fs.mkdirSync(hooks, { recursive: true });
    fs.writeFileSync(path.join(hooks, 'engine-pretool-adapter.js'), PostUpdateMigrator.getEnginePretoolAdapter(), { mode: 0o755 });
    const pidFile = path.join(tmp, 'grandchild.pid');
    fs.writeFileSync(path.join(hooks, 'dangerous-command-guard.sh'), `#!/bin/bash\nsleep 300 &\necho $! > '${pidFile}'\nwait\n`, { mode: 0o755 });
    fs.writeFileSync(path.join(real, '.instar', 'config.json'), JSON.stringify({ port: 1, authToken: 'x', projectName: 'real' }));
    const { handlers } = await load();
    process.env.INSTAR_AGENT_HOME = real;
    const started = Date.now();
    const r = await handlers.tool_call(call('ls'), {}) as { block: boolean; reason: string };
    const took = Date.now() - started;
    expect(r.block).toBe(true);
    expect(r.reason).toMatch(/ran out of time in the command-guard/);
    expect(took).toBeLessThan(19_000);
    await new Promise((res) => setTimeout(res, 300));
    expect(alive(Number(fs.readFileSync(pidFile, 'utf8').trim()))).toBe(false);
  }, 40_000);
});
