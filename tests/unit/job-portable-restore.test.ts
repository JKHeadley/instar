import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { collectPortableJob } from '../../src/core/JobPortableBundle.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

// A failed portable import must leave a person's file either restored or the job withheld with a warning,
// never changed with the rollback reporting itself complete. Each case below injects a helper failure at
// one point (a forward write, or a restore) the way a 3 s helper kill under load would land, and runs the
// real python helper for everything else.

// The real helper gets a long per-call limit here, as in job-portable-bundle.test.ts: no case is about how
// long python3 takes to start on a loaded host, and only the injected faults below may fail a call.
vi.mock('node:child_process', async importOriginal => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  const spawnSync = ((command: string, args?: readonly string[], options?: { timeout?: number }) => {
    const isPortableHelper = command === 'python3' && Array.isArray(args)
      && typeof args[0] === 'string' && args[0].endsWith('job-portable-fs.py');
    if (isPortableHelper) faults.launches.push(String(args[1]));
    return (actual.spawnSync as (...a: unknown[]) => unknown)(command, args,
      isPortableHelper && options?.timeout ? { ...options, timeout: 60_000 } : options);
  }) as typeof actual.spawnSync;
  return { ...actual, spawnSync, default: { ...actual, spawnSync } };
});

type Write = typeof import('../../src/core/JobPortableFs.js').portableWrite;
type Remove = typeof import('../../src/core/JobPortableFs.js').portableRemoveIfHash;
const faults = vi.hoisted(() => ({
  write: null as null | ((real: Write, root: string, relative: string, content: Buffer, expectedOld?: string) => ReturnType<Write>),
  remove: null as null | ((real: Remove, root: string, relative: string, expected: string) => void),
  // The mode of every python helper launch, in order (`write`, `read`, `remove`, ...).
  launches: [] as string[],
}));
vi.mock('../../src/core/JobPortableFs.js', async importOriginal => {
  const actual = await importOriginal<typeof import('../../src/core/JobPortableFs.js')>();
  const portableWrite: Write = (root, relative, content, expectedOld) =>
    faults.write ? faults.write(actual.portableWrite, root, relative, content, expectedOld)
      : actual.portableWrite(root, relative, content, expectedOld);
  const portableRemoveIfHash: Remove = (root, relative, expected) =>
    faults.remove ? faults.remove(actual.portableRemoveIfHash, root, relative, expected)
      : actual.portableRemoveIfHash(root, relative, expected);
  return { ...actual, portableWrite, portableRemoveIfHash };
});

const killed = () => new Error('portable-filesystem-refused: spawnSync python3 ETIMEDOUT');
const roots: string[] = [];
afterEach(() => {
  faults.write = null;
  faults.remove = null;
  faults.launches.length = 0;
  vi.restoreAllMocks();
  for (const root of roots.splice(0)) SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'job-portable-test-cleanup' });
});

async function setup() {
  const source = fs.mkdtempSync(path.join(os.tmpdir(), 'portable-restore-source-'));
  const destination = fs.mkdtempSync(path.join(os.tmpdir(), 'portable-restore-destination-'));
  roots.push(source, destination);
  const sourceState = path.join(source, '.instar');
  fs.mkdirSync(path.join(sourceState, 'jobs', 'schedule'), { recursive: true });
  fs.mkdirSync(path.join(sourceState, 'jobs', 'user'), { recursive: true });
  fs.mkdirSync(path.join(source, 'projects', 'data-scout'), { recursive: true });
  fs.writeFileSync(path.join(sourceState, 'jobs', 'schedule', 'data-scout.json'), JSON.stringify({
    slug: 'data-scout', origin: 'user', schedule: '0 9 * * *', priority: 'medium',
    expectedDurationMinutes: 30, enabled: true, portable: true,
    requiredPaths: ['projects/data-scout'], execute: { type: 'agentmd' },
  }));
  fs.writeFileSync(path.join(sourceState, 'jobs', 'user', 'data-scout.md'), '# Data scout\n');
  const sourceFile = path.join(source, 'projects', 'data-scout', 'input.txt');
  const destinationFile = path.join(destination, 'projects', 'data-scout', 'input.txt');
  const { JobPortableSync } = await import('../../src/core/JobPortableSync.js');
  const sync = new JobPortableSync({ stateDir: path.join(destination, '.instar'), projectDir: destination,
    identityManager: null as never, authToken: '' });
  const internals = sync as unknown as { writeInbox: (id: string, bundle: unknown) => void;
    writeImportJournal: (jobs: unknown) => void };
  const sourceId = `m_${'4'.repeat(32)}`;
  // Stage `text` as the source's input file and approve its import on the destination.
  const stage = (text: string) => {
    fs.writeFileSync(sourceFile, text);
    const bundle = collectPortableJob(source, sourceState, 'data-scout');
    internals.writeInbox(sourceId, bundle);
    return () => sync.approveImport(sourceId, 'data-scout', bundle.root);
  };
  return { sync, internals, stage, destinationFile, sourceFile, destination };
}
const isInput = (relative: string) => relative.endsWith('input.txt');

