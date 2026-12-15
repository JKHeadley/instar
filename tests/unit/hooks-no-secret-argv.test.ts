/**
 * The session-start and compaction-recovery hooks keep the agent's bearer
 * token out of every curl argument list and out of a `bash -x` trace.
 *
 * Before this change they ran `curl -H "Authorization: Bearer <token>" ...`, so
 * any local user could read the token from a process listing. They now call
 * ir_curl, which hands the header lines to curl on stdin (`--header @-`).
 *
 * Each hook (the shipped template and the copy PostUpdateMigrator writes) runs
 * offline against a recording stand-in for curl (NOT the shared test prelude,
 * which rewrites argv). The token is a dummy canary. The environment is built
 * from scratch: an isolated HOME, a fixed PATH and only the INSTAR_* variables
 * the hooks read; nothing from the real process environment is passed through.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';

// Dummy canary: distinctive, never a real value.
const CANARY = 'canary-token-XYZ';
const PYTHON_DIR = path.dirname(execFileSync('/bin/sh', ['-c', 'command -v python3']).toString().trim());

const tmpDirs: string[] = [];
afterEach(() => {
  for (const dir of tmpDirs.splice(0)) {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'hooks-no-secret-argv:test-cleanup' });
  }
});

interface CurlCall {
  argv: string;
  // Presence flag only: the stub never writes curl's environment to disk.
  envHasCanary: boolean;
  headers: string;
  url: string;
}

interface RunResult {
  stdout: string;
  stderr: string;
  calls: CurlCall[];
}

function generated(name: 'session-start' | 'compaction-recovery', projectDir: string): string {
  const migrator = new PostUpdateMigrator({
    projectDir,
    stateDir: path.join(projectDir, '.instar'),
    port: 49999,
    hasTelegram: true,
    projectName: 'test-agent',
  });
  return (migrator as unknown as { getHookContent(n: string): string }).getHookContent(name);
}

function run(script: string | ((dir: string) => string), opts: { trace?: boolean; input?: string } = {}): Promise<RunResult> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hooks-no-argv-'));
  tmpDirs.push(dir);
  const bin = path.join(dir, 'bin');
  const log = path.join(dir, 'log');
  const home = path.join(dir, 'home');
  fs.mkdirSync(bin);
  fs.mkdirSync(log);
  fs.mkdirSync(home);
  fs.mkdirSync(path.join(dir, '.instar'));
  fs.writeFileSync(path.join(dir, '.instar', 'config.json'), JSON.stringify({ port: 49999, projectName: 'test-agent' }));

  // Recording curl: argv one per line, a true/false flag for whether its
  // environment holds the canary, stdin (the header lines), then a canned
  // answer: "200" for the health probe, "{}" for everything else.
  fs.writeFileSync(path.join(bin, 'curl'), `#!/bin/bash
i=0; while ! mkdir '${log}'/call-$i 2>/dev/null; do i=$((i+1)); done; d='${log}'/call-$i
printf '%s\\n' "$@" > "$d/argv"
case "$(env)" in *'${CANARY}'*) echo 1 ;; *) echo 0 ;; esac > "$d/env"
cat > "$d/stdin"
url=''
for a in "$@"; do case "$a" in http*) url="$a" ;; esac; done
printf '%s' "$url" > "$d/url"
case "$url" in
  */health) printf '200' ;;
  *) printf '{}' ;;
