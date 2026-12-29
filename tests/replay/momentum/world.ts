/**
 * The Project Momentum replay world (spec §10): the REAL services, wired as projectMomentumRuntime wires them, on
 * one shared in-memory replicated store, a fake clock and scripted edges (the judge's model, the small model,
 * source readers, the Chief of Staff claim, the Work Board). Every record written and every action taken is logged.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MomentumJudgeService, type MomentumJudgeServiceDeps } from '../../../src/core/MomentumJudgeService.js';
import { MomentumWaitCheckService, type MomentumWaitCheckServiceDeps } from '../../../src/core/MomentumWaitCheckService.js';
import { MomentumCaptureService, MomentumWakeService } from '../../../src/core/MomentumCaptureService.js';
import { MomentumTurnEndQueue } from '../../../src/core/MomentumTurnEndQueue.js';
import { planWakeRequest, enrolledKeys, coverage } from '../../../src/core/MomentumStopgapBridge.js';
import { projectMomentumStoreSchema, validateNodeRevision, validateWait } from '../../../src/core/ProjectMomentumRecords.js';
import { createEvidenceReaders } from '../../../src/core/MomentumEvidenceReaders.js';
import { captureFingerprints } from '../../../src/server/projectMomentumCaptureRuntime.js';
import { foldProjectMomentum, type MomentumUnionEntry, type FoldedWait } from '../../../src/core/ProjectMomentumFold.js';
import type { ReplayLogLine } from '../../../src/core/MomentumReplay.js';
import { execFileSync } from 'node:child_process';
import { foldProjectCheckState, chiefOfStaffRecordStoreSchema, buildLinkedProgressEvent, linkedProgressScope, hlcKey, linkedProgressRecordKey, type BindingState, type UnionEntry as CosUnionEntry } from '../../../src/core/ChiefOfStaffStore.js';
import { clampLoopConfig, checkStateConfigFor } from '../../../src/core/ChiefOfStaffLoop.js';
import { computeWaitStates } from '../../../src/core/MomentumWaitStates.js';
import { gatedMomentumWrite } from '../../../src/core/ProjectMomentumRecords.js';
import { MomentumOwnerFixService, type Recipient } from '../../../src/core/MomentumOwnerFixService.js';
import { HeldAccessInventory, type MachineListing, type InventoryItem } from '../../../src/core/MomentumHeldAccess.js';
import { clampOwnerFixLimits, attachedResourceEvidence, resourceRefsIn, resourcesFromConfig } from '../../../src/core/MomentumOwnerFix.js';
import { momentumCardOps } from '../../../src/core/ChiefOfStaffWaitCards.js';
import { WorkBoardService, resolveWorkBoardSettings, type WorkPrincipal } from '../../../src/core/WorkBoardService.js';
import { workCardRecordStoreSchema, type UnionEntry as BoardEntry } from '../../../src/core/WorkCardStore.js';

/** The installed stopgap script (Echo's agent home); its cases skip with a reason where it isn't present (CI). */
export const STOPGAP_SCRIPT = process.env.MOMENTUM_STOPGAP_SCRIPT ?? '';
export function runStopgap(input: Record<string, unknown>): { outcome: string; sent: string[]; posts: Array<Record<string, unknown> | null>; wakes: Array<Record<string, unknown>>; pending: Array<Record<string, unknown>>; stale: string[] } {
  const out = execFileSync('python3', [path.join(__dirname, 'stopgap_probe.py')], { input: JSON.stringify({ script: STOPGAP_SCRIPT, ...input }), encoding: 'utf8', timeout: 20_000 });
  return JSON.parse(out.trim().split('\n').pop()!);
}

/** When the paired fixtures' screens were read: noon Pacific, so a checkpoint they state for 11:59 pm is still ahead. */
export const SCREEN_READ_AT = Date.parse('2026-11-29T20:00:00Z');
/** The stopgap's own idle rule on a fixture's screen. `script` replaces the installed one (a stand-in, or one with another clock). */
export function stopgapIdleDecision(p: { screen: string; idleMin: number }, script = STOPGAP_SCRIPT): { wake: boolean; statedCheckpoint: boolean } {
  return runStopgap({ script, legacyDecision: { screen: p.screen, idleMin: p.idleMin, now: SCREEN_READ_AT / 1000 } }) as unknown as { wake: boolean; statedCheckpoint: boolean };
}

