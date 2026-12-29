/**
 * Project Momentum S12b: the lease holder's owner-wait and agent-fixable pass
 * (docs/specs/project-momentum-s12-states.md §0, §2a, §2b, §3).
 *
 * Runs after each judge pass (and on its own timer) on the Chief of Staff lease holder only, while
 * `projectMomentum.enabled` is on and every pool machine advertises `stateSync.projectMomentumS12`. Every record it
 * writes is an S12 server-only type through the gated writer; with the gate closed it writes nothing and acts on nothing.
 *
 * - Requests to the Chief of Staff session (§2a): one `cos-request` record plus a typed message through the
 *   agent-message route (type `request`), sent in the same pass to the conversation bound to the Chief of Staff ROLE,
 *   resolved at send time (an agent with no Chief of Staff: its operator-facing conversation). A failed send is retried
 *   once per pass, at most 3 times; one unacknowledged after 3 passes falls back to the loop's daily note. Deduped per
 *   wait lineage and kind. Approvals and credentials are only ever requests, never a Momentum card.
 * - A project alarm links each outstanding escalation by alarmId. The lease holder sends at most
 *   one request per internal role while any cause remains, with no daily note or operator fallback.
 * - Instruction cards (§2b): at most one per project, earliest horizon first; the Done tap records
 *   `owner-reported-done` and asks one judge look (at most one per tap, 15 minutes apart, three a day).
 * - Agent-fixable waits (§3): a `fix-episode` per lineage, bound to a registered resource; one fix wake per lineage
 *   (outside the attempt set, the backoff, the park and the breaker; capped per project per week); typed handoffs to
 *   the registry's owner, deduped per resource and fix kind, 6 per receiving conversation a day; security categories
 *   other than `none` become a Chief of Staff request marked `owner-decision-required: security-trade-off`.
 * - Release wakes (§3): only when a node actually becomes runnable after every hold is folded, once.
 *
 * Signal vs authority: a request, a handoff or a card is a signal. What ends a wait is always a judge look.
 */
import { receiptsListing } from './MomentumS10.js';
import type { MomentumUnionRead } from './ProjectMomentumUnion.js';
import { dependencyWaitId, foldProjectMomentum, type MomentumUnionEntry, type ProjectMomentumView, type FoldedWait } from './ProjectMomentumFold.js';
import { probeRows, probeStreak, settledByLineage, storedSourceId, computeWaitStates, rawRevisions, waitLineage, WAIT_STATE_LIMITS, type WaitStateLimits, type ProjectWaitStates } from './MomentumWaitStates.js';
import { deliveryStuckLineage, MOMENTUM_AGENT_KEY, type S12RecordType, type FixKind, type CosRequestCause, type FixEpisodeStage, type InventoryProvenance } from './ProjectMomentumRecords.js';
import { awayMachines, awayHoldFor, planAwayWrites, presenceDigest, type HeldAccessInventory, type InventorySnapshot } from './MomentumHeldAccess.js';
import {
  OWNER_FIX_DEFAULTS, cosRequestId, momentumCardId, boardCardIdFor, episodeIdOf, foldCosRequests, foldFixEpisodes, foldOwnerCards,
  ownerWaitInfos, planOwnerCards, activeOwnerWaits, remedyNodes, momentumFacet, fixCandidates, resolveResource, scopeDecision, latestRegistry,
  registryDigest, registryShape, resourcesFromConfig, fixWakesInWeek, handoffsToToday, unresolvedLineages, remedyNotStarted, episodeDelivered,
  episodeActive, standingJudgments, doneLookDecision, ownerReportedDone, cosRequestMessage, handoffMessage, fixWakeBrief, releaseWakeBrief,
  releaseEpisodeId, requestOpen, s12Rows, rootIdleLineage, resourceIdsOf,
  type OwnerFixLimits, type CosRequestState, type FixEpisodeState, type OwnerWaitInfo, type S12bFacet, type ResourceConfig, type CosRequestKind, type FixCandidate,
} from './MomentumOwnerFix.js';
import type { MomentumCardOps } from './ChiefOfStaffWaitCards.js';
import { latestFreshness } from './MomentumCaptureService.js';
import { unreadTimes, UNREAD_ALARM_MS } from './MomentumUnread.js';

/** Where a typed message goes: a conversation and the session and machine that hold it now. */
export interface Recipient { conversationKey: string; machineId: string; session: string }

export interface OwnerFixWrite { type: S12RecordType; conversationKey: string; keyParts: string[]; body: Record<string, unknown> }

export interface OwnerFixServiceDeps {
  enabled: () => boolean;
  /**
   * The S12b version gate (every pool machine advertises both `stateSync.projectMomentumS12` and
   * `stateSync.projectMomentumS12b`), re-read before acting; the writer is gated on it too. Closed: the pass writes and
   * sends nothing, and the facet is S12a's exactly.
   */
  gateOpen: () => boolean;
  /** How often the pass runs (the unacknowledged-request fallback counts passes as elapsed intervals). Default 3 minutes. */
  passIntervalMs?: number;
  holdsLease: () => boolean;
  leaseEpoch: () => number;
  readUnion: () => MomentumUnionRead;
  /** A server-written S12 record, through `gatedMomentumWrite`. */
  write: (r: OwnerFixWrite) => { outcome: string };
  /** The held-access inventory (one read per pass, 10-minute time-to-live); null when not wired. */
  inventory?: HeldAccessInventory | null;
  /** `projectMomentum.resources` (validated here; the lease holder writes the registry record when it changes). */
  resourcesConfig: () => unknown;
  limits?: () => OwnerFixLimits;
  waitStateLimits?: () => WaitStateLimits;
  /** The conversation bound to the Chief of Staff ROLE, mapped to its current session and machine; else the operator-facing one. */
  resolveChiefOfStaff: () => Promise<Recipient | null>;
  /** Internal roles only. No operator-facing fallback for a project alarm. */
  resolveAlarm?: (route: 'chief' | 'diagnosis') => Promise<Recipient | null>;
  /** Any conversation's current session and machine (a handoff's owning conversation, from the pool session list). */
  resolveConversation: (conversationKey: string) => Promise<Recipient | null>;
  /** The agent-message route (POST /messages/send semantics), type `request`. */
  sendRequest: (to: Recipient, msg: { subject: string; body: string }) => Promise<{ delivered: boolean; uncertain?: boolean; messageId?: string; reason?: string }>;
  /** A fix or release wake through the real wake admission (outside the attempt set, the backoff, the park and the breaker). */
  wake: (conversationKey: string, text: string, kind: 'fix-wake' | 'release-wake', maySend: () => boolean) => Promise<{ sent: boolean; reason?: string }>;
  /** The loop's daily note (the fallback for an unacknowledged request). */
  dailyNote?: (conversationKey: string, text: string) => void;
  cards?: MomentumCardOps | null;
  /** Ask the judge one look at a wait (MomentumJudgeService.requestLook). */
  requestLook?: (conversationKey: string, waitId: string) => void;
  /** Make a project due in the Chief of Staff loop (ChiefOfStaffLoop.markDirty). */
  markDirty?: (conversationKey: string) => void;
  isOwnerPaused: (conversationKey: string) => boolean;
  isParked: (conversationKey: string) => boolean;
  /** True only when the project's record says it is closed or was never confirmed; an unreadable record throws. */
  isClosed?: (conversationKey: string) => boolean;
  /** The binding's linked repositories and branches and where it records write access (the scope downgrade). */
  bindingScope?: (conversationKey: string) => { repos: string[]; branches: string[]; writeAccess: string[] } | null;
  projectTitle?: (conversationKey: string) => string;
  now?: () => number;
  log?: (m: string) => void;
}

export interface OwnerFixPassResult {
  ran: boolean;
  reason?: string;
  requestsSent: number;
  cardsOpened: number;
  cardsClosed: number;
  episodesOpened: number;
  fixWakes: number;
  handoffs: number;
  releaseWakes: number;
}

/** The per-project read one pass works from. */
interface ProjectRead {
  key: string;
  view: ProjectMomentumView;
  states: ProjectWaitStates;
  owner: OwnerWaitInfo[];
  facet: S12bFacet;
  closes: Array<{ lineage: string; at: number; reason: string }>;
  cards: ReturnType<typeof foldOwnerCards>['cards'];
}

// Repair attempts, security decisions, approvals and sign-ins retain their own paths.
function projectAlarm(r: CosRequestState): boolean {
  return r.kind === 'escalation' && r.cause !== 'security-category';
}

// "Nobody can read this project" is an incident of its own: another open alarm of the project must not hold its letter back.
const UNREADABLE = 'project-unreadable';
function unreadAlarm(r: CosRequestState): boolean { return r.fields.alarmSource === UNREADABLE; }
// It carries the start it was raised for. While no look has succeeded since then it stands for the time that is open now, whatever older notes still arrive.
function unreadEnded(r: CosRequestState, readAt: number): boolean { return readAt >= Number(r.fields.alarmRevision); }

// A historical acknowledgment or daily note predates grouping. Keep its
// record, without adopting it as an incident or claiming it was repaired.
function activeAlarm(r: CosRequestState, now: number, limits: OwnerFixLimits): boolean {
  // Pre-upgrade takeovers shared one lineage and cannot identify a successor.
  if (r.fields.subCause === 'takeover-unfenced' && r.lineage === deliveryStuckLineage(r.conversationKey, 'takeover')) return false;
  return projectAlarm(r) && (r.state !== 'withdrawn' || r.fields.alarmStale === true) &&
    (!!r.fields.alarmId || (now - r.firstAt <= limits.requestStaleMs && r.ackAt === null && r.state !== 'fallback-note'));
}

