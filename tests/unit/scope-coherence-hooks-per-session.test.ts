/**
 * Unit — the GENERATED scope-coherence hooks, run as child processes with hook JSON
 * on stdin against a temporary project (docs/specs/scope-coherence-per-session.md).
 * Also: rule-list and behavioural parity with scopeCoherenceRules.ts, the session-start
 * reset snippets (generated hook and legacy template), and the key parity between
 * the Python hooks, the JS hooks and the route.
 * Credit: outside pull request #133 (brianjones).
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  SCOPE_COHERENCE_LIMITS,
  SCOPE_COHERENCE_RULES,
  applyToolEvent,
  sessionKey,
  type CollectorState,
} from '../../src/core/scopeCoherenceRules.js';
import { BOUNDARY_IDS } from '../fixtures/scopeCoherenceBoundaryIds.js';

const ROOT = process.cwd();
let proj: string;
let collector: string;
let checkpoint: string;
let sessionStartHook: string;

function migrator(): PostUpdateMigrator {
  return new PostUpdateMigrator({ projectDir: proj, stateDir: path.join(proj, '.instar'), port: 4042, hasTelegram: false, projectName: 'scope-hooks' });
}

beforeEach(() => {
  proj = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-hooks-'));
  fs.mkdirSync(path.join(proj, '.instar', 'state'), { recursive: true });
  const m = migrator() as unknown as { getHookContent(n: string): string };
  collector = path.join(proj, 'scope-coherence-collector.js');
  checkpoint = path.join(proj, 'scope-coherence-checkpoint.js');
  sessionStartHook = m.getHookContent('session-start');
  fs.writeFileSync(collector, m.getHookContent('scope-coherence-collector'), { mode: 0o755 });
  fs.writeFileSync(checkpoint, m.getHookContent('scope-coherence-checkpoint'), { mode: 0o755 });
});
afterEach(() => {
  SafeFsExecutor.safeRmSync(proj, { recursive: true, force: true, operation: 'tests/unit/scope-coherence-hooks-per-session.test.ts:afterEach' });
});

// INSTAR_AGENT_HOME is cleared: the hooks prefer it over CLAUDE_PROJECT_DIR, and the test runner's own
// environment may carry a real agent home.
const hookEnv = (extra: Record<string, string> = {}) => ({ ...process.env, CLAUDE_PROJECT_DIR: proj, INSTAR_AGENT_HOME: '', INSTAR_SESSION_ID: '', TERM_PROGRAM: 'iTerm.app', ...extra });

function collect(input: Record<string, unknown>, extra: Record<string, string> = {}) {
  return spawnSync('node', [collector], { input: JSON.stringify(input), encoding: 'utf-8', timeout: 10000, env: hookEnv(extra) });
}
function collectAsync(input: Record<string, unknown>, extra: Record<string, string> = {}): Promise<number> {
  return new Promise((resolve) => {
    const c = spawn('node', [collector], { env: hookEnv(extra) });
    c.on('exit', (code) => resolve(code ?? -1));
    c.stdin.end(JSON.stringify(input));
  });
}
function stop(input: Record<string, unknown>, extra: Record<string, string> = {}) {
  const r = spawnSync('node', [checkpoint], { input: JSON.stringify({ hook_event_name: 'Stop', ...input }), encoding: 'utf-8', timeout: 10000, env: hookEnv(extra) });
  const out = (r.stdout || '').trim();
  let decision: string | undefined;
  try { decision = JSON.parse(out).decision; } catch { /* allow = empty */ }
  return { code: r.status, out, decision };
}
const dirOf = (machine = 'local') => path.join(proj, '.instar', 'state', 'scope-coherence', machine);
const countFile = (sid: string, machine = 'local') => path.join(dirOf(machine), `${sessionKey(sid)}.json`);
const cpFile = (sid: string, machine = 'local') => path.join(dirOf(machine), `${sessionKey(sid)}.checkpoint.json`);
const readCount = (sid: string, machine = 'local') => JSON.parse(fs.readFileSync(countFile(sid, machine), 'utf-8')) as CollectorState;
const edit = (sid: string, n = 1) => { for (let i = 0; i < n; i++) collect({ session_id: sid, tool_name: 'Edit', tool_input: { file_path: `src/f${i}.ts` } }); };
const ageCount = (sid: string, ms: number) => {
  const s = readCount(sid);
  s.sessionStart = new Date(Date.now() - ms).toISOString();
  fs.writeFileSync(countFile(sid), JSON.stringify(s));
};
const setIdentity = (id: string) => {
  fs.mkdirSync(path.join(proj, '.instar', 'machine'), { recursive: true });
  fs.writeFileSync(path.join(proj, '.instar', 'machine', 'identity.json'), JSON.stringify({ machineId: id }));
};

