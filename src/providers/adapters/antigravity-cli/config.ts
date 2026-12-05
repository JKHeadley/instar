/**
 * Configuration + path resolution for the antigravity-cli adapter
 * (docs/specs/antigravity-ai-pro-lane.md — full-parity scope).
 *
 * Google's Antigravity CLI ships as the `agy` wrapper (Homebrew cask
 * `antigravity-cli`). The wrapper execs the real `antigravity` binary with
 * `AGY_CLI_DISABLE_AUTO_UPDATE=true`.
 *
 * Auth (probed 2026-12-01, agy 1.5.21): a FILE-based consumer login stored at
 * `$HOME/.gemini/antigravity-cli/antigravity-oauth-token`; there is no
 * Keychain entry. Instar runs agy with HOME pointed at a dedicated signed-in
 * home inside the account's slot folder
 * `~/.instar/accounts/<agentId>/antigravity-cli-<slot>/`.
 *
 * TWO HOMES PER SLOT (round-6 decision D1). agy has no per-run switch for MCP
 * servers or plugins (probed 21:43: `--settings` rejects `enabledPlugins`;
 * `allowedMcpServers` is admin config), so the tool surface is chosen by HOME:
 *   - `<slot>/toolless` — purpose 'review': the read-only review lane and the
 *     canary. NO MCP servers, NO plugins.
 *   - `<slot>/tools`    — purpose 'work': interactive sessions and jobs, with
 *     Instar's MCP servers (threadline + playwright, the set Claude/Codex
 *     sessions get) written by Instar into `tools/.gemini/config/mcp_config.json`
 *     (workHomeMcp.ts).
 * Both homes belong to the same pool row (the row keeps the slot folder). Each
 * home is signed in by agy itself (the browser hand-off), never by copying a
 * token. A slot whose work home has no login yet is refused for sessions/jobs
 * with `antigravity-work-home-not-signed-in`, and the agent signs it in.
 *
 * HOLD (Google terms clause 6 — "using Antigravity OAuth tokens outside the
 * official runtime"): Instar NEVER reads, copies or reuses that token. The
 * only thing it may do with the token path is an existence check
 * (`agyTokenPath`) so a missing login is reported before a spawn.
 */

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { detectAgyPath } from '../../../core/Config.js';
import { providerId, type ProviderId } from '../../types.js';

/** The framework identity (IntelligenceFramework / SessionFramework member). */
export const AGY_FRAMEWORK = 'antigravity-cli' as const;
export type AgyFramework = typeof AGY_FRAMEWORK;

/** Provider-registry id for the adapter (same string as the framework). */
export const ANTIGRAVITY_CLI_ID: ProviderId = providerId(AGY_FRAMEWORK);

/** The Homebrew cask's wrapper location — the last-resort candidate. */
export const AGY_HOMEBREW_PATH = '/opt/homebrew/bin/agy';

export interface AntigravityCliConfig {
  /** Absolute path to the `agy` wrapper (or the cask's `antigravity` binary). */
  agyPath: string;
  /** The signed-in home used as HOME for every agy child. */
  home: string;
  /** Optional model label passed via `--model`; unset → agy's own selection. */
  model?: string;
}

/**
 * THE canonical agy binary resolution, first hit wins:
 *   (1) `override` — config `antigravityCliPath` /
 *       `frameworkBinaryPaths['antigravity-cli']`;
 *   (2) `detectAgyPath()` — standard install locations + PATH (`which agy`);
 *   (3) `/opt/homebrew/bin/agy` when it exists.
 * Returns null when none resolves to an existing file — never a guessed path,
 * so a caller cannot spawn a binary that is not there.
 */
export function resolveAgyBinaryPath(override?: string): string | null {
  // Order (requests-C §1a): explicit override → the brew cask path (if present) → PATH detection.
  // The brew path is the launch path the canary and binary checks were measured against.
  if (override && override.trim() !== '') return override;
  try {
    if (fs.existsSync(AGY_HOMEBREW_PATH)) return AGY_HOMEBREW_PATH;
  } catch {
    // @silent-fallback-ok — an unreadable path is the same as an absent one; detection decides.
  }
  return detectAgyPath();
}

