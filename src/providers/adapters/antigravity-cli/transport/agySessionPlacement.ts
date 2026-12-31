/**
 * Quota-aware placement for interactive agy topic sessions (lane 'session').
 *
 * Every agy session is placed through Helper 4's quota gate before it spawns,
 * via the shared decision in ../placement.ts (the same one jobs and the
 * reviewer door use):
 *   - an admitted antigravity-cli pool account → agy runs with HOME = that
 *     account's WORK home (`<slot>/tools`, Instar's MCP servers — D1; the pool
 *     row keeps the slot folder, both homes belong to it);
 *   - an account whose work home has no login yet is refused
 *     (`antigravity-work-home-not-signed-in`) and the agent is told to sign it
 *     in (self-heal) — never an owner ask;
 *   - the pool has no antigravity-cli row → the agent's default work home
 *     (slot 1), still subject to the shared wall;
 *   - every account refused → FALLBACK only to a framework EXPLICITLY listed in
 *     enabledFrameworks (and usable: installed + signed in). Absent/empty list,
 *     or nothing usable → no fallback (D8): the caller holds the conversation in
 *     the capacity wait with one plain notice naming `earliestResetMs`.
 *
 * A quota wall seen in a live pane walls the account for every lane
 * (`noteAgySessionPane` → wallAgyAccount on the process-wide gate).
 *
 * ACCOUNT MOVES COPY THE CONVERSATION, THEN RESUME (verified on the Studio,
 * 2026-12-01). An agy conversation lives in its HOME as
 * `conversations/<id>.db`; with that file absent, `--conversation=<id>` logs
 * "not found locally … ignoring --conversation flag" and silently starts
 * fresh. But the .db ALONE carries it: with brain/annotations removed and only
 * a copied .db put back, `--conversation=<id>` resumed with the earlier turn
 * recalled. So a session moved to another home (SessionRefresh account swap,
 * or a re-placement on respawn) first copies that one file — never the OAuth
 * token — then resumes (src/core/AgyTopicSessions.ts placeAgyConversation /
 * planAgyTopicResume). A conversation that cannot be placed launches fresh and
 * is disclosed. Caveat: the copy was verified between homes of the same login;
 * a second Google login could not be tested (one-account hold, clause 6).
 */

import type { AccountQuotaSnapshot, SubscriptionAccount } from '../../../../core/SubscriptionPool.js';
import { isLocallyExecutable } from '../../../../core/SubscriptionPool.js';
import { AGY_WORK_HOME_NOT_SIGNED_IN, agyHomeForPurpose, agyHomeIsSignedIn, resolveAgyHome } from '../config.js';
import { AGY_DEFAULT_HOME_GATE_ID, decideAgyPlacement, type AgyFallbackFramework } from '../placement.js';
import { quotaGroupForModel, type AgyWorkOrigin } from '../admission.js';
import { AGY_POOL_FRAMEWORK, antigravityQuotaGate, freshestSnapshot, groupReadingFromSnapshot, type AntigravityQuotaGate } from '../quotaFailover.js';
import type { AntigravityQuotaGroup } from '../admission.js';
import { agyWallUntilMs } from '../errors.js';
import { agyLogCreditOverflowState, agyLogQuotaWallRecord } from '../observability/sessionId.js';
import { buildAgyInteractiveCommand, type AgyInteractiveCommand, type AgyInteractiveOptions } from './agyInteractive.js';

/** See header: an agy conversation follows a HOME change by copying its .db, then resuming. */
export const AGY_SESSION_SWAP_SUPPORTED = true as const;

