/**
 * Headless (`-p`) argv for the antigravity-cli adapter — scheduled jobs and the
 * read-only review lane (docs/specs/antigravity-ai-pro-lane.md §4).
 *
 * Measured against agy 1.5.21 on the Studio, 2026-12-01 (each fact below
 * drove a line of this file):
 *
 *   - `--print-timeout` needs a unit. `--print-timeout 60` exits 2 with
 *     `missing unit in duration`; `60s` works. `0s` waits for the turn.
 *   - An unrecognised `--mode` value is only a WARNING and the run proceeds in
 *     the default mode — so a typo'd `plan` would run the review lane
 *     unconfined. The mode is therefore a closed enum, checked here, and
 *     anything else throws before a spawn.
 *   - `-p <value>` refuses a value that looks like a flag (`-p took
 *     "--input-format" as its prompt`, exit 2). The attached form `-p=<value>`
 *     takes any text, including a leading `--`, so the prompt is always
 *     emitted attached and LAST.
 *   - `--disable-slash-commands` turns `--mode plan` off, so it is never
 *     emitted (helper-contract hold; Justin 2026-12-01 20:50).
 *   - Headless runs cannot answer a permission prompt: under
 *     `--mode accept-edits` a shell command is auto-DENIED and the run still
 *     exits 0 with `status: SUCCESS`, empty response and `denied_actions`.
 *     `--mode auto` is "not available for this account" (falls back to the
 *     default mode). `--dangerously-skip-permissions` is what made a job's
 *     `run_command` actually run. Jobs therefore pass `skipPermissions`, the
 *     same posture Claude jobs have (`--dangerously-skip-permissions`) and grok
 *     jobs have (`bypassPermissions`). The REVIEW lane never does: it is
 *     `--mode plan --sandbox` only.
 *   - Prompts off argv: agy has no `--prompt-file`, but `--input-format
 *     stream-json` reads NDJSON user messages from stdin (requires
 *     `--output-format stream-json`). The measured message shape is
 *     `{"event":"user","message":{"role":"user","content":[{"type":"text","text":…}]}}`
 *     with an empty `-p=`. `writeAgyPromptFile` writes that line to a private
 *     0600 file and `wrapAgyStdin` feeds it on stdin, because argv is visible
 *     to every local principal through `ps` (the same reason grok jobs use
 *     `--prompt-file`).
 */

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { agyEnvPrependScript } from './agyEnvIsolation.js';
import { AGY_REVIEW_PINNED_SETTINGS } from '../policy.js';

export type AgyHeadlessMode = 'accept-edits' | 'auto' | 'plan';
export type AgyOutputFormat = 'json' | 'stream-json';

const VALID_MODES: ReadonlySet<string> = new Set<AgyHeadlessMode>(['accept-edits', 'auto', 'plan']);
const VALID_OUTPUT: ReadonlySet<string> = new Set<AgyOutputFormat>(['json', 'stream-json']);

/** Shared options shape (helper contract), plus the job-lane permission switch. */
export interface AgyHeadlessArgsOptions {
  /** The prompt text (sent as `-p=<prompt>`). Exactly one of prompt / promptFile. */
  prompt?: string;
  /**
   * A prompt file written by `writeAgyPromptFile`. The argv then reads the
   * prompt from STDIN (`--input-format stream-json -p=`); the caller must feed
   * the file on stdin (`wrapAgyStdin`, or `stdio[0]` of a direct spawn).
   * Requires `outputFormat: 'stream-json'` (agy's own rule).
   */
  promptFile?: string;
  mode: AgyHeadlessMode;
  /** `--sandbox` (terminal restrictions). The review lane always sets it. */
  sandbox?: boolean;
  /** An agy model id from `agy models` (e.g. `gemini-4-neon-high`). */
  model?: string;
  /** A JSON schema string (or a path agy reads) enforcing the final output. */
  jsonSchema?: string;
  /** Whole seconds; 0 = wait for the turn to complete. Emitted with its unit. */
  timeoutSec: number;
  /** Run log (identity + selected-model lines are read from it). */
  logFile: string;
  outputFormat: AgyOutputFormat;
  /**
   * JOB LANE ONLY: `--dangerously-skip-permissions`. Refused with `plan` mode
   * or `sandbox`, so it can never ride into the review lane.
   */
  skipPermissions?: boolean;
}

/** agy model ids are lowercase slugs (`agy models` first column). */
const MODEL_ID_RE = /^[a-z0-9][a-z0-9._-]{0,79}$/;

/**
 * Build agy's headless argv (WITHOUT the binary). Throws on any option that
 * would make the run silently differ from what the caller asked for.
 */
