/**
 * Project Momentum turn-end capture and stall-wake wiring (docs/specs/project-momentum-registry-additions.md §6, §5.3).
 *
 * - The Stop hook event (HookEventReceiver 'Stop') is appended to the durable turn-end queue on this machine,
 *   mapped to the session's conversation (the running session's Telegram topic). Only bound Telegram topics
 *   are captured; app conversations and sessions with no topic are not.
 * - The queue is drained every 30 seconds, after the hook has returned.
 * - Fingerprints of linked sources are read with the same deterministic readers the wait checks use, so any
 *   machine can assess a turn against the replicated freshness record.
 * - Wakes run on the lease holder through the Chief of Staff attempt path, once per wait-check interval.
 *
 * E2E-PAIRING: EXEMPT — this slice adds no HTTP route; the capture and wake wiring is exercised by
 * tests/unit/projectMomentumCaptureRuntime.test.ts. The Tier-3 alive test for Momentum's routes is on the S9 task.
 *
 * Codex sessions report no Stop hook to the server: their turn ends come from the rollout's `task_complete`
 * records (projectMomentumCodexCapture.ts), into the same queue.
 */
import type { LinkedProgressScope } from '../core/ChiefOfStaffStore.js';
import path from 'node:path';
import { MomentumTurnEndQueue } from '../core/MomentumTurnEndQueue.js';
import { unreadNote, unreadTimes } from '../core/MomentumUnread.js';
import { MomentumCaptureService, MomentumWakeService, latestFreshness, authorToken, type CaptureRecord } from '../core/MomentumCaptureService.js';
import type { MomentumUnionRead } from '../core/ProjectMomentumUnion.js';
import type { SourceReading } from '../core/MomentumWaitCheck.js';
import { DegradationReporter } from '../monitoring/DegradationReporter.js';
import { MOMENTUM_AGENT_KEY } from '../core/ProjectMomentumRecords.js';
import { startCodexCapture } from './projectMomentumCodexCapture.js';
import { latestWake, MAX_WAKE_ATTEMPTS } from '../core/MomentumCaptureService.js';
import { wakeIntentId } from '../core/MomentumStall.js';
import type { WakeRequestPlan } from '../core/MomentumStopgapBridge.js';