export const KEY = 'telegram:150870';
export const MIN = 60_000;
export const T0 = Date.parse('2026-11-29T08:00:00Z');

export interface WorldOptions {
  /** The judge model's answer per call kind; a function may throw (a transport error) or return any text. */
  judge?: (prompt: string, kind: string) => Promise<string>;
  /** Fingerprints for linked sources (`pr:<n>` ...); null = the read failed. */
  sources?: Record<string, string | null>;
  /**
   * Recorded `gh pr view --json state,mergedAt,headRefOid,commits` answers by PR number. When set for a PR, capture
   * reads it through the production PR reader and fingerprint step instead of `sources`.
   */
  ghPr?: Record<string, Record<string, unknown>>;
  /** The Chief of Staff attempt path's answer. When absent, the world runs the Chief of Staff's own pacing (below). */
  claim?: () => { outcome: string; reason?: string; result?: unknown };
  paused?: boolean;
  parked?: boolean;
  /** Is the project's session mid-turn right now? Absent = unknown. A wake injected while it is working is dropped (gateInject). */
  working?: () => boolean;
  holdsLease?: boolean;
  smallModel?: (p: string) => Promise<string>;
  /** False = the judge's spend ledger refuses (the daily budget is used up). */
  judgeBudget?: () => boolean;
  /**
   * S12 §7: the project is Momentum-enrolled with Momentum on, so the Chief of Staff's pacing carries the repeat-wake
   * floor (the real `checkStateConfigFor` with these keys) and capture writes linked changes into its journal.
   */
  pacing?: { repeatWakeFloorHours?: number; floorWakesPerWeek?: number };
  /** S12 §6: the Chief of Staff checks' progress evidence the capture reads for the drift label (null = unreadable). */
  cosActivity?: () => Array<{ at: number; ids: string[]; truncated: boolean }> | null;
  /** S12 version gate: does every pool machine advertise `stateSync.projectMomentumS12`? Default yes. */
  s12Gate?: () => boolean;
  /** S12b version gate: does every pool machine advertise `stateSync.projectMomentumS12b` too (no S12a peer)? Default yes. */
  s12bGate?: () => boolean;
  /**
   * S12b (docs/specs/project-momentum-s12-states.md §0, §2, §3): the real owner-wait and agent-fixable pass, with a real
   * Work Board for the cards and scripted edges for the inventory, the role-resolved recipients, the sender and the wake.
   */
  s12b?: {
    /** Each pool machine's profile listing this pass (ok false = the machine could not be read). */
    listings?: (w: ReplayWorld) => MachineListing[];
    vault?: InventoryItem[]; capabilities?: InventoryItem[]; access?: InventoryItem[];
    /** `projectMomentum.resources`. */
    resources?: unknown[];
    /** The conversation bound to the Chief of Staff role (null: the agent has none). */
    chiefOfStaff?: () => string | null;
    diagnosis?: string;
    operator?: () => string | null;
    /** Which session and machine hold each conversation now (the pool session list). */
    sessions?: () => Record<string, { machineId: string; session: string }>;
    /** Does a send to this recipient arrive? Default yes. */
    deliver?: (to: Recipient, subject: string) => boolean;
    bindingScope?: () => { repos: string[]; branches: string[]; writeAccess: string[] } | null;
    limits?: Record<string, unknown>;
    fixWakesPerWeek?: number;
  };
}

/** The owner on the replay's Work Board. */
export const OWNER: WorkPrincipal = { kind: 'person', personKey: 'justin', proof: 'pin', isOwner: true };