export type AgyInteractivePlan =
  | {
      kind: 'antigravity';
      /** Pool account id, or null when the default home was used (no pool row). */
      accountId: string | null;
      /**
       * The quota reservation the gate wrote for this session (null with no pool
       * row). The caller MUST end it: `gate.finish` when the session ends,
       * `gate.release` when the session never started (finishAgyPlacement /
       * releaseAgySessionPlacement), and renew it hourly while the pane lives
       * (renewAgySessionPlacement, D10).
       */
      reservationId: string | null;
      /** The HOME the session runs under (the slot's WORK home). */
      home: string;
      launch: AgyInteractiveCommand;
    }
  | {
      kind: 'fallback';
      /** The framework to run on instead, or null: no explicitly enabled, usable fallback (D8). */
      framework: AgyFallbackFramework | null;
      reasons: string;
      /** The earliest moment an Antigravity account's wall lifts (for the one plain notice), when known. */
      earliestResetMs?: number | null;
    };

/**
 * D8: the fallback for refused Antigravity work — the first of `order` that the
 * agent EXPLICITLY lists in enabledFrameworks and that is usable (installed +
 * signed in). An absent or empty list means no fallback (never "Claude by
 * default": an Antigravity-only agent must not silently run Claude).
 */
export function agyExplicitFallback(input: {
  enabledFrameworks?: readonly string[];
  fallbackOrder?: readonly AgyFallbackFramework[];
  fallbackUsable?: (framework: AgyFallbackFramework) => boolean;
}): AgyFallbackFramework | null {
  const enabled = input.enabledFrameworks ?? [];
  if (enabled.length === 0) return null;
  const order = input.fallbackOrder ?? (['claude-code', 'codex-cli'] as const);
  for (const f of order) {
    if (!enabled.includes(f)) continue;
    let usable = true;
    try { usable = input.fallbackUsable ? input.fallbackUsable(f) : true; } catch { /* @silent-fallback-ok — an unanswerable usability check is not usable */ usable = false; }
    if (usable) return f;
  }
  return null;
}

/** The earliest wall-lift among the given gate ids for `model`'s quota group, or null. */
export function agyEarliestResetMs(gate: AntigravityQuotaGate, accountIds: readonly string[], nowMs: number, model?: string | null): number | null {
  const group = quotaGroupForModel(model);
  let earliest: number | null = null;
  for (const id of accountIds) {
    let until: number | null = null;
    try { until = gate.wallUntil(id, nowMs, group); } catch { /* @silent-fallback-ok — an unreadable wall contributes no time */ until = null; }
    if (typeof until === 'number' && Number.isFinite(until) && until > nowMs && (earliest === null || until < earliest)) earliest = until;
  }
  return earliest;
}

/**
 * D1, shared by every work lane (sessions here; the job placement resolver in
 * server.ts should call it too): split Antigravity rows into those whose WORK home
 * is signed in and those refused `antigravity-work-home-not-signed-in`, calling
 * `heal` (the agent's self-heal sign-in) once per refused row.
 */
export function splitAgyRowsByWorkLogin(
  agyRows: readonly SubscriptionAccount[],
  signedIn: (home: string) => boolean = agyHomeIsSignedIn,
  heal?: (accountId: string | null, workHome: string) => void,
): { usableRows: SubscriptionAccount[]; notSignedIn: string[] } {
  const usableRows: SubscriptionAccount[] = [];
  const notSignedIn: string[] = [];
  for (const a of agyRows) {
    const work = agyHomeForPurpose(a.configHome, 'work');
    let ok = false;
    try { ok = signedIn(work); } catch { /* @silent-fallback-ok — an unreadable home is not signed in */ ok = false; }
    if (ok) { usableRows.push(a); continue; }
    notSignedIn.push(a.id);
    try { heal?.(a.id, work); } catch { /* @silent-fallback-ok — the self-heal hook is a signal; the refusal stands */ }
  }
  return { usableRows, notSignedIn };
}

