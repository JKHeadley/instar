/**
 * Live codex account rate-limit reader — the ZERO-SPEND path.
 *
 * The rollout tail reader (`codexRateLimitReader.ts`) can only report what the
 * account's last completed turn wrote, so an idle account serves a days-old
 * number and a WALLED account serves nothing at all (no turn completes, so no
 * `codex`-family record is ever written — the dawn@ case, 2026-09-20).
 *
 * The codex CLI's app-server protocol exposes the same call its own `/status`
 * screen uses: `account/rateLimits/read`, a metadata fetch answered by OpenAI's
 * backend WITHOUT running a model turn. No tokens, no quota, ~0.5-1.2s per
 * account measured live across five accounts. This module spawns
 * `codex app-server` against the account's CODEX_HOME, performs the JSON-RPC
 * initialize handshake, reads the limits once, and kills the child.
 *
 * It maps the response into the SAME `CodexUsageSnapshot` shape the rollout
 * reader produces, so consumers are source-agnostic. `source` distinguishes
 * provenance (`codex-app-server` vs `codex-rollout`).
 *
 * RULE 3.1 RATIONALE
 *   Criticality: high (cost-routing / model-swap input)
 *   Frequency:   per-poll (default 15 min cadence per account)
 *   Stability:   semi-stable (experimental app-server protocol; the v2 method
 *                name + response shape are pinned here and any drift degrades
 *                to null → the caller falls back to the rollout reader)
 *   Fallback:    return null on ANY failure (missing binary, spawn error,
 *                timeout, protocol error, unparseable output) — the caller
 *                falls back to the rollout tail, i.e. worst case is exactly
 *                yesterday's behaviour
 *   Verdict:     deterministic protocol exchange; never throws
 */

import { spawn } from 'node:child_process';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import type { CodexRateWindow, CodexUsageSnapshot } from './codexRateLimitReader.js';
import { buildCodexChildEnv } from '../transport/codexSpawn.js';
import { guardChildStdin } from '../../../../core/pipeErrorGuard.js';

export interface ReadLiveCodexRateLimitsOptions {
  /** Override $CODEX_HOME (defaults to the process env / ~/.codex). */
  codexHome?: string;
  /** Require the same subscription-only authentication environment as a fenced triage model child. */
  subscriptionOnly?: boolean;
  /** Cancels an account probe and terminates its app-server child. */
  signal?: AbortSignal;
  /** Hard deadline for the whole exchange (spawn → answer). Default 10s. */
  timeoutMs?: number;
  /** Clock for deriving `resetsInSeconds` + `capturedAt` (defaults to Date.now()). */
  nowMs?: number;
  /**
   * CMT-3221: also read banked reset credits (experimentalApi handshake + an id-3 credit read).
   * Default false: the exchange is exactly today's. Only the quota poller's factory sets it.
   */
  withCredits?: boolean;
  /** Injected for tests; defaults to spawning the real `codex` binary. */
  spawnImpl?: (
    cmd: string,
    args: string[],
    opts: { env: NodeJS.ProcessEnv },
  ) => ChildProcessWithoutNullStreams;
}

const DEFAULT_TIMEOUT_MS = 10_000;
/** A fresh `unavailable` result per call, so a `refusal` can never leak between results. */
const unavailable = (refusal?: CodexReadRefusal): CodexLiveRead =>
  refusal ? { kind: 'unavailable', refusal } : { kind: 'unavailable' };
/** Cap on a carried refusal text (spec codex-device-limit-tripwire §1: 2 KiB). */
export const CODEX_REFUSAL_TEXT_MAX_BYTES = 2048;
const strictChildren = new Set<ChildProcessWithoutNullStreams>();

/** The subset of the app-server v2 `RateLimitSnapshot` this reader consumes. */
interface LiveRateLimitSnapshot {
  limitId?: string | null;
  primary?: LiveRateWindow | null;
  secondary?: LiveRateWindow | null;
  planType?: string | null;
  rateLimitReachedType?: string | null;
}

interface LiveRateWindow {
  usedPercent?: number;
  windowDurationMins?: number;
  resetsAt?: number;
}

/**
 * The live read with its failure KIND kept (spec skill-driven-signin-repair): `auth-failed`
 * is the app-server's own "authentication required" refusal — the only failure that says
 * anything about the login. Every other failure (binary missing, spawn error, timeout,
 * protocol drift) is `unavailable`: a transport problem, never evidence of sign-out.
 */