/** Which of a slot's two homes a run uses (D1). */
export type AgyHomePurpose = 'review' | 'work';

/** The folder name of each purpose's home inside the slot folder. */
export const AGY_HOME_DIRNAME: Readonly<Record<AgyHomePurpose, string>> = Object.freeze({
  review: 'toolless',
  work: 'tools',
});

/** Refusal code: a slot's work home (sessions/jobs) has no agy login yet. */
export const AGY_WORK_HOME_NOT_SIGNED_IN = 'antigravity-work-home-not-signed-in' as const;

/** Slot folder names Instar creates: `antigravity-cli-<n>` and follow-me's `.antigravity-followme-<id>`. */
const SLOT_FOLDER_RE = /^(?:antigravity-cli-\d+|\.antigravity-followme-[A-Za-z0-9-]+)$/;

/** The slot folder for an account slot: `~/.instar/accounts/<agentId>/antigravity-cli-<slot>`. */
export function resolveAgySlotFolder(agentId: string, slot = 1): string {
  return path.join(os.homedir(), '.instar', 'accounts', agentId, `antigravity-cli-${slot}`);
}

/**
 * The signed-in agy home for an account slot and purpose. Used as HOME for the
 * child, so agy reads its login from `<home>/.gemini/antigravity-cli/`.
 * 'work' (default) = interactive sessions and jobs; 'review' = the review lane
 * and the canary.
 */
export function resolveAgyHome(agentId: string, slot = 1, purpose: AgyHomePurpose = 'work'): string {
  return path.join(resolveAgySlotFolder(agentId, slot), AGY_HOME_DIRNAME[purpose]);
}

/**
 * The slot folder a path belongs to, or null when the path is not recognisably
 * a slot folder or one of its two homes. Accepts the slot folder itself (what a
 * pool row records) and either home (`<slot>/toolless`, `<slot>/tools` — older
 * rows recorded the toolless home).
 */
export function agySlotFolderOf(homeOrSlot: string): string | null {
  const resolved = path.resolve(homeOrSlot);
  const base = path.basename(resolved);
  if (base === AGY_HOME_DIRNAME.review || base === AGY_HOME_DIRNAME.work) return path.dirname(resolved);
  if (SLOT_FOLDER_RE.test(base)) return resolved;
  return null;
}

/**
 * The home for `purpose` inside the slot a pool row's configHome names. A path
 * that is not a recognisable slot folder / home (an explicit test or operator
 * home) is returned unchanged: it is already the HOME the caller chose.
 */
export function agyHomeForPurpose(homeOrSlot: string, purpose: AgyHomePurpose): string {
  const slot = agySlotFolderOf(homeOrSlot);
  return slot ? path.join(slot, AGY_HOME_DIRNAME[purpose]) : homeOrSlot;
}

/**
 * Where agy keeps its OAuth token inside a home. EXISTENCE CHECK ONLY —
 * never read, copy or parse this file (terms clause 6).
 */
export function agyTokenPath(home: string): string {
  return path.join(home, '.gemini', 'antigravity-cli', 'antigravity-oauth-token');
}

/** True when the home holds an agy login (existence only; the file is never opened). */
export function agyHomeIsSignedIn(home: string): boolean {
  try {
    return fs.existsSync(agyTokenPath(home));
  } catch {
    // @silent-fallback-ok — unreadable means not usable; callers report "sign-in needed".
    return false;
  }
}

/** Build an adapter config from explicit inputs (no env-derived secrets). */
export function buildAgyConfig(input: {
  agentId: string;
  slot?: number;
  agyPath?: string;
  model?: string;
  /** Which home (default 'work'). */
  purpose?: AgyHomePurpose;
}): AntigravityCliConfig | null {
  const agyPath = resolveAgyBinaryPath(input.agyPath);
  if (!agyPath) return null;
  return {
    agyPath,
    home: resolveAgyHome(input.agentId, input.slot ?? 1, input.purpose ?? 'work'),
    ...(input.model ? { model: input.model } : {}),
  };
}
