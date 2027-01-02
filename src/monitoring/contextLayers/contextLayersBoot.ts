/**
 * Production construction of the layer store and transcript archive
 * (context-budget-layered-summaries §9.7), mirrored by the e2e test.
 *
 * Behind `contextBudget.enabled`, resolved through the development-agent gate
 * (omitted ⇒ live on a development agent, dark on the fleet). Off ⇒ nothing is
 * constructed and nothing is created on disk.
 *
 * Replication: every record is offered to the journal-backed emitter as a
 * `context-layer-record` put, which itself stays dark until
 * `multiMachine.stateSync.contextLayers` is on. The local write stands either
 * way; the writer is told what replication did.
 */
import fs from 'node:fs';
import path from 'node:path';
import { resolveDevAgentGate } from '../../core/devAgentGate.js';
import { buildContextLayerPut, CONTEXT_LAYER_STORE_KEY } from '../contextLayerKind.js';
import { LayerStore, contextLayersRoot, type ReplicateLayer, type ReplicationOutcome } from './LayerStore.js';
import { TranscriptArchive, contextArchiveRoot } from './TranscriptArchive.js';
import { cachedLiveSecrets } from './liveSecrets.js';
import { featureEvidence } from '../FeatureEvidenceLog.js';
import { TopicLayerBudget, type LayerBudgetStatus } from './layerCadence.js';
import type { LayerTicker, LayerTickerStatus } from './layerTicker.js';
import { layerFreshness } from './layerProjection.js';
import type { UserCorpus } from './userCorpus.js';
import type { AnchorLedger } from './anchorLedger.js';
import type { BackfillLane } from './backfillLane.js';
import { LayerSpendLog, layerSpendFile } from './layerSpendLog.js';
import { PACKET_INPUT_TYPES, type StandingPacketStager, type StandingPacketStatus } from './standingPacket.js';

/** The feature id the maturation ladder reads (src/data/feature-ladders.json). */
export const CONTEXT_LAYERS_FEATURE_ID = 'contextBudget.layers';

export interface ContextLayers {
  store: LayerStore;
  archive: TranscriptArchive;
  /** The layer brakes (§6.4): per-topic and component daily token ceilings, shared by turns and ticks. */
  budget: TopicLayerBudget;
  /** LayerUpdate attempts, calls and provider-reported tokens per day by trigger (§11). */
  spend: LayerSpendLog;
  /** Attach the transcript-growth ticker once the capture pipeline exists (its status joins ours). */
  attachTicker(t: LayerTicker): void;
  /** The transcript-growth ticker on this machine, or null when capture is not wired here. */
  ticker(): LayerTicker | null;
  /** Attach U once the capture pipeline builds it (the route reads its counters). */
  attachUserCorpus(u: UserCorpus): void;
  /** Bring one topic's owner marks up to date; how many messages are still not read in. 0 before the corpus is attached. */
  refreshUserCorpus(topicId: number): number;
  /** U on this machine, or null when capture is not wired here. */
  userCorpus(): UserCorpus | null;
  /** Attach A and G once the capture pipeline builds them (the route reads their counters). */
  attachAnchorLedger(a: AnchorLedger): void;
  /** A and G on this machine, or null when capture is not wired here. */
  anchorLedger(): AnchorLedger | null;
  /** Attach the backfill lane (S7) once the capture pipeline builds it. */
  attachBackfillLane(l: BackfillLane): void;
  /** The backfill lane on this machine, or null when it is not wired here. */
  backfillLane(): BackfillLane | null;
  /** Attach the standing-packet stager (§9.5): every committed layer write then re-renders its topic's packet. */
  attachStandingPacket(s: StandingPacketStager): void;
  /** The standing-packet stager on this machine, or null when TopicMemory is not available here. */
  standingPacket(): StandingPacketStager | null;
  /** The agent's live secret values (cached), for scrubbing anything bound for an LLM. */
  liveSecrets(): readonly string[];
  /** The current-work layer's freshness against TopicMemory; `unknown` when no H1 record exists yet. */
  h1Freshness(topicId: number, topicMemory: { countMessagesAfter(topicId: number, messageId: number): { total: number; fromUser: number } | null }): { line: string; stale: boolean | 'unknown'; userTurnsBehind?: number | null } | null;
  measureBytes(): Promise<void>;
  startByteMeasurements(): () => void;
  status(): ContextLayersStatus;
}

