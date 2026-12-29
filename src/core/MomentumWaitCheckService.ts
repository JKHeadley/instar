/**
 * The Project Momentum wait-check service (docs/specs/project-momentum-registry-additions.md §4.2).
 *
 * It runs inside the Instar server on the Chief of Staff lease holder, independent of any session.
 * Each tick it reads the complete momentum union, folds every enrolled project's waits, skips
 * owner-paused projects, and runs one wait-check pass. A tick that finds the union incomplete does
 * nothing and reports couldn't-check, never "all clear".
 *
 * This slice (S3) only produces signals. Its outcome is which waits the judge should look at now,
 * which quota waits cleared, which sources could not be checked, and outage notes. The judge (S4)
 * and the wakes (S6) consume it. No record is written here, and no project is woken or paused.
 *
 * message-ref evidence is read only when the message sits in the project's own Telegram topic.
 * That is the project's own audience. Any other reference is couldn't-check, because no
 * project-audience check exists for foreign conversations.
 */
import { createHash } from 'node:crypto';
import { SessionWaits } from './SessionWaits.js';
import { runWaitCheckPass, newWaitCheckState, sourceId, type EvidenceReaders, type WaitCheckOutcome, type SourceReading } from './MomentumWaitCheck.js';
import { foldProjectMomentum } from './ProjectMomentumFold.js';
import type { MomentumUnionRead } from './ProjectMomentumUnion.js';
import { buildChangePrompt, parseChangeAnswer, fingerprintOf } from './MomentumSmallModelCheck.js';
import { DEFAULT_WAIT_CHECK, type WaitCheckConfig } from './MomentumWaitSchedule.js';
import type { MomentumSpendLedger } from './MomentumSpendLedger.js';
import { LlmQueueAdmissionError } from '../monitoring/LlmQueue.js';
import { planProbeWrites, probeRows, settledByLineage, waitLineage, rawRevisions } from './MomentumWaitStates.js';

/** Booked per small-model call against the spend blocks (the provider reports tokens, not cost). */
export const WAIT_CHECK_CALL_CENTS = 0.25;

export interface MomentumWaitCheckServiceDeps {
  enabled: () => boolean;
  holdsLease: () => boolean;
  leaseEpoch?: () => number;
  readUnion: () => MomentumUnionRead;
  isOwnerPaused: (conversationKey: string) => boolean;
  waitRepo?: string;
  deterministicReaders: EvidenceReaders['deterministic'];
  /** The referenced Telegram message and the messages after it in the same topic (oldest first), or null when the anchor is unknown. */
  readTelegramThread: (topicId: number, messageId: number) => Array<{ text: string; fromUser: boolean; timestamp: string }> | null;
  /** The metered small-model call (Momentum's own LlmQueue component), or null when unavailable. */
  smallModel: ((prompt: string) => Promise<string>) | null;
  /** Fenced spend blocks (§4.2). A call runs only after its block is durable; no ledger means no small-model calls. */
  spend: Pick<MomentumSpendLedger, 'reserve' | 'charge' | 'settle' | 'reset'> & Partial<Pick<MomentumSpendLedger, 'blockId'>> | null;
  cfg?: WaitCheckConfig;
  maxSourcesPerPass?: number;
  now?: () => number;
  log?: (msg: string) => void;
  /**
   * s12 §5: write one `source-probe` record (server-written). Wrap it in the version gate (`gatedMomentumWrite`): it is
   * an S12 record type, written only while every pool machine advertises `stateSync.projectMomentumS12`. Absent: no
   * probe records (the streak never starts, so nothing reads unknown from probes).
   */
  writeProbe?: (r: { type: 'source-probe'; conversationKey: string; keyParts: string[]; body: Record<string, unknown> }) => { outcome: string };
  /**
   * s12 §3 (S12b): evidence the server attaches to a wait (a root-idle look's `resource:<id>` from the project's latest
   * turn-end capture), read like the wait's own. Wire it only under the version gate. Absent: the waits' own evidence.
   */
  extraEvidence?: (conversationKey: string, w: import('./ProjectMomentumFold.js').FoldedWait) => Array<{ type: string; ref: string }>;
}

