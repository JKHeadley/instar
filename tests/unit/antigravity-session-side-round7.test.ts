/**
 * Unit — round-6/7 session-side decisions for antigravity-cli (helper B):
 *   D25  the agy child environment is an ALLOWLIST (interactive pane + tmux job lane),
 *        proven by VALUE in a real POSIX shell: a metered-looking key under an
 *        arbitrary name in the parent env never reaches agy;
 *   D24  useG1Credits:false on every builder; the post-run log check closes the account;
 *   D34  run-log retention (live never pruned, probe ring 5, 7 days, 200 MB ceiling,
 *        64 KB identity head);
 *   D1/D57 the work-home MCP writer (Instar-marked entries only, others left alone);
 *   D8   explicit-only fallback + the capacity-wait notice;
 *   D15/D48 once-per-pin withdrawn-model notice; spawn model resolution;
 *   precision: conversation ids are strict UUIDs whose files stay inside the home.
 * Real filesystem in a temp dir; `/bin/sh` and `/usr/bin/env` for the value tests.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  agyEnvAllowlist,
  agyEnvNameAllowed,
  agyIsolatedExecLine,
  filterAgyEnv,
} from '../../src/providers/adapters/antigravity-cli/transport/agyEnvIsolation.js';
import { buildAgyInteractiveCommand } from '../../src/providers/adapters/antigravity-cli/transport/agyInteractive.js';
import {
  agyArgsKeepCreditOverflowOff,
  assertAgyNoCreditOverflow,
  buildAgyHeadlessJobLaunch,
  isAgyJobWrapperScript,
  AGY_JOB_WRAPPER_SCRIPT,
} from '../../src/providers/adapters/antigravity-cli/transport/agyHeadless.js';
import {
  AGY_CREDIT_OVERFLOW_CLOSE_MS,
  agyEarliestResetMs,
  agyExplicitFallback,
  agyRenewalDue,
  AGY_SESSION_RENEW_MS,
  checkAgyRunCreditOverflow,
  resolveAgySpawnModel,
  splitAgyRowsByWorkLogin,
} from '../../src/providers/adapters/antigravity-cli/transport/agySessionPlacement.js';
import { AntigravityQuotaGate } from '../../src/providers/adapters/antigravity-cli/quotaFailover.js';
import {
  _resetAgyRunLogLiveness,
  AGY_LOG_IDENTITY_HEAD_BYTES,
  agyRunLogDir,
  createAgyRunLog,
  isAgyRunLogLive,
  markAgyRunLogFinished,
  pruneAgyRunLogs,
  readAgyLogHead,
} from '../../src/providers/adapters/antigravity-cli/slotFolder.js';
import {
  agyHomeForPurpose,
  agySlotFolderOf,
  resolveAgyHome,
} from '../../src/providers/adapters/antigravity-cli/config.js';
import {
  agyConversationPathsContained,
  agyLogCreditOverflowState,
} from '../../src/providers/adapters/antigravity-cli/observability/sessionId.js';
import {
  agyHomeHasNoMcp,
  agyManagedMcpSidecarPath,
  agyMcpConfigPath,
  agyWorkHomeHasInstarSet,
  instarMcpServersForAgy,
  readAgyHomeMcpServers,
  refreshAgyWorkHomesMcp,
  agyHomeMcpLockPath,
  withAgyHomeMcpLock,
  toAgyMcpServer,
  writeAgyWorkHomeMcpConfig,
} from '../../src/providers/adapters/antigravity-cli/workHomeMcp.js';
import {
  AgyCapacityWaitError,
  AgyJobWalledError,
  agyCapacityWaitNotice,
  agyNoticeOnce,
  agyWithdrawnNoticeKey,
} from '../../src/core/agyCapacityWait.js';
import type { SubscriptionAccount } from '../../src/core/SubscriptionPool.js';

const ID = '94dcc551-6701-48f8-8dc9-64bbc1e30f8b';
const NOW = Date.parse('2026-12-02T05:00:00Z');
const METERED = 'sk-ant-api03-METERED-VALUE-SHOULD-NEVER-ARRIVE';

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-r7-'));
});
afterEach(() => {
  _resetAgyRunLogLiveness();
  SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/antigravity-session-side-round7.test.ts' });
});

/** Run a sh line with exactly `env`, return stdout. */
function runSh(script: string, env: Record<string, string>, extraArgs: string[] = []): string {
  return execFileSync('/bin/sh', ['-c', script, ...extraArgs], { env, encoding: 'utf8' });
}

