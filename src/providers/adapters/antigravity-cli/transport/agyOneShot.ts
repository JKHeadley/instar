/**
 * Direct-spawn runner for one bounded `agy -p` run (the review lane, and any
 * caller that needs one agy run and its parsed result rather than a tmux job).
 *
 * NOT an internal LLM provider. Google terms clause 6 forbids "repurposing the
 * Antigravity harness to act as a raw model proxy for an external agent loop or
 * inference backend", so this is deliberately not a OneShotCompletion face, is
 * not reachable from intelligenceProviderFactory (which refuses
 * 'antigravity-cli'), and is only called for a whole agy agent run: a review
 * pass (read-only, `--mode plan --sandbox`) or an explicit job-shaped run.
 *
 * Discipline (mirrors grok's spawnGrokAndWait):
 *   - a host spawn-semaphore slot ('background' lane), bounded wait, shed on
 *     saturation — every LLM spawn rides that funnel;
 *   - child env from `buildAgyEnv` (HOME = signed-in home, metered keys
 *     stripped, auto-update off); the token is never touched;
 *   - prompt on STDIN as stream-json input, never argv;
 *   - its own process group, SIGTERM → SIGKILL (2 s) on our wall-clock
 *     timeout, which sits ABOVE agy's own `--print-timeout` so agy normally
 *     ends the run itself and reports `print_timeout`;
 *   - per-stream byte caps.
 */

import { execFile, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';

import {
  getHostSpawnSemaphore,
  resolveSpawnAcquireMs,
  resolveSpawnWaitersMax,
} from '../../../../core/hostSpawnSemaphore.js';
import { LlmCapacityUnavailableError } from '../../../../core/SpawnCapIntelligenceProvider.js';
import { SafeFsExecutor } from '../../../../core/SafeFsExecutor.js';
import { agyHomeIsSignedIn } from '../config.js';
import { buildAgyEnv } from '../policy.js';
import {
  type AgyErrorKind,
  AGY_LAUNCH_PROBE_MS,
  assessAgyResult,
  isAgyLaunchBlocked,
  parsePsCpuTime,
  classifyAgyFailure,
  extractAgyResultJson,
  scrubAgyText,
} from '../errors.js';
import {
  type AgyHeadlessMode,
  agyStreamJsonUserMessage,
  buildAgyHeadlessArgs,
} from './agyHeadless.js';
import { agyEnvAllowlist, filterAgyEnv } from './agyEnvIsolation.js';
import { agyLogCreditOverflowState, agyOwnLogRecords } from '../observability/sessionId.js';
import { isAgyRunLogPath, markAgyRunLogFinished, markAgyRunLogLive, pruneAgyRunLogs, readAgyLogHead } from '../slotFolder.js';

export const AGY_ONESHOT_MAX_OUTPUT_BYTES = 8 * 1024 * 1024;
/** Our kill sits this far past agy's own --print-timeout. */
export const AGY_ONESHOT_KILL_GRACE_MS = 15_000;

export interface AgyOneShotOptions {
  bin: string;
  home: string;
  /** Working directory: a fresh workspace, never a repository or the home. */
  cwd: string;
  prompt: string;
  mode: AgyHeadlessMode;
  sandbox?: boolean;
  model?: string;
  jsonSchema?: string;
  /** agy's --print-timeout, whole seconds (> 0 for this runner). */
  timeoutSec: number;
  /** Run log path (absolute). */
  logFile: string;
  signal?: AbortSignal;
  maxOutputBytes?: number;
  /** Test seam: the env base (defaults to process.env). */
  baseEnv?: NodeJS.ProcessEnv;
  /** Test seam: when the launch-blocked probe runs (default 30 s, spec §7 row 4). */
  launchProbeMs?: number;
  /** Test seam: CPU seconds used so far by a pid (default `ps -o time=`); null = unreadable. */
  readCpuSeconds?: (pid: number) => Promise<number | null>;
  /**
   * `stream-json` (default): the prompt goes on stdin. `json`: the prompt goes
   * on argv (`-p=`) — only for prompts holding nothing private (the canary's
   * schema run, spec §4.3).
   */
  outputFormat?: 'stream-json' | 'json';
  /** Return agy's raw stdout as `transcript` (the canary reads its tool steps). */
  keepTranscript?: boolean;
  /**
   * D24: called when the run's own log shows agy INHERITED `useG1Credits=true`
   * (AI-credit overflow did not stay off). The caller closes the account and files
   * the repair record (agySessionPlacement.checkAgyRunCreditOverflow); the result
   * also carries `creditOverflowOn: true` and is never reported as a success.
   */
  onCreditOverflowOn?: (logFile: string) => void;
  /**
   * D74: 'review' (default — the review lane, canary and probes) carries NO INSTAR_*
   * variables into agy; 'work' keeps them (a session/job-class one-shot).
   */
  envPurpose?: 'work' | 'review';
}

/** CPU seconds a process has used, from `ps`; null when unreadable (never classifies). */
export function readPsCpuSeconds(pid: number): Promise<number | null> {
  return new Promise((resolve) => {
    execFile('ps', ['-o', 'time=', '-p', String(pid)], { timeout: 5000 }, (err, stdout) => {
      if (err) return resolve(null);
      resolve(parsePsCpuTime(String(stdout)));
    });
  });
}

export interface AgyUsage {
  inputTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  cacheReadTokens: number;
  totalTokens: number;
}

export type AgyOneShotResult =
  | {
      ok: true;
      response: string;
      structuredOutput: unknown;
      conversationId: string | null;
      usage: AgyUsage | null;
      durationSeconds: number | null;
      /** The model label agy reported it selected (from the run log), or null. */
      selectedModelLabel: string | null;
      /** agy's raw stdout, only with `keepTranscript`. */
      transcript?: string;
      creditOverflowOn?: false;
    }
  | {
      ok: false;
      kind: AgyErrorKind | 'denied-actions' | 'empty' | 'unparseable' | 'capacity';
      message: string;
      exitCode: number | null;
      usage: AgyUsage | null;
      selectedModelLabel: string | null;
      /** agy's raw stdout, only with `keepTranscript`. */
      transcript?: string;
      /** D24: the run log showed AI-credit overflow ON; the run is refused as a result. */
      creditOverflowOn?: boolean;
    };

function readUsage(result: Record<string, unknown> | null): AgyUsage | null {
  const u = result?.usage as Record<string, unknown> | undefined;
  if (!u || typeof u !== 'object') return null;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  return {
    inputTokens: n(u.input_tokens),
    outputTokens: n(u.output_tokens),
    thinkingTokens: n(u.thinking_tokens),
    cacheReadTokens: n(u.cache_read_tokens),
    totalTokens: n(u.total_tokens),
  };
}

/**
 * The LAST `Propagating selected model override to backend: label="…"` line
 * in the run log: the model agy SELECTED (it exposes no serving-model field —
 * spec §0, so this is `selection`-level evidence only).
 */
export function parseAgySelectedModel(logText: string): string | null {
  // D70: agy's own records only (a tool result could print the same words).
  let label: string | null = null;
  for (const r of agyOwnLogRecords(logText)) {
    const m = /selected model override to backend:\s*label="([^"]{1,80})"/.exec(r.message);
    if (m) label = m[1] ?? null;
  }
  return label;
}

