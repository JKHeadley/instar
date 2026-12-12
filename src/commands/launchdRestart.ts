/**
 * launchdRestart — confirm that a launchd job really runs after `instar server restart`.
 *
 * THE DEFECT (2026-12-11, Mini). `instar server restart` did bootout, waited a fixed
 * 1 s, then bootstrap, and printed "Server restarted" without looking. When the old
 * lifeline was still shutting down, launchd loaded the job but never started it
 * (`launchctl print`: state = not running, runs = 0), so the server stayed down
 * about 8 minutes until a manual kickstart. The install console's 60 s kick guard
 * met the same state the same day.
 *
 * The fix: wait for the bootout to finish (bounded), and after the bootstrap confirm
 * the job runs; if not, start it once with a plain kickstart; if it still does not
 * run, say so instead of claiming success.
 */
import { spawnSync } from 'node:child_process';

export interface LaunchctlResult { status: number; stdout: string }
export type LaunchctlRun = (args: string[]) => LaunchctlResult;
export type Sleep = (ms: number) => Promise<void>;

export const defaultLaunchctl: LaunchctlRun = (args) => {
  const r = spawnSync('launchctl', args, { encoding: 'utf-8' });
  return { status: r.status ?? 1, stdout: r.stdout ?? '' };
};

export const defaultSleep: Sleep = (ms) => new Promise(r => setTimeout(r, ms));

/** True when `launchctl print <target>` succeeds, i.e. the job is still loaded. */
export function launchdJobLoaded(run: LaunchctlRun, target: string): boolean {
  return run(['print', target]).status === 0;
}

/**
 * The job's pid when its top-level state is running, else null. Only the
 * one-tab-indented lines belong to the job itself; deeper lines describe
 * endpoints and sub-objects.
 */
export function launchdJobPid(run: LaunchctlRun, target: string): number | null {
  const r = run(['print', target]);
  if (r.status !== 0) return null;
  if (!/^\tstate = running$/m.test(r.stdout)) return null;
  const m = /^\tpid = (\d+)$/m.exec(r.stdout);
  return m ? Number(m[1]) : null;
}

/** Wait until a booted-out job is gone. Returns false when it is still loaded at the deadline. */
export async function waitForBootoutComplete(
  run: LaunchctlRun, target: string, opts: { timeoutMs: number; pollMs: number; sleep: Sleep },
): Promise<boolean> {
  for (let waited = 0; ; waited += opts.pollMs) {
    if (!launchdJobLoaded(run, target)) return true;
    if (waited >= opts.timeoutMs) return false;
    await opts.sleep(opts.pollMs);
  }
}

async function waitForPid(
  run: LaunchctlRun, target: string, opts: { timeoutMs: number; pollMs: number; sleep: Sleep },
): Promise<number | null> {
  for (let waited = 0; ; waited += opts.pollMs) {
    const pid = launchdJobPid(run, target);
    if (pid !== null) return pid;
    if (waited >= opts.timeoutMs) return null;
    await opts.sleep(opts.pollMs);
  }
}

export interface ConfirmResult { running: boolean; pid: number | null; kicked: boolean }

/**
 * Confirm the job runs after a bootstrap. If it has no running pid within the
 * window, start it once with a plain `kickstart` (no -k: nothing is running to
 * kill) and look again.
 */
export async function confirmLaunchdRunning(
  run: LaunchctlRun, target: string, opts: { timeoutMs: number; pollMs: number; sleep: Sleep },
): Promise<ConfirmResult> {
  const first = await waitForPid(run, target, opts);
  if (first !== null) return { running: true, pid: first, kicked: false };
  run(['kickstart', target]);
  const second = await waitForPid(run, target, opts);
  return { running: second !== null, pid: second, kicked: true };
}