/**
 * No paid overflow, ever. agy 1.5.21 has a `useG1Credits` setting ("Use your AI
 * credits for model calls once your plan's quota runs out"): when on, a model
 * whose plan quota is used up keeps running on purchased AI credits. agy can
 * also INHERIT it from the account's global user settings at startup
 * ("applyUserSettings: inherited useG1Credits=true"). Every Instar launch
 * passes it OFF through `--settings` (session-only, never saved; agy rejects
 * an unknown key or a bad value, so a renamed key fails loudly instead of
 * silently dropping the guard). The plan's quota wall therefore stays a wall,
 * and the quota-aware placement fails the work over instead.
 */
export const AGY_NO_CREDIT_OVERFLOW_SETTINGS = '{"useG1Credits":false}';
export const AGY_NO_CREDIT_OVERFLOW_ARGS: readonly string[] = ['--settings', AGY_NO_CREDIT_OVERFLOW_SETTINGS];

/**
 * D14 / P20 symbol check: true only when the argv carries at least one `--settings`
 * JSON object with `useG1Credits: false` and NO `--settings` object that sets it to
 * anything else (a later one could win). Unparseable settings count as unmeasurable.
 */
export function agyArgsKeepCreditOverflowOff(args: readonly string[]): boolean {
  let off = false;
  for (let i = 0; i < args.length; i++) {
    let raw: string | undefined;
    if (args[i] === '--settings') raw = args[i + 1];
    else if (args[i].startsWith('--settings=')) raw = args[i].slice('--settings='.length);
    if (raw === undefined) continue;
    let parsed: unknown;
    try { parsed = JSON.parse(raw); } catch { /* @silent-fallback-ok — unmeasurable settings fail the check */ return false; }
    if (!parsed || typeof parsed !== 'object') return false;
    if (!('useG1Credits' in parsed)) continue;
    if ((parsed as { useG1Credits?: unknown }).useG1Credits !== false) return false;
    off = true;
  }
  return off;
}

/** Throw (before any spawn) when an agy argv could spend AI credits (D14). */
export function assertAgyNoCreditOverflow(args: readonly string[], where: string): void {
  if (!agyArgsKeepCreditOverflowOff(args)) {
    throw new Error(`${where}: refusing an agy launch without --settings useG1Credits:false (no AI-credit spend, D14)`);
  }
}

/**
 * The single `--settings` JSON for a launch. A plan-mode sandboxed REVIEW launch merges
 * policy's AGY_REVIEW_PINNED_SETTINGS (keys verified accepted by agy 1.5.21) with the
 * no-overflow pin; `useG1Credits:false` always wins. Every other launch: no-overflow only.
 */
export function agyLaunchSettingsJson(review: boolean): string {
  if (!review) return AGY_NO_CREDIT_OVERFLOW_SETTINGS;
  return JSON.stringify({ ...AGY_REVIEW_PINNED_SETTINGS, useG1Credits: false });
}

export function buildAgyHeadlessArgs(o: AgyHeadlessArgsOptions): string[] {
  const hasPrompt = typeof o.prompt === 'string';
  const hasFile = typeof o.promptFile === 'string' && o.promptFile.length > 0;
  if (hasPrompt === hasFile) {
    throw new Error('agy-headless-args: exactly one of prompt or promptFile is required');
  }
  if (!VALID_MODES.has(o.mode)) {
    // agy itself only WARNS on an unknown mode and runs in the default mode.
    throw new Error(`agy-headless-args: unknown mode "${String(o.mode)}" (valid: accept-edits, auto, plan)`);
  }
  if (!VALID_OUTPUT.has(o.outputFormat)) {
    throw new Error(`agy-headless-args: unknown output format "${String(o.outputFormat)}"`);
  }
  if (hasFile && o.outputFormat !== 'stream-json') {
    throw new Error('agy-headless-args: a prompt file (stdin stream-json input) requires outputFormat stream-json');
  }
  if (!Number.isInteger(o.timeoutSec) || o.timeoutSec < 0) {
    throw new Error(`agy-headless-args: timeoutSec must be a non-negative integer, got ${String(o.timeoutSec)}`);
  }
  if (!o.logFile || !path.isAbsolute(o.logFile)) {
    throw new Error('agy-headless-args: logFile must be an absolute path');
  }
  if (o.skipPermissions && (o.mode === 'plan' || o.sandbox)) {
    throw new Error('agy-headless-args: skipPermissions is job-lane only and never combines with plan mode or the sandbox');
  }
  if (o.model !== undefined && !MODEL_ID_RE.test(o.model)) {
    throw new Error(`agy-headless-args: model "${o.model}" is not an agy model id`);
  }

  const args: string[] = [];
  if (hasFile) args.push('--input-format', 'stream-json');
  args.push('--output-format', o.outputFormat);
  if (o.jsonSchema !== undefined && o.jsonSchema !== '') args.push('--json-schema', o.jsonSchema);
  args.push('--mode', o.mode);
  // ONE --settings object (D44): a read-only review launch (plan + sandbox) also pins the
  // review settings (terminal sandbox on, no trusted workspaces); credit overflow is off in both.
  args.push('--settings', agyLaunchSettingsJson(o.mode === 'plan' && !!o.sandbox));
  if (o.sandbox) args.push('--sandbox');
  if (o.skipPermissions) args.push('--dangerously-skip-permissions');
  if (o.model) args.push('--model', o.model);
  args.push('--print-timeout', `${o.timeoutSec}s`);
  args.push('--log-file', o.logFile);
  // LAST and ATTACHED: `-p=<text>` accepts a leading `--`; `-p <text>` does not.
  args.push(`-p=${hasFile ? '' : o.prompt!}`);
  assertAgyNoCreditOverflow(args.slice(0, -1), 'agy-headless-args');
  return args;
}