export type CodexLiveRead =
  | { kind: 'ok'; snapshot: CodexUsageSnapshot }
  | { kind: 'auth-failed'; refusal?: CodexReadRefusal }
  | { kind: 'unavailable'; refusal?: CodexReadRefusal };

/**
 * The app-server's own JSON-RPC error text for one exchange (spec codex-device-limit-tripwire §2,
 * sources A and A-init), held in memory only. `stage: 'initialize'` is the id-1 handshake error,
 * `stage: 'read'` the id-2 `account/rateLimits/read` error. Only `error.message` (plus `error.data`
 * when it is a string) is carried, capped at {@link CODEX_REFUSAL_TEXT_MAX_BYTES}; stderr is never read.
 */
export interface CodexReadRefusal {
  stage: 'initialize' | 'read';
  text: string;
}

/** Truncate to at most `maxBytes` of UTF-8 without splitting a character. Exported for tests. */
export function capUtf8(text: string, maxBytes: number): string {
  if (Buffer.byteLength(text, 'utf8') <= maxBytes) return text;
  let out = '';
  let bytes = 0;
  for (const ch of text) {
    const n = Buffer.byteLength(ch, 'utf8');
    if (bytes + n > maxBytes) break;
    out += ch;
    bytes += n;
  }
  return out;
}

/** The refusal text of a JSON-RPC error object: its message, plus `data` when that is a string. */
function refusalText(error: unknown): string {
  if (!error || typeof error !== 'object') return '';
  const { message, data } = error as { message?: unknown; data?: unknown };
  const parts = [typeof message === 'string' ? message : '', typeof data === 'string' ? data : '']
    .filter((p) => p.length > 0);
  return capUtf8(parts.join('\n'), CODEX_REFUSAL_TEXT_MAX_BYTES);
}

/**
 * The whole refusal text when the app-server could not send its request to the provider. Nobody
 * refused anything, so it carries no refusal. Any other or longer text stays a refusal to be judged.
 */
const CODEX_READ_NOT_SENT = /^failed to fetch codex rate limits: error sending request for url \([^()\s]+\)$/;

/** True when an app-server JSON-RPC error names missing/invalid authentication. Exported for tests. */
export function isCodexAuthError(error: unknown): boolean {
  const message = error && typeof error === 'object' && typeof (error as { message?: unknown }).message === 'string'
    ? (error as { message: string }).message : '';
  return /authenticat|not logged in|log ?in required|login required|unauthori[sz]ed|invalid.*(token|auth)|auth.*(expired|invalid|required)/i
    .test(message);
}

/**
 * Read the account's LIVE rate limits through `codex app-server` — zero quota
 * spend. Returns null on any failure so the caller can fall back to the
 * rollout-tail reader; never throws.
 */
export async function readLiveCodexRateLimits(
  opts: ReadLiveCodexRateLimitsOptions = {},
): Promise<CodexUsageSnapshot | null> {
  const read = await readLiveCodexRateLimitsDetailed(opts);
  return read.kind === 'ok' ? read.snapshot : null;
}