function alarmRoute(r: CosRequestState, fixStep?: string): 'chief' | 'diagnosis' {
  // A failed evidence read alone does not identify a repair. A typed delivery
  // fault has a next step for the Machine Steward, even at the fence before a reservation.
  if (r.cause === 'delivery-stuck') return r.fields.subCause && r.fields.step ? 'chief' : 'diagnosis';
  if (!r.cause || r.cause === 'unknown' || r.cause === 'horizon') return 'diagnosis';
  return fixStep?.trim() ? 'chief' : 'diagnosis';
}

// The lease serializes machines. This also covers overlapping service instances on a local restart.
const sendingAlarms = new Set<string>();

export class MomentumOwnerFixService {
  private ticking = false;
  private leaseAtPassStart: number | null = null;
  private pass = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private wasHolder = false;
  /** The last time a routed owner wait's recheck was asked (§2a: at most every 30 minutes while its request is open). */
  private routedLookAt = new Map<string, number>();
  /** Fix steps (judge-written), by lineage, for the messages of this pass (never stored outside the judge's record). */
  private fixSteps = new Map<string, string>();
  private waitRefs = new Map<string, { alarmWait: string; alarmRevision: string }>();
  /** This pass's view of the requests (records written this pass included), so a request is written once. */
  private reqs = new Map<string, CosRequestState>();
  /** Per pass: fix wakes sent per project, handoffs sent per receiving conversation, episodes opened. */
  private passWakes = new Map<string, Set<string>>();
  private passHandoffs = new Map<string, Set<string>>();
  private openedThisPass = new Set<string>();
  /** Lineages this machine already marked dirty in the Chief of Staff loop when they became eligible (machine-local). */
  private dirtied = new Set<string>();

  constructor(private readonly d: OwnerFixServiceDeps) {}

  start(intervalMs = 180_000): void {
    if (this.timer) return;
    this.timer = setInterval(() => { void this.tick(); }, intervalMs);
    this.timer.unref?.();
  }
  stop(): void { if (this.timer) clearInterval(this.timer); this.timer = null; }

  private now(): number { return this.d.now ? this.d.now() : Date.now(); }
  private limits(): OwnerFixLimits { try { return this.d.limits ? this.d.limits() : OWNER_FIX_DEFAULTS; } catch { return OWNER_FIX_DEFAULTS; } } // @silent-fallback-ok: the defaults are the spec's fixed limits
  private safe<T>(fn: () => T, fallback: T): T { try { return fn(); } catch { return fallback; } } // @silent-fallback-ok: each dep resolves to its safe side (paused, parked, gate closed)
  private log(m: string): void { try { this.d.log?.(`[project-momentum] ${m}`); } catch { /* @silent-fallback-ok: logging only */ } }

  private readonly mayAct = (): boolean => this.leaseAtPassStart !== null
    && this.safe(() => this.d.enabled() && this.d.gateOpen() && this.d.holdsLease()
      && this.d.leaseEpoch() === this.leaseAtPassStart, false);

  private write(type: S12RecordType, conversationKey: string, keyParts: string[], body: Record<string, unknown>): boolean {
    if (type !== 'cos-request-ack' && type !== 'handoff-ack' && !this.mayAct()) return false;
    let r: { outcome: string };
    try { r = this.d.write({ type, conversationKey, keyParts, body: { ...body, conversationKey } }); } catch (e) { this.log(`${type} not written for ${conversationKey}: ${(e as Error)?.message ?? 'error'}`); return false; } // @silent-fallback-ok: a write that throws is logged and retried at the next pass
    if (r.outcome !== 'emitted') { if (!r.outcome.startsWith('gated')) this.log(`${type} not written for ${conversationKey}: ${r.outcome}`); return false; }
    return true;
  }

  /** The per-project folds one pass (and the Chief of Staff's facet read) works from. */
  readProject(entries: ReadonlyArray<MomentumUnionEntry>, key: string, now: number, inv: InventorySnapshot | null): ProjectRead {
    const view = foldProjectMomentum(key, entries, now);
    const states = computeWaitStates(view, entries, now, this.safe(() => this.d.waitStateLimits?.() ?? WAIT_STATE_LIMITS, WAIT_STATE_LIMITS), { confirmedOwnerWaits: true });
    const judgments = standingJudgments(view, entries, now);
    const owner = ownerWaitInfos(view, states, entries, now, { judgments, ...(inv ? { currentDigest: (p: InventoryProvenance) => presenceDigest(p.items, inv) } : {}) });
    const { cards, closes } = foldOwnerCards(entries, key);
    const limits = this.limits();
    const active = activeOwnerWaits(owner, closes, now, limits);
    const remedies = remedyNodes(key, foldFixEpisodes(entries), remedyNotStarted(entries, key), now);
    return { key, view, states, owner, facet: momentumFacet(states, active, remedies), closes, cards };
  }

  alarmCauses(entries: ReadonlyArray<MomentumUnionEntry>, key: string) {
    const now = this.now();
    const limits = this.limits();
    return [...foldCosRequests(entries).values()].filter(r => r.conversationKey === key && activeAlarm(r, now, limits))
      .map(r => ({ cause: r.cause, state: r.fields.alarmSending ? 'uncertain' : r.state }));
  }

  /**
   * The facet the Chief of Staff loop reads for one project (records only; no inventory read here). With the S12b gate
   * closed it is S12a's computeWaitStates facet exactly, with no owner wait, whatever S12b records the union holds.
   */
  facetFor(entries: ReadonlyArray<MomentumUnionEntry>, key: string, now: number): S12bFacet {
    if (!this.safe(() => this.d.gateOpen(), false)) {
      const view = foldProjectMomentum(key, entries, now);
      const st = computeWaitStates(view, entries, now, this.safe(() => this.d.waitStateLimits?.() ?? WAIT_STATE_LIMITS, WAIT_STATE_LIMITS));
      return { facet: st.facet, covered: [...st.covered], uncovered: [...st.uncovered], ownerWait: false, ownerHeld: [], remedies: [] };
    }
    return this.readProject(entries, key, now, this.d.inventory?.peek() ?? null).facet;
  }

  async tick(): Promise<OwnerFixPassResult> {
    const res: OwnerFixPassResult = { ran: false, requestsSent: 0, cardsOpened: 0, cardsClosed: 0, episodesOpened: 0, fixWakes: 0, handoffs: 0, releaseWakes: 0 };
    if (this.ticking) return { ...res, reason: 'busy' };
    const enabled = this.safe(() => this.d.enabled(), false);
    const holder = enabled && this.safe(() => this.d.holdsLease(), false);
    if (!holder) { this.wasHolder = false; return { ...res, reason: enabled ? 'not-lease-holder' : 'off' }; }
    if (!this.safe(() => this.d.gateOpen(), false)) return { ...res, reason: 'gated:projectMomentumS12b' };
    this.leaseAtPassStart = this.safe(() => this.d.leaseEpoch(), null);
    this.ticking = true;
    try {
      if (!this.mayAct()) return { ...res, reason: 'authority-changed' };
      const read = this.d.readUnion();
      if (!read.complete) return { ...res, reason: read.reason ?? 'union-incomplete' };
      const now = this.now();
      this.pass += 1;
      const entries = read.entries;
      const limits = this.limits();
      const gainedLease = !this.wasHolder;
      this.wasHolder = true;
      if (gainedLease) this.d.inventory?.invalidate();
      // The registry (§3): written by the lease holder only, and only when the configured list changes.
      const registry = this.syncRegistry(entries, now);
      // The inventory (§0) and the away-machine rule.
      let inv: InventorySnapshot | null = null;
      if (this.d.inventory) { try { inv = await this.d.inventory.snapshot(); } catch { inv = null; } } // @silent-fallback-ok: no inventory means no owner confirmation can rest on it (couldn't-check)
      if (!this.mayAct()) return { ...res, reason: 'authority-changed' };
      const reassessMachines = inv ? this.syncAway(entries, inv, now, limits) : [];
      const keys = [...new Set(entries.filter((e) => e.data.recordType === 'milestone-node' || e.data.recordType === 'momentum-wait').map((e) => String(e.data.conversationKey ?? '')).filter(Boolean))];
      const requests = foldCosRequests(entries);
      this.reqs = requests; this.passWakes.clear(); this.passHandoffs.clear(); this.openedThisPass.clear();
      const episodes = foldFixEpisodes(entries);
      const config = resourcesFromConfig(this.safe(() => this.d.resourcesConfig(), [])).entries;
      for (const key of keys) {
        try {
          const pr = this.readProject(entries, key, now, inv);
          if (pr.view.nodes.length === 0) continue;
          let paused = true; let parked = true;
          paused = this.safe(() => this.d.isOwnerPaused(key), true);
          parked = this.safe(() => this.d.isParked(key), true);
          this.waitRefs.clear();
          const refs = latestFreshness(entries, key)?.resourceRefs;
          const attached = Array.isArray(refs) ? refs.filter((v): v is string => typeof v === 'string') : [];
          for (const w of pr.view.waits) {
            const ref = { alarmWait: cosRequestId([w.waitId]), alarmRevision: cosRequestId([w.revision]) };
            const state = pr.states.waits.find(x => x.waitId === w.waitId);
            if (state) this.waitRefs.set(state.lineage, ref);
            if (w.synthetic === 'root-idle') this.waitRefs.set(rootIdleLineage(key, w.holds[0] ?? '', resourceIdsOf(w, attached)), ref);
          }
          this.ownerWaits(pr, entries, requests, now, limits, reassessMachines, gainedLease, res);
          this.cardsFor(pr, entries, paused, parked, now, limits, res);
          await this.fixesFor(pr, entries, episodes, registry, config, paused, parked, now, limits, res);
          if (!this.mayAct()) return { ...res, reason: 'authority-changed' };
          await this.releaseWakes(pr, entries, episodes, paused, parked, now, limits, res);
          if (!this.mayAct()) return { ...res, reason: 'authority-changed' };
          this.notesFor(pr, requests, entries, now, limits);
          this.unreadable(pr, entries, now);
          this.withdrawEnded(key, this.liveLineages(pr, entries, episodes, now), now);
        } catch (e) { // @silent-fallback-ok: logged; one project never stops the others
          this.log(`pass skipped ${key}: ${(e as Error)?.message ?? 'error'}`); // @silent-fallback-ok: one project's failure never stops the others; the next pass retries
        }
      }
      // Every request written this pass (and every earlier one still pending) goes out now, through the role-resolved route.
      await this.sendRequests(now, limits, res);
      return { ...res, ran: true };
    } finally {
      if (!this.mayAct()) this.wasHolder = false;
      this.leaseAtPassStart = null;
      this.ticking = false;
    }
  }

