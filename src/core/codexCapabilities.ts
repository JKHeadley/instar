/**
 * codexCapabilities — runtime feature detection for the Codex CLI.
 *
 * Codex's flag surface changes across versions, and instar agents run whatever
 * codex the operator has installed (0.130 → 0.133+ all observed). Rather than
 * track a version matrix, we probe the binary's `--help` once per binary path
 * and cache the answer. Builders gate version-specific flags on these probes so
 * an older codex never receives a flag it would reject (which would fail the
 * whole launch).
 */

import { execFile, execFileSync, spawn } from 'node:child_process';
import { statSync } from 'node:fs';
import { withSyncOp } from './InFlightSyncOpMarker.js';

// Ask the target CLI for its visible models. A failed lookup leaves the
// built-in inventory in charge. Never pass CLI output or errors to the browser.
export async function visibleCodexModels(binary: string, limitMs = 2500): Promise<ReadonlySet<string> | null> {
  try {
    const raw = await new Promise<string>((resolve, reject) => {
      const child = execFile(binary, ['debug', 'models'], {
        timeout: limitMs, killSignal: 'SIGKILL', maxBuffer: 4 * 1024 * 1024, encoding: 'utf8',
      }, (error, stdout) => error ? reject(error) : resolve(stdout));
      child.stdin?.end();
    });
    const { models } = JSON.parse(raw);
    if (!Array.isArray(models) || !models.length || !models.every(m =>
      typeof m?.slug === 'string' && m.slug.trim() && typeof m.visibility === 'string')) return null;
    return new Set<string>(models.filter(m => m.visibility === 'list').map(m => m.slug));
  } catch {
    // @silent-fallback-ok: unsupported CLI, timeout or unreadable list uses the existing allowed models
    return null;
  }
}

/** Memoized per binaryPath — `codex --help` is invoked at most once per path per process. */
const hookTrustBypassCache = new Map<string, boolean>();
const versionCache = new Map<string, { version: CodexCliVersion | null; checkedAt: number; file: string | null }>();

export interface CodexCliVersion { major: number; minor: number; patch: number }

/**
 * The earliest Codex CLI release that can run the newer GPT-6.x ids on a
 * ChatGPT account. Live-probed 2026-11-17 against the subscription:
 * 0.165.0, 0.160.0 and 0.156.1 refuse gpt-6.2-sol and gpt-6.2-astra with
 * "not supported when using Codex with a ChatGPT account"; 0.166.0, 0.168.0
 * and 0.169.0 answer both. gpt-6.1-sol has the same boundary (2026-11-04).
 */
export const CODEX_NEWER_MODELS_MIN_CLI: CodexCliVersion = { major: 0, minor: 166, patch: 0 };

/**
 * Newer codex ids that an older CLI refuses, each mapped to the nearest model
 * that CLI still runs (same size, previous generation). A launch on a CLI
 * below CODEX_NEWER_MODELS_MIN_CLI takes the mapped model instead of failing.
 */
export const CODEX_OLDER_CLI_FALLBACKS: Readonly<Record<string, string>> = {
  'gpt-6.1-sol': 'gpt-6-sol',
  'gpt-6.2-sol': 'gpt-6-sol',
  'gpt-6.2-astra': 'gpt-6-astra',
  // 2026-12-11: gpt-6.3-astra needs CLI 0.177.1 (CODEX_MODEL_MIN_CLI below).
  // Its fallback is itself a newer id, so a CLI below 0.166.0 follows the chain
  // one step further, to gpt-6-astra.
  'gpt-6.3-astra': 'gpt-6.2-astra',
};

/**
 * Models whose CLI floor is above CODEX_NEWER_MODELS_MIN_CLI. Every other id in
 * CODEX_OLDER_CLI_FALLBACKS keeps that shared floor.
 *
 * gpt-6.3-astra (released 2026-12-11): live-probed that day, it answered on
 * codex CLI 0.177.3 with a ChatGPT sign-in; 0.172.0 refuses it. It needs
 * 0.177.1 or later.
 */
export const CODEX_MODEL_MIN_CLI: Readonly<Record<string, CodexCliVersion>> = {
  'gpt-6.3-astra': { major: 0, minor: 177, patch: 1 },
};

/** The lowest CLI that runs `model` (the shared floor unless the model names its own). */
export function codexMinCliFor(model: string): CodexCliVersion {
  return Object.hasOwn(CODEX_MODEL_MIN_CLI, model) ? CODEX_MODEL_MIN_CLI[model] : CODEX_NEWER_MODELS_MIN_CLI;
}

/** Bound on fallback hops; the table is acyclic today, this only guards a future edit. */
const MAX_FALLBACK_HOPS = 4;

