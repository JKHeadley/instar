/**
 * Billing + identity policy for the antigravity-cli adapter.
 *
 * Every agy child (interactive topic session, headless job, review pass) runs
 * under `buildAgyEnv`, which:
 *   - builds the env from an ALLOWLIST (round-7 D25: PATH, HOME, USER, LOGNAME,
 *     SHELL, LANG, LC_*, TERM, TMPDIR, TZ, INSTAR_* session vars,
 *     AGY_CLI_DISABLE_AUTO_UPDATE) — nothing else from the parent reaches agy,
 *     so a metered key under ANY name stays out; subscription (AI Pro) consumer
 *     auth is the only path. `AGY_FORBIDDEN_ENV_VARS` stays as the named list
 *     the tests and the interactive launch double-check against;
 *   - sets HOME to the signed-in account home, so agy reads ITS OWN login from
 *     `<home>/.gemini/antigravity-cli/` (Instar never touches the token —
 *     Google terms clause 6);
 *   - pins `AGY_CLI_DISABLE_AUTO_UPDATE=true`, as the Homebrew wrapper does,
 *     so a run never self-updates mid-task even when the cask binary is
 *     invoked directly.
 *
 * `probeAgyIdentity` answers "which Google account is this home signed in
 * as?" WITHOUT reading the token: it runs
 * `agy --settings '{"useG1Credits":false}' --log-file <tmp> models` (the flags
 * must come BEFORE the subcommand) and parses agy's own log line
 * `applyAuthResult: email=<email>, authMethod=<method>`. The same run's stdout
 * is agy's model list (`<id>\t<label>` per line), used for model pins (D15).
 *
 * `useG1Credits:false` rides even this model-list call (D14): verified on the
 * Studio 2026-12-01 (agy 1.5.21) that `models` accepts `--settings` (exit 0)
 * and that an unknown key there fails loudly (`unknown setting`, exit 1), so the
 * setting is parsed, not ignored.
 *
 * Token-file existence is only a SYMBOL that a home is signed in (adversarial
 * P1); this probe's log line is the corroboration (`verifyAgyHomeIdentity`
 * records it for the admission gates in admission.ts).
 */

import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { SafeFsExecutor } from '../../../core/SafeFsExecutor.js';
import { AGY_NO_CREDIT_OVERFLOW_ARGS, AGY_NO_CREDIT_OVERFLOW_SETTINGS } from './transport/agyHeadless.js';
import { noteAgyCredits, noteAgyIdentity, type AgyCreditVerdict } from './admission.js';
import { agySlotFolderOf } from './config.js';
import { agyOwnLogRecords } from './observability/sessionId.js';
import { createAgyRunLog, markAgyRunLogFinished, readAgyLogHead } from './slotFolder.js';

/**
 * Variables that must never reach an agy child. Any of these could route a
 * run to a metered Google/Vertex API (or leak another vendor's key into a
 * Google process).
 */
export const AGY_FORBIDDEN_ENV_VARS: readonly string[] = Object.freeze([
  'GEMINI_API_KEY',
  'GOOGLE_API_KEY',
  'GOOGLE_GENAI_API_KEY',
  'GOOGLE_APPLICATION_CREDENTIALS',
  'GOOGLE_CLOUD_PROJECT',
  'ANTHROPIC_API_KEY',
  'OPENAI_API_KEY',
  // Read by the agy 1.5.21 binary itself: a metered gateway and the ADC path
  // (Helper 2 probe). Same no-metered-run basis as the keys above.
  'AGY_LLM_GATEWAY_API_KEY',
  'AGY_LLM_GATEWAY_HEADERS',
  'AGY_LLM_GATEWAY_MODELS',
  'AGY_ADC_AUTH',
]);

/** The names a parent env may pass to agy (D25). `LC_*` and `INSTAR_*` are prefixes. */
export const AGY_ENV_ALLOWLIST: readonly string[] = Object.freeze([
  'PATH', 'HOME', 'USER', 'LOGNAME', 'SHELL', 'LANG', 'TERM', 'TMPDIR', 'TZ', 'AGY_CLI_DISABLE_AUTO_UPDATE',
]);
export const AGY_ENV_ALLOWED_PREFIXES: readonly string[] = Object.freeze(['LC_', 'INSTAR_']);

/**
 * Which kind of agy run an environment is for (D74). 'work' (sessions, jobs) keeps
 * the INSTAR_* session variables, as Claude and Codex sessions do; 'review'
 * (reviews, the canary, identity / credit / model / usage probes, the sign-in pane)
 * gets NONE of them, so the agent's auth token never reaches such a child.
 */
