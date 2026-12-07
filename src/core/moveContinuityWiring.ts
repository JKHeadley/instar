/**
 * Account-move continuity repair — the server's implementation of
 * MoveContinuityDeps (docs/specs/account-move-continuity-repair.md §2–§4).
 *
 * Kept out of server.ts so the wiring is unit-testable: every dependency here
 * is a narrow function of the real server objects, never a no-op.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { MoveContinuityDeps, CarrierTarget, SourceCannotServe } from './moveContinuity.js';
import type { TopicResumeMap } from './TopicResumeMap.js';
import type { SubscriptionAccount, AccountQuotaSnapshot } from './SubscriptionPool.js';
import { requiresOwnerRelogin, isDeviceLimitBenched } from './SubscriptionPool.js';
import { locateInHome, expandHome, placeResumeTranscript } from './claudeResumeTranscript.js';
import { placeCodexResumeRollout } from './codexResumeRollout.js';
import { AgyTopicSessionStore, agyMovePreconditions } from './AgyTopicSessions.js';
import { captureAgyConversationId } from '../providers/adapters/antigravity-cli/observability/sessionId.js';
import { agyHomeForPurpose } from '../providers/adapters/antigravity-cli/config.js';
import { findRolloutFile, findRolloutFileSync } from '../providers/adapters/openai-codex/observability/sessionPaths.js';
import { ANTIGRAVITY_CLI_FRAMEWORK, CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK } from './frameworkFacts.js';

const execFileAsync = promisify(execFile);

/** §3: a wall reading counts only when fetched within this window (two quota poll intervals). */
export const WALL_READING_MAX_AGE_MS = 30 * 60 * 1000;

/** The windows a binding wall can sit in. */
const WALL_WINDOWS: Array<keyof Pick<AccountQuotaSnapshot, 'fiveHour' | 'sevenDay' | 'fable'>> = ['fiveHour', 'sevenDay', 'fable'];

/**
 * §3 the positive wall reading: the account's latest provider-measured reading
 * (not synthesized from a rollout read) shows a window at or above 100%, was
 * fetched within the last 30 minutes, and that window's reset is still ahead.
 */
export function positiveWallReading(account: SubscriptionAccount | null | undefined, nowMs: number): { holds: boolean; fetchedAt: string | null } {
  const q = account?.lastQuota;
  if (!q || q.measuredAtSynthesized || !q.measuredAt) return { holds: false, fetchedAt: null };
  const fetchedMs = Date.parse(q.measuredAt);
  if (!Number.isFinite(fetchedMs) || nowMs - fetchedMs > WALL_READING_MAX_AGE_MS) return { holds: false, fetchedAt: q.measuredAt };
  for (const k of WALL_WINDOWS) {
    const w = q[k];
    if (!w || w.utilizationPct < 100) continue;
    const reset = Date.parse(w.resetsAt);
    if (Number.isFinite(reset) && reset > nowMs) return { holds: true, fetchedAt: q.measuredAt };
  }
  return { holds: false, fetchedAt: q.measuredAt };
}

/**
 * §3 re-check a kind's predicate for the source account, live at the stop.
 * usage-wall: a newer provider-measured reading must still show the wall; with
 * no newer real reading, the last reading must show a window at the limit whose
 * reset is still ahead. A banner alone, with no reading at the limit, does not
 * hold: the move waits (the conservative side) until the poller catches up.
 */
export function recheckSourceCannotServe(
  ev: SourceCannotServe,
  account: SubscriptionAccount | null | undefined,
  nowMs: number,
  needsReauthCause: (accountId: string) => string | null,
): boolean {
  if (!account) return false;
  const observedMs = Date.parse(ev.observedAt);
  if (!Number.isFinite(observedMs)) return false;
  switch (ev.kind) {
    case 'usage-wall': {
      const q = account.lastQuota;
      if (q && !q.measuredAtSynthesized && q.measuredAt && Date.parse(q.measuredAt) > observedMs) {
        // A newer real reading decides: it must still show the wall.
        return positiveWallReading(account, nowMs).holds;
      }
      // No newer reading: the wall stands while a known reset is still ahead.
      if (!q) return false;
      return WALL_WINDOWS.some((k) => {
        const w = q[k];
        const reset = w ? Date.parse(w.resetsAt) : NaN;
        return !!w && w.utilizationPct >= 100 && Number.isFinite(reset) && reset > nowMs;
      });
    }
    case 'login-expired':
      return account.status === 'needs-reauth' && needsReauthCause(account.id) === 'cli-login-expired-observed';
    case 'device-limit':
      return isDeviceLimitBenched(account);
    case 'login-loss':
      return requiresOwnerRelogin(account);
    default:
      return false;
  }
}

