import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { collectPortableJob, validatePortableBundle } from '../../src/core/JobPortableBundle.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { verifyImportedPortableJob } from '../../src/core/JobPortableIntegrity.js';

// The product gives each run of its python file helper 1.8 to 3 seconds (src/core/JobPortableFs.ts).
// On a host that is running every test lane at once, starting python3 alone can take longer, and a
// case then fails with 'portable-filesystem-refused: spawnSync python3 ETIMEDOUT' before it reaches
// what it is here to check (2026-11-15..19, eight verify runs; the limit itself is reported as a
// product issue, fb-fe25893b-2ad). No case in this file is about that limit, so the real helper is
// given a long one here. Everything else is the product's own call, unchanged: the same python3,
// the same script, arguments, stdin bytes and output cap, so the full-size round trip and every
// refusal the helper makes are still the real thing. A helper that hangs still fails the case.
const HELPER_TIMEOUT_MS = 60_000;
// The full-size case below makes about 16 helper calls in a row, and it still failed 8 times
// (22-28 Nov, local-verify journal, all on commits carrying the 60 s override above) with this
// ETIMEDOUT inside the full suite while passing alone. A per-call limit cannot bound a case made
// of many calls, and the call is synchronous, so the runner's timer cannot interrupt it either.
// That case therefore sets one finite deadline on a monotonic clock. Each helper call inside it gets
// only the time left, and once the deadline has passed no new helper is started: the call reports
// ETIMEDOUT at once, as a real timeout would, and the product turns that into its usual refusal.
// On a real timeout spawnSync kills the child and waits for it to exit, so the case ends shortly
// after the deadline, inside its own timeout, which sits just above it.
// Each helper call's duration inside that case is also recorded, and the case's wall time and
// per-call times go in its assertion messages and are printed, so a red names whether one call
// stalled or many were slow (the three M5 losses of 5 Dec and 13 Dec 13:22 and 19:55 left no such
// record). A launch cap bounds the call count: a launch past FULL_SIZE_MAX_LAUNCHES is refused, so
// a product change that adds calls without bound fails here by name, not as a slow run (about 18
// launches by a read of the code on 13 Dec 2026).
let caseDeadline = 0;
const FULL_SIZE_CASE_BUDGET_MS = 300_000;
let launchLog: Array<number | string> | null = null;
// During the restore the helper gets a short limit, as in the product (3 s, three attempts, 10 s in all). With
// only the case deadline a single stuck helper used up all five minutes and left the product no time for its
// second attempt (15 to 19 Dec 2026, three times: twelve helpers in 25 to 66 ms each, the thirteenth stuck for 299 s).
let restoreCallLimitMs = Infinity;
const RESTORE_CALL_LIMIT_MS = 4_000;
// Outside the restore the product does not repeat a helper, so one stuck start still used up the whole budget
// (25 Dec 2026, first install: 302 s). There a start gets 20 seconds and is made once more; the stopped one is
// marked in the launch list, which is printed on green too, so the repeat hides nothing.
const STUCK_START_LIMIT_MS = 20_000;
const FULL_SIZE_MAX_LAUNCHES = 32;
vi.mock('node:child_process', async importOriginal => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  const spawnSync = ((command: string, args?: readonly string[], options?: { timeout?: number }) => {
    const isPortableHelper = command === 'python3' && Array.isArray(args)
      && typeof args[0] === 'string' && args[0].endsWith('job-portable-fs.py');
    let timeout = HELPER_TIMEOUT_MS;
    if (isPortableHelper && launchLog && launchLog.length >= FULL_SIZE_MAX_LAUNCHES) {
      const error = Object.assign(new Error(`helper launch ${launchLog.length + 1} over the case's cap of ${FULL_SIZE_MAX_LAUNCHES}`), { code: 'ELAUNCHCAP' });
      return { pid: 0, output: [], stdout: Buffer.alloc(0), stderr: Buffer.alloc(0), status: null, signal: null, error };
    }
    if (isPortableHelper && caseDeadline > 0) {
      const left = Math.floor(caseDeadline - performance.now());
      if (left <= 0) {
        const error = Object.assign(new Error('spawnSync python3 ETIMEDOUT'), { code: 'ETIMEDOUT' });
        return { pid: 0, output: [], stdout: Buffer.alloc(0), stderr: Buffer.alloc(0), status: null, signal: null, error };
      }
      timeout = Math.min(left, restoreCallLimitMs);
    }
    const start = (limit: number) => {
      const started = performance.now();
      const result = (actual.spawnSync as (...a: unknown[]) => unknown)(command, args,
        isPortableHelper && options?.timeout ? { ...options, timeout: limit } : options) as { error?: NodeJS.ErrnoException };
      const ms = Math.round(performance.now() - started);
      if (isPortableHelper && launchLog) launchLog.push(result.error?.code === 'ETIMEDOUT' ? `${ms} STOPPED ${args[1]}` : ms);
      return result;
    };
    const repeatsOnce = isPortableHelper && caseDeadline > 0 && restoreCallLimitMs === Infinity;
    const result = start(repeatsOnce ? Math.min(timeout, STUCK_START_LIMIT_MS) : timeout);
    const left = Math.floor(caseDeadline - performance.now());
    if (repeatsOnce && result.error?.code === 'ETIMEDOUT' && left > 0 && (launchLog?.length ?? 0) < FULL_SIZE_MAX_LAUNCHES) {
      return start(Math.min(left, STUCK_START_LIMIT_MS));
    }
    return result;
  }) as typeof actual.spawnSync;
  return { ...actual, spawnSync, default: { ...actual, spawnSync } };
});

