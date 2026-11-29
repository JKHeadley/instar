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
import { effectiveCheckpoint } from '../../src/core/ScopeCoherenceStore.js';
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
  // The collector is generated against a port nothing listens on (9, discard), so its active-job
  // lookup never reaches a real local server; the lookup-bound tests generate their own.
  const closed = new PostUpdateMigrator({ projectDir: proj, stateDir: path.join(proj, '.instar'), port: 9, hasTelegram: false, projectName: 'scope-hooks' }) as unknown as { getHookContent(n: string): string };
  fs.writeFileSync(collector, closed.getHookContent('scope-coherence-collector'), { mode: 0o755 });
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

describe('generated checkpoint (no-op Stop body, docs/specs/scope-checkpoint-signal-only.md §3)', () => {
  it('on Stop with a count over 20 it exits 0 with empty stdout and writes nothing', () => {
    edit('deep', 22);
    ageCount('deep', 10 * 60_000);
    const before = fs.readFileSync(countFile('deep'), 'utf-8');
    const r = stop({ session_id: 'deep' });
    expect(r.code).toBe(0);
    expect(r.out).toBe('');
    expect(fs.existsSync(cpFile('deep'))).toBe(false);
    expect(fs.readFileSync(countFile('deep'), 'utf-8')).toBe(before);
  });

  it('a missing id, a re-entry and an unparseable payload all allow with empty stdout', () => {
    expect(stop({}).out).toBe('');
    expect(stop({ session_id: 'x', stop_hook_active: true }).out).toBe('');
    const r = spawnSync('node', [checkpoint], { input: 'not json', encoding: 'utf-8', timeout: 10000, env: hookEnv() });
    expect(r.status).toBe(0);
    expect((r.stdout || '').trim()).toBe('');
  });

  it('the body carries the no-op marker and no decision output', () => {
    const src = fs.readFileSync(checkpoint, 'utf-8');
    expect(src).toContain(PostUpdateMigrator.SCOPE_CHECKPOINT_NOOP_MARKER);
    expect(src).not.toMatch(/decision/);
  });

  it('the checkpoint stays registered on Codex Stop (the trusted slot layout is unchanged)', async () => {
    const { installCodexHooks } = await import('../../src/core/installCodexHooks.js');
    installCodexHooks(proj);
    const cfg = JSON.parse(fs.readFileSync(path.join(proj, '.codex', 'hooks.json'), 'utf-8'));
    const cmds = cfg.hooks.Stop[0].hooks.map((h: { command: string }) => h.command);
    expect(cmds.some((c: string) => c.includes('scope-coherence-checkpoint.js'))).toBe(true);
  });

  it('on Codex the checkpoint is inert: a Codex Stop stays silent and writes nothing', () => {
    const r = stop({ session_id: 'codex-thread-1', stop_hook_active: false }, { INSTAR_FRAMEWORK: 'codex' });
    expect(r.code).toBe(0);
    expect(r.out).toBe('');
    expect(fs.existsSync(countFile('codex-thread-1'))).toBe(false);
    expect(fs.existsSync(cpFile('codex-thread-1'))).toBe(false);
  });
});

// ── The collector's reminder (docs/specs/scope-checkpoint-signal-only.md §1-§2, §7) ──

/** Parse a collector's stdout: the reminder text, or null for the empty (allow) output. */
function reminderOf(out: string): string | null {
  const t = (out || '').trim();
  if (t === '') return null;
  const j = JSON.parse(t);
  expect(Object.keys(j)).toEqual(['hookSpecificOutput']);
  expect(j.decision).toBeUndefined();
  expect(j.hookSpecificOutput.hookEventName).toBe('PostToolUse');
  return j.hookSpecificOutput.additionalContext as string;
}
const editOnce = (sid: string, extra: Record<string, string> = {}) =>
  reminderOf(collect({ session_id: sid, tool_name: 'Edit', tool_input: { file_path: 'src/x.ts' } }, extra).stdout);