  // ── §3 the registry ─────────────────────────────────────────────────────────────────────────────────────────

  private syncRegistry(entries: ReadonlyArray<MomentumUnionEntry>, now: number) {
    const cur = latestRegistry(entries);
    const { entries: cfg } = resourcesFromConfig(this.safe(() => this.d.resourcesConfig(), []));
    const shaped = cfg.map(registryShape);
    const digest = registryDigest(shaped);
    if (cur && cur.digest === digest) return cur;
    if (!cur && shaped.length === 0) return null;
    if (this.write('resource-registry', MOMENTUM_AGENT_KEY, ['registry', digest], { entries: shaped, digest, at: now })) return { entries: shaped, digest, at: now };
    return cur;
  }

  // ── §0 the away-machine rule ────────────────────────────────────────────────────────────────────────────────

  /** Write this pass's away records; returns the machines whose hold just ended (or that came back), for one reassessment. */
  private syncAway(entries: ReadonlyArray<MomentumUnionEntry>, inv: InventorySnapshot, now: number, limits: OwnerFixLimits): string[] {
    const away = awayMachines(entries);
    const out: string[] = [];
    for (const w of planAwayWrites(inv, away, now, limits.awayHoldMs)) {
      const ok = this.write('machine-away', MOMENTUM_AGENT_KEY, w.keyParts, w.body);
      if (ok && (w.reassess || w.body.state === 'back')) out.push(String(w.body.machineId));
    }
    return out;
  }

  /**
   * Does an away machine hold this service right now (the judge's floor reads it)? The replicated `machine-away`
   * records decide; a machine this pass could not read that has no open record yet (its first failed read is being
   * recorded) holds the service from now, or (never read) from when it joined the pool.
   */
  awayHold(entries: ReadonlyArray<MomentumUnionEntry>, service: string, now: number, snap?: InventorySnapshot | null): { held: boolean; machines: string[]; expired: string[] } {
    const holdMs = this.limits().awayHoldMs;
    const away = awayMachines(entries);
    const r = awayHoldFor(service, away, now, holdMs);
    if (!snap) return r;
    const s = service.toLowerCase();
    const machines = new Set(r.machines); const expired = new Set(r.expired);
    for (const m of snap.machines) {
      if (m.ok || away.get(m.machineId)?.away) continue;
      if (!(m.services === null || m.services.some((x) => x.toLowerCase() === s))) continue;
      const start = m.services === null && m.joinedAt !== null ? Math.min(m.joinedAt, now) : now;
      if (now - start < holdMs) machines.add(m.machineId); else expired.add(m.machineId);
    }
    return { held: machines.size > 0, machines: [...machines].sort(), expired: [...expired].sort() };
  }

  // ── §2 owner waits ──────────────────────────────────────────────────────────────────────────────────────────

  private request(key: string, kind: CosRequestKind, cause: CosRequestCause, lineage: string, dedupe: string[], fields: Record<string, unknown>, _requests: Map<string, CosRequestState> | null, now: number): string {
    const requests = this.reqs;
    const requestId = cosRequestId([key, lineage, kind, ...dedupe]);
    if (requests.has(requestId)) return requestId;
    if (kind === 'escalation' && cause !== 'security-category') fields = { ...this.waitRefs.get(lineage), ...fields };
    const body = { requestId, kind, cause, lineage, sendAttempts: 0, state: 'pending', at: now, ...fields };
    if (this.write('cos-request', key, ['req', requestId, 'pending'], body)) {
      requests.set(requestId, { requestId, conversationKey: key, kind, cause, lineage, state: 'pending', sendAttempts: 0, firstAt: now, at: now, sentAt: null, sentTo: null, ackAt: null, ackBy: null, fields });
    }
    return requestId;
  }

  private ownerWaits(pr: ProjectRead, entries: ReadonlyArray<MomentumUnionEntry>, requests: Map<string, CosRequestState>, now: number, limits: OwnerFixLimits, reassess: string[], gainedLease: boolean, res: OwnerFixPassResult): void {
    void res;
    for (const o of pr.owner) {
      if (o.status === 'not-confirmed') {
        // One note at that first answer, naming the corrected accountable party; it never counts toward all-held.
        this.request(pr.key, 'escalation', 'owner-not-confirmed', o.lineage, ['owner-not-confirmed', o.revision], {
          alarmWait: cosRequestId([o.waitId]), alarmRevision: cosRequestId([o.revision]),
          ...(o.correctedAccountableParty ? { corrected: o.correctedAccountableParty } : {}),
        }, requests, now);
      } else if (o.status === 'routed' && o.action) {
        const kind: CosRequestKind = o.action.kind === 'approval' ? 'approval' : 'credential';
        // Deduped per lineage and kind; the operation and its terms tell two requests at one service apart.
        const reqId = this.request(pr.key, kind, kind === 'approval' ? 'owner-approval' : 'owner-credential', o.lineage, [kind, o.action.service, o.action.operation ?? '', String(o.action.amountCents ?? ''), o.action.termsRef ?? ''], {
          service: o.action.service, ...(o.action.operation ? { operation: o.action.operation } : {}), ...(o.action.amountCents !== undefined ? { amountCents: o.action.amountCents } : {}), ...(o.action.termsRef ? { termsRef: o.action.termsRef } : {}),
        }, requests, now);
        // The wait stays held until its evidence reads resolved at a judge look, rechecked at most every 30 minutes, and
        // only while its request is open (S8): an acknowledged, withdrawn or fallen-back request forces no more looks.
        const k = `${pr.key}\u0000${o.lineage}`;
        const open = this.reqs.get(reqId);
        const last = this.routedLookAt.get(k) ?? 0;
        if (open && requestOpen(open) && now - last >= limits.routedRecheckMs) { this.routedLookAt.set(k, now); if (last > 0) this.d.requestLook?.(pr.key, o.waitId); }
      } else if (o.status === 'stale') {
        this.d.requestLook?.(pr.key, o.waitId); // a changed inventory digest: a new answer (an open card stays open meanwhile)
      }
      // The away hold ended (or the machine came back): exactly one reassessment of the waits it held.
      if (reassess.length && (o.status === 'couldnt-check' || o.provenance?.heldBy?.some((m) => reassess.includes(m)))) this.d.requestLook?.(pr.key, o.waitId);
    }
    // Prompt arrival (§2b): when a wait becomes eligible (a card, or routed to the Chief of Staff) the project is marked
    // dirty, so the Chief of Staff's check runs within its dirty gap. The mark is in memory on one machine, so at boot and
    // on a lease move every project with an eligible wait and no current card is re-derived.
    const eligible = pr.owner.filter((o) => o.status === 'card-eligible' || o.status === 'routed');
    const fresh = eligible.filter((o) => !this.dirtied.has(`${pr.key}\u0000${o.lineage}`));
    if (fresh.length || (gainedLease && eligible.some((o) => o.status === 'card-eligible') && !pr.cards.some((c) => c.open))) {
      for (const o of eligible) this.dirtied.add(`${pr.key}\u0000${o.lineage}`);
      if (this.dirtied.size > 5000) this.dirtied.clear();
      try { this.d.markDirty?.(pr.key); } catch { /* @silent-fallback-ok: the project is checked at its cadence instead */ }
    }
    void entries;
  }

  /** The wait lineages that still stand in a project (any open wait, a root-idle look's fix lineage, an active episode). */
  private liveLineages(pr: ProjectRead, entries: ReadonlyArray<MomentumUnionEntry>, episodes: ReadonlyMap<string, FixEpisodeState>, now: number): Set<string> {
    const live = new Set<string>();
    for (const w of pr.states.waits) if (w.why !== 'ended') live.add(w.lineage);
    const fresh = latestFreshness(entries, pr.key);
    const attached = Array.isArray(fresh?.resourceRefs) ? (fresh!.resourceRefs as unknown[]).filter((x): x is string => typeof x === 'string') : [];
    for (const w of pr.view.waits) if (w.synthetic === 'root-idle' && !w.standing.ended) live.add(rootIdleLineage(pr.key, w.holds[0] ?? '', resourceIdsOf(w, attached)));
    for (const ep of episodes.values()) if (ep.conversationKey === pr.key && episodeActive(ep, now)) live.add(ep.lineage);
    return live;
  }

  // ── §2b instruction cards ───────────────────────────────────────────────────────────────────────────────────