export class ReplayWorld {
  now = T0;
  readonly entries: MomentumUnionEntry[] = [];
  readonly log: ReplayLogLine[] = [];
  readonly claims: string[] = [];
  /** The text of the claim being made right now (a scripted claim stub reads it). */
  lastClaimText = '';
  /** The machine writing records (its HLC node), so a case can stage writes from two machines. */
  machine = 'replay';
  private seq = 0;
  readonly queue: MomentumTurnEndQueue;
  readonly capture: MomentumCaptureService;
  readonly wake: MomentumWakeService;
  readonly judge: MomentumJudgeService;
  waitCheck: MomentumWaitCheckService;
  readonly refused: Array<{ type: string; reason: string }> = [];
  /**
   * The Chief of Staff's journal as far as pacing reads it: an intent and its `executing` and `started` outcomes per
   * accepted wake. No progress check-events are invented: production writes those only from the Chief of Staff's own
   * check. No stalled verdict is invented either. Without that verdict the replay keeps the normal cadence,
   * attempt limit and weekly breaker. The live loop tests exercise delivered wakes after a stalled verdict.
   */
  readonly cos: CosUnionEntry[] = [];
  private cosSeq = 0;
  cosState() {
    const cfg = clampLoopConfig({});
    if (this.opts.pacing) return foldProjectCheckState(this.cos, KEY, { ...checkStateConfigFor(cfg, { checkCadenceHours: cfg.defaultCadenceHours }, KEY, this.opts.pacing), jitter: undefined }, new Date(this.now), { bindingHlc: this.cosBindingHlc } as BindingState);
    return foldProjectCheckState(this.cos, KEY, { checkCadenceHours: cfg.defaultCadenceHours, maxRestartsWithoutProgress: cfg.maxRestartsWithoutProgress, breakerRestartsPerWeek: cfg.breakerRestartsPerWeek }, new Date(this.now));
  }
  /** The binding the replay's Chief of Staff journal is pinned to (linked changes carry it). */
  readonly cosBindingHlc = { physical: T0 - 86_400_000, logical: 0, node: 'cos' };
  /**
   * S12 §7: Momentum writes a linked change into the Chief of Staff journal, through the store's real validator, keyed
   * by its change key (so two machines writing one change write one record), attributed to the attempt it fell in.
   */
  recordLinkedProgress(conversationKey: string, change: { changeKey: string; firstObservedAt: string; attemptKey: string | null }): { outcome: string } {
    if (!this.opts.pacing) return { outcome: 'disabled' };
    const recordKey = linkedProgressRecordKey(conversationKey, this.cosBindingHlc, change.changeKey, change.firstObservedAt, change.attemptKey);
    if (this.cos.some((row) => row.data.recordKey === recordKey)) {
      this.action('linked-progress-deduped', { changeKey: change.changeKey });
      return { outcome: 'emitted' };
    }
    const hlc = { physical: this.now, logical: ++this.cosSeq, node: this.machine === 'replay' ? 'cos' : this.machine };
    const data = buildLinkedProgressEvent(conversationKey, this.cosBindingHlc, change, new Date(this.now).toISOString())(hlc, hlc.node);
    const ok = data ? chiefOfStaffRecordStoreSchema.validate(data as never, { countDroppedField: () => {}, countJailReject: () => {} } as never) : null;
    if (!data || !ok) { this.action('cos-refused', { type: 'linked-progress' }); return { outcome: 'dropped:invalid' }; }
    this.cos.push({ origin: hlc.node, data: { ...ok, recordKey: data.recordKey, hlc, op: 'put', origin: hlc.node } } as never);
    this.action('linked-progress', { changeKey: change.changeKey, firstObservedAt: change.firstObservedAt, attemptKey: change.attemptKey });
    return { outcome: 'emitted' };
  }
  /** S12 §1: the facet the Chief of Staff loop would read for this project now. */
  waitStates() { return computeWaitStates(this.view(), this.entries, this.now, undefined, { confirmedOwnerWaits: !!this.opts.s12b && this.s12bOpen() }); }
  /** The protocol's gate for a claim: next-action-not-allowed while the backoff runs; parked is the loop's (isParked). */
  cosClaim(): { outcome: string; reason?: string } {
    const st = this.cosState();
    if (st.nextActionAllowedAt && Date.parse(st.nextActionAllowedAt) > this.now) return { outcome: 'rejected', reason: 'next-action-not-allowed' };
    const seq = ++this.cosSeq;
    const ik = `${KEY}:1:${seq}`;
    const hlc = { physical: this.now, logical: seq, node: 'cos' };
    this.cos.push({ origin: 'cos', data: { recordType: 'intent', recordKey: ik, conversationKey: KEY, action: 'restart-inject', leaseEpoch: 1, sequence: seq, claimedAt: new Date(this.now).toISOString(), at: new Date(this.now).toISOString(), hlc } } as never);
    // The executor's legal chain: claimed -> executing -> started (both by the ownership machine).
    for (const [i, tr] of (['executing', 'started'] as const).entries()) this.cos.push({ origin: 'cos', data: { recordType: 'outcome', recordKey: `outcome:${ik}:${tr}`, conversationKey: KEY, intentKey: ik, transition: tr, ...(tr === 'executing' ? { bindingHlc: this.cosBindingHlc } : {}), writer: 'ownership-machine', at: new Date(this.now).toISOString(), hlc: { ...hlc, logical: seq * 10 + i + 1 } } } as never);
    if (this.cosState().restartsWithoutProgress < 1) throw new Error('replay: the Chief of Staff fold did not count this attempt (journal shape out of date)');
    return { outcome: 'started' };
  }
  readonly prompts: string[] = [];
  opts: WorldOptions;
  /** S12b: the pass, the inventory, the real Work Board, and every typed message and wake it sent. */
  ownerFix: MomentumOwnerFixService | null = null;
  inventory: HeldAccessInventory | null = null;
  readonly board: BoardEntry[] = [];
  boardSvc: WorkBoardService | null = null;
  readonly sent: Array<{ to: Recipient; subject: string; body: string; delivered: boolean }> = [];
  readonly wakes: Array<{ conversationKey: string; kind: string; text: string }> = [];

