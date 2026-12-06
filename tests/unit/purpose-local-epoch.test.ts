/**
 * Project Momentum S11 §1: a machine with no lease coordinator uses a local epoch fence. Its records say `local: true`
 * and are never tied against, or compared number to number with, a lease epoch once the pool gains a real lease.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { tiedEpochs, highestEpochWins, effectiveEpoch, validatePurposeBody, PURPOSE_REVIEW_CAPABILITY } from '../../src/core/PurposeReviewRecords.js';
import { startPurposeReviewRuntime } from '../../src/server/purposeReviewServiceRuntime.js';
import { purposeReviewHub } from '../../src/server/purposeReviewRuntime.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';

const stops: Array<() => void> = [];
afterEach(() => { for (const s of stops.splice(0)) s(); purposeReviewHub.resetForTests(); });

describe('S11 local epochs never meet lease epochs', () => {
  it('a local claim is never part of a tie, and any lease-epoch record wins over a local one', () => {
    expect([...tiedEpochs([{ machineId: 'a', epoch: 1, local: true }, { machineId: 'b', epoch: 1 }])]).toEqual([]);
    expect([...tiedEpochs([{ machineId: 'a', epoch: 1 }, { machineId: 'b', epoch: 1 }])]).toEqual([1]);
    const rows = [{ k: 'p', leaseEpoch: 30, local: true, v: 'local-30' }, { k: 'p', leaseEpoch: 1, v: 'lease-1' }];
    expect(highestEpochWins(rows, (r) => r.k).get('p')?.v).toBe('lease-1');
    expect(effectiveEpoch({ leaseEpoch: 30, local: true })).toBeLessThan(effectiveEpoch({ leaseEpoch: 1 }));
    expect(highestEpochWins([{ k: 'p', leaseEpoch: 2, local: true, v: 'l2' }, { k: 'p', leaseEpoch: 3, local: true, v: 'l3' }], (r) => r.k).get('p')?.v).toBe('l3');
  });
  it('the validator keeps the local tag on records with an epoch', () => {
    expect(validatePurposeBody('lease-claim', { machineId: 'm', epoch: 3, at: 1, local: true }, 'm')).toMatchObject({ local: true });
    expect(validatePurposeBody('lease-claim', { machineId: 'm', epoch: 3, at: 1 }, 'm')).not.toHaveProperty('local');
  });

  it('a pool grows from no coordinator into a real lease: no ties, no re-runs, the daily mark never moves backwards', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 's11-local-epoch-'));
    const entries: MomentumUnionEntry[] = [];
    let seq = 0;
    const start = (self: string, lease: null | { epoch: number }) => {
      const emitter = { emit: (_s: string, _k: string, build: (h: unknown, origin: string) => Record<string, unknown> | null) => { const data = build({ physical: Date.now() + ++seq, logical: 0, node: self }, self); if (data) entries.push({ origin: self, data } as MomentumUnionEntry); return { outcome: data ? 'emitted' : 'dropped' }; } };
      const rt = startPurposeReviewRuntime({
        union: () => ({ complete: true, entries }), stateDir: path.join(dir, self), projectDir: dir, selfMachineId: self, repo: null,
        config: { timezone: 'America/Los_Angeles', projectMomentum: { enabled: true, purposeReview: { builtin: { enabled: true } } } },
        liveConfig: { get: <T,>(_p: string, f: T) => f }, momentumEnabled: () => true, holdsLease: () => true, emitter: emitter as never,
        poolAdverts: () => ({ machines: [{ machineId: self, stateSyncReceive: { [PURPOSE_REVIEW_CAPABILITY]: true } }], selfAdvertises: true }),
        gateFor: () => true, model: null, gh: null,
        cosLoop: () => ({ projectsSummary: () => [{ conversationKey: 'telegram:150870', title: 'Momentum' }] }),
        topicMemory: undefined, subscribeStop: null, stallStanding: () => false, scrub: (t) => t,
        server: {
          identity: () => ({ registryPath: path.join(dir, 'no-git', 'registry.json'), getSigningPublicKeyPem: () => null, getActiveMachines: () => [{ machineId: self }] }),
          ...(lease ? { lease: () => ({ holdsLease: () => true, currentEpoch: () => lease.epoch, currentLease: () => ({ holder: self, epoch: lease.epoch }), hasNoSharedMedium: () => true }) } : {}),
        },
      });
      stops.push(rt.stop);
      return rt;
    };
    // Three server starts with no coordinator: the local fence reaches epoch 3, and the daily slot runs once.
    for (let i = 0; i < 3; i++) { const rt = start('m-a', null); await rt.service.tick(); rt.stop(); }
    const localClaims = entries.filter((e) => e.data.recordType === 'lease-claim').map((e) => e.data.body as { epoch: number; local?: boolean });
    expect(localClaims.length).toBeGreaterThan(0);
    expect(localClaims.every((c) => c.local === true)).toBe(true);
    const daily = () => entries.filter((e) => e.data.recordType === 'purpose-slot' && (e.data.body as { kind?: string }).kind === 'daily' && (e.data.body as { state?: string }).state !== 'claimed');
    const dailyBefore = daily().length;
    const markBefore = Math.max(...daily().map((e) => Number((e.data.body as { windowEnd: number }).windowEnd)));
    // The pool gains a real coordinator: its epochs start at 1, below the local fence's numbers.
    const real = start('m-b', { epoch: 1 });
    await real.service.tick();
    const claims = entries.filter((e) => e.data.recordType === 'lease-claim').map((e) => e.data.body as { machineId: string; epoch: number; local?: boolean });
    expect(claims.some((c) => c.machineId === 'm-b' && c.epoch === 1 && c.local !== true)).toBe(true);
    expect([...tiedEpochs(claims)]).toEqual([]);
    expect(daily().length).toBe(dailyBefore); // the finished daily slot is not re-run
    expect(Math.max(...daily().map((e) => Number((e.data.body as { windowEnd: number }).windowEnd)))).toBeGreaterThanOrEqual(markBefore);
    expect(real.service.priorSlots(entries).lastDailyWindowEnd).toBe(markBefore);
  });
});
