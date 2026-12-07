/**
 * Account-move continuity repair §2–§4 (docs/specs/account-move-continuity-repair.md).
 *
 * A move stops a conversation on one subscription account and restarts it on
 * another. This module holds the checks a move makes BEFORE the stop, and the
 * honest result it reports after the restart:
 *
 *  - §2 the proof: the resume id is known, its file exists in the session's own
 *    home, the carrier the respawn reads returns that id, and (Claude, Codex) the
 *    file is placed in the target home before the stop; (Antigravity) every
 *    precondition of the post-stop copy holds.
 *  - §3 when the proof fails: proceed only on live-rechecked evidence that the
 *    source cannot serve this conversation; otherwise refuse (interactive,
 *    proactive) or defer (reactive). Nothing is stopped on a refusal.
 *  - §4 the result: pending / resumed / fresh / unknown, read from the restarted
 *    process and the landed home, never assumed.
 *
 * Every environment touch is an injected dependency (MoveContinuityDeps), wired
 * by the server. The floor: a conversation we cannot resume is never stopped
 * while the source can still serve it.
 */

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { ANTIGRAVITY_CLI_FRAMEWORK, CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK } from './frameworkFacts.js';

/** §3 source-cannot-serve evidence (set only by server-side callers; never read from a request body). */
export type SourceCannotServeKind = 'usage-wall' | 'login-expired' | 'device-limit' | 'login-loss';
export interface SourceCannotServe {
  kind: SourceCannotServeKind;
  /** ISO time the condition was observed. */
  observedAt: string;
}

export type ContinuityState = 'resumed' | 'pending' | 'fresh' | 'unknown';

export type PlacementFailedWhy =
  | 'no-session-id'
  | 'source-file-not-found'
  | 'resume-save-refused'
  | 'placement-error'
  | 'proof-timeout'
  | 'busy-at-stop';

/** Where the respawn reads its resume id from. */
export type CarrierTarget =
  | { platform: 'telegram'; topicId: number }
  | { platform: 'slack'; routingKey: string };

export interface MoveSession {
  sessionName: string;
  framework: string;
  /** The live id (claudeSessionId also carries the Codex thread id). */
  liveId: string | null;
  sourceAccountId: string | null;
  targetAccountId: string;
}

export interface MoveContinuityDeps {
  /** The account's login home for a framework; null = the default home. */
  accountHome(accountId: string | null, framework: string): string | null;
  /** The carrier's saved id for this framework (used when the live id is absent). */
  carrierRead(target: CarrierTarget, framework: string): string | null;
  /** Save to the carrier (gated). Returns whether it holds the id afterwards. */
  carrierSave(target: CarrierTarget, id: string, framework: string, accountId: string | null, sessionName: string): boolean;
  /** Locate the id's file in a home (full lookup, off the event loop). Null = not found. */
  findSourceFile(framework: string, id: string, home: string | null): Promise<string | null>;
  /** Place the id's file into the target home (Claude transcript / Codex rollout) from the source home only. */
  placeIntoTarget(framework: string, id: string, sourceHome: string | null, targetHome: string): Promise<{ ok: boolean; outcome: string }>;
  /** Antigravity: the id the store resolves, and the post-stop copy's preconditions. */
  agy?: {
    resolveId(sessionName: string): string | null;
    preconditions(sessionName: string, conversationId: string | null, sourceAccountId: string | null, targetAccountId: string): { ok: true } | { ok: false; why: string };
  };
  /** Telegram (and app) audience lock: the one a team-access change holds. Absent = no lock (Slack). */
  audience?: {
    key(target: CarrierTarget): string | null;
    withLock<T>(target: CarrierTarget, fn: () => Promise<T>): Promise<T>;
  };
  /** §3: re-check the evidence's predicate live for the source account. */
  recheckEvidence(ev: SourceCannotServe, sourceAccountId: string | null): boolean;
  /**
   * §3: has the session completed a turn after `observedAtMs`? true / false,
   * or null when the file cannot be read (the live predicate then decides).
   */
  answeredSince(framework: string, file: string, observedAtMs: number): Promise<boolean | null>;
  /** §3: raise the existing attention item naming the topic and the lost resume. */
  raiseLostResume(info: { sessionName: string; target: CarrierTarget; framework: string; why: string }): void;
  /**
   * §4: the resume id the restarted process launched with: the id, 'none' when
   * it launched without one, or null when that cannot be read.
   */
  launchedResumeId(newSessionName: string, framework: string): Promise<string | 'none' | null>;
  /** §4: does the landed account's home hold the id's file? */
  landedHomeHas(framework: string, id: string, landedAccountId: string): boolean;
  /** Injectable clock. */
  now?(): number;
}

/** §2 bound: 10 s plus 1 s per 50 MB of the source for each full pass. */
export function proofBoundMs(sourceBytes: number, passes: number): number {
  const perPass = Math.ceil(Math.max(0, sourceBytes) / (50 * 1024 * 1024)) * 1000;
  return 10_000 + perPass * Math.max(1, passes);
}