function readLogSelectedModel(logFile: string): string | null {
  try {
    return parseAgySelectedModel(fs.readFileSync(logFile, 'utf8'));
  } catch {
    // @silent-fallback-ok — no log means no selection evidence; callers book the family `unknown`.
    return null;
  }
}

const SLOT_POLL_MS = 100;
let activeWaiters = 0;

async function acquireSlot(signal?: AbortSignal): Promise<string> {
  const semaphore = getHostSpawnSemaphore();
  const slotId = `antigravity-cli-${randomUUID()}`;
  if (semaphore.acquire(slotId, 'background')) return slotId;
  if (activeWaiters >= resolveSpawnWaitersMax()) throw new LlmCapacityUnavailableError('waiters-full', 0);
  activeWaiters++;
  const start = Date.now();
  try {
    const budget = resolveSpawnAcquireMs();
    while (Date.now() - start < budget) {
      if (signal?.aborted) throw Object.assign(new Error('Aborted'), { name: 'AbortError' });
      await new Promise<void>((r) => setTimeout(r, SLOT_POLL_MS).unref?.());
      if (semaphore.acquire(slotId, 'background')) return slotId;
    }
  } finally {
    activeWaiters--;
  }
  throw new LlmCapacityUnavailableError('acquire-timeout', Date.now() - start);
}

/**
 * Run agy once and return its parsed outcome. Never resolves `ok: true` for a
 * run that did no work (denied actions, empty response, unparseable output).
 * Throws only for an abort; every other failure is a classified result.
 */
