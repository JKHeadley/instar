/** Removing a machine names the machines whose registry entry has it as the source, and changes nothing about them. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MachineIdentityManager, type KnownMachine } from '../../src/core/MachineIdentity.js';
import type { MachineIdentity } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

let dir: string;
vi.mock('../../src/core/Config.js', async (original) => ({
  ...(await original<typeof import('../../src/core/Config.js')>()),
  loadConfig: () => ({ stateDir: dir, projectName: 'test' }),
}));
const { removeMachine } = await import('../../src/commands/machine.js');

const machine = (name: string): MachineIdentity => ({
  machineId: `m_${name}`, name, platform: 'test', signingPublicKey: `sign-${name}`, encryptionPublicKey: `enc-${name}`,
  createdAt: '2026-12-01T00:00:00.000Z', capabilities: ['sessions'],
});
const row = (name: string): KnownMachine => ({ identity: machine(name) });

let mgr: MachineIdentityManager;
let lines: string[];
beforeEach(async () => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'machine-remove-')));
  mgr = new MachineIdentityManager(dir);
  await mgr.generateIdentity({ name: 'here' });
  for (const name of ['laptop', 'mini']) { mgr.storeRemoteIdentity(machine(name)); mgr.registerMachine(machine(name)); }
  lines = [];
  vi.spyOn(console, 'log').mockImplementation((...args) => { lines.push(args.join(' ')); });
});
afterEach(() => {
  vi.restoreAllMocks();
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'machine-remove-names-learned.test:cleanup' });
});
const status = (name: string) => mgr.loadRegistry().machines[`m_${name}`].status;
const said = () => lines.join('\n');

describe('removing a machine', () => {
  it('names the machines the registry lists it as the source of, and leaves them as they are', async () => {
    mgr.learnMachines([row('studio'), row('server')], 'm_laptop');
    mgr.learnMachines([row('other')], 'm_mini');
    await removeMachine('laptop', {});
    expect(status('laptop')).toBe('revoked');
    expect(said()).toContain('The registry lists "laptop" as their source');
    expect(said()).toContain('m_studio');
    expect(said()).toContain('m_server');
    expect(said()).not.toContain('m_other');
    expect(said()).not.toContain('m_mini');
    for (const name of ['studio', 'server', 'other', 'mini']) expect(status(name)).toBe('active');
  });

  it('says nothing more when none came from it, or the ones that did are removed already', async () => {
    mgr.learnMachines([row('studio')], 'm_laptop');
    mgr.revokeMachine('m_studio', 'm_here', 'test');
    await removeMachine('laptop', {});
    await removeMachine('mini', {});
    expect(said()).not.toContain('as their source');
  });

  it('keeps the first source: a later list and a new registration change nothing', () => {
    mgr.learnMachines([row('studio')], 'm_laptop');
    mgr.learnMachines([row('studio'), row('mini')], 'm_other');
    mgr.registerMachine(machine('studio'));
    expect(mgr.loadRegistry().machines.m_studio.learnedFrom).toBe('m_laptop');
    expect(mgr.loadRegistry().machines.m_mini.learnedFrom).toBeUndefined();
  });
});
