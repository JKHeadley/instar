import { describe, it, expect } from 'vitest';
import {
  SingleMachineFailoverGapDetector,
  resolveSingleMachineFailoverGapConfig,
  guardStatusFor,
} from '../../src/monitoring/SingleMachineFailoverGapDetector.js';

// What the guard asks and says is held through its real wiring in singleMachineFailoverGapWiring.test.ts.
describe('SingleMachineFailoverGapDetector at its edges', () => {
  const never = (): never => { throw new Error('must not be reached'); };
  const deps = { dryRun: () => false, selfName: () => 'Alpha', selfAnswers: () => true, lockedLoginsStopAllWork: () => false, itemState: never, raiseAttention: never, closeAttention: never };

  it('reads and sends nothing while it is off', () => {
    const detector = new SingleMachineFailoverGapDetector({ ...deps, enabled: () => false, leads: never, readOthers: never });
    expect(detector.tick()).toEqual({ ran: false, mode: null, raised: false });
  });

  it('a late router acceptance cannot suppress a warning for a new gap', async () => {
    let now = 0;
    let ready = false;
    let accept!: (ok: boolean) => void;
    const pending = new Promise<boolean>(resolve => { accept = resolve; });
    let attempts = 0;
    const detector = new SingleMachineFailoverGapDetector({
      ...deps, enabled: () => true, leads: () => true,
      itemState: () => 'none', unsent: () => false, raiseAttention: () => undefined,
      readOthers: () => [{ machineId: 'peer', name: 'Beta', ready: ready ? 'yes' : 'no', reasons: [] }],
      ...{
        reader: () => ({ session: 'fixture-reader', machine: 'fixture-peer' }),
        sendLetter: () => { attempts++; return pending; },
      },
    }, () => now);
    detector.tick();
    now += 15 * 60_000;
    detector.tick();
    ready = true;
    detector.tick();
    accept(true);
    await pending;
    expect(detector.status()).toMatchObject({ letterAt: null });
    ready = false;
    detector.tick();
    now += 15 * 60_000;
    detector.tick();
    await pending;
    expect(attempts).toBe(2);
    expect(detector.status()).toMatchObject({ letterAt: new Date(now).toISOString() });
  });

  it('a failing read sends nothing and is counted', () => {
    const detector = new SingleMachineFailoverGapDetector({ ...deps, enabled: () => true, leads: () => true, readOthers: () => { throw new Error('registry read failed'); } });
    expect(detector.tick()).toEqual({ ran: true, mode: null, raised: false });
    expect(detector.status().counters.errors).toBe(1);
  });
});

describe('resolveSingleMachineFailoverGapConfig + guardStatusFor', () => {
  it('defers the enabled decision to the injected dev-agent gate, dryRun defaults TRUE', () => {
    const cfg = resolveSingleMachineFailoverGapConfig(undefined, (explicit) => explicit ?? true);
    expect(cfg).toEqual({ enabled: true, dryRun: true });
  });

  it('an explicit enabled:false wins over the gate (deny is honored)', () => {
    // Mirror resolveDevAgentGate semantics: explicit ?? gate.
    const cfg = resolveSingleMachineFailoverGapConfig({ enabled: false }, (explicit) => explicit ?? true);
    expect(cfg.enabled).toBe(false);
  });

  it('an explicit dryRun:false is honored (graduation off dry-run)', () => {
    const cfg = resolveSingleMachineFailoverGapConfig({ enabled: true, dryRun: false }, (e) => e ?? false);
    expect(cfg).toEqual({ enabled: true, dryRun: false });
  });

  it('guardStatusFor grades dark ▸ dry-run ▸ live', () => {
    expect(guardStatusFor({ enabled: false, dryRun: true })).toBe('dark');
    expect(guardStatusFor({ enabled: true, dryRun: true })).toBe('dry-run');
    expect(guardStatusFor({ enabled: true, dryRun: false })).toBe('live');
  });
});
