/**
 * Project Momentum wait-check service core (docs/specs/project-momentum-registry-additions.md §4.2).
 *
 * One pass:
 *   1. Group the open waits by evidence source (one read per source per pass).
 *   2. For each due source, read it. Typed sources with a machine-readable state (pr, ci-run,
 *      queue-booking, test-slot, quota-reading, commitment) use deterministic readers with no model
 *      call. Only a `message-ref`, or evidence with no parseable state, goes to the small model.
 *      Its input is wrapped as untrusted data, and it answers one question: has this changed?
 *   3. Feed results to MomentumWaitSchedule (backoff, breaker, stated retry).
 *   4. Report which waits need the full judge: a source changed, or a recheckAt came due while the
 *      source is healthy. The judge itself is slice S4.
 *
 * Signal only. A cheap check never ends a wait. The one exception is a quota-throttle wait that an
 * authoritative quota reading clears deterministically (§4.2); this core reports that as
 * `quotaClear`, recorded with the reading. Owner-paused projects are skipped entirely.
 * A check writes a record only when its result changes, a couldn't-check streak starts or ends,
 * or a breaker trips or resets.
 */
import type { EvidenceRef, EvidenceType } from './ProjectMomentumRecords.js';
import type { FoldedWait } from './ProjectMomentumFold.js';
import { newSource, applyRead, readDue, judgeAllowed, type SourceState, type WaitCheckConfig, DEFAULT_WAIT_CHECK } from './MomentumWaitSchedule.js';

export type DeterministicEvidenceType = Exclude<EvidenceType, 'message-ref'>;

/** A deterministic reading of one source. `fingerprint` changes exactly when the state does. */
export type SourceReading =
  | { ok: true; fingerprint: string; state: string; statedRetryAt?: number | null; quotaUsable?: boolean; terminal?: boolean; closedAt?: string; headAuthor?: string; /** s10 §7.2: the source's own event time for its current state (a commit's committed time, a PR's merge time, a run's completion time), ms; absent when the source gives none. */ eventAt?: number }
  | { ok: false; reason: string; statedRetryAt?: number | null };

export interface EvidenceReaders {
  /** Deterministic readers keyed by evidence type. A missing reader means couldn't-check, never a guess. */
  deterministic: Partial<Record<DeterministicEvidenceType, (ref: string) => Promise<SourceReading>>>;
  /** The small-model check for a message-ref: has the referenced exchange changed since `lastFingerprint`? */
  smallModel?: (input: { ref: string; conversationKey: string; lastFingerprint: string | null }) => Promise<SourceReading>;
}

export interface WaitCheckInput {
  conversationKey: string;
  waits: ReadonlyArray<FoldedWait>;
  ownerPaused: boolean;
}

export interface WaitCheckOutcome {
  conversationKey: string;
  waitId: string;
  /** The judge should look now: evidence changed, or a recheck came due on a healthy source. */
  judgeNow: boolean;
  /** Deterministic clearance for a quota-throttle wait (no judge call needed). */
  quotaClear: boolean;
  /** The wait's sources could not be checked this pass (and why). */
  couldNotCheck: string[];
  /** Sources that were due but cut by the pass bound (not a failure; read next pass). */
  notReadThisPass: string[];
  /** Whether a record should be written this pass (state changed). */
  record: boolean;
}

/**
 * A source id. A message-ref is scoped to its project, because what it means (and who may read it)
 * depends on the project's own audience and objective; two projects never share one.
 */
export function sourceId(e: EvidenceRef, conversationKey: string): string {
  return e.type === 'message-ref' ? `${conversationKey}|${e.type}:${e.ref}` : `${e.type}:${e.ref}`;
}

export interface WaitCheckState {
  sources: Map<string, SourceState>;
  /** Last fingerprint seen per source. */
  fingerprints: Map<string, string>;
  /** Last couldNotCheck status per wait, to write only on change. */
  waitStatus: Map<string, string>;
  /** Last readable state per source, and when it last changed: what the judge is shown (S4). */
  states: Map<string, { state: string; changedAt: number | null }>;
}

export function newWaitCheckState(): WaitCheckState {
  return { sources: new Map(), fingerprints: new Map(), waitStatus: new Map(), states: new Map() };
}

