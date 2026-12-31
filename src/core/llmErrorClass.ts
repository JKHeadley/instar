/**
 * llmErrorClass — a fixed, content-free label for a failed LLM provider call.
 *
 * Fleet reports (CMT-2289) showed PromptGate and UnjustifiedStopGate failing
 * on 100% of calls on several agents with the cause recorded nowhere: the
 * feature-metrics row said only `outcome: 'error'` and PromptGate swallowed
 * the throw. This classifier turns the thrown error into ONE value from a
 * closed set so the metrics row and any degradation report can say WHY a call
 * failed — without ever storing the error message, CLI stderr or prompt text
 * (they can carry prompt content, paths or sign-in detail).
 *
 * Pure and total: it never throws, and an unrecognised error is `other`.
 * Order matters — the most specific signal wins (a rate-limit message that
 * also says "Command failed" is `rate-limit`, not `cli-exit`).
 */

import { classifyRateLimit, isBillingRefusal, RateLimitError } from './LlmCircuitBreaker.js';

export const LLM_ERROR_CLASSES = [
  'rate-limit',
  'capacity',
  'auth-expired',
  'auth',
  'timeout',
  'max-turns',
  'spawn-error',
  'no-route',
  'parse',
  'cli-exit',
  'other',
] as const;

export type LlmErrorClass = (typeof LLM_ERROR_CLASSES)[number];

const CLASS_SET: ReadonlySet<string> = new Set(LLM_ERROR_CLASSES);

/** True when `value` is one of the closed-set labels (used to clamp stored values). */
export function isLlmErrorClass(value: unknown): value is LlmErrorClass {
  return typeof value === 'string' && CLASS_SET.has(value);
}

function messageOf(err: unknown): string {
  try {
    if (err instanceof Error) return `${err.name ?? ''} ${err.message ?? ''}`;
    return typeof err === 'string' ? err : '';
  } catch {
    // @silent-fallback-ok: a hostile getter must not make classification throw; it falls to 'other'.
    return '';
  }
}

/**
 * Drop the command line execFile repeats after "Command failed:", up to the end of that line or
 * the first " — " a provider appended. "Command failed:" itself stays, so a bare non-zero exit
 * still reads as cli-exit.
 */
function stripEchoedCommand(msg: string): string {
  return msg.replace(/(Command failed:)[^\n—]*/g, '$1 ');
}

/** A shorter run can stand in both texts by chance, or be the provider's own short refusal. */
const SENT_RUN = 20;

/**
 * Drop every part of an error text that repeats what we sent. A provider program can print the
 * instructions back when it fails, and those may speak of limits. Words of our own say nothing
 * about the provider; only what the provider added may be read as its answer.
 */
export function withoutSentText(message: string, sent: string | undefined): string {
  if (!sent || message.length < SENT_RUN) return message;
  const text = message.replace(/\s+/g, ' ');
  const ours = sent.replace(/\s+/g, ' ');
  const runs = new Set<string>();
  for (let i = 0; i + SENT_RUN <= ours.length; i += 1) runs.add(ours.slice(i, i + SENT_RUN));
  let kept = '';
  let at = 0;
  while (at < text.length) {
    let end = at + SENT_RUN;
    if (end > text.length || !runs.has(text.slice(at, end))) { kept += text[at++]; continue; }
    while (end < text.length && runs.has(text.slice(end - SENT_RUN + 1, end + 1))) end += 1;
    kept += ' ';
    at = end;
  }
  return kept;
}

/**
 * Classify a thrown provider error into a fixed label. Never returns message text. `sent` is the
 * text of the call that failed: with it, words the error only repeats from there do not count.
 */
