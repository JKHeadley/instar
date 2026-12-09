/**
 * Unit tests for the machine-local pairing policy reader
 * (docs/specs/threadline-machine-local-pairing-policy.md, "The reader" and "Acceptance tests").
 *
 * Every test runs on a real temp directory with the real filesystem. Separate
 * PairingPolicyEngine instances stand in for separate server processes, and a fresh engine
 * stands in for a restart. The only spy is a pass-through on fs.fsyncSync (it changes nothing).
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  PairingPolicyEngine,
  MachinePairingPolicyRefusal,
  isMachinePairingPolicyRefusal,
  describeRestriction,
  pairingPolicyPaths,
  observationFileName,
  POLICY_CAPABILITY,
  MACHINE_PAIRING_POLICY_REFUSES,
  PAIR_REFUSED_OP,
  POLICY_FILE,
  MARKER_FILE,
  UNENROLL_FILE,
  AUDIT_FILE,
  OBSERVATION_TEMP_PREFIX,
  COMMIT_BACKOFF_MS,
  COMMIT_BREAKER_AFTER_MS,
  COMMIT_BREAKER_PROBE_MS,
  FULL_RESYNC_TOKEN_KIND,
  type FullResyncToken,
  type PairingPolicyResult,
  type PolicyDegradation,
} from '../../src/threadline/MachineLocalPairingPolicy.js';

// ── helpers ──────────────────────────────────────────────────────────

const IS_ROOT = typeof process.getuid === 'function' && process.getuid() === 0;
const T0 = Date.parse('2026-12-08T12:00:00Z');

const gen = () => crypto.randomBytes(16).toString('hex');

let tmpRoot: string;
let sd: string; // the agent's state dir (.instar)
let clock: number;

function engine(extra: ConstructorParameters<typeof PairingPolicyEngine>[0] = {}): PairingPolicyEngine {
  return new PairingPolicyEngine({ now: () => clock, ...extra });
}

function paths() { return pairingPolicyPaths(sd); }

function writeJson(file: string, obj: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(obj));
}

function writePolicy(pairing: 'allow' | 'refuse', relay: 'allow' | 'never-acquire'): void {
  writeJson(paths().policy, { schema: 1, pairing, relay, reason: 'test', setAt: '2026-12-08T00:00:00Z' });
}

function writeMarker(g: string): void {
  writeJson(paths().marker, { schema: 1, generation: g, enrolledAt: '2026-12-08T00:00:00Z', by: 'Stewardship GO-1' });
}

function writeUnenroll(g: string): void {
  writeJson(paths().unenroll, { schema: 1, generation: g, at: '2026-12-08T01:00:00Z', by: 'Stewardship', goId: 'GO-2' });
}

function rm(file: string): void {
  SafeFsExecutor.safeUnlinkSync(file, { operation: 'tests/unit/MachineLocalPairingPolicy.test.ts' });
}

function versions(): number[] {
  const dir = paths().localDir;
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .map(n => /^threadline-pairing-observed\.(\d+)\.json$/.exec(n))
    .filter((m): m is RegExpExecArray => !!m)
    .map(m => Number(m[1]))
    .sort((a, b) => a - b);
}

function readVersion(seq: number): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(paths().observation(seq), 'utf8'));
}

function auditLines(): Array<Record<string, unknown>> {
  const f = paths().audit;
  if (!fs.existsSync(f)) return [];
  return fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).flatMap(l => {
    try { return [JSON.parse(l)]; } catch { return []; }
  });
}

/** Every path under the tmp root with its kind, size and mtime: a "nothing was written" fingerprint. */
function tree(): string {
  const out: string[] = [];
  const walk = (p: string) => {
    let st: fs.Stats;
    try { st = fs.lstatSync(p); } catch { return; }
    out.push(`${path.relative(tmpRoot, p)}|${st.isDirectory() ? 'd' : st.isSymbolicLink() ? 'l' : 'f'}|${st.isDirectory() ? '' : st.size}|${st.mtimeMs}`);
    if (st.isDirectory()) {
      let names: string[] = [];
      try { names = fs.readdirSync(p); } catch { /* unreadable dir: its listing is part of the fingerprint */ }
      for (const n of names.sort()) walk(path.join(p, n));
    }
  };
  walk(tmpRoot);
  return out.join('\n');
}

function openFdCount(): number {
  return fs.readdirSync(process.platform === 'linux' ? '/proc/self/fd' : '/dev/fd').length;
}

/** Restore permissions everywhere so cleanup can remove the tree. */
function unlockAll(p: string): void {
  let st: fs.Stats;
  try { st = fs.lstatSync(p); } catch { return; }
  if (st.isSymbolicLink()) return;
  try { fs.chmodSync(p, st.isDirectory() ? 0o700 : 0o600); } catch { /* best effort */ }
  if (st.isDirectory()) for (const n of fs.readdirSync(p)) unlockAll(path.join(p, n));
}

/** Enroll with generation g: write policy+marker and run one enforcement read. */
function enroll(e: PairingPolicyEngine, g: string, pairing: 'allow' | 'refuse' = 'refuse', relay: 'allow' | 'never-acquire' = 'never-acquire') {
  writePolicy(pairing, relay);
  writeMarker(g);
  return e.enforce(sd);
}

/** Unenroll generation g the documented way: remove the marker, write the unenroll file, enforce. */
function unenroll(e: PairingPolicyEngine, g: string) {
  if (fs.existsSync(paths().marker)) rm(paths().marker);
  writeUnenroll(g);
  return e.enforce(sd);
}

const resyncToken = (): FullResyncToken => ({
  kind: FULL_RESYNC_TOKEN_KIND, resyncId: 'resync-1', mainCursor: 99, pinStateDurable: true, cursorDurable: true,
});

beforeEach(() => {
  tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mlpp-'));
  sd = path.join(tmpRoot, '.instar');
  fs.mkdirSync(sd);
  clock = T0;
});

afterEach(() => {
  vi.restoreAllMocks();
  unlockAll(tmpRoot);
  SafeFsExecutor.safeRmSync(tmpRoot, { recursive: true, force: true, operation: 'tests/unit/MachineLocalPairingPolicy.test.ts' });
});

// ── frozen values ────────────────────────────────────────────────────