describe('a failed portable import never silently leaves a file changed', () => {
  it('a clean import launches the helper once per file, to write it, and never reads first', async () => {
    const { stage } = await setup();
    stage('first')();
    // stage() collects on the source first (two helper reads: the manifest and the job body); count only the import.
    const approve = stage('second');
    faults.launches.length = 0;
    approve();
    // Three files (manifest, job body, input): one write each, as on main. A read before each write would
    // add a launch per file, which on a loaded machine is one more chance per file to be refused (13 Dec 2026).
    expect(faults.launches.filter(mode => mode === 'write')).toHaveLength(3);
    expect(faults.launches.filter(mode => mode === 'read')).toHaveLength(0);
  }, 120_000);

  it('preserves a forward write whose helper was stopped after its rename and withholds the job (the silent case)', async () => {
    const { sync, stage, destinationFile } = await setup();
    stage('first')();
    const warn = vi.spyOn(console, 'warn');
    faults.write = (real, root, relative, content, expectedOld) => {
      const result = real(root, relative, content, expectedOld);
      if (isInput(relative) && content.toString() === 'second') throw killed();
      return result;
    };
    expect(stage('second')).toThrow('ETIMEDOUT');
    // Its earlier bytes were never read, so it is not undone; the rollback must not report itself complete.
    expect(fs.readFileSync(destinationFile, 'utf8')).toBe('second');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('left 1 file(s) unrestored'));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('file preserved'));
    // The file is named where the coverage status reads it, not only in the server log.
    expect(sync.gaps()).toContain('data-scout: portable installation interrupted; job withheld (files left as found: projects/data-scout/input.txt)');
    faults.write = null;
    expect(stage('second')).toThrow('interrupted-import-needs-rollback');
  }, 120_000);

  it('preserves a created file whose helper was stopped after its rename and withholds the job', async () => {
    const { sync, stage, destinationFile } = await setup();
    const warn = vi.spyOn(console, 'warn');
    faults.write = (real, root, relative, content, expectedOld) => {
      const result = real(root, relative, content, expectedOld);
      if (isInput(relative)) throw killed();
      return result;
    };
    expect(stage('first')).toThrow('ETIMEDOUT');
    // The file may have held these exact bytes before the import, so removing it could delete what is not ours.
    expect(fs.readFileSync(destinationFile, 'utf8')).toBe('first');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('file preserved'));
    // The file is named where the coverage status reads it, not only in the server log.
    expect(sync.gaps()).toContain('data-scout: portable installation interrupted; job withheld (files left as found: projects/data-scout/input.txt)');
  }, 120_000);

  it('reads a preserved file once, not once per restore attempt', async () => {
    const { stage } = await setup();
    stage('first')();
    faults.write = (real, root, relative, content, expectedOld) => {
      const result = real(root, relative, content, expectedOld);
      if (isInput(relative) && content.toString() === 'second') throw killed();
      return result;
    };
    const approve = stage('second');
    faults.launches.length = 0;
    expect(approve).toThrow('ETIMEDOUT');
    expect(faults.launches.filter(mode => mode === 'read')).toHaveLength(1);
  }, 120_000);

  it('leaves a file alone when the errored forward write never applied', async () => {
    const { stage, destinationFile } = await setup();
    stage('first')();
    faults.write = (real, root, relative, content, expectedOld) => {
      if (isInput(relative) && content.toString() === 'second') throw killed();
      return real(root, relative, content, expectedOld);
    };
    expect(stage('second')).toThrow('ETIMEDOUT');
    expect(fs.readFileSync(destinationFile, 'utf8')).toBe('first');
    faults.write = null;
    stage('second')();
    expect(fs.readFileSync(destinationFile, 'utf8')).toBe('second');
  }, 120_000);

  it.each([
    ['times out before it writes', false],
    ['is stopped after its rename', true],
  ])('retries a restore that %s once, and ends restored', async (_name, applied) => {
    const { internals, stage, destinationFile } = await setup();
    stage('first')();
    const originalJournal = internals.writeImportJournal.bind(internals);
    let journalWrites = 0;
    vi.spyOn(internals, 'writeImportJournal').mockImplementation(jobs => {
      if (++journalWrites === 2) throw new Error('journal-failure');
      originalJournal(jobs);
    });
    let restoreAttempts = 0;
    faults.write = (real, root, relative, content, expectedOld) => {
      if (isInput(relative) && content.toString() === 'first' && ++restoreAttempts === 1) {
        if (applied) real(root, relative, content, expectedOld);
        throw killed();
      }
      return real(root, relative, content, expectedOld);
    };
    expect(stage('second')).toThrow('journal-failure');
    expect(restoreAttempts).toBe(2);
    expect(fs.readFileSync(destinationFile, 'utf8')).toBe('first');
    vi.restoreAllMocks();
    faults.write = null;
    stage('second')();
    expect(fs.readFileSync(destinationFile, 'utf8')).toBe('second');
  }, 120_000);

  it('withholds the job with a warning when every restore attempt fails, never clearing it', async () => {
    const { sync, internals, stage, destinationFile } = await setup();
    stage('first')();
    const originalJournal = internals.writeImportJournal.bind(internals);
    let journalWrites = 0;
    vi.spyOn(internals, 'writeImportJournal').mockImplementation(jobs => {
      if (++journalWrites === 2) throw new Error('journal-failure');
      originalJournal(jobs);
    });
    const warn = vi.spyOn(console, 'warn');
    let restoreAttempts = 0;
    faults.write = (real, root, relative, content, expectedOld) => {
      if (isInput(relative) && content.toString() === 'first') { restoreAttempts++; throw killed(); }
      return real(root, relative, content, expectedOld);
    };
    expect(stage('second')).toThrow('journal-failure');
    expect(restoreAttempts).toBe(3);
    expect(fs.readFileSync(destinationFile, 'utf8')).toBe('second');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('left 1 file(s) unrestored'));
    vi.restoreAllMocks();
    // The final journal write is what failed, so the in-memory row was already 'active': what is persisted must be
    // the pending row, with the file named, and it must lead the gaps list.
    const journal = JSON.parse(fs.readFileSync(path.join(path.dirname(path.dirname(destinationFile)), '..', '.instar', 'state', 'job-portable-import-journal.json'), 'utf8'));
    expect(journal.jobs['data-scout'].state).toBe('pending');
    expect(journal.jobs['data-scout'].unrestored).toEqual(['projects/data-scout/input.txt']);
    expect(sync.gaps()[0]).toBe('data-scout: portable installation interrupted; job withheld (files left as found: projects/data-scout/input.txt)');
    faults.write = null;
    expect(stage('second')).toThrow('interrupted-import-needs-rollback');
  }, 120_000);

  it('starts no further restore at the shared deadline even when every previous restore succeeded', async () => {
    const { sync, internals, stage, sourceFile, destination } = await setup();
    // Seven new files including the three in setup. Five successful restores consume the budget.
    for (const name of ['a', 'b', 'c', 'd']) {
      fs.writeFileSync(path.join(path.dirname(sourceFile), name + '.txt'), name);
    }
    const approve = stage('first');
    const originalJournal = internals.writeImportJournal.bind(internals);
    let journalWrites = 0;
    vi.spyOn(internals, 'writeImportJournal').mockImplementation(jobs => {
      if (++journalWrites === 2) throw new Error('journal-failure');
      originalJournal(jobs);
    });
    const warn = vi.spyOn(console, 'warn');
    let elapsed = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => elapsed);
    const starts: number[] = [];
    faults.remove = (real, root, relative, expected) => {
      starts.push(elapsed);
      real(root, relative, expected);
      elapsed += 2_000;
    };
    expect(approve).toThrow('journal-failure');
    expect(starts).toEqual([0, 2_000, 4_000, 6_000, 8_000]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('left 2 file(s) unrestored'));
    const state = path.join(destination, '.instar', 'state');
    const journal = JSON.parse(fs.readFileSync(path.join(state, 'job-portable-import-journal.json'), 'utf8'));
    const row = journal.jobs['data-scout'];
    expect(row.state).toBe('pending');
    const remaining = Object.keys(row.expected).filter(file => fs.existsSync(path.join(destination, file)));
    expect(remaining).toHaveLength(2);
    expect(row.unrestored.sort()).toEqual(remaining.sort());
    expect(fs.existsSync(path.join(state, 'job-portable-pending', 'data-scout.json'))).toBe(true);
    expect(sync.gaps()[0]).toContain('job withheld');
    expect(approve).toThrow('interrupted-import-needs-rollback');
  }, 120_000);

  it('counts a created file as restored when a retried remove finds it already gone', async () => {
    const { internals, stage, destinationFile } = await setup();
    const originalJournal = internals.writeImportJournal.bind(internals);
    let journalWrites = 0;
    vi.spyOn(internals, 'writeImportJournal').mockImplementation(jobs => {
      if (++journalWrites === 2) throw new Error('journal-failure');
      originalJournal(jobs);
    });
    const warn = vi.spyOn(console, 'warn');
    let removeAttempts = 0;
    faults.remove = (real, root, relative, expected) => {
      if (isInput(relative) && ++removeAttempts === 1) { real(root, relative, expected); throw killed(); }
      real(root, relative, expected);
    };
    expect(stage('first')).toThrow('journal-failure');
    expect(removeAttempts).toBe(1);
    expect(fs.existsSync(destinationFile)).toBe(false);
    expect(warn).not.toHaveBeenCalledWith(expect.stringContaining('unrestored'));
    vi.restoreAllMocks();
    faults.remove = null;
    stage('first')();
    expect(fs.readFileSync(destinationFile, 'utf8')).toBe('first');
  }, 120_000);
});
