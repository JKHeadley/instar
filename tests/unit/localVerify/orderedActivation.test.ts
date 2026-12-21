import { HostTestRunnerSemaphore } from "../../../src/core/hostTestRunnerSemaphore.js";
import { mkdirSync, writeFileSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it, onTestFinished } from 'vitest';
import { createTempProject } from '../../helpers/setup.js';
import { installedOrderedTrial, orderedActivationCurrent } from '../../../src/localVerify/orderedActivation.js';

const a = { activationId: 'trial', coordinator: 'studio', machineId: 'm5', version: 1, startAt: 100,
  endAt: 3900100, leaseEpoch: 8, generation: 1, predecessors: 3 as const, localHelper: true,
  maxOpenings: 1, maxElapsedMs: 3900000, verifierVersion: 'vh3:' + 'a'.repeat(32), policyHash: 'f'.repeat(64) };
const p = { ...a, enabled: true, repairs: [], orderedPeerId: 'studio' };

function fixture() {
  const { dir, cleanup } = createTempProject();
  onTestFinished(cleanup);
  const location = join(dir, 'state', 'local-verify', 'ordered-credit');
  mkdirSync(location, { recursive: true, mode: 0o700 });
  const file = join(location, 'activation.json');
  const write = (patch: object = {}) => writeFileSync(file, JSON.stringify({ ...a, ...patch }), { mode: 0o600 });
  const read = () => installedOrderedTrial(dir, 'studio', a.verifierVersion, a.policyHash);
  return { location, file, write, read };
}

it('does not enroll a machine from a permission alone or from a substituted activation', () => {
  const { read, write, location } = fixture();
  writeFileSync(join(location, 'permission.json'), JSON.stringify(p));
  expect(read()).toBeUndefined();
  for (const patch of [{ version: 2 }, { coordinator: 'other' }, { machineId: 'studio' }, { policyHash: 'e'.repeat(64) },
    { verifierVersion: 'vh3:' + 'b'.repeat(32) }, { endAt: 3900099 }, { generation: 0 }, { maxOpenings: 2 },
    { maxElapsedMs: 3900001 }, { predecessors: 2 }, { localHelper: false }, { other: true }]) {
    write(patch);
    expect(read()).toBeUndefined();
  }
});
it('rechecks bounds, lease, pause, identity and the original grant on every use', () => {
  const { read, write, location } = fixture();
  write();
  const limits = read()!;
  expect(limits).toMatchObject({ activationId: 'trial', machineId: 'm5', localHelper: true, maxOpenings: 1 });
  expect(orderedActivationCurrent(location, limits, p, 100, 100)).toBe(true);
  expect(orderedActivationCurrent(location, limits, p, 3900099, 100)).toBe(true);
  for (const [now, start] of [[99, 100], [100, 99], [100, 101], [101, 101], [3900100, 100], [NaN, 100]])
    expect(orderedActivationCurrent(location, limits, p, now, start)).toBe(false);
  for (const delta of [{ leaseEpoch: 9 }, { activationId: 'changed' }, { generation: 2 }, { enabled: false },
    { repairs: [8] }, { orderedPeerId: 'rental' }, { machineId: 'other' }])
    expect(orderedActivationCurrent(location, limits, { ...p, ...delta }, 100, 100)).toBe(false);
  write({ endAt: 4000000 });
  expect(orderedActivationCurrent(location, limits, p, 100, 100)).toBe(false);
});
it('refuses an indirect activation and fences unresolved ownership without usable activation', () => {
  const { location, file, read } = fixture();
  writeFileSync(join(location, 'other.json'), JSON.stringify(a));
  symlinkSync('other.json', file);
  expect(read()).toBeUndefined();
  writeFileSync(join(location, 'reservation-1.json'), '{}');
  expect(read()?.maxOpenings).toBe(0);
});

it('requires an intact holder snapshot and a released suite row even after process exit', () => {
  const { location } = fixture();
  const host = new HostTestRunnerSemaphore({ env: { INSTAR_HOST_TEST_BASE_DIR: location }, pidAlive: () => false });
  const write = (rows: unknown[]) => host['writeHolders'](rows);
  expect(host.confirmedSuiteVacant()).toBe(false);
  write([]);
  expect(host.confirmedSuiteVacant()).toBe(true);
  write([{ lane: 'targeted', pid: 22, state: 'held' }]);
  expect(host.confirmedSuiteVacant()).toBe(true);
  write([{ lane: 'suite', pid: 23, state: 'held' }]);
  expect(host.confirmedSuiteVacant()).toBe(false);
  writeFileSync(host.paths.holders, JSON.stringify({ v: 1, holders: [] }));
  expect(host.confirmedSuiteVacant()).toBe(false);
  write([{}]);
  expect(host.confirmedSuiteVacant()).toBe(false);
});
