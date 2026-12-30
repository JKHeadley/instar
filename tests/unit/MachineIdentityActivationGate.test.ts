import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as gate from '../../src/core/MachineIdentityActivationGate.js';
import { evaluateMachineIdentityActivation } from '../../src/core/MachineIdentityActivationGate.js';
import { hasFreshMachineIdentityActivationProof, recordMachineIdentityActivationProof } from '../../src/core/MachineIdentityActivationGate.js';
import type { MachineCapacity } from '../../src/core/types.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

type Round = { over: () => boolean; waiting: Map<string, string>; step: (name: string) => void };
const { waitForActivationAtStart, createActivationRounds } = gate as unknown as {
  createActivationRounds: (limitMs?: number) => (run: (round: Round) => Promise<void>) => Promise<void>;
  waitForActivationAtStart: (activation: Promise<unknown>, onLateError: (err: unknown) => void, waitMs?: number) => Promise<boolean>;
};

const modes = {
  'identityReannounce.enabled': 'live' as const,
  'observedEndpoints.enabled': 'dry-run' as const,
  'recoveryKeyEscrow.enabled': 'live' as const,
};
const NOW = 1_800_000_000_000;
const peer = (overrides: Partial<MachineCapacity> = {}): MachineCapacity => ({
  machineId: 'peer', online: true, sessions: 0, maxSessions: 1, availableSlots: 1,
  loadAvg: 0, memoryPressure: 'normal', routerReceivedAt: new Date().toISOString(),
  coherenceAdvertReceivedAt: new Date(NOW - 1000).toISOString(),
  coherenceAdvert: {
    instarVersion: '1.3.1217', protocolVersion: 1, manifestHash: 'a'.repeat(64),
    guard: 'dry-run', beatSeq: 1, flags: { ...modes },
  },
  ...overrides,
} as MachineCapacity);

describe('MachineIdentityActivationGate', () => {
  it('permits dry-run without peer evidence', () => {
    expect(evaluateMachineIdentityActivation({
      selfMachineId: 'self', capacities: [peer({ coherenceAdvert: undefined })],
      localModes: { ...modes, 'identityReannounce.enabled': 'dry-run', 'recoveryKeyEscrow.enabled': 'dry-run' },
    })).toEqual({ allowed: true, evidence: [] });
  });
  it('permits live only when every online peer has the accept route and exact modes', () => {
    expect(evaluateMachineIdentityActivation({ selfMachineId: 'self', capacities: [peer()], localModes: modes, now: NOW })).toMatchObject({ allowed: true, evidence: [{ machineId: 'peer' }] });
    expect(evaluateMachineIdentityActivation({ selfMachineId: 'self', capacities: [peer({ coherenceAdvert: undefined })], localModes: modes })).toMatchObject({ allowed: false });
    expect(evaluateMachineIdentityActivation({
      selfMachineId: 'self', capacities: [peer({ coherenceAdvert: { ...peer().coherenceAdvert!, instarVersion: '1.3.1216' } })], localModes: modes,
    })).toMatchObject({ allowed: false });
    expect(evaluateMachineIdentityActivation({
      selfMachineId: 'self', capacities: [peer({ coherenceAdvert: { ...peer().coherenceAdvert!, flags: { ...modes, 'recoveryKeyEscrow.enabled': 'dry-run' } } })], localModes: modes,
    })).toMatchObject({ allowed: false });
  });
  it('requires authenticated fresh evidence for every registered peer selected by boot', () => {
    expect(evaluateMachineIdentityActivation({
      selfMachineId: 'self', capacities: [peer({ online: false, coherenceAdvert: undefined })],
      localModes: modes, requiredPeerMachineIds: ['peer'], now: NOW,
    })).toMatchObject({ allowed: false, reasons: ['peer:authenticated-presence-missing'] });
    expect(evaluateMachineIdentityActivation({
      selfMachineId: 'self', capacities: [peer({ coherenceAdvertReceivedAt: new Date(NOW - 120_001).toISOString() })],
      localModes: modes, requiredPeerMachineIds: ['peer'], now: NOW,
    })).toMatchObject({ allowed: false, reasons: ['peer:coherence-advert-stale'] });
  });
  it('persists an exact, expiring proof for the pre-coordinator recovery seam', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'identity-activation-'));
    try {
      const evidence = [{ machineId: 'peer', advertHash: 'a'.repeat(64), receivedAt: new Date(900).toISOString() }];
      recordMachineIdentityActivationProof(root, modes, evidence, 1000);
      expect(hasFreshMachineIdentityActivationProof(root, modes, ['peer'], 2000)).toBe(true);
      expect(hasFreshMachineIdentityActivationProof(root, { ...modes, 'recoveryKeyEscrow.enabled': 'dry-run' }, ['peer'], 2000)).toBe(false);
      expect(hasFreshMachineIdentityActivationProof(root, modes, [], 2000)).toBe(false);
      expect(hasFreshMachineIdentityActivationProof(root, modes, ['peer'], 1000 + 24 * 60 * 60_000 + 1)).toBe(false);
    } finally {
      SafeFsExecutor.safeRmSync(root, {
        recursive: true, force: true, operation: 'MachineIdentityActivationGate.test:cleanup',
      });
    }
  });
});

