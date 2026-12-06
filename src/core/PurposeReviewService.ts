/**
 * Project Momentum S11: the purpose review pass (docs/specs/project-momentum-s11-purpose-review.md §1, §2, §5, §7, §8,
 * §9, §12).
 *
 * One entry, `tick()`, run by the Momentum lease holder's pass. It adds no scheduler. Each tick:
 *   1. checks the flag, Momentum, the capability gate and the lease (re-read every tick, so turning the flag off stops
 *      every slot, model call, record write and send at the next tick);
 *   2. writes a `lease-claim` for an epoch this machine's own LeaseCoordinator committed;
 *   3. freezes the zone, applies the pool-growth gate, and works out which slot is due;
 *   4. runs it: the eligible set (skipped only when empty and every read succeeded), verdict calls one at a time with a
 *      reservation each, verdicts, deliverables, baselines, briefs (observe mode records `not-sent-observe`), the
 *      manifest, and for a daily slot the final and the folder.
 *
 * Every edge (model, spend, finality, renderer, delivery, evidence) is injected, so the replay drives the real pass.
 * Signal only: nothing here closes, merges, pauses, rebinds or reprioritizes a project (§5 What a verdict never does).
 */
import { momentumDegradationReporter } from './momentumDegradationReporter.js';
import {
  PURPOSE_AGENT_KEY, canonicalJson, sha256Hex, effectiveMode, tiedEpochs,
  type PurposeReviewConfig, type PoolPosture, type PurposeRecordType, type PurposeComponent, type VerdictValue,
} from './PurposeReviewRecords.js';
import {
  dueDailySlot, dueWindowSlot, dueSelfCheck, eligibleSet, byUrgency, groupBySize, zoneAt, plannedZoneChange, inWakingHours,
  type SlotPlan, type PriorSlots, type RegistryProject, type TimezoneEntry,
} from './PurposeSchedule.js';
import { buildVerdictPrompt, parseVerdictAnswer, chooseVerdict, routedRequesters, routeFinding, type VerdictCallProject, type VerdictItem, type VerdictOutcome } from './PurposeVerdict.js';
import { briefIdFor, buildBrief, type BriefStage } from './PurposeBrief.js';
import type { MomentumUnionEntry } from './ProjectMomentumFold.js';

export interface PurposeWrite { type: PurposeRecordType | 'momentum-state'; conversationKey: string; keyParts: string[]; body: Record<string, unknown> }

/** What the evidence readers produce for one project and window (§5, §6). */
export interface ProjectEvidence {
  couldntCheck: string | null;
  shipped: Array<{ ref: string; source: VerdictItem['source']; excerpt: string }>;
  inProgress: Array<{ ref: string; source: VerdictItem['source']; excerpt: string; replyLink?: VerdictItem['replyLink']; linkedMessage?: string | null }>;
  earlierContext: string[];
  truncations: string[];
  coverage: Record<string, unknown>;
  lifecycle: 'active' | 'finished' | 'paused' | 'closed' | 'merged';
  /** The baseline body to write at slot end (§5 Only what is new counts). */
  baseline: { prs: Array<Record<string, unknown>>; worktrees: Array<Record<string, unknown>> };
  /** Measured input size for grouping (§5 Model calls). */
  inputChars: number;
  /** Amendment ask 1: direction sources not read for this project (unknown, never empty). Absent: none. */
  unknownSources?: string[];
  /** Amendment ask 3: whether the project's bound session could be reached. Absent: not known. */
  sessionReach?: import('./PurposeVerdict.js').SessionReach;
}

/** The project's current purpose record, as the record builder keeps it (§3, §4). */
export interface PurposeFacts {
  couldntCheck: string | null;
  recordRef: string | null;
  revision: number;
  direction: Array<{ messageId: string; text: string; verified: boolean; access: unknown }>;
  deliverables: Array<{ id: string; what: string }>;
  /** Amendment ask 2: the project's own open commitments (`cmt:<id>`), counted as on-purpose deliverables. */
  commitments?: Array<{ id: string; what: string }>;
  /**
   * Set when this slot's commitment read was unknown (the tracker unreadable, threw, or not wired here), with the
   * reason. Unknown is never an empty list: the verdict never gives `drifted` on it (PurposeVerdict `commitments-unknown`).
   */
  commitmentsUnknown?: string;
  access: Record<string, unknown>;
  /** The binding is a Telegram topic, an app conversation, or none (§7). */
}

export interface ModelAnswer { kind: 'answer'; text: string; costCents: number; overrunCents?: number }
/** `rate` (an hourly limit, soon clear) and `error` stop only their own call; `budget` and `spend-not-replicated` stop the pass. */
export type ModelResult = ModelAnswer | { kind: 'refused'; why: 'budget' | 'rate' | 'spend-not-replicated' | 'error'; detail?: string };