const readCp = (sid: string) => JSON.parse(fs.readFileSync(cpFile(sid), 'utf-8'));
const setCount = (sid: string, patch: Partial<CollectorState>) => {
  const s = { ...readCount(sid), ...patch };
  fs.writeFileSync(countFile(sid), JSON.stringify(s));
};
/** Bring a session to depth n, aged past the minimum, with no reminder yet. */
const deepSession = (sid: string, n: number) => {
  edit(sid, n);
  ageCount(sid, 10 * 60_000);
};
/** Async collector run that resolves with its stdout (needed when this process serves HTTP or races). */
function collectOut(input: Record<string, unknown>, extra: Record<string, string> = {}, file = collector): Promise<string> {
  return new Promise((resolve) => {
    const c = spawn('node', [file], { env: hookEnv(extra) });
    let out = '';
    c.stdout.on('data', (d) => { out += d; });
    c.on('exit', () => resolve(out));
    c.stdin.end(JSON.stringify(input));
  });
}
const EDIT = (sid: string) => ({ session_id: sid, tool_name: 'Edit', tool_input: { file_path: 'src/x.ts' } });

describe('generated collector — reminder as added context', () => {
  it('the increase that reaches 20 prints exactly hookSpecificOutput.additionalContext and records the cooldown with its epoch', () => {
    deepSession('r20', 19);
    const text = editOnce('r20');
    expect(text).toContain('SCOPE COHERENCE CHECK');
    expect(text).toContain('implementation depth is 20');
    expect(text).toContain('since your first edit');
    expect(text).toContain('(active job: not available)');
    expect(text).not.toContain('dismissed');
    const cp = readCp('r20');
    expect(cp.lastCheckpointPrompt).toBeTruthy();
    expect(cp).toHaveProperty('epoch', null);
    expect(cp.checkpointsDismissed).toBe(0);
  });

  it('every non-reminder path exits 0 with empty stdout (no {"decision":"approve"})', () => {
    for (let i = 0; i < 5; i++) {
      const r = collect(EDIT('quiet'));
      expect(r.status).toBe(0);
      expect(r.stdout).toBe('');
    }
    const read = collect({ session_id: 'quiet', tool_name: 'Read', tool_input: { file_path: 'src/a.ts' } });
    expect(read.stdout).toBe('');
    expect(collect({}).stdout).toBe('');
  });

  it('a later increase within 30 minutes prints nothing; after the cooldown, still over 20, it prints again', () => {
    deepSession('cool', 20);
    expect(editOnce('cool')).not.toBeNull();
    expect(editOnce('cool')).toBeNull();
    const cp = readCp('cool');
    fs.writeFileSync(cpFile('cool'), JSON.stringify({ ...cp, lastCheckpointPrompt: new Date(Date.now() - 31 * 60_000).toISOString() }));
    expect(editOnce('cool')).not.toBeNull();
  });

  it('no reminder below 20, under 5 minutes of age, or in a headless session', () => {
    deepSession('below', 10);
    expect(editOnce('below')).toBeNull();
    edit('young', 25);
    expect(editOnce('young')).toBeNull();
    deepSession('headless', 25);
    expect(editOnce('headless', { INSTAR_SESSION_ID: 'srv-1', TERM_PROGRAM: '' })).toBeNull();
    expect(fs.existsSync(cpFile('headless'))).toBe(false);
  });

  it('a failed count write prints no reminder', () => {
    deepSession('cw', 25);
    fs.chmodSync(dirOf(), 0o555); // the temporary file cannot be created
    try {
      expect(editOnce('cw')).toBeNull();
    } finally { fs.chmodSync(dirOf(), 0o755); }
    expect(fs.existsSync(cpFile('cw'))).toBe(false);
  });

  it('a failed checkpoint write prints no reminder', () => {
    deepSession('kw', 25);
    fs.mkdirSync(cpFile('kw')); // rename onto a directory fails
    expect(editOnce('kw')).toBeNull();
  });

  it('a reset landing between the first read and the re-read prints no reminder and records nothing', async () => {
    deepSession('rr', 25);
    const p = collectOut(EDIT('rr'), { INSTAR_SCOPE_TEST_PAUSE_MS: '400' });
    await new Promise(r => setTimeout(r, 150));
    setCount('rr', { resetAt: new Date().toISOString(), implementationDepth: 0 });
    expect(reminderOf(await p)).toBeNull();
    expect(fs.existsSync(cpFile('rr'))).toBe(false);
  });

  it('a cooldown recorded before resetAt is ignored, and a voided dismissal count is written as 0', () => {
    deepSession('void', 25);
    const resetAt = new Date(Date.now() - 60_000).toISOString();
    setCount('void', { resetAt });
    fs.writeFileSync(cpFile('void'), JSON.stringify({ lastCheckpointPrompt: new Date(Date.now() - 120_000).toISOString(), checkpointsDismissed: 4 }));
    expect(editOnce('void')).not.toBeNull();
    const cp = readCp('void');
    expect(cp.checkpointsDismissed).toBe(0);
    expect(cp.epoch).toBe(resetAt);
  });

  it('a checkpoint with no epoch follows the old rule: void only when strictly earlier than resetAt (equal counts)', () => {
    deepSession('eq', 25);
    const resetAt = new Date(Date.now() - 60_000).toISOString();
    setCount('eq', { resetAt });
    fs.writeFileSync(cpFile('eq'), JSON.stringify({ lastCheckpointPrompt: resetAt, checkpointsDismissed: 0 }));
    expect(editOnce('eq')).toBeNull(); // equal timestamp: the cooldown still counts
    fs.writeFileSync(cpFile('eq'), JSON.stringify({ lastCheckpointPrompt: new Date(Date.parse(resetAt) - 1).toISOString(), checkpointsDismissed: 0 }));
    expect(editOnce('eq')).not.toBeNull(); // strictly earlier: void
  });

  it('a qualifying increase after a design-document read prints the depth wording and the recent-document list', () => {
    deepSession('docs', 30);
    collect({ session_id: 'docs', tool_name: 'Read', tool_input: { file_path: 'docs/specs/some-plan.md' } });
    expect(readCount('docs').implementationDepth).toBe(20);
    const text = editOnce('docs');
    expect(text).toContain('implementation depth is 21');
    expect(text).toContain('each design-document read taking 10 off');
    expect(text).toContain('Docs read this session: some-plan.md');
  });

  it('a long document name is cut at the limit and marked with an ellipsis', () => {
    deepSession('long', 30);
    const name = 'x'.repeat(SCOPE_COHERENCE_LIMITS.docBasenameChars + 20) + '.md';
    collect({ session_id: 'long', tool_name: 'Read', tool_input: { file_path: 'docs/specs/' + name } });
    const text = editOnce('long')!;
    expect(text).toContain('x'.repeat(SCOPE_COHERENCE_LIMITS.docBasenameChars) + '…');
  });

  it('a design-document read never prints one, even when the session stays over 20', () => {
    deepSession('rd', 35);
    const out = collect({ session_id: 'rd', tool_name: 'Read', tool_input: { file_path: 'docs/specs/plan.md' } }).stdout;
    expect(out).toBe('');
    expect(readCount('rd').implementationDepth).toBe(25);
    expect(fs.existsSync(cpFile('rd'))).toBe(false);
  });

  it('two racing collectors may both print, and they leave one checkpoint file (accepted, §7)', async () => {
    deepSession('race', 25);
    const pause = { INSTAR_SCOPE_TEST_PAUSE_RECORD_MS: '400' };
    const [a, b] = await Promise.all([collectOut(EDIT('race'), pause), collectOut(EDIT('race'), pause)]);
    expect(reminderOf(a)).not.toBeNull();
    expect(reminderOf(b)).not.toBeNull();
    const left = fs.readdirSync(dirOf()).filter(f => f.startsWith(sessionKey('race')));
    expect(left.sort()).toEqual([`${sessionKey('race')}.checkpoint.json`, `${sessionKey('race')}.json`]);
  });

  it('a reset landing between the last re-read and the checkpoint rename leaves the old epoch, which suppresses nothing in the new epoch', async () => {
    deepSession('ep', 25);
    const p = collectOut(EDIT('ep'), { INSTAR_SCOPE_TEST_PAUSE_RECORD_MS: '400' });
    await new Promise(r => setTimeout(r, 200));
    const resetAt = new Date().toISOString();
    setCount('ep', { resetAt, implementationDepth: 0 });
    expect(reminderOf(await p)).toBeNull(); // the final re-read sees the new epoch
    expect(readCp('ep').epoch).toBeNull(); // published under the old epoch
    setCount('ep', { implementationDepth: 30, sessionStart: new Date(Date.now() - 10 * 60_000).toISOString() });
    expect(editOnce('ep')).not.toBeNull(); // the old-epoch cooldown does not count
    expect(readCp('ep').epoch).toBe(resetAt);
  });

  it('a reset landing during the active-job lookup prints no reminder', async () => {
    deepSession('lk', 25);
    const p = collectOut(EDIT('lk'), { INSTAR_SCOPE_TEST_PAUSE_LOOKUP_MS: '400' });
    await new Promise(r => setTimeout(r, 200));
    setCount('lk', { resetAt: new Date().toISOString() });
    expect(reminderOf(await p)).toBeNull();
  });

  it('a depth drop below 20 during the lookup prints no reminder, and the cooldown stays recorded', async () => {
    deepSession('dd', 25);
    const p = collectOut(EDIT('dd'), { INSTAR_SCOPE_TEST_PAUSE_LOOKUP_MS: '400' });
    await new Promise(r => setTimeout(r, 200));
    setCount('dd', { implementationDepth: 15 });
    expect(reminderOf(await p)).toBeNull();
    expect(readCp('dd').lastCheckpointPrompt).toBeTruthy();
  });

  it('an old-epoch collector that resumes after the new epoch recorded a reminder does not overwrite that checkpoint', async () => {
    deepSession('ow', 25);
    const p = collectOut(EDIT('ow'), { INSTAR_SCOPE_TEST_PAUSE_PRECHECK_MS: '400' });
    await new Promise(r => setTimeout(r, 200));
    const resetAt = new Date().toISOString();
    setCount('ow', { resetAt, implementationDepth: 26 });
    const newer = { lastCheckpointPrompt: new Date().toISOString(), epoch: resetAt, checkpointsDismissed: 0 };
    fs.writeFileSync(cpFile('ow'), JSON.stringify(newer));
    expect(reminderOf(await p)).toBeNull();
    expect(readCp('ow')).toEqual(newer);
  });

  it('the residual: a writer paused inside the check-to-rename gap can overwrite, costing at most one extra reminder', async () => {
    deepSession('gap', 25);
    const p = collectOut(EDIT('gap'), { INSTAR_SCOPE_TEST_PAUSE_RECORD_MS: '400' });
    await new Promise(r => setTimeout(r, 200));
    const resetAt = new Date().toISOString();
    setCount('gap', { resetAt, implementationDepth: 26 });
    fs.writeFileSync(cpFile('gap'), JSON.stringify({ lastCheckpointPrompt: new Date().toISOString(), epoch: resetAt, checkpointsDismissed: 0 }));
    expect(reminderOf(await p)).toBeNull(); // the old writer's final re-read sees the new epoch
    expect(readCp('gap').epoch).toBeNull(); // ...but its rename landed
    expect(editOnce('gap')).not.toBeNull(); // one extra reminder in the new epoch
    expect(editOnce('gap')).toBeNull(); // and only one
  });

  it('rollback: the PR 4136 blocking body reads an old-epoch checkpoint newer than resetAt as a cooldown (a later nudge, never an extra block)', () => {
    const oldStop = path.join(proj, 'old-checkpoint.js');
    // The fixture bakes port 4042; point its active-job lookup at a closed port so no local server answers.
    const oldSrc = fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'scope-coherence-checkpoint-pr4136-b46f7ba3.js'), 'utf-8');
    fs.writeFileSync(oldStop, oldSrc.replace('http://localhost:4042/', 'http://localhost:9/'), { mode: 0o755 });
    deepSession('rb', 25);
    const resetAt = new Date(Date.now() - 120_000).toISOString();
    setCount('rb', { resetAt });
    fs.writeFileSync(cpFile('rb'), JSON.stringify({ lastCheckpointPrompt: new Date(Date.now() - 60_000).toISOString(), epoch: 'an-older-epoch', checkpointsDismissed: 0 }));
    const runOld = () => {
      const r = spawnSync('node', [oldStop], { input: JSON.stringify({ hook_event_name: 'Stop', session_id: 'rb' }), encoding: 'utf-8', timeout: 10000, env: hookEnv() });
      try { return JSON.parse((r.stdout || '').trim()).decision as string | undefined; } catch { return undefined; }
    };
    expect(runOld()).toBeUndefined(); // the stale cooldown delays the nudge
    // A reminder the new collector just recorded is also a cooldown to the old body: no extra block.
    fs.writeFileSync(cpFile('rb'), JSON.stringify({ lastCheckpointPrompt: new Date().toISOString(), epoch: resetAt, checkpointsDismissed: 0 }));
    expect(runOld()).toBeUndefined();
    // The delay is bounded: once the same old-epoch file is a cooldown old, the old body behaves as before.
    fs.writeFileSync(cpFile('rb'), JSON.stringify({ lastCheckpointPrompt: new Date(Date.now() - 31 * 60_000).toISOString(), epoch: 'an-older-epoch', checkpointsDismissed: 0 }));
    expect(runOld()).toBe('block');
  });
});

