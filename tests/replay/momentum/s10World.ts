/**
 * The Project Momentum S10 replay world (docs/specs/project-momentum-s10-continuation.md, "Replay and test cases"
 * R60-R122). The REAL S10 runtime (buildS10Runtime: the delivery ledger, the intake's reserve-and-inject, the guard pass,
 * the takeover pass, the stopgap intake) and the REAL capture runtime (buildCaptureRuntime: the durable turn-end queue,
 * MomentumCaptureService, MomentumWakeService, the Codex rollout capture, the Claude Stop enrichment) are wired per
 * machine exactly as projectMomentumRuntime wires them, over one shared in-memory replicated union whose writes go
 * through `projectMomentumStoreSchema.validate` (an invalid body is refused, as replication would refuse it).
 *
 * Scripted edges only: the session layer (a fake pane per machine that records every typed text and key press, and
 * writes the transcript or rollout records a real session would), the linked source readers, and the Chief of Staff
 * attempt path (the real `foldProjectCheckState` pacing, with `momentum.chain` while the S10 gate is open, then the
 * owning machine's real `cosInject`).
 *
 * The clock: the S10 runtime and the capture runtime read `Date.now()`, so the world mocks Date (vi.setSystemTime) and
 * moves it only through `advance`. Nothing runs on a real timer: the world drives every drain, guard pass and wake pass
 * itself (the runtimes' own intervals are stopped in `close`).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { vi } from 'vitest';
import { buildS10Runtime, type S10Runtime, type S10Session, type StopgapRequest } from '../../../src/server/projectMomentumS10Runtime.js';
import { buildCaptureRuntime, captureSourceReadings } from '../../../src/server/projectMomentumCaptureRuntime.js';
import { projectMomentumStoreSchema } from '../../../src/core/ProjectMomentumRecords.js';
import { foldProjectMomentum, type MomentumUnionEntry } from '../../../src/core/ProjectMomentumFold.js';
import { linkedSources, openEpisode, latestWake, latestFreshness, type WakeS10Deps } from '../../../src/core/MomentumCaptureService.js';
import { replicatedMode, replicatedReservation, wakeIntentById } from '../../../src/core/MomentumS10.js';
import { clampS10Config } from '../../../src/core/MomentumContinuation.js';
import { encodeClaudeCwd } from '../../../src/core/MomentumClaudeTurnReceipts.js';
import {
  foldProjectCheckState, chiefOfStaffRecordStoreSchema, buildLinkedProgressEvent, foldLinkedProgress,
  buildChainLinkEvent, chainLinkRecordKey, buildBackgroundLiveEvent, backgroundLiveRecordKey, foldChainLinks,
  type UnionEntry as CosUnionEntry, type ChainLinkRecord,
} from '../../../src/core/ChiefOfStaffStore.js';
import { clampLoopConfig, checkStateConfigFor } from '../../../src/core/ChiefOfStaffLoop.js';
import { claimDeliveryId } from '../../../src/core/ChiefOfStaffActionProtocol.js';
import { withLiteralSendSource, noteLiteralSend, currentLiteralSendSource } from '../../../src/core/tmuxLiteralSend.js';
import { featureEvidence } from '../../../src/monitoring/FeatureEvidenceLog.js';
import { enrolledKeys, planWakeRequest } from '../../../src/core/MomentumStopgapBridge.js';
import { SessionInjectionLock, reserveAndInject, injectReserved, type IntakeDeps, type IntakeOutcome } from '../../../src/core/MomentumDeliveryReservation.js';
import { composerHmac } from '../../../src/core/MomentumWakeReceipt.js';
import type { CodexComposerFrame } from '../../../src/core/CodexComposerAdapter.js';
import type { ReplayLogLine } from '../../../src/core/MomentumReplay.js';
import type { DeliverySource } from '../../../src/core/ProjectMomentumRecords.js';
import express from 'express';
import request from 'supertest';
import { mountProjectMomentumStopgapRoutes } from '../../../src/server/projectMomentumStopgapRoutes.js';

export const FIXTURE_TOPIC_ID = 150870;
export const KEY = `telegram:${FIXTURE_TOPIC_ID}`;
export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;
export const T0 = Date.parse('2026-11-29T08:00:05Z');
export const OWNER_ID = 4242;
/** The node's linked source (a `ci-green` check on run 777): any fingerprint change is progress. */
export const SOURCE = 'ci-run:777';
export const CWD = '/work/proj';
const TMUX = 'echo-proj';

export type Framework = 'claude-code' | 'codex-cli';

export interface S10WorldOptions {
  framework?: Framework;
  /** Machine ids; the first runs the session, owns the conversation and holds the lease unless set otherwise. */
  machines?: string[];
  /** `stateSync.projectMomentumS10` on every pool machine (the S10 gate). Default open. */
  gate?: boolean;
  /** `projectMomentum.enabled`. Default on. */
  flag?: boolean;
  /** The Codex inbound delivery store (Stage B): off, no rollout lookup resolves. Default on. */
  inboundStore?: boolean;
  /** The durable inbound queue (PendingInboundStore): off, the respawn re-queue is unavailable. Default on. */
  durableQueue?: boolean;
  /** `projectMomentum.chainedWakesPerDay`, `ownerTurnHoldMinutes`, `chainSkewSeconds`. */
  s10Config?: { ownerTurnHoldMinutes?: number; chainedWakesPerDay?: number; chainSkewSeconds?: number };
  /** Write a node at start (default true). */
  enroll?: boolean;
}

/** A fake pane: everything typed into it and every key pressed, plus the session state the readers see. */
export interface Pane {
  /** The input box (Claude prompt line / Codex composer). */
  box: string;
  typed: Array<{ text: string; source: string; deliveryId?: string; kind?: string; at: number }>;
  keys: string[];
  /** auto: typed text is submitted (idle) or queued (working); hold: it stays in the box; drop: it never lands. */
  mode: 'auto' | 'hold' | 'drop';
  working: boolean;
  /** Override what the session work-state probe reports (null: from `working`). */
  workState: 'working' | 'idle' | 'indeterminate' | null;
  /** The input reader cannot read the box (capture fails): the reads are `unknown`. */
  unreadable: boolean;
  /** The pane accepts no input at all (no live session): nothing is typed. */
  refuseType: boolean;
  /** The pane throws after the text began typing. */
  throwAfterType: boolean;
  /** The StuckInputSentinel's Enter escalation finished for the text in the box. */
  escalationFinished: boolean;
  /** A C-u clear does nothing. */
  clearFails: boolean;
  respawnFails: boolean;
  /** Codex's queued-message list (submitted as new turns once the running turn completes). */
  codexQueue: string[];
}

function newPane(): Pane {
  return { box: '', typed: [], keys: [], mode: 'auto', working: false, workState: null, unreadable: false, refuseType: false, throwAfterType: false, escalationFinished: false, clearFails: false, respawnFails: false, codexQueue: [] };
}

