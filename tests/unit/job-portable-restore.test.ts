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
  return { sync, internals, stage, destinationFile };
}
const isInput = (relative: string) => relative.endsWith('input.txt');

describe('a failed portable import never silently leaves a file changed', () => {
  it('restores a forward write whose helper was stopped after its rename (the silent case)', async () => {
    const { stage, destinationFile } = await setup();
    stage('first')();
    const warn = vi.spyOn(console, 'warn');
    faults.write = (real, root, relative, content, expectedOld) => {
      const result = real(root, relative, content, expectedOld);
      if (isInput(relative) && content.toString() === 'second') throw killed();
      return result;
    };
    expect(stage('second')).toThrow('ETIMEDOUT');
    expect(fs.readFileSync(destinationFile, 'utf8')).toBe('first');
    expect(warn).not.toHaveBeenCalledWith(expect.stringContaining('unrestored'));
    faults.write = null;
    stage('second')();
    expect(fs.readFileSync(destinationFile, 'utf8')).toBe('second');
  }, 120_000);

  it('removes a created file whose helper was stopped after its rename', async () => {
    const { stage, destinationFile } = await setup();
    faults.write = (real, root, relative, content, expectedOld) => {
      const result = real(root, relative, content, expectedOld);
      if (isInput(relative)) throw killed();
      return result;
    };
    expect(stage('first')).toThrow('ETIMEDOUT');
    expect(fs.existsSync(destinationFile)).toBe(false);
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
    const { internals, stage, destinationFile } = await setup();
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
    faults.write = null;
    expect(stage('second')).toThrow('interrupted-import-needs-rollback');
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
