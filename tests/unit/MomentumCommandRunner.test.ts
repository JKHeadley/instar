import { describe, it, expect } from 'vitest';
import { MomentumCommandRunner, parseCommandSpec, shellQuoteArgv, type CommandRunnerDeps, type CommandNode } from '../../src/core/MomentumCommandRunner.js';

const KEY = 'telegram:150870';
const NOW = Date.parse('2026-11-29T02:00:00Z');
const REPORT = '{"numTotalTests":4,"numFailedTests":0}';
const node = (over: Partial<CommandNode> = {}): CommandNode => ({
  conversationKey: KEY, nodeId: 'n1', acceptanceHash: 'h1', origin: 'm-self',
  check: { type: 'command', spec: JSON.stringify(['npx', 'vitest', 'run', 'tests/unit/a.test.ts']), artifact: 'src/a.ts' }, ...over,
});

function deps(over: Partial<CommandRunnerDeps> = {}) {
  const results: Array<Record<string, unknown>> = [];
  const lanes: string[] = [];
  const bins: string[] = [];
  const d: CommandRunnerDeps = {
    selfMachineId: 'm-self',
    ownsConversation: () => true,
    boundSession: () => ({ cwd: '/work/p', framework: 'claude-code', envAllowlist: ['NODE_ENV'] }),
    workspaceAllowed: () => true,
    resolveInTree: (cwd, rel) => `${cwd}/${rel}`,
    toolBin: (cwd, tool) => `${cwd}/node_modules/.bin/${tool}`,
    withTestSlot: async (lane, _n, run) => { lanes.push(lane); return run(); },
    execute: async (bin) => { bins.push(bin); return { exitCode: 0, timedOut: false, output: '', report: REPORT }; },
    hashFile: () => 'artifact-hash',
    scrub: (s) => s.replace(/sk-[A-Za-z0-9]+/g, '[credential removed]'),
    writeResult: (_k, b) => { results.push(b); return { outcome: 'emitted' }; },
    processEnv: { PATH: '/bin', NODE_ENV: 'test', SECRET_TOKEN: 'x' },
    now: () => NOW,
    ...over,
  };
  return { d, results, lanes, bins };
}