export interface ContextLayersStatus {
  enabled: true;
  layersRoot: { path: string; mode: string | null };
  archiveRoot: { path: string; mode: string | null };
  topics: number;
  layerBytes: number | null;
  archiveBytes: number | null;
  bytesMeasuredAt: number | null;
  replication: Record<ReplicationOutcome, number>;
  budget: LayerBudgetStatus;
  ticker: LayerTickerStatus | null;
  userCorpus: ReturnType<UserCorpus['status']> | null;
  anchorLedger: ReturnType<AnchorLedger['status']> | null;
  backfillLane: ReturnType<BackfillLane['status']> | null;
  standingPacket: StandingPacketStatus | null;
}

/** The minimal emitter seam (ReplicatedRecordEmitter.emit). */
export interface LayerEmitter {
  emit(store: string, recordKey: string, build: (hlc: never, origin: string, observed?: never) => Record<string, unknown> | null): { outcome: string };
}

export function contextLayersEnabled(config: { developmentAgent?: boolean; contextBudget?: { enabled?: boolean } }, explicit?: boolean): boolean {
  return resolveDevAgentGate(explicit ?? config.contextBudget?.enabled, config);
}

function modeOf(p: string): string | null {
  try { return (fs.statSync(p).mode & 0o777).toString(8).padStart(4, '0'); } catch { return null; }
}

/** Turn the emitter seam into the store's replication seam. */
export function replicateVia(emitter: LayerEmitter | null | undefined): ReplicateLayer | undefined {
  if (!emitter) return undefined;
  return (input) => {
    const b = buildContextLayerPut(input);
    if (!b.ok) return b.reason;
    const r = emitter.emit(CONTEXT_LAYER_STORE_KEY, b.recordKey, (hlc, origin, observed) => b.build(hlc as never, origin, observed as never));
    if (r.outcome === 'emitted') return 'emitted';
    if (r.outcome === 'unconfirmed') return 'unconfirmed';
    if (r.outcome === 'disabled') return 'disabled';
    return 'dropped';
  };
}

// Same depth and regular files as dirBytes. One outstanding operation at a
// time across both roots. Only a missing path counts as an empty subtree.
async function measureDirectory(dir: string, depth = 0): Promise<number> {
  if (depth > 6) return 0;
  let entries: fs.Dirent[];
  try {
    entries = await fs.promises.readdir(dir, { withFileTypes: true });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return 0;
    throw err;
  }
  let bytes = 0;
  for (const entry of entries) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) bytes += await measureDirectory(file, depth + 1);
    else if (entry.isFile()) {
      try {
        bytes += (await fs.promises.stat(file)).size;
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
      }
    }
  }
  return bytes;
}