describe('generated collector — active-job lookup bounds (1.5 s, 16 KB)', () => {
  async function withJobServer(handler: http.RequestListener, fn: (file: string) => Promise<void>): Promise<void> {
    const srv = http.createServer(handler);
    await new Promise<void>(r => srv.listen(0, () => r()));
    const port = (srv.address() as { port: number }).port;
    const m = new PostUpdateMigrator({ projectDir: proj, stateDir: path.join(proj, '.instar'), port, hasTelegram: false, projectName: 'scope-hooks' }) as unknown as { getHookContent(n: string): string };
    const file = path.join(proj, `collector-${port}.js`);
    fs.writeFileSync(file, m.getHookContent('scope-coherence-collector'), { mode: 0o755 });
    try { await fn(file); } finally { srv.closeAllConnections(); srv.close(); }
  }

  it('a normal response names the active job', async () => {
    deepSession('job', 25);
    await withJobServer((_q, res) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ active: true, job: { name: 'Nightly Review', description: 'Review the day' } })); }, async (file) => {
      const text = reminderOf(await collectOut(EDIT('job'), {}, file))!;
      expect(text).toContain('**Nightly Review**');
      expect(text).toContain('Review the day');
      expect(text).not.toContain('not available');
    });
  });

  it('a response that never arrives is cut at 1.5 s and the reminder says so', async () => {
    deepSession('slow', 25);
    await withJobServer(() => { /* never answers */ }, async (file) => {
      const t0 = Date.now();
      const text = reminderOf(await collectOut(EDIT('slow'), {}, file))!;
      expect(Date.now() - t0).toBeLessThan(4000);
      expect(text).toContain('(active job: not available)');
    });
  });

  it('a streaming response that never ends is cut at 1.5 s', async () => {
    deepSession('stream', 25);
    await withJobServer((_q, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.write('{"active":true,');
      const t = setInterval(() => { try { res.write(' '); } catch { clearInterval(t); } }, 100);
      res.on('close', () => clearInterval(t));
    }, async (file) => {
      const t0 = Date.now();
      const text = reminderOf(await collectOut(EDIT('stream'), {}, file))!;
      expect(Date.now() - t0).toBeLessThan(4000);
      expect(text).toContain('(active job: not available)');
    });
  });

  it('an oversized response (over 16 KB) is cut and the reminder says so', async () => {
    deepSession('big', 25);
    await withJobServer((_q, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ active: true, job: { name: 'Big', description: 'y'.repeat(20_000) } }));
    }, async (file) => {
      const text = reminderOf(await collectOut(EDIT('big'), {}, file))!;
      expect(text).toContain('(active job: not available)');
      expect(text).not.toContain('**Big**');
    });
  });
});

