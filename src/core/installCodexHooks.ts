/**
 * installCodexHooks — wire instar's safety gates into a Codex CLI agent's
 * native hook system, the Codex mirror of `installClaudeSettings`.
 *
 * Spec: docs/specs/codex-enforcement-hook-layer.md
 *
 * WHY: on Claude agents, instar's gates (external-operation, response-review,
 * grounding, deferral, session-start, topic-context) are enforced via
 * `.claude/settings.json` hooks. On Codex agents nothing enforced them — the
 * gates were awareness-only. Codex CLI supports a Claude-compatible blocking
 * hook system (verified: developers.openai.com/codex/hooks — PreToolUse can
 * deny via `permissionDecision` or exit-2; events incl. SessionStart,
 * PreToolUse, PermissionRequest, PostToolUse, UserPromptSubmit, Stop). This
 * writes the gate registrations into Codex's discovery path.
 *
 * SCOPING (correctness-critical): writes the **per-project**
 * `<projectDir>/.codex/hooks.json`, NOT the global `~/.codex/hooks.json`.
 * The global root is shared with the operator's personal desktop Codex and
 * every other Codex project on the machine — global enforcement hooks would
 * intercept the operator's personal sessions. Per-project `.codex/` is a
 * documented Codex discovery path and scopes the gates to this agent only.
 *
 * Invocation contract (Codex): the command receives the event JSON on stdin
 * (no args), runs with the session cwd as working directory. We register
 * absolute paths so discovery does not depend on cwd. The gate scripts'
 * Codex-payload parsing is handled by the framework shim (spec P2); this
 * module only writes the registrations.
 *
 * Idempotent + merge-safe: instar-owned entries are identified by a command
 * path under `.instar/hooks/instar/` and replaced on every run; any
 * user-added Codex hooks are preserved untouched.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAX_STOP_GATE_TIME_BUDGET_MS, STOP_GATE_HOOK_TRANSPORT_MARGIN_MS } from './stopGateTimeBudget.js';

/** Marker that identifies an instar-owned hook command (for merge-safe replace). */
export const INSTAR_HOOK_PATH_MARKER = '.instar/hooks/instar/';
/**
 * The autonomous-loop driver hook lives in the autonomous skill, not under
 * `.instar/hooks/instar/`, so it needs its own ownership marker — used both to build
 * its command path and to let groupIsInstarOwned() recognize (and replace, never
 * duplicate) the autonomous Stop group on every re-install.
 */
export const CODEX_AUTONOMOUS_HOOK_MARKER = '.claude/skills/autonomous/hooks/autonomous-stop-hook.sh';

/**
 * The same hook on an agent without Claude, which has no `.claude/` and so no autonomous skill. It lies
 * as deep below the agent home as the skill's copy, because the hook finds the home from its own path.
 */
export const CODEX_OWN_STOP_HOOK = `${INSTAR_HOOK_PATH_MARKER}autonomous/autonomous-stop-hook.sh`;

/**
 * Bring the file of the Codex stop hook. A fresh Codex-only agent gets its own copy; an own copy is always
 * renewed. On update an existing registration stays byte for byte, so a Codex-only agent that already names
 * the skill's path gets the file there. Returns the path written, relative to the agent home, or null.
 */
export function installCodexStopHookFile(projectDir: string, opts: { codexOnly: boolean; fresh?: boolean }): string | null {
  const named = (): boolean => {
    try {
      return fs.readFileSync(path.join(projectDir, '.codex', 'hooks.json'), 'utf-8').includes(path.join(projectDir, CODEX_AUTONOMOUS_HOOK_MARKER));
    } catch { return false; } // @silent-fallback-ok — no registration names no file
  };
  const target = fs.existsSync(path.join(projectDir, CODEX_OWN_STOP_HOOK)) || (opts.codexOnly && opts.fresh) ? CODEX_OWN_STOP_HOOK
    : opts.codexOnly && named() ? CODEX_AUTONOMOUS_HOOK_MARKER : null;
  if (!target) return null;
  const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const file = path.join(projectDir, target);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.copyFileSync(path.join(packageRoot, CODEX_AUTONOMOUS_HOOK_MARKER), file);
  fs.chmodSync(file, 0o755);
  return target;
}

/**
 * The external-operation gate's hook timeout (ms). It must exceed the hook's own in-script abort
 * (8000 ms, above the server's admission time) because Codex kills a slow hook and proceeds, which
 * would turn a governed action's refusal into an admission (trust-journey spec 6a).
 */
export const EXTERNAL_OPERATION_GATE_TIMEOUT_MS = 12000;

