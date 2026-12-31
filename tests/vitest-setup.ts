// Global vitest setup. Runs once before any test file loads.

import { afterAll, afterEach, expect, vi } from 'vitest';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { setOriginStageDeadlineProcessDefaults, setOriginStoreRequestTimeoutProcessDefault } from '../src/messaging/telegram-origin/OriginStageDeadlines.js';
import { setMacDesktopHelperBudgetScale } from '../src/core/MacDesktopHelperBudget.js';
import { setPerItemRoutingClockForTests } from '../src/messaging/attentionRoutingMode.js';
import { setCleanTmuxServerCheckForTests } from '../src/core/tmuxCleanServer.js';
// The import-free opt-in module, never tmuxPrivateLaunch itself: a module the setup file loads keeps the real
// child_process for every test file, and tmuxPrivateLaunch pulls in SafeFsExecutor and SafeGitExecutor (see
// src/core/tmuxPrivateLaunchOptIn.ts).
import { setTmuxPrivateLaunchDirectOptInForTests } from '../src/core/tmuxPrivateLaunchOptIn.js';
import { TMUX_DIRECT_ARGV_FAKES } from './helpers/tmuxDirectArgvFakes.js';
import { waitDeadlineMs } from './helpers/loadScale.js';

// CMT-169: SessionManager proves a persistent tmux server (exit-empty reads back `off`) before every
// new-session and refuses the spawn otherwise. Test files fake child_process and answer '' to tmux
// commands they do not model, and the check must never start or touch the developer's or the test
// machine's real default tmux server, so it is lifted here for every config. The real check runs in
// tests/unit/headless-prompt-off-argv.test.ts against a fake tmux binary, which also restores it
// (setCleanTmuxServerCheckForTests(null)) to prove a spawn is refused before new-session.
setCleanTmuxServerCheckForTests(() => {});
// Spawn-path credentials (15 Dec 2026): SessionManager writes each new-session command to a private file and runs
// `tmux start-server ; source-file <file>`. Test files listed in tests/helpers/tmuxDirectArgvFakes.ts read the
// new-session argv from a fake that never forwards tmux to the real child_process, so for those files alone (and only
// while execFileSync is not node's own) the command stays in argv; every other file keeps the private file. The test
// path is read at each launch, so the opt-in follows the running file. tests/unit/tmux-private-launch.test.ts proves it.
const REPO_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
setTmuxPrivateLaunchDirectOptInForTests(() => {
  const testPath = expect.getState().testPath;
  return typeof testPath === 'string' && TMUX_DIRECT_ARGV_FAKES.has(path.relative(REPO_ROOT, testPath).split(path.sep).join('/'));
});

// The legacy per-item attention routing mode stops working on its removal date (2027-03-01,
// src/messaging/attentionRoutingMode.ts). Six test files exercise that legacy path on purpose; the
// resolver's clock is pinned to a day well before the date so they do not turn red on a calendar
// date. The removal itself (deleting the mode and those tests) is a tracked commitment, and the
// resolver's own tests pass explicit dates.
setPerItemRoutingClockForTests(() => Date.parse('2026-12-01T00:00:00Z'));

// Telegram-origin recording budgets: lifted for every test file.
//
// TelegramOriginService gives each recording stage a sub-second budget (250 ms store, 500 ms
// spool, ...). They are real waits on fsync-ing disk commits, and beside a full suite on a
// saturated disk a healthy commit outlasts them: the send is held as a recording outage and
// a test that never meant to test timing fails an unrelated change (29 times in nine files
// across 17 PRs, 2026-11-07 to 11-13; then two more files the morning eleven were fixed one
// by one). 46 test files open a real origin service, so the allowance is set here, once.
//
// The store's own per-request deadline (2 s in production) is lifted to 20 s below for the
// same reason: it is the layer under the stage budgets, and a loaded worker outlasting it
// failed three unrelated changes on 2026-11-13. A store opened with an explicit
// requestTimeoutMs keeps it (the worker-recovery tests pin 200 to 2000 ms). A store in a child
// process a test spawns keeps 2 s. A sink that REJECTS fails at once whatever the budget. A test that wants the
// production budgets sets them explicitly or calls
// setOriginStageDeadlineProcessDefaults(null) (see origin-stage-deadlines.test.ts).
setOriginStageDeadlineProcessDefaults({ storeEvidenceMs: 20_000, spoolEvidenceMs: 20_000, peerEvidenceMs: 20_000, verifiedEvidenceMs: 20_000, admitMs: 20_000 });
setOriginStoreRequestTimeoutProcessDefault(20_000);