const PARENT_ENV = {
  PATH: '/usr/bin:/bin',
  HOME: '/h/tools',
  LANG: 'en_US.UTF-8',
  LC_CTYPE: 'UTF-8',
  INSTAR_SESSION_ID: 'sess-1',
  AGY_CLI_DISABLE_AUTO_UPDATE: 'true',
  // Metered-looking values under names nobody would think to clear:
  ZZ_SOME_ARBITRARY_NAME: METERED,
  GEMINI_API_KEY: METERED,
  MY_TOOL_TOKEN: METERED,
  // A value that tries to break out of the shell:
  INSTAR_TRICKY: 'a $(echo pwned) `id` "q" \'s\'',
};

describe('D25: agy children get only the allowlisted environment', () => {
  it('the allowlist names and prefixes (HOME/PATH/auto-update always present)', () => {
    const a = agyEnvAllowlist();
    for (const n of ['PATH', 'HOME', 'USER', 'LOGNAME', 'SHELL', 'LANG', 'TERM', 'TMPDIR', 'TZ', 'AGY_CLI_DISABLE_AUTO_UPDATE']) {
      expect(a.names).toContain(n);
    }
    expect(a.prefixes).toEqual(expect.arrayContaining(['LC_', 'INSTAR_']));
    expect(agyEnvNameAllowed('LC_ALL')).toBe(true);
    expect(agyEnvNameAllowed('INSTAR_AUTH_TOKEN')).toBe(true);
    expect(agyEnvNameAllowed('GEMINI_API_KEY')).toBe(false);
    expect(agyEnvNameAllowed('ZZ_SOME_ARBITRARY_NAME')).toBe(false);
  });

  it('filterAgyEnv (the spawn() path) drops every non-allowlisted value', () => {
    const out = filterAgyEnv(PARENT_ENV);
    expect(Object.values(out)).not.toContain(METERED);
    expect(out.HOME).toBe('/h/tools');
    expect(out.INSTAR_SESSION_ID).toBe('sess-1');
  });

  it('interactive pane: a metered key under an arbitrary name never reaches agy (by value, real shell)', () => {
    // `bin` = /usr/bin/env, so the "agy" process prints the environment it received.
    const line = agyIsolatedExecLine('/usr/bin/env', []);
    const seen = runSh(line, PARENT_ENV);
    expect(seen).not.toContain(METERED);
    expect(seen).toContain('HOME=/h/tools\n');
    expect(seen).toContain('LC_CTYPE=UTF-8\n');
    expect(seen).toContain('INSTAR_SESSION_ID=sess-1\n');
    expect(seen).toContain('AGY_CLI_DISABLE_AUTO_UPDATE=true\n');
    // Values travel verbatim — never re-parsed by the shell.
    expect(seen).toContain(`INSTAR_TRICKY=${PARENT_ENV.INSTAR_TRICKY}\n`);
    expect(seen).not.toContain('pwned\n');
  });

  it('the interactive builder ships the isolated line, and agy args survive it intact', () => {
    const r = buildAgyInteractiveCommand({
      bin: '/opt/homebrew/bin/agy', home: '/h/tools', cwd: '/tmp/c',
      realpath: (p: string) => p, conversationExists: () => false,
    });
    expect(r.isolatedCommand).toContain('exec /usr/bin/env -i "$@"');
    // Swap the binary for one that prints its argv, then compare.
    const probe = r.isolatedCommand.replace(`'/opt/homebrew/bin/agy'`, `'/bin/sh' '-c' 'for a in "$@"; do printf "%s\\0" "$a"; done' 'x'`);
    const argv = runSh(probe, PARENT_ENV).split('\0').slice(0, -1);
    expect(argv).toEqual(r.args);
  });

  it('tmux job lane: the wrapper runs agy under env -i — metered key absent, failure file still written by the wrapper', () => {
    const job = buildAgyHeadlessJobLaunch({ binaryPath: '/usr/bin/env', prompt: 'hello', tmpRoot: root });
    expect(isAgyJobWrapperScript(job.argv[2])).toBe(true);
    expect(job.argv[2]).not.toBe(AGY_JOB_WRAPPER_SCRIPT);
    // Run the wrapper with the job's own argv, but only the wrapper part (bin = env, no agy args).
    const out = runSh(job.argv[2], PARENT_ENV, [job.promptFile, '/usr/bin/env']);
    expect(out).not.toContain(METERED);
    expect(out).toContain('INSTAR_SESSION_ID=sess-1');
    expect(fs.readFileSync(job.outputFile, 'utf8')).not.toContain(METERED);
  });

  it('a binary path containing "=" is refused (env -i would read it as an assignment)', () => {
    expect(() => agyIsolatedExecLine('/opt/a=b/agy', [])).toThrow(/refused/);
  });
});

