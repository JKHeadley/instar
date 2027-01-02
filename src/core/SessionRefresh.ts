/**
 * SessionRefresh — orchestrates an agent-initiated session respawn.
 *
 * When an agent installs a new MCP server or skill mid-session, Claude Code
 * only attaches the new tools at session start. The agent triggers this class
 * to kill its current tmux session and respawn it with `claude --resume <uuid>`,
 * which loads the freshly installed tools while preserving full conversation
 * state.
 *
 * The respawn lifecycle is owned end-to-end here:
 *   detect    — sanity-check session, topic binding, resume UUID exist
 *   attempt   — apply rate guard, persist resume UUID, kill tmux, respawn
 *   verify    — new session is registered for the topic
 *   finalize  — return structured result
 *
 * Rate guard is a structural rate-counter (allowed-detector category per
 * docs/signal-vs-authority.md "safety guards on irreversible actions"
 * carve-out) — prevents infinite-respawn loops. Not a judgment call.
 *
 * Scope: Telegram-bound AND Slack-bound sessions (TOPIC-PROFILE-SPEC §10.5 —
 * Slack parity is an explicit prerequisite, not a v2 follow-up). Binding
 * resolution checks Telegram first (in-memory map, then a fresh disk read of
 * the persisted topic-session registry — so a binding registered after this
 * process loaded the registry, e.g. on a --no-telegram server, is still
 * recoverable), then the Slack channel/thread registry via the optional
 * `slack` dep. Slack respawns go through the optional `slackRespawner`
 * callback; when a session is Slack-bound but no slackRespawner is wired the
 * refusal is the structured `slack_respawner_unwired` (so callers can degrade
 * to CONTINUATION-on-next-message, disclosed honestly, per §10.5). Genuinely
 * unbound sessions (iMessage, headless) return
 * { ok: false, code: 'not_telegram_bound' } (code kept for back-compat).
 */

import { isCloudflareEdgeFailure } from '../server/poolPeerFetch.js';
import { gotNoReply } from './MeshRpcClient.js';
import type { CodexResumeMap } from './CodexResumeMap.js';
import { placeCodexMove, settleCodexMove } from './codexResumeRollout.js';
import fs from 'node:fs';
import { BRING_BACK_EPOCH_MARGIN } from './appConversationPool.js';
import { waitingRestartKey } from './WriteDomainRegistry.js';
import type { SessionOwnershipRegistry, CasResult } from './SessionOwnershipRegistry.js';
import { placeResumeTranscript, type PlacementOutcome } from './claudeResumeTranscript.js';
import { copyFileCloningLarge } from './cloneLargeFile.js';
import path from 'node:path';
import os from 'node:os';
import { ensureBypassPromptSkipped, ensureInteractiveReady } from './ensureInteractiveReady.js';
import {
  slackConversationKey,
  slackRoutingKeySyntheticId,
  type SlackRefreshBinding,
  type SlackRespawner,
} from './slackRefreshBinding.js';
import type { SessionManager } from './SessionManager.js';
import type { StateManager } from './StateManager.js';
import type { Session } from './types.js';
import type { TelegramAdapter } from '../messaging/TelegramAdapter.js';
import type { TopicResumeMap } from './TopicResumeMap.js';
import { CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK } from './frameworkFacts.js';
import { typedRecently } from './tmuxLiteralSend.js';
import {
  buildMitigationPayload,
  type MitigationInbound,
  type SubagentSnapshot,
  type SwapWorkGateCallerClass,
  type WorkProbeResult,
} from './SwapWorkGate.js';

/**
 * Account-swap conversation continuity. Claude stores conversation transcripts
 * PER CONFIG HOME (`<CLAUDE_CONFIG_DIR>/projects/<projectDir>/<uuid>.jsonl`), so a
 * quota swap that changes CLAUDE_CONFIG_DIR and then runs `claude --resume <uuid>`
 * finds "No conversation found" — the transcript is still in the OLD account's
 * config home. (The resume UUID is account-agnostic, but the transcript STORAGE
 * is config-home-local — the gap a mocked refresh test can't see.) Before the
 * respawn, copy the transcript into the target config home so --resume succeeds.
 *
 * Self-contained: finds the transcript by uuid across the user's `~/.claude*`
 * config homes (default + enrollment-wizard slots) and copies it, preserving the
 * `projects/<projectDir>/` relative path. Idempotent (no-op if already present),
 * best-effort (never throws). Returns true if the transcript is in the target
 * afterward.
 */
function transcriptRelPath(projectsDir: string, uuid: string): string | null {
  try {
    for (const proj of fs.readdirSync(projectsDir)) {
      const f = path.join(projectsDir, proj, `${uuid}.jsonl`);
      if (fs.existsSync(f)) return path.join(proj, `${uuid}.jsonl`);
    }
  } catch { /* @silent-fallback-ok: missing/unreadable projects dir */ }
  return null;
}

/** The conversation can be opened under the target login. */
function isPlaced(outcome: PlacementOutcome): boolean {
  return outcome === 'present' || outcome === 'copied' || outcome === 'replaced' || outcome === 'forked';
}

/** @deprecated Use `placeResumeTranscript` (claudeResumeTranscript.ts), which picks the freshest copy and never overwrites a diverged one. Kept for existing callers and tests. */
export function ensureResumeTranscriptInConfigHome(uuid: string, targetConfigHome: string): boolean {
  try {
    const home = process.env.HOME || '';
    const target = targetConfigHome.startsWith('~')
      ? path.join(home, targetConfigHome.slice(1))
      : targetConfigHome;
    const targetProjects = path.join(target, 'projects');
    if (transcriptRelPath(targetProjects, uuid)) return true; // already there → no-op
    let homes: string[] = [];
    try {
      homes = fs.readdirSync(home)
        .filter((n) => n === '.claude' || n.startsWith('.claude-'))
        .map((n) => path.join(home, n));
    } catch { /* @silent-fallback-ok: HOME unreadable */ }
    for (const ch of homes) {
      if (path.resolve(ch) === path.resolve(target)) continue;
      const rel = transcriptRelPath(path.join(ch, 'projects'), uuid);
      if (rel) {
        const dst = path.join(targetProjects, rel);
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        copyFileCloningLarge(path.join(ch, 'projects', rel), dst);
        fs.utimesSync(dst, new Date(), new Date()); // a clone keeps the time of its source
        return true;
      }
    }
    return false;
  } catch {
    // @silent-fallback-ok: continuity-copy is best-effort; a failure means the
    // swap may start fresh (logged by the caller), not crash the refresh.
    return false;
  }
}

type Restart = Pick<RefreshOptions, 'sessionName' | 'followUpPrompt' | 'reason' | 'fresh'>;
type PeerRestart = Extract<import('./MeshRpc.js').MeshCommand, { type: 'refresh-live-topic' }>;
export interface RestartOwnership {
  registry: SessionOwnershipRegistry;
  shared: boolean;
  emit(key: string, result: CasResult, reason: 'failover' | 'reconcile', previous?: string): void;
}

type PendingRestart = {
  request: Restart;
  since: number;
  origin?: { chat: number; message: number };
  missing: string[];
  observedOwner?: string;
};

export interface SessionRefreshDeps {
  /** Read placement for Telegram restarts and running ownership checks. */
  deadTopicPlacement?: {
    self(): string | null;
    activeOwner(key: string): string | null;
    hardPin(key: string): string | null;
    /** True while a takeover has suspended the pin; such a pin decides nothing until its machine returns. */
    pinSuspended?(key: string): boolean;
    displayName(id: string): string;
    peers?(): string[];
    send?(id: string, command: PeerRestart | { type: 'session-status'; restartTopic: number }, timeout: number):
      Promise<{ ok: boolean; result?: unknown; reason?: string; status?: number; kind?: string }>;
    ownership?(): RestartOwnership | undefined;
    isStandingDown?(topic: number, name: string): boolean;
    stopped?(topic: number, since: number, direct: boolean): boolean;
    profileAt?(topic: number): string | undefined;
    modelChoice?(topic: number): string | undefined;
    pullProfile?(topic: number, sender: string): Promise<void>;
  };
  sessionManager: SessionManager;
  state: StateManager;
  telegram: TelegramAdapter | null;
  topicResumeMap: TopicResumeMap | null;
  codexResumeMap?: CodexResumeMap;
  canResumeCodex?: (topicId: number) => boolean;
  /**
   * Respawn callback. Wired by server bootstrap to call
   * respawnSessionForTopic with the right closure (sessionManager,
   * telegram, topicMemory, etc). Kept as a callback to keep this class
   * decoupled from the server-internal respawn helper.
   *
   * IMPORTANT: respawnSessionForTopic does NOT kill the old tmux session
   * — it only spawns a new one and re-registers the topic mapping.
   * SessionRefresh.refreshSession is responsible for killing the old
   * session via sessionManager.killSession BEFORE calling the respawner,
   * which also triggers the beforeSessionKill listener that persists
   * the resume UUID.
   *
   * Resolves to the new tmux session name on success.
   */
  respawner: (
    sessionName: string,
    topicId: number,
    followUpPrompt: string | undefined,
    /** P1.3 account swap (optional, additive): launch the respawn under this
     *  account's config home + record the account id. Omitted = unchanged. */
    accountSwap?: { configHome?: string; accountId?: string },
  ) => Promise<string>;
  /**
   * Slack binding resolution (§10.5, optional + additive). SlackAdapter
   * satisfies this structurally; null/omitted = Telegram-only behavior,
   * byte-for-byte as before. Consulted only after BOTH Telegram lookups miss
   * (Telegram-bound resolution takes precedence, matching today's order).
   */
  slack?: SlackRefreshBinding | null;
  /**
   * Slack respawner callback (§10.5, optional + additive). Wired by server
   * bootstrap to mirror the Slack message-handler spawn path (resume read +
   * spawnInteractiveSession + registerChannelSession) — see SlackRespawner
   * docs. Same kill contract as `respawner`: SessionRefresh kills first.
   */
  slackRespawner?: SlackRespawner | null;
  /**
   * Respawner for a session bound to NO conversation (optional + additive).
   * Used only for an account move (`configHome` set, not `fresh`). Wired by
   * server bootstrap to start the session again under its recorded name,
   * working directory, model and memory place, resuming `resumeSessionId`
   * under the target login. Same kill contract as `respawner`: SessionRefresh
   * kills first. It sends nothing to any conversation: there is none.
   * Null/omitted = unbound sessions are refused, as before.
   */
  unboundRespawner?: ((
    prior: Session,
    resumeSessionId: string,
    followUpPrompt: string | undefined,
    accountSwap: { configHome?: string; accountId?: string },
  ) => Promise<string>) | null;
  /** Rate-guard config. Defaults: 5 refreshes per 10-minute rolling window. */
  rateLimit?: { maxPerWindow: number; windowMs: number };
  /**
   * swap-continuity-antithrash §4.2 — the in-flight work gate, bound at THIS
   * primitive (the one funnel every session-killing account/model/refresh
   * mutation flows through). Constructor-injected on purpose: §7.1 marks
   * `swapContinuity.enabled` restart-required; the numeric knobs + dryRun are
   * read live via `getKnobs`. Absent/null ⇒ byte-for-byte today's behavior.
   */
  workGateCtx?: SwapContinuityGateContext | null;
  /** Injectable clock for tests. Defaults to Date.now. */
  clock?: () => number;
}