export function planAgyInteractiveSession(input: {
  accounts: readonly SubscriptionAccount[];
  agentId: string;
  nowMs: number;
  launch: Omit<AgyInteractiveOptions, 'home'>;
  enabledFrameworks?: readonly string[];
  fallbackOrder?: readonly AgyFallbackFramework[];
  /** Is a fallback framework installed and signed in here? (default: yes) */
  fallbackUsable?: (framework: AgyFallbackFramework) => boolean;
  gate?: AntigravityQuotaGate;
  /** The session's model (a Claude/GPT model inside agy draws on the claude-gpt quota group). */
  model?: string | null;
  /** The reservation's expiry; absent ⇒ the gate's session default (5 h). */
  deadlineMs?: number;
  /** Is this work home signed in? (default: the token-file existence check) */
  isWorkHomeSignedIn?: (home: string) => boolean;
  /** Self-heal hook: an account's work home has no login — the agent signs it in (D1). */
  onWorkHomeNotSignedIn?: (accountId: string | null, workHome: string) => void;
  /**
   * D47: 'session' (may use the reserve) ONLY for a server-confirmed owner topic
   * session started/resumed by an inbound owner message; everything else 'job'.
   * Default 'job' — the reserve is never granted by omission.
   */
  lane?: 'session' | 'job';
  /** Where the work came from, for the spawn gates' owner-work check (T3, requests-C §5). */
  work?: AgyWorkOrigin;
}): AgyInteractivePlan {
  const gate = input.gate ?? antigravityQuotaGate();
  const signedIn = input.isWorkHomeSignedIn ?? agyHomeIsSignedIn;
  const heal = (accountId: string | null, home: string) => {
    try { input.onWorkHomeNotSignedIn?.(accountId, home); } catch { /* @silent-fallback-ok — the self-heal hook is a signal; the refusal stands either way */ }
  };
  const fallback = (reasons: string, gateIds: readonly string[]): AgyInteractivePlan => ({
    kind: 'fallback',
    framework: agyExplicitFallback(input),
    reasons,
    earliestResetMs: agyEarliestResetMs(gate, gateIds, input.nowMs, input.model),
  });

  // D1: a row whose WORK home has no login is refused for sessions before placement
  // (no reservation is written for it), and the agent is told to sign it in.
  const agyRows = input.accounts.filter((a) => a.framework === AGY_POOL_FRAMEWORK);
  const { usableRows, notSignedIn } = splitAgyRowsByWorkLogin(agyRows, signedIn, heal);
  if (agyRows.length > 0 && usableRows.length === 0) {
    return fallback(notSignedIn.map((id) => `${id}=${AGY_WORK_HOME_NOT_SIGNED_IN}`).join(', '), agyRows.map((a) => a.id));
  }
  if (agyRows.length === 0) {
    const defaultWork = resolveAgyHome(input.agentId, 1, 'work');
    if (!signedIn(defaultWork)) {
      heal(null, defaultWork);
      return fallback(`${AGY_DEFAULT_HOME_GATE_ID}=${AGY_WORK_HOME_NOT_SIGNED_IN}`, [AGY_DEFAULT_HOME_GATE_ID]);
    }
  }
  const accounts = input.accounts.filter((a) => a.framework !== AGY_POOL_FRAMEWORK || usableRows.includes(a));

  // `work` rides along for the spawn gates (placement owner threads it into the run spec).
  const placementInput: Parameters<typeof decideAgyPlacement>[0] & { work?: AgyWorkOrigin } = {
    accounts,
    lane: input.lane === 'session' ? 'session' : 'job',
    nowMs: input.nowMs,
    gate,
    ...(input.enabledFrameworks ? { enabledFrameworks: input.enabledFrameworks } : {}),
    ...(input.fallbackOrder ? { fallbackOrder: input.fallbackOrder } : {}),
    // D8: the same usability answer the notice's fallback uses (agyExplicitFallback: absent =
    // usable). Without it placement saw no ready fallback and admitted below the reserve.
    fallbackReady: (f: AgyFallbackFramework) => {
      try { return input.fallbackUsable ? input.fallbackUsable(f) : true; } catch { return false; } // @silent-fallback-ok — an unanswerable check is not usable
    },
    ...(input.model !== undefined ? { model: input.model } : {}),
    ...(input.deadlineMs !== undefined ? { deadlineMs: input.deadlineMs } : {}),
    ...(input.work ? { work: input.work } : {}),
  };
  const decision = decideAgyPlacement(placementInput);
  if (decision.kind === 'fallback') {
    const extra = notSignedIn.length > 0 ? `, ${notSignedIn.map((id) => `${id}=${AGY_WORK_HOME_NOT_SIGNED_IN}`).join(', ')}` : '';
    return fallback(`${decision.reasons}${extra}`, agyRows.length > 0 ? agyRows.map((a) => a.id) : [AGY_DEFAULT_HOME_GATE_ID]);
  }
  const home = decision.configHome ? agyHomeForPurpose(decision.configHome, 'work') : resolveAgyHome(input.agentId, 1, 'work');
  return {
    kind: 'antigravity',
    accountId: decision.accountId,
    reservationId: decision.reservationId,
    home,
    launch: buildAgyInteractiveCommand({ ...input.launch, home }),
  };
}

