import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { wireParallelDev } from '../../src/core/ParallelDevWiring.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import { WorktreeKeyVault } from '../../src/core/WorktreeKeyVault.js';
import { RemediationKeyVault } from '../../src/remediation/RemediationKeyVault.js';

const fake = vi.hoisted(() => ({
  items: new Map<string, string>(), events: [] as string[],
  refuse: false, refuseSecond: false, mismatch: false, readFailure: 0, missingFirst: false,
}));

vi.mock('node:child_process', async (original) => ({
  ...await original<typeof import('node:child_process')>(),
  execFileSync(command: string, args: string[]) {
    if (command !== 'security' && command !== '/usr/bin/security') throw new Error('Unexpected executable');
    if (args[0] === 'list-keychains') return '';
    if (args[0] === 'default-keychain') return `"${process.execPath}"`;
    const id = args[args.indexOf('-a') + 1];
    const fail = (status: number | null): never => {
      throw Object.assign(new Error('Private command arguments'), { status });
    };
    switch (args[0]) {
      case 'find-generic-password':
        if (!args.includes('-w')) {
          if (!fake.items.has(id)) return fail(44);
          return `keychain: "${process.execPath}"`;
        }
        fake.events.push('read');
        if (fake.readFailure) {
          const status = fake.readFailure;
          if (status < 0) fake.readFailure = 0;
          return fail(status < 0 ? null : status);
        }
        if (fake.missingFirst && fake.events.length === 1) return fail(44);
        if (!fake.items.has(id)) return fail(44);
        return fake.mismatch ? 'different' : fake.items.get(id);
      case 'delete-generic-password':
        fake.events.push('delete');
        fake.items.delete(id);
        return '';
      case 'add-generic-password':
        if (args.at(-1) !== process.execPath) return fail(36);
        fake.events.push('write');
        if (fake.refuseSecond && fake.items.size === 1) return fail(36);
        if (fake.refuse || (fake.items.has(id) && !args.includes('-U'))) return fail(36);
        fake.items.set(id, args[args.indexOf('-w') + 1]);
        return '';
      default: throw new Error('Unexpected command');
    }
  },
}));

const platform = Object.getOwnPropertyDescriptor(process, 'platform')!;
beforeEach(() => {
  Object.defineProperty(process, 'platform', { ...platform, value: 'darwin' });
  fake.items.clear();
  fake.events.length = 0;
  fake.readFailure = 0;
  fake.refuseSecond = fake.refuse = fake.mismatch = fake.missingFirst = false;
});
afterEach(() => { Object.defineProperty(process, 'platform', platform); });

async function open(kind: string) {
  if (kind === 'worktree') {
    const vault = new WorktreeKeyVault({ stateDir: '.', forceBackend: 'keychain' });
    const material = await vault.loadOrInit();
    return () => vault.importKeyMaterial({ ...material, hmacKey: Buffer.alloc(32, 7) });
  }
  const vault = await RemediationKeyVault.forStateDir('.', { forceBackend: 'os-keychain' });
  return () => vault.rotateInstallNonce();
}

for (const kind of ['worktree', 'remediation']) {
  describe(kind, () => {
    it(`${kind} initializes a genuinely empty vault once`, async () => {
      await open(kind);
      expect(fake.items.size).toBeGreaterThan(1);
      fake.events.length = 0;
      await open(kind);
      expect(fake.events.every(event => event === 'read')).toBe(true);
    });
    it(`${kind} keeps the old entry when the update is refused`, async () => {
      const update = await open(kind);
      const before = new Map(fake.items);
      fake.events.length = 0;
      fake.refuse = true;
      const error = await update().then(() => '', (e: Error) => e.message);
      expect(fake.events).toEqual(['write']);
      expect([...before].every(([id, item]) => fake.items.get(id) === item)).toBe(true);
      expect(error).toMatch(/could not save/i);
      expect(error).not.toContain('Private command arguments');
    });
    it(`${kind} confirms each updated entry without deleting it`, async () => {
      const update = await open(kind);
      const before = new Map(fake.items);
      fake.events.length = 0;
      await update();
      expect(fake.events).toEqual(Array(kind === 'worktree' ? 5 : 1).fill(['write', 'read']).flat());
      expect([...before].some(([id, item]) => fake.items.get(id) !== item)).toBe(true);
    });
    it(`${kind} reports a mismatched confirmation without a second write`, async () => {
      const update = await open(kind);
      fake.events.length = 0;
      fake.mismatch = true;
      await expect(update()).rejects.toThrow(/confirm/i);
      expect(fake.events).toEqual(['write', 'read']);
    });
    it(`${kind} stops on a refused or timed out read without creating keys`, async () => {
      await open(kind);
      for (const status of [-1, 36]) {
        fake.events.length = 0;
        fake.readFailure = status;
        await expect(open(kind)).rejects.toThrow(/could not read/i);
        expect(fake.events).toEqual(['read']);
      }
    });
    it(`${kind} stops if the confirmation read fails`, async () => {
      const update = await open(kind);
      fake.events.length = 0;
      fake.readFailure = 36;
      await expect(update()).rejects.toThrow(/could not read/i);
      expect(fake.events).toEqual(['write', 'read']);
    });
  });
}
it('keeps a partial worktree set intact', async () => {
  await open('worktree');
  fake.events.length = 0;
  fake.missingFirst = true;
  await expect(open('worktree')).rejects.toThrow(/incomplete/i);
  expect(fake.events.every(event => event === 'read')).toBe(true);
});

it('finishes an interrupted first setup on the next open', async () => {
  fake.refuseSecond = true;
  await expect(open('worktree')).rejects.toThrow();
  expect(fake.items.size).toBe(1);
  fake.refuseSecond = false;
  await open('worktree');
  expect(fake.items.size).toBe(5);
});

it('uses a complete legacy worktree set without writing a version', async () => {
  await open('worktree');
  const last = Array.from(fake.items.keys()).pop()!;
  fake.items.delete(last);
  fake.events.length = 0;
  await open('worktree');
  expect(fake.events.every(event => event === 'read')).toBe(true);
});

it('continues startup without the worktree manager after a refused read', async () => {
  fake.readFailure = 36;
  fake.refuse = true;
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
  try {
    const result = wireParallelDev({
      config: { phase: 'shadow' }, projectDir: '.', stateDir: '.', keyVaultBackend: 'keychain',
    });
    await expect(result).resolves.toBeNull();
    expect(fake.events).toEqual(['read']);
    expect(report.mock.calls.length).toBe(1);
    expect(report.mock.calls[0][0].feature).toBe('parallel-dev-worktree-vault');
    expect(log.mock.calls.length).toBe(1);
    expect(String(log.mock.calls[0][0])).toMatch(/shared project folder/);
  } finally {
    report.mockRestore();
    log.mockRestore();
  }
});