export type AgyEnvPurposeC = 'work' | 'review';

export function agyEnvNameAllowed(name: string, purpose: AgyEnvPurposeC = 'work'): boolean {
  if (AGY_FORBIDDEN_ENV_VARS.includes(name)) return false;
  if (purpose === 'review' && name.startsWith('INSTAR_')) return false;
  return AGY_ENV_ALLOWLIST.includes(name) || AGY_ENV_ALLOWED_PREFIXES.some((p) => name.startsWith(p));
}

/**
 * Child env for an agy run (D25): ONLY the allowlisted names are copied from
 * `base`; HOME is set to the signed-in home and auto-update disabled. Never
 * mutates `base`. `purpose` 'review' drops every INSTAR_* variable (D74).
 */
export function buildAgyEnv(base: NodeJS.ProcessEnv, home: string, purpose: AgyEnvPurposeC = 'work'): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(base)) {
    if (value !== undefined && agyEnvNameAllowed(key, purpose)) env[key] = value;
  }
  env['HOME'] = home;
  env['AGY_CLI_DISABLE_AUTO_UPDATE'] = 'true';
  return env;
}

export interface AgyIdentity {
  email: string | null;
  authMethod: string | null;
}

/**
 * Parse agy's run log for the auth result (D70): only agy's OWN records count
 * (the anchored `I1201 21:32:10.334784 1 server.go:3962] ` prefix; records carrying
 * user, model or tool text are ignored), and only the FIRST `applyAuthResult`
 * record — a later line, wherever it came from, cannot re-point the identity.
 */
export function parseAgyAuthLog(logText: string): AgyIdentity {
  for (const r of agyOwnLogRecords(logText)) {
    const m = /^applyAuthResult:\s*email=([^,\s]*)(?:,\s*authMethod=([A-Za-z0-9_-]*))?/.exec(r.message);
    if (!m) continue;
    return { email: m[1] && m[1].includes('@') ? m[1] : null, authMethod: m[2] ? m[2] : null };
  }
  return { email: null, authMethod: null };
}

/** Upper bound for the identity probe; `models` returns in a few seconds when signed in. */
export const AGY_IDENTITY_PROBE_TIMEOUT_MS = 45_000;

/** agy's model list from `agy models` stdout: `<id>\t<label>` lines (ids are lowercase slugs). */
export function parseAgyModelList(stdout: string): Array<{ id: string; label: string }> {
  const out: Array<{ id: string; label: string }> = [];
  for (const line of (stdout ?? '').split(/\r?\n/)) {
    const m = line.match(/^([a-z0-9][a-z0-9._-]{0,79})\t(.+)$/);
    if (m) out.push({ id: m[1]!, label: m[2]!.trim() });
  }
  return out;
}

/** The argv of the identity / model-list probe (exported for the D14 test). */
export function buildAgyProbeArgs(logFile: string): string[] {
  return [...AGY_NO_CREDIT_OVERFLOW_ARGS, '--log-file', logFile, 'models'];
}

export interface AgyProbeResult extends AgyIdentity {
  /** The model list printed by the same run; empty when agy printed none. */
  models: Array<{ id: string; label: string }>;
}

/** Test seam for the probe's process call. */
export type AgyProbeExec = (
  bin: string,
  args: string[],
  opts: { env: NodeJS.ProcessEnv; cwd: string; timeout: number },
) => Promise<{ stdout: string }>;

const defaultProbeExec: AgyProbeExec = (bin, args, opts) => new Promise((resolve) => {
  execFile(bin, args, { ...opts, maxBuffer: 1024 * 1024 }, (_err, stdout) => {
    // The exit status does not decide the answer — the log line does. A
    // non-zero exit with a parsed identity is still that identity; a zero
    // exit with no line is still "not verified".
    resolve({ stdout: String(stdout ?? '') });
  });
});

/**
 * Run `agy models` once under `home` and return the identity from agy's own log
 * plus the printed model list. Never throws: any failure resolves to nulls and an
 * empty list, which callers treat as "not verified" — never as a pass.
 */