/**
 * D90: the default model of the OTHER quota group (gemini ⇄ claude-gpt) for a session
 * whose own group is walled on every account: the first id of that group in agy's own
 * model list (its listing order; withdrawn ids are absent from it). Null when the list
 * has none — then the session goes to the capacity wait as before.
 */
export function agyOtherGroupDefaultModel(currentModel: string | null | undefined, modelIds: readonly string[]): string | null {
  const other = quotaGroupForModel(currentModel) === 'gemini' ? 'claude-gpt' : 'gemini';
  return modelIds.find((id) => quotaGroupForModel(id) === other) ?? null;
}

/** How often a live session's reservation is renewed (D10). */
export const AGY_SESSION_RENEW_MS = 60 * 60 * 1000;

/**
 * D10/D47: renew a live session's reservation (hourly while its pane is alive, and
 * at once when the owner sends the next message). With `account`, the gate re-admits
 * the session: a refusal NEVER stops the pane — the reservation still renews and the
 * refusal is booked as over-reserve (quotaFailover.renewAgyReservation). Returns
 * false when there is nothing to renew (no account/reservation, or it is gone).
 */
export function renewAgySessionPlacement(
  accountId: string | null,
  reservationId: string | null,
  nowMs: number,
  opts: { gate?: AntigravityQuotaGate; account?: SubscriptionAccount } = {},
): boolean {
  if (!accountId || !reservationId) return false;
  try {
    return (opts.gate ?? antigravityQuotaGate()).renewAgyReservation(accountId, reservationId, nowMs, opts.account);
  } catch {
    // @silent-fallback-ok — an unrenewed reservation lapses on its own deadline; the next tick retries.
    return false;
  }
}

/** Is a session's reservation due for its hourly renewal? */
export function agyRenewalDue(lastRenewedAtMs: number, nowMs: number): boolean {
  return nowMs - lastRenewedAtMs >= AGY_SESSION_RENEW_MS;
}

/**
 * D15 (spawn-time half): a pinned model that agy has withdrawn by the time the
 * session/job spawns runs on agy's DEFAULT model instead (no `--model`), and the
 * caller sends one notice and books the reason. `isWithdrawn` answers from the
 * latest model snapshot (null/unknown ⇒ keep the pin: agy itself rejects a bad id
 * loudly, which is the admission-time check's business).
 */
export function resolveAgySpawnModel(
  model: string | null | undefined,
  isWithdrawn?: (model: string) => boolean | null,
): { model: string | undefined; withdrawn: string | null } {
  const m = typeof model === 'string' ? model.trim() : '';
  if (!m) return { model: undefined, withdrawn: null };
  let gone: boolean | null = null;
  try { gone = isWithdrawn ? isWithdrawn(m) : null; } catch { /* @silent-fallback-ok — an unreadable snapshot keeps the pin */ gone = null; }
  return gone === true ? { model: undefined, withdrawn: m } : { model: m, withdrawn: null };
}

/** The plain one-line notice for a withdrawn model (D15). */
export function agyModelWithdrawnNotice(model: string): string {
  return `The model this conversation was set to use (${model}) is no longer offered by Antigravity, so I'm using Antigravity's default model for now.`;
}

