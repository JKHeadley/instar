/**
 * The shadow fold runner (context-budget-layered-summaries §16 Phase 2, §7.1–
 * §7.5, §9.3 step 0 "Prepare" for shadow handoffs, §10 shadow mode; Phase 2
 * slice P2-4b).
 *
 * On a live topic session's turn end (and a slow sweep), behind
 * `contextBudget.fold.shadow`, for a Claude Code session on a topic this
 * machine owns:
 *
 *   1. brakes (2 asks/hour, 30-min backoff, 1 in 3 clean stops) — before any
 *      read that costs anything;
 *   2. the benefit estimate (§7.2): unknown or below the margin ⇒ skip;
 *   3. the clean stop (§7.3): any unknown ⇒ skip, recorded;
 *   4. PREPARE (§9.3 step 0): a `prepared` fold record (the coordinator's
 *      preconditions: owner, sentinel heartbeat, live inbound queue, rows), the
 *      fold hold, the live session's marker and the inbound hold — each written
 *      before the next, any failure aborts the record;
 *   5. the handoff turn: the internal request injected; its reply read within
 *      the handoff bound (the lock renewed while waiting); the lock window
 *      recorded; parse → verify → audit (send back at most per policy);
 *   6. RELEASE the live session at once (hold, ITS marker only, inbound), then
 *      `prepared → shadow-probing`: from here the live session is untouched;
 *   7. the packet built, verified and staged (staged-fold-packet carrier);
 *      the live context's own passages (none ⇒ aborted, never graded), questions, the throwaway answerer, grades, roll-up;
 *   8. one record row; `shadow-probing → aborted` with reason `shadow-graded`
 *      (aborted-by-design: settle releases the staged packet and the
 *      answerer's marker).
 *
 * Every exit writes exactly one row and leaves the record terminal. Nothing
 * here replaces any context: that is `contextBudget.fold.enabled`, which this
 * runner never reads.
 */
import type { IntelligenceProvider } from '../core/types.js';
import { CLAUDE_CODE_FRAMEWORK } from '../core/frameworkFacts.js';
import type { FoldRecord, TransitionResult } from './FoldCoordinator.js';
import type { LayerStore } from './contextLayers/LayerStore.js';
import type { PacketRowSource } from './contextLayers/standingPacket.js';
import type { SpanEntry } from './contextLayers/spanSampler.js';
import type { TopicIntentFile } from '../core/TopicIntent.js';
import { parseHandoff, verifyHandoff, buildHandoffRequest, type ContextMessage, type IndexMessage, type Handoff } from './foldHandoff.js';
import { buildFoldPacket, verifyFoldPacket, stageFoldPacket, type TailItem } from './foldPacket.js';
import { selectProbeMaterial, generateProbeQuestions, uncoveredItems, type ProbeItems, type ProbeQuestion } from './foldProbe.js';
import { passagesByStretch, type LivePassages } from './foldPassages.js';
import { gradeAnswer, gradeBasis, joinReferences, questionEvidence, settleQuestions, rollUp, GRADER_VERSION, MIN_SETTLED_QUESTIONS, type GradeResult } from './foldGrade.js';
import { runShadowAnswerer, type AnswererDeps } from './foldShadowAnswerer.js';
import { auditHandoff, checkSignals, nextAuditStep, droppedDecisions, AUDIT_KIND_QUESTIONS, type AuditKind, type ArtifactSignal, type LedgerDecision } from './foldAudit.js';
import { cleanStop, brakeOnStop, recordAsk, recordBackoff, type CleanStopEvidence, type Tri } from './foldCleanStop.js';
import { appendFoldAnswers, appendShadowFold, readShadowFolds, type FoldAnswerInput, type ShadowFoldRow } from './foldShadowLog.js';
import { writeFoldMarker, removeFoldMarkerFor } from './foldMarker.js';
import type { BenefitEstimate } from './foldBenefit.js';