/** What a pass extension sees (the tree check, documents, the self-review, the weekly attribution job, cutover). */
export interface PurposePassContext {
  epoch: number;
  mode: 'observe' | 'dispatch';
  now: number;
  entries: ReadonlyArray<MomentumUnionEntry>;
  write: (r: PurposeWrite) => { outcome: string };
  ask: (component: PurposeComponent, prompt: string, estimateCents: number) => Promise<ModelResult>;
  registry: RegistryProject[];
}

/** One project's finished judgment in a slot, handed to extensions after its verdict is written. */
export interface PurposeProjectResult {
  slot: SlotPlan;
  key: string;
  facts: PurposeFacts;
  evidence: ProjectEvidence;
  outcome: VerdictOutcome;
  verdictRef: string;
  reviewerNote: string;
  /** The verdict call's lifecycle proposal (close, merge into, pause, ...), or null. Never applied by the pass itself. */
  lifecycleProposal: import('./PurposeVerdict.js').LifecycleProposal | null;
  /** The call judged an overdue or urgent deliverable should go to the stall path at once (§8 Re-asks). */
  urgentHandOver: boolean;
}

/**
 * A pass extension. Every hook is optional and runs on the lease holder inside the pass; a hook that throws is reported
 * and never stops the pass. Extensions write only through `ctx.write` (the gated writer) and spend only through `ctx.ask`.
 */
export interface PurposeExtension {
  name: string;
  /** First in a daily slot, before ordinary projects (the independent self-review runs first, §9). */
  beforeSlot?: (ctx: PurposePassContext, slot: SlotPlan) => Promise<void> | void;
  afterProject?: (ctx: PurposePassContext, r: PurposeProjectResult) => Promise<void> | void;
  afterSlot?: (ctx: PurposePassContext, slot: SlotPlan, results: PurposeProjectResult[]) => Promise<void> | void;
  /** Every tick on the holder, after the due slot (weekly jobs, expiries, cutover checks). */
  onTick?: (ctx: PurposePassContext) => Promise<void> | void;
}

export interface PurposeReviewServiceDeps {
  config: () => PurposeReviewConfig;
  momentumEnabled: () => boolean;
  gateOpen: () => boolean;
  holdsLease: () => boolean;
  leaseEpoch: () => number;
  /** True when this machine's own LeaseCoordinator committed the current epoch (never merely observed, §7). */
  committedOwnEpoch: () => boolean;
  selfMachineId: string;
  readUnion: () => { complete: boolean; entries: ReadonlyArray<MomentumUnionEntry> };
  /** The gated writer (refuses every S11 type while the gate is closed). */
  write: (r: PurposeWrite) => { outcome: string };
  pool: () => PoolPosture;
  configuredZone: () => string | null;
  registry: () => RegistryProject[];
  /** Model-free: does this project have trusted evidence of new work since `since`? null = the reader failed. */
  hasNewEvidence: (conversationKey: string, since: number) => boolean | null;
  evidence: (conversationKey: string, window: { start: number; end: number }) => Promise<ProjectEvidence>;
  purpose: (conversationKey: string) => Promise<PurposeFacts>;
  /** One model call for a component, reserved first and (on a pool of several) acknowledged by every peer (§12). */
  ask: (component: PurposeComponent, prompt: string, estimateCents: number) => Promise<ModelResult>;
  /** Momentum's own stall verdict for a project (the review never declares a stall itself, §5). */
  stallStanding: (conversationKey: string) => boolean;
  /** Pool growth gate (§7): null = slots may run; otherwise the reason they may not yet. */
  growthBlocked: () => string | null | Promise<string | null>;
  /** Finalize a daily slot (§7) and publish its folder; returns what happened. Absent: no final is written. */
  finalizeAndPublish?: (slot: SlotPlan, manifestHash: string, completedAt: number, mode: 'observe' | 'dispatch') => Promise<{ outcome: string; folder?: string }>;
  /** Send a brief in dispatch mode (§8). Observe mode never calls it. */
  sendBrief?: (b: { briefId: string; conversationKey: string; slotId: string; audience: string; stage: BriefStage; text: string; recordRevision: number }) => Promise<{ state: string; reason?: string }>;
  /** One Chief of Staff note per reason (§1, §7, §9). */
  cosNote?: (reason: string, text: string) => void;
  evidenceRow?: (reason: string, context?: Record<string, string | number | boolean | null>) => void;
  now?: () => number;
  log?: (m: string) => void;
  /** Pass extensions, run in order. */
  extensions?: () => ReadonlyArray<PurposeExtension>;
  /** True while this machine has no lease coordinator and its epoch comes from the local fence (§1). */
  epochIsLocal?: () => boolean;
  /** Start of each slot pass: the spend ledger clears a previous pass's stop and re-reads the day (§12). */
  beginPass?: () => void;
  /** Extra manifest omissions (the unset standing project, §9: listed as an omission, no result file). */
  manifestOmissions?: () => Array<Record<string, unknown>>;
}