describe('parity with scopeCoherenceRules.ts', () => {
  it('checkpoint validity: the generated collector and ScopeCoherenceStore.effectiveCheckpoint agree case by case', () => {
    const src = fs.readFileSync(collector, 'utf-8');
    const m = /(function checkpointValidity\(cp, resetAt\) \{[\s\S]*?\n  \})\n/.exec(src);
    expect(m, 'checkpointValidity in the generated collector').toBeTruthy();
    const hookRule = new Function(`${m![1]}; return checkpointValidity;`)() as (cp: unknown, r: string | null) => { lastPrompt: string | null; dismissed: number };
    const R = '2026-11-29T12:00:00.000Z';
    const before = '2026-11-29T11:59:59.999Z';
    const after = '2026-11-29T12:00:00.001Z';
    const cases: Array<[string, unknown, string | null]> = [
      ['no file', null, R],
      ['no epoch, no reset', { lastCheckpointPrompt: before, checkpointsDismissed: 2 }, null],
      ['no epoch, strictly earlier than resetAt', { lastCheckpointPrompt: before, checkpointsDismissed: 2 }, R],
      ['no epoch, equal to resetAt', { lastCheckpointPrompt: R, checkpointsDismissed: 2 }, R],
      ['no epoch, later than resetAt', { lastCheckpointPrompt: after, checkpointsDismissed: 2 }, R],
      ['epoch matches resetAt', { lastCheckpointPrompt: before, epoch: R, checkpointsDismissed: 1 }, R],
      ['epoch differs from resetAt', { lastCheckpointPrompt: after, epoch: 'older', checkpointsDismissed: 1 }, R],
      ['null epoch, no reset', { lastCheckpointPrompt: after, epoch: null, checkpointsDismissed: 0 }, null],
      ['null epoch, after a reset', { lastCheckpointPrompt: after, epoch: null, checkpointsDismissed: 3 }, R],
      ['epoch set, no reset', { lastCheckpointPrompt: after, epoch: R, checkpointsDismissed: 0 }, null],
      ['non-numeric dismissals', { lastCheckpointPrompt: after, checkpointsDismissed: 'x' }, null],
    ];
    for (const [label, cp, resetAt] of cases) {
      const h = hookRule(cp, resetAt);
      const t = effectiveCheckpoint(cp as never, resetAt);
      expect({ lastPrompt: h.lastPrompt, dismissed: h.dismissed }, label).toEqual({ lastPrompt: t.lastCheckpointPrompt, dismissed: t.checkpointsDismissed });
    }
  });

  it('the rule-list JSON embedded in each generated hook equals the module, list by list', () => {
    // The checkpoint is a no-op body now (it embeds no rules); only the collector carries them.
    expect(fs.readFileSync(checkpoint, 'utf-8')).not.toContain('const SCOPE_RULES');
    for (const file of [collector]) {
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
