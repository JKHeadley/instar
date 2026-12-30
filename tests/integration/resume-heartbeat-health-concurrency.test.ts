// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * Integration — the resume heartbeat must not block a concurrent /health.
 *
 * The 2026-10-13 freeze: the heartbeat sent a stale Claude id into a
 * synchronous stat-every-file walk of a 286,984-file Codex archive, the event
 * loop stalled ~25 s a minute, /health timed out, and the supervisor restarted
 * a healthy server three times. This drives the PRODUCTION tick
 * (`runResumeHeartbeatTick`) against a real `AgentServer` over HTTP with a
 * large synthetic archive and proves, from the lookup's own counters and the
 * measured /health latency, that:
 *   - a claude-code session never reads the Codex archive at all;
 *   - a session with no framework tag costs bounded work, never a per-file
 *     stat, and the async remainder leaves the event loop responsive;
 *   - /health answers quickly throughout.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import type { InstarConfig } from '../../src/core/types.js';
import { TopicResumeMap } from '../../src/core/TopicResumeMap.js';
import { runResumeHeartbeatTick } from '../../src/core/ResumeHeartbeat.js';
import { waitDeadlineMs } from '../helpers/loadScale.js';
import { withinLimit } from '../helpers/elapsedBound.js';
import {
  resetRolloutLookupState,
  rolloutLookupStats,
  SYNC_SCAN_NAME_BUDGET,
} from '../../src/providers/adapters/openai-codex/observability/sessionPaths.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { createMockSessionManager, createTempProject, type TempProject } from '../helpers/setup.js';
import { buildLargeArchive, makeFakeHome, startEventLoopLagProbe, uuidV4Like, writeTmuxStub } from '../helpers/codexArchiveFixture.js';

const STALE_CLAUDE_ID = 'ba7cbe23-6ce3-4eb1-a924-c6b2271bd0d4';
const STALE_UNTAGGED_ID = uuidV4Like(8080);
const PER_PARTITION = 1000;
const PARTITIONS = Math.ceil(SYNC_SCAN_NAME_BUDGET / PER_PARTITION) + 5;

/**
 * The usual answer. A computer that stands still for a moment delays one of them; a server blocked in every
 * round delays them all. One single block of up to 4.5 s is not seen by these times; the counters of file reads see it.
 */
const median = (values: number[]): number => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

function archiveReads(): number {
  const s = rolloutLookupStats();
  return s.hintedPartitionReads + s.syncDirectoryReads + s.asyncEnumerations + s.asyncDirectoryReads;
}