/** A verdict call's estimated cost: about 15 cents per group (Fixed limits, Component split). */
const GROUP_ESTIMATE_CENTS = 15;
/** Input per call (characters), kept well inside the model's limit so each call stays under the per-call ceiling. */
const MAX_INPUT_CHARS = 60_000;

const bodies = (entries: ReadonlyArray<MomentumUnionEntry>, type: string) => entries.filter((e) => e.data.recordType === type).map((e) => (e.data.body ?? {}) as Record<string, unknown>);

/**
 * The verdict's coverage with the commitment read added when it was unknown, so a reader of the record sees the
 * evidence was incomplete and why (the tracker unreadable, threw, or not wired here). A complete read adds nothing.
 */
export function coverageWith(coverage: Record<string, unknown>, facts: Pick<PurposeFacts, 'commitmentsUnknown'>): Record<string, unknown> {
  return facts.commitmentsUnknown ? { ...coverage, commitments: { unknown: facts.commitmentsUnknown } } : coverage;
}

export class PurposeReviewService {
  private running = false;
  private lastOutcome: { at: number; outcome: string; slotId?: string } | null = null;
  constructor(private readonly d: PurposeReviewServiceDeps) {}

  private now(): number { return (this.d.now ?? Date.now)(); }

  status(): { lastOutcome: PurposeReviewService['lastOutcome'] } { return { lastOutcome: this.lastOutcome }; }

  private ctx(epoch: number, mode: 'observe' | 'dispatch'): PurposePassContext {
    const read = this.d.readUnion();
    let registry: RegistryProject[] = [];
    try { registry = this.d.registry(); } catch { registry = []; } // @silent-fallback-ok: an unreadable registry gives extensions no projects this tick, never invented ones
    return { epoch, mode, now: this.now(), entries: read.entries, write: this.d.write, ask: this.d.ask, registry };
  }

  /** Run one hook on every extension; a throw is reported and never stops the pass. */
  private async hook(name: 'beforeSlot' | 'afterProject' | 'afterSlot' | 'onTick', run: (x: PurposeExtension) => Promise<void> | void | undefined): Promise<void> {
    for (const x of this.d.extensions?.() ?? []) {
      if (!x[name]) continue;
      try { await run(x); } catch (e) {
        momentumDegradationReporter.report({ feature: `ProjectMomentum.purposeReview.${x.name}`, primary: `Run the ${x.name} step of the purpose review pass (${name})`, fallback: 'Skip this step for this pass; the next pass retries', reason: String((e as Error)?.message ?? e).slice(0, 200), impact: `The ${x.name} step is late by one pass.` }, `${x.name}:${name}`);
      }
    }
  }

  private on(): boolean {
    try { return this.d.config().enabled && this.d.momentumEnabled() && this.d.gateOpen(); } catch { return false; } // @silent-fallback-ok: an unreadable switch is off, so nothing runs
  }

  /** The slots already run, from the replicated records (never this process's memory, so a lease move resumes them). */
  priorSlots(entries: ReadonlyArray<MomentumUnionEntry>): PriorSlots & { tz: TimezoneEntry[]; flagged: Set<string> } {
    const slots = bodies(entries, 'purpose-slot');
    const claims = bodies(entries, 'lease-claim').map((c) => ({ machineId: String(c.machineId), epoch: Number(c.epoch), local: c.local === true }));
    const tied = tiedEpochs(claims);
    const ran = new Set<string>();
    let lastDaily: number | null = null; let lastWindow: number | null = null; let lastSelf: number | null = null;
    const finalized = new Set<string>();
    for (const s of slots) {
      if (s.local !== true && tied.has(Number(s.leaseEpoch))) continue; // a local-fence slot is never part of a lease tie
      const st = String(s.state);
      if (st === 'claimed') continue; // claimed but not finished: resumable after the complete-read gate
      ran.add(String(s.slotId));
      const end = Number(s.windowEnd);
      if (s.kind === 'daily' && (st === 'complete' || st === 'unpublished')) lastDaily = Math.max(lastDaily ?? 0, end);
      if (s.kind === 'window' && st === 'complete') lastWindow = Math.max(lastWindow ?? 0, end);
      if (s.kind === 'self-check') lastSelf = Math.max(lastSelf ?? 0, Number(s.scheduledAt));
      if (s.kind === 'daily' && st === 'complete' && typeof s.folderDate === 'string') finalized.add(s.folderDate);
    }
    for (const m of bodies(entries, 'purpose-final-marker')) { const id = String(m.slotId); if (id.startsWith('daily-')) finalized.add(id.slice(6)); }
    const tz = entries.filter((e) => e.data.recordType === 'momentum-state' && (e.data.body as { kind?: string } | undefined)?.kind === 'purpose-timezone')
      .map((e) => e.data.body as { zone: string; effectiveFrom: number });
    // The last full review's flagged projects feed the window scope (§2).
    const verdicts = bodies(entries, 'purpose-verdict');
    const lastDailyId = slots.filter((s) => s.kind === 'daily' && s.state === 'complete').sort((a, b) => Number(b.scheduledAt) - Number(a.scheduledAt))[0]?.slotId;
    const flagged = new Set(verdicts.filter((v) => v.slotId === lastDailyId && ['drifted', 'partly', 'couldnt-check', 'unreachable'].includes(String(v.verdict))).map((v) => String(v.conversationKey)));
    return { lastDailyWindowEnd: lastDaily, lastWindowEnd: lastWindow, lastSelfCheckAt: lastSelf, ranSlotIds: ran, finalizedDates: finalized, tz, flagged };
  }