/** The work-gate context SessionRefresh consumes (§4.2/§4.3/§4.5). */
export interface SwapContinuityGateContext {
  /** SwapWorkGate.probe — the stateless busy predicate. */
  probe: (tmuxSession: string) => Promise<WorkProbeResult>;
  /** Live knobs (dryRun + grace bounds read per evaluation, §7.1). */
  getKnobs: () => { enabled: boolean; dryRun: boolean; reactiveGraceMs: number; recheckMs: number };
  /** Swap-ledger hooks (optional — present when the anti-thrash engine is wired). */
  recordProceeded?: (args: {
    session: string;
    kind: 'reactive' | 'interactive';
    callerClass: string;
    nowMs: number;
    from: string;
    to?: string;
    reason: 'busy-turn' | 'busy-subagents' | 'busy-indeterminate';
    inFlight: { turn: boolean; subagents: number };
    subagentLeg: 'ok' | 'absent' | 'indeterminate';
    killedSubagents?: number;
    killedSubagentList?: Array<{ agentType: string; ageMinutes: number; transcriptPath?: string }>;
    inbound: 'reinjected' | 'none' | 'unknown';
    force?: boolean;
  }) => void;
  recordInteractiveRefusal?: (args: {
    session: string;
    nowMs: number;
    inFlight: { turn: boolean; subagents: number };
    subagentLeg: 'ok' | 'absent' | 'indeterminate';
  }) => void;
  /** §4.3(2) — the last unanswered inbound for a topic (Q4: in-memory map in
   *  v1; 'unknown' = map unavailable / post-restart). */
  resolveUnansweredInbound?: (topicId: number) => MitigationInbound | 'none' | 'unknown';
  /** Injectable sleep for tests (grace-loop pacing). */
  wait?: (ms: number) => Promise<void>;
}

export type RefreshResult =
  | {
      ok: true;
      newSessionName: string;
      restartedOn?: string;
      /** §4.3 — this refresh proceeded OVER busy work with the mitigation
       *  payload attached (reactive-after-grace or force). Lets the swap
       *  orchestration avoid double-recording (the proceeded row is written). */
      proceededOverBusy?: boolean;
      /** For Claude, placement in the actual login. For Codex, a matching
       *  thread reported by the new session. Absent means unverified. */
      conversationCarried?: boolean;
      /** Telegram topic id, or (Slack) the stable NEGATIVE synthetic id —
       *  same hash the rest of the system uses to bridge Slack channels into
       *  numeric topic space. Kept required for back-compat consumers. */
      topicId: number;
      /** §10.5 platform tag. Absent = Telegram (pre-Slack result shape is
       *  preserved byte-for-byte for existing consumers/tests). */
      platform?: 'slack';
      /** §10.5 conversation key (`slack:<channel>[:<thread>]`). Slack only. */
      conversationKey?: string;
      /** The session serves no conversation (an unbound account move).
       *  `topicId` is then 0, which is no topic. */
      unbound?: true;
    }
  | {
      ok: false;
      code: RefreshFailureCode;
      message: string;
      /** §4.5 session-busy refusal payload (counts and ages only — no titles,
       *  no transcript paths, no message content on the wire). */
      turnInFlight?: boolean;
      subagents?: Array<{ agentType: string; ageMinutes: number }>;
      /** 'absent' = no readable claudeSessionId (R5-M1) — `subagents` is then
       *  OMITTED: unreadable is never rendered as an empty list. */
      subagentLeg?: 'absent' | 'indeterminate';
    };

export type RefreshFailureCode =
  | 'topic_elsewhere'
  | 'restart_waiting'
  | 'restart_unconfirmed'
  | 'rate_limited'
  | 'session_not_found'
  | 'not_telegram_bound'
  | 'no_telegram_adapter'
  | 'slack_respawner_unwired'
  | 'refresh_in_progress'
  // swap-continuity-antithrash §4.5 — one spelling everywhere: the wire code
  // and the ledger reason are BOTH the hyphenated `session-busy`.
  | 'session-busy'
  | 'refresh_intent_changed'
  // An optional account move whose conversation cannot be opened under the target
  // login is refused before anything is stopped.
  | 'conversation-not-carried'
  // swap-verify-resume: a live session took over the name or conversation
  // before a restore; it was left alone and nothing was restarted.
  | 'superseded';

export interface RefreshOptions {
  /** Internal consistency veto only; never accepted from request JSON and never skips work/rate gates. */
  beforeKill?: () => boolean;
  sessionName: string;
  followUpPrompt?: string;
  reason?: string;
  /**
   * Fresh respawn: do NOT `--resume` the old session. After the kill (which
   * fires beforeSessionKill → TopicResumeMap saves the Claude UUID), clear that
   * resume entry so the respawner spawns a brand-new session with no
   * conversation carried over. Used by ContextWedgeSentinel: the old
   * transcript's latest assistant turn is corrupted (thinking-block 400), so
   * resuming it would immediately re-wedge. Default false (continuity-preserving
   * resume, the original self-refresh behavior).
   */
  fresh?: boolean;
  /**
   * Subscription & Auth Standard P1.3 (quota-aware account swap): when set, the
   * respawned session is launched/resumed under THIS account's config home
   * (CLAUDE_CONFIG_DIR) instead of the parent's, and `accountId` is recorded on
   * the new session record. Both optional + additive — when unset, refresh
   * behaviour is byte-for-byte unchanged (the resume UUID is account-agnostic,
   * so conversation continuity is preserved across the swap). Only meaningful
   * for claude-code sessions.
   */
  configHome?: string;
  accountId?: string;
  /**
   * swap-continuity-antithrash §4.2 — the work-gate caller class. Set ONLY by
   * server-internal call sites (invariant I11 — no route ever populates it
   * from request input; a wire-derived 'recovery' would be a gate bypass by
   * construction). Absent/unlisted callers default to 'interactive-refresh'
   * (the safest class: nothing is killed, the caller is told why).
   */
  callerClass?: SwapWorkGateCallerClass;
  /**
   * §4.5 — interactive override of the work gate ONLY (never the rate guard).
   * Bearer-level authority, recorded as such in the ledger. A `force` over
   * busy work proceeds WITH the §4.3 mitigation payload attached.
   */
  force?: boolean;
}

/** Told to a session moved while its own background Bash tasks or monitors
 *  ran at an idle prompt: the move ended them, and nothing else says so. */
export const OWN_BACKGROUND_ENDED_NOTE =
  'This session was moved to another account. Background Bash tasks and monitors it had running were ended by the move: re-arm your monitors and re-run any background command you were waiting on.';

const DEFAULT_MAX_PER_WINDOW = 5;
const DEFAULT_WINDOW_MS = 10 * 60 * 1000;

export class SessionRefresh {
  private readonly deps: SessionRefreshDeps;
  private readonly maxPerWindow: number;
  private readonly windowMs: number;
  private readonly clock: () => number;
  private readonly recentRefreshes: Map<string, number[]> = new Map();
  /** In-flight refresh guard — prevents the race where a second call
   *  fires before the first's kill+spawn completes, which would spawn
   *  two parallel sessions for the same topic. */
  private readonly inFlight: Set<string> = new Set();
  /** swap-verify-resume: the conversation id each account move resumed, keyed by
   *  the new tmux name, so a restore after a failed resume can resume the same
   *  conversation even when the failed session's record is already closed. */
  private readonly movedConversation: Map<string, { conversationId: string; recordId?: string }> = new Map();

  constructor(deps: SessionRefreshDeps) {
    this.deps = deps;
    this.maxPerWindow = deps.rateLimit?.maxPerWindow ?? DEFAULT_MAX_PER_WINDOW;
    this.windowMs = deps.rateLimit?.windowMs ?? DEFAULT_WINDOW_MS;
    this.clock = deps.clock ?? Date.now;
  }

  /** Non-mutating admission signal for proactive controllers. The refresh
   *  operation repeats this lookup authoritatively before any kill. */
  canRefreshSession(sessionName: string): boolean {
    let topicId: number | null = null;
    if (this.deps.telegram) {
      topicId = this.deps.telegram.getTopicForSession(sessionName);
      if (topicId === null) {
        topicId = this.deps.telegram.resolveTopicForSessionFromDisk?.(sessionName) ?? null;
      }
    }
    if (topicId !== null) return true;
    if (!this.deps.slack || !this.deps.slackRespawner) return false;
    const routingKey = this.deps.slack.getChannelForSession(sessionName)
      ?? this.deps.slack.resolveChannelForSessionFromDisk?.(sessionName)
      ?? null;
    return routingKey !== null;
  }

  /**
   * EVO-025: the synchronous refusals a caller can be told about BEFORE any
   * acknowledgement — binding, session existence, in-flight, and the rate
   * guard (read-only: nothing is recorded against the budget). The route
   * answers these with a 409 instead of a 202 that is later refused only in
   * the server log. refreshSession() re-runs every check authoritatively, so
   * this is an early answer, never a substitute. The work gate is excluded —
   * it has its own precheck (precheckInteractiveBusy).
   */
  precheckRefusal(sessionName: string): Extract<RefreshResult, { ok: false }> | null {
    const target = this.resolveTarget(sessionName);
    if (!target.ok) return target.refusal;
    if (this.inFlight.has(sessionName)) {
      return {
        ok: false,
        code: 'refresh_in_progress',
        message: `A refresh is already in progress for "${sessionName}".`,
      };
    }
    if (!this.checkRateLimit(sessionName)) {
      return {
        ok: false,
        code: 'rate_limited',
        message: `Refresh rate limit exceeded (${this.maxPerWindow} per ${Math.round(this.windowMs / 60000)} minutes) for session "${sessionName}".`,
      };
    }
    return null;
  }

  /**
   * A Telegram-bound session whose process is GONE (reaped, crashed) while the
   * topic still maps to it. `refreshSession` refuses it (`session_not_found`:
   * there is nothing to kill), and inbound-only revival needs a user message —
   * so a coordinator topic that gets few user messages stayed dead (2026-10-14,
   * the 2.0 desk). Eligible only when ALL hold: the name resolves to a topic,
   * the topic is not mapped to some OTHER session (never a duplicate beside a
   * newer session), no running state record carries the name, and tmux has no
   * live session by that name. Returns the topic id, or null.
   */
  deadBoundTopic(sessionName: string): number | null {
    const tg = this.deps.telegram;
    if (!tg) return null;
    let topicId = tg.getTopicForSession(sessionName);
    if (topicId === null) topicId = tg.resolveTopicForSessionFromDisk?.(sessionName) ?? null;
    if (topicId === null) return null;
    // A topic now mapped to a DIFFERENT session is never revived under the old
    // name (that would create a duplicate). An unmapped topic (in-memory miss on a
    // --no-telegram server) is fine: the disk binding named this session.
    const current = tg.getSessionForTopic(topicId);
    if (current && current !== sessionName) return null;
    const running = this.deps.state.listSessions({ status: 'running' })
      .some(s => s.tmuxSession === sessionName);
    if (running) return null;
    if (this.deps.sessionManager.isSessionAlive(sessionName)) return null;
    return topicId;
  }

  private unconfirmed(message: string): RefreshResult {
    return { ok: false, code: 'restart_unconfirmed', message };
  }

  /** The status answer names a particular running state record, never a reusable terminal name. */
  restartStatus(topic: number, checkingKill = false, requireUnique = false) {
    const tg = this.deps.telegram;
    if (!tg || !Number.isSafeInteger(topic)) return undefined;
    const name = tg.restartBinding(topic);
    const running = this.deps.state.listSessions({ status: 'running' });
    if (running.some(s => s.telegramTopicId === topic && s.tmuxSession !== name)) return undefined;
    if (!name) return { topic, recordId: null };
    if (requireUnique && running.filter(s => s.tmuxSession === name
        || tg.getTopicForSession(s.tmuxSession) === topic).length !== 1) return undefined;
    if (!checkingKill && this.inFlight.has(name)) return undefined;
    const record = running.find(s => s.tmuxSession === name);
    if (!this.deps.sessionManager.isSessionAlive(name)) return record ? undefined : { topic, recordId: null };
    if (!record || (record.telegramTopicId != null && record.telegramTopicId !== topic)
        || (tg.getTopicForSession(name) ?? tg.resolveTopicForSessionFromDisk(name)) !== topic) return undefined;
    return { topic, recordId: record.id, name };
  }

