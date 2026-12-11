/**
 * Real elapsed time, the production enrollment decision: a non-development agent with NO
 * Telegram and native app conversations on resolves its lease renewal dependencies exactly as
 * server boot does (`leaseRenewalDependencies(config)` → `enrollLeaseRenewalDependency`), and
 * after the 60-second lease window the real coordinator still holds the lease at epoch 1 — so
 * the app conversation service's ownership check (`holdsLease`) admits a message.
 */
import { describe, it } from 'vitest';
import { originLeaseDependencyFixture } from '../helpers/originLeaseDependency.js';
import { leaseRenewalDependencies } from '../../src/server/leaseRenewalDependencies.js';
import type { InstarConfig } from '../../src/core/types.js';

// The two cases each wait out the real 65-second lease window. They share no state (each fixture has
// its own temp root, identity, store and coordinator, and nothing here mocks or fakes a process-wide
// timer), so they run side by side: both still wait the full real window, the file just stops
// waiting for it twice. Each case closes its own lease when it finishes, so one case's cleanup can
// never close the other's lease mid-wait.

describe('Telegram-free app agent keeps its serving lease (real timers)', () => {
  it.concurrent('holds the lease past the lease window at an unchanged epoch', async ({ expect, onTestFinished }) => {
    const config = { messaging: [], mobilePairing: { enabled: true, native: { enabled: true } } } as unknown as InstarConfig;
    const deps = leaseRenewalDependencies(config);
    expect(deps).toEqual(['app-conversations']);
    const lease = await originLeaseDependencyFixture({ dependency: deps[0] });
    onTestFinished(() => lease.close(), 30_000);
    expect(lease.config.developmentAgent).toBeUndefined();
    expect(lease.config.multiMachine.leaseSelfHeal.resilientRenew.enabled).toBeUndefined();
    await new Promise((resolve) => setTimeout(resolve, 65_000));
    expect(lease.coordinator.holdsLease()).toBe(true);
    expect(lease.lc.currentEpoch()).toBe(1);
  }, 90_000);

  it.concurrent('a standby built with no surface, takeover switch on, keeps what it took at an unchanged epoch', async ({ expect, onTestFinished }) => {
    const config = { messaging: [], multiMachine: { leaseSelfHeal: { soloCaptainHold: { enabled: true } } } } as unknown as InstarConfig;
    const deps = leaseRenewalDependencies(config);
    expect(deps).toEqual(['takeover-survivor']);
    const lease = await originLeaseDependencyFixture({ dependency: deps[0] });
    onTestFinished(() => lease.close(), 30_000);
    expect(lease.config.developmentAgent).toBeUndefined();
    expect(lease.config.multiMachine.leaseSelfHeal.resilientRenew.enabled).toBeUndefined();
    await new Promise((resolve) => setTimeout(resolve, 65_000));
    expect(lease.coordinator.holdsLease()).toBe(true);
    expect(lease.lc.currentEpoch()).toBe(1);
  }, 90_000);
});