  constructor(readonly caseId: string, opts: WorldOptions = {}) {
    this.opts = opts;
    this.queue = new MomentumTurnEndQueue(fs.mkdtempSync(path.join(os.tmpdir(), `replay-${caseId}-`)));
    const write = (r: { type: string; conversationKey: string; keyParts?: string[]; recordKeyParts?: string[]; body: Record<string, unknown> }, writerRole = 'server') =>
      this.writeRecord(r.type, writerRole, r.conversationKey, r.keyParts ?? r.recordKeyParts ?? [], r.body);
    const readers = {
      pr: async (ref: string) => this.read(`pr:${ref}`), 'ci-run': async (ref: string) => this.read(`ci-run:${ref}`),
      'quota-reading': async (ref: string) => { const r = await this.read(`quota-reading:${ref}`); return r.ok ? { ...r, quotaUsable: r.fingerprint === 'usable', terminal: r.fingerprint === 'usable' } : r; },
      // S12b §3: a registered resource's typed probe, scripted like any source.
      resource: async (ref: string) => this.read(`resource:${ref}`),
    };
    this.capture = new MomentumCaptureService({
      enabled: () => true, readUnion: () => this.union(), write: (r) => write(r),
      readFingerprints: async (ids) => {
        const out = new Map(ids.map((id) => [id, this.opts.sources && id in this.opts.sources ? this.opts.sources[id] : null] as [string, string | null]));
        const viaGh = ids.filter((id) => id.startsWith('pr:') && this.opts.ghPr?.[id.slice(3)]);
        if (viaGh.length) {
          const readers = createEvidenceReaders({ repo: 'replay/repo', gh: async (args) => ({ code: 0, stdout: JSON.stringify(this.opts.ghPr![args[2]]), stderr: '' }) } as never);
          for (const [id, fp] of await captureFingerprints(readers as never, viaGh)) out.set(id, fp);
        }
        return out;
      },
      scrub: (t) => ({ text: t.replace(/sk-[A-Za-z0-9]+/g, '[REDACTED]') }), checkpointRef: () => null, intervalMs: 3 * MIN, now: () => this.now,
      ownLogins: () => new Set(['echo-agent', 'echo@instar.local']),
      isOwnerPaused: () => !!this.opts.paused,
      linkedProgressAttempt: (key) => linkedProgressScope(this.cos, key, hlcKey(this.cosBindingHlc)),
      recordLinkedProgress: (k, c) => this.recordLinkedProgress(k, c),
      cosActivity: () => (this.opts.cosActivity ? this.opts.cosActivity() : []),
      ...(opts.s12b ? { resourceRefsFor: (t: string) => (this.s12bOpen() ? resourceRefsIn(t, resourcesFromConfig(this.opts.s12b?.resources ?? []).entries) : []), resourceRefsGate: () => this.s12bOpen() } : {}),
    }, this.queue);
    this.wake = this.makeWakeService();
    if (opts.s12b) this.ownerFix = this.makeOwnerFix();
    const of = this.ownerFix;
    const jdeps: MomentumJudgeServiceDeps = {
      enabled: () => true, holdsLease: () => this.opts.holdsLease !== false, readUnion: () => this.union(),
      lastPass: () => this.waitCheck.getStatus() as never,
      evidenceFor: (k, ev) => this.waitCheck.evidenceFor(k, ev),
      judge: async (p, kind) => { this.prompts.push(p); this.action('judge-call', { kind }); return this.opts.judge ? this.opts.judge(p, kind) : '{"verdict":"couldnt-check","reason":"no script"}'; },
      spend: { reserve: () => (this.opts.judgeBudget ? this.opts.judgeBudget() : true), charge: () => {} },
      write: (r) => write(r as never, r.type === 'momentum-state' ? 'server' : 'judge'),
      tripwire: () => ({ wait: { tripped: false, since: null, why: null }, done: { tripped: false, since: null, why: null } }),
      outageSnapshot: null, now: () => this.now,
      s12GateOpen: () => (this.opts.s12Gate ? this.opts.s12Gate() : true),
      s12bGateOpen: () => this.s12bOpen(),
      onNodeReleased: (k) => { this.action('node-released', { conversationKey: k }); void this.capture.released(k); },
      ...(of && this.inventory ? {
        s12: {
          inventory: () => this.inventory!.snapshot(),
          awayHold: (svc: string, inv: import('../../../src/core/MomentumHeldAccess.js').InventorySnapshot) => of.awayHold(this.entries, svc, this.now, inv),
          extraEvidence: (k: string, w: { synthetic?: string }) => attachedResourceEvidence(this.entries, k, w),
          episodeOpen: (k: string, w: FoldedWait) => of.episodeOpenFor(this.entries, k, w, this.now),
        },
      } : {}),
    } as MomentumJudgeServiceDeps;
    this.judge = new MomentumJudgeService(jdeps);
    this.readers = readers;
    this.waitCheck = this.makeWaitCheckService();
  }