export interface S10Machine {
  id: string;
  stateDir: string;
  rt: S10Runtime;
  cap: ReturnType<typeof buildCaptureRuntime>;
  pane: Pane;
  session: S10Session | null;
  framework: Framework;
  claudeSessionId: string;
  configHome: string;
  transcriptPath: string;
  rolloutPath: string;
  stopCb: ((p: Record<string, unknown>) => void) | null;
  /** The open turn's id (Claude promptId / Codex turn_id), or null. */
  turnId: string | null;
  subagents: Array<{ agentId: string; startedAt: number }>;
  down: boolean;
  standDown: boolean;
}

const VIEWPORT = (lines: string[]) => `${lines.join('\n')}\n`;
const CODEX_STATUS = '  gpt-5.6-sol default · /work/proj · Main';

/** A Codex composer frame, as SessionManager.captureCodexComposerFrame would return it for the pane. */
export function codexFrame(p: Pane): CodexComposerFrame | null {
  if (p.unreadable) return null;
  if (!p.box) {
    return {
      ansiViewport: VIEWPORT(['history', '', '\x1b[1m›\x1b[0m \x1b[2mAsk Codex to do anything\x1b[0m', '', CODEX_STATUS, '']),
      joinedViewport: VIEWPORT(['history', '', '› Ask Codex to do anything', '', CODEX_STATUS, '']),
      cursorX: 2, cursorY: 2, width: 200, height: 6, alternateOn: false, paneInMode: false, stableMetadata: true,
    };
  }
  const v = VIEWPORT(['history', '', `› ${p.box}`, '', CODEX_STATUS, '']);
  return { ansiViewport: v, joinedViewport: v, cursorX: 2 + p.box.length, cursorY: 2, width: Math.max(200, p.box.length + 20), height: 6, alternateOn: false, paneInMode: false, stableMetadata: true };
}

/** A plain pane capture (Claude: the `❯` prompt line; Codex: the `›` composer the legacy stopgap check reads). */
export function paneText(p: Pane, framework: Framework): string | null {
  if (p.unreadable) return null;
  if (framework === 'codex-cli') return `history\n\n› ${p.box}\n\n${CODEX_STATUS}\n`;
  return `history line\n❯ ${p.box}\n`;
}

/** Feature evidence is a process-wide signal log: one spy per test file, routed to the world being played. */
let evidenceSink: S10World | null = null;
let evidenceSpied = false;
function installEvidenceSpy(): void {
  if (evidenceSpied) return;
  evidenceSpied = true;
  vi.spyOn(featureEvidence, 'record').mockImplementation(((_f: string, i: { reason?: string }) => { evidenceSink?.noteEvidence(i); return null; }) as never);
  vi.spyOn(featureEvidence, 'recordAtMostEvery').mockImplementation(((_f: string, _k: string, _w: number, i: { reason?: string }) => { evidenceSink?.noteEvidence(i); return null; }) as never);
}

export const WAKE_IDS = (text: string): string[] => [...text.matchAll(/\[momentum-wake ([0-9a-f]{8,64})\]/g)].map((m) => m[1]);

export class S10World {
  readonly entries: MomentumUnionEntry[] = [];
  /** Writes held back from replication (visible only to the machine that wrote them) until `release`. */
  readonly pending: Array<{ node: string; entry: MomentumUnionEntry }> = [];
  readonly log: ReplayLogLine[] = [];
  readonly evidence: Array<{ reason: string; subject: string; context: Record<string, unknown> }> = [];
  readonly cos: CosUnionEntry[] = [];
  readonly cosPending: Array<{ node: string; entry: CosUnionEntry }> = [];
  readonly machines = new Map<string, S10Machine>();
  readonly requeued: Array<{ topicId: string; messageId: string; payload: string }> = [];
  readonly claims: Array<{ text: string; outcome: string; reason?: string; intentKey?: string; admittedBy?: string; at: number }> = [];
  /** id → { fp, eventAt } for every linked source; mutable (a source change is progress). */
  readonly sources: Record<string, { fp: string | null; eventAt: number | null }> = { [SOURCE]: { fp: 'COMPLETED:success:0', eventAt: null } };
  gate: boolean;
  flag: boolean;
  inboundStore: boolean;
  durableQueue: boolean;
  paused = false;
  parked = false;
  /** The machine that owns the conversation's session (SessionOwnershipRegistry), and the Momentum lease holder. */
  owner: string;
  lease: string;
  /** A held mesh link: `momentum-turn-end` nudges are lost (R86 variant). */
  meshDrop = false;
  /** While set, a `momentum-turn-end` nudge stays in flight until it resolves (R102). */
  meshGate: Promise<void> | null = null;
  /** Hold a machine's writes back from replication: `(node, type) => true` holds. */
  lagRule: ((node: string, type: string) => boolean) | null = null;
  cosLag = new Set<string>();
  /** Refuse a record type at the store this many more times (a refused write: validation or I/O). */
  readonly refuse = new Map<string, number>();
  /** One-shot gate on the source reader (R99): the next read waits until `releaseRead()`. */
  private readGate: { armed: boolean; wait: Promise<void> | null; open: (() => void) | null } = { armed: false, wait: null, open: null };
  private seq = 0;
  private cosSeq = 0;
  private turnN = 0;
  private srcN = 0;
  private sessionN = 0;
  private stopgapSeq = 0;
  private readonly inflight = new Set<Promise<unknown>>();
  private readonly timers: Array<{ at: number; fn: () => void }> = [];
  readonly cosBindingHlc = { physical: T0 - DAY, logical: 0, node: 'cos' };
  readonly opts: S10WorldOptions;
  /** A feature-evidence row (a signal only): recorded here so a case can count reasons. */
  noteEvidence(input: { reason?: string; subject?: string; context?: Record<string, unknown> } | undefined): void {
    this.evidence.push({ reason: String(input?.reason ?? ''), subject: String(input?.subject ?? ''), context: input?.context ?? {} });
    this.action('evidence', { reason: input?.reason ?? null, ...(input?.context ?? {}) });
  }

  constructor(readonly caseId: string, opts: S10WorldOptions = {}) {
    this.opts = opts;
    this.gate = opts.gate ?? true;
    this.flag = opts.flag ?? true;
    this.inboundStore = opts.inboundStore ?? true;
    this.durableQueue = opts.durableQueue ?? true;
    const ids = opts.machines ?? ['m-a'];
    this.owner = ids[0];
    this.lease = ids[0];
    vi.setSystemTime(T0);
    installEvidenceSpy();
    evidenceSink = this;
    for (const id of ids) this.machines.set(id, this.buildMachine(id, opts.framework ?? 'claude-code'));
    this.startSession(this.m(this.owner));
    if (opts.enroll !== false) this.node();
  }