/**
 * How long a probe result is trusted: a read version 10 minutes (a CLI upgrade
 * is picked up within it), an unreadable one 60 s (one slow cold start must not
 * pin a current CLI to the older models for long).
 */
const VERSION_TTL_MS = 600_000;
const UNREADABLE_TTL_MS = 60_000;
const VERSION_PROBE_BASE_TIMEOUT_MS = 2000;
/**
 * When the deadline fires, an answer may already lie there unread: a server that
 * stood still runs its timers before it reads. This short second wait reads it.
 */
const VERSION_PROBE_READ_MS = 250;

/**
 * The `codex --version` probe deadline, read at call time: 2 s times the whole
 * number in INSTAR_CODEX_VERSION_PROBE_SCALE (1..20; unset or invalid = 1).
 * Nothing in production sets the variable, so the deadline there is 2 s. A test
 * file whose fake CLI is a shell script sets it so a busy machine's slow spawn
 * is not read as an unreadable version.
 */
export function versionProbeTimeoutMs(): number {
  const raw = process.env.INSTAR_CODEX_VERSION_PROBE_SCALE;
  const scale = raw !== undefined && /^\d+$/.test(raw.trim()) ? Number(raw.trim()) : 1;
  return VERSION_PROBE_BASE_TIMEOUT_MS * (scale >= 1 && scale <= 20 ? scale : scale > 20 ? 20 : 1);
}
const HOOK_TRUST_PROBE_BASE_TIMEOUT_MS = 5000;

/**
 * The `codex --help` probe deadline: 5 s times the same scale as the version
 * probe (unset = 5 s, the production case), so a test's shell-script fake gets
 * the same busy-machine headroom instead of being read as an older CLI.
 */
function hookTrustProbeTimeoutMs(): number {
  return HOOK_TRUST_PROBE_BASE_TIMEOUT_MS * (versionProbeTimeoutMs() / VERSION_PROBE_BASE_TIMEOUT_MS);
}
const inflight = new Map<string, Promise<CodexCliVersion | null>>();

/** Which program file a path names now; an update replaces the file. Null = cannot tell. */
function programFile(binaryPath: string): string | null {
  try {
    const { ino, size, mtimeMs } = statSync(binaryPath);
    return `${ino}:${size}:${mtimeMs}`;
  } catch {
    // @silent-fallback-ok: without a file to compare, a failed probe keeps no earlier answer
    return null;
  }
}

function parseVersion(out: string): CodexCliVersion | null {
  const match = /^codex-cli (\d+)\.(\d+)\.(\d+)/m.exec(out.trim());
  return match ? { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) } : null;
}

/** The cached probe result, or undefined when there is none (or it expired). Never spawns. */
export function codexCliVersionCached(binaryPath: string): CodexCliVersion | null | undefined {
  if (!binaryPath) return null;
  const cached = versionCache.get(binaryPath);
  if (!cached) return undefined;
  const ttl = cached.version ? VERSION_TTL_MS : UNREADABLE_TTL_MS;
  return Date.now() - cached.checkedAt < ttl ? cached.version : undefined;
}

/**
 * Probe `codex --version` without blocking the event loop; concurrent callers
 * share one probe. A read version is cached for 10 minutes, "unreadable" for 60 s.
 * A probe that fails keeps the version last read from the same program file and
 * asks again after 60 s.
 */