/**
 * The stop-gate router's Codex hook timeout (ms), CMT-2817 parity with Claude.
 * The router waits up to 1.5 s on the hot-path read, then on evaluate for the
 * server-reported stop-check budget plus transport margin (default 8.5 s, at
 * most MAX_STOP_GATE_TIME_BUDGET_MS + 500 = 20.5 s). The registration must
 * outlast that, or Codex kills the hook first. A killed hook proceeds, so the
 * stop is allowed either way; this only keeps the verdict from being cut off.
 */
export const STOP_GATE_ROUTER_CODEX_TIMEOUT_MS = 1_500 + MAX_STOP_GATE_TIME_BUDGET_MS + STOP_GATE_HOOK_TRANSPORT_MARGIN_MS + 3_000;

interface CodexHookHandler {
  type: 'command';
  command: string;
  timeout?: number;
}
interface CodexHookGroup {
  matcher?: string;
  hooks: CodexHookHandler[];
}
interface CodexHooksConfig {
  hooks?: Record<string, CodexHookGroup[]>;
  [key: string]: unknown;
}

/** Build the instar-owned hook groups for each Codex event, with absolute script paths. */
export function buildInstarCodexHookGroups(
  projectDir: string,
): Record<string, CodexHookGroup[]> {
  const node = (script: string): CodexHookHandler => ({
    type: 'command',
    command: `node ${path.join(projectDir, INSTAR_HOOK_PATH_MARKER, script)}`,
    timeout: 5000,
  });
  const sh = (script: string): CodexHookHandler => ({
    type: 'command',
    command: `bash ${path.join(projectDir, INSTAR_HOOK_PATH_MARKER, script)}`,
    timeout: 5000,
  });
  // The autonomous-loop driver lives in the autonomous SKILL, or in this agent's own copy where
  // there is no skill. `--codex` tells the shared hook it was invoked from
  // codex (vs Claude's settings.json registration) so it can self-gate on the
  // autonomousSessions.codexLoopDriver flag (DARK by default → exits immediately).
  const autonomousLoopHook = (): CodexHookHandler => ({
    type: 'command',
    command: `bash ${path.join(projectDir, fs.existsSync(path.join(projectDir, CODEX_OWN_STOP_HOOK)) ? CODEX_OWN_STOP_HOOK : CODEX_AUTONOMOUS_HOOK_MARKER)} --codex`,
    timeout: 10000,
  });

  return {
    // Pre-action gate. matcher '.*' = all tool calls (Codex treats the matcher as
    // a regex against the tool name; a bare '*' is an invalid quantifier that
    // matches NOTHING, so the gate silently never fires — '.*' is required.
    // Verified live 2026-05-24: with '.*', dangerous-command-guard fires on Codex's
    // exec_command tool and blocks `rm -rf /`; with '*'/'' it did not fire at all).
    // Each script classifies and decides: dangerous-command-guard covers Codex's
    // native shell/exec_command (the main destructive surface); external-operation-gate
    // covers mcp__* tools; grounding-before-messaging gates messaging commands;
    // deferral-detector inspects messaging commands for false-blocker / orphan-TODO
    // language (it is a PreToolUse hook on Claude too — NOT a Stop hook). All read the
    // command from Codex's stdin payload — Codex's exec_command puts it in
    // tool_input.cmd (Claude uses tool_input.command); the scripts accept both field
    // names AND both tool names (Bash | exec_command). attribution-gate covers apply_patch and exits
    // at once for any other tool; its timeout is set explicitly, over its 20s budget, so it always
    // passes on its own terms rather than being killed.
    PreToolUse: [
      { matcher: '.*', hooks: [node('signin-profile-guard.js'), node('telegram-origin-guard.js'), sh('dangerous-command-guard.sh'), { ...node('external-operation-gate.js'), timeout: EXTERNAL_OPERATION_GATE_TIMEOUT_MS }, sh('grounding-before-messaging.sh'), node('deferral-detector.js'), node('self-stop-guard.js'), { ...node('attribution-gate.js'), timeout: 25000 }] },
    ],
    // Codex-only checkpoint. Routes to the same gate; the trust system
    // auto-decides (allow/deny) with NO human prompt so autonomy is preserved.
    PermissionRequest: [
      { matcher: '.*', hooks: [{ ...node('external-operation-gate.js'), timeout: EXTERNAL_OPERATION_GATE_TIMEOUT_MS }] },
    ],
    // End-of-turn review chain — starts with the unjustified-stop router
    // (shadow by default), then MUST MIRROR the Claude Stop trio
    // (settings-template.json): response-review + claim-intercept-response +
    // scope-coherence-checkpoint. (Earlier this wrongly substituted
    // deferral-detector — a PreToolUse hook whose `tool_name==='Bash'` guard
    // no-ops on a Stop payload; deferral-detector now lives on PreToolUse above,
    // matching Claude.) All three are framework-neutral (read stdin, POST to the
    // local server). Codex honors `{decision:"block", reason}` on Stop (verified
    // in the 0.133 binary's StopCommandOutputWire) — the same grounding-pause
    // semantics as Claude, NOT a hard termination. scope-coherence defaults to
    // `approve` and self-throttles (depth threshold + 30-min cooldown), so it
    // can't loop an autonomous Codex run.
    // End-of-turn chain: the standing review trio, then the autonomous-loop driver as
    // the LAST hook IN THE SAME group (slot stop:0:4) — NOT a separate group. A separate
    // group would emit a stop:1:0 arm slot that codex may never render/trust, which would
    // permanently break armCodexHooks's idempotency (recurring codex-TUI arm spawns on
    // every update, even while the driver is dark). Keeping it in group 0 means it's
    // armed/trusted/fired alongside the trio it already runs. The driver self-gates: with
    // codexLoopDriver disabled (default) it exits immediately, so it's a no-op until the
    // flag is flipped on. (Within-group block precedence vs the trio is verified live
    // before enabling — see the spec's Phase 5; worst case the session still continues
    // via the unjustified-stop router, never strands.)
    Stop: [
      { matcher: '', hooks: [{ ...node('stop-gate-router.js'), timeout: STOP_GATE_ROUTER_CODEX_TIMEOUT_MS }, { ...node('response-review.js'), timeout: 10000 }, node('claim-intercept-response.js'), node('scope-coherence-checkpoint.js'), autonomousLoopHook()] },
    ],
    // Post-action reporter (scope-accretion R18/R16 framework parity): forwards
    // each tool event — including the Write/Edit `file_path` — to the server's
    // /hooks/events receiver, feeding the ADVISORY scope-accretion artifact
    // ledger on Codex exactly as the Claude registration does. Advisory-only:
    // the load-bearing git-truth sweep needs no hook at all. matcher '.*' (a
    // bare '*' matches NOTHING in Codex — see the PreToolUse note above).
    PostToolUse: [
      { matcher: '.*', hooks: [node('hook-event-reporter.js')] },
    ],
    // Identity/context injection.
    SessionStart: [
      { matcher: '', hooks: [sh('session-start.sh'), node('standing-decisions.mjs')] },
    ],
    UserPromptSubmit: [
      // The optional clock, context read, recovery offer and acknowledgement can
      // run in sequence (3s + 4s + 3s + 1s), before rendering the output.
      { matcher: '', hooks: [{ ...sh('telegram-topic-context.sh'), timeout: 15000 }, node('hook-event-reporter.js')] },
    ],
  };
}