  private cardsFor(pr: ProjectRead, entries: ReadonlyArray<MomentumUnionEntry>, paused: boolean, parked: boolean, now: number, limits: OwnerFixLimits, res: OwnerFixPassResult): void {
    const ops = this.d.cards;
    if (!ops) return;
    // A board card that closed outside the pass (the feature-off sweep while Momentum was off, or a person) is recorded
    // closed first, so the plan never keeps it and the anti-nag reopen counts from it.
    for (const c of pr.cards) {
      if (!c.open || !c.boardCardId) continue;
      const how = ops.closedHow(c.boardCardId);
      if (!how) continue;
      const reason = how === 'feature-off' ? 'feature-off' : 'ineligible';
      if (this.write('owner-card', pr.key, ['card', c.cardId, 'closed', String(c.openedAt)], { cardId: c.cardId, lineage: c.lineage, waitId: c.waitId, waitRevision: c.waitRevision, service: c.service, state: 'closed', closeReason: reason, boardCardId: c.boardCardId, at: now })) {
        c.open = false; c.closedAt = now; c.closeReason = reason; pr.closes.push({ lineage: c.lineage, at: now, reason }); res.cardsClosed++;
      }
    }
    const plan = planOwnerCards({ owner: pr.owner, cards: pr.cards, closes: pr.closes, paused, parked, now, limits });
    for (const { card, reason } of plan.close) {
      const text = reason === 'wait-ended' ? 'The step reads as done: the agent checked it, and the project carries on.'
        : reason === 'owner-paused' ? 'You paused this project, so this step is not needed now.'
        : reason === 'parked' ? 'The Chief of Staff parked this project; this step is not needed now.'
        : 'This step is no longer needed from you.';
      if (card.boardCardId) { const c = ops.close(card.boardCardId, text, `${card.cardId}|${reason}|${card.openedAt}`); if (!c.ok) { this.log(`card not closed for ${pr.key}: ${c.error}`); continue; } }
      if (this.write('owner-card', pr.key, ['card', card.cardId, 'closed', String(card.openedAt)], { cardId: card.cardId, lineage: card.lineage, waitId: card.waitId, waitRevision: card.waitRevision, service: card.service, state: 'closed', closeReason: reason, ...(card.boardCardId ? { boardCardId: card.boardCardId } : {}), at: now })) res.cardsClosed++;
    }
    const keep = plan.keep;
    if (keep?.boardCardId) {
      this.doneTaps(pr, entries, keep, now, limits);
      if (keep.instruction) {
        const r = ops.open({ boardCardId: keep.boardCardId, conversationKey: pr.key, projectTitle: this.safe(() => this.d.projectTitle?.(pr.key) ?? pr.key, pr.key), instruction: keep.instruction });
        if (!r.ok) this.log(`card not reopened for ${pr.key}: ${r.error}`);
      }
    }
    const o = plan.open;
    if (o && o.action?.instruction) {
      const cardId = momentumCardId(pr.key, o.lineage);
      const boardCardId = boardCardIdFor(cardId, now);
      // Persist the ID before the board can create the card. A later pass retries that same card.
      if (!this.write('owner-card', pr.key, ['card', cardId, 'open', String(now)], { cardId, lineage: o.lineage, waitId: o.waitId, waitRevision: o.revision, service: o.action.service, state: 'open', instruction: o.action.instruction, boardCardId, at: now })) return;
      const r = ops.open({ boardCardId, conversationKey: pr.key, projectTitle: this.safe(() => this.d.projectTitle?.(pr.key) ?? pr.key, pr.key), instruction: o.action.instruction });
      if (!r.ok) { this.log(`card not opened for ${pr.key}: ${r.error}`); return; }
      res.cardsOpened++;
    }
  }

  /** The Done tap: `owner-reported-done` (no authority) and one judge look, limited; an unresolved look keeps the card open. */
  private doneTaps(pr: ProjectRead, entries: ReadonlyArray<MomentumUnionEntry>, card: ReturnType<typeof foldOwnerCards>['cards'][number], now: number, limits: OwnerFixLimits): void {
    const ops = this.d.cards!;
    const prior = ownerReportedDone(entries, pr.key, card.cardId);
    const seen = new Set(prior.map((p) => p.tapId).filter((x): x is string => !!x));
    const taps = ops.doneTaps(card.boardCardId!).filter((t) => t.at >= card.openedAt && !seen.has(t.tapId));
    const looks = [...prior];
    for (const t of taps) {
      const look = doneLookDecision(looks, now, limits);
      if (!this.write('owner-reported-done', pr.key, ['done', card.cardId, t.tapId], { cardId: card.cardId, lineage: card.lineage, tapId: t.tapId.slice(0, 120), look, at: now })) continue;
      looks.push({ tapId: t.tapId, at: now, look });
      if (look === 'triggered') this.d.requestLook?.(pr.key, card.waitId);
    }
    // A look after the last Done that still reads blocking: say so on the card (the card stays open).
    const lastDone = [...prior, ...looks].filter((p) => p.look === 'triggered').map((p) => p.at).sort((a, b) => b - a)[0];
    const info = pr.owner.find((x) => x.lineage === card.lineage);
    if (lastDone && info && info.judgedAt !== null && info.judgedAt > lastDone && info.blockedNodes.length) ops.notDoneYet(card.boardCardId!);
  }

  // ── §3 agent-fixable waits ──────────────────────────────────────────────────────────────────────────────────

  private async fixesFor(pr: ProjectRead, entries: ReadonlyArray<MomentumUnionEntry>, episodes: Map<string, FixEpisodeState>, registry: ReturnType<typeof latestRegistry>, config: ResourceConfig[], paused: boolean, parked: boolean, now: number, limits: OwnerFixLimits, res: OwnerFixPassResult): Promise<void> {
    const key = pr.key;
    const raws = rawRevisions(entries, key);
    const judgments = standingJudgments(pr.view, entries, now);
    const fresh = latestFreshness(entries, key);
    const attached = Array.isArray(fresh?.resourceRefs) ? (fresh!.resourceRefs as unknown[]).filter((x): x is string => typeof x === 'string') : [];
    const { candidates, invalid } = fixCandidates(pr.view, judgments, (w) => waitLineage(w, raws), attached, now, limits);
    const unresolved = unresolvedLineages(entries, key);
    const requests = this.reqs;
    const req = (cause: CosRequestCause, lineage: string, fields: Record<string, unknown>) => this.request(key, 'escalation', cause, lineage, [cause, String(fields.resourceId ?? ''), String(fields.fixKind ?? '')], fields, requests, now);
    const unresolvedOnce = (lineage: string, reason: string, extra: Record<string, unknown> = {}) => {
      if (unresolved.get(lineage)?.has(reason)) return false;
      this.write('fix-unresolved', key, ['unresolved', lineage, reason], { lineage, reason, ...extra, at: now });
      (unresolved.get(lineage) ?? unresolved.set(lineage, new Set()).get(lineage)!).add(reason);
      return true;
    };
    // "Any doubt" (an invalid agent-fixable answer): one Chief of Staff request, never a handoff or an in-scope action.
    for (const x of invalid) if (unresolvedOnce(x.lineage, 'invalid-answer')) req('fix-unresolved', x.lineage, {});
    for (const c of candidates) {
      this.fixSteps.set(c.lineage, c.answer.fixStep);
      const episodeId = episodeIdOf(key, c.lineage);
      if (episodes.has(episodeId)) continue; // one episode (and one fix wake) per lineage
      // Security settings: any category but `none` goes to one Chief of Staff request marked for the owner's explicit yes.
      if (c.answer.securityCategory !== 'none') {
        if (unresolvedOnce(c.lineage, 'security-category')) req('security-category', c.lineage, { ownerDecisionRequired: 'security-trade-off', fixKind: c.answer.fixKind, ...(c.resourceIds.length === 1 ? { resourceId: c.resourceIds[0] } : {}) });
        continue;
      }
      let fixKind: FixKind = c.answer.fixKind;
      let bound = resolveResource(registry, c.resourceIds, fixKind);
      let downgraded = false;
      if (bound.ok && fixKind === 'safeguard-in-own-scope') {
        const scope = scopeDecision(fixKind, config.find((e) => e.resourceId === (bound as { entry: { resourceId: string } }).entry.resourceId) ?? null, this.safe(() => this.d.bindingScope?.(key) ?? null, null));
        if (scope === 'downgrade') { fixKind = 'handoff-to-owning-session'; downgraded = true; bound = resolveResource(registry, c.resourceIds, fixKind); }
      }
      if (!bound.ok) {
        // An unlisted or ambiguous resource (or no typed evidence): fix-unresolved, one note, no wake.
        if (unresolvedOnce(c.lineage, bound.reason, bound.resourceId ? { resourceId: bound.resourceId } : {})) {
          this.write('remedy-not-started', key, ['not-started', c.lineage, 'fix-unresolved'], { lineage: c.lineage, reason: 'fix-unresolved', at: now });
          req('fix-unresolved', c.lineage, { fixKind, ...(bound.resourceId ? { resourceId: bound.resourceId } : {}) });
        }
        continue;
      }
      const base = { episodeId, lineage: c.lineage, fixKind, resourceId: bound.entry.resourceId, deadline: c.deadline, probe: bound.probe, registryDigest: registry!.digest, affectedNodes: c.affectedNodes.slice(0, 64), ...(c.rootIdle ? {} : { waitId: c.wait.waitId.slice(0, 80) }), ...(downgraded ? { downgraded: true } : {}) };
      if (!this.write('fix-episode', key, ['episode', episodeId, 'opened'], { ...base, stage: 'opened', at: now })) continue;
      res.episodesOpened++;
      this.openedThisPass.add(episodeId);
      const ep: FixEpisodeState = {
        episodeId, conversationKey: key, lineage: c.lineage, fixKind, resourceId: bound.entry.resourceId, deadline: c.deadline, probe: bound.probe, registryDigest: registry!.digest,
        affectedNodes: base.affectedNodes, waitId: c.rootIdle ? null : c.wait.waitId, stage: 'opened', stages: ['opened'], openedAt: now, lastAt: now, handoffAttempts: 0, handoffSentAt: null,
        recipient: null, sharedWith: null, downgraded, fixWakeAt: null, fixWakeRefused: false, ackAt: null, unresolvedAt: null, verifiedAt: null, escalated: false,
      };
      episodes.set(episodeId, ep);
      await this.fixWake(ep, c, entries, paused, parked, now, limits, res);
      if (fixKind === 'handoff-to-owning-session') await this.handoff(ep, bound.owner!, c.answer.fixStep, entries, episodes, now, limits, res);
    }
    // Episodes already running: handoff retries and acknowledgement, the recheck, verification.
    for (const ep of episodes.values()) {
      if (ep.conversationKey !== key || ep.verifiedAt !== null || this.openedThisPass.has(ep.episodeId)) continue;
      const step = this.fixSteps.get(ep.lineage) ?? '';
      const w = ep.waitId ? pr.view.waits.find((x) => x.waitId === ep.waitId) : pr.view.waits.find((x) => x.synthetic === 'root-idle');
      const ended = !w || w.standing.ended;
      if (ended || !episodeActive(ep, now)) {
        if (ended) this.stage(ep, 'verified', now, { });
        continue;
      }
      // A fix wake not yet sent (paused or parked at the time): send it now, within the cap.
      if (ep.fixWakeAt === null && !ep.fixWakeRefused) {
        const c = candidates.find((x) => x.lineage === ep.lineage);
        if (c) await this.fixWake(ep, c, entries, paused, parked, now, limits, res);
      }
      if (ep.fixKind === 'handoff-to-owning-session' && ep.ackAt === null && !ep.escalated && !ep.sharedWith) {
        const owner = registryOwner(latestRegistry(entries), ep);
        if (ep.handoffSentAt === null && owner) await this.handoff(ep, owner, step, entries, episodes, now, limits, res);
        else if (ep.handoffSentAt !== null && now - ep.handoffSentAt >= limits.handoffAckTimeoutMs) {
          // A delivered handoff unacknowledged after 30 minutes becomes a Chief of Staff request.
          this.stage(ep, 'escalated', now, {});
          req('handoff-unacknowledged', ep.lineage, { episodeId: ep.episodeId, fixKind: ep.fixKind, resourceId: ep.resourceId });
        }
      }
      // The recheck: a settled ruling after the episode opened that still blocks means the fix did not take.
      const j = judgments.get(w!.waitId);
      if (ep.unresolvedAt === null && j && !j.couldNotCheck && !j.selfJudged && j.hlc.physical > ep.openedAt && Object.values(j.dispositions).some((v) => v === 'blocks')) {
        this.stage(ep, 'recheck-unresolved', now, {});
        if (unresolvedOnce(ep.lineage, 'recheck-unresolved', { episodeId: ep.episodeId })) req('recheck-unresolved', ep.lineage, { episodeId: ep.episodeId, fixKind: ep.fixKind, resourceId: ep.resourceId });
      }
    }
  }

