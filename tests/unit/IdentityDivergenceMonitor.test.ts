import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { detectIdentityDivergences, IdentityDivergenceMonitor } from '../../src/core/IdentityDivergenceMonitor.js';
import { GuardRegistry } from '../../src/monitoring/GuardRegistry.js';
import type { IdentityProjection } from '../../src/core/IdentityStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const roots: string[] = [];
afterEach(() => { for (const root of roots.splice(0)) SafeFsExecutor.safeRmSync(root, {
  recursive: true, force: true, operation: 'IdentityDivergenceMonitor.test:cleanup',
}); });

function projection(over: Partial<IdentityProjection> = {}): IdentityProjection {
  return {
    machineId: 'target', keyEpoch: 2, signingFingerprint: 'sign-a',
    recoveryEpoch: 1, recoveryFingerprint: 'recover-a', registryStatus: 'active', ...over,
  };
}

describe('IdentityDivergenceMonitor', () => {
  it('detects equal-epoch signing and recovery divergence but treats epoch lag as convergence', () => {
    expect(detectIdentityDivergences([
      { sourceMachineId: 'a', projections: [projection()] },
      { sourceMachineId: 'b', projections: [projection({ signingFingerprint: 'sign-b', recoveryFingerprint: 'recover-b' })] },
      { sourceMachineId: 'c', projections: [projection({ keyEpoch: 1, signingFingerprint: 'old' })] },
    ])).toEqual([
      expect.objectContaining({ kind: 'recovery', epoch: 1, fingerprints: ['recover-a', 'recover-b'] }),
      expect.objectContaining({ kind: 'signing', epoch: 2, fingerprints: ['sign-a', 'sign-b'] }),
    ]);
  });

  it('raises once per durable episode, clears, and raises again on recurrence', async () => {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'identity-divergence-'));
    roots.push(stateDir);
    let views = [
      { sourceMachineId: 'a', projections: [projection()] },
      { sourceMachineId: 'b', projections: [projection({ signingFingerprint: 'sign-b' })] },
    ];
    const raise = vi.fn();
    const monitor = new IdentityDivergenceMonitor({ stateDir, readViews: async () => views, raise });
    await monitor.tick();
    await monitor.tick();
    expect(raise).toHaveBeenCalledTimes(1);
    views = [{ sourceMachineId: 'a', projections: [projection()] }];
    expect(await monitor.tick()).toEqual([]);
    views = [
      { sourceMachineId: 'a', projections: [projection()] },
      { sourceMachineId: 'b', projections: [projection({ signingFingerprint: 'sign-b' })] },
    ];
    await monitor.tick();
    expect(raise).toHaveBeenCalledTimes(2);
  });

  it('says it compared nothing while no other machine could be read, and stops once one was', async () => {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'identity-divergence-'));
    roots.push(stateDir);
    let others = 4;
    let views = [{ sourceMachineId: 'a', projections: [projection()] }];
    const monitor = new IdentityDivergenceMonitor({ stateDir, readViews: async () => views, raise: vi.fn(), otherMachines: () => others });
    const registry = new GuardRegistry();
    registry.register('watch', () => monitor.guardStatus(true));
    const read = () => (registry.read('watch') as { status: Record<string, unknown> }).status;
    expect(read()).not.toHaveProperty('verdictUnknown'); // no check has run yet
    await monitor.tick();
    expect(read()).toMatchObject({ dryRun: true, verdictUnknown: true, verdictUnknownReason: 'compared with 0 of 4 other machines' });
    others = 0; // an agent with one machine has nothing to compare
    await monitor.tick();
    expect(read()).not.toHaveProperty('verdictUnknown');
    others = 4;
    await monitor.tick();
    expect(read()).toHaveProperty('verdictUnknown', true);
    views = [...views, { sourceMachineId: 'b', projections: [projection()] }];
    await monitor.tick();
    expect(read()).not.toHaveProperty('verdictUnknown');
  });
});

it('keeps the unread third machine visible beside a successful comparison', async () => {
  const { readIdentityPeer, comparisonViews } = await import('../../src/server/identityProjectionRead.js');
  const { generateSigningKeyPair, sign } = await import('../../src/core/MachineIdentity.js');
  const { identityProjectionBatchMessage } = await import('../../src/core/IdentityProjectionEnvelope.js');
  const local = generateSigningKeyPair();
  const rows = await Promise.all(['second', 'third'].map(machineId => {
    const remote = generateSigningKeyPair();
    return readIdentityPeer({
      peer: { machineId, url: 'https://comparison.invalid', kind: 'last-known-url' },
      extra: ['comparison.invalid'], self: 'local', signingKey: () => local.privateKey,
      peerKey: () => machineId === 'second' ? remote.publicKey : generateSigningKeyPair().publicKey,
      fetchImpl: async (_url, init) => {
        const { nonce } = JSON.parse(String(init?.body));
        const projections = [projection({ signingFingerprint: 'sign-b' })];
        return Response.json({ nonce, responderMachineId: machineId, projections,
          signature: sign(identityProjectionBatchMessage(nonce, machineId, projections), remote.privateKey) });
      },
    });
  }));
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'identity-divergence-'));
  roots.push(stateDir);
  const record = vi.fn();
  const monitor = new IdentityDivergenceMonitor({
    stateDir, record, raise: vi.fn(), otherMachines: () => 2,
    readViews: async unread => comparisonViews({ sourceMachineId: 'local', projections: [projection()] }, rows, unread),
  });
  await monitor.tick();
  expect(record).toHaveBeenCalledWith(expect.objectContaining({
    sourcesRead: 2, sources: ['local', 'second'], active: ['identity-divergence:signing:target:2'],
    unread: [{ machineId: 'third', status: 'signature-invalid' }],
  }));
  expect(monitor.guardStatus(true)).not.toHaveProperty('verdictUnknown');
});
