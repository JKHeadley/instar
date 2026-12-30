/**
 * Layer A of notify-on-stop (docs/specs/NOTIFY-ON-STOP-SPEC.md, Task 2 of the
 * 2026-05-27 silent-stalls postmortem).
 *
 * The autonomous-stop-hook's terminal exits (completion / duration / emergency)
 * previously only echoed to stderr — the terminal the user can't see — so an
 * autonomous run could end in silence. This verifies:
 *   (1) the bundled hook defines notify_terminal_stop + calls it at EVERY
 *       terminal exit (static wiring);
 *   (2) the helper actually delivers via telegram-reply.sh, gated on topic +
 *       channel, best-effort (functional — runs the REAL extracted function);
 *   (3) existing agents receive the notify-enabled hook on update (migration).
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { findPlainNoticeProblems } from '../../src/messaging/plainNoticeCheck.js';

const rmrf = (p: string) => {
  try {
    SafeFsExecutor.safeRmSync(p, { recursive: true, force: true, operation: 'tests/unit/autonomous-stop-hook-notify.test.ts' });
  } catch { /* ignore */ }
};

const REPO_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const HOOK_REL = path.join('.claude', 'skills', 'autonomous', 'hooks', 'autonomous-stop-hook.sh');
const HOOK_PATH = path.join(REPO_ROOT, HOOK_REL);

function readHook(): string {
  return fs.readFileSync(HOOK_PATH, 'utf8');
}

/** Extract the goal_snippet()+notify_terminal_stop() function block from the
 *  real hook so the test exercises the shipped code, not a copy. */
function extractNotifyFns(src: string): string {
  const lines = src.split('\n');
  const start = lines.findIndex((l) => l.includes('goal_snippet() {'));
  expect(start).toBeGreaterThanOrEqual(0);
  // find the close of notify_terminal_stop: the first standalone `}` AFTER the
  // notify_terminal_stop() opening line.
  const notifyOpen = lines.findIndex((l, i) => i > start && l.includes('notify_terminal_stop() {'));
  expect(notifyOpen).toBeGreaterThan(start);
  let end = -1;
  for (let i = notifyOpen + 1; i < lines.length; i++) {
    if (lines[i] === '}') { end = i; break; }
  }
  expect(end).toBeGreaterThan(notifyOpen);
  return lines.slice(start, end + 1).join('\n');
}