/** Default homes, as the spawn path defines them. */
export function defaultHomeFor(framework: string): string {
  if (framework === CODEX_CLI_FRAMEWORK) return process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
  return process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
}

/**
 * Walk a file's complete lines from the end backwards, reading async chunks so
 * the event loop is never held. `visit` returns true to stop. Null when the
 * file cannot be read. A final line with no trailing newline is still visited.
 */
async function walkLinesBackwards(
  file: string,
  visit: (line: string) => boolean,
  maxBytes: number,
  chunkBytes = 256 * 1024,
): Promise<boolean | null> {
  let fh: fs.promises.FileHandle | null = null;
  try {
    fh = await fs.promises.open(file, 'r');
    const size = (await fh.stat()).size;
    const floor = Math.max(0, size - maxBytes);
    let pos = size;
    let carry = Buffer.alloc(0);
    while (pos > floor) {
      const start = Math.max(floor, pos - chunkBytes);
      const buf = Buffer.alloc(pos - start);
      await fh.read(buf, 0, buf.length, start);
      pos = start;
      let joined = Buffer.concat([buf, carry]);
      let nl = joined.lastIndexOf(0x0a);
      let end = joined.length;
      while (nl >= 0) {
        const line = joined.subarray(nl + 1, end).toString('utf8');
        if (line.trim() && visit(line)) return true;
        end = nl;
        nl = nl > 0 ? joined.lastIndexOf(0x0a, nl - 1) : -1;
      }
      carry = joined.subarray(0, end);
      joined = Buffer.alloc(0);
    }
    // The first line of the file (only when the whole file was within the bound).
    if (floor === 0 && carry.length > 0) {
      const line = carry.toString('utf8');
      if (line.trim() && visit(line)) return true;
    }
    return false;
  } catch {
    return null;
  } finally {
    if (fh) try { await fh.close(); } catch { /* @silent-fallback-ok: close of a read-only handle */ }
  }
}

/**
 * §3 "has the session answered since?": Claude — the newest assistant entry
 * that is not an API-error message; Codex — the newest task_complete. A turn
 * timestamped after `observedAtMs` means the session recovered. Read backwards
 * in async chunks and stopped as soon as the answer is known (normally within
 * the last chunk). Null when the file cannot be read.
 */
export async function answeredSinceFromFile(framework: string, file: string, observedAtMs: number, maxBytes = 8 * 1024 * 1024): Promise<boolean | null> {
  let answer = false;
  const walked = await walkLinesBackwards(file, (raw) => {
    let rec: Record<string, unknown>;
    try { rec = JSON.parse(raw.trim()) as Record<string, unknown>; } catch { return false; }
    // @silent-fallback-ok: an unparseable transcript line is skipped and the backward walk continues to the next record.
    const ts = Date.parse(String(rec.timestamp ?? ''));
    if (framework === CODEX_CLI_FRAMEWORK) {
      const payload = rec.payload as { type?: string } | undefined;
      if (rec.type === 'event_msg' && payload?.type === 'task_complete') { answer = Number.isFinite(ts) && ts > observedAtMs; return true; }
    } else if (rec.type === 'assistant' && rec.isApiErrorMessage !== true) {
      answer = Number.isFinite(ts) && ts > observedAtMs; return true;
    }
    if (Number.isFinite(ts) && ts <= observedAtMs) { answer = false; return true; } // older than the observation: no answer since
    return false;
  }, maxBytes);
  if (walked === null) return null;
  return answer;
}

/** Parse a resume id from a launched CLI's argument line. */
export function resumeIdFromArgs(args: string, framework: string): string | 'none' {
  if (framework === CODEX_CLI_FRAMEWORK) {
    const m = /\bresume\s+([0-9a-fA-F-]{16,})/.exec(args);
    return m ? m[1] : 'none';
  }
  if (framework === ANTIGRAVITY_CLI_FRAMEWORK) {
    const m = /--conversation[= ]([0-9a-fA-F-]{16,})/.exec(args);
    return m ? m[1] : 'none';
  }
  const m = /--resume[= ]([0-9a-fA-F-]{16,})/.exec(args);
  return m ? m[1] : 'none';
}

/** The CLI binary name per framework, to find its process under the pane. */
const CLI_NAME: Record<string, RegExp> = {
  [CLAUDE_CODE_FRAMEWORK]: /(^|\/)claude(\s|$)/,
  [CODEX_CLI_FRAMEWORK]: /(^|\/)codex(\s|$)/,
  [ANTIGRAVITY_CLI_FRAMEWORK]: /(^|\/)agy(\s|$)/,
};

