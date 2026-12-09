/**
 * threadline-machine-local-pairing-policy, enforcement item 6 — the BOOT WRAPPER's restore hold.
 *
 * `instar-boot.cjs` / `instar-boot.sh` restore `shadow-install.previous` after an interrupted
 * update. On a restricted host a predecessor without the `machine-local-pairing-policy`
 * capability is NOT promoted (and nothing is reinstalled or started); a capable predecessor is
 * promoted; an unrestricted host restores exactly as today.
 *
 * The wrappers carry a self-contained, fail-closed predicate (they cannot import the TS module).
 * The parity matrix below keeps it honest against `isHostRestricted`, in both directions:
 *   - every fixture the policy module calls restricted is restricted to the wrapper (CJS and bash);
 *   - every never-enrolled fixture is unrestricted to both;
 *   - the one documented over-restriction (an allowing policy-only host) is pinned, so any change
 *     to it is a deliberate edit.
 *
 * Everything runs in temp directories. The wrapper runs only against a fake `dist/cli.js` that
 * exits 0; no server, no launchctl, no network.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  BOOT_PAIRING_POLICY_HOLD_MARKER,
  bootPairingPolicyBashSource,
  bootPairingPolicyCjsSource,
} from '../../src/core/bootPairingPolicyHold.js';
import { isHostRestricted, _resetDefaultPairingPolicyEngineForTests } from '../../src/threadline/MachineLocalPairingPolicy.js';
import { installBootWrapper } from '../../src/commands/setup.js';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const CAP = 'machine-local-pairing-policy';
const GEN = '0123456789abcdef0123456789abcdef';

type Decision = { action: 'none' | 'promote' | 'hold'; buildPackageJson?: string; buildVersion?: string | null };
interface Snippet {
  pairingPolicyHostMayBeRestricted(stateDir: string): boolean;
  pairingPolicyBuildMarker(p: string): { capable: boolean; version: string | null };
  pairingPolicyRestoreDecision(stateDir: string, shadowDir: string): Decision;
  pairingPolicyRecordHold(stateDir: string, d: Decision, message: string): void;
}

/** Evaluate the exact CJS text the wrapper embeds. */
function loadSnippet(): Snippet {
  const factory = new Function('fs', 'path', `${bootPairingPolicyCjsSource()}
return { pairingPolicyHostMayBeRestricted, pairingPolicyBuildMarker, pairingPolicyRestoreDecision, pairingPolicyRecordHold };`);
  return factory(fs, path) as Snippet;
}
const snippet = loadSnippet();

let tmp: string;
let bashFile: string;
const dirs: string[] = [];

function newStateDir(name: string): string {
  const d = path.join(tmp, name);
  fs.mkdirSync(d, { recursive: true });
  return d;
}

function bashRestricted(stateDir: string): boolean {
  const r = spawnSync('bash', ['-c', 'source "$1"; pairing_policy_host_may_be_restricted "$2"', '_', bashFile, stateDir], { encoding: 'utf-8', timeout: 15_000 });
  if (r.status !== 0 && r.status !== 1) throw new Error(`bash predicate failed: ${r.stderr}`);
  return r.status === 0;
}

function tsRestricted(stateDir: string): boolean {
  _resetDefaultPairingPolicyEngineForTests(); // a fresh process view, like the boot wrapper
  return isHostRestricted(stateDir);
}

// ── fixture writers (real host/server files, the shapes the policy module validates) ──

function write(stateDir: string, rel: string, content: string): void {
  const p = path.join(stateDir, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content);
}
const policy = (pairing: 'refuse' | 'allow', relay: 'never-acquire' | 'allow') =>
  JSON.stringify({ schema: 1, pairing, relay, reason: 't', setAt: new Date().toISOString() });
const marker = () => JSON.stringify({ schema: 1, generation: GEN, enrolledAt: new Date().toISOString(), by: 't' });

function seedBuild(root: string, version: string, capable: boolean): string {
  const instar = path.join(root, 'node_modules', 'instar');
  fs.mkdirSync(path.join(instar, 'dist'), { recursive: true });
  const pkg: Record<string, unknown> = { name: 'instar', version };
  if (capable) pkg.instar = { capabilities: [CAP] };
  fs.writeFileSync(path.join(instar, 'package.json'), JSON.stringify(pkg));
  fs.writeFileSync(path.join(instar, 'dist', 'cli.js'), 'process.exit(0);\n');
  return path.join(instar, 'package.json');
}

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'boot-wrapper-policy-hold-')));
  dirs.push(tmp);
  bashFile = path.join(tmp, 'policy.sh');
  fs.writeFileSync(bashFile, bootPairingPolicyBashSource());
});