describe('D14/D24: AI-credit overflow stays off', () => {
  it('agyArgsKeepCreditOverflowOff: both sides of the boundary', () => {
    expect(agyArgsKeepCreditOverflowOff(['--settings', '{"useG1Credits":false}'])).toBe(true);
    expect(agyArgsKeepCreditOverflowOff([`--settings={"useG1Credits":false,"trustedWorkspaces":["/x"]}`])).toBe(true);
    expect(agyArgsKeepCreditOverflowOff(['--settings', '{"useG1Credits":true}'])).toBe(false);
    expect(agyArgsKeepCreditOverflowOff(['--settings', '{"trustedWorkspaces":["/x"]}'])).toBe(false);
    expect(agyArgsKeepCreditOverflowOff(['--settings', 'not json'])).toBe(false);
    expect(agyArgsKeepCreditOverflowOff([])).toBe(false);
    expect(() => assertAgyNoCreditOverflow([], 'test')).toThrow();
  });

  it('every builder I own carries useG1Credits:false', () => {
    const job = buildAgyHeadlessJobLaunch({ binaryPath: '/opt/homebrew/bin/agy', prompt: 'x', tmpRoot: root });
    expect(agyArgsKeepCreditOverflowOff(job.argv.slice(5))).toBe(true);
    const r = buildAgyInteractiveCommand({ bin: '/opt/homebrew/bin/agy', home: '/h', cwd: '/tmp/c', realpath: (p: string) => p, conversationExists: () => false });
    expect(agyArgsKeepCreditOverflowOff(r.args)).toBe(true);
  });

  it('post-run log check: an inherited-on log closes the account on BOTH groups; a clean log does nothing', () => {
    const gate = new AntigravityQuotaGate();
    const on = 'I1202 05:00:00.1 50 settings.go:9] applyUserSettings: inherited useG1Credits=true from /h/.gemini/settings.json\n';
    expect(agyLogCreditOverflowState(on)).toBe('inherited-on');
    expect(checkAgyRunCreditOverflow({ logText: 'I1202 05:00:00.1 50 server.go:1] Language server version: 1.5.21\n', accountId: 'agy-1', nowMs: NOW, gate })).toBe(false);
    expect(gate.wallUntil('agy-1', NOW)).toBeNull();
    expect(checkAgyRunCreditOverflow({ logText: on, accountId: 'agy-1', nowMs: NOW, gate })).toBe(true);
    expect(gate.wallUntil('agy-1', NOW, 'gemini')).toBe(NOW + AGY_CREDIT_OVERFLOW_CLOSE_MS);
    expect(gate.wallUntil('agy-1', NOW, 'claude-gpt')).toBe(NOW + AGY_CREDIT_OVERFLOW_CLOSE_MS);
  });
});