/**
 * §4 the resume id the restarted process launched with, read from the live
 * process tree under the session's tmux pane. Null when unreadable.
 */
export async function launchedResumeIdFromTmux(tmuxPath: string, sessionName: string, framework: string): Promise<string | 'none' | null> {
  // Async subprocesses: this runs after every account move and must never hold the event loop.
  let paneOut: string;
  let psOut: string;
  try {
    paneOut = (await execFileAsync(tmuxPath, ['display-message', '-p', '-t', `=${sessionName}:`, '#{pane_pid}'], { encoding: 'utf-8', timeout: 3000 })).stdout;
  } catch { return null; } // @silent-fallback-ok: unreadable → continuity 'unknown', never a success claim
  const panePid = Number(String(paneOut ?? '').trim());
  if (!Number.isInteger(panePid) || panePid <= 0) return null;
  try {
    psOut = (await execFileAsync('ps', ['-axo', 'pid=,ppid=,args='], { encoding: 'utf-8', timeout: 3000, maxBuffer: 16 * 1024 * 1024 })).stdout;
  } catch { return null; } // @silent-fallback-ok: unreadable → continuity 'unknown'
  const rows = String(psOut ?? '').split('\n').map((l) => /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(l)).filter((m): m is RegExpExecArray => !!m)
    .map((m) => ({ pid: Number(m[1]), ppid: Number(m[2]), args: m[3] }));
  const tree = new Set<number>([panePid]);
  for (let changed = true; changed;) {
    changed = false;
    for (const r of rows) if (!tree.has(r.pid) && tree.has(r.ppid)) { tree.add(r.pid); changed = true; }
  }
  const cli = CLI_NAME[framework] ?? CLI_NAME[CLAUDE_CODE_FRAMEWORK];
  const procs = rows.filter((r) => tree.has(r.pid) && cli.test(r.args.split(/\s+/).slice(0, 2).join(' ')));
  if (procs.length === 0) return null;
  for (const p of procs) {
    const id = resumeIdFromArgs(p.args, framework);
    if (id !== 'none') return id;
  }
  return 'none';
}

/**
 * §2 Antigravity proof, read from the conversation store on disk (a fresh read per
 * move; never written). The spawn path's own placement check is mirrored: one owner
 * principal (no resolver ⇒ 'owner', as the spawn path does), the conversation present
 * in the source home, and a writable target work home. No SessionManager code.
 */
export function buildAgyMoveDeps(input: {
  stateDir: string;
  targetConfigHome: (accountId: string) => string | null;
  principalOf?: (accountId: string | null) => string | null | undefined;
}): NonNullable<MoveContinuityDeps['agy']> {
  const entryFor = (sessionName: string) => {
    const store = new AgyTopicSessionStore(input.stateDir);
    const key = store.keyForSession(sessionName);
    return key ? store.get(key) : null;
  };
  const principal = (id: string | null): string | null => {
    try { return input.principalOf ? (input.principalOf(id) ?? 'owner') : 'owner'; }
    catch { return null; } // @silent-fallback-ok: unreadable refuses the move (principal-unreadable)
  };
  return {
    resolveId: (sessionName) => {
      const entry = entryFor(sessionName);
      if (!entry) return null;
      if (entry.conversationId) return entry.conversationId;
      try { return captureAgyConversationId({ logFile: entry.logFile }).conversationId ?? null; }
      catch { return null; } // @silent-fallback-ok: an unreadable log means no id, which refuses the move
    },
    preconditions: (sessionName, conversationId, sourceAccountId, targetAccountId) => {
      const entry = entryFor(sessionName);
      if (!entry) return { ok: false, why: 'no-session-id' };
      const targetHome = input.targetConfigHome(targetAccountId);
      if (!targetHome) return { ok: false, why: 'target-not-writable' };
      return agyMovePreconditions({
        conversationId,
        fromHome: entry.home,
        toHome: agyHomeForPurpose(targetHome, 'work'),
        fromPrincipal: principal(sourceAccountId ?? entry.accountId),
        toPrincipal: principal(targetAccountId),
      });
    },
  };
}