const roots: string[] = [];
afterEach(() => { for (const root of roots.splice(0)) SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'job-portable-test-cleanup' }); });
function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'portable-job-'));
  roots.push(root);
  const stateDir = path.join(root, '.instar');
  fs.mkdirSync(path.join(stateDir, 'jobs', 'schedule'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'jobs', 'user'), { recursive: true });
  fs.mkdirSync(path.join(root, 'projects', 'data-scout'), { recursive: true });
  const manifest = {
    slug: 'data-scout', origin: 'user', schedule: '0 9 * * *', priority: 'medium',
    expectedDurationMinutes: 30, enabled: true, portable: true,
    requiredPaths: ['projects/data-scout'], execute: { type: 'agentmd' },
  };
  fs.writeFileSync(path.join(stateDir, 'jobs', 'schedule', 'data-scout.json'), JSON.stringify(manifest));
  fs.writeFileSync(path.join(stateDir, 'jobs', 'user', 'data-scout.md'), '# Data scout\n');
  fs.writeFileSync(path.join(root, 'projects', 'data-scout', 'input.txt'), 'safe input');
  return { root, stateDir, manifest };
}

describe('private portable job projection', () => {
  it('collects only a declared user job and dependency with a stable content root', () => {
    const { root, stateDir } = fixture();
    const bundle = collectPortableJob(root, stateDir, 'data-scout');
    expect(bundle.files.map(f => f.path)).toEqual([
      '.instar/jobs/schedule/data-scout.json', '.instar/jobs/user/data-scout.md',
      'projects/data-scout/input.txt',
    ]);
    expect(validatePortableBundle(bundle).root).toBe(bundle.root);
    fs.writeFileSync(path.join(root, 'projects', 'data-scout', 'input.txt'), 'changed');
    expect(collectPortableJob(root, stateDir, 'data-scout').root).not.toBe(bundle.root);
  });
  it('refuses undeclared or secret-like dependency paths and unknown manifest fields', () => {
    const { root, stateDir, manifest } = fixture();
    const file = path.join(stateDir, 'jobs', 'schedule', 'data-scout.json');
    fs.writeFileSync(file, JSON.stringify({ ...manifest, apiToken: 'private' }));
    expect(() => collectPortableJob(root, stateDir, 'data-scout')).toThrow('unknown-manifest-field');
    fs.writeFileSync(file, JSON.stringify({ ...manifest, requiredPaths: ['config.json'] }));
    expect(() => collectPortableJob(root, stateDir, 'data-scout')).toThrow();
  });
  it('refuses secret-named children within an approved directory', () => {
    const { root, stateDir } = fixture();
    fs.writeFileSync(path.join(root, 'projects', 'data-scout', 'config.json'), '{"apiKey":"never-copy"}');
    expect(() => collectPortableJob(root, stateDir, 'data-scout')).toThrow('invalid-entry');
  });
  it('refuses a symlinked parent in the approved dependency tree', () => {
    const { root, stateDir } = fixture();
    const original = path.join(root, 'projects', 'data-scout');
    const moved = path.join(root, 'private-data');
    fs.renameSync(original, moved);
    fs.symlinkSync(moved, original);
    expect(() => collectPortableJob(root, stateDir, 'data-scout')).toThrow();
  });
  it('refuses a symlinked dependency and tampered received bytes', () => {
    const { root, stateDir } = fixture();
    const bundle = collectPortableJob(root, stateDir, 'data-scout');
    bundle.files[2].content = Buffer.from('tampered').toString('base64');
    expect(() => validatePortableBundle(bundle)).toThrow('invalid-file-hash');
    SafeFsExecutor.safeRmSync(path.join(root, 'projects', 'data-scout', 'input.txt'), { operation: 'job-portable-test-symlink' });
    fs.symlinkSync(path.join(root, 'private.txt'), path.join(root, 'projects', 'data-scout', 'input.txt'));
    expect(() => collectPortableJob(root, stateDir, 'data-scout')).toThrow('symlink-refused');
  });
});