  async restartObserved(cmd: PeerRestart, sender: string): Promise<RefreshResult> {
    const { topicId, recordId, profileAt, reason, followUpPrompt, fresh } = cmd;
    const p = this.deps.deadTopicPlacement;
    const since = this.clock();
    if (!Number.isSafeInteger(topicId) || typeof recordId !== 'string' || !recordId
        || (fresh !== undefined && typeof fresh !== 'boolean')
        || (reason !== undefined && (typeof reason !== 'string' || reason.length > 1000))
        || (followUpPrompt !== undefined && (typeof followUpPrompt !== 'string' || followUpPrompt.length > 500_000))
        || (profileAt !== undefined && (typeof profileAt !== 'string' || !Number.isFinite(Date.parse(profileAt))))) {
      return this.unconfirmed('Invalid restart request.');
    }
    const observed = this.restartStatus(topicId);
    const allowed = () => !p?.stopped?.(topicId, since, false) && !this.deadTopicRefusal(topicId);
    const valid = () => allowed() && this.restartStatus(topicId, true)?.recordId === recordId;
    if (!observed?.name || observed.recordId !== recordId || !allowed()) return this.unconfirmed('The conversation changed before the restart.');
    const ready = () => {
      if (!profileAt) return true;
      const current = p?.profileAt?.(topicId);
      return !!current && (current > profileAt || (current === profileAt && cmd.modelChoice === p?.modelChoice?.(topicId)));
    };
    if (!ready()) {
      await p?.pullProfile?.(topicId, sender);
      if (!ready()) return this.unconfirmed('The new conversation settings have not arrived yet.');
      if (!valid()) return this.unconfirmed('The conversation changed while its settings were arriving.');
    }
    return this.refreshSession({ sessionName: observed.name, fresh, reason, followUpPrompt, beforeKill: () => valid() && ready() });
  }

  private readonly waiting = new Map<number, PendingRestart>();
  private waitingKey?: string;

  // Mesh identity is wired after SessionRefresh. Read once when it becomes available.
  private restoreWaiting(): void {
    const self = this.deps.deadTopicPlacement?.self();
    if (!self || this.waitingKey) return;
    const key = waitingRestartKey(self);
    const saved = this.deps.state.get?.<[number, PendingRestart][]>(key);
    for (const [topic, entry] of saved ?? []) {
      if (entry.origin) this.waiting.set(topic, entry);
    }
    this.waitingKey = key;
  }

  private remember(topic: number, entry?: PendingRestart): void {
    if (entry?.origin || this.waiting.get(topic)?.origin) {
      if (!this.waitingKey) throw new Error('Cannot save a restart before machine identity is ready.');
      const saved = [...this.waiting].filter(([id, p]) => id !== topic && p.origin);
      if (entry?.origin) saved.push([topic, entry]);
      this.deps.state.set(this.waitingKey, saved);
    }
    if (entry) this.waiting.set(topic, entry);
    else this.waiting.delete(topic);
  }

  private programReason(missing: string[]): string {
    const name = this.deps.deadTopicPlacement?.displayName(missing[0]!) || 'Another computer';
    return `${name} does not answer and may still be running this conversation. Pin it to this computer only if you know it is not running elsewhere.`;
  }

  private expired(topic: number, pending: PendingRestart): RefreshResult | null {
    if (pending.origin || this.clock() - pending.since < 15 * 60_000) return null;
    this.remember(topic);
    const reason = this.programReason(pending.missing);
    console.warn('[SessionRefresh] restart expired', topic, reason);
    return this.unconfirmed(reason);
  }

  private claimRestart(topic: number): boolean {
    const placement = this.deps.deadTopicPlacement!;
    const machineId = placement.self();
    const ownership = placement.ownership?.();
    if (!ownership || !machineId) return false;
    const { registry, emit } = ownership;
    const sessionKey = String(topic);
    const record = registry.read(sessionKey);
    const previous = record?.ownerMachineId;
    const ctx = { sessionKey, sender: machineId, nonce: `restart:${machineId}:${this.clock()}` };
    // An interrupted attempt can leave a placing record. Placing it again is refused, claiming it is not.
    if ((!record || record.status === 'released') && !registry.cas({ type: 'place', machineId }, ctx).ok) return false;
    const result = registry.cas({ type: 'force-claim', machineId, epochMargin: BRING_BACK_EPOCH_MARGIN },
      { ...ctx, nonce: ctx.nonce + ':claim' });
    if (!result.ok) return false;
    emit(sessionKey, result, 'failover', previous);
    return true;
  }

  private async restartAnswers(topic: number, peers: string[]) {
    const p = this.deps.deadTopicPlacement!;
    return Promise.all(peers.map(async id => {
      try {
        const reply = await p.send?.(id, { type: 'session-status', restartTopic: topic }, 3000);
        const plain = reply?.result as { machineId?: unknown; restartStatus?: { topic: number; recordId: unknown } } | null | undefined;
        const other = plain?.machineId !== undefined && plain.machineId !== id;
        const status = reply?.ok === true && !other ? plain?.restartStatus : undefined;
        if (status?.topic === topic && (status.recordId === null || (typeof status.recordId === 'string' && status.recordId))) {
          return { id, record: status.recordId };
        }
        // Only a computer that could not be asked, or whose older program ignores the question, is silent.
        // A refusal and an answer that decides nothing stay unclear.
        const silent = reply?.ok === true
          ? !!plain && plain.machineId === id && !('restartStatus' in plain)
          : !!reply && (reply.status === undefined ? reply.reason === 'no-url'
            : !reply.reason && isCloudflareEdgeFailure(reply.kind, reply.status));
        return { id, record: undefined, silent };
      } catch (err) { /* @silent-fallback-ok — no reply counts as missing below, never as absent. */
        return { id, record: undefined, silent: gotNoReply(err) };
      }
    }));
  }

  private async locate(topic: number, request: Restart, peers: string[], since: number, prior?: PendingRestart, takeover?: string): Promise<RefreshResult | null> {
    const p = this.deps.deadTopicPlacement!;
    const answers = await this.restartAnswers(topic, peers);
    if (prior) {
      const expired = this.expired(topic, prior);
      if (expired) return expired;
    }
    const origin = this.deps.telegram?.ownerRestartMessage?.(topic);
    if (this.deadBoundTopic(request.sessionName) !== topic || p.stopped?.(topic, since, !!(origin || prior?.origin))
        || (!takeover && p.peers?.().some(id => !peers.includes(id)))) {
      this.remember(topic);
      return this.unconfirmed('The conversation changed while I was checking where it runs.');
    }
    const owners = answers.filter(a => a.record);
    const owner = owners[0];
    if (takeover && (!owner || p.activeOwner(String(topic)) !== takeover)) {
      if (prior) this.remember(topic, { ...prior, missing: [takeover] });
      return null;
    }
    if (owners.length) this.remember(topic);
    if (owners.length > 1) return this.unconfirmed('More than one computer is running this conversation.');
    if (owner?.record) {
      let stillUnknown = false;
      const refusal = this.deadTopicRefusal(topic, () => { stillUnknown = true; });
      if (!takeover && (refusal || !stillUnknown)) return refusal ?? this.unconfirmed('Ownership changed during the restart.');
      const name = p.displayName(owner.id) || 'another computer';
      const { fresh, reason, followUpPrompt } = request;
      try {
        const reply = await p.send?.(owner.id, {
          type: 'refresh-live-topic', topicId: topic, recordId: owner.record, profileAt: p.profileAt?.(topic),
          modelChoice: p.modelChoice?.(topic),
          fresh, reason, followUpPrompt,
        }, 30_000);
        const result = reply?.ok ? reply.result as RefreshResult | undefined : undefined;
        if (result?.ok === true && result.topicId === topic && typeof result.newSessionName === 'string') {
          this.recordRefresh(request.sessionName);
          return { ok: true, topicId: topic, newSessionName: result.newSessionName, restartedOn: name };
        }
        if (result?.ok === false && typeof result.message === 'string') {
          return { ...result, message: `This conversation runs on ${name}. ${result.message}` };
        }
      } catch { /* @silent-fallback-ok — an uncertain write must never be repeated or fall back to a local start. */ }
      return this.unconfirmed(`This conversation runs on ${name}. I could not confirm its restart.`);
    }
    const missing = answers.filter(a => a.record === undefined).map(a => a.id);
    if (!missing.length) return null;
    if (origin && prior?.origin && prior.request.sessionName === request.sessionName
        && prior.origin.chat === origin.chat && origin.message > prior.origin.message
        && missing.every(id => prior.missing.includes(id))) return null;
    const newer = origin && (!prior?.origin || origin.chat !== prior.origin.chat || origin.message > prior.origin.message);
    const pending: PendingRestart = newer || !prior ? { since, missing, request, origin } : { ...prior, missing };
    if (!prior || newer || prior.missing.join() !== missing.join()) this.remember(topic, pending);
    if (!pending.origin) return { ok: false, code: 'restart_waiting',
      message: this.programReason(missing) + ' The restart expires after 15 minutes.' };
    const shared = p.ownership?.()?.shared;
    const retry = "I can't reach the other computer. If it's off, send /restart again and I'll start this chat here.";
    return { ok: false, code: 'restart_waiting', message: peers.length === 1 || !shared
      ? retry + (shared ? '' : " If the chat is still running there, you may get two answers until I can close one of them.")
      : "I can't reach the computer this chat may be running on. I'll restart it as soon as I know it isn't still running there." };
  }

  private readonly nextOwnerCheck = new Map<number, number>();

  /** A running session can outlive its release. Only the pool beat repairs it. */
  private async reconcileRunning(): Promise<void> {
    const { telegram, state, deadTopicPlacement: p } = this.deps;
    const machineId = p?.self();
    const ownership = p?.ownership?.();
    if (!telegram || !p?.peers || !p.isStandingDown || !machineId || !ownership?.shared || !p.peers().length) return;
    const { registry } = ownership;
    const now = this.clock();
    for (const [topic, until] of this.nextOwnerCheck) {
      if (until <= now) this.nextOwnerCheck.delete(topic);
    }

    for (const session of state.listSessions({ status: 'running' })) {
      const { tmuxSession: name, id } = session;
      const topic = session.telegramTopicId ?? telegram.getTopicForSession(name);
      if (topic == null || !Number.isSafeInteger(topic) || this.nextOwnerCheck.has(topic)) continue;
      const sessionKey = String(topic);
      const before = registry.read(sessionKey);
      // The landed nonce identifies our own unfinished place, even after server restart.
      const base = `running-owner:${machineId}:${sessionKey}:${id}`;
      // Released here last: a silent computer cannot block the return, an answer that it runs there still does.
      const ours = before?.ownerMachineId === machineId && (before.status === 'released' || before.nonce === base + ':ours');
      const nonce = ours ? base + ':ours' : base;
      const retry = before?.status === 'placing' && before.ownerMachineId === machineId && before.nonce === nonce;
      if (before && before.status !== 'released' && !retry) continue;

      const eligible = () => {
        const pin = p.hardPin(sessionKey);
        if ((pin && pin !== machineId) || p.isStandingDown?.(topic, name) !== false) return false;
        const live = this.restartStatus(topic, false, true);
        return live?.name === name && !!live.recordId && live.recordId === id;
      };
      try {
        if (!eligible()) continue;
        const peers = p.peers();
        if (!peers.length) return;
        this.nextOwnerCheck.set(topic, this.clock() + 5 * 60_000);
        const answers = await this.restartAnswers(topic, peers);
        if (answers.some(a => a.record !== null && !(ours && a.silent))) continue;
        const currentPeers = p.peers();
        const current = p.ownership?.();
        if (!current?.shared || current.registry !== registry || p.self() !== machineId
            || !currentPeers.length || currentPeers.some(id => !peers.includes(id)) || !eligible()) continue;
        const observed = registry.read(sessionKey);
        if (observed?.status !== before?.status || observed?.ownershipEpoch !== before?.ownershipEpoch
            || observed?.ownerMachineId !== before?.ownerMachineId || observed?.nonce !== before?.nonce) continue;

        const ctx = { sessionKey, sender: machineId, nonce };
        let expected = observed;
        if (!retry) {
          const placed = registry.cas({ type: 'place', machineId }, ctx);
          if (!placed.ok) continue;
          expected = placed.record;
        }
        const landed = registry.read(sessionKey);
        if (landed?.status !== 'placing' || landed.ownerMachineId !== machineId
            || landed.nonce !== nonce || landed.ownershipEpoch !== expected?.ownershipEpoch) continue;
        const result = registry.cas({ type: 'claim', machineId }, { ...ctx, nonce: nonce + ':claim' });
        if (result.ok) current.emit(sessionKey, result, 'reconcile', before?.ownerMachineId);
      } catch (err) {
        console.warn('[SessionRefresh] running ownership check failed', topic, err);
      }
    }
  }