  // ── clock ──────────────────────────────────────────────────────────────────────────────────────────────────────
  get now(): number { return Date.now(); }
  advance(ms: number): void { vi.setSystemTime(Date.now() + ms); }
  /** Fire the scheduled re-runs that are due (the 20-second turn-running recheck). */
  private fireTimers(): void {
    const due = this.timers.filter((t) => t.at <= Date.now());
    for (const t of due) { this.timers.splice(this.timers.indexOf(t), 1); try { t.fn(); } catch { /* a re-run that throws is the timer pass's to cover */ } }
  }
  track<T>(p: Promise<T>): Promise<T> { this.inflight.add(p); void p.finally(() => this.inflight.delete(p)).catch(() => undefined); return p; }
  /** Wait until every trigger, re-run and mesh nudge in flight has finished. */
  async settle(): Promise<void> {
    for (let i = 0; i < 400; i++) {
      this.fireTimers();
      const busy = this.inflight.size > 0 || [...this.machines.values()].some((m) => !m.down && ((m.cap.wake as unknown as { keyBusy: Set<string> }).keyBusy.size > 0));
      if (!busy && i > 3) return;
      await new Promise((r) => setImmediate(r));
    }
  }

  // ── machines ───────────────────────────────────────────────────────────────────────────────────────────────────
  m(id: string): S10Machine { const m = this.machines.get(id); if (!m) throw new Error(`replay: no machine ${id}`); return m; }
  get ownerM(): S10Machine { return this.m(this.owner); }

  private buildMachine(id: string, framework: Framework, reuse?: S10Machine): S10Machine {
    const stateDir = reuse?.stateDir ?? fs.mkdtempSync(path.join(os.tmpdir(), `s10-${this.caseId}-${id}-`));
    const configHome = path.join(stateDir, 'claude-home');
    const claudeSessionId = reuse?.claudeSessionId ?? `cs-${id}-00000001`;
    const projectDir = path.join(configHome, 'projects', encodeClaudeCwd(CWD));
    fs.mkdirSync(projectDir, { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'rollouts'), { recursive: true });
    const m = (reuse ?? {
      id, stateDir, pane: newPane(), session: null, framework, claudeSessionId, configHome,
      transcriptPath: path.join(projectDir, `${claudeSessionId}.jsonl`), rolloutPath: path.join(stateDir, 'rollouts', 'rollout-1.jsonl'),
      stopCb: null, turnId: null, subagents: [], down: false, standDown: false,
    }) as S10Machine;
    const readers = this.readers();
    const holds = () => this.lease === id;
    const workState = async () => m.pane.workState ?? (m.pane.working ? 'working' : 'idle');
    const rt = buildS10Runtime({
      stateDir, machineId: id, enabled: () => this.flag, gateOpen: () => this.gate, holdsLease: holds,
      union: () => this.union(id),
      write: (r) => this.writeRecord(r.type, 'server', r.conversationKey, r.keyParts, r.body, id),
      runningSessions: () => (m.session ? [m.session] : []),
      sessionWorkState: workState,
      claudeRecord: (tmux) => (m.session && tmux === m.session.tmuxSession ? { claudeSessionId: m.claudeSessionId, configHome: m.configHome, cwd: CWD } : null),
      captureCodexFrame: () => codexFrame(m.pane),
      capturePane: () => paneText(m.pane, m.framework),
      capturePaneAnsi: () => paneText(m.pane, m.framework),
      sendKey: (_tmux, key) => this.pressKey(m, key),
      typeInto: (_tmux, _topic, text) => this.typeInto(m, text),
      respawn: async () => this.respawn(m),
      requeue: () => (this.durableQueue ? (topicId: string, messageId: string, payload: string) => { this.requeued.push({ topicId, messageId, payload }); this.action('requeued', { messageId }); return true; } : null),
      escalationFinished: () => m.pane.escalationFinished,
      fencingStale: () => this.owner !== id,
      standDown: () => m.standDown,
      ownerUserId: () => OWNER_ID,
      ownerOf: () => this.owner,
      leaseHolder: () => this.lease,
      meshSend: (to, cmd) => this.track(this.mesh(id, to, cmd)),
      routerSend: async (toSession, _toMachine, subject, body) => { this.action('router-send', { toSession, subject }); return this.typeInto(m, `[${subject}] ${body}`); },
      readSources: (ids) => captureSourceReadings(readers as never, ids),
      linkedSourceIds: (k) => { const r = this.union(id); const v = foldProjectMomentum(k, r.entries, Date.now()); return [...new Set(v.nodes.filter((n) => n.runnable && !n.heldByWait).flatMap((n) => linkedSources(n, v.waits)))]; },
      liveSubagents: () => m.subagents,
      cos: {
        recordChainLink: (k, link) => this.recordChainLink(k, link, id),
        recordBackgroundLive: (k, a, v) => this.recordBackgroundLive(k, a, v, id),
        allowedBy: () => this.cosState().allowedBy ?? null,
        markDirty: () => {},
        isOwnerPaused: () => this.paused,
        isParked: () => this.parked || this.cosState().parked,
      },
      config: () => clampS10Config(this.opts.s10Config ?? null),
      tickOne: (k) => { if (this.closed) return Promise.resolve(null); this.action('tick-one', { machine: id }); return this.track(m.cap.wake.tickOne(k)); },
      queuePending: (k) => m.cap.queue.pendingFor(k),
    });
    m.rt = rt;
    const wakeS10: WakeS10Deps = {
      gateOpen: rt.active,
      mode: (entries, k) => (rt.ledger.mode(k) !== 's7' ? rt.ledger.mode(k) : replicatedMode(entries, k)),
      allowedBy: () => this.cosState().allowedBy ?? null,
      recordBackgroundLiveVoid: (k, a) => this.recordBackgroundLive(k, a, true, id),
      schedule: (fn, ms) => { this.timers.push({ at: Date.now() + ms, fn }); },
      // As production: the owning machine's own ledger first, and `uncertain` only while the pool gate is open.
      localOutcome: (k, did) => rt.ledger.outcomeFor(k, did),
      poolGateOpen: () => this.gate,
      scanUnknownSince: (k, since) => rt.scanUnknownSince(k, since),
    };
    m.cap = buildCaptureRuntime({
      stateDir, enabled: () => this.flag, holdsLease: holds, union: () => this.union(id),
      write: (r) => this.writeRecord(r.type, 'server', r.conversationKey, r.keyParts, r.body, id),
      subscribeStop: (cb) => { m.stopCb = cb; },
      runningSessions: () => (m.session ? [m.session] : []),
      sessionWorkState: workState,
      ownLogins: () => new Set(['echo-agent']),
      linkedProgressAttempt: () => ({ key: 'replay-binding', attemptKey: null }),
      readers: readers as never,
      scrub: (t) => ({ text: t }), checkpointRef: () => null,
      cosClaim: (i) => this.cosClaim(i.payload.text, { momentumWakeId: i.payload.momentumWakeId, momentumEpisodeKey: i.payload.momentumEpisodeKey }),
      isOwnerPaused: () => this.paused, isParked: () => this.parked || this.cosState().parked,
      nextActionAllowedAt: () => { const t = this.cosState().nextActionAllowedAt; return t ? Date.parse(t) : null; },
      intervalMs: 3 * MIN, machineId: id,
      latestRolloutPath: (_c, _since, tmux) => (this.inboundStore && m.session && m.framework === 'codex-cli' && tmux === m.session.tmuxSession && fs.existsSync(m.rolloutPath) ? m.rolloutPath : null),
      recordLinkedProgress: (k, c) => this.recordLinkedProgress(k, c, id),
      s10: { captureDeps: rt.captureDeps, claudeStop: rt.claudeStop, noteRollout: rt.noteRollout, noteRolloutUnavailable: rt.noteRolloutUnavailable, wake: wakeS10, bindQueue: () => {}, bindTickOne: () => {} },
    });
    return m;
  }

