/** Removing a machine makes the ones known here only through it wait for the owner, and nothing else can undo that. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MachineIdentityManager } from '../../src/core/MachineIdentity.js';
import { registryMembership } from '../../src/core/PinShare.js';
import { mergeRegistry } from '../../src/core/mergeRegistry.js';
import type { MachineIdentity, MachineRegistry } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const machine = (name: string): MachineIdentity => ({
  machineId: `m_${name}`, name, platform: 'test', signingPublicKey: `sign-${name}`, encryptionPublicKey: `enc-${name}`,
  createdAt: '2026-12-01T00:00:00.000Z', capabilities: ['sessions'],
});
let dir: string;
let here: MachineIdentityManager;
const file = () => path.join(dir, 'machines', 'registry.json');
const proof = () => path.join(dir, 'state', 'identity-epochs.json');
const raw = () => JSON.parse(fs.readFileSync(file(), 'utf8')) as MachineRegistry;
const pair = (name: string) => { here.storeRemoteIdentity(machine(name)); here.registerMachine(machine(name)); };
const learn = (name: string, from: string) => expect(here.learnMachines([{ identity: machine(name) }], `m_${from}`)).toHaveLength(1);
const remove = (name: string, as?: 'removal' | 'replacement') => here.revokeMachine(`m_${name}`, 'm_here', 'test', as);
const status = (name: string) => new MachineIdentityManager(dir).loadRegistry().machines[`m_${name}`].status;
const asked = (name: string) => here.waitingMachines().find((m) => m.machineId === `m_${name}`)!;
const waiting = () => here.waitingMachines().map((m) => `${m.entry.name}<${m.removed.machineId.slice(2)}`).sort();

/** Another machine removed "barn"; this one hears of it by a merge of the lists only. */
const mergedRemoval = () => {
  const theirs = raw();
  Object.assign(theirs.machines.m_barn, { status: 'revoked', revokedAt: '2026-12-30T00:00:00.000Z', removedAs: 'removal' });
  fs.writeFileSync(file(), JSON.stringify(mergeRegistry(raw(), theirs)));
};
const barnAgain = (n: number) => {
  here.storeRemoteIdentity({ ...machine('barn'), signingPublicKey: `sign-barn-${n + 1}`, encryptionPublicKey: `enc-barn-${n + 1}`, keyEpoch: n }, { clearRevocation: true });
  here.registerMachine(machine('barn'));
};

beforeEach(async () => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'held-machines-')));
  here = new MachineIdentityManager(dir);
  await here.generateIdentity({ name: 'here' });
  pair('barn');
});
afterEach(() => { vi.useRealTimers(); SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'held-machines.test:cleanup' }); });