// macOS desktop helper waits: ten times longer for every test file.
//
// MacDesktopHost gives its native helper 2 s for an ordinary command (4 s for a frame, 3 s
// for the indicator). The desktop unit tests stand a Node script in for that helper, and
// beside a full suite a Node process can take longer than 2 s to start: the test fails with
// mac-desktop-host-timeout on a change that never touched the desktop (two changes in the
// merge line on 2026-11-18, on desktop-displays; MacDesktopHostIdentity and
// MacDesktopHostCapture retried all week). A stand-in that answers is unaffected; one that
// really hangs still fails, ten times later. A test that asserts a timeout itself sets the
// scale back to 1 for its own run (see MacDesktopHostCapture.test.ts). The module imports
// nothing, so loading it here caches no src/core dependency ahead of a test's vi.mock.
setMacDesktopHelperBudgetScale(10);

// vi.waitFor and vi.waitUntil give up after one second unless told otherwise. When the computer stands still for longer,
// they give up without looking again, and a test that is right turns red. A wait that names no limit of its own now gets
// the one of the shared waitFor (tests/helpers/setup.ts): five seconds, stretched with load, below the test's own limit.
// A condition that comes true ends the wait at once, as before; one that never does still fails; a named limit stays.
type Wait = typeof vi.waitFor & typeof vi.waitUntil;
const withPatience = (wait: unknown): Wait => ((callback: () => unknown, options?: number | { timeout?: number }) => (wait as Wait)(callback,
  typeof options === 'number' || options?.timeout !== undefined ? options : { ...options, timeout: waitDeadlineMs(5_000) })) as Wait;
vi.waitFor = withPatience(vi.waitFor);
vi.waitUntil = withPatience(vi.waitUntil);
// expect.poll has the same second and reads it from the runner's settings.
const runner = (globalThis as { __vitest_worker__?: { config: { expect?: { poll?: { timeout?: number } } } } }).__vitest_worker__?.config;
if (runner) runner.expect = { ...runner.expect, poll: { timeout: waitDeadlineMs(5_000), ...runner.expect?.poll } };

//
// Strip git environment overrides inherited from the parent process FIRST.
// When git invokes a hook (e.g. .husky/pre-push runs `npm run test:smoke`),
// it sets GIT_DIR / GIT_WORK_TREE / GIT_INDEX_FILE / GIT_OBJECT_DIRECTORY /
// GIT_COMMON_DIR in the child env, pinning every git command in every
// descendant process to the parent repo regardless of cwd. Tests that spawn
// `git init` / `git commit` in a tmpdir then end up committing into the
// real repo on whichever branch happens to be checked out — exactly the
// failure that produced the "# Test Project" README clobber on main
// (PR #130, PR #277). Clearing these vars here closes the failure class
// for every test, no matter how the test spawns git.
//
// Every GIT_* name goes, not a list: a five-name list left GIT_PREFIX,
// GIT_CONFIG_PARAMETERS, GIT_ALTERNATE_OBJECT_DIRECTORIES and the rest in
// place, and the full-suite push path (npm run test:push) and the e2e scope
// runner rely on this file alone (the smoke runner also strips, #4471).
// The test git identity is set again further down.
for (const key of Object.keys(process.env)) {
  if (key.startsWith('GIT_')) delete process.env[key];
}

