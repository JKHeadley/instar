import os from 'node:os';
import path from 'node:path';

/** Explicit process-local isolation for real startup trials. Inherited by
 * child processes without changing HOME or the production default. All
 * registry files, migration sources and locks share this one directory. */
export function agentRegistryDir(): string {
  const override = process.env.INSTAR_TEST_REGISTRY_DIR;
  if (override === undefined) return testWorkerDir() ?? path.join(os.homedir(), '.instar');
  if (!override || override.includes('\0') || !path.isAbsolute(override) || path.resolve(override) === path.parse(override).root) {
    throw new Error('INSTAR_TEST_REGISTRY_DIR must be a nonempty absolute directory path');
  }
  return path.resolve(override);
}

export function agentRegistryPath(): string {
  return path.join(agentRegistryDir(), 'registry.json');
}

/** The list tests/vitest-setup.ts gives each test worker, so a test that starts a server or runs init
 * cannot add its agent to this machine's real list. Only while the home in use is the real account
 * home: a test with a home of its own keeps that one. Production never sets it. */
function testWorkerDir(): string | null {
  const dir = process.env.INSTAR_TEST_DEFAULT_REGISTRY_DIR;
  if (!dir || !path.isAbsolute(dir)) return null;
  try {
    return os.homedir() === os.userInfo().homedir ? dir : null;
  } catch {
    // @silent-fallback-ok: no account entry means the setting is not applied and today's path is used.
    return null;
  }
}
