/**
 * instarSettingsHooks.ts — the single source of truth for the instar
 * PreToolUse hook ENTRIES written into `.claude/settings.json`.
 *
 * Why this module exists (the dark-guardrail migration gap, 2026-05-27):
 * `init.ts` wired a full set of PreToolUse Bash hooks for NEW agents, but the
 * existing-agent path (`PostUpdateMigrator.migrateSettings`) only ever ensured
 * two of them (slopcheck-guard + the MCP gate). So four guardrails —
 * grounding-before-messaging, deferral-detector (the false-blocker pre-filter),
 * external-communication-guard, post-action-reflection — shipped to disk on
 * every existing agent but were never switched on in settings. They looked
 * installed and did nothing. Root cause: the "what hooks does an agent get"
 * list lived in two places that drifted.
 *
 * Both the new-agent path (init.ts) and the existing-agent path
 * (PostUpdateMigrator.ensureInstarPreToolUseBashHooks) now import these
 * constants, so the two can never drift again — add a hook here and both
 * paths get it. An anti-drift unit test locks the canonical filename set.
 *
 * NOTE: the objects here are written verbatim into settings.json, so their
 * shape (type/command/blocking/timeout) must stay byte-stable. Presence
 * detection during migration derives the script filename from the command
 * via `instarHookFilename()` — never add a `filename` field to these objects,
 * or new agents' settings would gain a stray key.
 *
 * Scope: the Claude-Code `Bash`, `mcp__.*` and `*` (wildcard) PreToolUse
 * matchers. The wildcard set exists for guards that must see EVERY tool, not a
 * command shape — the duplicate-session stand-down muzzle is the first: a
 * standing-down session must not start work through ANY tool, and a guard that
 * only saw `Bash` would leave Write/Edit/Task/WebFetch wide open.
 * slopcheck-guard keeps its own dedicated ensure-block in migrateSettings
 * (it is intentionally NOT in this set — it is added by that block for both
 * new and existing agents). Codex hooks (installCodexHooks.ts, `.*` matcher)
 * are a separate path and are not governed by this module.
 */

export interface InstarSettingsHookEntry {
  type: 'command';
  command: string;
  blocking?: boolean;
  timeout?: number;
}

const PD = '${CLAUDE_PROJECT_DIR}';

/**
 * The canonical instar PreToolUse `Bash`-matcher hook entries, in canonical
 * order. Mirrors (and is consumed by) init.ts's former `instarBashHooks`.
 */
export const INSTAR_BASH_PRETOOLUSE_HOOKS: ReadonlyArray<InstarSettingsHookEntry> = [
  {
    type: 'command',
    command: `bash "${PD}/.instar/hooks/instar/dangerous-command-guard.sh" "$TOOL_INPUT"`,
    blocking: true,
  },
  {
    type: 'command',
    command: `bash "${PD}/.instar/hooks/instar/grounding-before-messaging.sh" "$TOOL_INPUT"`,
    blocking: false,
  },
  {
    type: 'command',
    command: `node "${PD}/.instar/hooks/instar/deferral-detector.js"`,
    timeout: 5000,
  },
  {
    type: 'command',
    command: `node "${PD}/.instar/hooks/instar/self-stop-guard.js"`,
    timeout: 5000,
  },
  {
    type: 'command',
    command: `node "${PD}/.instar/hooks/instar/external-communication-guard.js"`,
    timeout: 5000,
  },
  {
    type: 'command',
    command: `node "${PD}/.instar/hooks/instar/post-action-reflection.js"`,
    timeout: 5000,
  },
  {
    // Parallel-Hand PR Lease guard (spec: parallel-hand-pr-lease.md): before a
    // `git push`, asks the server whether another LIVE session of this agent owns
    // the branch's lease; blocks (exit 2) only on a deny. Dev-gated dark + dryRun;
    // fail-open on every uncertainty (a broken guard never blocks a push).
    type: 'command',
    command: `node "${PD}/.instar/hooks/instar/pr-hand-lease-guard.js"`,
    blocking: true,
    timeout: 6000,
  },
  {
    // Doorway-scan command-allowlist guard (spec DOORWAY-MODEL-KNOWLEDGE-REGISTRY §2.7):
    // a strict command-shape allowlist that fires only inside the doorway-scan job
    // session (env-first, INSTAR_JOB_SLUG=doorway-scan). Scope resolution fails OPEN
    // (a guard bug never blocks an unrelated instar-dev/interactive session); command
    // matching fails CLOSED (a non-sanctioned command in the doorway-scan session is
    // refused). Strict no-op everywhere else.
    type: 'command',
    command: `node "${PD}/.instar/hooks/instar/doorway-scan-guard.js"`,
    blocking: true,
    timeout: 5000,
  },
];

