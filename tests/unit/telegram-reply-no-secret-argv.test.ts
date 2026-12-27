/**
 * telegram-reply.sh keeps credentials and message text out of every process
 * argument list.
 *
 * Before this change the script ran
 *   curl ... -H "Authorization: Bearer <token>" -H "X-Instar-Origin-Session: <credential>" -d "<message JSON>"
 * and `python3 -c ... "<message>"`, so a process listing, shell tracing or a
 * crash report could read the token, the session credential and the text.
 *
 * Every branch below runs the real script offline against a recording
 * stand-in for curl (NOT the shared test prelude, which rewrites argv) and a
 * pass-through wrapper for python3. The credentials and the text are dummy
 * canaries. Each test checks the real argv of every curl and python3 process,
 * curl's environment, what reached curl on stdin (headers) and on its separate
 * body descriptor, and the script's own output.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { writeStandInScript } from '../helpers/standInScript.js';

const SCRIPT = path.resolve('src/templates/scripts/telegram-reply.sh');
const REAL_PYTHON = execFileSync('/bin/sh', ['-c', 'command -v python3']).toString().trim();

// Dummy canaries: distinctive, never real values.
const AUTH = 'canaryAUTHtoken7f3e91';
const ORIGIN = 'ior1_canaryORIGINcredential44c2';
const TEXT_MARK = 'canaryTEXTmarker0b6d';
// Multiline on purpose: the header reader must not consume message lines.
const MESSAGE = `first line of the reply\nX-Injected: ${TEXT_MARK}\n\nlast line with "quotes" and $dollar`;
const OP = '5b1d7a52-2a33-4c8e-9a51-0d6b1f3c7e10';

const tmpDirs: string[] = [];
afterEach(() => {
  for (const dir of tmpDirs.splice(0)) {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'telegram-reply-no-secret-argv:test-cleanup' });
  }
});

interface CurlCall {
  argv: string[];
  // Presence flags only: the stub never writes curl's environment to disk.
  envHasAuth: boolean;
  envHasOrigin: boolean;
  headers: string[];
  body: string | null;
  url: string;
}

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
  calls: CurlCall[];
  pythonArgv: string;
}

interface RunOptions {
  replyCode: string;
  replyBody: string;
  outcomeBody?: string;
  origin?: string;
  trace?: boolean;
  configAuthToken?: string;
  envAuth?: string;
  script?: string;
}

/** True when the call sent its body on stdin (`--data-binary @-`). */
function c_bodyOnStdin(d: string): boolean {
  const argv = fs.existsSync(path.join(d, 'argv')) ? fs.readFileSync(path.join(d, 'argv'), 'utf8').split('\n') : [];
  const i = argv.indexOf('--data-binary');
  return i >= 0 && argv[i + 1] === '@-';
}

/**
 * A minimal, dummy environment: an isolated HOME, a fixed PATH and only the
 * variables the script reads. Nothing from the real process environment is
 * passed through, so no unrelated real credential can reach the stub's files.
 */
function minimalEnv(dir: string, bin: string, opts: RunOptions): Record<string, string> {
  const home = path.join(dir, 'home');
  fs.mkdirSync(home, { recursive: true });
  return {
    PATH: `${bin}:/usr/bin:/bin:/usr/sbin:/sbin`,
    HOME: home,
    TMPDIR: dir,
    LANG: 'C',
    INSTAR_AGENT_HOME: dir,
    INSTAR_PORT: '',
    INSTAR_AUTH_TOKEN: opts.envAuth ?? AUTH,
    INSTAR_ORIGIN_TOKEN: opts.origin ?? ORIGIN,
    INSTAR_SESSION_NAME: '',
    INSTAR_MESSAGE_KIND: '',
    INSTAR_SENDER_CLASS: '',
  };
}

