import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const source = fs.readFileSync(path.join(process.cwd(), 'src', 'commands', 'server.ts'), 'utf8');

describe('machine self-assertion production wiring integrity', () => {
  it('places the fail-closed recovery barrier before coordinator startup', () => {
    const barrier = source.indexOf('enforceMachineIdentityBootRecovery({');
    const coordinator = source.indexOf('new MultiMachineCoordinator(');
    expect(barrier).toBeGreaterThan(0);
    expect(coordinator).toBeGreaterThan(barrier);
  });

  it('re-evaluates activation on the recurring authenticated presence tick', () => {
    expect(source).toContain('activateMachineIdentityAfterAuthenticatedPull({');
    expect(source).toMatch(/const reconcileIdentityActivation = \(\): Promise<void>[\s\S]*?activateMachineIdentityAfterAuthenticatedPull\([\s\S]*?const peerPresenceTick = \(\): void => \{\s*void reconcileIdentityActivation\(\)/);
  });

  it('a step of a round that was given up commits nothing late, and the timers of their own stay as they are', () => {
    // Each check stands between the slow part of a step and the first thing it would write.
    expect(source).toMatch(/if \(!candidate \|\| over\?\.\(\)\) return false;\s*if \(!identityRecoveryBearerAuthority\.confirm\(channelRoot, candidate\)\)/);
    expect(source).toMatch(/if \(over\?\.\(\)\) return false;\s*if \(identityRecoveryBearerToken && identityRecoveryBearerToken !== configuredToken\) \{\s*liveConfig\.set\(/);
    expect(source).toMatch(/await import\('\.\.\/core\/SecretStore\.js'\);\s*if \(recoveryEscrowInitialized \|\| over\?\.\(\)\) return;/);
    expect(source).toMatch(/await import\('\.\.\/core\/IdentityReannounceClaimant\.js'\);\s*if \(over\?\.\(\)\) return;/);
    expect(source).toMatch(/await identityAckPropagation\?\.tick\(\);\s*if \(over\?\.\(\)\) return;\s*await reconcileIdentityRootPropagation\(\);/);
    // Only the round hands its end over.
    expect(source.match(/\(round\.over\)/g)).toHaveLength(4);
    expect(source).toContain('return tryEstablishIdentityRecoveryBearer();');
  });

  it('writes a held activation only when its reasons change', () => {
    const line = 'live activation held by pool coherence gate';
    expect(source.split(line)).toHaveLength(2);
    expect(source).toMatch(/if \(held !== identityActivationHeldText\) console\.warn\(`\[identity-recovery\] live activation held by pool coherence gate: \$\{held\}`\);\s*identityActivationHeldText = held;/);
    expect(source).toMatch(/return;\s*\}\s*identityActivationHeldText = '';/);
  });

  it('starts pinned-continuity recovery before the first held activation pull', () => {
    const bootstrap = source.indexOf('identityReannounceClaimant.openContinuityRecovery()');
    const activation = source.indexOf('waitForActivationAtStart(reconcileIdentityActivation()');
    expect(bootstrap).toBeGreaterThan(0);
    expect(activation).toBeGreaterThan(bootstrap);
    expect(source).toContain('resolveContinuityBootstrapBearer({');
    expect(source).toContain('configuredBearerToken: config.multiMachine?.identityReannounce?.sharedBearerToken');
    expect(source).toContain('machineRecoveryKey?.has(meshSelfId, own.recoveryPublicKey)');
    expect(source).not.toMatch(/openContinuityRecovery\(\);\s*await identityReannounceClaimant\.tick\(\)/);
    expect(source).toMatch(/openContinuityRecovery\(\);[\s\S]*?void identityReannounceClaimant\.tick\(\)/);
  });

  it('uses the crash-tested rotation transaction and fences ACK propagation', () => {
    expect(source).toContain('executeRecoveryRootRotationTransaction({');
    expect(source).toContain('assertIdentityAckPropagationSettled(identityAckPropagation)');
    expect(source).toContain('operator recovery-signing root does not match the pinned local identity');
    expect(source).toContain('machineRecoveryKey.has(_meshSelfId, issuer.recoveryPublicKey)');
    const ackStart = source.indexOf('identityRotationAcknowledge: reannounceEnabled ? async');
    const mint = source.indexOf('const delegations = mintOperatorGrants(', ackStart);
    const acknowledge = source.indexOf('identityStore.acknowledge(machineId, keyEpoch)', mint);
    expect(mint).toBeGreaterThan(ackStart);
    expect(acknowledge).toBeGreaterThan(mint);
  });

  it('retires the completed old-root journal before deleting retained authority', () => {
    const retire = source.indexOf('identityRootPropagation.retireCompleted(job.id)');
    const finalize = source.indexOf('machineRecoveryKey?.finalizeRotationPropagation(', retire);
    expect(retire).toBeGreaterThan(0);
    expect(finalize).toBeGreaterThan(retire);
  });

  it('reconciles authenticated registry revocations before driving or blocking root rotation', () => {
    expect(source).toMatch(/const tickIdentityRootPropagation = async \(\) => \{[\s\S]*?reconcileRevokedPeers\(revokedIdentityPeerIds\(\)\)[\s\S]*?identityRootPropagation\.tick\(\)/);
    expect(source).toMatch(/identityRecoveryRotate: escrowEnabled \? async \(\) => \{[\s\S]*?await tickIdentityRootPropagation\(\)[\s\S]*?const unfinished = identityRootPropagation\.status\(\)/);
  });
});
