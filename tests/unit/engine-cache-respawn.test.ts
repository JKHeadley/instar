/**
 * A session name that comes back under another engine is read afresh (15 Dec 2026: the Chief of
 * Staff moved from Claude to Codex under one tmux name, and the remembered "claude-code" gave the
 * Codex session Claude's paste steps, no stuck-draft recovery, and a wrong sign-in notice).
 *
 * Drives the real SessionManager methods against a fake tmux script; FAKE_FRAMEWORK is the value
 * `show-environment ... INSTAR_FRAMEWORK` reports for the session.
 *
 * Session creation goes through the private launch file (`start-server ; source-file <file>`), so the
 * fake accepts a create only in exactly that shape: four arguments, a readable launch file under the
 * private launch directory, and file text equal to the quoted command the test expects (compared as a
 * string, never evaluated). Anything else exits with its own status and message, so a malformed or
 * direct `new-session` call cannot pass for the intended one. The fake models only these outcomes; it
 * says nothing about how real tmux behaves.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { SessionManager } from '../../src/core/SessionManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

let dir: string;
let fakeTmux: string;

const MALFORMED = 97;
const DIRECT_NEW_SESSION = 98;
const UNEXPECTED_COMMAND = 96;
const UNKNOWN_COMMAND = 95;

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'engine-cache-respawn-'));
  fakeTmux = path.join(dir, 'tmux');
  fs.writeFileSync(fakeTmux, `#!/bin/sh
case "$1" in
  start-server)
    if [ "$#" -ne 4 ] || [ "$2" != ";" ] || [ "$3" != "source-file" ]; then
      echo "fake-tmux: malformed launch" >&2; exit ${MALFORMED}
    fi
    case "$4" in
      */instar-tmux-launch-*/launch-*.conf) ;;
      *) echo "fake-tmux: malformed launch" >&2; exit ${MALFORMED} ;;
    esac
    if [ -L "$4" ] || [ ! -f "$4" ] || [ ! -r "$4" ]; then echo "fake-tmux: malformed launch" >&2; exit ${MALFORMED}; fi
    line=$(cat "$4") || { echo "fake-tmux: malformed launch" >&2; exit ${MALFORMED}; }
    if [ "$line" != "$FAKE_EXPECT_LINE" ]; then echo "fake-tmux: unexpected command" >&2; exit ${UNEXPECTED_COMMAND}; fi
    if [ "$FAKE_NEW_SESSION" = fail ]; then echo "duplicate session: $FAKE_EXPECT_NAME" >&2; exit 1; fi
    exit 0 ;;
  new-session) echo "fake-tmux: direct new-session" >&2; exit ${DIRECT_NEW_SESSION} ;;
  show-environment) echo "INSTAR_FRAMEWORK=$FAKE_FRAMEWORK"; exit 0 ;;