// Git auto-maintenance, off for every repo a test starts. After a commit, git 2.56 runs
// auto-maintenance DETACHED: a background child keeps working in .git/objects (creating and deleting
// objects/maintenance.lock) after `git commit` returns. A test that copies or deletes a repo right after
// its commit then races that child: branch-manager's fs.cpSync failed with ENOENT on .git/objects on
// 12, 17 and 19 Dec 2026, right after its beforeAll commit.
//
// Both settings are set HERE, after the GIT_* strip above, which deletes every GIT_* name. Until 19 Dec
// the foreground switch sat above the strip (#4659 on 12 Dec; the strip is #4476 of 9 Dec), so it was
// deleted before any test ran and never reached git.
//
// 1. GIT_TEST_MAINT_AUTO_DETACH=false is git's own switch to run that maintenance in the foreground, so
//    the commit returns only when the repo is quiet. Homebrew git 2.56 reads it; Apple's git 2.50
//    (/usr/bin/git) ignores it.
// 2. So every new repo also gets maintenance.auto=false in its own config, which every git reads.
//    SafeGitExecutor drops GIT_CONFIG* and nulls the global and system files, so the setting has to
//    live in the repo: GIT_TEMPLATE_DIR points `git init` and `git clone` at this folder, which they
//    copy into the new .git. It holds git's own default exclude and description and an empty hooks
//    folder, so a new repo is the same as before apart from that setting and the sample hooks.
//    SafeGitExecutor keeps GIT_TEMPLATE_DIR. Children inherit both.
process.env.GIT_TEST_MAINT_AUTO_DETACH = 'false';
// Guard: tests/unit/test-setup-git-template.test.ts.
{
  const gitTemplateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-vitest-git-template-'));
  fs.mkdirSync(path.join(gitTemplateDir, 'hooks'));
  fs.mkdirSync(path.join(gitTemplateDir, 'info'));
  fs.writeFileSync(
    path.join(gitTemplateDir, 'info', 'exclude'),
    '# git ls-files --others --exclude-from=.git/info/exclude\n' +
      "# Lines that start with '#' are comments.\n" +
      '# For a project mostly in C, the following would be a good set of\n' +
      '# exclude patterns (uncomment them if you want to use them):\n' +
      '# *.[oa]\n' +
      '# *~\n',
  );
  fs.writeFileSync(
    path.join(gitTemplateDir, 'description'),
    "Unnamed repository; edit this file 'description' to name the repository.\n",
  );
  fs.writeFileSync(path.join(gitTemplateDir, 'config'), '[maintenance]\n\tauto = false\n');
  process.env.GIT_TEMPLATE_DIR = gitTemplateDir;
  // This worker's own folder, kept outside process.env so a guard test can tell it from an
  // inherited or another worker's value (tests/unit/vitest-setup-git-env-strip.test.ts).
  (globalThis as { __instarVitestGitTemplateDir?: string }).__instarVitestGitTemplateDir = gitTemplateDir;
  // Raw fs.rmSync: this process's own mkdtemp dir, and SafeFsExecutor must not load before a
  // test's vi.mock (the same reason as the spawn-holders dir below).
  process.once('exit', () => {
    try {
      fs.rmSync(gitTemplateDir, { recursive: true, force: true });
    } catch {
      // best-effort cleanup of a temp dir — never fail the run over it
    }
  });
}