export function refreshCodexCliVersion(binaryPath: string): Promise<CodexCliVersion | null> {
  if (!binaryPath) return Promise.resolve(null);
  const running = inflight.get(binaryPath);
  if (running) return running;
  let settle!: (version: CodexCliVersion | null) => void;
  const probe = new Promise<CodexCliVersion | null>((resolve) => { settle = resolve; });
  // Registered before anything can settle, and removed only if it is still ours,
  // so a probe that settles synchronously can never leave a stale entry behind.
  inflight.set(binaryPath, probe);
  let deadline: ReturnType<typeof setTimeout> | undefined;
  let settled = false;
  const file = programFile(binaryPath);
  const finish = (version: CodexCliVersion | null) => {
    if (settled) return;
    settled = true;
    if (deadline) clearTimeout(deadline);
    const last = versionCache.get(binaryPath);
    const kept = !version && file !== null && last?.file === file ? last.version : null;
    // A kept version counts as nearly expired, so it is asked again as soon as an unreadable one.
    const checkedAt = Date.now() - (kept ? VERSION_TTL_MS - UNREADABLE_TTL_MS : 0);
    versionCache.set(binaryPath, { version: version ?? kept, checkedAt, file });
    if (inflight.get(binaryPath) === probe) inflight.delete(binaryPath);
    settle(version ?? kept);
  };
  let out = '';
  let child: ReturnType<typeof spawn>;
  try {
    // stdin closed so a binary that reads it cannot wait on us; SIGKILL on the
    // deadline because a wedged binary may ignore SIGTERM. The deadline settles
    // the probe even if the child never exits, so no caller waits longer than
    // versionProbeTimeoutMs() + VERSION_PROBE_READ_MS. The promise never rejects.
    child = spawn(binaryPath, ['--version'], { stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    // @silent-fallback-ok: an unreadable CLI version is reported as null; each caller picks its own policy
    finish(null);
    return probe;
  }
  if (!child || typeof child.on !== 'function') {
    // @silent-fallback-ok: no child to read; the version is unknown and each caller picks its own policy
    finish(null);
    return probe;
  }
  deadline = setTimeout(() => {
    deadline = setTimeout(() => {
      try { child.kill('SIGKILL'); } catch { /* @silent-fallback-ok: the child is already gone */ }
      finish(null);
    }, VERSION_PROBE_READ_MS);
    deadline.unref?.();
  }, versionProbeTimeoutMs());
  deadline.unref?.();
  try {
    child.stdout?.on('data', (chunk: Buffer) => { if (out.length < 4096) out += chunk.toString('utf-8'); });
    // @silent-fallback-ok: an unreadable CLI version is reported as null; each caller picks its own policy
    child.on('error', () => finish(null));
    child.on('close', (code) => finish(code === 0 ? parseVersion(out) : null));
  } catch {
    // @silent-fallback-ok: a child we cannot listen to is treated as unreadable
    try { child.kill('SIGKILL'); } catch { /* @silent-fallback-ok: the child is already gone */ }
    finish(null);
  }
  return probe;
}

/**
 * `codex --version` parsed; null when unreadable. Synchronous, for the one sync
 * caller that needs an answer (the topic resolver). A fresh cache entry is
 * returned as is; an expired one is returned too while a background probe
 * refreshes it. Only the very first read of a binary runs a bounded 2 s
 * synchronous probe (SIGKILL on the deadline), so a wedged binary can pause
 * this path at most once per process. Async callers use refreshCodexCliVersion.
 */
export function codexCliVersion(binaryPath: string): CodexCliVersion | null {
  if (!binaryPath) return null;
  const fresh = codexCliVersionCached(binaryPath);
  if (fresh !== undefined) return fresh;
  const stale = versionCache.get(binaryPath);
  if (stale) {
    void refreshCodexCliVersion(binaryPath);
    return stale.version;
  }
  let version: CodexCliVersion | null = null;
  const file = programFile(binaryPath);
  try {
    const out = withSyncOp(() => execFileSync(binaryPath, ['--version'], {
      encoding: 'utf-8', timeout: versionProbeTimeoutMs(), killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'ignore'],
    }));
    version = parseVersion(out);
  } catch { /* @silent-fallback-ok: an unreadable CLI version is reported as null; each caller picks its own policy */ }
  versionCache.set(binaryPath, { version, checkedAt: Date.now(), file });
  return version;
}

function atLeast(v: CodexCliVersion, min: CodexCliVersion): boolean {
  if (v.major !== min.major) return v.major > min.major;
  if (v.minor !== min.minor) return v.minor > min.minor;
  return v.patch >= min.patch;
}

/**
 * Whether this CLI can run the newer GPT-6.x ids (gpt-6.1-sol, gpt-6.2-sol,
 * gpt-6.2-astra) at the shared 0.166.0 floor. A model with its own higher
 * floor (gpt-6.3-astra) is checked with codexCliRunsModel. Fails closed: an
 * unreadable version answers false, so a session launch takes the
 * known-working older model.
 */
export function codexSupportsNewerModels(binaryPath: string): boolean {
  const v = codexCliVersion(binaryPath);
  return v !== null && atLeast(v, CODEX_NEWER_MODELS_MIN_CLI);
}

/** Kept for existing callers; same gate as codexSupportsNewerModels. */
export const codexSupportsGpt61Sol = codexSupportsNewerModels;

/**
 * Whether this CLI can run `model`, using that model's own floor
 * (codexMinCliFor). A model with no older-CLI fallback is always runnable.
 * Fails closed like codexSupportsNewerModels: an unreadable version answers false.
 */
export function codexCliRunsModel(binaryPath: string, model: string): boolean {
  if (!Object.hasOwn(CODEX_OLDER_CLI_FALLBACKS, model)) return true;
  const v = codexCliVersion(binaryPath);
  return v !== null && atLeast(v, codexMinCliFor(model));
}

function keeps(ok: boolean | null, unknownVersion: 'fallback' | 'keep'): boolean {
  return ok === true || (ok === null && unknownVersion === 'keep');
}

/**
 * Walk the fallback chain from `model`: keep the first id the CLI can run (or
 * whose answer is unknown under 'keep'), else step to its fallback. `canRun`
 * answers per id, so each id is checked against its own floor.
 */
function walkFallbacks(
  model: string,
  unknownVersion: 'fallback' | 'keep',
  canRun: (id: string) => boolean | null,
): string {
  let current = model;
  for (let hop = 0; hop < MAX_FALLBACK_HOPS; hop++) {
    const fallback = Object.hasOwn(CODEX_OLDER_CLI_FALLBACKS, current) ? CODEX_OLDER_CLI_FALLBACKS[current] : undefined;
    if (!fallback) return current;
    if (keeps(canRun(current), unknownVersion)) return current;
    current = fallback;
  }
  return current;
}

function versionRuns(v: CodexCliVersion | null, id: string): boolean | null {
  return v === null ? null : atLeast(v, codexMinCliFor(id));
}

/**
 * The model to launch on this CLI. Returns `model` unchanged unless it is a
 * newer id the CLI cannot run, in which case the older-CLI fallback is
 * returned. Each id is checked against its own floor (codexMinCliFor), and a
 * fallback that the CLI cannot run either is followed one step further
 * (gpt-6.3-astra -> gpt-6.2-astra -> gpt-6-astra).
 *
 * `unknownVersion` decides an unreadable version: 'fallback' (session
 * launches, which have no retry) or 'keep' (one-shot calls, which already
 * retry a refused model on CODEX_CHATGPT_FALLBACK_MODEL).
 *
 * Synchronous and NEVER spawns: it reads the cached probe. On a miss it starts
 * a background probe and treats the version as unknown for this call. Async
 * callers should use codexModelForCliAsync, which waits for the probe.
 */
export function codexModelForCli(
  model: string,
  binaryPath: string,
  unknownVersion: 'fallback' | 'keep',
  supported?: (binaryPath: string, model: string) => boolean | null,
): string {
  if (!Object.hasOwn(CODEX_OLDER_CLI_FALLBACKS, model)) return model;
  if (supported) return walkFallbacks(model, unknownVersion, (id) => supported(binaryPath, id));
  const v = codexCliVersionCached(binaryPath);
  if (v === undefined) void refreshCodexCliVersion(binaryPath);
  return walkFallbacks(model, unknownVersion, (id) => versionRuns(v ?? null, id));
}

/**
 * As codexModelForCli, but waits (without blocking the event loop) for the version
 * probe. A session launch ('fallback') has no retry, so it asks once more before an
 * unreadable version gives it an older model.
 */
export async function codexModelForCliAsync(
  model: string,
  binaryPath: string,
  unknownVersion: 'fallback' | 'keep',
): Promise<string> {
  if (!Object.hasOwn(CODEX_OLDER_CLI_FALLBACKS, model)) return model;
  const cached = codexCliVersionCached(binaryPath);
  let v = cached !== undefined ? cached : await refreshCodexCliVersion(binaryPath);
  if (v === null && unknownVersion === 'fallback') v = await refreshCodexCliVersion(binaryPath);
  return walkFallbacks(model, unknownVersion, (id) => versionRuns(v, id));
}

/**
 * Whether `<binaryPath>` accepts `--dangerously-bypass-hook-trust`.
 *
 * The flag was added in codex 0.133 ("Run enabled hooks without requiring
 * persisted hook trust for this invocation") and is ABSENT in 0.131/0.130.
 * instar launches codex with this flag so its OWN safety hooks
 * (installCodexHooks) run automatically with no interactive "trust these hooks?"
 * prompt — which would otherwise freeze an unattended/autonomous session. It is
 * safe-by-construction here: instar both writes the hooks and owns the launch
 * command, so there is no untrusted third-party hook to guard against, and the
 * agent cannot strip a flag from a launch it doesn't construct.
 *
 * Fails closed: any probe error (missing binary, timeout, non-zero exit) returns
 * false, so an undetectable/older codex simply omits the flag. The hooks still
 * block dangerous actions in that case — they just sit behind codex's interactive
 * trust prompt rather than running unprompted.
 */
export function codexSupportsHookTrustBypass(binaryPath: string): boolean {
  if (!binaryPath) return false;
  const cached = hookTrustBypassCache.get(binaryPath);
  if (cached !== undefined) return cached;
  let supported = false;
  try {
    const help = execFileSync(binaryPath, ['--help'], {
      encoding: 'utf-8',
      timeout: hookTrustProbeTimeoutMs(),
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    supported = help.includes('--dangerously-bypass-hook-trust');
  } catch {
    supported = false;
  }
  hookTrustBypassCache.set(binaryPath, supported);
  return supported;
}

/** Test-only: clear the memoization cache so a probe re-runs. */
export function __resetCodexCapabilityCache(): void {
  hookTrustBypassCache.clear();
  versionCache.clear();
  inflight.clear();
}
