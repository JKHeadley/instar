/**
 * frameworkProcessSignals — per-framework predicates and grep needles
 * for finding agentic-CLI processes on the host.
 *
 * Provider-portability v1.0.0: before this module, OrphanProcessReaper
 * hardcoded Claude's binary patterns inline:
 *
 *   const claudeBinaryPattern = /(^|\/)claude(\s|$)/;
 *   const claudeNodePattern = /@anthropic-ai\/claude-code|claude-code\/cli/;
 *
 * That made the reaper blind to orphaned Codex processes — those would
 * accumulate forever, defeating the reaper's purpose. This module
 * exposes per-framework `binaryPattern`, `nodePattern`, exclusion list,
 * and `psGrepNeedle` (the bracket-escape pattern used in `ps … | grep`
 * to filter the process listing efficiently before parsing).
 *
 * The reaper iterates `listProcessSignals()` to scan EVERY known
 * framework on each poll — a user can have both Claude and Codex
 * installed and both can leak processes.
 */

import type { IntelligenceFramework } from '../core/intelligenceProviderFactory.js';
import { ANTIGRAVITY_CLI_FRAMEWORK } from '../core/frameworkFacts.js';
import { AGY_PROCESS_SIGNAL } from '../providers/adapters/antigravity-cli/control/agyPatterns.js';

export interface FrameworkProcessSignal {
  /** Stable framework id (matches IntelligenceFramework). */
  readonly framework: IntelligenceFramework;
  /** Human-readable name for log lines and user-facing alerts. */
  readonly displayName: string;
  /**
   * Bracket-escaped grep needle used in the `ps … | grep '[X]…'`
   * pipeline. The bracket trick keeps grep itself from matching its
   * own command line.
   * @example "[c]laude" or "[c]odex"
   */
  readonly psGrepNeedle: string;
  /**
   * Matches the framework binary in a `ps -o command=` line —
   * either bare (`claude --print`), at a path tail (`/usr/local/bin/claude foo`),
   * or as the bare token (`claude` with nothing after).
   */
  readonly binaryPattern: RegExp;
  /**
   * Matches npx/node-wrapped invocations of the framework's CLI
   * (e.g., `node …/@anthropic-ai/claude-code/cli.js`).
   */
  readonly nodePattern: RegExp;
  /**
   * Substrings that, when found in the command line, EXCLUDE the
   * process from being treated as a framework session. These cover
   * adjacent MCP servers and helpers whose names share the framework
   * prefix.
   */
  readonly exclusionSubstrings: ReadonlyArray<string>;
  /**
   * True when the framework's interactive launch line `exec`s this binary as
   * the tmux pane root, so the stuck-command watchdog may match the pane root
   * by `binaryPattern` (minus `exclusionSubstrings`). Set only after the
   * framework's process tree is probed: every child of that root becomes a
   * stuck-command candidate, so a machine-shared helper living under it
   * (grok-build's leader) must be protected first. Claude Code and Codex are
   * matched by bare name and do not need it.
   */
  readonly execsAsPaneRoot?: boolean;
}

const CLAUDE_CODE_SIGNAL: FrameworkProcessSignal = {
  framework: 'claude-code',
  displayName: 'Claude',
  psGrepNeedle: '[c]laude',
  binaryPattern: /(^|\/)claude(\s|$)/,
  nodePattern: /@anthropic-ai\/claude-code|claude-code\/cli/,
  exclusionSubstrings: [
    'claude-in-chrome',
    'claude-mcp',
    'playwright-mcp',
    'mcp-remote',
    'exa-mcp',
    'payments-mcp',
  ],
};

const CODEX_CLI_SIGNAL: FrameworkProcessSignal = {
  framework: 'codex-cli',
  displayName: 'Codex',
  psGrepNeedle: '[c]odex',
  binaryPattern: /(^|\/)codex(\s|$)/,
  // OpenAI's Codex CLI is published as @openai/codex-cli; older
  // experimental builds shipped under `codex-cli/` paths. Cover both.
  nodePattern: /@openai\/codex|codex-cli\/cli|codex-cli\/bin/,
  exclusionSubstrings: [
    'codex-mcp',
    // Common false-positive: VS Code "code" binary path can occur with
    // "x-codex" suffix in helper threads — covered by the binary-pattern
    // boundary, but explicit exclusion catches edge cases.
    'vscode-codex',
  ],
};

const GEMINI_CLI_SIGNAL: FrameworkProcessSignal = {
  framework: 'gemini-cli',
  displayName: 'Gemini',
  psGrepNeedle: '[g]emini',
  binaryPattern: /(^|\/)gemini(\s|$)/,
  // Gemini CLI is published as @google/gemini-cli; older/experimental builds
  // shipped under `gemini-cli/` paths. Cover both (node/npx-wrapped form).
  nodePattern: /@google\/gemini-cli|gemini-cli\/(cli|bin)/,
  exclusionSubstrings: [
    // `gemini mcp` server shares the prefix and must NOT be counted as a
    // framework session — the analog of codex's 'codex-mcp' exclusion.
    'gemini-mcp',
  ],
};