  /** Re-enter the guards on takeover, peer return or the existing pool beat. */
  async resumeWaiting(event: { claimed: number } | { online: string } | { ownership: true }): Promise<void> {
    this.restoreWaiting();
    for (const [topic, pending] of [...this.waiting]) {
      const { sessionName } = pending.request;
      if (this.inFlight.has(sessionName) || this.waiting.get(topic) !== pending || this.expired(topic, pending)) continue;
      if ('claimed' in event && event.claimed !== topic) continue;
      if ('online' in event && !pending.missing.includes(event.online)) continue;
      const placement = this.deps.deadTopicPlacement;
      if (this.deadBoundTopic(sessionName) !== topic || placement?.stopped?.(topic, pending.since, !!pending.origin)) {
        this.remember(topic);
        continue;
      }
      const owner = placement?.activeOwner(String(topic));
      if ('ownership' in event && !pending.origin && (!owner || pending.observedOwner === owner)) continue;
      if (owner && placement && owner !== placement.self()) {
        // The lease holder may be a different computer. Only a live record there can be restarted.
        this.inFlight.add(sessionName);
        try {
          if (!this.checkRateLimit(sessionName)) continue;
          pending.observedOwner = owner;
          const result = await this.locate(topic, pending.request, [owner], pending.since, pending, owner);
          if (result && !result.ok) console.warn('[SessionRefresh] remote takeover restart refused', topic, result.code);
        } finally {
          this.inFlight.delete(sessionName);
        }
        continue;
      }
      const result = await this.respawnDeadBound(pending.request);
      if (!result.ok && result.code !== 'restart_waiting') {
        this.remember(topic);
        console.warn('[SessionRefresh] pending restart refused', topic, result.code);
      }
    }
    if ('ownership' in event) await this.reconcileRunning();
  }

  /** A typed restart of a missing process uses the same guarded path as the HTTP route, only on paired machines. */
  async restartCommand(sessionName: string, topicId: number): Promise<RefreshResult> {
    const request = { sessionName, reason: 'telegram-/restart' };
    const result = await this.refreshSession(request);
    if (!result.ok && result.code === 'session_not_found' && this.deps.deadTopicPlacement?.peers?.().length
        && this.deadBoundTopic(sessionName) === topicId) return this.respawnDeadBound(request);
    return result;
  }

  private deadTopicRefusal(topicId: number, unknown?: () => void): Extract<RefreshResult, { ok: false }> | null {
    const placement = this.deps.deadTopicPlacement;
    if (!placement) return null;
    const self = placement.self();
    if (!self) {
      unknown?.();
      return null;
    }
    const key = String(topicId);
    let pinnedHere = false;
    // An unavailable reader is no evidence either way. The other can still be conclusive.
    for (const source of ['activeOwner', 'hardPin'] as const) {
      let target: string | null;
      try {
        target = placement[source](key);
        if (source === 'hardPin' && target && placement.pinSuspended?.(key)) continue;
      } catch {
        // @silent-fallback-ok — unreadable placement alone never prevents a revival.
        continue;
      }
      if (source === 'activeOwner' && target === self) return null;
      if (target === self) pinnedHere = true;
      if (!target || target === self) continue;
      let name = 'another machine';
      try {
        name = placement.displayName(target) || name;
      } catch { /* @silent-fallback-ok — a missing nickname does not change the assignment. */ }
      const assignment = source === 'activeOwner' ? 'belongs to' : 'is pinned to';
      return { ok: false, code: 'topic_elsewhere', message: `This conversation ${assignment} ${name}. It was not restarted here. Restart it there, or move the conversation here first.` };
    }
    if (!pinnedHere) unknown?.();
    return null;
  }

  /**
   * Respawn a dead-but-still-mapped topic session (see `deadBoundTopic`) through
   * the same respawner a refresh uses — `claude --resume` from the topic's saved
   * UUID, topic binding re-registered. No kill (nothing is running) and no work
   * gate (no live work to protect); the in-flight guard and the rate guard
   * apply exactly as for a refresh. The restorer can also call
   * `POST /sessions/refresh` with an old local mapping.
   */
  async respawnDeadBound(opts: Pick<RefreshOptions, 'sessionName' | 'followUpPrompt' | 'reason' | 'fresh'>): Promise<RefreshResult> {
    const { sessionName, followUpPrompt, reason, fresh } = opts;
    const topicId = this.deadBoundTopic(sessionName);
    if (topicId === null) {
      return { ok: false, code: 'session_not_found', message: `No running or dead-but-mapped topic session found for tmux name "${sessionName}".${this.displayNameHint(sessionName)}` };
    }
    let unknown = false;
    const refusal = this.deadTopicRefusal(topicId, () => { unknown = true; });
    if (refusal) return refusal;
    if (this.inFlight.has(sessionName)) {
      return { ok: false, code: 'refresh_in_progress', message: `A refresh is already in progress for "${sessionName}".` };
    }
    if (!this.checkRateLimit(sessionName)) {
      this.logRateLimit(sessionName, reason);
      return {
        ok: false,
        code: 'rate_limited',
        message: `Refresh rate limit exceeded (${this.maxPerWindow} per ${Math.round(this.windowMs / 60000)} minutes) for session "${sessionName}".`,
      };
    }
    this.inFlight.add(sessionName);
    try {
      const p = this.deps.deadTopicPlacement;
      if (p?.peers) this.restoreWaiting();
      let prior = this.waiting.get(topicId);
      const origin = this.deps.telegram?.ownerRestartMessage?.(topicId);
      if (prior && p?.stopped?.(topicId, prior.since, !!prior.origin)) {
        this.remember(topicId);
        if (!origin) return this.unconfirmed('This conversation was stopped.');
        prior = undefined;
      }
      if (prior && !prior.origin) {
        const expired = this.expired(topicId, prior);
        if (expired && !origin) return expired;
        if (origin && !expired) this.remember(topicId);
        if (expired || origin) prior = undefined;
      }
      // A caller cannot borrow the owner's saved stop override or replace the queued prompt.
      if (prior?.origin && !origin && prior.request !== opts) {
        return { ok: false, code: 'restart_waiting', message: 'An owner restart is already waiting.' };
      }
      if (prior && prior.request.sessionName !== sessionName) {
        this.remember(topicId);
        return this.unconfirmed('The conversation has changed since the last restart request.');
      }
      const peers = unknown ? p?.peers?.() ?? [] : [];
      if (prior || peers.length) {
        const since = prior?.since ?? origin?.receivedAt ?? this.clock();
        if (p?.stopped?.(topicId, since, !!(origin || prior?.origin))) {
          this.remember(topicId);
          return this.unconfirmed('This conversation was stopped.');
        }
        if (unknown && prior && !peers.length) return this.unconfirmed('I could not check the other computers.');
        if (peers.length) {
          const result = await this.locate(topicId, opts, peers, since, prior);
          if (result) return result;
        }
      }
      // Re-check at the last moment: an inbound message may have respawned the
      // session since the eligibility check, and the respawner force-kills any
      // tmux session by that name before spawning — never kill a fresh one.
      if (this.deadBoundTopic(sessionName) !== topicId) {
        return { ok: false, code: 'session_not_found', message: `Session "${sessionName}" came back up (or its topic was remapped) before the respawn; nothing to do.` };
      }
      let stillUnknown = false;
      const latest = this.deadTopicRefusal(topicId, () => { stillUnknown = true; });
      if (latest) return latest;
      if (prior) this.remember(topicId);
      if (peers.length && (!stillUnknown || !this.claimRestart(topicId))) {
        return this.unconfirmed('Restart not confirmed. The conversation could not be claimed here.');
      }
      this.recordRefresh(sessionName);
      if (fresh) {
        this.deps.topicResumeMap?.remove(topicId);
        if (this.deps.codexResumeMap?.getEntry(topicId)?.move) this.deps.codexResumeMap.remove(topicId);
        console.log(`[SessionRefresh] fresh respawn of dead session — cleared resume UUID for topic ${topicId} (sessionName=${sessionName})`);
      }
      const newSessionName = await this.deps.respawner(sessionName, topicId, followUpPrompt);
      console.log(`[SessionRefresh] Respawned dead topic session "${sessionName}" → "${newSessionName}" (topic ${topicId})${reason ? ` reason="${reason}"` : ''}`);
      return { ok: true, newSessionName, topicId };
    } finally {
      this.inFlight.delete(sessionName);
    }
  }

  /**
   * EVO-025: when a caller passed a session's display name (e.g. "Jev")
   * rather than its tmux name ("echo-jev"), name the tmux name in the
   * refusal. Deliberately a hint, not a silent remap: display names are not
   * unique, and restarting the wrong session is worse than a clear refusal.
   */
  private displayNameHint(sessionName: string): string {
    // One verdict per tmux name: a name with ANY non-terminal record is live;
    // a name whose records are all terminal is named only when the topic still
    // maps to it, so the hinted name actually works (the dead-bound respawn
    // path). A dead name whose topic moved on is left out — hinting it would
    // just trade one refusal for a session_not_found.
    //
    // The terminal arm is the 2026-10-22 Mama PC lesson: a dead topic session
    // refreshed by its display name came back `not_telegram_bound` with no
    // hint (only running sessions were matched), and the "checked in-memory +
    // disk registry" wording was read as a LOST BINDING. The binding was fine;
    // the name was wrong.
    const liveByTmux = new Map<string, boolean>();
    for (const s of this.deps.state.listSessions()) {
      if (s.name !== sessionName || !s.tmuxSession || s.tmuxSession === sessionName) continue;
      const terminal = s.status === 'completed' || s.status === 'failed' || s.status === 'killed';
      liveByTmux.set(s.tmuxSession, (liveByTmux.get(s.tmuxSession) ?? false) || !terminal);
    }
    const live: string[] = [];
    const deadBound: string[] = [];
    for (const [tmux, isLive] of liveByTmux) {
      if (isLive) live.push(tmux);
      else if (this.deadBoundTopic(tmux) !== null) deadBound.push(tmux);
    }
    if (live.length === 0 && deadBound.length === 0) return '';
    const q = (names: string[]) => names.map(m => `"${m}"`).join(', ');
    if (deadBound.length === 0) {
      return ` "${sessionName}" looks like a display name — pass the tmux session name instead (${q(live)}; see tmuxSession in GET /sessions).`;
    }
    const liveClause = live.length > 0 ? `running: ${q(live)}; ` : '';
    return ` "${sessionName}" looks like a display name — pass the tmux session name instead (${liveClause}not running but still bound to its topic, so a refresh of it respawns from the saved conversation: ${q(deadBound)}; see tmuxSession in GET /sessions?include=all).`;
  }

