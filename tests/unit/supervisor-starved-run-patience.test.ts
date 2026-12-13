// safe-git-allow: test file — no git calls.

/**
 * The lifeline's force-restart cap while the box is CPU-starved AND a local-verify run is in
 * flight on this machine (11 Dec 2026). The Studio lead was starved by its own main verify;
 * the 30-check cap restarted the server about every 17 minutes, each restart cancelled the
 * run, and a full main verify needs 30 to 33 minutes, so the loop fed itself. While starved
 * with a run in flight the cap is 270 checks (45 min); otherwise it stays 30.
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ServerSupervisor, defaultLocalVerifyRunInFlight } from '../../src/lifeline/ServerSupervisor.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

function makeSup(loadRatio: number, runInFlight: () => boolean): any {
  const sup: any = new ServerSupervisor({
    projectDir: '/tmp/sup-test',
    projectName: 'sup-test',
    port: 59999,
    loadRatioProvider: () => loadRatio,
    localVerifyRunInFlight: runInFlight,
  });
  vi.spyOn(sup, 'handleUnhealthy').mockImplementation(() => {});
  vi.spyOn(sup, 'isServerSessionAlive').mockReturnValue(true);
  return sup;
}

function evalAt(sup: any, failures: number): void {
  sup.consecutiveFailures = failures;
  sup.evaluateUnhealthyServer();
}

describe('ServerSupervisor — starved AND a local-verify run in flight', () => {
  afterEach(() => vi.restoreAllMocks());

  it('keeps deferring from 31 through 269 checks while starved with a run in flight', () => {
    const sup = makeSup(2.0, () => true);
    for (const n of [30, 31, 90, 180, 269]) evalAt(sup, n);
    expect(sup.handleUnhealthy).not.toHaveBeenCalled();
  });

  it('restarts at 270 checks (45 min) even with a run in flight: a hung server still recovers', () => {
    const sup = makeSup(2.0, () => true);
    evalAt(sup, 270);
    expect(sup.handleUnhealthy).toHaveBeenCalledTimes(1);
  });

  it('starved but no run in flight: restarts at 30, unchanged', () => {
    const sup = makeSup(2.0, () => false);
    evalAt(sup, 29);
    expect(sup.handleUnhealthy).not.toHaveBeenCalled();
    evalAt(sup, 30);
    expect(sup.handleUnhealthy).toHaveBeenCalledTimes(1);
  });

  it('not starved: a run in flight buys nothing, restarts at the normal limit', () => {
    const sup = makeSup(0.5, () => true);
    evalAt(sup, 6);
    expect(sup.handleUnhealthy).toHaveBeenCalledTimes(1);
  });

  it('a throwing run check reads as no run (the 30-check cap)', () => {
    const sup = makeSup(2.0, () => { throw new Error('unreadable'); });
    evalAt(sup, 30);
    expect(sup.handleUnhealthy).toHaveBeenCalledTimes(1);
  });
});

describe('defaultLocalVerifyRunInFlight', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'supervisor-starved-run-patience.test:cleanup' });
  });
  function stateDirWith(content: string | null): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sup-run-inflight-'));
    dirs.push(dir);
    if (content !== null) {
      fs.mkdirSync(path.join(dir, 'state', 'local-verify'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'state', 'local-verify', 'inflight.json'), content);
    }
    return dir;
  }

  it('true when inflight.json names a live pid', () => {
    expect(defaultLocalVerifyRunInFlight(stateDirWith(JSON.stringify({ pr: 0, pid: process.pid })))()).toBe(true);
  });
  it('false with no file, no state dir, a bad pid or unparseable JSON', () => {
    expect(defaultLocalVerifyRunInFlight(stateDirWith(null))()).toBe(false);
    expect(defaultLocalVerifyRunInFlight(null)()).toBe(false);
    expect(defaultLocalVerifyRunInFlight(stateDirWith(JSON.stringify({ pid: null })))()).toBe(false);
    expect(defaultLocalVerifyRunInFlight(stateDirWith('{not json'))()).toBe(false);
  });
  it('false when the recorded pid is dead', () => {
    // A pid far above any live one on a dev box; kill(pid, 0) throws ESRCH.
    expect(defaultLocalVerifyRunInFlight(stateDirWith(JSON.stringify({ pid: 2_000_000_000 })))()).toBe(false);
  });
});