const PI_CLI_SIGNAL: FrameworkProcessSignal = {
  framework: 'pi-cli',
  displayName: 'Pi',
  // "pi" is a dangerously short token — the bracket-needle over-matches
  // (pip, pipx, api servers, …) but it is only a ps pre-filter; the
  // word-boundary binaryPattern below does the real discrimination, and the
  // exclusions catch the common short-prefix collisions explicitly.
  psGrepNeedle: '[p]i',
  binaryPattern: /(^|\/)pi(\s|$)/,
  // pi is published as @earendil-works/pi-coding-agent (formerly
  // @mariozechner/pi-coding-agent). Cover both node/npx-wrapped forms.
  nodePattern: /@earendil-works\/pi-coding-agent|@mariozechner\/pi-coding-agent|pi-coding-agent\/(dist|bin|cli)/,
  exclusionSubstrings: [
    // Python tooling shares the prefix and must never be counted as a
    // framework session.
    'pip ',
    'pipx ',
    // pi's own monorepo dev processes (pi-mono checkout scripts).
    'pi-mono',
  ],
};


/**
 * grok-build: a Rust binary named `grok` (~/.grok/bin/grok). NOT node-wrapped.
 * The sibling `agent` symlink is deliberately NOT matched — it collides with
 * Cursor's CLI binary of the same name (grok-build spec §2.1); counting it
 * would misattribute Cursor sessions to grok.
 */
const GROK_BUILD_SIGNAL: FrameworkProcessSignal = {
  framework: 'grok-build',
  displayName: 'Grok Build',
  psGrepNeedle: '[g]rok',
  binaryPattern: /(^|\/)grok(\s|$)/,
  // Rust binary; never node/npx-wrapped. Unmatchable pattern by design.
  nodePattern: /grok-build-never-node-wrapped(?!)/,
  exclusionSubstrings: [
    // grok-build's own leader/daemon lines are still grok work; nothing to
    // exclude beyond generic shell noise. Keep the Cursor-collision guard:
    // any command line invoking the bare `agent` name is NOT counted.
    '/agent ',
  ],
};

/**
 * antigravity-cli: the Homebrew `agy` wrapper is a bash script that `exec`s
 * the cask's `antigravity` binary (Go; never node-wrapped), so a live session
 * shows as `…/antigravity …`, and a not-yet-exec'd wrapper as `agy …`.
 * The Antigravity desktop IDE (`Antigravity.app`, capital A) shares the name
 * and is excluded — it is not an Instar session.
 */
// Content owned by the adapter (control/agyPatterns.ts): the wrapper execs the
// cask binary, and agy's own server subcommands (acp, mcp, mic-serve,
// remote-control) are excluded so they are never counted as sessions.
const ANTIGRAVITY_CLI_SIGNAL: FrameworkProcessSignal = {
  framework: ANTIGRAVITY_CLI_FRAMEWORK,
  displayName: AGY_PROCESS_SIGNAL.displayName,
  psGrepNeedle: AGY_PROCESS_SIGNAL.psGrepNeedle,
  binaryPattern: AGY_PROCESS_SIGNAL.binaryPattern,
  // Native binary; never node/npx-wrapped. Unmatchable pattern by design.
  nodePattern: /antigravity-cli-never-node-wrapped(?!)/,
  exclusionSubstrings: [...AGY_PROCESS_SIGNAL.exclusionSubstrings],
  execsAsPaneRoot: AGY_PROCESS_SIGNAL.execsAsPaneRoot,
};

const PROCESS_SIGNALS: Record<IntelligenceFramework, FrameworkProcessSignal> = {
  'claude-code': CLAUDE_CODE_SIGNAL,
  'codex-cli': CODEX_CLI_SIGNAL,
  'gemini-cli': GEMINI_CLI_SIGNAL,
  'pi-cli': PI_CLI_SIGNAL,
  'grok-build': GROK_BUILD_SIGNAL,
  [ANTIGRAVITY_CLI_FRAMEWORK]: ANTIGRAVITY_CLI_SIGNAL,
};

/** Process helpers that appear at the START of command lines and are NEVER framework binaries. */
const COMMON_HELPER_PROCESSES = [
  'cloudflared',
  'caffeinate',
  'tee',
  'tail',
  'cat',
  'grep',
  'awk',
  'sed',
];

/**
 * Decide whether `command` looks like one of the configured framework
 * binaries. Returns the matched signal or null. Centralizes the helper-
 * prefix check (`cloudflared`, `caffeinate`, etc.) so each framework
 * doesn't have to re-implement it.
 */
export function matchProcessSignal(
  command: string,
  signals: ReadonlyArray<FrameworkProcessSignal> = listProcessSignals(),
): FrameworkProcessSignal | null {
  const trimmed = command.trimStart();
  for (const helper of COMMON_HELPER_PROCESSES) {
    if (trimmed.startsWith(helper)) return null;
  }

  for (const signal of signals) {
    if (signal.binaryPattern.test(command) || signal.nodePattern.test(command)) {
      if (signal.exclusionSubstrings.some(e => command.includes(e))) continue;
      return signal;
    }
  }

  return null;
}

/**
 * Enumerate every known framework signal. Used by the reaper to
 * build the ps-grep pipeline and to scan against every framework.
 */
export function listProcessSignals(): ReadonlyArray<FrameworkProcessSignal> {
  return (Object.keys(PROCESS_SIGNALS) as IntelligenceFramework[]).map(
    f => PROCESS_SIGNALS[f],
  );
}

/**
 * Get the signal for a specific framework. Returns null when the
 * framework is unrecognized (typed shouldn't happen, but defensive).
 */
export function getProcessSignal(framework: IntelligenceFramework): FrameworkProcessSignal | null {
  return PROCESS_SIGNALS[framework] ?? null;
}

/**
 * Common helper-process prefix list — exported for tests that want to
 * verify the reaper's helper-rejection logic without duplicating it.
 */
export function listCommonHelperProcesses(): ReadonlyArray<string> {
  return COMMON_HELPER_PROCESSES;
}