  /**
   * Why an unbound session cannot be moved to another account, or null when it
   * can. Each line names what would be lost by restarting it anyway.
   */
  private unboundMoveBlocker(s: Session): string | null {
    // The scheduler restarts its own runs; a second start here would run the job twice.
    if (s.jobSlug || s.launchLane) return 'it is a job or one-shot run, which its scheduler restarts';
    // Only the Claude conversation copy between logins is done on this path.
    if ((s.framework ?? CLAUDE_CODE_FRAMEWORK) !== CLAUDE_CODE_FRAMEWORK) return 'only Claude Code sessions carry their conversation to another login on this path';
    // A plain restart would drop the confined tool list.
    if (s.confinedTools) return 'it runs with a confined tool list that a plain restart would drop';
    // Inside a memory boundary a restart starts a new conversation, so the work would be lost.
    if (s.memoryScopeDir) return 'it runs inside a memory boundary, where a restart starts a new conversation';
    // A person talks to it over WhatsApp, iMessage or the app: a move there is not yet proven
    // never to re-send or drop a message to them (check due 10 Dec 2026, CMT-3434).
    if (s.memoryPlaceInput?.memoryPlaceKey) return 'it is a conversation with a person (WhatsApp, iMessage or the app), which this path does not move yet';
    // Nothing to resume: the restart would be an empty session.
    if (!s.claudeSessionId) return 'no conversation id is recorded for it yet, so there is nothing to resume';
    return null;
  }

  /** Detect phase shared by refreshSession() and precheckRefusal(). */
  private resolveTarget(sessionName: string, move?: { configHome?: string; fresh?: boolean }):
    | { ok: false; refusal: Extract<RefreshResult, { ok: false }> }
    | { ok: true; topicId: number | null; slackRoutingKey: string | null; stateSession: Session; unbound?: true } {
    // ── detect ─────────────────────────────────────────────────────────
    if (!this.deps.telegram && !this.deps.slack) {
      return { ok: false, refusal: {
        ok: false,
        code: 'no_telegram_adapter',
        message: 'No Telegram adapter wired (and no Slack binding either) — self-refresh requires a platform-bound session.',
      } };
    }

    let topicId: number | null = null;
    if (this.deps.telegram) {
      topicId = this.deps.telegram.getTopicForSession(sessionName);
      if (topicId === null) {
        // In-memory miss does NOT mean the session is unbound. A binding
        // registered after this process loaded the registry won't be in the
        // in-memory reverse map — most importantly on a `--no-telegram` server,
        // whose map reflects only its boot-time snapshot while the lifeline keeps
        // writing new bindings to disk. That is exactly the gap that left wedged
        // long-lived dev sessions (e.g. the Codey collaboration session, topic
        // 13435) un-recoverable: getTopicForSession returned null, recovery bailed
        // with not_telegram_bound, and the dead session stayed dead. Fall back to
        // a fresh disk-backed reverse lookup before giving up.
        topicId = this.deps.telegram.resolveTopicForSessionFromDisk?.(sessionName) ?? null;
      }
    }

    // §10.5 Slack arm: consulted only after BOTH Telegram lookups miss, so a
    // Telegram-bound session resolves exactly as before. The routing key is
    // `<channelId>` or `<channelId>:<thread_ts>` — the same key the kill-time
    // beforeSessionKill listener saves the channel-resume entry under.
    let slackRoutingKey: string | null = null;
    if (topicId === null && this.deps.slack) {
      slackRoutingKey = this.deps.slack.getChannelForSession(sessionName);
      if (slackRoutingKey === null) {
        // Disk-backed fallback parity with the Telegram arm (optional method —
        // adapters without it just skip the fallback).
        slackRoutingKey = this.deps.slack.resolveChannelForSessionFromDisk?.(sessionName) ?? null;
      }
    }

    if (topicId === null && slackRoutingKey === null) {
      // Genuinely unbound (no binding on either platform): iMessage/headless
      // sessions remain a follow-up — the respawn path is built around
      // conversation-key → context routing. Code kept as 'not_telegram_bound'
      // for back-compat with existing consumers/log greps.
      const unboundRefusal = (tail: string) => ({ ok: false as const, refusal: {
        ok: false as const,
        code: 'not_telegram_bound' as const,
        message: `Session "${sessionName}" is not bound to a Telegram topic${this.deps.slack ? ' or Slack conversation' : ''} (checked in-memory + disk registry); ${tail}`,
      } });
      // The one exception: an account move. Not `fresh` (an unbound session has
      // no conversation to rebuild from, so a fresh start would be an empty
      // session) and not a plain refresh (callers of those pass `fresh` or
      // prompts written for a conversation).
      if (!move?.configHome || move.fresh || !this.deps.unboundRespawner) {
        return unboundRefusal(`cannot self-refresh.${this.displayNameHint(sessionName)}`);
      }
      const unboundSession = this.deps.state.listSessions({ status: 'running' })
        .find(s => s.tmuxSession === sessionName);
      if (!unboundSession) {
        return { ok: false, refusal: {
          ok: false,
          code: 'session_not_found',
          message: `No running session found for tmux name "${sessionName}".${this.displayNameHint(sessionName)}`,
        } };
      }
      const blocker = this.unboundMoveBlocker(unboundSession);
      if (blocker) {
        return unboundRefusal(`it cannot be moved to another account: ${blocker}. Nothing was stopped.`);
      }
      return { ok: true, topicId: null, slackRoutingKey: null, stateSession: unboundSession, unbound: true };
    }

    if (topicId === null && slackRoutingKey !== null && !this.deps.slackRespawner) {
      // Slack-bound, but the Slack respawner isn't wired on this server.
      // Structured refusal (NOT a throw) so the caller can degrade honestly —
      // §10.5: "a respawn-requiring change on a Slack topic degrades to
      // CONTINUATION-on-next-message, disclosed honestly."
      return { ok: false, refusal: {
        ok: false,
        code: 'slack_respawner_unwired',
        message: `Session "${sessionName}" is Slack-bound (${slackConversationKey(slackRoutingKey)}) but no Slack respawner is wired — the session will resume via CONTINUATION on the next message instead of an immediate respawn.`,
      } };
    }

    // Look up the state session by tmux name — needed for killSession,
    // which takes the state session id, not the tmux session name.
    const stateSession = this.deps.state.listSessions({ status: 'running' })
      .find(s => s.tmuxSession === sessionName);
    if (!stateSession) {
      return { ok: false, refusal: {
        ok: false,
        code: 'session_not_found',
        message: `No running session found for tmux name "${sessionName}".${this.displayNameHint(sessionName)}`,
      } };
    }

    return { ok: true, topicId, slackRoutingKey, stateSession };
  }

