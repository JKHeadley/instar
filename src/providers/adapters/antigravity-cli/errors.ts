/**
 * Failure classification for the antigravity-cli (`agy`) adapter
 * (docs/specs/antigravity-ai-pro-lane.md §7 — rows checked in order, first
 * match wins; unknown shapes are never success).
 *
 * Every shape below was MEASURED against agy 1.5.21 on 2026-12-01 (the
 * fixtures in tests/unit/antigravity-errors.test.ts are those runs, scrubbed):
 *
 *   - bare-number `--print-timeout 60` → exit 2, stderr
 *     `invalid value "60" for flag -print-timeout: time: missing unit …`
 *     followed by the full usage text.                       → invalid-args
 *   - unknown `--model` → exit 1, JSON `status: "ERROR"`, `error:
 *     "invalid model selection (--model …): model … is not recognized …"`,
 *     `duration_seconds: 0` (nothing spent).                   → invalid-args
 *   - `-p` followed by a flag-looking token → exit 2, `Error: -p took
 *     "--input-format" as its prompt …`                       → invalid-args
 *   - a home with no login → exit 1, JSON `error: "authentication failed or
 *     timed out"`, stderr `Authentication required. Please visit the URL …`
 *     (agy waits 60 s for a pasted code first).               → auth-required
 *   - `--print-timeout` reached → exit 3, JSON `finished_reason:
 *     "print_timeout"`, stderr `AGY_ERROR: {"status":"DEADLINE_EXCEEDED",
 *     "reason":"print_timeout",…}`.                            → timeout
 *
 * NOT a failure exit, but a failure of the WORK: under `--mode accept-edits`
 * without an allow-rule, a headless run that needs a shell command gets the
 * command auto-DENIED and still exits 0 with `status: "SUCCESS"` and an empty
 * response, carrying `denied_actions: [{action:"command",…}]` (stderr:
 * `jetski: no output produced — a tool required the "command" permission
 * that headless mode cannot prompt for, so it was auto-denied`). That is the
 * same exit-0-did-nothing class grok had; `assessAgyResult` reports it so a
 * caller never books it as a pass.
 *
 * Quota exhaustion could not be provoked without spending the owner's
 * allowance. Round-6 D9: quota is classified from agy's STRUCTURED error only —
 * the `AGY_ERROR:` line's fields and the JSON result's `error` field — where
 * AGY_QUOTA_RE applies. Raw stderr is matched only against the RECORDED wall
 * texts (AGY_RECORDED_WALL_TEXTS, read from the 1.5.21 program strings), never
 * against bare wording: a tool's or the model's own stderr that mentions "quota"
 * must not wall an account. The first real observation should be saved as a
 * fixture (spec §7: "each first observation of a new shape is saved, scrubbed").
 *
 * All text embedded into an error message passes `scrubAgyText` first: the
 * auth-required stderr prints a full OAuth URL (PKCE challenge + state), and
 * Google access/refresh tokens have recognisable prefixes.
 */

import {
  AuthError,
  ProviderError,
  QuotaError,
  RateLimitError,
  TimeoutError,
  UnexpectedError,
} from '../../errors.js';
import { ANTIGRAVITY_CLI_ID } from './config.js';

/** Fixed shared vocabulary (helper contract). */
export type AgyErrorKind =
  | 'quota-exhausted'
  | 'auth-required'
  | 'not-installed'
  | 'timeout'
  | 'invalid-args'
  | 'unknown';

/** The structured `AGY_ERROR: {…}` line agy writes to stderr on a failed run. */
export interface AgyErrorLine {
  shortError: string | null;
  status: string | null;
  retryable: boolean | null;
  reason: string | null;
}

/**
 * Redact credential-shaped material: OAuth URLs (query string dropped), Google
 * access tokens (`ya29.`), refresh tokens (`1//`), JWT triplets, API keys
 * (`AIza…`), and any long base64url run.
 */