export interface CaptureRuntimeDeps {
  assessmentLetters?: import('../core/MomentumCaptureService.js').AssessmentLetters;
  stateDir: string;
  enabled: () => boolean;
  holdsLease: () => boolean;
  union: () => MomentumUnionRead;
  write: (r: CaptureRecord) => { outcome: string };
  /** Subscribe to native Stop hook events; returns an unsubscribe, or null when there is no receiver. */
  subscribeStop: ((cb: (payload: Record<string, unknown>) => void) => void) | null;
  runningSessions: () => Array<{ id?: string; tmuxSession: string; telegramTopicId?: number; framework?: string; startedAt: string }>;
  /** A local session's work state; absent or another machine's session reads as unknown. */
  sessionWorkState?: (tmuxSession: string) => Promise<'working' | 'idle' | 'indeterminate'>;
  /** The agent's own GitHub logins (a push to someone else's PR isn't progress). */
  ownLogins?: () => ReadonlySet<string> | null;
  /** Deterministic readers by evidence type (S3). */
  readers: Partial<Record<string, (ref: string) => Promise<SourceReading>>>;
  scrub: (text: string) => { text: string; error?: unknown; truncated?: unknown };
  checkpointRef: (claudeSessionId: string | null) => Record<string, unknown> | null;
  cosClaim: ((input: { conversationKey: string; action: 'restart-inject'; payload: { text: string; momentumWakeId?: string; momentumEpisodeKey?: string }; beforeEffect?: (intentKey?: string) => boolean }) => Promise<{ outcome: string; reason?: string; result?: unknown }>) | null;
  isOwnerPaused: (conversationKey: string) => boolean;
  isParked: (conversationKey: string) => boolean;
  retryHeld?: (conversationKey: string) => boolean;
  nextActionAllowedAt?: (conversationKey: string) => number | null;
  intervalMs: number;
  machineId?: string;
  /** Codex turn-end capture (CMT-2416): the newest rollout bound for a conversation since a session start. */
  latestRolloutPath?: (conversationId: string, sinceMs: number, tmuxSession?: string) => string | null;
  /** s12 §7: write a linked change into the Chief of Staff journal (ChiefOfStaffLoop.recordLinkedProgress). */
  linkedProgressAttempt?: (conversationKey: string, excludeIntentKey?: string) => LinkedProgressScope | null;
  /** Times the projects nobody can read (MomentumUnread). `union` is the replicated view, so a move keeps the start. */
  unread?: {
    union: () => MomentumUnionRead;
    /** Which machine has the conversation now; null when nobody does. */
    ownerOf: (conversationKey: string) => string | null;
    /** Those of its own projects this machine can read just now. */
    readable: (conversationKeys: ReadonlyArray<string>) => ReadonlySet<string>;
  };
  /** The project's own numbers that count for one of its steps (stepMarkSources). */
  stepMarks?: (conversationKey: string) => import('../core/MomentumCaptureService.js').StepMark[];
  recordLinkedProgress?: (conversationKey: string, change: { changeKey: string; firstObservedAt: string; attemptKey: string | null }, scopeKey: string) => { outcome: string };
  /** s12 §6: the project's Chief of Staff progress evidence (ChiefOfStaffLoop.progressActivity), null when unreadable. */
  cosActivity?: (conversationKey: string) => Array<{ at: number; ids: string[]; truncated: boolean }> | null;
  /** s12 §3: registered resources a turn end's text references (wired only under the S12 version gate). */
  resourceRefsFor?: (text: string) => string[];
  resourceRefsGate?: () => boolean;
  /**
   * Further entries of the lease holder's pass, run after the wakes and before the heartbeat (S11 §1: the purpose
   * review's slots are entries in this pass, not a second scheduler). Read on every pass, so a later-built entry joins.
   */
  passEntries?: () => ReadonlyArray<{ name: string; run: () => Promise<unknown> }>;
  /**
   * Project Momentum S10 (docs/specs/project-momentum-s10-continuation.md): the S10 runtime's capture hooks. Absent, the
   * capture is S7's exactly. `queuePending` is bound here once the queue exists.
   */
  s10?: {
    captureDeps: import('../core/MomentumS10.js').S10CaptureDeps;
    claudeStop: (key: string, tmux: string, payload: Record<string, unknown>, at: number) => { fields: Partial<import('../core/MomentumTurnEndQueue.js').TurnEndEvent>; commit: () => void } | null;
    noteRollout: (key: string, rollout: string) => void;
    noteRolloutUnavailable?: (key: string) => void;
    wake: import('../core/MomentumCaptureService.js').WakeS10Deps;
    bindQueue: (pending: (key: string) => boolean) => void;
    bindTickOne: (tickOne: (key: string) => Promise<unknown>) => void;
  };
}

/**
 * Capture's progress fingerprints for linked sources, through the deterministic readers. A PR's carries its head
 * commit's author (STATE:HEAD:AUTHOR) for §6's own-push rule; a failed read is null. At most 100 sources a turn.
 */
export async function captureFingerprints(readers: Partial<Record<string, (ref: string) => Promise<SourceReading>>>, ids: string[]): Promise<Map<string, string | null>> {
  const out = new Map<string, string | null>();
  for (const id of ids.slice(0, 100)) {
    const i = id.indexOf(':');
    const reader = i > 0 ? readers[id.slice(0, i)] : undefined;
    if (!reader) { out.set(id, null); continue; }
    try { const r = await reader(id.slice(i + 1)); out.set(id, r.ok ? (id.startsWith('pr:') ? `${r.fingerprint}:${authorToken(r.headAuthor ?? '')}` : r.fingerprint) : null); } catch { out.set(id, null); }
  }
  return out;
}

/** s10 §7.2: each linked source's current fingerprint (as captureFingerprints computes it) and its own event time. */
export async function captureSourceReadings(readers: Partial<Record<string, (ref: string) => Promise<SourceReading>>>, ids: string[]): Promise<Map<string, { fp: string | null; eventAt: number | null }>> {
  const out = new Map<string, { fp: string | null; eventAt: number | null }>();
  for (const id of ids.slice(0, 100)) {
    const i = id.indexOf(':');
    const reader = i > 0 ? readers[id.slice(0, i)] : undefined;
    if (!reader) { out.set(id, { fp: null, eventAt: null }); continue; }
    try {
      const r = await reader(id.slice(i + 1));
      out.set(id, r.ok ? { fp: id.startsWith('pr:') ? `${r.fingerprint}:${authorToken(r.headAuthor ?? '')}` : r.fingerprint, eventAt: typeof r.eventAt === 'number' ? r.eventAt : null } : { fp: null, eventAt: null });
    } catch { out.set(id, { fp: null, eventAt: null }); } // @silent-fallback-ok: a failed read has no fingerprint (no baseline, chain-order-unknown)
  }
  return out;
}