/** As {@link readLiveCodexRateLimits}, but keeps WHY a read failed. Never throws. */
export async function readLiveCodexRateLimitsDetailed(
  opts: ReadLiveCodexRateLimitsOptions = {},
): Promise<CodexLiveRead> {
  const nowMs = opts.nowMs ?? Date.now();
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const spawnImpl = opts.spawnImpl ?? ((cmd, args, o) => spawn(cmd, args, { ...o, stdio: 'pipe' }));

  if (opts.signal?.aborted || (opts.subscriptionOnly && strictChildren.size >= 2)) return unavailable();

  let child: ChildProcessWithoutNullStreams;
  try {
    // A quota read used for account admission must consult the same auth.json
    // that the selector fingerprints. `auto` may silently prefer keyring.
    child = spawnImpl('codex', opts.subscriptionOnly
      ? ['app-server', '-c', 'cli_auth_credentials_store="file"']
      : ['app-server'], {
      env: opts.subscriptionOnly
        ? buildCodexChildEnv({ codexHome: opts.codexHome, subscriptionOnly: true })
        : { ...process.env, ...(opts.codexHome ? { CODEX_HOME: opts.codexHome } : {}) },
    });
  } catch {
    // @silent-fallback-ok: a codex binary that cannot spawn is reported to the caller as status unavailable, not hidden
    return unavailable();
  }

  if (opts.subscriptionOnly) {
    strictChildren.add(child);
    const reaped = () => strictChildren.delete(child);
    child.once('exit', reaped);
    child.once('close', reaped);
  }

  return new Promise<CodexLiveRead>((resolve) => {
    let settled = false;
    let stdoutBuf = '';
    // CMT-3221: the id-2 weekly reading, held while the optional id-3 credit read runs. Any later
    // failure (credit error, timeout, exit) finishes with this reading instead of 'unavailable'.
    let weekly: CodexUsageSnapshot | null = null;
    // False when credits were not asked for, or the experimentalApi handshake was refused and the
    // plain one (id 4) took over.
    let askCredits = opts.withCredits === true;
    let initRefusal: CodexReadRefusal | null = null;
    const clientInfo = { name: 'instar-quota-poller', title: 'Instar quota poller', version: '1' };

    const finish = (value: CodexLiveRead): void => {
      if (settled) return;
      settled = true;
      clearTimeout(deadline);
      opts.signal?.removeEventListener('abort', onAbort);
      try {
        child.kill('SIGTERM');
      } catch {
        // @silent-fallback-ok: child already gone — nothing to clean up
      }
      if (opts.subscriptionOnly && strictChildren.has(child)) {
        let force: ReturnType<typeof setTimeout>;
        const onExit = () => {
          clearTimeout(force);
          clearTimeout(reapDeadline);
          resolve(value);
        };
        child.once('exit', onExit);
        force = setTimeout(() => {
          if (strictChildren.has(child)) {
            try { child.kill('SIGKILL'); } catch { /* @silent-fallback-ok: already reaped */ }
          }
        }, 200);
        force.unref?.();
        const reapDeadline = setTimeout(() => {
          child.removeListener('exit', onExit);
          resolve(unavailable());
        }, 700);
        reapDeadline.unref?.();
        return;
      }
      resolve(value);
    };

    const onAbort = () => finish(unavailable());
    opts.signal?.addEventListener('abort', onAbort, { once: true });
    /** A failure after the weekly reading arrived only drops the credits, never the reading. */
    const fail = (): void => finish(weekly ? { kind: 'ok', snapshot: weekly } : unavailable(initRefusal ?? undefined));

    const deadline = setTimeout(fail, timeoutMs);
    // The exchange must never outlive its caller because the timer forgot to
    // fire (e.g. a fake timer environment): unref so a leaked child cannot pin
    // the event loop either way.
    deadline.unref?.();
    // Cancellation can arrive between the pre-spawn check and registration.
    if (opts.signal?.aborted) { onAbort(); return; }

    const send = (payload: Record<string, unknown>): void => {
      try {
        child.stdin.write(`${JSON.stringify(payload)}\n`);
      } catch {
        fail();
      }
    };

    // The try/catch in send() cannot see a closed pipe: that failure arrives later,
    // on the stream. The 'exit' line below still ends the read.
    guardChildStdin(child.stdin, 'codex-rate-limit-reader');
    child.on('error', fail);
    child.on('exit', fail);
    child.stderr?.on('data', () => {
      // Drained so the child can never block on a full stderr pipe. Content is
      // deliberately ignored and never retained (spec codex-device-limit-tripwire §2):
      // only the JSON-RPC error object on stdout is ever carried as refusal text.
    });

    child.stdout.on('data', (chunk: Buffer) => {
      stdoutBuf += chunk.toString('utf8');
      let newlineIdx: number;
      while ((newlineIdx = stdoutBuf.indexOf('\n')) >= 0) {
        const line = stdoutBuf.slice(0, newlineIdx);
        stdoutBuf = stdoutBuf.slice(newlineIdx + 1);
        if (!line.trim()) continue;
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(line) as Record<string, unknown>;
        } catch {
          continue; // non-protocol chatter on stdout — ignore
        }
        if (msg.id === 1 || msg.id === 4) {
          if (msg.error) {
            if (msg.id === 1 && askCredits) {
              // CMT-3221: the experimentalApi handshake was refused; retry once with today's plain
              // handshake so the weekly reading never depends on the credit capability.
              initRefusal = { stage: 'initialize', text: refusalText(msg.error) };
              askCredits = false;
              send({ jsonrpc: '2.0', id: 4, method: 'initialize', params: { clientInfo } });
              return;
            }
            // A-init: carried as a trigger only; no new auth detection on the handshake.
            finish(unavailable(initRefusal ?? { stage: 'initialize', text: refusalText(msg.error) }));
            return;
          }
          send({ jsonrpc: '2.0', method: 'initialized' });
          send({ jsonrpc: '2.0', id: 2, method: 'account/rateLimits/read', params: {} });
        } else if (msg.id === 3) {
          // CMT-3221: the credit read is optional. Anything but a well-formed credit block leaves
          // `resetCredits` absent and returns the weekly reading unchanged.
          const credits = msg.error || !msg.result ? undefined
            : mapResetCredits(msg.result as Record<string, unknown>);
          if (weekly && credits) weekly.resetCredits = credits;
          fail();
          return;
        } else if (msg.id === 2) {
          if (msg.error) {
            const refusal: CodexReadRefusal = { stage: 'read', text: refusalText(msg.error) };
            finish(isCodexAuthError(msg.error) ? { kind: 'auth-failed', refusal }
              : unavailable(CODEX_READ_NOT_SENT.test(refusal.text) ? undefined : refusal));
            return;
          }
          if (!msg.result) {
            finish(unavailable());
            return;
          }
          const snapshot = mapLiveResponse(msg.result as Record<string, unknown>, nowMs);
          if (!snapshot || !askCredits) {
            finish(snapshot ? { kind: 'ok', snapshot } : unavailable());
            return;
          }
          weekly = snapshot;
          send({ jsonrpc: '2.0', id: 3, method: 'account/rateLimits/read',
            params: { excludeResetCreditDetails: false } });
          return;
        }
      }
    });

    send({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      // experimentalApi lets the id-3 read return banked reset-credit details (CMT-3221).
      params: askCredits ? { clientInfo, capabilities: { experimentalApi: true } } : { clientInfo },
    });
  });
}

