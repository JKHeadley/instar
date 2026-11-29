/**
 * Unit test — a disposable agent created by a real `instar init` starts with its public tunnel off.
 *
 * Bug (2026-11-29, practice rerun on a throwaway agent): init wrote tunnel.enabled:true in every
 * branch, so a test deploy would open a public tunnel on first boot unless the tester remembered to
 * turn it off. A temp-folder agent is disposable by classification; --keep only controls lifetime.
 */
import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { initProject } from '../../src/commands/init.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

// Fixed OS temp root, not os.tmpdir(): a runner may point TMPDIR inside the account home, which is
// (deliberately) not a throwaway location.
const FIXED_TMP = fs.existsSync('/tmp') ? '/tmp' : os.tmpdir();
const originalCwd = process.cwd();
const dirs: string[] = [];

async function initIn(name: string, extra: Record<string, unknown> = {}) {
  const tmpDir = fs.mkdtempSync(path.join(FIXED_TMP, 'instar-init-tunnel-'));
  dirs.push(tmpDir);
  process.chdir(tmpDir);
  try {
    await initProject({ name, skipPrereqs: true, interactive: false, ...extra });
  } finally {
    process.chdir(originalCwd);
  }
  return JSON.parse(fs.readFileSync(path.join(tmpDir, name, '.instar', 'config.json'), 'utf-8'));
}

afterAll(() => {
  process.chdir(originalCwd);
  for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'init-disposable-tunnel-off.test:cleanup' });
});

describe('init: public tunnel default for disposable agents', () => {
  it('a temp-folder agent starts with the tunnel off', async () => {
    const cfg = await initIn('disposable-agent');
    expect(cfg.tunnel.enabled).toBe(false);
  });

  it('an --expires-in agent starts with the tunnel off', async () => {
    const cfg = await initIn('expiring-agent', { expiresIn: '6h' });
    expect(cfg.tunnel.enabled).toBe(false);
  });

  it('--keep controls lifetime only: a kept agent in a temp folder still starts with the tunnel off', async () => {
    const cfg = await initIn('kept-agent', { keep: true });
    expect(cfg.tunnel.enabled).toBe(false);
    expect(cfg.throwawayAgent.keep).toBe(true);
  });
});
