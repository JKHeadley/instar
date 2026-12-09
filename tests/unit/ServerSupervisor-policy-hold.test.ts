/**
 * threadline-machine-local-pairing-policy, enforcement item 6 — the supervisor's restore and spawn.
 *
 * On a RESTRICTED host (the single definition, read from the policy module's `isHostRestricted`):
 *   - an empty active slot beside a `shadow-install.previous` that does not declare the
 *     `machine-local-pairing-policy` capability is NOT promoted, the server is NOT spawned, a
 *     security-class incident is raised (event `policyHold` + a durable log line), and the
 *     lifeline stays up;
 *   - the same check runs before EVERY spawn, so a restart after an earlier promotion of an older
 *     build holds instead of starting it;
 *   - a predecessor that carries the capability is restored normally.
 * An unrestricted host restores and spawns exactly as today.
 *
 * Hosts are made restricted with REAL host files in a temp state dir. tmux is never run:
 * `execFileSync` is mocked, and the test asserts whether `tmux new-session` was requested.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { ServerSupervisor, type PairingPolicyHoldIncident } from '../../src/lifeline/ServerSupervisor.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { enforcePairingPolicy, setReplicationCatchUpRequired, isHostRestricted, pairingPolicyPaths } from '../../src/threadline/MachineLocalPairingPolicy.js';

const execFileSyncMock = vi.hoisted(() => vi.fn(() => '' as unknown as Buffer));

vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  return { ...actual, execFileSync: execFileSyncMock };
});

const CAP = 'machine-local-pairing-policy';
const GEN = '0123456789abcdef0123456789abcdef';

let dir: string;
let supervisors: any[] = [];

function makeSupervisor(opts: { policyHoldRecheckMs?: number } = {}): any {
  const s: any = new ServerSupervisor({
    projectDir: dir,
    projectName: 'policy-hold-test',
    port: 59997,
    stateDir: dir,
    ...(opts.policyHoldRecheckMs ? { policyHoldRecheckMs: opts.policyHoldRecheckMs } : {}),
  });
  s.tmuxPath = 'tmux';
  s.startHealthChecks = vi.fn();
  s.preflightSelfHeal = vi.fn();
  s.isServerSessionAlive = vi.fn().mockReturnValue(false);
  supervisors.push(s);
  return s;
}

function writePolicyFile(): void {
  const machine = path.join(dir, 'machine');
  fs.mkdirSync(machine, { recursive: true });
  fs.writeFileSync(pairingPolicyPaths(dir).policy, JSON.stringify({
    schema: 1, pairing: 'refuse', relay: 'never-acquire', reason: 't', setAt: new Date().toISOString(),
  }));
}

function writeRequiredMarker(): void {
  const machine = path.join(dir, 'machine');
  fs.mkdirSync(machine, { recursive: true });
  fs.writeFileSync(path.join(machine, 'threadline-pairing-policy.required'), JSON.stringify({
    schema: 1, generation: GEN, enrolledAt: new Date().toISOString(), by: 't',
  }));
}

/**
 * A real committed unenrollment that still carries the catch-up flag, built through the engine
 * (latch, flag committed, then the documented unenroll), so the hold is reached through the
 * catch-up path and not through an invalid observation.
 */
function writeUnenrolledObservationWithCatchUp(): void {
  const machine = path.join(dir, 'machine');
  fs.mkdirSync(machine, { recursive: true });
  fs.writeFileSync(path.join(machine, 'threadline-pairing-policy.json'), JSON.stringify({ schema: 1, pairing: 'allow', relay: 'allow', reason: 't', setAt: new Date().toISOString() }));
  writeRequiredMarker();
  expect(enforcePairingPolicy(dir).source).not.toBe('invalid');
  expect(setReplicationCatchUpRequired(dir, { mainCursor: 1, revocationCursor: 1 }).ok).toBe(true);
  SafeFsExecutor.safeUnlinkSync(pairingPolicyPaths(dir).marker, { operation: 'tests/unit/ServerSupervisor-policy-hold.test.ts' });
  fs.writeFileSync(pairingPolicyPaths(dir).unenroll, JSON.stringify({ schema: 1, generation: GEN, at: new Date().toISOString(), by: 't', goId: 'GO-T' }));
  const r = enforcePairingPolicy(dir);
  expect(r.problem ?? null).toBeNull(); // a valid state, not an invalid or forged one
  expect(isHostRestricted(dir)).toBe(true); // restricted only because the catch-up flag survives
}