export async function probeAgy(
  bin: string,
  home: string,
  exec: AgyProbeExec = defaultProbeExec,
  timeoutMs: number = AGY_IDENTITY_PROBE_TIMEOUT_MS,
): Promise<AgyProbeResult> {
  let dir: string | null = null;
  let logFile: string | null = null;
  try {
    dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'agy-identity-'));
    // D12/D34/P8: the probe's log lives in the slot's run-logs, kind 'probe' (its
    // own ring of the newest 5) — it names the signed-in email, never in shared tmp.
    logFile = createAgyRunLog(home, 'probe', 'identity', Date.now());
    const { stdout } = await exec(bin, buildAgyProbeArgs(logFile), {
      env: buildAgyEnv(process.env, home, 'review'),
      cwd: dir,
      timeout: timeoutMs,
    });
    const models = parseAgyModelList(stdout);
    const logText = readAgyLogHead(logFile);
    if (!logText) return { email: null, authMethod: null, models }; // no log: agy never got to auth → unverified
    return { ...parseAgyAuthLog(logText), models };
  } catch {
    // @silent-fallback-ok — the probe's contract is "null = not verified"; callers surface it.
    return { email: null, authMethod: null, models: [] };
  } finally {
    if (logFile) markAgyRunLogFinished(logFile);
    if (dir) {
      try {
        SafeFsExecutor.safeRmSync(dir, {
          recursive: true,
          force: true,
          operation: 'antigravity-cli/policy:identity-probe-cleanup',
        });
      } catch {
        // @silent-fallback-ok — a leftover empty temp dir is harmless; the OS tmp sweep reclaims it.
      }
    }
  }
}

/**
 * Probe which account a home is signed in as. Never throws: any failure
 * (binary missing, timeout, not signed in, unparseable log) resolves to
 * `{ email: null, authMethod: null }`, which callers treat as "sign-in
 * needed / not verified" — never as a pass.
 */
export async function probeAgyIdentity(bin: string, home: string, exec?: AgyProbeExec): Promise<AgyIdentity> {
  const r = await probeAgy(bin, home, exec);
  return { email: r.email, authMethod: r.authMethod };
}

/**
 * Probe a home and record the answer for the spawn gates (admission.ts): the
 * corroboration behind the token-file symbol. Returns the gate's verdict.
 *
 * D24: callers run this only on a binary already verified — the §3.4 upgrade
 * step right after its signature check, and `confirmAgyChosenIdentity` after the
 * stat-cached version gate. `timeoutMs` is 15 s for the chosen candidate (D33).
 */
export async function verifyAgyHomeIdentity(
  bin: string,
  home: string,
  expectedEmail: string | null,
  exec?: AgyProbeExec,
  nowMs: () => number = Date.now,
  timeoutMs: number = AGY_IDENTITY_PROBE_TIMEOUT_MS,
): Promise<{ verdict: 'match' | 'mismatch' | 'unverified'; probe: AgyProbeResult; credits?: Promise<AgyCreditVerdict> }> {
  const probe = await probeAgy(bin, home, exec, timeoutMs);
  const verdict = noteAgyIdentity({ home, observedEmail: probe.email, expectedEmail, nowMs: nowMs(), source: 'probe' });
  // D61/P8: the AI-credit balance is read with the identity probe (same cadence,
  // same isolated env), in the BACKGROUND with a 15 s cap, once per account per
  // machine per identity-cache period; a timeout is unknown.
  const credits = verdict === 'match' ? readAgyCreditsInBackground(bin, home, exec, nowMs) : null;
  return { verdict, probe, ...(credits ? { credits } : {}) };
}

/** The /credits read's cap (P8). */
export const AGY_CREDITS_PROBE_TIMEOUT_MS = 15_000;
/** Once per account per machine per identity-cache period (P8). */
const AGY_CREDITS_MIN_INTERVAL_MS = 10 * 60_000;
const creditsInFlight = new Map<string, Promise<AgyCreditVerdict>>();
const creditsLastStart = new Map<string, number>();

/**
 * P23: one /credits run at a time per machine, near-wall reads (the D108/D119 watch)
 * ahead of routine reads (the identity-probe cadence). A routine read already
 * running is not interrupted; the next free turn goes to a waiting near-wall read.
 */
export const AGY_CREDITS_CONCURRENCY = 1;
type CreditsPriority = 'near-wall' | 'routine';
const creditsQueue: Array<{ priority: CreditsPriority; start: () => void }> = [];
let creditsActive = 0;
function pumpCredits(): void {
  while (creditsActive < AGY_CREDITS_CONCURRENCY && creditsQueue.length > 0) {
    const i = creditsQueue.findIndex((j) => j.priority === 'near-wall');
    const [job] = creditsQueue.splice(i >= 0 ? i : 0, 1);
    creditsActive++;
    job!.start();
  }
}
function scheduleCredits<T>(priority: CreditsPriority, fn: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    creditsQueue.push({
      priority,
      start: () => { fn().then(resolve, reject).finally(() => { creditsActive--; pumpCredits(); }); },
    });
    pumpCredits();
  });
}