describe('frozen values and the refusal type', () => {
  it('exposes the frozen wire values and capability', () => {
    expect(POLICY_CAPABILITY).toBe('machine-local-pairing-policy');
    expect(MACHINE_PAIRING_POLICY_REFUSES).toBe('machine-pairing-policy-refuses');
    expect(PAIR_REFUSED_OP).toBe('pair-refused');
  });

  it('MachinePairingPolicyRefusal carries code, status and source', () => {
    const err = new MachinePairingPolicyRefusal('invite-create', 'file');
    expect(err).toBeInstanceOf(Error);
    expect(err.code).toBe('machine-pairing-policy-refuses');
    expect(err.httpStatus).toBe(403);
    expect(err.controlOp).toBe('pair-refused');
    expect(isMachinePairingPolicyRefusal(err)).toBe(true);
    expect(isMachinePairingPolicyRefusal(new Error('x'))).toBe(false);
  });

  it('path constants resolve inside the state dir', () => {
    const p = paths();
    expect(p.policy).toBe(path.join(sd, 'machine', POLICY_FILE));
    expect(p.marker).toBe(path.join(sd, 'machine', MARKER_FILE));
    expect(p.unenroll).toBe(path.join(sd, 'machine', UNENROLL_FILE));
    expect(p.audit).toBe(path.join(sd, 'state', 'machine-local', AUDIT_FILE));
    expect(p.observation(3)).toBe(path.join(sd, 'state', 'machine-local', observationFileName(3)));
  });
});

// ── never enrolled / fast path ───────────────────────────────────────

describe('never-enrolled hosts', () => {
  it('no folders: allow + allow on the fast path, nothing created or written (enforce and peek)', () => {
    const before = tree();
    const e = engine();
    for (let i = 0; i < 3; i++) {
      const r = e.enforce(sd);
      expect(r).toMatchObject({ pairing: 'allow', relay: 'allow', source: 'none', fastPath: true, requiredMode: false });
      expect(e.peek(sd).fastPath).toBe(true);
    }
    expect(tree()).toBe(before);
    expect(fs.existsSync(paths().machineDir)).toBe(false);
    expect(fs.existsSync(paths().localDir)).toBe(false);
  });

  it('real folders holding none of the five files take the fast path too', () => {
    fs.mkdirSync(paths().machineDir, { recursive: true });
    fs.writeFileSync(path.join(paths().machineDir, 'identity.json'), '{}');
    fs.mkdirSync(paths().localDir, { recursive: true });
    const before = tree();
    expect(engine().enforce(sd)).toMatchObject({ pairing: 'allow', relay: 'allow', fastPath: true });
    expect(tree()).toBe(before);
  });

  it('a policy-only refuse file decides, and no observation is ever written', () => {
    writePolicy('refuse', 'never-acquire');
    const e = engine();
    const r = e.enforce(sd);
    expect(r).toMatchObject({ pairing: 'refuse', relay: 'never-acquire', source: 'file', requiredMode: false, fastPath: false });
    e.enforce(sd);
    expect(fs.existsSync(paths().localDir)).toBe(false);
    expect(versions()).toEqual([]);
  });

  it('a policy-only allow file decides allow', () => {
    writePolicy('allow', 'allow');
    expect(engine().enforce(sd)).toMatchObject({ pairing: 'allow', relay: 'allow', source: 'file' });
  });

  it('policy deleted mid-run on a never-enrolled host returns to today', () => {
    const e = engine();
    writePolicy('refuse', 'never-acquire');
    expect(e.enforce(sd).pairing).toBe('refuse');
    rm(paths().policy);
    expect(e.enforce(sd)).toMatchObject({ pairing: 'allow', relay: 'allow', source: 'none' });
  });

  it('a symlinked machine folder (to an allow folder) is not fast path and refuses', () => {
    const elsewhere = path.join(tmpRoot, 'allow-folder');
    fs.mkdirSync(elsewhere);
    writeJson(path.join(elsewhere, POLICY_FILE), { schema: 1, pairing: 'allow', relay: 'allow', reason: 'x', setAt: 'x' });
    fs.symlinkSync(elsewhere, paths().machineDir);
    const r = engine().enforce(sd);
    expect(r).toMatchObject({ pairing: 'refuse', relay: 'never-acquire', source: 'invalid', fastPath: false });
    expect(r.problem).toMatch(/symlink/);
    expect(engine().peek(sd).source).toBe('invalid');
  });

  it('a non-directory machine folder refuses', () => {
    fs.writeFileSync(paths().machineDir, 'not a dir');
    expect(engine().enforce(sd)).toMatchObject({ pairing: 'refuse', source: 'invalid' });
  });

  it('a symlinked machine-local folder pointing out of tree refuses', () => {
    const outside = path.join(tmpRoot, 'outside');
    fs.mkdirSync(outside);
    fs.mkdirSync(path.join(sd, 'state'));
    fs.symlinkSync(outside, paths().localDir);
    expect(engine().enforce(sd)).toMatchObject({ pairing: 'refuse', source: 'invalid' });
  });

  it.skipIf(IS_ROOT)('an unreadable machine folder (EACCES) refuses instead of looking never-enrolled', () => {
    fs.mkdirSync(paths().machineDir);
    fs.chmodSync(paths().machineDir, 0o000);
    const r = engine().enforce(sd);
    expect(r).toMatchObject({ pairing: 'refuse', relay: 'never-acquire', source: 'unreadable', fastPath: false });
    expect(r.problem).toMatch(/EACCES/);
  });
});

// ── path integrity ───────────────────────────────────────────────────

