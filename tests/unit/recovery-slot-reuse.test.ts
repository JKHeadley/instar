/**
 * Proof for tests/helpers/recoverySlotReuse.ts, the test-only helper that spares the
 * recovery-installation suites a repeat build for byte-identical inputs.
 *
 * The builder here is a stand-in that writes a slot in production's exact format, so
 * every reuse below is checked by the real `prepareRecoveryRuntimeSlot` on its
 * already-installed path (ownership, manifest and full-content verification).
 * The source-eligibility tests pass production's `prepareRecoveryRuntimeSlot` as the
 * builder instead, so the refusal they assert is the real builder's own.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { prepareRecoveryRuntimeSlot } from '../../src/recovery/RecoveryRuntimeSlot.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { RecoverySlotReuse, recoverySlotInputDigest, recoverySlotSourcesEligible, type ReusableSlot } from '../helpers/recoverySlotReuse.js';

const sha = (data: Buffer | string): string => crypto.createHash('sha256').update(data).digest('hex');

describe('recovery slot reuse (test helper)', () => {
  let base: string;
  let reuse: RecoverySlotReuse;
  let interpreter: string;
  let modules: string;
  let builds: number;
  let refuseNextBuild: boolean;
  /** Extra package files the stand-in builder copies: slot path, then path under the source's node_modules. */
  let slotPackageFiles: Array<[string, string]>;

  /** A source file the real builder accepts: this user's, not writable by group or others, whatever the umask. */
  const write = (file: string, content: string): void => {
    fs.writeFileSync(file, content);
    fs.chmodSync(file, 0o644);
  };
  /** An installed-packages folder with one package the slot copies. */
  const makeModules = (name: string): string => {
    const dir = path.join(base, name);
    fs.mkdirSync(path.join(dir, 'dep'), { recursive: true, mode: 0o700 });
    write(path.join(dir, 'dep', 'package.json'), '{"name":"dep","version":"1.0.0"}');
    write(path.join(dir, 'dep', 'index.js'), 'module.exports = 1;\n');
    return dir;
  };
  /** A staged source root with the files the real builder reads. */
  const stage = (name: string, entrypointSuffix = '', engine = 'export const engine = 1;\n'): string => {
    const root = path.join(base, name);
    fs.mkdirSync(path.join(root, 'scripts'), { recursive: true, mode: 0o700 });
    fs.mkdirSync(path.join(root, 'dist', 'recovery'), { recursive: true, mode: 0o700 });
    write(path.join(root, 'scripts', 'recovery-entrypoint.mjs'), '// entrypoint\n' + entrypointSuffix);
    write(path.join(root, 'scripts', 'recovery-update-entrypoint.mjs'), '// update entrypoint\n');
    write(path.join(root, 'dist', 'recovery', 'RecoveryEngine.js'), engine);
    write(path.join(root, 'package.json'), '{"name":"fixture","version":"1.0.0"}');
    fs.symlinkSync(modules, path.join(root, 'node_modules'), 'dir');
    return path.join(root, 'scripts', 'recovery-entrypoint.mjs');
  };
  /** A fresh state folder, as each lifecycle test has. */
  const state = (name: string): string => {
    const dir = path.join(base, name, 'recovery', 'state');
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    return dir;
  };
  const slotRoot = (stateDir: string): string => path.join(path.dirname(stateDir), 'runtime-slots');

  /** Stand-in for the real builder: same slot layout, manifest and digest rule. */
  const build = (entrypoint: string, stateDir: string): ReusableSlot => {
    builds += 1;
    const root = slotRoot(stateDir);
    fs.mkdirSync(root, { recursive: true, mode: 0o700 });
    if (refuseNextBuild) {
      refuseNextBuild = false;
      fs.mkdirSync(path.join(root, '.staging-refused'), { mode: 0o700 });
      throw new Error('recovery-runtime-slot-smoke-failed');
    }
    const source = path.resolve(path.dirname(entrypoint), '..');
    const staging = path.join(root, '.staging-' + crypto.randomUUID());
    const files: Array<[string, string, boolean]> = [
      ['bin/node', interpreter, true],
      ['dist/recovery/RecoveryEngine.js', path.join(source, 'dist', 'recovery', 'RecoveryEngine.js'), false],
      ['node_modules/dep/index.js', path.join(source, 'node_modules', 'dep', 'index.js'), false],
      ['node_modules/dep/package.json', path.join(source, 'node_modules', 'dep', 'package.json'), false],
      ['package.json', path.join(source, 'package.json'), false],
      ['scripts/recovery-entrypoint.mjs', entrypoint, false],
      ['scripts/recovery-update-entrypoint.mjs', path.join(source, 'scripts', 'recovery-update-entrypoint.mjs'), false],
      ...slotPackageFiles.map(([relative, from]): [string, string, boolean] => [relative, path.join(source, 'node_modules', from), false]),
    ];
    const hash = crypto.createHash('sha256');
    const manifest = files.map(([relative, from, executable]) => {
      const target = path.join(staging, relative);
      const data = fs.readFileSync(from);
      fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
      fs.writeFileSync(target, data, { mode: executable ? 0o500 : 0o400 });
      const entry = { path: relative, sha256: sha(data), size: data.length, executable };
      hash.update(JSON.stringify(entry));
      hash.update('\n');
      return entry;
    });
    const digest = hash.digest('hex');
    const directory = path.join(root, digest);
    fs.writeFileSync(path.join(staging, 'slot-manifest.json'), JSON.stringify({ version: 1, digest, files: manifest }), { mode: 0o400 });
    if (fs.existsSync(directory)) SafeFsExecutor.safeRmSync(staging, { recursive: true, force: true, operation: 'recovery-slot-reuse.test:discard-identical-staging-copy' });
    else fs.renameSync(staging, directory);
    return {
      version: 1, directory, digest, node: path.join(directory, 'bin', 'node'),
      entrypoint: path.join(directory, 'scripts', 'recovery-entrypoint.mjs'),
      updateEntrypoint: path.join(directory, 'scripts', 'recovery-update-entrypoint.mjs'),
    };
  };
  const prepare = (entrypoint: string, stateDir: string, capacity = 8): ReusableSlot =>
    reuse.prepare({ entrypoint, stateDir, interpreter, build, verifyInstalled: (installed, dir) => prepareRecoveryRuntimeSlot(installed, dir), capacity });
  /** What a test does when it damages its own slot: make a file writable and change it. */
  const tamper = (file: string): void => {
    fs.chmodSync(file, 0o600);
    fs.appendFileSync(file, '// changed by one test\n');
  };

  beforeEach(() => {
    base = fs.mkdtempSync(path.join(os.tmpdir(), 'recovery-slot-reuse-'));
    modules = makeModules('modules-a');
    interpreter = path.join(base, 'owned-node');
    fs.writeFileSync(interpreter, 'interpreter bytes', { mode: 0o500 });
    reuse = new RecoverySlotReuse();
    builds = 0;
    refuseNextBuild = false;
    slotPackageFiles = [];
  });
  afterEach(() => {
    reuse.dispose();
    SafeFsExecutor.safeRmSync(base, { recursive: true, force: true, operation: 'recovery-slot-reuse.test:cleanup' });
  });

  it('builds once for equal inputs and gives each state folder its own verified copy', () => {
    const first = prepare(stage('source-a'), state('test-a'));
    const second = prepare(stage('source-b'), state('test-b'));
    expect(builds).toBe(1);
    expect(second.digest).toBe(first.digest);
    expect(second.directory).toBe(path.join(slotRoot(state('test-b')), first.digest));
    expect(second.directory).not.toBe(first.directory);
    expect(fs.statSync(second.entrypoint).ino).not.toBe(fs.statSync(first.entrypoint).ino);
    expect(fs.statSync(second.node).mode & 0o777).toBe(0o500);
    expect(fs.statSync(second.entrypoint).mode & 0o777).toBe(0o400);
    expect(fs.statSync(second.directory).mode & 0o777).toBe(0o700);
    expect(fs.readFileSync(second.entrypoint, 'utf8')).toBe(fs.readFileSync(first.entrypoint, 'utf8'));
  });

  it('keeps the writes of one test out of every other slot', () => {
    const original = '// entrypoint\n';
    const built = prepare(stage('source-a'), state('test-a'));
    const copy = prepare(stage('source-b'), state('test-b'));
    // Damage both the slot that was really built and a copy handed to another test.
    tamper(built.entrypoint);
    tamper(copy.entrypoint);
    fs.writeFileSync(path.join(copy.directory, 'left-behind.txt'), 'state from test b');
    const later = prepare(stage('source-c'), state('test-c'));
    expect(builds).toBe(1);
    expect(fs.readFileSync(later.entrypoint, 'utf8')).toBe(original);
    expect(fs.existsSync(path.join(later.directory, 'left-behind.txt'))).toBe(false);
    // The damaged slots stay damaged: real verification refuses them rather than healing them from the template.
    expect(() => prepareRecoveryRuntimeSlot(built.entrypoint, state('test-a'))).toThrow(/recovery-runtime-slot-/);
    expect(() => prepare(stage('source-d'), state('test-b'))).toThrow(/recovery-runtime-slot-/);
    expect(fs.readFileSync(copy.entrypoint, 'utf8')).toContain('changed by one test');
  });

  it('rebuilds when any input byte changes, and only then', () => {
    const baseline = prepare(stage('source-a'), state('test-a'));
    expect(builds).toBe(1);

    const changedEntrypoint = prepare(stage('source-b', '// fixture installed build updated\n'), state('test-b'));
    expect(builds).toBe(2);
    expect(changedEntrypoint.digest).not.toBe(baseline.digest);

    const withChangedBundle = stage('source-c');
    fs.appendFileSync(path.join(path.dirname(withChangedBundle), '..', 'dist', 'recovery', 'RecoveryEngine.js'), '\n// genuine installed recovery build change\n');
    expect(prepare(withChangedBundle, state('test-c')).digest).not.toBe(baseline.digest);
    expect(builds).toBe(3);

    const withExtraFile = stage('source-d');
    fs.writeFileSync(path.join(path.dirname(withExtraFile), '..', 'dist', 'recovery', 'Extra.js'), 'export {};\n');
    prepare(withExtraFile, state('test-d'));
    expect(builds).toBe(4);

    const sameAsBaseline = stage('source-e');
    const inputBefore = recoverySlotInputDigest(sameAsBaseline, interpreter);
    fs.writeFileSync(interpreter + '.next', 'different interpreter bytes', { mode: 0o500 });
    const savedInterpreter = interpreter;
    interpreter = interpreter + '.next';
    expect(recoverySlotInputDigest(sameAsBaseline, interpreter)).not.toBe(inputBefore);
    expect(prepare(sameAsBaseline, state('test-e')).digest).not.toBe(baseline.digest);
    expect(builds).toBe(5);
    interpreter = savedInterpreter;

    // A source root whose packages resolve somewhere else is a different input too.
    const savedModules = modules;
    modules = makeModules('modules-b');
    prepare(stage('source-f'), state('test-f'));
    expect(builds).toBe(6);
    modules = savedModules;

    // Unchanged inputs are still served without a build, each from its own template.
    expect(prepare(stage('source-g'), state('test-g')).digest).toBe(baseline.digest);
    expect(prepare(stage('source-h', '// fixture installed build updated\n'), state('test-h')).digest).toBe(changedEntrypoint.digest);
    expect(builds).toBe(6);
  });

  it('never keeps or serves a refused build', () => {
    refuseNextBuild = true;
    expect(() => prepare(stage('source-a'), state('test-a'))).toThrow('recovery-runtime-slot-smoke-failed');
    expect(builds).toBe(1);
    expect(reuse.storeDirectory).toBe(null);
    expect(reuse.templateDirectory(recoverySlotInputDigest(stage('source-a2'), interpreter))).toBe(null);
    // The same input is built for real again, and what the refusal left behind stays where it was.
    const second = prepare(stage('source-b'), state('test-b'));
    expect(builds).toBe(2);
    expect(fs.readdirSync(slotRoot(state('test-b')))).toEqual([second.digest]);
    expect(fs.readdirSync(slotRoot(state('test-a')))).toEqual(['.staging-refused']);
  });

  it('copies only the requested slot, never the updated state of a test', () => {
    const stateA = state('test-a');
    const installed = prepare(stage('source-a'), stateA);
    const updated = prepare(stage('source-a-updated', '// fixture installed build updated\n'), stateA);
    fs.writeFileSync(path.join(path.dirname(stateA), 'host.json'), JSON.stringify({ runtimeSlot: updated, previousRuntimeSlot: installed }));
    expect(fs.readdirSync(slotRoot(stateA)).sort()).toEqual([installed.digest, updated.digest].sort());

    const stateB = state('test-b');
    const fresh = prepare(stage('source-b'), stateB);
    expect(builds).toBe(2);
    expect(fresh.digest).toBe(installed.digest);
    expect(fs.readdirSync(slotRoot(stateB))).toEqual([installed.digest]);
    expect(fs.readdirSync(path.dirname(stateB)).sort()).toEqual(['runtime-slots', 'state']);
    expect(fs.readdirSync(fresh.directory).sort()).toEqual(['bin', 'dist', 'node_modules', 'package.json', 'scripts', 'slot-manifest.json']);
  });

  it('verifies a slot the state folder already holds instead of replacing it', () => {
    const stateA = state('test-a');
    const first = prepare(stage('source-a'), stateA);
    const inode = fs.statSync(first.directory).ino;
    expect(prepare(stage('source-a-again'), stateA)).toEqual(first);
    expect(builds).toBe(1);
    expect(fs.statSync(first.directory).ino).toBe(inode);
    tamper(first.entrypoint);
    expect(() => prepare(stage('source-a-third'), stateA)).toThrow(/recovery-runtime-slot-/);
    expect(fs.statSync(first.directory).ino).toBe(inode);
    expect(fs.readFileSync(first.entrypoint, 'utf8')).toContain('changed by one test');
  });

  it('fails loudly on a damaged template and leaves no slot behind', () => {
    const source = stage('source-a');
    const first = prepare(source, state('test-a'));
    const template = reuse.templateDirectory(recoverySlotInputDigest(source, interpreter))!;
    expect(template.startsWith(reuse.storeDirectory!)).toBe(true);
    tamper(path.join(template, 'scripts', 'recovery-entrypoint.mjs'));
    expect(() => prepare(stage('source-b'), state('test-b'))).toThrow(/recovery-runtime-slot-/);
    expect(fs.readdirSync(slotRoot(state('test-b')))).toEqual([]);
    expect(builds).toBe(1);
    // The slot that was really built is untouched by the template's damage.
    expect(prepareRecoveryRuntimeSlot(first.entrypoint, state('test-a'))).toEqual(first);
  });

  it('leaves a full slot root and an installed-slot entrypoint to the real builder', () => {
    const stateA = state('test-a');
    const first = prepare(stage('source-a'), stateA, 2);
    prepare(stage('source-a-updated', '// fixture installed build updated\n'), stateA, 2);
    expect(builds).toBe(2);
    // Two slots fill a capacity of two: a known input still goes to the builder, which owns the refusal.
    prepare(stage('source-a-again'), stateA, 2);
    expect(builds).toBe(3);
    // An entrypoint inside an installed slot is production's verify-only path.
    prepare(first.entrypoint, stateA);
    expect(builds).toBe(4);
  });

  // Throughput's hold: the input key is bytes plus the executable bit, so a chmod that only
  // adds group or world write leaves it equal. The real builder refuses such a source, and
  // a copied slot must never stand in for that refusal.
  const writableSources: Array<[string, number, (entrypoint: string) => string]> = [
    ['a group-writable entrypoint', 0o664, entrypoint => entrypoint],
    ['a world-writable bundle file', 0o646, entrypoint => path.join(path.dirname(entrypoint), '..', 'dist', 'recovery', 'RecoveryEngine.js')],
    ['a group- and world-writable package.json', 0o666, entrypoint => path.join(path.dirname(entrypoint), '..', 'package.json')],
  ];
  it.each(writableSources)('sends %s with unchanged bytes to the real builder, which refuses it', (_name, mode, pick) => {
    const firstEntrypoint = stage('source-a');
    const first = prepare(firstEntrypoint, state('test-a'));
    expect(builds).toBe(1);

    const entrypoint = stage('source-b');
    const target = pick(entrypoint);
    const executableBefore = fs.statSync(target).mode & 0o111;
    fs.chmodSync(target, mode);
    // Same content, same executable bit, same input key: only the write bits moved.
    expect(fs.statSync(target).mode & 0o111).toBe(executableBefore);
    expect(recoverySlotInputDigest(entrypoint, interpreter)).toBe(recoverySlotInputDigest(firstEntrypoint, interpreter));

    // The builder here is production's own, so the refusal asserted is the real one.
    const stateB = state('test-b');
    const sentToRealBuilder: string[] = [];
    const request = {
      entrypoint, stateDir: stateB, interpreter, capacity: 8,
      build: (source: string, dir: string): ReusableSlot => {
        sentToRealBuilder.push(source);
        return prepareRecoveryRuntimeSlot(source, dir);
      },
      verifyInstalled: (installed: string, dir: string): ReusableSlot => prepareRecoveryRuntimeSlot(installed, dir),
    };
    expect(() => reuse.prepare(request)).toThrow('recovery-runtime-source-invalid');
    expect(sentToRealBuilder).toEqual([entrypoint]);
    expect(fs.readdirSync(slotRoot(stateB)).filter(name => /^[a-f0-9]{64}$/.test(name))).toEqual([]);

    // The check is made fresh on every request: once the source is acceptable again the
    // same input is served from the template, and the earlier refusal cached nothing.
    fs.chmodSync(target, 0o644);
    const served = prepare(entrypoint, stateB);
    expect(served.digest).toBe(first.digest);
    expect(builds).toBe(1);
    expect(sentToRealBuilder).toEqual([entrypoint]);
  });

  it('sends a group- or world-writable interpreter or package file to the builder, bytes unchanged', () => {
    const firstEntrypoint = stage('source-a');
    const key = recoverySlotInputDigest(firstEntrypoint, interpreter);
    prepare(firstEntrypoint, state('test-a'));
    expect(builds).toBe(1);
    const manifest = JSON.parse(fs.readFileSync(path.join(reuse.templateDirectory(key)!, 'slot-manifest.json'), 'utf8')) as { files: Array<{ path: string; size: number }> };
    const eligible = (entrypoint: string): boolean => recoverySlotSourcesEligible(entrypoint, interpreter, manifest.files);

    // The interpreter the build runs under and copies: executable bit kept, group write added.
    // (Production reads `process.execPath`, so its own refusal of the interpreter can only be
    // seen in the suites' child build; here the proof is that the builder is what gets asked.)
    fs.chmodSync(interpreter, 0o520);
    const second = stage('source-b');
    expect(recoverySlotInputDigest(second, interpreter)).toBe(key);
    expect(eligible(second)).toBe(false);
    prepare(second, state('test-b'));
    expect(builds).toBe(2);
    fs.chmodSync(interpreter, 0o500);
    expect(eligible(second)).toBe(true);

    // A file of an installed package, which the key covers only by the link's target.
    const packageFile = path.join(modules, 'dep', 'index.js');
    fs.chmodSync(packageFile, 0o646);
    const third = stage('source-c');
    expect(recoverySlotInputDigest(third, interpreter)).toBe(key);
    expect(eligible(third)).toBe(false);
    prepare(third, state('test-c'));
    expect(builds).toBe(3);
    fs.chmodSync(packageFile, 0o644);
    expect(eligible(third)).toBe(true);

    // A package file that can no longer be matched to what the slot was built from.
    fs.appendFileSync(packageFile, '// installed package changed\n');
    expect(eligible(third)).toBe(false);
    prepare(stage('source-d'), state('test-d'));
    expect(builds).toBe(4);
  });

  // Throughput's second hold: a package of the same shape at the root and nested under another
  // package. Sizes cannot tell the two copies apart, so a check that settles on the root copy
  // would pass while the nested copy, the one the real builder copies, is refused.
  /** One package folder: the two files every fixture package has, same bytes and sizes each time. */
  const addPackage = (dir: string, name: string, dependencies: Record<string, string> = {}): void => {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const manifest = Object.keys(dependencies).length ? { name, version: '1.0.0', dependencies } : { name, version: '1.0.0' };
    write(path.join(dir, 'package.json'), JSON.stringify(manifest));
    write(path.join(dir, 'index.js'), 'module.exports = 1;\n');
  };
  const templateSources = (entrypoint: string): Array<{ path: string; size: number }> =>
    (JSON.parse(fs.readFileSync(path.join(reuse.templateDirectory(recoverySlotInputDigest(entrypoint, interpreter))!, 'slot-manifest.json'), 'utf8')) as { files: Array<{ path: string; size: number }> }).files;

  it('sends same-size root and nested copies of a package to the real builder, which refuses the nested source', () => {
    // `outer` depends on `dep` and carries its own copy; the root has a `dep` of the same sizes.
    modules = makeModules('modules-nested');
    addPackage(path.join(modules, 'outer'), 'outer', { dep: '1.0.0' });
    addPackage(path.join(modules, 'outer', 'node_modules', 'dep'), 'dep');
    const rootDep = path.join(modules, 'dep');
    const nestedDep = path.join(modules, 'outer', 'node_modules', 'dep');
    for (const file of ['index.js', 'package.json']) expect(fs.statSync(path.join(nestedDep, file)).size).toBe(fs.statSync(path.join(rootDep, file)).size);
    // The slot layout the real builder makes for this graph: both copies, the nested one under `outer`.
    slotPackageFiles = [
      ['node_modules/outer/index.js', 'outer/index.js'],
      ['node_modules/outer/package.json', 'outer/package.json'],
      ['node_modules/outer/node_modules/dep/index.js', 'outer/node_modules/dep/index.js'],
      ['node_modules/outer/node_modules/dep/package.json', 'outer/node_modules/dep/package.json'],
    ];
    const engine = "import 'outer';\nimport 'dep';\nexport const engine = 1;\n";

    const firstEntrypoint = stage('source-a', '', engine);
    prepare(firstEntrypoint, state('test-a'));
    expect(builds).toBe(1);
    const sources = templateSources(firstEntrypoint);
    expect(sources.map(file => file.path)).toContain('node_modules/outer/node_modules/dep/index.js');

    // The true nested source becomes one the real builder refuses; the root copy stays acceptable.
    const entrypoint = stage('source-b', '', engine);
    fs.chmodSync(path.join(nestedDep, 'index.js'), 0o646);
    expect(fs.statSync(path.join(rootDep, 'index.js')).mode & 0o022).toBe(0);
    expect(recoverySlotInputDigest(entrypoint, interpreter)).toBe(recoverySlotInputDigest(firstEntrypoint, interpreter));
    expect(recoverySlotSourcesEligible(entrypoint, interpreter, sources)).toBe(false);

    const stateB = state('test-b');
    const sentToRealBuilder: string[] = [];
    const request = {
      entrypoint, stateDir: stateB, interpreter, capacity: 8,
      build: (source: string, dir: string): ReusableSlot => {
        sentToRealBuilder.push(source);
        return prepareRecoveryRuntimeSlot(source, dir);
      },
      verifyInstalled: (installed: string, dir: string): ReusableSlot => prepareRecoveryRuntimeSlot(installed, dir),
    };
    expect(() => reuse.prepare(request)).toThrow('recovery-runtime-source-invalid');
    expect(sentToRealBuilder).toEqual([entrypoint]);
    expect(fs.readdirSync(slotRoot(stateB)).filter(name => /^[a-f0-9]{64}$/.test(name))).toEqual([]);

    // The bypass is for the ambiguity itself, not for the mode: with both copies acceptable
    // again the helper still cannot say which one a build reads, so the builder is asked.
    fs.chmodSync(path.join(nestedDep, 'index.js'), 0o644);
    expect(recoverySlotSourcesEligible(entrypoint, interpreter, sources)).toBe(false);
    prepare(entrypoint, stateB);
    expect(builds).toBe(2);
  });

  it('keeps reuse for a nested package with one possible source, and still checks that source', () => {
    // `outer` carries `inner`, which exists nowhere else; the real builder lifts it to the slot's root.
    modules = makeModules('modules-single');
    addPackage(path.join(modules, 'outer'), 'outer', { inner: '1.0.0' });
    addPackage(path.join(modules, 'outer', 'node_modules', 'inner'), 'inner');
    slotPackageFiles = [
      ['node_modules/outer/index.js', 'outer/index.js'],
      ['node_modules/outer/package.json', 'outer/package.json'],
      ['node_modules/inner/index.js', 'outer/node_modules/inner/index.js'],
      ['node_modules/inner/package.json', 'outer/node_modules/inner/package.json'],
    ];
    const firstEntrypoint = stage('source-a');
    const first = prepare(firstEntrypoint, state('test-a'));
    const sources = templateSources(firstEntrypoint);

    const second = stage('source-b');
    expect(recoverySlotSourcesEligible(second, interpreter, sources)).toBe(true);
    expect(prepare(second, state('test-b')).digest).toBe(first.digest);
    expect(builds).toBe(1);

    // The one possible source is the nested folder, and that is the file whose mode is read.
    const innerFile = path.join(modules, 'outer', 'node_modules', 'inner', 'index.js');
    fs.chmodSync(innerFile, 0o646);
    const third = stage('source-c');
    expect(recoverySlotSourcesEligible(third, interpreter, sources)).toBe(false);
    prepare(third, state('test-c'));
    expect(builds).toBe(2);
    fs.chmodSync(innerFile, 0o644);
    expect(recoverySlotSourcesEligible(third, interpreter, sources)).toBe(true);

    // A second copy of `inner` appearing at the root makes the name ambiguous from then on.
    addPackage(path.join(modules, 'inner'), 'inner');
    expect(recoverySlotSourcesEligible(third, interpreter, sources)).toBe(false);
  });

  it('records slot work per phase and removes its templates on dispose', () => {
    const clock = [0, 40, 100, 107];
    const timed = new RecoverySlotReuse(() => clock.shift()!);
    try {
      const request = { interpreter, build, verifyInstalled: (installed: string, dir: string) => prepareRecoveryRuntimeSlot(installed, dir), capacity: 8 };
      const task = { meta: {} as { slotTiming?: unknown } };
      timed.prepare({ ...request, entrypoint: stage('source-a'), stateDir: state('test-a') });
      timed.noteTiming(task, 'setup');
      timed.prepare({ ...request, entrypoint: stage('source-b'), stateDir: state('test-b') });
      timed.noteTiming(task, 'body');
      expect(task.meta.slotTiming).toEqual({
        setup: { builds: 1, buildMs: 40, reuses: 0, reuseMs: 0 },
        body: { builds: 0, buildMs: 0, reuses: 1, reuseMs: 7 },
      });
      const store = timed.storeDirectory!;
      expect(fs.existsSync(store)).toBe(true);
      timed.dispose();
      expect(fs.existsSync(store)).toBe(false);
      expect(timed.storeDirectory).toBe(null);
    } finally {
      timed.dispose();
    }
  });
});
