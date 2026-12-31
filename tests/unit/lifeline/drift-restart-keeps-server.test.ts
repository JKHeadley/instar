/**
 * A lifeline-only restart leaves the server running (2026-10-26).
 *
 * The drift auto-promoter restarts the LIFELINE when it is ≥ 20 patches behind the
 * server. Its quiesce used to stop the server too (supervisor.stop → Ctrl-C), which
 * killed in-flight server work — a local verify of PR 2350 was 23 minutes in when
 * the 06:23Z drift restart took it down, and the verify restart hold was never asked.
 * The server is already on the current code, so the restart now only DETACHES the
 * supervisor; the next lifeline's start() adopts the healthy server.
 *
 * TelegramLifeline is not cleanly unit-instantiable (see standby-no-poll-wiring), so
 * the lifeline half is pinned against source; ServerSupervisor.detach() runs for real.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ServerSupervisor } from '../../../src/lifeline/ServerSupervisor.js';
import { TelegramLifeline } from '../../../src/lifeline/TelegramLifeline.js';
import { RestartOrchestrator } from '../../../src/lifeline/RestartOrchestrator.js';
import { readRateLimitState, writeRateLimitState } from '../../../src/lifeline/rateLimitState.js';
import { getInstarVersion } from '../../../src/core/Config.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';

const repoRoot = path.resolve(__dirname, '..', '..', '..');
const lifelineSrc = fs.readFileSync(path.join(repoRoot, 'src', 'lifeline', 'TelegramLifeline.ts'), 'utf-8');

function makeSupervisor(): any {
  const s: any = new ServerSupervisor({ projectDir: '/tmp/drift-keep-server', projectName: 'drift-keep', port: 59998 });
  s.tmuxPath = 'tmux';
  s.startHealthChecks = vi.fn(); // never arm real intervals in these tests
  return s;
}

describe('ServerSupervisor.detach()', () => {
  it('stops watching without touching the server session (no send-keys, no kill-session)', () => {
    const s = makeSupervisor();
    const stopHealthChecks = vi.spyOn(s, 'stopHealthChecks');
    const alive = vi.spyOn(s, 'isServerSessionAlive');
    s.isRunning = true;
    s.detach();
    expect(stopHealthChecks).toHaveBeenCalledTimes(1);
    expect(alive).not.toHaveBeenCalled(); // never even looks at the session: nothing to stop
    expect(s.isRunning).toBe(false);
  });

  it('after detach, a late restart/probe callback cannot touch the server (stop, spawnServer, handleUnhealthy are inert)', async () => {
    const s = makeSupervisor();
    const alive = vi.spyOn(s, 'isServerSessionAlive').mockReturnValue(true);
    s.detach();
    await s.stop();
    expect(s.spawnServer()).toBe(false);
    s.handleUnhealthy();
    expect(alive).not.toHaveBeenCalled(); // none of them even looked at the session
  });

  it('a health probe in flight at detach cannot act afterwards (the 2026-10-26 window between detach and exit)', async () => {
    const s = makeSupervisor();
    for (const k of ['sleptMarkerPresent']) s[k] = () => false;
    for (const k of ['checkRestartRequest', 'checkSleepRequest', 'checkWakeRequest']) s[k] = vi.fn();
    const evaluate = vi.spyOn(s, 'evaluateUnhealthyServer');
    const unhealthy = vi.spyOn(s, 'handleUnhealthy');
    const spawn = vi.spyOn(s, 'spawnServer');
    let answer!: (ok: boolean) => void;
    s.checkHealth = () => new Promise<boolean>((r) => { answer = r; });
    s.isRunning = true;
    s.isServerSessionAlive = () => true; // the server is there; only the probe is slow
    const tick = s.runHealthTick();
    s.detach(); // the lifeline lets go while the probe is pending
    answer(false); // the probe then says "unhealthy"
    await tick;
    expect(evaluate).not.toHaveBeenCalled();
    expect(unhealthy).not.toHaveBeenCalled();
    expect(spawn).not.toHaveBeenCalled();
  });

  it('a stop() already waiting when detach happens does not force-kill afterwards; evenIfDetached still does', async () => {
    vi.useFakeTimers();
    try {
      for (const evenIfDetached of [false, true]) {
        const s = makeSupervisor();
        s.tmuxPath = '/usr/bin/true'; // send-keys / kill-session become no-ops we can count through isServerSessionAlive
        const alive = vi.spyOn(s, 'isServerSessionAlive').mockReturnValue(true);
        const p = s.stop({ evenIfDetached });
        await vi.advanceTimersByTimeAsync(10);
        s.detach(); // the lifeline lets go during the 3 s graceful wait
        await vi.advanceTimersByTimeAsync(3000);
        await p;
        // 1 call = the entry check only (no post-wait kill); 2 = it went on to the force-kill branch.
        expect(alive).toHaveBeenCalledTimes(evenIfDetached ? 2 : 1);
      }
    } finally { vi.useRealTimers(); }
  });

  it('a graceful restart already waiting when detach happens neither kills nor respawns', async () => {
    vi.useFakeTimers();
    try {
      const s = makeSupervisor();
      s.tmuxPath = '/usr/bin/true';
      s.captureCrashOutput = vi.fn(); s.cleanupChildProcesses = vi.fn();
      const alive = vi.spyOn(s, 'isServerSessionAlive').mockReturnValue(true);
      const spawn = vi.spyOn(s, 'spawnServer');
      const p = s.performGracefulRestart('update');
      await vi.advanceTimersByTimeAsync(10);
      s.detach();
      await vi.advanceTimersByTimeAsync(6000);
      expect(await p).toBe(false);
      expect(alive).toHaveBeenCalledTimes(1);
      expect(spawn).not.toHaveBeenCalled();
    } finally { vi.useRealTimers(); }
  });

  it('a start() probing when detach happens does not re-arm supervision or clear the fence', async () => {
    const s = makeSupervisor();
    s.isServerSessionAlive = () => true;
    let answer!: (ok: boolean) => void;
    s.verifyServerResponding = () => new Promise<boolean>((r) => { answer = r; });
    const p = s.start();
    s.detach();
    answer(true);
    expect(await p).toBe(true);
    expect(s.startHealthChecks).not.toHaveBeenCalled();
    expect(s.detached).toBe(true);
  });

  it('stop({ evenIfDetached: true }) stops the server after a detach (a competing stop request won)', async () => {
    const s = makeSupervisor();
    const alive = vi.spyOn(s, 'isServerSessionAlive').mockReturnValue(false);
    s.detach();
    await s.stop({ evenIfDetached: true });
    expect(alive).toHaveBeenCalled();
  });

  it('stop() still stops the server (the other restart paths are unchanged)', async () => {
    const s = makeSupervisor();
    const alive = vi.spyOn(s, 'isServerSessionAlive').mockReturnValue(false);
    await s.stop();
    expect(alive).toHaveBeenCalled();
  });
});

describe('TelegramLifeline wiring — drift auto-promote keeps the server', () => {
  const drift = lifelineSrc.slice(lifelineSrc.indexOf('new LifelineDriftPromoter('), lifelineSrc.indexOf('recordPendingNotice: (info) =>'));
  const quiesce = lifelineSrc.slice(lifelineSrc.indexOf('private async quiesceEverything('), lifelineSrc.indexOf('private installOrchestratorAndWatchdog('));

  it('the drift restart request carries keepServer: true', () => {
    expect(drift).toContain("source: 'drift-auto-promote'");
    expect(drift).toMatch(/keepServer:\s*true/);
  });

  it('the orchestrator hands the request to quiesce', () => {
    expect(lifelineSrc).toMatch(/quiesce:\s*\(req\)\s*=>\s*this\.quiesceEverything\(\{\s*keepServer:\s*req\?\.keepServer === true\s*\}\)/);
  });

  it('quiesce detaches BEFORE its first await when keepServer is set (the orchestrator bounds quiesce), and stops otherwise', () => {
    const keep = quiesce.indexOf('opts.keepServer === true');
    const detach = quiesce.indexOf('this.supervisor.detach()');
    const firstAwait = quiesce.indexOf('await this.'); // the first awaited call (not the word in a comment)
    const stop = quiesce.indexOf('await this.supervisor.stop()');
    expect(keep).toBeGreaterThan(-1);
    expect(detach).toBeGreaterThan(keep);
    expect(detach).toBeLessThan(firstAwait); // settled synchronously
    expect(stop).toBeGreaterThan(detach); // the default path still stops the server
    expect(quiesce.slice(0, stop)).toContain('if (!keepServer)');
  });

  it('only the drift path sets the flag explicitly (version-skew and planned-upgrade get it from the orchestrator bucket default; watchdog never)', () => {
    expect(lifelineSrc.match(/keepServer:\s*true/g)).toHaveLength(1);
  });
});

describe('a reader older than the installed version renews itself', () => {
  const MIN = 60_000;
  const T0 = Date.parse('2030-01-01T00:00:00Z');
  type Reader = { renewAfterUpdate(now: number): void; consumeDriftRestartPendingMarker(): void } & Record<string, any>;
  let dir: string;
  let supervised: string | undefined;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'renew-'));
    fs.mkdirSync(path.join(dir, 'state'));
    supervised = process.env.INSTAR_SUPERVISED;
    process.env.INSTAR_SUPERVISED = '1'; // something would start it again
  });
  afterEach(() => {
    if (supervised === undefined) delete process.env.INSTAR_SUPERVISED; else process.env.INSTAR_SUPERVISED = supervised;
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/lifeline/drift-restart-keeps-server.test.ts:renew' });
  });
  /** The real method on a reader that started before the update; only the server and the exit are stand-ins. */
  function reader(over: Record<string, unknown> = {}): Reader {
    return Object.assign(Object.create(TelegramLifeline.prototype), {
      projectConfig: { stateDir: dir }, lifelineVersion: '0.0.1', newerInstalled: null, updateInHand: false, driftPromoter: {},
      supervisor: { getStatus: () => ({ healthy: true, inMaintenanceWait: false, inWakeTransition: false }) },
      queue: { messageCount: 0 }, consecutiveForwardFailures: 0, lastForwardSuccessAt: 0,
      orchestrator: { requestRestart: vi.fn(async () => 'proceeded') }, sendFixedNotice: vi.fn(async () => {}), ...over,
    }) as Reader;
  }
  const run = (r: Reader, from: number, to: number) => { for (let t = from; t <= to; t += MIN / 2) r.renewAfterUpdate?.(T0 + t); };

  it('asks once, after five quiet minutes, by the way that leaves the server running', () => {
    const r = reader();
    run(r, 0, 4.5 * MIN);
    expect(r.orchestrator.requestRestart).not.toHaveBeenCalled();
    run(r, 5 * MIN, 9.5 * MIN);
    expect(r.orchestrator.requestRestart).toHaveBeenCalledTimes(1);
    expect(r.orchestrator.requestRestart.mock.calls[0][0].bucket).toBe('plannedUpgrade');
  });

  it('a server that restarts, or is asked to, starts the five minutes anew', () => {
    let healthy = true;
    const r = reader({ supervisor: { getStatus: () => ({ healthy, inMaintenanceWait: false, inWakeTransition: false }) } });
    run(r, 0, 4 * MIN);
    healthy = false; run(r, 4.5 * MIN, 4.5 * MIN); healthy = true;
    run(r, 5 * MIN, 7 * MIN);
    const asked = path.join(dir, 'state', 'restart-requested.json');
    fs.writeFileSync(asked, '{}');
    fs.utimesSync(asked, new Date(T0), new Date(T0));
    run(r, 7.5 * MIN, 10 * MIN);
    expect(r.orchestrator.requestRestart).not.toHaveBeenCalled();
    run(r, 60 * MIN, 64 * MIN); // an hour later that request is only a leftover
    expect(r.orchestrator.requestRestart).toHaveBeenCalledTimes(1);
  });

  it('a planned restart that was over at once holds it up for its window, not for good', () => {
    vi.useFakeTimers();
    try {
      const s = makeSupervisor();
      s.isRunning = true; // the server was back before a check found it down
      s.maintenanceWaitStartedAt = T0;
      const r = reader({ supervisor: s });
      const until = (from: number, to: number) => {
        for (let t = from; t <= to; t += MIN / 2) { vi.setSystemTime(T0 + t); s.lastHealthy = T0 + t; r.renewAfterUpdate(T0 + t); }
      };
      until(0, 9.5 * MIN);
      expect(r.orchestrator.requestRestart).not.toHaveBeenCalled();
      until(10 * MIN, 12 * MIN);
      expect(r.orchestrator.requestRestart).toHaveBeenCalledTimes(1);
    } finally { vi.useRealTimers(); }
  });

  it.each([
    ['a message is being taken', { updateInHand: true }],
    ['a message waits', { queue: { messageCount: 1 } }],
    ['a message was just handed on', { lastForwardSuccessAt: Date.now() }],
    ['the owner has switched it off', { driftPromoter: null }],
  ])('never while %s', (_when, over) => {
    const r = reader(over);
    run(r, 0, 20 * MIN);
    expect(r.orchestrator.requestRestart).not.toHaveBeenCalled();
  });

  it('does nothing when it already runs the installed version', () => {
    const r = reader({ lifelineVersion: getInstarVersion() });
    run(r, 0, 20 * MIN);
    expect(r.orchestrator.requestRestart).not.toHaveBeenCalled();
  });

  it('a server that is far behind never makes an up-to-date reader start anew with every message', () => {
    const noteDrift = vi.fn();
    const answer = { headers: { get: () => '74' } } as unknown as Response;
    reader({ driftPromoter: { noteDrift }, lifelineVersion: getInstarVersion() }).observeForwardResponseDriftHeader(answer);
    expect(noteDrift).not.toHaveBeenCalled();
    reader({ driftPromoter: { noteDrift } }).observeForwardResponseDriftHeader(answer); // an older reader hears it as before
    expect(noteDrift).toHaveBeenCalledWith(74);
  });

  it('a message that comes in after the decision is left for the next reader, and one before it is taken once', async () => {
    const taken: number[] = [];
    const orchestrator = { state: 'idle' };
    const r = reader({
      orchestrator, polling: true, pollLoopId: 1, lastUpdateId: 6, config: { pollIntervalMs: 60_000, token: 'invented' }, saveOffset: vi.fn(),
      getUpdates: async () => { orchestrator.state = next; return [{ update_id: 7 }]; }, // the decision falls while Telegram answers
      processUpdate: async (u: { update_id: number }) => { taken.push(u.update_id); },
    });
    let next = 'quiescing';
    await r.poll(1); clearTimeout(r.pollTimeout);
    expect([taken, r.lastUpdateId]).toEqual([[], 6]);
    expect(r.saveOffset).not.toHaveBeenCalled();
    next = 'idle'; // the restart was put off: the same message comes again
    await r.poll(1); clearTimeout(r.pollTimeout);
    expect([taken, r.lastUpdateId]).toEqual([[7], 7]);
  });

  it('files no fault report and uses up no restart of the watchdog, which still does both', async () => {
    const report = vi.fn(async () => {});
    writeRateLimitState(dir, 'noForwardStuck', 'watchdog', null);
    const exited = () => { const s = readRateLimitState(dir); return s.kind === 'ok' && s.state.history.at(-1)?.exited === true; };
    expect(exited()).toBe(false); // an attempt that was put off and never exited
    for (const [reason, bucket, reports, counts] of [['installed-version-changed', 'plannedUpgrade', 0, false], ['noForwardStuck', 'watchdog', 1, true]] as const) {
      const r = reader({ watchdog: null });
      r.installOrchestratorAndWatchdog();
      r.watchdog?.stop();
      const made = r.orchestrator as unknown as { deps: Record<string, any> };
      await new RestartOrchestrator({ ...made.deps, quiesce: async () => {}, persistAll: async () => {}, exitFn: () => {}, isSupervised: true, reporter: { report } } as never).requestRestart({ reason, bucket, context: { targetVersion: bucket === 'plannedUpgrade' ? '9.9.9' : undefined } });
      expect(report).toHaveBeenCalledTimes(reports);
      expect(exited()).toBe(counts);
    }
  });

  it('a catch-up is one line in the log and no message to anybody', () => {
    const marker = path.join(dir, 'lifeline-drift-restart-pending.json');
    fs.writeFileSync(marker, JSON.stringify({ observedDiff: 21, previousVersion: '0.0.1' }));
    const r = reader();
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    r.consumeDriftRestartPendingMarker();
    const lines = log.mock.calls.map((c) => String(c[0]));
    log.mockRestore();
    expect(r.sendFixedNotice).not.toHaveBeenCalled();
    expect(lines.filter((l) => l.includes('21 patches behind'))).toHaveLength(1);
    expect(fs.existsSync(marker)).toBe(false);
  });
});