export interface MomentumWaitCheckStatus {
  lastPassAt: number | null;
  lastPassComplete: boolean | null;
  lastReason: string | null;
  outcomes: WaitCheckOutcome[];
  outageNotes: string[];
  /** Projects left out of the pass: owner-paused, or with a pause state that could not be read. */
  skipped: Array<{ conversationKey: string; reason: 'owner-paused' | 'pause-unreadable' }>;
}

const MSG_REF_RE = /^telegram:(\d{1,15})\/(\d{1,15})$/;

export class MomentumWaitCheckService {
  private state = newWaitCheckState();
  private timer: ReturnType<typeof setInterval> | null = null;
  private ticking = false;
  private status: MomentumWaitCheckStatus = { lastPassAt: null, lastPassComplete: null, lastReason: null, outcomes: [], outageNotes: [], skipped: [] };
  /** The objective behind each (project, message-ref) pair, set per pass. */
  private refObjective = new Map<string, string>();

  sessionWaits?: SessionWaits;
  connectSessionWaits(ports: ConstructorParameters<typeof SessionWaits>[1]) {
    this.sessionWaits = new SessionWaits(this.d, ports);
  }

  constructor(private readonly d: MomentumWaitCheckServiceDeps) {}

  start(): void {
    if (this.timer) return;
    const every = (this.d.cfg ?? DEFAULT_WAIT_CHECK).intervalMs;
    this.timer = setInterval(() => { void this.tick(); }, every);
    this.timer.unref?.();
  }

  stop(): void { if (this.timer) clearInterval(this.timer); this.timer = null; }

  getStatus(): MomentumWaitCheckStatus { return this.status; }

  /** What the judge is shown for each piece of a wait's evidence: the last state read, and whether it changed in the last pass. */
  evidenceFor(conversationKey: string, evidence: ReadonlyArray<{ type: string; ref: string }>): Array<{ type: string; ref: string; state: string | null; changedSinceLastLook: boolean; fingerprint?: string; readAttempted: boolean }> {
    const passAt = this.status.lastPassAt;
    return evidence.map((e) => {
      const id = sourceId(e as never, conversationKey);
      const s = this.state.states.get(id);
      // Whether this process has tried to read the source at all (after a restart or a lease move, not yet): a source
      // never read is "not looked at yet", never "unreadable" (§5: the floor applies only to a read that failed).
      const src = this.state.sources.get(id);
      const readAttempted = !!s || (!!src && src.lastReadAt !== null);
      return { type: e.type, ref: e.ref, state: s?.state ?? null, fingerprint: this.state.fingerprints.get(id), changedSinceLastLook: !!s && s.changedAt !== null && s.changedAt === passAt, readAttempted };
    });
  }