describe('D34: run-log retention', () => {
  const slot = () => path.join(root, 'antigravity-cli-1');
  const mk = (name: string, ageMs: number, bytes = 10) => {
    const dir = agyRunLogDir(slot());
    fs.mkdirSync(dir, { recursive: true });
    const f = path.join(dir, name);
    fs.writeFileSync(f, 'x'.repeat(bytes));
    const t = (NOW - ageMs) / 1000;
    fs.utimesSync(f, t, t);
    return f;
  };

  it('logs live in <slot>/run-logs, folder 0700, file 0600, registered live', () => {
    const f = createAgyRunLog(path.join(slot(), 'tools'), 'interactive', 's', NOW);
    expect(path.dirname(f)).toBe(path.join(slot(), 'run-logs'));
    expect(fs.statSync(path.dirname(f)).mode & 0o777).toBe(0o700);
    expect(fs.statSync(f).mode & 0o777).toBe(0o600);
    expect(isAgyRunLogLive(f)).toBe(true);
    markAgyRunLogFinished(f);
    expect(isAgyRunLogLive(f)).toBe(false);
  });

  it('a LIVE run\'s log is never pruned, however old or large', () => {
    const live = createAgyRunLog(slot(), 'job', 'j', NOW - 30 * 86_400_000);
    const t = (NOW - 30 * 86_400_000) / 1000;
    fs.utimesSync(live, t, t);
    const old = mk('job-old-1.log', 30 * 86_400_000);
    pruneAgyRunLogs(path.dirname(live), { nowMs: NOW, ceilingBytes: 0 });
    expect(fs.existsSync(live)).toBe(true);
    expect(fs.existsSync(old)).toBe(false);
  });

  it('a protected path (a session known running after a restart) is kept too', () => {
    const f = mk('interactive-s-1.log', 30 * 86_400_000);
    pruneAgyRunLogs(path.dirname(f), { nowMs: NOW, protect: new Set([f]) });
    expect(fs.existsSync(f)).toBe(true);
  });

  it('age: older than 7 days goes, younger stays', () => {
    const old = mk('job-a-1.log', 7 * 86_400_000 + 60_000);
    const young = mk('job-b-1.log', 7 * 86_400_000 - 60_000);
    pruneAgyRunLogs(path.dirname(old), { nowMs: NOW });
    expect(fs.existsSync(old)).toBe(false);
    expect(fs.existsSync(young)).toBe(true);
  });

  it('probe logs keep their own ring of the newest 5', () => {
    const probes = Array.from({ length: 7 }, (_, i) => mk(`probe-p-${i}.log`, (7 - i) * 60_000));
    const job = mk('job-keep-1.log', 10 * 60_000);
    pruneAgyRunLogs(path.dirname(job), { nowMs: NOW });
    expect(probes.filter((p) => fs.existsSync(p))).toEqual(probes.slice(2));
    expect(fs.existsSync(job)).toBe(true);
  });

  it('size ceiling: oldest finished logs go first until the slot fits', () => {
    const a = mk('job-a-1.log', 3 * 60_000, 100);
    const b = mk('job-b-1.log', 2 * 60_000, 100);
    const c = mk('job-c-1.log', 1 * 60_000, 100);
    pruneAgyRunLogs(path.dirname(a), { nowMs: NOW, ceilingBytes: 250 });
    expect([fs.existsSync(a), fs.existsSync(b), fs.existsSync(c)]).toEqual([false, true, true]);
  });

  it('identity lines are read from the first 64 KB only', () => {
    const f = mk('probe-id-1.log', 0, 0);
    fs.writeFileSync(f, `${'x'.repeat(AGY_LOG_IDENTITY_HEAD_BYTES)}\napplyAuthResult: email=late@example.com\n`);
    expect(readAgyLogHead(f)).not.toContain('applyAuthResult');
    fs.writeFileSync(f, 'applyAuthResult: email=early@example.com\n');
    expect(readAgyLogHead(f)).toContain('applyAuthResult');
    expect(readAgyLogHead(path.join(root, 'missing.log'))).toBe('');
  });
});

