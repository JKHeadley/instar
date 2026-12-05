/**
 * The report-text choke point (CMT-2507): scrubReportText + its single use at
 * the top of DegradationReporter.report() / reportStructured().
 *
 * Four markers stand for the four ways prompt/message text rides into a report:
 * the echoed command line (PROMPT), the child's stderr (STDERR), an Error.cause
 * (CAUSE) and a stack frame (STACK). None of them may reach any sink: console,
 * the in-memory list, degradations.json, the restart queue, the Remediator, a
 * self-healer, the feedback submission (title, description, context) or the
 * Telegram alert text.
 *
 * Pure in-process: no server, no CLI, no network. The reporter writes only to a
 * temp directory.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import util from 'node:util';
import {
  scrubReportText,
  REPORT_REASON_MAX_CHARS,
  COMMAND_TEXT_REMOVED,
  STACK_TEXT_REMOVED,
} from '../../src/monitoring/scrubReportText.js';
import { DegradationReporter, type NormalizedDegradationEvent } from '../../src/monitoring/DegradationReporter.js';
import { isStorageError } from '../../src/core/storageMachineName.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SessionManager } from '../../src/core/SessionManager.js';

const PROMPT = 'PROMPT_MARKER_7f3a';
const STDERR = 'STDERR_MARKER_91c2';
const CAUSE = 'CAUSE_MARKER_44be';
const STACK = 'STACK_MARKER_d05e';
const MARKERS = [PROMPT, STDERR, CAUSE, STACK];

/** A failed LLM CLI call shaped like Node's execFile error, with a cause and a stack. */
function cliFailure(): Error {
  const cause = new Error(`Command failed: helper --input "${CAUSE} the user's message"`);
  const e = new Error(
    `Command failed: claude -p "Summarize this for the user:\n${PROMPT} private words\nmore lines" --max-turns 1 --output-format json\n` +
      `stderr: ${STDERR} ENOENT could not open`,
    { cause },
  );
  e.stack = `Error: ${e.message}\n    at run (/srv/${STACK}/provider.js:10:5)\n    at async main (/srv/app.js:2:3)`;
  return e;
}

/** Every reason shape the ~400 call sites actually build. */
function reasonVariants(): Array<{ name: string; reason: string }> {
  const err = cliFailure();
  const stackOnly = new Error('plain failure with no command');
  stackOnly.stack = `Error: plain failure with no command\n    at run (/srv/${STACK}/x.js:1:2)\n    at next (/srv/y.js:3:4)`;
  const causeOnly = new Error(`Command failed: tool --text ${CAUSE}`);
  return [
    { name: 'message', reason: `LLM call failed: ${err.message}` },
    { name: 'String(err)', reason: String(err) },
    { name: 'stack', reason: err.stack ?? '' },
    { name: 'inspect (stack + cause)', reason: util.inspect(err) },
    { name: 'cause appended', reason: `judge failed; cause: ${String(causeOnly)}` },
    { name: 'stack only', reason: stackOnly.stack ?? '' },
    { name: 'stderr after a fixed exit form', reason: `Command failed (exit code 1): claude -p ${PROMPT}\n${STDERR}` },
  ];
}

function expectClean(label: string, text: string): void {
  for (const m of MARKERS) expect(text, `${label} leaked ${m}`).not.toContain(m);
}

const flush = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0)); };

