/**
 * Interactive (tmux topic session) launch command for the Antigravity CLI.
 *
 * Probed hands-on against agy 1.5.21 in tmux on the Mac Studio, 2026-12-01
 * (/private/tmp/claude-501/agyprobe/tui-probe.md). The command shape:
 *
 *   exec '<bin>' --dangerously-skip-permissions
 *        --settings '{"trustedWorkspaces":["<cwd>"(, "<realpath(cwd)>")]}'
 *        [--log-file '<per-session log>'] [--model '<model>'] [--effort <level>]
 *        [--conversation=<uuid>]
 *
 * Why each piece:
 *   - `--dangerously-skip-permissions` — parity with the fleet (Claude
 *     `--dangerously-skip-permissions`, Codex bypass): an operator-owned
 *     agentic session must not freeze on a per-tool approval no remote user
 *     can answer. VERIFIED: in agy's default (prompting) mode the same `rm`
 *     that raised "Run this command?" ran with no prompt under this flag.
 *   - `--settings {"trustedWorkspaces":[cwd]}` — agy asks "Do you trust the
 *     contents of this project?" on EVERY untrusted cwd, and skip-permissions
 *     does NOT suppress it (verified). `--settings` is session-only and never
 *     saved (verified: settings.json unchanged), so trusting the topic's cwd
 *     here leaves no standing grant behind. Both the given path and its
 *     realpath are listed because agy compares the resolved directory
 *     (/tmp → /private/tmp on macOS).
 *   - `--log-file` — agy logs `Created conversation <uuid>` at the first
 *     message and `Streaming conversation <uuid>` on resume; a per-session
 *     log is the unambiguous way to learn THIS session's conversation id
 *     (observability/sessionId.ts). Without it agy writes a timestamped file
 *     in a log dir that every other run on the same HOME also writes to.
 *   - Resume is BY ID ONLY (`--conversation=<uuid>`). NEVER `-c/--continue`:
 *     it resumes the most recent conversation in the HOME, and the HOME is
 *     shared with headless jobs and review passes, so `-c` attaches to
 *     whatever ran last. And agy SILENTLY ignores an unknown id (it starts
 *     fresh; the only trace is a log line), so the id is passed only when its
 *     store file `conversations/<uuid>.db` exists in the home — otherwise the
 *     launch is fresh and `resumed: false` says so, never a false continuity.
 *   - `exec` — the pane's process becomes agy itself (pane_current_command
 *     `antigravity`), so pane-death and the injection target check behave as
 *     for every other framework.
 *
 * Env: HOME = the signed-in account home (agy reads its login from
 * `$HOME/.gemini/antigravity-cli/`; Instar never touches the token — Google
 * terms clause 6), auto-update pinned off, and every billing-capable variable
 * CLEARED with an empty value (tmux `-e` merges into the inherited env, so an
 * omitted key would survive).
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { AGY_FORBIDDEN_ENV_VARS } from '../policy.js';
import { agyConversationExists, isAgyConversationId } from '../observability/sessionId.js';
import { assertAgyNoCreditOverflow } from './agyHeadless.js';
import { agyIsolatedExecLine } from './agyEnvIsolation.js';

export { agyEnvAllowlist, agyIsolatedExecLine } from './agyEnvIsolation.js';

/** agy's `--effort` levels (from `agy --help`, 1.5.21). */
export const AGY_EFFORT_LEVELS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
export type AgyEffort = (typeof AGY_EFFORT_LEVELS)[number];

/**
 * Billing-capable variables that exist in the 1.5.21 binary in addition to
 * the shared AGY_FORBIDDEN_ENV_VARS: an LLM-gateway API key/headers/model
 * list and an ADC switch. Cleared on the interactive lane for the same
 * no-metered-run reason (subscription consumer auth is the only path).
 */
export const AGY_EXTRA_BILLING_ENV_VARS: readonly string[] = Object.freeze([
  'AGY_LLM_GATEWAY_API_KEY',
  'AGY_LLM_GATEWAY_HEADERS',
  'AGY_LLM_GATEWAY_MODELS',
  'AGY_ADC_AUTH',
]);