/** SHA-256 of the first `size` bytes of a file, streamed (off the event loop). */
export async function prefixDigest(file: string, size: number): Promise<string> {
  const hash = createHash('sha256');
  if (size <= 0) return hash.digest('hex');
  await new Promise<void>((resolve, reject) => {
    const stream = fs.createReadStream(file, { start: 0, end: size - 1 });
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve());
    stream.on('error', reject);
  });
  return hash.digest('hex');
}

export interface ProvedMove {
  kind: 'proved';
  id: string;
  framework: string;
  sourceFile: string | null;
  preStopSize: number | null;
  preStopSha256: string | null;
  audienceKey: string | null;
}

export interface UnprovedMove {
  kind: 'unproved';
  why: PlacementFailedWhy;
  detail: string;
  /**
   * The source-file lookup the proof already made, when it got that far:
   * the path, or null when none was found. Absent when the proof stopped
   * before looking, so a caller doing the §3 check knows whether a second
   * lookup is needed.
   */
  sourceLookup?: string | null;
}

/** Frameworks whose file can be copied before the stop. */
const PRE_STOP_PLACEABLE: ReadonlySet<string> = new Set<string>([CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK]);

/**
 * §2 — prove the session can be resumed on the target BEFORE anything is
 * stopped. Never stops anything; never throws (an internal error is a
 * `placement-error` proof failure).
 */