/**
 * D43: a live session's quota wall is read from its OWN run log (new bytes since the
 * last check), never from pane text — a model can print the wall string into the
 * pane, so pane text is "unmeasured" and sets nothing. When the log shows agy's own
 * wall diagnostic, the session's account is walled (all lanes) on the model's quota
 * group until agy's reset hint, else five hours. Returns true when it walled.
 */
export function noteAgySessionLog(input: {
  logText: string;
  accountId: string | null;
  nowMs: number;
  gate?: AntigravityQuotaGate;
  model?: string | null;
  /** D91/D116: the wall record's pid equals the run's pid (explicit; else computed from runPid). */
  pidMatches?: boolean;
  /** D91: the run's own pid (`agyLogRunPid` of the log head); the wall record's pid must equal it. */
  runPid?: number | null;
  /** D91/D116: a CLI /usage reading agrees the window is exhausted. */
  cliAgrees?: boolean;
  /** When the wall record was written. After a restart the log is read again from its start, and "resets in 44m" counts from the record, not from the reading. Default: nowMs. */
  wallAtMs?: number | null;
}): boolean {
  const rec = agyLogQuotaWallRecord(input.logText);
  if (!rec) return false;
  const line = rec.message;
  const untilMs = agyWallUntilMs(line, null, input.wallAtMs ?? input.nowMs);
  if (untilMs <= input.nowMs) return false; // an old record: this limit is over
  const pidMatches = input.pidMatches ?? (typeof input.runPid === 'number' && input.runPid > 0 && rec.pid === input.runPid);
  // D91/D116: a wall read from the session's own log walls HERE; it is published to peers
  // only when the pid matches AND a CLI /usage reading agrees (absent = not corroborated).
  (input.gate ?? antigravityQuotaGate()).markWalled(
    input.accountId ?? AGY_DEFAULT_HOME_GATE_ID,
    untilMs,
    input.nowMs,
    quotaGroupForModel(input.model),
    undefined,
    undefined,
    { source: 'session-log', pidMatches: pidMatches === true, cliAgrees: input.cliAgrees === true },
  );
  return true;
}

/** D43: pane text is unmeasured — this never walls. Kept so the rule is explicit at call sites. */
export function noteAgySessionPane(_input: { paneText: string; accountId: string | null; nowMs: number; gate?: AntigravityQuotaGate; model?: string | null }): false {
  return false;
}

/**
 * D91/D116: does a CLI `/usage` reading corroborate a wall? True when the freshest
 * `antigravity-cli-usage` snapshot among `candidates` was measured after `sinceMs` (not older
 * than `maxAgeMs`) and shows the group's five-hour OR weekly window at or under `floorPct`
 * remaining. Absent / stale / roomy readings do not agree (the wall then stays local).
 */
export const AGY_CLI_AGREE_MAX_AGE_MS = 30 * 60_000;
export function agyCliUsageShowsExhausted(input: {
  candidates: ReadonlyArray<AccountQuotaSnapshot | null | undefined>;
  group: AntigravityQuotaGroup;
  nowMs: number;
  sinceMs?: number;
  maxAgeMs?: number;
  floorPct?: number;
}): boolean {
  const cli = freshestSnapshot(input.candidates.filter((c) => c?.source === 'antigravity-cli-usage'));
  const r = groupReadingFromSnapshot(cli, input.nowMs, input.group);
  if (!r) return false;
  if (input.nowMs - r.measuredAtMs > (input.maxAgeMs ?? AGY_CLI_AGREE_MAX_AGE_MS)) return false;
  if (input.sinceMs !== undefined && r.measuredAtMs < input.sinceMs) return false;
  const floor = input.floorPct ?? 1;
  return (r.fiveHourRemainingPct !== null && r.fiveHourRemainingPct <= floor)
    || (r.weeklyRemainingPct !== null && r.weeklyRemainingPct <= floor);
}

