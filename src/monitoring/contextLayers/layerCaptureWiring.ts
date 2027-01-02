/**
 * Production wiring of the topic-intent layer into the context layer store
 * (context-budget-layered-summaries Phase 1, §6 H1/H2, §6.4), mirrored by the
 * e2e test. Given the capture pipeline's parts, it returns:
 *  - `captureDeps`: the brakes (`layerBudget`) and the projection hook
 *    (`onCaptured`, called ONLY when the awareness moved) to spread into
 *    `createCaptureLoop`;
 *  - `startTicker()`: the transcript-growth ticker over this machine's live
 *    topic sessions, attached to the layers' status.
 *
 * Origin is read off the awareness itself: a current-work level whose source
 * message is a tick (`tick-…`) is `origin: tool`, whoever ran last, so a turn
 * and a tick completing concurrently can never mislabel each other's content.
 */
import fs from 'node:fs';
import { validateCodexRolloutPath } from './codexSeed.js';
import { CODEX_CLI_FRAMEWORK } from '../../core/frameworkFacts.js';
import { resolveFrameworkTranscriptPath } from '../../core/FrameworkSessionStore.js';
import { captureTick, TICK_MESSAGE_PREFIX, type CaptureLoopDeps, type CaptureTurnEntry, type CaptureOutcome } from '../../core/TopicIntentCapture.js';
import { getFeatureMetricsRecorder } from '../../core/CircuitBreakingIntelligenceProvider.js';
import { LAYER_UPDATE_COMPONENT, TopicLayerBudget } from './layerCadence.js';
import { topicMessagePrecedes } from '../../core/topicMessageOrder.js';
import { workNoteIsLater } from '../../core/TopicAwareness.js';
import type { TopicIntentStore } from '../../core/TopicIntent.js';
import { CONTEXT_LAYERS_FEATURE_ID, type ContextLayers } from './contextLayersBoot.js';
import { projectAwareness, projectWorkNote } from './layerProjection.js';
import { LayerTicker, type TickSession } from './layerTicker.js';
import { UserCorpus, type OperatorResolver, type UserCorpusRowSource } from './userCorpus.js';
import { AnchorLedger } from './anchorLedger.js';
import { PendingConfirmationManager } from '../../core/TopicIntentPendingConfirm.js';
import { BackfillLane, BACKFILL_FEATURE_ID, backfillStateFile, type BackfillLaneDeps } from './backfillLane.js';
import { featureEvidence } from '../FeatureEvidenceLog.js';

export interface LayerSessionSource {
  /** SessionManager resolves CODEX_HOME on this pane, never via the Claude config lookup. */
  getCodexMoveRollout?(session: ReturnType<LayerSessionSource['listRunningSessions']>[number]): string | null;
  listRunningSessions(): Array<{ id?: string; subscriptionAccountId?: string; tmuxSession: string; telegramTopicId?: number | null; claudeSessionId?: string | null; framework?: string; cwd?: string }>;
  /** Event-loop-safe tri-state probe (SessionManager.checkSessionWorkState). */
  checkSessionWorkState(tmuxSession: string, opts?: { residentHelpersIdle?: boolean }): Promise<'working' | 'idle' | 'indeterminate'>;
  configHomeForSession?(tmuxSession: string, opts?: { defaultWhenUnset?: boolean; defaultWhenAbsent?: boolean }): string | undefined;
}

export interface LayerCaptureWiring {
  captureDeps: Pick<CaptureLoopDeps, 'layerBudget' | 'onCaptured' | 'userCorpus' | 'onLayerOutcome' | 'anchorLedger'>;
  /** U, the protected user corpus with its referent stubs (§6 row U, §8); null without TopicMemory. */
  userCorpus: UserCorpus | null;
  /** A and G, the Anchor and the decisions/evolutions ledger (§6.1, §6.2); built on U, so null without TopicMemory. */
  anchorLedger: AnchorLedger | null;
  /** Pass to `createLlmExtractFn` as its usage observer: provider-reported tokens per trigger (§11). */
  onExtractUsage(input: { message: { id: string } }, usage: { inputTokens: number; outputTokens: number; cachedTokens?: number }): void;
  startTicker(base: Omit<CaptureLoopDeps, 'layerBudget' | 'onCaptured' | 'userCorpus' | 'onLayerOutcome' | 'anchorLedger'>, opts?: { intervalMs?: number; baseMs?: number; liveSecrets?: () => readonly string[]; lockWindows?: (topicId: number) => ReadonlyArray<{ fromEntry?: string; toEntry?: string; closedAt?: number }> }): { ticker: LayerTicker; stop(): void };
  /**
   * S7: build (and by default start) the backfill lane over U and the ledger;
   * null without them. The lane checks its switch on every tick.
   */
  startBackfillLane(o: {
    stateDir: string;
    topics: BackfillLaneDeps['topics'];
    isOwner: BackfillLaneDeps['isOwner'];
    latestMessageId: BackfillLaneDeps['latestMessageId'];
    shouldShed?: BackfillLaneDeps['shouldShed'];
    onDegraded?: BackfillLaneDeps['onDegraded'];
    start?: boolean;
    firstMs?: number;
    everyMs?: number;
  }): BackfillLane | null;
  /** Projection outcomes, for the status and tests. */
  counts: { projected: number; failed: number; codexSkipped: number };
  /** The session → transcript resolver the ticker uses (exposed for the wiring test). */
  tickSessions(): TickSession[];
  /**
   * The ContextBudgetSentinel's layer-rebuild seam (§7.8, §17 stale layers):
   * re-run the H1/H2 projection from the topic's stored awareness, ONLY when
   * that awareness covers a newer message than the H1 record (a projection
   * that failed or never ran). Deterministic, no model call, the layer's own
   * writer. When the awareness itself is behind, nothing is written and the
   * outcome says so (re-capturing the awareness is a later slice's seam).
   */
  reproject(topicId: number): 'reprojected' | 'awareness-behind' | 'no-awareness' | 'failed';
}