/**
 * The canonical instar PreToolUse `mcp__.*`-matcher hook entries.
 * Mirrors (and is consumed by) init.ts's former `instarMcpHooks`.
 */
export const INSTAR_MCP_PRETOOLUSE_HOOKS: ReadonlyArray<InstarSettingsHookEntry> = [
  {
    type: 'command',
    command: `node "${PD}/.instar/hooks/instar/external-operation-gate.js"`,
    blocking: true,
    timeout: 5000,
  },
];

/**
 * The canonical instar PreToolUse `*`-matcher (EVERY tool) hook entries.
 *
 * WHY A WILDCARD MATCHER EXISTS. The `Bash` and `mcp__.*` sets gate a COMMAND
 * SHAPE. The stand-down muzzle gates a SESSION: while a duplicate copy is
 * standing down it must not start new work through any tool at all, and an
 * unmatched `Write` could rewrite the guard script itself. A matcher that
 * enumerated today's tool names would also silently fail open for every tool
 * added later, so the guard matches `*` and owns its ALLOWLIST internally
 * (unknown tool ⇒ mutating ⇒ blocked).
 *
 * Cost discipline is therefore load-bearing, not an optimization: this hook runs
 * on EVERY tool call on EVERY session, so its steady state is a config read plus
 * a marker-file stat, with zero HTTP unless this session is actually listed.
 */
export const INSTAR_WILDCARD_PRETOOLUSE_HOOKS: ReadonlyArray<InstarSettingsHookEntry> = [
  { type: 'command', command: `node "${PD}/.instar/hooks/instar/signin-profile-guard.js"`, blocking: true, timeout: 2000 },
  { type: 'command', command: `node "${PD}/.instar/hooks/instar/telegram-origin-guard.js"`, blocking: true, timeout: 2000 },
  {
    type: 'command',
    command: `node "${PD}/.instar/hooks/instar/standdown-guard.js"`,
    blocking: true,
    // Deliberately SHORTER than the lease guard's 6s: that hook fires only on a
    // `git push`, this one fires on every tool call, and fail-open makes a short
    // timeout free.
    timeout: 2000,
  },
  // context-budget-layered-summaries §10: the fold-marker tool policy. Steady state
  // is one env read and, for an Instar session, one marker-file read; no HTTP.
  { type: 'command', command: `node "${PD}/.instar/hooks/instar/fold-marker-guard.js"`, blocking: true, timeout: 2000 },
];

/**
 * The canonical instar PreToolUse `Write|Edit|MultiEdit`-matcher hook entries. The attribution write
 * gate decides nothing itself and exits at once for a file out of scope; its route answers 503 on an
 * agent where the feature is dark, and the hook passes. The timeout is over its 20s budget, so the
 * hook always passes on its own terms rather than being killed.
 */
export const INSTAR_WRITE_PRETOOLUSE_MATCHER = 'Write|Edit|MultiEdit';
export const INSTAR_WRITE_PRETOOLUSE_HOOKS: ReadonlyArray<InstarSettingsHookEntry> = [
  { type: 'command', command: `node "${PD}/.instar/hooks/instar/attribution-gate.js"`, blocking: true, timeout: 25000 },
];

/**
 * The canonical script filenames for the Bash set, in order. Used by the
 * anti-drift test and as the documented contract. Derived once from the
 * command strings so it can never silently disagree with the entries above.
 */
export const INSTAR_BASH_PRETOOLUSE_FILENAMES: ReadonlyArray<string> =
  INSTAR_BASH_PRETOOLUSE_HOOKS.map((h) => instarHookFilename(h.command) ?? '');

/**
 * Extract the instar hook script filename from a settings hook command, e.g.
 * `node "${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/deferral-detector.js"` ->
 * `deferral-detector.js`. Returns null if the command does not reference an
 * instar hook script. Used for idempotent presence detection during migration
 * (substring/filename match is robust to ${CLAUDE_PROJECT_DIR} vs absolute
 * path variations, unlike an exact-command compare).
 */
