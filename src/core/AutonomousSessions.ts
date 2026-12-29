/**
 * AutonomousSessions — multi-session autonomy control surface.
 *
 * Each autonomous job has its own state file at
 * `<stateDir>/autonomous/<topicId>.local.md`. A legacy single-file job at
 * `<stateDir>/autonomous-state.local.md` is also recognized for back-compat.
 *
 * This module is the read/control layer over those files: list active jobs,
 * enforce the concurrency cap + quota at start, and stop jobs (all or one).
 * The stop hook (`autonomous-stop-hook.sh`) is the per-session enforcer; this
 * module is what the server routes, the start path, and the stop-everything
 * path call. It never traps a session itself — it only reports and clears state.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { JobPriority } from './types.js';
import { DegradationReporter } from '../monitoring/DegradationReporter.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';

/** Default concurrent autonomous-job cap when config doesn't specify one. */
export const DEFAULT_MAX_CONCURRENT_AUTONOMOUS = 5;

export interface AutonomousJobSummary {
  topic: string | null;        // null for a legacy single-file job
  file: string;
  active: boolean;
  paused: boolean;
  goal: string | null;
  iteration: number | null;
  startedAt: string | null;
  /** duration_seconds front-matter field; null when absent/unparseable (unbounded run). */
  durationSeconds: number | null;
  reportChannel: string | null;
  /** Non-active admission carrier state. Never contributes to `active`. */
  preparationState: 'preparing' | 'recovering' | 'promoted' | 'terminal' | null;
}

function autonomousDir(stateDir: string): string {
  return path.join(stateDir, 'autonomous');
}
function legacyFile(stateDir: string): string {
  return path.join(stateDir, 'autonomous-state.local.md');
}

/** Pipefail-safe single-field read from a state file's frontmatter. */
function readField(content: string, key: string): string | null {
  const m = content.match(new RegExp(`^${key}:\\s*"?([^"\\n]*)"?\\s*$`, 'm'));
  return m ? m[1].trim() : null;
}

