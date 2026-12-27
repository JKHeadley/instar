/**
 * Tier-3 lifecycle: a lifeline-only restart leaves the server PROCESS running and the
 * next lifeline adopts it (spec docs/specs/local-verify-survives-restart.md §A).
 *
 * Real tmux session (a stand-in server process on the default tmux socket under a
 * unique name) + a real loopback /health listener; the REAL ServerSupervisor methods
 * run against them. The assertion is the one the incident needed: the server's pane
 * pid is the SAME before detach and after the successor's start(), and start() never
 * kills a session that is alive but not answering.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { TelegramLifeline } from '../../src/lifeline/TelegramLifeline.js';
import { RestartOrchestrator } from '../../src/lifeline/RestartOrchestrator.js';
import { ServerSupervisor } from '../../src/lifeline/ServerSupervisor.js';
import { usePrivateTmuxServer } from '../helpers/privateTmuxServer.js';

/** The e2e lane runs on a machine with tmux (every session test needs it); a missing tmux is a loud failure, not a skip. */
function tmuxPath(): string {
  for (const p of ['/opt/homebrew/bin/tmux', '/usr/local/bin/tmux', '/usr/bin/tmux']) {
    try { execFileSync(p, ['-V'], { stdio: 'ignore' }); return p; } catch { /* @silent-fallback-ok: probing candidate paths; the last resort below fails loudly */ }
  }
  try { return execFileSync('which', ['tmux'], { encoding: 'utf-8' }).trim(); } catch { throw new Error('tmux is required for this e2e test and was not found'); }
}
const TMUX = tmuxPath();
usePrivateTmuxServer(TMUX, 'tests/e2e/lifeline-keep-server-adoption.test.ts');

const cleanup: Array<() => void> = [];
afterEach(() => { for (const f of cleanup.splice(0)) { try { f(); } catch { /* best-effort */ } } });

function sessionPanePid(name: string): number {
  return Number(execFileSync(TMUX, ['list-panes', '-t', `=${name}:`, '-F', '#{pane_pid}'], { encoding: 'utf-8' }).trim());
}

function supervisor(projectName: string, port: number): ServerSupervisor {
  const s = new ServerSupervisor({ projectDir: '/tmp/keep-server-adoption', projectName, port });
  (s as unknown as { tmuxPath: string | null }).tmuxPath = TMUX;
  // Real health checks would arm intervals + a SleepWakeDetector; the test asserts the decision, not the loop.
  (s as unknown as { startHealthChecks: () => void }).startHealthChecks = vi.fn();
  return s;
}

describe('lifeline-only restart: the server survives and the successor adopts it', () => {
  it('same pane pid across detach + a fresh supervisor start(); the busy (non-answering) case adopts too; a gone session spawns', async () => {
    const name = `keepsrv-${process.pid}-${Date.now().toString(36)}`;
    // The stand-in server: a process in a tmux session, like the real `echo-server` session.
    execFileSync(TMUX, ['new-session', '-d', '-s', name, 'sleep', '600'], { stdio: 'ignore' });
    cleanup.push(() => execFileSync(TMUX, ['kill-session', '-t', `=${name}`], { stdio: 'ignore' }));
    const pidBefore = sessionPanePid(name);
    expect(pidBefore).toBeGreaterThan(0);

    // A loopback /health that answers for it. It binds port 0 itself and the test reads the bound
    // port back: reserving a port, closing it and binding it later let another process take it.
    let healthy = true;
    const srv = http.createServer((_req, res) => { res.statusCode = healthy ? 200 : 503; res.end(healthy ? 'ok' : 'busy'); });
    await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
    cleanup.push(() => srv.close());
    const port = (srv.address() as net.AddressInfo).port;

    // Lifeline 1 supervises it, then restarts itself for drift: detach, not stop.
    const a = supervisor(name.replace(/-server$/, ''), port);
    (a as unknown as { serverSessionName: string }).serverSessionName = name;
    const spawnA = vi.spyOn(a as unknown as { spawnServer: () => boolean }, 'spawnServer');
    expect(await a.start()).toBe(true);
    expect(spawnA).not.toHaveBeenCalled();
    // N72: run the production watchdog -> initiateRestart -> real orchestrator path.
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'n72-adopt-'));
    cleanup.push(() => SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/e2e/lifeline-keep-server-adoption.test.ts' }));
    const exitFn = vi.fn();
    const l = Object.create(TelegramLifeline.prototype) as any;
    Object.assign(l, { projectConfig: { stateDir }, orchestrator: new RestartOrchestrator({
      quiesce: async (req) => { if (req?.keepServer) a.detach(); else await a.stop(); },
      persistAll: async () => {}, exitFn, isSupervised: true,
      observeServerStopped: () => a.observeServerStopped(),
    }) });
    l.restartForWatchdog({ primary: 'conflict409Stuck', tripped: ['conflict409Stuck'], snapshot: {} });
    for (let i = 0; !exitFn.mock.calls.length && i < 100; i++) await new Promise((r) => setTimeout(r, 10));
    expect(exitFn).toHaveBeenCalledWith(0);
    // tmux gets one second to answer; on a busy machine the honest answer is then null (unknown), so ask again.
    await vi.waitFor(() => expect(a.observeServerStopped()).toBe(false), { timeout: 20_000 });
    expect(sessionPanePid(name)).toBe(pidBefore); // untouched

    // Lifeline 2 boots and adopts the running server.
    const b = supervisor(name, port);
    (b as unknown as { serverSessionName: string }).serverSessionName = name;
    const spawnB = vi.spyOn(b as unknown as { spawnServer: () => boolean }, 'spawnServer');
    expect(await b.start()).toBe(true);
    expect(spawnB).not.toHaveBeenCalled();
    expect(sessionPanePid(name)).toBe(pidBefore); // the SAME server process, mid-work and all
    b.detach();

    // A successor that finds the server alive but NOT answering (busy) adopts it as well.
    healthy = false;
    const c = supervisor(name, port);
    (c as unknown as { serverSessionName: string }).serverSessionName = name;
    (c as unknown as { verifyServerResponding: (n?: number, d?: number) => Promise<boolean> }).verifyServerResponding =
      async () => false; // the real probes take ~27 s; the verdict is what matters here
    const spawnC = vi.spyOn(c as unknown as { spawnServer: () => boolean }, 'spawnServer');
    expect(await c.start()).toBe(true);
    expect(spawnC).not.toHaveBeenCalled();
    expect(sessionPanePid(name)).toBe(pidBefore);
    c.detach();

    // And once the session is genuinely gone, start() spawns (the P1 behaviour, unchanged).
    execFileSync(TMUX, ['kill-session', '-t', `=${name}`], { stdio: 'ignore' });
    const d = supervisor(name, port);
    (d as unknown as { serverSessionName: string }).serverSessionName = name;
    const spawnD = vi.spyOn(d as unknown as { spawnServer: () => boolean }, 'spawnServer').mockReturnValue(true);
    expect(await d.start()).toBe(true);
    expect(spawnD).toHaveBeenCalledTimes(1);
  }, 60_000);
});
