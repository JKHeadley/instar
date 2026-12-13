/** Wiring integrity: the check must sit on the real role event, behind the real conditions. */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const server = fs.readFileSync(path.join(process.cwd(), 'src/commands/server.ts'), 'utf-8');

describe('role restart wiring in server.ts', () => {
  const start = server.indexOf('const reconcileRole = (): void => {');
  const block = server.slice(start, start + 3400);
  it('subscribes to the role change', () => expect(start).toBeGreaterThan(-1));
  it('reads the role this process booted with, before the scheduler is built', () => {
    expect(start).toBeLessThan(server.indexOf('scheduler = new JobScheduler('));
    // The deferral controller is built between bootAwake and reconcileRole (lease-lapse-deferred-role-restart).
    expect(server.slice(start - 6000, start)).toContain('const bootAwake = coordinator.isAwake;');
  });
  it('losing the role pauses jobs at once, independent of any restart', () => {
    expect(block).toContain("coordinator.on('roleChange'");
    expect(block).toContain('scheduler?.pause()');
    expect(block).toContain('scheduler?.resume()');
  });
  it('only reconciles immediately if the role changed during publication', () => {
    expect(block).toMatch(/\.finally\(\(\) => \{\s*roleRestartInFlight = false;\s*if \(coordinator\.isAwake !== nowAwake\) reconcileRole\(\);/);
  });
  it('a throttled or failed restart is retried', () => expect(block).toMatch(/setInterval\(timedTick\('[^']+', \(\) => \{ reconcileRole\(\);[^\n]*\}\), 60_000\)/));
  it('follows every scheduler-enabled lease transition, independent of optional self-heal policy', () => {
    expect(block).toContain('applies: config.scheduler.enabled');
    expect(block).not.toContain('soloCaptainHold?.enabled');
    expect(block).not.toContain('preferredAwakeMachineId');
  });
  it('a waiting role restart is withdrawn when the role is back to its boot value', () => {
    expect(block).toMatch(/nowAwake === bootAwake\) \{[\s\S]*withdrawRoleRestart\(\{ stateDir: config\.stateDir \}\)[\s\S]*return;/);
    expect(block.indexOf('withdrawRoleRestart(')).toBeLessThan(block.indexOf('decideRoleRestart('));
  });
  it('asks for the restart only on the decision', () => expect(block).toMatch(/decision === 'restart'[\s\S]*requestRoleRestart/));
  it('lease-lapse-deferred-role-restart: the deferral controller runs first, before the same-as-boot branch', () => {
    const step = block.indexOf("roleRestartDeferral.step() === 'hold'");
    expect(step).toBeGreaterThan(-1);
    expect(step).toBeLessThan(block.indexOf('nowAwake === bootAwake'));
  });
  it('lease-lapse-deferred-role-restart: built before reconcileRole, attached to /health, never driven by leaseEpochChange', () => {
    const pre = server.slice(start - 6000, start);
    expect(pre).toContain('new RoleRestartDeferral({');
    expect(pre).toContain('coordinator.attachDeferredRoleRestartProvider(');
    expect(pre).toContain('ingressGate: deferralIngressGate');
    expect(server).not.toMatch(/on\('leaseEpochChange'[^\n]*reconcileRole/);
  });
  it('lease-lapse-deferred-role-restart: the attribution record sees the restart decision', () => {
    expect(block).toContain('leaseLapseRecorder?.noteRoleRestartDecision(decision)');
  });
});