/** A placed session that never started: give its reservation back (nothing ran). */
export function releaseAgySessionPlacement(
  gate: AntigravityQuotaGate,
  accountId: string | null,
  reservationId: string | null,
  nowMs: number,
): void {
  if (!accountId || !reservationId) return;
  try {
    gate.release(accountId, reservationId, nowMs);
  } catch {
    // @silent-fallback-ok — an unreleased reservation expires at its deadline anyway.
  }
}

// ─── D24: post-run confirmation that AI-credit overflow stayed off ───────────

/** How long a credit-overflow account stays closed before the repair step re-admits it. */
export const AGY_CREDIT_OVERFLOW_CLOSE_MS = 24 * 3_600_000;
export const AGY_CREDIT_OVERFLOW_REASON = 'antigravity-credit-overflow-not-off';

/**
 * D24 / D14 (P20): every agy launch passes `useG1Credits:false`; after each run the
 * run log is checked. A log showing agy INHERITED `useG1Credits=true` means the
 * setting did not apply, so AI credits (money) could be spent: the account is
 * CLOSED for every quota group (walled for AGY_CREDIT_OVERFLOW_CLOSE_MS) and the
 * caller files a repair-queue record. Returns true when it closed the account.
 */
export function checkAgyRunCreditOverflow(input: {
  logText: string;
  accountId: string | null;
  nowMs: number;
  gate?: AntigravityQuotaGate;
}): boolean {
  if (agyLogCreditOverflowState(input.logText) !== 'inherited-on') return false;
  const gate = input.gate ?? antigravityQuotaGate();
  const id = input.accountId ?? AGY_DEFAULT_HOME_GATE_ID;
  const until = input.nowMs + AGY_CREDIT_OVERFLOW_CLOSE_MS;
  gate.markWalled(id, until, input.nowMs, 'gemini');
  gate.markWalled(id, until, input.nowMs, 'claude-gpt');
  return true;
}

/**
 * Round 2: the pool row an explicit swap / SessionRefresh home names — by account id
 * when one was passed, else by the home (a row's slot folder or work home both map to
 * the same work home). Null when no Antigravity row matches: such a home is never
 * launched (there is nothing to gate, reserve or charge it against).
 */
export function agySwapTargetRow(
  accounts: readonly SubscriptionAccount[],
  target: { configHome: string; accountId?: string },
): SubscriptionAccount | null {
  const rows = accounts.filter((a) => a.framework === AGY_POOL_FRAMEWORK);
  if (target.accountId) return rows.find((a) => a.id === target.accountId) ?? null;
  const want = agyHomeForPurpose(target.configHome, 'work');
  return rows.find((a) => typeof a.configHome === 'string' && a.configHome.length > 0
    && (a.configHome === target.configHome || agyHomeForPurpose(a.configHome, 'work') === want)) ?? null;
}

/** Round 2: an explicit swap target that names no Antigravity pool row. */
export const AGY_SWAP_TARGET_NOT_IN_POOL = 'antigravity-cli:swap-target-not-in-pool';

/**
 * Round 2: the account-swap pre-filter (QuotaAwareScheduler.onQuotaPressure). A dry-run
 * peek — the spawn gates (home, login, closure, credit floor, version) and the quota
 * gate — with nothing reserved and nothing settled. It uses the most lenient lane
 * (an owner conversation's 'session'), so it skips only accounts no lane could use
 * (never read, closed, walled, unusable); the respawn itself re-plans with its own lane
 * and reserves (SessionManager → the planner's swapTarget).
 */
export function agySwapTargetAdmitted(account: SubscriptionAccount, nowMs: number, gate: AntigravityQuotaGate = antigravityQuotaGate()): boolean {
  if (account.framework !== AGY_POOL_FRAMEWORK || !isLocallyExecutable(account)) return false;
  try {
    const d = gate.peek(account, { lane: 'session', work: { kind: 'conversation', principal: 'owner', sessionConfirmedLive: true } }, nowMs, { dryRun: true, silent: true, untilWall: true });
    return d.admit === true;
  } catch {
    return false; // @silent-fallback-ok — an unanswerable admission check is a refusal
  }
}