  private readers: Record<string, (ref: string) => Promise<unknown>> = {};

  /** The S12b pass on this world (a second one models another machine taking the lease: fresh in-memory state). */
  makeOwnerFix(): MomentumOwnerFixService {
    const s = this.opts.s12b ?? {};
    const gate = () => this.s12bOpen();
    this.inventory = new HeldAccessInventory({
      profileListings: async () => (s.listings ? s.listings(this) : [{ machineId: 'm-studio', ok: true, items: [] }]),
      vaultItemNames: async () => s.vault ?? [], capabilityRegistry: async () => s.capabilities ?? [], accessHeld: async () => s.access ?? [],
    }, { now: () => this.now });
    if (!this.boardSvc) {
      let logical = 0;
      const settings = resolveWorkBoardSettings({ softOpenCards: 30, maxAgentCardsPerDay: 200 });
      this.boardSvc = new WorkBoardService({
        machineId: 'm-studio',
        emit: (_key, build) => {
          const hlc = { physical: this.now, logical: logical++, node: 'm-studio' };
          const data = build(hlc as never, 'm-studio');
          if (!data) return { outcome: 'skipped' };
          if (!workCardRecordStoreSchema.validate(data, { countDroppedField: () => {}, countJailReject: () => {} } as never)) return { outcome: 'dropped:invalid' };
          this.board.push({ data, origin: 'm-studio' });
          return { outcome: 'emitted', seq: this.board.length, hlc };
        },
        loadUnion: () => this.board, now: () => this.now, settings: () => settings, ownerPersonKey: () => 'justin', detectCredential: () => null,
        dayOf: (ms) => ({ day: new Date(ms).toISOString().slice(0, 10), resetsAt: new Date(Math.ceil(ms / 86_400_000) * 86_400_000).toISOString() }),
        displayName: (k) => k,
      } as never);
    }
    const board = this.boardSvc;
    const resolve = async (k: string): Promise<Recipient | null> => { const m = s.sessions?.()[k]; return m ? { conversationKey: k, ...m } : null; };
    return new MomentumOwnerFixService({
      enabled: () => true, gateOpen: gate, holdsLease: () => this.opts.holdsLease !== false, leaseEpoch: () => 1, readUnion: () => this.union(), passIntervalMs: 3 * MIN,
      write: gatedMomentumWrite(gate, (r: { type: string; conversationKey: string; keyParts: string[]; body: Record<string, unknown> }) => this.writeRecord(r.type, 'server', r.conversationKey, r.keyParts, r.body)) as never,
      inventory: this.inventory,
      resourcesConfig: () => s.resources ?? [],
      limits: () => clampOwnerFixLimits(s.limits ?? null, s.fixWakesPerWeek),
      resolveChiefOfStaff: async () => { const k = (s.chiefOfStaff ? s.chiefOfStaff() : null) ?? (s.operator ? s.operator() : null); return k ? resolve(k) : null; },
      ...(s.diagnosis ? { resolveAlarm: async (route: 'chief' | 'diagnosis') => {
        const target = route === 'diagnosis' ? s.diagnosis : s.chiefOfStaff?.();
        return target ? resolve(target) : null;
      } } : {}),
      resolveConversation: resolve,
      sendRequest: async (to, msg) => {
        const delivered = s.deliver ? s.deliver(to, msg.subject) : true;
        this.sent.push({ to, subject: msg.subject, body: msg.body, delivered });
        const kind = /^\[Project Momentum handoff /.test(msg.body) ? 'handoff' : 'cos-request';
        const id = /\[Project Momentum (?:request|handoff) ([^\]\s]+)\]/.exec(msg.body)?.[1] ?? null;
        this.action(delivered ? `${kind}-sent` : `${kind}-send-failed`, { to: to.conversationKey, session: to.session, machine: to.machineId, id, securityNote: msg.body.includes('owner-decision-required: security-trade-off'), cause: /cause=([a-z-]+)/.exec(msg.body)?.[1] ?? null, kind: /kind=([a-z-]+)/.exec(msg.body)?.[1] ?? null });
        return { delivered };
      },
      wake: async (k, text, kind) => { this.wakes.push({ conversationKey: k, kind, text }); this.action(kind, { conversationKey: k }); return { sent: true }; },
      dailyNote: (k, text) => { this.action('daily-note', { conversationKey: k, text }); },
      cards: momentumCardOps(() => board),
      requestLook: (k, w) => { this.action('look-requested', { conversationKey: k, waitId: w }); this.judge.requestLook(k, w); },
      markDirty: (k) => { this.action('cos-dirty', { conversationKey: k }); },
      isOwnerPaused: () => !!this.opts.paused,
      isParked: () => !!this.opts.parked,
      ...(s.bindingScope ? { bindingScope: () => s.bindingScope!() } : {}),
      projectTitle: () => 'Windows app',
      now: () => this.now,
    });
  }