export function instarHookFilename(command: string): string | null {
  const m = command.match(/\/\.instar\/hooks\/instar\/([\w.-]+\.(?:sh|js|mjs|cjs))/);
  return m ? m[1] : null;
}

/** Minimal structural shape of a settings PreToolUse matcher entry. */
export interface SettingsMatcherEntry {
  matcher?: string;
  hooks?: Array<{ command?: string; type?: string; blocking?: boolean; timeout?: number }>;
}

/**
 * Idempotently ensure every canonical instar Bash PreToolUse hook is present
 * in an existing agent's settings. Mirrors init.ts (both consume
 * INSTAR_BASH_PRETOOLUSE_HOOKS), closing the dark-guardrail migration gap.
 *
 * Behavior:
 * - Finds the `Bash` matcher (creates one if absent).
 * - For each canonical hook, adds it ONLY IF no existing hook command already
 *   references that script filename (filename/substring match — robust to
 *   ${CLAUDE_PROJECT_DIR} vs absolute path; prevents duplicates).
 * - APPENDS missing hooks in canonical order; never reorders or removes
 *   existing entries (hand-curated settings are preserved).
 * - Pushes fresh copies of the canonical entries (never the shared objects).
 *
 * Returns the list of filenames that were added (empty array == no-op, so the
 * caller can decide whether to flag the settings file as patched). Safe to run
 * repeatedly: once every hook is present, every subsequent call returns [].
 *
 * Does NOT touch slopcheck-guard (its own dedicated ensure-block owns it) or
 * any non-Bash matcher.
 */
export const INSTAR_WILDCARD_PRETOOLUSE_FILENAMES: ReadonlyArray<string> =
  INSTAR_WILDCARD_PRETOOLUSE_HOOKS.map((h) => instarHookFilename(h.command) ?? '');

export function ensureInstarBashPreToolUseHooks(preToolUse: SettingsMatcherEntry[]): string[] {
  const added: string[] = [];
  let bashEntry = preToolUse.find((e) => e.matcher === 'Bash');
  if (!bashEntry) {
    bashEntry = { matcher: 'Bash', hooks: [] };
    preToolUse.push(bashEntry);
  }
  if (!bashEntry.hooks) bashEntry.hooks = [];

  for (const canonical of INSTAR_BASH_PRETOOLUSE_HOOKS) {
    const fname = instarHookFilename(canonical.command);
    if (!fname) continue;
    const present = bashEntry.hooks.some((h) => typeof h.command === 'string' && h.command.includes(fname));
    if (!present) {
      bashEntry.hooks.push({ ...canonical });
      added.push(fname);
    }
  }
  return added;
}

/**
 * Idempotently ensure every canonical instar `*`-matcher PreToolUse hook is
 * present. Same contract as the Bash mirror above — add-only, filename-keyed
 * presence detection, hand-curated entries preserved, safe to run repeatedly.
 *
 * WHY THIS MIRROR IS DECLARED NEW WORK. The migrator today canonicalizes only
 * `Bash`, and its `mcp__.*` handling is existence-only (it never appends to a
 * matcher that is already present). Neither would install a wildcard hook on an
 * existing agent, so shipping the stand-down without this function would leave
 * the tool-muzzle half working for NEW agents only — the exact dark-guardrail
 * migration gap this module was created to close.
 */
export function ensureInstarWildcardPreToolUseHooks(preToolUse: SettingsMatcherEntry[]): string[] {
  const added: string[] = [];
  let entry = preToolUse.find((e) => e.matcher === '*');
  if (!entry) {
    entry = { matcher: '*', hooks: [] };
    preToolUse.push(entry);
  }
  if (!entry.hooks) entry.hooks = [];

  for (const canonical of INSTAR_WILDCARD_PRETOOLUSE_HOOKS) {
    const fname = instarHookFilename(canonical.command);
    if (!fname) continue;
    const present = entry.hooks.some((h) => typeof h.command === 'string' && h.command.includes(fname));
    if (!present) {
      entry.hooks.push({ ...canonical });
      added.push(fname);
    }
  }
  return added;
}

/**
 * Idempotently ensure the canonical instar write-tool PreToolUse hooks are present, for new agents
 * (init.ts) and existing ones (PostUpdateMigrator) alike. Returns the filenames it added.
 */