describe('generated collector', () => {
  it('two session ids get separate files and counts', () => {
    edit('one', 3);
    edit('two', 1);
    expect(readCount('one').implementationDepth).toBe(3);
    expect(readCount('two').implementationDepth).toBe(1);
  });

  it('a missing id writes nothing', () => {
    collect({ tool_name: 'Edit', tool_input: { file_path: 'a.ts' } });
    expect(fs.existsSync(dirOf())).toBe(false);
  });

  it('INSTAR_SESSION_ID is the fallback only without a hook session_id', () => {
    collect({ tool_name: 'Edit', tool_input: {} }, { INSTAR_SESSION_ID: 'parent' });
    collect({ session_id: 'child', tool_name: 'Edit', tool_input: {} }, { INSTAR_SESSION_ID: 'parent' });
    expect(readCount('parent').implementationDepth).toBe(1);
    expect(readCount('child').implementationDepth).toBe(1);
  });

  it('a non-document read does not write the file; a document read does', () => {
    edit('r', 12);
    const before = fs.statSync(countFile('r')).mtimeMs;
    const raw = fs.readFileSync(countFile('r'), 'utf-8');
    collect({ session_id: 'r', tool_name: 'Read', tool_input: { file_path: 'src/x.ts' } });
    expect(fs.readFileSync(countFile('r'), 'utf-8')).toBe(raw);
    expect(fs.statSync(countFile('r')).mtimeMs).toBe(before);
    collect({ session_id: 'r', tool_name: 'Read', tool_input: { file_path: 'docs/specs/PLAN.md' } });
    expect(readCount('r').implementationDepth).toBe(2);
  });

  it('a plan read with no file writes nothing', () => {
    collect({ session_id: 'p', tool_name: 'Read', tool_input: { file_path: 'docs/specs/PLAN.md' } });
    expect(fs.existsSync(countFile('p'))).toBe(false);
  });

  it('parallel calls: a batch with a document read and ordinary reads keeps the -10', async () => {
    edit('par', 15);
    await Promise.all([
      collectAsync({ session_id: 'par', tool_name: 'Read', tool_input: { file_path: 'docs/specs/PLAN.md' } }),
      ...Array.from({ length: 5 }, (_, i) => collectAsync({ session_id: 'par', tool_name: 'Read', tool_input: { file_path: `src/r${i}.ts` } })),
    ]);
    expect(readCount('par').implementationDepth).toBe(5);
  });

  it('barrier: two increments that read the same depth leave a valid file with a net +1 (accepted race)', async () => {
    edit('bar', 4);
    await Promise.all([
      collectAsync({ session_id: 'bar', tool_name: 'Edit', tool_input: {} }, { INSTAR_SCOPE_TEST_PAUSE_MS: '300' }),
      collectAsync({ session_id: 'bar', tool_name: 'Edit', tool_input: {} }, { INSTAR_SCOPE_TEST_PAUSE_MS: '300' }),
    ]);
    const s = readCount('bar');
    expect([5, 6]).toContain(s.implementationDepth);
  });

  it('a reset landing between the first read and the final re-read makes the collector drop its write', async () => {
    edit('late', 7);
    const p = collectAsync({ session_id: 'late', tool_name: 'Edit', tool_input: {} }, { INSTAR_SCOPE_TEST_PAUSE_MS: '500' });
    await new Promise(r => setTimeout(r, 200));
    const reset = readCount('late');
    reset.implementationDepth = 0;
    reset.resetAt = new Date().toISOString();
    reset.sessionStart = null;
    fs.writeFileSync(countFile('late'), JSON.stringify(reset));
    await p;
    expect(readCount('late').implementationDepth).toBe(0);
  });

  it('a session that idles and then edits gets sessionStart at its first counted action', async () => {
    collect({ session_id: 'idle', tool_name: 'Read', tool_input: { file_path: 'docs/a.md' } });
    const t0 = Date.now();
    await new Promise(r => setTimeout(r, 50));
    edit('idle', 1);
    expect(Date.parse(readCount('idle').sessionStart as string)).toBeGreaterThanOrEqual(t0);
  });

  it('directory resolver: no identity -> local/; an unreadable or invalid identity -> skip', () => {
    edit('d', 1);
    expect(fs.existsSync(countFile('d', 'local'))).toBe(true);
    setIdentity('../x');
    edit('d2', 1);
    expect(fs.existsSync(path.join(proj, '.instar', 'state', 'x'))).toBe(false);
    expect(fs.existsSync(countFile('d2', 'local'))).toBe(false);
    fs.writeFileSync(path.join(proj, '.instar', 'machine', 'identity.json'), '{bad');
    edit('d3', 1);
    expect(fs.existsSync(countFile('d3', 'local'))).toBe(false);
  });

  it('one session id on two machines sharing a state directory gets two separate counts; local/ is not read after pairing', () => {
    edit('shared', 3); // unpaired -> local/
    setIdentity('m_' + 'a'.repeat(32));
    edit('shared', 1);
    setIdentity('m_' + 'b'.repeat(32));
    edit('shared', 2);
    expect(readCount('shared', 'local').implementationDepth).toBe(3);
    expect(readCount('shared', 'm_' + 'a'.repeat(32)).implementationDepth).toBe(1);
    expect(readCount('shared', 'm_' + 'b'.repeat(32)).implementationDepth).toBe(2);
  });

  it('a worktree session writes under INSTAR_AGENT_HOME/.instar, not the worktree (where nothing sweeps)', () => {
    const worktree = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-wt-'));
    try {
      collect({ session_id: 'wt', tool_name: 'Edit', tool_input: {} }, { CLAUDE_PROJECT_DIR: worktree, INSTAR_AGENT_HOME: proj });
      expect(fs.existsSync(countFile('wt'))).toBe(true);
      expect(fs.existsSync(path.join(worktree, '.instar'))).toBe(false);
      // The machine identity is read from the agent home too.
      setIdentity('m_' + 'c'.repeat(32));
      collect({ session_id: 'wt2', tool_name: 'Edit', tool_input: {} }, { CLAUDE_PROJECT_DIR: worktree, INSTAR_AGENT_HOME: proj });
      expect(fs.existsSync(countFile('wt2', 'm_' + 'c'.repeat(32)))).toBe(true);
    } finally {
      SafeFsExecutor.safeRmSync(worktree, { recursive: true, force: true, operation: 'tests/unit/scope-coherence-hooks-per-session.test.ts:worktree' });
    }
  });

  it('an INSTAR_AGENT_HOME without a .instar directory falls back to CLAUDE_PROJECT_DIR', () => {
    collect({ session_id: 'fb', tool_name: 'Edit', tool_input: {} }, { INSTAR_AGENT_HOME: path.join(proj, 'no-such-home') });
    expect(fs.existsSync(countFile('fb'))).toBe(true);
  });

  it('interrupting a write before its rename leaves a temporary file with the real name format', () => {
    edit('tmp', 1);
    const names = fs.readdirSync(dirOf());
    expect(names.every(n => /^[0-9a-f]{32}(\.checkpoint)?\.json$/.test(n))).toBe(true);
    const src = fs.readFileSync(collector, 'utf-8');
    expect(src).toContain("f + '.tmp-' + process.pid + '-'");
    expect(src).toContain("'wx'");
  });
});