afterEach(() => {
  _resetDefaultPairingPolicyEngineForTests();
  for (const d of dirs.splice(0)) {
    try { SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/boot-wrapper-policy-hold.test.ts:cleanup' }); } catch { /* ignore */ }
  }
});

// ── parity matrix ──

const NEVER_ENROLLED: Record<string, (d: string) => void> = {
  'no policy folders at all': () => {},
  'empty policy folders': (d) => {
    fs.mkdirSync(path.join(d, 'machine'), { recursive: true });
    fs.mkdirSync(path.join(d, 'state', 'machine-local'), { recursive: true });
  },
  'unrelated machine identity files only': (d) => {
    write(d, 'machine/identity.json', '{}');
    write(d, 'machine/signing-key.pem', 'x');
  },
  'a name that is not a numbered observation (leading zero)': (d) => write(d, 'state/machine-local/threadline-pairing-observed.03.json', '{}'),
  'only a leftover temp file': (d) => write(d, 'state/machine-local/.threadline-pairing-observed.tmp.abc', '{}'),
  'state folder present, machine-local absent': (d) => write(d, 'state/other.json', '{}'),
};

const RESTRICTED: Record<string, (d: string) => void> = {
  'a refusing policy file (policy-only host)': (d) => write(d, 'machine/threadline-pairing-policy.json', policy('refuse', 'never-acquire')),
  'enrolled: refusing policy + required marker': (d) => {
    write(d, 'machine/threadline-pairing-policy.json', policy('refuse', 'never-acquire'));
    write(d, 'machine/threadline-pairing-policy.required', marker());
  },
  'required marker without its policy file': (d) => write(d, 'machine/threadline-pairing-policy.required', marker()),
  'an unreadable (invalid) policy file': (d) => write(d, 'machine/threadline-pairing-policy.json', '{not json'),
  'unenrolled observation still carrying the catch-up flag': (d) => write(d, 'state/machine-local/threadline-pairing-observed.1.json', JSON.stringify({
    schema: 1, seq: 1, mode: 'unenrolled', generation: GEN, since: new Date().toISOString(), markerByText: 't',
    replicationCatchUpRequired: true,
  })),
  'the machine policy folder is a symlink': (d) => {
    const real = path.join(tmp, `real-${path.basename(d)}`);
    fs.mkdirSync(real, { recursive: true });
    fs.symlinkSync(real, path.join(d, 'machine'));
  },
  'the machine policy folder is a regular file': (d) => write(d, 'machine', 'x'),
  'the machine-local folder is a symlink': (d) => {
    const real = path.join(tmp, `real-local-${path.basename(d)}`);
    fs.mkdirSync(real, { recursive: true });
    fs.mkdirSync(path.join(d, 'state'), { recursive: true });
    fs.symlinkSync(real, path.join(d, 'state', 'machine-local'));
  },
};

describe('boot-wrapper predicate parity with isHostRestricted', () => {
  for (const [name, setup] of Object.entries(NEVER_ENROLLED)) {
    it(`never-enrolled, unrestricted to all three: ${name}`, () => {
      const d = newStateDir(name.replace(/\W+/g, '-'));
      setup(d);
      expect(tsRestricted(d)).toBe(false);
      expect(snippet.pairingPolicyHostMayBeRestricted(d)).toBe(false);
      expect(bashRestricted(d)).toBe(false);
    });
  }

  for (const [name, setup] of Object.entries(RESTRICTED)) {
    it(`restricted to all three: ${name}`, () => {
      const d = newStateDir(name.replace(/\W+/g, '-'));
      setup(d);
      expect(tsRestricted(d)).toBe(true);
      expect(snippet.pairingPolicyHostMayBeRestricted(d)).toBe(true);
      expect(bashRestricted(d)).toBe(true);
    });
  }

  it('never under-restricts: wherever the policy module says restricted, the wrapper does too', () => {
    const all = { ...NEVER_ENROLLED, ...RESTRICTED, 'allowing policy-only file': (d: string) => write(d, 'machine/threadline-pairing-policy.json', policy('allow', 'allow')) };
    for (const [name, setup] of Object.entries(all)) {
      const d = newStateDir(`all-${name.replace(/\W+/g, '-')}`);
      setup(d);
      if (tsRestricted(d)) {
        expect(snippet.pairingPolicyHostMayBeRestricted(d), name).toBe(true);
        expect(bashRestricted(d), name).toBe(true);
      }
      // And the CJS and bash copies always agree with each other.
      expect(bashRestricted(d), name).toBe(snippet.pairingPolicyHostMayBeRestricted(d));
    }
  });

  it('documented over-restriction: an allowing policy-only host is unrestricted to the module but held by the wrapper', () => {
    const d = newStateDir('allow-policy-only');
    write(d, 'machine/threadline-pairing-policy.json', policy('allow', 'allow'));
    expect(tsRestricted(d)).toBe(false);
    expect(snippet.pairingPolicyHostMayBeRestricted(d)).toBe(true);
    expect(bashRestricted(d)).toBe(true);
  });

  it('an error inside the predicate fails closed', () => {
    const throwingFs = { ...fs, realpathSync: Object.assign(() => { throw Object.assign(new Error('EACCES'), { code: 'EACCES' }); }, { native: () => { throw Object.assign(new Error('EACCES'), { code: 'EACCES' }); } }) };
    const s = new Function('fs', 'path', `${bootPairingPolicyCjsSource()}\nreturn pairingPolicyHostMayBeRestricted;`)(throwingFs, path) as (d: string) => boolean;
    expect(s(newStateDir('eacces'))).toBe(true);
  });
});

// ── restore decision ──

describe('boot-wrapper restore decision', () => {
  function stage(restricted: boolean, capable: boolean): { stateDir: string; shadowDir: string } {
    const stateDir = newStateDir(`r-${restricted}-c-${capable}`);
    if (restricted) {
      write(stateDir, 'machine/threadline-pairing-policy.json', policy('refuse', 'never-acquire'));
      write(stateDir, 'machine/threadline-pairing-policy.required', marker());
    }
    const shadowDir = path.join(stateDir, 'shadow-install');
    seedBuild(`${shadowDir}.previous`, '1.3.2200', capable);
    return { stateDir, shadowDir };
  }

  it('restricted host + incapable predecessor: hold', () => {
    const { stateDir, shadowDir } = stage(true, false);
    expect(snippet.pairingPolicyRestoreDecision(stateDir, shadowDir)).toMatchObject({ action: 'hold', buildVersion: '1.3.2200' });
  });

  it('restricted host + capable predecessor: promote', () => {
    const { stateDir, shadowDir } = stage(true, true);
    expect(snippet.pairingPolicyRestoreDecision(stateDir, shadowDir).action).toBe('promote');
  });

  it('unrestricted host + incapable predecessor: promote, as today', () => {
    const { stateDir, shadowDir } = stage(false, false);
    expect(snippet.pairingPolicyRestoreDecision(stateDir, shadowDir).action).toBe('promote');
  });

  it('an unreadable predecessor package.json counts as lacking the capability', () => {
    const { stateDir, shadowDir } = stage(true, true);
    fs.writeFileSync(path.join(`${shadowDir}.previous`, 'node_modules', 'instar', 'package.json'), '{broken');
    expect(snippet.pairingPolicyRestoreDecision(stateDir, shadowDir)).toMatchObject({ action: 'hold', buildVersion: null });
  });

  it('nothing to restore when the active slot exists or there is no predecessor', () => {
    const { stateDir, shadowDir } = stage(true, false);
    fs.mkdirSync(shadowDir);
    expect(snippet.pairingPolicyRestoreDecision(stateDir, shadowDir).action).toBe('none');
    const bare = newStateDir('bare');
    expect(snippet.pairingPolicyRestoreDecision(bare, path.join(bare, 'shadow-install')).action).toBe('none');
  });

  it('the hold line is recorded once per distinct decision', () => {
    const { stateDir, shadowDir } = stage(true, false);
    const d = snippet.pairingPolicyRestoreDecision(stateDir, shadowDir);
    snippet.pairingPolicyRecordHold(stateDir, d, 'm');
    snippet.pairingPolicyRecordHold(stateDir, d, 'm');
    const lines = fs.readFileSync(path.join(stateDir, 'logs', 'pairing-policy-hold.jsonl'), 'utf-8').trim().split('\n');
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0])).toMatchObject({ severity: 'security', kind: 'machine-pairing-policy-hold', stage: 'restore', source: 'boot-wrapper', buildVersion: '1.3.2200' });
  });
});

