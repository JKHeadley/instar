/**
 * A session name that comes back under another engine is read afresh (15 Dec 2026: the Chief of
 * Staff moved from Claude to Codex under one tmux name, and the remembered "claude-code" gave the
 * Codex session Claude's paste steps, no stuck-draft recovery, and a wrong sign-in notice).
 *
 * Drives the real SessionManager methods against a fake tmux script; FAKE_FRAMEWORK is the value
 * `show-environment ... INSTAR_FRAMEWORK` reports for the session.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SessionManager } from '../../src/core/SessionManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

let dir: string;
let fakeTmux: string;

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'engine-cache-respawn-'));
  fakeTmux = path.join(dir, 'tmux');
  fs.writeFileSync(fakeTmux, `#!/bin/sh
case "$1" in
  new-session) [ "$FAKE_NEW_SESSION" = fail ] && { echo "duplicate session" >&2; exit 1; }; exit 0 ;;
  show-environment) echo "INSTAR_FRAMEWORK=$FAKE_FRAMEWORK"; exit 0 ;;
esac
exit 0
`, { mode: 0o755 });
});

afterAll(() => {
  delete process.env.FAKE_FRAMEWORK;
  delete process.env.FAKE_NEW_SESSION;
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/engine-cache-respawn.test.ts' });
});

function manager() {
  const self = { config: { tmuxPath: fakeTmux }, sessionFrameworkCache: new Map<string, string | null>() } as Record<string, unknown>;
  const proto = SessionManager.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
  const framework = (name: string) => proto.frameworkForSession.call(Object.assign(self, { getSessionFramework: proto.getSessionFramework }), name);
  const create = (name: string) => proto.runBoundedNewSession.call(self, ['new-session', '-d', '-s', name], name, 'attempt-1');
  return { framework, create, self };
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
    expect(() => m.create('demo')).toThrow(/Command failed/);
    expect(m.framework('demo')).toBe('codex-cli');
  });

  it('a caller without the cache (a bare prototype call) does not throw', () => {
    process.env.FAKE_NEW_SESSION = 'ok';
    const bare = { config: { tmuxPath: fakeTmux } };
    expect(() => (SessionManager.prototype as unknown as { runBoundedNewSession: (...a: unknown[]) => void })
      .runBoundedNewSession.call(bare, ['new-session', '-d', '-s', 'x'], 'x', 'a')).not.toThrow();
  });
});