function seedBuild(root: string, version: string, capable: boolean): string {
  const instar = path.join(root, 'node_modules', 'instar');
  fs.mkdirSync(path.join(instar, 'dist'), { recursive: true });
  const pkg: Record<string, unknown> = { name: 'instar', version };
  if (capable) pkg.instar = { capabilities: [CAP] };
  fs.writeFileSync(path.join(instar, 'package.json'), JSON.stringify(pkg));
  fs.writeFileSync(path.join(instar, 'dist', 'cli.js'), '// fixture');
  return path.join(instar, 'dist', 'cli.js');
}

const active = () => path.join(dir, 'shadow-install');
const previous = () => path.join(dir, 'shadow-install.previous');

function newSessionCalls(): string[][] {
  return (execFileSyncMock.mock.calls as unknown as unknown[][])
    .filter((c) => Array.isArray(c[1]) && (c[1] as string[])[0] === 'new-session')
    .map((c) => c[1] as string[]);
}

function holdIncidents(): PairingPolicyHoldIncident[] {
  const p = path.join(dir, 'logs', 'pairing-policy-hold.jsonl');
  if (!fs.existsSync(p)) return [];
  return fs.readFileSync(p, 'utf-8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'supervisor-policy-hold-')));
  fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
  execFileSyncMock.mockClear();
  supervisors = [];
});

afterEach(() => {
  for (const s of supervisors) s.stopPolicyHoldTimer?.();
  vi.useRealTimers();
  vi.restoreAllMocks();
  try {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/ServerSupervisor-policy-hold.test.ts:cleanup' });
  } catch { /* ignore */ }
});

describe('ServerSupervisor — restore on a restricted host', () => {
  it('empty active slot + incapable predecessor (enrolled host): no promotion, no spawn, a security incident, lifeline up', () => {
    writePolicyFile();
    writeRequiredMarker();
    seedBuild(previous(), '1.3.2200', false);
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    const s = makeSupervisor();
    const events: PairingPolicyHoldIncident[] = [];
    s.on('policyHold', (i: PairingPolicyHoldIncident) => events.push(i));

    expect(s.spawnServer()).toBe(false);

    expect(fs.existsSync(active())).toBe(false);
    expect(fs.existsSync(path.join(previous(), 'node_modules', 'instar', 'package.json'))).toBe(true);
    expect(newSessionCalls()).toEqual([]);
    expect(s.preflightSelfHeal).not.toHaveBeenCalled(); // no automatic reinstall behind the hold
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ severity: 'security', kind: 'machine-pairing-policy-hold', stage: 'restore', buildVersion: '1.3.2200' });
    expect(events[0].message).toMatch(/held stopped/);
    expect(s.getPolicyHold()).toMatchObject({ stage: 'restore' });
    expect(holdIncidents()).toHaveLength(1);
    expect(exit).not.toHaveBeenCalled();
  });

  it('a predecessor carrying the capability is restored and spawned normally', () => {
    writePolicyFile();
    writeRequiredMarker();
    seedBuild(previous(), '1.3.2400', true);
    const s = makeSupervisor();

    expect(s.spawnServer()).toBe(true);

    expect(fs.existsSync(previous())).toBe(false);
    expect(fs.existsSync(path.join(active(), 'node_modules', 'instar', 'dist', 'cli.js'))).toBe(true);
    const calls = newSessionCalls();
    expect(calls).toHaveLength(1);
    expect(calls[0][calls[0].length - 1]).toContain(path.join(active(), 'node_modules', 'instar', 'dist', 'cli.js'));
    expect(s.getPolicyHold()).toBeNull();
    expect(holdIncidents()).toEqual([]);
  });

  it('an unrestricted host restores an incapable predecessor exactly as today', () => {
    seedBuild(previous(), '1.3.2200', false);
    const s = makeSupervisor();

    expect(s.spawnServer()).toBe(true);

    expect(fs.existsSync(previous())).toBe(false);
    expect(fs.existsSync(active())).toBe(true);
    expect(newSessionCalls()).toHaveLength(1);
    expect(s.preflightSelfHeal).toHaveBeenCalledTimes(1);
    expect(s.getPolicyHold()).toBeNull();
    expect(fs.existsSync(path.join(dir, 'machine'))).toBe(false);
  });

  it('a policy-only host (refusing policy file, no enrollment marker) holds instead of restoring', () => {
    writePolicyFile();
    seedBuild(previous(), '1.3.2200', false);
    const s = makeSupervisor();

    expect(s.spawnServer()).toBe(false);

    expect(fs.existsSync(active())).toBe(false);
    expect(fs.existsSync(previous())).toBe(true);
    expect(newSessionCalls()).toEqual([]);
    expect(s.getPolicyHold()).toMatchObject({ stage: 'restore' });
  });

  it('an unenrolled host whose catch-up flag is still set holds instead of restoring', () => {
    writeUnenrolledObservationWithCatchUp();
    seedBuild(previous(), '1.3.2200', false);
    const s = makeSupervisor();

    expect(s.spawnServer()).toBe(false);

    expect(fs.existsSync(active())).toBe(false);
    expect(newSessionCalls()).toEqual([]);
    expect(s.getPolicyHold()).not.toBeNull();
  });
});