describe('path integrity', () => {
  it('a symlinked policy file is invalid', () => {
    const real = path.join(tmpRoot, 'real-policy.json');
    writeJson(real, { schema: 1, pairing: 'allow', relay: 'allow', reason: 'x', setAt: 'x' });
    fs.mkdirSync(paths().machineDir);
    fs.symlinkSync(real, paths().policy);
    const r = engine().enforce(sd);
    expect(r).toMatchObject({ pairing: 'refuse', source: 'invalid', policy: null, marker: null, observation: null });
    expect(r.problem).toBe(`${POLICY_FILE}: symlink`);
  });

  it('a parent swapped between the two lstat walks is caught by the inode comparison', () => {
    writePolicy('allow', 'allow');
    let swapped = false;
    const e = engine({
      testHooks: {
        betweenWalks: (file) => {
          if (swapped || !file.endsWith(POLICY_FILE)) return;
          swapped = true;
          const dir = paths().machineDir;
          fs.renameSync(dir, `${dir}.old`);
          fs.mkdirSync(dir);
          fs.copyFileSync(path.join(`${dir}.old`, POLICY_FILE), path.join(dir, POLICY_FILE));
        },
      },
    });
    const r = e.enforce(sd);
    expect(swapped).toBe(true);
    expect(r).toMatchObject({ pairing: 'refuse', source: 'invalid' });
    expect(r.problem).toMatch(/parent-changed-during-read/);
  });

  it('closed schemas: extra keys, unknown schema, bad values and non-JSON are invalid', () => {
    const e = engine();
    const cases: Array<[unknown, RegExp]> = [
      [{ schema: 1, pairing: 'refuse', relay: 'never-acquire', reason: 'x', setAt: 'x', note: 'hi' }, /extra-key: note/],
      [{ schema: 2, pairing: 'refuse', relay: 'never-acquire', reason: 'x', setAt: 'x' }, /unknown-schema/],
      [{ schema: 1, pairing: 'maybe', relay: 'never-acquire', reason: 'x', setAt: 'x' }, /bad-value: pairing/],
      [{ schema: 1, pairing: 'refuse', relay: 'never-acquire', reason: 'x' }, /missing-key: setAt/],
    ];
    for (const [obj, re] of cases) {
      writeJson(paths().policy, obj);
      const r = e.enforce(sd);
      expect(r.source).toBe('invalid');
      expect(r.problem).toMatch(re);
    }
    fs.writeFileSync(paths().policy, '{not json');
    expect(e.enforce(sd).problem).toMatch(/not-json/);
  });

  it('1,000 failing reads leak no descriptors', () => {
    fs.mkdirSync(paths().machineDir);
    fs.writeFileSync(paths().policy, '{not json'); // opened, read, then refused
    fs.writeFileSync(paths().marker, 'x'.repeat(70 * 1024)); // too large
    const e = engine();
    e.enforce(sd);
    const before = openFdCount();
    for (let i = 0; i < 1000; i++) {
      expect(e.enforce(sd).pairing).toBe('refuse');
      expect(e.peek(sd).pairing).toBe('refuse');
    }
    expect(openFdCount()).toBeLessThanOrEqual(before);
  });
});

// ── enrollment and the latch ─────────────────────────────────────────

describe('enrollment, latch and evaluation steps', () => {
  it('first marker sighting creates the folder and writes the observation exactly once', () => {
    const g = gen();
    const e = engine();
    const r = enroll(e, g);
    expect(r).toMatchObject({ pairing: 'refuse', relay: 'never-acquire', source: 'file', requiredMode: true, generation: g });
    expect(r.observation).toMatchObject({ seq: 1, mode: 'required', generation: g });
    for (let i = 0; i < 5; i++) e.enforce(sd);
    expect(versions()).toEqual([1]);
    const lines = auditLines();
    expect(lines.map(l => l.kind)).toEqual(['intent', 'committed']);
    expect(lines[0].transitionId).toBe(lines[1].transitionId);
    expect(readVersion(1).transitionId).toBe(lines[0].transitionId);
  });

  it('enrolled with an allow/allow policy: the policy decides, but the host is still restricted', () => {
    const r = enroll(engine(), gen(), 'allow', 'allow');
    expect(r).toMatchObject({ pairing: 'allow', relay: 'allow', source: 'file', requiredMode: true });
    expect(describeRestriction(r).restricted).toBe(true);
  });

  it('enrolled with the policy missing: refuse, required-missing', () => {
    const e = engine();
    writeMarker(gen());
    const r = e.enforce(sd);
    expect(r).toMatchObject({ pairing: 'refuse', relay: 'never-acquire', source: 'required-missing', requiredMode: true });
    expect(versions()).toEqual([1]);
  });

  it('a valid marker beside an invalid policy is latched first, then step 1 refuses', () => {
    fs.mkdirSync(paths().machineDir);
    fs.writeFileSync(paths().policy, 'garbage');
    const g = gen();
    writeMarker(g);
    const r = engine().enforce(sd);
    expect(r.source).toBe('invalid');
    expect(versions()).toEqual([1]);
    expect(readVersion(1)).toMatchObject({ mode: 'required', generation: g });
  });

  it('a valid marker beside an unenroll file for it is latched first, then unenroll-with-marker', () => {
    const g = gen();
    writePolicy('allow', 'allow');
    writeMarker(g);
    writeUnenroll(g);
    const r = engine().enforce(sd);
    expect(r).toMatchObject({ pairing: 'refuse', source: 'unenroll-with-marker' });
    expect(readVersion(1)).toMatchObject({ mode: 'required', generation: g });
    expect(r.degradations.map(d => d.key)).toContain('machinePolicy:unenroll-with-marker');
  });

  it('policy deleted mid-run on an enrolled host refuses', () => {
    const e = engine();
    enroll(e, gen(), 'allow', 'allow');
    rm(paths().policy);
    expect(e.enforce(sd)).toMatchObject({ pairing: 'refuse', source: 'required-missing' });
  });

  it('marker removed: refused on every read, across a restart, and with a failing audit append; the observation never changes', () => {
    const g = gen();
    const e = engine();
    enroll(e, g, 'allow', 'allow');
    rm(paths().marker);
    const obsBefore = fs.readFileSync(paths().observation(1), 'utf8');
    for (let i = 0; i < 3; i++) expect(e.enforce(sd)).toMatchObject({ pairing: 'refuse', source: 'marker-removed', requiredMode: true });
    expect(engine().enforce(sd).source).toBe('marker-removed'); // fresh process
    if (!IS_ROOT) {
      fs.chmodSync(paths().audit, 0o444);
      expect(engine().enforce(sd).source).toBe('marker-removed');
      fs.chmodSync(paths().audit, 0o600);
    }
    expect(fs.readFileSync(paths().observation(1), 'utf8')).toBe(obsBefore);
    expect(versions()).toEqual([1]);
  });

  it('a marker replaced with a new generation (no unenroll) retires the old one in the same write', () => {
    const e = engine();
    const g1 = gen();
    const g2 = gen();
    enroll(e, g1);
    writeMarker(g2);
    const r = e.enforce(sd);
    expect(r).toMatchObject({ requiredMode: true, generation: g2 });
    expect(readVersion(2)).toMatchObject({ mode: 'required', generation: g2, retiredGenerations: [g1] });
    writeMarker(g1);
    expect(e.enforce(sd).source).toBe('replayed-marker');
    expect(engine().enforce(sd).source).toBe('replayed-marker');
  });

  it('an invalid observation beside a valid new marker is never overwritten', () => {
    fs.mkdirSync(paths().localDir, { recursive: true });
    fs.writeFileSync(paths().observation(1), '{"broken":');
    writeMarker(gen());
    writePolicy('allow', 'allow');
    const r = engine().enforce(sd);
    expect(r).toMatchObject({ pairing: 'refuse', source: 'invalid' });
    expect(fs.readFileSync(paths().observation(1), 'utf8')).toBe('{"broken":');
    expect(versions()).toEqual([1]);
    expect(auditLines()).toEqual([]);
  });
});