export function classifyLlmError(err: unknown, sent?: string): LlmErrorClass {
  try {
    if (err instanceof RateLimitError) return 'rate-limit';
    // Provider HTTP failures can carry a neutral message. A process exit code
    // is not an HTTP status. Keep the text fallback for unstructured CLI errors.
    const http = err as { status?: unknown; statusCode?: unknown; response?: { status?: unknown } } | null;
    const status = http?.status ?? http?.statusCode ?? http?.response?.status;
    if (status === 429 || status === 402) return 'rate-limit';
    const anyErr = err as { capacityUnavailable?: unknown; code?: unknown; killed?: unknown; signal?: unknown; name?: unknown } | null;
    // Structured signals first: they cannot be faked by prompt text echoed into a message.
    if (anyErr && typeof anyErr === 'object' && anyErr.capacityUnavailable === true) return 'capacity';
    if (anyErr && typeof anyErr === 'object' && (anyErr.name === 'AbortError' || anyErr.name === 'TimeoutError')) return 'timeout';
    if (anyErr && typeof anyErr === 'object' && anyErr.killed === true) return 'timeout';
    if (anyErr && typeof anyErr === 'object' && anyErr.name === 'SyntaxError') return 'parse';
    // The breaker also uses this verdict. A real HTTP error takes precedence
    // over stray limit wording in its body. Providers can still signal a quota
    // rejection on a different status with a typed RateLimitError.
    const httpError = typeof status === 'number' && Number.isInteger(status) && status >= 400 && status < 600;
    //
    // A failed execFile call's message is "Command failed: <the whole command line>" followed by
    // stderr on the next line, and providers append their own " — ..." details after it. The
    // command line carries the prompt and every flag, and every one-shot Claude call passes
    // `--max-turns 1 --output-format json`, so reading it labelled every failure a turn limit (M5,
    // 2026-11-29: 100% "max-turns" on PromptGate was an expired login), and a prompt word could
    // pick any label. The echoed command never counts: only what follows it does.
    const msg = withoutSentText(stripEchoedCommand(messageOf(err)), sent);
    // Some providers report an explicit billing refusal as a bad request.
    if (status === 400 && isBillingRefusal(msg)) return 'rate-limit';
    if (!httpError && classifyRateLimit(msg).isLimit) return 'rate-limit';
    if (/spawn capacity unavailable|capacity unavailable|concurrent-spawn cap|waiters-full|acquire-timeout/i.test(msg)) return 'capacity';
    // The provider appends its stdout verdict as " — auth: <kind>" (ClaudeCliIntelligenceProvider).
    // An expired login is its own label: a person must sign it in again, so it alerts and never retries.
    if (/\bauth: expired\b|reached its time limit and cannot be renewed/i.test(msg)) return 'auth-expired';
    if (/\bauth: |not logged in|failed to authenticate|please run \/login|invalid api key|authentication|unauthori[sz]ed|\b401\b|oauth token|credentials? (?:missing|expired|invalid)|subscription account missing/i.test(msg)) return 'auth';
    if (/\btimed? ?out\b|\btimeout\b|ETIMEDOUT|\bSIGTERM\b/i.test(msg)) return 'timeout';
    // The CLI's own turn-limit result (appended by the provider as " — subtype: error_max_turns") or prose.
    if (/\bmax[_ -]?turns\b|error_max_turns/i.test(msg)) return 'max-turns';
    if (/\bENOENT\b|\bEACCES\b|\bE2BIG\b|argument list too long|spawn .* (?:failed|error)|\bspawn\b.*\bENO/i.test(msg)) return 'spawn-error';
    if (/IntelligenceRouter: .*(?:unavailable|unverified|invalid required route)|launch guard refused|ClaudeForbidden|forbidden on this agent|no (?:provider|route|framework) (?:available|configured)/i.test(msg)) return 'no-route';
    if (/\bJSON\b|unexpected token|unexpected end of|empty completion|parse/i.test(msg)) return 'parse';
    if (/command failed|exit(?:ed)? (?:code|with)|non-zero exit|CLI error/i.test(msg)) return 'cli-exit';
    return 'other';
  } catch {
    // @silent-fallback-ok: an unreadable error cannot establish a limit and must not mask the original failure.
    return 'other';
  }
}