// Strip INSTAR_* environment inherited from a LIVE agent session — the same
// failure class as the git vars above, with a different variable family.
//
// A test that spawns a shipped script (the Telegram/Slack relay scripts, the
// hooks, the CLI) and passes `{ ...process.env }` hands the child the ambient
// `INSTAR_AGENT_HOME`, `INSTAR_AUTH_TOKEN`, `INSTAR_PORT` and friends. Those
// scripts resolve their owning agent from exactly those variables and PREFER
// them over cwd — so when the suite is run from inside a live agent session the
// child silently abandons the test's tmp project and operates on the REAL one.
//
// This is not hypothetical, and it ran for three days before anyone noticed.
// Between 2026-08-19 and 2026-08-21 the relay tests wrote 21 fixture rows into
// the LIVE outbound relay queue, and the drainer delivered 15 of them to a real
// Telegram topic — nine copies of "Your weekly check finished — all clear." and
// six of "hello world", each landing as if the agent had sent it. ("All clear"
// asserts a check ran and passed; none had.) A second topic took six copies of
// "hello from test", five of which exhausted their retries and raised
// delivery-failure escalations. The tests ALSO failed, because they looked for
// their rows in the tmp project — but note the asymmetry: the failure is the
// visible half. A leak like this mutates live state just as happily under a test
// that still passes, which is why the fix belongs here rather than in the tests
// that happened to go red.
//
// Two tests had already tried to defend against this by clearing INSTAR_PORT and
// INSTAR_AUTH_TOKEN by name, each labelled "hermetic vs live-session env".
// Enumerating the dangerous variables is what failed: the harmful one was simply
// not on the list. So the default here is STRIP, with an explicit allowlist for
// the few variables that steer the test RUNNER itself rather than the code under
// test. A test that needs one of these sets it itself, after this file runs.
const INSTAR_ENV_ALLOWLIST = new Set([
  // Host test-runner concurrency bound — the documented kill switch and its cap.
  // Read in globalSetup (which runs before this file), allowlisted so that stays
  // true no matter where the read moves to.
  'INSTAR_HOST_TEST_SEMAPHORE',
  'INSTAR_HOST_TEST_MAX',
  // Opt-in for the real desktop helper's state-op tests (desktop-helper-state-op.test.ts).
  // It chooses which tests run, never what the code under test does; stripped, the
  // opt-in could never be honoured and those tests were always skipped.
  'INSTAR_REAL_DESKTOP_HELPER_TESTS',
  // The same kind of opt-in, also stripped until now: the live hub-intent tier
  // (hub-intent-discrimination.test.ts) and the real wedge-canary tests.
  'INSTAR_LIVE_HUB_INTENT',
  'INSTAR_REAL_WEDGE_CANARY_TESTS',
  // Where the pinned real embedding test model lives (tests/setup/real-embedding-cache.mjs).
  // The model-prep globalSetup runs BEFORE this file and prepares the model at this path;
  // the hybrid-search workers then read it. Stripped, the workers fell back to
  // ~/.cache/instar/... while the model sat at the configured path, so every host that set
  // it got 16 skipped tests and a red suite (found 5 Dec 2026 replaying #4306 on the Mini).
  // It steers the test runner's fixture location only; product code never reads it.
  'INSTAR_TEST_EMBEDDING_CACHE',
  // Opt-out for the outbound-fetch guard below, for a deliberate live test. It chooses
  // which hosts a test may reach, never what the code under test does.
  'INSTAR_TEST_ALLOW_NETWORK',
  // Turns tests/setup/light-sync.cjs (below) off for a whole run: test databases then sync on
  // every commit, as in production. Product code never reads it.
  'INSTAR_TEST_FULL_SYNC',
]);
for (const key of Object.keys(process.env)) {
  if (key.startsWith('INSTAR_') && !INSTAR_ENV_ALLOWLIST.has(key)) {
    delete process.env[key];
  }
}

// Conversation graph verdict memo (docs/specs/graph-verify-verdict-memo.md §5): in tests every memo hit is
// re-verified and stored rows' top-level values are frozen, so a missed invalidation or an in-place edit fails
// loudly. Callers of certifiedUnion often degrade errors to held/partial, so a divergence is also counted on
// globalThis and asserted zero after every test. Set after the strip loop above, which would delete it.
process.env.INSTAR_GRAPH_VERDICT_MEMO_CHECK = '1';