describe('a removed machine and what was only known through it', () => {
  it('holds a chain of three in the same write, and leaves others alone', () => {
    learn('pond', 'barn'); learn('mill', 'pond'); learn('shed', 'mill'); pair('gate');
    remove('barn');
    expect(['pond', 'mill', 'shed'].map((n) => raw().machines[`m_${n}`].status)).toEqual(['pending', 'pending', 'pending']);
    expect(waiting()).toEqual(['mill<barn', 'pond<barn', 'shed<barn']);
    expect(status('gate')).toBe('active');
    expect(here.isMachineActive('m_pond')).toBe(false);
    // A waiting machine keeps its part of the PIN guesses: leaving it out could only raise the others' parts.
    expect(registryMembership(here)()?.members).toEqual(expect.arrayContaining(['m_gate', 'm_mill', 'm_pond', 'm_shed']));
    expect(here.knownMachines().map((m) => m.identity.machineId)).toEqual(['m_gate']);
  });

  it('holds nothing at a swap, and nothing for a machine removed before this was kept', () => {
    learn('pond', 'barn');
    remove('barn', 'replacement');
    expect(status('pond')).toBe('active');
    expect(waiting()).toEqual([]);
    const registry = raw();
    delete registry.machines.m_barn.removedAs;
    fs.writeFileSync(file(), JSON.stringify(registry));
    expect(status('pond')).toBe('active');
    expect(asked('pond')).toMatchObject({ held: false, removed: { machineId: 'm_barn' } });
    expect(here.answerWaiting('keep', asked('pond'))).toBe(true);
    expect(waiting()).toEqual([]);
  });

  it('names everything that rests on a machine removed before this was kept, up to one paired here, and pauses none', () => {
    learn('pond', 'barn'); learn('mill', 'pond'); learn('shed', 'mill'); learn('dock', 'shed'); pair('shed');
    remove('barn');
    const registry = raw();
    delete registry.machines.m_barn.removedAs;
    for (const name of ['pond', 'mill']) { registry.machines[`m_${name}`].status = 'active'; delete registry.machines[`m_${name}`].heldFor; }
    fs.writeFileSync(file(), JSON.stringify(registry));
    const epochs = JSON.parse(fs.readFileSync(proof(), 'utf8'));
    for (const name of ['pond', 'mill']) delete epochs.machines[`m_${name}`].heldFor;
    fs.writeFileSync(proof(), JSON.stringify(epochs));
    expect(here.waitingMachines().map((m) => [m.machineId, m.held, m.removed.machineId])).toEqual([['m_pond', false, 'm_barn'], ['m_mill', false, 'm_barn']]);
    expect(['pond', 'mill', 'shed', 'dock'].map(status)).toEqual(['active', 'active', 'active', 'active']);
  });

  it('leaves a machine that was also paired here directly', () => {
    learn('pond', 'barn'); pair('pond');
    remove('barn');
    expect(status('pond')).toBe('active');
  });

  it('takes no word of another machine as proof of a pairing here', () => {
    learn('pond', 'barn');
    const registry = raw();
    registry.machines.m_pond.lastPairedAt = '2026-12-30T00:00:00.000Z';
    fs.writeFileSync(file(), JSON.stringify(registry));
    remove('barn');
    expect(status('pond')).toBe('pending');
  });

  it('never holds this machine itself, also when a merged list names a source for it', () => {
    const own = here.loadIdentity().machineId;
    learn('pond', 'barn');
    const registry = raw();
    registry.machines[own].learnedFrom = 'm_barn';
    fs.writeFileSync(file(), JSON.stringify(registry));
    remove('barn');
    expect(new MachineIdentityManager(dir).loadRegistry().machines[own].status).toBe('active');
    expect(status('pond')).toBe('pending');
  });
});

describe('what cannot undo a hold', () => {
  it('an older active view, merged from either side, and a restart', () => {
    learn('pond', 'barn');
    const before = raw();
    before.machines.m_pond.lastSeen = '2027-01-01T00:00:00.000Z';
    remove('barn');
    for (const merged of [mergeRegistry(raw(), before), mergeRegistry(before, raw())]) {
      fs.writeFileSync(file(), JSON.stringify(merged));
      expect(status('pond')).toBe('pending');
    }
  });

  it('a removal that arrives by a merge holds here too', () => {
    learn('pond', 'barn');
    mergedRemoval();
    expect(status('pond')).toBe('pending');
  });

  it('a later swap of the one in between, when the removal came by a merge', () => {
    learn('pond', 'barn'); learn('mill', 'pond');
    mergedRemoval();
    remove('pond', 'replacement');
    expect(status('mill')).toBe('pending');
  });

  it('pairing the removed machine again answers nothing about the others', () => {
    learn('pond', 'barn');
    const old = raw();
    remove('barn');
    barnAgain(1);
    expect([status('barn'), status('pond')]).toEqual(['active', 'pending']);
    fs.writeFileSync(file(), JSON.stringify(mergeRegistry(raw(), old)));
    expect(status('pond')).toBe('pending');
  });

  it('a damaged proof file', () => {
    learn('pond', 'barn'); remove('barn');
    fs.writeFileSync(proof(), '{');
    expect(status('pond')).toBe('pending');
  });
});