  async tick(): Promise<MomentumWaitCheckStatus> {
    const now = this.d.now ? this.d.now() : Date.now();
    if (this.ticking) return this.status;
    if (!this.d.enabled() || !this.d.holdsLease()) {
      // Not running here: drop the in-memory schedule and stop serving an old pass as current.
      if (this.status.lastPassAt !== null) {
        this.state = newWaitCheckState();
        this.d.spend?.reset();
        this.status = { lastPassAt: null, lastPassComplete: null, lastReason: this.d.enabled() ? 'not-lease-holder' : 'off', outcomes: [], outageNotes: [], skipped: [] };
      }
      return this.status;
    }
    const leaseEpoch = this.d.leaseEpoch?.();
    this.ticking = true;
    try {
      const read = this.d.readUnion();
      if (!read.complete) {
        this.status = { ...this.status, lastPassAt: now, lastPassComplete: false, lastReason: read.reason ?? 'read-failed' };
        return this.status;
      }
      // Projects are the conversations with tree or wait records; agent-wide records (spend) are not projects.
      const keys = [...new Set(read.entries.filter((e) => e.data.recordType === 'milestone-node' || e.data.recordType === 'momentum-wait').map((e) => String(e.data.conversationKey ?? '')).filter(Boolean))];
      this.refObjective.clear();
      const skipped: MomentumWaitCheckStatus['skipped'] = [];
      const projects = keys.map((key) => {
        const view = foldProjectMomentum(key, read.entries);
        let paused = true; // an unreadable pause state skips the project (no checks), the safe side, and is reported
        try {
          paused = this.d.isOwnerPaused(key);
          if (paused) skipped.push({ conversationKey: key, reason: 'owner-paused' });
        } catch {
          skipped.push({ conversationKey: key, reason: 'pause-unreadable' });
        }
        for (const w of view.waits) for (const ev of w.evidence) {
          const k = `${key}\u0000${ev.ref}`;
          if (ev.type === 'message-ref' && !this.refObjective.has(k)) this.refObjective.set(k, w.objective);
        }
        // s12 §3: attached evidence is checked like the wait's own (only when wired, under the version gate).
        const waits = this.d.extraEvidence ? view.waits.map((w) => {
          let extra: Array<{ type: string; ref: string }> = [];
          try { extra = this.d.extraEvidence!(key, w); } catch { extra = []; } // @silent-fallback-ok: nothing attached; the wait's own evidence is checked
          const add = extra.filter((a) => !w.evidence.some((e) => e.type === a.type && e.ref === a.ref)) as typeof w.evidence;
          return add.length ? { ...w, evidence: [...w.evidence, ...add] } : w;
        }) : view.waits;
        return { conversationKey: key, waits, ownerPaused: paused };
      });
      let readerBlock: string | undefined;
      const readers: EvidenceReaders = { deterministic: this.d.deterministicReaders, smallModel: (input) => this.readMessageRef(input.ref, input.conversationKey, input.lastFingerprint, (id) => { readerBlock = id; }) };
      let passResult: Awaited<ReturnType<typeof runWaitCheckPass>>;
      try {
        passResult = await runWaitCheckPass({ projects, readers, state: this.state, now, cfg: this.d.cfg, maxSources: this.d.maxSourcesPerPass ?? 50 });
      } finally {
        if (readerBlock || !this.d.spend?.blockId) this.d.spend?.settle('momentum-wait-check', readerBlock);
      }
      const { outcomes, outageNotes } = passResult;
      // s12 §5: only the lease holder probes, and it records what each read showed, per wait lineage.
      // S12b (S4): a `resource` source with no typed reader wired is never a failed probe: it builds no unknown streak
      // until a reader exists (verification then rests on the judge and the booking records). Other sources: unchanged.
      const probeReads = passResult.reads ? new Map([...passResult.reads].filter(([, r]) => r.ok || r.reason !== 'no-reader:resource')) : undefined;
      if (this.d.writeProbe && probeReads?.size && this.d.enabled() && this.d.holdsLease() && this.d.leaseEpoch?.() === leaseEpoch) {
        this.recordProbes(read.entries, projects, probeReads, now);
      }
      await this.sessionWaits?.check(read.entries, () => this.d.enabled() && this.d.holdsLease() && this.d.leaseEpoch?.() === leaseEpoch);
      const unreadable = skipped.some((s) => s.reason === 'pause-unreadable');
      // A pass that had to skip projects it couldn't classify is not complete: "no outcomes" must never read as "nothing waiting".
      this.status = { lastPassAt: now, lastPassComplete: !unreadable, lastReason: unreadable ? 'pause-unreadable' : null, outcomes, outageNotes, skipped };
      for (const n of outageNotes) this.d.log?.(`[project-momentum] evidence source down: ${n}`);
      return this.status;
    } catch (e) {
      this.status = { ...this.status, lastPassAt: now, lastPassComplete: false, lastReason: `pass-failed:${(e as Error).message ?? 'unknown'}`.slice(0, 160) };
      return this.status;
    } finally {
      this.ticking = false;
    }
  }