// Codex version probe: ten times longer for every test file.
//
// codexModelForCliAsync reads `<codex> --version` with a 2 s deadline (versionProbeTimeoutMs in
// src/core/codexCapabilities.ts). Tests stand a shell script in for codex. When the script
// answers after the deadline, the probe caches the version as unreadable, and a session launch
// falls back to the older-CLI model (gpt-6.2-sol becomes gpt-6-sol), so a model assertion fails
// on a change that never touched codex. Observed: ProjectRoundExecution failed that way in the
// 2026-12-06 group-08 screen, inside a 26-file batch, and passed 31/31 alone. Demonstrated: with
// the fixture's --version answer delayed 3 s, a traced run read a 2000 ms deadline, a cached
// null and gpt-6-sol. Five files already set the scale for themselves; this sets it once for
// every file. It is set after the INSTAR_* strip loop above, which would delete it. A file that
// sets the variable keeps its value, and a test that asserts the timeout itself sets the scale
// back to 1 for its own run (see codexCapabilities.test.ts). A fake that really hangs still
// fails, ten times later.
if (process.env.INSTAR_CODEX_VERSION_PROBE_SCALE === undefined) process.env.INSTAR_CODEX_VERSION_PROBE_SCALE = '10';
const assertNoGraphVerdictMemoDivergence = (where: string) => {
  const divergences = Number((globalThis as Record<string, unknown>).__instarGraphVerdictMemoDivergences ?? 0);
  if (divergences !== 0) {
    (globalThis as Record<string, unknown>).__instarGraphVerdictMemoDivergences = 0;
    throw new Error(`graph verdict memo diverged ${divergences} time(s) ${where} (a cached verify/persisted/descriptor result differed from a fresh one, or a memo-frozen row value reached a mutator)`);
  }
};
afterEach(() => assertNoGraphVerdictMemoDivergence('in this test'));
// Async graph work still running after the last test of a file is checked once more here.
afterAll(() => assertNoGraphVerdictMemoDivergence('after the last test of this file'));

// Test databases skip the disk sync on every commit, and test files the one on every flush (the reason,
// the limits and the way to the real setting are in the file). Guard: tests/unit/test-setup-light-sync.test.ts.
createRequire(import.meta.url)('./setup/light-sync.cjs');

// Bind every test's ephemeral server to loopback only.
//
// `server.listen(0)` with no host binds the wildcard address, but test clients
// connect to 127.0.0.1. On macOS and BSD, Node's SO_REUSEADDR lets a wildcard
// socket share a port number with another process's 127.0.0.1 socket, and the
// kernel hands connections to the MORE SPECIFIC socket. So with suites running
// side by side, a test could ask its own fixture a question and get the answer
// from a stranger's server: "expected 401 to be 201", "expected 404 to be 201",
// on files that pass alone. Measured on macOS with 4000 ports held on 127.0.0.1
// by a second process: 2313 of 25000 wildcard servers had their request answered
// by that process; bound to 127.0.0.1, 0 of 6000 were. Two sockets cannot share
// one specific address, so an explicit bind closes the class for every test,
// present or future. An explicit host or a fixed port is left alone.
// Guard: tests/unit/test-setup-loopback-bind.test.ts.
//
// The patch sits on `_listen2`, the step after address resolution, not on
// `listen`: passing a host to `listen` defers the bind by a tick, and many
// callers read `server.address()` straight after `listen(0)`. No address plus
// port 0 reaches here only for an ephemeral bind with no host.
{
  type Listen2 = (address: string | null, port: number, addressType: number, ...rest: unknown[]) => unknown;
  const proto = net.Server.prototype as unknown as { _listen2: Listen2 };
  const realListen2 = proto._listen2;
  proto._listen2 = function bindEphemeralToLoopback(this: net.Server, address, port, addressType, ...rest) {
    return address === null && port === 0
      ? realListen2.call(this, '127.0.0.1', 0, 4, ...rest)
      : realListen2.call(this, address, port, addressType, ...rest);
  };
}