describe('D1: two homes per slot', () => {
  it('purpose maps review → toolless, work (default) → tools; the slot folder is shared', () => {
    expect(path.basename(resolveAgyHome('echo', 2, 'review'))).toBe('toolless');
    expect(path.basename(resolveAgyHome('echo', 2))).toBe('tools');
    expect(agySlotFolderOf(resolveAgyHome('echo', 2, 'review'))).toBe(agySlotFolderOf(resolveAgyHome('echo', 2, 'work')));
    expect(agyHomeForPurpose('/a/antigravity-cli-3/toolless', 'work')).toBe('/a/antigravity-cli-3/tools');
    // A home outside the slot layout is returned unchanged.
    expect(agyHomeForPurpose('/somewhere/else', 'work')).toBe('/somewhere/else');
  });

  it('splitAgyRowsByWorkLogin refuses rows whose WORK home has no login and calls the self-heal hook', () => {
    const rows = [
      { id: 'agy-1', framework: 'antigravity-cli', configHome: '/s/antigravity-cli-1/toolless' },
      { id: 'agy-2', framework: 'antigravity-cli', configHome: '/s/antigravity-cli-2/toolless' },
    ] as unknown as SubscriptionAccount[];
    const healed: string[] = [];
    const r = splitAgyRowsByWorkLogin(rows, (h) => h === '/s/antigravity-cli-1/tools', (id, home) => healed.push(`${id}:${home}`));
    expect(r.usableRows.map((a) => a.id)).toEqual(['agy-1']);
    expect(r.notSignedIn).toEqual(['agy-2']);
    expect(healed).toEqual(['agy-2:/s/antigravity-cli-2/tools']);
  });
});