// ─────────────────────────────────────────────────────────────────────────────
describe('scrubReportText (pure)', () => {
  it('returns ordinary short reasons byte for byte', () => {
    const ordinary = [
      'Primary failed because of X',
      'better-sqlite3 failed to load',
      'SQLITE_CORRUPT: database disk image is malformed',
      'NODE_MODULE_VERSION 127 mismatch detected',
      'vault key feedback_inbox_blob_token unreadable and env FEEDBACK_INBOX_BLOB_TOKEN unset',
      'The relay sent an error (code banned).',
      'Command failed (exit code 1, signal SIGTERM)',
      'PromptGate: cli-exit',
      'two\nlines, with “quotes” and émoji ✓',
      'token-burn: job::nightly consumed 41.2% of 24h spend (threshold 30%)',
      '',
      'x'.repeat(REPORT_REASON_MAX_CHARS),
    ];
    for (const s of ordinary) {
      const r = scrubReportText(s);
      expect(r.text, JSON.stringify(s)).toBe(s);
      expect(r.changed).toBe(false);
    }
  });

  it('cuts everything after "Command failed:", across many lines', () => {
    const r = scrubReportText(`Gate failed: Command failed: claude -p "a\n${PROMPT}\nb" --max-turns 1\n${STDERR}`);
    expect(r.command).toBe(true);
    expect(r.text.startsWith('Gate failed: Command failed: [')).toBe(true);
    expect(r.text).toContain(COMMAND_TEXT_REMOVED);
    expectClean('cut', r.text);
    expect(r.text).not.toContain('max-turns');
  });

  it('cuts stack frames and an inspected cause', () => {
    for (const v of reasonVariants()) {
      const r = scrubReportText(v.reason);
      expectClean(v.name, r.text);
      expect(r.text.length, v.name).toBeLessThanOrEqual(REPORT_REASON_MAX_CHARS);
      expect(r.changed, v.name).toBe(true);
    }
    const stackOnly = scrubReportText(`Error: boom\n    at f (/srv/${STACK}/a.js:1:2)`);
    expect(stackOnly.stack).toBe(true);
    expect(stackOnly.text).toBe(`Error: boom [${STACK_TEXT_REMOVED}]`);
  });

  it('removes credentials from what is left', () => {
    const r = scrubReportText(`push failed with ghp_${'A'.repeat(36)} in the remote`);
    expect(r.text).not.toContain('ghp_AAAA');
    expect(r.text).toContain('[REDACTED:github-token]');
    expect(r.credentials).toBe(1);
  });

  it('caps at 300 characters by cutting the head, keeping the fixed classes', () => {
    const long = `${'w'.repeat(1000)} Command failed: tool ${PROMPT}\nENOENT exit code 2`;
    const r = scrubReportText(long);
    expect(r.text.length).toBeLessThanOrEqual(REPORT_REASON_MAX_CHARS);
    expect(r.capped).toBe(true);
    expect(r.text).toContain('kept: ENOENT, exit code 2');
    expect(r.text).not.toContain(PROMPT);
    const plainLong = scrubReportText('y'.repeat(REPORT_REASON_MAX_CHARS + 1));
    expect(plainLong.text.length).toBe(REPORT_REASON_MAX_CHARS);
    expect(plainLong.text.endsWith('…')).toBe(true);
  });

  it('cuts the head first: a long fixed label with a huge head keeps every kept phrase', () => {
    const label = 'Command failed (exit code 1, signal SIGTERM, killed, code ABCDEFGHIJKLMNOPQRSTUVWXYZABC, code BCDEFGHIJKLMNOPQRSTUVWXYZABCD)';
    const r = scrubReportText(`${'w'.repeat(5000)} ${label}: tool ${PROMPT}\nENOENT exit code 2 SQLITE_BUSY`);
    expect(r.text.length).toBeLessThanOrEqual(REPORT_REASON_MAX_CHARS);
    expect(r.text.endsWith(`${label}: [${COMMAND_TEXT_REMOVED}; kept: ENOENT, exit code 2, SQLITE_BUSY]`)).toBe(true);
    expect(r.text.startsWith('www')).toBe(true);
    expect(r.text).toContain('…');
    expectClean('long label', r.text);
  });

  it('when the fixed suffix alone exceeds the cap, kept phrases are dropped whole and the result still fits', () => {
    const codes6 = ['A', 'B', 'C', 'D', 'E', 'F'].map((c) => `code ${c}${'X'.repeat(28)}`).join(', ');
    const codes7 = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((c) => `code ${c}${'X'.repeat(29)}`).join(', ');
    const labels = [
      // 265 chars: label fits, the kept list does not -> kept phrases dropped whole.
      `Command failed with exit code 12345 (exit code 1, ${codes6})`,
      // ~296 chars: even the label plus "[command text removed]" is over 300 -> label shortened.
      `Command failed with exit code -12345 (${codes7})`,
    ];
    for (const label of labels) {
      const r = scrubReportText(`${'w'.repeat(5000)} ${label}: tool ${PROMPT}\nENOENT exit code 2 SQLITE_BUSY`);
      expect(r.text.length, label).toBeLessThanOrEqual(REPORT_REASON_MAX_CHARS);
      expectClean('oversized label', r.text);
      expect(r.text).toContain(`[${COMMAND_TEXT_REMOVED}`);
      const kept = /kept: ([^\]]*)\]$/.exec(r.text);
      for (const phrase of kept ? kept[1].split(', ') : []) {
        expect(['ENOENT', 'exit code 2', 'SQLITE_BUSY']).toContain(phrase);
      }
      expect(scrubReportText(r.text).text).toBe(r.text);
    }
  });

  it('covers the execa marker forms and spacing variants', () => {
    const cases: Array<[string, string]> = [
      [`Command failed with ENOENT: tool ${PROMPT}`, `Command failed with ENOENT: [${COMMAND_TEXT_REMOVED}]`],
      [`Command was killed with SIGTERM (Terminated): tool ${PROMPT}`, `Command was killed with SIGTERM (Terminated): [${COMMAND_TEXT_REMOVED}]`],
      [`Command timed out after 5000 milliseconds: tool ${PROMPT}`, `Command timed out after 5000 milliseconds: [${COMMAND_TEXT_REMOVED}]`],
      [`Command  failed: tool ${PROMPT}`, `Command  failed: [${COMMAND_TEXT_REMOVED}]`],
      [`Command failed: tool ${PROMPT}`, `Command failed: [${COMMAND_TEXT_REMOVED}]`],
      [`command failed : tool ${PROMPT}`, `command failed: [${COMMAND_TEXT_REMOVED}]`],
    ];
    for (const [input, want] of cases) {
      const r = scrubReportText(input);
      expect(r.text, input).toBe(want);
      expect(r.command, input).toBe(true);
    }
  });

  describe('linear time on hostile input (runs synchronously on every report)', () => {
    const BUDGET_MS = 50;
    const hostile: Array<[string, string]> = [
      ['review case: overlapping code/killed items', 'Command failed (' + 'code ABkilledkilledkilled'.repeat(13)],
      ['same, longer', 'Command failed (' + 'code ABkilledkilledkilled'.repeat(800)],
      ['valid items without a closing paren', 'Command failed (' + 'exit code 1, killed, '.repeat(1000)],
      ['repeated "Command failed (" prefixes', 'Command failed ('.repeat(1300)],
      ['repeated markers', `Command failed: ${PROMPT} `.repeat(800)],
      ['20,000 chars of keep-list words', 'Command failed: x ' + 'ENOENT exit code 1 SQLITE_BUSY auth: expired '.repeat(500)],
      ['long run of one token', 'Command failed (code ' + 'A'.repeat(20_000)],
      ['spaces between marker words', 'Command' + '  '.repeat(10_000) + 'failed:'],
      ['stack-frame lookalikes', '\n    at '.repeat(2500) + 'x'],
      ['frame with a long digit run', '\n    at a:' + '1'.repeat(19_000)],
      ['killed-with paren never closed', 'Command was killed with SIGTERM (' + 'a '.repeat(10_000)],
      ['whitespace before a frame', 'x' + ' '.repeat(19_000) + '\n  at f (a.js:1:2)'],
      ['class labels', 'Command failed: ' + 'class=:= cli-exit '.repeat(1000)],
    ];
    for (const [name, input] of hostile) {
      it(name, () => {
        const t0 = performance.now();
        const r = scrubReportText(input);
        const ms = performance.now() - t0;
        expect(r.text.length).toBeLessThanOrEqual(REPORT_REASON_MAX_CHARS);
        expect(ms, `${name} took ${ms.toFixed(1)} ms`).toBeLessThan(BUDGET_MS);
      });
    }
  });

  it('is idempotent', () => {
    for (const v of reasonVariants()) {
      const once = scrubReportText(v.reason).text;
      expect(scrubReportText(once).text, v.name).toBe(once);
      expect(scrubReportText(once).changed, v.name).toBe(false);
    }
  });

  it('never throws on odd input', () => {
    const hostile = { toString() { throw new Error('nope'); } };
    expect(scrubReportText(hostile).text).toBe('');
    expect(scrubReportText(undefined).text).toBe('');
    expect(scrubReportText(42).text).toBe('42');
    expect(scrubReportText('z'.repeat(2_000_000)).text.length).toBeLessThanOrEqual(REPORT_REASON_MAX_CHARS);
  });

  describe('fixed cause class retention — both directions', () => {
    it('KEEPS a fixed class the caller supplied before the marker, byte for byte', () => {
      expect(scrubReportText('Claude CLI error: Command failed (exit code 1, signal SIGTERM, killed)').text)
        .toBe('Claude CLI error: Command failed (exit code 1, signal SIGTERM, killed)');
      const r = scrubReportText(`PromptGate failed (cli-exit): Command failed: claude -p ${PROMPT}`);
      expect(r.text.startsWith('PromptGate failed (cli-exit): Command failed: [')).toBe(true);
    });

    it('KEEPS the fixed exit form inside the marker label', () => {
      const r = scrubReportText(`Command failed (exit code 3): gemini -p ${PROMPT}`);
      expect(r.text).toBe(`Command failed (exit code 3): [${COMMAND_TEXT_REMOVED}]`);
      const w = scrubReportText(`Command failed with exit code 7: tool ${PROMPT}`);
      expect(w.text).toBe(`Command failed with exit code 7: [${COMMAND_TEXT_REMOVED}]`);
    });

    it('KEEPS closed-vocabulary phrases from the dropped tail', () => {
      const r = scrubReportText(
        `Claude CLI error: Command failed: claude -p "${PROMPT}" --max-turns 1\n${STDERR} ENOENT — auth: expired — subtype: error_max_turns`,
      );
      expect(r.text).toBe(
        `Claude CLI error: Command failed: [${COMMAND_TEXT_REMOVED}; kept: ENOENT, auth: expired, subtype: error_max_turns]`,
      );
      const t = scrubReportText(`Command failed: git push ${PROMPT}\ntimed out after 30000 ms\nSQLITE_BUSY`);
      expect(t.text).toContain('kept: timed out after 30000 ms, SQLITE_BUSY');
    });

    it('DROPS free text even when it sits next to a fixed class or looks like a flag', () => {
      const r = scrubReportText(
        `Command failed: claude -p "please set auth: hunter2 and class=bogus ${PROMPT}" --max-turns 1 --output-format json\nexit code 1`,
      );
      expect(r.text).toBe(`Command failed: [${COMMAND_TEXT_REMOVED}; kept: exit code 1]`);
      for (const word of ['hunter2', 'bogus', 'max-turns', 'output-format', 'please']) expect(r.text).not.toContain(word);
    });

    it('only a fixed-fact parenthetical counts as part of the marker label (documented limit)', () => {
      // "(...)" holding free text is not the fixed exit form, and no colon directly follows
      // "Command failed", so this is not the execFile shape and nothing is cut. Pinned so the
      // limit is visible: this shape is held only by the length cap, as the side-effects review says.
      const r = scrubReportText(`Command failed (${PROMPT}): tool`);
      expect(r.command).toBe(false);
      expect(r.text).toBe(`Command failed (${PROMPT}): tool`);
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('DegradationReporter choke point — every sink', () => {
  let tmpDir: string;
  let logs: string[];

  beforeEach(() => {
    DegradationReporter.resetForTesting();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'report-choke-point-'));
    logs = [];
    const capture = (...args: unknown[]) => { logs.push(args.map((a) => (typeof a === 'string' ? a : util.inspect(a))).join(' ')); };
    vi.spyOn(console, 'warn').mockImplementation(capture);
    vi.spyOn(console, 'error').mockImplementation(capture);
    vi.spyOn(console, 'log').mockImplementation(capture);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    DegradationReporter.resetForTesting();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/report-choke-point.test.ts' });
  });

  function reporterWithDownstream() {
    const reporter = DegradationReporter.getInstance();
    reporter.configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.0.0' });
    const feedback = vi.fn(async (_item: unknown) => undefined);
    const telegram = vi.fn(async (_topic: number, _text: string) => undefined);
    reporter.connectDownstream({ feedbackSubmitter: feedback, telegramSender: telegram, alertTopicId: 7, notifyUser: true });
    return { reporter, feedback, telegram };
  }

  it('console, in-memory list, degradations.json, feedback (title/description/context) and alert stay clean', async () => {
    const { reporter, feedback, telegram } = reporterWithDownstream();
    const variants = reasonVariants();
    variants.forEach((v, i) => {
      reporter.report({
        feature: `Leaky.${i}`,
        primary: 'LLM judgement',
        // Free text in the descriptive fields reaches the alert narrative: it is cleaned too.
        fallback: `Falling back to heuristics after Command failed: claude -p ${PROMPT}`,
        reason: v.reason,
        impact: `Some judgements are heuristic. ${String(new Error(`Command failed: x ${PROMPT}`))}`,
      });
    });
    await flush();

    expect(feedback).toHaveBeenCalledTimes(variants.length);
    expect(telegram).toHaveBeenCalledTimes(variants.length);

    // Console sink.
    expectClean('console', logs.join('\n'));
    // In-memory list (served by /health/degradations).
    expectClean('getEvents', JSON.stringify(reporter.getEvents()));
    // Persisted file.
    expectClean('degradations.json', fs.readFileSync(path.join(tmpDir, 'degradations.json'), 'utf-8'));
    // Feedback submission: title, description and the context JSON.
    for (const [item] of feedback.mock.calls) {
      const { title, description, context } = item as { title: string; description: string; context: string };
      expectClean('feedback.title', title);
      expectClean('feedback.description', description);
      expectClean('feedback.context', context);
    }
    // Alert text.
    for (const [, text] of telegram.mock.calls) expectClean('telegram', text);
  });

  it('deduplicates held-replay failures without reporting the conversation identifier', async () => {
    const { reporter, feedback, telegram } = reporterWithDownstream();
    const session = Object.create(SessionManager.prototype) as SessionManager;
    const seen = new Set<string>();
    Object.assign(session, { agyReplayUnrecordedReported: seen });
    const key = 'slack:SYNTHETIC_CHANNEL_42:SYNTHETIC_THREAD_19';
    const error = Object.assign(new Error('SYNTHETIC_REPLAY_ERROR'), { code: 'EACCES' });

    session['reportAgyReplayUnrecorded'](key, error);
    session['reportAgyReplayUnrecorded'](key, error);
    await flush();

    expect([...seen]).toEqual([key]);
    expect(feedback).toHaveBeenCalledTimes(1);
    expect(telegram).toHaveBeenCalledTimes(1);
    const reportText = JSON.stringify(reporter.getEvents());
    expect(reportText).toContain('antigravity.held-replay-unrecorded');
    expect(reportText).toContain('errno EACCES');
    const outbound = JSON.stringify([reportText, logs, feedback.mock.calls, telegram.mock.calls]);
    expect(outbound).not.toContain('SYNTHETIC_CHANNEL_42');
    expect(outbound).not.toContain('SYNTHETIC_THREAD_19');
    expect(outbound).not.toContain('SYNTHETIC_REPLAY_ERROR');
  });

  it('Remediator dispatch and the restart queue on disk stay clean', async () => {
    const reporter = DegradationReporter.getInstance();
    reporter.configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.0.0' });
    const dispatch = vi.fn(async (_e: NormalizedDegradationEvent) => undefined);
    reporter.setRemediator({ dispatch });
    for (const v of reasonVariants()) {
      reporter.report({ feature: 'Leaky.remediate', primary: 'p', fallback: 'f', reason: v.reason, impact: 'i' });
    }
    expectClean('dispatch', JSON.stringify(dispatch.mock.calls));

    reporter._setRestartPending(true);
    for (const v of reasonVariants()) {
      reporter.report({ feature: 'Leaky.queued', primary: 'p', fallback: 'f', reason: v.reason, impact: 'i' });
    }
    const queueFile = path.join(tmpDir, 'remediation', 'degradations-queue.jsonl');
    expectClean('restart queue', fs.readFileSync(queueFile, 'utf-8'));
    reporter._setRestartPending(false);
    await flush();
    expectClean('dispatch after replay', JSON.stringify(dispatch.mock.calls));
    expectClean('console', logs.join('\n'));
  });

  it('the structured path cleans reason.full, reason.redacted and a carried legacy payload', async () => {
    const { reporter, feedback } = reporterWithDownstream();
    const dispatch = vi.fn(async (_e: NormalizedDegradationEvent) => undefined);
    reporter.setRemediator({ dispatch });
    const raw = util.inspect(cliFailure());
    const structured: NormalizedDegradationEvent = {
      subsystem: 'structured.leaky', errorCode: 'LEGACY_DEGRADATION', provenance: 'free-text',
      reason: { full: raw, redacted: raw }, timestamp: new Date().toISOString(), monotonicTs: 1,
      legacy: {
        feature: 'structured.leaky', primary: 'p', fallback: 'f', reason: raw, impact: 'i',
        timestamp: new Date().toISOString(), reported: false, alerted: false,
      },
    };
    reporter.reportStructured(structured);
    expectClean('structured dispatch', JSON.stringify(dispatch.mock.calls));

    reporter._setRestartPending(true);
    reporter.reportStructured(structured);
    expectClean('structured queue', fs.readFileSync(path.join(tmpDir, 'remediation', 'degradations-queue.jsonl'), 'utf-8'));
    // Replay with no Remediator: the legacy payload goes to the feedback path.
    reporter.setRemediator(null);
    reporter._setRestartPending(false);
    await flush();
    expect(feedback).toHaveBeenCalled();
    expectClean('structured → feedback', JSON.stringify(feedback.mock.calls));
    expectClean('console', logs.join('\n'));
  });

  it('a raw queue file written before the choke point is cleaned on replay', async () => {
    const { reporter, feedback } = reporterWithDownstream();
    const raw = `LLM call failed: ${cliFailure().message}\n    at run (/srv/${STACK}/a.js:1:2)`;
    const legacyEvent: NormalizedDegradationEvent = {
      subsystem: 'old.build', errorCode: 'LEGACY_DEGRADATION', provenance: 'free-text',
      reason: { full: raw, redacted: raw }, timestamp: new Date().toISOString(), monotonicTs: 1,
      legacy: { feature: 'old.build', primary: 'p', fallback: 'f', reason: raw, impact: 'i', timestamp: new Date().toISOString(), reported: false, alerted: false },
    };
    const queueFile = path.join(tmpDir, 'remediation', 'degradations-queue.jsonl');
    fs.mkdirSync(path.dirname(queueFile), { recursive: true });
    fs.writeFileSync(queueFile, `${JSON.stringify(legacyEvent)}\n`);
    reporter._setRestartPending(true);
    reporter._setRestartPending(false);
    await flush();
    expect(feedback).toHaveBeenCalledTimes(1);
    expectClean('replayed feedback', JSON.stringify(feedback.mock.calls));
  });

  it('a registered self-healer receives the cleaned event', async () => {
    const { reporter } = reporterWithDownstream();
    const healer = vi.fn(async () => true);
    reporter.registerHealer('Leaky.heal', healer);
    reporter.report({ feature: 'Leaky.heal', primary: 'p', fallback: 'f', reason: util.inspect(cliFailure()), impact: 'i' });
    await flush();
    expect(healer).toHaveBeenCalledTimes(1);
    expectClean('healer event', JSON.stringify(healer.mock.calls));
  });

  it('error text the reporter itself logs (feedback failure, healer throw) is cleaned', async () => {
    const reporter = DegradationReporter.getInstance();
    reporter.configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.0.0' });
    reporter.registerHealer('Leaky.errs', async () => { throw cliFailure(); });
    reporter.connectDownstream({
      feedbackSubmitter: async () => { throw cliFailure(); },
      telegramSender: async () => undefined,
      alertTopicId: 7,
      notifyUser: true,
    });
    reporter.report({ feature: 'Leaky.errs', primary: 'p', fallback: 'f', reason: 'r', impact: 'i' });
    await flush();
    expect(logs.join('\n')).toContain('Failed to submit feedback');
    expect(logs.join('\n')).toContain('self-healer threw');
    expectClean('reporter error logs', logs.join('\n'));
  });

  it('storage-error naming and errorCode extraction still see what they need', () => {
    const reporter = DegradationReporter.getInstance();
    reporter.configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.0.0' });
    reporter.report({
      feature: 'SqliteWriter',
      primary: 'write rows', fallback: 'keep in memory', impact: 'rows held in memory',
      reason: `sync failed: Command failed: sqlite3 db.sqlite "insert ${PROMPT}"\nError: SQLITE_BUSY: database is locked`,
    });
    const stored = reporter.getEvents()[0].reason;
    expect(stored).not.toContain(PROMPT);
    expect(stored).toContain('SQLITE_BUSY');
    expect(isStorageError(stored)).toBe(true);
    // Named with this machine, as before the choke point (nameStorageError prefixes "<machine>: ").
    expect(stored).toMatch(/^.+: sync failed: Command failed: \[/);
    expect(reporter._normalize(reporter.getEvents()[0]).errorCode).toBe('SQLITE_BUSY');
  });

  it('an ordinary reason reaches every sink unchanged and is not counted', async () => {
    const { reporter, feedback } = reporterWithDownstream();
    const reason = 'better-sqlite3 failed to load (NODE_MODULE_VERSION 127)';
    reporter.report({ feature: 'Ordinary', primary: 'p', fallback: 'f', reason, impact: 'i' });
    await flush();
    expect(reporter.getEvents()[0].reason).toBe(reason);
    const persisted = JSON.parse(fs.readFileSync(path.join(tmpDir, 'degradations.json'), 'utf-8')) as Array<{ reason: string }>;
    expect(persisted[0].reason).toBe(reason);
    const item = feedback.mock.calls[0][0] as { title: string; context: string };
    expect(item.title).toBe(`[DEGRADATION] Ordinary: ${reason}`);
    expect(JSON.parse(item.context).reason).toBe(reason);
    expect(reporter.getScrubStats()).toEqual({ total: 0, byFeature: [] });
  });

  it('counts each cleaned report per feature, by kind, so a leaking call site is visible', () => {
    const reporter = DegradationReporter.getInstance();
    reporter.configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.0.0' });
    const leak = (feature: string, reason: string) => reporter.report({ feature, primary: 'p', fallback: 'f', reason, impact: 'i' });
    leak('Gate.A', `x: Command failed: claude -p ${PROMPT}`);
    leak('Gate.A', `x: Command failed: claude -p ${PROMPT}`);
    leak('Gate.B', `Error: y\n    at f (/srv/${STACK}/a.js:1:2)`);
    leak('Gate.C', `token in ghp_${'B'.repeat(36)}`);
    leak('Gate.D', 'q'.repeat(400));
    leak('Gate.E', 'nothing to clean');
    const stats = reporter.getScrubStats();
    expect(stats.total).toBe(5);
    const by = Object.fromEntries(stats.byFeature.map((r) => [r.feature, r]));
    expect(by['Gate.A']).toMatchObject({ total: 2, command: 2, stack: 0, credential: 0, capped: 0 });
    expect(by['Gate.B']).toMatchObject({ total: 1, stack: 1 });
    expect(by['Gate.C']).toMatchObject({ total: 1, credential: 1 });
    expect(by['Gate.D']).toMatchObject({ total: 1, capped: 1 });
    expect(by['Gate.E']).toBeUndefined();
    expect(JSON.stringify(stats)).not.toContain(PROMPT);
  });

  it('degradationsResponse() (the /health/degradations body) carries the counts, and the route serves it (wiring)', () => {
    const reporter = DegradationReporter.getInstance();
    reporter.configure({ stateDir: tmpDir, agentName: 'test-agent', instarVersion: '0.0.0' });
    reporter.report({ feature: 'Gate.W', primary: 'p', fallback: 'f', reason: `x: Command failed: claude -p ${PROMPT}`, impact: 'i' });
    const body = reporter.degradationsResponse();
    expect(body.total).toBe(1);
    expect(body.scrubbed).toMatchObject({ total: 1, byFeature: [expect.objectContaining({ feature: 'Gate.W', command: 1 })] });
    expectClean('route body', JSON.stringify(body));
    // The real route returns exactly this body (HTTP-level check: tests/unit/health-degradations-scrubbed-route.test.ts).
    const routes = fs.readFileSync(path.resolve(__dirname, '../../src/server/routes.ts'), 'utf-8');
    const at = routes.indexOf("router.get('/health/degradations',");
    expect(at).toBeGreaterThan(-1);
    expect(routes.slice(at, at + 400)).toContain('DegradationReporter.getInstance().degradationsResponse()');
  });
});