esac
echo "fake-tmux: unknown command" >&2
exit ${UNKNOWN_COMMAND}
`, { mode: 0o755 });
});

afterAll(() => {
  delete process.env.FAKE_FRAMEWORK;
  delete process.env.FAKE_NEW_SESSION;
  delete process.env.FAKE_EXPECT_LINE;
  delete process.env.FAKE_EXPECT_NAME;
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/engine-cache-respawn.test.ts' });
});

/** The launch-file text the fake accepts for `new-session -d -s <name>`. */
function expect_(name: string): void {
  process.env.FAKE_EXPECT_LINE = `'new-session' '-d' '-s' '${name}'`;
  process.env.FAKE_EXPECT_NAME = name;
}

function manager() {
  const self = { config: { tmuxPath: fakeTmux }, sessionFrameworkCache: new Map<string, string | null>() } as Record<string, unknown>;
  const proto = SessionManager.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
  const framework = (name: string) => proto.frameworkForSession.call(Object.assign(self, { getSessionFramework: proto.getSessionFramework }), name);
  const create = (name: string) => { expect_(name); return proto.runBoundedNewSession.call(self, ['new-session', '-d', '-s', name], name, 'attempt-1'); };
  return { framework, create, self };
}

/** Runs the fake directly and returns its exit status and stderr. */
function runFake(args: string[]): { status: number | null; stderr: string } {
  try {
    execFileSync(fakeTmux, args, { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { status: 0, stderr: '' };
  } catch (err) {
    const e = err as { status: number | null; stderr: string };
    return { status: e.status, stderr: String(e.stderr) };
  }
}

describe('the engine remembered for a session name', () => {
  it('a session created again under the same name is read afresh, so a Claude-to-Codex move is seen', () => {
    const m = manager();
    process.env.FAKE_NEW_SESSION = 'ok';
    process.env.FAKE_FRAMEWORK = 'claude-code';
    m.create('echo-chief-of-staff');
    expect(m.framework('echo-chief-of-staff')).toBe('claude-code');
    process.env.FAKE_FRAMEWORK = 'codex-cli';
    // Same session still running: the remembered value is used (no tmux call per lookup).
    expect(m.framework('echo-chief-of-staff')).toBe('claude-code');
    m.create('echo-chief-of-staff');
    expect(m.framework('echo-chief-of-staff')).toBe('codex-cli');
  });

  it('only the created name is forgotten; other sessions keep their remembered engine', () => {
    const m = manager();
    process.env.FAKE_NEW_SESSION = 'ok';
    process.env.FAKE_FRAMEWORK = 'claude-code';
    expect(m.framework('other')).toBe('claude-code');
    process.env.FAKE_FRAMEWORK = 'codex-cli';
    m.create('echo-chief-of-staff');
    expect(m.framework('other')).toBe('claude-code');
    expect(m.framework('echo-chief-of-staff')).toBe('codex-cli');
  });

  it('a failed create still forgets the name, and the error is unchanged', () => {
    const m = manager();
    process.env.FAKE_FRAMEWORK = 'claude-code';
    expect(m.framework('demo')).toBe('claude-code');
    process.env.FAKE_NEW_SESSION = 'fail';
    process.env.FAKE_FRAMEWORK = 'codex-cli';
    let thrown: { message?: string; status?: number; stderr?: string } | undefined;
    try { m.create('demo'); } catch (err) { thrown = err as typeof thrown; }
    // The same error carries the fake's duplicate-session branch: status 1 and its exact message,
    // which only a well-formed private launch of `new-session -d -s demo` reaches.
    expect(thrown?.message).toMatch(/Command failed/);
    expect(thrown?.status).toBe(1);
    expect(thrown?.stderr).toBe('duplicate session: demo\n');
    expect(m.framework('demo')).toBe('codex-cli');
  });

  it('a caller without the cache (a bare prototype call) does not throw', () => {
    process.env.FAKE_NEW_SESSION = 'ok';
    expect_('x');
    const bare = { config: { tmuxPath: fakeTmux } };
    expect(() => (SessionManager.prototype as unknown as { runBoundedNewSession: (...a: unknown[]) => void })
      .runBoundedNewSession.call(bare, ['new-session', '-d', '-s', 'x'], 'x', 'a')).not.toThrow();
  });
});

describe('the fake tmux refuses anything but the intended private launch', () => {
  it('a direct new-session, a malformed launch, a linked launch file, an unexpected command and an unknown command each fail with their own status', () => {
    process.env.FAKE_NEW_SESSION = 'fail';
    expect_('demo');
    const conf = path.join(dir, 'instar-tmux-launch-test', 'launch-test.conf');
    fs.mkdirSync(path.dirname(conf), { recursive: true });
    expect(runFake(['new-session', '-d', '-s', 'demo'])).toEqual({ status: DIRECT_NEW_SESSION, stderr: 'fake-tmux: direct new-session\n' });
    expect(runFake(['start-server', ';', 'source-file', path.join(dir, 'instar-tmux-launch-test', 'launch-missing.conf')]))
      .toEqual({ status: MALFORMED, stderr: 'fake-tmux: malformed launch\n' });
    fs.writeFileSync(conf, "'new-session' '-d' '-s' 'demo'\n");
    expect(runFake(['start-server', 'source-file', conf])).toEqual({ status: MALFORMED, stderr: 'fake-tmux: malformed launch\n' });
    expect(runFake(['start-server', ';', 'source-file', conf, 'extra'])).toEqual({ status: MALFORMED, stderr: 'fake-tmux: malformed launch\n' });
    const outside = path.join(dir, 'launch-outside.conf');
    fs.writeFileSync(outside, "'new-session' '-d' '-s' 'demo'\n");
    expect(runFake(['start-server', ';', 'source-file', outside])).toEqual({ status: MALFORMED, stderr: 'fake-tmux: malformed launch\n' });
    const linked = path.join(dir, 'instar-tmux-launch-test', 'launch-linked.conf');
    fs.symlinkSync(conf, linked);
    expect(runFake(['start-server', ';', 'source-file', linked])).toEqual({ status: MALFORMED, stderr: 'fake-tmux: malformed launch\n' });
    expect(runFake(['kill-server'])).toEqual({ status: UNKNOWN_COMMAND, stderr: 'fake-tmux: unknown command\n' });
    fs.writeFileSync(conf, "'new-session' '-d' '-s' 'other'\n");
    expect(runFake(['start-server', ';', 'source-file', conf])).toEqual({ status: UNEXPECTED_COMMAND, stderr: 'fake-tmux: unexpected command\n' });
    fs.writeFileSync(conf, "'new-session' '-d' '-s' 'demo'\n");
    expect(runFake(['start-server', ';', 'source-file', conf])).toEqual({ status: 1, stderr: 'duplicate session: demo\n' });
  });
});