describe('D57: the work-home MCP writer', () => {
  const home = () => path.join(root, 'antigravity-cli-1', 'tools');
  const servers = {
    threadline: { command: 'node', args: ['/x/mcp-stdio-entry.js'] },
    playwright: { command: 'npx', args: ['-y', '@playwright/mcp@latest'] },
  };

  it('converts Claude-format entries; SSE is refused', () => {
    expect(toAgyMcpServer({ type: 'stdio', command: 'node', args: ['a'] })).toEqual({ command: 'node', args: ['a'] });
    expect(toAgyMcpServer({ type: 'http', url: 'https://x/mcp' })).toMatchObject({ url: 'https://x/mcp' });
    expect(toAgyMcpServer({ type: 'sse', url: 'https://x/sse' })).toBeNull();
  });

  it('reads exactly threadline + playwright from the agent\'s .mcp.json', () => {
    const projectDir = path.join(root, 'proj');
    fs.mkdirSync(projectDir);
    fs.writeFileSync(path.join(projectDir, '.mcp.json'), JSON.stringify({ mcpServers: { ...servers, other: { command: 'x' } } }));
    expect(Object.keys(instarMcpServersForAgy({ projectDir })).sort()).toEqual(['playwright', 'threadline']);
  });

  it('writes Instar\'s set, marks it in the sidecar, is idempotent, 0600 in 0700', () => {
    expect(writeAgyWorkHomeMcpConfig(home(), servers).state).toBe('written');
    expect(writeAgyWorkHomeMcpConfig(home(), servers).state).toBe('unchanged');
    expect(readAgyHomeMcpServers(home())).toEqual(servers);
    expect(fs.statSync(agyMcpConfigPath(home())).mode & 0o777).toBe(0o600);
    expect(fs.statSync(path.dirname(agyMcpConfigPath(home()))).mode & 0o777).toBe(0o700);
    expect(fs.existsSync(agyManagedMcpSidecarPath(home()))).toBe(true);
    expect(agyWorkHomeHasInstarSet(home(), servers)).toBe(true);
  });

  it('leaves every entry it did not write alone; rewrites its own; drops a retired one only if unchanged', () => {
    writeAgyWorkHomeMcpConfig(home(), { ...servers, retired: { command: 'old' } });
    const file = agyMcpConfigPath(home());
    const cur = JSON.parse(fs.readFileSync(file, 'utf8'));
    cur.mcpServers.mine = { command: 'person-added' };
    fs.writeFileSync(file, JSON.stringify(cur));
    const next = { ...servers, threadline: { command: 'node', args: ['/y/new-entry.js'] } };
    expect(writeAgyWorkHomeMcpConfig(home(), next).state).toBe('written');
    const after = readAgyHomeMcpServers(home())!;
    expect(after.mine).toEqual({ command: 'person-added' });
    expect(after.threadline).toEqual(next.threadline);
    expect(after.retired).toBeUndefined();
    expect(agyWorkHomeHasInstarSet(home(), next)).toBe(true);
    expect(agyWorkHomeHasInstarSet(home(), servers)).toBe(false);
  });

  it("agy's own zero-byte first-run file counts as no servers: the set is written and neither gate reports drift", () => {
    fs.mkdirSync(path.dirname(agyMcpConfigPath(home())), { recursive: true });
    fs.writeFileSync(agyMcpConfigPath(home()), '');
    expect(readAgyHomeMcpServers(home())).toEqual({});
    expect(agyHomeHasNoMcp(home())).toBe(true);
    expect(writeAgyWorkHomeMcpConfig(home(), servers).state).toBe('written');
    expect(agyWorkHomeHasInstarSet(home(), servers)).toBe(true);
  });

  it('a file that is not strict JSON is never overwritten', () => {
    fs.mkdirSync(path.dirname(agyMcpConfigPath(home())), { recursive: true });
    fs.writeFileSync(agyMcpConfigPath(home()), '{ broken');
    expect(() => writeAgyWorkHomeMcpConfig(home(), servers)).toThrow(/not strict JSON/);
    expect(fs.readFileSync(agyMcpConfigPath(home()), 'utf8')).toBe('{ broken');
  });

  it('refresh (boot + update path): skips homes not on this machine, reports failures, never throws', () => {
    const projectDir = path.join(root, 'proj');
    fs.mkdirSync(projectDir);
    fs.writeFileSync(path.join(projectDir, '.mcp.json'), JSON.stringify({ mcpServers: servers }));
    fs.mkdirSync(home(), { recursive: true });
    const out = refreshAgyWorkHomesMcp({ workHomes: [home(), path.join(root, 'absent', 'tools')], projectDir });
    expect(out.map((o) => o.state)).toEqual(['written', 'skipped']);
  });

  it('D69: writes run under the per-home mutex; a busy live lock refuses, a stale/dead one is broken', () => {
    const lock = agyHomeMcpLockPath(home());
    fs.mkdirSync(lock, { recursive: true });
    fs.writeFileSync(path.join(lock, 'owner'), `${process.pid} ${Date.now()}`);
    expect(() => withAgyHomeMcpLock(home(), () => 1, { waitMs: 50 })).toThrow(/agy-home-mcp-busy/);
    fs.writeFileSync(path.join(lock, 'owner'), `${2 ** 30} ${Date.now()}`); // owner process gone
    expect(withAgyHomeMcpLock(home(), () => 'ran', { waitMs: 50 })).toBe('ran');
    expect(fs.existsSync(lock)).toBe(false);
    fs.mkdirSync(lock, { recursive: true });
    fs.writeFileSync(path.join(lock, 'owner'), `${process.pid} ${Date.now() - 120_000}`); // older than the stale bound
    expect(writeAgyWorkHomeMcpConfig(home(), servers).state).toBe('written');
  });

  it('a review (toolless) home with no MCP config counts as clean', () => {
    expect(agyHomeHasNoMcp(path.join(root, 'antigravity-cli-1', 'toolless'))).toBe(true);
  });
});

describe('conversation ids: strict UUID, files inside the home', () => {
  it('both sides of the boundary', () => {
    const h = path.join(root, 'tools');
    expect(agyConversationPathsContained(h, ID)).toBe(true);
    expect(agyConversationPathsContained(h, ID.toUpperCase())).toBe(false);
    expect(agyConversationPathsContained(h, `${ID}/../../x`)).toBe(false);
    expect(agyConversationPathsContained(h, '../antigravity-oauth-token')).toBe(false);
    expect(agyConversationPathsContained(h, ` ${ID}`)).toBe(false);
    expect(agyConversationPathsContained(h, null)).toBe(false);
  });
});