describe('generated checkpoint', () => {
  it('fires only for the deep session, and records before it blocks', () => {
    edit('deep', 22);
    edit('shallow', 3);
    ageCount('deep', 10 * 60_000);
    expect(stop({ session_id: 'shallow' }).decision).toBeUndefined();
    const r = stop({ session_id: 'deep' });
    expect(r.decision).toBe('block');
    expect(r.out).toContain('SCOPE COHERENCE CHECK');
    const cp = JSON.parse(fs.readFileSync(cpFile('deep'), 'utf-8'));
    expect(cp.checkpointsDismissed).toBe(1);
    expect(stop({ session_id: 'deep' }).decision).toBeUndefined(); // cooldown
  });

  it('says "since your first edit" when no design document was read', () => {
    edit('nodocs', 22);
    ageCount('nodocs', 10 * 60_000);
    expect(stop({ session_id: 'nodocs' }).out).toContain('since your first edit');
  });

  it('a collector finishing after the checkpoint blocked leaves lastCheckpointPrompt intact (separate files)', async () => {
    edit('sep', 22);
    ageCount('sep', 10 * 60_000);
    const late = collectAsync({ session_id: 'sep', tool_name: 'Edit', tool_input: {} }, { INSTAR_SCOPE_TEST_PAUSE_MS: '400' });
    await new Promise(r => setTimeout(r, 100));
    expect(stop({ session_id: 'sep' }).decision).toBe('block');
    await late;
    expect(JSON.parse(fs.readFileSync(cpFile('sep'), 'utf-8')).lastCheckpointPrompt).toBeTruthy();
  });

  it('a reset interrupted after the collector rename: the old cooldown is ignored and the next eligible Stop can prompt', () => {
    edit('ri', 22);
    ageCount('ri', 10 * 60_000);
    fs.writeFileSync(cpFile('ri'), JSON.stringify({ lastCheckpointPrompt: new Date(Date.now() - 60_000).toISOString(), checkpointsDismissed: 4 }));
    const s = readCount('ri');
    s.resetAt = new Date().toISOString();
    fs.writeFileSync(countFile('ri'), JSON.stringify(s));
    expect(stop({ session_id: 'ri' }).decision).toBe('block');
  });

  it('a failed checkpoint write allows the Stop with empty stdout', () => {
    edit('fw', 22);
    ageCount('fw', 10 * 60_000);
    fs.mkdirSync(cpFile('fw')); // rename onto a directory fails
    const r = stop({ session_id: 'fw' });
    expect(r.code).toBe(0);
    expect(r.out).toBe('');
  });

  it('a missing id allows with empty stdout', () => {
    expect(stop({}).out).toBe('');
  });

  it('the checkpoint stays registered on Codex Stop (the trusted slot layout is unchanged)', async () => {
    const { installCodexHooks } = await import('../../src/core/installCodexHooks.js');
    installCodexHooks(proj);
    const cfg = JSON.parse(fs.readFileSync(path.join(proj, '.codex', 'hooks.json'), 'utf-8'));
    const cmds = cfg.hooks.Stop[0].hooks.map((h: { command: string }) => h.command);
    expect(cmds.some((c: string) => c.includes('scope-coherence-checkpoint.js'))).toBe(true);
  });

  it('on Codex the checkpoint is inert: a Codex Stop for a session with no file stays silent and writes nothing', () => {
    // No collector runs on Codex, so a Codex session never has a count file.
    const r = stop({ session_id: 'codex-thread-1', stop_hook_active: false }, { INSTAR_FRAMEWORK: 'codex' });
    expect(r.code).toBe(0);
    expect(r.out).toBe('');
    expect(fs.existsSync(countFile('codex-thread-1'))).toBe(false);
    expect(fs.existsSync(cpFile('codex-thread-1'))).toBe(false);
  });
});

