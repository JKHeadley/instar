/**
 * Test-only opt-in state for src/core/tmuxPrivateLaunch.ts, kept in a module with NO imports.
 *
 * tests/vitest-setup.ts installs the opt-in, and a setup file loads before any test file's vi.mock applies: every
 * module it imports keeps its real dependencies for the whole test file. Importing tmuxPrivateLaunch there pulled in
 * SafeFsExecutor -> SafeGitExecutor -> node:child_process, so tests that fake child_process and run git through
 * SafeGitExecutor reached the real git (a ServerSupervisor preflight test read the real `git status`). This module
 * imports nothing, so the setup file no longer loads that executor chain. (The setup file's older tmuxCleanServer
 * import keeps its own child_process binding; that predates this module.) tests/unit/tmux-private-launch.test.ts
 * asserts this module stays import-free.
 */

let directOptInForTests: (() => boolean) | null = null;

/** Test-only read of the installed opt-in, so a test that swaps it can put it back. */
export function getTmuxPrivateLaunchDirectOptInForTests(): (() => boolean) | null {
  if (!process.env.VITEST) throw new Error('getTmuxPrivateLaunchDirectOptInForTests is test-only (VITEST is not set)');
  return directOptInForTests;
}

/**
 * Test-only, enforced like setCleanTmuxServerCheckForTests (refused outside vitest). Test files whose fake
 * child_process handles tmux itself read the `new-session` argv from that fake. tests/vitest-setup.ts installs
 * an explicit opt-in: true only for a test file named in tests/helpers/tmuxDirectArgvFakes.ts (fakes that never
 * pass a tmux call to the real child_process). The command stays in argv only when that opt-in says yes AND
 * execFileSync is not node's own. Any other file, a forwarding spy included, goes through the private file.
 * tests/unit/tmux-private-launch.test.ts proves both sides. Pass null to remove the opt-in.
 */
export function setTmuxPrivateLaunchDirectOptInForTests(optIn: (() => boolean) | null): void {
  if (!process.env.VITEST) throw new Error('setTmuxPrivateLaunchDirectOptInForTests is test-only (VITEST is not set); the private tmux launch cannot be turned off in production');
  directOptInForTests = optIn;
}

/** The installed opt-in (null outside tests). Read by prepareTmuxPrivateLaunch at each launch. */
export function tmuxPrivateLaunchDirectOptIn(): (() => boolean) | null {
  return directOptInForTests;
}