// Tests reach loopback only: a fetch to any other host fails at once.
//
// A test that forgets to stub fetch sends a real request from the machine running the
// suite: feedback POSTs to example.com, Telegraph pages, Slack users.info. With a live
// token in the environment that can be a real message to a real person, and without a
// network it is a red test on a change that never touched the code (a slow DNS answer
// outlasts the test timeout). Here any fetch to a host other than 127.0.0.0/8, ::1,
// localhost or *.localhost rejects with a message naming the host, before anything is
// sent. A test that stubs fetch (vi.spyOn, vi.stubGlobal, assigning globalThis.fetch)
// replaces this wrapper and is unaffected; a stub that passes unknown URLs on to the
// fetch it saved passes them here, so they are checked too. Only fetch is covered, not
// node:http/https. A deliberate live test sets INSTAR_TEST_ALLOW_NETWORK=1 (read per
// call, so a test may set it itself). Redirects are followed one hop at a time and each hop
// is checked the same way. Guard: tests/unit/test-setup-network-guard.test.ts.
{
  const realFetch = globalThis.fetch;
  // This machine's own interface addresses count too: a test server bound to the machine's LAN
  // address never leaves the machine (2026-12-09: refusing them turned 175 integration tests red).
  // So does the fixed private address of tests/helpers/private-test-address.mjs, once that helper
  // sends it here. The conversation-graph peers use it, so a network change cannot fail them.
  const ownAddresses = new Set(Object.values(os.networkInterfaces()).flat()
    .flatMap((row) => (row ? [row.family === 'IPv6' ? `[${row.address}]` : row.address] : [])));
  const isLoopbackHost = (host: string) =>
    host === 'localhost' || host.endsWith('.localhost') || host === '[::1]' || /^127\.\d+\.\d+\.\d+$/.test(host)
    || ownAddresses.has(host) || host === (globalThis as Record<symbol, unknown>)[Symbol.for('instar.test.privateAddressInstalled')];
  const refuse = (host: string) =>
    new Error(`test tried to reach ${host}; stub fetch or use a loopback server (INSTAR_TEST_ALLOW_NETWORK=1 for a deliberate live test)`);
  const hostOf = (url: string): string | null => {
    // Only a network URL has a host to check: data:, blob: and file: never leave the machine
    // (2026-12-09: refusing `fetch('data:,')` turned http1GlobalFetch.test.ts red).
    try { const u = new URL(url); return u.protocol === 'http:' || u.protocol === 'https:' ? u.hostname : null; } catch { return null; } // not absolute: real fetch rejects it itself
  };
  // A loopback server can answer with a redirect to an outside host, and fetch follows redirects by
  // itself. So unless the test chose its own redirect mode, redirects are followed here, one hop at a
  // time, and every hop's host is checked before it is requested.
  const MAX_HOPS = 20;
  globalThis.fetch = async function loopbackOnlyFetch(input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) {
    if (process.env.INSTAR_TEST_ALLOW_NETWORK === '1') return realFetch(input, init);
    let url = input instanceof Request ? input.url : String(input);
    const first = hostOf(url);
    if (first !== null && !isLoopbackHost(first)) throw refuse(first);
    const mode = init?.redirect ?? (input instanceof Request ? input.redirect : 'follow');
    if (mode !== 'follow') return realFetch(input, init);
    let res = await realFetch(input, { ...init, redirect: 'manual' });
    let method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    let body = init?.body;
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    for (let hop = 0; hop < MAX_HOPS && res.status >= 300 && res.status < 400 && res.headers.get('location'); hop++) {
      const next = new URL(res.headers.get('location')!, url).toString();
      const host = hostOf(next);
      if (host !== null && !isLoopbackHost(host)) throw refuse(host);
      // As fetch does: 303, and 301/302 after a POST, continue as a GET without a body; and a
      // redirect to another origin (another port included) drops the credentials.
      if (res.status === 303 || ((res.status === 301 || res.status === 302) && method === 'POST')) { method = 'GET'; body = undefined; }
      if (new URL(next).origin !== new URL(url).origin) for (const h of ['authorization', 'cookie', 'proxy-authorization']) headers.delete(h);
      url = next;
      res = await realFetch(url, { ...init, method, body, headers, redirect: 'manual' });
    }
    return res;
  } as typeof fetch;
}