  /** Both gates: every pool machine on the S12 build and on the S12b build. */
  s12bOpen(): boolean { return (this.opts.s12Gate ? this.opts.s12Gate() : true) && (this.opts.s12bGate ? this.opts.s12bGate() : true); }

  /** S12 §1: the facet the Chief of Staff loop reads (S12b's, when the pass is wired). */
  s12bFacet() { return this.ownerFix ? this.ownerFix.facetFor(this.entries, KEY, this.now) : null; }

  /** The owner taps Done on the project's open Momentum card (answers its open question). */
  tapDone(): boolean {
    const svc = this.boardSvc; if (!svc) return false;
    for (const e of this.board) {
      const id = String(e.data.cardId ?? '');
      const v = id ? svc.view(id) : null;
      const q = v?.card.openQuestion;
      if (v && q && !v.card.done) { const r = svc.tap(OWNER, id, { action: 'answer', questionId: q.id, answer: 'Done' }); this.action('owner-tapped-done', { ok: r.ok }); return r.ok; }
    }
    return false;
  }

  /** The open Momentum cards on the board, with their need text. */
  openCards(): Array<{ cardId: string; need: string; title: string }> {
    const svc = this.boardSvc; if (!svc) return [];
    const ids = [...new Set(this.board.map((e) => String(e.data.cardId ?? '')).filter(Boolean))];
    return ids.map((id) => svc.view(id)).filter((v): v is NonNullable<typeof v> => !!v && v.card.created && !v.card.done && !v.card.currentClaim).map((v) => ({ cardId: v.card.cardId, need: v.card.need, title: v.card.title }));
  }