// ── unenrollment ─────────────────────────────────────────────────────

describe('explicit unenrollment', () => {
  it('valid matching unenroll with the marker absent: audit, then relax', () => {
    const g = gen();
    const e = engine();
    enroll(e, g, 'refuse', 'never-acquire');
    rm(paths().policy);
    const r = unenroll(e, g);
    expect(r).toMatchObject({ pairing: 'allow', relay: 'allow', source: 'none', requiredMode: false });
    expect(readVersion(2)).toMatchObject({ mode: 'unenrolled', generation: g, retiredGenerations: [g], transition: 'unenroll' });
    const unenrollLines = auditLines().filter(l => l.transition === 'unenroll');
    expect(unenrollLines.map(l => l.kind)).toEqual(['intent', 'committed']);
    expect(unenrollLines[1]).toMatchObject({ unenrollByText: 'Stewardship', goId: 'GO-2', previousMode: 'required' });
    expect(r.lastUnenrollment).toMatchObject({ generation: g, goId: 'GO-2', byText: 'Stewardship' });
    // The leftover unenroll file is inert: no stale-unenroll degradation, no further writes.
    const r2 = e.enforce(sd);
    expect(r2.conditions.map(c => c.key)).not.toContain('machinePolicy:stale-unenroll');
    expect(versions()).toEqual([1, 2]);
  });

  it('peek reads a matching, uncommitted unenroll as refuse with pendingTransition "unenroll", and writes nothing', () => {
    const g = gen();
    const e = engine();
    enroll(e, g);
    rm(paths().marker);
    writeUnenroll(g);
    const before = tree();
    const p = engine().peek(sd);
    expect(p).toMatchObject({ pairing: 'refuse', relay: 'never-acquire', pendingTransition: 'unenroll' });
    expect(e.peek(sd).pendingTransition).toBe('unenroll');
    expect(tree()).toBe(before);
  });

  it('peek reads an unlatched marker as refuse with pendingTransition "latch", and writes nothing', () => {
    writePolicy('allow', 'allow');
    writeMarker(gen());
    const before = tree();
    const p = engine().peek(sd);
    expect(p).toMatchObject({ pairing: 'refuse', relay: 'never-acquire', pendingTransition: 'latch', requiredMode: true });
    expect(tree()).toBe(before);
    expect(fs.existsSync(paths().localDir)).toBe(false);
  });

  it('a stale or replayed unenroll generation is ignored with one degradation, and evaluation continues', () => {
    const g = gen();
    const e = engine();
    enroll(e, g);
    rm(paths().marker);
    writeUnenroll(gen());
    const r = e.enforce(sd);
    expect(r.source).toBe('marker-removed');
    expect(r.degradations.map(d => d.key)).toContain('machinePolicy:stale-unenroll');
    expect(e.enforce(sd).degradations.map(d => d.key)).not.toContain('machinePolicy:stale-unenroll');
    expect(versions()).toEqual([1]);
  });

  it.skipIf(IS_ROOT)('an audit-append failure keeps the host refused', () => {
    const g = gen();
    const e = engine();
    enroll(e, g);
    rm(paths().marker);
    writeUnenroll(g);
    fs.chmodSync(paths().audit, 0o444);
    const r = e.enforce(sd);
    expect(r).toMatchObject({ pairing: 'refuse', source: 'pending', pendingTransition: 'unenroll' });
    expect(versions()).toEqual([1]);
    expect(r.degradations.map(d => d.key)).toContain('machinePolicy:write-failed');
  });

  it('a crash between the intent and the version stays refused, then repeats idempotently', () => {
    const g = gen();
    // An allowing policy, so the completed unenrollment returns the host to allow (step 6).
    enroll(engine(), g, 'allow', 'allow');
    rm(paths().marker);
    writeUnenroll(g);
    const crashing = engine({ testHooks: { afterIntent: () => { throw new Error('simulated crash'); } } });
    expect(() => crashing.enforce(sd)).toThrow('simulated crash');
    expect(versions()).toEqual([1]);
    expect(engine().peek(sd).pairing).toBe('refuse');
    const r = engine().enforce(sd); // restart
    expect(r.pairing).toBe('allow');
    const intents = auditLines().filter(l => l.kind === 'intent' && l.transition === 'unenroll');
    expect(intents).toHaveLength(1); // deduplicated
    expect(versions()).toEqual([1, 2]);
  });

  it('a crash after the unenroll commit keeps the catch-up flag', () => {
    const g = gen();
    const e = engine();
    enroll(e, g, 'allow', 'allow');
    expect(e.setReplicationCatchUpRequired(sd, { mainCursor: 5, revocationCursor: 7 }).ok).toBe(true);
    rm(paths().marker);
    writeUnenroll(g);
    e.enforce(sd);
    const fresh = engine().enforce(sd);
    expect(fresh.catchUp).toMatchObject({ replicationCatchUpRequired: true, replicationMainCursor: 5, replicationRevocationCursor: 7 });
    expect(fresh).toMatchObject({ pairing: 'allow', relay: 'never-acquire', relayWithheldByCatchUp: true });
  });

  it('old marker put back after unenrollment is replayed-marker; a new generation re-enrolls', () => {
    const g1 = gen();
    const e = engine();
    enroll(e, g1);
    unenroll(e, g1);
    rm(paths().unenroll);
    writeMarker(g1);
    expect(e.enforce(sd).source).toBe('replayed-marker');
    expect(engine().enforce(sd).source).toBe('replayed-marker');
    const g2 = gen();
    writeMarker(g2);
    const r = e.enforce(sd);
    expect(r).toMatchObject({ requiredMode: true, generation: g2, source: 'file' });
  });

  it('G1 and G2 each enrolled and unenrolled: putting either marker back is replayed', () => {
    const e = engine();
    const g1 = gen();
    const g2 = gen();
    enroll(e, g1); unenroll(e, g1); rm(paths().unenroll);
    enroll(e, g2); unenroll(e, g2); rm(paths().unenroll);
    for (const g of [g1, g2]) {
      writeMarker(g);
      expect(e.enforce(sd).source).toBe('replayed-marker');
      expect(engine().enforce(sd).source).toBe('replayed-marker');
    }
  });

  it('a leftover G1 unenroll file does not block a G2 enrollment', () => {
    const e = engine();
    const g1 = gen();
    enroll(e, g1);
    unenroll(e, g1);
    const g2 = gen();
    writeMarker(g2);
    expect(e.enforce(sd)).toMatchObject({ requiredMode: true, generation: g2, source: 'file' });
    rm(paths().marker);
    expect(e.enforce(sd).source).toBe('marker-removed'); // the leftover G1 file does not unenroll G2
  });
});