/** The NDJSON line agy's `--input-format stream-json` accepts (measured). */
export function agyStreamJsonUserMessage(prompt: string): string {
  return JSON.stringify({
    event: 'user',
    message: { role: 'user', content: [{ type: 'text', text: prompt }] },
  });
}

/** Prefix shared with the scratch sweep (one per call, unpredictable name). */
export const AGY_SCRATCH_PREFIX = 'agy-scratch-';

/**
 * Write a prompt as a private (0600) stream-json input file inside a fresh
 * `mkdtemp` directory and return its path. The run log for the same run goes
 * beside it (`agyScratchLogPath`). agy reads stdin at startup, so the file is
 * not needed after the spawn.
 */
export function writeAgyPromptFile(prompt: string, tmpRoot: string = os.tmpdir()): string {
  const dir = fs.mkdtempSync(path.join(tmpRoot, AGY_SCRATCH_PREFIX));
  const file = path.join(dir, 'prompt.ndjson');
  fs.writeFileSync(file, `${agyStreamJsonUserMessage(prompt)}\n`, { mode: 0o600, flag: 'wx' });
  return file;
}

/** The run-log path that belongs with a prompt file from `writeAgyPromptFile`. */
export function agyScratchLogPath(promptFile: string): string {
  return path.join(path.dirname(promptFile), 'run.log');
}

/**
 * Wrap `bin args…` so the prompt file arrives on stdin, for launchers that
 * exec an argv without a shell (tmux new-session with several arguments).
 * `/bin/sh -c 'exec "$@" < "$0"' <file> <bin> <args…>`: the file path and
 * every argument travel as positional parameters, never spliced into the
 * script text, so nothing in them is re-parsed by the shell; `exec` replaces
 * the shell, so the process tree shows agy itself.
 */
export function wrapAgyStdin(bin: string, args: string[], promptFile: string): string[] {
  return ['/bin/sh', '-c', 'exec "$@" < "$0"', promptFile, bin, ...args];
}

/**
 * The JOB-lane wrapper: like `wrapAgyStdin`, plus a copy of agy's combined
 * output kept beside the prompt (`<promptFile>.out`) so the runner can
 * classify the finished run (a quota wall walls the account for every lane),
 * and agy's own exit code preserved through the pipe (`<promptFile>.rc`) —
 * the job monitor reads the pane's exit status, so the pipe must not mask a
 * failure as 0. POSIX sh only (no pipefail), verified with /bin/sh and dash.
 * A run whose result lists `denied_actions` is booked not-done (spec §4.2) by
 * writing the job's `$INSTAR_JOB_FAILURE_FILE`.
 */
export const AGY_JOB_WRAPPER_SCRIPT =
  // The 0600 prompt file is deleted on EVERY exit path the shell sees (normal end,
  // HUP/INT/TERM from a kill or the max-duration bound); agy holds it open on stdin,
  // so deleting it never cuts the run short. SIGKILL is covered by the runner's
  // scratch-dir cleanup and the per-spawn sweep (SessionManager).
  'trap \'rm -f -- "$0"\' EXIT; trap \'exit 129\' HUP; trap \'exit 130\' INT; trap \'exit 143\' TERM; ' +
  '{ "$@" < "$0" 2>&1; echo "$?" > "$0.rc"; } | tee "$0.out"; rc=$(cat "$0.rc" 2>/dev/null); ' +
  // A result that lists denied_actions did NOT do its work, though agy exits 0
  // (measured). Book it as a failed run through the job's declared-failure file.
  `if [ -n "$INSTAR_JOB_FAILURE_FILE" ] && grep -qF '"denied_actions":[{' "$0.out" 2>/dev/null; then ` +
  `printf '%s\\n' 'agy auto-denied a tool call (denied_actions): the job did not do its work' > "$INSTAR_JOB_FAILURE_FILE"; fi; ` +
  'exit "${rc:-1}"';