  /** One S12b pass: the wait check, the judge (which runs the S12b pass after it), then the pass again for the sends. */
  async s12bPass(): Promise<void> {
    await this.waitCheck.tick(); await this.judge.tick();
    if (this.ownerFix) await this.ownerFix.tick();
  }
  /** A wait-check service on this world (the lease holder's); a second one models another machine taking over (fresh in-memory schedule). */
  makeWaitCheckService(): MomentumWaitCheckService {
    const write = (r: { type: string; conversationKey: string; keyParts: string[]; body: Record<string, unknown> }) => this.writeRecord(r.type, 'server', r.conversationKey, r.keyParts, r.body);
    const readers = this.readers;
    const wdeps: MomentumWaitCheckServiceDeps = {
      enabled: () => true, holdsLease: () => this.opts.holdsLease !== false, readUnion: () => this.union(),
      isOwnerPaused: () => !!this.opts.paused,
      deterministicReaders: readers as never,
      readTelegramThread: () => [],
      smallModel: async (p) => (this.opts.smallModel ? this.opts.smallModel(p) : '{"answer":"still-waiting","why":"no reply"}'),
      spend: { reserve: () => true, charge: () => {}, settleAll: () => {}, reset: () => {} },
      now: () => this.now,
      // S12 §5: probe records, an S12 type, through the real version gate.
      writeProbe: gatedMomentumWrite(() => (this.opts.s12Gate ? this.opts.s12Gate() : true), (r: { type: 'source-probe'; conversationKey: string; keyParts: string[]; body: Record<string, unknown> }) => write(r)),
      ...(this.opts.s12b ? { extraEvidence: (k: string, w: { synthetic?: string }) => (this.s12bOpen() ? attachedResourceEvidence(this.entries, k, w) : []) } : {}),
    } as MomentumWaitCheckServiceDeps;
    return new MomentumWaitCheckService(wdeps);
  }

  /** A wake service on this world (the lease holder's by default); a second one models another machine taking over. */
  makeWakeService(holdsLease: () => boolean = () => this.opts.holdsLease !== false): MomentumWakeService {
    return new MomentumWakeService({
      enabled: () => true, holdsLease, readUnion: () => this.union(),
      write: (r) => this.writeRecord(r.type, 'server', r.conversationKey, r.keyParts, r.body),
      linkedProgressAttempt: (key, exclude) => linkedProgressScope(this.cos, key, hlcKey(this.cosBindingHlc), exclude),
      claim: async (i) => {
        if (i.beforeEffect && !i.beforeEffect()) return { outcome: 'rejected', reason: 'momentum-observation-changed' };
        this.lastClaimText = i.payload.text;
        const r = this.opts.claim ? this.opts.claim() : this.cosClaim();
        // The receiving side's gate (MomentumWakeLedger.gateInject): a wake for a session that is mid-turn is dropped.
        if (r.outcome === 'started' && this.opts.working?.() === true) { this.action('inject-dropped', { reason: 'turn-running' }); return r; }
        if (r.outcome === 'started') { this.claims.push(i.payload.text); this.action('claim', { conversationKey: i.conversationKey, action: i.action }); }
        else this.action('claim-refused', { reason: r.reason ?? r.outcome });
        return r;
      },
      isOwnerPaused: () => !!this.opts.paused, isParked: () => !!this.opts.parked || this.cosState().parked,
      nextActionAllowedAt: () => { const t = this.cosState().nextActionAllowedAt; return t ? Date.parse(t) : null; },
      sessionWorking: async () => (this.opts.working ? this.opts.working() : null),
      reassess: (k) => this.capture.reassess(k), intervalMs: 3 * MIN, now: () => this.now,
    });
  }