export const RUNNER_DEFAULTS = {
  /** The handoff turn's wall-clock bound (§9.3: every step has its own bound). */
  handoffBoundMs: 5 * 60_000,
  /** The clean-stop check-in distance uses this as the fold duration (Phase 0 measured; §7.3 × 2). */
  foldDurationMs: 15 * 60_000,
  messageIndex: 200,
  /** A pre-PNR record this old has outlived any lock (the 30-minute lock ceiling) and is reconciled. */
  staleAfterMs: 30 * 60_000,
  /** Shadow folds begun on this machine in 24 hours. Each costs a working session a turn; ten a day reach the 40 of the Phase 2 exit in four days. */
  foldsPerDay: 10,
} as const;

export interface LiveTopicSession {
  topicKey: string;
  tmuxSession: string;
  /** INSTAR_SESSION_ID: the fold marker's key. */
  instarSessionId: string;
  claudeSessionId: string | null;
  framework: string;
  model?: string;
}

export interface ShadowRunnerDeps {
  stateDir: string;
  enabled(): boolean;
  now(): number;
  coordinator: {
    begin(topicKey: string, mode: 'prepare'): { ok: true; record: FoldRecord } | { ok: false; reason: string };
    transition(topicKey: string, foldId: string, expect: { state: FoldRecord['state']; seq: number; generation: number }, to: FoldRecord['state'], patch?: Partial<FoldRecord>): TransitionResult;
    setLockWindow(topicKey: string, foldId: string, b: { fromEntry?: string; toEntry?: string; closedAt?: number }): boolean;
    closeLockWindow(topicKey: string, foldId: string, closedAt: number): boolean;
    renew(topicKey: string, foldId: string, expect: { generation: number }): boolean;
    reconcileStale(topicKey: string, olderThanMs: number): FoldRecord[];
  };
  holds: { write(topicKey: string, foldId: string, expiresAt: number): boolean; release(topicKey: string, foldId: string): void };
  inbound: { holdForFold(topicKey: string, foldId: string): boolean; releaseFold(foldId: string): void; waiting(topicKey: string): number | null };
  session: {
    exists(s: LiveTopicSession): Tri;
    paneIdle(s: LiveTopicSession): Promise<Tri>;
    liveToolShell(s: LiveTopicSession): Tri;
    liveHelpers(s: LiveTopicSession): Tri;
    pendingInjection(s: LiveTopicSession): boolean;
    inject(s: LiveTopicSession, text: string): Promise<boolean>;
    /** The reply text of the session's next turn end, or null at the bound. */
    awaitTurnEnd(s: LiveTopicSession, boundMs: number, onTick: () => void): Promise<string | null>;
  };
  transcript: {
    /** The session's transcript text (bounded read), or null. */
    read(s: LiveTopicSession): Promise<string | null>;
    lastEntryId(jsonl: string): string | null;
    openBackgroundTasks(jsonl: string): number;
  };
  nextCheckInAt(topicKey: string): number | null | undefined;
  /** `jsonl`: the transcript as `transcript.read` returned it, or null. */
  estimate(s: LiveTopicSession, jsonl: string | null): BenefitEstimate;
  /** TopicMemory rows of the topic (bounded, oldest first). */
  messages(topicKey: string, limit: number): Array<ContextMessage & IndexMessage>;
  archivedEntryIds(topicKey: string): ReadonlySet<string>;
  /** The live context up to and including `fromEntry` (foldPassages.ts), or null when it cannot be read. */
  livePassages(s: LiveTopicSession, fromEntry: string, scrub: (text: string) => string): Promise<LivePassages | null>;
  artifactSignals(topicKey: string, h: Handoff): { signals: ArtifactSignal[]; mergedNotMentioned: string[] };
  packetInputs(topicKey: string): { store: LayerStore; rows: PacketRowSource; intent: TopicIntentFile | null; anchorText: string; ledgerText: string; ledgerItems: ProbeItems['ledger']; ledgerDecisions: LedgerDecision[] };
  intelligence: IntelligenceProvider | null;
  answerer: AnswererDeps;
  log?: (row: Omit<ShadowFoldRow, 't'>) => void;
  /** A fold that could not be closed or a step that threw: reported, never silent. */
  onDegraded?: (e: { topicKey: string; foldId: string | null; reason: string }) => void;
}