export function scrubAgyText(text: string): string {
  return text
    .replace(/https:\/\/accounts\.google\.com\/[^\s"']*/g, 'https://accounts.google.com/[redacted-oauth-url]')
    .replace(/\bya29\.[A-Za-z0-9._-]{8,}/g, '[redacted-access-token]')
    .replace(/\b1\/\/[A-Za-z0-9._-]{8,}/g, '[redacted-refresh-token]')
    .replace(/eyJ[A-Za-z0-9_-]{8,}(\.[A-Za-z0-9_-]{8,}){0,2}/g, '[redacted-jwt]')
    .replace(/\bAIza[A-Za-z0-9_-]{20,}/g, '[redacted-api-key]')
    .replace(/[A-Za-z0-9+/_-]{48,}={0,2}/g, '[redacted-blob]');
}

/** Parse the LAST `AGY_ERROR: {…}` line from stderr, or null. */
export function parseAgyErrorLine(stderr: string): AgyErrorLine | null {
  const lines = (stderr ?? '').split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]!;
    const at = line.indexOf('AGY_ERROR:');
    if (at < 0) continue;
    try {
      const obj = JSON.parse(line.slice(at + 'AGY_ERROR:'.length).trim()) as Record<string, unknown>;
      return {
        shortError: typeof obj.short_error === 'string' ? obj.short_error : null,
        status: typeof obj.status === 'string' ? obj.status : null,
        retryable: typeof obj.retryable === 'boolean' ? obj.retryable : null,
        reason: typeof obj.reason === 'string' ? obj.reason : null,
      };
    } catch {
      // @silent-fallback-ok — a malformed AGY_ERROR line is treated as absent; the text rows still classify.
      return null;
    }
  }
  return null;
}

/** The result fields the classifier reads from agy's JSON (json or stream-json `result`). */
interface AgyResultFields {
  status?: unknown;
  error?: unknown;
  finished_reason?: unknown;
  response?: unknown;
  denied_actions?: unknown;
}

/** Accept either the plain `json` envelope or a stream-json `{event:'result', result:{…}}`. */
export function unwrapAgyResult(json: unknown): AgyResultFields | null {
  if (!json || typeof json !== 'object') return null;
  const obj = json as Record<string, unknown>;
  if (obj.event === 'result' && obj.result && typeof obj.result === 'object') {
    return obj.result as AgyResultFields;
  }
  return obj as AgyResultFields;
}

const NOT_INSTALLED_RE = /\bENOENT\b|command not found|no such file or directory.*(agy|antigravity)|(agy|antigravity).*no such file or directory/i;
const INVALID_ARGS_RE =
  /invalid value ".*" for flag|flag provided but not defined|-p took ".*" as its prompt|invalid model selection|not recognized as a known model|missing unit in duration/i;
const AUTH_RE =
  /authentication (failed|required|timed out)|please visit the url to log in|\bUNAUTHENTICATED\b|invalid_grant|token (has been )?(expired|revoked)|\b401\b|re-?authenticate|sign in again/i;
/**
 * Quota wall (spec §7 row 2). Matches agy 1.5.21's OWN wall texts, read from the
 * program strings (no live wall was provoked: it would spend the owner's plan):
 *   "You have exhausted your quota on this model."
 *   "Usage limit reached"
 *   "model %s is out of quota until %s"
 *   "Your AI credits balance is too low to continue." (plan quota used up and
 *     the credit balance cannot cover it)
 *   "Your organization's prepaid balance is insufficient…"
 * plus agy's structured `RESOURCE_EXHAUSTED` status. Otherwise the wording must
 * name quota, a usage limit or "exhausted": a bare "limit" (a context-length
 * limit, a token limit, "rate limit") never matches here.
 */
export const AGY_QUOTA_RE =
  /\bRESOURCE_EXHAUSTED\b|\bquota\b|\bexhausted\b|usage limit|credits balance is too low|prepaid balance is insufficient/i;
/**
 * D9: the ONLY raw-stderr texts that classify as quota exhaustion — agy 1.5.21's own
 * wall messages, read from its program strings (case-sensitive, as agy prints them).
 */
export const AGY_RECORDED_WALL_TEXTS: readonly (string | RegExp)[] = Object.freeze([
  'You have exhausted your quota on this model.',
  'Usage limit reached',
  /\bmodel \S+ is out of quota until \S+/,
  'Your AI credits balance is too low to continue.',
  "Your organization's prepaid balance is insufficient",
]);

/** True when raw stderr carries one of agy's recorded wall texts (D9). */
export function stderrHasRecordedWall(stderr: string): boolean {
  const t = stderr ?? '';
  return AGY_RECORDED_WALL_TEXTS.some((w) => (typeof w === 'string' ? t.includes(w) : w.test(t)));
}

/** Rate-limit wording (spec §7 row 3: a wall only when its reset is ≤ 30 s). */
const RATE_LIMIT_RE = /rate.?limit|too many requests|\b429\b/i;
/** The spec's short-wall bound (§7 row 3). */
export const AGY_SHORT_RATE_LIMIT_MAX_SEC = 30;
const TIMEOUT_RE = /print timeout|\bDEADLINE_EXCEEDED\b|\bCANCELL?ED\b|\bINTERRUPTED\b|timed out after/i;