// ── witnesses, stale, forged, missing ────────────────────────────────

describe('witnesses and tamper detection', () => {
  it('observation deleted while running, marker removed: observation-missing', () => {
    const g = gen();
    const e = engine();
    enroll(e, g);
    rm(paths().marker);
    rm(paths().observation(1));
    const r = e.enforce(sd);
    expect(r).toMatchObject({ pairing: 'refuse', source: 'observation-missing', requiredMode: true });
    expect(r.degradations.map(d => d.key)).toContain('machinePolicy:observation-missing');
  });

  it('observation AND audit deleted while running: the in-memory witness still refuses', () => {
    const g = gen();
    const e = engine();
    enroll(e, g);
    rm(paths().marker);
    rm(paths().observation(1));
    rm(paths().audit);
    expect(e.enforce(sd).source).toBe('observation-missing');
  });

  it('observation deleted while running, marker present: refused on that read, re-latched for the next', () => {
    const g = gen();
    const e = engine();
    enroll(e, g);
    rm(paths().observation(1));
    expect(e.enforce(sd).source).toBe('observation-missing');
    expect(versions()).toEqual([2]);
    expect(e.enforce(sd)).toMatchObject({ source: 'file', requiredMode: true, generation: g });
  });

  it('observation deleted while stopped, audit witness present: refuses', () => {
    const g = gen();
    enroll(engine(), g);
    rm(paths().marker);
    rm(paths().observation(1));
    expect(engine().enforce(sd).source).toBe('observation-missing');
    expect(engine().peek(sd).source).toBe('observation-missing');
  });

  it('observation-missing with witness G: an unenroll naming G commits', () => {
    const g = gen();
    const e = engine();
    enroll(e, g);
    rm(paths().policy);
    rm(paths().marker);
    rm(paths().observation(1));
    writeUnenroll(g);
    const r = engine().enforce(sd);
    expect(r).toMatchObject({ pairing: 'allow', relay: 'allow', requiredMode: false });
    expect(versions()).toEqual([2]);
    expect(readVersion(2)).toMatchObject({ mode: 'unenrolled', generation: g });
  });

  it('observation deleted, then an old marker put back: refused from the committed unenroll lines', () => {
    const g1 = gen();
    const e = engine();
    enroll(e, g1);
    unenroll(e, g1);
    rm(paths().unenroll);
    for (const v of versions()) rm(paths().observation(v));
    writeMarker(g1);
    expect(engine().enforce(sd).source).toBe('replayed-marker');
  });

  it('the retired set is built once at boot and survives deletion of the audit and observation', () => {
    const g1 = gen();
    const e = engine();
    enroll(e, g1);
    unenroll(e, g1);
    rm(paths().unenroll);
    for (const v of versions()) rm(paths().observation(v));
    rm(paths().audit);
    writeMarker(g1);
    expect(e.enforce(sd).source).toBe('replayed-marker');
  });

  it('deleting the newest version gives observation-stale (also after a restart)', () => {
    const e = engine();
    const g1 = gen();
    enroll(e, g1);
    unenroll(e, g1);
    rm(paths().unenroll);
    writeMarker(gen());
    e.enforce(sd);
    expect(versions()).toEqual([1, 2, 3]);
    rm(paths().observation(3));
    rm(paths().marker);
    const r = e.enforce(sd);
    expect(r).toMatchObject({ pairing: 'refuse', relay: 'never-acquire', source: 'observation-stale' });
    expect(r.degradations.map(d => d.key)).toContain('machinePolicy:observation-stale');
    expect(engine().enforce(sd).source).toBe('observation-stale');
    expect(engine().peek(sd).source).toBe('observation-stale');
  });

  it('a planted unenrolled head with no intent line or unenroll file is observation-forged and never finalized', () => {
    const g = gen();
    const e = engine();
    enroll(e, g);
    rm(paths().marker);
    const planted = { ...readVersion(1), seq: 2, transitionId: gen(), transition: 'unenroll', mode: 'unenrolled', retiredGenerations: [g] };
    fs.writeFileSync(paths().observation(2), JSON.stringify(planted));
    const r = e.enforce(sd);
    expect(r).toMatchObject({ pairing: 'refuse', source: 'observation-forged' });
    expect(r.degradations.map(d => d.key)).toContain('machinePolicy:observation-forged');
    expect(engine().peek(sd).source).toBe('observation-forged');
    expect(fs.existsSync(paths().observation(2))).toBe(true);
    expect(auditLines().some(l => l.kind === 'committed' && l.seq === 2)).toBe(false);
  });

  it('an intent line with no committed line changes neither the witness nor the replay history', () => {
    const g1 = gen();
    const e = engine();
    enroll(e, g1);
    // A forged intent claiming g1 was unenrolled at seq 2, with no version and no commit.
    const fake = { ...auditLines()[1], kind: 'intent', seq: 2, transitionId: gen(), transition: 'unenroll', mode: 'unenrolled', retires: [g1] };
    fs.appendFileSync(paths().audit, JSON.stringify(fake) + '\n');
    const fresh = engine();
    expect(fresh.enforce(sd)).toMatchObject({ source: 'file', requiredMode: true, generation: g1 });
    rm(paths().marker);
    expect(fresh.enforce(sd).source).toBe('marker-removed');
  });

  it('a torn last audit line is reported once and the line before it is used', () => {
    const g = gen();
    enroll(engine(), g);
    fs.appendFileSync(paths().audit, '{"v":1,"kind":"committ');
    const e = engine();
    const r1 = e.enforce(sd);
    expect(r1).toMatchObject({ source: 'file', requiredMode: true, generation: g });
    expect(r1.degradations.filter(d => d.key === 'machinePolicy:audit-torn-line')).toHaveLength(1);
    expect(e.enforce(sd).degradations).toEqual([]);
  });
});

