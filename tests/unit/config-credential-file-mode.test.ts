/**
 * Credential-bearing config.json must stay owner-only (0600) through
 * temp-file-and-rename rewrites and on load, and be created owner-only.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { LiveConfig, writeConfigJsonOwnerOnly } from '../../src/config/LiveConfig.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

describe('config credential protection', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-config-mode-test-'));
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/config-credential-file-mode.test.ts' });
  });

  it('LiveConfig.set rewrite keeps config.json at mode 0600', () => {
    if (process.platform === 'win32') return;
    const configPath = path.join(tmpDir, 'config.json');
    fs.writeFileSync(configPath, JSON.stringify({ projectName: 'mode-check' }, null, 2), { mode: 0o600 });
    fs.chmodSync(configPath, 0o600);

    const live = new LiveConfig(tmpDir, { checkIntervalMs: 60_000 });
    live.set('scheduler.enabled', true);

    expect(JSON.parse(fs.readFileSync(configPath, 'utf-8')).scheduler.enabled).toBe(true);
    expect(fs.statSync(configPath).mode & 0o777).toBe(0o600);
  });

  it('loading a group/world-readable config.json (0664) repairs it to 0600', () => {
    if (process.platform === 'win32') return;
    const configPath = path.join(tmpDir, 'config.json');
    fs.writeFileSync(configPath, JSON.stringify({ projectName: 'open-file' }, null, 2));
    fs.chmodSync(configPath, 0o664);

    const live = new LiveConfig(tmpDir, { checkIntervalMs: 60_000 });

    expect(live.get('projectName', '')).toBe('open-file');
    expect(fs.statSync(configPath).mode & 0o777).toBe(0o600);
  });

  it('LiveConfig.set on a config.json that started at 0664 leaves it at 0600', () => {
    if (process.platform === 'win32') return;
    const configPath = path.join(tmpDir, 'config.json');
    fs.writeFileSync(configPath, JSON.stringify({ projectName: 'open-then-set' }, null, 2));
    fs.chmodSync(configPath, 0o664);

    const live = new LiveConfig(tmpDir, { checkIntervalMs: 60_000 });
    live.set('scheduler.enabled', true);

    expect(fs.statSync(configPath).mode & 0o777).toBe(0o600);
  });

  it('an owner-only config.json is left unchanged on load', () => {
    if (process.platform === 'win32') return;
    const configPath = path.join(tmpDir, 'config.json');
    fs.writeFileSync(configPath, JSON.stringify({ projectName: 'closed' }, null, 2), { mode: 0o600 });
    fs.chmodSync(configPath, 0o600);
    new LiveConfig(tmpDir, { checkIntervalMs: 60_000 });
    expect(fs.statSync(configPath).mode & 0o777).toBe(0o600);
  });

  it('loading a read-only 0444 config.json removes group and other access without adding owner write (0400)', () => {
    if (process.platform === 'win32') return;
    const configPath = path.join(tmpDir, 'config.json');
    fs.writeFileSync(configPath, JSON.stringify({ projectName: 'read-only' }, null, 2));
    fs.chmodSync(configPath, 0o444);
    const live = new LiveConfig(tmpDir, { checkIntervalMs: 60_000 });
    expect(live.get('projectName', '')).toBe('read-only');
    expect(fs.statSync(configPath).mode & 0o777).toBe(0o400);
  });

  it('a setup or init rerun over an existing 0664 config.json leaves it 0600 before any load', () => {
    if (process.platform === 'win32') return;
    const configPath = path.join(tmpDir, 'config.json');
    fs.writeFileSync(configPath, JSON.stringify({ projectName: 'first-run' }, null, 2));
    fs.chmodSync(configPath, 0o664);
    writeConfigJsonOwnerOnly(configPath, JSON.stringify({ projectName: 'rerun', messaging: [{ type: 'whatsapp', config: {} }] }, null, 2));
    expect(fs.statSync(configPath).mode & 0o777).toBe(0o600);
    expect(JSON.parse(fs.readFileSync(configPath, 'utf-8')).projectName).toBe('rerun');
    expect(fs.readdirSync(tmpDir).filter((n) => n.endsWith('.tmp'))).toEqual([]);
  });
});