/**
 * Composition-root factory: the production live reader, honoring the
 * `subscriptionPool.codexLiveQuota` rollback lever (`false` → null → callers
 * stay rollout-only). Defaults to ENABLED. This exists so the real
 * subprocess-spawning implementation is injected exactly once (server
 * composition) and never becomes a hidden default inside QuotaPoller or a
 * route — unit and integration tests that build those without injecting a
 * reader stay hermetic (no real `codex` spawn, no network).
 */
export function buildCodexLiveUsageReader(
  subscriptionPool?: { codexLiveQuota?: boolean },
): ((opts?: { codexHome?: string; nowMs?: number; timeoutMs?: number; subscriptionOnly?: boolean; signal?: AbortSignal }) => Promise<CodexUsageSnapshot | null>) | null {
  if (subscriptionPool?.codexLiveQuota === false) return null;
  return (opts) => readLiveCodexRateLimits({ codexHome: opts?.codexHome, nowMs: opts?.nowMs,
    timeoutMs: opts?.timeoutMs, subscriptionOnly: opts?.subscriptionOnly, signal: opts?.signal });
}

/**
 * The same composition-root factory for the DETAILED live read (spec skill-driven-signin-repair):
 * the quota poller uses it so an app-server "authentication required" refusal is told apart
 * from a transport failure. Honors the same `codexLiveQuota: false` rollback lever.
 */
export function buildCodexLiveUsageReaderDetailed(
  subscriptionPool?: { codexLiveQuota?: boolean },
): ((opts?: { codexHome?: string; nowMs?: number; timeoutMs?: number; subscriptionOnly?: boolean; signal?: AbortSignal }) => Promise<CodexLiveRead>) | null {
  if (subscriptionPool?.codexLiveQuota === false) return null;
  // CMT-3221: this factory serves only the quota poller, which also reads banked reset credits.
  return (opts) => readLiveCodexRateLimitsDetailed({ codexHome: opts?.codexHome, nowMs: opts?.nowMs,
    timeoutMs: opts?.timeoutMs, subscriptionOnly: opts?.subscriptionOnly, signal: opts?.signal, withCredits: true });
}

/**
 * Map an `account/rateLimits/read` result into the rollout reader's snapshot
 * shape. Exported for unit tests. Returns null when the response carries no
 * codex-family bucket at all; returns a `windowsUnavailable` snapshot when the
 * codex bucket exists but reports no window (entitlement/credits-only account).
 */