export interface MoveContinuityWiringInput {
  topicResumeMap: TopicResumeMap | null;
  slack: {
    peekChannelResume(routingKey: string): { uuid: string; framework: string | null } | null;
    saveChannelResume(routingKey: string, uuid: string, sessionName: string, accountId?: string): boolean | void;
  } | null;
  /** The pool account by id. */
  getAccount(accountId: string): SubscriptionAccount | null | undefined;
  needsReauthCause(accountId: string): string | null;
  /** Telegram audience: key and the conversation lock (team access holds the same lock). */
  audienceKeyForTopic?: (topicId: number) => string;
  withConversationLock?: <T>(ref: string, fn: () => Promise<T>) => Promise<T>;
  /** Antigravity store resolution and precondition check. */
  agy?: MoveContinuityDeps['agy'];
  raiseLostResume(info: { sessionName: string; target: CarrierTarget; framework: string; why: string }): void;
  tmuxPath: string;
  now?: () => number;
}

export function buildMoveContinuityDeps(input: MoveContinuityWiringInput): MoveContinuityDeps {
  const now = input.now ?? Date.now;
  const homeOf = (accountId: string | null, framework: string): string | null => {
    if (!accountId) return null;
    const h = input.getAccount(accountId)?.configHome;
    return h ? expandHome(h) : null;
  };
  const effectiveHome = (accountId: string | null, framework: string): string => homeOf(accountId, framework) ?? defaultHomeFor(framework);

  return {
    accountHome: (accountId, framework) => homeOf(accountId, framework),
    carrierRead: (target, framework) => {
      if (target.platform === 'telegram') return input.topicResumeMap?.getForFramework(target.topicId, framework) ?? null;
      const e = input.slack?.peekChannelResume(target.routingKey) ?? null;
      return e && (e.framework ?? CLAUDE_CODE_FRAMEWORK) === framework ? e.uuid : null;
    },
    carrierSave: (target, id, framework, accountId, sessionName) => {
      if (target.platform === 'telegram') {
        return input.topicResumeMap?.save(target.topicId, id, sessionName, 'hook', framework, accountId ?? undefined) ?? false;
      }
      if (!input.slack) return false;
      // A save the write gate drops returns false, even when the old entry already holds this id.
      if (input.slack.saveChannelResume(target.routingKey, id, sessionName, accountId ?? undefined) === false) return false;
      const e = input.slack.peekChannelResume(target.routingKey);
      return !!e && e.uuid === id && (e.framework ?? CLAUDE_CODE_FRAMEWORK) === framework;
    },
    findSourceFile: async (framework, id, home) => {
      if (framework === CODEX_CLI_FRAMEWORK) return findRolloutFile(id, home ?? defaultHomeFor(framework));
      const copies = locateInHome(home ?? defaultHomeFor(framework), id);
      return copies.length > 0 ? copies[0].file : null;
    },
    placeIntoTarget: async (framework, id, sourceHome, targetHome) => {
      if (framework === CODEX_CLI_FRAMEWORK) {
        const placed = await placeCodexResumeRollout(id, targetHome, [sourceHome ?? defaultHomeFor(framework)]);
        const outcome: string = placed.outcome;
        return { ok: outcome !== 'not-found' && outcome !== 'error' && outcome !== 'target-changed', outcome };
      }
      const outcome = await placeResumeTranscript(id, targetHome);
      return { ok: outcome === 'present' || outcome === 'copied' || outcome === 'replaced' || outcome === 'forked', outcome };
    },
    ...(input.agy ? { agy: input.agy } : {}),
    ...(input.audienceKeyForTopic && input.withConversationLock ? {
      audience: {
        key: (target: CarrierTarget) => (target.platform === 'telegram' ? input.audienceKeyForTopic!(target.topicId) : null),
        withLock: <T>(target: CarrierTarget, fn: () => Promise<T>) =>
          (target.platform === 'telegram' ? input.withConversationLock!(`telegram:${target.topicId}`, fn) : fn()),
      },
    } : {}),
    recheckEvidence: (ev, sourceAccountId) =>
      !!sourceAccountId && recheckSourceCannotServe(ev, input.getAccount(sourceAccountId), now(), input.needsReauthCause),
    answeredSince: (framework, file, observedAtMs) => answeredSinceFromFile(framework, file, observedAtMs),
    raiseLostResume: (info) => input.raiseLostResume(info),
    launchedResumeId: async (newSessionName, framework) => await launchedResumeIdFromTmux(input.tmuxPath, newSessionName, framework),
    landedHomeHas: (framework, id, landedAccountId) => {
      const home = effectiveHome(landedAccountId, framework);
      if (framework === CODEX_CLI_FRAMEWORK) return findRolloutFileSync(id, home) !== null;
      return locateInHome(home, id).length > 0;
    },
    now,
  };
}