describe('recipient-bound portable transport and approvals', () => {
  it('accepts hexadecimal coverage counters while still refusing malformed observations and unknown sources', async () => {
    const { root, stateDir } = fixture();
    const { MachineIdentityManager } = await import('../../src/core/MachineIdentity.js');
    const { JobPortableSync } = await import('../../src/core/JobPortableSync.js');
    const manager = new MachineIdentityManager(stateDir);
    await manager.generateIdentity({ name: 'Portable counter boundary' });
    const sync = new JobPortableSync({ stateDir, projectDir: root, identityManager: manager, authToken: 'test' });
    const peer = { machineId: `m_${'f'.repeat(32)}`, url: 'http://127.0.0.1:1', kind: 'lan' as const };
    const observed = { slug: 'data-scout', schedule: '0 9 * * *', enabled: true, portable: true };
    for (const counter of ['000000000009', '00000000000a', '000000abcdef']) {
      await expect(sync.pollPeer(peer, observed, `${counter}:${'a'.repeat(64)}`)).rejects.toThrow('unknown-source');
    }
    await expect(sync.pollPeer(peer, observed, `00000000000g:${'a'.repeat(64)}`)).rejects.toThrow('unsigned-observation');
    await expect(sync.pollPeer(peer, { ...observed, portable: false }, `00000000000a:${'a'.repeat(64)}`))
      .rejects.toThrow('unsigned-observation');
  });
  it('requires a signed requester and encrypted recipient-bound answer', async () => {
    const { root, stateDir } = fixture();
    const { makePortableBundleRequest, acceptPortableBundleRequest, makePortableBundleWire,
      acceptPortableBundleWire, PortableApprovalStore } = await import('../../src/core/JobPortableBundle.js');
    const { generateSigningKeyPair, generateEncryptionKeyPair } = await import('../../src/core/MachineIdentity.js');
    const crypto = await import('node:crypto');
    const source = generateSigningKeyPair();
    const recipient = generateSigningKeyPair();
    const encryption = generateEncryptionKeyPair();
    const sourceId = `m_${'1'.repeat(32)}`;
    const recipientId = `m_${'2'.repeat(32)}`;
    const request = makePortableBundleRequest(sourceId, recipientId, 'data-scout', 'a'.repeat(64), recipient.privateKey);
    expect(acceptPortableBundleRequest(request, sourceId, recipient.publicKey).slug).toBe('data-scout');
    expect(() => acceptPortableBundleRequest({ ...request, slug: 'other' }, sourceId, recipient.publicKey)).toThrow();
    const bundle = collectPortableJob(root, stateDir, 'data-scout');
    const exportApprovals = new PortableApprovalStore(stateDir, 'export');
    expect(exportApprovals.isApproved(bundle.slug, bundle.root)).toBe(false);
    exportApprovals.approve(bundle.slug, bundle.root);
    expect(exportApprovals.isApproved(bundle.slug, bundle.root)).toBe(true);
    const publicDer = crypto.createPublicKey(encryption.publicKey).export({ type: 'spki', format: 'der' });
    const wire = makePortableBundleWire(bundle, request, source.privateKey, Buffer.from(publicDer).toString('base64'), 1);
    expect(acceptPortableBundleWire(wire, request, source.publicKey, encryption.privateKey).root).toBe(bundle.root);
    expect(() => acceptPortableBundleWire({ ...wire, root: '0'.repeat(64) }, request, source.publicKey, encryption.privateKey)).toThrow();
    const other = generateEncryptionKeyPair();
    expect(() => acceptPortableBundleWire(wire, request, source.publicKey, other.privateKey)).toThrow();
    exportApprovals.revoke(bundle.slug);
    expect(exportApprovals.isApproved(bundle.slug, bundle.root)).toBe(false);
  });
});