function run(opts: RunOptions): Promise<RunResult> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reply-no-argv-'));
  tmpDirs.push(dir);
  const bin = path.join(dir, 'bin');
  const log = path.join(dir, 'log');
  fs.mkdirSync(bin);
  fs.mkdirSync(log);
  fs.mkdirSync(path.join(dir, '.instar'));
  const config: Record<string, unknown> = { port: 49999, projectName: 'test-agent' };
  if (opts.configAuthToken !== undefined) config.authToken = opts.configAuthToken;
  fs.writeFileSync(path.join(dir, '.instar', 'config.json'), JSON.stringify(config));
  fs.writeFileSync(path.join(dir, 'reply.json'), opts.replyBody);
  if (opts.outcomeBody !== undefined) fs.writeFileSync(path.join(dir, 'outcome.json'), opts.outcomeBody);

  // Recording curl: argv one per line, true/false flags for whether its
  // environment holds a canary (never the environment itself), stdin (the
  // header lines), the body from the @<descriptor> argument, then a canned
  // answer by URL.
  writeStandInScript(path.join(bin, 'curl'), `#!/bin/bash
i=0; while ! mkdir '${log}'/call-$i 2>/dev/null; do i=$((i+1)); done; d='${log}'/call-$i
printf '%s\\n' "$@" > "$d/argv"
_e=$(env)
case "$_e" in *'${AUTH}'*) echo 1 ;; *) echo 0 ;; esac > "$d/env-auth"
case "$_e" in *'${ORIGIN}'*) echo 1 ;; *) echo 0 ;; esac > "$d/env-origin"
unset _e
cat > "$d/stdin"
prev=''; url=''
for a in "$@"; do
  if [ "$prev" = "--data-binary" ]; then
    if [ "$a" = "@-" ]; then cp "$d/stdin" "$d/body"; else cat "\${a#@}" > "$d/body"; fi
  fi
  case "$a" in http*) url="$a" ;; esac
  prev="$a"
done
printf '%s' "$url" > "$d/url"
case "$url" in
  */messaging/preflight) printf '%s' '{"advisories":[]}' ;;
  */outcome) [ -f '${dir}/outcome.json' ] && cat '${dir}/outcome.json' && exit 0; exit 7 ;;
  */events/delivery-failed) printf '200' ;;
  */telegram/reply/*) cat '${dir}/reply.json'; printf '\\n%s' '${opts.replyCode}' ;;
esac
exit 0
`);
  // Pass-through python3 that records its argv.
  writeStandInScript(path.join(bin, 'python3'), `#!/bin/bash
printf '%s\\n' "$@" >> '${log}/python-argv'
exec '${REAL_PYTHON}' "$@"
`);

  const script = opts.script ?? SCRIPT;
  const args = opts.trace ? ['-x', script, '967'] : [script, '967'];
  return new Promise((resolve, reject) => {
    const child = spawn('bash', args, {
      cwd: dir,
      env: minimalEnv(dir, bin, opts),
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (c) => { stdout += c.toString(); });
    child.stderr.on('data', (c) => { stderr += c.toString(); });
    child.on('error', reject);
    child.on('close', (status) => {
      const calls: CurlCall[] = fs.readdirSync(log)
        .filter((n) => n.startsWith('call-'))
        .sort((a, b) => Number(a.slice(5)) - Number(b.slice(5)))
        .map((n) => {
          const d = path.join(log, n);
          const read = (f: string) => (fs.existsSync(path.join(d, f)) ? fs.readFileSync(path.join(d, f), 'utf8') : null);
          return {
            argv: (read('argv') ?? '').split('\n'),
            envHasAuth: (read('env-auth') ?? '').trim() === '1',
            envHasOrigin: (read('env-origin') ?? '').trim() === '1',
            // When the body itself came on stdin (@-), stdin holds no headers.
            headers: c_bodyOnStdin(d) ? [] : (read('stdin') ?? '').split('\n').filter(Boolean),
            body: read('body'),
            url: read('url') ?? '',
          };
        });
      const pyPath = path.join(log, 'python-argv');
      resolve({ status, stdout, stderr, calls, pythonArgv: fs.existsSync(pyPath) ? fs.readFileSync(pyPath, 'utf8') : '' });
    });
    child.stdin.end(MESSAGE);
  });
}