export async function runWaitCheckPass(args: {
  projects: ReadonlyArray<WaitCheckInput>;
  readers: EvidenceReaders;
  state: WaitCheckState;
  now: number;
  cfg?: WaitCheckConfig;
  /** Upper bound on sources read this pass (from the budget); most urgent first. */
  maxSources?: number;
}): Promise<{ outcomes: WaitCheckOutcome[]; outageNotes: string[]; reads: Map<string, { ok: boolean; reason?: string }> }> {
  const cfg = args.cfg ?? DEFAULT_WAIT_CHECK;
  const now = args.now;
  const outageNotes: string[] = [];

  // 1. Group by source. The earliest review deadline among a source's waits caps its backoff.
  const bySource = new Map<string, { ev: EvidenceRef; key: string; waits: Array<{ key: string; wait: FoldedWait }>; earliest: number | null }>();
  for (const p of args.projects) {
    if (p.ownerPaused) continue; // owner pause: no checks at all (§4.2)
    for (const w of p.waits) {
      for (const ev of w.evidence) {
        const id = sourceId(ev, p.conversationKey);
        // The sooner of the judge's recheck time and the writer's review deadline (§4.2: a tripped source gets one
        // probe read when a dependent wait's recheckAt comes due).
        const rd = Date.parse(w.reviewDeadline);
        const rc = w.standing?.recheckAt ? Date.parse(w.standing.recheckAt) : NaN;
        const due = Number.isFinite(rc) && (!Number.isFinite(rd) || rc < rd) ? rc : rd;
        const g = bySource.get(id) ?? { ev, key: p.conversationKey, waits: [], earliest: null };
        g.waits.push({ key: p.conversationKey, wait: w });
        if (Number.isFinite(due)) g.earliest = g.earliest === null ? due : Math.min(g.earliest, due);
        bySource.set(id, g);
      }
    }
  }

  // Prune state for sources and waits no longer present (closed waits, removed evidence).
  for (const id of [...args.state.sources.keys()]) if (!bySource.has(id)) { args.state.sources.delete(id); args.state.fingerprints.delete(id); args.state.states.delete(id); }
  const liveWaitKeys = new Set(args.projects.flatMap((p) => p.waits.map((w) => `${p.conversationKey}\u0000${w.waitId}`)));
  for (const k of [...args.state.waitStatus.keys()]) if (!liveWaitKeys.has(k)) args.state.waitStatus.delete(k);

  // 2. Decide which sources are due, most urgent (earliest deadline) first, within the pass bound.
  const due: Array<{ id: string; mode: 'read' | 'probe' }> = [];
  for (const [id, g] of bySource) {
    const s = args.state.sources.get(id) ?? newSource(id, now);
    args.state.sources.set(id, s);
    const d = readDue(s, now, g.earliest);
    if (d.due) due.push({ id, mode: d.mode });
  }
  due.sort((a, b) => (bySource.get(a.id)!.earliest ?? Infinity) - (bySource.get(b.id)!.earliest ?? Infinity));
  const reading = args.maxSources !== undefined ? due.slice(0, Math.max(0, args.maxSources)) : due;
  const cutByBound = new Set(due.slice(reading.length).map((d) => d.id));

  // 3. Read and apply.
  const changed = new Set<string>();
  const quotaUsable = new Set<string>();
  const failedNow = new Set<string>();
  // Every source read this pass and how it went (s12 §5: the lease holder's `source-probe` records come from these).
  const reads = new Map<string, { ok: boolean; reason?: string }>();
  for (const { id } of reading) {
    const g = bySource.get(id)!;
    let r: SourceReading;
    try {
      if (g.ev.type === 'message-ref') {
        r = args.readers.smallModel ? await args.readers.smallModel({ ref: g.ev.ref, conversationKey: g.key, lastFingerprint: args.state.fingerprints.get(id) ?? null }) : { ok: false, reason: 'no-small-model' };
      } else {
        const reader = args.readers.deterministic[g.ev.type];
        r = reader ? await reader(g.ev.ref) : { ok: false, reason: `no-reader:${g.ev.type}` };
      }
    } catch (e) {
      r = { ok: false, reason: `reader-error:${(e as Error).message ?? 'unknown'}`.slice(0, 120) };
    }
    const s = args.state.sources.get(id)!;
    reads.set(id, r.ok ? { ok: true } : { ok: false, reason: r.reason });
    if (r.ok) {
      const prev = args.state.fingerprints.get(id);
      if (prev !== undefined && prev !== r.fingerprint) changed.add(id);
      // First read since start or a lease move: there is no baseline, so a source already in a
      // terminal state (merged, finished, resolved, usable) may have changed while nobody looked.
      if (prev === undefined && r.terminal) changed.add(id);
      args.state.fingerprints.set(id, r.fingerprint);
      args.state.states.set(id, { state: r.state, changedAt: changed.has(id) ? now : (args.state.states.get(id)?.changedAt ?? null) });
      if (r.quotaUsable) quotaUsable.add(id);
      args.state.sources.set(id, applyRead(s, { kind: 'ok' }, now, g.earliest, cfg).state);
    } else {
      failedNow.add(id);
      const res = applyRead(s, { kind: 'failed', statedRetryAt: r.statedRetryAt ?? null }, now, g.earliest, cfg);
      args.state.sources.set(id, res.state);
      if (res.noteOutage) outageNotes.push(`${id}: ${r.reason}`);
    }
  }

  // 4. Per-wait outcomes.
  const outcomes: WaitCheckOutcome[] = [];
  for (const p of args.projects) {
    if (p.ownerPaused) continue;
    for (const w of p.waits) {
      const ids = w.evidence.map((e) => sourceId(e, p.conversationKey));
      const couldNotCheck = ids.filter((id) => failedNow.has(id) || args.state.sources.get(id)?.breakerOpen);
      const anyChanged = ids.some((id) => changed.has(id));
      const deadlinePassed = Number.isFinite(Date.parse(w.reviewDeadline)) && now >= Date.parse(w.reviewDeadline);
      const healthy = ids.every((id) => { const s = args.state.sources.get(id); return !s || judgeAllowed(s, now); });
      const quotaClear = w.reason === 'quota-throttle' && w.evidence.some((e) => e.type === 'quota-reading' && quotaUsable.has(sourceId(e, p.conversationKey)));
      const notReadThisPass = ids.filter((id) => cutByBound.has(id));
      const judgeNow = !quotaClear && healthy && (anyChanged || deadlinePassed || ids.length === 0);
      const statusKey = `${p.conversationKey}\u0000${w.waitId}`;
      const status = `${couldNotCheck.length ? 'cnc' : 'ok'}|${anyChanged ? 'changed' : ''}|${quotaClear ? 'qc' : ''}`;
      const record = args.state.waitStatus.get(statusKey) !== status && (couldNotCheck.length > 0 || anyChanged || quotaClear || args.state.waitStatus.has(statusKey));
      args.state.waitStatus.set(statusKey, status);
      outcomes.push({ conversationKey: p.conversationKey, waitId: w.waitId, judgeNow, quotaClear, couldNotCheck, notReadThisPass, record });
    }
  }
  return { outcomes, outageNotes, reads };
}