type Row = Omit<ShadowFoldRow, 't'>;

/**
 * The send-back request reaches a live session as a first-party turn, so it holds
 * only fixed text (one sentence per kind of defect the audit named) and the verifier's own codes. Never the audit's free-text questions
 * or a deficiency's detail: both derive from a handoff that can quote tool output.
 */
export function sendBackQuestions(deficiencyCodes: readonly string[], droppedDecisions: number, kinds: readonly AuditKind[] = []): string[] {
  const out = ['Re-check your note against your full context: is everything you called finished really finished, and is everything you still need kept word for word with the right origin?'];
  for (const k of new Set(kinds)) out.push(AUDIT_KIND_QUESTIONS[k]);
  const codes = [...new Set(deficiencyCodes)].filter((c) => /^[a-z0-9-]{1,64}$/.test(c));
  if (codes.length) out.push(`The checker reported: ${codes.join(', ')}.`);
  if (droppedDecisions > 0) out.push(`${droppedDecisions} recorded decision(s) sit in a stretch you called finished but are not quoted or kept.`);
  return out;
}

const independentOf = (qs: readonly ProbeQuestion[]) => qs.filter((q) => q.sample === 'independent').length;
/** How many required items have no question, by kind (counts only: a gap names an entry). */
const missedByKind = (gaps: readonly string[]) => {
  const n = (prefix: string) => gaps.filter((g) => g.startsWith(prefix)).length;
  return { stretches: n('span '), openThreads: n('open-thread '), passages: n('passage ') };
};