function expectNoCanaryInArgvOrEnv(r: RunResult): void {
  expect(r.calls.length).toBeGreaterThan(0);
  for (const c of r.calls) {
    const argv = c.argv.join('\n');
    expect(argv).not.toContain(AUTH);
    expect(argv).not.toContain(ORIGIN);
    expect(argv).not.toContain(TEXT_MARK);
    expect(argv).not.toContain('Bearer');
    expect(c.argv[0]).toBe('-q'); // -q first: no .curlrc
    expect(c.envHasAuth).toBe(false);
    expect(c.envHasOrigin).toBe(false);
  }
  expect(r.pythonArgv).not.toContain(AUTH);
  expect(r.pythonArgv).not.toContain(ORIGIN);
  expect(r.pythonArgv).not.toContain(TEXT_MARK);
}

function expectNoCredentialInOutput(r: RunResult): void {
  for (const out of [r.stdout, r.stderr]) {
    expect(out).not.toContain(AUTH);
    expect(out).not.toContain(ORIGIN);
  }
}

const replyCall = (r: RunResult) => r.calls.find((c) => c.url.includes('/telegram/reply/'));

describe('telegram-reply.sh — no credential or message text in argv', () => {
  it('delivered reply: credentials ride stdin headers, the multiline body rides its own descriptor intact', async () => {
    const r = await run({ replyCode: '200', replyBody: '{"ok":true,"messageId":8812}' });
    expect(r.status).toBe(0);
    expectNoCanaryInArgvOrEnv(r);
    expectNoCredentialInOutput(r);

    const reply = replyCall(r)!;
    expect(reply).toBeDefined();
    expect(reply.headers).toContain(`Authorization: Bearer ${AUTH}`);
    expect(reply.headers).toContain(`X-Instar-Origin-Session: ${ORIGIN}`);
    expect(reply.headers).toContain('X-Instar-AgentId: test-agent');
    expect(reply.headers.some((h) => h.startsWith('X-Instar-DeliveryId: '))).toBe(true);
    // The message never reached the header stream.
    expect(reply.headers.join('\n')).not.toContain(TEXT_MARK);
    // The body arrived byte-exact, newlines included.
    expect(JSON.parse(reply.body!).text).toBe(MESSAGE);
    // The timeout and method stay as they were.
    expect(reply.argv).toContain('--max-time');
    expect(reply.argv[reply.argv.indexOf('--max-time') + 1]).toBe('125');
  });

  it('the origin credential rides only the reply call, never the preflight', async () => {
    const r = await run({ replyCode: '200', replyBody: '{"ok":true}' });
    const preflight = r.calls.find((c) => c.url.includes('/messaging/preflight'));
    expect(preflight).toBeDefined();
    expect(preflight!.headers).toContain(`Authorization: Bearer ${AUTH}`);
    expect(preflight!.headers.join('\n')).not.toContain(ORIGIN);
    expect(preflight!.body ?? '').not.toContain(ORIGIN);
  });

  it('held reply: the outcome lookup carries auth on stdin, no origin, and the hint shows no command with a token', async () => {
    const held = `{"error":"telegram-origin-held","reason":"receipt-persistence-unavailable","outcome":"unknown","operationId":"${OP}","retryable":false}`;
    const r = await run({
      replyCode: '409',
      replyBody: held,
      outcomeBody: `{"operationId":"${OP}","outcome":"delivered","safeToResend":false,"messageIds":["8812"]}`,
    });
    expectNoCanaryInArgvOrEnv(r);
    expectNoCredentialInOutput(r);
    const lookup = r.calls.find((c) => c.url.includes('/outcome'));
    expect(lookup).toBeDefined();
    expect(lookup!.headers).toContain(`Authorization: Bearer ${AUTH}`);
    expect(lookup!.headers.join('\n')).not.toContain(ORIGIN);
    expect(lookup!.body).toBeNull();
    expect(r.stderr).toContain('DELIVERED');
    expect(r.stderr).not.toMatch(/curl\s+-s\s+-H/);
    expect(r.stderr).not.toContain('$INSTAR_AUTH_TOKEN');
  });

  it('held reply with no lookup answer: the rewritten check line names the URL without a token command', async () => {
    const held = `{"error":"telegram-origin-held","reason":"receipt-persistence-unavailable","outcome":"unknown","operationId":"${OP}","retryable":false}`;
    const r = await run({ replyCode: '409', replyBody: held });
    expectNoCredentialInOutput(r);
    expect(r.stderr).not.toContain('Bearer');
    expect(r.stderr).not.toContain('$INSTAR_AUTH_TOKEN');
  });

  it('recoverable failure: the failure event carries auth on stdin, no origin, and its body on its own descriptor', async () => {
    const r = await run({ replyCode: '503', replyBody: '{"error":"upstream"}' });
    expectNoCanaryInArgvOrEnv(r);
    expectNoCredentialInOutput(r);
    const event = r.calls.find((c) => c.url.includes('/events/delivery-failed'));
    expect(event).toBeDefined();
    expect(event!.headers).toContain(`Authorization: Bearer ${AUTH}`);
    expect(event!.headers.join('\n')).not.toContain(ORIGIN);
    expect(event!.body).toContain('"http_code": 503');
    expect(r.stderr).toContain('Queued for recovery');
  });

  it('a credential carrying a line break is refused before any reply call, as definitely not sent', async () => {
    const r = await run({ replyCode: '200', replyBody: '{"ok":true}', origin: `${ORIGIN}\nX-Evil: 1` });
    expect(r.status).toBe(1);
    expect(replyCall(r)).toBeUndefined();
    expect(r.stderr).toContain('NOT SENT');
    expect(r.stderr).not.toContain('AMBIGUOUS');
    expect(r.stderr).not.toContain('X-Evil');
    expectNoCredentialInOutput(r);
  });

  it('a config token carrying a line break, with no environment override, stops the send before any call', async () => {
    const r = await run({
      replyCode: '200',
      replyBody: '{"ok":true}',
      envAuth: '',
      configAuthToken: `${AUTH}\n4040 --next-arg-fragment`,
    });
    expect(r.status).toBe(1);
    expect(r.calls).toHaveLength(0);
    expect(r.stderr).toContain('NOT SENT');
    expect(r.stderr).not.toContain('next-arg-fragment');
    expectNoCredentialInOutput(r);
  });

  it('bash -x prints no credential and no message text', async () => {
    const r = await run({ replyCode: '200', replyBody: '{"ok":true}', trace: true });
    expect(r.status).toBe(0);
    expectNoCredentialInOutput(r);
    expect(r.stderr).not.toContain(TEXT_MARK);
    expectNoCanaryInArgvOrEnv(r);
  });

  it('the inline fallback copy keeps credentials and text out of argv, env and a bash -x trace', async () => {
    const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reply-fallback-'));
    tmpDirs.push(projectDir);
    fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
    const migrator = new PostUpdateMigrator({
      projectDir,
      stateDir: path.join(projectDir, '.instar'),
      port: 49999,
      hasTelegram: true,
      projectName: 'test-agent',
    });
    const m = migrator as unknown as { loadRelayTemplate(f: string): string | null; getTelegramReplyScript(): string };
    m.loadRelayTemplate = () => null; // force the inline fallback
    const fallback = m.getTelegramReplyScript();
    expect(fallback).toContain('fallback version');
    const fallbackPath = path.join(projectDir, 'telegram-reply-fallback.sh');
    fs.writeFileSync(fallbackPath, fallback, { mode: 0o755 });

    const r = await run({ replyCode: '200', replyBody: '{"ok":true}', script: fallbackPath, trace: true });
    expect(r.status).toBe(0);
    expectNoCanaryInArgvOrEnv(r);
    expectNoCredentialInOutput(r);
    expect(r.stderr).not.toContain(TEXT_MARK);
    const reply = replyCall(r)!;
    expect(JSON.parse(reply.body!).text).toBe(MESSAGE);
  });
});