  /** Plan and write this pass's probe records (each write re-reads the version gate inside `writeProbe`). Never fails the pass. */
  private recordProbes(entries: ReadonlyArray<import('./ProjectMomentumFold.js').MomentumUnionEntry>, projects: Array<{ conversationKey: string; waits: ReadonlyArray<import('./ProjectMomentumFold.js').FoldedWait>; ownerPaused: boolean }>, reads: Map<string, { ok: boolean; reason?: string }>, now: number): void {
    const slot = Math.floor(now / (this.d.cfg ?? DEFAULT_WAIT_CHECK).intervalMs);
    for (const p of projects) {
      if (p.ownerPaused) continue;
      try {
        const raws = rawRevisions(entries, p.conversationKey);
        const waits = p.waits.filter((w) => !w.standing.ended).map((w) => ({ lineage: waitLineage(w, raws), sourceIds: w.evidence.map((e) => sourceId(e, p.conversationKey)) }));
        if (!waits.length) continue;
        const plan = planProbeWrites({ conversationKey: p.conversationKey, waits, reads, rows: probeRows(entries, p.conversationKey), settled: settledByLineage(entries, p.conversationKey), now, slot });
        for (const w of plan) {
          const r = this.d.writeProbe!({ type: 'source-probe', conversationKey: p.conversationKey, keyParts: w.keyParts, body: w.body });
          if (r.outcome !== 'emitted' && !r.outcome.startsWith('gated')) this.d.log?.(`[project-momentum] probe record not written for ${p.conversationKey}: ${r.outcome}`);
          if (r.outcome.startsWith('gated')) return; // the gate is closed: nothing more this pass
        }
      } catch (e) {
        this.d.log?.(`[project-momentum] probe records skipped for ${p.conversationKey}: ${(e as Error)?.message ?? 'error'}`); // @silent-fallback-ok: a probe record is display and pacing input; the next pass writes it
      }
    }
  }

  private async readMessageRef(ref: string, conversationKey: string, previous: string | null, reserved: (id: string | undefined) => void): Promise<SourceReading> {
    const m = MSG_REF_RE.exec(ref);
    const objective = this.refObjective.get(`${conversationKey}\u0000${ref}`);
    if (!m || objective === undefined) return { ok: false, reason: 'bad-ref' };
    if (conversationKey !== `telegram:${m[1]}`) return { ok: false, reason: 'outside-project-audience' };
    const thread = this.d.readTelegramThread(Number(m[1]), Number(m[2]));
    if (!thread || thread.length === 0) return { ok: false, reason: 'message-not-found' };
    if (!this.d.smallModel) return { ok: false, reason: 'no-small-model' };
    const evidence = { messages: thread.map((x) => ({ author: x.fromUser ? 'person' : 'agent', at: x.timestamp, text: x.text })) };
    const fingerprint = createHash('sha256').update(JSON.stringify([objective, fingerprintOf(evidence)])).digest('hex');
    if (previous === fingerprint) return { ok: true, fingerprint, state: 'still-waiting' };
    if (previous === fingerprint + ':resolved') return { ok: true, fingerprint: previous, state: 'resolved', terminal: true };
    if (!this.d.spend || !this.d.spend.reserve('momentum-wait-check', WAIT_CHECK_CALL_CENTS)) return { ok: false, reason: 'no-spend-block' };
    const block = this.d.spend.blockId?.('momentum-wait-check');
    reserved(block);
    const { prompt } = buildChangePrompt(objective, evidence);
    try {
      const raw = await this.d.smallModel(prompt);
      this.d.spend.charge('momentum-wait-check', WAIT_CHECK_CALL_CENTS, block);
      return parseChangeAnswer(raw, fingerprint);
    } catch (e) {
      // A call the queue refused never ran and costs nothing; any other failure may have cost something, so count it.
      if (!(e instanceof LlmQueueAdmissionError)) this.d.spend.charge('momentum-wait-check', WAIT_CHECK_CALL_CENTS, block);
      return { ok: false, reason: 'small-model-failed' }; // admission refusals and provider errors are couldn't-check
    }
  }
}
