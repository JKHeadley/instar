// safe-git-allow: test file for SafeGitExecutor's audit default; direct fs usage is for fixture setup only.
//
// The audit log's default folder is <cwd>/.instar/audit. A process whose working
// directory is inside an installed instar package must not write there: the stray
// file makes the next install's incumbent check refuse (19 Dec 2026). The lines are
// never dropped: they go to the agent state audit folder, otherwise ~/.instar/audit.
// Both writers are covered on both sides, plus the empty, disabled and set override.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  _internal,
  appendAuditEntry,
  appendCredentialResolutionEntry,
  isInsideInstalledInstarPackage,
} from '../../src/core/SafeGitExecutor.js';

const ENV_KEYS = ['INSTAR_AUDIT_LOG_DIR', 'INSTAR_AUDIT_LOG_DISABLED', 'INSTAR_STATE_DIR'] as const;
const DESTRUCTIVE = 'destructive-ops.jsonl';
const CREDENTIAL = 'credential-resolution.jsonl';
let saved: Record<string, string | undefined>;
let root: string;
let pkg: string;
let home: string;
let userHome: string;

function writeBoth(): void {
  appendAuditEntry({ timestamp: new Date().toISOString(), executor: 'fs', operation: 'test:op', target: '/x', outcome: 'allowed' });
  appendCredentialResolutionEntry({ timestamp: new Date().toISOString(), kind: 'boot-coherence' });
}

function has(dir: string, file: string): boolean {
  return fs.existsSync(path.join(dir, file));
}

beforeEach(() => {
  saved = {};
  for (const k of ENV_KEYS) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'audit-default-')));
  pkg = path.join(root, 'shadow-install', 'node_modules', 'instar');
  home = path.join(root, 'agent');
  userHome = path.join(root, 'user');
  for (const d of [pkg, home, userHome]) fs.mkdirSync(d, { recursive: true });
  vi.spyOn(os, 'homedir').mockReturnValue(userHome);
  _internal._resetCredentialAuditDedupeForTest();
  _internal._resetAuditPackageFallbackNoteForTest();
});

afterEach(() => {
  vi.restoreAllMocks();
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  fs.rmSync(root, { recursive: true, force: true });
});

describe('isInsideInstalledInstarPackage', () => {
  it('matches the package folder and anything under it', () => {
    expect(isInsideInstalledInstarPackage('/a/.instar/shadow-install/node_modules/instar')).toBe(true);
    expect(isInsideInstalledInstarPackage('/a/.instar/shadow-install/node_modules/instar/dist/core')).toBe(true);
    expect(isInsideInstalledInstarPackage('/a/lib/node_modules/x/node_modules/instar')).toBe(true);
  });

  it('does not match an agent home, a lookalike name or a source checkout', () => {
    expect(isInsideInstalledInstarPackage('/a/.instar/agents/echo')).toBe(false);
    expect(isInsideInstalledInstarPackage('/a/node_modules/instar-tools')).toBe(false);
    expect(isInsideInstalledInstarPackage('/a/node_modules/@scope/instar')).toBe(false);
    expect(isInsideInstalledInstarPackage('/a/src/instar/node_modules')).toBe(false);
    expect(isInsideInstalledInstarPackage('/a/instar')).toBe(false);
  });
});

describe('audit default folder', () => {
  it('an ordinary working directory keeps <cwd>/.instar/audit for both writers', () => {
    vi.spyOn(process, 'cwd').mockReturnValue(home);
    writeBoth();
    const dir = path.join(home, '.instar', 'audit');
    expect(fs.readFileSync(path.join(dir, DESTRUCTIVE), 'utf8')).toContain('test:op');
    expect(has(dir, CREDENTIAL)).toBe(true);
  });

  it('inside an installed package both writers go to the agent state audit folder, noted once', () => {
    const state = path.join(home, '.instar');
    process.env.INSTAR_STATE_DIR = state;
    vi.spyOn(process, 'cwd').mockReturnValue(pkg);
    const err = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
    writeBoth();
    writeBoth();
    expect(fs.existsSync(path.join(pkg, '.instar'))).toBe(false);
    expect(fs.readFileSync(path.join(state, 'audit', DESTRUCTIVE), 'utf8').split('\n').filter(Boolean)).toHaveLength(2);
    expect(has(path.join(state, 'audit'), CREDENTIAL)).toBe(true);
    const notes = err.mock.calls.filter((c) => String(c[0]).includes('inside an installed instar package'));
    expect(notes).toHaveLength(1);
    expect(String(notes[0][0])).not.toContain(root);
  });

  it('without a usable state directory both writers go to ~/.instar/audit', () => {
    vi.spyOn(process, 'cwd').mockReturnValue(pkg);
    vi.spyOn(process.stderr, 'write').mockReturnValue(true);
    writeBoth();
    const dir = path.join(userHome, '.instar', 'audit');
    expect(fs.existsSync(path.join(pkg, '.instar'))).toBe(false);
    expect(has(dir, DESTRUCTIVE)).toBe(true);
    expect(has(dir, CREDENTIAL)).toBe(true);
  });

  it('a state directory inside the package cannot redirect back inside', () => {
    process.env.INSTAR_STATE_DIR = path.join(pkg, '.instar');
    vi.spyOn(process, 'cwd').mockReturnValue(pkg);
    vi.spyOn(process.stderr, 'write').mockReturnValue(true);
    writeBoth();
    expect(fs.existsSync(path.join(pkg, '.instar'))).toBe(false);
    expect(has(path.join(userHome, '.instar', 'audit'), DESTRUCTIVE)).toBe(true);
  });

  it('a relative state directory is not used', () => {
    process.env.INSTAR_STATE_DIR = 'relative/state';
    vi.spyOn(process, 'cwd').mockReturnValue(pkg);
    vi.spyOn(process.stderr, 'write').mockReturnValue(true);
    writeBoth();
    expect(has(path.join(userHome, '.instar', 'audit'), CREDENTIAL)).toBe(true);
  });
});

describe('INSTAR_AUDIT_LOG_DIR and INSTAR_AUDIT_LOG_DISABLED, both writers', () => {
  it('a set override wins, also inside a package', () => {
    const out = path.join(root, 'audit-out');
    process.env.INSTAR_AUDIT_LOG_DIR = out;
    vi.spyOn(process, 'cwd').mockReturnValue(pkg);
    writeBoth();
    expect(has(out, DESTRUCTIVE)).toBe(true);
    expect(has(out, CREDENTIAL)).toBe(true);
    expect(fs.existsSync(path.join(pkg, '.instar'))).toBe(false);
  });

  it('an empty override counts as unset', () => {
    process.env.INSTAR_AUDIT_LOG_DIR = '';
    vi.spyOn(process, 'cwd').mockReturnValue(home);
    writeBoth();
    const dir = path.join(home, '.instar', 'audit');
    expect(has(dir, DESTRUCTIVE)).toBe(true);
    expect(has(dir, CREDENTIAL)).toBe(true);
  });

  it('disabled writes nothing anywhere', () => {
    process.env.INSTAR_AUDIT_LOG_DISABLED = '1';
    process.env.INSTAR_STATE_DIR = path.join(home, '.instar');
    vi.spyOn(process, 'cwd').mockReturnValue(pkg);
    writeBoth();
    expect(fs.existsSync(path.join(pkg, '.instar'))).toBe(false);
    expect(fs.existsSync(path.join(home, '.instar'))).toBe(false);
    expect(fs.existsSync(path.join(userHome, '.instar'))).toBe(false);
  });
});
