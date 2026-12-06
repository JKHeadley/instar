/**
 * safeErrorDetail — describe a failed subprocess or provider call WITHOUT any text the
 * subprocess or provider could have echoed.
 *
 * Why this exists: a failed `execFile`/`execFileSync` call's message is
 * "Command failed: <the whole command line>\n<stderr>". For tmux `send-keys -l` that command
 * line IS the prompt or the user's message; for `codex exec` the prompt is a positional
 * argument. Copying `err.message` (or `err.stderr`, `err.stdout`, `err.cmd`, `err.cause`) into a
 * console line or a DegradationReporter report sent prompt text, conversation excerpts and local
 * paths off the machine in feedback reports (151 reports from the interactive pool alone).
 *
 * What survives here is only structured values: the fixed error class from
 * `classifyLlmError` (a closed set), the numeric exit code, a signal name, a Node errno code
 * (`ENOENT`, `ETIMEDOUT`, ...) and a timed-out flag. Each value is shape-checked so a hostile or
 * odd error object can never smuggle free text through one of these fields.
 *
 * Pure and total: it never throws.
 */

import { classifyLlmError, type LlmErrorClass } from './llmErrorClass.js';

export interface SafeErrorDetail {
  /** Fixed label from the closed set in llmErrorClass.ts. */
  errorClass: LlmErrorClass;
  /** Numeric process exit code, when the failure carried one. */
  exitCode: number | null;
  /** Signal name (`SIGTERM`, `SIGKILL`, ...), when the process was signalled. */
  signal: string | null;
  /** Node errno-style code (`ENOENT`, `ETIMEDOUT`, `E2BIG`, ...), when present. */
  errno: string | null;
  /** True when the failure was a timeout (killed by the exec timeout, or a timeout class). */
  timedOut: boolean;
}

const SIGNAL_RE = /^SIG[A-Z0-9]{1,12}$/;
const ERRNO_RE = /^E[A-Z0-9_]{1,30}$/;
const MAX_CAUSE_DEPTH = 4;

function readField(obj: unknown, key: string): unknown {
  try {
    if (obj === null || typeof obj !== 'object') return undefined;
    return (obj as Record<string, unknown>)[key];
  } catch {
    // @silent-fallback-ok: a hostile getter must not make a failure description throw.
    return undefined;
  }
}

/**
 * What classifyLlmError should read. A raw exec failure's message repeats the whole command line,
 * and classifyLlmError ignores it only up to the first newline, so a multi-line prompt could still
 * steer the label. For such an error, classify a stand-in that keeps the structured fields and
 * stderr (where a CLI says why it failed) but not the command line. Every other error is
 * classified as is, so labels for provider errors are exactly what classifyLlmError gives today.
 */
function classificationTarget(err: unknown): unknown {
  const message = readField(err, 'message');
  if (typeof message !== 'string' || !message.startsWith('Command failed:')) return err;
  const stderrRaw = readField(err, 'stderr');
  const stderr = typeof stderrRaw === 'string'
    ? stderrRaw
    : Buffer.isBuffer(stderrRaw) ? stderrRaw.toString('utf-8') : '';
  const standIn = new Error(`Command failed:\n${stderr}`) as Error & Record<string, unknown>;
  standIn.killed = readField(err, 'killed');
  standIn.signal = readField(err, 'signal');
  standIn.code = readField(err, 'code');
  const name = readField(err, 'name');
  if (typeof name === 'string') standIn.name = name;
  return standIn;
}

/** Structured, content-free description of `err` (and its `cause` chain). */
export function safeErrorDetail(err: unknown): SafeErrorDetail {
  let exitCode: number | null = null;
  let signal: string | null = null;
  let errno: string | null = null;
  let killed = false;
  let node: unknown = err;
  for (let depth = 0; depth < MAX_CAUSE_DEPTH && node !== null && typeof node === 'object'; depth++) {
    const code = readField(node, 'code');
    const status = readField(node, 'status');
    const sig = readField(node, 'signal');
    if (exitCode === null && typeof code === 'number' && Number.isInteger(code)) exitCode = code;
    if (exitCode === null && typeof status === 'number' && Number.isInteger(status)) exitCode = status;
    if (errno === null && typeof code === 'string' && ERRNO_RE.test(code)) errno = code;
    if (signal === null && typeof sig === 'string' && SIGNAL_RE.test(sig)) signal = sig;
    if (readField(node, 'killed') === true) killed = true;
    node = readField(node, 'cause');
  }
  const errorClass = classifyLlmError(classificationTarget(err));
  return {
    errorClass,
    exitCode,
    signal,
    errno,
    timedOut: killed || errno === 'ETIMEDOUT' || errorClass === 'timeout',
  };
}

/** A closed classification without provider-controlled fields, even if inspection throws. */
export function safeFailureClass(err: unknown): LlmErrorClass {
  try {
    return safeErrorDetail(err).errorClass;
  } catch {
    // @silent-fallback-ok: a secondary diagnostic failure must preserve the caller's original fallback.
    return 'other';
  }
}

