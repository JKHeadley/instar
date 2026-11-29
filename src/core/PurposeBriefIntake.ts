/**
 * Project Momentum S11: sending a brief, and the receiving intake's custody (docs/specs/project-momentum-s11-purpose-review.md
 * §6, §8 "Sending a brief", "Durable custody and deduplication at the receiving intake", "Retries", F15).
 *
 * Three parts:
 *  - `PurposeBriefIntake` (the receiving machine): the `purposeBrief` mesh command's handler, the custody pass (the
 *    stuck-terminal check, revalidation with the current holder, the hand-off, the 2-minute hand-off limit, the
 *    next-slot supersession), boot reconciliation, and the receipt writer.
 *  - `answerBriefCurrent` (the lease holder): the `purposeBriefCurrent` answer, model-free, signed by the holder.
 *  - `PurposeBriefSender` (the lease holder): dispatch, mapping each outcome to a brief state, and the retry rule.
 *
 * Authority: the intake accepts a brief only from the machine its freshly pulled lease names as holder at the brief's
 * epoch. The mesh envelope's own single-use nonce authenticates the call; deduplication is on the brief id alone.
 */
import type { MeshCommand, MeshCommandHandler, MachineId } from './MeshRpc.js';
import { PurposeDeliveryRows, PurposeCustody, type CustodyEntry } from './PurposeDeliveryStore.js';
import { envelopeHash, matchDelivery, matcherSupports } from './PurposeDeliveryMatcher.js';
import { canonicalJson, type BriefState } from './PurposeReviewRecords.js';
import { momentumDegradationReporter } from './momentumDegradationReporter.js';

/** The hand-off time limit (a starting value, Fixed limits): from handoff-started to handed-off. */
export const HANDOFF_LIMIT_MS = 2 * 60_000;

export type PurposeBriefCommand = Extract<MeshCommand, { type: 'purposeBrief' }>;
export type PurposeBriefCurrentCommand = Extract<MeshCommand, { type: 'purposeBriefCurrent' }>;

export type IntakeAnswer =
  | { outcome: 'accepted'; briefId: string; duplicate?: boolean }
  | { outcome: 'duplicate'; briefId: string }
  | { outcome: 'refused'; briefId: string; reason: IntakeRefusal };

export type IntakeRefusal =
  | 'bad-command' | 'not-holder-at-epoch' | 'lease-unreadable' | 'no-such-session' | 'untrackable-framework'
  | 'no-transcript' | 'envelope-hash-mismatch' | 'store-failed' | 'purpose-review-off';

/** Refusals that mean this destination can never be tracked: the sender records couldn't-send with the reason (§6). */
export const UNTRACKABLE_REFUSALS: ReadonlySet<string> = new Set(['no-such-session', 'untrackable-framework', 'no-transcript']);

export type CurrentAnswer = { kind: 'answer'; stands: boolean; reason: string | null } | { kind: 'unreachable' };

export interface IntakeDeps {
  selfMachineId: string;
  rows: PurposeDeliveryRows;
  custody: PurposeCustody;
  /** Pull the lease store and return the holder and epoch it names now; null when it cannot be read. */
  pullLease: () => { holder: string; epoch: number } | null;
  /** A replicated `purpose-intake-seen` for this brief id from ANY machine, still inside its retry window. */
  seenReplicated: (briefId: string, now: number) => boolean;
  /** Write a replicated record (the seen record and the receipt are written by this machine about itself). */
  writeRecord: (type: 'purpose-intake-seen' | 'purpose-delivery-receipt', body: Record<string, unknown>) => { outcome: string };
  /** The destination session's framework, or null when no such session runs here. */
  sessionFramework: (session: string) => string | null;
  /** The session's own transcript (Claude Code) or rollout (Codex) file, or null. */
  transcriptPath: (session: string) => string | null;
  sessionExists: (session: string) => boolean;
  /** Is the session still bound to this project here (the local check at revalidation)? */
  boundTo: (session: string, conversationKey: string) => boolean;
  /** This machine's UsageLimitWatch.isLimited() (it takes no argument and reports only this machine). */
  usageLimited: () => boolean;
  /** tailShowsMenu over the destination pane's tail. */
  paneShowsMenu: (session: string) => boolean;
  /** Ask the current holder whether a held brief still stands (purposeBriefCurrent, signature-checked). */
  askCurrent: (entry: CustodyEntry) => Promise<CurrentAnswer>;
  /** Type the envelope into the session. Resolves when typing returns. */
  inject: (session: string, text: string) => Promise<void>;
  /** The next slot's scheduled time after this brief's slot, or null when unknown. */
  nextSlotAt: (slotId: string) => number | null;
  /** The end of the sender's retry window for a slot (the brief's slot plus the next slot), for the seen record. */
  retryWindowEnd: (slotId: string) => number;
  /** A stranded-draft marker exists for this text in this session (the existing StuckInputSentinel's authority). */
  strandedDraftMarker: (session: string, envelope: string) => boolean;
  /**
   * The session bound to a conversation on THIS machine. The holder cannot know a session's name on another machine, so
   * it sends `conversation:<key>` and the receiving machine resolves it here (null when none runs here).
   */
  sessionFor?: (conversationKey: string) => string | null;
  now: () => number;
}

