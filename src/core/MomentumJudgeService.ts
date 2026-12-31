/**
 * The Project Momentum judge dispatch (docs/specs/project-momentum-registry-additions.md §5).
 *
 * Runs on the lease holder after each wait-check pass. For each wait the pass flagged (`judgeNow`),
 * or a new wait that never had a first look, it asks the wait-judgment entry point and writes a
 * `wait-judgment` record (writerRole `judge`). A quota wait the pass cleared deterministically is
 * written with all its nodes released and the reading recorded, with no model call.
 * For each active node with no accepted check for its current acceptance hash, it asks once whether
 * the check proves the result (`done-judgment`, kind `accept-check`). For each node with a
 * server-written check result newer than its last done judgment, it asks done-judgment.
 *
 * Every judge call goes through the spend ledger ('momentum-judge') and the metered queue; its
 * outcome feeds the outage recorder, whose state is written as a `momentum-state` record so the
 * outage is server-recorded and survives a lease move. A tripped tripwire puts that judgment type
 * on its fixed default: waits are kept, nodes are not marked done, and no call is made.
 *
 * In this slice the records are signals. Acting on them (waking, ending, marking done in the view
 * consumers read) is S6's.
 */
import { createHash } from 'node:crypto';
import type { MomentumUnionRead } from './ProjectMomentumUnion.js';
import { foldProjectMomentum } from './ProjectMomentumFold.js';
import { completeMetricRule, buildWaitJudgmentPrompt, parseWaitJudgment, buildAcceptCheckPrompt, parseAcceptCheck, buildDoneJudgmentPrompt, parseDoneJudgment, buildDropJudgmentPrompt, neutralWaitLine, type Disposition } from './MomentumJudgment.js';
import { MomentumOutageRecorder, classifyJudgeError, type OutageSnapshot } from './MomentumOutageRecorder.js';
import type { WaitCheckOutcome } from './MomentumWaitCheck.js';
import type { MomentumSpendLedger } from './MomentumSpendLedger.js';
import type { TripwireState } from './MomentumSelfJudge.js';
import { MOMENTUM_AGENT_KEY } from './ProjectMomentumRecords.js';
import { judgmentsFor } from './MomentumJudgmentFold.js';
import { BUDGET_SKIP_REASON } from './MomentumWaitStates.js';
import type { FoldedWait } from './ProjectMomentumFold.js';
import type { WaitJudgmentAnswers, InventoryProvenance } from './ProjectMomentumRecords.js';
import { relevantItems, itemName, presenceDigest, inventoryPromptLines, INVENTORY_PROMPT_VERSION, type InventorySnapshot } from './MomentumHeldAccess.js';
import { fixRecheckMs } from './MomentumOwnerFix.js';

/** The probe sent while an outage is open: the smallest call that proves the judge answers. */
export const JUDGE_PROBE_PROMPT = 'Reply with exactly this JSON and nothing else: {"verdict":"accepted","reason":"probe"}';

export const WAIT_JUDGMENT_MAX_CENTS = 3;
export const DONE_JUDGMENT_MAX_CENTS = 5;
/** Unreadable-evidence couldn't-checks in a row before the judge rules on the wait's objective alone. */
export const UNREADABLE_LOOKS_BEFORE_OBJECTIVE_ONLY = 3;
/** An objective-only ruling is provisional: it is re-asked (and its source probed) this soon, so it never stands on no evidence. */
export const OBJECTIVE_ONLY_RECHECK_MS = 60 * 60_000;
/** How soon another objective-only look may follow one on the same wait revision. */
export const OBJECTIVE_ONLY_REPEAT_MS = 24 * 3_600_000;
/** s12 §4: the couldn't-check reason a budget skip records ("not rechecked (budget)"); it never counts toward §5. */
export { BUDGET_SKIP_REASON };

export interface JudgeRecord { type: 'wait-judgment' | 'done-judgment' | 'momentum-state'; conversationKey: string; recordKeyParts: string[]; body: Record<string, unknown> }

export interface MomentumJudgeServiceDeps {
  enabled: () => boolean;
  holdsLease: () => boolean;
  readUnion: () => MomentumUnionRead;
  /** The latest wait-check pass, or null. */
  lastPass: () => { outcomes: WaitCheckOutcome[]; lastPassComplete: boolean | null; lastPassAt: number | null } | null;
  /** Server-resolved evidence states for a wait, keyed by source id. */
  evidenceFor: (conversationKey: string, evidence: ReadonlyArray<{ type: string; ref: string }>) => Array<{ type: string; ref: string; state: string | null; changedSinceLastLook: boolean; fingerprint?: string; readAttempted?: boolean }>;
  judge: ((prompt: string, kind: 'wait' | 'accept' | 'done' | 'drop' | 'probe') => Promise<string>) | null;
  /** A verdict released a node (§4.3): the project is re-assessed, and woken through the normal path if it then stalls. */
  onNodeReleased?: (conversationKey: string, candidates: string[]) => void;
  spend: Pick<MomentumSpendLedger, 'reserve' | 'charge'> & Partial<Pick<MomentumSpendLedger, 'blockId' | 'settle' | 'nextAllowanceAt'>> | null;
  write: (r: JudgeRecord) => { outcome: string };
  tripwire: () => TripwireState;
  outageSnapshot: OutageSnapshot | null;
  now?: () => number;
  maxCallsPerPass?: number;
  intervalMs?: number;
  /**
   * s12 version gate: the budget-skip couldn't-check record (§4) is S12 behaviour, so it is written only while every pool
   * machine advertises `stateSync.projectMomentumS12` (re-read before each write). Absent or false: not written.
   */
  s12GateOpen?: () => boolean;
  /**
   * s12 §0, §3 (S12b). Present only while Project Momentum S12b is wired; each part is used only while the version gate
   * is open, so with the gate closed (or this absent) the prompt, the records and the recheck are exactly the parent's.
   * - `inventory`: this pass's held-access inventory (read once per pass, 10-minute time-to-live), or null (unreadable).
   * - `awayHold`: does an away machine hold this service right now (§0 An away machine)?
   * - `extraEvidence`: evidence the server attaches to a wait (a root-idle look's `resource:<id>` from the turn-end capture).
   * - `episodeOpen`: a fix episode already runs for this wait (this look is its recheck: no further timed recheck).
   */
  s12?: {
    inventory: () => Promise<InventorySnapshot | null>;
    awayHold: (service: string, inventory: InventorySnapshot) => { held: boolean; machines: string[]; expired: string[] };
    extraEvidence?: (conversationKey: string, w: FoldedWait) => Array<{ type: string; ref: string }>;
    episodeOpen?: (conversationKey: string, w: FoldedWait) => boolean;
  };
  /**
   * The S12b gate (every pool machine advertises `stateSync.projectMomentumS12b` too). The `s12` additions (inventory,
   * floors, provenance, dropped answers, the fix recheck) are used only while it is open; closed, the judge behaves
   * exactly as the S12a build. Absent: closed.
   */
  s12bGateOpen?: () => boolean;
  /** Called once at the end of every pass that ran (S12b acts on the answers in the same pass). Never fails the pass. */
  afterPass?: () => void | Promise<void>;
  /**
   * S11 §8 (the tree check): nodes whose done judgments are suspended by an open purpose-tree mismatch, in dispatch mode
   * only (always empty in observe mode). Absent: nothing is suspended. Unreadable: nothing is suspended (the judge's
   * normal behaviour, never a stuck node).
   */
  purposeSuspended?: (conversationKey: string) => ReadonlySet<string>;
  publicationOnly?: (key: string, nodeId: string) => boolean | null;
  readDocument?: (key: string, spec: string) => import('./MomentumWaitCheck.js').SourceReading;
  metricDefinition?: (n: { conversationKey: string; nodeId: string; spec: string }) => string | null;
  /** The evidence a `metric-reached` check has now, as the result's `artifactHash`; null when it doesn't hold. Absent: null. */
  metricEvidence?: (n: { conversationKey: string; nodeId: string; spec: string }) => string | null;
}

