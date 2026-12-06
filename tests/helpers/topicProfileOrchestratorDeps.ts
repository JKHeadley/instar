/**
 * Minimal real-orchestrator deps for route/E2E tests of the topic-profile
 * spawn path: the orchestrator is REAL; only the tmux/session surface is a
 * recording fake.
 */
import type {
  OrchestratorConfig,
  TopicProfileOrchestratorDeps,
} from '../../src/core/TopicProfileOrchestrator.js';
import type { TopicProfileStore } from '../../src/core/TopicProfileStore.js';
import type { ResolvedTopicProfile } from '../../src/core/TopicProfileResolver.js';

export interface OrchestratorRecorder {
  sessions: Map<string, string>;
  kills: string[];
  spawns: Array<{ topicKey: string; method: string; replacedSessionName?: string }>;
  disclosures: string[];
  audits: Array<Record<string, unknown>>;
}

export function makeOrchestratorDeps(opts: {
  store: TopicProfileStore;
  resolveProfile: (topicKey: string) => ResolvedTopicProfile;
  stateFilePath: string;
  rec: OrchestratorRecorder;
  cfg?: Partial<OrchestratorConfig>;
}): TopicProfileOrchestratorDeps {
  const { rec } = opts;
  return {
    store: opts.store,
    resolveProfile: opts.resolveProfile,
    sessions: {
      getSessionForTopic: (k) => (rec.sessions.has(k) ? { sessionName: rec.sessions.get(k)!, cwd: '/tmp' } : null),
      listTopicSessions: () => [...rec.sessions].map(([topicKey, sessionName]) => ({ topicKey, sessionName })),
      readIdle: () => 'confirmed-idle',
      killForResume: async (n) => { rec.kills.push(n); return true; },
      killFresh: async (n) => { rec.kills.push(n); return true; },
      spawn: async (topicKey, _resolved, directive) => {
        rec.spawns.push({ topicKey, method: directive.method, replacedSessionName: directive.replacedSessionName });
        return { ok: true };
      },
    },
    claudeResume: { ready: () => false, resumeId: () => null, park: () => {}, unpark: () => true },
    codexResume: { get: () => null, captureAtKill: async () => ({ outcome: 'none', candidateCount: 0 }), park: () => {}, unpark: () => true },
    escalation: { activeMarker: () => null, listMarkerTopics: () => [], clearMarkerAndReleaseLease: () => {} },
    inFlightSwap: { swap: async () => ({ status: 'noop' as const }) },
    autonomousActive: () => false,
    isProtectedSession: () => false,
    codexFence: () => null,
    verification: () => ({
      inFlightSwapConfirmedRecently: false,
      thinkingOffOnResumeVerified: false,
      thinkingLevelResumeVerified: false,
      crossModelResumeVerified: false,
      claudeThinkingControlAvailable: false,
    }),
    getConfig: () => ({
      enabled: true,
      dryRun: false,
      respawnDebounceMs: 20,
      frameworkSwitchDebounceMs: 40,
      maxConcurrentProfileRespawns: 2,
      spawnFailureBreakerThreshold: 3,
      switchNowConfirmTtlMs: 300_000,
      ...opts.cfg,
    }),
    disclose: (_t, text) => rec.disclosures.push(text),
    audit: (e) => rec.audits.push(e),
    stateFilePath: opts.stateFilePath,
  } as TopicProfileOrchestratorDeps;
}

export function newRecorder(): OrchestratorRecorder {
  return { sessions: new Map(), kills: [], spawns: [], disclosures: [], audits: [] };
}

const trackedStores = new WeakMap<TopicProfileStore, Set<Promise<unknown>>>();

/**
 * Record every operation the store runs under its per-topic lock, so a test
 * can wait for them before deleting its temp folder.
 *
 * The orchestrator starts some durable writes without awaiting them (a failed
 * kill or spawn bumps the breaker count in the background). Each such write
 * drops a temp file into the store's folder. Deleting the folder while one
 * lands fails with ENOTEMPTY. Store methods reach the lock through
 * `this.withTopicLock`, so wrapping it on the instance sees every write.
 * Calling this twice on one store returns the same set.
 */
export function trackStoreOperations(store: TopicProfileStore): Set<Promise<unknown>> {
  const existing = trackedStores.get(store);
  if (existing) return existing;
  const pending = new Set<Promise<unknown>>();
  const withTopicLock = store.withTopicLock.bind(store);
  store.withTopicLock = function <T>(
    topicKey: number | string,
    fn: () => Promise<T> | T,
    timeoutMs?: number,
  ): Promise<T> {
    const operation = withTopicLock(topicKey, fn, timeoutMs);
    pending.add(operation);
    const settled = () => pending.delete(operation);
    void operation.then(settled, settled);
    return operation;
  };
  trackedStores.set(store, pending);
  return pending;
}

/**
 * Teardown for a test that built an orchestrator over a temp folder: dispose
 * the orchestrators, then wait until the store has no write in flight. A
 * settled write can start a follow-up (a breaker trip), so loop, and dispose
 * again after each round. Call this BEFORE deleting the folder.
 */
export async function drainAndDispose(
  orchestrators: ReadonlyArray<{ dispose(): void } | null | undefined> | { dispose(): void } | null | undefined,
  pending: Set<Promise<unknown>>,
): Promise<void> {
  const list = Array.isArray(orchestrators) ? orchestrators : [orchestrators];
  const disposeAll = () => {
    for (const o of list) o?.dispose();
  };
  disposeAll();
  while (pending.size > 0) {
    await Promise.allSettled([...pending]);
    await new Promise<void>((resolve) => setImmediate(resolve));
    disposeAll();
  }
}
