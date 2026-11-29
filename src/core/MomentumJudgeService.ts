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
import type { MomentumUnionRead } from './ProjectMomentumUnion.js';
import { foldProjectMomentum } from './ProjectMomentumFold.js';
import { buildWaitJudgmentPrompt, parseWaitJudgment, buildAcceptCheckPrompt, parseAcceptCheck, buildDoneJudgmentPrompt, parseDoneJudgment, neutralWaitLine, type Disposition } from './MomentumJudgment.js';
import { MomentumOutageRecorder, classifyJudgeError, type OutageSnapshot } from './MomentumOutageRecorder.js';
import type { WaitCheckOutcome } from './MomentumWaitCheck.js';
import type { MomentumSpendLedger } from './MomentumSpendLedger.js';
import type { TripwireState } from './MomentumSelfJudge.js';
import { MOMENTUM_AGENT_KEY } from './ProjectMomentumRecords.js';
import { judgmentsFor } from './MomentumJudgmentFold.js';

/** The probe sent while an outage is open: the smallest call that proves the judge answers. */
export const JUDGE_PROBE_PROMPT = 'Reply with exactly this JSON and nothing else: {"verdict":"accepted","reason":"probe"}';

export const WAIT_JUDGMENT_MAX_CENTS = 3;
export const DONE_JUDGMENT_MAX_CENTS = 5;

export interface JudgeRecord { type: 'wait-judgment' | 'done-judgment' | 'momentum-state'; conversationKey: string; recordKeyParts: string[]; body: Record<string, unknown> }

export interface MomentumJudgeServiceDeps {
  enabled: () => boolean;
  holdsLease: () => boolean;
  readUnion: () => MomentumUnionRead;
  /** The latest wait-check pass, or null. */
  lastPass: () => { outcomes: WaitCheckOutcome[]; lastPassComplete: boolean | null; lastPassAt: number | null } | null;
  /** Server-resolved evidence states for a wait, keyed by source id. */
  evidenceFor: (conversationKey: string, evidence: ReadonlyArray<{ type: string; ref: string }>) => Array<{ type: string; ref: string; state: string | null; changedSinceLastLook: boolean }>;
  judge: ((prompt: string, kind: 'wait' | 'accept' | 'done' | 'probe') => Promise<string>) | null;
  spend: Pick<MomentumSpendLedger, 'reserve' | 'charge'> | null;
  write: (r: JudgeRecord) => { outcome: string };
  tripwire: () => TripwireState;
  outageSnapshot: OutageSnapshot | null;
  now?: () => number;
  maxCallsPerPass?: number;
  intervalMs?: number;
}