export function wrapAgyJobStdin(bin: string, args: string[], promptFile: string): string[] {
  return ['/bin/sh', '-c', AGY_JOB_WRAPPER_SCRIPT, promptFile, bin, ...args];
}

/**
 * D25: the same wrapper, but agy runs through `/usr/bin/env -i` with only the
 * allowlisted variables (agyEnvIsolation) — the tmux job pane's inherited
 * environment never reaches agy. The allowlist loop runs first, then the wrapper.
 */
export function wrapAgyJobStdinIsolated(bin: string, args: string[], promptFile: string): string[] {
  if (bin.includes('=')) throw new Error('refused: the agy binary path contains "="');
  return ['/bin/sh', '-c', agyIsolatedJobWrapperScript(), promptFile, bin, ...args];
}

/** The D25 job wrapper script: the allowlist loop, then AGY_JOB_WRAPPER_SCRIPT with agy under `env -i`. */
export function agyIsolatedJobWrapperScript(): string {
  return `${agyEnvPrependScript()} ${AGY_JOB_WRAPPER_SCRIPT.replace('{ "$@" < "$0"', '{ /usr/bin/env -i "$@" < "$0"')}`;
}

/** Is this argv[2] one of the agy job wrapper scripts (isolated or the bare one)? */
export function isAgyJobWrapperScript(script: string | undefined): boolean {
  return script === AGY_JOB_WRAPPER_SCRIPT || script === agyIsolatedJobWrapperScript();
}

/** Where the job wrapper leaves agy's combined output for a prompt file. */
export function agyJobOutputPath(promptFile: string): string {
  return `${promptFile}.out`;
}

/** What a headless JOB launch needs (a subset of HeadlessLaunchOptions). */
export interface AgyHeadlessJobOptions {
  binaryPath: string;
  prompt: string;
  /** An agy model id; tier words must be resolved by the caller first. */
  model?: string;
  /** Default 0 (wait for the turn): the job lane's own max-duration kill bounds it. */
  timeoutSec?: number;
  /** Test seam for the scratch directory root. */
  tmpRoot?: string;
  /**
   * The run log (`--log-file`). Callers pass one in the slot's run-logs folder
   * (slotFolder.createAgyRunLog, D12); absent ⇒ beside the prompt in the private
   * scratch dir (a home outside the slot layout, or a run-logs folder that could
   * not be created).
   */
  logFile?: string;
}

/**
 * The full job-lane launch: `--mode accept-edits --dangerously-skip-permissions
 * --output-format stream-json`, prompt via a private file on stdin, run log in
 * the same scratch dir. Returns argv INCLUDING the binary (wrapped for stdin)
 * and the env overrides a tmux `-e` block needs. HOME (the signed-in home) is
 * NOT set here — the spawn site knows the agent id and sets it, together with
 * the forbidden-variable clears (`agyHeadlessEnvOverrides`).
 */
export function buildAgyHeadlessJobLaunch(o: AgyHeadlessJobOptions): {
  argv: string[];
  envOverrides: Record<string, string>;
  promptFile: string;
  logFile: string;
  /** agy's combined output, kept for post-run classification (`agyJobOutputPath`). */
  outputFile: string;
} {
  const promptFile = writeAgyPromptFile(o.prompt, o.tmpRoot);
  const logFile = o.logFile && path.isAbsolute(o.logFile) ? o.logFile : agyScratchLogPath(promptFile);
  const args = buildAgyHeadlessArgs({
    promptFile,
    mode: 'accept-edits',
    skipPermissions: true,
    ...(o.model ? { model: o.model } : {}),
    timeoutSec: o.timeoutSec ?? 0,
    logFile,
    outputFormat: 'stream-json',
  });
  return {
    argv: wrapAgyJobStdinIsolated(o.binaryPath, args, promptFile),
    envOverrides: { AGY_CLI_DISABLE_AUTO_UPDATE: 'true', CLAUDECODE: '' },
    promptFile,
    logFile,
    outputFile: agyJobOutputPath(promptFile),
  };
}

/**
 * tmux `-e` overrides for an agy headless spawn: HOME → the signed-in home,
 * auto-update off, and every forbidden (metered-billing) variable CLEARED —
 * tmux merges `-e` into the inherited environment, so a plain omission would
 * leave the server's value in place.
 */
export function agyHeadlessEnvOverrides(home: string, forbidden: readonly string[]): Record<string, string> {
  const env: Record<string, string> = { HOME: home, AGY_CLI_DISABLE_AUTO_UPDATE: 'true' };
  for (const key of forbidden) env[key] = '';
  return env;
}