// Force the Codex user-config home onto a per-process temp dir. Every test
// in this process, and every child it spawns with `{ ...process.env }`, then
// reads/writes `$CODEX_HOME/config.toml` HERE and never the operator's real
// `~/.codex/config.toml`.
//
// This is not hypothetical either. On 2026-10-20 ThreadlineBootstrap still
// wrote `[mcp_servers."threadline"]` into the shared Codex config on every
// boot, and tests/e2e/threadline/identity-discovery-wiring.test.ts (which boots
// the Threadline stack in-process) rewrote the operator's REAL ~/.codex/config.toml
// to point at a worktree, a /var/folders temp state dir and `--agent-name
// no-id-agent`. The boot-time write is gone (see src/commands/codex.ts for the
// explicit `instar codex connect <agent>` replacement) — this line is the
// structural guarantee that no test, present or future, can reach the real file
// through CODEX_HOME's default. A test that wants to exercise the default-path
// fallback sets CODEX_HOME itself, after this file runs (the registry
// unit test does exactly that). A test that needs the operator's REAL Codex
// login must opt in explicitly by copying auth.json into its own CODEX_HOME,
// the way tests/e2e/codex-worker-local-api-lifecycle.test.ts already does.
//
// The guard test tests/unit/test-setup-hermetic-codex-home.test.ts fails if
// this ever stops holding.
{
  const tmpCodexHome = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-vitest-codex-home-'));
  process.env.CODEX_HOME = tmpCodexHome;
  // Raw fs.rmSync on purpose (allowlisted in scripts/lint-no-direct-destructive.js):
  // this file runs BEFORE every test module, so importing SafeFsExecutor here
  // would load src/core (and the real node:child_process) into the module
  // cache ahead of any test's vi.mock — which silently un-mocked child_process
  // for GitSync / ProfileCompiler / supervisor-preflight when first tried.
  // The target is this process's own mkdtemp dir under os.tmpdir(), never the
  // source tree.
  process.once('exit', () => {
    try {
      fs.rmSync(tmpCodexHome, { recursive: true, force: true });
    } catch {
      // best-effort cleanup of a temp dir — never fail the run over it
    }
  });
}

// Give every test worker its own host spawn-cap holders file.
//
// The host spawn semaphore (src/core/hostSpawnSemaphore.ts) counts slots in
// ~/.instar/host-spawn-holders.json, which the LIVE agent on this machine also
// uses. A test that reaches the semaphore without isolating it took and waited on
// the agent's real slots: "acquire-timeout after 5000ms" reds when the agent was
// busy, and test holders written into the agent's file. Main fixed it one file at
// a time (#4100, #4130 and others, by mocking os.homedir); this closes it for every
// file. The semaphore uses this path only while the home in use is the real account
// home, so the files that mock os.homedir keep their own path and assertions.
// Set after the INSTAR_* strip loop above, which would delete it. Children spawned
// with `{ ...process.env }` inherit it too.
// Guard: tests/unit/test-setup-hermetic-spawn-holders.test.ts.
{
  const spawnHoldersDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-vitest-spawn-holders-'));
  process.env.INSTAR_HOST_SPAWN_HOLDERS_PATH = path.join(spawnHoldersDir, 'host-spawn-holders.json');
  // Raw fs.rmSync for the same reason as the Codex home above: this process's own
  // mkdtemp dir, and SafeFsExecutor must not load before a test's vi.mock.
  process.once('exit', () => {
    try {
      fs.rmSync(spawnHoldersDir, { recursive: true, force: true });
    } catch {
      // best-effort cleanup of a temp dir — never fail the run over it
    }
  });
}

// Give every test worker its own list of agents. A test that runs init or starts the server otherwise
// registers its agent in this machine's real ~/.instar/registry.json, where it counts as running for ten
// minutes ("guard-agent" on a test machine, 27 Dec 2026). Used only while the home in use is the real
// account home (src/core/AgentRegistryPaths.ts). Set after the strip loop; started programs inherit it.
// Guard: tests/unit/test-setup-own-agent-list.test.ts.
{
  const agentListDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-vitest-agent-list-'));
  process.env.INSTAR_TEST_DEFAULT_REGISTRY_DIR = agentListDir;
  // Raw fs.rmSync, as for the spawn-holders dir above.
  process.once('exit', () => {
    try {
      fs.rmSync(agentListDir, { recursive: true, force: true });
    } catch {
      // best-effort cleanup of a temp dir — never fail the run over it
    }
  });
}

// The destructive-ops audit log (SafeGitExecutor auditLogPath) defaults to
// <cwd>/.instar/audit/destructive-ops.jsonl, which is ONE file for every test
// worker on the machine, since all of them run from the repo root. The INSTAR_*
// strip above removes INSTAR_AUDIT_LOG_DIR, so every SafeFs/SafeGit call in
// every worker appended to that one shared file. Point it at this process's own
// temp folder instead. The log stays ON: no test loses audit behaviour. Tests
// that set or clear the variable themselves still win, because they run after
// this file; a file that clears it writes to the shared file again until it ends. Set after the strip loop, which
// would delete it.
// Guard: tests/unit/test-setup-per-worker-audit-dir.test.ts.
{
  const auditDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-vitest-audit-'));
  process.env.INSTAR_AUDIT_LOG_DIR = auditDir;
  // Raw fs.rmSync, as for the spawn-holders dir above: this process's own
  // mkdtemp dir, and SafeFsExecutor must not load before a test's vi.mock.
  process.once('exit', () => {
    try {
      fs.rmSync(auditDir, { recursive: true, force: true });
    } catch {
      // best-effort cleanup of a temp dir — never fail the run over it
    }
  });
}

