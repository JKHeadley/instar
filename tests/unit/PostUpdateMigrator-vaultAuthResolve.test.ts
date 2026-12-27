// safe-git-allow: reads one immutable historical hook blob to prove exact-hash migration.
// safe-fs-allow: test file — SafeFsExecutor removes only the per-test tmpdir.
/**
 * PostUpdateMigrator — VAULT_AUTH_RESOLVE marker bumps (Migration Parity).
 *
 * installAutonomousSkill() is install-if-missing, so existing agents only get
 * the vault-aware auth fix through these migrations:
 *   - setup-autonomous.sh: fingerprint-gated re-deploy (W32_PREPARING_LIVENESS
 *     lineage → new bundled bytes);
 *   - autonomous-stop-hook.sh: exact-stock-hash re-deploy (the
 *     PREPARATION_CARRIER-era bytes, pinned by SHA-256).
 * Customized copies must be left untouched in both cases.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  AUTONOMOUS_STOP_HOOK_PREPARATION_CARRIER_SHA256,
  PostUpdateMigrator,
} from '../../src/core/PostUpdateMigrator.js';
import { SecretStore } from '../../src/core/SecretStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import crypto from 'node:crypto';

type Result = { upgraded: string[]; skipped: string[]; errors: string[] };
const HOOK_REL = path.join('.claude', 'skills', 'autonomous', 'hooks', 'autonomous-stop-hook.sh');
const SETUP_REL = path.join('.claude', 'skills', 'autonomous', 'scripts', 'setup-autonomous.sh');
// The last commit whose bundled stop hook is the PREPARATION_CARRIER-era stock.
const PREPARATION_CARRIER_COMMIT = '5fe5d87e1f60747ff903ee15bf38d87b02a6361b';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'vault-auth-migration-test.cleanup' });
  }
});

function makeProject(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vault-auth-mig-'));
  dirs.push(dir);
  fs.mkdirSync(path.join(dir, '.instar'), { recursive: true });
  return dir;
}

function run(projectDir: string): Result {
  const migrator = new PostUpdateMigrator({
    projectDir, stateDir: path.join(projectDir, '.instar'), port: 4040,
    hasTelegram: false, projectName: 'test',
  });
  const result: Result = { upgraded: [], skipped: [], errors: [] };
  (migrator as unknown as { migrateAutonomousStopHookTopicKeyed(r: Result): void }).migrateAutonomousStopHookTopicKeyed(result);
  return result;
}

function deploy(projectDir: string, rel: string, content: string | Buffer): string {
  const dst = path.join(projectDir, rel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.writeFileSync(dst, content);
  return dst;
}

// The genuine W32-era stock setup — the real bundled bytes from the last
// pre-VAULT_AUTH_RESOLVE commit, so every earlier marker is present and only
// the new bump fires (exactly what a current fleet agent carries).
const PRIOR_SETUP = execFileSync('git', ['show', `${PREPARATION_CARRIER_COMMIT}:.claude/skills/autonomous/scripts/setup-autonomous.sh`]).toString();

describe('setup-autonomous.sh VAULT_AUTH_RESOLVE marker bump', () => {
  it('re-deploys a W32-era stock setup and is idempotent', () => {
    const projectDir = makeProject();
    const dst = deploy(projectDir, SETUP_REL, PRIOR_SETUP);
    expect(PRIOR_SETUP).toContain('W32_PREPARING_LIVENESS');
    expect(PRIOR_SETUP).not.toContain('VAULT_AUTH_RESOLVE');
    const first = run(projectDir);
    expect(first.errors).toEqual([]);
    expect(first.upgraded).toContain('skills/autonomous/scripts/setup-autonomous.sh (vault-aware auth + loud registration refusal)');
    const upgraded = fs.readFileSync(dst, 'utf8');
    expect(upgraded).toContain('VAULT_AUTH_RESOLVE');
    expect(upgraded).toContain('resolve_auth_token()');
    expect(upgraded).not.toContain(`REG_AUTH=$(python3`);
    const second = run(projectDir);
    expect(fs.readFileSync(dst, 'utf8')).toBe(upgraded);
    expect(second.upgraded).not.toContain('skills/autonomous/scripts/setup-autonomous.sh (vault-aware auth + loud registration refusal)');
  });

  it('leaves a customized setup untouched', () => {
    const projectDir = makeProject();
    const custom = '#!/bin/bash\n# operator-customized setup, no stock fingerprint\n';
    const dst = deploy(projectDir, SETUP_REL, custom);
    run(projectDir);
    expect(fs.readFileSync(dst, 'utf8')).toBe(custom);
  });
});

describe('autonomous-stop-hook.sh VAULT_AUTH_RESOLVE exact-hash upgrade', () => {
  it('the pinned predecessor hash matches the PREPARATION_CARRIER-era blob', () => {
    const blob = execFileSync('git', ['show', `${PREPARATION_CARRIER_COMMIT}:.claude/skills/autonomous/hooks/autonomous-stop-hook.sh`]);
    const sha = crypto.createHash('sha256').update(blob).digest('hex');
    expect(sha).toBe(AUTONOMOUS_STOP_HOOK_PREPARATION_CARRIER_SHA256);
  });

  it('re-deploys the exact PREPARATION_CARRIER stock hook and is idempotent', () => {
    const blob = execFileSync('git', ['show', `${PREPARATION_CARRIER_COMMIT}:.claude/skills/autonomous/hooks/autonomous-stop-hook.sh`]);
    const projectDir = makeProject();
    const dst = deploy(projectDir, HOOK_REL, blob);
    const first = run(projectDir);
    expect(first.errors).toEqual([]);
    expect(first.upgraded).toContain('skills/autonomous/hooks/autonomous-stop-hook.sh (vault-aware bearer-token resolution)');
    const upgraded = fs.readFileSync(dst, 'utf8');
    expect(upgraded).toContain('VAULT_AUTH_RESOLVE');
    expect(upgraded).toContain('resolve_auth_token()');
    expect(upgraded).not.toContain(`auth=$(python3 -c "import json;print(json.load(open('.instar/config.json')).get('authToken',''))"`);
    const mode = fs.statSync(dst).mode & 0o777;
    expect(mode & 0o111).not.toBe(0); // stays executable
    const second = run(projectDir);
    expect(fs.readFileSync(dst, 'utf8')).toBe(upgraded);
  });

  it('refuses a customized hook (unknown bytes) with a named skip, not an overwrite', () => {
    const projectDir = makeProject();
    const custom = '#!/bin/bash\n# Autonomous Mode Stop Hook\n# operator customization: do not erase\nexit 0\n';
    const dst = deploy(projectDir, HOOK_REL, custom);
    const result = run(projectDir);
    expect(fs.readFileSync(dst, 'utf8')).toBe(custom);
    expect(result.skipped.some((s) => s.includes('no exact stock hash for VAULT_AUTH_RESOLVE upgrade'))).toBe(true);
  });
});


describe('installed autonomous files stop reading the token from ordinary output', () => {
  const migratePlainRead = (projectDir: string): Result => {
    const migrator = new PostUpdateMigrator({
      projectDir, stateDir: path.join(projectDir, '.instar'), port: 4040, hasTelegram: false, projectName: 'test',
    });
    const result: Result = { upgraded: [], skipped: [], errors: [] };
    (migrator as unknown as { migrateAutonomousPlainTokenRead(r: Result): void }).migrateAutonomousPlainTokenRead(result);
    return result;
  };
  /** Runs the token function of an installed file against the shipped secret-get. */
  const readToken = (projectDir: string, file: string): string => {
    const text = fs.readFileSync(file, 'utf8');
    const start = text.indexOf('resolve_auth_token() {');
    const body = text.slice(start, text.indexOf('\n}\n', start) + 3);
    return spawnSync('/bin/bash', ['-c', `${body}\nresolve_auth_token`], { cwd: projectDir, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: projectDir, VITEST: '1' } }).stdout;
  };

  it.skipIf(process.platform === 'win32')('an older copy, also a customized one and the Codex copy, gets the token again and keeps its other bytes', () => {
    const projectDir = makeProject();
    fs.mkdirSync(path.join(projectDir, '.instar', 'scripts'), { recursive: true });
    fs.symlinkSync(path.resolve('dist'), path.join(projectDir, 'dist'));
    fs.copyFileSync(path.resolve('src/templates/scripts/secret-get.mjs'), path.join(projectDir, '.instar', 'scripts', 'secret-get.mjs'));
    new SecretStore({ stateDir: path.join(projectDir, '.instar') }).write({ authToken: 'synthetic-server-token' });
    fs.writeFileSync(path.join(projectDir, '.instar', 'config.json'), JSON.stringify({ authToken: { secret: true } }));
    const old = (rel: string) => { // the shipped file with the call it had before
      const shipped = fs.readFileSync(path.resolve(rel), 'utf8');
      const before = shipped.replace('secret-get.mjs authToken --pipe-fd3 3>&1 >/dev/null 2>/dev/null', 'secret-get.mjs authToken 2>/dev/null');
      expect(before).not.toBe(shipped);
      return before;
    };
    const files = [
      deploy(projectDir, HOOK_REL, old(HOOK_REL) + '# operator customization\n'),
      deploy(projectDir, SETUP_REL, old(SETUP_REL)),
      deploy(projectDir, SETUP_REL.replace('.claude', '.agents'), old(SETUP_REL)),
    ];
    fs.chmodSync(files[0], 0o755);
    const before = files.map((file) => fs.readFileSync(file, 'utf8'));
    for (const file of files) expect(readToken(projectDir, file)).toBe('');

    const first = migratePlainRead(projectDir);
    expect(first.errors).toEqual([]);
    expect(first.upgraded).toHaveLength(3);
    files.forEach((file, index) => {
      const after = fs.readFileSync(file, 'utf8');
      expect(after.replace(' --pipe-fd3 3>&1 >/dev/null 2>/dev/null', ' 2>/dev/null')).toBe(before[index]);
      expect(readToken(projectDir, file)).toBe('synthetic-server-token');
    });
    expect(fs.statSync(files[0]).mode & 0o111).not.toBe(0);
    expect(migratePlainRead(projectDir).upgraded).toEqual([]);
  });
});

describe('autonomous stop hook explicit deadline upgrade', () => {
  const predecessor = '7cb5d8b1f747df20d0e232bd93006f33fff6c581';
  const marker = 'AUTONOMOUS_EXPLICIT_DEADLINE';

  it('upgrades a deployed stock hook and is idempotent', () => {
    const blob = execFileSync('git', ['show', `${predecessor}:${HOOK_REL}`]);
    const projectDir = makeProject();
    const dst = deploy(projectDir, HOOK_REL, blob);
    expect(blob.toString()).not.toContain(marker);
    const first = run(projectDir);
    expect(first.errors).toEqual([]);
    const upgraded = fs.readFileSync(dst, 'utf8');
    expect(upgraded).toContain(marker);
    expect(fs.statSync(dst).mode & 0o111).not.toBe(0);
    expect(run(projectDir).upgraded).toEqual([]);
    expect(fs.readFileSync(dst, 'utf8')).toBe(upgraded);
  });
});