export async function runAgyOneShot(o: AgyOneShotOptions): Promise<AgyOneShotResult> {
  if (!(o.timeoutSec > 0)) throw new Error('runAgyOneShot: timeoutSec must be > 0');
  if (!agyHomeIsSignedIn(o.home)) {
    // agy without a login waits 60 s for a pasted code before failing; refuse first.
    return { ok: false, kind: 'auth-required', message: 'agy home is not signed in', exitCode: null, usage: null, selectedModelLabel: null };
  }
  const jsonOut = o.outputFormat === 'json';
  const args = buildAgyHeadlessArgs({
    ...(jsonOut ? { prompt: o.prompt } : { promptFile: '<stdin>' }),
    mode: o.mode,
    ...(o.sandbox ? { sandbox: true } : {}),
    ...(o.model ? { model: o.model } : {}),
    ...(o.jsonSchema ? { jsonSchema: o.jsonSchema } : {}),
    timeoutSec: o.timeoutSec,
    logFile: o.logFile,
    outputFormat: jsonOut ? 'json' : 'stream-json',
  });
  // D12/D34: a log in a slot's run-logs folder gets the 0700 folder and is live (never
  // pruned) for the run; any other location still gets a private folder.
  const inRunLogs = isAgyRunLogPath(o.logFile);
  fs.mkdirSync(path.dirname(o.logFile), { recursive: true, mode: 0o700 });
  if (inRunLogs) fs.chmodSync(path.dirname(o.logFile), 0o700);
  markAgyRunLogLive(o.logFile);

  let slotId: string;
  try {
    slotId = await acquireSlot(o.signal);
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    return { ok: false, kind: 'capacity', message: (err as Error).message, exitCode: null, usage: null, selectedModelLabel: null };
  }

  const maxBytes = o.maxOutputBytes ?? AGY_ONESHOT_MAX_OUTPUT_BYTES;
  let raw: { exitCode: number | null; stdout: string; stderr: string; spawnError?: NodeJS.ErrnoException; killedByUs: boolean; launchBlocked?: boolean };
  try {
    raw = await new Promise((resolve, reject) => {
      const child = spawn(o.bin, args, {
        cwd: o.cwd,
        // D25: only allowlisted variables reach agy, whatever buildAgyEnv passes through.
        env: filterAgyEnv(buildAgyEnv(o.baseEnv ?? process.env, o.home), agyEnvAllowlist(o.envPurpose ?? 'review')),
        stdio: ['pipe', 'pipe', 'pipe'],
        detached: true, // own process group: a kill reaches agy's helpers too
      });
      const out: Buffer[] = [];
      const errChunks: Buffer[] = [];
      let outBytes = 0;
      let errBytes = 0;
      let killedByUs = false;
      let launchBlocked = false;
      let exited = false;
      let aborted = false;
      const killGroup = () => {
        try { if (child.pid) process.kill(-child.pid, 'SIGTERM'); } catch { /* @silent-fallback-ok — already gone */ }
        setTimeout(() => {
          try { if (child.pid) process.kill(-child.pid, 'SIGKILL'); } catch { /* @silent-fallback-ok — already gone */ }
        }, 2000).unref();
      };
      const timer = setTimeout(() => { killedByUs = true; killGroup(); }, o.timeoutSec * 1000 + AGY_ONESHOT_KILL_GRACE_MS);
      timer.unref();
      // Spec §7 row 4: a launch the OS blocked (Gatekeeper hang at _dyld_start)
      // prints nothing and burns no CPU. Only that combination classifies.
      const probeMs = o.launchProbeMs ?? AGY_LAUNCH_PROBE_MS;
      const probe = setTimeout(() => {
        if (exited || outBytes + errBytes > 0 || !child.pid) return;
        void (o.readCpuSeconds ?? readPsCpuSeconds)(child.pid).then((cpuSeconds) => {
          if (isAgyLaunchBlocked({ elapsedMs: Math.max(probeMs, AGY_LAUNCH_PROBE_MS) /* the seam shortens the wait, not the rule */, outputBytes: outBytes + errBytes, exited, cpuSeconds })) {
            launchBlocked = true;
            killGroup();
          }
        }, () => { /* @silent-fallback-ok — an unreadable CPU reading never classifies */ });
      }, probeMs);
      probe.unref();
      const onAbort = () => { aborted = true; killGroup(); };
      o.signal?.addEventListener('abort', onAbort, { once: true });
      child.stdout.on('data', (b: Buffer) => {
        if (outBytes >= maxBytes) { killedByUs = true; killGroup(); return; }
        out.push(b.subarray(0, maxBytes - outBytes));
        outBytes += Math.min(b.length, maxBytes - outBytes);
      });
      child.stderr.on('data', (b: Buffer) => {
        if (errBytes >= maxBytes) return; // drain and discard
        errChunks.push(b.subarray(0, maxBytes - errBytes));
        errBytes += Math.min(b.length, maxBytes - errBytes);
      });
      child.on('error', (e: NodeJS.ErrnoException) => {
        exited = true;
        clearTimeout(timer);
        clearTimeout(probe);
        o.signal?.removeEventListener('abort', onAbort);
        resolve({ exitCode: e.code === 'ENOENT' ? 127 : null, stdout: '', stderr: String(e.message), spawnError: e, killedByUs: false });
      });
      child.on('close', (code) => {
        exited = true;
        clearTimeout(timer);
        clearTimeout(probe);
        o.signal?.removeEventListener('abort', onAbort);
        if (aborted) return reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
        resolve({
          exitCode: code,
          stdout: Buffer.concat(out).toString('utf8'),
          stderr: Buffer.concat(errChunks).toString('utf8'),
          killedByUs,
          launchBlocked,
        });
      });
      child.stdin.on('error', () => { /* @silent-fallback-ok — EPIPE when agy exits early; the close handler reports */ });
      child.stdin.end(jsonOut ? '' : `${agyStreamJsonUserMessage(o.prompt)}\n`);
    });
  } finally {
    try { getHostSpawnSemaphore().release(slotId); } catch { /* @silent-fallback-ok — double release is a no-op */ }
  }

  const selectedModelLabel = readLogSelectedModel(o.logFile);
  markAgyRunLogFinished(o.logFile);
  if (inRunLogs) pruneAgyRunLogs(path.dirname(o.logFile));
  const transcript = o.keepTranscript ? { transcript: raw.stdout } : {};
  // D24: the post-run log check — AI-credit overflow must have stayed off.
  if (agyLogCreditOverflowState(readAgyLogHead(o.logFile, 4 * 1024 * 1024)) === 'inherited-on') {
    try { o.onCreditOverflowOn?.(o.logFile); } catch { /* @silent-fallback-ok — the refusal below stands either way */ }
    return {
      ok: false,
      kind: 'unknown',
      message: 'agy run log shows AI-credit overflow was ON (useG1Credits inherited true); result refused and the account closed',
      exitCode: raw.exitCode,
      usage: readUsage(extractAgyResultJson(raw.stdout)),
      selectedModelLabel,
      creditOverflowOn: true,
      ...transcript,
    };
  }
  const result = extractAgyResultJson(raw.stdout);
  const usage = readUsage(result);
  if (raw.launchBlocked) {
    return {
      ok: false,
      kind: 'not-installed',
      message: 'agy launch blocked: no output and no CPU 30 s after launch (Gatekeeper-style hang); killed',
      exitCode: raw.exitCode,
      usage,
      selectedModelLabel,
      ...transcript,
    };
  }
  if (raw.killedByUs) {
    return { ok: false, kind: 'timeout', message: 'agy run killed at the wall-clock bound', exitCode: raw.exitCode, usage, selectedModelLabel, ...transcript };
  }
  if (!result) {
    const kind = raw.exitCode === 0 ? 'unparseable' : classifyAgyFailure(raw.exitCode, raw.stderr);
    return { ok: false, kind, message: scrubAgyText(raw.stderr).slice(0, 500), exitCode: raw.exitCode, usage, selectedModelLabel, ...transcript };
  }
  const assessment = assessAgyResult(result, raw.exitCode, raw.stderr);
  switch (assessment.outcome) {
    case 'success':
      return {
        ok: true,
        response: assessment.response,
        structuredOutput: result.structured_output ?? null,
        conversationId: typeof result.conversation_id === 'string' && result.conversation_id ? result.conversation_id : null,
        usage,
        durationSeconds: typeof result.duration_seconds === 'number' ? result.duration_seconds : null,
        selectedModelLabel,
        ...transcript,
      };
    case 'error':
      return { ok: false, kind: assessment.kind, message: assessment.message, exitCode: raw.exitCode, usage, selectedModelLabel, ...transcript };
    case 'denied-actions':
      return { ok: false, kind: 'denied-actions', message: `agy auto-denied: ${assessment.actions.join(', ')}`, exitCode: raw.exitCode, usage, selectedModelLabel, ...transcript };
    case 'empty':
      return { ok: false, kind: 'empty', message: 'agy returned an empty response', exitCode: raw.exitCode, usage, selectedModelLabel, ...transcript };
    default:
      return { ok: false, kind: 'unparseable', message: 'agy result envelope unparseable', exitCode: raw.exitCode, usage, selectedModelLabel, ...transcript };
  }
}

/** Remove a scratch directory through the audited funnel (best-effort). */
export function removeAgyScratch(dir: string, operation: string): void {
  try {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation });
  } catch {
    // @silent-fallback-ok — a leftover scratch dir is harmless and swept later.
  }
}
