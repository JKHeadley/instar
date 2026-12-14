/**
 * POST /sessions/spawn `accountId`: start a headless session on a NAMED subscription account
 * instead of whichever account the headroom resolver picks.
 *
 * Why (13 Dec 2026, Echo Token Pacing): the route took no account, so two ladder helpers in one
 * afternoon were placed on an account already at 71-72% of its week and had to be stopped at
 * once, before doing any work. The caller knew which account it wanted; the route had no way to
 * say it. SessionManager already supports an explicit pin (`accountPin`, spec
 * skill-driven-signin-repair) and validates the framework; this only resolves a pool account id
 * into that pin, and refuses plainly when the named account cannot be used.
 *
 * Refuses rather than falls back: a caller that names an account must never silently get another.
 */

import { CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK } from '../core/frameworkFacts.js';

export interface SpawnPinAccount {
  id: string;
  framework: string;
  configHome: string;
  status: string;
  identityDrifted?: boolean;
}

export type SpawnPinFramework = typeof CLAUDE_CODE_FRAMEWORK | typeof CODEX_CLI_FRAMEWORK;

export interface SpawnAccountPin {
  accountId: string;
  configHome: string;
  framework: SpawnPinFramework;
}

export type SpawnAccountPinResult =
  | { ok: true; pin: SpawnAccountPin | null }
  | { ok: false; status: number; code: string; error: string };

const ACCOUNT_ID_RE = /^[A-Za-z0-9._@-]{1,160}$/;

function refuse(status: number, code: string, error: string): SpawnAccountPinResult {
  return { ok: false, status, code, error };
}

export function resolveSessionSpawnAccountPin(input: {
  /** The request's `accountId` (unvalidated). */
  accountId: unknown;
  /** The framework the spawn will run, when the request or the topic profile fixed one. */
  requestedFramework?: string;
  /** The request's `targetMachineId` (unvalidated); a pin names a login home on THIS machine. */
  targetMachineId?: unknown;
  /** The pool's accounts, or null when no subscription pool is wired. */
  accounts: readonly SpawnPinAccount[] | null;
}): SpawnAccountPinResult {
  if (input.accountId === undefined) return { ok: true, pin: null };
  if (typeof input.accountId !== 'string' || !ACCOUNT_ID_RE.test(input.accountId.trim())) {
    return refuse(400, 'account-id-invalid', '"accountId" must be a pool account id');
  }
  const accountId = input.accountId.trim();
  if (input.targetMachineId !== undefined) {
    return refuse(409, 'account-id-remote-unsupported', '"accountId" names a login on this machine and cannot be combined with "targetMachineId"');
  }
  if (!input.accounts) {
    return refuse(503, 'account-pool-unavailable', 'no subscription pool on this machine, so "accountId" cannot be used');
  }
  const account = input.accounts.find((a) => a.id === accountId);
  if (!account) return refuse(404, 'account-not-found', `"${accountId}" is not a pool account`);
  if (account.framework !== CLAUDE_CODE_FRAMEWORK && account.framework !== CODEX_CLI_FRAMEWORK) {
    return refuse(409, 'account-framework-unsupported', `account "${accountId}" is ${account.framework}; only claude-code and codex-cli accounts can be named`);
  }
  if (input.requestedFramework !== undefined && input.requestedFramework !== account.framework) {
    return refuse(409, 'account-framework-mismatch', `account "${accountId}" is ${account.framework}, the spawn runs ${input.requestedFramework}`);
  }
  if (account.status !== 'active' || account.identityDrifted === true) {
    const why = account.identityDrifted === true ? 'its signed-in identity has drifted' : `its status is ${account.status}`;
    return refuse(409, 'account-not-usable', `account "${accountId}" cannot take a session now: ${why}`);
  }
  if (typeof account.configHome !== 'string' || !account.configHome) {
    return refuse(409, 'account-not-usable', `account "${accountId}" has no login home on this machine`);
  }
  return { ok: true, pin: { accountId, configHome: account.configHome, framework: account.framework } };
}