describe('portable import admission', () => {
  it('quarantines a bundle until exact-root approval, installs manifest last, and revokes safely', async () => {
    const source = fixture();
    const destination = fs.mkdtempSync(path.join(os.tmpdir(), 'portable-destination-'));
    roots.push(destination);
    const destinationState = path.join(destination, '.instar');
    const bundle = collectPortableJob(source.root, source.stateDir, 'data-scout');
    const { JobPortableSync } = await import('../../src/core/JobPortableSync.js');
    const sync = new JobPortableSync({ stateDir: destinationState, projectDir: destination,
      identityManager: null as never, authToken: '' });
    const sourceId = `m_${'1'.repeat(32)}`;
    (sync as unknown as { writeInbox: (id: string, bundle: typeof bundle) => void }).writeInbox(sourceId, bundle);
    expect(sync.gaps()).toContainEqual(expect.stringContaining('awaits local approval'));
    expect(fs.existsSync(path.join(destinationState, 'jobs', 'schedule', 'data-scout.json'))).toBe(false);
    sync.approveImport(sourceId, 'data-scout', bundle.root);
    expect(fs.existsSync(path.join(destinationState, 'jobs', 'schedule', 'data-scout.json'))).toBe(true);
    expect(fs.readFileSync(path.join(destination, 'projects', 'data-scout', 'input.txt'), 'utf8')).toBe('safe input');
    expect(sync.gaps()).toEqual([]);
    expect(verifyImportedPortableJob(destinationState, destination, 'data-scout')).toBe(true);
    fs.writeFileSync(path.join(destination, 'projects', 'data-scout', 'input.txt'), 'local drift');
    expect(verifyImportedPortableJob(destinationState, destination, 'data-scout')).toBe(false);
    sync.revokeImport('data-scout');
    expect(fs.existsSync(path.join(destinationState, 'jobs', 'schedule', 'data-scout.json'))).toBe(false);
    expect(fs.existsSync(path.join(destination, 'projects', 'data-scout', 'input.txt'))).toBe(true);
  });
  it('updates a full-size owned file and restores it if journal commit fails', async () => {
    const caseStarted = performance.now();
    caseDeadline = caseStarted + FULL_SIZE_CASE_BUDGET_MS;
    const launches: Array<number | string> = [];
    launchLog = launches;
    const timing = () => `case ${Math.round(performance.now() - caseStarted)} ms; ${launches.length} helper launches (ms): ${launches.join(', ') || 'none'}`;
    try {
      const source = fixture();
      const destination = fs.mkdtempSync(path.join(os.tmpdir(), 'portable-destination-'));
      roots.push(destination);
      const destinationState = path.join(destination, '.instar');
      const sourceFile = path.join(source.root, 'projects', 'data-scout', 'input.txt');
      const destinationFile = path.join(destination, 'projects', 'data-scout', 'input.txt');
      const firstBytes = Buffer.alloc(256 * 1024, 65);
      fs.writeFileSync(sourceFile, firstBytes);
      const first = collectPortableJob(source.root, source.stateDir, 'data-scout');
      const { JobPortableSync } = await import('../../src/core/JobPortableSync.js');
      const sync = new JobPortableSync({ stateDir: destinationState, projectDir: destination,
        identityManager: null as never, authToken: '' });
      const sourceId = `m_${'2'.repeat(32)}`;
      const inbox = sync as unknown as { writeInbox: (id: string, bundle: typeof first) => void;
        writeImportJournal: (jobs: unknown) => void };
      inbox.writeInbox(sourceId, first);
      sync.approveImport(sourceId, 'data-scout', first.root);
      expect(fs.readFileSync(destinationFile)).toEqual(firstBytes);

      const nextBytes = Buffer.alloc(256 * 1024, 66);
      fs.writeFileSync(sourceFile, nextBytes);
      const next = collectPortableJob(source.root, source.stateDir, 'data-scout');
      inbox.writeInbox(sourceId, next);
      const originalWrite = inbox.writeImportJournal.bind(inbox);
      let writes = 0;
      const fail = vi.spyOn(inbox, 'writeImportJournal').mockImplementation(jobs => {
        if (++writes === 2) {
          restoreCallLimitMs = RESTORE_CALL_LIMIT_MS;
          throw new Error('journal-failure');
        }
        originalWrite(jobs);
      });
      // A failed restore is reported by console.warn; put it in the assertion, so a failure names its cause (M5, 5 and 13 Dec 2026).
      const warn = vi.spyOn(console, 'warn');
      let thrown: unknown = null;
      try { sync.approveImport(sourceId, 'data-scout', next.root); } catch (error) { thrown = error; } finally { restoreCallLimitMs = Infinity; }
      expect(String((thrown as Error | null)?.message ?? '(no error)'), timing()).toContain('journal-failure');
      const warned = warn.mock.calls.map(call => call.map(String).join(' ')).join(' | ');
      warn.mockRestore();
      expect(fs.readFileSync(destinationFile), `restore failed; warnings: ${warned || '(none)'}; ${timing()}`).toEqual(firstBytes);
      fail.mockRestore();
      sync.approveImport(sourceId, 'data-scout', next.root);
      expect(fs.readFileSync(destinationFile), timing()).toEqual(nextBytes);
    } finally {
      caseDeadline = 0;
      launchLog = null;
      console.info(`[job-portable-bundle] full-size case: ${timing()}`);
    }
  }, FULL_SIZE_CASE_BUDGET_MS + 30_000);
  it('withholds an imported manifest when its journal says apply was interrupted', async () => {
    const source = fixture();
    const destination = fs.mkdtempSync(path.join(os.tmpdir(), 'portable-destination-'));
    roots.push(destination);
    const stateDir = path.join(destination, '.instar');
    const bundle = collectPortableJob(source.root, source.stateDir, 'data-scout');
    const { JobPortableSync } = await import('../../src/core/JobPortableSync.js');
    const sync = new JobPortableSync({ stateDir, projectDir: destination,
      identityManager: null as never, authToken: '' });
    const sourceId = `m_${'3'.repeat(32)}`;
    const internals = sync as unknown as { writeInbox: (id: string, bundle: typeof bundle) => void;
      writeImportJournal: (jobs: unknown) => void };
    internals.writeInbox(sourceId, bundle);
    sync.approveImport(sourceId, 'data-scout', bundle.root);
    const manifest = bundle.files.find(row => row.path.endsWith('/data-scout.json'))!;
    internals.writeImportJournal({ 'data-scout': { source: sourceId, root: bundle.root,
      manifestHash: manifest.sha256, state: 'pending' } });
    const { loadAgentMdJobs } = await import('../../src/scheduler/AgentMdJobLoader.js');
    const result = loadAgentMdJobs(path.join(stateDir, 'jobs', 'schedule'), path.join(stateDir, 'jobs'));
    expect(result.jobs.some(job => job.slug === 'data-scout')).toBe(false);
    expect(sync.gaps()).toContainEqual(expect.stringContaining('interrupted'));
  });
  it('preserves a conflicting local dependency and leaves the job uninstalled', async () => {
    const source = fixture();
    const destination = fs.mkdtempSync(path.join(os.tmpdir(), 'portable-destination-'));
    roots.push(destination);
    const destinationState = path.join(destination, '.instar');
    fs.mkdirSync(path.join(destination, 'projects', 'data-scout'), { recursive: true });
    fs.writeFileSync(path.join(destination, 'projects', 'data-scout', 'input.txt'), 'local edit');
    const bundle = collectPortableJob(source.root, source.stateDir, 'data-scout');
    const { JobPortableSync } = await import('../../src/core/JobPortableSync.js');
    const sync = new JobPortableSync({ stateDir: destinationState, projectDir: destination,
      identityManager: null as never, authToken: '' });
    const sourceId = `m_${'1'.repeat(32)}`;
    (sync as unknown as { writeInbox: (id: string, bundle: typeof bundle) => void }).writeInbox(sourceId, bundle);
    expect(() => sync.approveImport(sourceId, 'data-scout', bundle.root)).toThrow('local-file-conflict');
    expect(fs.readFileSync(path.join(destination, 'projects', 'data-scout', 'input.txt'), 'utf8')).toBe('local edit');
    expect(fs.existsSync(path.join(destinationState, 'jobs', 'schedule', 'data-scout.json'))).toBe(false);
  });
});