function summarize(file: string, topicFromName: string | null): AutonomousJobSummary | null {
  let content: string;
  try {
    content = fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
  const iterRaw = readField(content, 'iteration');
  const durRaw = readField(content, 'duration_seconds');
  const preparationRaw = readField(content, 'preparation_state');
  const preparationState = preparationRaw && ['preparing', 'recovering', 'promoted', 'terminal'].includes(preparationRaw)
    ? preparationRaw as AutonomousJobSummary['preparationState']
    : null;
  return {
    topic: readField(content, 'report_topic') || topicFromName,
    file,
    active: readField(content, 'active') === 'true',
    paused: readField(content, 'paused') === 'true',
    goal: readField(content, 'goal'),
    iteration: iterRaw && /^\d+$/.test(iterRaw) ? parseInt(iterRaw, 10) : null,
    startedAt: readField(content, 'started_at'),
    durationSeconds: durRaw && /^\d+$/.test(durRaw) ? parseInt(durRaw, 10) : null,
    reportChannel: readField(content, 'report_channel'),
    preparationState,
  };
}

/**
 * Persist a truthful non-active preparation marker on an existing autonomous
 * record. Preparing/recovering is refused while `active:true`; promotion is a
 * handoff marker and may only be written after another authority activated the
 * run. The marker itself never changes `active`.
 */
export function setAutonomousPreparationState(
  stateDir: string,
  topic: string,
  target: 'preparing' | 'recovering' | 'promoted' | 'terminal',
): boolean {
  const file = path.join(autonomousDir(stateDir), `${topic}.local.md`);
  let content: string;
  try { content = fs.readFileSync(file, 'utf8'); } catch {
    // @silent-fallback-ok — false is the explicit refusal result for a missing or unreadable carrier.
    return false;
  }
  const active = readField(content, 'active') === 'true';
  if ((target === 'preparing' || target === 'recovering' || target === 'terminal') && active) return false;
  if (target === 'promoted' && !active) return false;
  const line = `preparation_state: "${target}"`;
  const next = /^preparation_state:/m.test(content)
    ? content.replace(/^preparation_state:.*$/m, line)
    : content.replace(/^active:.*$/m, (match) => `${match}\n${line}`);
  if (next === content) return readField(content, 'preparation_state') === target;
  try {
    SafeFsExecutor.atomicWriteFileSync(file, next, { operation: 'AutonomousSessions.setPreparationState', mode: 0o600 });
    return true;
  } catch {
    // @silent-fallback-ok — the caller receives false; no preparation transition is claimed.
    return false;
  }
}

/** The goal text as the run's file holds it: one line, without double quotes. */
export function autonomousConditionText(text: string): string {
  return text.replace(/"/g, "'").replace(/\\/g, '/').replace(/\s+/g, ' ').trim();
}

/** Write a changed goal into the run's file, so that the session reads the new one at its next step. */
export function setAutonomousCondition(stateDir: string, topic: string, condition: string): boolean {
  const file = path.join(autonomousDir(stateDir), `${topic}.local.md`);
  try {
    const content = fs.readFileSync(file, 'utf8');
    if (!/^completion_condition:/m.test(content)) return false;
    const next = content.replace(/^completion_condition:.*$/m, () => `completion_condition: "${autonomousConditionText(condition)}"`);
    SafeFsExecutor.atomicWriteFileSync(file, next, { operation: 'AutonomousSessions.setCondition', mode: 0o600 });
    return true;
  } catch {
    // @silent-fallback-ok: the caller says that the file still holds the old goal.
    return false;
  }
}

/** Whether the framework's own /goal loop decides the end of this run (the run's file says so). */
export function autonomousGoalIsNative(stateDir: string, topic: string): boolean {
  try {
    return /^goal_mode:\s*"?native"?\s*$/m.test(fs.readFileSync(path.join(autonomousDir(stateDir), `${topic}.local.md`), 'utf8'));
  } catch {
    // @silent-fallback-ok: no file, no loop of the framework; `runFileUpdated: false` in the answer says it.
    return false;
  }
}

/** All autonomous jobs (per-topic files + a legacy single file if present). */
export function listAutonomousJobs(stateDir: string): AutonomousJobSummary[] {
  const out: AutonomousJobSummary[] = [];
  const dir = autonomousDir(stateDir);
  try {
    for (const name of fs.readdirSync(dir)) {
      if (!name.endsWith('.local.md')) continue;
      const topic = name.replace(/\.local\.md$/, '');
      const s = summarize(path.join(dir, name), topic);
      if (s) out.push(s);
    }
  } catch {
    /* dir absent — no per-topic jobs */
  }
  const legacy = legacyFile(stateDir);
  if (fs.existsSync(legacy)) {
    const s = summarize(legacy, null);
    if (s) out.push(s);
  }
  return out;
}

/** Active (and not paused) autonomous jobs — what counts against the cap. */
export function activeAutonomousJobs(stateDir: string): AutonomousJobSummary[] {
  return listAutonomousJobs(stateDir).filter((j) => j.active && !j.paused);
}

/**
 * The goal of `topic`'s LIVE autonomous run (active, not paused), or null. Used
 * by notify-on-stop to name the run in its stop notice; a file that exists but
 * says `active: false` is not a live run and yields null.
 */
export function liveAutonomousRunGoal(stateDir: string, topic: string | number): string | null {
  const t = String(topic).trim();
  if (!/^[\w-]+$/.test(t)) return null;
  const s = summarize(path.join(autonomousDir(stateDir), `${t}.local.md`), t);
  if (!s || !s.active || s.paused) return null;
  return s.goal || null;
}

/**
 * True when `topic` has a run file that cannot be read. liveAutonomousRunGoal
 * answers null for that as well as for "no run"; a caller that would do less
 * work without a run asks here first.
 */
export function autonomousRunFileUnreadable(stateDir: string, topic: string | number): boolean {
  const t = String(topic).trim();
  if (!/^[\w-]+$/.test(t)) return false;
  try {
    fs.readFileSync(path.join(autonomousDir(stateDir), `${t}.local.md`), 'utf8');
    return false;
  } catch (err) {
    // @silent-fallback-ok — the answer itself says that the file cannot be read; only "no such file" means no run.
    return (err as NodeJS.ErrnoException).code !== 'ENOENT';
  }
}

/**
 * Honest-recycle helper (honest-session-recycle-spec): the ACTIVE autonomous run
 * for `topic` with the seconds remaining on its window — or null when there is no
 * active run for the topic, or its window is already over. This is the single
 * place the run-window remaining is computed, so the recycle copy (and any future
 * caller) agree on "is this an in-flight run, and how long is left?". The reaper's
 * per-session age cap is a SEPARATE, shorter clock; this answers the run clock.
 */
export function autonomousRunRemainingForTopic(
  stateDir: string,
  topic: string | number,
  nowMs: number = Date.now(),
): { active: true; remainingSeconds: number } | null {
  const topicStr = String(topic);
  const job = activeAutonomousJobs(stateDir).find(
    (j) => j.topic != null && String(j.topic) === topicStr,
  );
  if (!job || !job.active || !job.startedAt || !job.durationSeconds) return null;
  const startedMs = new Date(job.startedAt).getTime();
  if (!Number.isFinite(startedMs)) return null;
  const remainingSeconds = Math.max(
    0,
    Math.round(job.durationSeconds - (nowMs - startedMs) / 1000),
  );
  // A run already past its own window is NOT a continuation — the terminal death
  // copy should stand for it.
  if (remainingSeconds <= 0) return null;
  return { active: true, remainingSeconds };
}

/**
 * The ReapGuard's structural-long-work signal (`ReapGuardDeps.buildOrAutonomousActive`).
 * A topic's autonomous / native-goal run counts only while it is ACTIVE and still
 * inside its window — read through `autonomousRunRemainingForTopic`, never from the
 * state file's mtime. A run's file is written once per iteration, so a run waiting
 * at its prompt for more than 30 minutes used to lose KEEP while still active
 * (age-limit kill, 2026-09-30 review). Inactive, paused, expired or absent ⇒ false.
 * A /build run has no window of its own, so its state file keeps the 30-minute
 * freshness rule. Unreadable ⇒ false (the other guards still apply).
 */
export function structuralLongWorkActive(
  stateDir: string,
  topicId: number | null,
  nowMs: number = Date.now(),
): boolean {
  if (topicId != null) {
    try {
      if (autonomousRunRemainingForTopic(stateDir, topicId, nowMs) != null) return true;
    } catch {
      // @silent-fallback-ok — run state unreadable ⇒ no autonomous KEEP; the build check and other guards still run.
    }
  }
  try {
    const buildState = path.join(stateDir, 'state', 'build', 'build-state.json');
    return fs.existsSync(buildState) && (nowMs - fs.statSync(buildState).mtimeMs) < 30 * 60_000;
  } catch {
    // @silent-fallback-ok — build state unreadable ⇒ no build KEEP (unchanged pre-fix behaviour).
    return false;
  }
}

/**
 * Run-state markers the AutonomousProgressHeartbeat reads for its cheap-first
 * predicates (autonomous-progress-heartbeat spec §predicates #2 + #3):
 *   - `movedTo` / `moveSuspendedAt`: a mid-handoff marker (predicate #2 — this
 *     machine must stay silent on a run about to fire from the destination).
 *   - `startedAtMs`: the run's start wall-clock (predicate #3 — destination
 *     warmup elapsed when the run has been active ON THIS MACHINE ≥ one window).
 *
 * Returns null when there is no per-topic run file (the heartbeat already
 * gates on `autonomousRunRemainingForTopic` first; this is a SECOND read of the
 * same file's markers, isolated here so all run-state file-format knowledge
 * stays in this module). Reading fails CLOSED via the caller: a null return on
 * a topic the run-active predicate already passed means the markers couldn't be
 * read → the heartbeat suppresses.
 */
export interface AutonomousRunMarkers {
  /** The target machine of an in-flight move, or null when not mid-move. */
  movedTo: string | null;
  /** Whether a `move_suspended_at` breadcrumb is present (mid-handoff). */
  moveSuspended: boolean;
  /** Explicit stop takes precedence over stale pause or move markers. */
  stopped: boolean;
  stoppedAtMs?: number | null;
  /** started_at parsed to epoch ms, or null when absent/unparseable. */
  startedAtMs: number | null;
  /** Stable run identity shared with the autonomous-run journal scanner. */
  runId: string | null;
}

export function readAutonomousRunMarkers(
  stateDir: string,
  topic: string | number,
): AutonomousRunMarkers | null {
  const f = path.join(autonomousDir(stateDir), `${String(topic)}.local.md`);
  let content: string;
  try {
    content = fs.readFileSync(f, 'utf8');
  } catch {
    // @silent-fallback-ok: a missing/unreadable `<topic>.local.md` is the EXPECTED case
    // (no autonomous run for this topic). null is normal control flow, not degradation —
    // callers (per readAutonomousRunMarkers' contract above) treat "couldn't read markers"
    // as the conservative path (the heartbeat suppresses), so this is fail-safe, not silent.
    return null;
  }
  const stoppedAtMs = Date.parse(readField(content, 'stopped_at') ?? '');
  const movedTo = readField(content, 'moved_to');
  const startedAt = readField(content, 'started_at');
  const startedMs = startedAt ? new Date(startedAt).getTime() : NaN;
  return {
    movedTo: movedTo && movedTo.length > 0 ? movedTo : null,
    moveSuspended: /^move_suspended_at:/m.test(content),
    stopped: /^stopped_at:/m.test(content),
    stoppedAtMs: Number.isFinite(stoppedAtMs) ? stoppedAtMs : null,
    startedAtMs: Number.isFinite(startedMs) ? startedMs : null,
    runId: startedAt && Number.isFinite(startedMs)
      ? autonomousRunId(startedAt, String(topic))
      : null,
  };
}

/** Local run records that still need a user-facing status, including an
 * inactive record suspended for a machine move. A paused record remains
 * reportable until explicitly stopped, even if its original timer elapsed. So does a run whose
 * stop is still to be told (`heldStop`). */
export function reportableAutonomousJobs(stateDir: string, nowMs: number = Date.now(), heldStop: (runId: string) => boolean = () => false): Array<{
  job: AutonomousJobSummary;
  remainingSeconds: number;
  held: boolean;
}> {
  const result: Array<{ job: AutonomousJobSummary; remainingSeconds: number; held: boolean }> = [];
  for (const job of listAutonomousJobs(stateDir)) {
    if (job.topic == null || !job.startedAt) continue;
    const markers = readAutonomousRunMarkers(stateDir, job.topic);
    if (!markers || markers.stopped || !(job.active || markers.moveSuspended)) continue;
    const startedAt = new Date(job.startedAt).getTime();
    if (!Number.isFinite(startedAt)) continue;
    const remainingSeconds = job.durationSeconds == null
      ? 0 : Math.max(0, Math.round(job.durationSeconds - (nowMs - startedAt) / 1000));
    const held = markers.runId !== null && heldStop(markers.runId);
    if (job.durationSeconds != null && remainingSeconds <= 0 && !job.paused && !markers.moveSuspended && !held) continue;
    result.push({ job, remainingSeconds, held });
  }
  return result;
}

export interface CanStartDeps {
  stateDir: string;
  maxConcurrent: number;
  quotaCanStart?: (priority?: JobPriority) => { allowed: boolean; reason: string };
  priority?: JobPriority;
}

export interface CanStartResult {
  allowed: boolean;
  reason: string;
  activeCount: number;
  maxConcurrent: number;
}

/**
 * Decide whether a new autonomous job may start: concurrency cap first
 * (refuse-new at the cap), then quota (refuse-new under budget pressure).
 * Never preempts a running job — that's the pause path, handled elsewhere.
 */
export function canStartAutonomousJob(deps: CanStartDeps): CanStartResult {
  const active = activeAutonomousJobs(deps.stateDir);
  const activeCount = active.length;
  if (activeCount >= deps.maxConcurrent) {
    const topics = active.map((j) => j.topic ?? 'legacy').join(', ');
    return {
      allowed: false,
      activeCount,
      maxConcurrent: deps.maxConcurrent,
      reason: `concurrency cap reached (${activeCount}/${deps.maxConcurrent}); running: ${topics}`,
    };
  }
  if (deps.quotaCanStart) {
    const q = deps.quotaCanStart(deps.priority);
    if (!q.allowed) {
      return { allowed: false, activeCount, maxConcurrent: deps.maxConcurrent, reason: `quota: ${q.reason}` };
    }
  }
  return { allowed: true, activeCount, maxConcurrent: deps.maxConcurrent, reason: 'ok' };
}

/** Stop exactly one topic's job (removes its state file). Returns true if removed. */
/**
 * Minimal journal seam (COHERENCE-JOURNAL-SPEC §3.3): the stop funnels emit
 * `stopped` directly when a handle is threaded by the caller. Callers without
 * the handle still get coverage from the journal scanner's observed-stopped
 * (≤ one scan interval later); op-key dedupe collapses the two.
 */
export interface AutonomousJournalSeam {
  emitAutonomousRun(topic: number, data: { action: 'started' | 'stopped'; runId: string; artifactPaths: string[] }): void;
}

/** The stable runId formula shared by the scanner and the stop funnels. */
export function autonomousRunId(startedAt: string | null, topic: string): string {
  return `${startedAt ?? 'unknown'}:${topic}`;
}

function emitStopped(journal: AutonomousJournalSeam | undefined, stateDir: string, topic: string, file: string): void {
  if (!journal) return;
  try {
    const topicNum = Number(topic);
    if (!Number.isFinite(topicNum)) return;
    // Read startedAt BEFORE the file is removed so the runId matches the
    // scanner's started emit (op-key dedupe depends on the same formula).
    const job = listAutonomousJobs(stateDir).find((j) => j.topic === topic);
    journal.emitAutonomousRun(topicNum, {
      action: 'stopped',
      runId: autonomousRunId(job?.startedAt ?? null, topic),
      artifactPaths: [file],
    });
  } catch { /* @silent-fallback-ok: journal observability must never endanger the observed operation (COHERENCE-JOURNAL-SPEC §3.1) */
    /* observability never endangers the observed */
  }
}

/**
 * WS1.4 (MULTI-MACHINE-SEAMLESSNESS-SPEC): suspend a topic's autonomous run
 * for a CONFIRMED topic move — distinct from stop in exactly one way: the
 * state file SURVIVES so it can ride the working-set carrier to the new
 * owner. Setting `active: false` makes the stop hook release the session at
 * its next turn boundary (the spec's "stops at a turn boundary"); the
 * `moved_to` + `move_suspended_at` markers are the honest breadcrumb for
 * whoever resumes it. The rewrite is ATOMIC (temp + fsync + rename) so the
 * carrier can never ship a half-rewritten file, and the journal `stopped`
 * emit is what re-fires the receiving machine's working-set pull
 * (WorkingSetManifest §3.4 liveSource re-fire).
 *
 * Idempotent: re-suspending an already-suspended file refreshes the markers
 * and returns true; a missing file returns false.
 */
export function suspendAutonomousTopicForMove(
  stateDir: string,
  topic: string,
  targetMachine: string,
  journal?: AutonomousJournalSeam,
): { suspended: boolean; file?: string } {
  const f = path.join(autonomousDir(stateDir), `${topic}.local.md`);
  let content: string;
  try {
    content = fs.readFileSync(f, 'utf8');
  } catch {
    return { suspended: false };
  }
  // Same tolerance as readField (quoted forms included) — the reader and the
  // flip MUST agree on what counts as a live run, or a run the veto saw as
  // live could survive the flip and be reported suspended (second-pass
  // finding, 2026-06-13: silent false success).
  const wasActive = readField(content, 'active') === 'true';
  const alreadyMoveSuspended = /^moved_to:/m.test(content);
  if (!wasActive && !alreadyMoveSuspended) {
    // Nothing to suspend (not live, not a prior move-suspend to refresh) —
    // honest no-op, never a claimed success.
    return { suspended: false };
  }
  const stamp = new Date().toISOString();
  let next = wasActive ? content.replace(/^active:\s*"?true"?\s*$/m, 'active: false') : content;
  if (readField(next, 'active') === 'true') {
    // The flip did not land (an active-line shape the reader accepts but the
    // rewrite does not) — report failure rather than a torn half-suspend.
    return { suspended: false };
  }
  // Refresh-or-insert the move markers (idempotent across re-suspends),
  // anchored to the (now false) active line.
  for (const [key, val] of [
    ['move_suspended_at', `"${stamp}"`],
    ['moved_to', `"${targetMachine}"`],
  ] as const) {
    const line = `${key}: ${val}`;
    next = new RegExp(`^${key}:`, 'm').test(next)
      ? next.replace(new RegExp(`^${key}:.*$`, 'm'), line)
      : next.replace(/^active:.*$/m, (m) => `${m}\n${line}`);
  }
  // Journal the stop ONLY for a genuinely-live run being suspended (a marker
  // refresh re-emits nothing; the scanner's op-key dedupe would collapse it
  // anyway). Before the rewrite, so listAutonomousJobs reads the live file.
  if (wasActive) emitStopped(journal, stateDir, topic, f);
  SafeFsExecutor.atomicWriteFileSync(f, next, { operation: 'AutonomousSessions.suspendForMove' });
  return { suspended: true, file: f };
}

/**
 * Stamp a (move-suspended) run file `interrupted_mid_task: true` — the honest
 * marker that the drain bound forced the close before the session reached a
 * turn boundary (WS1.2). The resuming machine surfaces it so the run knows its
 * final turn may be partial. Idempotent; missing file is a no-op (the drain
 * may have closed a session with no run).
 */
export function markAutonomousInterruptedMidTask(stateDir: string, topic: string): boolean {
  const f = path.join(autonomousDir(stateDir), `${topic}.local.md`);
  let content: string;
  try {
    content = fs.readFileSync(f, 'utf8');
  } catch {
    return false;
  }
  const line = 'interrupted_mid_task: true';
  const next = /^interrupted_mid_task:/m.test(content)
    ? content.replace(/^interrupted_mid_task:.*$/m, line)
    : content.replace(/^active:.*$/m, (m) => `${m}\n${line}`);
  if (next === content) return /^interrupted_mid_task:\s*true\s*$/m.test(content);
  SafeFsExecutor.atomicWriteFileSync(f, next, { operation: 'AutonomousSessions.markInterrupted' });
  return true;
}

function markStoppedPreservingRecord(file: string): boolean {
  let content: string;
  try {
    content = fs.readFileSync(file, 'utf8');
  } catch (err) {
    DegradationReporter.getInstance().report({
      feature: 'AutonomousSessions.stop.preserve.read',
      primary: 'Read autonomous run state before preserving a stopped record',
      fallback: 'Report that the stop record could not be updated and return false to the caller',
      reason: err instanceof Error ? err.message : String(err),
      impact: 'The session stop may still proceed through the caller, but continuity evidence for this run was not marked inactive.',
    });
    return false;
  }
  const stamp = new Date().toISOString();
  let next = /^active:/m.test(content)
    ? content.replace(/^active:.*$/m, 'active: false')
    : `active: false\n${content}`;
  const stoppedAt = `stopped_at: "${stamp}"`;
  next = /^stopped_at:/m.test(next)
    ? next.replace(/^stopped_at:.*$/m, stoppedAt)
    : next.replace(/^active:.*$/m, (m) => `${m}\n${stoppedAt}`);
  if (next === content) return true;
  SafeFsExecutor.atomicWriteFileSync(file, next, { operation: 'AutonomousSessions.markStopped' });
  return true;
}

export function stopAutonomousTopic(stateDir: string, topic: string, journal?: AutonomousJournalSeam): boolean {
  const f = path.join(autonomousDir(stateDir), `${topic}.local.md`);
  if (fs.existsSync(f)) {
    emitStopped(journal, stateDir, topic, f);
    return markStoppedPreservingRecord(f);
  }
  return false;
}
export interface StopAllResult {
  stoppedTopics: string[];
  stoppedLegacy: boolean;
  /** The emergency-stop flag file was written (reaper-open-work-revival-cmt2813 D3 "Responses"). */
  flagWritten: boolean;
}

/** One record could not be saved: it is not named as stopped, the others still stop, and the flag stops this one too. */
function reportUnsavedStop(err: unknown): void {
  DegradationReporter.getInstance().report({
    feature: 'AutonomousSessions.stopAll.record',
    primary: 'Save every run record as inactive when all runs are stopped',
    fallback: 'The other records are saved, and the emergency-stop flag is still written',
    reason: err instanceof Error ? err.message : String(err),
    impact: 'One run record still says active. Its session stands down by the emergency-stop flag.',
  });
}

/**
 * Stop every autonomous job. Preserves per-topic and legacy state files while
 * marking them inactive, and writes the emergency-stop flag so any session whose
 * hook fires before seeing the inactive marker also stands down.
 */
export function stopAllAutonomousJobs(stateDir: string, journal?: AutonomousJournalSeam): StopAllResult {
  const stoppedTopics: string[] = [];
  const dir = autonomousDir(stateDir);
  try {
    for (const name of fs.readdirSync(dir)) {
      if (!name.endsWith('.local.md')) continue;
      const topic = name.replace(/\.local\.md$/, '');
      const file = path.join(dir, name);
      emitStopped(journal, stateDir, topic, file);
      try { if (markStoppedPreservingRecord(file)) stoppedTopics.push(topic); } catch (err) { reportUnsavedStop(err); }
    }
  } catch {
    /* dir absent */
  }
  let stoppedLegacy = false;
  const legacy = legacyFile(stateDir);
  if (fs.existsSync(legacy)) {
    try { stoppedLegacy = markStoppedPreservingRecord(legacy); } catch (err) { reportUnsavedStop(err); }
  }
  let flagWritten = false;
  try {
    fs.writeFileSync(path.join(stateDir, 'autonomous-emergency-stop'), `stopped-all ${new Date().toISOString()}\n`);
    flagWritten = true;
  } catch (err) {
    DegradationReporter.getInstance().report({
      feature: 'AutonomousSessions.stopAll.emergencyFlag',
      primary: 'Write autonomous emergency-stop flag after stopping all recorded runs',
      fallback: 'Continue with preserved inactive run records but without the belt-and-suspenders stop flag',
      reason: err instanceof Error ? err.message : String(err),
      impact: 'Already recorded runs are inactive, but a concurrently exiting session may miss the emergency-stop flag backstop.',
    });
  }
  return { stoppedTopics, stoppedLegacy, flagWritten };
}

/** Pause one topic's job (hook will allow exit until resumed). Returns true if updated. */
export function pauseAutonomousTopic(stateDir: string, topic: string): boolean {
  const f = path.join(autonomousDir(stateDir), `${topic}.local.md`);
  if (!fs.existsSync(f)) return false;
  let content = fs.readFileSync(f, 'utf8');
  if (/^paused:/m.test(content)) {
    content = content.replace(/^paused:.*$/m, 'paused: true');
  } else {
    content = content.replace(/^(active:.*)$/m, '$1\npaused: true');
  }
  fs.writeFileSync(f, content);
  return true;
}
