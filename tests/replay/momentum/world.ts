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
import { foldProjectMomentum, type MomentumUnionEntry } from '../../../src/core/ProjectMomentumFold.js';
import type { ReplayLogLine } from '../../../src/core/MomentumReplay.js';
import { execFileSync } from 'node:child_process';
import { foldProjectCheckState, chiefOfStaffRecordStoreSchema, buildLinkedProgressEvent, linkedProgressScope, hlcKey, linkedProgressRecordKey, type BindingState, type UnionEntry as CosUnionEntry } from '../../../src/core/ChiefOfStaffStore.js';
import { clampLoopConfig, checkStateConfigFor } from '../../../src/core/ChiefOfStaffLoop.js';
import { computeWaitStates } from '../../../src/core/MomentumWaitStates.js';
import { gatedMomentumWrite } from '../../../src/core/ProjectMomentumRecords.js';

/** The installed stopgap script (Echo's agent home); its cases skip with a reason where it isn't present (CI). */
export const STOPGAP_SCRIPT = process.env.MOMENTUM_STOPGAP_SCRIPT ?? '';
export function runStopgap(input: Record<string, unknown>): { outcome: string; sent: string[]; posts: Array<Record<string, unknown> | null>; pending: Array<Record<string, unknown>>; stale: string[] } {
  const out = execFileSync('python3', [path.join(__dirname, 'stopgap_probe.py')], { input: JSON.stringify({ script: STOPGAP_SCRIPT, ...input }), encoding: 'utf8', timeout: 20_000 });
  return JSON.parse(out.trim().split('\n').pop()!);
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
}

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
   * check, on its cadence, so the replay's pacing is never faster than production's. Pacing is the real `foldProjectCheckState` with the
   * real default loop config: cadence-based restart backoff, doubled per attempt without progress, parked after the
   * configured restarts (§5.3 "the existing restart backoff, park and weekly breaker stay as they are").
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
  waitStates() { return computeWaitStates(this.view(), this.entries, this.now); }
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

  constructor(readonly caseId: string, opts: WorldOptions = {}) {
    this.opts = opts;
    this.queue = new MomentumTurnEndQueue(fs.mkdtempSync(path.join(os.tmpdir(), `replay-${caseId}-`)));
    const write = (r: { type: string; conversationKey: string; keyParts?: string[]; recordKeyParts?: string[]; body: Record<string, unknown> }, writerRole = 'server') =>
      this.writeRecord(r.type, writerRole, r.conversationKey, r.keyParts ?? r.recordKeyParts ?? [], r.body);
    const readers = {
      pr: async (ref: string) => this.read(`pr:${ref}`), 'ci-run': async (ref: string) => this.read(`ci-run:${ref}`),
      'quota-reading': async (ref: string) => { const r = await this.read(`quota-reading:${ref}`); return r.ok ? { ...r, quotaUsable: r.fingerprint === 'usable', terminal: r.fingerprint === 'usable' } : r; },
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
    }, this.queue);
    this.wake = this.makeWakeService();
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
      onNodeReleased: (k) => { this.action('node-released', { conversationKey: k }); void this.capture.released(k); },
    } as MomentumJudgeServiceDeps;
    this.judge = new MomentumJudgeService(jdeps);
    this.readers = readers;
    this.waitCheck = this.makeWaitCheckService();
  }

  private readers: Record<string, (ref: string) => Promise<unknown>> = {};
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
  planWake(req: { idleStartMs: number; alreadyWoken?: boolean }, turnState: 'idle' | 'running' | 'unknown' = 'idle') { return planWakeRequest(this.entries, KEY, req, { now: this.now, intervalMs: 3 * MIN, turnState }); }
}