// ── commits: link CAS, interleavings, pruning, durability ────────────

describe('numbered versions and the link compare-and-swap', () => {
  it('two evaluators commit N+1 at once: exactly one link succeeds, the other re-reads and does not commit', () => {
    const g = gen();
    writePolicy('refuse', 'never-acquire');
    writeMarker(g);
    const b = engine();
    const box: { b?: PairingPolicyResult } = {};
    const a = engine({ testHooks: { beforeLink: () => { box.b = b.enforce(sd); } } });
    const ra = a.enforce(sd);
    expect(box.b?.observation?.seq).toBe(1);
    expect(box.b?.source).toBe('file');
    expect(ra).toMatchObject({ pairing: 'refuse', source: 'pending', pendingTransition: 'latch' });
    expect(versions()).toEqual([1]);
    expect(a.enforce(sd)).toMatchObject({ source: 'file', requiredMode: true, generation: g });
    expect(versions()).toEqual([1]);
    expect(fs.readdirSync(paths().localDir).filter(n => n.startsWith(OBSERVATION_TEMP_PREFIX))).toEqual([]);
  });

  it('a version linked by a crashed writer is finalized by another process, then the next commit builds on it', () => {
    const g = gen();
    writePolicy('refuse', 'never-acquire');
    writeMarker(g);
    const crashing = engine({ testHooks: { afterLink: () => { throw new Error('crash after link'); } } });
    expect(() => crashing.enforce(sd)).toThrow('crash after link');
    expect(versions()).toEqual([1]);
    expect(auditLines().filter(l => l.kind === 'committed')).toHaveLength(0);
    expect(engine().peek(sd)).toMatchObject({ pairing: 'refuse', source: 'pending', pendingTransition: 'latch' });
    const other = engine();
    expect(other.enforce(sd)).toMatchObject({ source: 'file', requiredMode: true });
    const committed = auditLines().filter(l => l.kind === 'committed');
    expect(committed).toHaveLength(1);
    expect(committed[0].transitionId).toBe(readVersion(1).transitionId);
    writeMarker(gen());
    other.enforce(sd);
    expect(versions()).toEqual([1, 2]);
    // A duplicate finalization from the original writer is harmless.
    expect(engine().enforce(sd).source).toBe('file');
  });

  it('pruning removes only finalized versions below current-8, keeps the newest 8 and never changes the result', () => {
    const e = engine();
    enroll(e, gen());
    for (let i = 1; i <= 11; i++) {
      const res = e.recordCatchUpGap(sd, { fromSeq: 10, toSeq: 10 + i, revocationCursor: 20 + i });
      expect(res.ok && res.committed).toBe(true);
    }
    const vs = versions();
    const current = vs[vs.length - 1];
    expect(current).toBe(12);
    expect(vs.every(v => v >= current - 8)).toBe(true);
    expect(vs.slice(-8)).toEqual([5, 6, 7, 8, 9, 10, 11, 12]);
    // Every committed line within the kept range names an existing version.
    for (const l of auditLines().filter(x => x.kind === 'committed' && (x.seq as number) >= current - 8)) {
      expect(readVersion(l.seq as number).transitionId).toBe(l.transitionId);
    }
    // An unfinalized stray below the range is never pruned.
    fs.writeFileSync(paths().observation(2), JSON.stringify({ ...readVersion(12), seq: 2, transitionId: gen() }));
    e.recordCatchUpGap(sd, { fromSeq: 10, toSeq: 40, revocationCursor: 50 });
    expect(fs.existsSync(paths().observation(2))).toBe(true);
    const r = e.enforce(sd);
    expect(r.catchUp.replicationMissingRange).toEqual({ fromSeq: 10, toSeq: 40 });
    expect(engine().enforce(sd).catchUp.replicationMissingRange).toEqual({ fromSeq: 10, toSeq: 40 });
  });

  it('fsync is called on the temp file (the linked inode), the folder and the audit file', () => {
    const synced: Array<{ ino: number; dir: boolean }> = [];
    const orig = fs.fsyncSync;
    vi.spyOn(fs, 'fsyncSync').mockImplementation((fd: number) => {
      const st = fs.fstatSync(fd);
      synced.push({ ino: st.ino, dir: st.isDirectory() });
      return orig(fd);
    });
    enroll(engine(), gen());
    const versionIno = fs.statSync(paths().observation(1)).ino;
    const dirIno = fs.statSync(paths().localDir).ino;
    const auditIno = fs.statSync(paths().audit).ino;
    expect(synced.some(s => !s.dir && s.ino === versionIno)).toBe(true);
    expect(synced.some(s => s.dir && s.ino === dirIno)).toBe(true);
    expect(synced.filter(s => !s.dir && s.ino === auditIno).length).toBeGreaterThanOrEqual(2);
  });
});

// ── bounded writes ───────────────────────────────────────────────────