describe('the wait at the start of the server', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('a machine that never answers holds the start for a quarter of a second, not longer', async () => {
    const went = vi.fn();
    void waitForActivationAtStart(new Promise(() => {}), vi.fn()).then(went);
    await vi.advanceTimersByTimeAsync(249);
    expect(went).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(went).toHaveBeenCalledWith(false);
  });

  it('a quick answer ends the wait at once and leaves no timer behind', async () => {
    await expect(waitForActivationAtStart(Promise.resolve(), vi.fn())).resolves.toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('an error within the wait is thrown, a later one is handed over once', async () => {
    const late = vi.fn();
    const early = new Error('early');
    await expect(waitForActivationAtStart(Promise.reject(early), late)).rejects.toBe(early);
    expect(late).not.toHaveBeenCalled();
    let fail!: (err: Error) => void;
    const start = waitForActivationAtStart(new Promise((_resolve, reject) => { fail = reject; }), late);
    await vi.advanceTimersByTimeAsync(3_000);
    await expect(start).resolves.toBe(false);
    const error = new Error('late');
    fail(error);
    await vi.advanceTimersByTimeAsync(0);
    expect(late.mock.calls).toEqual([[error]]);
  });
});

describe('one round after the other, and none for ever', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('gives a round up after 120 seconds with one error, and its late end neither goes on nor stops the next round', async () => {
    expect(createActivationRounds, 'a round has an upper time').toBeTypeOf('function');
    const next = createActivationRounds();
    const done: string[] = [];
    const failed = vi.fn();
    let endOld!: () => void;
    const rounds: Round[] = [];
    const ends = (): boolean[] => rounds.map((round) => round.over());
    const old = async (round: Round): Promise<void> => {
      rounds.push(round);
      round.step('presence');
      round.waiting.set('m-far', 'journal');
      await new Promise<void>((resolve) => { endOld = resolve; });
      round.step('recovery-escrow');
      done.push('old');
    };
    void next(old).catch(failed);
    const joined = next(async () => { done.push('beside the first'); });
    await vi.advanceTimersByTimeAsync(119_999);
    expect(failed).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(failed.mock.calls.map(([err]) => (err as Error).message)).toEqual([
      'round given up after 120 s at step presence, still waiting for m-far (journal)',
    ]);
    await expect(joined).resolves.toBeUndefined();
    expect(ends()).toEqual([true]);

    let endNew!: () => void;
    const second = next(async (round) => { rounds.push(round); await new Promise<void>((resolve) => { endNew = resolve; }); done.push('second'); });
    endOld();
    await vi.advanceTimersByTimeAsync(0);
    // A slow step asks this before it writes: the old one may not any more, the newer one may.
    expect(ends()).toEqual([true, false]);
    const beside = next(async () => { done.push('beside the second'); });
    endNew();
    await Promise.all([second, beside]);
    expect(done).toEqual(['second']);
    expect(failed).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