function str(v: unknown, max: number): v is string { return typeof v === 'string' && v.length > 0 && v.length <= max; }

export class PurposeBriefIntake {
  constructor(private readonly d: IntakeDeps) {}

  /** The `purposeBrief` handler (§8). Every refusal is an explicit failure the sender retries with the same id. */
  handle(cmd: unknown, sender: MachineId): IntakeAnswer {
    const c = cmd as PurposeBriefCommand;
    const briefId = typeof c?.briefId === 'string' ? c.briefId.slice(0, 200) : '';
    if (!c || c.type !== 'purposeBrief' || !str(c.briefId, 200) || !str(c.slotId, 200) || !Number.isInteger(c.epoch) || !str(c.destinationSession, 200)
      || !str(c.conversationKey, 200) || typeof c.envelope !== 'string' || c.envelope.length > 64 * 1024 || !str(c.envelopeHash, 64) || !Number.isInteger(c.recordRevision)) {
      return { outcome: 'refused', briefId, reason: 'bad-command' };
    }
    const lease = this.safe(() => this.d.pullLease(), null, 'pullLease');
    if (!lease) return { outcome: 'refused', briefId, reason: 'lease-unreadable' };
    if (lease.holder !== sender || lease.epoch !== c.epoch) return { outcome: 'refused', briefId, reason: 'not-holder-at-epoch' };
    const now = this.d.now();
    if (this.d.custody.get(c.briefId)) return { outcome: 'accepted', briefId, duplicate: true };
    if (this.safe(() => this.d.seenReplicated(c.briefId, now), false, 'seenReplicated')) return { outcome: 'duplicate', briefId };
    // The destination is resolved on the receiving machine when the holder named only the conversation.
    const destinationSession = c.destinationSession.startsWith('conversation:') ? (this.safe(() => this.d.sessionFor?.(c.conversationKey) ?? null, null, 'sessionFor')) : c.destinationSession;
    if (!destinationSession) return { outcome: 'refused', briefId, reason: 'no-such-session' };
    const framework = this.d.sessionFramework(destinationSession);
    if (!framework) return { outcome: 'refused', briefId, reason: 'no-such-session' };
    if (!matcherSupports(framework)) return { outcome: 'refused', briefId, reason: 'untrackable-framework' };
    if (!this.d.transcriptPath(destinationSession)) return { outcome: 'refused', briefId, reason: 'no-transcript' };
    if (envelopeHash(c.envelope) !== c.envelopeHash) return { outcome: 'refused', briefId, reason: 'envelope-hash-mismatch' };
    try {
      // Write 1: the delivery row, keyed by brief id (a retry reuses it). Write 2: the custody entry.
      this.d.rows.upsertAccepted({ briefId: c.briefId, slotId: c.slotId, destinationSession, conversationKey: c.conversationKey, framework, envelopeHash: c.envelopeHash }, now);
      this.d.custody.commitHeld({ briefId: c.briefId, slotId: c.slotId, destinationSession, conversationKey: c.conversationKey, envelope: c.envelope, envelopeHash: c.envelopeHash, epoch: c.epoch, recordRevision: c.recordRevision, builtFrom: JSON.stringify(c.builtFrom ?? null), heldAt: now });
    } catch (err) {
      momentumDegradationReporter.report({ feature: 'ProjectMomentum.purposeReview.intake', primary: 'Write the brief delivery row and custody entry', fallback: 'Refuse the brief (the sender retries with the same id)', reason: `store write failed: ${err instanceof Error ? err.message : String(err)}`, impact: 'This brief is not taken into custody yet; it is retried by the sender.' });
      return { outcome: 'refused', briefId, reason: 'store-failed' };
    }
    this.d.writeRecord('purpose-intake-seen', { machineId: this.d.selfMachineId, briefId: c.briefId, slotId: c.slotId, expiresAt: this.d.retryWindowEnd(c.slotId), at: now });
    return { outcome: 'accepted', briefId };
  }