  /** The session starts on a machine (a fresh pane, a fresh incarnation). Codex: its rollout's cursor is established. */
  startSession(m: S10Machine): void {
    m.pane = newPane();
    m.session = { id: `inst-${m.id}-${++this.sessionN}`, tmuxSession: TMUX, telegramTopicId: FIXTURE_TOPIC_ID, framework: m.framework, startedAt: new Date(T0 - HOUR).toISOString(), cwd: CWD };
    if (m.framework === 'codex-cli') {
      if (!fs.existsSync(m.rolloutPath)) fs.writeFileSync(m.rolloutPath, '');
      m.cap.codex?.poll(); // the first look establishes the cursor at the rollout's end
    } else if (!fs.existsSync(m.transcriptPath)) fs.writeFileSync(m.transcriptPath, '');
  }

  /** A server restart on a machine: the runtimes are rebuilt over the same state directory (pane and session kept). */
  restart(id: string): void {
    const m = this.m(id);
    m.rt.stop(); m.cap.stop();
    this.buildMachine(id, m.framework, m);
  }

  /** A machine stops (a crash): its server and session are gone. */
  crash(id: string): void {
    const m = this.m(id);
    m.rt.stop(); m.cap.stop(); m.session = null; m.down = true;
  }

  /** The session moves to another machine. Planned: the reservation travels in the handoff and ownership moves with it. */
  moveSession(from: string, to: string, planned: boolean): void {
    const a = this.m(from); const b = this.m(to);
    if (planned) { b.rt.ledger.importFromMove(a.rt.ledger.exportForMove(KEY)); this.owner = to; }
    a.session = null;
    this.startSession(b);
    this.action('session-moved', { from, to, planned });
  }

  private closed = false;
  close(): void {
    this.closed = true;
    for (const m of this.machines.values()) { try { m.rt.stop(); m.cap.stop(); } catch { /* already stopped */ } }
    if (evidenceSink === this) evidenceSink = null;
    vi.useRealTimers();
  }

  // ── the mesh (MeshRpc) ─────────────────────────────────────────────────────────────────────────────────────────
  private async mesh(from: string, to: string, cmd: Record<string, unknown>): Promise<unknown> {
    if (this.closed) throw new Error('world-closed');
    this.action('mesh', { from, to, type: cmd.type });
    const t = this.machines.get(to);
    if (!t || t.down) throw new Error('unreachable');
    if (cmd.type === 'momentum-turn-end') {
      if (this.meshDrop) throw new Error('nudge-lost');
      if (this.meshGate) await this.meshGate;
      return t.rt.turnEnd(String(cmd.conversationKey));
    }
    if (cmd.type === 'momentum-stopgap') return t.rt.stopgapExecute(String(cmd.conversationKey), { action: cmd.action as StopgapRequest['action'], seq: Number(cmd.seq), ...(typeof cmd.body === 'string' ? { body: cmd.body } : {}) });
    return null;
  }

  // ── the replicated union ───────────────────────────────────────────────────────────────────────────────────────
  union(viewer: string): { complete: true; entries: MomentumUnionEntry[] } {
    const mine = this.pending.filter((p) => p.node === viewer).map((p) => p.entry);
    return { complete: true, entries: mine.length ? [...this.entries, ...mine] : this.entries };
  }
  /** Deliver a machine's held-back writes to every other machine. */
  release(node: string): void {
    for (let i = this.pending.length - 1; i >= 0; i--) if (this.pending[i].node === node) this.entries.push(this.pending.splice(i, 1)[0].entry);
    for (let i = this.cosPending.length - 1; i >= 0; i--) if (this.cosPending[i].node === node) this.cos.push(this.cosPending.splice(i, 1)[0].entry);
  }

  /** A record through the store's own validator, exactly as replication would accept it (a refusal is logged). */
  writeRecord(type: string, writerRole: string, conversationKey: string, keyParts: string[], body: Record<string, unknown>, node = this.owner): { outcome: string } {
    const left = this.refuse.get(type) ?? 0;
    if (left > 0) { this.refuse.set(type, left - 1); this.action('store-refused', { type, why: 'scripted-io-failure', node }); return { outcome: 'dropped:invalid' }; }
    const data = { recordType: type, writerRole, conversationKey, recordKey: `${type}:${conversationKey}:${keyParts.join('/')}`, op: 'put', hlc: { physical: Date.now(), logical: ++this.seq, node }, body: { conversationKey, ...body } };
    const ok = projectMomentumStoreSchema.validate(data as never, { countDroppedField: () => {}, countJailReject: () => {} } as never);
    if (!ok) { this.action('store-refused', { type, writerRole, node }); return { outcome: 'dropped:invalid' }; }
    const entry = { origin: node, data: { ...data, ...(ok as Record<string, unknown>) } } as MomentumUnionEntry;
    if (this.lagRule && this.lagRule(node, type)) this.pending.push({ node, entry }); else this.entries.push(entry);
    this.log.push({ caseId: this.caseId, at: Date.now(), kind: 'record', type, body: { ...(ok as { body: Record<string, unknown> }).body, _node: node, _recordKey: data.recordKey } });
    return { outcome: 'emitted' };
  }

  action(type: string, body: Record<string, unknown>): void { this.log.push({ caseId: this.caseId, at: Date.now(), kind: 'action', type, body }); }