describe('parity with scopeCoherenceRules.ts', () => {
  it('the rule-list JSON embedded in each generated hook equals the module, list by list', () => {
    for (const file of [collector, checkpoint]) {
      const src = fs.readFileSync(file, 'utf-8');
      const m = /const SCOPE_RULES = (\{.*\});/.exec(src);
      expect(m, `SCOPE_RULES in ${path.basename(file)}`).toBeTruthy();
      const parsed = JSON.parse(m![1]);
      for (const key of Object.keys(SCOPE_COHERENCE_RULES) as Array<keyof typeof SCOPE_COHERENCE_RULES>) {
        expect(parsed.rules[key], key).toEqual([...SCOPE_COHERENCE_RULES[key]]);
      }
      expect(parsed.limits).toEqual({ ...SCOPE_COHERENCE_LIMITS });
    }
  });

  it('behaviour: the same tool-event sequence gives the same depth and doc history in the hook and the module', () => {
    const events: Array<[string, Record<string, unknown>]> = [
      ['Read', { file_path: 'docs/a.md' }],
      ['Edit', { file_path: 'src/a.ts' }],
      ['Bash', { command: 'curl -s http://localhost:4040/health' }],
      ['Bash', { command: 'python3 -c "print(1)"' }],
      ['Bash', { command: 'git status --short' }],
      ['Bash', { command: 'ls' }],
      ['Write', { file_path: 'src/b.ts' }],
      ['Read', { file_path: 'src/b.ts' }],
      ['Read', { file_path: 'specs/PLAN.md' }],
      ['Skill', { skill: 'other' }],
      ['Edit', { file_path: 'src/c.ts' }],
      ['Skill', { skill: 'grounding' }],
      ['Edit', { file_path: 'src/d.ts' }],
    ];
    let model: CollectorState | null = null;
    for (const [tool, input] of events) {
      collect({ session_id: 'parity', tool_name: tool, tool_input: input });
      model = applyToolEvent(model, tool, input, new Date().toISOString()).state ?? model;
      const exists = fs.existsSync(countFile('parity'));
      expect(exists, `after ${tool}`).toBe(model !== null);
      if (exists) {
        const h = readCount('parity');
        expect(h.implementationDepth, `depth after ${tool} ${JSON.stringify(input)}`).toBe(model!.implementationDepth);
        expect(h.sessionDocsRead).toEqual(model!.sessionDocsRead);
      }
    }
  });
});