// Pre-set git identity env vars so SafeGitExecutor's identity lookup
// doesn't fall through to `git config --global user.name/email` reads via
// execFileSync. Tests that mock execFileSync would otherwise have their
// mock return values consumed by the identity lookup before the actual
// test calls, producing confusing failures like "expected git push to be
// called once, got zero" because the diff-staged check returned the empty
// string from the identity-read mock.
process.env.GIT_AUTHOR_NAME ||= 'Test';
process.env.GIT_AUTHOR_EMAIL ||= 'test@instar.local';
process.env.GIT_COMMITTER_NAME ||= 'Test';
process.env.GIT_COMMITTER_EMAIL ||= 'test@instar.local';

// Probe, never for main: what of a dashboard page still reads the page's names after a case has ended.
{
  const wait = globalThis.setTimeout; const names = ['window', 'document', 'location'];
  const soft: any = new Proxy(function () {}, { get: (_t, k) => k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? function* () {} : k === 'then' ? undefined : soft, apply: () => soft, construct: () => soft, set: () => true });
  const look = async (ms: number, where: string) => {
    const reads = new Set<string>(); const laid: string[] = [];
    for (const name of names) {
      if (name in globalThis) continue;
      laid.push(name);
      Object.defineProperty(globalThis, name, { configurable: true, get() {
        const at = String(new Error().stack).split('\n').filter((l) => /dashboard|tests\//.test(l) && !l.includes('vitest-setup')).slice(0, 3).map((l) => l.trim().replace(/\(?(file:\/\/)?\/\S*?\/(dashboard|tests)\//, '$2/').slice(0, 110));
        if (at.length) reads.add(`${name}: ${at.join(' < ')}`);
        return soft;
      }, set(value) { Object.defineProperty(globalThis, name, { configurable: true, writable: true, enumerable: true, value }); } });
    }
    await new Promise((resolve) => wait(resolve, ms));
    for (const name of laid) { const d = Object.getOwnPropertyDescriptor(globalThis, name); if (d?.get) Reflect.deleteProperty(globalThis, name); }
    if (reads.size) throw new Error(`LATE ${where} (${laid.join(',')} gone): ${[...reads].slice(0, 6).join(' || ')}`);
  };
  afterEach(() => look(40, 'after the case'));
  afterAll(() => look(900, 'after the file'));
}

// A browser ends a page's timers with the page; Node runs them on. A test that draws a dashboard page puts `document`
// in place and takes it away at the end of the case. A timer the page had started then fires without a page: "document
// is not defined" in no case at all, and a whole run is red although every case is green (24 and 30 Dec 2026). So the
// timers started while a page is in place end when the page is gone. A page that stays for the next case keeps them,
// and a timer started without a page is left alone. An answer on its way is not a timer: tests/helpers/endPage.ts.
// Guard: tests/unit/test-setup-page-timers.test.ts.
{
  const page = () => Reflect.get(globalThis, 'document');
  const end = globalThis.clearTimeout;
  const started = new Set<NodeJS.Timeout>();
  for (const name of ['setTimeout', 'setInterval'] as const) {
    const start = globalThis[name] as (...args: unknown[]) => NodeJS.Timeout;
    const noted = (...args: unknown[]) => {
      const timer = start(...args);
      if (page()) started.add(timer);
      return timer;
    };
    Reflect.set(globalThis, name, Object.defineProperties(noted, Object.getOwnPropertyDescriptors(start)));
  }
  afterEach(() => {
    if (page()) return;
    for (const timer of started) end(timer);
    started.clear();
  });
}
