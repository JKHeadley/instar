/**
 * The session-start and compaction-recovery hooks call three routes that need the
 * agent token: /topic/context/:id, /scope-coherence/reset and /capabilities. They
 * sent no Authorization header, the server answered 401, and the hook swallowed
 * it: a new or resumed session started without its conversation's recent messages
 * and did not know it (repeated or dropped work; a reply sent blind).
 *
 * Checked against the rendered hook text (the same text init and every update write):
 *   - every curl to one of the three routes carries the Authorization header,
 *     through ir_curl (header lines on curl's stdin, never its arguments)
 *   - the token is only ever a curl header: no echo or printf line names it
 *   - a failed topic-context read prints one plain line instead of nothing,
 *     and a good read does not print it
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const ROUTES = /\/(topic\/context\/|scope-coherence\/reset|capabilities")/;
const TOKEN_VARS = ['HOOK_TOKEN', 'CAPS_TOKEN', 'AWARENESS_TOKEN', 'INSTAR_AUTH_TOKEN'];

function render(name: string): string {
  const migrator = new PostUpdateMigrator({ stateDir: path.join(os.tmpdir(), 'unused', '.instar'), port: 1, sessions: { claudePath: 'claude' } } as never);
  return (migrator as unknown as { getHookContent(n: string): string }).getHookContent(name);
}

/**
 * Each curl command to one of the three routes, joined across its backslash-continued
 * lines: a bare `curl -s ...` or an `ir_curl BODY HEADER... -- -s ...` call.
 */
function curlCommands(hook: string): string[] {
  const joined = hook.replace(/\\\n\s*/g, ' ');
  return joined.split('\n').filter((line) => (/\bcurl -s/.test(line) || /\bir_curl "/.test(line)) && ROUTES.test(line) && !/^\s*echo /.test(line));
}

describe.each(['session-start', 'compaction-recovery'])('%s hook: token-gated calls send the token', (name) => {
  const hook = render(name);
  const calls = curlCommands(hook);

  it('finds the calls it is meant to check', () => {
    expect(calls.some((c) => c.includes('/topic/context/'))).toBe(true);
    expect(calls.some((c) => c.includes('/capabilities"'))).toBe(true);
    if (name === 'session-start') expect(calls.some((c) => c.includes('/scope-coherence/reset'))).toBe(true);
  });

  it('sends the Authorization header on every one of them', () => {
    // compaction-recovery keeps one header-less topic-context call for the no-token branch
    // (the else of `if [ -n "$AWARENESS_TOKEN" ]`); session-start has no such branch.
    const bare = calls.filter((c) => !/"Authorization: Bearer \$\{?[A-Z_]+\}?"/.test(c));
    if (name === 'session-start') expect(bare).toEqual([]);
    else expect(bare.filter((c) => !c.includes('/topic/context/'))).toEqual([]);
    if (name === 'compaction-recovery') expect(bare.length).toBeLessThanOrEqual(1);
  });

  it('never puts the Authorization header on a bare curl command line', () => {
    const onArgv = calls.filter((c) => /(^|[^_\w])curl -s[^\n]*Authorization/.test(c));
    expect(onArgv).toEqual([]);
  });

  it('never prints the token', () => {
    const printing = hook.split('\n').filter((line) => /^\s*(echo|printf)\b/.test(line) && TOKEN_VARS.some((v) => line.includes('$' + v) || line.includes('${' + v)));
    expect(printing).toEqual([]);
  });
});

describe('session-start hook: a failed topic-context read says so', () => {
  let projectDir: string;
  let hookPath: string;

  beforeEach(() => {
    projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-auth-'));
    fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
    // Port 1: nothing listens, so every server call fails fast, as a 401 or a down server would.
    fs.writeFileSync(path.join(projectDir, '.instar', 'config.json'), JSON.stringify({ port: 1 }));
    hookPath = path.join(projectDir, 'session-start.sh');
    fs.writeFileSync(hookPath, render('session-start'), { mode: 0o755 });
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(projectDir, { recursive: true, force: true, operation: 'tests/unit/session-hook-calls-send-auth.test.ts:cleanup' });
  });

  function run(env: Record<string, string>): string {
    const out = spawnSync('bash', [hookPath], {
      input: '{"source":"startup"}',
      encoding: 'utf8',
      timeout: 30_000,
      env: { PATH: process.env.PATH ?? '', HOME: projectDir, CLAUDE_PROJECT_DIR: projectDir, INSTAR_AUTH_TOKEN: 'SENTINEL-TOKEN-VALUE', ...env },
    });
    return `${out.stdout}\n${out.stderr}`;
  }

  it('prints one plain line when the conversation context could not be read', () => {
    const out = run({ INSTAR_TELEGRAM_TOPIC: '4242' });
    expect(out.match(/CONVERSATION CONTEXT NOT LOADED for topic 4242/g)?.length).toBe(1);
    expect(out).not.toContain('SENTINEL-TOKEN-VALUE');
  });

  it('prints nothing about it when the session has no topic', () => {
    const out = run({});
    expect(out).not.toContain('CONVERSATION CONTEXT NOT LOADED');
    expect(out).not.toContain('SENTINEL-TOKEN-VALUE');
  });
});