  /**
   * One custody pass: time out stuck hand-offs, supersede held entries at the next slot, check the terminal, revalidate,
   * hand off, then match delivered briefs against the destination's transcript and write receipts.
   */
  async custodyPass(): Promise<void> {
    for (const e of this.d.custody.byState('handoff-started')) {
      if (e.handoffStartedAt !== null && this.d.now() - e.handoffStartedAt > HANDOFF_LIMIT_MS) this.d.custody.close(e.briefId, 'unknown', 'handoff-time-limit', this.d.now());
    }
    for (const e of this.d.custody.byState('held')) {
      const now = this.d.now();
      const next = this.d.nextSlotAt(e.slotId);
      if (next !== null && now >= next) { this.d.custody.close(e.briefId, 'superseded', 'next-slot-reached', now); continue; }
      if (!this.d.sessionExists(e.destinationSession)) { this.d.custody.close(e.briefId, 'superseded', 'session-gone', now); continue; }
      if (!this.d.boundTo(e.destinationSession, e.conversationKey)) { this.d.custody.close(e.briefId, 'superseded', 'ownership', now); continue; }
      // §6: never type into a stuck terminal. Screen text only ever refuses a hand-off.
      if (this.safe(() => this.d.usageLimited(), true, 'usageLimited') || this.safe(() => this.d.paneShowsMenu(e.destinationSession), true, 'paneShowsMenu')) continue;
      let ans: CurrentAnswer = { kind: 'unreachable' };
      try { ans = await this.d.askCurrent(e); } catch { ans = { kind: 'unreachable' }; } // @silent-fallback-ok: an unreachable holder leaves the entry held (§8), never hands it off
      if (ans.kind === 'unreachable') continue;
      if (!ans.stands) { this.d.custody.close(e.briefId, 'superseded', ans.reason ?? 'revalidation', this.d.now()); continue; }
      if (!this.d.custody.startHandoff(e.briefId, this.d.now())) continue;
      try {
        await this.d.inject(e.destinationSession, e.envelope);
        this.d.custody.markHandedOff(e.briefId, this.d.now());
      } catch (err) {
        // The text may already be in the session: the entry stays handoff-started, and the time limit closes it as
        // unknown. It is never re-submitted.
        momentumDegradationReporter.report({ feature: 'ProjectMomentum.purposeReview.handoff', primary: 'Type the brief into its session', fallback: 'Leave the entry at handoff-started; the 2-minute limit closes it as unknown', reason: `inject failed: ${err instanceof Error ? err.message : String(err)}`, impact: 'This brief may not reach its session; it is never sent twice.' }, e.briefId);
      }
    }
    this.matchPass();
  }

  /** Move delivery rows by S11's own transcript match and write a replicated receipt for consumed or responded. */
  matchPass(): void {
    for (const r of this.d.rows.pendingReceipt()) {
      const c = this.d.custody.get(r.briefId);
      if (!c || c.state !== 'handed-off' || !matcherSupports(r.framework)) continue;
      const m = matchDelivery({ framework: r.framework, transcriptPath: this.d.transcriptPath(r.destinationSession), envelopeHash: r.envelopeHash });
      if (m === 'responded' || (m === 'consumed' && r.state === 'accepted')) {
        this.d.rows.setState(r.briefId, m, null, this.d.now());
        this.d.writeRecord('purpose-delivery-receipt', { machineId: this.d.selfMachineId, briefId: r.briefId, state: m, at: this.d.now() });
      }
    }
  }