/**
 * D108/D119: a /credits read for the watch, ahead of routine probes (P23). Returns
 * the raw balance (null = unknown) WITHOUT recording it — the watch compares it with
 * the last read and records it itself. No 10-minute throttle (the watch paces itself).
 */
export function readAgyCreditsNearWall(bin: string, home: string, exec: AgyProbeExec = defaultProbeExec): Promise<number | null> {
  return scheduleCredits('near-wall', () => probeAgyCredits(bin, home, exec, AGY_CREDITS_PROBE_TIMEOUT_MS));
}

/**
 * Start (or join) the background balance read for a home's account. Returns the
 * verdict promise (never rejects); null when one ran within the period.
 */
export function readAgyCreditsInBackground(
  bin: string,
  home: string,
  exec: AgyProbeExec = defaultProbeExec,
  nowMs: () => number = Date.now,
  accountId: string | null = null,
): Promise<AgyCreditVerdict> | null {
  const key = agySlotFolderOf(home) ?? home;
  const running = creditsInFlight.get(key);
  if (running) return running;
  const last = creditsLastStart.get(key);
  if (last !== undefined && nowMs() - last < AGY_CREDITS_MIN_INTERVAL_MS) return null;
  creditsLastStart.set(key, nowMs());
  const p = (async (): Promise<AgyCreditVerdict> => {
    try {
      const remaining = await scheduleCredits('routine', () => probeAgyCredits(bin, home, exec, AGY_CREDITS_PROBE_TIMEOUT_MS));
      return noteAgyCredits({ home, remaining, nowMs: nowMs(), accountId });
    } catch {
      return 'unknown'; // @silent-fallback-ok — P8: an unreadable or timed-out read is unknown
    } finally {
      creditsInFlight.delete(key);
    }
  })();
  creditsInFlight.set(key, p);
  return p;
}

/** Test seam. */
export function resetAgyCreditsReadsForTests(): void {
  creditsInFlight.clear();
  creditsLastStart.clear();
  creditsQueue.length = 0;
  creditsActive = 0;
}

// ── AI-credit balance (round-7 D61) ─────────────────────────────────────────

/**
 * agy 1.5.21 never logs the useG1Credits setting, so a run log cannot show it
 * applied. The corroboration is the AI-credit balance:
 * `agy -p /credits --output-format json --settings '{"useG1Credits":false}'`
 * (a local command: `usage.total_tokens` 0) prints
 * `{"status":"SUCCESS",…,"command":{"name":"credits","data":{"remaining_credits":0,…}}}`
 * (measured on the Studio 2026-12-01 22:18).
 */
export function buildAgyCreditsArgs(logFile?: string): string[] {
  return ['-p', '/credits', '--output-format', 'json', '--settings', AGY_NO_CREDIT_OVERFLOW_SETTINGS, ...(logFile ? ['--log-file', logFile] : [])];
}

/** The remaining AI-credit balance from `/credits` JSON output, or null when unreadable. */
export function parseAgyCredits(stdout: string): number | null {
  const text = String(stdout ?? '');
  const candidates = [text.trim(), ...text.split(/\r?\n/).map((l) => l.trim())].filter((l) => l.startsWith('{'));
  for (const c of candidates) {
    try {
      const v = JSON.parse(c) as { status?: unknown; command?: { name?: unknown; data?: { remaining_credits?: unknown } }; result?: unknown };
      const cmd = v?.command ?? (v?.result as { command?: typeof v.command } | undefined)?.command;
      if (cmd?.name !== 'credits') continue;
      const n = cmd.data?.remaining_credits;
      const num = typeof n === 'number' ? n : typeof n === 'string' && n.trim() !== '' ? Number(n) : NaN;
      if (Number.isFinite(num) && num >= 0) return num;
    } catch {
      // @silent-fallback-ok — not this line; the next candidate (or null = unknown) decides
    }
  }
  return null;
}