  async tick(): Promise<string> {
    if (this.running) return 'busy';
    this.running = true;
    try {
      const out = await this.tickInner();
      this.lastOutcome = { at: this.now(), outcome: out };
      return out;
    } catch (e) {
      momentumDegradationReporter.report({ feature: 'ProjectMomentum.purposeReview.tick', primary: 'Run the due purpose-review slot on the lease holder', fallback: 'Leave the slot claimed or unrun; the next tick resumes it', reason: `purpose review pass threw: ${String((e as Error)?.message ?? e).slice(0, 200)}`, impact: 'This slot is late; the coverage route shows it overdue and the Chief of Staff gets one note if it stays overdue.' });
      this.lastOutcome = { at: this.now(), outcome: 'error' };
      return 'error';
    } finally { this.running = false; }
  }

  private async tickInner(): Promise<string> {
    if (!this.on()) return 'off';
    if (!this.d.holdsLease()) return 'not-holder';
    const read = this.d.readUnion();
    if (!read.complete) return 'union-incomplete'; // the complete-read gate (§1): a successor waits rather than guesses
    const now = this.now();
    const epoch = this.d.leaseEpoch();
    const cfg = this.d.config();
    // §7 Lease claims: only for an epoch this machine's own coordinator committed, once.
    const local = this.d.epochIsLocal?.() === true;
    // The same number on the other scale is a different epoch (§1): a local-fence claim never stands for a lease claim.
    const claimed = bodies(read.entries, 'lease-claim').some((c) => c.machineId === this.d.selfMachineId && Number(c.epoch) === epoch && (c.local === true) === local);
    if (!claimed && epoch > 0 && this.d.committedOwnEpoch()) this.d.write({ type: 'lease-claim', conversationKey: PURPOSE_AGENT_KEY, keyParts: [this.d.selfMachineId, String(epoch)], body: { machineId: this.d.selfMachineId, epoch, at: now } });
    const prior = this.priorSlots(read.entries);
    // §1 Time zone: freeze the zone, a change taking effect at the next daily boundary in the old zone.
    const change = plannedZoneChange(now, prior.tz, this.d.configuredZone(), cfg.dailyAt);
    if (change) this.d.write({ type: 'momentum-state', conversationKey: 'momentum:agent', keyParts: ['purpose-timezone', change.zone, String(change.effectiveFrom)], body: { kind: 'purpose-timezone', zone: change.zone, effectiveFrom: change.effectiveFrom } });
    const zone = zoneAt(now, change ? [...prior.tz, change] : prior.tz, this.d.configuredZone());
    const blocked = await this.d.growthBlocked();
    if (blocked) return `held:${blocked}`;
    const sched = { dailyAt: cfg.dailyAt, windowsAt: cfg.windowsAt, selfCheckHours: cfg.selfCheckHours };
    const self = dueSelfCheck(now, prior, sched, zone);
    if (self) this.selfCheck(self, read.entries, cfg, epoch);
    const daily = dueDailySlot(now, prior, sched, zone);
    const win = daily ? null : dueWindowSlot(now, prior, sched, zone);
    const out = daily ? await this.runSlot(daily, read.entries, prior.flagged, epoch) : win ? await this.runSlot(win, read.entries, prior.flagged, epoch) : self ? 'self-check' : 'idle';
    if (out !== 'lease-lost' && this.d.holdsLease()) {
      const mode = effectiveMode(cfg.mode, this.d.pool());
      await this.hook('onTick', (x) => x.onTick!(this.ctx(epoch, mode)));
    }
    return out;
  }