esac
exit 0
`, { mode: 0o755 });

  const hookPath = path.join(dir, 'hook.sh');
  fs.writeFileSync(hookPath, typeof script === 'string' ? fs.readFileSync(script, 'utf8') : script(dir), { mode: 0o755 });

  const env: Record<string, string> = {
    PATH: `${bin}:${PYTHON_DIR}:/usr/bin:/bin:/usr/sbin:/sbin`,
    HOME: home,
    TMPDIR: dir,
    LANG: 'C',
    CLAUDE_PROJECT_DIR: dir,
    INSTAR_AUTH_TOKEN: CANARY,
    INSTAR_AGENT_ID: 'test-agent',
    INSTAR_PORT: '49999',
    INSTAR_TELEGRAM_TOPIC: '4242',
  };
  const args = opts.trace ? ['-x', hookPath] : [hookPath];
  return new Promise((resolve, reject) => {
    // /bin/bash on purpose: installed hooks run under it, and on macOS it is bash 3.2.
    const child = spawn('/bin/bash', args, { cwd: dir, env });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (c) => { stdout += c.toString(); });
    child.stderr.on('data', (c) => { stderr += c.toString(); });
    child.stdin.on('error', () => {});
    child.on('error', reject);
    child.on('close', () => {
      const calls: CurlCall[] = fs.readdirSync(log)
        .filter((n) => n.startsWith('call-'))
        .map((n) => {
          const d = path.join(log, n);
          const read = (f: string) => (fs.existsSync(path.join(d, f)) ? fs.readFileSync(path.join(d, f), 'utf8') : '');
          return { argv: read('argv'), envHasCanary: read('env').trim() === '1', headers: read('stdin'), url: read('url') };
        });
      resolve({ stdout, stderr, calls });
    });
    child.stdin.end(opts.input ?? '{"source":"startup"}');
  });
}

function expectTokenOnlyInHeaderStdin(r: RunResult): void {
  expect(r.calls.length).toBeGreaterThan(0);
  for (const c of r.calls) {
    expect(c.argv).not.toContain(CANARY);
    expect(c.argv).not.toContain('Bearer');
    expect(c.envHasCanary).toBe(false);
  }
  const authed = r.calls.filter((c) => c.headers.split('\n').includes(`Authorization: Bearer ${CANARY}`));
  expect(authed.length).toBeGreaterThan(0);
  for (const c of authed) expect(c.argv.split('\n')[0]).toBe('-q'); // -q first: no .curlrc
  for (const out of [r.stdout, r.stderr]) expect(out).not.toContain(CANARY);
}

const TEMPLATES = {
  'session-start template': path.resolve('src/templates/hooks/session-start.sh'),
  'compaction-recovery template': path.resolve('src/templates/hooks/compaction-recovery.sh'),
};
const GENERATED = {
  'session-start (installed copy)': (dir: string) => generated('session-start', dir),
  'compaction-recovery (installed copy)': (dir: string) => generated('compaction-recovery', dir),
};
const ALL: Array<[string, string | ((dir: string) => string)]> = [...Object.entries(TEMPLATES), ...Object.entries(GENERATED)];

describe('session hooks — the bearer token never reaches curl argv', () => {
  it.each(ALL)('%s: the token rides only on curl stdin', async (_name, script) => {
    expectTokenOnlyInHeaderStdin(await run(script));
  });

  it.each(ALL)('%s: bash -x prints no token', async (_name, script) => {
    const r = await run(script, { trace: true });
    expectTokenOnlyInHeaderStdin(r);
    expect(r.stderr).not.toContain(CANARY);
  });

  it('the hook sources carry no curl -H Authorization line', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hooks-no-argv-src-'));
    tmpDirs.push(dir);
    const sources = [
      ...Object.values(TEMPLATES).map((f) => fs.readFileSync(f, 'utf8')),
      ...Object.values(GENERATED).map((g) => g(dir)),
      fs.readFileSync(path.resolve('src/templates/scripts/emit-session-clock.sh'), 'utf8'),
      fs.readFileSync(path.resolve('src/templates/scripts/load-assess.sh'), 'utf8'),
    ];
    for (const src of sources) {
      expect(src).not.toMatch(/-H "Authorization: Bearer/);
      expect(src).toContain('ir_curl() (');
    }
  });

  // A whole hook must define ir_curl before its first call, or the call fails with
  // "command not found" and the hook prints nothing (its injections vanish). The e2e
  // tests that run one block on its own add the same definition in front of it.
  it.each(['session-start', 'compaction-recovery', 'post-compact', 'mcp-health-autorefresh', 'telegram-topic-context'] as const)(
    'generated %s defines ir_curl before its first call',
    (name) => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hooks-no-argv-order-'));
      tmpDirs.push(dir);
      const migrator = new PostUpdateMigrator({ projectDir: dir, stateDir: path.join(dir, '.instar'), port: 4042, hasTelegram: true, projectName: 't' });
      const src = (migrator as unknown as { getHookContent(n: string): string }).getHookContent(name);
      const defined = src.indexOf('ir_curl() (');
      const firstCall = src.search(/\bir_curl\s+["'$]/);
      expect(defined).toBeGreaterThanOrEqual(0);
      expect(firstCall).toBeGreaterThan(defined);
    },
  );
});

describe('session clock query — the token is passed in the environment, not as an argument', () => {
  const CLOCK = path.resolve('src/templates/scripts/emit-session-clock.sh');

  it('with "-" for the token, the clock script reads SESSION_CLOCK_AUTH and sends it only on curl stdin', async () => {
    const r = await run((dir) => {
      fs.copyFileSync(CLOCK, path.join(dir, 'clock.sh'));
      return `#!/bin/bash\nSESSION_CLOCK_AUTH="$INSTAR_AUTH_TOKEN" bash "$CLAUDE_PROJECT_DIR/clock.sh" query 4242 49999 - test-agent\n`;
    });
    expectTokenOnlyInHeaderStdin(r);
    expect(r.calls.some((c) => c.url.includes('/session/clock?topic=4242'))).toBe(true);
  });

  it('the installed topic-context hook calls the clock with "-" and the token in SESSION_CLOCK_AUTH', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hooks-no-argv-clock-'));
    tmpDirs.push(dir);
    const hook = generated('telegram-topic-context' as never, dir);
    expect(hook).toContain('SESSION_CLOCK_AUTH="$AUTH_TOKEN" bash "$INSTAR_DIR/scripts/emit-session-clock.sh" query "$TOPIC_ID" "$PORT" - "$AGENT_ID"');
    expect(hook).not.toMatch(/emit-session-clock\.sh" query "\$TOPIC_ID" "\$PORT" "\$AUTH_TOKEN"/);
  });
});