export async function proveResumable(
  deps: MoveContinuityDeps,
  session: MoveSession,
  target: CarrierTarget,
): Promise<ProvedMove | UnprovedMove> {
  const now = deps.now ?? Date.now;
  const started = now();
  const audienceKey = deps.audience ? deps.audience.key(target) : null;
  try {
    // ── Antigravity: resolve the id the store will resume, check the copy's preconditions.
    if (session.framework === ANTIGRAVITY_CLI_FRAMEWORK) {
      const id = deps.agy?.resolveId(session.sessionName) ?? null;
      if (!deps.agy) return { kind: 'unproved', why: 'placement-error', detail: 'Antigravity store not wired' };
      const pre = deps.agy.preconditions(session.sessionName, id, session.sourceAccountId, session.targetAccountId);
      if (!pre.ok) {
        const why: PlacementFailedWhy = pre.why === 'no-session-id' ? 'no-session-id'
          : pre.why === 'source-file-not-found' ? 'source-file-not-found' : 'placement-error';
        return { kind: 'unproved', why, detail: `Antigravity precondition failed: ${pre.why}` };
      }
      return { kind: 'proved', id: id!, framework: session.framework, sourceFile: null, preStopSize: null, preStopSha256: null, audienceKey };
    }

    if (!PRE_STOP_PLACEABLE.has(session.framework)) {
      return { kind: 'unproved', why: 'placement-error', detail: `framework ${session.framework} keeps no resumable id for a move` };
    }

    // ── Resume id: the live id first, then the carrier's entry for this framework.
    const id = session.liveId ?? deps.carrierRead(target, session.framework);
    if (!id) return { kind: 'unproved', why: 'no-session-id', detail: 'no live or saved resume id for this session', sourceLookup: null };

    // ── Source file in the session's own home.
    const sourceHome = deps.accountHome(session.sourceAccountId, session.framework);
    const sourceFile = await deps.findSourceFile(session.framework, id, sourceHome);
    if (!sourceFile) return { kind: 'unproved', why: 'source-file-not-found', detail: `no file for ${id} in the session's own home`, sourceLookup: null };
    let size = 0;
    try { size = fs.statSync(sourceFile).size; } catch { return { kind: 'unproved', why: 'source-file-not-found', detail: 'source file vanished', sourceLookup: null }; }
    // @silent-fallback-ok: a source file that vanished after the lookup fails the proof (unproved), so the move is refused or waits; nothing is stopped.
    const unproved = (why: PlacementFailedWhy, detail: string): UnprovedMove => ({ kind: 'unproved', why, detail, sourceLookup: sourceFile });
    const bound = proofBoundMs(size, 4);
    const overBound = () => now() - started > bound;

    // ── The respawn will select it: save to the carrier it reads, under the audience lock.
    const saveAndRead = async (): Promise<boolean> => {
      if (deps.audience && deps.audience.key(target) !== audienceKey) return false;
      if (!deps.carrierSave(target, id, session.framework, session.sourceAccountId, session.sessionName)) return false;
      return deps.carrierRead(target, session.framework) === id;
    };
    const saved = deps.audience ? await deps.audience.withLock(target, saveAndRead) : await saveAndRead();
    if (!saved) return unproved('resume-save-refused', 'the carrier the respawn reads did not keep the id (gate, audience change or mismatch)');
    if (overBound()) return unproved('proof-timeout', 'the proof ran past its bound');

    // ── Pre-stop digest of the bytes that exist now.
    const preStopSha256 = await prefixDigest(sourceFile, size);
    if (overBound()) return unproved('proof-timeout', 'the digest ran past its bound');

    // ── Target placement (awaited, never raced: no second copy starts while one runs).
    const targetHome = deps.accountHome(session.targetAccountId, session.framework);
    if (!targetHome) return unproved('placement-error', 'target account home unknown');
    const placed = await deps.placeIntoTarget(session.framework, id, sourceHome, targetHome);
    if (!placed.ok) return unproved('placement-error', `placement ${placed.outcome}`);
    if (overBound()) return unproved('proof-timeout', 'placement ran past its bound');

    return { kind: 'proved', id, framework: session.framework, sourceFile, preStopSize: size, preStopSha256, audienceKey };
  } catch (err) {
    return { kind: 'unproved', why: 'placement-error', detail: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * §3 — does live evidence say the source cannot serve this conversation? The
 * predicate is re-checked now, and a session that answered after the
 * observation has recovered (the evidence no longer counts).
 */
/**
 * The source conversation file for the §3 "answered since" check, found the way the
 * proof finds it. Null when there is no id, no home or no file (the predicate then decides).
 * Antigravity keeps no transcript file here, so it is always null.
 */
export async function locateSourceForEvidence(
  deps: MoveContinuityDeps,
  session: MoveSession,
  target: CarrierTarget,
): Promise<string | null> {
  if (session.framework !== CLAUDE_CODE_FRAMEWORK && session.framework !== CODEX_CLI_FRAMEWORK) return null;
  try {
    const id = session.liveId ?? deps.carrierRead(target, session.framework);
    if (!id) return null;
    const home = deps.accountHome(session.sourceAccountId, session.framework);
    return await deps.findSourceFile(session.framework, id, home);
  } catch { return null; } // @silent-fallback-ok: unreadable → the live predicate alone decides, per §3
}

export async function evidenceHolds(
  deps: MoveContinuityDeps,
  ev: SourceCannotServe | undefined,
  session: MoveSession,
  sourceFile: string | null,
): Promise<boolean> {
  if (!ev) return false;
  let predicate = false;
  try { predicate = deps.recheckEvidence(ev, session.sourceAccountId); } catch { predicate = false; }
  // @silent-fallback-ok: a recheck that throws counts as no evidence, so the move without proof does not happen (fail closed).
  if (!predicate) return false;
  const observedAtMs = Date.parse(ev.observedAt);
  if (!Number.isFinite(observedAtMs)) return false;
  if (!sourceFile) return true; // unreadable file: the live predicate alone decides
  let answered: boolean | null = null;
  try { answered = await deps.answeredSince(session.framework, sourceFile, observedAtMs); } catch { answered = null; }
  // @silent-fallback-ok: an unreadable transcript leaves the live source-cannot-serve predicate (already true here) to decide, as documented for answeredSince returning null.
  return answered !== true;
}

/**
 * §4 — the honest result after the respawn, from the restarted process and the
 * landed home. `resumed` needs the first-turn confirmer (Echo Bugs owner), so a
 * proved move reports `pending` here at best.
 */
export async function continuityAfterRespawn(
  deps: MoveContinuityDeps,
  proved: ProvedMove | null,
  framework: string,
  newSessionName: string,
  landedAccountId: string,
): Promise<ContinuityState> {
  let launched: string | 'none' | null = null;
  try { launched = await deps.launchedResumeId(newSessionName, framework); } catch { launched = null; }
  // @silent-fallback-ok: an unreadable launch record yields continuity 'unknown', which is never reported as success.
  if (launched === 'none') return 'fresh';
  if (launched === null) return 'unknown';
  if (!proved) return 'unknown';
  if (launched !== proved.id) return 'fresh';
  let has = false;
  try { has = framework === ANTIGRAVITY_CLI_FRAMEWORK ? true : deps.landedHomeHas(framework, launched, landedAccountId); } catch { has = false; }
  return has ? 'pending' : 'unknown';
}

/**
 * §3 stranded-session counter: consecutive reactive deferrals per session from
 * the rescue, login-expired and device-limit callers (never never-silent).
 * Reset by a completed move or turn, removed when the session ends. On the
 * third it reports `notify` once, after which reactive callers stop attempting
 * until a predicate holds or a person acts (`suppressed`).
 */
/* @self-action-controller: account-move-continuity-deferral */
export class StrandedDeferralCounter {
  static readonly NOTICE_AT = 3;
  private readonly counts = new Map<string, { n: number; notified: boolean }>();

  /** Record one deferral; returns 'notify' exactly once, at the third in a row. */
  noteDeferral(sessionName: string): 'counted' | 'notify' {
    const c = this.counts.get(sessionName) ?? { n: 0, notified: false };
    c.n += 1;
    this.counts.set(sessionName, c);
    if (c.n >= StrandedDeferralCounter.NOTICE_AT && !c.notified) {
      c.notified = true;
      return 'notify';
    }
    return 'counted';
  }

  /** After the notice, reactive callers stop attempting a move for this session. */
  suppressed(sessionName: string): boolean {
    return this.counts.get(sessionName)?.notified === true;
  }

  /** A completed move, a completed turn, or a person acting resets the count. */
  reset(sessionName: string): void { this.counts.delete(sessionName); }

  /** The session ended. */
  forget(sessionName: string): void { this.counts.delete(sessionName); }

  count(sessionName: string): number { return this.counts.get(sessionName)?.n ?? 0; }
}