/**
 * Classify a FAILED agy run. Inputs: the process exit code (null when the
 * process was killed by a signal or never exited on its own), its stderr,
 * and the parsed JSON result when stdout carried one.
 *
 * Row order (spec §7, plus the two rows that are unambiguous by
 * construction and must win over wording that merely mentions a keyword):
 *   1. not-installed — spawn ENOENT / exit 127;
 *   2. invalid-args  — agy's own flag/model rejection (nothing was spent);
 *   3. auth-required — agy's authentication error;
 *   4. quota-exhausted — in agy's STRUCTURED error (AGY_ERROR fields or the JSON
 *      `error`): RESOURCE_EXHAUSTED / wording naming quota, usage limit or
 *      "exhausted" (a bare "limit" never), or a rate limit whose reset is ≤ 30 s
 *      (the short wall, spec §7 row 3); in raw stderr: only a recorded wall text (D9);
 *   5. timeout — print_timeout / DEADLINE_EXCEEDED / CANCELED / INTERRUPTED,
 *      or a null exit code (killed);
 *   6. unknown — anything else. Never success.
 *
 * Launch-blocked (§7 row 4) needs a live CPU reading, so it is classified by
 * the runner with `isAgyLaunchBlocked`, not here.
 */
export function classifyAgyFailure(exitCode: number | null, stderr: string, json?: unknown): AgyErrorKind {
  const err = stderr ?? '';
  const result = unwrapAgyResult(json);
  const jsonError = typeof result?.error === 'string' ? result.error : '';
  const finished = typeof result?.finished_reason === 'string' ? result.finished_reason : '';
  const line = parseAgyErrorLine(err);
  const structured = [line?.status ?? '', line?.reason ?? '', line?.shortError ?? ''].join(' ');
  // Classify on agy's structured fields first, then on raw stderr. The usage
  // dump that follows a flag error lists every flag's description, so the
  // invalid-args row must run before keyword rows that could hit that text.
  const text = `${jsonError}\n${structured}\n${finished}\n${err}`;

  if (exitCode === 127 || NOT_INSTALLED_RE.test(err)) return 'not-installed';
  if (INVALID_ARGS_RE.test(jsonError) || INVALID_ARGS_RE.test(err)) return 'invalid-args';
  if (AUTH_RE.test(jsonError) || AUTH_RE.test(structured) || AUTH_RE.test(err)) return 'auth-required';
  if (finished === 'print_timeout' || /DEADLINE_EXCEEDED|print_timeout/.test(structured)) return 'timeout';
  // D9/D70: structured fields first. Raw stderr is consulted (only through the
  // recorded wall texts) ONLY when agy gave no structured error at all — when it
  // did, its own fields decide, so wall wording quoted in tool output never does.
  const hasStructured = jsonError.trim() !== '' || line !== null;
  if (AGY_QUOTA_RE.test(jsonError) || AGY_QUOTA_RE.test(structured) || (!hasStructured && stderrHasRecordedWall(err))) return 'quota-exhausted';
  if (agyRateLimitResetSeconds(structured, json) !== null) return 'quota-exhausted'; // short wall (§7 row 3), structured only
  if (TIMEOUT_RE.test(text)) return 'timeout';
  if (exitCode === null) return 'timeout';
  return 'unknown';
}

/**
 * True when the failure is a SHORT rate limit (reset hint ≤ 30 s) rather than
 * a wall: the reviewer lane may retry once (spec §7 row 3). Conservative: no
 * parseable reset hint ⇒ false (treated as a wall).
 */
export function isShortRateLimit(stderr: string, json?: unknown): boolean {
  return agyRateLimitResetSeconds(stderr, json) !== null;
}

/**
 * The reset hint of a SHORT rate limit (rate-limit wording, no quota wording,
 * a parseable reset of ≤ 30 s), in seconds; else null. A rate limit with a
 * longer or missing reset is not a quota wall by itself (spec §7: only quota,
 * usage-limit or "exhausted" wording walls an account for its window).
 */
export function agyRateLimitResetSeconds(stderr: string, json?: unknown): number | null {
  const result = unwrapAgyResult(json);
  const text = `${typeof result?.error === 'string' ? result.error : ''}\n${stderr ?? ''}`;
  if (!RATE_LIMIT_RE.test(text)) return null;
  if (AGY_QUOTA_RE.test(text)) return null;
  const seconds = parseAgyResetHintSeconds(text);
  return seconds !== null && seconds <= AGY_SHORT_RATE_LIMIT_MAX_SEC ? seconds : null;
}