  private stage(ep: FixEpisodeState, stage: FixEpisodeStage, now: number, extra: Record<string, unknown>): boolean {
    if (ep.stages.includes(stage) && stage !== 'handoff-send-failed') return false;
    const attempt = stage === 'handoff-send-failed' || stage === 'handoff-sent' ? String(ep.handoffAttempts) : '';
    const ok = this.write('fix-episode', ep.conversationKey, ['episode', ep.episodeId, stage, attempt], {
      episodeId: ep.episodeId, lineage: ep.lineage, fixKind: ep.fixKind, resourceId: ep.resourceId, deadline: ep.deadline, probe: ep.probe, registryDigest: ep.registryDigest,
      affectedNodes: ep.affectedNodes, ...(ep.waitId ? { waitId: ep.waitId } : {}), stage, ...extra, at: now,
    });
    if (ok) {
      ep.stage = stage; if (!ep.stages.includes(stage)) ep.stages.push(stage);
      if (stage === 'verified') ep.verifiedAt = now;
      if (stage === 'escalated') ep.escalated = true;
      if (stage === 'recheck-unresolved') ep.unresolvedAt = now;
      if (stage === 'fix-wake-refused') ep.fixWakeRefused = true;
    }
    return ok;
  }

  /** One fix wake per lineage, in the same pass, outside the attempt set; the weekly cap refuses it into a request. */
  private async fixWake(ep: FixEpisodeState, c: FixCandidate, entries: ReadonlyArray<MomentumUnionEntry>, paused: boolean, parked: boolean, now: number, limits: OwnerFixLimits, res: OwnerFixPassResult): Promise<void> {
    if (!this.mayAct() || ep.fixWakeAt !== null || ep.fixWakeRefused) return;
    if (paused || parked) return; // respects owner pause and parking: tried again on a later pass
    if (fixWakesInWeek(entries, ep.conversationKey, now, this.passWakes.get(ep.conversationKey)) >= limits.fixWakesPerWeek) {
      this.stage(ep, 'fix-wake-refused', now, {});
      this.write('remedy-not-started', ep.conversationKey, ['not-started', ep.lineage, 'cap-reached'], { lineage: ep.lineage, reason: 'cap-reached', episodeId: ep.episodeId, at: now });
      this.request(ep.conversationKey, 'escalation', 'cap-reached', ep.lineage, ['cap-reached', 'fix-wake'], { episodeId: ep.episodeId, fixKind: ep.fixKind, resourceId: ep.resourceId }, null, now);
      return;
    }
    let r: { sent: boolean; reason?: string };
    try { r = await this.d.wake(ep.conversationKey, fixWakeBrief(ep, c.answer.fixStep), 'fix-wake', this.mayAct); } catch (e) { r = { sent: false, reason: (e as Error)?.message ?? 'wake-failed' }; } // @silent-fallback-ok: an unsent wake is retried at the next pass
    if (!r.sent) { this.log(`fix wake not sent for ${ep.conversationKey}: ${r.reason ?? 'refused'}`); return; } // retried next pass
    if (this.write('fix-wake-delivered', ep.conversationKey, ['fix-wake', ep.episodeId], { episodeId: ep.episodeId, kind: 'fix', at: now })) { ep.fixWakeAt = now; res.fixWakes++; (this.passWakes.get(ep.conversationKey) ?? this.passWakes.set(ep.conversationKey, new Set()).get(ep.conversationKey)!).add(ep.episodeId); }
    this.stage(ep, 'fix-wake-sent', now, {});
  }

  /** A typed handoff to the registry's owner for the fix kind, deduped per resource and fix kind, 6 a day per receiver. */
  private async handoff(ep: FixEpisodeState, ownerKey: string, fixStep: string, entries: ReadonlyArray<MomentumUnionEntry>, episodes: Map<string, FixEpisodeState>, now: number, limits: OwnerFixLimits, res: OwnerFixPassResult): Promise<void> {
    const requests = this.reqs;
    const open = [...episodes.values()].find((x) => x.episodeId !== ep.episodeId && x.resourceId === ep.resourceId && x.fixKind === ep.fixKind && x.verifiedAt === null && !x.escalated && !x.sharedWith && (x.handoffSentAt !== null || x.handoffAttempts > 0) && episodeActive(x, now));
    if (open) { if (this.stage(ep, 'handoff-shared', now, { sharedWith: open.episodeId })) ep.sharedWith = open.episodeId; return; }
    if (handoffsToToday(entries, ownerKey, now, this.passHandoffs.get(ownerKey)) >= limits.handoffsPerConversationPerDay) {
      this.stage(ep, 'escalated', now, { recipient: ownerKey });
      this.request(ep.conversationKey, 'escalation', 'cap-reached', ep.lineage, ['cap-reached', 'handoff'], { episodeId: ep.episodeId, fixKind: ep.fixKind, resourceId: ep.resourceId, recipient: ownerKey }, requests, now);
      return;
    }
    let to: Recipient | null = null;
    try { to = await this.d.resolveConversation(ownerKey); } catch { to = null; } // @silent-fallback-ok: an unresolved recipient is a failed send, retried and then escalated
    if (!this.mayAct()) return;
    let delivered = false;
    if (to) {
      try { delivered = (await this.d.sendRequest(to, handoffMessage(ep, fixStep))).delivered; } catch { delivered = false; } // @silent-fallback-ok: a failed send is retried once per pass, at most 3 times
    }
    if (!this.mayAct()) return;
    ep.handoffAttempts += 1;
    if (delivered) { this.stage(ep, 'handoff-sent', now, { recipient: ownerKey, handoffAttempts: ep.handoffAttempts }); ep.handoffSentAt = now; ep.recipient = ownerKey; res.handoffs++; (this.passHandoffs.get(ownerKey) ?? this.passHandoffs.set(ownerKey, new Set()).get(ownerKey)!).add(ep.episodeId); return; }
    this.stage(ep, 'handoff-send-failed', now, { recipient: ownerKey, handoffAttempts: Math.min(3, ep.handoffAttempts) });
    if (ep.handoffAttempts >= limits.sendRetries) {
      this.stage(ep, 'escalated', now, { recipient: ownerKey });
      this.request(ep.conversationKey, 'escalation', 'handoff-failed', ep.lineage, ['handoff-failed'], { episodeId: ep.episodeId, fixKind: ep.fixKind, resourceId: ep.resourceId, recipient: ownerKey }, requests, now);
    }
  }

