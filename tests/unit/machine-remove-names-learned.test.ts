/** Removing a machine names the machines known here only through it: they are paused until the owner answers on the dashboard. */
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
  loadConfig: () => ({ stateDir: dir, projectDir: dir, projectName: 'test' }),
}));
const { removeMachine, startPairing } = await import('../../src/commands/machine.js');
const { PairingSessionStore } = await import('../../src/core/PairingSessionStore.js');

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

describe('pairing a machine that may replace an old one', () => {
  /** Runs `instar pair`; the running server names `leaseHolder`, without one no server answers. True when it refused and ended. */
  const pair = async (replaces?: string, leaseHolder?: string): Promise<boolean> => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      if (!leaseHolder) throw new Error('no server');
      return { ok: true, json: async () => ({ multiMachine: { syncStatus: { leaseHolder } } }) };
    }));
    vi.spyOn(process, 'exit').mockImplementation(() => { throw new Error('ended'); });
    try {
      await startPairing({ replaces });
      return false;
    } catch (err) {
      if ((err as Error).message === 'ended') return true;
      throw err;
    } finally { vi.unstubAllGlobals(); }
  };
  const stored = () => new PairingSessionStore(dir).load();

  it('asks with full ids, says which ones are alive, and removes nothing without an answer', async () => {
    await pair(undefined, 'm_mini');
    expect(said()).toContain('Does the new machine replace one of these?');
    expect(said()).toContain('laptop (m_laptop), this one is running now');
    expect(said()).toContain('mini (m_mini), this one leads now');
    expect(stored()).not.toHaveProperty('replaces');
    expect(status('laptop')).toBe('active');
  });

  it('keeps the answer with the code and removes nothing before the new machine has joined', async () => {
    await pair('m_laptop');
    expect(said()).toContain('The new machine replaces laptop (m_laptop)');
    expect(stored()?.replaces).toMatchObject({ machineId: 'm_laptop', signingPublicKey: 'sign-laptop', passOn: false });
    expect(status('laptop')).toBe('active');
    // What the owner is told and what the code allows come from one reading of who leads.
    const own = mgr.loadIdentity();
    mgr.registerMachine(own, 'awake'); // what the list says is no reading: with no server the leader is unknown
    await pair('m_laptop');
    expect(said()).toContain('Which machine leads is not known right now');
    expect(stored()?.replaces?.passOn).toBe(false);
    await pair('m_laptop', own.machineId);
    expect(said()).toContain('This machine leads, so the others follow');
    expect(stored()?.replaces?.passOn).toBe(true);
  });

  it('takes a full id only, never a name, itself or a removed one, and gives no code then', async () => {
    mgr.revokeMachine('m_mini', 'm_here', 'test');
    for (const [id, words] of [['laptop', 'Use the full id'], [mgr.loadIdentity().machineId, 'this machine itself'], ['m_mini', 'already removed']]) {
      expect(await pair(id)).toBe(true);
      expect(said()).toContain(words);
    }
    expect(stored()).toBeNull();
  });
});

describe('removing a machine', () => {
  it('names and pauses the machines only known through it, leaves the others, and sends the owner to the dashboard', async () => {
    mgr.learnMachines([row('studio'), row('server')], 'm_laptop');
    mgr.learnMachines([row('other')], 'm_mini');
    await removeMachine('laptop', {});
    expect(status('laptop')).toBe('revoked');
    expect(said()).toContain('were only known here through "laptop", so they are paused now');
    expect(said()).toContain('m_studio');
    expect(said()).toContain('m_server');
    expect(said()).not.toContain('m_other');
    expect(said()).not.toContain('m_mini');
    expect(['studio', 'server', 'other', 'mini'].map(status)).toEqual(['pending', 'pending', 'active', 'active']);
    // No command releases one: the answer needs the owner's PIN, on the dashboard.
    expect(said()).toContain('answers Keep or Remove for each on the Machines page');
    expect(said()).not.toContain('instar machines');
  });

  it('says nothing more when none came from it, or the ones that did are removed already', async () => {
    mgr.learnMachines([row('studio')], 'm_laptop');
    mgr.revokeMachine('m_studio', 'm_here', 'test');
    await removeMachine('laptop', {});
    await removeMachine('mini', {});
    expect(said()).not.toContain('paused');
  });

  it('keeps the first source: a later list and a new registration change nothing', () => {
    mgr.learnMachines([row('studio')], 'm_laptop');
    mgr.learnMachines([row('studio'), row('mini')], 'm_other');
    mgr.registerMachine(machine('studio'));
    expect(mgr.loadRegistry().machines.m_studio.learnedFrom).toBe('m_laptop');
    expect(mgr.loadRegistry().machines.m_mini.learnedFrom).toBeUndefined();
  });
});