describe('session id contract across Python, JS and the route', () => {
  it('the same non-ASCII boundary ids produce the same file name in Python and JS', () => {
    for (const id of [BOUNDARY_IDS.emoji1024, BOUNDARY_IDS.mixed]) {
      const py = spawnSync('python3', ['-c', 'import hashlib,sys; print(hashlib.sha256(sys.argv[1].encode("utf-8")).hexdigest()[:32])', id], { encoding: 'utf-8' });
      expect(py.stdout.trim()).toBe(sessionKey(id));
      collect({ session_id: id, tool_name: 'Edit', tool_input: {} });
      expect(fs.existsSync(countFile(id))).toBe(true);
    }
  });

  it('a lone-surrogate id is tracked by the JS hooks (3 bytes, as U+FFFD)', () => {
    collect({ session_id: BOUNDARY_IDS.loneSurrogate, tool_name: 'Edit', tool_input: {} });
    expect(fs.existsSync(countFile(BOUNDARY_IDS.loneSurrogate))).toBe(true);
  });

  it('a 1,025-byte id is ignored by the hooks', () => {
    collect({ session_id: BOUNDARY_IDS.over, tool_name: 'Edit', tool_input: {} });
    expect(fs.existsSync(dirOf())).toBe(false);
  });
});

/** A tiny server that answers /health and records reset calls. */
async function withServer(fn: (port: number, calls: Array<{ auth: string | undefined; body: unknown }>) => Promise<void>): Promise<void> {
  const calls: Array<{ auth: string | undefined; body: unknown }> = [];
  const srv = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      if (req.url === '/scope-coherence/reset') {
        let parsed: unknown = null;
        try { parsed = JSON.parse(body); } catch { /* keep null */ }
        calls.push({ auth: req.headers.authorization, body: parsed });
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{}');
    });
  });
  await new Promise<void>(r => srv.listen(0, '127.0.0.1', () => r()));
  try { await fn((srv.address() as { port: number }).port, calls); } finally { srv.close(); }
}

function generatedResetSnippet(): string {
  const m = /<<'SCOPE_RESET_PY'[^\n]*\n([\s\S]*?)\nSCOPE_RESET_PY\n/.exec(sessionStartHook);
  expect(m, 'generated session-start reset snippet').toBeTruthy();
  return m![1];
}