describe('D8: explicit fallback only, capacity wait otherwise', () => {
  it('absent or empty enabledFrameworks → no fallback; listed and usable → the first in order', () => {
    expect(agyExplicitFallback({})).toBeNull();
    expect(agyExplicitFallback({ enabledFrameworks: [] })).toBeNull();
    expect(agyExplicitFallback({ enabledFrameworks: ['antigravity-cli'] })).toBeNull();
    expect(agyExplicitFallback({ enabledFrameworks: ['antigravity-cli', 'codex-cli'] })).toBe('codex-cli');
    expect(agyExplicitFallback({ enabledFrameworks: ['claude-code', 'codex-cli'], fallbackUsable: (f) => f !== 'claude-code' })).toBe('codex-cli');
  });

  it('earliest reset across the refused accounts', () => {
    const gate = new AntigravityQuotaGate();
    gate.markWalled('a', NOW + 3_600_000, NOW);
    gate.markWalled('b', NOW + 1_800_000, NOW);
    expect(agyEarliestResetMs(gate, ['a', 'b'], NOW, null)).toBe(NOW + 1_800_000);
    expect(agyEarliestResetMs(gate, [], NOW, null)).toBeNull();
  });

  it('interactive: a capacity refusal (never a failure) with one plain notice naming the reset', () => {
    const err = new AgyCapacityWaitError('agy-1=walled', NOW + 3_600_000, agyCapacityWaitNotice(NOW + 3_600_000, NOW, 'UTC'));
    expect((err as { code?: string }).code).toBe('session-capacity-refused');
    expect(err.message).toMatch(/^antigravity-accounts-walled/);
    expect(err.notice).toContain('6:00');
    expect(err.notice).toContain("You don't need to do anything");
    expect(agyCapacityWaitNotice(null, NOW)).toContain('as soon as the first one resets');
  });

  it('job: a named refusal the scheduler books under catchUpPolicy', () => {
    const err = new AgyJobWalledError('agy-1=walled', null);
    expect(err.code).toBe('antigravity-accounts-walled');
    expect(err.message).toContain('catch-up policy');
  });
});

describe('D10 renewal cadence', () => {
  it('due at one hour, not before', () => {
    expect(agyRenewalDue(NOW, NOW + AGY_SESSION_RENEW_MS - 1)).toBe(false);
    expect(agyRenewalDue(NOW, NOW + AGY_SESSION_RENEW_MS)).toBe(true);
  });
});

describe('D15/D48: withdrawn model pins', () => {
  it('a withdrawn pin runs on the default model; an offered or unknown one keeps it', () => {
    expect(resolveAgySpawnModel('gemini-old', () => true)).toEqual({ model: undefined, withdrawn: 'gemini-old' });
    expect(resolveAgySpawnModel('gemini-new', () => false)).toEqual({ model: 'gemini-new', withdrawn: null });
    expect(resolveAgySpawnModel('gemini-new', () => null)).toEqual({ model: 'gemini-new', withdrawn: null });
    expect(resolveAgySpawnModel(null)).toEqual({ model: undefined, withdrawn: null });
  });

  it('the notice goes once per pin + model id — across restarts — and again for a different pin or model', () => {
    const file = path.join(root, 'state', 'agy-notices-once.json');
    const k = agyWithdrawnNoticeKey('topic:telegram:7', 'gemini-old');
    expect(agyNoticeOnce(file, k)).toBe(true);
    expect(agyNoticeOnce(file, k)).toBe(false);
    expect(agyNoticeOnce(file, k)).toBe(false); // every later run: silent
    expect(agyNoticeOnce(file, agyWithdrawnNoticeKey('topic:telegram:8', 'gemini-old'))).toBe(true);
    expect(agyNoticeOnce(file, agyWithdrawnNoticeKey('topic:telegram:7', 'gemini-older'))).toBe(true);
  });
});