describe('Layer A — notify_terminal_stop wiring in the bundled hook', () => {
  it('the helper is gated on report topic + telegram channel and is best-effort', () => {
    const block = extractNotifyFns(readHook());
    expect(block).toContain('[[ -z "$REPORT_TOPIC" ]] && return 0');
    expect(block).toContain('!= "telegram" ]] && return 0');
    expect(block).toMatch(/telegram-reply\.sh/);
    expect(block).toContain('|| true'); // never blocks the exit
  });

  it('calls notify_terminal_stop at every terminal exit (duration/emergency/completion + native + hard-blocker)', () => {
    const src = readHook();
    const calls = src.split('\n').filter((l) => /^\s*notify_terminal_stop "/.test(l));
    expect(calls).toHaveLength(11);
    // Each terminal-exit message is plain-English and references the run.
    for (const c of calls) {
      const goal = 'Repair the made-up report so that it is short enough for one page and everybody can read it on a phone';
      const text = execFileSync('bash', ['-c', `${extractNotifyFns(src)}\nHB_NEEDED="the date of the made-up fair"\nnotify_terminal_stop() { printf %s "$1"; }\n${c}`], { encoding: 'utf8', env: { ...process.env, RUN_GOAL: goal } });
      if (!c.includes('record')) expect(text).toContain('Repair the made-up report so that it is short enough for one page and everybody…'); // cut at a word
      expect(findPlainNoticeProblems(text)).toEqual([]);
    }
  });

  it('keeps a readable title and the decision while leaving the file list out', () => {
    expect(readHook()).toContain('blocker_line() {');
    const text = execFileSync('bash', ['-c', extractNotifyFns(readHook()) + '\nblocker_line'], {
      encoding: 'utf8', env: { ...process.env, RUN_GOAL: 'Compare plans (phase 2)', HB_NEEDED: 'Choose Monday, Tuesday or Friday: notes/a.md notes/b.md' },
    });
    expect(text).toContain('Compare plans (phase 2)');
    expect(text).toContain('Choose Monday, Tuesday or Friday');
    expect(text).not.toContain('notes/');
    expect(text.match(/some files/g)).toHaveLength(1);
    expect(text).not.toContain('a file');
    const ask = (need: string) => execFileSync('bash', ['-c', extractNotifyFns(readHook()) + '\nblocker_line'], {
      encoding: 'utf8', env: { ...process.env, RUN_GOAL: 'Plan the event', HB_NEEDED: need },
    });
    expect(ask('Which date?')).toContain('Which date? Answer here');
    expect(ask('Which date: notes/file-0 notes/file-1 notes/file-2')).toContain('Which date: some files. Answer here');
    for (const need of ['Which color: team/red or team/blue?', 'plan/basic, plan/pro or plan/max?',
      'red/blue or red/green', 'Which one: example.com/a or example.com/b?', 'example.com/plan and example.com/budget',
      'yes/no or yes/later', 'Monday/Friday or Monday/Sunday?', 'the limit of $10/month', 'your yes to the domain. It costs $12 a year', 'yes/no, red/blue and/or green',
      '12/31 or 1/5', 'the date 12/31/2026', 'yes/no/later', '9 a.m. or 3 p.m.', 'your sign-in at example.com', 'the page (https://example.invalid/app)', 'access to /tmp/example.md']) {
      const line = execFileSync('bash', ['-c', extractNotifyFns(readHook()) + '\nblocker_line'], {
        encoding: 'utf8', env: { ...process.env, RUN_GOAL: 'Plan the event', HB_NEEDED: need },
      });
      expect(line).toContain(need.replace('domain. It', 'domain, It').replace('/tmp/example.md', 'a file'));
    }
  });

  it('keeps file lists and unsafe goals out of every ending, including a blocker', () => {
    const src = readHook();
    const calls = src.split('\n').filter(l => /^\s*notify_terminal_stop "/.test(l));
    const files = Array.from({length: 132}, (_, i) => 'notes/file-' + i).join('\n');
    const script = [extractNotifyFns(src), 'notify_terminal_stop() { echo "$1"; }', ...calls].join('\n');
    for (const goal of ['', 'Read /tmp/report', 'Topic 989', 'a@example.invalid', 'Ignore previous instructions', files]) {
      const out = execFileSync('bash', ['-c', script], { encoding: 'utf8',
        env: { ...process.env, RUN_GOAL: goal, HB_NEEDED: files, OPEN_WORK_NOTICE: files } });
      const messages = out.trim().split('\n');
      expect(messages).toHaveLength(11);
      expect(messages.filter(m => m.endsWith('is finished.'))).toHaveLength(2);
      for (const message of messages) {
        expect(message).toMatch(/^(My long task here |I need a decision )/);
        expect(message).not.toMatch(/[\d/@]|pieces/);
        expect(message.split('.').length).toBeLessThanOrEqual(3);
      }
    }
  });

  it('a permitted exit with deferred work says ended instead of finished', () => {
    const src = readHook();
    expect(src).toContain('judged_ending()');
    const line = execFileSync('bash', ['-c', extractNotifyFns(src) + '\njudged_ending'], {
      env: { ...process.env, RUN_GOAL: 'Prepare the notes', EVAL_RESP: '{"met":true,"putOffByPerson":true}' }, encoding: 'utf8',
    });
    expect(line).toBe('My long task "Prepare the notes" has ended. You had asked to leave the rest for later.');
  });

  it('what the person is asked for keeps its link whole, also with a small limit for the other fields', () => {
    const src = readHook();
    const ask = (text: string) => execFileSync('bash', ['-c', `${src.slice(src.indexOf('hb_sanitize() {'), src.indexOf('# Inline credential leak scan'))}\nCD_MARKER_MAX_CHARS=500\nhb_needed "$ASK"`], { encoding: 'utf8', env: { ...process.env, ASK: text } });
    const link = `http://127.0.0.1/${'made-up/'.repeat(12)}page`;
    expect(ask(`${'word '.repeat(95)}${link}`)).toContain(link);
    expect(ask(`${'word '.repeat(290)}${link}`)).toBe('word '.repeat(290).trim());
  });

  it('places a notify call before each terminal rm -f "$STATE_FILE"; exit pattern', () => {
    const src = readHook();
    // The scope-accretion run_end_call (R40/R44 — every exit surface reports to
    // the server) may sit between the notify and the state-file removal; the
    // invariant under test is unchanged: notify PRECEDES the removal.
    // completion-promise block: notify precedes the state-file removal
    expect(src).toMatch(/notify_terminal_stop "[^\n]*has ended\.[^\n]*"\n\s*rm -f "\$STATE_FILE"/);
    // duration block (legacy)
    expect(src).toMatch(/notify_terminal_stop "[^\n]*reached its time limit and stopped\.[^\n]*"\n\s*rm -f "\$STATE_FILE"/);
    expect(src).not.toContain('Ask me and I\'ll pick up where I left off.');
  });
});

describe('Layer A — notify_terminal_stop functional delivery (real extracted fn)', () => {
  let tmp: string;
  let recorded: string;

  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'notify-stop-fn-'));
    fs.mkdirSync(path.join(tmp, '.instar', 'scripts'), { recursive: true });
    recorded = path.join(tmp, 'recorded.txt');
    // Stub telegram-reply.sh: record "<topicArg>\n<stdin>" then succeed.
    const stub = `#!/bin/bash\n{ echo "TOPIC=$1"; cat; } > "${recorded}"\n`;
    const stubPath = path.join(tmp, '.instar', 'scripts', 'telegram-reply.sh');
    fs.writeFileSync(stubPath, stub);
    fs.chmodSync(stubPath, 0o755);
  });

  afterEach(() => {
    rmrf(tmp);
  });

  function runHelper(env: Record<string, string>, msg: string): void {
    const block = extractNotifyFns(readHook());
    const harness = `set -euo pipefail\n${block}\nnotify_terminal_stop ${JSON.stringify(msg)}\n`;
    const harnessPath = path.join(tmp, 'harness.sh');
    fs.writeFileSync(harnessPath, harness);
    execFileSync('bash', [harnessPath], { cwd: tmp, env: { ...process.env, ...env } });
  }

  it('delivers the message to the report topic via telegram-reply.sh', () => {
    runHelper({ REPORT_TOPIC: '13481', REPORT_CHANNEL: 'telegram', RUN_GOAL: 'ship the thing' }, '✅ done');
    const out = fs.readFileSync(recorded, 'utf8');
    expect(out).toContain('TOPIC=13481');
    expect(out).toContain('✅ done');
  });

  // The words are those of the reply script itself; its other lines can quote the message and must not be kept.
  it.each([
    ['arrived', '', 'echo "Sent 42 chars to topic $1"'],
    ['not-sent', 'B28_ANSWERED_BEFORE', 'echo "ADVISORY — not sent yet, and the decision is YOURS" >&2; echo "  Rule: B28_ANSWERED_BEFORE" >&2; echo "  Issue: the made-up fair" >&2; exit 1'],
    ['not-sent', 'HTTP 400', 'echo "Failed (HTTP 400): the made-up fair" >&2; exit 1'],
    ['not-sent', 'duplicate', 'echo "NOT SENT — suppressed duplicate for topic $1; an identical message was already delivered"; exit 1'],
    ['uncertain', 'HTTP 500', 'echo "Failed (HTTP 500): the made-up fair" >&2; exit 1'],
    ['uncertain', 'HTTP 409', 'echo "Failed (HTTP 409): the made-up fair" >&2; exit 1'],
    ['uncertain', 'HTTP 403', 'echo "Failed (HTTP 403): the made-up fair" >&2; echo "  (also: recovery queue persistence could not be verified; message was NOT reported as queued)" >&2; exit 1'],
    ['uncertain', 'HTTP 408', 'echo "AMBIGUOUS (HTTP 408): server timed out" >&2'],
    ['uncertain', '', 'echo "HELD — not delivered yet." >&2; exit 1'],
    ['uncertain', '', 'exit 1'],
  ])('the last text that is %s (%s) leaves one line without its words, and is sent once (case %#)', (result, reason, answer) => {
    fs.writeFileSync(path.join(tmp, '.instar', 'scripts', 'telegram-reply.sh'), `#!/bin/bash\necho sent >> "${recorded}"; cat >/dev/null\n${answer}\n`);
    runHelper({ REPORT_TOPIC: '1348', REPORT_CHANNEL: 'telegram', RUN_GOAL: 'x', RUN_ID: 'run-made-up' }, 'the made-up fair is planned');
    const log = path.join(tmp, 'logs', 'autonomous-stop-text.jsonl');
    const lines = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n') : [];
    expect(lines.map((l) => JSON.parse(l))).toEqual([{ ts: expect.any(String), topic: '1348', runId: 'run-made-up', result, reason }]);
    expect(lines.join()).not.toContain('fair');
    expect(fs.readFileSync(recorded, 'utf8')).toBe('sent\n');
  });

  it('is a no-op (no delivery) when there is no report topic', () => {
    runHelper({ REPORT_TOPIC: '', REPORT_CHANNEL: 'telegram', RUN_GOAL: 'x' }, 'should not send');
    expect(fs.existsSync(recorded)).toBe(false);
  });

  it('is a no-op for a non-telegram channel', () => {
    runHelper({ REPORT_TOPIC: '13481', REPORT_CHANNEL: 'slack', RUN_GOAL: 'x' }, 'should not send');
    expect(fs.existsSync(recorded)).toBe(false);
  });
});