export function ensureInstarWritePreToolUseHooks(preToolUse: SettingsMatcherEntry[]): string[] {
  const added: string[] = [];
  let entry = preToolUse.find((e) => e.matcher === INSTAR_WRITE_PRETOOLUSE_MATCHER);
  if (!entry) {
    entry = { matcher: INSTAR_WRITE_PRETOOLUSE_MATCHER, hooks: [] };
    preToolUse.push(entry);
  }
  if (!entry.hooks) entry.hooks = [];
  for (const canonical of INSTAR_WRITE_PRETOOLUSE_HOOKS) {
    const fname = instarHookFilename(canonical.command);
    if (!fname) continue;
    if (!entry.hooks.some((h) => typeof h.command === 'string' && h.command.includes(fname))) {
      entry.hooks.push({ ...canonical });
      added.push(fname);
    }
  }
  return added;
}

/**
 * The instar UserPromptSubmit hook entries, shared by init (new agents) and PostUpdateMigrator
 * (existing agents). Before this, only the migrator added them, so a brand-new agent had no
 * UserPromptSubmit entry at all until its first update: telegram-topic-context.sh (which carries
 * the time injection and the foreground-fold-prompt block) and the model-tier reconciler never ran.
 * The objects are written verbatim into settings.json, so their shape must stay byte-stable.
 */
export interface InstarUserPromptSubmitHook {
  /** Filename used to detect that the hook is already present. */
  id: string;
  /** Short label for migration messages. */
  label: string;
  hook: { type: 'command'; command: string; timeout: number };
}

export const INSTAR_USERPROMPTSUBMIT_HOOKS: readonly InstarUserPromptSubmitHook[] = [
  {
    id: 'telegram-topic-context',
    label: 'telegram-topic-context',
    hook: { type: 'command', command: 'bash "${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/telegram-topic-context.sh"', timeout: 5000 },
  },
  {
    id: 'model-tier-reconciler',
    label: 'model-tier-reconciler',
    hook: { type: 'command', command: 'node "${CLAUDE_PROJECT_DIR}/.instar/hooks/instar/model-tier-reconciler.js"', timeout: 5000 },
  },
];

/**
 * Idempotently ensure every canonical UserPromptSubmit hook is registered (append-only, never
 * reorders or removes). Returns the labels it added, in order.
 */
export function ensureInstarUserPromptSubmitHooks(hooks: Record<string, unknown>): string[] {
  const added: string[] = [];
  for (const canonical of INSTAR_USERPROMPTSUBMIT_HOOKS) {
    const list = (hooks.UserPromptSubmit ??= []) as Array<{ matcher?: string; hooks?: Array<{ command?: string }> }>;
    const present = list.some((e) => e.hooks?.some((h) => typeof h.command === 'string' && h.command.includes(canonical.id)));
    if (!present) {
      list.push({ matcher: '', hooks: [{ ...canonical.hook }] } as never);
      added.push(canonical.label);
    }
  }
  return added;
}

// ── PostToolUse / Stop / PreToolUse registrations that init used to omit ─────────────────
// A fresh init lacked these registrations that PostUpdateMigrator.migrateSettings adds, so a
// brand-new agent ran without them until its first update. Shared here so the two paths cannot
// drift (the parity test in tests/unit/init-settings-matches-migrated-settings.test.ts locks it).
// Each ensure function is append-only and idempotent and returns the migration messages for what
// it added. Entry shapes are written verbatim into settings.json: keep them byte-stable.

type LooseEntry = { matcher?: string; hooks?: Array<Record<string, unknown> & { command?: string }> };

const HOOKS_DIR = '${CLAUDE_PROJECT_DIR}/.instar/hooks/instar';

