/**
 * A handled bind failure must not end the watchdog run.
 *
 * handle_bind_fail ended on `$VERBOSE && log ...`; with VERBOSE=false (the default) that line is false,
 * so the function returned 1, and the unguarded call in the main loop ended the whole run under
 * `set -euo pipefail`. On a first run after boot (a lifeline up before its server answers, no fix to
 * apply, fewer than three failures) every agent after the first went unchecked for the cycle.
 *
 * These tests run the REAL template: its function definitions and its REAL main loop, unmodified,
 * with only the machine-touching helpers replaced (launchctl, the probe, heal and counters).
 * No launchd, no network.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const WATCHDOG = path.resolve(__dirname, '..', '..', 'src', 'templates', 'scripts', 'instar-watchdog.sh');
// Same convention as the other watchdog shell tests: the sourcing harness is darwin-tested.
const itDarwin = process.platform === 'darwin' ? it : it.skip;

let tmp: string;

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'watchdog-bind-continues-'));
  fs.mkdirSync(path.join(tmp, 'LaunchAgents'));
  fs.mkdirSync(path.join(tmp, 'agent'));
  for (const label of ['ai.instar.alpha', 'ai.instar.beta']) {
    fs.writeFileSync(path.join(tmp, 'LaunchAgents', `${label}.plist`), '');
  }
});

afterEach(() => {
  SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/unit/watchdog-bind-fail-continues.test.ts:cleanup' });
});

const STUBS = `
VERBOSE=false; DRY_RUN=false
log() { printf '%s\\n' "$*" >> "$T/wd.log"; }
launchctl() { if [ "$1" = list ]; then printf '{\\n\\t"PID" = 4242;\\n\\t"LastExitStatus" = 0;\\n};\\n'; fi; return 0; }
get_project_dir() { echo "$T/agent"; }
recovery_begin_rule() { return 0; }
recovery_rule_held() { return 1; }
check_stale_lifeline_signal() { return 1; }
probe_server_identity() { echo "$2" >> "$T/probed"; printf 'unreachable\\t\\n'; return 3; }
should_attempt_heal() { return 0; }
try_self_heal() { return 1; }
mark_heal_attempt() { :; }
bump_fail_counter() { echo 1; }
`;

function run(body: string): { code: number | null; stdout: string; stderr: string } {
  const script = `set -euo pipefail
defs=$(mktemp "$T/defs.XXXX"); loop=$(mktemp "$T/loop.XXXX")
awk '/^recovered=0$/{print "return 0"; exit} {print}' "$WD" > "$defs"
awk '/^recovered=0$/{f=1} f{print}' "$WD" > "$loop"
source "$defs"
${STUBS}
${body}
echo AFTER`;
  const r = spawnSync('/bin/bash', ['-c', script], {
    encoding: 'utf-8',
    timeout: 20_000,
    env: {
      ...process.env,
      T: tmp,
      WD: WATCHDOG,
      HOME: tmp,
      INSTAR_WATCHDOG_LAUNCH_AGENTS_DIR: path.join(tmp, 'LaunchAgents'),
      INSTAR_WATCHDOG_LOG_FILE: path.join(tmp, 'wd.log'),
      INSTAR_WATCHDOG_STATE_DIR: path.join(tmp, 'state'),
      INSTAR_ALWAYS_AVAILABLE_DIR: path.join(tmp, 'no-always-available'),
    },
  });
  return { code: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

function probed(): string[] {
  const f = path.join(tmp, 'probed');
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf-8').trim().split('\n').filter(Boolean) : [];
}

describe('watchdog: a handled bind failure does not end the run', () => {
  itDarwin('handle_bind_fail returns 0 with VERBOSE=false and fewer failures than the escalation count', () => {
    const r = run('handle_bind_fail ai.instar.alpha "$T/agent" /unused.plist "unreachable"');
    expect(r.code).toBe(0);
    expect(r.stdout).toBe('AFTER\n');
  });

  itDarwin('the real main loop checks the second agent after the first one fails its probe', () => {
    const r = run('source "$loop"');
    expect(r.code).toBe(0);
    expect(r.stdout).toBe('AFTER\n');
    expect(probed()).toEqual(['ai.instar.alpha', 'ai.instar.beta']);
    const log = fs.readFileSync(path.join(tmp, 'wd.log'), 'utf-8');
    expect(log).toMatch(/BIND-FAIL: ai\.instar\.alpha/);
    expect(log).toMatch(/BIND-FAIL: ai\.instar\.beta/);
    expect(log).toMatch(/Watchdog complete: 2 checked/);
  });
});
