/**
 * Per-job Code Mode (docs/specs/job-code-mode.md).
 *
 * Claude Code's experimental Code Mode lets the model write one short script that makes many tool
 * calls, instead of one model turn per call. It switches on only from the launch environment
 * (CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=1; a settings `env` block is read too late) and only in an
 * INTERACTIVE session (`claude -p` stays off). A job that sets `codeMode: 'on'` is therefore
 * launched on the interactive job lane with that variable, after its login's one-time Code Mode
 * consent has been pre-answered. Dependency-free so the loaders and launchers share one enum.
 */
import type { LaunchCodeMode } from './types.js';

export const CODE_MODE_SETTINGS = ['on', 'off'] as const satisfies readonly LaunchCodeMode[];

/** The launch environment variable that turns Code Mode on. */
export const CODE_MODE_ENV = 'CLAUDE_CODE_EXPERIMENTAL_CODE_MODE';

/**
 * The login's one-time Code Mode consent, as Claude Code 2.1.332 stores it in `<home>/.claude.json`
 * (read from a real accepted login, 2026-11-28). Without them the session waits at a consent screen.
 */
export const CODE_MODE_CONSENT_FLAGS = ['codeModeCaveatsAcceptedV1', 'codeModeAutoModeCaveatAcceptedV1'] as const;

/** Clamp an untrusted `codeMode`: absent (or null) → `{}`; a member → `{ mode }`; else `{ invalid: true }`. */
export function clampCodeMode(value: unknown): { mode?: LaunchCodeMode; invalid?: true } {
  if (value === undefined || value === null) return {};
  if (typeof value === 'string' && (CODE_MODE_SETTINGS as readonly string[]).includes(value)) {
    return { mode: value as LaunchCodeMode };
  }
  return { invalid: true };
}