  private async read(id: string) {
    this.action('source-read', { id });
    const fp = this.opts.sources?.[id];
    if (fp === null || fp === undefined) return { ok: false as const, reason: 'offline' };
    // The state shape the production readers report: a PR's `open|closed|merged`, a CI run's `<status>:<conclusion>`.
    const parts = fp.split(':');
    const state = id.startsWith('ci-run:') && parts[0] === 'COMPLETED' ? `completed:${(parts[1] ?? '').toLowerCase()}` : parts[0].toLowerCase();
    return { ok: true as const, fingerprint: id.startsWith('pr:') ? parts.slice(0, 2).join(':') : fp, state, headAuthor: id.startsWith('pr:') ? parts[2] ?? '' : undefined };
  }

  union() { return { complete: true, entries: this.entries }; }

  /** A record through the store's own validator, exactly as replication would accept it (a refusal is logged). */
  writeRecord(type: string, writerRole: string, conversationKey: string, keyParts: string[], body: Record<string, unknown>): { outcome: string } {
    const data = { recordType: type, writerRole, conversationKey, recordKey: `${type}:${conversationKey}:${keyParts.join('/')}`, op: 'put', hlc: { physical: this.now, logical: ++this.seq, node: this.machine }, body: { conversationKey, ...body } };
    const ok = projectMomentumStoreSchema.validate(data as never, { countDroppedField: () => {}, countJailReject: () => {} } as never);
    if (!ok) {
      // Why, for the log: the record type's own validator names the field it refused; otherwise the writer role.
      let reason = 'writer-role-or-shape';
      try { if (type === 'milestone-node') validateNodeRevision(data.body); else if (type === 'momentum-wait') validateWait(data.body); } catch (e) { reason = `field:${(e as { field?: string }).field ?? 'unknown'}`; }
      this.refused.push({ type, reason }); this.action('store-refused', { type, writerRole, reason }); return { outcome: 'dropped:invalid' };
    }
    this.entries.push({ origin: 'replay', data: { ...data, ...(ok as Record<string, unknown>) } }); // the envelope (hlc, key, op) plus the validated fields
    this.log.push({ caseId: this.caseId, at: this.now, kind: 'record', type, body: (ok as { body: Record<string, unknown> }).body });
    return { outcome: 'emitted' };
  }

  action(type: string, body: Record<string, unknown>): void { this.log.push({ caseId: this.caseId, at: this.now, kind: 'action', type, body }); }

  /** The project session writes a node or a wait (as the S2 route would, from its own bind token). */
  sessionNode(body: Record<string, unknown>) { return this.writeRecord('milestone-node', 'project-session', KEY, ['node', String(body.nodeId)], { title: 't', result: 'r', check: { type: 'pr-merged', spec: '4078' }, target: '2026-11-30T00:00:00Z', forecast: 'f', status: 'active', confidence: 'medium', dependsOn: [], parentId: null, ...body }); }
  sessionWait(body: Record<string, unknown>) { return this.writeRecord('momentum-wait', 'project-session', KEY, ['wait', String(body.waitId)], { objective: 'o', accountableParty: 'outside-party', reason: 'external', holds: ['n1'], evidence: [{ type: 'pr', ref: '4078' }], reviewDeadline: '2026-12-01T00:00:00Z', ...body }); }

  async turnEnd(lastMessage = 'done for now') {
    this.queue.append({ conversationKey: KEY, tmuxSession: 'echo-x', framework: 'claude-code', at: this.now, lastMessage, claudeSessionId: null });
    this.action('turn-end', {});
    return this.capture.drain();
  }
  advance(ms: number) { this.now += ms; }
  view() { return foldProjectMomentum(KEY, this.entries, this.now); }
  enrolled() { return enrolledKeys(this.entries, this.now); }
  coverage() { return coverage(this.entries, this.now); }
  planWake(req: { idleStartMs: number; alreadyWoken?: boolean }, turnState: 'idle' | 'running' | 'unknown' = 'idle') { return planWakeRequest(this.entries, KEY, req, { now: this.now, intervalMs: 3 * MIN, turnState, startedAt: this.now - 120 * MIN }); }
}