export function mapLiveResponse(
  result: Record<string, unknown>,
  nowMs: number,
): CodexUsageSnapshot | null {
  // Prefer the multi-bucket view keyed by limit_id; fall back to the
  // backward-compatible single-bucket `rateLimits` when it is codex-family.
  const byId = result.rateLimitsByLimitId as Record<string, LiveRateLimitSnapshot> | null | undefined;
  let bucket: LiveRateLimitSnapshot | null = null;
  if (byId && typeof byId === 'object' && byId.codex && typeof byId.codex === 'object') {
    bucket = byId.codex;
  } else {
    const single = result.rateLimits as LiveRateLimitSnapshot | null | undefined;
    if (single && typeof single === 'object') {
      const limitId = single.limitId;
      // Same family rule as the rollout reader: absent limitId counts as codex.
      if (limitId === undefined || limitId === null || limitId === 'codex') bucket = single;
    }
  }
  if (!bucket) return null;

  const primary = mapWindow(bucket.primary, nowMs);
  const secondary = mapWindow(bucket.secondary, nowMs);
  // A reported but malformed window cannot be silently dropped when the other
  // window is favorable; it may hide an exhausted weekly or five-hour budget.
  if ((bucket.primary != null && !primary) || (bucket.secondary != null && !secondary)) return null;
  const snapshot: CodexUsageSnapshot = {
    source: 'codex-app-server',
    rolloutPath: '',
    threadId: null,
    capturedAt: new Date(nowMs).toISOString(),
    model: null,
    planType: typeof bucket.planType === 'string' ? bucket.planType : null,
    rateLimitReachedType:
      typeof bucket.rateLimitReachedType === 'string' ? bucket.rateLimitReachedType : null,
    primary,
    secondary,
  };
  if (!primary && !secondary) snapshot.windowsUnavailable = true;
  return snapshot;
}

/**
 * CMT-3221: map an `account/rateLimits/read` reply's `rateLimitResetCredits` block into the
 * banked reset credits a placement can use by. Only `status: "available"` credits with an
 * integer `expiresAt` (unix seconds) > 0 count; expiries are sorted ascending as ISO strings.
 * Returns undefined when the block is absent or malformed. Exported for tests; never throws.
 */
export function mapResetCredits(
  result: Record<string, unknown>,
): { available: number; expiresAt: string[] } | undefined {
  try {
    const block = result.rateLimitResetCredits as { credits?: unknown } | null | undefined;
    if (!block || typeof block !== 'object') return undefined;
    const credits = block.credits ?? [];
    if (!Array.isArray(credits)) return undefined;
    const ends = credits
      .filter((c): c is { status?: unknown; expiresAt?: unknown } => !!c && typeof c === 'object')
      .filter((c) => c.status === 'available')
      .map((c) => c.expiresAt)
      .filter((t): t is number => Number.isInteger(t) && (t as number) > 0)
      .sort((x, y) => x - y);
    const expiresAt = ends.map((t) => new Date(t * 1000).toISOString());
    return { available: expiresAt.length, expiresAt };
  } catch {
    return undefined; // @silent-fallback-ok: an out-of-range expiry leaves credits absent, weekly reading unchanged
  }
}

function mapWindow(raw: LiveRateWindow | null | undefined, nowMs: number): CodexRateWindow | null {
  if (!raw || typeof raw !== 'object') return null;
  const usedPercent = typeof raw.usedPercent === 'number' ? raw.usedPercent : null;
  const windowMinutes = typeof raw.windowDurationMins === 'number' ? raw.windowDurationMins : null;
  const resetsAt = typeof raw.resetsAt === 'number' ? raw.resetsAt : null;
  if (usedPercent === null || windowMinutes === null || resetsAt === null ||
    !Number.isFinite(usedPercent) || usedPercent < 0 || usedPercent > 100 ||
    !Number.isFinite(windowMinutes) || windowMinutes <= 0 ||
    !Number.isFinite(resetsAt) || resetsAt <= 0) return null;
  const validReset = true;
  return {
    usedPercent,
    remainingPercent: Math.min(100, Math.max(0, 100 - usedPercent)),
    windowMinutes,
    resetsAt,
    resetsAtIso: validReset ? new Date(resetsAt * 1000).toISOString() : null,
    resetsInSeconds: validReset ? Math.round((resetsAt * 1000 - nowMs) / 1000) : null,
  };
}