describe('MomentumCommandRunner', () => {
  it('runs the tree’s own binary in a test slot, writes a started marker, and records a pass only with tests run', async () => {
    const { d, results, lanes, bins } = deps();
    expect(await new MomentumCommandRunner(d).run(node())).toEqual({ ran: true, passed: true, exitCode: 0, artifactHash: 'artifact-hash' });
    expect(lanes).toEqual(['targeted']);
    expect(bins).toEqual(['/work/p/node_modules/.bin/vitest']);
    expect(results.map((r) => r.outcome)).toEqual(['started', 'passed']);
    expect(results[1]).toMatchObject({ passed: true, artifactHash: 'artifact-hash', testsRun: 4 });
  });

  it('exit 0 with no tests run is couldn’t-check, never a pass', async () => {
    expect(await new MomentumCommandRunner(deps({ execute: async () => ({ exitCode: 0, timedOut: false, output: '', report: '{"numTotalTests":0}' }) }).d).run(node())).toMatchObject({ couldNotCheck: 'no-tests-ran' });
    expect(await new MomentumCommandRunner(deps({ execute: async () => ({ exitCode: 0, timedOut: false, output: 'no report' }) }).d).run(node())).toMatchObject({ couldNotCheck: 'no-tests-ran' });
  });

  it('never runs a node another machine wrote', async () => {
    const { d, results } = deps();
    expect(await new MomentumCommandRunner(d).run(node({ origin: 'm-other' }))).toEqual({ ran: false, skipped: 'not-origin-machine' });
    expect(results).toEqual([]);
  });

  it('refuses at fire time when this machine no longer owns the conversation, before or after the run', async () => {
    expect(await new MomentumCommandRunner(deps({ ownsConversation: () => false }).d).run(node())).toMatchObject({ couldNotCheck: 'not-owner' });
    let calls = 0;
    expect(await new MomentumCommandRunner(deps({ ownsConversation: () => (calls++ === 0) }).d).run(node())).toMatchObject({ couldNotCheck: 'not-owner-after-run' });
  });

  it('never guesses a framework or working directory, and refuses the agent home as a workspace', async () => {
    expect(await new MomentumCommandRunner(deps({ boundSession: () => ({ cwd: '/work/p', framework: null, envAllowlist: [] }) }).d).run(node())).toMatchObject({ couldNotCheck: 'session-framework-or-cwd-unknown' });
    expect(await new MomentumCommandRunner(deps({ boundSession: () => ({ cwd: null, framework: 'codex-cli', envAllowlist: [] }) }).d).run(node())).toMatchObject({ couldNotCheck: 'session-framework-or-cwd-unknown' });
    expect(await new MomentumCommandRunner(deps({ workspaceAllowed: () => false }).d).run(node())).toMatchObject({ couldNotCheck: 'workspace-is-agent-home' });
  });

  it('re-checks every path and the artifact against their real paths, and needs the tool installed in the tree', async () => {
    expect(await new MomentumCommandRunner(deps({ resolveInTree: (c, r) => (r.endsWith('.test.ts') ? null : `${c}/${r}`) }).d).run(node())).toMatchObject({ couldNotCheck: 'path-missing-or-outside-tree' });
    expect(await new MomentumCommandRunner(deps({ resolveInTree: (c, r) => (r === 'src/a.ts' ? null : `${c}/${r}`) }).d).run(node())).toMatchObject({ couldNotCheck: 'artifact-missing-or-outside-tree' });
    expect(await new MomentumCommandRunner(deps({ toolBin: () => null }).d).run(node())).toMatchObject({ couldNotCheck: 'tool-not-installed:vitest' });
  });

  it('is couldn’t-check without a session, a valid argv, a policy pass or an artifact', async () => {
    expect(await new MomentumCommandRunner(deps({ boundSession: () => null }).d).run(node())).toMatchObject({ couldNotCheck: 'no-bound-session' });
    expect(await new MomentumCommandRunner(deps().d).run(node({ check: { type: 'command', spec: 'npm test', artifact: 'x' } }))).toMatchObject({ couldNotCheck: 'command-not-an-argv-array' });
    expect(await new MomentumCommandRunner(deps().d).run(node({ check: { type: 'command', spec: JSON.stringify(['git', 'diff']), artifact: 'x' } }))).toMatchObject({ couldNotCheck: 'command-not-on-allowlist:git' });
    expect(await new MomentumCommandRunner(deps().d).run(node({ check: { type: 'command', spec: JSON.stringify(['npx', 'tsc', '--noEmit']) } }))).toMatchObject({ couldNotCheck: 'no-artifact-named' });
  });

  it('every framework is sandboxed: no sandbox is couldn’t-check that doesn’t count toward the streak', async () => {
    const { d } = deps({ boundSession: () => ({ cwd: '/work/p', framework: 'claude-code', envAllowlist: [] }), execute: async () => null });
    expect(await new MomentumCommandRunner(d).run(node())).toMatchObject({ couldNotCheck: 'sandbox-unavailable-or-no-slot', countsTowardStreak: false });
  });

  it('a failure is recorded with scrubbed output; a timeout is couldn’t-check', async () => {
    const fail = deps({ execute: async () => ({ exitCode: 1, timedOut: false, output: 'sk-abc123', report: '{"numTotalTests":2,"numFailedTests":1}' }) });
    expect(await new MomentumCommandRunner(fail.d).run(node())).toMatchObject({ ran: true, passed: false, exitCode: 1 });
    const rec = fail.results.find((r) => r.outcome === 'failed')!;
    expect(String(rec.outputTail)).not.toContain('sk-abc123');
    expect(await new MomentumCommandRunner(deps({ execute: async () => ({ exitCode: null, timedOut: true, output: '' }) }).d).run(node())).toMatchObject({ couldNotCheck: 'timeout' });
  });

  it('passes only the allowlisted environment', async () => {
    let env: Record<string, string> = {};
    await new MomentumCommandRunner(deps({ execute: async (_b, _p, e) => { env = e; return { exitCode: 0, timedOut: false, output: '', report: REPORT }; } }).d).run(node());
    expect(env).toEqual({ PATH: '/bin', NODE_ENV: 'test', CI: '1' });
  });

  it('one run in flight per node revision, and at most every 30 minutes (a started marker counts)', async () => {
    let runs = 0;
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    const r = new MomentumCommandRunner(deps({ execute: async () => { runs++; await gate; return { exitCode: 0, timedOut: false, output: '', report: REPORT }; } }).d);
    const a = r.run(node()); const b = r.run(node());
    release();
    expect(await a).toEqual(await b);
    expect(runs).toBe(1);
    expect(await r.run(node())).toEqual({ ran: false, skipped: 'not-due' });
    expect(await new MomentumCommandRunner(deps().d).run(node(), { lastResultAt: NOW - 10 * 60_000 })).toEqual({ ran: false, skipped: 'not-due' });
  });
});

describe('helpers', () => {
  it('parses only JSON argv arrays', () => {
    expect(parseCommandSpec('["a","b"]')).toEqual({ argv: ['a', 'b'] });
    expect(parseCommandSpec('a b')).toBeNull();
    expect(parseCommandSpec('[1]')).toBeNull();
  });
  it('quotes argv for a POSIX shell', () => {
    expect(shellQuoteArgv(['npx', 'vitest', "it's here", 'a b'])).toBe("npx vitest 'it'\\''s here' 'a b'");
  });
});

describe('review fixes (second read)', () => {
  it('a test count printed to the console never counts: only the report file does', async () => {
    const r = await new MomentumCommandRunner(deps({ execute: async () => ({ exitCode: 0, timedOut: false, output: '"numTotalTests": 3', report: null }) }).d).run(node());
    expect(r).toMatchObject({ couldNotCheck: 'no-tests-ran' });
  });
  it('an artifact that changed during the run is couldn’t-check', async () => {
    let n = 0;
    const r = await new MomentumCommandRunner(deps({ hashFile: () => (n++ === 0 ? 'before' : 'after') }).d).run(node());
    expect(r).toMatchObject({ couldNotCheck: 'artifact-changed-during-run' });
  });
});