  /** Every record of a type, in write order. */
  recs(type: string): Array<Record<string, unknown>> { return this.log.filter((l) => l.kind === 'record' && l.type === type).map((l) => l.body); }
  ev(reason: string): number { return this.evidence.filter((e) => e.reason === reason).length; }
  intent(id: string, viewer = this.lease): Record<string, unknown> | null { return wakeIntentById(this.union(viewer).entries, KEY, id); }
  /** The newest state of every wake intent, by id (in mint order). */
  intents(viewer = this.lease): Array<Record<string, unknown>> {
    const ids: string[] = [];
    for (const e of this.union(viewer).entries) { const d = e.data as { recordType?: string; body?: { id?: string } }; if (d.recordType === 'wake-intent' && d.body?.id && !ids.includes(d.body.id)) ids.push(d.body.id); }
    return ids.map((i) => this.intent(i, viewer)!).filter(Boolean);
  }
  episode(viewer = this.lease) { return openEpisode(this.union(viewer).entries, KEY); }
  latestWakeFor(episodeKey: string, viewer = this.lease) { return latestWake(this.union(viewer).entries, KEY, episodeKey); }
  freshness(viewer = this.lease) { return latestFreshness(this.union(viewer).entries, KEY); }
  reservation(viewer = this.lease) { return replicatedReservation(this.union(viewer).entries, KEY); }
  enrolled(viewer = this.owner) { return this.m(viewer).rt.enrolled(this.flag, this.flag ? enrolledKeys(this.union(viewer).entries, Date.now()) : []); }

  // ── the project ────────────────────────────────────────────────────────────────────────────────────────────────
  node(body: Record<string, unknown> = {}): { outcome: string } {
    return this.writeRecord('milestone-node', 'project-session', KEY, ['node', String(body.nodeId ?? 'n1')], { nodeId: 'n1', title: 't', result: 'r', check: { type: 'ci-green', spec: '777' }, target: '2026-12-30T00:00:00Z', forecast: 'f', status: 'active', confidence: 'medium', dependsOn: [], parentId: null, ...body });
  }
  wait(body: Record<string, unknown> = {}): { outcome: string } {
    return this.writeRecord('momentum-wait', 'project-session', KEY, ['wait', String(body.waitId ?? 'w1')], { waitId: 'w1', objective: 'o', accountableParty: 'outside-party', reason: 'external', holds: ['n1'], evidence: [{ type: 'pr', ref: '4078' }], reviewDeadline: '2026-12-30T00:00:00Z', ...body });
  }
  /** The judge rules on a wait (as MomentumJudgeService writes it). */
  judgeWait(waitId: string, dispositions: Record<string, string>): { outcome: string } {
    const wt = foldProjectMomentum(KEY, this.entries, Date.now()).waits.find((x) => x.waitId === waitId);
    if (!wt) throw new Error(`replay: no wait ${waitId}`);
    return this.writeRecord('wait-judgment', 'judge', KEY, [waitId, wt.revision, String(Date.now())], { waitId, waitRevision: wt.revision, dispositions, category: 'external', reason: 'r', reasonNeutral: 'n', recheckAt: null });
  }
  /** S2: the node's accepted check passed, so the judge records it done (a session cannot write done itself). */
  nodeDone(nodeId = 'n1'): { outcome: string } {
    const n = foldProjectMomentum(KEY, this.entries, Date.now()).nodes.find((x) => x.nodeId === nodeId) as unknown as { acceptanceHash: string } | undefined;
    if (!n) throw new Error(`replay: no node ${nodeId}`);
    return this.writeRecord('done-judgment', 'judge', KEY, ['done', nodeId, n.acceptanceHash], { nodeId, acceptanceHash: n.acceptanceHash, kind: 'done', verdict: 'done', reason: 'check passed' });
  }
  /** The linked source changes (a CI run completes): progress, with the source's own event time (null: none given). */
  progress(eventAt: number | null = Date.now(), id = SOURCE): void {
    this.sources[id] = { fp: `COMPLETED:success:${++this.srcN}`, eventAt };
    this.action('source-changed', { id, eventAt });
  }
  /** The next source read waits until `releaseRead()` (R99). */
  armReadGate(): void { let open!: () => void; this.readGate = { armed: true, wait: new Promise<void>((r) => { open = r; }), open: null }; this.readGate.open = open; }
  releaseRead(): void { this.readGate.open?.(); }

  private readers() {
    const read = async (id: string) => {
      if (this.readGate.armed) { this.readGate.armed = false; this.action('source-read-blocked', { id }); await this.readGate.wait; }
      const s = this.sources[id];
      if (!s || !s.fp) return { ok: false as const, reason: 'offline' };
      return { ok: true as const, fingerprint: s.fp, state: 'completed:success', ...(s.eventAt !== null ? { eventAt: s.eventAt } : {}) };
    };
    return { 'ci-run': (ref: string) => read(`ci-run:${ref}`), pr: (ref: string) => read(`pr:${ref}`) };
  }

  // ── the session layer (the fake pane, the transcript and the rollout) ──────────────────────────────────────────
  private appendLine(m: S10Machine, rec: Record<string, unknown>): void {
    fs.appendFileSync(m.framework === 'codex-cli' ? m.rolloutPath : m.transcriptPath, JSON.stringify(rec) + '\n');
  }
  private iso(): string { return new Date(Date.now()).toISOString(); }

  /** Write a raw transcript (Claude) or rollout (Codex) record. */
  raw(rec: Record<string, unknown>, m: S10Machine = this.ownerM): void { this.appendLine(m, rec); }