  // ── §3 release wakes ────────────────────────────────────────────────────────────────────────────────────────

  private async releaseWakes(pr: ProjectRead, entries: ReadonlyArray<MomentumUnionEntry>, episodes: Map<string, FixEpisodeState>, paused: boolean, parked: boolean, now: number, limits: OwnerFixLimits, res: OwnerFixPassResult): Promise<void> {
    if (paused || parked) return;
    const key = pr.key;
    // Tracked waits: those with a fix episode, a Momentum card or a Chief of Staff request (an owner card's resolution or a verified fix).
    const tracked = new Set<string>();
    for (const ep of episodes.values()) if (ep.conversationKey === key) tracked.add(ep.lineage);
    for (const c of pr.cards) tracked.add(c.lineage);
    for (const r of foldCosRequests(entries).values()) if (r.conversationKey === key && (r.kind === 'approval' || r.kind === 'credential')) tracked.add(r.lineage);
    if (!tracked.size) return;
    const raws = rawRevisions(entries, key);
    const judgments = standingJudgments(pr.view, entries, now);
    const done = new Set(s12Rows(entries, ['fix-wake-delivered'], key).filter((r) => r.body.kind === 'release').map((r) => String(r.body.wakeKey ?? '')));
    const runnable = new Set(pr.view.nodes.filter((n) => n.runnable && !n.heldByWait).map((n) => n.nodeId));
    const byNode = new Map<string, number>();
    for (const w of pr.view.waits) {
      if (!w.standing.ended || w.synthetic === 'dependency') continue;
      const lineage = w.synthetic === 'root-idle' ? null : waitLineage(w, raws);
      const ep = [...episodes.values()].find((e) => e.conversationKey === key && (e.waitId === w.waitId || (!e.waitId && w.synthetic === 'root-idle')));
      if (!(lineage && tracked.has(lineage)) && !ep) continue;
      const endedAt = judgments.get(w.waitId)?.hlc.physical ?? 0;
      if (now - endedAt > limits.releaseWindowMs) continue;
      const nodes = [...new Set([...w.holds, ...(w.synthetic === 'root-idle' && ep ? ep.affectedNodes : [])])];
      for (const n of nodes) if (runnable.has(n)) byNode.set(n, Math.max(byNode.get(n) ?? 0, endedAt));
    }
    // One wake for the nodes that became runnable together; at most once per node becoming runnable.
    const fresh = [...byNode].filter(([n, at]) => !done.has(`release:${n}:${at}`));
    if (!fresh.length) return;
    const nodes = fresh.map(([n]) => n).sort();
    const wakeKey = `release:${fresh.map(([n, at]) => `${n}@${at}`).sort().join(',')}`.slice(0, 120);
    let r: { sent: boolean; reason?: string };
    try { r = await this.d.wake(key, releaseWakeBrief(nodes, wakeKey), 'release-wake', this.mayAct); } catch (e) { r = { sent: false, reason: (e as Error)?.message ?? 'wake-failed' }; } // @silent-fallback-ok: an unsent wake is retried at the next pass
    if (!r.sent) { this.log(`release wake not sent for ${key}: ${r.reason ?? 'refused'}`); return; }
    for (const [n, at] of fresh) this.write('fix-wake-delivered', key, ['release', n, String(at)], { episodeId: releaseEpisodeId(`release:${n}:${at}`), kind: 'release', nodes: [n], wakeKey: `release:${n}:${at}`.slice(0, 120), at: now });
    res.releaseWakes++;
  }

  // ── escalation notes (§1, §5) ───────────────────────────────────────────────────────────────────────────────

  private notesFor(pr: ProjectRead, requests: Map<string, CosRequestState>, entries: ReadonlyArray<MomentumUnionEntry>, now: number, limits: OwnerFixLimits): void {
    if (!pr.states.waits.some(w => w.unknown || w.why === 'horizon')) return;
    const probes = probeRows(entries, pr.key);
    const settled = settledByLineage(entries, pr.key, pr.view);
    const threshold = this.safe(() => this.d.waitStateLimits?.() ?? WAIT_STATE_LIMITS, WAIT_STATE_LIMITS).unknownAfterFailedProbes;
    for (const wait of pr.states.waits) {
      const row = pr.view.waits.find(w => w.waitId === wait.waitId);
      if (!row) continue;
      const add = (cause: 'horizon' | 'unknown', began: number, alarmSource?: string) => {
        const alarmWait = cosRequestId([wait.waitId]);
        const alarmRevision = cosRequestId([row.revision]);
        const prior = [...requests.values()].filter(r => r.conversationKey === pr.key && r.lineage === wait.lineage &&
          r.cause === cause && (!r.fields.alarmSource || r.fields.alarmSource === alarmSource) &&
          (!r.fields.alarmWait || r.fields.alarmWait === alarmWait));
        // Old rows lack source identity. Do not replay their original event,
        // but a new failed streak or a later horizon starts a new incident.
        if (prior.some(r => activeAlarm(r, now, limits) || r.firstAt >= began)) return;
        const last = prior.sort((a, b) => b.at - a.at)[0];
        this.request(pr.key, 'escalation', cause, wait.lineage, [cause, alarmWait, alarmSource ?? '', last?.requestId ?? 'first'],
          { alarmWait, alarmRevision, ...(alarmSource ? { alarmSource } : {}) }, requests, now);
      };
      if (wait.why === 'horizon') add('horizon', wait.horizonAt ?? row.hlc.physical);
      if (wait.unknown) for (const src of wait.sourceIds) {
        const id = storedSourceId(src);
        const streak = probeStreak(probes, wait.lineage, settled.get(wait.lineage) ?? null, id);
        if (streak.failed >= threshold && streak.firstFailedAt !== null) add('unknown', streak.firstFailedAt, cosRequestId([id]));
      }
    }
  }

  /**
   * One internal letter when a tracked project could not be read for 30 minutes. Two failed looks that far apart prove
   * it, never silence after one. The times stand in a replicated record (MomentumUnread), so a restart or a move keeps
   * them. One letter per spell: a second one needs a successful look after the start of the first.
   */
  private unreadable(pr: ProjectRead, entries: ReadonlyArray<MomentumUnionEntry>, now: number): void {
    const t = unreadTimes(entries, pr.key);
    if (t.since === null || t.at - t.since < UNREAD_ALARM_MS || !this.unreadMatters(pr.view)) return;
    if ([...this.reqs.values()].some(r => r.conversationKey === pr.key && unreadAlarm(r) && !unreadEnded(r, t.readAt))) return;
    const start = String(t.since);
    const lineage = cosRequestId([UNREADABLE, pr.key, start]).slice(4, 36); // the 32 hex digits a record's lineage has to be
    this.request(pr.key, 'escalation', 'unknown', lineage, [UNREADABLE], { alarmSource: UNREADABLE, alarmRevision: start }, null, now);
  }

  /** Asked when the request is made and again just before it goes out: a project that rests meanwhile needs no letter. */
  private unreadMatters(view: ProjectRead['view']): boolean {
    const key = view.conversationKey;
    // A state that cannot be read does not silence this letter: that is what it is about.
    return view.nodes.some(n => n.status !== 'done' && n.status !== 'dropped') && !this.safe(() => this.d.isOwnerPaused(key), false)
      && !this.safe(() => this.d.isParked(key), false) && !this.safe(() => this.d.isClosed?.(key) === true, false);
  }

  private alarmRecord(r: CosRequestState, suffix: string, now: number, patch: Record<string, unknown>): boolean {
    return this.write('cos-request', r.conversationKey, ['req', r.requestId, suffix], {
      requestId: r.requestId, kind: r.kind, ...(r.cause ? { cause: r.cause } : {}), lineage: r.lineage,
      ...r.fields, sendAttempts: r.sendAttempts, state: r.state, ...(r.sentTo ? { sentTo: r.sentTo } : {}),
      at: now, ...patch,
    });
  }