/** Read the balance in a home. Never throws: any failure is null (unknown, D61). */
export async function probeAgyCredits(
  bin: string,
  home: string,
  exec: AgyProbeExec = defaultProbeExec,
  timeoutMs: number = AGY_IDENTITY_PROBE_TIMEOUT_MS,
): Promise<number | null> {
  let dir: string | null = null;
  let logFile: string | null = null;
  try {
    dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'agy-credits-'));
    // P8: the /credits run's log joins the identity-probe ring of 5.
    logFile = createAgyRunLog(home, 'probe', 'credits', Date.now());
    const { stdout } = await exec(bin, buildAgyCreditsArgs(logFile), { env: buildAgyEnv(process.env, home, 'review'), cwd: dir, timeout: timeoutMs });
    return parseAgyCredits(stdout);
  } catch {
    return null; // @silent-fallback-ok — unreadable balance = unknown; admission continues only for an account never seen above 0 (P24/D117)
  } finally {
    if (logFile) markAgyRunLogFinished(logFile);
    if (dir) {
      try { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'antigravity-cli/policy:credits-probe-cleanup' }); } catch { /* @silent-fallback-ok — empty temp dir */ }
    }
  }
}

// ── review-lane confinement (round-7 D29, D44) ──────────────────────────────

/**
 * Confinement-relevant settings pinned through `--settings` on EVERY review launch
 * (D44), so the canary record holds whatever the account's own settings say.
 * Verified on the Studio 2026-12-01 (agy 1.5.21, `agy --settings <json> models`):
 * `enableTerminalSandbox` and `trustedWorkspaces` are accepted; `plugins`,
 * `enabledPlugins`, `mcpServers` and `disabledTools` are REJECTED ("unknown
 * setting"), so MCP servers and plugins are kept out by the toolless-home config
 * gate (admission.agyConfigDrift) and the integrity manifest instead.
 */
export const AGY_REVIEW_PINNED_SETTINGS: Readonly<Record<string, unknown>> = Object.freeze({
  useG1Credits: false,
  enableTerminalSandbox: true,
  trustedWorkspaces: [],
});
export const AGY_REVIEW_PINNED_SETTINGS_JSON = JSON.stringify(AGY_REVIEW_PINNED_SETTINGS);

/**
 * The review launch's argv shape with the per-pass values (prompt, log file,
 * timeout, model) normalised — the third part of the canary key (D44). Any change
 * to the flags a review pass runs with changes the hash and voids the record.
 */
export function agyReviewArgvHash(argv: readonly string[]): string {
  const norm: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === '--log-file' || a === '--print-timeout' || a === '--model' || a === '--json-schema') { norm.push(a, '<v>'); i++; continue; }
    if (a.startsWith('-p=')) { norm.push('-p=<prompt>'); continue; }
    norm.push(a);
  }
  return createHash('sha256').update(JSON.stringify(norm)).digest('hex').slice(0, 16);
}

/** Names agy treats as instructions or config when they sit in a workspace (D29). */
const AGY_INSTRUCTION_NAMES = new Set(['gemini.md', 'agents.md', 'agent.md', 'claude.md']);

/** Is `name` a payload file name a review workspace may hold? Neutral `doc-NN.md` only (D29, D44). */
export function agyReviewPayloadNameAllowed(name: string): boolean {
  if (name.startsWith('.')) return false; // .agent/, .agents/, .gemini/, any dot entry (D44)
  if (AGY_INSTRUCTION_NAMES.has(name.toLowerCase())) return false;
  return /^doc-\d{2,3}\.(md|txt|json)$/.test(name);
}

/** The neutral payload name for the n-th (1-based) document. */
export function agyReviewPayloadName(n: number, ext: 'md' | 'txt' | 'json' = 'md'): string {
  return `doc-${String(n).padStart(2, '0')}.${ext}`;
}

/**
 * Refuse a review workspace holding anything but neutral payload files: any
 * dot-directory or dot-file, any instruction name (GEMINI.md, AGENTS.md, …), any
 * subdirectory. Returns the offending names (empty = clean).
 */
export function agyReviewWorkspaceViolations(dir: string): string[] {
  let entries: fs.Dirent[] = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; /* @silent-fallback-ok — an absent workspace holds nothing */ }
  return entries
    .filter((e) => !(e.isFile() && agyReviewPayloadNameAllowed(e.name)))
    .map((e) => (e.isDirectory() ? `${e.name}/` : e.name));
}

/** Write payload documents under neutral names; returns the names written. Never writes an instruction name. */
export function writeAgyReviewPayload(dir: string, docs: readonly string[]): string[] {
  const names: string[] = [];
  docs.forEach((text, i) => {
    const name = agyReviewPayloadName(i + 1);
    fs.writeFileSync(path.join(dir, name), text, { mode: 0o600 });
    names.push(name);
  });
  return names;
}