export async function runShadowFoldOnStop(d: ShadowRunnerDeps, s: LiveTopicSession): Promise<Row | null> {
  if (!d.enabled() || s.framework !== CLAUDE_CODE_FRAMEWORK || !/^\d{1,15}$/.test(s.topicKey)) return null;
  const started = d.now();
  const durations: Record<string, number> = {};
  const calls: Record<string, number> = { FoldAudit: 0, FoldProbe: 0, answerer: 0, handoffTurns: 0 };
  const base = { at: started, topicKey: s.topicKey, engine: s.framework } as const;
  const write = (row: Row): Row => { (d.log ?? ((r) => appendShadowFold(d.stateDir, r)))(row); return row; };
  const skip = (reason: string, extra: Partial<Row> = {}): Row => write({ ...base, foldId: null, outcome: 'skipped', reason, ...extra });

  // 1. Brakes first: cheapest, and they only ever make asking rarer.
  const brake = brakeOnStop(d.stateDir, s.topicKey, started, { shadow: true });
  if (!brake.ask) return brake.reason === 'not-sampled' ? null : skip(brake.reason);

  // 2. Benefit (§7.2): unknown or below the margin ⇒ no ask.
  const jsonl = await d.transcript.read(s);
  const est = d.estimate(s, jsonl);
  if (est.status !== 'ok') return skip(`estimate-unknown: ${est.reason}`);
  const estimate = { breakEvenTurns: est.breakEvenTurns, expectedRemainingTurns: est.expectedRemainingTurns, cost: est.cost, savingPerTurn: est.savingPerTurn };
  if (!est.worthAsking) return skip(est.belowFloor ? 'below-floor' : 'below-margin', { estimate });

  // 3. Clean stop (§7.3).
  const evidence: CleanStopEvidence = {
    sessionExists: d.session.exists(s),
    paneIdle: await d.session.paneIdle(s),
    liveToolShell: d.session.liveToolShell(s),
    liveHelpers: d.session.liveHelpers(s),
    openBackgroundTasks: jsonl === null ? null : d.transcript.openBackgroundTasks(jsonl),
    waitingUserMessages: d.session.pendingInjection(s) ? 1 : d.inbound.waiting(s.topicKey),
    nextCheckInAt: d.nextCheckInAt(s.topicKey),
    now: started,
    foldDurationMs: RUNNER_DEFAULTS.foldDurationMs,
  };
  const stop = cleanStop(evidence);
  if (!stop.clean) return skip(`not-clean: ${stop.reason}`, { estimate });

  // The day's share is counted from the record, so a server restart does not start it anew.
  const begunToday = readShadowFolds(d.stateDir).filter((r) => r.foldId !== null && started - r.at < 24 * 3_600_000).length;
  if (begunToday >= RUNNER_DEFAULTS.foldsPerDay) return skip('day-cap', { estimate });

  // 4. PREPARE. First, close this machine's own stale record for the topic (a fold whose close
  // was refused earlier and whose lock ceiling has passed), so one stranded record never ends
  // shadow folding on the topic for good. Then the record, then each carrier in order.
  for (const r of d.coordinator.reconcileStale(s.topicKey, RUNNER_DEFAULTS.staleAfterMs)) d.onDegraded?.({ topicKey: s.topicKey, foldId: r.foldId, reason: r.reason ?? 'reconciled-stale' });
  const begun = d.coordinator.begin(s.topicKey, 'prepare');
  if (!begun.ok) return skip(`fold-skipped: ${begun.reason}`, { estimate });
  let rec = begun.record;
  const foldId = rec.foldId;
  let ended: Row | null = null;
  const guard = (what: string, f: () => void) => {
    try { f(); } catch (e) { d.onDegraded?.({ topicKey: s.topicKey, foldId, reason: `release-threw: ${what} ${e instanceof Error ? e.name : 'error'}` }); }
  };
  const end = (outcome: Row['outcome'], reason: string, extra: Partial<Row> = {}): Row => {
    if (ended) return ended; // never twice: a throw after a successful close must not re-run it
    // Release the live session's carriers, each on its own (one failing never skips the rest or
    // the close), then ALWAYS attempt the terminal transition, whose settle releases every
    // registered carrier again.
    // Close the lock window first (while the record is still open): a fold that ends before its
    // toEntry was recorded must not leave an open window that hides later real work from the ticker.
    guard('lock-window', () => {
      if (!d.coordinator.closeLockWindow(s.topicKey, foldId, d.now())) d.onDegraded?.({ topicKey: s.topicKey, foldId, reason: 'lock-window-close-failed' });
    });
    guard('hold', () => d.holds.release(s.topicKey, foldId));
    guard('marker', () => { removeFoldMarkerFor(d.stateDir, s.instarSessionId, foldId); });
    guard('inbound', () => d.inbound.releaseFold(foldId));
    let done: ReturnType<ShadowRunnerDeps['coordinator']['transition']>;
    try { done = d.coordinator.transition(s.topicKey, foldId, { state: rec.state, seq: rec.seq, generation: rec.generation }, 'aborted', { reason }); }
    catch (e) { done = { ok: false, reason: `transition-threw: ${e instanceof Error ? e.name : 'error'}` }; }
    durations.total = d.now() - started;
    if (!done.ok) {
      // The record could not go terminal (ownership moved, the session left, the epoch changed): the
      // live carriers are already released above; the record waits for the owner's sweep (§9.3
      // Fencing). Say so in the row and to the degradation report, never a silent "aborted".
      d.onDegraded?.({ topicKey: s.topicKey, foldId, reason: `terminal-refused: ${done.reason}` });
      ended = { ...base, foldId, outcome: 'aborted', reason: `terminal-refused: ${done.reason}`, estimate, durations, calls, ...extra };
    } else {
      ended = { ...base, foldId, outcome, reason: outcome === 'graded' ? null : reason, estimate, durations, calls, ...extra };
    }
    guard('row', () => { write(ended!); });
    return ended;
  };
  try {
    const expires = started + RUNNER_DEFAULTS.handoffBoundMs * 3;
    if (!d.holds.write(s.topicKey, foldId, expires)) return end('aborted', 'hold-write-failed');
    if (!writeFoldMarker(d.stateDir, { instarSessionId: s.instarSessionId, foldId, topicKey: s.topicKey, expiresAt: expires }, started)) return end('aborted', 'marker-write-failed');
    if (!d.inbound.holdForFold(s.topicKey, foldId)) return end('aborted', 'inbound-hold-failed');
    recordAsk(d.stateDir, s.topicKey, started);

    // 5. The handoff turn (with at most the policy's send-backs).
    const messages = d.messages(s.topicKey, RUNNER_DEFAULTS.messageIndex);
    const archived = d.archivedEntryIds(s.topicKey);
    const t0 = d.now();
    const fromEntry = jsonl ? d.transcript.lastEntryId(jsonl) : null;
    if (fromEntry) d.coordinator.setLockWindow(s.topicKey, foldId, { fromEntry });
    let questions: string[] | undefined;
    let sendBacks = 0;
    let handoff: Handoff | null = null;
    let verification: ReturnType<typeof verifyHandoff> | null = null;
    let demoted: number[] = [];
    const audits: NonNullable<Row['audits']> = [];
    const inputs = d.packetInputs(s.topicKey);
    for (;;) {
      calls.handoffTurns++;
      if (!(await d.session.inject(s, buildHandoffRequest({ foldId, messages, questions })))) return end('aborted', 'inject-failed');
      // Renew while the turn runs, and re-stamp the live session's marker after each renewal (§9.3).
      const reply = await d.session.awaitTurnEnd(s, RUNNER_DEFAULTS.handoffBoundMs, () => {
        if (d.coordinator.renew(s.topicKey, foldId, { generation: rec.generation })) writeFoldMarker(d.stateDir, { instarSessionId: s.instarSessionId, foldId, topicKey: s.topicKey, expiresAt: d.now() + RUNNER_DEFAULTS.handoffBoundMs * 3 }, d.now());
      });
      if (reply === null) { recordBackoff(d.stateDir, s.topicKey, d.now()); return end('declined', 'handoff-timeout'); }
      const parsed = parseHandoff(reply);
      if (!parsed.ok) { recordBackoff(d.stateDir, s.topicKey, d.now()); return end('declined', `handoff-unparseable: ${parsed.reason}`); }
      handoff = parsed.value;
      verification = verifyHandoff(handoff, { messages, archivedEntryIds: archived, backgroundEvidence: evidence.openBackgroundTasks ? 'live' : 'none' });
      const sig = d.artifactSignals(s.topicKey, handoff);
      const check = checkSignals(handoff, sig.signals, sig.mergedNotMentioned);
      calls.FoldAudit++;
      const audit = await auditHandoff({ intelligence: d.intelligence }, { handoff, anchorText: inputs.anchorText, ledgerText: inputs.ledgerText, check });
      if (audit.status === 'no-judge') return end('aborted', audit.reason ? `no-judge: ${audit.reason}` : 'no-judge');
      if (audit.status === 'invalid') return end('aborted', `audit-invalid: ${audit.detail}`);
      audits.push({ verdict: audit.verdict.verdict, kinds: audit.verdict.kinds });
      const dropped = droppedDecisions(handoff, inputs.ledgerDecisions);
      const step = nextAuditStep(sendBacks, audit.verdict, check, { protectedDefect: dropped.keys.length > 0, droppedSpans: dropped.spans });
      if (step.action === 'decline') return end('declined', 'fold-declined: audit', { audits });
      if (step.action === 'accept' && verification.ok) break;
      if (step.action === 'send-back' || (!verification.ok && sendBacks < 1)) { sendBacks++; questions = sendBackQuestions(verification.deficiencies.map((x) => x.code), dropped.keys.length, audit.verdict.kinds); continue; }
      // A still-deficient handoff: demote the contested spans to the verbatim tail (§7.4).
      demoted = step.spans;
      if (!verification.ok) return end('declined', 'fold-declined: audit (handoff still deficient)', { audits });
      break;
    }
    durations.handoff = d.now() - t0;
    const after = await d.transcript.read(s);
    const toEntry = after ? d.transcript.lastEntryId(after) : null;
    if (toEntry) d.coordinator.setLockWindow(s.topicKey, foldId, { toEntry });

    // 6. Release the live session at once, then shadow-probing (§9.3 step 0).
    d.holds.release(s.topicKey, foldId);
    removeFoldMarkerFor(d.stateDir, s.instarSessionId, foldId);
    d.inbound.releaseFold(foldId);
    const moved = d.coordinator.transition(s.topicKey, foldId, { state: rec.state, seq: rec.seq, generation: rec.generation }, 'shadow-probing');
    if (!moved.ok) return end('aborted', `transition-refused: ${moved.reason}`);
    rec = moved.record;

    // 7. Packet → probe → answerer → grades.
    const finished = handoff!.finished.filter((_, i) => !demoted.includes(i));
    const v = verifyHandoff({ ...handoff!, finished }, { messages, archivedEntryIds: archived, backgroundEvidence: 'none' });
    const tail: TailItem[] = [...v.coverage.unclassified, ...v.coverage.tail].sort((a, b) => a - b).map((id) => {
      const m = messages.find((x) => x.messageId === id)!;
      return m.fromUser ? { kind: 'operator', messageId: id } : m.fromOther ? { kind: 'other', messageId: id, text: m.text } : { kind: 'agent', messageId: id, text: m.text };
    });
    const t1 = d.now();
    const packet = buildFoldPacket({ store: inputs.store, rows: inputs.rows, topicKey: s.topicKey, foldId, handoff: v, narrative: { openThreads: handoff!.openThreads, nextStep: handoff!.nextStep, background: handoff!.background, finished }, tail, intent: inputs.intent, now: d.now() });
    const pv = verifyFoldPacket(packet, inputs.rows);
    const packetRow = { bytes: packet.bytes, problems: pv.problems.map((p) => p.problem) };
    const handoffRow = { deficiencies: v.deficiencies.map((x) => x.code), relabels: v.relabels.length, sendBacks, demoted: demoted.length };
    if (!pv.ok) return end('aborted', 'packet-refused', { packet: packetRow, handoff: handoffRow });
    stageFoldPacket(d.stateDir, packet, pv, { lastEntryId: toEntry, now: d.now() });
    durations.packet = d.now() - t1;

    const t2 = d.now();
    // Without a passage of the conversation the quiz could only ask what the packet repeats: that run
    // measures nothing, so it is never graded.
    const live = fromEntry ? await d.livePassages(s, fromEntry, (t) => inputs.store.scrubSummaryText(t)) : null;
    if (!live) return end('aborted', 'transcript-unread', { packet: packetRow, handoff: handoffRow });
    if (live.entries.length === 0) return end('aborted', 'no-passages', { packet: packetRow, handoff: handoffRow });
    const { spans: stretches, rest } = passagesByStretch(live.entries, finished, messages);
    // A stretch with nothing in the live context left it at an earlier compaction: this fold cannot lose it.
    const spans = stretches.filter((x) => x.entries.length > 0);
    const ledgerIds = v.decisions.flatMap((x) => (x.boundMessageId === null ? [] : [x.boundMessageId]));
    const keptOperator = v.items.flatMap((x) => (x.origin === 'user' && x.messageId !== undefined ? [x.messageId] : []));
    const keptTool = v.items.flatMap((x) => (x.origin === 'tool' && x.entryId ? [x.entryId] : []));
    const material = selectProbeMaterial({ foldId, spans, rest, floorMessageIds: [...ledgerIds, ...keptOperator], floorEntryIds: keptTool, packetText: packet.text });
    // Questions made only from what the notes name cannot show what the notes forgot.
    if (material.independent.length === 0) return end('aborted', 'probe-no-independent', { packet: packetRow, handoff: handoffRow });
    const items: ProbeItems = { ledger: inputs.ledgerItems, stillNeeded: v.items.map((x) => x.text), openThreads: handoff!.openThreads, nextStep: handoff!.nextStep, finished: spans.map((x) => ({ index: x.index, outcome: x.outcome })) };
    const passages = { stretches: spans.length, stretchesGone: stretches.length - spans.length, rest: rest.length, leftOut: live.leftOut };
    const gen = await generateProbeQuestions({ intelligence: d.intelligence }, material, items, { foldId });
    calls.FoldProbe += gen.calls;
    if (gen.status === 'too-many-points') return end('aborted', 'too-many-points', { packet: packetRow, handoff: handoffRow });
    if (gen.status === 'no-judge') return end('aborted', gen.reason ? `no-judge: ${gen.reason}` : 'no-judge', { packet: packetRow, handoff: handoffRow });
    if (gen.status === 'error' || gen.status === 'unparseable') return end('aborted', `probe-${gen.status}`, { packet: packetRow, handoff: handoffRow });
    const probeOf = (asked: readonly ProbeQuestion[], gaps: readonly string[]) => {
      const byType: Record<string, number> = {};
      for (const q of asked) byType[q.type] = (byType[q.type] ?? 0) + 1;
      return { questions: asked.length, byType, independent: independentOf(asked), coverage: material.coverage, passages, missed: missedByKind(gaps), dropped: gen.validation.dropped.length };
    };
    // A quiz that could not cover every required item must not count as a graded fold toward the exit.
    if (gen.status === 'floor-unmet') return end('aborted', 'probe-floor-unmet', { packet: packetRow, handoff: handoffRow, probe: probeOf(gen.questions, gen.validation.floorGaps) });

    const refTexts = (q: ProbeQuestion) => q.referenceEntryIds.map((id) => [...material.named.entries, ...material.independent].find((e) => e.entryId === id)?.text ?? '');
    /** The item a question was made from, in its own words (the expected answer is a paraphrase). */
    const itemText = (q: ProbeQuestion): string => {
      const at = Number(q.sourceRef);
      switch (q.source) {
        case 'ledger': return items.ledger.find((l) => l.key === q.sourceRef)?.text ?? '';
        case 'still-needed': return items.stillNeeded[at] ?? '';
        case 'open-thread': return items.openThreads[at] ?? '';
        case 'finished': return items.finished.find((f) => f.index === at)?.outcome ?? '';
        case 'h1-next': return items.nextStep;
        case 'span': return '';
      }
    };
    const protectedSource = (q: ProbeQuestion) => q.source === 'ledger' || (q.source === 'still-needed' && v.items[Number(q.sourceRef)]?.origin === 'user');
    /** What stands in the private evidence file for a question, before anybody answered it. */
    const answerRow = (q: ProbeQuestion): FoldAnswerInput => {
      const item = itemText(q);
      const basis = gradeBasis({ reference: joinReferences(refTexts(q)), item, operatorItem: protectedSource(q) });
      return { at: d.now(), topicKey: s.topicKey, foldId, questionId: q.id, type: q.type, source: q.source, sample: q.sample, basis, question: q.question, item, references: refTexts(q), expected: q.expected, answer: '', lookups: [], modelGrade: 'not-asked', rules: [], grade: 'not-asked', expectedMore: false, reason: 'the original words do not give the expected answer' };
    };
    // The evidence a person needs to check a grade. Without it the run still counts, but the gap is reported.
    const keepAnswers = (kept: FoldAnswerInput[]) => guard('answers', () => { appendFoldAnswers(d.stateDir, kept, (t) => inputs.store.scrubSummaryText(t)); });

    // Before anything is answered: a question its own original words do not settle would be graded by a paraphrase.
    const check = await settleQuestions({ intelligence: d.intelligence }, gen.questions.map((q) => ({ question: q, evidence: questionEvidence({ reference: joinReferences(refTexts(q)), item: itemText(q), operatorItem: protectedSource(q) }) })));
    calls.FoldProbe += check.calls;
    if (check.status === 'no-judge') return end('aborted', check.reason ? `no-judge: ${check.reason}` : 'no-judge', { packet: packetRow, handoff: handoffRow, probe: probeOf(gen.questions, gen.validation.floorGaps) });
    if (check.status !== 'ok') return end('aborted', `probe-${check.status}`, { packet: packetRow, handoff: handoffRow, probe: probeOf(gen.questions, gen.validation.floorGaps) });
    keepAnswers([...check.unsettled, ...check.wordless].map(answerRow));
    const qs = check.settled;
    const probeRow = { ...probeOf(qs, uncoveredItems(qs, material, items)), unsettled: { named: check.unsettled.length - independentOf(check.unsettled), independent: independentOf(check.unsettled) }, wordless: check.wordless.length };
    if (qs.length < MIN_SETTLED_QUESTIONS) return end('aborted', 'probe-too-few-settled', { packet: packetRow, handoff: handoffRow, probe: probeRow });
    if (probeRow.independent === 0) return end('aborted', 'probe-no-independent', { packet: packetRow, handoff: handoffRow, probe: probeRow });

    calls.answerer++;
    const ans = await runShadowAnswerer(d.answerer, { topicKey: s.topicKey, foldId, packetText: packet.text, questions: qs, model: s.model });
    durations.probe = d.now() - t2;
    if (ans.status !== 'answered') return end('aborted', `answerer-${ans.status}`, { packet: packetRow, handoff: handoffRow, probe: probeRow });

    const grades: GradeResult[] = [];
    const questionRows: NonNullable<Row['questions']> = [];
    const answerRows: FoldAnswerInput[] = [];
    const servedBy = new Set<string>();
    const t3 = d.now();
    for (const q of qs) {
      const a = ans.answers.find((x) => x.questionId === q.id) ?? { questionId: q.id, answer: '', lookups: [] };
      calls.FoldProbe++;
      const itemBytes = q.source === 'still-needed' ? v.items[Number(q.sourceRef)]?.text ?? null : null;
      const item = itemText(q);
      const reference = joinReferences(refTexts(q));
      const g = await gradeAnswer({ intelligence: d.intelligence, onServedModel: (m) => servedBy.add(m) }, { question: q, answer: a, reference, item, packetText: packet.text, itemBytes, protectedClass: protectedSource(q) });
      // No login fit to grade: an outage, which says nothing about the answers. The run ends as the question
      // writer's does; the grades it already had stay in the row, so no loss goes with it unseen.
      // A timeout or an unreadable reply never ends here: hard questions could cause those.
      if (g.modelGrade === 'no-judge') return end('aborted', 'no-judge', { packet: packetRow, handoff: handoffRow, probe: probeRow, questions: questionRows });
      grades.push(g);
      const row = answerRow(q);
      questionRows.push({ type: q.type, sample: q.sample, grade: g.final, basis: row.basis, lookup: a.lookups.length > 0 });
      answerRows.push({ ...row, answer: a.answer, lookups: a.lookups, modelGrade: g.modelGrade, rules: g.rules, grade: g.final, expectedMore: g.expectedMore === true, reason: g.reason });
    }
    durations.grade = d.now() - t3;
    keepAnswers(answerRows);
    const verdict = rollUp(grades);
    return end('graded', 'shadow-graded', {
      packet: packetRow, handoff: handoffRow, probe: probeRow, audits, questions: questionRows,
      grader: GRADER_VERSION, gradedBy: servedBy.size === 1 ? [...servedBy][0] : servedBy.size > 1 ? 'more-than-one' : 'unknown',
      grades: { retained: verdict.counts.retained, retrievable: verdict.counts.retrievable, lost: verdict.counts.lost, ungraded: verdict.counts.ungraded, lostRate: verdict.lostRate, wouldBe: verdict.outcome, protectedLost: grades.some((g) => g.final === 'lost' && g.protectedClass) },
    });
  } catch (e) {
    // A step threw (a store read, an inject, a builder): release the live session's carriers and
    // close the record, so the conversation is never left muted in either direction.
    const why = e instanceof Error ? e.name : 'error';
    d.onDegraded?.({ topicKey: s.topicKey, foldId, reason: `step-threw: ${why}` });
    return end('aborted', 'step-threw');
  }
}

/** Unused-type guard for SpanEntry in signatures kept for the wiring slice. */
export type { SpanEntry };
