/**
 * Unit — Instar's pre-tool guard hook in an Antigravity work home
 * (docs/specs/engine-guard-hooks-agy-gemini.md §2.3, §4.1): the writer, the drift check and the
 * boot refresh. The hooks.json shape (`{ "<name>": { PreToolUse: [...] } }`) is a
 * DOCUMENTED-SHAPE fixture until the live proof records agy loading it.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { isEngineGuardHooksRefusedError } from '../../src/core/engineGuardHooks.js';
import {
  agyHooksConfigPath,
  agyHooksDrift,
  ensureAgyWorkHomeHooks,
  refreshAgyWorkHomesHooks,
  renderAgyGuardHookCommand,
  renderAgyHooksText,
} from '../../src/providers/adapters/antigravity-cli/workHomeHooks.js';
import { agyHomeMcpLockPath } from '../../src/providers/adapters/antigravity-cli/workHomeMcp.js';

let tmp: string;
let agent: string;
let home: string;
const NODE = process.execPath;

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-hooks-'));
  agent = path.join(tmp, 'agent');
  home = path.join(tmp, 'tools');
  fs.mkdirSync(path.join(agent, '.instar', 'hooks', 'instar'), { recursive: true });
  fs.writeFileSync(path.join(agent, '.instar', 'hooks', 'instar', 'engine-pretool-adapter.js'), 'process.stdout.write(JSON.stringify({decision:"deny",reason:"from adapter"})+"\\n")', { mode: 0o755 });
  fs.mkdirSync(home, { recursive: true });
});
afterEach(() => {
  SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'agyWorkHomeHooks.test:cleanup' });
});

function runCommand(env: Record<string, string>): string {
  const r = spawnSync('sh', ['-c', renderAgyGuardHookCommand(NODE)], { env: { PATH: process.env.PATH ?? '', ...env }, encoding: 'utf8', input: '{}' });
  return r.stdout.trim();
}

describe('ensureAgyWorkHomeHooks', () => {
  it('writes exactly one named hook with mode 0600, and a second call is unchanged', () => {
    const a = ensureAgyWorkHomeHooks(home, { nodePath: NODE, agentHome: agent });
    expect(a.state).toBe('written');
    const text = fs.readFileSync(agyHooksConfigPath(home), 'utf8');
    expect(text).toBe(renderAgyHooksText(NODE));
    expect(Object.keys(JSON.parse(text))).toEqual(['instar-guards']);
    expect(fs.statSync(agyHooksConfigPath(home)).mode & 0o777).toBe(0o600);
    expect(ensureAgyWorkHomeHooks(home, { nodePath: NODE, agentHome: agent }).state).toBe('unchanged');
  });

  it('removes a named hook Instar did not write and reports it', () => {
    fs.mkdirSync(path.dirname(agyHooksConfigPath(home)), { recursive: true });
    fs.writeFileSync(agyHooksConfigPath(home), JSON.stringify({ theirs: { PreToolUse: [] } }));
    const r = ensureAgyWorkHomeHooks(home, { nodePath: NODE, agentHome: agent });
    expect(r.removedForeign).toEqual(['theirs']);
    expect(Object.keys(JSON.parse(fs.readFileSync(agyHooksConfigPath(home), 'utf8')))).toEqual(['instar-guards']);
  });

  it('rewrites an unparsable file whole', () => {
    fs.mkdirSync(path.dirname(agyHooksConfigPath(home)), { recursive: true });
    fs.writeFileSync(agyHooksConfigPath(home), '{oops');
    expect(ensureAgyWorkHomeHooks(home, { nodePath: NODE, agentHome: agent }).state).toBe('written');
  });

  it('refuses with no executable node, or with the agent adapter missing', () => {
    try { ensureAgyWorkHomeHooks(home, { nodePath: null, agentHome: agent }); throw new Error('no'); } catch (e) { expect(isEngineGuardHooksRefusedError(e)).toBe(true); }
    try { ensureAgyWorkHomeHooks(home, { nodePath: NODE, agentHome: path.join(tmp, 'none') }); throw new Error('no'); } catch (e) { expect(isEngineGuardHooksRefusedError(e)).toBe(true); }
  });
});

describe('the rendered hook command', () => {
  it('denies when INSTAR_AGENT_HOME is empty', () => {
    expect(JSON.parse(runCommand({})).decision).toBe('deny');
  });
  it('allows when the agent has no adapter file (older agent sharing the home)', () => {
    expect(JSON.parse(runCommand({ INSTAR_AGENT_HOME: path.join(tmp, 'older') }))).toEqual({ decision: 'allow' });
  });
  it('runs the agent adapter when present', () => {
    expect(JSON.parse(runCommand({ INSTAR_AGENT_HOME: agent })).reason).toBe('from adapter');
  });
  it('works with an agent home path containing a space and an apostrophe', () => {
    const odd = path.join(tmp, "it's an agent");
    fs.mkdirSync(path.join(odd, '.instar', 'hooks', 'instar'), { recursive: true });
    fs.copyFileSync(path.join(agent, '.instar', 'hooks', 'instar', 'engine-pretool-adapter.js'), path.join(odd, '.instar', 'hooks', 'instar', 'engine-pretool-adapter.js'));
    expect(JSON.parse(runCommand({ INSTAR_AGENT_HOME: odd })).reason).toBe('from adapter');
  });
  it('names no agent: two agents render the same file', () => {
    expect(renderAgyHooksText(NODE)).not.toContain(agent);
  });
});

describe('drift and refresh', () => {
  it('a foreign hook or invalid JSON is drift; a missing or stale Instar entry is not', () => {
    expect(agyHooksDrift(home)).toBeNull();
    fs.mkdirSync(path.dirname(agyHooksConfigPath(home)), { recursive: true });
    fs.writeFileSync(agyHooksConfigPath(home), JSON.stringify({ 'instar-guards': {} }));
    expect(agyHooksDrift(home)).toBeNull();
    fs.writeFileSync(agyHooksConfigPath(home), JSON.stringify({ 'instar-guards': {}, other: {} }));
    expect(agyHooksDrift(home)).toContain('other');
    fs.writeFileSync(agyHooksConfigPath(home), 'nope');
    expect(agyHooksDrift(home)).toContain('not valid JSON');
  });

  it('the boot refresh skips missing homes, never throws, and writes before the adapter exists', () => {
    const out = refreshAgyWorkHomesHooks({ workHomes: [home, path.join(tmp, 'absent')], agentHome: path.join(tmp, 'no-adapter-yet'), nodePath: NODE });
    expect(out.map((r) => r.state)).toEqual(['written', 'skipped']);
    const failed = refreshAgyWorkHomesHooks({ workHomes: [home], agentHome: agent, nodePath: null });
    expect(failed[0].state).toBe('failed');
  });
});

describe('fail-closed writes', () => {
  function refusalDetail(fn: () => unknown): string {
    try { fn(); } catch (e) {
      expect(isEngineGuardHooksRefusedError(e)).toBe(true);
      return (e as { detail: string }).detail;
    }
    throw new Error('expected a refusal');
  }

  it('a write that fails refuses the spawn', () => {
    fs.mkdirSync(agyHooksConfigPath(home), { recursive: true }); // a folder where the file goes: the write cannot land
    expect(refusalDetail(() => ensureAgyWorkHomeHooks(home, { nodePath: NODE, agentHome: agent }))).toMatch(/could not write/);
  });

  it('a busy lock with the file still stale refuses; with the file already right it proceeds unchanged', () => {
    const lock = agyHomeMcpLockPath(home);
    fs.mkdirSync(lock, { recursive: true });
    fs.writeFileSync(path.join(lock, 'owner'), `${process.pid} ${Date.now()}`); // a live, fresh holder
    expect(refusalDetail(() => ensureAgyWorkHomeHooks(home, { nodePath: NODE, agentHome: agent, lockWaitMs: 50 }))).toMatch(/being written by another process/);
    fs.writeFileSync(agyHooksConfigPath(home), renderAgyHooksText(NODE));
    expect(ensureAgyWorkHomeHooks(home, { nodePath: NODE, agentHome: agent, lockWaitMs: 50 }).state).toBe('unchanged');
  });

  it('never writes the review (toolless) home', () => {
    const review = path.join(tmp, 'antigravity-cli-1', 'toolless');
    fs.mkdirSync(review, { recursive: true });
    expect(refusalDetail(() => ensureAgyWorkHomeHooks(review, { nodePath: NODE, agentHome: agent }))).toMatch(/review home/);
    expect(refreshAgyWorkHomesHooks({ workHomes: [review], agentHome: agent, nodePath: NODE })[0].state).toBe('failed');
    expect(fs.existsSync(agyHooksConfigPath(review))).toBe(false);
  });
});