function report(what: string, reason: string, impact: string): void {
  try { DegradationReporter.getInstance().report({ feature: 'ProjectMomentum.capture', primary: 'Turn-end capture and stall wakes', fallback: what, reason: reason.slice(0, 300), impact }); } catch { /* @silent-fallback-ok: reporting must never break the timer */ }
}

export function buildCaptureRuntime(d: CaptureRuntimeDeps): { capture: MomentumCaptureService; wake: MomentumWakeService; queue: MomentumTurnEndQueue; freshAt: (key: string) => number | null; codex: { poll: () => number; stop: () => void } | null; applyWakeRequest: (key: string, plan: WakeRequestPlan) => { outcome: string }; leasePass: () => Promise<void>; stop: () => void } {
  const queue = new MomentumTurnEndQueue(path.join(d.stateDir, 'project-momentum', 'turn-ends'));
  if (d.subscribeStop) {
    d.subscribeStop((payload) => {
      try {
        if (!d.enabled()) return;
        const tmux = typeof payload.instar_session === 'string' ? payload.instar_session : null;
        if (!tmux) return;
        const sid = typeof payload.instar_session_id === 'string' ? payload.instar_session_id : '';
        const s = d.runningSessions().find((x) => x.tmuxSession === tmux);
        // The event must come from the name's CURRENT incarnation (a delayed event from an earlier session reusing the name is dropped).
        if (!s || !sid || s.id !== sid || typeof s.telegramTopicId !== 'number' || s.telegramTopicId <= 0) return;
        const at = Date.now();
        const key = `telegram:${s.telegramTopicId}`;
        // s10 §2: the transcript scan goes into the queue line BEFORE the transcript cursor commits.
        let enrich: ReturnType<NonNullable<CaptureRuntimeDeps['s10']>['claudeStop']> = null;
        try { enrich = d.s10 ? d.s10.claudeStop(key, tmux, payload, at) : null; } catch { enrich = null; } // @silent-fallback-ok: an unscannable Stop is captured the S7 way (its receipt reads unknown at assessment)
        const id = queue.append({
          conversationKey: key, tmuxSession: tmux, framework: s.framework ?? 'unknown', at,
          lastMessage: typeof payload.last_assistant_message === 'string' ? payload.last_assistant_message : null,
          claudeSessionId: typeof payload.session_id === 'string' ? payload.session_id : null,
          ...(enrich ? { ...enrich.fields, instarSessionId: sid } : {}),
        });
        if (id && enrich) enrich.commit();
      } catch { /* @silent-fallback-ok: a missed turn end is picked up by the next one or the stopgap; the hook path must never throw */ }
    });
  }
  const capture = new MomentumCaptureService({
    assessmentUnion: d.unread?.union,
    assessmentLetters: d.assessmentLetters,
    canSendAssessment: () => d.holdsLease(),
    enabled: d.enabled,
    isOwnerPaused: d.isOwnerPaused,
    readUnion: d.union,
    write: d.write,
    readFingerprints: (ids) => captureFingerprints(d.readers, ids),
    stepMarks: d.stepMarks,
    scrub: d.scrub,
    ownLogins: d.ownLogins,
    checkpointRef: d.checkpointRef,
    linkedProgressAttempt: d.linkedProgressAttempt,
    recordLinkedProgress: d.recordLinkedProgress,
    cosActivity: d.cosActivity,
    ...(d.resourceRefsFor ? { resourceRefsFor: d.resourceRefsFor } : {}),
    ...(d.resourceRefsGate ? { resourceRefsGate: d.resourceRefsGate } : {}),
    ...(d.s10 ? { s10: d.s10.captureDeps } : {}),
    onSkipped: (e, n) => report('turn-end skipped', `a turn end for ${e.conversationKey} could not be recorded after ${n} tries`, 'This project is assessed at its next turn end or re-assessment instead.'),
    intervalMs: d.intervalMs,
  }, queue);
  const wake = new MomentumWakeService({
    linkedProgressAttempt: d.linkedProgressAttempt,
    sessionWorking: d.sessionWorkState ? async (key: string) => {
      const m = /^telegram:(\d+)$/.exec(key);
      const s = m ? d.runningSessions().find((x) => x.telegramTopicId === Number(m[1])) : undefined;
      if (!s) return null;
      const ws = await d.sessionWorkState!(s.tmuxSession);
      return ws === 'working' ? true : ws === 'idle' ? false : null;
    } : undefined,
    enabled: d.enabled,
    holdsLease: d.holdsLease,
    readUnion: d.union,
    write: d.write,
    claim: d.cosClaim ?? (async () => ({ outcome: 'disabled', reason: 'chief-of-staff-unavailable' })),
    isOwnerPaused: d.isOwnerPaused,
    isParked: d.isParked,
    reassess: (k) => capture.reassess(k),
    retryHeld: d.retryHeld,
    nextActionAllowedAt: d.nextActionAllowedAt,
    intervalMs: d.intervalMs,
    ...(d.s10 ? { s10: d.s10.wake } : {}),
  });
  if (d.s10) { d.s10.bindQueue((k) => queue.pendingFor(k)); d.s10.bindTickOne((k) => wake.tickOne(k)); }
  const drainTimer = setInterval(() => { capture.drain().catch((err) => report('drain failed', String((err as Error)?.message ?? err), 'Turn ends wait in the queue for the next drain.')); }, 30_000); // report() forwards to DegradationReporter (ProjectMomentum.capture)
  drainTimer.unref?.();
  /** Every machine, with or without the lease, notes which of the projects it has part in it cannot read. It only notes. */
  const noteUnread = (): void => {
    const u = d.unread;
    const read = u?.union();
    if (!u || !read?.complete) return;
    const running = new Set(d.runningSessions().map((s) => `telegram:${s.telegramTopicId}`));
    const mine = [...new Set(read.entries.filter((e) => e.data.recordType === 'milestone-node').map((e) => String(e.data.conversationKey)))].filter((k) => {
      let owner: string | null = null;
      try { owner = u.ownerOf(k); } catch { owner = null; } // @silent-fallback-ok: an unreadable owner is an unresolved one; the running session decides
      return owner !== null ? owner === d.machineId : running.has(k);
    });
    if (!mine.length) return;
    const readable = u.readable(mine);
    for (const k of mine) {
      const body = unreadNote(unreadTimes(read.entries, k), readable.has(k), Date.now());
      if (body) d.write({ type: 'momentum-state', conversationKey: k, keyParts: ['unread'], body: { ...body } });
    }
  };
  // The lease holder's due-assessment pass (§6): projects whose next assessment is due get re-assessed, then the wakes run.
  const leasePass = async (): Promise<void> => {
      if (!d.enabled()) return;
      try { noteUnread(); } catch (err) { report('unread projects not noted', String((err as Error)?.message ?? err), 'They are looked at again at the next pass.'); } // report() forwards to DegradationReporter (ProjectMomentum.capture)
      if (!d.holdsLease()) return;
      let complete = true;
      for (const k of capture.dueKeys().slice(0, 50)) { if (!(await capture.reassess(k))) complete = false; }
      if ((await wake.tick()) === null) complete = false;
      for (const entry of d.passEntries?.() ?? []) {
        try { await entry.run(); } catch (err) { report(`${entry.name} pass entry failed`, String((err as Error)?.message ?? err), `${entry.name} runs again at the next pass.`); } // report() forwards to DegradationReporter (ProjectMomentum.capture)
      }
      // The lease holder's heartbeat (§5.3): the stopgap resumes waking enrolled projects when it goes missing.
      d.write({ type: 'momentum-state', conversationKey: MOMENTUM_AGENT_KEY, keyParts: ['heartbeat'], body: { kind: 'heartbeat', at: new Date().toISOString(), passComplete: complete, ...(d.machineId ? { machine: d.machineId } : {}) } });
  };
  const wakeTimer = setInterval(() => {
    leasePass().catch((err) => report('wake pass failed', String((err as Error)?.message ?? err), 'Stall wakes resume at the next pass.')); // report() forwards to DegradationReporter (ProjectMomentum.capture)
  }, d.intervalMs);
  wakeTimer.unref?.();
  const freshAt = (key: string): number | null => {
    if (!d.enabled()) return null; // with Momentum off, its records never loosen the Chief of Staff gate
    const r = d.union();
    if (!r.complete) return null;
    const f = latestFreshness(r.entries, key);
    return typeof f?.at === 'number' ? f.at : null;
  };
  const codex = d.latestRolloutPath
    ? startCodexCapture({ stateDir: d.stateDir, enabled: d.enabled, queue, runningSessions: d.runningSessions, latestRolloutPath: d.latestRolloutPath, ...(d.s10 ? { noteRollout: d.s10.noteRollout, ...(d.s10.noteRolloutUnavailable ? { noteRolloutUnavailable: d.s10.noteRolloutUnavailable } : {}) } : {}) })
    : null;
  /**
   * Apply a stopgap wake request the bridge planned (§5.3). Every record is minted here, never taken from the client.
   * - use-episode: nothing to write; the wake pass sends the episode's wake under its usual brakes.
   * - open-episode: the stall rule held, so the episode is opened for the wake pass.
   * - already-woken: the stopgap woke the session directly. An open intent not yet sent is recorded as sent by the
   *   stopgap; one already sent stays as it is; otherwise a new attempt is recorded as sent. Its check-back follows.
   * - deliver: the route sends this attempt itself. Held as minted before the send, so a lost answer, a failed record or a
   *   restart can't send it twice; then sent, or declined when nothing went out (made again, no attempt spent, no hold).
   */
  const applyWakeRequest = (key: string, plan: WakeRequestPlan): { outcome: string } => {
    if (plan.action === 'refused') return { outcome: 'refused' };
    if (!d.linkedProgressAttempt?.(key)) return { outcome: 'unknown' };
    const r = d.union();
    if (!r.complete) return { outcome: 'union-incomplete' };
    // §4.2: an owner-paused project gets no stop-record and no wake from this route either (unreadable = paused).
    let paused = true;
    try { paused = d.isOwnerPaused(key); } catch { paused = true; }
    if (paused) return { outcome: 'owner-paused' };
    if (plan.action === 'use-episode') {
      // Momentum has spent this episode's attempts: say so, so the stopgap's own ladder (one wake, one retry, the
      // Chief of Staff alarm) takes the project instead of it going quiet.
      const last = latestWake(r.entries, key, plan.episode.episodeKey);
      const spent = !!last && last.attempt >= MAX_WAKE_ATTEMPTS && last.state !== 'sent' && last.state !== 'minted' && last.state !== 'declined';
      return { outcome: spent ? 'attempts-spent' : 'noop' };
    }
    if (plan.action === 'deliver') {
      const at = Date.now(); const id = wakeIntentId(plan.episode.episodeKey, plan.attempt);
      const outcome = plan.phase === 'sent' ? { state: 'sent', reason: 'stopgap-direct', sentAt: at } : plan.phase === 'not-sent' ? { state: 'declined', reason: 'stopgap-not-sent', refusedAt: 0 } : { state: 'minted', reason: 'stopgap-direct' };
      return d.write({ type: 'wake-intent', conversationKey: key, keyParts: ['wake', id], body: { id, episodeKey: plan.episode.episodeKey, conversationKey: key, attempt: plan.attempt, mintedAt: at, checkBackAt: at + d.intervalMs, ...outcome } });
    }
    const isNew = plan.action === 'open-episode' || !r.entries.some((e) => e.data.recordType === 'stop-record' && (e.data.body as { episodeKey?: string } | undefined)?.episodeKey === plan.episode.episodeKey);
    if (isNew) {
      const w = d.write({ type: 'stop-record', conversationKey: key, keyParts: ['stop', plan.episode.episodeKey], body: { ...plan.episode, excerpt: null, checkpointRef: null } });
      if (w.outcome !== 'emitted') return w;
    }
    if (plan.action === 'open-episode') return { outcome: 'emitted' };
    const now = Date.now();
    const prior = latestWake(r.entries, key, plan.episode.episodeKey);
    // Momentum's own wake sent and not yet checked back, or minted moments ago (the wake pass may be inside its claim
    // right now). The stopgap's own earlier direct wake doesn't block its retry: that is a new attempt.
    const momentumOwn = prior && prior.reason !== 'stopgap-direct';
    const unconfirmed = prior?.state === 'minted' && typeof prior.reason === 'string' && prior.reason.startsWith('claim-unconfirmed') && now < prior.checkBackAt;
    if (prior && momentumOwn && (prior.state === 'sent' || unconfirmed || (prior.state === 'minted' && now - prior.mintedAt < d.intervalMs))) return { outcome: 'already-sent' };
    const attempt = prior && prior.state === 'minted' ? prior.attempt : (prior?.attempt ?? 0) + 1;
    return d.write({ type: 'wake-intent', conversationKey: key, keyParts: ['wake', wakeIntentId(plan.episode.episodeKey, attempt)], body: {
      id: wakeIntentId(plan.episode.episodeKey, attempt), episodeKey: plan.episode.episodeKey, conversationKey: key, attempt,
      mintedAt: prior?.mintedAt ?? now, sentAt: now, checkBackAt: now + d.intervalMs, state: 'sent', reason: 'stopgap-direct',
    } });
  };
  return { capture, wake, queue, freshAt, codex, applyWakeRequest, leasePass, stop: () => { clearInterval(drainTimer); clearInterval(wakeTimer); codex?.stop(); } };
}