describe.skipIf(IS_ROOT)('bounded writes: dedupe, backoff and breaker', () => {
  function failingEnrolledLatch(): PairingPolicyEngine {
    const e = engine();
    enroll(e, gen()); // folder and audit exist
    writeMarker(gen()); // a replacement latch is now due
    fs.chmodSync(paths().localDir, 0o555); // temp creation fails with EACCES
    return e;
  }

  it('a persistent write failure: one intent line per transition, attempts follow 5s/30s/2m/10m', () => {
    const e = failingEnrolledLatch();
    const intentsBefore = auditLines().filter(l => l.kind === 'intent').length;
    // The counter is cumulative per engine: the setup's own enrollment already used attempts.
    const base = e.commitState(sd).attempts;
    const attemptsAt = (t: number) => { clock = t; e.enforce(sd); return e.commitState(sd).attempts - base; };
    expect(attemptsAt(T0)).toBe(1);
    expect(e.enforce(sd).pairing).toBe('refuse');
    expect(attemptsAt(T0 + 4_999)).toBe(1);
    expect(attemptsAt(T0 + 5_000)).toBe(2);
    expect(attemptsAt(T0 + 5_000 + 29_999)).toBe(2);
    expect(attemptsAt(T0 + 35_000)).toBe(3);
    expect(attemptsAt(T0 + 35_000 + 119_999)).toBe(3);
    expect(attemptsAt(T0 + 155_000)).toBe(4);
    expect(attemptsAt(T0 + 155_000 + 599_999)).toBe(4);
    expect(attemptsAt(T0 + 755_000)).toBe(5);
    expect(COMMIT_BACKOFF_MS).toEqual([5_000, 30_000, 120_000, 600_000]);
    expect(auditLines().filter(l => l.kind === 'intent').length).toBe(intentsBefore + 1);
    expect(e.commitState(sd).lastError).toBe('EACCES');
  });

  it('the breaker opens after an hour at the cap, probes every 6 h, and resets on a host-file change', () => {
    const e = failingEnrolledLatch();
    let t = T0;
    clock = t; e.enforce(sd);
    while (!e.commitState(sd).breakerOpen) {
      t = e.commitState(sd).nextAttemptAt!;
      clock = t;
      e.enforce(sd);
      expect(t - T0).toBeLessThan(COMMIT_BREAKER_AFTER_MS + 2 * 600_000 + 200_000);
    }
    const r = e.enforce(sd);
    expect(r.conditions.map(c => c.key)).toContain('machinePolicy:write-breaker');
    const attempts = e.commitState(sd).attempts;
    clock = t + COMMIT_BREAKER_PROBE_MS - 1;
    e.enforce(sd);
    expect(e.commitState(sd).attempts).toBe(attempts);
    clock = t + COMMIT_BREAKER_PROBE_MS;
    e.enforce(sd);
    expect(e.commitState(sd).attempts).toBe(attempts + 1);
    // A host file changes: retry at once; with the folder writable again, it succeeds and resets.
    fs.chmodSync(paths().localDir, 0o700);
    writePolicy('allow', 'never-acquire'); // different size and mtime: the host-file signature changes
    clock += 1;
    const ok = e.enforce(sd);
    expect(ok.source).toBe('file');
    expect(e.commitState(sd)).toMatchObject({ failures: 0, breakerOpen: false });
    expect(ok.cleared.map(c => c.key)).toEqual(expect.arrayContaining(['machinePolicy:write-failed', 'machinePolicy:write-breaker']));
  });

  it('a restart retries at once (fresh memory)', () => {
    const e = failingEnrolledLatch();
    e.enforce(sd);
    fs.chmodSync(paths().localDir, 0o700);
    expect(e.enforce(sd).source).toBe('pending'); // still backing off
    expect(engine().enforce(sd).source).toBe('file');
  });
});

// ── catch-up flag ────────────────────────────────────────────────────

describe('replication catch-up flag', () => {
  it('commits once per episode on an enrolled host and survives every transition until a full resync', () => {
    const e = engine();
    const g1 = gen();
    enroll(e, g1, 'allow', 'allow');
    const set1 = e.setReplicationCatchUpRequired(sd, { mainCursor: 3, revocationCursor: 4 });
    expect(set1).toMatchObject({ ok: true, committed: true });
    const n = versions().length;
    expect(e.setReplicationCatchUpRequired(sd)).toMatchObject({ ok: true, committed: false });
    expect(versions().length).toBe(n);
    // Re-enrollment with a new generation (replace) carries it.
    const g2 = gen();
    writeMarker(g2);
    expect(e.enforce(sd).catchUp.replicationCatchUpRequired).toBe(true);
    // Unenrollment carries it.
    const r = unenroll(e, g2);
    expect(r).toMatchObject({ pairing: 'allow', relay: 'never-acquire', relayWithheldByCatchUp: true });
    expect(r.catchUp.replicationCatchUpRequired).toBe(true);
    expect(describeRestriction(r).restricted).toBe(true);
    // A restart keeps it.
    expect(engine().enforce(sd).catchUp.replicationCatchUpRequired).toBe(true);
    // Only the full-resync token clears it.
    expect(() => e.clearAfterFullResync(sd, { kind: 'something-else' } as unknown as FullResyncToken)).toThrow(TypeError);
    expect(() => e.clearAfterFullResync(sd, { ...resyncToken(), cursorDurable: false } as unknown as FullResyncToken)).toThrow(TypeError);
    expect(engine().enforce(sd).catchUp.replicationCatchUpRequired).toBe(true);
    const cleared = e.clearAfterFullResync(sd, resyncToken());
    expect(cleared).toMatchObject({ ok: true, committed: true });
    const after = engine().enforce(sd);
    expect(after.catchUp).toEqual({ replicationCatchUpRequired: false, replicationMainCursor: 99, replicationRevocationCursor: null, replicationMissingRange: null });
    expect(after).toMatchObject({ pairing: 'allow', relay: 'allow' });
    expect(describeRestriction(after).restricted).toBe(false);
  });

  it('on a policy-only host: commits a policy-only observation; removing the policy restores today with the flag still shown', () => {
    const e = engine();
    writePolicy('refuse', 'never-acquire');
    expect(e.setReplicationCatchUpRequired(sd)).toMatchObject({ ok: true, committed: true });
    expect(readVersion(1)).toMatchObject({ mode: 'policy-only', generation: null, replicationCatchUpRequired: true });
    rm(paths().policy);
    const r = e.enforce(sd);
    expect(r).toMatchObject({ pairing: 'allow', relay: 'never-acquire', relayWithheldByCatchUp: true, fastPath: false });
    expect(r.catchUp.replicationCatchUpRequired).toBe(true);
    // policy-only -> required carries the flag.
    writeMarker(gen());
    writePolicy('allow', 'allow');
    expect(e.enforce(sd)).toMatchObject({ requiredMode: true, relay: 'never-acquire', relayWithheldByCatchUp: true });
  });

  it('the missing range stays ONE merged range', () => {
    const e = engine();
    writePolicy('refuse', 'never-acquire');
    e.recordCatchUpGap(sd, { fromSeq: 10, toSeq: 20, revocationCursor: 21 });
    e.recordCatchUpGap(sd, { fromSeq: 30, toSeq: 40, revocationCursor: 41 });
    e.recordCatchUpGap(sd, { fromSeq: 5, toSeq: 7, revocationCursor: 42 });
    const r = engine().enforce(sd);
    expect(r.catchUp).toEqual({ replicationCatchUpRequired: true, replicationMainCursor: null, replicationRevocationCursor: 42, replicationMissingRange: { fromSeq: 5, toSeq: 40 } });
    // A gap already covered with the same cursor commits nothing.
    const n = versions().length;
    expect(e.recordCatchUpGap(sd, { fromSeq: 6, toSeq: 39, revocationCursor: 42 })).toMatchObject({ ok: true, committed: false });
    expect(versions().length).toBe(n);
  });

  it.skipIf(IS_ROOT)('a failed flag commit returns ok:false so the record stays unacknowledged', () => {
    const e = engine();
    enroll(e, gen());
    fs.chmodSync(paths().localDir, 0o555);
    const res = e.setReplicationCatchUpRequired(sd);
    expect(res.ok).toBe(false);
    fs.chmodSync(paths().localDir, 0o700);
    expect(engine().enforce(sd).catchUp.replicationCatchUpRequired).toBe(false);
  });

  it('the flag is refused on inconsistent state (stale)', () => {
    const e = engine();
    const g1 = gen();
    enroll(e, g1);
    unenroll(e, g1);
    rm(paths().observation(2));
    const res = e.setReplicationCatchUpRequired(sd);
    expect(res).toMatchObject({ ok: false, reason: 'observation-stale' });
  });
});

