/**
 * Guard: no test reaches the live agent's ~/.instar/host-spawn-holders.json.
 *
 * tests/vitest-setup.ts points INSTAR_HOST_SPAWN_HOLDERS_PATH at a per-worker
 * temp file; defaultHoldersPath() uses it only while the home in use is the real
 * account home. These cases cover both sides of that boundary, and the unset
 * (production) case, which must give exactly the old path.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import os from 'node:os';
import path from 'node:path';
import {
  _resetHostSpawnSemaphoreForTest,
  defaultHoldersPath,
  getHostSpawnSemaphore,
} from '../../src/core/hostSpawnSemaphore.js';

function accountHome(): string | null {
  try {
    return os.userInfo().homedir || null;
  } catch {
    return null;
  }
}

function isUnder(child: string, parent: string): boolean {
  const rel = path.relative(parent, child);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

const ENV = 'INSTAR_HOST_SPAWN_HOLDERS_PATH';

afterEach(() => {
  vi.restoreAllMocks();
  _resetHostSpawnSemaphoreForTest();
});

describe('per-worker spawn holders file for the whole test suite', () => {
  it('the setup sets a holders path in the temp dir, outside the real home', () => {
    const p = process.env[ENV];
    expect(p).toBeTruthy();
    expect(path.isAbsolute(p!)).toBe(true);
    expect(isUnder(p!, os.tmpdir())).toBe(true);
    const home = accountHome();
    if (home) expect(isUnder(p!, path.join(home, '.instar'))).toBe(false);
  });

  it('a test that never isolates the semaphore gets the per-worker file, not the live one', () => {
    const home = accountHome();
    if (!home) return; // no user database entry: nothing to compare against
    vi.spyOn(os, 'homedir').mockReturnValue(home);
    expect(getHostSpawnSemaphore().status().holdersPath).toBe(process.env[ENV]);
  });

  it('a fixture home (os.homedir mocked) keeps its own path, so per-test isolations still hold', () => {
    const fixture = path.join(os.tmpdir(), 'spawn-holders-fixture-home');
    vi.spyOn(os, 'homedir').mockReturnValue(fixture);
    expect(defaultHoldersPath()).toBe(path.join(fixture, '.instar', 'host-spawn-holders.json'));
  });

  it('production (variable unset) gives exactly the old path under the home', () => {
    expect(defaultHoldersPath({})).toBe(path.join(os.homedir(), '.instar', 'host-spawn-holders.json'));
    const home = accountHome();
    if (!home) return;
    vi.spyOn(os, 'homedir').mockReturnValue(home);
    expect(defaultHoldersPath({})).toBe(path.join(home, '.instar', 'host-spawn-holders.json'));
  });

  it('a relative override is ignored', () => {
    const home = accountHome();
    if (!home) return;
    vi.spyOn(os, 'homedir').mockReturnValue(home);
    expect(defaultHoldersPath({ [ENV]: 'relative/holders.json' })).toBe(
      path.join(home, '.instar', 'host-spawn-holders.json'),
    );
  });
});
