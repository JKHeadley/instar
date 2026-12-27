/**
 * Guard: no test writes into the machine's real agent list (~/.instar/registry.json).
 *
 * tests/vitest-setup.ts gives every test worker a list of its own. It counts only while the home in
 * use is the real account home; a test with a home or a list of its own keeps that one.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import os from 'node:os';
import path from 'node:path';
import { agentRegistryDir } from '../../src/core/AgentRegistryPaths.js';

const realHome = os.userInfo().homedir;

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

describe('the agent list a test uses', () => {
  it('is never the real one, also for a program the test starts', () => {
    vi.spyOn(os, 'homedir').mockReturnValue(realHome);
    expect(agentRegistryDir()).not.toBe(path.join(realHome, '.instar'));
    expect(path.relative(os.tmpdir(), agentRegistryDir()).startsWith('..')).toBe(false);
    // A started program inherits the setting through its environment.
    expect(process.env.INSTAR_TEST_DEFAULT_REGISTRY_DIR).toBe(agentRegistryDir());
  });

  it('is the one under its own home when the test has one', () => {
    const home = path.join(os.tmpdir(), 'own-agent-list-home');
    vi.spyOn(os, 'homedir').mockReturnValue(home);
    expect(agentRegistryDir()).toBe(path.join(home, '.instar'));
  });

  it('is the one the test names', () => {
    const named = path.join(os.tmpdir(), 'own-agent-list-named');
    vi.stubEnv('INSTAR_TEST_REGISTRY_DIR', named);
    expect(agentRegistryDir()).toBe(named);
  });

  it('is the real one when nothing is set, as in production', () => {
    vi.spyOn(os, 'homedir').mockReturnValue(realHome);
    vi.stubEnv('INSTAR_TEST_DEFAULT_REGISTRY_DIR', undefined);
    expect(agentRegistryDir()).toBe(path.join(realHome, '.instar'));
  });
});