  /**
   * Refresh a session: kill its tmux session (which fires beforeSessionKill
   * so the existing listener persists the Claude UUID via TopicResumeMap),
   * then respawn via the injected respawner which spawns a fresh tmux that
   * runs `claude --resume <uuid>` — picking up newly installed MCPs/skills
   * while preserving the full conversation.
   *
   * Returns a structured result; never throws on the expected failure modes
   * (rate-limit, session-not-found, non-Telegram-bound). Throws only on
   * unexpected internal errors from the respawner callback.
   */
  async refreshSession(opts: RefreshOptions): Promise<RefreshResult> {
    const { sessionName, followUpPrompt, reason, fresh } = opts;

    const target = this.resolveTarget(sessionName, { configHome: opts.configHome, fresh });
    if (!target.ok) return target.refusal;
    const { topicId, slackRoutingKey, stateSession } = target;
    const unbound = target.unbound === true;

    // ── in-flight guard ────────────────────────────────────────────────
    if (this.inFlight.has(sessionName)) {
      return {
        ok: false,
        code: 'refresh_in_progress',
        message: `A refresh is already in progress for "${sessionName}".`,
      };
    }
    // Mark in-flight BEFORE the work gate: the reactive grace loop can hold
    // this call open for up to reactiveGraceMs, and a parallel refresh racing
    // through that window must refuse rather than double-kill.
    this.inFlight.add(sessionName);

    let followUpWithMitigations = followUpPrompt;
    let proceededOverBusy = false;
    try {
      // An unbound session has no topic history to start again from, so its
      // conversation must be readable in the target login BEFORE anything is
      // stopped. A bound session that misses this starts from recent topic
      // messages; an unbound one would come back empty (or exit at "No
      // conversation found") with its work gone.
      if (unbound) {
        const placed = await placeResumeTranscript(stateSession.claudeSessionId!, opts.configHome!);
        if (!isPlaced(placed)) {
          return {
            ok: false,
            code: 'not_telegram_bound',
            message: `Session "${sessionName}" is not bound to a Telegram topic or Slack conversation; it cannot be moved to another account: its conversation could not be placed in the target login (${placed}). Nothing was stopped.`,
          };
        }
      }

      // ── work gate (swap-continuity-antithrash §4.2) — BEFORE the rate
      // guard: a deferred or refused attempt consumes ZERO rate budget,
      // otherwise a busy session's own deferrals would exhaust the budget
      // and starve the eventual legitimate swap. ──
      const gate = await this.consultWorkGate(opts, stateSession, topicId);
      if (gate.refusal) return gate.refusal;
      if (gate.respawnNote) {
        followUpWithMitigations = [followUpWithMitigations, gate.respawnNote]
          .filter((s): s is string => !!s && s.length > 0)
          .join('\n\n');
      }
      if (gate.mitigationBlock !== undefined) {
        proceededOverBusy = true;
        if (gate.mitigationBlock.length > 0) {
          followUpWithMitigations = [followUpPrompt, gate.mitigationBlock]
            .filter((s): s is string => !!s && s.length > 0)
            .join('\n\n');
        }
      }

      // The work gate can await. A manual balance selection must still name the same
      // source and eligible target at the last synchronous boundary before the kill.
      const intentChanged = (): RefreshResult | null => {
        if (!opts.beforeKill) return null;
        let current = false;
        try { current = opts.beforeKill(); } catch { /* @silent-fallback-ok: an unreadable intent refuses refresh */ }
        return current ? null : { ok: false, code: 'refresh_intent_changed', message: 'The account move changed while it was waiting; no session was stopped.' };
      };
      const stale = intentChanged();
      if (stale) return stale;

      // ── rate guard ───────────────────────────────────────────────────
      if (!this.checkRateLimit(sessionName)) {
        this.logRateLimit(sessionName, reason);
        return {
          ok: false,
          code: 'rate_limited',
          message: `Refresh rate limit exceeded (${this.maxPerWindow} per ${Math.round(this.windowMs / 60000)} minutes) for session "${sessionName}".`,
        };
      }

      // ── conversation check — BEFORE the stop ──
      // A move by hand, or a proactive one, is optional: if the target login could not open
      // the conversation, refuse while the session is still running (20 Dec 2026: a topic
      // session running headless was stopped first, its transcript was then refused as
      // 'one-shot', and it came back empty). Placement writes to the target login, so it
      // runs only after the intent and rate checks passed, and the intent is read again
      // after it. A move that is not optional goes ahead.
      const movesClaudeConversation = !!opts.configHome && !fresh && !unbound
        && (stateSession.framework ?? CLAUDE_CODE_FRAMEWORK) === CLAUDE_CODE_FRAMEWORK && !!stateSession.claudeSessionId;
      const callerClass = opts.callerClass ?? 'interactive-refresh';
      const codex = stateSession.framework === CODEX_CLI_FRAMEWORK;
      const codexMove = codex && !!(opts.configHome || opts.accountId) && !fresh && topicId !== null;
      const thread = stateSession.claudeSessionId;
      const moves = this.deps.codexResumeMap;
      let source: string | null = null;
      let carried = false;
      if (codexMove) {
        const eligible = () => {
          const running = this.deps.state.listSessions({ status: 'running' });
          return this.deps.canResumeCodex?.(topicId) && !stateSession.memoryScopeDir
            && (this.deps.telegram?.getTopicForSession(sessionName) ?? this.deps.telegram?.resolveTopicForSessionFromDisk?.(sessionName)) === topicId
            && running.some(s => s.id === stateSession.id && s.tmuxSession === sessionName && s.telegramTopicId === topicId
              && s.framework === CODEX_CLI_FRAMEWORK && s.claudeSessionId === thread)
            && !running.some(s => s.id !== stateSession.id && (s.claudeSessionId === thread || s.telegramTopicId === topicId));
        };
        if (thread && opts.configHome && moves && eligible()) {
          source = this.deps.sessionManager.getCodexMoveRollout(stateSession);
          carried = !!source && await placeCodexMove(thread, source, opts.configHome);
          const changed = intentChanged();
          if (changed) return changed;
          if (!eligible()) return { ok: false, code: 'refresh_intent_changed', message: 'The Codex session changed. Nothing was stopped.' };
          carried = carried && moves.saveMove(topicId, stateSession, opts.configHome);
        }
        if (!carried && (callerClass === 'interactive-refresh' || callerClass === 'proactive-swap')) {
          return { ok: false, code: 'conversation-not-carried', message: 'The Codex thread could not be opened on the requested account. Nothing was stopped.' };
        }
      }
      if (codex && topicId !== null && !carried && moves?.getEntry(topicId)?.provenance === 'move') moves.remove(topicId);
      if (movesClaudeConversation && (callerClass === 'interactive-refresh' || callerClass === 'proactive-swap')) {
        const placed = await placeResumeTranscript(stateSession.claudeSessionId!, opts.configHome!);
        if (!isPlaced(placed)) {
          console.warn(`[SessionRefresh] account move of "${sessionName}" refused: its conversation cannot be opened in ${opts.configHome} (${placed}, uuid=${stateSession.claudeSessionId}); nothing was stopped`);
          return {
            ok: false,
            code: 'conversation-not-carried',
            message: `Session "${sessionName}" was not moved: its conversation could not be placed in the target login (${placed}). Nothing was stopped.`,
          };
        }
        const changed = intentChanged();
        if (changed) return changed;
      }

      // ── attempt ──────────────────────────────────────────────────────
      // Record the attempt against the rate guard window BEFORE the work —
      // we count attempts, not successes, so a flapping respawner can't
      // bypass the cap. (`force` overrides ONLY the work gate, never the
      // rate guard — a forced refresh still consumes rate budget, §4.5.)
      this.recordRefresh(sessionName);
      // Kill via sessionManager so the beforeSessionKill listener fires
      // and persists the resume UUID using session.claudeSessionId. This
      // replaces the previous SessionRefresh-side findUuidForSession+save
      // dance, which would silently no-op (findUuidForSession requires
      // claudeSessionId as second arg; without it, the mtime fallback was
      // removed deliberately and the call returns null).
      const killed = this.deps.sessionManager.killSession(stateSession.id);
      // A kill that did not happen leaves the old pane under the same name: the spawn below would
      // type into it and report a restart that never took place.
      if (killed === false) {
        if (carried) moves!.remove(topicId!);
        return {
          ok: false,
          code: 'refresh_in_progress',
          message: `Session "${sessionName}" could not be stopped (another stop is in progress or its outcome is unknown); it was not restarted.`,
        };
      }

      // Fresh respawn: drop the resume UUID that beforeSessionKill just saved,
      // so the respawner finds no entry and spawns a brand-new conversation
      // instead of `--resume`-ing the corrupted transcript. MUST run after the
      // kill (beforeSessionKill writes the entry) and before the respawner
      // reads it. Platform-routed: Telegram entries live in TopicResumeMap;
      // Slack entries live in the adapter's channel-resume map keyed on the
      // routing key (the same key beforeSessionKill saved under).
      if (fresh) {
        // antigravity-cli keeps the topic's conversation in its own store (keyed by the
        // spawned session); a fresh refresh drops it there too. Optional call: narrow
        // test stubs of SessionManager do not implement it.
        try {
          (this.deps.sessionManager as { forgetAgyConversationForSession?: (n: string) => boolean })
            .forgetAgyConversationForSession?.(sessionName);
        } catch { /* @silent-fallback-ok: a failed forget leaves today's behaviour (agy may resume) */ }
        if (topicId !== null) {
          this.deps.topicResumeMap?.remove(topicId);
          console.log(`[SessionRefresh] fresh respawn — cleared resume UUID for topic ${topicId} (sessionName=${sessionName})`);
        } else if (slackRoutingKey !== null) {
          this.deps.slack?.removeChannelResume(slackRoutingKey);
          console.log(`[SessionRefresh] fresh respawn — cleared Slack channel resume for ${slackConversationKey(slackRoutingKey)} (sessionName=${sessionName})`);
        }
      }

      // The respawner spawns a fresh tmux session that runs `claude
      // --resume <uuid>` (resolved by spawnSessionForTopic via the saved
      // TopicResumeMap entry) and re-registers the topic mapping. With
      // `fresh`, the entry was just cleared, so it spawns without --resume.
      const accountSwap = (opts.configHome || opts.accountId)
        ? { configHome: opts.configHome, accountId: opts.accountId }
        : undefined;

      // Onboarding-safe swap (2026-06-09 incident): the target config home was
      // enrolled headlessly, so it has OAuth tokens but NOT the interactive
      // first-launch flags — relaunching an interactive session into it would
      // wedge on the onboarding screens. Seed the flags BEFORE the respawn.
      // Applies to `fresh` too (the new session is interactive either way).
      // Idempotent + fail-safe: a failure here is logged and the respawn
      // proceeds (worst case is the pre-fix behavior, not a dead refresh).
      // antigravity-cli homes are not Claude homes: the Claude onboarding flags and the
      // Claude transcript copy below do not apply (agy's own copy-then-resume runs in the
      // spawn path), and writing them would leave stray Claude files in the agy home.
      const swapIsAgy = stateSession.framework === 'antigravity-cli';
      // Include what Codex wrote between the preflight copy and its exit. When that
      // cannot be copied, the preflight copy still opens the thread: continue from it
      // and leave the result unverified, rather than starting without a conversation.
      const complete = !carried || await settleCodexMove(thread!, source!, opts.configHome!);
      if (!complete) {
        console.warn(`[SessionRefresh] ${sessionName}: the last lines Codex wrote while stopping could not be copied. The thread continues from the copy made just before the stop.`);
      }
      if (accountSwap?.configHome && !codex && !swapIsAgy) {
        // Without the agent directory the folder-trust acknowledgement is not
        // seeded, and the swapped-in home can read as ready while still killing
        // the respawned session at the trust dialog.
        //
        // OPTIONAL CALL, deliberately. The declared type says SessionManager, so
        // `tsc` accepts a direct call — but several callers (and every existing
        // unit test of this path) inject a narrow stub that implements only the
        // methods the refresh path used before today. A direct call threw
        // `agentProjectDir is not a function` and took the whole refresh down
        // with it, which is strictly worse than the bug being fixed. Absence
        // degrades to the pre-fix behaviour and SAYS so, rather than silently
        // skipping a safety seed.
        const projectDir = this.deps.sessionManager.agentProjectDir?.();
        if (!projectDir) {
          console.warn(
            `[SessionRefresh] account-swap onboarding-readiness: agent directory unavailable from this `
            + `session manager — folder trust NOT seeded for ${accountSwap.configHome}; a respawn there `
            + `may still die at the folder-trust dialog (sessionName=${sessionName}).`,
          );
        }
        const ready = ensureInteractiveReady(accountSwap.configHome, {
          ...(projectDir ? { projectDir } : {}),
        });
        // The bypass-permissions warning is answered in the login's settings.json, not
        // .claude.json, and defaults to "No, exit" (fresh Linux server, 2026-11-02).
        const bypass = ensureBypassPromptSkipped(accountSwap.configHome.startsWith('~')
          ? path.join(os.homedir(), accountSwap.configHome.slice(1))
          : accountSwap.configHome);
        if (bypass.patched) console.log(`[SessionRefresh] account-swap: ${bypass.reason} in ${accountSwap.configHome}`);
        console.log(
          `[SessionRefresh] account-swap onboarding-readiness: ${accountSwap.configHome} ` +
          `${ready.patched ? `patched (${ready.reason})` : ready.reason} (sessionName=${sessionName})`,
        );
      }

      // Account-swap continuity: claude stores transcripts per config home, so a
      // swap to a new CLAUDE_CONFIG_DIR must carry the conversation transcript
      // across or `--resume` finds nothing. Skip on `fresh` (we intentionally
      // start a new conversation then). Best-effort: a miss just means the
      // resumed session starts fresh — logged, never fatal.
      let placedInTarget: boolean | undefined;
      if (accountSwap?.configHome && !fresh && !codex && !swapIsAgy) {
        const resumeUuid = stateSession.claudeSessionId;
        if (resumeUuid) {
          // Same freshest-copy, never-delete placement the topic spawn uses
          // (Resume Follows the Account §3.1) — the old first-found copy could be stale.
          const outcome = await placeResumeTranscript(resumeUuid, accountSwap.configHome);
          const ok = isPlaced(outcome);
          if (movesClaudeConversation) placedInTarget = ok;
          console.log(
            `[SessionRefresh] account-swap continuity: transcript ${ok ? `ensured in (${outcome})` : `NOT placed (${outcome}) for`} ${accountSwap.configHome} (uuid=${resumeUuid}, sessionName=${sessionName})`,
          );
        } else {
          console.log(
            `[SessionRefresh] account-swap continuity: no claudeSessionId on session "${sessionName}" — cannot pre-copy transcript; resumed session may start fresh`,
          );
        }
      }

      // §10.5 Slack respawn path. The slackRespawner mirrors the Slack
      // message-handler spawn: read+consume getChannelResume(routingKey) and
      // spawnInteractiveSession with the resume UUID + channel/thread opts,
      // then re-register the routing-key → session binding. Guarded non-null
      // by the slack_respawner_unwired refusal in detect.
      if (topicId === null && slackRoutingKey !== null) {
        const newSessionName = await this.deps.slackRespawner!(sessionName, slackRoutingKey, followUpWithMitigations, accountSwap);
        const conversationCarried = this.conversationCarried(placedInTarget, newSessionName, opts.accountId);
        this.rememberMove(newSessionName, accountSwap, fresh, stateSession.claudeSessionId);
        const conversationKey = slackConversationKey(slackRoutingKey);
        // ── verify + finalize (Slack) ──────────────────────────────────
        console.log(`[SessionRefresh] Refreshed "${sessionName}" → "${newSessionName}" (${conversationKey})${reason ? ` reason="${reason}"` : ''}`);
        return {
          ok: true,
          newSessionName,
          topicId: slackRoutingKeySyntheticId(slackRoutingKey),
          platform: 'slack',
          conversationKey,
          ...(proceededOverBusy ? { proceededOverBusy: true } : {}),
          ...(conversationCarried !== undefined ? { conversationCarried } : {}),
        };
      }

      // Unbound account move: same name, same conversation, the target login.
      // Guarded non-null by resolveTarget (configHome, respawner and
      // conversation id are all required for `unbound`).
      if (unbound) {
        let newSessionName: string;
        try {
          newSessionName = await this.deps.unboundRespawner!(stateSession, stateSession.claudeSessionId!, followUpWithMitigations, accountSwap!);
        } catch (err) {
          // The old session is already stopped and no inbound message will ever
          // bring an unbound session back, so say exactly what restarts it.
          console.error(`[SessionRefresh] Unbound "${sessionName}" was stopped for an account move and its restart failed (${err instanceof Error ? err.message : String(err)}). Its conversation ${stateSession.claudeSessionId} is in ${accountSwap!.configHome}; start it again by resuming that conversation.`);
          throw err;
        }
        this.rememberMove(newSessionName, accountSwap, fresh, stateSession.claudeSessionId);
        console.log(`[SessionRefresh] Moved unbound "${sessionName}" → "${newSessionName}" (no conversation; resume ${stateSession.claudeSessionId})${reason ? ` reason="${reason}"` : ''}`);
        return { ok: true, newSessionName, topicId: 0, unbound: true, ...(proceededOverBusy ? { proceededOverBusy: true } : {}) };
      }

      const newSessionName = await this.deps.respawner(sessionName, topicId!, followUpWithMitigations, accountSwap);
      if (codexMove) {
        // Only a new record with the native thread binding is positive evidence.
        // A pending hook is unknown, even when the file copy succeeded.
        const next = this.deps.state.listSessions({ status: 'running' }).find(s => s.tmuxSession === newSessionName);
        const bound = next && next.id !== stateSession.id && next.framework === CODEX_CLI_FRAMEWORK
          && next.telegramTopicId === topicId && next.subscriptionAccountId === opts.accountId && next.claudeSessionId;
        return { ok: true, newSessionName, topicId, ...(proceededOverBusy ? { proceededOverBusy: true } : {}),
          ...(!carried ? { conversationCarried: false } : bound && (complete || bound !== thread) ? { conversationCarried: bound === thread } : {}) };
      }
      const conversationCarried = this.conversationCarried(placedInTarget, newSessionName, opts.accountId);
      this.rememberMove(newSessionName, accountSwap, fresh, stateSession.claudeSessionId);

      // ── verify + finalize ────────────────────────────────────────────
      console.log(`[SessionRefresh] Refreshed "${sessionName}" → "${newSessionName}" (topic ${topicId})${reason ? ` reason="${reason}"` : ''}`);
      return {
        ok: true, newSessionName, topicId: topicId!,
        ...(proceededOverBusy ? { proceededOverBusy: true } : {}),
        ...(conversationCarried !== undefined ? { conversationCarried } : {}),
      };
    } finally {
      this.inFlight.delete(sessionName);
    }
  }