describe('the owner answers', () => {
  it('keeps one, also against an older view of the hold', () => {
    learn('pond', 'barn'); learn('mill', 'pond'); remove('barn');
    const held = raw();
    expect(here.answerWaiting('keep', asked('mill'))).toBe(true);
    expect([status('mill'), status('pond')]).toEqual(['active', 'pending']);
    expect(here.answerWaiting('keep', asked('pond'))).toBe(true);
    fs.writeFileSync(file(), JSON.stringify(held));
    expect([status('mill'), status('pond')]).toEqual(['active', 'active']);
    expect(waiting()).toEqual([]);
  });

  it.each(['the answer', 'a pairing here'])('for the one in the middle only: %s leaves the one behind it waiting, also after a merge and a restart', (by) => {
    learn('pond', 'barn'); learn('mill', 'pond');
    mergedRemoval();
    if (by === 'the answer') expect(here.answerWaiting('keep', asked('pond'))).toBe(true);
    else pair('pond');
    expect([status('pond'), status('mill')]).toEqual(['active', 'pending']);
    expect(waiting()).toEqual(['mill<barn']);
  });

  it('to another removal, another key, or a machine that does not wait: nothing changes', () => {
    learn('pond', 'barn'); remove('barn');
    const shown = asked('pond');
    for (const answer of ['keep', 'remove'] as const) {
      expect(here.answerWaiting(answer, { ...shown, removed: { ...shown.removed, revokedAt: '2020-01-01T00:00:00.000Z' } })).toBe(false);
      expect(here.answerWaiting(answer, { ...shown, removed: { machineId: 'm_gate' } })).toBe(false);
      expect(here.answerWaiting(answer, { ...shown, signingKey: 'another' })).toBe(false);
      expect(here.answerWaiting(answer, { ...shown, machineId: 'm_barn' })).toBe(false);
    }
    expect(status('pond')).toBe('pending');
  });

  it.each(['missing', 'without a key', 'of another machine'])('never while its key cannot be read (identity %s), and again once it can', (how) => {
    learn('pond', 'barn'); remove('barn');
    const shown = asked('pond');
    const identity = path.join(dir, 'machines', 'm_pond', 'identity.json');
    const good = fs.readFileSync(identity, 'utf8');
    if (how === 'missing') fs.renameSync(identity, `${identity}.away`);
    else fs.writeFileSync(identity, JSON.stringify({ ...JSON.parse(good), ...(how === 'without a key' ? { signingPublicKey: undefined } : { machineId: 'm_gate' }) }));
    const unread = asked('pond');
    expect(unread.signingKey).toBeNull();
    const before = raw();
    for (const answer of ['keep', 'remove'] as const) {
      for (const signingKey of [shown.signingKey, null, 'unknown']) expect(here.answerWaiting(answer, { ...unread, signingKey })).toBe(false);
    }
    expect(raw()).toEqual(before);
    expect(status('pond')).toBe('pending');
    fs.writeFileSync(identity, good);
    expect(here.answerWaiting('keep', asked('pond'))).toBe(true);
    expect(status('pond')).toBe('active');
  });

  it('too late to remove, after it was kept or paired here in the meantime', () => {
    learn('pond', 'barn'); learn('mill', 'barn'); remove('barn');
    const [pond, mill] = [asked('pond'), asked('mill')];
    here.answerWaiting('keep', pond);
    pair('mill');
    expect([here.answerWaiting('remove', pond), here.answerWaiting('remove', mill)]).toEqual([false, false]);
    expect([status('pond'), status('mill')]).toEqual(['active', 'active']);
  });

  it('counts for the removal it was shown for, also after that machine was paired and removed again', () => {
    learn('pond', 'barn'); remove('barn');
    const shown = asked('pond');
    barnAgain(1);
    expect(asked('pond').removed.revokedAt).toBe(shown.removed.revokedAt);
    learn('mill', 'barn');
    vi.setSystemTime(Date.now() + 60_000);
    remove('barn');
    expect(asked('pond').removed.revokedAt).toBe(shown.removed.revokedAt);
    expect(here.answerWaiting('remove', { ...asked('mill'), removed: shown.removed })).toBe(false);
    expect(here.answerWaiting('keep', shown)).toBe(true);
    expect(status('pond')).toBe('active');
  });

  it('removes one, and a real pairing here ends the wait', () => {
    learn('pond', 'barn'); learn('mill', 'barn'); remove('barn');
    expect(here.answerWaiting('remove', asked('pond'))).toBe(true);
    pair('mill');
    expect([status('pond'), status('mill')]).toEqual(['revoked', 'active']);
    expect(waiting()).toEqual([]);
  });
});
