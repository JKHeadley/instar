/**
 * G1 zombie self-relinquish — no poll truth source ⇒ no judgement.
 *
 * REGRESSION THIS LOCKS IN: the lifeline only writes lifeline-poll-active.json while
 * pollFollowsLease is on (and an agent with no Telegram lifeline never writes it).
 * The evaluator used to read an absent file as "poll loop wedged" and, at
 * dryRun:false, relinquish after three ticks — on every holder in turn, so the
 * lease churned machine to machine with nobody serving. Both sides of the boundary
 * are covered: no truth source ⇒ skip; a present truth source ⇒ evaluated as before.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { MultiMachineCoordinator } from '../../src/core/MultiMachineCoordinator.js';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { writePollActive } from '../../src/core/pollIntent.js';

function seedIdentity(stateDir: string, machineId: string) {
  const identity = {
    machineId,
    signingPublicKey: 'k1',
    encryptionPublicKey: 'k2',
    name: 'machine-a',
    platform: 'test',
    createdAt: new Date().toISOString(),
    capabilities: ['sessions'],
  };
  fs.mkdirSync(path.join(stateDir, 'machine'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'machine', 'identity.json'), JSON.stringify(identity));
  return identity;
}

function makeHolder(dir: string, pollFollowsLease: { enabled: boolean }) {
  const machineId = `m_${crypto.randomBytes(8).toString('hex')}`;
  const identity = seedIdentity(dir, machineId);
  new MachineIdentityManager(dir).registerMachine(identity as any, 'awake');
  const coord = new MultiMachineCoordinator(new StateManager(dir), {
    stateDir: dir,
    multiMachine: {
      pollFollowsLease: { ...pollFollowsLease, dryRun: true },
      zombieRelinquish: { enabled: true, dryRun: true },
    } as any,
  });
  coord.start();
  const c = coord as any;
  c._role = 'awake';
  c.leaseCoordinator = { holdsLease: () => true, currentEpoch: () => 7 };
  return coord;
}

describe('MultiMachineCoordinator G1 — no poll truth source', () => {
  let dir: string;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mmc-g1-truth-')); });
  afterEach(() => {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'zombieRelinquishTruthSource:afterEach' });
  });

  it('skips (never judges wedged) when pollFollowsLease is off, even with a stale file present', async () => {
    writePollActive(dir, false);
    const coord = makeHolder(dir, { enabled: false });
    const r = await coord.evaluateZombieRelinquish(performance.now(), new Date().toISOString());
    expect(r.skipped).toBe('no-poll-truth-source');
    expect(r.relinquished).toBeUndefined();
    coord.stop();
  });

  it('skips when the lifeline has never written lifeline-poll-active.json', async () => {
    const coord = makeHolder(dir, { enabled: true });
    const r = await coord.evaluateZombieRelinquish(performance.now(), new Date().toISOString());
    expect(r.skipped).toBe('no-poll-truth-source');
    coord.stop();
  });

  it('does NOT take the new skip when the truth file exists and pollFollowsLease is on', async () => {
    writePollActive(dir, true);
    const coord = makeHolder(dir, { enabled: true });
    const r = await coord.evaluateZombieRelinquish(performance.now(), new Date().toISOString());
    expect(r.skipped).not.toBe('no-poll-truth-source');
    coord.stop();
  });
});