  /** What is known about the conversation in the login the session really started on. */
  private conversationCarried(placedInTarget: boolean | undefined, newSessionName: string, askedAccountId: string | undefined): boolean | undefined {
    if (placedInTarget === undefined) return undefined;
    const landedOn = this.deps.state.listSessions({ status: 'running' }).find((s) => s.tmuxSession === newSessionName)?.subscriptionAccountId;
    if (landedOn && landedOn === askedAccountId) return placedInTarget;
    return landedOn || placedInTarget ? undefined : false;
  }

  private rememberMove(newSessionName: string, accountSwap: { configHome?: string } | undefined, fresh: boolean | undefined, conversationId: string | undefined): void {
    if (!accountSwap?.configHome || fresh || !conversationId || !newSessionName) return;
    this.movedConversation.delete(newSessionName);
    // The moved session's own record id, so a restore can tell it apart from a
    // successor started under the same name.
    const recordId = this.deps.state.listSessions({ status: 'running' }).find((s) => s.tmuxSession === newSessionName)?.id;
    this.movedConversation.set(newSessionName, { conversationId, ...(recordId ? { recordId } : {}) });
    // Bounded: only the most recent moves matter (a restore follows within ~90 s).
    while (this.movedConversation.size > 50) {
      const oldest = this.movedConversation.keys().next().value;
      if (oldest === undefined) break;
      this.movedConversation.delete(oldest);
    }
  }

  /**
   * swap-verify-resume: restart a session whose account-move resume did not come
   * up (it exited during startup, or never drew its prompt). Called at most
   * twice per failed swap by QuotaAwareScheduler (one more resume, then a fresh
   * start), never in a loop.
   *
   * Unlike refreshSession it does not need a running record (the failed session
   * has usually exited and been closed already) and skips the work gate (there
   * is no live work to protect) and the rate guard (the swap that led here was
   * already counted; this is its follow-up, bounded by that swap). Any
   * remnant pane under the name is stopped first. With `fresh`, the
   * conversation's resume entry is dropped so the session starts new; without
   * it, the conversation the move resumed is resumed again under `configHome`.
   * An unbound session cannot start fresh (it has no conversation to rebuild
   * from) and is refused.
   */
  async restoreAfterFailedResume(opts: {
    sessionName: string;
    configHome: string;
    accountId: string;
    fresh?: boolean;
    reason?: string;
  }): Promise<RefreshResult> {
    const { sessionName, fresh } = opts;
    if (this.inFlight.has(sessionName)) {
      return { ok: false, code: 'refresh_in_progress', message: `A refresh is already in progress for "${sessionName}".` };
    }
    this.inFlight.add(sessionName);
    try {
      const sm = this.deps.sessionManager;
      const records = this.deps.state.listSessions().filter((s) => s.tmuxSession === sessionName);
      const running = records.find((s) => s.status === 'running');
      // The record to restart from: the running one, else the most recent one.
      const prior = running ?? records.slice().sort((x, y) => Date.parse(y.startedAt ?? '') - Date.parse(x.startedAt ?? ''))[0];
      const moved = this.movedConversation.get(sessionName);
      const conversationId = moved?.conversationId ?? prior?.claudeSessionId ?? undefined;

      let topicId: number | null = null;
      if (this.deps.telegram) {
        topicId = this.deps.telegram.getTopicForSession(sessionName)
          ?? this.deps.telegram.resolveTopicForSessionFromDisk?.(sessionName) ?? null;
      }
      let slackRoutingKey: string | null = null;
      if (topicId === null && this.deps.slack) {
        slackRoutingKey = this.deps.slack.getChannelForSession(sessionName)
          ?? this.deps.slack.resolveChannelForSessionFromDisk?.(sessionName) ?? null;
      }

      // Superseded: between the failed check and now, something else (an inbound
      // message, another recovery) may have started a live session for this name
      // or this topic. Stopping it would kill the conversation's working new home,
      // so leave it and restart nothing. A running record under the name counts as
      // a successor unless it is the moved session itself (known by record id);
      // with no recorded id it counts as one too (never stop what cannot be told apart).
      const isAlive = async (name: string): Promise<boolean> => {
        try {
          // Optional on narrow test stubs of SessionManager; the sync probe is the fallback.
          const nonBlocking = (sm as { isSessionAliveNonBlocking?: (n: string) => Promise<boolean | 'indeterminate'> }).isSessionAliveNonBlocking;
          const v = nonBlocking ? await nonBlocking.call(sm, name) : sm.isSessionAlive(name);
          return v === true;
        } catch { return false; } // @silent-fallback-ok: an unreadable probe is not a live successor; the kill below re-checks
      };
      let successor: string | null = null;
      if (running && running.id !== moved?.recordId && await isAlive(sessionName)) successor = sessionName;
      const topicHolder = topicId !== null ? this.deps.telegram?.getSessionForTopic?.(topicId) ?? null : null;
      if (!successor && topicHolder && topicHolder !== sessionName && await isAlive(topicHolder)) successor = topicHolder;
      if (successor) {
        console.warn(`[SessionRefresh] resume-failed restore of "${sessionName}" skipped: live session "${successor}" already serves it; nothing stopped, nothing restarted`);
        return { ok: false, code: 'superseded', message: `A live session ("${successor}") took over "${sessionName}" before the restore; it was left running and nothing was restarted.` };
      }

      // Stop any remnant (a wedged pane, or a dead pane kept on exit): a spawn
      // under a name that still exists would reuse it and start nothing.
      const remnant = running ?? (sm.tmuxSessionExists?.(sessionName) ? prior : undefined);
      if (remnant) {
        const killed = sm.killSession(remnant.id);
        if (killed === false && sm.isSessionAlive(sessionName)) {
          return { ok: false, code: 'refresh_in_progress', message: `Session "${sessionName}" could not be stopped; it was not restarted.` };
        }
      }
      const accountSwap = { configHome: opts.configHome, accountId: opts.accountId };

      // Resuming on the old login: make sure the freshest copy of the
      // conversation is there (the failed attempt may have written to its copy).
      if (!fresh && conversationId) {
        const placed = await placeResumeTranscript(conversationId, opts.configHome);
        console.log(`[SessionRefresh] resume-failed restore: transcript ${placed} in ${opts.configHome} (uuid=${conversationId}, sessionName=${sessionName})`);
      }

      let newSessionName: string;
      if (topicId !== null) {
        if (fresh) this.deps.topicResumeMap?.remove(topicId);
        else if (conversationId) this.deps.topicResumeMap?.save(topicId, conversationId, sessionName);
        newSessionName = await this.deps.respawner(sessionName, topicId, undefined, accountSwap);
      } else if (slackRoutingKey !== null) {
        if (!this.deps.slackRespawner) {
          return { ok: false, code: 'slack_respawner_unwired', message: `Session "${sessionName}" is Slack-bound but no Slack respawner is wired; it was not restarted.` };
        }
        if (fresh) this.deps.slack!.removeChannelResume(slackRoutingKey);
        else if (conversationId) this.deps.slack!.saveChannelResume?.(slackRoutingKey, conversationId, sessionName);
        newSessionName = await this.deps.slackRespawner(sessionName, slackRoutingKey, undefined, accountSwap);
      } else {
        if (fresh || !conversationId || !prior || !this.deps.unboundRespawner) {
          return {
            ok: false,
            code: 'not_telegram_bound',
            message: `Session "${sessionName}" is bound to no conversation, so it can only be restarted by resuming its own conversation${fresh ? ', and a fresh start would be empty' : ''}; it was not restarted.`,
          };
        }
        newSessionName = await this.deps.unboundRespawner(prior, conversationId, undefined, accountSwap);
      }
      this.movedConversation.delete(sessionName);
      // A second resume can fail too: the fresh start after it must know this session as its own, not as a successor.
      this.rememberMove(newSessionName, accountSwap, fresh, conversationId);
      console.log(`[SessionRefresh] resume-failed restore of "${sessionName}" → "${newSessionName}" on ${opts.accountId}${fresh ? ' (fresh, no resume)' : ''}${opts.reason ? ` reason="${opts.reason}"` : ''}`);
      return { ok: true, newSessionName, topicId: topicId ?? (slackRoutingKey !== null ? slackRoutingKeySyntheticId(slackRoutingKey) : 0) };
    } finally {
      this.inFlight.delete(sessionName);
    }
  }

