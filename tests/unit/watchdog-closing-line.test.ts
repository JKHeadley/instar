/**
 * The watchdog's closing line must not say "all healthy" about a run that left agents failing,
 * and must not count a reload launchd refused as a reload.
 *
 * Before this change the line read "N checked, all healthy" whenever nothing was reloaded, even when
 * agents had failed their bind probe and no fix applied; and every reload site ignored launchctl's
 * status (`|| true`), so a refused reload was still counted. Now an agent found failing counts as
 * failing until a reload that launchd accepted in the same run moves it to reloaded.
 *
 * Runs the REAL template: its function definitions and its REAL main loop, unmodified, with only the
 * machine-touching helpers replaced. No launchd, no network.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const WATCHDOG = path.resolve(__dirname, '..', '..', 'src', 'templates', 'scripts', 'instar-watchdog.sh');
// Same convention as the other watchdog shell tests: the sourcing harness is darwin-tested.
const itDarwin = process.platform === 'darwin' ? it : it.skip;

// Every run() gets its own fresh directory, so no log, reset record or registration from one
// scenario reaches the next, even when one test makes several calls.
const dirs: string[] = [];

function fixture(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'watchdog-closing-line-'));
  dirs.push(dir);
  fs.mkdirSync(path.join(dir, 'LaunchAgents'));
  for (const label of ['ai.instar.alpha', 'ai.instar.beta']) {
    fs.writeFileSync(path.join(dir, 'LaunchAgents', `${label}.plist`), '');
  }
  return dir;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/watchdog-closing-line.test.ts:cleanup' });
  }
});

// Label lists, space-separated: FAILING probe fails; HEALS self-heal fixes; CRASHING no PID, exit 1;
// UNLOADED not loaded at all; BOOTFAIL bootstrap refused (load still works); REFUSE bootstrap and load refused;
// LOADLIES bootstrap refused and load exits 0 but registers nothing (the documented legacy load behaviour);
// PERSIST bootout refused and unload exits 0 doing nothing, so the old job stays registered, then bootstrap is
// refused (still registered) and load exits 0 doing nothing; STALE has a stale lifeline-restart signal.
// A working bootout unregisters the job; a working bootstrap or load registers it.
const STUBS = `
VERBOSE=false; DRY_RUN=false; [ -n "$DRY" ] && DRY_RUN=true
in_list() { case " $1 " in *" $2 "*) return 0 ;; esac; return 1; }
log() { printf '%s\\n' "$*" >> "$T/wd.log"; }
launchctl() {
  local label
  case "$1" in
    list)
      if [ -e "$T/gone-$2" ]; then return 1; fi
      if in_list "$UNLOADED" "$2" && [ ! -e "$T/registered-$2" ]; then return 1; fi
      if in_list "$UNLOADED" "$2"; then printf '{\n\t"PID" = 4343;\n};\n'; return 0; fi
      if in_list "$CRASHING" "$2"; then printf '{\\n\\t"LastExitStatus" = 1;\\n};\\n'
      else printf '{\\n\\t"PID" = 4242;\\n\\t"LastExitStatus" = 0;\\n};\\n'; fi ;;
    bootstrap)
      label=$(basename "$3" .plist)
      if in_list "$REFUSE $BOOTFAIL $LOADLIES $PERSIST" "$label"; then return 5; fi
      rm -f "$T/gone-$label"; : > "$T/registered-$label" ;;
    load)
      label=$(basename "$2" .plist)
      if in_list "$REFUSE" "$label"; then return 5; fi
      in_list "$LOADLIES $PERSIST" "$label" && return 0
      rm -f "$T/gone-$label"; : > "$T/registered-$label" ;;
    bootout)
      label=$(basename "$3" .plist)
      in_list "$PERSIST" "$label" && return 5
      : > "$T/gone-$label" ;;
    unload)
      label=$(basename "$2" .plist)
      in_list "$PERSIST" "$label" && return 0
      : > "$T/gone-$label" ;;
  esac
  return 0
}
get_project_dir() { local d; d="$T/agent-$(basename "$1" .plist)"; mkdir -p "$d/.instar/state"; echo "$d"; }
resolve_node() { printf '%s' "$NODE_BIN"; }
for l in $STALE; do
  mkdir -p "$T/agent-$l/.instar/state"
  "$NODE_BIN" -e 'const n=Date.now();process.stdout.write(JSON.stringify({requestedAt:new Date(n-300000).toISOString(),expiresAt:new Date(n+600000).toISOString()}))' > "$T/agent-$l/.instar/state/lifeline-restart-requested.json"
done
recovery_begin_rule() { return 0; }
recovery_rule_held() { return 1; }
# recovery_stop_rule is the real one: with no recovery host file it runs bootout, or the legacy unload.
record_recovery_rule_stop() { :; }
[ -n "$STALE" ] || check_stale_lifeline_signal() { return 1; }
probe_server_identity() { if in_list "$FAILING" "$2"; then printf 'unreachable\\t\\n'; return 3; fi; return 0; }
record_last_good_node() { :; }
should_attempt_heal() { return 0; }
try_self_heal() { in_list "$HEALS" "$2"; }
mark_heal_attempt() { :; }
reset_fail_counter() { echo "$1" >> "$T/reset"; }
bump_fail_counter() { echo 1; }
sleep() { :; }
`;

type Lists = Partial<Record<'FAILING' | 'HEALS' | 'CRASHING' | 'UNLOADED' | 'BOOTFAIL' | 'REFUSE' | 'LOADLIES' | 'PERSIST' | 'STALE' | 'DRY', string>>;

function run(lists: Lists, body = 'source "$loop"'): { code: number | null; closing: string; log: string; resets: string; stdout: string; signal: boolean; dir: string } {
  const tmp = fixture();
  const script = `set -euo pipefail
defs=$(mktemp "$T/defs.XXXX"); loop=$(mktemp "$T/loop.XXXX")
awk '/^recovered=0$/{print "return 0"; exit} {print}' "$WD" > "$defs"
awk '/^recovered=0$/{f=1} f{print}' "$WD" > "$loop"
source "$defs"
${STUBS}
${body}`;
  const r = spawnSync('/bin/bash', ['-c', script], {
    encoding: 'utf-8',
    timeout: 20_000,
    env: {
      ...process.env,
      FAILING: '', HEALS: '', CRASHING: '', UNLOADED: '', BOOTFAIL: '', REFUSE: '', LOADLIES: '', PERSIST: '', STALE: '', DRY: '', NODE_BIN: process.execPath,
      ...lists,
      T: tmp,
      WD: WATCHDOG,
      HOME: tmp,
      INSTAR_WATCHDOG_LAUNCH_AGENTS_DIR: path.join(tmp, 'LaunchAgents'),
      INSTAR_WATCHDOG_LOG_FILE: path.join(tmp, 'wd.log'),
      INSTAR_WATCHDOG_STATE_DIR: path.join(tmp, 'state'),
      INSTAR_ALWAYS_AVAILABLE_DIR: path.join(tmp, 'no-always-available'),
    },
  });
  const read = (f: string) => (fs.existsSync(path.join(tmp, f)) ? fs.readFileSync(path.join(tmp, f), 'utf-8') : '');
  const log = read('wd.log');
  return {
    code: r.status,
    closing: log.split('\n').filter(l => l.startsWith('Watchdog complete:')).join('|'),
    log,
    resets: read('reset').trim(),
    stdout: r.stdout ?? '',
    dir: tmp,
    signal: fs.existsSync(path.join(tmp, 'agent-ai.instar.alpha', '.instar', 'state', 'lifeline-restart-requested.json')),
  };
}

const A = 'ai.instar.alpha';
const B = 'ai.instar.beta';

describe('watchdog closing line', () => {
  itDarwin('says "all healthy" only when every agent passed', () => {
    expect(run({}).closing).toBe('Watchdog complete: 2 checked, all healthy');
  });

  itDarwin('names the agents left failing instead of "all healthy"', () => {
    const r = run({ FAILING: `${A} ${B}` });
    expect(r.code).toBe(0);
    expect(r.closing).toBe('Watchdog complete: 2 checked, 0 reloaded, 2 still failing');
  });

  itDarwin('a bind failure fixed and reloaded counts as reloaded; the other stays failing', () => {
    expect(run({ FAILING: `${A} ${B}`, HEALS: A }).closing)
      .toBe('Watchdog complete: 2 checked, 1 reloaded, 1 still failing');
  });

  itDarwin('both reload commands refused: still failing, no counter reset, RELOAD-FAILED logged, next agent checked', () => {
    const r = run({ FAILING: `${A} ${B}`, HEALS: A, REFUSE: A });
    expect(r.code).toBe(0);
    expect(r.closing).toBe('Watchdog complete: 2 checked, 0 reloaded, 2 still failing');
    expect(r.log).toMatch(/RELOAD-FAILED: ai\.instar\.alpha/);
    expect(r.log).toMatch(/BIND-FAIL: ai\.instar\.beta/);
    expect(r.resets).toBe('');
  });

  itDarwin('bootstrap refused: the legacy load still runs but never counts, even when it worked', () => {
    const r = run({ FAILING: A, HEALS: A, BOOTFAIL: A });
    expect(r.closing).toBe('Watchdog complete: 2 checked, 0 reloaded, 1 still failing');
    expect(r.log).toMatch(/RELOAD-FAILED: ai\.instar\.alpha/);
    expect(r.resets).toBe(B);
    expect(fs.existsSync(path.join(r.dir, `registered-${A}`))).toBe(true);
  });

  itDarwin('a crash-looping agent: no fix stays failing; fixed and reloaded counts; refused reload stays failing', () => {
    expect(run({ CRASHING: A }).closing).toBe('Watchdog complete: 2 checked, 0 reloaded, 1 still failing');
    expect(run({ CRASHING: A, HEALS: A }).closing).toBe('Watchdog complete: 2 checked, 1 reloaded');
    const refused = run({ CRASHING: A, HEALS: A, REFUSE: A });
    expect(refused.closing).toBe('Watchdog complete: 2 checked, 0 reloaded, 1 still failing');
    // The refused agent is not reset; the healthy other agent is, as on every healthy check.
    expect(refused.resets).toBe(B);
  });

  itDarwin('an agent that is not loaded: an accepted reload counts, a refused one stays failing', () => {
    expect(run({ UNLOADED: A }).closing).toBe('Watchdog complete: 2 checked, 1 reloaded');
    const refused = run({ UNLOADED: A, REFUSE: A });
    expect(refused.closing).toBe('Watchdog complete: 2 checked, 0 reloaded, 1 still failing');
    expect(refused.log).toMatch(/RELOAD-FAILED: ai\.instar\.alpha/);
  });

  itDarwin('the stop and both reload commands do nothing and the old job stays listed: still failing, no reset', () => {
    const bind = run({ FAILING: A, HEALS: A, PERSIST: A });
    expect(bind.closing).toBe('Watchdog complete: 2 checked, 0 reloaded, 1 still failing');
    expect(bind.log).toMatch(/RELOAD-FAILED: ai\.instar\.alpha/);
    expect(bind.resets).toBe(B);
    const crash = run({ CRASHING: A, HEALS: A, PERSIST: A });
    expect(crash.closing).toBe('Watchdog complete: 2 checked, 0 reloaded, 1 still failing');
    expect(crash.resets).toBe(B);
  });

  itDarwin('a stale restart signal: kept when the restart did not happen, removed when it did', () => {
    const lost = run({ STALE: A, PERSIST: A });
    expect(lost.closing).toBe('Watchdog complete: 2 checked, 0 reloaded, 1 still failing');
    expect(lost.log).toMatch(/RELOAD-FAILED: ai\.instar\.alpha/);
    expect(lost.signal).toBe(true);
    const done = run({ STALE: A });
    expect(done.closing).toBe('Watchdog complete: 2 checked, 1 reloaded');
    expect(done.signal).toBe(false);
  });

  itDarwin('load exits 0 but launchd does not list the job: still failing, RELOAD-FAILED', () => {
    const unloaded = run({ UNLOADED: A, LOADLIES: A });
    expect(unloaded.closing).toBe('Watchdog complete: 2 checked, 0 reloaded, 1 still failing');
    expect(unloaded.log).toMatch(/RELOAD-FAILED: ai\.instar\.alpha/);
  });

  itDarwin('a dry run over an agent that is not loaded reports it unresolved, not "all healthy"', () => {
    const r = run({ UNLOADED: A, DRY: '1' });
    expect(r.closing).toBe('Watchdog complete: 2 checked, 0 reloaded, 1 still failing');
    expect(r.log).toMatch(/DRY-RUN: Would reload ai\.instar\.alpha/);
  });

  itDarwin('handle_bind_fail called on its own touches no counter and reports its reload', () => {
    const r = run({ HEALS: A }, `BIND_RELOADED=false
handle_bind_fail ${A} "$T/agent" "$T/LaunchAgents/${A}.plist" unreachable
echo "rc=$? reloaded=$BIND_RELOADED failing=\${failing:-unset}"`);
    expect(r.code).toBe(0);
    expect(r.stdout).toBe('rc=0 reloaded=true failing=unset\n');
  });
});