/**
 * The reset hint in a failure text, in seconds: "retry in 12s", "try again
 * after 1.5 seconds", "Your quota will reset after 46m11s", "reset in 2h". Null
 * when none parses.
 */
export function parseAgyResetHintSeconds(text: string): number | null {
  const m = (text ?? '').match(
    /(?:retry|reset|try again)[^0-9]{0,24}((?:\d+(?:\.\d+)?\s*(?:ms|h|hours?|m|min|minutes?|s|sec|seconds?)(?![a-z])\s*){1,3})/i,
  );
  if (!m) return null;
  let total = 0;
  let any = false;
  for (const part of m[1]!.matchAll(/(\d+(?:\.\d+)?)\s*(ms|h|hours?|m|min|minutes?|s|sec|seconds?)(?![a-z])/gi)) {
    const n = Number(part[1]);
    const unit = part[2]!.toLowerCase();
    const mult = unit === 'ms' ? 0.001 : unit.startsWith('h') ? 3600 : unit.startsWith('m') ? 60 : 1;
    if (!Number.isFinite(n)) return null;
    total += n * mult;
    any = true;
  }
  return any ? total : null;
}

/**
 * How long to wall an account after a `quota-exhausted` run: agy's own reset
 * hint when the failure carries one (a ≤ 30 s hint is the short wall of spec
 * §7 row 3), else the given window reset, else five hours (the window length).
 */
export function agyWallUntilMs(stderr: string, json: unknown, nowMs: number, windowResetMs?: number | null): number {
  const result = unwrapAgyResult(json);
  const hint = parseAgyResetHintSeconds(`${typeof result?.error === 'string' ? result.error : ''}\n${stderr ?? ''}`);
  if (hint !== null) return nowMs + Math.ceil(hint * 1000);
  if (typeof windowResetMs === 'number' && windowResetMs > nowMs) return windowResetMs;
  return nowMs + 5 * 3_600_000;
}

/** Spec §7 row 4: the launch-blocked probe window and CPU floor. */
export const AGY_LAUNCH_PROBE_MS = 30_000;
export const AGY_LAUNCH_MIN_CPU_SEC = 0.1;

/**
 * Spec §7 row 4 (launch-blocked → `not-installed`): no output, no exit and
 * under 0.1 s of CPU 30 s after launch (the Gatekeeper hang sat at
 * `_dyld_start` with 0 s CPU; a healthy launch prints within 2 s). Silence
 * alone never classifies: an unreadable CPU reading (null) or a run using CPU
 * keeps waiting for `--print-timeout`.
 */
export function isAgyLaunchBlocked(probe: { elapsedMs: number; outputBytes: number; exited: boolean; cpuSeconds: number | null }): boolean {
  if (probe.exited || probe.outputBytes > 0) return false;
  if (probe.elapsedMs < AGY_LAUNCH_PROBE_MS) return false;
  if (probe.cpuSeconds === null || !Number.isFinite(probe.cpuSeconds)) return false;
  return probe.cpuSeconds < AGY_LAUNCH_MIN_CPU_SEC;
}

/** Parse `ps -o time=` / `cputime=` output (`[[dd-]hh:]mm:ss[.cc]`) into seconds; null if unreadable. */
export function parsePsCpuTime(text: string): number | null {
  const t = (text ?? '').trim();
  const m = t.match(/^(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)$/);
  if (!m) return null;
  const [, d, h, mi, se] = m;
  return Number(d ?? 0) * 86400 + Number(h ?? 0) * 3600 + Number(mi) * 60 + Number(se);
}

/** What a finished agy run actually amounted to. */
export type AgyResultAssessment =
  | { outcome: 'success'; response: string }
  | { outcome: 'denied-actions'; actions: string[] }
  | { outcome: 'empty' }
  | { outcome: 'error'; kind: AgyErrorKind; message: string }
  | { outcome: 'unparseable' };

/**
 * Assess a parsed agy result (json, or the stream-json `result` event). A
 * SUCCESS status is not enough: an auto-denied tool call exits 0 with
 * SUCCESS and no response (measured), and an empty response is never a pass.
 */