  /**
   * Boot reconciliation (§8): a delivery row with no custody entry was never accepted (`not-accepted`; the sender, which
   * never got `accepted`, retries with the same id). An entry left at handoff-started is reconciled against the
   * transcript; a stranded-draft marker leaves it to the existing sentinel; otherwise it is unknown, never re-submitted.
   */
  boot(): { notAccepted: number; reconciled: number; unknown: number } {
    const now = this.d.now();
    let notAccepted = 0; let reconciled = 0; let unknown = 0;
    for (const r of this.d.rows.list()) {
      if (r.state === 'accepted' && !this.d.custody.get(r.briefId)) { this.d.rows.setState(r.briefId, 'not-accepted', 'no-custody-at-boot', now); notAccepted++; }
    }
    for (const e of this.d.custody.byState('handoff-started')) {
      const row = this.d.rows.get(e.briefId);
      const fw = row?.framework;
      const m = fw && matcherSupports(fw) ? matchDelivery({ framework: fw, transcriptPath: this.d.transcriptPath(e.destinationSession), envelopeHash: e.envelopeHash }) : 'unreadable';
      if (m === 'consumed' || m === 'responded') { this.d.custody.markHandedOff(e.briefId, now); reconciled++; continue; }
      if (this.safe(() => this.d.strandedDraftMarker(e.destinationSession, e.envelope), false, 'strandedDraftMarker')) { this.d.custody.markHandedOff(e.briefId, now); reconciled++; continue; }
      this.d.custody.close(e.briefId, 'unknown', 'ambiguous-handoff', now); unknown++;
    }
    return { notAccepted, reconciled, unknown };
  }

  private safe<T>(fn: () => T, fallback: T, what: string): T {
    try { return fn(); } catch (err) {
      momentumDegradationReporter.report({ feature: 'ProjectMomentum.purposeReview.intakeRead', primary: `Read ${what} for the brief intake`, fallback: 'Take the safe side (refuse, hold, or treat as not seen)', reason: `${what} threw: ${err instanceof Error ? err.message : String(err)}`, impact: 'A brief is held or refused this pass rather than handed off.' }, what);
      return fallback;
    }
  }
}

/** The `purposeBrief` mesh handler for the hub. */
export function purposeBriefHandler(intake: () => PurposeBriefIntake | null): MeshCommandHandler {
  return (cmd, sender) => {
    const i = intake();
    if (!i) return { outcome: 'refused', briefId: String((cmd as { briefId?: unknown }).briefId ?? ''), reason: 'purpose-review-off' };
    return i.handle(cmd, sender);
  };
}

// ── The holder's answer to purposeBriefCurrent (§8 Revalidation just before hand-off) ────────────────────────────

export interface BriefFacts { epoch: number; ownerMachine: string; audienceAccess: string; recordRevision: number }
export interface BriefCurrentFacts {
  builtFrom: BriefFacts;
  current: BriefFacts & { quotesMatch: boolean; unjudgedOwnerMessages: boolean };
}
export interface BriefCurrentAnswerBody { briefId: string; stands: boolean; reason: string | null; holder: string; epoch: number; requestNonce: string }
export interface SignedBriefCurrentAnswer { answer: BriefCurrentAnswerBody; signature: string }

/** Which fact changed since the brief was built, in the spec's order, or null when it still stands. */
export function briefSupersededBy(f: BriefCurrentFacts): 'epoch' | 'ownership' | 'audience-access' | 'direction-revision' | null {
  if (f.current.epoch !== f.builtFrom.epoch) return 'epoch';
  if (f.current.ownerMachine !== f.builtFrom.ownerMachine) return 'ownership';
  if (f.current.audienceAccess !== f.builtFrom.audienceAccess) return 'audience-access';
  if (f.current.recordRevision !== f.builtFrom.recordRevision || !f.current.quotesMatch || f.current.unjudgedOwnerMessages) return 'direction-revision';
  return null;
}

/**
 * The holder's model-free answer. It answers only while it holds the lease; the answer names this holder, its epoch
 * and the asker's nonce, and is signed with this machine's key.
 */