  /** A turn opens with this prompt (Claude: a prompt record; Codex: `task_started` then the user message). */
  openTurn(m: S10Machine, text: string, opts: { turnId?: string; claudeExtra?: Record<string, unknown> } = {}): string {
    const turnId = opts.turnId ?? (m.framework === 'codex-cli' ? `t-${++this.turnN}` : `p-${++this.turnN}`);
    m.turnId = turnId; m.pane.working = true;
    if (m.framework === 'codex-cli') {
      this.appendLine(m, { timestamp: this.iso(), type: 'event_msg', payload: { type: 'task_started', turn_id: turnId } });
      this.appendLine(m, { timestamp: this.iso(), type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text }] } });
    } else {
      this.appendLine(m, { type: 'user', sessionId: m.claudeSessionId, promptId: turnId, uuid: crypto.randomUUID(), timestamp: this.iso(), message: { role: 'user', content: text }, ...(opts.claudeExtra ?? {}) });
    }
    this.action('turn-opened', { machine: m.id, turnId, text: text.slice(0, 120) });
    return turnId;
  }

  /** Text arrives in the pane: submitted (idle), queued into the running turn (working), held in the box, or lost. */
  private arrive(m: S10Machine, text: string): void {
    if (m.pane.mode === 'drop') { this.action('pane-dropped', { machine: m.id }); return; }
    if (m.pane.mode === 'hold') { m.pane.box = m.pane.box ? `${m.pane.box} ${text}` : text; return; }
    if (!m.pane.working) { this.openTurn(m, text); return; }
    if (m.framework === 'codex-cli') { m.pane.codexQueue.push(text); return; }
    this.appendLine(m, { type: 'attachment', sessionId: m.claudeSessionId, uuid: crypto.randomUUID(), timestamp: this.iso(), attachment: { type: 'queued_command', prompt: text } });
    this.action('queued-mid-turn', { machine: m.id });
  }

  /** The intake's inject (SessionManager.injectTelegramMessage): the literal-send funnel sees it, then the pane gets it. */
  typeInto(m: S10Machine, text: string): boolean {
    if (m.pane.refuseType || !m.session || m.down) { this.action('type-refused', { machine: m.id }); return false; }
    const tag = currentLiteralSendSource() ?? { source: 'unreserved' as const };
    noteLiteralSend(m.session.tmuxSession, text);
    m.pane.typed.push({ text, source: tag.source, ...(tag.deliveryId ? { deliveryId: tag.deliveryId } : {}), ...(tag.kind ? { kind: tag.kind } : {}), at: Date.now() });
    this.action('pane-typed', { machine: m.id, source: tag.source, deliveryId: tag.deliveryId ?? null, wakeIds: WAKE_IDS(text) });
    if (m.pane.throwAfterType) throw new Error('pane-died-mid-type');
    this.arrive(m, text);
    return true;
  }

  private pressKey(m: S10Machine, key: string): boolean {
    m.pane.keys.push(key);
    this.action('pane-key', { machine: m.id, key });
    if (key === 'C-u') { if (!m.pane.clearFails) m.pane.box = ''; return true; }
    if ((key === 'Enter' || key === 'Tab') && m.pane.box) this.submitBox(m);
    return true;
  }

  /** The text in the box is submitted (a person's Enter, or the sentinel's): it opens a turn with the box's contents. */
  submitBox(m: S10Machine = this.ownerM): void {
    const t = m.pane.box; m.pane.box = '';
    if (t) { const mode = m.pane.mode; m.pane.mode = 'auto'; this.arrive(m, t); m.pane.mode = mode; }
  }

  private async respawn(m: S10Machine): Promise<{ ok: boolean }> {
    this.action('respawn', { machine: m.id });
    if (m.pane.respawnFails || !m.session) return { ok: false };
    m.session = { ...m.session, id: `inst-${m.id}-${++this.sessionN}` };
    const typed = m.pane.typed; const keys = m.pane.keys;
    m.pane = { ...newPane(), typed, keys };
    return { ok: true };
  }

  /** The durable inbound queue delivers what the respawn re-queued, into the new pane. */
  deliverRequeued(m: S10Machine = this.ownerM): void {
    for (const q of this.requeued.splice(0)) withLiteralSendSource({ source: 'unreserved', kind: 'inbound', messageId: q.messageId, fromUserId: OWNER_ID }, () => this.typeInto(m, q.payload));
  }

  /** The owner's own message (Telegram or app inbound path): logged as an inbound send, then it lands in the pane. */
  ownerSays(text: string, messageId = `msg-${crypto.randomBytes(4).toString('hex')}`, m: S10Machine = this.ownerM): string {
    withLiteralSendSource({ source: 'unreserved', kind: 'inbound', messageId, fromUserId: OWNER_ID }, () => this.typeInto(m, text));
    return messageId;
  }

  /**
   * The open turn ends. Claude: the native Stop hook (through the real subscribeStop path). Codex: `task_complete` in the
   * rollout, then the Codex capture's poll. Then the queue drains, and every trigger it fired runs.
   */
  async closeTurn(opts: { m?: S10Machine; lastMessage?: string; payload?: Record<string, unknown>; drain?: boolean; poll?: boolean } = {}): Promise<void> {
    const m = opts.m ?? this.ownerM;
    m.pane.working = false;
    const turnId = m.turnId; m.turnId = null;
    if (m.framework === 'codex-cli') {
      this.appendLine(m, { timestamp: this.iso(), type: 'event_msg', payload: { type: 'task_complete', turn_id: turnId, last_agent_message: opts.lastMessage ?? 'done for now' } });
      // Codex starts a queued message as soon as the running turn completes.
      const q = m.pane.codexQueue.shift();
      if (q !== undefined) this.openTurn(m, q);
      if (opts.poll !== false) m.cap.codex?.poll();
    } else {
      m.stopCb?.({ instar_session: TMUX, instar_session_id: m.session?.id ?? '', session_id: m.claudeSessionId, transcript_path: m.transcriptPath, last_assistant_message: opts.lastMessage ?? 'done for now', ...(opts.payload ?? {}) });
    }
    this.action('turn-closed', { machine: m.id, turnId });
    if (opts.drain !== false) await this.drain(m.id);
  }

  /** A whole turn the session opens itself (no inbound send row: not owner-opened). */
  async turn(text = 'continuing my work', o: { m?: S10Machine; progress?: boolean; eventAt?: number | null; durationMs?: number; lastMessage?: string } = {}): Promise<string> {
    const m = o.m ?? this.ownerM;
    const id = this.openTurn(m, text);
    await this.finishTurn({ ...o, m });
    return id;
  }

  /** The running turn (e.g. one a submitted wake opened) works for a while, optionally makes progress, and ends. */
  async finishTurn(o: { m?: S10Machine; progress?: boolean; eventAt?: number | null; durationMs?: number; lastMessage?: string } = {}): Promise<void> {
    const d = o.durationMs ?? 4 * MIN;
    this.advance(Math.floor(d / 2));
    if (o.progress) this.progress(o.eventAt === undefined ? Date.now() : o.eventAt);
    this.advance(d - Math.floor(d / 2));
    await this.closeTurn({ m: o.m, lastMessage: o.lastMessage });
  }

  async drain(id = this.owner): Promise<void> { const m = this.m(id); m.cap.codex?.poll(); await m.cap.capture.drain(); await this.settle(); }
  /** The lease holder's timer pass (wake pass only; re-assessments run when a wake finds its freshness stale). */
  async pass(id = this.lease): Promise<void> { await this.m(id).cap.wake.tick(); await this.settle(); }
  /** The lease holder's full due-assessment pass (re-assessments, then the wake pass): the backstop. */
  async leasePass(id = this.lease): Promise<void> { await this.m(id).cap.leasePass(); await this.settle(); }
  /** The owning machine's guard pass: one input read per held delivery, the release rules, the repair, the drain. */
  async guard(id = this.owner): Promise<void> { await this.m(id).rt.guardPass(); await this.settle(); }
  /** Two guard passes one read-spacing apart (the two input reads). */
  async twoReads(id = this.owner): Promise<void> { await this.guard(id); this.advance(3 * MIN); await this.guard(id); }

  /** One stopgap action through `stopgap-wake` (routed to the owning intake). */
  stopgap(action: StopgapRequest['action'], via = this.owner, body?: string): Promise<{ status: number; body: Record<string, unknown> }> {
    return this.m(via).rt.stopgapRoute(KEY, { action, seq: ++this.stopgapSeq, ...(body ? { body } : {}) });
  }

  /** A future dispatcher's own intake calls on the owning machine (§6: reserve, then inject with the same generation). */
  dispatchIntake(m: S10Machine = this.ownerM): IntakeDeps {
    return {
      ledger: m.rt.ledger, sessionLock: new SessionInjectionLock(), fencingStale: () => this.owner !== m.id, standDown: () => m.standDown,
      workState: async () => m.pane.workState ?? (m.pane.working ? 'working' : 'idle'),
      type: async (_tmux, text) => (this.typeInto(m, text) ? 'typed' : 'not-typed'),
      hmac: (t) => composerHmac(t, m.rt.ledger.hmacKey()),
    };
  }
  async dispatch(deliveryId: string, o: { m?: S10Machine; source?: DeliverySource } = {}): Promise<IntakeOutcome> {
    const m = o.m ?? this.ownerM;
    const text = `[dispatch] next round [momentum-wake ${deliveryId}]`;
    return withLiteralSendSource({ source: 'reserved', deliveryId }, () => reserveAndInject(this.dispatchIntake(m), { bindingKey: KEY, session: TMUX, deliveryId, source: o.source ?? 'dispatch', text, isMomentumWake: false }));
  }
  async dispatchReserveOnly(deliveryId: string, m: S10Machine = this.ownerM) {
    return m.rt.ledger.withBinding(KEY, () => m.rt.ledger.reserve({ bindingKey: KEY, deliveryId, source: 'dispatch' }));
  }
  async dispatchInject(deliveryId: string, generation: number, m: S10Machine = this.ownerM): Promise<IntakeOutcome> {
    const text = `[dispatch] next round [momentum-wake ${deliveryId}]`;
    return withLiteralSendSource({ source: 'reserved', deliveryId }, () => injectReserved(this.dispatchIntake(m), { bindingKey: KEY, session: TMUX, deliveryId, generation, text, isMomentumWake: false }));
  }

  // ── the pane's view of what was typed ──────────────────────────────────────────────────────────────────────────
  /** Every automated text typed into a machine's pane (reserved sends and anything carrying an automated prefix). */
  automated(m: S10Machine = this.ownerM): Pane['typed'] {
    return m.pane.typed.filter((t) => t.source === 'reserved' || /\[momentum-wake |\[chief-of-staff automated|\[project-momentum automated|Project Alignment check/.test(t.text));
  }
  /** How many times a delivery id was typed into a machine's pane. */
  typedCount(id: string, m: S10Machine = this.ownerM): number { return m.pane.typed.filter((t) => WAKE_IDS(t.text).includes(id) || t.text.includes(`key ${id}]`)).length; }

  // ── the Chief of Staff (scripted attempt path, real pacing) ────────────────────────────────────────────────────
  private cosVisible(): CosUnionEntry[] { return this.cos; }
  cosState() {
    const cfg = clampLoopConfig({});
    const gateOpen = this.gate && this.flag;
    const pacing = { repeatWakeFloorHours: 1, floorWakesPerWeek: 10, ...(this.opts.s10Config?.chainedWakesPerDay !== undefined ? { chainedWakesPerDay: this.opts.s10Config.chainedWakesPerDay } : {}), ...(gateOpen ? { s10GateOpen: true } : {}) };
    return foldProjectCheckState(this.cosVisible(), KEY, { ...checkStateConfigFor(cfg, { checkCadenceHours: cfg.defaultCadenceHours }, KEY, pacing), jitter: undefined }, new Date(Date.now()), {
      bindingHlc: this.cosBindingHlc,
    } as NonNullable<Parameters<typeof foldProjectCheckState>[4]>);
  }
  chainLinks() { return foldChainLinks(this.cos, KEY, null); }
  intentsOf() { return this.cos.filter((e) => e.data.recordType === 'intent').map((e) => e.data as Record<string, unknown>); }

  private cosPush(entry: CosUnionEntry, node: string): void { if (this.cosLag.has(node)) this.cosPending.push({ node, entry }); else this.cos.push(entry); }

  /**
   * The Chief of Staff attempt path for a `restart-inject` (ChiefOfStaffActionProtocol.claim + executeLocal, scripted):
   * the backoff gate from the real fold, the `momentum-outstanding` pre-check against the lease holder's read model, the
   * claim with `admittedBy` (while the S10 gate is open), then the owning machine's real `cosInject` (the executor's
   * reserve-then-inject). A refusal by the intake is recorded `rejected` (never an attempt).
   */
  async cosClaim(text: string, typed: { momentumWakeId?: string; momentumEpisodeKey?: string } = {}): Promise<{ outcome: string; reason?: string }> {
    // The attempt path takes a moment after the turn end that triggered it (production: milliseconds), so a claim is
    // never stamped in the same millisecond as the linked change its turn recorded (the fold's `followed` window).
    this.advance(1);
    const holder = this.lease;
    const st = this.cosState();
    const done = (outcome: string, reason?: string, extra: Record<string, unknown> = {}) => { this.claims.push({ text, outcome, ...(reason ? { reason } : {}), at: Date.now(), ...extra } as never); this.action('cos-claim', { outcome, reason: reason ?? null, wakeIds: WAKE_IDS(text) }); return { outcome, ...(reason ? { reason } : {}) }; };
    if (st.parked) return done('rejected', 'parked');
    const seq = ++this.cosSeq;
    const ik = `${KEY}:1:${seq}`;
    // As ChiefOfStaffActionProtocol.claim: the momentum-outstanding pre-check runs at the claim, before the execution's
    // next-action gate.
    const held = this.machines.get(holder)?.rt.heldForCos(KEY) ?? null;
    const did = claimDeliveryId(typed, ik);
    if (held && held.deliveryId !== did && !held.aliases.includes(did)) return done('rejected', 'momentum-outstanding');
    if (st.nextActionAllowedAt && Date.parse(st.nextActionAllowedAt) > Date.now()) return done('rejected', 'next-action-not-allowed');
    const admittedBy = this.gate && this.flag ? (st.allowedBy ?? 'none') : undefined;
    const hlc = { physical: Date.now(), logical: seq, node: holder };
    this.cosPush({ origin: holder, data: { recordType: 'intent', recordKey: ik, conversationKey: KEY, action: 'restart-inject', leaseEpoch: 1, sequence: seq, claimedAt: new Date(Date.now()).toISOString(), at: new Date(Date.now()).toISOString(), hlc, ...(admittedBy ? { admittedBy } : {}) } } as never, holder);
    const outcome = (tr: string, i: number) => this.cosPush({ origin: holder, data: { recordType: 'outcome', recordKey: `outcome:${ik}:${tr}`, conversationKey: KEY, intentKey: ik, transition: tr, writer: 'ownership-machine', ...(tr === 'executing' ? { bindingHlc: this.cosBindingHlc } : {}), at: new Date(Date.now()).toISOString(), hlc: { ...hlc, logical: seq * 10 + i } } } as never, holder);
    outcome('executing', 1);
    const owner = this.machines.get(this.owner);
    let r: Awaited<ReturnType<S10Runtime['cosInject']>>;
    try {
      if (!owner || owner.down || !owner.session) throw new Error('owner-unreachable');
      r = await owner.rt.cosInject({ conversationKey: KEY, idempotencyKey: ik, text, tmux: owner.session.tmuxSession, ...(typed.momentumWakeId ? { momentumWakeId: typed.momentumWakeId } : {}), ...(typed.momentumEpisodeKey ? { momentumEpisodeKey: typed.momentumEpisodeKey } : {}) });
    } catch (err) { outcome('rejected', 2); return done('rejected', 'executor-failed', { intentKey: ik, error: (err as Error).message }); }
    if (r === null) {
      // Not an S10 binding: the executor's legacy inject (the Chief of Staff prefix, unreserved).
      this.typeInto(owner!, `[chief-of-staff automated — not operator words; key ${ik}]\n${text}`);
      outcome('started', 2);
      return done('started', undefined, { intentKey: ik, admittedBy, legacy: true });
    }
    if (r.refused) { outcome('rejected', 2); return done('rejected', r.refused, { intentKey: ik }); }
    outcome('started', 2);
    return done('started', undefined, { intentKey: ik, admittedBy });
  }

  /** The Chief of Staff loop's own restart of a stalled project (no Momentum marker). */
  cosRestart(text = 'Your project looks stalled. Continue with your next step.'): Promise<{ outcome: string; reason?: string }> { return this.cosClaim(text); }

  recordLinkedProgress(conversationKey: string, change: { changeKey: string; firstObservedAt: string }, node: string): { outcome: string } {
    if (foldLinkedProgress(this.cos, conversationKey, null).some((l) => l.changeKey === change.changeKey)) return { outcome: 'emitted' };
    const attempts = this.cos.filter((e) => e.data.recordType === 'intent').map((e) => ({ key: String(e.data.recordKey), at: Date.parse(String(e.data.claimedAt)) })).filter((a) => a.at <= Date.parse(change.firstObservedAt)).sort((a, b) => a.at - b.at);
    const hlc = { physical: Date.now(), logical: ++this.cosSeq, node };
    const data = buildLinkedProgressEvent(conversationKey, this.cosBindingHlc, { ...change, attemptKey: attempts.length ? attempts[attempts.length - 1].key : null }, new Date(Date.now()).toISOString())(hlc, node);
    const ok = data ? chiefOfStaffRecordStoreSchema.validate(data as never, { countDroppedField: () => {}, countJailReject: () => {} } as never) : null;
    if (!data || !ok) { this.action('cos-refused', { type: 'linked-progress' }); return { outcome: 'dropped:invalid' }; }
    this.cosPush({ origin: node, data: { ...ok, recordKey: data.recordKey, hlc, op: 'put', origin: node } } as never, node);
    this.action('linked-progress', { changeKey: change.changeKey });
    return { outcome: 'emitted' };
  }

  recordChainLink(conversationKey: string, link: ChainLinkRecord, node: string): { outcome: string } {
    if (foldChainLinks(this.cos, conversationKey, null).has(link.attemptKey)) return { outcome: 'emitted' };
    const hlc = { physical: Date.now(), logical: ++this.cosSeq, node };
    const data = buildChainLinkEvent(conversationKey, this.cosBindingHlc, link, new Date(Date.now()).toISOString())(hlc, node);
    const ok = data ? chiefOfStaffRecordStoreSchema.validate(data as never, { countDroppedField: () => {}, countJailReject: () => {} } as never) : null;
    if (!data || !ok) { this.action('cos-refused', { type: 'chain-link' }); return { outcome: 'dropped:invalid' }; }
    this.cosPush({ origin: node, data: { ...ok, recordKey: chainLinkRecordKey(conversationKey, link.attemptKey), hlc, op: 'put', origin: node } } as never, node);
    this.action('chain-link', { attemptKey: link.attemptKey, turnEndAt: link.turnEndAt });
    return { outcome: 'emitted' };
  }

  recordBackgroundLive(conversationKey: string, attemptKey: string, isVoid: boolean, node: string): { outcome: string } {
    const hlc = { physical: Date.now(), logical: ++this.cosSeq, node };
    const data = buildBackgroundLiveEvent(conversationKey, this.cosBindingHlc, attemptKey, isVoid, new Date(Date.now()).toISOString())(hlc, node);
    const ok = data ? chiefOfStaffRecordStoreSchema.validate(data as never, { countDroppedField: () => {}, countJailReject: () => {} } as never) : null;
    if (!data || !ok) { this.action('cos-refused', { type: isVoid ? 'background-live-void' : 'background-live' }); return { outcome: 'dropped:invalid' }; }
    this.cosPush({ origin: node, data: { ...ok, recordKey: backgroundLiveRecordKey(conversationKey, attemptKey, isVoid), hlc, op: 'put', origin: node } } as never, node);
    this.action(isVoid ? 'background-live-void' : 'background-live', { attemptKey });
    return { outcome: 'emitted' };
  }
  cosEvents(event: string): Array<Record<string, unknown>> { return this.cos.filter((e) => e.data.recordType === 'binding-lifecycle' && e.data.event === event).map((e) => e.data as Record<string, unknown>); }

  /** The real stopgap routes (enrolled list, wake-request, stopgap-wake) on a machine, over its view of the union. */
  stopgapApp(viewer = this.owner): express.Express {
    const a = express(); a.use(express.json());
    const r = express.Router();
    mountProjectMomentumStopgapRoutes(r, {
      enabled: () => this.flag, ready: () => true, bearerOk: (q) => q.header('authorization') === 'Bearer t', readUnion: () => this.union(viewer), intervalMs: 3 * MIN,
      turnState: async () => (this.m(viewer).pane.working ? 'running' : 'idle'), isOwnerPaused: () => this.paused,
      apply: (k, plan) => this.m(viewer).cap.applyWakeRequest(k, plan), now: () => Date.now(), s10: () => this.m(viewer).rt,
    });
    a.use(r);
    return a;
  }
  async route(method: 'get' | 'post', url: string, body?: Record<string, unknown>, viewer = this.owner): Promise<{ status: number; body: Record<string, unknown> }> {
    const app = this.stopgapApp(viewer);
    const q = method === 'get' ? request(app).get(url) : request(app).post(url).send(body ?? {});
    const res = await q.set('Authorization', 'Bearer t');
    return { status: res.status, body: res.body as Record<string, unknown> };
  }

  /** The S7 stopgap wake request (MomentumStopgapBridge.planWakeRequest + the capture runtime's applyWakeRequest). */
  s7WakeRequest(idleStartMs: number, turnState: 'idle' | 'running' | 'unknown' = 'idle', via = this.lease): { outcome: string } {
    const plan = planWakeRequest(this.union(via).entries, KEY, { idleStartMs }, { now: Date.now(), intervalMs: 3 * MIN, turnState, startedAt: Date.now() - 120 * MIN });
    this.action('wake-request-plan', { action: (plan as { action: string }).action });
    return this.m(via).cap.applyWakeRequest(KEY, plan as never);
  }
}