function groupIsInstarOwned(group: CodexHookGroup): boolean {
  return (group.hooks ?? []).some(
    (h) =>
      typeof h.command === 'string' &&
      (h.command.includes(INSTAR_HOOK_PATH_MARKER) ||
        h.command.includes(CODEX_AUTONOMOUS_HOOK_MARKER)),
  );
}

/**
 * Write/merge instar gate hooks into `<projectDir>/.codex/hooks.json`.
 * Preserves any user-added hooks; replaces instar-owned entries.
 */
export function installCodexHooks(projectDir: string, codexOnly = false): string {
  installCodexStopHookFile(projectDir, { codexOnly, fresh: true });
  const codexDir = path.join(projectDir, '.codex');
  fs.mkdirSync(codexDir, { recursive: true });
  const hooksPath = path.join(codexDir, 'hooks.json');

  let config: CodexHooksConfig = {};
  if (fs.existsSync(hooksPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(hooksPath, 'utf-8'));
      if (parsed && typeof parsed === 'object') config = parsed as CodexHooksConfig;
    } catch {
      // Corrupted — start fresh rather than block install.
    }
  }
  const hooks = (config.hooks ??= {});
  const desired = buildInstarCodexHookGroups(projectDir);

  for (const [event, instarGroups] of Object.entries(desired)) {
    const userGroups = (hooks[event] ?? []).filter((g) => !groupIsInstarOwned(g));
    hooks[event] = [...userGroups, ...instarGroups];
  }

  fs.writeFileSync(hooksPath, JSON.stringify(config, null, 2) + '\n');
  return hooksPath;
}