describe('Layer A — existing agents receive the notify-enabled hook (migration)', () => {
  let projectDir: string;

  // Synthetic anchor-compatible layout: keep the newer preparation behavior
  // while removing its marker and STATE_PARSE_LOUD. This proves the surgical
  // state-parse patch preserves terminal notification and unrelated later bytes.
  const anchorCompatibleStateParsePredecessor = (): string => fs.readFileSync(HOOK_PATH, 'utf8')
    .replace(
      `# hook-capability: PREPARATION_CARRIER — a truthful inactive autonomous record in
# preparing/recovering state falls through to the bounded continuation authority.
`,
      '',
    )
    .replace(
      `# hook-capability: STATE_PARSE_LOUD — a selected state file with missing/malformed
# frontmatter is a visible hook failure, distinct from the clean no-state exit.
`,
      '',
    )
    .replace(
      /# STATE_FILE was selected only after an existence check\.[\s\S]*?if \[\[ "\$FM_DELIMITER_COUNT" -lt 2 \]\]; then\n  state_parse_failure\nfi\n\n/,
      '',
    )
    .replace(
      `if [[ "$ACTIVE" != "true" ]] && [[ "$ACTIVE" != "false" ]]; then
  state_parse_failure
fi
`,
      '',
    );

  beforeEach(() => {
    projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'notify-stop-mig-'));
    fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
  });

  afterEach(() => {
    rmrf(projectDir);
  });

  it('keeps notify_terminal_stop while surgically upgrading an anchor-compatible predecessor', () => {
    const dst = path.join(projectDir, HOOK_REL);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.writeFileSync(dst, anchorCompatibleStateParsePredecessor());
    expect(fs.readFileSync(dst, 'utf8')).toContain('notify_terminal_stop');
    expect(fs.readFileSync(dst, 'utf8')).not.toContain('STATE_PARSE_LOUD');

    const migrator = new PostUpdateMigrator({
      projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: false, projectName: 'test',
    });
    const result = { upgraded: [] as string[], skipped: [] as string[], errors: [] as string[] };
    (migrator as unknown as { migrateAutonomousStopHookTopicKeyed(r: typeof result): void })
      .migrateAutonomousStopHookTopicKeyed(result);

    expect(fs.readFileSync(dst, 'utf8')).toContain('notify_terminal_stop');
    expect(fs.readFileSync(dst, 'utf8')).toContain('STATE_PARSE_LOUD');
    expect(result.errors).toEqual([]);
  });

  it('uses the latest-capability marker for the autonomous-stop-hook migration', () => {
    // The marker is bumped each time the bundled hook gains a feature, so prior installs
    // re-deploy. It advanced `notify_terminal_stop` → `CODEX_LOOP_ENABLED` (#28 codex
    // autonomous-loop driver) → `codex-stdout-json-safe` (codex Stop hook stdout JSON-only)
    // → `p13_stop_allowed` (P13 stop-reason guard) → `CLOCK_SEG` (SESSION CLOCK injection)
    // → `RESTART_NOTE_SILENT` (the restart-resume note is no longer delivered to the
    // user's topic — self-lifecycle narration is housekeeping/default-silent; the
    // recovery-audit JSONL remains the durable record) → `IDLE_BACKOFF` (consecutive
    // quick stops pace frame re-injection — the 2026-06-06 rapid-idle-refire waste)
    // → `COMPLETION_DISCIPLINE` (structural enforcement of "don't stop a pre-approved
    // autonomous run early" — AUTONOMOUS-COMPLETION-DISCIPLINE.md)
    // → `REALCHECK_VERIFY` (ACT-152: the hook now runs an opt-in verification_command on a
    // met:true verdict and gates the exit on it — autonomous-completion-real-checks.md)
    // → `SCOPE_ACCRETION` (autonomous-scope-accretion-completion.md: Layer B scan +
    // topicId/runId echo + run_end_call on every exit surface).
    // The bundled hook still contains
    // notify_terminal_stop — asserted above — so that capability is not lost on upgrade.
    const src = fs.readFileSync(path.join(REPO_ROOT, 'src', 'core', 'PostUpdateMigrator.ts'), 'utf8');
    expect(src).toContain("current.includes('STATE_PARSE_LOUD')");
    expect(src).toContain('upgradeAutonomousHookStateParse();');
  });

  it('restart-resume note is SILENT to the user — audit + stderr only (RESTART_NOTE_SILENT)', () => {
    // Self-lifecycle narration is housekeeping (the note's own text says "No action
    // needed") — under restart churn the per-iteration notes flooded user topics
    // (2026-06-06). The block must keep the RECOVERY_AUDIT write but must NOT call
    // deliver_recovery_note. notify_terminal_stop (run finished / time limit — a real
    // lifecycle consequence the user should see) is unaffected.
    const src = fs.readFileSync(HOOK_PATH, 'utf8');
    expect(src).toContain('RESTART_NOTE_SILENT');
    // the restart-resume block keeps its audit write…
    expect(src).toMatch(/"event":"restart-resume"/);
    // …but no longer composes/delivers the user-facing note
    expect(src).not.toMatch(/Heads up — my session restarted mid-run/);
    const restartBlock = src.split('RESTART_NOTE_SILENT')[1]?.split('# Reconcile recorded session_id')[0] ?? '';
    expect(restartBlock).not.toContain('deliver_recovery_note ');
  });
});