// ── degradation lifecycle and reporter ───────────────────────────────

describe('degradations', () => {
  it('raises once per state change through the injected reporter, clears when the condition ends, re-raises on recurrence', () => {
    const raised: PolicyDegradation[] = [];
    const cleared: PolicyDegradation[] = [];
    const e = engine({ reporter: { raise: d => raised.push(d), clear: d => cleared.push(d) } });
    fs.mkdirSync(paths().machineDir);
    fs.writeFileSync(paths().policy, 'bad');
    e.enforce(sd); e.enforce(sd); e.enforce(sd);
    expect(raised.filter(d => d.key === 'machinePolicy:invalid')).toHaveLength(1);
    expect(raised[0]).toMatchObject({ severity: 'security', feature: 'Threadline.machinePolicy' });
    writePolicy('refuse', 'never-acquire');
    e.enforce(sd);
    expect(cleared.map(d => d.key)).toEqual(['machinePolicy:invalid']);
    fs.writeFileSync(paths().policy, 'bad again');
    e.enforce(sd);
    expect(raised.filter(d => d.key === 'machinePolicy:invalid')).toHaveLength(2);
  });

  it('peek never raises or clears (one voice: only the server raises)', () => {
    const raised: PolicyDegradation[] = [];
    const e = engine({ reporter: { raise: d => raised.push(d) } });
    fs.mkdirSync(paths().machineDir);
    fs.writeFileSync(paths().policy, 'bad');
    const p = e.peek(sd);
    expect(p.conditions.map(c => c.key)).toContain('machinePolicy:invalid');
    expect(p.degradations).toEqual([]);
    expect(raised).toEqual([]);
  });
});

// ── peek never writes ────────────────────────────────────────────────

describe('peek never writes', () => {
  it('in every state: never enrolled, pending latch, enrolled, marker removed, pending unenroll, forged', () => {
    const p = engine();
    const check = () => { const before = tree(); p.peek(sd); engine().peek(sd); expect(tree()).toBe(before); };
    check();
    writePolicy('refuse', 'never-acquire');
    check();
    const g = gen();
    writeMarker(g);
    check(); // pending latch
    engine().enforce(sd);
    check(); // enrolled
    rm(paths().marker);
    check(); // marker removed
    writeUnenroll(g);
    check(); // pending unenroll
    fs.writeFileSync(paths().observation(5), JSON.stringify({ ...readVersion(1), seq: 5, transitionId: gen() }));
    check(); // forged head
  });
});

// ── restriction predicate ────────────────────────────────────────────

describe('describeRestriction (the single restricted predicate)', () => {
  it('never-enrolled and unenrolled-without-flag hosts are unrestricted; everything else is restricted', () => {
    const e = engine();
    expect(describeRestriction(e.peek(sd)).restricted).toBe(false);
    writePolicy('allow', 'allow');
    expect(describeRestriction(e.peek(sd)).restricted).toBe(false);
    writePolicy('refuse', 'never-acquire');
    expect(describeRestriction(e.peek(sd))).toMatchObject({ restricted: true });
    writePolicy('allow', 'never-acquire');
    expect(describeRestriction(e.peek(sd)).restricted).toBe(true);
    const g = gen();
    writePolicy('allow', 'allow');
    writeMarker(g);
    expect(describeRestriction(e.peek(sd)).reasons).toContain('pending-latch');
    e.enforce(sd);
    expect(describeRestriction(e.peek(sd)).reasons).toContain('required-mode');
    unenroll(e, g);
    expect(describeRestriction(e.peek(sd)).restricted).toBe(false);
    expect(describeRestriction(null)).toEqual({ restricted: true, reasons: ['policy-read-failed'] });
  });

  it('an audit witness with the host files gone is restricted (no older build may start)', () => {
    const g = gen();
    enroll(engine(), g);
    rm(paths().marker);
    rm(paths().policy);
    rm(paths().observation(1));
    expect(describeRestriction(engine().peek(sd)).restricted).toBe(true);
    expect(engine().isHostRestricted(sd)).toBe(true);
  });
});