export function wireLayerCapture(o: {
  layers: ContextLayers;
  store: TopicIntentStore;
  sessions: LayerSessionSource;
  machine: string;
  projectDir: string;
  model?: string | null;
  /** The sender-row source U is built from (TopicMemory). */
  topicMemory?: UserCorpusRowSource | null;
  /** The operator binding (MemoryPrivacy); absent ⇒ every row is labelled and none is protected. */
  isOperator?: OperatorResolver;
  /** Who counts as the operator, fingerprinted; a change re-lists U so labels follow it. */
  bindingFingerprint?: () => string;
  /** `contextBudget.backfill.enabled` (S7), read live; absent ⇒ off. */
  backfillEnabled?: () => boolean;
}): LayerCaptureWiring {
  const counts = { projected: 0, failed: 0, codexSkipped: 0 };
  const userCorpus = o.topicMemory
    ? new UserCorpus({ store: o.layers.store, rows: o.topicMemory, isOperator: o.isOperator, bindingFingerprint: o.bindingFingerprint, machine: o.machine, model: o.model ?? null })
    : null;
  if (userCorpus) o.layers.attachUserCorpus(userCorpus);
  // A and G read U's labels and stubs and the topic-intent refs; surfacing uses the extended pending-confirmation primitive.
  const anchorLedger = userCorpus && o.topicMemory
    ? new AnchorLedger({ store: o.layers.store, intent: o.store, pending: new PendingConfirmationManager(o.store), rows: o.topicMemory, machine: o.machine, backfilling: (t) => userCorpus.backfilling(t), backfill: () => o.backfillEnabled?.() === true })
    : null;
  if (anchorLedger) o.layers.attachAnchorLedger(anchorLedger);
  let ticker: LayerTicker | null = null;

  const project = (topicId: number, sessionId: string | null, sampled?: number) => {
    const { awareness, workNote } = o.store.read(topicId);
    const work = awareness?.currentWork ?? workNote;
    if (!work) return;
    const src = work.sourceMessageId;
    const fromTick = typeof src === 'string' && src.startsWith(TICK_MESSAGE_PREFIX);
    // A tick covers no new message: carry the last message the layer covered forward.
    const prev = o.layers.store.read(String(topicId), 'h1', 'current');
    const srcId = Number(src);
    const lastMessageId = fromTick ? (prev?.asOf.lastMessageId ?? null) : (Number.isSafeInteger(srcId) ? srcId : (prev?.asOf.lastMessageId ?? null));
    const ctx = { machine: o.machine, model: o.model ?? null, sessionId, lastMessageId, origin: fromTick ? 'tool' as const : 'message' as const };
    if (!awareness) {
      if (projectWorkNote(o.layers.store, String(topicId), work, { ...ctx, sampled }) === 'written') counts.projected++;
      else counts.failed++;
      return;
    }
    const r = projectAwareness(o.layers.store, String(topicId), awareness, {
      ...ctx,
      // A turn-triggered projection of tick-sourced awareness keeps the tick's own disclosure.
      ...(fromTick ? { sampled: sampled ?? (Number(/^\d+/.exec(String(prev?.data.disclosure ?? ''))?.[0] ?? NaN) || undefined) } : {}),
    });
    if (r.h1 === 'written') counts.projected++;
    else counts.failed++;
  };
  const onCaptured = (topicId: number, _entry: CaptureTurnEntry) => {
    project(topicId, null);
    ticker?.noteTopicUpdate(topicId);
  };

  // Transcript paths are resolved once per engine session (the config-home
  // lookup forks tmux), never on every pass.
  const pathCache = new Map<string, string>();
  const tickSessions = (): TickSession[] => {
    const out: TickSession[] = [];
    const live = new Set<string>();
    for (const s of o.sessions.listRunningSessions()) {
      if (typeof s.telegramTopicId !== 'number') continue;
      if (s.framework === CODEX_CLI_FRAMEWORK) {
        const id = s.claudeSessionId;
        if (!id) { counts.codexSkipped++; continue; }
        // An account switch can move a resumed thread to another home without changing its id.
        const key = JSON.stringify([CODEX_CLI_FRAMEWORK, s.id, s.tmuxSession, s.subscriptionAccountId, id]);
        live.add(key);
        const candidate = pathCache.get(key) ?? o.sessions.getCodexMoveRollout?.(s);
        const transcriptPath = validateCodexRolloutPath(candidate, id);
        if (!transcriptPath) { pathCache.delete(key); counts.codexSkipped++; continue; }
        pathCache.set(key, transcriptPath);
        out.push({ topicId: s.telegramTopicId, sessionKey: id, transcriptPath, tmuxSession: s.tmuxSession });
        continue;
      }
      if (!s.claudeSessionId || (s.framework ?? 'claude-code') !== 'claude-code') continue;
      live.add(s.claudeSessionId);
      let transcriptPath = pathCache.get(s.claudeSessionId);
      if (transcriptPath === undefined) {
        const configHome = o.sessions.configHomeForSession?.(s.tmuxSession, { defaultWhenUnset: true });
        transcriptPath = resolveFrameworkTranscriptPath({ framework: 'claude-code', sessionId: s.claudeSessionId, projectDir: s.cwd ?? o.projectDir, ...(configHome ? { configHome } : {}) });
        // Cache only a path that exists: a lookup that fell back to a default is retried next pass.
        if (transcriptPath && fs.existsSync(transcriptPath)) pathCache.set(s.claudeSessionId, transcriptPath);
      }
      if (transcriptPath) out.push({ topicId: s.telegramTopicId, sessionKey: s.claudeSessionId, transcriptPath, tmuxSession: s.tmuxSession });
    }
    for (const k of [...pathCache.keys()]) if (!live.has(k)) pathCache.delete(k);
    return out;
  };

  const reproject = (topicId: number): 'reprojected' | 'awareness-behind' | 'no-awareness' | 'failed' => {
    const { awareness, workNote } = o.store.read(topicId);
    const prev = o.layers.store.read(String(topicId), 'h1', 'current');
    const again = () => {
      const before = counts.projected;
      project(topicId, null);
      return counts.projected > before ? 'reprojected' : 'failed';
    };
    if (!awareness) {
      if (!workNote) return 'no-awareness';
      // The same order in which notes replace each other.
      const at = Date.parse(workNote.updatedAt);
      const shown = prev && { turn: typeof prev.data.sourceTurn === 'number' ? prev.data.sourceTurn : workNote.sourceTurn, at: prev.asOf.at };
      return shown && !workNoteIsLater({ turn: workNote.sourceTurn, at }, shown) ? 'awareness-behind' : again();
    }
    // The owner's message took over but its write failed: the work-only text must not stay.
    if (prev?.data.basis === 'work-only') return again();
    const src = awareness.currentWork.sourceMessageId;
    const srcId = Number(src);
    // A tick-sourced level is projected by the tick itself; a non-numeric source cannot be compared.
    if ((typeof src === 'string' && src.startsWith(TICK_MESSAGE_PREFIX)) || !Number.isSafeInteger(srcId)) return 'awareness-behind';
    const last = prev?.asOf.lastMessageId;
    if (prev && last != null && !topicMessagePrecedes(last, srcId, prev.asOf.at, Date.parse(awareness.currentWork.updatedAt),
      () => o.topicMemory?.messagePrecedes(topicId, last, srcId) ?? null)) return 'awareness-behind';
    return again();
  };

  // Measurement (§11): every attempt that reached the layer path is one
  // LayerUpdate row on /metrics/features (kind event — the tokens stay on the
  // extractor's own rows) and one count in the per-day, per-trigger rollup.
  const onLayerOutcome = (_topicId: number, trigger: 'turn' | 'tick', outcome: CaptureOutcome) => {
    const updated = outcome.status === 'captured' && outcome.awarenessUpdated === true;
    const note = outcome.status === 'captured' && outcome.workNoteUpdated === true;
    const deferred = outcome.status === 'deferred-budget' || outcome.status === 'skipped-shed';
    const error = outcome.status === 'degraded';
    const refusedKind = outcome.status === 'captured' ? outcome.refusedKind : undefined;
    // A refused attempt never counts as an ordinary call.
    o.layers.spend.recordAttempt(trigger, { called: outcome.status === 'captured' && !refusedKind, updated, note, deferred, error, ...(refusedKind ? { refused: true, refusalKind: refusedKind } : {}) });
    if (updated || note) ticker?.recordNoteWritten();
    else if (trigger === 'turn') ticker?.recordAttempt(outcome.status === 'captured' && !refusedKind);
    try {
      getFeatureMetricsRecorder()?.record({ feature: LAYER_UPDATE_COMPONENT, kind: 'event', outcome: error ? 'error' : (deferred || refusedKind) ? 'shed' : (updated || note) ? 'fired' : 'noop' });
    } catch { /* @silent-fallback-ok — the feature row is a side channel; the rollup above already counted the attempt */ }
  };
  const onExtractUsage: LayerCaptureWiring['onExtractUsage'] = (input, usage) => {
    o.layers.spend.recordUsage(String(input.message.id).startsWith(TICK_MESSAGE_PREFIX) ? 'tick' : 'turn', usage);
  };

  return {
    counts,
    tickSessions,
    userCorpus,
    reproject,
    anchorLedger,
    onExtractUsage,
    startBackfillLane(b) {
      if (!userCorpus || !anchorLedger) return null;
      const lane = new BackfillLane({
        enabled: () => o.backfillEnabled?.() === true,
        topics: b.topics,
        isOwner: b.isOwner,
        latestMessageId: b.latestMessageId,
        userCorpus: { refresh: (t) => userCorpus.refresh(t), backfilling: (t) => userCorpus.backfilling(t) },
        ledger: { backfillTopic: (t, x) => anchorLedger.backfillTopic(t, x) },
        alreadyBackfilled: (t) => typeof o.layers.store.read(String(t), 'anchor', 'current')?.data.backfilledAt === 'number',
        shouldShed: b.shouldShed,
        onDegraded: b.onDegraded,
        onEvidence: (kind, reason, context) => {
          try { featureEvidence.record(BACKFILL_FEATURE_ID, { kind, reason, context }); } catch { /* @silent-fallback-ok — evidence is a side channel; the lane's counters hold the same facts */ }
        },
        file: backfillStateFile(b.stateDir),
      });
      o.layers.attachBackfillLane(lane);
      if (b.start !== false) lane.start({ firstMs: b.firstMs, everyMs: b.everyMs });
      return lane;
    },
    captureDeps: { layerBudget: o.layers.budget, onCaptured, ...(userCorpus ? { userCorpus } : {}), onLayerOutcome, ...(anchorLedger ? { anchorLedger } : {}) },
    startTicker(base, opts = {}) {
      const deps: CaptureLoopDeps = { ...base, layerBudget: o.layers.budget, onCaptured, onLayerOutcome };
      class CaptureTicker extends LayerTicker {
        override status() { return { ...super.status(), codexSkipped: counts.codexSkipped }; }
      }
      ticker = new CaptureTicker({
        sessions: tickSessions,
        midTurn: async (t) => (await o.sessions.checkSessionWorkState(t, { residentHelpersIdle: true })) !== 'idle',
        // Its own allowance: chunk and long-view builds can use up the shared one within an hour.
        budget: new TopicLayerBudget(),
        baseMs: opts.baseMs,
        liveSecrets: opts.liveSecrets,
        initialLastNoteAt: o.layers.spend?.lastNoteAt?.() ?? null,
        onSilence: (e) => {
          try { featureEvidence.record(CONTEXT_LAYERS_FEATURE_ID, { kind: e.evidenceKind, reason: e.line, context: { silence: e.kind, since: e.since, lastNoteAt: e.lastNoteAt, growingSessions: e.growingSessions } }); } catch { /* @silent-fallback-ok — silence evidence is a side channel; ticker status holds the same facts */ }
        },
        ...(opts.lockWindows ? { lockWindows: opts.lockWindows } : {}),
        ingest: async (s, digest) => {
          const r = await captureTick(deps, s.topicId, digest.text);
          if (r.status === 'skipped-shed') return 'shed';
          if (r.status !== 'captured') return 'failed';
          if (r.refusedKind) return 'failed';
          if (!r.awarenessUpdated && !r.workNoteUpdated) return 'no-update';
          project(s.topicId, s.sessionKey, digest.sampled);
          return 'updated';
        },
      });
      o.layers.attachTicker(ticker);
      const t = ticker;
      const timer = setInterval(() => { void t.pass(); }, opts.intervalMs ?? 60_000);
      timer.unref?.();
      return { ticker: t, stop: () => clearInterval(timer) };
    },
  };
}
