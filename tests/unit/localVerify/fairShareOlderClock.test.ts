// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Fair share reads the same clock as the 3-hour suspect check: the older of the pool clock
 * (moved by any green main, a peer's included) and this machine's own-verify clock (SEC-113
 * D2.2: only its own main verify moves that one). On 10 Dec 2026 a peer's green reset the pool
 * clock, fair share never called main due, and the Studio's own clock reached 3 h: main went
 * suspect for 72 minutes while both runners tested PRs.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { LocalVerifyService, decideStart, MAIN_FAIR_SHARE_MS, type FairShareState, type LocalVerifyServiceSeams } from '../../../src/localVerify/LocalVerifyService.js';

const MIN = 60_000;
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'fairShareOlderClock.test.ts' }); });

function service(peerOnly: boolean) {
  const stateDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvfair-')));
  dirs.push(stateDir);
  fs.mkdirSync(path.join(stateDir, 'state', 'local-verify'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'state', 'local-verify', 'main-health.json'), JSON.stringify({
    v: 1, machineId: 'm1', state: 'healthy', redHead: null, lastGreenHead: null, reason: 'green', updatedAt: '2026-10-21T00:00:00.000Z',
  }));
  const t = Date.parse('2026-12-10T09:37:00.000Z');
  const seams = {
    prView: async () => null, isPrOpen: async () => true,
    spawnRun: () => ({ pid: 1, exited: new Promise(() => {}) }),
    isGroupAlive: () => false, killGroup: () => {}, readProcessArgs: async () => null,
    foreignSuiteHolders: () => [], isAncestor: async () => false, signal: () => {}, clearSignal: () => {},
    now: () => t, setTimer: () => {},
  } as unknown as LocalVerifyServiceSeams;
  const svc = new LocalVerifyService({
    repo: 'JKHeadley/instar', stateDir, agentHome: '/agents/echo', expectedGhLogin: 'EchoOfDawn', operatorGhLogin: 'JKHeadley',
    verifierVersion: '1.0.0', nodePath: '/usr/bin/node', mainEntry: '/opt/x/runVerifyMain.js',
    remoteUrl: 'https://github.com/JKHeadley/instar.git', machineId: 'm1', nodeVersion: 'v24',
    protectedList: ['.github/'], baseEnv: { PATH: '/usr/bin' }, nice: false, ...(peerOnly ? { peerOnly: true } : {}),
  }, seams);
  const inner = svc as unknown as { mainObs: { oldestUnverifiedAt: number | null }; trust(): { notLocallyVerifiedAt: number | null }; fairShareState(): FairShareState };
  return { now: t, inner };
}

describe('fair share reads the older of the two unverified clocks', () => {
  it("a peer's green that reset the pool clock does not hide this machine's own 3-hour-old clock: main is due", () => {
    const { now, inner } = service(false);
    inner.mainObs.oldestUnverifiedAt = now - 78 * MIN; // pool clock: reset by the M5's green
    inner.trust().notLocallyVerifiedAt = now - 180 * MIN; // own clock: the Studio's last own green was 3 h ago
    const fs1 = inner.fairShareState();
    expect(fs1.oldestUnverifiedMainAt).toBe(now - 180 * MIN);
    const queue = [{}, { kind: 'main' as const }];
    expect(decideStart({ foreignHolders: 0, queue, now, fairShare: fs1 })).toEqual({ kind: 'start', index: 1 });
    // Before: the pool clock alone (78 min < 90 min) let the PR go first.
    expect(78 * MIN).toBeLessThan(MAIN_FAIR_SHARE_MS);
    expect(decideStart({ foreignHolders: 0, queue, now, fairShare: { ...fs1, oldestUnverifiedMainAt: now - 78 * MIN } })).toEqual({ kind: 'start', index: 0 });
  });

  it('when the own clock is the younger one, or on a peer-only machine, the pool clock decides as before', () => {
    const a = service(false);
    a.inner.mainObs.oldestUnverifiedAt = a.now - 100 * MIN;
    a.inner.trust().notLocallyVerifiedAt = a.now - 20 * MIN;
    expect(a.inner.fairShareState().oldestUnverifiedMainAt).toBe(a.now - 100 * MIN);
    const b = service(true);
    b.inner.mainObs.oldestUnverifiedAt = b.now - 30 * MIN;
    expect(b.inner.fairShareState().oldestUnverifiedMainAt).toBe(b.now - 30 * MIN);
  });
});
