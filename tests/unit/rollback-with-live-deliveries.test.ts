/**
 * Going back to the previous version while live delivery records exist: allowed only when both
 * builds treat those records the same, and never on the word of a record left by an older update.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { UpdateChecker } from '../../src/core/UpdateChecker.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const store = (answer: number): string => `export class InboundDeliveryStore {\n    open() { return ${answer}; }\n}\n`;
const BUILD: Record<string, string> = { 'core/InboundDeliveryStore.js': store(1), 'core/Unrelated.js': 'export const a = 1;\n' };

let dir: string;
beforeEach(() => { dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rollback-deliveries-'))); });
afterEach(() => {
  vi.restoreAllMocks();
  SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/rollback-with-live-deliveries.test.ts' });
});

function writeBuild(dist: string, files: Record<string, string>): void {
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dist, name)), { recursive: true });
    fs.writeFileSync(path.join(dist, name), text);
  }
}

describe('UpdateChecker.rollback() with live delivery records', () => {
  const RUNNING = '1.0.9';
  const OLDER = '1.0.8';
  const slot = (name: string): string => path.join(dir, name, 'node_modules', 'instar');
  const floor = (): string => path.join(dir, 'state', 'codex-lifecycle-downgrade-floor.json');
  const record = (previousVersion: string, updatedVersion: string): void =>
    fs.writeFileSync(path.join(dir, 'state', 'update-rollback.json'), JSON.stringify({ previousVersion, updatedVersion, updatedAt: 'then' }));

  function install(name: string, version: string, files: Record<string, string>): void {
    writeBuild(path.join(slot(name), 'dist'), { ...files, 'cli.js': `// ${version}\n` });
    fs.writeFileSync(path.join(slot(name), 'package.json'), JSON.stringify({ name: 'instar', version }));
  }

  function checkerWith(older: Record<string, string> = { ...BUILD, 'core/Unrelated.js': 'export const a = 0;\n' }): { checker: UpdateChecker; npm: ReturnType<typeof vi.fn>; validate: ReturnType<typeof vi.fn> } {
    fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
    install('shadow-install', RUNNING, BUILD);
    install('shadow-install.previous', OLDER, older);
    const checker = new UpdateChecker(dir);
    const npm = vi.fn(async (..._args: unknown[]) => '');
    const validate = vi.fn(async (_dir: string, version: string) => version);
    Object.assign(checker, { npmExec: npm, validateCandidate: validate, ensurePromotionRecovery: async () => undefined });
    vi.spyOn(checker, 'getInstalledVersion').mockReturnValue(RUNNING);
    return { checker, npm, validate };
  }

  it('goes back to the local copy when both builds treat the records the same, and leaves the records alone', async () => {
    const { checker, npm } = checkerWith();
    record(OLDER, RUNNING);
    fs.writeFileSync(floor(), '{"liveEvidence":3}');
    const guard = vi.fn(() => null);
    checker.addDowngradeGuard(guard);

    expect(await checker.rollback()).toMatchObject({ success: true, restoredVersion: OLDER });
    expect(checker.getShadowInstalledVersion()).toBe(OLDER);
    expect(guard).toHaveBeenCalledWith(OLDER, RUNNING, 'manual');
    expect(npm).not.toHaveBeenCalled();
    expect(fs.readFileSync(floor(), 'utf-8')).toBe('{"liveEvidence":3}');
  });

  it.each([['crash'], ['skew']] as const)('a rollback that starts by itself (%s) is still refused, even between equal builds', async (reason) => {
    const { checker, npm } = checkerWith();
    record(OLDER, RUNNING);
    fs.writeFileSync(floor(), '{"liveEvidence":3}');
    expect(await checker.rollback({ reason })).toMatchObject({ success: false, message: expect.stringContaining('starts by itself') });
    expect(checker.getShadowInstalledVersion()).toBe(RUNNING);
    expect(npm).not.toHaveBeenCalled();
  });

  it('refuses while another version is installed than the one running', async () => {
    const { checker } = checkerWith();
    record(OLDER, RUNNING);
    fs.writeFileSync(floor(), '{"liveEvidence":3}');
    vi.mocked(checker.getInstalledVersion).mockReturnValue('1.0.7');
    expect(await checker.rollback()).toMatchObject({ success: false, message: expect.stringContaining('not the one that is running') });
    expect(checker.getShadowInstalledVersion()).toBe(RUNNING);
  });

  it.each([
    ['another swap', true, () => fs.writeFileSync(path.join(dir, 'state', 'shadow-install-generation'), 'a'.repeat(32))],
    ['the first live record', false, () => fs.writeFileSync(floor(), '{"liveEvidence":1}')],
  ])('stops before the swap when %s arrives while it prepares', async (_what, live, happens) => {
    const { checker, validate } = checkerWith();
    record(OLDER, RUNNING);
    if (live) fs.writeFileSync(floor(), '{"liveEvidence":3}');
    validate.mockImplementation(async (_dir: string, version: string) => { happens(); return version; });
    expect(await checker.rollback()).toMatchObject({ success: false, message: expect.stringContaining('changed while the rollback was being prepared') });
    expect(checker.getShadowInstalledVersion()).toBe(RUNNING);
  });

  it('still refuses when a guard refuses', async () => {
    const { checker } = checkerWith();
    record(OLDER, RUNNING);
    fs.writeFileSync(floor(), '{"liveEvidence":3}');
    checker.addDowngradeGuard(() => 'not now');
    expect(await checker.rollback()).toMatchObject({ success: false, message: expect.stringContaining('not now') });
    expect(checker.getShadowInstalledVersion()).toBe(RUNNING);
  });

  it('refuses, names the file and changes nothing when the older build treats the records differently', async () => {
    const { checker, npm } = checkerWith({ ...BUILD, 'core/InboundDeliveryStore.js': store(2) });
    record(OLDER, RUNNING);
    fs.writeFileSync(floor(), '{"liveEvidence":3}');
    const result = await checker.rollback();
    expect(result.success).toBe(false);
    expect(result.message).toContain('core/InboundDeliveryStore.js handles delivery records differently');
    expect(checker.getShadowInstalledVersion()).toBe(RUNNING);
    expect(npm).not.toHaveBeenCalled();
  });

  it('never replaces a failed local copy with a download nobody compared', async () => {
    const { checker, npm, validate } = checkerWith();
    record(OLDER, RUNNING);
    fs.writeFileSync(floor(), '{"liveEvidence":3}');
    validate.mockRejectedValue(new Error('does not load'));
    expect(await checker.rollback()).toMatchObject({ success: false, message: expect.stringContaining('was not compared') });
    expect(npm).not.toHaveBeenCalled();
    expect(checker.getShadowInstalledVersion()).toBe(RUNNING);
  });

  it.each([[true], [false]])('a record of an older update never picks the target (live records: %s)', async (live) => {
    const { checker, npm } = checkerWith();
    record('1.0.1', '1.0.2');
    if (live) fs.writeFileSync(floor(), '{"liveEvidence":3}');
    expect(checker.canRollback()).toBe(true);
    expect(await checker.rollback()).toMatchObject({ success: true, restoredVersion: OLDER });
    expect(npm).not.toHaveBeenCalled();
  });

  it.each([
    ['an unreadable package file', () => fs.writeFileSync(path.join(slot('shadow-install'), 'package.json'), '{')],
    ['no program file', () => SafeFsExecutor.safeUnlinkSync(path.join(slot('shadow-install'), 'dist', 'cli.js'), { operation: 'tests/unit/rollback-with-live-deliveries.test.ts' })],
  ])('an outdated record does not pick a download when the install has %s', async (_what, damage) => {
    const { checker, npm } = checkerWith();
    record('1.0.1', '1.0.2');
    damage();
    await checker.rollback();
    expect(npm.mock.calls.flat(2)).not.toContain('instar@1.0.1');
  });

  it.each([
    ['crash', 'no', false], ['skew', 'no', false], ['crash', 'an outdated', false], ['manual', 'no', true],
  ] as const)('without live records: %s with %s record and an older copy: goes back %s', async (reason, which, goesBack) => {
    const { checker, npm } = checkerWith();
    if (which === 'an outdated') record('1.0.1', '1.0.2');
    expect((await checker.rollback({ reason })).success).toBe(goesBack);
    expect(checker.getShadowInstalledVersion()).toBe(goesBack ? OLDER : RUNNING);
    expect(npm.mock.calls.flat(2).filter((a) => String(a).startsWith('instar@'))).toEqual([]);
  });

  it('has no target when the record is outdated and no older copy is kept', async () => {
    const { checker, npm } = checkerWith();
    record('1.0.1', '1.0.2');
    SafeFsExecutor.safeRmSync(path.join(dir, 'shadow-install.previous'), { recursive: true, operation: 'tests/unit/rollback-with-live-deliveries.test.ts' });
    expect(checker.canRollback()).toBe(false);
    expect(await checker.rollback()).toMatchObject({ success: false, message: expect.stringContaining('No rollback info') });
    expect(npm).not.toHaveBeenCalled();
  });
});