  /** Only positive evidence can retire a cause. Other causes keep their own ids and stay open. */
  private resolved(r: CosRequestState, entries: ReadonlyArray<MomentumUnionEntry>): boolean {
    const key = r.conversationKey;
    if (unreadAlarm(r)) return unreadEnded(r, unreadTimes(entries, key).readAt);
    const id = r.fields.deliveryId;
    if (r.cause === 'delivery-stuck' && typeof id === 'string') {
      if (receiptsListing(entries, key, id).length ||
          s12Rows(entries, ['delivery-reservation'], key).some(x => x.body.deliveryId === id && (x.body.state === 'consumed' || x.body.state === 'cancelled'))) return true;
    }
    if (r.cause === 'delivery-stuck' && r.fields.subCause === 'takeover-unfenced') {
      // The lineage includes the successor machine and this takeover's start.
      // Generation alone only orders reservations within a single machine.
      return s12Rows(entries, ['delivery-reservation'], key).some(x => x.at >= r.firstAt && x.body.fencedTakeover === r.lineage);
    }
    if (typeof r.fields.episodeId === 'string' || r.cause === 'fix-unresolved') {
      const ep = foldFixEpisodes(entries).get(typeof r.fields.episodeId === 'string' ? r.fields.episodeId : episodeIdOf(key, r.lineage));
      if (ep?.conversationKey === key && ep.lineage === r.lineage && ep.verifiedAt !== null) return true;
    }
    if (r.cause === 'delivery-stuck') return false;
    if (r.cause === 'unknown') {
      const probes = probeRows(entries, key).filter(p => p.lineage === r.lineage);
      // Older requests do not name a source. Require recovery of every source known to have failed.
      const sources = r.fields.alarmSource ? [r.fields.alarmSource] :
        [...new Set(probes.filter(p => p.outcome === 'failed' && p.at <= r.firstAt).map(p => cosRequestId([p.sourceId])))];
      if (sources.length && sources.every(src => probes.some(p =>
          p.outcome === 'ok' && p.at > r.firstAt && cosRequestId([p.sourceId]) === src))) return true;
    }
    const view = foldProjectMomentum(key, entries, this.now());
    const raw = rawRevisions(entries, key);
    // For an older request reconstruct membership at intake. Absence by
    // itself is never an end, even when the union read was complete.
    const atIntake = () => entries.filter(e => {
      const d = e.data as { hlc?: { physical: number } };
      return d.hlc && d.hlc.physical <= r.firstAt;
    });
    const original = () => {
      const before = atIntake();
      const old = foldProjectMomentum(key, before, r.firstAt);
      const raws = rawRevisions(before, key);
      const refs = latestFreshness(before, key)?.resourceRefs;
      const attached = Array.isArray(refs) ? refs.filter((v): v is string => typeof v === 'string') : [];
      const prior = old.waits.filter(w => r.fields.alarmWait ? cosRequestId([w.waitId]) === r.fields.alarmWait :
        waitLineage(w, raws) === r.lineage || (w.synthetic === 'root-idle' &&
          rootIdleLineage(key, w.holds[0] ?? '', resourceIdsOf(w, attached)) === r.lineage));
      return prior.length === 1 ? { wait: prior[0], old } : undefined;
    };
    const matches = view.waits.filter(w => r.fields.alarmWait ? cosRequestId([w.waitId]) === r.fields.alarmWait : waitLineage(w, raw) === r.lineage);
    let wait = matches.length === 1 ? matches[0] : undefined;
    if (!wait) {
      const prior = original();
      if (!prior) return false;
      const prev = prior.wait;
      wait = view.waits.find(w => w.waitId === prev.waitId);
      if (!wait) {
        const node = view.nodes.find(n => n.nodeId === prev.holds[0]);
        if (!node) return false;
        if (prev.synthetic === 'root-idle') return node.status === 'done' || node.status === 'dropped' ||
          view.nodes.some(n => n.runnable) ||
          computeWaitStates(view, entries, this.now(), this.safe(() => this.d.waitStateLimits?.() ?? WAIT_STATE_LIMITS, WAIT_STATE_LIMITS),
            { confirmedOwnerWaits: true }).waits.some(w => w.counts && w.covers.length > 0);
        if (prev.synthetic === 'dependency') {
          const from = prior.old.nodes.find(n => n.nodeId === node.nodeId);
          const edge = from?.externalDeps.find(e => e.kind === 'cross-project' && prev.waitId === dependencyWaitId(node.nodeId, e.ref));
          return !!edge && (!node.dependsOn.includes(edge.ref) || node.externalDeps.some(e => e.ref === edge.ref && e.met));
        }
        return false;
      }
    }
    if (wait.standing.ended) return true;
    const correctedParty = r.cause === 'owner-not-confirmed' && wait.accountableParty !== 'owner' && !!r.fields.alarmRevision;
    if (!wait.synthetic && wait.hlc.physical > r.firstAt && (correctedParty || waitLineage(wait, raw) !== r.lineage) &&
        (!r.fields.alarmRevision || cosRequestId([wait.revision]) !== r.fields.alarmRevision)) return true;
    if (r.cause !== 'horizon' && r.cause !== 'owner-not-confirmed') return false;
    const judgment = standingJudgments(view, entries, this.now()).get(wait.waitId);
    if (r.cause === 'owner-not-confirmed' && judgment?.answers?.ownerConfirm !== 'confirmed') return false;
    return !!judgment && !judgment.selfJudged && !judgment.objectiveOnly && !judgment.couldNotCheck && judgment.hlc.physical > r.firstAt &&
      Object.values(judgment.dispositions).some(v => v === 'blocks' || v === 'not-blocking');
  }

  private retire(r: CosRequestState, entries: ReadonlyArray<MomentumUnionEntry>): boolean {
    if (!this.resolved(r, entries)) return false;
    this.alarmRecord(r, 'resolved', this.now(), { state: 'withdrawn', alarmStale: undefined });
    return true;
  }

  private async alarmPass(key: string, unread: boolean, now: number, limits: OwnerFixLimits, res: OwnerFixPassResult): Promise<void> {
    const group = `${key}\u0000${unread}`;
    if (sendingAlarms.has(group)) return;
    sendingAlarms.add(group);
    try {
      const read = this.d.readUnion();
      if (!read.complete || !this.mayAct()) return;
      const history = [...foldCosRequests(read.entries).values()].filter(r => r.conversationKey === key && projectAlarm(r) && unreadAlarm(r) === unread);
      // Attach before retiring. A receipt may have arrived between the second
      // cause and this pass. Replay only this project's evidence at intake so a
      // repair proven before the new cause still permits a new alarm.
      const active = history.filter(r => activeAlarm(r, now, limits))
        .sort((a, b) => a.firstAt - b.firstAt || a.requestId.localeCompare(b.requestId));
      const earlier: CosRequestState[] = [];
      for (const r of active) {
        if (!r.fields.alarmId && earlier.length) {
          const atIntake = read.entries.filter(e => {
            const d = e.data as { conversationKey?: string; hlc?: { physical: number } };
            return d.hlc && d.hlc.physical <= r.firstAt;
          });
          const prior = earlier.find(x => !this.resolved(x, atIntake));
          if (prior) {
            const alarmId = prior.fields.alarmId ?? prior.requestId;
            if (!this.alarmRecord(r, 'attach', now, { alarmId })) return;
            r.fields.alarmId = alarmId;
          }
        }
        earlier.push(r);
      }
      const open = active.filter(r => !this.retire(r, read.entries));
      if (!open.length) return;
      // The id and the recipient survive the individual cause that first raised the alarm.
      // Adopt sent legacy requests too, including those already acknowledged.
      const anchor = open.find(r => r.fields.alarmId) ?? open.find(r => r.sentAt !== null) ?? open[0];
      const alarmId = String(anchor.fields.alarmId ?? anchor.requestId);
      for (const r of open) {
        if (r.fields.alarmId === alarmId) continue;
        if (!this.alarmRecord(r, 'attach', now, { alarmId })) return;
        r.fields.alarmId = alarmId;
      }
      for (const route of ['chief', 'diagnosis'] as const) {
        const sent = history.some(r => r.fields.alarmId === alarmId &&
          (r.sentAt !== null || r.fields.alarmSending === true) && (r.fields.alarmRoute ?? 'chief') === route);
        if (sent) continue;
        for (const r of open) {
          if (r.sentAt !== null || r.ackAt !== null || r.state === 'fallback-note' || alarmRoute(r, this.fixSteps.get(r.lineage)) !== route ||
              (r.sendAttempts >= limits.sendRetries && now - r.at < 60 * 60_000) || r.fields.alarmStale) continue;
          let to: Recipient | null = null;
          try {
            to = this.d.resolveAlarm ? await this.d.resolveAlarm(route) :
              route === 'chief' ? await this.d.resolveChiefOfStaff() : null;
          } catch { this.log('Project alarm recipient unavailable.'); }
          if (!to || !this.mayAct()) break;
          const current = this.d.readUnion();
          if (!current.complete || !this.mayAct()) return;
          const currentRequests = foldCosRequests(current.entries);
          if ([...currentRequests.values()].some(x => x.conversationKey === key && x.fields.alarmId === alarmId &&
              (x.fields.alarmRoute ?? 'chief') === route && (x.sentAt !== null || x.fields.alarmSending))) break;
          const latest = currentRequests.get(r.requestId);
          if (!latest || latest.state === 'withdrawn' || latest.sentAt !== null || latest.ackAt !== null ||
              latest.fields.alarmSending || latest.sendAttempts !== r.sendAttempts) return;
          if (this.retire(r, current.entries)) continue;
          if (unread && !this.unreadMatters(foldProjectMomentum(key, current.entries, now))) return;
          const attempts = Math.min(3, r.sendAttempts + 1);
          // Journal before sending. An interrupted send is uncertain and must not
          // become a duplicate Chief alert after a restart or change of lease.
          const dispatch = { alarmRoute: route, sendAttempts: attempts };
          if (!this.alarmRecord(r, 'dispatch-' + attempts + '-' + now, now, { ...dispatch, alarmSending: true })) return;
          const msg = unread ? {
            subject: 'A tracked project could not be read for 30 minutes',
            body: `Nobody could read the progress of ${key} since ${new Date(unreadTimes(current.entries, key).since ?? r.firstAt).toISOString()}. Please find out which machine has it, whether its session runs, and what is missing. This is internal: no message to a person and no wake. Request ${r.requestId}.`,
          } : route === 'chief' ? cosRequestMessage({ ...r, fixStep: this.fixSteps.get(r.lineage) ?? null }) : {
            subject: 'Project Momentum needs to diagnose an open project alarm',
            body: `Please identify the cause and the next repair for ${key}. Check request ${r.requestId} in alarm ${alarmId} (${r.cause ?? 'cause missing'}). Keep this investigation internal.`,
          };
          let delivered: boolean;
          try {
            const answer = await this.d.sendRequest(to, msg);
            if (answer.uncertain) {
              this.log('Project alarm delivery is uncertain.');
              return;
            }
            delivered = answer.delivered;
          }
          catch { this.log('Project alarm delivery is uncertain.'); return; }
          this.alarmRecord(r, 'result-' + attempts + '-' + now, now, { ...dispatch, state: delivered ? 'sent' : 'send-failed',
            ...(delivered ? { sentTo: to.conversationKey } : {}) });
          if (delivered) res.requestsSent++;
          break;
        }
      }
    } finally { sendingAlarms.delete(group); }
  }