/** PostToolUse: working-set artifact recorder (its own entry), skill telemetry (its own entry). */
export function ensureInstarPostToolUseHooks(hooks: Record<string, unknown>): string[] {
  const added: string[] = [];
  const list = (hooks.PostToolUse ??= []) as LooseEntry[];
  if (!list.some((e) => e.hooks?.some((h) => h.command?.includes('working-set-artifact-recorder.js')))) {
    list.push({ matcher: 'Write|Edit|MultiEdit', hooks: [{ type: 'command', command: `node "${HOOKS_DIR}/working-set-artifact-recorder.js"`, timeout: 5000 }] });
    added.push('.claude/settings.json: added PostToolUse Write/Edit matcher (working-set artifact recorder)');
  }
  if (!list.some((e) => e.matcher === 'Skill' && e.hooks?.some((h) => h.command?.includes('skill-usage-telemetry')))) {
    list.push({ matcher: 'Skill', hooks: [{ type: 'command', command: `bash "${HOOKS_DIR}/skill-usage-telemetry.sh"`, timeout: 3000 }] });
    added.push('.claude/settings.json: added PostToolUse skill-usage-telemetry hook');
  }
  if (!list.some((e) => e.matcher === 'Skill' && e.hooks?.some((h) => h.command?.includes('model-tier-skill-entry')))) {
    const hookDef = { type: 'command', command: `bash "${HOOKS_DIR}/model-tier-skill-entry.sh"`, timeout: 3000 };
    const skillEntry = list.find((e) => e.matcher === 'Skill');
    if (skillEntry) {
      skillEntry.hooks = skillEntry.hooks ?? [];
      skillEntry.hooks.push(hookDef);
    } else {
      list.push({ matcher: 'Skill', hooks: [hookDef] });
    }
    added.push('.claude/settings.json: added PostToolUse model-tier-skill-entry hook');
  }
  return added;
}

/** Stop: stop-gate-router first, then the two signal-only observers (each is dark/no-op until enabled). */
export function ensureInstarStopHooks(hooks: Record<string, unknown>): string[] {
  const added: string[] = [];
  const list = (hooks.Stop ??= []) as LooseEntry[];
  if (!list.some((e) => e.hooks?.some((h) => h.command?.includes('stop-gate-router.js')))) {
    list.unshift({ matcher: '', hooks: [{ type: 'command', command: `node "${HOOKS_DIR}/stop-gate-router.js"`, timeout: 5000 }] });
    added.push('.claude/settings.json: added Stop stop-gate-router hook');
  }
  if (!list.some((e) => e.hooks?.some((h) => h.command?.includes('action-claim-followthrough.js')))) {
    list.push({ matcher: '', hooks: [{ type: 'command', command: `node "${HOOKS_DIR}/action-claim-followthrough.js"`, timeout: 6000 }] });
    added.push('.claude/settings.json: added Stop action-claim-followthrough hook');
  }
  if (!list.some((e) => e.hooks?.some((h) => h.command?.includes('completion-claim-observe.js')))) {
    list.push({ matcher: '', hooks: [{ type: 'command', command: `node "${HOOKS_DIR}/completion-claim-observe.js"`, timeout: 6000 }] });
    added.push('.claude/settings.json: added Stop completion-claim-observe hook');
  }
  return added;
}

/** PreToolUse: the organization never-rules check, its own entry per matcher (found by command, not matcher). */
export function ensureInstarOrgPolicyPreToolUseHooks(preToolUse: unknown[]): string[] {
  const added: string[] = [];
  const list = preToolUse as LooseEntry[];
  for (const matcher of ['Bash', 'mcp__.*']) {
    const has = list.some((e) => e.matcher === matcher && JSON.stringify(e.hooks ?? []).includes('org-policy-gate'));
    if (!has) {
      list.push({ matcher, hooks: [{ type: 'command', command: `bash "${HOOKS_DIR}/org-policy-gate.sh"`, blocking: true, timeout: 12 }] });
      added.push(`.claude/settings.json: added PreToolUse ${matcher} organization policy check`);
    }
  }
  return added;
}

/** PreToolUse Bash: the package-legitimacy (slopcheck) guard; creates the Bash matcher when missing. */
export function ensureInstarSlopcheckPreToolUseHook(preToolUse: unknown[]): string[] {
  const list = preToolUse as LooseEntry[];
  const bashEntry = list.find((e) => e.matcher === 'Bash');
  const hook = { type: 'command', command: `node "${HOOKS_DIR}/slopcheck-guard.js"`, timeout: 5000 };
  if (bashEntry && !bashEntry.hooks?.some((h) => h.command?.includes('slopcheck-guard'))) {
    bashEntry.hooks = bashEntry.hooks ?? [];
    bashEntry.hooks.push(hook);
    return ['.claude/settings.json: added PreToolUse slopcheck-guard hook'];
  }
  if (!bashEntry) {
    list.push({ matcher: 'Bash', hooks: [hook] });
    return ['.claude/settings.json: created PreToolUse Bash matcher with slopcheck-guard'];
  }
  return [];
}