describe('ServerSupervisor — before every spawn on a restricted host', () => {
  it('a restart after an earlier promotion of an older build holds instead of spawning it (relay env forced on)', () => {
    writePolicyFile();
    writeRequiredMarker();
    seedBuild(active(), '1.3.2200', false); // the older build was already promoted before the crash
    const prevEnv = process.env.THREADLINE_RELAY_ENABLED;
    process.env.THREADLINE_RELAY_ENABLED = 'true';
    try {
      const s = makeSupervisor();
      const events: PairingPolicyHoldIncident[] = [];
      s.on('policyHold', (i: PairingPolicyHoldIncident) => events.push(i));

      expect(s.spawnServer()).toBe(false);

      expect(newSessionCalls()).toEqual([]);
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({ severity: 'security', stage: 'spawn', buildVersion: '1.3.2200' });
      expect(events[0].buildPackageJson).toBe(path.join(active(), 'node_modules', 'instar', 'package.json'));
    } finally {
      if (prevEnv === undefined) delete process.env.THREADLINE_RELAY_ENABLED;
      else process.env.THREADLINE_RELAY_ENABLED = prevEnv;
    }
  });

  it('a capable active build spawns on a restricted host', () => {
    writePolicyFile();
    seedBuild(active(), '1.3.2400', true);
    const s = makeSupervisor();
    expect(s.spawnServer()).toBe(true);
    expect(newSessionCalls()).toHaveLength(1);
  });

  it('an incapable active build spawns on an unrestricted host, as today', () => {
    seedBuild(active(), '1.3.2200', false);
    const s = makeSupervisor();
    expect(s.spawnServer()).toBe(true);
    expect(newSessionCalls()).toHaveLength(1);
  });

  it('an unreadable build package.json counts as lacking the capability (fail-closed)', () => {
    writePolicyFile();
    seedBuild(active(), '1.3.2400', true);
    fs.writeFileSync(path.join(active(), 'node_modules', 'instar', 'package.json'), '{not json');
    const s = makeSupervisor();
    expect(s.spawnServer()).toBe(false);
    expect(newSessionCalls()).toEqual([]);
    expect(s.getPolicyHold()).toMatchObject({ stage: 'spawn', buildVersion: null });
  });
});

describe('ServerSupervisor — while held', () => {
  it('repeated attempts raise the incident once, and the restart ladder stays out of it', () => {
    writePolicyFile();
    seedBuild(active(), '1.3.2200', false);
    const s = makeSupervisor();
    const events: unknown[] = [];
    s.on('policyHold', (i: unknown) => events.push(i));

    s.spawnServer();
    s.spawnServer();
    s.spawnServer();
    const attemptsBefore = s.restartAttempts;
    s.handleUnhealthy();

    expect(events).toHaveLength(1);
    expect(holdIncidents()).toHaveLength(1);
    expect(s.restartAttempts).toBe(attemptsBefore);
    expect(newSessionCalls()).toEqual([]);
  });

  it('the hold lifts by itself once a capable build is installed, and the server is spawned', async () => {
    vi.useFakeTimers();
    writePolicyFile();
    seedBuild(previous(), '1.3.2200', false);
    const s = makeSupervisor({ policyHoldRecheckMs: 1_000 });
    const cleared = vi.fn();
    s.on('policyHoldCleared', cleared);

    expect(s.spawnServer()).toBe(false);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(newSessionCalls()).toEqual([]); // still held: nothing changed on disk

    // Recovery from the host shell: a capability-carrying build lands in the active slot.
    seedBuild(active(), '1.3.2400', true);
    await vi.advanceTimersByTimeAsync(1_000);

    expect(newSessionCalls()).toHaveLength(1);
    expect(s.getPolicyHold()).toBeNull();
    expect(cleared).toHaveBeenCalledTimes(1);
  });

  it('detach() ends the hold re-check timer', async () => {
    vi.useFakeTimers();
    writePolicyFile();
    seedBuild(active(), '1.3.2200', false);
    const s = makeSupervisor({ policyHoldRecheckMs: 1_000 });
    expect(s.spawnServer()).toBe(false);
    expect(s.policyHoldTimer).not.toBeNull();
    s.detach();
    expect(s.policyHoldTimer).toBeNull();
  });
});
