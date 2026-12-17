/**
 * Bounded `tmux new-session` (docs/specs/lease-git-off-event-loop.md §2.3).
 *
 * Drives SessionManager.runBoundedNewSession against a fake tmux script, so no real tmux and no full
 * SessionManager are needed. The fake reads its behaviour from env vars:
 *   FAKE_NEW_SESSION = ok | hang | hang-term-ignored | fail
 *   FAKE_SHOW_ENV    = <id> | none | hang
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SessionManager, isExecTimeout } from '../../src/core/SessionManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { configureBlockingIntervalLog, takeBlockingSnapshot, __resetBlockingIntervalLog } from '../../src/core/BlockingIntervalLog.js';
import { withSyncOp } from '../../src/core/InFlightSyncOpMarker.js';

let dir: string;
let fakeTmux: string;
const savedTimeout = SessionManager.NEW_SESSION_TIMEOUT_MS;
const savedLookup = SessionManager.NEW_SESSION_LOOKUP_TIMEOUT_MS;

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bounded-new-session-'));
  fakeTmux = path.join(dir, 'tmux');
  // runBoundedNewSession runs new-session through a private file (tmux start-server ; source-file <file>), so the
  // fake treats that form as the create; a direct new-session is kept for completeness.
  fs.writeFileSync(fakeTmux, `#!/bin/sh
case "$1" in
  new-session|start-server)
    case "$FAKE_NEW_SESSION" in
      ok) exit 0 ;;
      fail) echo "duplicate session" >&2; exit 1 ;;
      hang) exec sleep 30 ;;
      hang-term-ignored) trap '' TERM; exec sleep 30 ;;
    esac ;;
  show-environment)
    case "$FAKE_SHOW_ENV" in
      none) echo "no such session" >&2; exit 1 ;;
      hang) exec sleep 30 ;;
      *) echo "INSTAR_SESSION_ID=$FAKE_SHOW_ENV"; exit 0 ;;
    esac ;;
esac
exit 0
`, { mode: 0o755 });
});

afterAll(() => {
  SessionManager.NEW_SESSION_TIMEOUT_MS = savedTimeout;
  SessionManager.NEW_SESSION_LOOKUP_TIMEOUT_MS = savedLookup;
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/bounded-new-session.test.ts' });
});

// Generous bounds by default: a fake that answers at once must never be mistaken for a timeout on a
// loaded machine (the M5 screen, 5 Dec 2026: starting /bin/sh took over 400 ms, so a quick 'ok' read as
// unconfirmed and a quick 'fail' fell into the timeout path). Only a case that means to hit a bound
// shortens it (hangCreate / hangLookup), and the hang fakes sleep 30 s, so a bound always fires first.
const GENEROUS_MS = 5_000;
const SHORT_CREATE_MS = 400;
const SHORT_LOOKUP_MS = 300;
const HANG_MS = 30_000;
beforeEach(() => {
  SessionManager.NEW_SESSION_TIMEOUT_MS = GENEROUS_MS;
  SessionManager.NEW_SESSION_LOOKUP_TIMEOUT_MS = GENEROUS_MS;
});
function hangCreate(): void { SessionManager.NEW_SESSION_TIMEOUT_MS = SHORT_CREATE_MS; }
function hangLookup(): void { SessionManager.NEW_SESSION_LOOKUP_TIMEOUT_MS = SHORT_LOOKUP_MS; }

function run(newSession: string, showEnv: string, attempt = 'attempt-1'): () => void {
  process.env.FAKE_NEW_SESSION = newSession;
  process.env.FAKE_SHOW_ENV = showEnv;
  const self = { config: { tmuxPath: fakeTmux } };
  return () => SessionManager.prototype.runBoundedNewSession.call(self as never, ['new-session', '-d', '-s', 'demo'], 'demo', attempt);
}

describe('runBoundedNewSession', () => {
  it('a normal create returns without a lookup', () => {
    expect(run('ok', 'none')).not.toThrow();
  });

  it('a non-timeout tmux error keeps today\'s path (the original error is rethrown)', () => {
    expect(run('fail', 'attempt-1')).toThrow(/Command failed/);
  });

  it('a timed-out create whose session carries this attempt\'s id continues as a success', () => {
    hangCreate();
    expect(run('hang', 'attempt-1')).not.toThrow();
  });

  it('a timed-out create with a same-name session from another attempt is unconfirmed, never mistaken for this one', () => {
    hangCreate();
    expect(run('hang', 'attempt-OTHER')).toThrow('tmux session creation unconfirmed after 0 s');
  });

  it('a timed-out create with no session is unconfirmed', () => {
    hangCreate();
    expect(run('hang', 'none')).toThrow(/unconfirmed/);
  });

  it('a client that ignores SIGTERM still returns control within the bound (SIGKILL-enforced)', () => {
    hangCreate();
    const t0 = Date.now();
    expect(run('hang-term-ignored', 'none')).toThrow(/unconfirmed/);
    const elapsed = Date.now() - t0;
    // Without SIGKILL the client would hold for the fake's full 30 s sleep.
    expect(elapsed).toBeLessThan(HANG_MS / 3);
  });

  it('a stalled identity lookup is bounded too, and reads as unconfirmed', () => {
    hangCreate();
    hangLookup();
    const t0 = Date.now();
    expect(run('hang', 'hang')).toThrow(/unconfirmed/);
    expect(Date.now() - t0).toBeLessThan(HANG_MS / 3);
  });
});

describe('freeze diagnosis accounting for spawns', () => {
  it('one bounded spawn is recorded exactly once, as tmux.new-session; an unlabeled funnel records as other', () => {
    configureBlockingIntervalLog({ enabled: true, log: () => undefined });
    try {
      takeBlockingSnapshot();
      run('ok', 'none')();
      withSyncOp(() => withSyncOp(() => 1)); // nested unlabeled funnel → one `other` entry, never tmux
      const snap = takeBlockingSnapshot();
      const byKey = Object.fromEntries(snap.totals.map((t) => [`${t.kind}:${t.label}`, t.count]));
      expect(byKey['tmux:tmux.new-session']).toBe(1);
      expect(byKey['other:withSyncOp']).toBe(1);
      expect(Object.keys(byKey).filter((k) => k.startsWith('tmux:'))).toEqual(['tmux:tmux.new-session']);
    } finally {
      __resetBlockingIntervalLog();
    }
  });
});

describe('isExecTimeout', () => {
  it('recognises the child_process timeout shapes and nothing else', () => {
    expect(isExecTimeout({ code: 'ETIMEDOUT' })).toBe(true);
    expect(isExecTimeout({ killed: true, signal: 'SIGKILL' })).toBe(true);
    expect(isExecTimeout({ status: 1, signal: null })).toBe(false);
    expect(isExecTimeout(null)).toBe(false);
  });
});