export interface JudgePassResult { judged: number; couldNotCheck: number; skipped: Array<{ what: string; why: string; nextLookAt?: string }>; outage: OutageSnapshot }

/** The latest persisted judge-outage state in the union, so an outage survives a restart or lease move. */
/** The newest persisted judge-outage state and when it was written (ms). */
export function latestOutageRecord(entries: ReadonlyArray<{ data: Record<string, unknown> }>): { snapshot: OutageSnapshot; at: number } | null {
  const s = latestOutageSnapshotWithAt(entries);
  return s;
}

function latestOutageSnapshotWithAt(entries: ReadonlyArray<{ data: Record<string, unknown> }>): { snapshot: OutageSnapshot; at: number } | null {
  let best: { snapshot: OutageSnapshot; p: number; l: number; at: number } | null = null;
  for (const e of entries) {
    const d = e.data as { recordType?: string; conversationKey?: string; writerRole?: string; body?: Record<string, unknown>; hlc?: { physical?: number; logical?: number } };
    if (d.recordType !== 'momentum-state' || d.conversationKey !== MOMENTUM_AGENT_KEY || d.writerRole !== 'server' || d.body?.kind !== 'judge-outage') continue;
    const p = d.hlc?.physical ?? 0; const l = d.hlc?.logical ?? 0;
    if (!best || p > best.p || (p === best.p && l > best.l)) {
      const b = d.body;
      const atStr = typeof b.at === 'string' ? b.at : null;
      const at: number = atStr && Number.isFinite(Date.parse(atStr)) ? Date.parse(atStr) : p;
      best = { p, l, at, snapshot: { streak: Number(b.streak) || 0, openSince: typeof b.openSince === 'number' ? b.openSince : null, lastProbeAt: typeof b.lastProbeAt === 'number' ? b.lastProbeAt : null, frozen: b.frozen === true, outageId: Number(b.outageId) || 0 } };
    }
  }
  return best ? { snapshot: best.snapshot, at: best.at } : null;
}

export function latestOutageSnapshot(entries: ReadonlyArray<{ data: Record<string, unknown> }>): OutageSnapshot | null {
  let best: { s: OutageSnapshot; p: number; l: number } | null = null;
  for (const e of entries) {
    const d = e.data as { recordType?: string; conversationKey?: string; body?: Record<string, unknown>; hlc?: { physical?: number; logical?: number } };
    if (d.recordType !== 'momentum-state' || d.conversationKey !== MOMENTUM_AGENT_KEY || d.body?.kind !== 'judge-outage') continue;
    const p = d.hlc?.physical ?? 0; const l = d.hlc?.logical ?? 0;
    if (!best || p > best.p || (p === best.p && l > best.l)) {
      const b = d.body;
      best = { p, l, s: { streak: Number(b.streak) || 0, openSince: typeof b.openSince === 'number' ? b.openSince : null, lastProbeAt: typeof b.lastProbeAt === 'number' ? b.lastProbeAt : null, frozen: b.frozen === true, outageId: Number(b.outageId) || 0 } };
    }
  }
  return best?.s ?? null;
}

/** Server-written check results for one node revision, newest first. */
export function checkResultsFor(entries: ReadonlyArray<{ data: Record<string, unknown> }>, conversationKey: string, nodeId: string): Array<{ acceptanceHash: string; passed: boolean; exitCode: number | null; artifactHash: string | null; recordedAt: string; writerRole: string; physical: number }> {
  const out: Array<{ acceptanceHash: string; passed: boolean; exitCode: number | null; artifactHash: string | null; recordedAt: string; writerRole: string; physical: number }> = [];
  for (const e of entries) {
    const d = e.data as { recordType?: string; conversationKey?: string; writerRole?: string; body?: Record<string, unknown>; hlc?: { physical?: number } };
    if (d.recordType !== 'check-result' || d.conversationKey !== conversationKey || d.body?.nodeId !== nodeId) continue;
    if (d.writerRole !== 'server' && d.writerRole !== 'origin-runner') continue;
    const b = d.body;
    if (typeof b.acceptanceHash !== 'string' || typeof b.passed !== 'boolean') continue;
    if (b.outcome === 'couldnt-check') continue; // a check that could not run is not a result: never read as failed
    out.push({ acceptanceHash: b.acceptanceHash, passed: b.passed, exitCode: typeof b.exitCode === 'number' ? b.exitCode : null, artifactHash: typeof b.artifactHash === 'string' ? b.artifactHash : null, recordedAt: typeof b.recordedAt === 'string' ? b.recordedAt : new Date(d.hlc?.physical ?? 0).toISOString(), writerRole: d.writerRole, physical: d.hlc?.physical ?? 0 });
  }
  return out.sort((a, b) => b.physical - a.physical);
}