export interface AgyInteractiveOptions {
  /** Absolute path to `agy` (or the cask `antigravity` binary). */
  bin: string;
  /** The signed-in home used as HOME. */
  home: string;
  /** The working directory the pane starts in (trusted for this session only). */
  cwd: string;
  /** Raw agy model id (e.g. `gemini-4-neon-high`); unset → agy's own selection. */
  model?: string;
  /**
   * Resume requested. Honoured only together with a `conversationId` whose
   * store file exists in `home` — never `-c` (see header).
   */
  resume?: boolean;
  /** The agy conversation id to resume (from observability/sessionId.ts capture). */
  conversationId?: string;
  /** Per-session log file (`--log-file`), used to capture the conversation id. */
  logFile?: string;
  /** `--effort`; an out-of-enum value is dropped, never passed to the CLI. */
  effort?: string;
  /** Test seam: existence check for the conversation store file. */
  conversationExists?: (home: string, id: string) => boolean;
  /** Test seam: realpath for the trusted-workspace list. */
  realpath?: (p: string) => string;
}

export interface AgyInteractiveCommand {
  /** One shell-ready line (`exec …`), for `/bin/sh -c`. Inherits the pane's environment. */
  command: string;
  /**
   * The line the tmux launch actually runs (D25): the same exec, but through
   * `/usr/bin/env -i` with ONLY the allowlisted variables carried over from the
   * pane, so nothing in the tmux server's environment (a metered key under any
   * name) reaches agy.
   */
  isolatedCommand: string;
  /** tmux `-e` overrides: HOME, auto-update off, billing vars cleared (''). */
  env: Record<string, string>;
  /** The argv after the binary, unquoted (for tests and logs). */
  args: string[];
  /** True only when `--conversation=<id>` was emitted. */
  resumed: boolean;
  /** Why a requested resume was not emitted (absent when not requested or honoured). */
  resumeDropped?: 'no-conversation-id' | 'invalid-conversation-id' | 'conversation-not-found';
}

/** POSIX single-quote shell escaping. */
export function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

function trustedWorkspaces(cwd: string, realpath: (p: string) => string): string[] {
  const out = [path.resolve(cwd)];
  try {
    const real = realpath(cwd);
    if (real && !out.includes(real)) out.push(real);
  } catch {
    // @silent-fallback-ok — an unresolvable cwd keeps only the given path; agy then shows its trust prompt, which the readiness probe reports as not-ready.
  }
  return out;
}

export function buildAgyInteractiveCommand(o: AgyInteractiveOptions): AgyInteractiveCommand {
  const realpath = o.realpath ?? ((p: string) => fs.realpathSync(p));
  const exists = o.conversationExists ?? agyConversationExists;

  const args: string[] = ['--dangerously-skip-permissions'];
  // useG1Credits:false — never let a session fall through to paid AI credits once the
  // plan quota runs out (agy can inherit `true` from the account's global settings;
  // agy rejects unknown keys, so a renamed setting fails loudly rather than silently).
  args.push('--settings', JSON.stringify({ trustedWorkspaces: trustedWorkspaces(o.cwd, realpath), useG1Credits: false }));
  if (o.logFile) args.push('--log-file', o.logFile);
  if (o.model && o.model.trim() !== '') args.push('--model', o.model.trim());
  if (o.effort && (AGY_EFFORT_LEVELS as readonly string[]).includes(o.effort)) {
    args.push('--effort', o.effort);
  }

  let resumed = false;
  let resumeDropped: AgyInteractiveCommand['resumeDropped'];
  if (o.resume || o.conversationId) {
    if (!o.conversationId) {
      resumeDropped = 'no-conversation-id';
    } else if (!isAgyConversationId(o.conversationId)) {
      resumeDropped = 'invalid-conversation-id';
    } else if (!exists(o.home, o.conversationId)) {
      resumeDropped = 'conversation-not-found';
    } else {
      args.push(`--conversation=${o.conversationId}`);
      resumed = true;
    }
  }

  // D14: the no-AI-credit setting is asserted on the final argv, not assumed.
  assertAgyNoCreditOverflow(args, 'agy-interactive-command');

  const env: Record<string, string> = {};
  for (const key of AGY_FORBIDDEN_ENV_VARS) env[key] = '';
  for (const key of AGY_EXTRA_BILLING_ENV_VARS) env[key] = '';
  env['CLAUDECODE'] = '';
  env['HOME'] = o.home;
  env['AGY_CLI_DISABLE_AUTO_UPDATE'] = 'true';

  const command = ['exec', shellQuote(o.bin), ...args.map(shellQuote)].join(' ');
  const isolatedCommand = agyIsolatedExecLine(o.bin, args);
  return { command, isolatedCommand, env, args, resumed, ...(resumeDropped ? { resumeDropped } : {}) };
}