export function buildContextLayers(deps: {
  stateDir: string;
  authToken?: unknown;
  dashboardPin?: unknown;
  forceFileKey?: boolean;
  emitter?: LayerEmitter | null;
  now?: () => number;
}): ContextLayers {
  const counts: Record<ReplicationOutcome, number> = { emitted: 0, unconfirmed: 0, disabled: 0, oversize: 0, invalid: 0, dropped: 0, 'not-replicated': 0 };
  // Live secrets are read per write (a rotated token is redacted from the next write on).
  const liveSecrets = cachedLiveSecrets(
    { stateDir: deps.stateDir, authToken: deps.authToken, dashboardPin: deps.dashboardPin, forceFileKey: deps.forceFileKey },
    { onStoreError: (e) => featureEvidence.recordAtMostEvery(CONTEXT_LAYERS_FEATURE_ID, 'secret-store-unreadable', 60 * 60_000, { kind: 'error', reason: `secret store unreadable; live-value pass limited to the auth token, PIN and lifeline secret: ${e instanceof Error ? e.message : String(e)}`.slice(0, 300) }) },
  );
  const inner = replicateVia(deps.emitter);
  const replicate: ReplicateLayer | undefined = inner ? (i) => { const o = inner(i); counts[o]++; return o; } : undefined;
  const store = new LayerStore({
    stateDir: deps.stateDir, liveSecrets, replicate,
    onWrite: (topicKey, recordType, r) => {
      if (r.written) {
        // §9.5: "re-rendered and verified on every layer commit" (debounced per topic by the stager).
        if (standingPacket && PACKET_INPUT_TYPES.has(recordType)) standingPacket.request(topicKey);
        featureEvidence.recordAtMostEvery(CONTEXT_LAYERS_FEATURE_ID, `${topicKey}:${recordType}`, 10 * 60_000, { kind: 'fired', reason: `${recordType} layer written`, context: { topicKey, recordType, replication: r.replication } });
      } else if (r.reason === 'write-failed') {
        featureEvidence.record(CONTEXT_LAYERS_FEATURE_ID, { kind: 'error', reason: `${recordType} layer write failed`, context: { topicKey, recordType } });
      }
    },
  });
  const archive = new TranscriptArchive({ stateDir: deps.stateDir, liveSecrets });
  const budget = new TopicLayerBudget({ now: deps.now });
  const spend = new LayerSpendLog({ file: layerSpendFile(deps.stateDir), now: deps.now });
  let ticker: LayerTicker | null = null;
  let userCorpus: UserCorpus | null = null;
  let anchorLedger: AnchorLedger | null = null;
  let backfillLane: BackfillLane | null = null;
  let standingPacket: StandingPacketStager | null = null;
  // Both roots exist, permissioned, from boot: the e2e "alive" check and the
  // never-served / never-backed-up rules have something real to act on.
  for (const root of [contextLayersRoot(deps.stateDir), contextArchiveRoot(deps.stateDir)]) {
    fs.mkdirSync(root, { recursive: true, mode: 0o700 });
    fs.chmodSync(root, 0o700);
  }
  let sizes: Pick<ContextLayersStatus, 'layerBytes' | 'archiveBytes' | 'bytesMeasuredAt'> = {
    layerBytes: null, archiveBytes: null, bytesMeasuredAt: null,
  };
  let measuring: Promise<void> | undefined;
  async function refreshBytes(): Promise<void> {
    try {
      const layerBytes = await measureDirectory(contextLayersRoot(deps.stateDir));
      const archiveBytes = await measureDirectory(contextArchiveRoot(deps.stateDir));
      sizes = { layerBytes, archiveBytes, bytesMeasuredAt: Date.now() };
    } catch {
      // @silent-fallback-ok — retain the last complete pair and its original time until the next pass.
    }
  }
  function measureBytes(): Promise<void> {
    measuring ??= refreshBytes().finally(() => { measuring = undefined; });
    return measuring;
  }
  return {
    store,
    archive,
    budget,
    spend,
    measureBytes,
    startByteMeasurements() {
      let timer: NodeJS.Timeout;
      const run = () => {
        void measureBytes();
        timer = setTimeout(run, 60 * 60_000);
        timer.unref();
      };
      timer = setTimeout(run, 3 * 60_000);
      timer.unref();
      return () => clearTimeout(timer);
    },
    attachTicker(t) { ticker = t; },
    ticker: () => ticker,
    attachUserCorpus(u) { userCorpus = u; },
    refreshUserCorpus(topicId) { return userCorpus?.readIn(topicId) ?? 0; },
    userCorpus: () => userCorpus,
    attachAnchorLedger(a) { anchorLedger = a; },
    anchorLedger: () => anchorLedger,
    attachBackfillLane(l) { backfillLane = l; },
    backfillLane: () => backfillLane,
    attachStandingPacket(s) { standingPacket = s; },
    standingPacket: () => standingPacket,
    liveSecrets,
    h1Freshness(topicId, topicMemory) {
      const rec = store.read(String(topicId), 'h1', 'current');
      // No layer record yet (an existing topic at rollout, or a machine where
      // capture cannot run): the stamp says unknown, never nothing.
      if (!rec) return { line: 'no layer record yet', stale: 'unknown' };
      const f = layerFreshness(rec, (id) => topicMemory.countMessagesAfter(topicId, id));
      return { line: f.line, stale: f.stale, userTurnsBehind: f.userTurnsBehind };
    },
    status(): ContextLayersStatus {
      const lr = contextLayersRoot(deps.stateDir);
      const ar = contextArchiveRoot(deps.stateDir);
      let topics = 0;
      try { topics = fs.readdirSync(lr, { withFileTypes: true }).filter((e) => e.isDirectory() && /^[A-Za-z0-9_-]{1,128}$/.test(e.name) && !e.name.startsWith('_')).length; } catch { /* @silent-fallback-ok — no root yet reads as zero topics */ }
      return {
        enabled: true,
        layersRoot: { path: lr, mode: modeOf(lr) },
        archiveRoot: { path: ar, mode: modeOf(ar) },
        topics,
        ...sizes,
        replication: { ...counts },
        budget: budget.status(),
        ticker: ticker ? ticker.status() : null,
        userCorpus: userCorpus ? userCorpus.status() : null,
        anchorLedger: anchorLedger ? anchorLedger.status() : null,
        backfillLane: backfillLane ? backfillLane.status() : null,
        standingPacket: standingPacket ? standingPacket.status() : null,
      };
    },
  };
}