describe('resume heartbeat vs /health (integration)', () => {
  const token = 'resume-heartbeat-health-token';
  let home: string;
  let priorHome: string | undefined;
  let project: TempProject;
  let server: AgentServer;
  let resumeMap: TopicResumeMap;
  const sessions = createMockSessionManager();

  beforeAll(async () => {
    home = makeFakeHome('resume-hb-int-');
    priorHome = process.env.HOME;
    process.env.HOME = home;
    buildLargeArchive(home, { partitions: PARTITIONS, perPartition: PER_PARTITION });
    resetRolloutLookupState();

    project = createTempProject();
    const config: InstarConfig = {
      projectName: 'resume-hb', projectDir: project.dir, stateDir: project.stateDir, port: 0, authToken: token,
      requestTimeoutMs: 5000, version: '1.3.1349',
      sessions: { projectName: 'resume-hb', completionPatterns: [], claudePath: '/usr/bin/echo', maxSessions: 4, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000, projectDir: project.dir, tmuxPath: writeTmuxStub(home, ['echo-instar-agent-management', 'echo-legacy']) },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1, quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 } },
      users: [], messaging: [], monitoring: { quotaTracking: false, memoryMonitoring: false, healthCheckIntervalMs: 30000 }, updates: { autoApply: false },
    } as InstarConfig;
    resumeMap = new TopicResumeMap(config.stateDir, config.sessions.projectDir, config.sessions.tmuxPath);
    server = new AgentServer({ config, sessionManager: sessions as never, state: project.state, topicResumeMap: resumeMap });
    await server.start();
  });

  afterAll(async () => {
    await server.stop();
    project.cleanup();
    if (priorHome === undefined) delete process.env.HOME;
    else process.env.HOME = priorHome;
    resetRolloutLookupState();
    SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'tests/integration/resume-heartbeat-health-concurrency.test.ts:cleanup' });
  });

  async function healthLatencyMs(): Promise<number> {
    const t0 = performance.now();
    const res = await request(server.getApp()).get('/health');
    expect(res.status).toBe(200);
    return performance.now() - t0;
  }

  // The full-scan assertions need each lookup to finish; on a loaded machine
  // the 400 ms production probe deadline cut the scan at 20 of 25, and a computer
  // that stood still used up the 2 s of a whole pass before its lookup began.
  // Lengthen both; a pass sets its own limit in its first, synchronous part.
  function tick(topicSessions: Array<[number, string]>): Promise<void> {
    const limit = AbortSignal.timeout.bind(AbortSignal);
    const spy = vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => limit(waitDeadlineMs(ms)));
    try {
      return runResumeHeartbeatTick({
        topicResumeMap: resumeMap,
        listRunningSessions: () => sessions.listRunningSessions(),
        telegramTopicSessions: () => topicSessions,
        probeDeadlineMs: waitDeadlineMs(400),
      });
    } finally { spy.mockRestore(); }
  }

  it('a claude-code session with a stale id: three ticks, zero Codex archive reads, /health stays fast, the mapping is kept', async () => {
    sessions._sessions.length = 0;
    sessions._sessions.push({ id: 's1', name: 'echo-instar-agent-management', status: 'running', tmuxSession: 'echo-instar-agent-management', startedAt: new Date().toISOString(), claudeSessionId: STALE_CLAUDE_ID, framework: 'claude-code' } as never);
    resumeMap.save(61449, STALE_CLAUDE_ID, 'echo-instar-agent-management');
    const before = resumeMap.getEntryRaw(61449);

    const latencies: number[] = [];
    for (let i = 0; i < 3; i++) {
      const pass = tick([[61449, 'echo-instar-agent-management']]);
      latencies.push(await healthLatencyMs());
      await pass;
    }
    expect(archiveReads()).toBe(0);
    expect(rolloutLookupStats().statCalls).toBe(0);
    expect(median(latencies)).toBeLessThan(500);
    expect(Math.max(...latencies)).toBeLessThan(withinLimit(500));
    expect(resumeMap.getEntryRaw(61449)).toEqual(before);
    expect(fs.existsSync(path.join(project.stateDir, 'topic-resume-map.json'))).toBe(true);
  });

  it('a session with NO framework tag and a stale id: async archive lookup keeps /health responsive', async () => {
    resetRolloutLookupState();
    sessions._sessions.length = 0;
    sessions._sessions.push({ id: 's2', name: 'echo-legacy', status: 'running', tmuxSession: 'echo-legacy', startedAt: new Date().toISOString(), claudeSessionId: STALE_UNTAGGED_ID } as never);

    // The tick's own lookup is observed through a call-through spy: its signal and its real promise.
    // On a loaded machine the probe deadline may cancel it (by design: the cut is the product's bound).
    // A normal completion must be a miss after one full enumeration of every partition; partial
    // counts are accepted only when the cancellation was observed. (72e8179e, 16 Dec: the 1.2 s probe
    // cut the scan at 22 of 25 and the old fixed counts failed.)
    // The spy records the lookup's outcome AND its signal's state at the moment it settled (the 2 s pass
    // signal stays linked after the lookup, so a later read of signal.aborted proves nothing). A rejection
    // counts as cancellation only when it IS the signal's own abort reason: the probe deadline aborts with
    // an AbortError, the pass deadline (AbortSignal.timeout) with a TimeoutError, and either may win.
    type Settlement = { found: boolean; abortedAtSettle: boolean } | { error: unknown; abortedAtSettle: boolean; isAbortReason: boolean };
    const original = TopicResumeMap.prototype.jsonlExistsAsync;
    const lookups: Array<{ uuid: string; settled: Promise<Settlement> }> = [];
    const spy = vi.spyOn(resumeMap, 'jsonlExistsAsync').mockImplementation(function (this: TopicResumeMap, uuid, framework, signal) {
      const result = original.call(this, uuid, framework, signal);
      lookups.push({ uuid, settled: result.then(
        (found): Settlement => ({ found, abortedAtSettle: signal.aborted }),
        (error: unknown): Settlement => ({ error, abortedAtSettle: signal.aborted, isAbortReason: signal.aborted && error === signal.reason }),
      ) });
      return result;
    });
    const probe = startEventLoopLagProbe(5);
    let worstLag = Number.POSITIVE_INFINITY;
    const concurrent: number[] = [];
    const pass = tick([[9210, 'echo-legacy']]);
    try {
      for (let i = 0; i < 5; i++) concurrent.push(await healthLatencyMs());
      await pass;
    } finally {
      // Drain before any assertion can throw: the tick, the lag probe, the spy, and every recorded lookup
      // (so its enumeration's in-flight entry and the probe's outstanding slot have settled).
      await pass.catch(() => undefined);
      worstLag = probe.stop();
      spy.mockRestore();
      await Promise.all(lookups.map((l) => l.settled));
    }
    expect(worstLag).toBeLessThan(withinLimit(500));
    expect(median(concurrent)).toBeLessThan(500);
    expect(Math.max(...concurrent)).toBeLessThan(withinLimit(500));
    const mine = lookups.filter((l) => l.uuid === STALE_UNTAGGED_ID);
    expect(mine).toHaveLength(1);
    const outcome = await mine[0].settled;
    const settled = rolloutLookupStats();
    expect(settled.syncDirectoryReads).toBe(0);
    expect(settled.syncNamesScanned).toBe(0);
    // Cancelled only if it settled as the signal's own abort reason, or as a miss after the signal had
    // fired. Any other error, or a miss before any abort, takes the normal path and must show the full scan.
    const cancelled = 'error' in outcome ? outcome.isAbortReason : outcome.abortedAtSettle && outcome.found === false;
    if (cancelled) {
      expect(settled.asyncEnumerations).toBeLessThanOrEqual(1);
      expect(settled.asyncDirectoryReads).toBeLessThanOrEqual(PARTITIONS);
      // A cancelled scan settles no miss. From a clean cache, the same lookup with no deadline must
      // enumerate once, read every partition and miss, so the reuse below is proven on a full scan.
      resetRolloutLookupState();
      expect(await resumeMap.jsonlExistsAsync(STALE_UNTAGGED_ID, undefined, new AbortController().signal)).toBe(false);
      const full = rolloutLookupStats();
      expect(full.syncDirectoryReads).toBe(0);
      expect(full.asyncEnumerations).toBe(1);
      expect(full.asyncDirectoryReads).toBe(PARTITIONS);
    } else {
      expect(outcome).toEqual({ found: false, abortedAtSettle: false });
      expect(settled.asyncEnumerations).toBe(1);
      expect(settled.asyncDirectoryReads).toBe(PARTITIONS);
    }
    const reused = rolloutLookupStats();

    await tick([[9210, 'echo-legacy']]);
    await tick([[9210, 'echo-legacy']]);
    const after = rolloutLookupStats();
    expect(after.syncDirectoryReads).toBe(0);
    expect(after.asyncEnumerations).toBe(reused.asyncEnumerations);
    expect(after.negativeHits).toBeGreaterThanOrEqual(reused.negativeHits + 2);
    expect(resumeMap.getEntryRaw(9210)).toBeNull(); // nothing substituted for a missing transcript
  });
});