export function answerBriefCurrent(cmd: unknown, d: { selfMachineId: string; holdsLease: () => boolean; currentEpoch: () => number; facts: (briefId: string) => BriefCurrentFacts | null; sign: (canonical: string) => string }): SignedBriefCurrentAnswer | { refused: string } {
  const c = cmd as PurposeBriefCurrentCommand;
  if (!c || c.type !== 'purposeBriefCurrent' || !str(c.briefId, 200) || !str(c.requestNonce, 200)) return { refused: 'bad-command' };
  if (!d.holdsLease()) return { refused: 'not-holder' };
  const f = d.facts(c.briefId);
  const by = f ? briefSupersededBy(f) : 'unknown-brief';
  const answer: BriefCurrentAnswerBody = { briefId: c.briefId, stands: by === null, reason: by, holder: d.selfMachineId, epoch: d.currentEpoch(), requestNonce: c.requestNonce };
  return { answer, signature: d.sign(canonicalJson(answer)) };
}

export function purposeBriefCurrentHandler(deps: () => Parameters<typeof answerBriefCurrent>[1] | null): MeshCommandHandler {
  return (cmd) => { const d = deps(); return d ? answerBriefCurrent(cmd, d) : { refused: 'purpose-review-off' }; };
}

/**
 * The asking side (case 129): pull the lease, ask its holder, and accept the answer only when it names that holder at
 * that epoch, echoes this request's nonce, and its signature verifies against that holder's key. Anything else is
 * treated as the holder being unreachable, so the entry stays held.
 */
export function createAskCurrent(d: {
  pullLease: () => { holder: string; epoch: number } | null;
  send: (machineId: string, command: MeshCommand) => Promise<{ ok: boolean; result?: unknown }>;
  verify: (canonical: string, signature: string, machineId: string) => boolean;
  nonce: () => string;
}): (entry: CustodyEntry) => Promise<CurrentAnswer> {
  return async (entry) => {
    const lease = d.pullLease();
    if (!lease) return { kind: 'unreachable' };
    const requestNonce = d.nonce();
    let res: { ok: boolean; result?: unknown };
    try { res = await d.send(lease.holder, { type: 'purposeBriefCurrent', briefId: entry.briefId, requestNonce }); } catch { return { kind: 'unreachable' }; } // @silent-fallback-ok: an unreachable holder leaves the entry held (§8)
    return acceptCurrentAnswer(res.ok ? res.result : null, { lease, requestNonce, verify: d.verify });
  };
}

/** Accept a signed answer only from the holder the freshly pulled lease names (pure, for tests and the asker). */
export function acceptCurrentAnswer(result: unknown, d: { lease: { holder: string; epoch: number }; requestNonce: string; verify: (canonical: string, signature: string, machineId: string) => boolean }): CurrentAnswer {
  const s = result as SignedBriefCurrentAnswer | null;
  if (!s || typeof s !== 'object' || !s.answer || typeof s.signature !== 'string') return { kind: 'unreachable' };
  const a = s.answer;
  if (a.holder !== d.lease.holder || a.epoch !== d.lease.epoch || a.requestNonce !== d.requestNonce) return { kind: 'unreachable' };
  let ok = false;
  try { ok = d.verify(canonicalJson(a), s.signature, d.lease.holder); } catch { ok = false; } // @silent-fallback-ok: an unverifiable answer is treated as unreachable; the entry stays held
  if (!ok) return { kind: 'unreachable' };
  return { kind: 'answer', stands: a.stands === true, reason: a.stands ? null : (typeof a.reason === 'string' ? a.reason : 'revalidation') };
}

// ── The sender (the lease holder, §8 Sending a brief, Retries) ───────────────────────────────────────────────────

export interface BriefToSend {
  briefId: string;
  slotId: string;
  conversationKey: string;
  audience: string;
  stage: string;
  epoch: number;
  recordRevision: number;
  envelope: string;
  builtFrom: BriefFacts;
  /** The brief's latest recorded state, if any (from its purpose-brief records). */
  priorState?: BriefState | null;
  /** The dispatch re-checks could not finish inside the budget (§8): hold, never send late. */
  heldBudget?: boolean;
  /** The next slot's scheduled time. */
  nextSlotAt: number;
}