  // ── §2a sending requests ────────────────────────────────────────────────────────────────────────────────────

  private async sendRequests(now: number, limits: OwnerFixLimits, res: OwnerFixPassResult): Promise<void> {
    const read = this.d.readUnion();
    if (!read.complete) return;
    const interval = this.d.passIntervalMs ?? 180_000;
    const alarms = new Set<string>();
    for (const r of foldCosRequests(read.entries).values()) {
      if (!this.mayAct()) return;
      if (projectAlarm(r)) {
        // A legacy request that expired before grouping still needs its
        // withdrawal record. An attached alarm needs evidence of resolution.
        if (!r.fields.alarmId && requestOpen(r) && now - r.firstAt > limits.requestStaleMs) {
          this.withdraw(r, { requestId: r.requestId, kind: r.kind, ...(r.cause ? { cause: r.cause } : {}), lineage: r.lineage, ...r.fields }, now, 'stale');
          continue;
        }
        const group = `${r.conversationKey}\u0000${unreadAlarm(r)}`;
        if (activeAlarm(r, now, limits) && !alarms.has(group)) {
          alarms.add(group);
          await this.alarmPass(r.conversationKey, unreadAlarm(r), now, limits, res);
        }
        continue;
      }
      if (r.ackAt !== null) continue;
      if (r.state === 'fallback-note' || r.state === 'withdrawn') continue;
      const fields = { ...r.fields };
      const base = { requestId: r.requestId, kind: r.kind, ...(r.cause ? { cause: r.cause } : {}), lineage: r.lineage, ...fields };
      // S3: anything open older than the stale horizon (the feature was off, or no pass ran) is withdrawn, never sent late
      // and never turned into a late daily note.
      if (now - r.firstAt > limits.requestStaleMs) { this.withdraw(r, base, now, 'stale'); continue; }
      if (r.state === 'sent') {
        // N1: from the replicated send time, so a restart or a lease move neither resets nor skips the count.
        if (r.sentAt !== null && now - r.sentAt > limits.unackedPassesBeforeNote * interval) this.fallback(r, base, now);
        continue;
      }
      if (r.sendAttempts >= limits.sendRetries) { this.fallback(r, base, now); continue; }
      let to: Recipient | null = null;
      try { to = await this.d.resolveChiefOfStaff(); } catch { to = null; } // @silent-fallback-ok: no Chief of Staff resolved is a failed send, retried and then the daily note
      if (!this.mayAct()) return;
      let delivered = false;
      if (to) {
        const msg = cosRequestMessage({ requestId: r.requestId, kind: r.kind, cause: r.cause, conversationKey: r.conversationKey, fields, fixStep: this.fixSteps.get(r.lineage) ?? null, correctedAccountableParty: typeof r.fields.corrected === 'string' ? r.fields.corrected : null });
        try { delivered = (await this.d.sendRequest(to, msg)).delivered; } catch { delivered = false; } // @silent-fallback-ok: retried once per pass, at most 3 times, then the daily note
      }
      const attempts = Math.min(3, r.sendAttempts + 1);
      if (this.write('cos-request', r.conversationKey, ['req', r.requestId, delivered ? 'sent' : 'send-failed', String(attempts)], { ...base, sendAttempts: attempts, state: delivered ? 'sent' : 'send-failed', ...(delivered && to ? { sentTo: to.conversationKey } : {}), at: now })) {
        if (delivered) res.requestsSent++;
      }
    }
  }

  /** The request was never acknowledged (or could not be sent): the loop's daily note says so, once. */
  private fallback(r: CosRequestState, base: Record<string, unknown>, now: number): void {
    if (!this.write('cos-request', r.conversationKey, ['req', r.requestId, 'fallback-note'], { ...base, sendAttempts: Math.min(3, r.sendAttempts), state: 'fallback-note', ...(r.sentTo ? { sentTo: r.sentTo } : {}), at: now })) return;
    const what = r.kind === 'approval' ? 'an approval' : r.kind === 'credential' ? 'a credential' : 'a project that needs a decision';
    try { this.d.dailyNote?.(r.conversationKey, `Project Momentum asked the Chief of Staff about ${what} for ${this.safe(() => this.d.projectTitle?.(r.conversationKey) ?? r.conversationKey, r.conversationKey)} and has no answer yet.`); } catch { /* @silent-fallback-ok: the record stands; the note is the fallback's voice */ }
  }

  /** S3: a request whose wait ended (or that went stale while nothing ran) is withdrawn, once; it is never sent again. */
  private withdraw(r: CosRequestState, base: Record<string, unknown>, now: number, why: 'ended' | 'stale'): void {
    if (this.write('cos-request', r.conversationKey, ['req', r.requestId, 'withdrawn'], { ...base, sendAttempts: Math.min(3, r.sendAttempts), state: 'withdrawn', ...(r.sentTo ? { sentTo: r.sentTo } : {}), at: now })) {
      r.state = 'withdrawn';
      this.log(`request ${r.requestId} withdrawn (${why})`);
    }
  }

  /** S3: open requests of a project whose wait lineage no longer stands are withdrawn. */
  private withdrawEnded(key: string, live: ReadonlySet<string>, now: number): void {
    for (const r of this.reqs.values()) {
      if (r.conversationKey !== key || projectAlarm(r) || !requestOpen(r) || live.has(r.lineage)) continue;
      const base = { requestId: r.requestId, kind: r.kind, ...(r.cause ? { cause: r.cause } : {}), lineage: r.lineage, ...r.fields };
      this.withdraw(r, base, now, 'ended');
    }
  }

  // ── acknowledgements (the routes) ───────────────────────────────────────────────────────────────────────────

  /**
   * A `cos-request-ack`, server-written, keyed by the request id: a resend after a restart never writes a second record.
   * S1: only the conversation the request was delivered to may acknowledge it (the caller's bind-token conversations),
   * a request never sent cannot be acknowledged, and the record stores who acknowledged it.
   */
  ackRequest(requestId: string, by: { conversationKeys: ReadonlyArray<string>; session: string }): { outcome: 'acked' | 'already' | 'unknown-request' | 'not-sent' | 'wrong-recipient' | 'gated' | 'off' } {
    if (!this.safe(() => this.d.enabled(), false)) return { outcome: 'off' };
    if (!this.safe(() => this.d.gateOpen(), false)) return { outcome: 'gated' };
    const read = this.d.readUnion();
    const r = read.complete ? foldCosRequests(read.entries).get(requestId) : undefined;
    if (!r) return { outcome: 'unknown-request' };
    if (r.sentAt === null || !r.sentTo) return { outcome: 'not-sent' };
    if (!by.conversationKeys.includes(r.sentTo)) return { outcome: 'wrong-recipient' };
    if (r.ackAt !== null) return { outcome: 'already' };
    return this.write('cos-request-ack', r.conversationKey, ['ack', requestId], { requestId, byConversation: r.sentTo, bySession: by.session.slice(0, 120), at: this.now() }) ? { outcome: 'acked' } : { outcome: 'gated' };
  }

  /** A `handoff-ack` for one episode (idempotent per episode), from the owning conversation the handoff went to only. */
  ackHandoff(episodeId: string, by: { conversationKeys: ReadonlyArray<string>; session: string }): { outcome: 'acked' | 'already' | 'unknown-episode' | 'not-sent' | 'wrong-recipient' | 'gated' | 'off' } {
    if (!this.safe(() => this.d.enabled(), false)) return { outcome: 'off' };
    if (!this.safe(() => this.d.gateOpen(), false)) return { outcome: 'gated' };
    const read = this.d.readUnion();
    const ep = read.complete ? foldFixEpisodes(read.entries).get(episodeId) : undefined;
    if (!ep) return { outcome: 'unknown-episode' };
    if (ep.handoffSentAt === null || !ep.recipient) return { outcome: 'not-sent' };
    if (!by.conversationKeys.includes(ep.recipient)) return { outcome: 'wrong-recipient' };
    if (ep.ackAt !== null) return { outcome: 'already' };
    return this.write('handoff-ack', ep.conversationKey, ['ack', episodeId], { episodeId, byConversation: ep.recipient, bySession: by.session.slice(0, 120), at: this.now() }) ? { outcome: 'acked' } : { outcome: 'gated' };
  }

  /** §1 for the Chief of Staff loop's facet read. */
  openRequest(r: CosRequestState): boolean { return requestOpen(r); }

  /** Is a fix episode already running for this wait (the judge's recheck rule reads it)? */
  episodeOpenFor(entries: ReadonlyArray<MomentumUnionEntry>, conversationKey: string, w: FoldedWait, now: number): boolean {
    const raws = rawRevisions(entries, conversationKey);
    const lineage = w.synthetic === 'root-idle' ? null : waitLineage(w, raws);
    for (const ep of foldFixEpisodes(entries).values()) {
      if (ep.conversationKey !== conversationKey || !episodeActive(ep, now)) continue;
      if (lineage ? ep.lineage === lineage : (w.synthetic === 'root-idle' && !ep.waitId)) return true;
    }
    return false;
  }

  /** §3 delivered: for the read route's fix view. */
  delivered(ep: FixEpisodeState, all: ReadonlyMap<string, FixEpisodeState>): boolean { return episodeDelivered(ep, all); }
}

function registryOwner(reg: ReturnType<typeof latestRegistry>, ep: FixEpisodeState): string | null {
  const e = reg?.entries.find((x) => x.resourceId === ep.resourceId);
  return e?.owners[ep.fixKind] ?? null;
}