/** One-line rendering of a SafeErrorDetail. Contains only fixed tokens and numbers. */
export function formatSafeErrorDetail(d: SafeErrorDetail): string {
  const parts = [`class ${d.errorClass}`];
  if (d.exitCode !== null) parts.push(`exit code ${d.exitCode}`);
  if (d.signal !== null) parts.push(`signal ${d.signal}`);
  if (d.errno !== null) parts.push(`errno ${d.errno}`);
  if (d.timedOut) parts.push('timed out');
  return parts.join(', ');
}

/**
 * Only the exit values, as " (exit code 1, signal SIGTERM, ...)" or "" when there are none.
 * Carries no error class: used where the result is itself read by a classifier.
 */
export function formatExitValues(d: SafeErrorDetail): string {
  const parts: string[] = [];
  if (d.exitCode !== null) parts.push(`exit code ${d.exitCode}`);
  if (d.signal !== null) parts.push(`signal ${d.signal}`);
  if (d.errno !== null) parts.push(`errno ${d.errno}`);
  if (d.timedOut) parts.push('timed out');
  return parts.length ? ` (${parts.join(', ')})` : '';
}

/** Shorthand: `formatSafeErrorDetail(safeErrorDetail(err))`. */
export function describeFailureSafely(err: unknown): string {
  try {
    return formatSafeErrorDetail(safeErrorDetail(err));
  } catch {
    // @silent-fallback-ok: describing a failure must never throw into the failure path it describes.
    return 'class other';
  }
}

/**
 * A fixed label for why a tmux command failed, read from its stderr. The stderr is read here
 * and never returned: only one of these labels leaves this function.
 *
 * - `target-gone`  — tmux could not find the session/pane/window, or no tmux server runs
 *                    (the pane's process exited and tmux closed the session).
 * - `too-long`     — tmux refused the command as too long (the argv ceiling).
 * - `timed-out`    — the exec timeout killed tmux.
 * - `spawn-failed` — tmux itself could not be started (ENOENT, EACCES, E2BIG ...).
 * - `tmux-error`   — anything else.
 */
export type TmuxFailureKind = 'target-gone' | 'too-long' | 'timed-out' | 'spawn-failed' | 'tmux-error';

export function classifyTmuxFailure(err: unknown): TmuxFailureKind {
  try {
    const stderrRaw = readField(err, 'stderr');
    const stderr = typeof stderrRaw === 'string'
      ? stderrRaw
      : Buffer.isBuffer(stderrRaw) ? stderrRaw.toString('utf-8') : '';
    if (/can't find (?:session|pane|window)|no server running|session not found|no such (?:session|pane|window)|error connecting to/i.test(stderr)) return 'target-gone';
    if (/command too long|too long/i.test(stderr)) return 'too-long';
    if (readField(err, 'killed') === true) return 'timed-out';
    const code = readField(err, 'code');
    if (code === 'ETIMEDOUT') return 'timed-out';
    if (typeof code === 'string' && ERRNO_RE.test(code)) return 'spawn-failed';
    return 'tmux-error';
  } catch {
    // @silent-fallback-ok: a failure label must never throw into the failure path it labels.
    return 'tmux-error';
  }
}

/**
 * Fixed phrase for a TmuxFailureKind. The phrases keep the words the existing readers key on:
 * "command too long" for LlmCircuitBreaker.classifyTripCause's argv-ceiling narration, "timed out"
 * for classifyLlmError's timeout label, and "tmux" for the transport-failure narration.
 */
export function describeTmuxFailure(kind: TmuxFailureKind): string {
  switch (kind) {
    case 'target-gone': return 'tmux session not found';
    case 'too-long': return 'tmux command too long';
    case 'timed-out': return 'tmux timed out';
    case 'spawn-failed': return 'tmux could not start';
    default: return 'tmux error';
  }
}

/**
 * The execFile/execFileSync "Command failed: <command line>\n<stderr>" message with the command
 * line and stderr removed, keeping only the exit code / signal / killed flag. A message that is
 * not an exec failure is returned unchanged (it carries no command line). Same contract as
 * ClaudeCliIntelligenceProvider.describeExecFailure, shared here for the other CLI providers.
 */
export function execFailureWithoutCommand(error: { message?: unknown; code?: unknown; signal?: unknown; killed?: unknown }): string {
  const message = typeof error.message === 'string' ? error.message : '';
  if (!message.startsWith('Command failed:')) return message;
  const parts: string[] = [];
  if (typeof error.code === 'number' || (typeof error.code === 'string' && ERRNO_RE.test(error.code))) parts.push(`exit code ${error.code}`);
  if (typeof error.signal === 'string' && SIGNAL_RE.test(error.signal)) parts.push(`signal ${error.signal}`);
  if (error.killed === true) parts.push('killed');
  return `Command failed${parts.length ? ` (${parts.join(', ')})` : ''}`;
}