  /**
   * The §4.2 work-gate consult. Returns:
   *  - `{}`                          — proceed normally (gate absent/dark/idle/dry-run/recovery)
   *  - `{ refusal }`                 — structured refusal (nothing killed)
   *  - `{ mitigationBlock }`         — proceed OVER busy work with the §4.3
   *                                    mitigation payload (reactive-after-grace or force)
   */
  private async consultWorkGate(
    opts: RefreshOptions,
    stateSession: { id: string; subscriptionAccountId?: string },
    topicId: number | null,
  ): Promise<{ refusal?: RefreshResult & { ok: false }; mitigationBlock?: string; respawnNote?: string }> {
    const ctx = this.deps.workGateCtx;
    if (!ctx) return {};
    let knobs: { enabled: boolean; dryRun: boolean; reactiveGraceMs: number; recheckMs: number };
    try {
      knobs = ctx.getKnobs();
    } catch {
      // @silent-fallback-ok: a broken knob getter reads as gate-dark — the
      // work gate is ADDITIVE and must never block a refresh (§4.5).
      return {};
    }
    if (!knobs.enabled) return {};
    const callerClass: SwapWorkGateCallerClass = opts.callerClass ?? 'interactive-refresh';
    // Recovery is EXEMPT by explicit class (§4.2): the session is wedged, its
    // "work" is not progressing; gating recovery on a broken pane's
    // indicators would deadlock recovery.
    if (callerClass === 'recovery') return {};

    // An account move ends the pane. A message typed a moment ago can still stand unsent in its input
    // box while the session reads idle, and would be lost with it: the move waits until it has gone in.
    const probeSession = async (): Promise<WorkProbeResult> => {
      const p = await ctx.probe(opts.sessionName);
      return !p.busy && (opts.configHome || opts.accountId) && typedRecently(opts.sessionName)
        ? { ...p, busy: true, reason: 'busy-indeterminate' } : p;
    };
    let probe: WorkProbeResult;
    try {
      probe = await probeSession();
    } catch {
      // @silent-fallback-ok: probe machinery itself failed — I7: uncertainty
      // resolves BUSY, the safe direction (the refresh is refused/deferred,
      // never a wrong kill); the refusal itself is the loud surface.
      probe = {
        busy: true,
        turnLeg: 'indeterminate',
        subagentLeg: 'indeterminate',
        turnInFlight: false,
        subagents: null,
        reason: 'busy-indeterminate',
      };
    }
    if (callerClass === 'codex-never-started') {
      // This rule acts only on a session without a conversation id, for which the subagent leg can
      // only read 'absent', so its restart was always refused. An idle turn leg is enough for it,
      // but only while a lookup made after the probe still finds this same Codex session without an
      // id: 'absent' can also be a failed lookup, and a readable leg means that an id has arrived.
      const now = this.deps.state.listSessions({ status: 'running' }).find((s) => s.id === stateSession.id);
      if (probe.turnLeg === 'idle' && probe.subagentLeg === 'absent'
        && now?.framework === CODEX_CLI_FRAMEWORK && !now.claudeSessionId) return {};
    } else if (!probe.busy) return probe.ownBackgroundEnded ? { respawnNote: OWN_BACKGROUND_ENDED_NOTE } : {};
    const busyReason = probe.reason ?? 'busy-indeterminate';

    if (knobs.dryRun) {
      // Rung-2 soak: log the would-decision, change nothing.
      const would =
        callerClass === 'proactive-swap' ? 'WOULD-DEFER' : callerClass === 'reactive-swap' || opts.force ? 'WOULD-MITIGATE' : 'WOULD-REFUSE';
      console.log(
        `[SwapWorkGate] ${would} session=${opts.sessionName} caller=${callerClass} reason=${busyReason} (dryRun — no behavior change)`,
      );
      return {};
    }

    if (callerClass === 'proactive-swap') {
      // The monitor owns the deferral lifecycle; the funnel's job is that
      // nothing is killed. The structured refusal reads as "defer" upstream.
      return {
        refusal: {
          ok: false,
          code: 'session-busy',
          message: `Session "${opts.sessionName}" has in-flight work (${busyReason}) — proactive swap deferred, retried next tick.`,
        },
      };
    }

    if (callerClass === 'codex-never-started' || (callerClass === 'interactive-refresh' && !opts.force)) {
      // §4.5 pre-202 structured refusal — the caller decides: wait, or
      // re-issue with force:true. Counts and ages only on the wire.
      try {
        ctx.recordInteractiveRefusal?.({
          session: opts.sessionName,
          nowMs: this.clock(),
          inFlight: { turn: probe.turnInFlight, subagents: probe.subagents?.length ?? 0 },
          subagentLeg: probe.subagentLeg,
        });
      } catch {
        /* ledger hooks are additive — never block the refusal itself */
      }
      const refusal: RefreshResult & { ok: false } = {
        ok: false,
        code: 'session-busy',
        message: `Session "${opts.sessionName}" has in-flight work (${busyReason}). Wait for it to land, or re-issue with force:true (the kill then carries the mitigation payload).`,
        turnInFlight: probe.turnInFlight,
      };
      if (probe.subagentLeg === 'ok') {
        // agentType + ageMinutes only — never titles/paths/content (§4.5).
        refusal.subagents = (probe.subagents ?? []).map((s) => ({ agentType: s.agentType, ageMinutes: s.ageMinutes }));
      } else {
        // Unreadable is never rendered as an empty list (R5-M1).
        refusal.subagentLeg = probe.subagentLeg;
      }
      return { refusal };
    }

    if (callerClass === 'reactive-swap') {
      // §4.2: bounded grace — re-check every recheckMs, execute at the FIRST
      // not-busy observation, never sitting out the full grace; at the
      // deadline the swap proceeds WITH mitigations (any new turn on a walled
      // account is failing anyway). Never refused: deferring long has no
      // upside; the grace only absorbs a mid-write tool call.
      const wait = ctx.wait ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
      const deadline = this.clock() + Math.max(0, knobs.reactiveGraceMs);
      const recheck = Math.max(250, knobs.recheckMs);
      while (this.clock() < deadline) {
        await wait(Math.min(recheck, Math.max(1, deadline - this.clock())));
        try {
          const p = await probeSession();
          probe = p;
          if (!p.busy) return p.ownBackgroundEnded ? { respawnNote: OWN_BACKGROUND_ENDED_NOTE } : {}; // work landed — a clean swap, no mitigations
        } catch {
          /* stays busy-for-grace (I7) — the deadline still bounds the wait */
        }
      }
      return { mitigationBlock: this.buildMitigation(opts, stateSession, topicId, probe, false) };
    }

    // interactive-refresh + force: proceed with the mitigation toll (§4.5).
    return { mitigationBlock: this.buildMitigation(opts, stateSession, topicId, probe, true) };
  }

  /**
   * §4.5 pre-202 interactive busy precheck — lets `/sessions/refresh` answer
   * the truth SYNCHRONOUSLY (HTTP 409 `session-busy`) instead of
   * accepting-then-failing. Returns null when the gate is absent/dark/dry-run
   * or the session is idle (the route then 202s and schedules the refresh; the
   * in-funnel gate remains the authority for the raced window). A busy verdict
   * records the §6.1 interactive refusal row.
   */
  async precheckInteractiveBusy(sessionName: string): Promise<{
    turnInFlight: boolean;
    subagents?: Array<{ agentType: string; ageMinutes: number }>;
    subagentLeg?: 'absent' | 'indeterminate';
    message: string;
  } | null> {
    const ctx = this.deps.workGateCtx;
    if (!ctx) return null;
    let knobs: { enabled: boolean; dryRun: boolean };
    try {
      knobs = ctx.getKnobs();
    } catch {
      // @silent-fallback-ok: a broken knob getter reads as gate-dark — the
      // work gate is ADDITIVE and must never block a refresh (§4.5).
      return null;
    }
    if (!knobs.enabled || knobs.dryRun) return null;
    let probe: WorkProbeResult;
    try {
      probe = await ctx.probe(sessionName);
    } catch {
      // @silent-fallback-ok: probe machinery failed — I7: uncertainty resolves
      // BUSY, the safe direction (the caller gets the 409/refusal, never a
      // wrong kill); the refusal itself is the loud surface.
      probe = {
        busy: true,
        turnLeg: 'indeterminate',
        subagentLeg: 'indeterminate',
        turnInFlight: false,
        subagents: null,
        reason: 'busy-indeterminate',
      };
    }
    if (!probe.busy) return null;
    try {
      ctx.recordInteractiveRefusal?.({
        session: sessionName,
        nowMs: this.clock(),
        inFlight: { turn: probe.turnInFlight, subagents: probe.subagents?.length ?? 0 },
        subagentLeg: probe.subagentLeg,
      });
    } catch {
      /* ledger hooks are additive — never block the refusal itself */
    }
    const busyReason = probe.reason ?? 'busy-indeterminate';
    const out: {
      turnInFlight: boolean;
      subagents?: Array<{ agentType: string; ageMinutes: number }>;
      subagentLeg?: 'absent' | 'indeterminate';
      message: string;
    } = {
      turnInFlight: probe.turnInFlight,
      message: `Session "${sessionName}" has in-flight work (${busyReason}). Wait for it to land, or re-issue with force:true (the kill then carries the mitigation payload).`,
    };
    if (probe.subagentLeg === 'ok') {
      // Counts and ages only — never titles/paths/content (§4.5).
      out.subagents = (probe.subagents ?? []).map((s) => ({ agentType: s.agentType, ageMinutes: s.ageMinutes }));
    } else {
      // Unreadable is never rendered as an empty list (R5-M1).
      out.subagentLeg = probe.subagentLeg;
    }
    return out;
  }

  /** Build + record the §4.3 mitigation payload. Additive to the respawn and
   *  never gates it — a failure here logs and proceeds (the kill is already
   *  justified when we reach here; the mitigation must not become a new wedge). */
  private buildMitigation(
    opts: RefreshOptions,
    stateSession: { subscriptionAccountId?: string },
    topicId: number | null,
    probe: WorkProbeResult,
    forced: boolean,
  ): string {
    try {
      const ctx = this.deps.workGateCtx!;
      // Unreadable ≠ zero (R5-M1): a null enumeration renders the honesty
      // line, never an implicit empty list.
      const killed: SubagentSnapshot[] | null = probe.subagentLeg === 'ok' ? (probe.subagents ?? []) : null;
      let inbound: MitigationInbound | 'none' | 'unknown' = 'unknown';
      if (topicId !== null && ctx.resolveUnansweredInbound) {
        try {
          inbound = ctx.resolveUnansweredInbound(topicId);
        } catch {
          inbound = 'unknown';
        }
      }
      const busyReason = probe.reason ?? 'busy-indeterminate';
      const inboundState = inbound === 'none' ? 'none' : inbound === 'unknown' ? 'unknown' : 'reinjected';
      try {
        ctx.recordProceeded?.({
          session: opts.sessionName,
          kind: forced ? 'interactive' : 'reactive',
          callerClass: forced ? 'interactive-refresh' : 'reactive-swap',
          nowMs: this.clock(),
          from: stateSession.subscriptionAccountId ?? '',
          ...(opts.accountId ? { to: opts.accountId } : {}),
          reason: busyReason,
          inFlight: { turn: probe.turnInFlight, subagents: probe.subagents?.length ?? 0 },
          subagentLeg: probe.subagentLeg,
          ...(killed !== null ? { killedSubagents: killed.length, killedSubagentList: killed } : {}),
          inbound: inboundState,
          ...(forced ? { force: true } : {}),
        });
      } catch {
        /* @silent-fallback-ok: ledger hooks never gate the respawn — the
           PROCEEDED console line below is the loud surface for this path */
      }
      console.log(
        `[SwapWorkGate] PROCEEDED-WITH-MITIGATIONS session=${opts.sessionName} caller=${forced ? 'interactive-refresh' : 'reactive-swap'} ` +
          `killedSubagents=${killed !== null ? killed.length : 'unreadable'} inbound=${inboundState}`,
      );
      return buildMitigationPayload({ killedSubagents: killed, inbound });
    } catch {
      // @silent-fallback-ok: mitigations are best-effort and never gate the
      // respawn — the console.warn here IS the report; the respawn proceeds.
      console.warn(
        `[SwapWorkGate] mitigation payload failed for session=${opts.sessionName} — proceeding without it (mitigations never gate the respawn)`,
      );
      return '';
    }
  }

  /**
   * Returns true if a fresh refresh is allowed under the rolling window cap.
   * Pure read of the recent-refresh ledger; does not mutate.
   */
  private checkRateLimit(sessionName: string): boolean {
    const now = this.clock();
    const recent = this.recentRefreshes.get(sessionName) ?? [];
    const fresh = recent.filter(ts => now - ts < this.windowMs);
    if (fresh.length !== recent.length) {
      // Prune stale entries opportunistically.
      this.recentRefreshes.set(sessionName, fresh);
    }
    return fresh.length < this.maxPerWindow;
  }

  /** Append a timestamp to the rolling window for this session. */
  private recordRefresh(sessionName: string): void {
    const now = this.clock();
    const recent = this.recentRefreshes.get(sessionName) ?? [];
    recent.push(now);
    this.recentRefreshes.set(sessionName, recent);
  }

  /**
   * Structured log when the rate guard blocks a request. Logged at warn
   * level so over-blocks are detectable in operations (per
   * docs/signal-vs-authority.md "Authorities must log their decisions").
   */
  private logRateLimit(sessionName: string, reason: string | undefined): void {
    console.warn(
      `[SessionRefresh] rate_limited sessionName=${sessionName} window=${this.windowMs}ms cap=${this.maxPerWindow}${reason ? ` reason=${reason}` : ''}`,
    );
  }
}