// Run a child process WITHOUT blocking the event loop: the fake HTTP server lives in this
// process, and spawnSync would starve it, so the child's request would never be answered.
function runAsync(cmd: string, args: string[], opts: { input?: string; env: NodeJS.ProcessEnv; timeout: number }): Promise<{ status: number | null; stdout: string }> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { env: opts.env });
    let stdout = '';
    child.stdout.on('data', (d) => { stdout += d; });
    const t = setTimeout(() => child.kill('SIGKILL'), opts.timeout);
    child.on('close', (status) => { clearTimeout(t); resolve({ status, stdout }); });
    child.stdin.end(opts.input ?? '');
  });
}

describe('session-start reset (generated hook)', () => {
  const run = (port: number, input: unknown, env: Record<string, string> = {}) =>
    runAsync('python3', ['-c', generatedResetSnippet(), String(port)], {
      timeout: 10000,
      env: { ...process.env, SC_HOOK_INPUT: JSON.stringify(input), INSTAR_SESSION_ID: '', SC_TOKEN: '', SC_CONFIG: '', ...env },
    });

  it('sends the bearer token and the hook session_id on startup and clear', async () => {
    await withServer(async (port, calls) => {
      await run(port, { source: 'startup', session_id: 'abc' }, { SC_TOKEN: 'tok' });
      await run(port, { source: 'clear', session_id: BOUNDARY_IDS.emoji1024 }, { SC_TOKEN: 'tok' });
      expect(calls).toEqual([
        { auth: 'Bearer tok', body: { sessionId: 'abc' } },
        { auth: 'Bearer tok', body: { sessionId: BOUNDARY_IDS.emoji1024 } },
      ]);
    });
  });

  it('with no SC_TOKEN, reads authToken from the config file (a hand-started session)', async () => {
    await withServer(async (port, calls) => {
      const cfg = path.join(proj, 'cfg.json');
      fs.writeFileSync(cfg, JSON.stringify({ authToken: 'from-config' }));
      await run(port, { source: 'startup', session_id: 'abc' }, { SC_CONFIG: cfg });
      expect(calls).toEqual([{ auth: 'Bearer from-config', body: { sessionId: 'abc' } }]);
    });
  });

  it('a lone-surrogate id passes the byte check (surrogatepass) and is sent', async () => {
    await withServer(async (port, calls) => {
      const r = await run(port, { source: 'startup', session_id: BOUNDARY_IDS.loneSurrogate }, { SC_TOKEN: 'tok' });
      expect(r.status).toBe(0);
      expect(calls).toHaveLength(1);
    });
  });

  it('does not reset on resume, compact or a missing source, nor for a 1,025-byte id', async () => {
    await withServer(async (port, calls) => {
      await run(port, { source: 'resume', session_id: 'abc' });
      await run(port, { source: 'compact', session_id: 'abc' });
      await run(port, { session_id: 'abc' });
      await run(port, { source: 'startup', session_id: BOUNDARY_IDS.over });
      expect(calls).toEqual([]);
    });
  });

  it('falls back to INSTAR_SESSION_ID only without a hook session_id', async () => {
    await withServer(async (port, calls) => {
      await run(port, { source: 'startup' }, { INSTAR_SESSION_ID: 'server-sess' });
      expect(calls[0].body).toEqual({ sessionId: 'server-sess' });
    });
  });
});

describe('session-start reset (legacy template)', () => {
  it('reads the hook input from stdin and, with no token, sends the reset without a header', async () => {
    const template = path.join(ROOT, 'src', 'templates', 'hooks', 'session-start.sh');
    await withServer(async (port, calls) => {
      fs.mkdirSync(path.join(proj, '.instar'), { recursive: true });
      fs.writeFileSync(path.join(proj, '.instar', 'config.json'), JSON.stringify({ port }));
      await runAsync('bash', [template], {
        input: JSON.stringify({ source: 'clear', session_id: 'legacy-sess' }),
        timeout: 20000,
        env: { ...process.env, CLAUDE_PROJECT_DIR: proj, INSTAR_AUTH_TOKEN: '', INSTAR_SESSION_ID: '' },
      });
      expect(calls[0]).toEqual({ auth: undefined, body: { sessionId: 'legacy-sess' } });
    });
  });
});