/** The judge's rulings for one node and acceptance hash, of one kind, oldest first. `couldnt-check` rulings carry a retry time. */
function evidenceDigest(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

function rulingsFor(entries: ReadonlyArray<{ data: Record<string, unknown> }>, conversationKey: string, nodeId: string, hash: string, kind: 'accept-check' | 'done' | 'drop'): Array<{ verdict: string; at: number; retryAfter: number | null; evidenceFingerprint?: string }> {
  const out: Array<{ verdict: string; at: number; retryAfter: number | null; evidenceFingerprint?: string }> = [];
  for (const e of entries) {
    const d = e.data as { recordType?: string; conversationKey?: string; writerRole?: string; body?: Record<string, unknown>; hlc?: { physical?: number } };
    if (d.recordType !== 'done-judgment' || d.conversationKey !== conversationKey || d.writerRole !== 'judge') continue;
    if (d.body?.kind !== kind || d.body?.nodeId !== nodeId || d.body?.acceptanceHash !== hash) continue;
    const r = typeof d.body.retryAfter === 'string' ? Date.parse(d.body.retryAfter) : NaN;
    out.push({ evidenceFingerprint: typeof d.body.evidenceFingerprint === 'string' ? d.body.evidenceFingerprint : undefined, verdict: String(d.body.verdict), at: d.hlc?.physical ?? 0, retryAfter: Number.isFinite(r) ? r : null });
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Consecutive couldn't-check rulings at the end of a history: the backoff exponent. */
function trailingCouldNotCheck(rs: ReadonlyArray<{ verdict: string }>): number {
  let k = 0;
  for (let i = rs.length - 1; i >= 0 && rs[i].verdict === 'couldnt-check'; i--) k++;
  return k;
}

const MIN = 60_000;
/** A wait couldn't-check rechecks on the source backoff: from one interval, doubling, never beyond 30 minutes. */
function waitRetryMs(k: number, intervalMs: number): number { return Math.min(30 * MIN, intervalMs * 2 ** Math.min(k, 10)); }
/** An acceptance or done couldn't-check retries from 30 minutes, doubling, never beyond a day. */
function rulingRetryMs(k: number): number { return Math.min(24 * 60 * MIN, 30 * MIN * 2 ** Math.min(k, 10)); }

type AskResult = { kind: 'answer'; raw: string } | { kind: 'skipped'; why: string } | { kind: 'failed'; why: string };

export class MomentumJudgeService {
  outage: MomentumOutageRecorder;
  private calls = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private ticking = false;
  private last: JudgePassResult | null = null;
  /** The wait-check pass whose change flags were already acted on, so a slow pass is never judged twice. */
  private consumedPassAt: number | null = null;
  /** When this service last persisted the outage state (ms); a newer persisted state from another holder replaces ours. */
  private lastPersistAt = 0;
  /** s12 S12b: looks asked for outside the schedule (a Done tap, a reassessment, a stale digest), per project and wait. */
  private forced = new Set<string>();

  /** Ask one look of a wait at the next pass (a Done tap, the away-hold reassessment, a stale inventory digest). */
  requestLook(conversationKey: string, waitId: string): void {
    this.forced.add(`${conversationKey}\u0000${waitId}`);
    if (this.forced.size > 2000) this.forced.delete(this.forced.values().next().value as string);
  }

  constructor(private readonly d: MomentumJudgeServiceDeps) {
    this.outage = new MomentumOutageRecorder(undefined, d.outageSnapshot ?? undefined);
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => { void this.tick(); }, this.d.intervalMs ?? 180_000);
    this.timer.unref?.();
  }
  stop(): void { if (this.timer) clearInterval(this.timer); this.timer = null; }
  getLast(): JudgePassResult | null { return this.last; }

  private now(): number { return this.d.now ? this.d.now() : Date.now(); }
  private intervalMs(): number { return this.d.intervalMs ?? 180_000; }

  /**
   * Adopt the newest persisted outage state when it is newer than our own last write: after a lease move the
   * new holder continues the outage the old one recorded, and a former holder never acts on a stale copy.
   */
  private reseed(entries: ReadonlyArray<{ data: Record<string, unknown> }>): void {
    const latest = latestOutageRecord(entries);
    if (latest && latest.at > this.lastPersistAt) { this.outage = new MomentumOutageRecorder(undefined, latest.snapshot); this.lastPersistAt = latest.at; }
  }

  /** One timer tick: a probe while an outage is open, then a pass. Never two at once. */
  async tick(): Promise<JudgePassResult | null> {
    if (this.ticking) return this.last;
    this.ticking = true;
    try {
      if (this.d.enabled() && this.d.holdsLease()) {
        const read = this.d.readUnion();
        if (read.complete) this.reseed(read.entries);
        if (this.outage.probeDue(this.now())) await this.probe();
      }
      const r = await this.runPass();
      if (r) this.last = r;
      return r;
    } finally { this.ticking = false; }
  }

  /** Record one judge-call outcome and persist the outage state whenever it changes. */
  private note(outcome: Parameters<MomentumOutageRecorder['record']>[0], isProbe = false): void {
    const before = JSON.stringify(this.outage.snapshot());
    const ev = this.outage.record(outcome, this.now(), isProbe);
    const after = this.outage.snapshot();
    if (!ev && JSON.stringify(after) === before) return;
    const at = this.now();
    const event = ev?.kind ?? 'update';
    const body = { kind: 'judge-outage', ...after, event, at: new Date(at).toISOString() };
    this.d.write({ type: 'momentum-state', conversationKey: MOMENTUM_AGENT_KEY, recordKeyParts: ['judge-outage'], body });
    // An opened outage also gets its own record, so the id stays provable after the rolling state is compacted.
    if (ev?.kind === 'opened') this.d.write({ type: 'momentum-state', conversationKey: MOMENTUM_AGENT_KEY, recordKeyParts: ['judge-outage-opened', String(after.outageId)], body });
    this.lastPersistAt = at;
  }

  /** A probe through an open outage. A budget refusal freezes the outage (no new self-judged dones). */
  async probe(): Promise<void> {
    if (!this.d.judge) return;
    if (!this.d.spend || !this.d.spend.reserve('momentum-judge', 1)) { this.note('admission-refused', true); return; }
    const block = this.d.spend.blockId?.('momentum-judge');
    try {
      let outcome: Parameters<MomentumOutageRecorder['record']>[0] = 'answered';
      try {
        await this.d.judge(JUDGE_PROBE_PROMPT, 'probe');
      } catch (e) {
        outcome = classifyJudgeError(e);
      }
      if (outcome !== 'admission-refused') this.d.spend.charge('momentum-judge', 1, block);
      this.note(outcome, true);
    } finally {
      this.d.spend.settle?.('momentum-judge', block);
    }
  }

  /** One judge call through the spend ledger and the outage recorder. While an outage is open only the probe calls. */
  private async ask(pass: { block?: string }, prompt: string, kind: 'wait' | 'accept' | 'done' | 'drop', maxCents: number): Promise<AskResult> {
    if (!this.d.judge || !this.d.spend) return { kind: 'skipped', why: 'no-judge' };
    if (this.outage.isOpen()) return { kind: 'skipped', why: 'outage-open' };
    if (this.calls >= (this.d.maxCallsPerPass ?? 20)) return { kind: 'skipped', why: 'pass-call-cap' };
    if (!this.d.spend.reserve('momentum-judge', maxCents)) return { kind: 'skipped', why: 'no-spend-block' }; // never an outage
    const block = this.d.spend.blockId?.('momentum-judge');
    pass.block = block;
    this.calls += 1;
    let raw: string;
    try {
      raw = await this.d.judge(prompt, kind);
    } catch (e) {
      // @silent-fallback-ok — not silent: the error is classified and fed to the outage recorder (note), which persists a judge-outage record once failures cross its threshold; the caller gets kind 'failed' or 'skipped'
      const outcome = classifyJudgeError(e);
      if (outcome !== 'admission-refused') this.d.spend.charge('momentum-judge', maxCents, block);
      this.note(outcome);
      return outcome === 'admission-refused' ? { kind: 'skipped', why: 'admission-refused' } : { kind: 'failed', why: outcome };
    }
    this.d.spend.charge('momentum-judge', maxCents, block);
    this.note('answered');
    return { kind: 'answer', raw };
  }

  async runPass(): Promise<JudgePassResult | null> {
    const budget: { block?: string } = {};
    try {
      return await this.judgePass(budget);
    } finally {
      if (budget.block) this.d.spend?.settle?.('momentum-judge', budget.block);
    }
  }

  private async judgePass(budget: { block?: string }): Promise<JudgePassResult | null> {
    if (!this.d.enabled() || !this.d.holdsLease()) return null;
    this.calls = 0;
    const result: JudgePassResult = { judged: 0, couldNotCheck: 0, skipped: [], outage: this.outage.snapshot() };
    const read = this.d.readUnion();
    if (!read.complete) { result.skipped.push({ what: 'all', why: read.reason ?? 'union-incomplete' }); return result; }
    this.reseed(read.entries);
    const pass = this.d.lastPass();
    const freshPass = !!pass && pass.lastPassAt !== null && pass.lastPassAt !== this.consumedPassAt;
    const trip = this.d.tripwire();
    const now = this.now();
    // Persist a new trip, so it holds until the maturation review clears it (tighten-only).
    for (const t of ['wait', 'done'] as const) {
      if (trip[t].tripped && trip[t].why !== 'held-until-maturation-review') {
        this.d.write({ type: 'momentum-state', conversationKey: MOMENTUM_AGENT_KEY, recordKeyParts: ['tripwire', t], body: { kind: 'tripwire', judgmentType: t, why: String(trip[t].why ?? '').slice(0, 200), at: new Date(now).toISOString() } });
      }
    }

    const flagged = new Map((freshPass ? pass!.outcomes : []).map((o) => [`${o.conversationKey}\u0000${o.waitId}`, o]));
    // s12 §0: the held-access inventory, read once for this pass, only while the version gate is open.
    let s12Open = false;
    try { s12Open = !!this.d.s12 && this.d.s12GateOpen?.() === true && this.d.s12bGateOpen?.() === true; } catch { s12Open = false; } // @silent-fallback-ok: a closed gate asks the parent's question only
    let inventory: InventorySnapshot | null = null;
    if (s12Open) { try { inventory = await this.d.s12!.inventory(); } catch { inventory = null; } } // @silent-fallback-ok: no inventory means no owner answers asked; the look runs as the parent's
    const keys = [...new Set(read.entries.filter((e) => e.data.recordType === 'momentum-wait' || e.data.recordType === 'milestone-node').map((e) => String(e.data.conversationKey)))];
    const released = new Map<string, Set<string>>();
    for (const key of keys) {
      const view = foldProjectMomentum(key, read.entries, now);
      // A repeated judgment on an already runnable step is not news.
      const remember = (nodes: string[]) => {
        const ids = released.get(key) ?? new Set<string>();
        for (const n of view.nodes) {
          if (nodes.includes(n.nodeId) && (n.heldByWait || n.heldUnjudged)) ids.add(n.nodeId);
        }
        released.set(key, ids);
      };
      for (const w of view.waits) {
        const o = flagged.get(`${key}\u0000${w.waitId}`);
        const revision = w.revision;
        // A deterministic quota clear (no model call) is written once, while the wait still stands.
        if (o?.quotaClear) {
          if (!w.standing.ended) {
            const dispositions = Object.fromEntries(w.holds.map((n) => [n, 'not-blocking' as Disposition]));
            const qw = this.d.write({ type: 'wait-judgment', conversationKey: key, recordKeyParts: [w.waitId, revision, 'quota'], body: { waitId: w.waitId, waitRevision: revision, dispositions, category: 'quota-throttle', deterministic: 'quota-reading', reasonNeutral: 'quota usable again (authoritative reading)', recheckAt: null } });
            result.judged += 1;
            if (qw.outcome === 'emitted') remember(w.holds); // the release wakes the project like any other (§4.3)
          }
          continue;
        }
        const history = judgmentsFor(read.entries, key, w.waitId, revision, now);
        const forcedKey = `${key}\u0000${w.waitId}`;
        const forced = this.forced.has(forcedKey);
        // A budget skip record (s12 §4) is display only: it never counts as a look, toward a streak, or toward §5.
        const judgeRecs = history.filter((j) => !j.selfJudged && j.couldNotCheckReason !== BUDGET_SKIP_REASON);
        const lastJudge = judgeRecs[judgeRecs.length - 1] ?? null;
        const lastSelf = [...history].reverse().find((j) => j.selfJudged) ?? null;
        const reviewedAfterSelf = !!lastSelf && judgeRecs.some((j) => !j.couldNotCheck && compareHlcLike(j.hlc, lastSelf.hlc) > 0);
        // A review that came back couldn't-check waits for its own recheck time: no review loop on the judge's budget.
        const reviewBackingOff = !!lastSelf && !!lastJudge && lastJudge.couldNotCheck && compareHlcLike(lastJudge.hlc, lastSelf.hlc) > 0 && !!lastJudge.recheckAt && now < Date.parse(lastJudge.recheckAt);
        const needsReview = !!lastSelf && !reviewedAfterSelf && !this.outage.isOpen() && !reviewBackingOff;
        const firstLook = judgeRecs.length === 0 && !lastSelf;
        // s12 §3: evidence the server attaches (a root-idle look's resource reference), only while the gate is open.
        let attached: Array<{ type: string; ref: string }> = [];
        if (s12Open && this.d.s12?.extraEvidence) { try { attached = this.d.s12.extraEvidence(key, w); } catch { attached = []; } } // @silent-fallback-ok: nothing attached; the look sees the wait's own evidence
        const evidenceAll = attached.length ? [...w.evidence, ...attached.filter((a) => !w.evidence.some((e) => e.type === a.type && e.ref === a.ref))] : w.evidence;
        const changed = freshPass && !!o?.judgeNow && this.d.evidenceFor(key, evidenceAll).some((e) => e.changedSinceLastLook);
        const deadline = Date.parse(w.reviewDeadline);
        const recheckDue = !!lastJudge && (lastJudge.recheckAt ? now >= Date.parse(lastJudge.recheckAt) : Number.isFinite(deadline) && now >= deadline && lastJudge.hlc.physical < deadline);
        // The first reading on a new holder has no local predecessor. Compare it to
        // the durable ruling even when the reader did not mark a local change.
        const compareReading = freshPass && !!lastJudge?.evidenceFingerprint && !lastJudge.couldNotCheck;
        if (!firstLook && !needsReview && !changed && !recheckDue && !forced && !compareReading) continue;
        if (trip.wait.tripped) { result.skipped.push({ what: `wait ${key}/${w.waitId}`, why: 'tripwire' }); continue; }
        const evidenceNow = this.d.evidenceFor(key, evidenceAll);
        // Floor (§5: never guess): a wait whose cited evidence can't be read at all gets no verdict and costs no call.
        // A source not read yet in this process (restart, lease move, a new wait before its first pass) is not
        // unreadable: the look waits for the pass, with no record. After 3 unreadable couldn't-checks in a row the judge
        // rules on the wait's objective alone (the prompt says the state could not be read), so a dead reference can't
        // hold its nodes as unknown forever.
        const noReading = evidenceAll.length > 0 && evidenceNow.every((e) => e.state === null);
        if (noReading && evidenceNow.some((e) => e.readAttempted === false)) { result.skipped.push({ what: `wait ${key}/${w.waitId}`, why: 'evidence-not-read-yet' }); continue; }
        let unreadableStreak = 0; for (let i = judgeRecs.length - 1; i >= 0 && judgeRecs[i].couldNotCheck && judgeRecs[i].couldNotCheckReason === 'evidence-unreadable'; i--) unreadableStreak++;
        // The objective-only look happens at most once per wait revision: after any settled ruling the floor stands again.
        // Only an evidence-based ruling settles the floor. An objective-only look may repeat, at most once a day per wait
        // revision and only after another 3 unreadable looks, so a dead reference can't hold its nodes as unknown
        // forever while an outage of hours costs at most one call (§10 R33).
        const lastObjective = [...judgeRecs].reverse().find((j) => j.objectiveOnly);
        const objectiveAllowed = !judgeRecs.some((j) => !j.couldNotCheck && !j.objectiveOnly) && (!lastObjective || now - lastObjective.hlc.physical >= OBJECTIVE_ONLY_REPEAT_MS);
        const unreadable = noReading && (unreadableStreak < UNREADABLE_LOOKS_BEFORE_OBJECTIVE_ONLY || !objectiveAllowed);
        // Only this wait's observations can initiate another paid look. Inventory
        // ages and unrelated nodes belong to the prompt, never to the change signal.
        // Keep the last crossed date in the next fingerprint until a new one
        // comes due. The clock itself is never an input. Only a ruling consumes it.
        const reviewedBoundary = recheckDue && lastJudge
          ? (lastJudge.recheckAt ? Date.parse(lastJudge.recheckAt) : deadline)
          : lastJudge?.reviewedBoundary;
        const evidenceFingerprint = evidenceDigest([reviewedBoundary, evidenceNow.map(({ type, ref, state, fingerprint }) =>
          JSON.stringify([type, ref, state, fingerprint])).sort()]);
        if (!forced && !needsReview && lastJudge?.evidenceFingerprint && !lastJudge.couldNotCheck) {
          // An untried source on a new holder is not a change. A failed source
          // cannot veto a real change beside it or suppress free unreadable records.
          const untried = evidenceNow.length < evidenceAll.length || evidenceNow.some(e => e.state === null && e.readAttempted === false);
          if (untried || (evidenceNow.some(e => e.state === null) && !changed && !recheckDue)) continue;
          if (lastJudge.evidenceFingerprint === evidenceFingerprint && !unreadable) continue;
        }
        // s12 §0: the held-access inventory and the structured answers, asked in the same call (only with the gate open).
        const s12Prompt = s12Open && inventory ? { inventory: inventoryPromptLines(inventory, relevantItems(inventory, [])), askOwner: w.accountableParty === 'owner' } : undefined;
        const prompt = buildWaitJudgmentPrompt({ wait: w, evidence: evidenceNow, activeNodes: view.nodes.map((n) => ({ nodeId: n.nodeId, title: n.title, result: n.result })), now: new Date(now).toISOString(), truncations: [], ...(s12Prompt ? { s12: s12Prompt } : {}) });
        const ans: AskResult = unreadable ? { kind: 'failed', why: 'evidence-unreadable' } : await this.ask(budget, prompt, 'wait', WAIT_JUDGMENT_MAX_CENTS);
        if (ans.kind !== 'skipped') this.forced.delete(forcedKey);
        if (ans.kind === 'skipped') {
          const nextLookAt = ans.why === 'no-spend-block' ? this.d.spend?.nextAllowanceAt?.('momentum-judge', WAIT_JUDGMENT_MAX_CENTS) : undefined;
          result.skipped.push({ what: `wait ${key}/${w.waitId}`, why: ans.why, ...(nextLookAt ? { nextLookAt } : {}) });
          // s12 §4: a settled wait left unchecked for budget reasons past its recheckAt shows "not rechecked (budget)".
          // One couldn't-check record (reason budget) per missed recheck; it never counts toward the unknown streak.
          if ((ans.why === 'no-spend-block' || ans.why === 'admission-refused') && recheckDue && lastJudge && !lastJudge.couldNotCheck && !lastJudge.objectiveOnly) {
            // One per missed recheck: none yet since the standing settled ruling (its recheckAt is set with it).
            const already = history.some((j) => j.couldNotCheckReason === BUDGET_SKIP_REASON && compareHlcLike(j.hlc, lastJudge.hlc) > 0);
            let gateOpen = false;
            try { gateOpen = this.d.s12GateOpen?.() === true; } catch { gateOpen = false; } // @silent-fallback-ok: a closed gate writes nothing; the recheck stays due
            if (!already && gateOpen) {
              const dispositions = Object.fromEntries(w.holds.map((n) => [n, 'couldnt-check' as Disposition]));
              this.d.write({ type: 'wait-judgment', conversationKey: key, recordKeyParts: [w.waitId, revision, 'budget', String(now)], body: { waitId: w.waitId, waitRevision: revision, dispositions, category: w.reason, couldNotCheck: BUDGET_SKIP_REASON, recheckAt: null } });
            }
          }
          continue;
        }
        const parsed = ans.kind === 'failed' ? { ok: false as const, reason: ans.why } : parseWaitJudgment(ans.raw, w.holds, { accountableParty: w.accountableParty });
        if (!parsed.ok) {
          // Couldn't-check is recorded (it counts toward the `unknown` streak), keeps every node held, and rechecks on backoff.
          let k = 0; for (let i = judgeRecs.length - 1; i >= 0 && judgeRecs[i].couldNotCheck; i--) k++;
          const dispositions = Object.fromEntries(w.holds.map((n) => [n, 'couldnt-check' as Disposition]));
          this.d.write({ type: 'wait-judgment', conversationKey: key, recordKeyParts: [w.waitId, revision, String(now)], body: { waitId: w.waitId, waitRevision: revision, dispositions, category: w.reason, couldNotCheck: parsed.reason, recheckAt: new Date(now + waitRetryMs(k, this.intervalMs())).toISOString() } });
          result.couldNotCheck += 1;
          continue;
        }
        // §4.2: a ruling made on the objective alone (the evidence unreadable) is provisional: rechecked within the hour,
        // so the source is probed again and the judge rules on the evidence once it reads.
        const objectiveOnly = noReading;
        const asked = parsed.recheckAt && Date.parse(parsed.recheckAt) > now ? parsed.recheckAt : null;
        let recheckAt = objectiveOnly ? new Date(Math.min(asked ? Date.parse(asked) : Infinity, now + OBJECTIVE_ONLY_RECHECK_MS)).toISOString() : asked;
        // s12 §0, §3 (S12b, gate open): the server's floors on the judge's answers, and their provenance.
        let answers: WaitJudgmentAnswers | undefined = parsed.answers;
        let provenance: InventoryProvenance | undefined;
        if (s12Open) {
          const s12 = this.applyS12Floors(key, w, answers, inventory);
          answers = s12.answers; provenance = s12.provenance;
          // §3 Recheck: an agent-fixable answer is rechecked at its expected minutes, clamped to 5–30; the look that IS
          // an open episode's recheck sets none (cheap probes go on; the judge is called again only on a change).
          if (answers?.agentFixable && !objectiveOnly) {
            let open = false;
            try { open = this.d.s12?.episodeOpen?.(key, w) === true; } catch { open = false; } // @silent-fallback-ok: no episode known means the first recheck is scheduled
            recheckAt = open ? null : new Date(now + fixRecheckMs(answers.agentFixable.expectedMinutes)).toISOString();
          }
        }
        const dropped = s12Open ? (parsed.droppedAnswers ?? []).filter((x) => ['ownerConfirm', 'correctedAccountableParty', 'ownerAction', 'agentFixable'].includes(x)) : [];
        // s12 §0: the judge's structured answers ride on the same record (validated again by the store on write and receive).
        // S12a does not yet ask for them: buildWaitJudgmentPrompt carries no held-access inventory (S12b), so a judge reply
        // normally has none, and an owner wait never counts toward all-held in S12a (it needs a confirmed ownerConfirm).
        const wrote = this.d.write({ type: 'wait-judgment', conversationKey: key, recordKeyParts: [w.waitId, revision, String(now)], body: { waitId: w.waitId, waitRevision: revision, evidenceFingerprint, ...(reviewedBoundary !== undefined ? { reviewedBoundary } : {}), dispositions: parsed.dispositions, category: parsed.category, reason: parsed.reason, reasonNeutral: neutralWaitLine({ ...parsed, recheckAt }, w.evidence.map((e) => e.type)), recheckAt, ...(objectiveOnly ? { objectiveOnly: true } : {}), ...(answers ?? {}), ...(provenance ? { inventory: provenance } : {}), ...(dropped.length ? { droppedAnswers: dropped } : {}) } });
        result.judged += 1;
        if (wrote.outcome === 'emitted' && Object.values(parsed.dispositions).includes('not-blocking')) {
          remember(w.holds.filter(id => parsed.dispositions[id] === 'not-blocking'));
        }
      }

      // Proposed drops (§3), ruled even under a tripped done tripwire (a drop is not a done): once per node content; couldn't-check backs off; the node stays open meanwhile.
      for (const n of view.nodes) {
        if (!n.dropPending) continue;
        // Keyed by the node's content: a rejection stands until the content changes (re-proposing by rewriting costs nothing).
        const rev = n.acceptanceHash;
        const rs = rulingsFor(read.entries, key, n.nodeId, rev, 'drop');
        if (rs.some((r) => r.verdict === 'accepted' || r.verdict === 'rejected')) continue;
        const lastR = rs[rs.length - 1];
        if (lastR?.retryAfter !== null && lastR?.retryAfter !== undefined && now < lastR.retryAfter) continue;
        const dependents = view.nodes.filter((m) => m.dependsOn.includes(n.nodeId)).map((m) => m.nodeId);
        const ans = await this.ask(budget, buildDropJudgmentPrompt({ nodeId: n.nodeId, title: n.title, result: n.result, check: n.check, dependents }), 'drop', DONE_JUDGMENT_MAX_CENTS);
        if (ans.kind === 'skipped') { result.skipped.push({ what: `drop ${key}/${n.nodeId}`, why: ans.why }); continue; }
        const p = ans.kind === 'answer' ? parseAcceptCheck(ans.raw) : null; // same answer shape: accepted | rejected | couldnt-check
        if (p?.ok) { this.d.write({ type: 'done-judgment', conversationKey: key, recordKeyParts: [n.nodeId, rev, 'drop'], body: { kind: 'drop', evidenceFingerprint: evidenceDigest([rev, dependents]), nodeId: n.nodeId, acceptanceHash: rev, nodeRevision: rev, verdict: p.verdict, reason: p.reason } }); result.judged += 1; }
        else {
          this.d.write({ type: 'done-judgment', conversationKey: key, recordKeyParts: [n.nodeId, rev, 'drop', String(now)], body: { kind: 'drop', nodeId: n.nodeId, acceptanceHash: rev, nodeRevision: rev, verdict: 'couldnt-check', reason: p?.reason ?? 'judge-call-failed', retryAfter: new Date(now + rulingRetryMs(trailingCouldNotCheck(rs))).toISOString() } });
          result.couldNotCheck += 1;
        }
      }
      // Check acceptance and done judgments. A tripped done tripwire keeps every node on its fixed default.
      if (trip.done.tripped) continue;
      let suspended: ReadonlySet<string> = new Set();
      try { suspended = this.d.purposeSuspended?.(key) ?? new Set(); } catch { suspended = new Set(); } // @silent-fallback-ok: an unreadable suspension set suspends nothing; the judge rules as it would without S11
      for (const n of view.nodes) {
        // A provisional (self-judged) done is still reviewed by the judge once it can be reached.
        if (n.status !== 'active' && n.status !== 'planned' && !n.doneProvisional) continue;
        // A measured step must use metric-reached, including when a previous judge accepted a page.
        const publicationOnly = () => {
          if (n.check.type !== 'doc-published') return true;
          try { return this.d.publicationOnly?.(key, n.nodeId) ?? null; }
          catch { return null; } // @silent-fallback-ok — a missing definition cannot authorize publication alone
        };
        const publication = publicationOnly();
        if (!publication) {
          result.skipped.push({ what: `${n.checkAccepted ? 'done' : 'accept'} ${key}/${n.nodeId}`, why: publication === null ? 'measured-steps-unknown' : 'publication-alone-insufficient' });
          continue;
        }
        let rule: string | null = null;
        if (n.check.type === 'metric-reached') {
          try { rule = this.d.metricDefinition?.({ conversationKey: key, nodeId: n.nodeId, spec: n.check.spec }) ?? null; }
          catch { rule = null; } // @silent-fallback-ok — the skipped judgment is recorded below
          if (!completeMetricRule(rule)) {
            result.skipped.push({ what: `${n.checkAccepted ? 'done' : 'accept'} ${key}/${n.nodeId}`, why: 'metric-definition-not-readable' });
            continue;
          }
        }
        if (!n.checkAccepted) {
          if (n.status !== 'active') continue;
          // Asked once per acceptance hash; a rejection stands until the project revises the node; couldn't-check backs off.
          const rs = rulingsFor(read.entries, key, n.nodeId, n.acceptanceHash, 'accept-check');
          if (rs.some((r) => r.verdict === 'accepted' || r.verdict === 'rejected')) continue;
          const lastR = rs[rs.length - 1];
          if (lastR?.retryAfter !== null && lastR?.retryAfter !== undefined && now < lastR.retryAfter) continue;
          const ans = await this.ask(budget, buildAcceptCheckPrompt({ nodeId: n.nodeId, title: n.title, result: n.result, check: n.check }, n.isFix === true, rule), 'accept', DONE_JUDGMENT_MAX_CENTS);
          if (ans.kind === 'skipped') { result.skipped.push({ what: `accept ${key}/${n.nodeId}`, why: ans.why }); continue; }
          const p = ans.kind === 'answer' ? parseAcceptCheck(ans.raw) : null;
          if (p?.ok) { this.d.write({ type: 'done-judgment', conversationKey: key, recordKeyParts: [n.nodeId, n.acceptanceHash, 'accept'], body: { kind: 'accept-check', evidenceFingerprint: evidenceDigest([n.acceptanceHash, n.isFix, rule]), nodeId: n.nodeId, acceptanceHash: n.acceptanceHash, verdict: p.verdict, reason: p.reason } }); result.judged += 1; }
          else {
            this.d.write({ type: 'done-judgment', conversationKey: key, recordKeyParts: [n.nodeId, n.acceptanceHash, 'accept', String(now)], body: { kind: 'accept-check', nodeId: n.nodeId, acceptanceHash: n.acceptanceHash, verdict: 'couldnt-check', reason: p?.reason ?? 'judge-call-failed', retryAfter: new Date(now + rulingRetryMs(trailingCouldNotCheck(rs))).toISOString() } });
            result.couldNotCheck += 1;
          }
          continue;
        }
        // Done judgment: only with a server-written check result for this revision, newer than the last ruling.
        if (suspended.has(n.nodeId)) continue; // S11 §8: a node with an open tree mismatch waits (dispatch mode only)
        const latest = checkResultsFor(read.entries, key, n.nodeId).filter((c) => c.acceptanceHash === n.acceptanceHash)[0];
        if (!latest) continue;
        const rs = rulingsFor(read.entries, key, n.nodeId, n.acceptanceHash, 'done');
        const real = rs.filter((r) => r.verdict === 'done' || r.verdict === 'not-done');
        if (real.length && real[real.length - 1].at >= latest.physical) continue;
        const lastR = rs[rs.length - 1];
        if (lastR && lastR.verdict === 'couldnt-check' && lastR.at >= latest.physical && lastR.retryAfter !== null && now < lastR.retryAfter) continue;
        // A measured milestone is read again before the judge is asked and once more before its ruling is written: the
        // ruling stands only on the very readings the result names. After newer ones the check service writes a new result.
        const holds = () => {
          if (n.check.type === 'doc-published') {
            const doc = this.d.readDocument?.(key, n.check.spec);
            // A later version still proves publication. The reader verifies the requested minimum on every read.
            return doc?.ok === true && publicationOnly() === true;
          }
          if (n.check.type !== 'metric-reached') return true; try { return latest.artifactHash !== null && this.d.metricEvidence?.({ conversationKey: key, nodeId: n.nodeId, spec: n.check.spec }) === latest.artifactHash; } catch { return false; } }; // @silent-fallback-ok: unreadable evidence keeps the node open
        if (!holds()) { result.skipped.push({ what: `done ${key}/${n.nodeId}`, why: n.check.type === 'doc-published' ? 'publication-changed' : 'metric-evidence-changed' }); continue; }
        const checkResult = { passed: latest.passed, exitCode: latest.exitCode, artifactHash: latest.artifactHash, recordedAt: latest.recordedAt, writerRole: latest.writerRole };
        const evidenceFingerprint = evidenceDigest([latest.passed, latest.exitCode, latest.artifactHash, latest.writerRole, rule]);
        if (lastR && lastR.verdict !== 'couldnt-check' && lastR.evidenceFingerprint === evidenceFingerprint) continue;
        const ans = await this.ask(budget, buildDoneJudgmentPrompt({ node: { nodeId: n.nodeId, title: n.title, result: n.result, check: n.check }, checkResult, history: [], truncations: [] }, rule), 'done', DONE_JUDGMENT_MAX_CENTS);
        if (ans.kind === 'skipped') { result.skipped.push({ what: `done ${key}/${n.nodeId}`, why: ans.why }); continue; }
        const p = ans.kind === 'answer' ? parseDoneJudgment(ans.raw, checkResult) : null;
        if (!holds()) { result.skipped.push({ what: `done ${key}/${n.nodeId}`, why: n.check.type === 'doc-published' ? 'publication-changed' : 'metric-evidence-changed' }); continue; }
        if (p?.ok) { this.d.write({ type: 'done-judgment', conversationKey: key, recordKeyParts: [n.nodeId, n.acceptanceHash, 'done', String(now)], body: { kind: 'done', evidenceFingerprint, nodeId: n.nodeId, acceptanceHash: n.acceptanceHash, verdict: p.verdict, reason: p.reason, delayReview: p.delayReview } }); result.judged += 1; }
        else {
          this.d.write({ type: 'done-judgment', conversationKey: key, recordKeyParts: [n.nodeId, n.acceptanceHash, 'done', String(now)], body: { kind: 'done', nodeId: n.nodeId, acceptanceHash: n.acceptanceHash, verdict: 'couldnt-check', reason: p?.reason ?? 'judge-call-failed', retryAfter: new Date(now + rulingRetryMs(trailingCouldNotCheck(rs))).toISOString() } });
          result.couldNotCheck += 1;
        }
      }
    }
    if (freshPass) this.consumedPassAt = pass!.lastPassAt;
    result.outage = this.outage.snapshot();
    for (const [k, ids] of released) { try { this.d.onNodeReleased?.(k, [...ids]); } catch { /* @silent-fallback-ok: the next turn end or scheduled assessment still re-assesses */ } }
    if (this.d.afterPass) { try { await this.d.afterPass(); } catch { /* @silent-fallback-ok: the S12b pass runs again on its own timer */ } }
    return result;
  }

  /**
   * s12 §0 floors on the judge's answers (gate open). During the away hold (an away machine whose last listing held
   * the action's service) the owner confirmation is couldnt-check and no action is kept, so no card opens. The record
   * stores the inventory items relevant to the wait, a digest over their presence, the machines read with each lead's
   * age, completeness (or the aged-leads limitation after the hold) and the prompt version.
   */
  private applyS12Floors(_key: string, _w: FoldedWait, answers: WaitJudgmentAnswers | undefined, inv: InventorySnapshot | null): { answers: WaitJudgmentAnswers | undefined; provenance: InventoryProvenance | undefined } {
    if (!inv) {
      // No inventory read: an owner confirmation cannot rest on it.
      if (answers?.ownerConfirm === 'confirmed') { const a = { ...answers, ownerConfirm: 'couldnt-check' as const }; delete a.ownerAction; return { answers: a, provenance: undefined }; }
      return { answers, provenance: undefined };
    }
    let a = answers ? { ...answers } : undefined;
    const service = a?.ownerAction?.service;
    const items = relevantItems(inv, service ? [service] : []).map(itemName);
    const unread = inv.machines.filter((m) => !m.ok);
    let heldBy: string[] = [];
    let limited = false;
    if (a?.ownerConfirm === 'confirmed' && a.ownerAction) {
      let hold = { held: false, machines: [] as string[], expired: [] as string[] };
      try { hold = this.d.s12!.awayHold(a.ownerAction.service, inv); } catch { hold = { held: true, machines: unread.map((m) => m.machineId), expired: [] }; } // @silent-fallback-ok: an unreadable away state holds the card (the safe side)
      if (hold.held) { heldBy = hold.machines; a = { ...a, ownerConfirm: 'couldnt-check' }; delete a.ownerAction; }
      else if (unread.length) limited = true;
    }
    const complete = unread.length === 0 && inv.couldNotRead.length === 0;
    const provenance: InventoryProvenance = {
      items, digest: presenceDigest(items, inv),
      machines: inv.machines.slice(0, 32).map((m) => ({ machineId: m.machineId, ageMs: m.ok ? null : m.ageMs, lead: m.lead })),
      complete, ...(limited && !complete && inv.couldNotRead.length === 0 ? { limited: 'aged-leads' as const } : {}), ...(heldBy.length ? { heldBy } : {}),
      promptVersion: INVENTORY_PROMPT_VERSION,
    };
    return { answers: a, provenance };
  }
}

function compareHlcLike(a: { physical: number; logical: number }, b: { physical: number; logical: number }): number {
  return a.physical !== b.physical ? a.physical - b.physical : a.logical - b.logical;
}
