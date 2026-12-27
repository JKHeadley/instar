// safe-fs-allow: test file — no fs mutations.
// safe-git-allow: test file — no git calls.

/**
 * ServerSupervisor — Supervisor Respawn Guarantee (net #2, 2026-06-14, topic 13481).
 * Spec: docs/specs/SUPERVISOR-RESPAWN-GUARANTEE-SPEC.md
 *
 * The trap this closes: under sustained CPU starvation the 10s health-check
 * `setInterval` ticks arrive minutes apart. The supervisor misread each large
 * gap as a machine sleep/wake, reset `spawnedAt = now`, and so re-entered the
 * startup-grace branch where health failures are IGNORED — including the
 * unambiguous signal that the server's tmux session no longer exists. The
 * server stayed dead ~2h until a human messaged.
 *
 * The fixes (all driving the REAL extracted `runHealthTick()` / wake handler,
 * not a mirror of their logic):
 *   - Fix A: a missing server tmux session overrides startup grace — respawn
 *     fires on the very next tick regardless of any spawnedAt reset.
 *   - Fix B: a large inter-tick gap under CPU starvation is classified as a
 *     stalled event loop, NOT sleep/wake — `spawnedAt` is not reset (grace not
 *     re-armed). A real suspend (low load) still re-arms grace.
 *   - Fix C: an absolute grace ceiling (startupGraceMs × 3 from firstSpawnedAt)
 *     so repeated spawnedAt resets cannot ignore failures forever.
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { ServerSupervisor } from '../../src/lifeline/ServerSupervisor.js';

function makeSup(loadRatio = 0.3, opts: Record<string, unknown> = {}): any {
  const sup: any = new ServerSupervisor({
    projectDir: '/tmp/sup-respawn-guarantee-test',
    projectName: 'sup-respawn-guarantee-test',
    port: 59997,
    loadRatioProvider: () => loadRatio,
    ...opts,
  });
  // Neutralize the request-file readers the tick calls at the end — they read
  // fs in a non-existent projectDir; no-op them so the tick is deterministic.
  vi.spyOn(sup, 'checkRestartRequest').mockImplementation(() => {});
  vi.spyOn(sup, 'checkDebugRestartRequest').mockImplementation(() => {});
  vi.spyOn(sup, 'checkSleepRequest').mockImplementation(() => {});
  vi.spyOn(sup, 'checkWakeRequest').mockImplementation(() => {});
  return sup;
}

describe('ServerSupervisor — Supervisor Respawn Guarantee', () => {
  afterEach(() => vi.restoreAllMocks());

  // ── Fix A: missing-session override ──────────────────────────────

  it('Fix A: a missing tmux session during startup grace respawns on the next tick (the 2026-06-14 trap)', async () => {
    const sup = makeSup();
    sup.spawnedAt = Date.now();        // squarely inside startup grace
    sup.firstSpawnedAt = Date.now();   // within the ceiling
    vi.spyOn(sup, 'isServerSessionAlive').mockReturnValue(false); // process is GONE
    const handle = vi.spyOn(sup, 'handleUnhealthy').mockImplementation(() => {});
    const health = vi.spyOn(sup, 'checkHealth').mockResolvedValue(false);

    await sup.runHealthTick();

    expect(handle).toHaveBeenCalledTimes(1);  // respawn authority invoked despite grace
    expect(health).not.toHaveBeenCalled();    // short-circuited before the optimistic probe
  });

  it('Fix A: a missing session during a (false) wake-transition window still respawns', async () => {
    const sup = makeSup();
    sup.spawnedAt = Date.now();
    sup.firstSpawnedAt = Date.now();
    sup.wakeTransitionUntil = Date.now() + 5 * 60_000; // pretend we just "woke"
    vi.spyOn(sup, 'isServerSessionAlive').mockReturnValue(false);
    const handle = vi.spyOn(sup, 'handleUnhealthy').mockImplementation(() => {});

    await sup.runHealthTick();

    expect(handle).toHaveBeenCalledTimes(1);
  });

  it('Fix A does NOT regress boot tolerance: an alive booting session (no 200 yet) is still given full grace', async () => {
    const sup = makeSup();
    sup.spawnedAt = Date.now();        // booting, in grace
    sup.firstSpawnedAt = Date.now();
    vi.spyOn(sup, 'isServerSessionAlive').mockReturnValue(true); // session present, booting
    vi.spyOn(sup, 'checkHealth').mockResolvedValue(false);       // not bound yet
    const evalUnhealthy = vi.spyOn(sup, 'evaluateUnhealthyServer').mockImplementation(() => {});

    await sup.runHealthTick();

    expect(evalUnhealthy).not.toHaveBeenCalled(); // failures ignored during a real boot
  });

  // ── Fix B: load-aware gap detection ──────────────────────────────

  it('Fix B: a large gap under CPU starvation does NOT reset spawnedAt (grace not re-armed)', async () => {
    const sup = makeSup(2.0); // load ratio 2.0 > 1.5 → starved
    const anchoredSpawnedAt = 12_345;
    sup.spawnedAt = anchoredSpawnedAt;
    sup.lastHealthCheckAt = Date.now() - 3 * 60_000; // gap > sleepWakeGapMs (2m)
    vi.spyOn(sup, 'isServerSessionAlive').mockReturnValue(true);
    vi.spyOn(sup, 'checkHealth').mockResolvedValue(false);
    vi.spyOn(sup, 'evaluateUnhealthyServer').mockImplementation(() => {});

    await sup.runHealthTick();

    expect(sup.spawnedAt).toBe(anchoredSpawnedAt); // NOT reset — classified as stalled loop
  });

  it('Fix B: a large gap under LOW load IS treated as sleep/wake (spawnedAt re-armed) — real suspend preserved', async () => {
    const sup = makeSup(0.4); // not starved
    sup.spawnedAt = 12_345;
    sup.lastHealthCheckAt = Date.now() - 3 * 60_000;
    vi.spyOn(sup, 'isServerSessionAlive').mockReturnValue(true);
    vi.spyOn(sup, 'checkHealth').mockResolvedValue(false);
    vi.spyOn(sup, 'evaluateUnhealthyServer').mockImplementation(() => {});

    sup.firstSpawnedAt = 1; // pretend a stale anchor from a prior never-healthy boot
    const before = Date.now();
    await sup.runHealthTick();

    expect(sup.spawnedAt).toBeGreaterThanOrEqual(before); // re-armed to ~now (genuine wake)
    // A genuine suspend/wake is a fresh episode — the Fix C ceiling re-anchors too,
    // so a long sleep can't make the wall-clock ceiling fire on the post-wake boot.
    expect(sup.firstSpawnedAt).toBeGreaterThanOrEqual(before);
  });

  it('Fix B: the SleepWakeDetector wake handler honors the same load guard', async () => {
    // Drive the REAL wake handler registered by startHealthChecks().
    const sup = makeSup(2.0); // starved
    vi.spyOn(sup, 'sleptMarkerPresent').mockReturnValue(false);
    sup.startHealthChecks();
    try {
      sup.spawnedAt = 999;
      sup.restartAttempts = 4;
      sup.sleepWakeDetector.emit('wake', { sleepDurationSeconds: 30 });
      expect(sup.spawnedAt).toBe(999);     // starved false-wake: grace NOT re-armed
      expect(sup.restartAttempts).toBe(0); // counters still reset (safe)

      // Now low load — a genuine wake DOES re-arm grace.
      (sup as any).loadRatioProvider = () => 0.4;
      sup.firstSpawnedAt = 1; // stale anchor
      const before = Date.now();
      sup.sleepWakeDetector.emit('wake', { sleepDurationSeconds: 30 });
      expect(sup.spawnedAt).toBeGreaterThanOrEqual(before);
      expect(sup.firstSpawnedAt).toBeGreaterThanOrEqual(before); // ceiling re-anchored on genuine wake
    } finally {
      sup.stopHealthChecks();
    }
  });

  // ── Fix C: absolute grace ceiling ────────────────────────────────

  it('Fix C: past the absolute grace ceiling, failures are acted on even though spawnedAt was just reset', async () => {
    const sup = makeSup();
    sup.spawnedAt = Date.now(); // would normally be "in grace"
    // firstSpawnedAt anchored beyond startupGraceMs × graceCeilingMultiplier ago.
    sup.firstSpawnedAt = Date.now() - (sup.startupGraceMs * sup.graceCeilingMultiplier + 1000);
    sup.consecutiveFailures = sup.unhealthyThreshold - 1; // one more failure hits the threshold
    vi.spyOn(sup, 'isServerSessionAlive').mockReturnValue(true); // session present but never healthy
    vi.spyOn(sup, 'checkHealth').mockResolvedValue(false);
    const evalUnhealthy = vi.spyOn(sup, 'evaluateUnhealthyServer').mockImplementation(() => {});

    await sup.runHealthTick();

    expect(evalUnhealthy).toHaveBeenCalledTimes(1); // ceiling broke the grace pin
  });

  it('Fix C: within the ceiling, an in-grace server still ignores failures (ceiling does not over-fire)', async () => {
    const sup = makeSup();
    sup.spawnedAt = Date.now();
    sup.firstSpawnedAt = Date.now(); // fresh — well within the ceiling
    sup.consecutiveFailures = sup.unhealthyThreshold - 1;
    vi.spyOn(sup, 'isServerSessionAlive').mockReturnValue(true);
    vi.spyOn(sup, 'checkHealth').mockResolvedValue(false);
    const evalUnhealthy = vi.spyOn(sup, 'evaluateUnhealthyServer').mockImplementation(() => {});

    await sup.runHealthTick();

    expect(evalUnhealthy).not.toHaveBeenCalled();
  });

  it('Fix C: firstSpawnedAt is cleared once the server goes healthy (next episode re-anchors)', async () => {
    const sup = makeSup();
    sup.spawnedAt = Date.now();
    sup.firstSpawnedAt = Date.now() - 1000;
    vi.spyOn(sup, 'isServerSessionAlive').mockReturnValue(true);
    vi.spyOn(sup, 'checkHealth').mockResolvedValue(true); // healthy → grace optimistic-probe success

    await sup.runHealthTick();

    expect(sup.firstSpawnedAt).toBe(0);
  });

  // ── Wiring integrity ─────────────────────────────────────────────

  it('Wiring: the health tick probes isServerSessionAlive() on every tick (not only in the non-grace branch)', async () => {
    const sup = makeSup();
    sup.spawnedAt = Date.now();   // in grace — the branch that previously never probed liveness
    sup.firstSpawnedAt = Date.now();
    const alive = vi.spyOn(sup, 'isServerSessionAlive').mockReturnValue(true);
    vi.spyOn(sup, 'checkHealth').mockResolvedValue(false);

    await sup.runHealthTick();

    expect(alive).toHaveBeenCalled(); // Fix A's probe runs before the grace early-return
  });
});

// ── Listen early (2026-11-16): the boot beacon's typed "starting" answer ──
describe('ServerSupervisor — a booting server answering "starting"', () => {
  afterEach(() => vi.restoreAllMocks());

  function pastGrace(sup: any): void {
    sup.spawnedAt = Date.now() - sup.startupGraceMs - 1000;
    sup.firstSpawnedAt = 0;
    vi.spyOn(sup, 'isServerSessionAlive').mockReturnValue(true);
  }
  function probeSays(sup: any, kind: 'healthy' | 'starting' | 'down'): void {
    vi.spyOn(sup, 'probeHealth').mockResolvedValue(kind);
  }

  it('past the grace window, "starting" is alive: no failure counted, no restart, not marked up', async () => {
    const sup = makeSup();
    pastGrace(sup);
    probeSays(sup, 'starting');
    const evaluate = vi.spyOn(sup, 'evaluateUnhealthyServer').mockImplementation(() => {});
    const up = vi.fn();
    sup.on('serverUp', up);
    sup.consecutiveFailures = 1;
    for (let i = 0; i < 4; i++) await sup.runHealthTick();
    // Not counted, and earlier failures are cleared: "starting" is progress evidence.
    expect(sup.consecutiveFailures).toBe(0);
    expect(evaluate).not.toHaveBeenCalled();
    expect(up).not.toHaveBeenCalled();
    expect(sup.isRunning).toBe(false);
    expect(sup.bootingSince).toBeGreaterThan(0);
  });

  it('a boot still "starting" past the ceiling (3× grace) is treated as a failure, like a down server', async () => {
    const sup = makeSup();
    pastGrace(sup);
    probeSays(sup, 'starting');
    const evaluate = vi.spyOn(sup, 'evaluateUnhealthyServer').mockImplementation(() => {});
    sup.bootingSince = Date.now() - sup.startupGraceMs * sup.graceCeilingMultiplier - 1000;
    await sup.runHealthTick();
    await sup.runHealthTick();
    expect(evaluate).toHaveBeenCalled();
  });

  it('a boot alternating "starting" and "down" (a sync step blocking the beacon) is not restarted inside the ceiling', async () => {
    const sup = makeSup();
    pastGrace(sup);
    const probe = vi.spyOn(sup, 'probeHealth');
    const evaluate = vi.spyOn(sup, 'evaluateUnhealthyServer').mockImplementation(() => {});
    for (const kind of ['starting', 'down', 'starting', 'down', 'starting', 'down'] as const) {
      probe.mockResolvedValueOnce(kind);
      await sup.runHealthTick();
    }
    expect(evaluate).not.toHaveBeenCalled();
    expect(sup.bootingSince).toBeGreaterThan(0); // a "down" probe does not reset the boot clock
  });

  it('...but once the ceiling passes, the same alternation reaches the failure threshold', async () => {
    const sup = makeSup();
    pastGrace(sup);
    const probe = vi.spyOn(sup, 'probeHealth');
    const evaluate = vi.spyOn(sup, 'evaluateUnhealthyServer').mockImplementation(() => {});
    probe.mockResolvedValueOnce('starting');
    await sup.runHealthTick();
    sup.bootingSince = Date.now() - sup.startupGraceMs * sup.graceCeilingMultiplier - 1000;
    for (const kind of ['down', 'starting', 'down'] as const) {
      probe.mockResolvedValueOnce(kind);
      await sup.runHealthTick();
    }
    expect(evaluate).toHaveBeenCalled();
  });

  it('the bound runs from the episode\'s first spawn (Fix C ceiling), not from the first "starting" past grace', async () => {
    const sup = makeSup();
    pastGrace(sup);
    sup.firstSpawnedAt = Date.now() - sup.startupGraceMs * sup.graceCeilingMultiplier - 1000;
    probeSays(sup, 'starting');
    const evaluate = vi.spyOn(sup, 'evaluateUnhealthyServer').mockImplementation(() => {});
    await sup.runHealthTick();
    await sup.runHealthTick();
    expect(evaluate).toHaveBeenCalled();
  });

  it('a plain down server past grace still counts failures (no change)', async () => {
    const sup = makeSup();
    pastGrace(sup);
    probeSays(sup, 'down');
    const evaluate = vi.spyOn(sup, 'evaluateUnhealthyServer').mockImplementation(() => {});
    await sup.runHealthTick();
    await sup.runHealthTick();
    expect(evaluate).toHaveBeenCalled();
    expect(sup.bootingSince).toBe(0);
  });

  it('the real server answering 200 after booting marks it up and clears the booting clock', async () => {
    const sup = makeSup();
    pastGrace(sup);
    const probe = vi.spyOn(sup, 'probeHealth').mockResolvedValue('starting');
    await sup.runHealthTick();
    expect(sup.bootingSince).toBeGreaterThan(0);
    probe.mockResolvedValue('healthy');
    const up = vi.fn();
    sup.on('serverUp', up);
    await sup.runHealthTick();
    expect(up).toHaveBeenCalledTimes(1);
    expect(sup.bootingSince).toBe(0);
  });

  it('probeHealth reads the beacon header: a typed 503 is "starting", an untyped 503 is "down"', async () => {
    const sup: any = makeSup();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fetchSpy.mockResolvedValueOnce(new Response('{}', { status: 503, headers: { 'x-instar-boot-state': 'starting' } }));
    expect(await sup.probeHealth()).toBe('starting');
    fetchSpy.mockResolvedValueOnce(new Response('{}', { status: 503 }));
    expect(await sup.probeHealth()).toBe('down');
    fetchSpy.mockResolvedValueOnce(new Response('{}', { status: 200 }));
    expect(await sup.probeHealth()).toBe('healthy');
  });

  // ── A start that hangs (2026-12-27): free to answer, yet in the same step for minutes ──
  /** A supervisor ten seconds after its spawn, a clock the case moves, and the server's answer to each probe. */
  function hanging(answer: { step: string | null; tookMs?: number; kind?: 'starting' | 'down' | 'healthy' }) {
    let clock = 1_800_000_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => clock);
    const sup = makeSup();
    sup.spawnedAt = clock;
    vi.spyOn(sup, 'isServerSessionAlive').mockReturnValue(true);
    vi.spyOn(sup, 'evaluateUnhealthyServer').mockImplementation(() => {});
    const replaced: number[] = [];
    vi.spyOn(sup, 'handleUnhealthy').mockImplementation(() => { sup.restartAttempts++; replaced.push(clock - sup.spawnedAt); });
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      clock += answer.tookMs ?? 5;
      if (answer.kind === 'down') throw new Error('no answer');
      if (answer.kind === 'healthy') return new Response('{}', { status: 200 });
      return new Response(JSON.stringify({ bootReadiness: { startedAt: '2027-01-15T08:00:00.000Z', phase: answer.step } }), { status: 503, headers: { 'x-instar-boot-state': 'starting' } });
    });
    const minutes = async (n: number) => { for (const end = clock + n * 60_000; clock < end;) { clock += 10_000; await sup.runHealthTick(); } };
    return { sup, answer, replaced, minutes };
  }

  it('a start that hangs in one step is replaced after five minutes, inside the grace window, and only once in the episode', async () => {
    const { replaced, minutes } = hanging({ step: 'messaging' });
    await minutes(4);
    expect(replaced).toEqual([]);
    await minutes(2);
    expect(replaced).toHaveLength(1);
    expect(replaced[0]).toBeGreaterThanOrEqual(5 * 60_000);
    // The next start hangs as well: from here the long bound decides, so no loop of restarts.
    await minutes(3);
    expect(replaced).toHaveLength(1);
  });

  it('past the grace window it is replaced too, and a server that came up starts a new episode', async () => {
    const h = hanging({ step: 'messaging', tookMs: 2000 });
    await h.minutes(11); // slow answers: past the grace window without a replacement
    expect(h.replaced).toEqual([]);
    h.answer.tookMs = 5;
    await h.minutes(6);
    expect(h.replaced).toHaveLength(1);
    h.answer.kind = 'healthy';
    await h.minutes(1);
    h.answer.kind = 'starting';
    await h.minutes(6);
    expect(h.replaced).toHaveLength(2);
  });

  it('a start that moves on, answers late or misses an answer keeps the long bound', async () => {
    const h = hanging({ step: 'multi-machine' });
    await h.minutes(4);
    h.answer.step = 'messaging';
    await h.minutes(4);
    h.answer.tookMs = 2000; // busy computing
    await h.minutes(1);
    h.answer.tookMs = 5;
    await h.minutes(4);
    h.answer.kind = 'down'; // blocked for one probe, also past the grace window
    await h.minutes(0.1);
    h.answer.kind = 'starting';
    await h.minutes(4);
    expect(h.replaced).toEqual([]);
  });
});