export interface SenderDeps {
  mode: () => 'observe' | 'dispatch';
  /** Re-resolve the project's binding and session ownership at dispatch (through MeshRpc); null when none owns it. */
  resolveDestination: (conversationKey: string) => { machineId: string; session: string } | null;
  send: (machineId: string, command: MeshCommand) => Promise<{ ok: boolean; result?: unknown; reason?: string }>;
  /** Write one purpose-brief record (the lease holder's). */
  writeBrief: (body: Record<string, unknown>) => { outcome: string };
  /** A replicated purpose-delivery-receipt for this brief, if one exists. */
  receiptFor: (briefId: string) => 'consumed' | 'responded' | null;
  now: () => number;
}

/** States after which a brief is never sent again. A retry happens only after `failed` or `not-accepted`. */
const NO_RESEND: ReadonlySet<string> = new Set(['attempted', 'accepted', 'handed-off', 'delivered', 'unknown', 'superseded', 'not-sent-observe', 'couldnt-send']);

export class PurposeBriefSender {
  constructor(private readonly d: SenderDeps) {}

  async send(b: BriefToSend): Promise<{ state: BriefState; reason: string | null }> {
    const rec = (state: BriefState, reason: string | null = null, extra: Record<string, unknown> = {}) => {
      // The facts the brief was built from ride on its record, so the holder can answer a later revalidation (§8).
      this.d.writeBrief({ conversationKey: b.conversationKey, briefId: b.briefId, slotId: b.slotId, audience: b.audience, stage: b.stage, leaseEpoch: b.epoch, recordRevision: b.recordRevision, state, ...(reason ? { reason } : {}), envelopeHash: envelopeHash(b.envelope), audienceAccess: b.builtFrom.audienceAccess, builtFromOwner: b.builtFrom.ownerMachine, ...extra, at: this.d.now() });
      return { state, reason };
    };
    // Reconcile against receipts before anything is sent (Rollback, Multi-machine posture).
    const receipt = this.d.receiptFor(b.briefId);
    if (receipt) return b.priorState === 'delivered' ? { state: 'delivered', reason: null } : rec('delivered', null, { receiptRef: b.briefId });
    // `attempted` with no answer is ambiguous (the intake may hold it): it is never re-sent, the same as unknown.
    if (b.priorState && NO_RESEND.has(b.priorState)) return { state: b.priorState === 'attempted' ? 'unknown' : b.priorState, reason: null };
    if (b.priorState === 'held-budget' || b.heldBudget) {
      if (this.d.now() >= b.nextSlotAt) return rec('superseded', 'next-slot-reached');
      return b.priorState === 'held-budget' ? { state: 'held-budget', reason: null } : rec('held-budget');
    }
    if (this.d.mode() !== 'dispatch') return rec('not-sent-observe');
    const dest = this.d.resolveDestination(b.conversationKey);
    if (!dest) return rec('couldnt-send', 'no-owning-session');
    rec('attempted', null, { destinationMachine: dest.machineId });
    const cmd: MeshCommand = { type: 'purposeBrief', briefId: b.briefId, slotId: b.slotId, epoch: b.epoch, destinationSession: dest.session, conversationKey: b.conversationKey, envelope: b.envelope, envelopeHash: envelopeHash(b.envelope), recordRevision: b.recordRevision, builtFrom: b.builtFrom };
    let res: { ok: boolean; result?: unknown; reason?: string };
    try { res = await this.d.send(dest.machineId, cmd); } catch {
      // @silent-fallback-ok: a send with no answer is recorded as unknown (the intake may hold it) and is never re-sent (§8 Retries)
      return rec('unknown', 'no-answer', { destinationMachine: dest.machineId });
    }
    if (!res.ok) return rec('failed', String(res.reason ?? 'mesh-refused').slice(0, 120), { destinationMachine: dest.machineId });
    const a = (res.result ?? {}) as Partial<IntakeAnswer> & { reason?: string };
    if (a.outcome === 'accepted' || a.outcome === 'duplicate') return rec('accepted', null, { destinationMachine: dest.machineId });
    if (a.outcome === 'refused' && typeof a.reason === 'string' && UNTRACKABLE_REFUSALS.has(a.reason)) return rec('couldnt-send', a.reason, { destinationMachine: dest.machineId });
    if (a.outcome === 'refused') return rec('failed', String(a.reason ?? 'refused').slice(0, 120), { destinationMachine: dest.machineId });
    return rec('unknown', 'unrecognized-answer', { destinationMachine: dest.machineId });
  }
}