export function assessAgyResult(json: unknown, exitCode: number | null = 0, stderr = ''): AgyResultAssessment {
  const result = unwrapAgyResult(json);
  if (!result || typeof result.status !== 'string') return { outcome: 'unparseable' };
  if (result.status !== 'SUCCESS') {
    const message = scrubAgyText(typeof result.error === 'string' ? result.error : result.status).slice(0, 500);
    return { outcome: 'error', kind: classifyAgyFailure(exitCode, stderr, result), message };
  }
  if (Array.isArray(result.denied_actions) && result.denied_actions.length > 0) {
    const actions = result.denied_actions.map((a) => {
      const rec = (a ?? {}) as Record<string, unknown>;
      return String(rec.display_name ?? rec.action ?? 'unknown');
    });
    return { outcome: 'denied-actions', actions };
  }
  const response = typeof result.response === 'string' ? result.response : '';
  if (response.trim() === '') return { outcome: 'empty' };
  return { outcome: 'success', response };
}

/**
 * Pick the `result` envelope out of agy stdout: the plain `json` object, or
 * the LAST `{"event":"result",…}` line of a stream-json transcript. Null when
 * none parses (a truncated or empty stdout).
 */
export function extractAgyResultJson(stdout: string): Record<string, unknown> | null {
  const text = (stdout ?? '').trim();
  if (!text) return null;
  const lines = text.split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i]!.trim();
    if (!l.startsWith('{')) continue;
    try {
      const obj = JSON.parse(l) as Record<string, unknown>;
      if (obj.event === 'result' && obj.result && typeof obj.result === 'object') {
        return obj.result as Record<string, unknown>;
      }
      if (obj.event === undefined && typeof obj.status === 'string') return obj;
    } catch {
      // @silent-fallback-ok — a partial line is skipped; the caller treats null as unparseable.
      continue;
    }
  }
  // A pretty-printed single object spanning lines.
  try {
    const obj = JSON.parse(text) as Record<string, unknown>;
    return typeof obj.status === 'string' ? obj : null;
  } catch {
    // @silent-fallback-ok — no envelope found; the caller reports `unparseable`, never success.
    return null;
  }
}

/** Map a classified failure onto the canonical ProviderError hierarchy. */
export function agyFailureToProviderError(kind: AgyErrorKind, message: string, cause?: unknown): ProviderError {
  const safe = scrubAgyText(message).slice(0, 500);
  switch (kind) {
    case 'auth-required':
      return new AuthError(`agy sign-in needed: ${safe}`, ANTIGRAVITY_CLI_ID, cause);
    case 'quota-exhausted':
      return /rate.?limit|too many requests|\b429\b/i.test(safe) && !/quota|exhausted/i.test(safe)
        ? new RateLimitError(safe, ANTIGRAVITY_CLI_ID, { cause })
        : new QuotaError(safe, ANTIGRAVITY_CLI_ID, { limitKind: 'unknown', cause });
    case 'timeout':
      return new TimeoutError(`agy timed out: ${safe}`, ANTIGRAVITY_CLI_ID, 0, { cause });
    case 'not-installed':
      return new UnexpectedError(`agy binary not found: ${safe}`, ANTIGRAVITY_CLI_ID, cause);
    case 'invalid-args':
      return new UnexpectedError(`agy rejected its arguments: ${safe}`, ANTIGRAVITY_CLI_ID, cause);
    default:
      return new UnexpectedError(safe, ANTIGRAVITY_CLI_ID, cause);
  }
}

/**
 * Classify a FINISHED job run from the job wrapper's saved output (agy's
 * stdout and stderr interleaved, ending in the stream-json `result` event and,
 * on failure, an `AGY_ERROR:` line). Returns null for a run that did real work.
 */
export function classifyAgyJobOutput(output: string, exitCode: number | null): AgyErrorKind | 'denied-actions' | 'empty' | 'unparseable' | null {
  const result = extractAgyResultJson(output);
  // The saved output interleaves agy's stream-json events (which carry the
  // MODEL's own text — a job about quotas mentions "quota") with stderr. Only
  // the non-event lines are agy's diagnostics; the result's error field is
  // read from the parsed result itself.
  const diagnostics = (output ?? '').split(/\r?\n/).filter((l) => !l.trimStart().startsWith('{"event"')).join('\n');
  if (!result) return exitCode === 0 ? 'unparseable' : classifyAgyFailure(exitCode, diagnostics);
  const a = assessAgyResult(result, exitCode, diagnostics);
  if (a.outcome === 'success') return null;
  if (a.outcome === 'error') return a.kind;
  return a.outcome;
}
