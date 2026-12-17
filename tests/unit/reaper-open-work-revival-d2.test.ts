/**
 * reaper-open-work-revival-cmt2813 D2 — the revival queue lock: the hardware
 * machine key, the new lock fields, the classification rule, atomic publish,
 * the reused-pid check at boot, the bounded lock read, the shutdown guard and
 * the write contract (persist refuses without lock + load; transitions are
 * staged and committed only when written).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

import {
  ResumeQueue,
  parseResumeQueueLock,
  DISABLED_REASON_TEXT,
  type ResumeQueueDeps,
  type ResumeQueueConfig,
  type ResumeCandidateInput,
} from '../../src/monitoring/ResumeQueue.js';
import {
  readHostKey,
  hostKeyFromPlatformUuid,
  parsePlatformUuid,
  IOREG_PATH,
  SYSCTL_PATH,
  type HostKeyExec,
} from '../../src/core/readHostKey.js';
import { recordedHolderIsLive } from '../../src/core/processIdentity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { fixturePid } from '../helpers/fixturePid.js';

let tmpDir: string;
beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reaper-revival-d2-'));
});
afterEach(() => {
  vi.restoreAllMocks();
  SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/reaper-open-work-revival-d2.test.ts' });
});

const KEY_A = 'a'.repeat(64);
const KEY_B = 'b'.repeat(64);
const lockPath = () => path.join(tmpDir, 'state', 'resume-queue.lock');
const statePath = () => path.join(tmpDir, 'state', 'resume-queue.json');

function writeLock(rec: Record<string, unknown>, ageMs = 0): void {
  fs.mkdirSync(path.dirname(lockPath()), { recursive: true });
  fs.writeFileSync(lockPath(), JSON.stringify(rec));
  if (ageMs > 0) {
    const t = new Date(Date.now() - ageMs);
    fs.utimesSync(lockPath(), t, t);
  }
}
const readLock = () => JSON.parse(fs.readFileSync(lockPath(), 'utf-8')) as Record<string, unknown>;

function makeQueue(over: { deps?: Partial<ResumeQueueDeps>; cfg?: Partial<ResumeQueueConfig> } = {}) {
  const audits: Array<Record<string, unknown>> = [];
  const aggregated: Array<{ kind: string; detail: string }> = [];
  const q = new ResumeQueue(
    {
      stateDir: tmpDir,
      audit: (e) => audits.push(e),
      raiseAggregated: (kind, detail) => aggregated.push({ kind, detail }),
      now: () => Date.now(),
      hostname: () => 'this-host',
      pidAlive: () => false,
      isStateDirHostLocal: () => true,
      ...over.deps,
    },
    { dryRun: false, ...over.cfg },
  );
  return { q, audits, aggregated };
}

function candidate(over: Partial<ResumeCandidateInput> = {}): ResumeCandidateInput {
  return {
    sessionName: 'sess', tmuxSession: 'tmux-1', topicId: 42,
    resumeUuid: '11111111-1111-4111-8111-111111111111', cwd: '/tmp/project',
    reason: 'quota-shed', disposition: 'terminal', origin: 'autonomous',
    workEvidence: ['build-or-autonomous-active'], ...over,
  };
}

const STALE = 6 * 60_000;

// ── readHostKey ─────────────────────────────────────────────────────

describe('readHostKey (D2 host key)', () => {
  const UUID = '12345678-ABCD-4EF0-8123-456789ABCDEF';
  const ioreg = `+-o Root  <class IOPlatformExpertDevice>\n    "IOPlatformUUID" = "${UUID}"\n`;
  function exec(map: { ioreg?: string | Error; sysctl?: string | Error }): { fn: HostKeyExec; calls: Array<{ file: string; opts: unknown }> } {
    const calls: Array<{ file: string; opts: unknown }> = [];
    const fn: HostKeyExec = (file, _args, opts) => {
      calls.push({ file, opts });
      const v = file === IOREG_PATH ? map.ioreg : map.sysctl;
      if (v instanceof Error) throw v;
      return v ?? '';
    };
    return { fn, calls };
  }

  it('returns the HMAC of the platform UUID keyed by the project name, never the raw id', () => {
    const { fn, calls } = exec({ ioreg, sysctl: '0\n' });
    const r = readHostKey('echo', { platform: 'darwin', exec: fn });
    expect(r.hostKey).toBe(hostKeyFromPlatformUuid('echo', UUID));
    expect(r.hostKey).toMatch(/^[0-9a-f]{64}$/);
    expect(r.hostKey).not.toContain(UUID.toLowerCase().slice(0, 8));
    expect(r.degraded).toBe(false);
    // Absolute paths, 2 s timeout, SIGKILL.
    expect(calls.map((c) => c.file)).toEqual([IOREG_PATH, SYSCTL_PATH]);
    for (const c of calls) expect(c.opts).toMatchObject({ timeout: 2000, killSignal: 'SIGKILL' });
  });

  it('a different project name gives a different key for the same machine', () => {
    expect(hostKeyFromPlatformUuid('a', UUID)).not.toBe(hostKeyFromPlatformUuid('b', UUID));
  });

  it('leaves the key out (not degraded) on non-macOS and on a macOS virtual machine', () => {
    expect(readHostKey('echo', { platform: 'linux' })).toEqual({ absentReason: 'not-macos', degraded: false });
    const { fn } = exec({ ioreg, sysctl: '1' });
    expect(readHostKey('echo', { platform: 'darwin', exec: fn })).toEqual({ absentReason: 'virtual-machine', degraded: false });
  });

  it('leaves the key out (degraded) on every failure', () => {
    expect(readHostKey('echo', { platform: 'darwin', exec: exec({ ioreg: new Error('timeout') }).fn }).absentReason).toBe('ioreg-failed');
    expect(readHostKey('echo', { platform: 'darwin', exec: exec({ ioreg: 'nothing here', sysctl: '0' }).fn }).absentReason).toBe('ioreg-unusable');
    expect(readHostKey('echo', { platform: 'darwin', exec: exec({ ioreg, sysctl: new Error('x') }).fn }).absentReason).toBe('sysctl-failed');
    expect(readHostKey('echo', { platform: 'darwin', exec: exec({ ioreg, sysctl: 'maybe' }).fn }).absentReason).toBe('sysctl-unexpected');
    const r = readHostKey('', { platform: 'darwin', exec: exec({ ioreg, sysctl: '0' }).fn });
    expect(r).toEqual({ absentReason: 'project-name-missing', degraded: true });
  });

  it('parsePlatformUuid accepts only a canonical non-zero UUID', () => {
    expect(parsePlatformUuid(ioreg)).toBe(UUID);
    expect(parsePlatformUuid('"IOPlatformUUID" = "00000000-0000-0000-0000-000000000000"')).toBeNull();
    expect(parsePlatformUuid('"IOPlatformUUID" = "not-a-uuid"')).toBeNull();
  });
});

// ── recordedHolderIsLive ────────────────────────────────────────────

describe('recordedHolderIsLive (reused pid, one-sided 120 s)', () => {
  const SKEW = 120_000;
  const probes = (alive: boolean, start: number | null) => ({ pidAlive: () => alive, startOf: () => start });
  it('a dead pid is never live', () => {
    expect(recordedHolderIsLive(10, 1000, probes(false, 1000), SKEW)).toBe(false);
  });
  it('a live pid that started more than 120 s after the record is a reused pid', () => {
    expect(recordedHolderIsLive(10, 1000, probes(true, 1000 + SKEW + 1), SKEW)).toBe(false);
  });
  it('within the skew, earlier, unreadable or a missing recorded start counts as alive', () => {
    expect(recordedHolderIsLive(10, 1000, probes(true, 1000 + SKEW), SKEW)).toBe(true);
    expect(recordedHolderIsLive(10, 1000, probes(true, 0), SKEW)).toBe(true);
    expect(recordedHolderIsLive(10, 1000, probes(true, null), SKEW)).toBe(true);
    expect(recordedHolderIsLive(10, undefined, probes(true, 999_999), SKEW)).toBe(true);
    expect(recordedHolderIsLive(10, 1000, { pidAlive: () => true, startOf: () => { throw new Error('ps'); } }, SKEW)).toBe(true);
  });
});

// ── Lock record ─────────────────────────────────────────────────────

describe('lock record fields and parsing (D2)', () => {
  it('a written lock carries pid, hostname, hostKey, acquiredAt, token and procStart, and no startedAt', () => {
    const { q } = makeQueue({ deps: { hostKey: KEY_A, procStart: 1234 } });
    expect(q.start()).toBe(true);
    const lock = readLock();
    expect(lock.pid).toBe(process.pid);
    expect(lock.hostname).toBe('this-host');
    expect(lock.hostKey).toBe(KEY_A);
    expect(typeof lock.acquiredAt).toBe('string');
    expect(lock.token).toMatch(/^[0-9a-f]{32}$/);
    expect(lock.procStart).toBe(1234);
    expect(lock).not.toHaveProperty('startedAt');
    q.stop();
  });

  it('a keyless machine writes no hostKey field', () => {
    const { q } = makeQueue();
    q.start();
    expect(readLock()).not.toHaveProperty('hostKey');
    q.stop();
  });

  it('the lock file is mode 0600 and no temp file is left behind', () => {
    const { q } = makeQueue();
    q.start();
    expect(fs.statSync(lockPath()).mode & 0o777).toBe(0o600);
    expect(fs.readdirSync(path.dirname(lockPath())).filter((n) => n.includes('.tmp-'))).toEqual([]);
    q.stop();
  });

  it('parseResumeQueueLock enforces the field limits', () => {
    expect(parseResumeQueueLock(JSON.stringify({ pid: 5, hostname: 'h'.repeat(255) }))?.hostname).toHaveLength(255);
    expect(parseResumeQueueLock(JSON.stringify({ pid: 5, hostname: 'h'.repeat(256) }))).toBeNull();
    expect(parseResumeQueueLock(JSON.stringify({ pid: 5, hostKey: 'k'.repeat(65) }))).toBeNull();
    expect(parseResumeQueueLock(JSON.stringify({ pid: 5, token: 't'.repeat(33) }))).toBeNull();
    expect(parseResumeQueueLock(JSON.stringify({ pid: -1 }))).toBeNull();
    expect(parseResumeQueueLock(JSON.stringify({ pid: 1.5 }))).toBeNull();
    expect(parseResumeQueueLock('[1,2]')).toBeNull();
    expect(parseResumeQueueLock('{')).toBeNull();
  });

  it('a valid record with a 255-character hostname classifies normally (same host, dead pid → reclaimed)', () => {
    const long = 'h'.repeat(255);
    writeLock({ pid: fixturePid(99999), hostname: long });
    const { q } = makeQueue({ deps: { hostname: () => long } });
    expect(q.start()).toBe(true);
    q.stop();
  });

  it('a fresh unparseable or oversized lock is left alone (it may be part-way written)', () => {
    writeLock({});
    fs.writeFileSync(lockPath(), '{"pid":');
    const { q } = makeQueue();
    expect(q.start()).toBe(false);
    expect(q.isDisabled()).toBe(DISABLED_REASON_TEXT.partialLock);
    fs.writeFileSync(lockPath(), 'x'.repeat(5000));
    const second = makeQueue();
    expect(second.q.start()).toBe(false);
    expect(second.q.isDisabled()).toBe(DISABLED_REASON_TEXT.partialLock);
  });

  it('a stale unparseable lock is reclaimed at boot after the 5-minute wait', () => {
    writeLock({});
    fs.writeFileSync(lockPath(), '{"pid":');
    const t = new Date(Date.now() - STALE);
    fs.utimesSync(lockPath(), t, t);
    const { q } = makeQueue();
    expect(q.start()).toBe(true);
    q.stop();
  });

  it('a FIFO in place of the lock is never opened: the acquire returns, disabled for now', () => {
    if (process.platform === 'win32') return;
    fs.mkdirSync(path.dirname(lockPath()), { recursive: true });
    execFileSync('mkfifo', [lockPath()]);
    const { q } = makeQueue();
    expect(q.start()).toBe(false);
    expect(q.isDisabled()).toBe(DISABLED_REASON_TEXT.retrying);
  });
});

// ── Classification ──────────────────────────────────────────────────

describe('lock classification (D2)', () => {
  it('equal key + same hostname: today\'s same-host path (live pid, fresh heartbeat → refused)', () => {
    writeLock({ pid: fixturePid(4242), hostname: 'this-host', hostKey: KEY_A });
    const { q, aggregated } = makeQueue({ deps: { hostKey: KEY_A, pidAlive: (p) => p === fixturePid(4242) } });
    expect(q.start()).toBe(false);
    expect(q.isDisabled()).toBe(DISABLED_REASON_TEXT.liveLocalHolder);
    expect(aggregated.some((a) => a.kind === 'lock-live-other')).toBe(true);
  });

  it('equal key + different hostname (a rename): a dead pid on local storage is reclaimed even with the fleet gate off', () => {
    writeLock({ pid: fixturePid(99999), hostname: 'old-name', hostKey: KEY_A });
    const { q, audits } = makeQueue({ deps: { hostKey: KEY_A }, cfg: { autoHealStaleHostLock: false } });
    expect(q.start()).toBe(true);
    expect(readLock().hostname).toBe('this-host');
    expect(audits.some((a) => a.event === 'lock-renamed-host-reclaimed' && a.keyMatch === true)).toBe(true);
    q.stop();
  });

  it('a rename never reclaims a live pid, even with a stale heartbeat', () => {
    writeLock({ pid: fixturePid(4242), hostname: 'old-name', hostKey: KEY_A }, STALE);
    const { q } = makeQueue({ deps: { hostKey: KEY_A, pidAlive: (p) => p === fixturePid(4242) } });
    expect(q.start()).toBe(false);
    expect(q.isDisabled()).toBe(DISABLED_REASON_TEXT.liveLocalHolder);
  });

  it('a rename on storage that does not read as local is not reclaimed', () => {
    writeLock({ pid: fixturePid(99999), hostname: 'old-name', hostKey: KEY_A });
    const { q } = makeQueue({ deps: { hostKey: KEY_A, isStateDirHostLocal: () => false } });
    expect(q.start()).toBe(false);
    expect(q.isDisabled()).toBe(DISABLED_REASON_TEXT.notLocal);
  });

  it('different keys + same hostname on local storage: the same-host path', () => {
    writeLock({ pid: fixturePid(99999), hostname: 'this-host', hostKey: KEY_B });
    const { q } = makeQueue({ deps: { hostKey: KEY_A } });
    expect(q.start()).toBe(true);
    q.stop();
  });

  it('different keys + same hostname on shared storage: foreign, and the pid is never probed with the gate off', () => {
    writeLock({ pid: fixturePid(99999), hostname: 'this-host', hostKey: KEY_B });
    let probed = false;
    const { q } = makeQueue({
      deps: { hostKey: KEY_A, isStateDirHostLocal: () => false, pidAlive: () => { probed = true; return false; } },
      cfg: { autoHealStaleHostLock: false },
    });
    expect(q.start()).toBe(false);
    expect(probed).toBe(false);
    expect(q.isDisabled()).toBe(DISABLED_REASON_TEXT.notHealable);
  });

  it('a copied lock (a different key from another machine) is never more trusted than today', () => {
    writeLock({ pid: fixturePid(99999), hostname: 'other-mac', hostKey: KEY_B }, STALE);
    const off = makeQueue({ deps: { hostKey: KEY_A }, cfg: { autoHealStaleHostLock: false } });
    expect(off.q.start()).toBe(false);
    expect(off.q.isDisabled()).toBe(DISABLED_REASON_TEXT.notHealable);
    // With the fleet gate on, today's foreign heal applies (dead + stale + local).
    const on = makeQueue({ deps: { hostKey: KEY_A }, cfg: { autoHealStaleHostLock: true } });
    expect(on.q.start()).toBe(true);
    on.q.stop();
  });

  it('a keyless lock with a different hostname keeps today\'s rule (foreign; gate decides)', () => {
    writeLock({ pid: fixturePid(99999), hostname: 'other-host' }, STALE);
    const { q } = makeQueue({ deps: { hostKey: KEY_A }, cfg: { autoHealStaleHostLock: false } });
    expect(q.start()).toBe(false);
    expect(q.isDisabled()).toBe(DISABLED_REASON_TEXT.notHealable);
  });

  it('EPERM from the pid probe counts as alive', () => {
    writeLock({ pid: fixturePid(4242), hostname: 'this-host' });
    const kill = vi.spyOn(process, 'kill').mockImplementation(((pid: number) => {
      if (pid === fixturePid(4242)) { const e = new Error('EPERM') as NodeJS.ErrnoException; e.code = 'EPERM'; throw e; }
      return true;
    }) as typeof process.kill);
    const { q } = makeQueue({ deps: { pidAlive: undefined } });
    expect(q.start()).toBe(false);
    expect(q.isDisabled()).toBe(DISABLED_REASON_TEXT.liveLocalHolder);
    kill.mockRestore();
  });

  it('boot recognises a reused pid on a key-matched lock (live pid started >120 s after the record)', () => {
    const recorded = Date.now() - 3600_000;
    writeLock({ pid: fixturePid(4242), hostname: 'this-host', hostKey: KEY_A, procStart: recorded });
    const { q, audits } = makeQueue({
      deps: { hostKey: KEY_A, pidAlive: (p) => p === fixturePid(4242), processStartOf: () => recorded + 10 * 60_000 },
    });
    expect(q.start()).toBe(true);
    expect(audits.some((a) => a.event === 'lock-pid-reused')).toBe(true);
    q.stop();
  });

  it('the reused-pid check is key-matched only, and pid 1 or a future procStart counts as alive', () => {
    const recorded = Date.now() - 3600_000;
    // Keyless: no reused-pid check.
    writeLock({ pid: fixturePid(4242), hostname: 'this-host', procStart: recorded });
    const keyless = makeQueue({ deps: { pidAlive: (p) => p === fixturePid(4242), processStartOf: () => Date.now() } });
    expect(keyless.q.start()).toBe(false);
    // pid 1.
    writeLock({ pid: 1, hostname: 'this-host', hostKey: KEY_A, procStart: recorded });
    const init = makeQueue({ deps: { hostKey: KEY_A, pidAlive: (p) => p === 1, processStartOf: () => Date.now() } });
    expect(init.q.start()).toBe(false);
    // A procStart in the far future.
    writeLock({ pid: fixturePid(4242), hostname: 'this-host', hostKey: KEY_A, procStart: Date.now() + 3600_000 });
    const future = makeQueue({ deps: { hostKey: KEY_A, pidAlive: (p) => p === fixturePid(4242), processStartOf: () => Date.now() } });
    expect(future.q.start()).toBe(false);
  });

  it('audit rows and GET never carry the hostKey value', () => {
    writeLock({ pid: fixturePid(99999), hostname: 'other-mac', hostKey: KEY_B }, STALE);
    const { q, audits } = makeQueue({ deps: { hostKey: KEY_A }, cfg: { autoHealStaleHostLock: false } });
    q.start();
    const text = JSON.stringify(audits) + JSON.stringify(q.snapshot());
    expect(text).not.toContain(KEY_A);
    expect(text).not.toContain(KEY_B);
    expect(audits.some((a) => a.keyMatch === false)).toBe(true);
  });

  it('no disabledReason carries a hostname, path, or deletion instruction', () => {
    for (const text of Object.values(DISABLED_REASON_TEXT)) {
      expect(text).toMatch(/^Revival queue disabled/);
      expect(text).not.toMatch(/delete|\.lock|resume-queue|\/state/i);
      expect(text).toMatch(/disabled/i);
    }
  });
});

// ── Atomic create and takeover ──────────────────────────────────────

describe('atomic lock publish and takeover (D2)', () => {
  it('an existing lock makes the link() create lose; the loser does not hold it', () => {
    const { q } = makeQueue();
    // Simulate a racer creating the lock between classification and publish.
    const link = vi.spyOn(fs, 'linkSync').mockImplementationOnce((src, dst) => {
      fs.writeFileSync(dst as string, JSON.stringify({ pid: fixturePid(4242), hostname: 'this-host', token: 'f'.repeat(32) }));
      const e = new Error('EEXIST') as NodeJS.ErrnoException; e.code = 'EEXIST'; throw e;
    });
    expect(q.start()).toBe(false);
    link.mockRestore();
    expect(q.isDisabled()).toBe(DISABLED_REASON_TEXT.lostRace);
    expect(readLock().pid).toBe(fixturePid(4242));
    expect(fs.readdirSync(path.dirname(lockPath())).filter((n) => n.includes('.tmp-'))).toEqual([]);
  });

  it('falls back to an exclusive create where link() is not supported', () => {
    const link = vi.spyOn(fs, 'linkSync').mockImplementation(() => {
      const e = new Error('ENOTSUP') as NodeJS.ErrnoException; e.code = 'ENOTSUP'; throw e;
    });
    const { q } = makeQueue();
    expect(q.start()).toBe(true);
    link.mockRestore();
    expect(readLock().pid).toBe(process.pid);
    q.stop();
  });

  it('a temp-name collision retries with a fresh token, at most three times, and never unlinks a temp it did not create', () => {
    fs.mkdirSync(path.dirname(lockPath()), { recursive: true });
    const realOpen = fs.openSync.bind(fs) as typeof fs.openSync;
    const tempNames: string[] = [];
    vi.spyOn(fs, 'openSync').mockImplementation(((p: fs.PathLike, flags?: fs.OpenMode, mode?: fs.Mode) => {
      if (String(p).includes('.resume-queue.lock.tmp-') && flags === 'wx') {
        tempNames.push(String(p));
        const e = new Error('EEXIST') as NodeJS.ErrnoException; e.code = 'EEXIST'; throw e;
      }
      return realOpen(p, flags, mode);
    }) as typeof fs.openSync);
    const unlink = vi.spyOn(SafeFsExecutor, 'safeUnlinkSync');
    const { q, audits } = makeQueue();
    expect(q.start()).toBe(false);
    expect(tempNames).toHaveLength(3);
    expect(new Set(tempNames).size).toBe(3); // a fresh token each time
    expect(unlink.mock.calls.filter((c) => String(c[0]).includes('.tmp-'))).toHaveLength(0);
    expect(audits.some((a) => a.event === 'lock-temp-name-exhausted')).toBe(true);
    expect(fs.existsSync(lockPath())).toBe(false);
  });

  it('a takeover aborts when the lock changed between classification and unlink', () => {
    writeLock({ pid: fixturePid(99999), hostname: 'this-host', token: 'a'.repeat(32) });
    const realLstat = fs.lstatSync.bind(fs) as typeof fs.lstatSync;
    let lockReads = 0;
    vi.spyOn(fs, 'lstatSync').mockImplementation(((p: fs.PathLike, o?: fs.StatSyncOptions) => {
      if (String(p) === lockPath()) {
        lockReads += 1;
        // The takeover's re-read: a new holder wrote the lock after classification.
        if (lockReads === 2) fs.writeFileSync(lockPath(), JSON.stringify({ pid: fixturePid(4242), hostname: 'this-host', token: 'b'.repeat(32) }));
      }
      return realLstat(p, o as never);
    }) as typeof fs.lstatSync);
    const unlink = vi.spyOn(SafeFsExecutor, 'safeUnlinkSync');
    const { q, audits } = makeQueue();
    expect(q.start()).toBe(false);
    expect(unlink.mock.calls.filter((c) => String(c[0]) === lockPath())).toHaveLength(0);
    expect(audits.some((a) => a.event === 'lock-takeover-aborted-changed')).toBe(true);
    vi.restoreAllMocks();
    expect(readLock().pid).toBe(fixturePid(4242));
  });
});

// ── Shutdown and writes ─────────────────────────────────────────────

describe('shutdown and the write contract (D2)', () => {
  it('stop() removes the lock only when its pid and token are ours', () => {
    const { q, audits } = makeQueue();
    q.start();
    fs.writeFileSync(lockPath(), JSON.stringify({ pid: process.pid, hostname: 'this-host', token: 'c'.repeat(32) }));
    q.stop();
    expect(fs.existsSync(lockPath())).toBe(true);
    expect(audits.some((a) => a.event === 'lock-release-skipped-not-own')).toBe(true);

    SafeFsExecutor.safeUnlinkSync(lockPath(), { operation: 'test reset' });
    const second = makeQueue();
    second.q.start();
    second.q.stop();
    expect(fs.existsSync(lockPath())).toBe(false);
  });

  it('a disabled queue never writes the state file (a stop-all cannot erase the waiting list)', () => {
    fs.mkdirSync(path.dirname(statePath()), { recursive: true });
    const before = JSON.stringify({ version: 1, paused: false, entries: [{ id: 'x', status: 'queued', topicId: 1 }], tombstones: [] });
    fs.writeFileSync(statePath(), before);
    writeLock({ pid: 1, hostname: 'other-host' });
    const { q } = makeQueue({ cfg: { autoHealStaleHostLock: false } });
    expect(q.start()).toBe(false);
    expect(q.pause('autonomous stop-all')).toBe('not-applied');
    expect(q.isPaused()).toBe(false);
    expect(q.considerEnqueue(candidate()).why).toBe('queue-disabled');
    expect(fs.readFileSync(statePath(), 'utf-8')).toBe(before);
  });

  it('a transition whose write fails leaves memory and disk unchanged and reports io-failed', () => {
    const { q } = makeQueue();
    q.start();
    const d = q.considerEnqueue(candidate());
    const id = d.entry!.id;
    const rename = vi.spyOn(fs, 'renameSync').mockImplementationOnce(() => { throw new Error('EIO'); });
    expect(q.transition(id, 'cancelled')).toBe('io-failed');
    rename.mockRestore();
    expect(q.get(id)!.status).toBe('queued');
    expect(q.persistFailing()).toBe(true);
    expect(q.transition(id, 'cancelled')).toBe('written');
    expect(q.persistFailing()).toBe(false);
    q.stop();
  });

  it('a spawn follow-up whose write fails is kept and retried on the backoff, only for the same attempt', () => {
    let nowMs = 3_000_000_000_000;
    const { q } = makeQueue({ deps: { now: () => nowMs } });
    q.start();
    const id = q.considerEnqueue(candidate()).entry!.id;
    expect(q.transition(id, 'starting')).toBe('written');
    const attempt = q.attemptIdFor(id);
    const rename = vi.spyOn(fs, 'renameSync').mockImplementationOnce(() => { throw new Error('EIO'); });
    expect(q.settleAttempt(id, attempt, 'respawned')).toBe('io-failed');
    rename.mockRestore();
    expect(q.get(id)!.status).toBe('starting'); // never drained again while unsettled
    q.retryPendingWrites(); // backoff not yet due
    expect(q.get(id)!.status).toBe('starting');
    nowMs += 60_000;
    q.retryPendingWrites();
    expect(q.get(id)!.status).toBe('respawned');
    expect(q.settleAttempt(id, attempt, 'queued')).toBe('superseded');
    q.stop();
  });

  it('an enqueue whose write fails is not kept', () => {
    const { q } = makeQueue();
    q.start();
    const rename = vi.spyOn(fs, 'renameSync').mockImplementationOnce(() => { throw new Error('ENOSPC'); });
    expect(q.considerEnqueue(candidate()).why).toBe('persist-failed');
    rename.mockRestore();
    expect(q.list()).toHaveLength(0);
    q.stop();
  });
});