// ── the generated wrappers, run for real against a fake build ──

describe('generated boot wrappers', () => {
  function project(restricted: boolean, capable: boolean): { projectDir: string; stateDir: string; wrappers: { sh: string; js: string } } {
    const projectDir = path.join(tmp, `p-${restricted}-${capable}`);
    const stateDir = path.join(projectDir, '.instar');
    fs.mkdirSync(stateDir, { recursive: true });
    if (restricted) {
      write(stateDir, 'machine/threadline-pairing-policy.json', policy('refuse', 'never-acquire'));
      write(stateDir, 'machine/threadline-pairing-policy.required', marker());
    }
    seedBuild(path.join(stateDir, 'shadow-install.previous'), '1.3.2200', capable);
    const wrappers = installBootWrapper(projectDir);
    return { projectDir, stateDir, wrappers };
  }
  const env = { ...process.env, INSTAR_BOOT_POLICY_HOLD_SLEEP_SEC: '0' };
  const runJs = (js: string) => spawnSync(process.execPath, [js], { encoding: 'utf-8', env, timeout: 60_000 });
  const runSh = (sh: string) => spawnSync('bash', [sh], { encoding: 'utf-8', env, timeout: 60_000 });

  it('both wrappers carry the hold marker and decide before the restore rename', () => {
    const { wrappers } = project(false, false);
    const js = fs.readFileSync(wrappers.js, 'utf-8');
    const sh = fs.readFileSync(wrappers.sh, 'utf-8');
    expect(js).toContain(BOOT_PAIRING_POLICY_HOLD_MARKER);
    expect(sh).toContain(BOOT_PAIRING_POLICY_HOLD_MARKER);
    expect(js.indexOf('pairingPolicyRestoreDecision(PAIRING_POLICY_STATE_DIR')).toBeLessThan(js.indexOf("fs.renameSync(SHADOW_DIR + '.previous', SHADOW_DIR)"));
    expect(sh.indexOf('pairing_policy_host_may_be_restricted "$PAIRING_POLICY_STATE_DIR"')).toBeLessThan(sh.indexOf('mv "$SHADOW_DIR.previous" "$SHADOW_DIR"'));
    // The hold exits before the one-shot reinstall can fill the slot.
    expect(js.indexOf('process.exit(1);\n  }\n  if (restore.action')).toBeLessThan(js.indexOf('attempting one-shot reinstall'));
    expect(() => new Function(js.replace(/^#!.*\n/, ''))).not.toThrow(); // parses
    expect(spawnSync('bash', ['-n', wrappers.sh]).status).toBe(0);
  });

  for (const kind of ['cjs', 'sh'] as const) {
    it(`${kind}: restricted host + incapable predecessor is NOT promoted; the wrapper holds and exits`, () => {
      const { stateDir, wrappers } = project(true, false);
      const r = kind === 'cjs' ? runJs(wrappers.js) : runSh(wrappers.sh);
      expect(r.status).toBe(1);
      expect(r.stderr).toMatch(/pairing-policy restore hold/);
      expect(fs.existsSync(path.join(stateDir, 'shadow-install'))).toBe(false);
      expect(fs.existsSync(path.join(stateDir, 'shadow-install.previous', 'node_modules', 'instar', 'package.json'))).toBe(true);
      expect(fs.existsSync(path.join(stateDir, 'shadow-install.heal-attempted'))).toBe(false); // no reinstall behind the hold
      const lines = fs.readFileSync(path.join(stateDir, 'logs', 'pairing-policy-hold.jsonl'), 'utf-8').trim().split('\n');
      expect(lines).toHaveLength(1);
      expect(JSON.parse(lines[0])).toMatchObject({ severity: 'security', stage: 'restore', source: 'boot-wrapper', buildVersion: '1.3.2200' });
      // A second boot with the same decision records nothing new.
      kind === 'cjs' ? runJs(wrappers.js) : runSh(wrappers.sh);
      expect(fs.readFileSync(path.join(stateDir, 'logs', 'pairing-policy-hold.jsonl'), 'utf-8').trim().split('\n')).toHaveLength(1);
    });

    it(`${kind}: restricted host + capable predecessor is promoted and started`, () => {
      const { stateDir, wrappers } = project(true, true);
      const r = kind === 'cjs' ? runJs(wrappers.js) : runSh(wrappers.sh);
      expect(r.stderr).toMatch(/Restored previous install after interrupted update/);
      expect(r.status).toBe(0);
      expect(fs.existsSync(path.join(stateDir, 'shadow-install', 'node_modules', 'instar', 'dist', 'cli.js'))).toBe(true);
      expect(fs.existsSync(path.join(stateDir, 'shadow-install.previous'))).toBe(false);
    });

    it(`${kind}: unrestricted host restores an incapable predecessor exactly as today`, () => {
      const { stateDir, wrappers } = project(false, false);
      const r = kind === 'cjs' ? runJs(wrappers.js) : runSh(wrappers.sh);
      expect(r.stderr).toMatch(/Restored previous install after interrupted update/);
      expect(r.stderr).not.toMatch(/pairing-policy restore hold/);
      expect(r.status).toBe(0);
      expect(fs.existsSync(path.join(stateDir, 'shadow-install', 'node_modules', 'instar', 'package.json'))).toBe(true);
      expect(fs.existsSync(path.join(stateDir, 'logs', 'pairing-policy-hold.jsonl'))).toBe(false);
    });
  }
});

// ── existing agents receive the wrapper change ──

describe('PostUpdateMigrator — boot-wrapper pairing-policy hold', () => {
  type R = { upgraded: string[]; skipped: string[]; errors: string[] };
  function run(projectDir: string): R {
    const m = new PostUpdateMigrator({ projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: false, projectName: 'test' });
    const result: R = { upgraded: [], skipped: [], errors: [] };
    (m as unknown as { migrateBootWrapperPairingPolicyHold(r: R): void }).migrateBootWrapperPairingPolicyHold(result);
    return result;
  }
  function projectDir(): string {
    const p = path.join(tmp, `mig-${Math.random().toString(36).slice(2)}`);
    fs.mkdirSync(path.join(p, '.instar'), { recursive: true });
    return p;
  }

  it('regenerates wrappers that predate the hold', () => {
    const p = projectDir();
    fs.writeFileSync(path.join(p, '.instar', 'instar-boot.cjs'), '#!/usr/bin/env node\n// Restored previous install after interrupted update\n');
    fs.writeFileSync(path.join(p, '.instar', 'instar-boot.sh'), '#!/bin/bash\n# Restored previous install after interrupted update\n');
    const r = run(p);
    expect(r.errors).toEqual([]);
    expect(r.upgraded.some((u) => u.includes('pairing-policy hold'))).toBe(true);
    expect(fs.readFileSync(path.join(p, '.instar', 'instar-boot.cjs'), 'utf-8')).toContain(BOOT_PAIRING_POLICY_HOLD_MARKER);
    expect(fs.readFileSync(path.join(p, '.instar', 'instar-boot.sh'), 'utf-8')).toContain(BOOT_PAIRING_POLICY_HOLD_MARKER);
  });

  it('regenerates when only the bash wrapper is stale (Linux systemd entry point)', () => {
    const p = projectDir();
    installBootWrapper(p);
    fs.writeFileSync(path.join(p, '.instar', 'instar-boot.sh'), '#!/bin/bash\n# old\n');
    const r = run(p);
    expect(r.upgraded.some((u) => u.includes('pairing-policy hold'))).toBe(true);
    expect(fs.readFileSync(path.join(p, '.instar', 'instar-boot.sh'), 'utf-8')).toContain(BOOT_PAIRING_POLICY_HOLD_MARKER);
  });

  it('is idempotent once current, and skips when there is no wrapper', () => {
    const p = projectDir();
    installBootWrapper(p);
    const before = fs.readFileSync(path.join(p, '.instar', 'instar-boot.cjs'), 'utf-8');
    const r = run(p);
    expect(r.skipped.some((s) => s.includes('already current'))).toBe(true);
    expect(r.upgraded).toEqual([]);
    expect(fs.readFileSync(path.join(p, '.instar', 'instar-boot.cjs'), 'utf-8')).toBe(before);
    expect(run(projectDir()).skipped.some((s) => s.includes('no boot wrapper present'))).toBe(true);
  });
});