  private slotBody(plan: SlotPlan, epoch: number, state: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      slotId: plan.slotId, kind: plan.kind, scheduledAt: plan.scheduledAt, windowStart: plan.windowStart, windowEnd: plan.windowEnd, timezone: plan.timezone,
      leaseEpoch: epoch, state, ...(plan.folderDate ? { folderDate: plan.folderDate } : {}),
      ...(plan.coalesced ? { coalesced: plan.coalesced } : {}), ...(plan.collidingDate ? { collidingDate: plan.collidingDate } : {}), at: this.now(), ...extra,
    };
  }

  private writeSlot(plan: SlotPlan, epoch: number, state: string, extra: Record<string, unknown> = {}): void {
    this.d.write({ type: 'purpose-slot', conversationKey: PURPOSE_AGENT_KEY, keyParts: [plan.slotId, state, String(epoch)], body: this.slotBody(plan, epoch, state, extra) });
  }

  /** §9 The model-free self-check: a lead is never a verdict. */
  private selfCheck(plan: SlotPlan, entries: ReadonlyArray<MomentumUnionEntry>, cfg: PurposeReviewConfig, epoch: number): void {
    const inWindow = (t: number) => t > plan.windowStart && t <= plan.windowEnd;
    const output = entries.some((e) => ['purpose-verdict', 'purpose-record', 'purpose-deliverable'].includes(String(e.data.recordType)) && inWindow(Number((e.data.body as { at?: unknown })?.at)));
    const waking = inWakingHours(plan.windowEnd, plan.timezone, cfg.wakingHours);
    const lead = waking && !output ? 'no-observed-output' : null;
    this.writeSlot(plan, epoch, 'complete', lead ? { note: `lead: ${lead}` } : {});
    if (lead) this.d.cosNote?.('purpose-self-check-lead', 'The purpose review produced nothing in a waking-hours window. This is a lead, not a verdict: read the session state and ask what it is working on before declaring anything.');
  }

  private async runSlot(plan: SlotPlan, entries: ReadonlyArray<MomentumUnionEntry>, flagged: Set<string>, epoch: number): Promise<string> {
    const cfg = this.d.config();
    const pool = this.d.pool();
    const mode = effectiveMode(cfg.mode, pool);
    if (plan.coalesced === 'date-collision') { this.writeSlot(plan, epoch, 'coalesced'); return `coalesced:${plan.slotId}`; }
    this.writeSlot(plan, epoch, 'claimed');
    // A reservation that could not be made visible stops only the pass it happened in (§12): each slot pass starts clear.
    try { this.d.beginPass?.(); } catch { /* @silent-fallback-ok: a ledger that cannot reset keeps its stop, so this pass makes no calls (the safe side) */ }
    const results: PurposeProjectResult[] = [];
    if (plan.kind === 'daily') await this.hook('beforeSlot', (x) => x.beforeSlot!(this.ctx(epoch, mode), plan));
    const registry = this.d.registry();
    const kind = plan.kind === 'daily' ? 'daily' : 'window';
    const elig = eligibleSet(kind, registry, (k) => this.d.hasNewEvidence(k, plan.windowStart), { standingKey: cfg.standingProjectKey, flaggedByLastReview: flagged });
    if (elig.skip) { this.writeSlot(plan, epoch, 'skipped', { skipReason: 'eligible-set-empty' }); this.d.evidenceRow?.('slot-skipped', { kind }); return `skipped:${plan.slotId}`; }
    const byKey = new Map(registry.map((p) => [p.conversationKey, p]));
    const prevVerdict = new Map(bodies(entries, 'purpose-verdict').sort((a, b) => Number(a.at) - Number(b.at)).map((v) => [String(v.conversationKey), String(v.verdict)]));
    const ordered = byUrgency(elig.projects.map((k) => ({ key: k, priority: byKey.get(k)?.priority ?? 'normal', nextDueAt: null, previousVerdict: prevVerdict.get(k) ?? null })));
    const component: PurposeComponent = kind === 'daily' ? 'purpose-daily' : 'purpose-window';
    const manifest: Array<Record<string, unknown>> = [];
    const pageHashes: string[] = [];
    // Gather each project's purpose and evidence (model-free reads; the record builder's own calls are its component's).
    const prepared: Array<{ key: string; facts: PurposeFacts; ev: ProjectEvidence }> = [];
    for (const row of ordered) {
      let facts: PurposeFacts; let ev: ProjectEvidence;
      try {
        facts = await this.d.purpose(row.key);
        ev = await this.d.evidence(row.key, { start: plan.windowStart, end: plan.windowEnd });
      } catch (e) {
        momentumDegradationReporter.report({ feature: 'ProjectMomentum.purposeReview.evidence', primary: 'Read the project purpose record and window evidence', fallback: 'Record the project as couldn\'t check (evidence reader failed)', reason: String((e as Error)?.message ?? e).slice(0, 200), impact: 'This project gets no verdict this slot; it is listed as couldn\'t check on the manifest.' }, row.key);
        manifest.push({ conversationKey: row.key, omission: 'couldnt-check', reason: 'evidence-reader-failed' });
        this.writeVerdict(plan, epoch, row.key, { verdict: 'couldnt-check', couldntCheck: 'evidence-reader-failed', held: ['couldnt-check'], supportOnly: false, items: [] }, null, {}, { kind: 'restricted', sources: [] });
        continue;
      }
      if (!this.d.holdsLease()) return 'lease-lost'; // re-check before each write (§1)
      const reason = facts.couldntCheck ?? ev.couldntCheck;
      if (reason) {
        this.writeVerdict(plan, epoch, row.key, { verdict: 'couldnt-check', couldntCheck: reason, held: ['couldnt-check'], supportOnly: false, items: [] }, facts.recordRef, coverageWith(ev.coverage, facts), facts.access);
        manifest.push({ conversationKey: row.key, omission: 'couldnt-check', reason });
        continue;
      }
      prepared.push({ key: row.key, facts, ev });
    }
    const groups = groupBySize(prepared, (p) => p.ev.inputChars + 2_000, MAX_INPUT_CHARS);
    let stop: string | null = null;
    let spent = 0;
    let overrun = 0;
    for (const g of groups) {
      if (stop) { for (const p of g) this.omit(plan, epoch, p, manifest, stop); continue; }
      const callProjects: VerdictCallProject[] = g.map((p) => ({
        conversationKey: p.key, title: byKey.get(p.key)?.title ?? p.key,
        purpose: p.facts.direction.filter((q) => q.verified).map((q) => ({ messageId: q.messageId, text: q.text })),
        deliverables: p.facts.deliverables, shipped: p.ev.shipped, inProgress: p.ev.inProgress, earlierContext: p.ev.earlierContext, truncations: p.ev.truncations,
        ...(p.facts.commitments?.length ? { commitments: p.facts.commitments } : {}),
        ...(p.facts.commitmentsUnknown ? { commitmentsUnknown: p.facts.commitmentsUnknown } : {}),
        ...(p.ev.unknownSources?.length ? { unknownSources: p.ev.unknownSources } : {}),
      }));
      const ans = await this.d.ask(component, buildVerdictPrompt(callProjects, kind), GROUP_ESTIMATE_CENTS);
      if (!this.d.holdsLease()) return 'lease-lost';
      if (ans.kind === 'refused') {
        stop = ans.why === 'budget' ? 'budget' : ans.why === 'spend-not-replicated' ? 'spend not replicated' : ans.why === 'rate' ? 'rate limited' : 'model error';
        for (const p of g) this.omit(plan, epoch, p, manifest, stop);
        if (ans.why === 'budget' || ans.why === 'spend-not-replicated') continue;
        stop = null; // a model error or a rate refusal makes only this group couldn't-check; later groups still try
        continue;
      }
      spent += ans.costCents;
      overrun += ans.overrunCents ?? 0;
      const parsed = parseVerdictAnswer(ans.text, g.map((p) => p.key));
      for (const p of g) {
        const a = parsed?.projects.get(p.key);
        if (!a) { this.omit(plan, epoch, p, manifest, 'model error'); continue; }
        const items: VerdictItem[] = [
          ...p.ev.shipped.map((s) => ({ ref: s.ref, kind: 'shipped' as const, source: s.source, class: 'serves-purpose' as const })),
          ...p.ev.inProgress.map((s) => ({ ref: s.ref, kind: 'in-progress' as const, source: s.source, class: 'serves-purpose' as const, replyLink: s.replyLink ?? null })),
        ].map((i) => {
          const c = a.items.find((x) => x.ref === i.ref);
          return c ? { ...i, class: c.class, servesDeliverable: c.servesDeliverable, linkAsksForWork: c.linkAsksForWork } : { ...i, class: 'side-quest' as const };
        });
        const outcome = a.couldntCheck
          ? { verdict: 'couldnt-check' as VerdictValue, couldntCheck: a.couldntCheck, held: ['couldnt-check'], supportOnly: false, items }
          : chooseVerdict({ couldntCheck: null, lifecycle: p.ev.lifecycle, items, predicates: a.predicates, sessionReach: p.ev.sessionReach, unknownSources: p.ev.unknownSources, commitmentsUnknown: p.facts.commitmentsUnknown },
            new Set(p.facts.deliverables.map((x) => x.id)), new Set((p.facts.commitments ?? []).map((x) => x.id)));
        const ref = this.writeVerdict(plan, epoch, p.key, outcome, p.facts.recordRef, coverageWith(p.ev.coverage, p.facts), p.facts.access, a.verdictWhy);
        manifest.push({ conversationKey: p.key, verdictRef: ref });
        this.d.evidenceRow?.('verdict', { verdict: outcome.verdict });
        if (outcome.verdict !== 'couldnt-check') this.d.evidenceRow?.('verdict-judged', { verdict: outcome.verdict });
        for (const del of a.proposedDeliverables.slice(0, 1)) {
          const deliverableId = `pd-${sha256Hex(`${p.key}\u0000${del.what}`).slice(0, 24)}`;
          this.d.write({ type: 'purpose-deliverable', conversationKey: p.key, keyParts: [deliverableId, plan.slotId], body: { conversationKey: p.key, deliverableId, leaseEpoch: epoch, what: del.what, proposedDate: del.date, messageRefs: del.messageRefs, slotId: plan.slotId, state: 'proposed', at: this.now() } });
        }
        this.d.write({ type: 'purpose-baseline', conversationKey: p.key, keyParts: [plan.slotId, String(epoch)], body: { conversationKey: p.key, slotId: plan.slotId, leaseEpoch: epoch, prs: p.ev.baseline.prs.slice(0, 200), worktrees: p.ev.baseline.worktrees.slice(0, 200), at: this.now() } });
        await this.briefs(plan, epoch, mode, p, outcome, a.reviewerNote, a.needsCorrection, byKey);
        const r: PurposeProjectResult = { slot: plan, key: p.key, facts: p.facts, evidence: p.ev, outcome: outcome as VerdictOutcome, verdictRef: ref, reviewerNote: a.reviewerNote, lifecycleProposal: a.lifecycleProposal ?? null, urgentHandOver: a.urgentHandOver === true };
        results.push(r);
        await this.hook('afterProject', (x) => x.afterProject!(this.ctx(epoch, mode), r));
      }
    }
    try { for (const o of this.d.manifestOmissions?.() ?? []) manifest.push(o); } catch { /* @silent-fallback-ok: a failing omission source leaves the manifest as judged; the standing health check reports it */ }
    const manifestHash = sha256Hex(canonicalJson({ slotId: plan.slotId, epoch, manifest, pageHashes }));
    this.writeSlot(plan, epoch, 'complete', { manifest: manifest.slice(0, 2_000), pageHashes, manifestHash, measuredSpendCents: spent, ...(overrun > 0 ? { overrunCents: overrun } : {}) });
    this.d.evidenceRow?.('slot-complete', { kind });
    await this.hook('afterSlot', (x) => x.afterSlot!(this.ctx(epoch, mode), plan, results));
    if (plan.kind !== 'daily') return `complete:${plan.slotId}`;
    if (!pool.mayFinalize) {
      // §1: a pool of several with no shared medium publishes no folder; the verdicts and shadow document stay.
      this.writeSlot(plan, epoch, 'unpublished', { unpublished: 'no-shared-medium', manifestHash });
      this.d.cosNote?.('purpose-no-shared-medium', 'The daily purpose review ran but published no result folder: this agent\'s machines share no lease medium that pushes, so the review stays in observe mode until one exists.');
      this.d.evidenceRow?.('unpublished-no-shared-medium');
      return `unpublished:${plan.slotId}`;
    }
    if (!this.d.finalizeAndPublish) return `complete:${plan.slotId}`;
    const fin = await this.d.finalizeAndPublish(plan, manifestHash, this.now(), mode);
    return `final:${fin.outcome}:${plan.slotId}`;
  }

  private omit(plan: SlotPlan, epoch: number, p: { key: string; facts: PurposeFacts; ev: ProjectEvidence }, manifest: Array<Record<string, unknown>>, reason: string): void {
    this.writeVerdict(plan, epoch, p.key, { verdict: 'couldnt-check', couldntCheck: reason, held: ['couldnt-check'], supportOnly: false, items: [] }, p.facts.recordRef, coverageWith(p.ev.coverage, p.facts), p.facts.access);
    manifest.push({ conversationKey: p.key, omission: 'couldnt-check', reason });
  }

  private writeVerdict(plan: SlotPlan, epoch: number, key: string, o: Pick<VerdictOutcome, 'verdict' | 'couldntCheck' | 'held' | 'supportOnly' | 'items'>, recordRef: string | null, coverage: Record<string, unknown>, access: Record<string, unknown>, why = ''): string {
    const body: Record<string, unknown> = {
      conversationKey: key, slotId: plan.slotId, leaseEpoch: epoch, verdict: o.verdict, predicates: { held: o.held },
      ...(o.couldntCheck ? { couldntCheck: o.couldntCheck.slice(0, 120) } : {}),
      verdictWhy: (why || (o.couldntCheck ? `couldn't check (${o.couldntCheck})` : '')).slice(0, 600),
      items: o.items.slice(0, 1_000).map((i) => ({ ref: i.ref, kind: i.kind, source: i.source, class: i.class, requestedBy: i.requestedBy ?? null, ...(i.servesDeliverable ? { servesDeliverable: i.servesDeliverable } : {}) })),
      coverage, ...(o.supportOnly ? { supportOnly: true } : {}), ...(recordRef ? { recordRef } : {}), access, at: this.now(),
      ...(this.d.stallStanding(key) ? { blockers: [{ kind: 'momentum-stall' }] } : {}),
    };
    const ref = sha256Hex(canonicalJson({ key, slotId: plan.slotId, epoch, verdict: o.verdict, items: body.items }));
    this.d.write({ type: 'purpose-verdict', conversationKey: key, keyParts: [plan.slotId, String(epoch)], body });
    return ref;
  }

  /** §8 Briefs: drifted, not-started, needs-correction, and requester briefs. Observe mode records and sends nothing. */
  private async briefs(plan: SlotPlan, epoch: number, mode: 'observe' | 'dispatch', p: { key: string; facts: PurposeFacts; ev: ProjectEvidence }, o: VerdictOutcome, note: string, needsCorrection: boolean, byKey: Map<string, RegistryProject>): Promise<void> {
    const stage: BriefStage | null = o.verdict === 'drifted' ? 'drifted' : o.verdict === 'not-started' ? 'not-started' : needsCorrection ? 'correction' : null;
    const audiences: Array<{ audience: string; stage: BriefStage }> = stage ? [{ audience: p.key, stage }] : [];
    const substantial = o.held.includes('drifted') || o.held.includes('partly');
    for (const r of routedRequesters(o, substantial)) {
      const route = routeFinding(r, p.key);
      if (route.briefTo) audiences.push({ audience: route.briefTo, stage: 'requester' });
      if (route.cosRequest) this.d.write({ type: 'purpose-outcome', conversationKey: p.key, keyParts: ['cos-request', plan.slotId], body: { subjectType: 'verdict', subjectRef: plan.slotId, leaseEpoch: epoch, outcome: mode === 'dispatch' ? 'cos-request-sent' : 'cos-request-recorded-observe', at: this.now() } });
    }
    for (const a of audiences) {
      const briefId = briefIdFor(p.key, plan.slotId, a.stage, a.audience);
      const built = buildBrief({
        purpose: p.facts.direction, verdict: o.verdict, items: o.items.map((i) => ({ ref: i.ref, class: i.class, access: p.facts.access })),
        nextDeliverable: null, sideQuestHomes: [], reviewerNote: note,
        // Every item passes the source-access check for the destination conversation; unknown leaves it out.
        audienceMayRead: (acc) => !!acc && (acc as { kind?: string }).kind === 'all-bearers',
      });
      const base = { conversationKey: a.audience.startsWith('telegram:') || a.audience.startsWith('app:') ? a.audience : p.key, briefId, slotId: plan.slotId, audience: a.audience, stage: a.stage, leaseEpoch: epoch, recordRevision: p.facts.revision, envelopeHash: sha256Hex(built.text), at: this.now() };
      if (mode === 'observe') {
        this.d.write({ type: 'purpose-brief', conversationKey: base.conversationKey, keyParts: [briefId, 'not-sent-observe'], body: { ...base, state: 'not-sent-observe' } });
        continue;
      }
      // §4 Dispatch re-checks, just before the brief goes out: the record's search is re-run over owner messages newer
      // than its revision (a new owner message rebuilds it first). A rebuilt record stops this brief; a re-check the
      // budget cannot finish holds it as held-budget, superseded at the next slot and never sent late (§8).
      let recheck: PurposeFacts;
      try { recheck = await this.d.purpose(p.key); } catch { recheck = { ...p.facts, couldntCheck: 'recheck-failed' }; } // @silent-fallback-ok: a failed re-check holds the brief (held-budget below), never sends it unchecked
      if (recheck.couldntCheck === 'budget' || recheck.couldntCheck === 'recheck-failed') {
        this.d.write({ type: 'purpose-brief', conversationKey: base.conversationKey, keyParts: [briefId, 'held-budget'], body: { ...base, state: 'held-budget', reason: recheck.couldntCheck } });
        continue;
      }
      if (recheck.revision !== p.facts.revision || recheck.direction.some((q) => !q.verified) !== p.facts.direction.some((q) => !q.verified)) {
        this.d.write({ type: 'purpose-brief', conversationKey: base.conversationKey, keyParts: [briefId, 'superseded'], body: { ...base, state: 'superseded', reason: 'direction-revision' } });
        continue;
      }
      if (!this.d.sendBrief) {
        // Dispatch with no sender on this machine: recorded honestly as couldn't-send, never as sent or observed.
        this.d.write({ type: 'purpose-brief', conversationKey: base.conversationKey, keyParts: [briefId, 'couldnt-send'], body: { ...base, state: 'couldnt-send', reason: 'sender-unavailable' } });
        continue;
      }
      // The sender records every delivery state itself (attempted, accepted, failed, unknown, couldn't-send, ...).
      const r = await this.d.sendBrief({ briefId, conversationKey: base.conversationKey, slotId: plan.slotId, audience: a.audience, stage: a.stage, text: built.text, recordRevision: p.facts.revision });
      this.d.evidenceRow?.('brief-or-document', { state: r.state });
    }
  }
}