export interface JudgePassResult { judged: number; couldNotCheck: number; skipped: Array<{ what: string; why: string }>; outage: OutageSnapshot }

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
function rulingsFor(entries: ReadonlyArray<{ data: Record<string, unknown> }>, conversationKey: string, nodeId: string, hash: string, kind: 'accept-check' | 'done'): Array<{ verdict: string; at: number; retryAfter: number | null }> {
  const out: Array<{ verdict: string; at: number; retryAfter: number | null }> = [];
  for (const e of entries) {
    const d = e.data as { recordType?: string; conversationKey?: string; writerRole?: string; body?: Record<string, unknown>; hlc?: { physical?: number } };
    if (d.recordType !== 'done-judgment' || d.conversationKey !== conversationKey || d.writerRole !== 'judge') continue;
    if (d.body?.kind !== kind || d.body?.nodeId !== nodeId || d.body?.acceptanceHash !== hash) continue;
    const r = typeof d.body.retryAfter === 'string' ? Date.parse(d.body.retryAfter) : NaN;
    out.push({ verdict: String(d.body.verdict), at: d.hlc?.physical ?? 0, retryAfter: Number.isFinite(r) ? r : null });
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
    try {
      await this.d.judge(JUDGE_PROBE_PROMPT, 'probe');
      this.d.spend.charge('momentum-judge', 1);
      this.note('answered', true);
    } catch (e) {
      const o = classifyJudgeError(e);
      if (o !== 'admission-refused') this.d.spend.charge('momentum-judge', 1);
      this.note(o, true);
    }
  }

  /** One judge call through the spend ledger and the outage recorder. While an outage is open only the probe calls. */
  private async ask(prompt: string, kind: 'wait' | 'accept' | 'done', maxCents: number): Promise<AskResult> {
    if (!this.d.judge || !this.d.spend) return { kind: 'skipped', why: 'no-judge' };
    if (this.outage.isOpen()) return { kind: 'skipped', why: 'outage-open' };
    if (this.calls >= (this.d.maxCallsPerPass ?? 20)) return { kind: 'skipped', why: 'pass-call-cap' };
    if (!this.d.spend.reserve('momentum-judge', maxCents)) return { kind: 'skipped', why: 'no-spend-block' }; // never an outage
    this.calls += 1;
    try {
      const raw = await this.d.judge(prompt, kind);
      this.d.spend.charge('momentum-judge', maxCents);
      this.note('answered');
      return { kind: 'answer', raw };
    } catch (e) {
      const outcome = classifyJudgeError(e);
      if (outcome !== 'admission-refused') this.d.spend.charge('momentum-judge', maxCents);
      this.note(outcome);
      return outcome === 'admission-refused' ? { kind: 'skipped', why: 'admission-refused' } : { kind: 'failed', why: outcome };
    }
  }

  async runPass(): Promise<JudgePassResult | null> {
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
    const keys = [...new Set(read.entries.filter((e) => e.data.recordType === 'momentum-wait' || e.data.recordType === 'milestone-node').map((e) => String(e.data.conversationKey)))];
    for (const key of keys) {
      const view = foldProjectMomentum(key, read.entries, now);
      for (const w of view.waits) {
        const o = flagged.get(`${key}\u0000${w.waitId}`);
        const revision = w.revision;
        // A deterministic quota clear (no model call) is written once, while the wait still stands.
        if (o?.quotaClear) {
          if (!w.standing.ended) {
            const dispositions = Object.fromEntries(w.holds.map((n) => [n, 'not-blocking' as Disposition]));
            this.d.write({ type: 'wait-judgment', conversationKey: key, recordKeyParts: [w.waitId, revision, 'quota'], body: { waitId: w.waitId, waitRevision: revision, dispositions, category: 'quota-throttle', deterministic: 'quota-reading', reasonNeutral: 'quota usable again (authoritative reading)', recheckAt: null } });
            result.judged += 1;
          }
          continue;
        }
        const history = judgmentsFor(read.entries, key, w.waitId, revision, now);
        const judgeRecs = history.filter((j) => !j.selfJudged);
        const lastJudge = judgeRecs[judgeRecs.length - 1] ?? null;
        const lastSelf = [...history].reverse().find((j) => j.selfJudged) ?? null;
        const reviewedAfterSelf = !!lastSelf && judgeRecs.some((j) => !j.couldNotCheck && compareHlcLike(j.hlc, lastSelf.hlc) > 0);
        // A review that came back couldn't-check waits for its own recheck time: no review loop on the judge's budget.
        const reviewBackingOff = !!lastSelf && !!lastJudge && lastJudge.couldNotCheck && compareHlcLike(lastJudge.hlc, lastSelf.hlc) > 0 && !!lastJudge.recheckAt && now < Date.parse(lastJudge.recheckAt);
        const needsReview = !!lastSelf && !reviewedAfterSelf && !this.outage.isOpen() && !reviewBackingOff;
        const firstLook = judgeRecs.length === 0 && !lastSelf;
        const changed = freshPass && !!o?.judgeNow && this.d.evidenceFor(key, w.evidence).some((e) => e.changedSinceLastLook);
        const deadline = Date.parse(w.reviewDeadline);
        const recheckDue = !!lastJudge && (lastJudge.recheckAt ? now >= Date.parse(lastJudge.recheckAt) : Number.isFinite(deadline) && now >= deadline && lastJudge.hlc.physical < deadline);
        if (!firstLook && !needsReview && !changed && !recheckDue) continue;
        if (trip.wait.tripped) { result.skipped.push({ what: `wait ${key}/${w.waitId}`, why: 'tripwire' }); continue; }
        const prompt = buildWaitJudgmentPrompt({ wait: w, evidence: this.d.evidenceFor(key, w.evidence), activeNodes: view.nodes.map((n) => ({ nodeId: n.nodeId, title: n.title, result: n.result })), now: new Date(now).toISOString(), truncations: [] });
        const ans = await this.ask(prompt, 'wait', WAIT_JUDGMENT_MAX_CENTS);
        if (ans.kind === 'skipped') { result.skipped.push({ what: `wait ${key}/${w.waitId}`, why: ans.why }); continue; }
        const parsed = ans.kind === 'failed' ? { ok: false as const, reason: ans.why } : parseWaitJudgment(ans.raw, w.holds);
        if (!parsed.ok) {
          // Couldn't-check is recorded (it counts toward the `unknown` streak), keeps every node held, and rechecks on backoff.
          let k = 0; for (let i = judgeRecs.length - 1; i >= 0 && judgeRecs[i].couldNotCheck; i--) k++;
          const dispositions = Object.fromEntries(w.holds.map((n) => [n, 'couldnt-check' as Disposition]));
          this.d.write({ type: 'wait-judgment', conversationKey: key, recordKeyParts: [w.waitId, revision, String(now)], body: { waitId: w.waitId, waitRevision: revision, dispositions, category: w.reason, couldNotCheck: parsed.reason, recheckAt: new Date(now + waitRetryMs(k, this.intervalMs())).toISOString() } });
          result.couldNotCheck += 1;
          continue;
        }
        const recheckAt = parsed.recheckAt && Date.parse(parsed.recheckAt) > now ? parsed.recheckAt : null;
        this.d.write({ type: 'wait-judgment', conversationKey: key, recordKeyParts: [w.waitId, revision, String(now)], body: { waitId: w.waitId, waitRevision: revision, dispositions: parsed.dispositions, category: parsed.category, reason: parsed.reason, reasonNeutral: neutralWaitLine({ ...parsed, recheckAt }, w.evidence.map((e) => e.type)), recheckAt } });
        result.judged += 1;
      }

      // Check acceptance and done judgments. A tripped done tripwire keeps every node on its fixed default.
      if (trip.done.tripped) continue;
      for (const n of view.nodes) {
        // A provisional (self-judged) done is still reviewed by the judge once it can be reached.
        if (n.status !== 'active' && n.status !== 'planned' && !n.doneProvisional) continue;
        if (!n.checkAccepted) {
          if (n.status !== 'active') continue;
          // Asked once per acceptance hash; a rejection stands until the project revises the node; couldn't-check backs off.
          const rs = rulingsFor(read.entries, key, n.nodeId, n.acceptanceHash, 'accept-check');
          if (rs.some((r) => r.verdict === 'accepted' || r.verdict === 'rejected')) continue;
          const lastR = rs[rs.length - 1];
          if (lastR?.retryAfter !== null && lastR?.retryAfter !== undefined && now < lastR.retryAfter) continue;
          const ans = await this.ask(buildAcceptCheckPrompt({ nodeId: n.nodeId, title: n.title, result: n.result, check: n.check }, n.isFix === true), 'accept', DONE_JUDGMENT_MAX_CENTS);
          if (ans.kind === 'skipped') { result.skipped.push({ what: `accept ${key}/${n.nodeId}`, why: ans.why }); continue; }
          const p = ans.kind === 'answer' ? parseAcceptCheck(ans.raw) : null;
          if (p?.ok) { this.d.write({ type: 'done-judgment', conversationKey: key, recordKeyParts: [n.nodeId, n.acceptanceHash, 'accept'], body: { kind: 'accept-check', nodeId: n.nodeId, acceptanceHash: n.acceptanceHash, verdict: p.verdict, reason: p.reason } }); result.judged += 1; }
          else {
            this.d.write({ type: 'done-judgment', conversationKey: key, recordKeyParts: [n.nodeId, n.acceptanceHash, 'accept', String(now)], body: { kind: 'accept-check', nodeId: n.nodeId, acceptanceHash: n.acceptanceHash, verdict: 'couldnt-check', retryAfter: new Date(now + rulingRetryMs(trailingCouldNotCheck(rs))).toISOString() } });
            result.couldNotCheck += 1;
          }
          continue;
        }
        // Done judgment: only with a server-written check result for this revision, newer than the last ruling.
        const latest = checkResultsFor(read.entries, key, n.nodeId).filter((c) => c.acceptanceHash === n.acceptanceHash)[0];
        if (!latest) continue;
        const rs = rulingsFor(read.entries, key, n.nodeId, n.acceptanceHash, 'done');
        const real = rs.filter((r) => r.verdict === 'done' || r.verdict === 'not-done');
        if (real.length && real[real.length - 1].at >= latest.physical) continue;
        const lastR = rs[rs.length - 1];
        if (lastR && lastR.verdict === 'couldnt-check' && lastR.at >= latest.physical && lastR.retryAfter !== null && now < lastR.retryAfter) continue;
        const checkResult = { passed: latest.passed, exitCode: latest.exitCode, artifactHash: latest.artifactHash, recordedAt: latest.recordedAt, writerRole: latest.writerRole };
        const ans = await this.ask(buildDoneJudgmentPrompt({ node: { nodeId: n.nodeId, title: n.title, result: n.result, check: n.check }, checkResult, history: [], truncations: [] }), 'done', DONE_JUDGMENT_MAX_CENTS);
        if (ans.kind === 'skipped') { result.skipped.push({ what: `done ${key}/${n.nodeId}`, why: ans.why }); continue; }
        const p = ans.kind === 'answer' ? parseDoneJudgment(ans.raw, checkResult) : null;
        if (p?.ok) { this.d.write({ type: 'done-judgment', conversationKey: key, recordKeyParts: [n.nodeId, n.acceptanceHash, 'done', String(now)], body: { kind: 'done', nodeId: n.nodeId, acceptanceHash: n.acceptanceHash, verdict: p.verdict, reason: p.reason, delayReview: p.delayReview } }); result.judged += 1; }
        else {
          this.d.write({ type: 'done-judgment', conversationKey: key, recordKeyParts: [n.nodeId, n.acceptanceHash, 'done', String(now)], body: { kind: 'done', nodeId: n.nodeId, acceptanceHash: n.acceptanceHash, verdict: 'couldnt-check', retryAfter: new Date(now + rulingRetryMs(trailingCouldNotCheck(rs))).toISOString() } });
          result.couldNotCheck += 1;
        }
      }
    }
    if (freshPass) this.consumedPassAt = pass!.lastPassAt;
    result.outage = this.outage.snapshot();
    return result;
  }
}

function compareHlcLike(a: { physical: number; logical: number }, b: { physical: number; logical: number }): number {
  return a.physical !== b.physical ? a.physical - b.physical : a.logical - b.logical;
}
