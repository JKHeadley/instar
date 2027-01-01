/**
 * Wiring integrity: the server-boot mesh block must construct a real
 * PeerPresencePuller and actually START it (one immediate pass + a recurring
 * timer), feeding the SIGNED /mesh/rpc `session-status` call into the pool
 * registry's recordHeartbeat. Without this, the credential-less standby never
 * appears online and the placement engine refuses to transfer to it — the exact
 * gap the live-transfer proof surfaced on real hardware (laptop ↔ mini).
 *
 * These assertions pin the wiring against src/commands/server.ts source so a
 * future refactor can't silently drop the puller or leave it constructed-but-
 * never-pulled (the "constructed but inert" failure the Testing Integrity
 * Standard calls out for dependency-injected components).
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('server-boot wiring: PeerPresencePuller (HTTP presence transport)', () => {
  const src = fs.readFileSync(path.join(process.cwd(), 'src/commands/server.ts'), 'utf-8');

  it('imports + constructs a real PeerPresencePuller in the mesh block', () => {
    expect(src).toContain("import('../core/PeerPresencePuller.js')");
    expect(src).toContain('new presenceMod.PeerPresencePuller(');
  });

  it('feeds the SIGNED session-status call into recordHeartbeat (not a no-op)', () => {
    const ctorIdx = src.indexOf('new presenceMod.PeerPresencePuller(');
    expect(ctorIdx).toBeGreaterThan(0);
    const block = src.slice(ctorIdx, ctorIdx + 900);
    // fetchPeerCapacity must issue the read-class session-status command...
    expect(block).toContain("{ type: 'session-status' }");
    expect(block).toContain('meshClient.send(');
    // ...and the record path must delegate to the real pool registry.
    expect(block).toContain('machinePoolRegistry?.recordHeartbeat({ ...obs, fullCapacityReport: true })');
  });

  it('actually STARTS it: an immediate pullOnce() + a recurring unref-ed timer', () => {
    // Identity-mutating modes gate the presence pull through authenticated
    // pool coherence before any recovery runtime can go live. The wrapper
    // still calls pullOnce(), and the boot waits for it once, for a short time only.
    expect(src).toContain('await activationGateMod.waitForActivationAtStart(reconcileIdentityActivation(), activationFailedLater)');
    expect(src).not.toContain('await reconcileIdentityActivation()');
    const reconcileIdx = src.indexOf('const reconcileIdentityActivation = ()');
    expect(reconcileIdx).toBeGreaterThan(0);
    expect(src.slice(reconcileIdx, reconcileIdx + 900)).toContain('await peerPresencePuller.pullOnce(round)');
    // A pull that never ends must not keep the next ones away: each round has an upper time.
    expect(src).toContain('const runIdentityActivationRound = activationGateMod.createActivationRounds();');
    expect(src.slice(reconcileIdx, reconcileIdx + 200)).toContain('return runIdentityActivationRound(async (round) => {');
    expect(src).toContain("await peerPresencePuller.pullOnce(round); round.step('verdict');");
    // The recurring tick is a named callback (peerPresenceTick) — see mesh-coherence-live-
    // state-honesty Fix (b), which appends the live-coherence recheck to it — so the timer
    // is registered with the named fn and the pull lives inside that fn.
    const tickIdx = src.indexOf('const peerPresenceTick = ()');
    expect(tickIdx).toBeGreaterThan(0);
    const tickBlock = src.slice(tickIdx, tickIdx + 200);
    expect(tickBlock).toContain('reconcileIdentityActivation()');
    const timerIdx = src.indexOf("const peerPresenceTimer = setInterval(timedTick('server:peerPresenceTick', peerPresenceTick)");
    expect(timerIdx).toBeGreaterThan(0);
    const block = src.slice(timerIdx, timerIdx + 200);
    expect(block).toContain('peerPresenceTimer.unref');
  });

  it('resolves each peer URL via the shared multi-rope peerUrl helper', () => {
    const ctorIdx = src.indexOf('new presenceMod.PeerPresencePuller(');
    const block = src.slice(ctorIdx, ctorIdx + 900);
    expect(block).toContain('peerUrl(m.machineId)');
    expect(block).toContain('selfMachineId: meshSelfId');
  });

  it('uses the shared multi-rope resolver for pool-scope fanout too', () => {
    const resolverIdx = src.indexOf('_resolvePeerUrls = () =>');
    expect(resolverIdx).toBeGreaterThan(0);
    const block = src.slice(resolverIdx, resolverIdx + 600);
    // Names the shared resolver itself, not the `peerUrl` wrapper it used to go
    // through: the wrapper collapsed every admissible rope to one URL, which is
    // the defect the selection-aware resolver fixes. Asserting the resolver by
    // name is strictly stronger — a regression back to the lossy wrapper fails
    // here instead of passing.
    expect(block).toContain('resolveMeshPeerPreferredSelection(');
    expect(block).toContain('meshResolver');
    expect(block).not.toContain('!!m.entry.lastKnownUrl');
    expect(block).not.toContain('url: m.entry.lastKnownUrl');
  });
});
