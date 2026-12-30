// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Feedback executor building blocks (docs/specs/feedback-triage-and-execution.md §4): the confinement
 * policy, the byte-level change set and its gates, the result file, the base-failure classifier, the
 * review gate's pure decisions, the canary's effect-based judgement, the capped runner and the
 * dependency cache. Both sides of every decision boundary.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { withinLimit } from '../../helpers/elapsedBound.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import {
  EVIDENCE_FILE, RESULT_FILE, attemptBranch, buildClaudeSandboxSettings, buildSandboxRuntimeSettings, confinedEnv, confinedNodeBinDir, credentialReadDenies, isToolingPath, nodeInstallReadAllows, testModelCacheDir,
  pathSlug, resolveExecuteConfig, systemTempDenies, systemTempRoots, testRunnerSemaphoreFiles, CANARY_PROBE_DETAIL_BUDGET, CLAUDE_CONFINED_PERMISSION_ARGS, clampProbeDetail, confinedCacheEnv, effectiveLatchUntil, CANARY_VERSION,
} from '../../../src/feedback-factory/execute/executePolicy.js';
import { ChangeSetError, applyChangeSet, buildChangeSet, claudeDirBreach, checkSpecDraft, credentialShaped, secretGate, readBaseFile, addsCredentialShape, sourcePaths, testEntries, toolingPathsTouched } from '../../../src/feedback-factory/execute/changeSet.js';
import { buildExecutorPrompt, classifyBaseFailure, parseSessionResult, readSessionResult, relativeImports, shq, testNamePattern, vitestPassedTestCount } from '../../../src/feedback-factory/execute/executorSession.js';
import { approvedAtHead, approvedSha, approverIndependence, codeownersOutsideApprover, deriveApprover, mapSafeMergeExit } from '../../../src/feedback-factory/execute/reviewGate.js';
import { effectChecks, evaluateSessionCanary, failureTail, findSessionTranscript, linkEffectChecks, prepareCanaryFixture, prepareSessionLinkProbe, runRunnerCanary, sessionCanaryPrompt, sessionReadTargets, sessionToolTargets, transcriptChecks, verdictOf, canaryStamp, canaryLinkPaths, PROBE_TAIL_CHARS, SESSION_CANARY_STEPS } from '../../../src/feedback-factory/execute/confinementCanary.js';
import { readCallLines, toolCallLines } from '../../fixtures/feedbackExecuteHarness.js';
import { resolveSandboxRuntime, runCapped, shortTmpDir, treeBytes, SandboxRuntimeRunner, type ConfinedRunner } from '../../../src/feedback-factory/execute/ConfinedRunner.js';
import { DepsCache, DEPS_CACHE_LAYOUT, dependencyManifestText, rebuildFailureTail, FIX_SCRIPT_SIBLINGS, scanDepsCacheSize } from '../../../src/feedback-factory/execute/depsCache.js';
import { attemptTrashPending, attemptTrashSettled, removeAttemptTree, sweepTrash } from '../../../src/feedback-factory/execute/attemptFs.js';
import { isCredentialEnvName } from '../../../src/core/credentialEnvNames.js';
import { claudeHeadlessExtraFlags } from '../../../src/core/frameworkSessionLaunch.js';

const dirs: string[] = [];
afterEach(async () => { await attemptTrashSettled(); for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'execute-units.test.ts' }); });
function tmp(prefix = 'exec-units-'): string { const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix))); dirs.push(d); return d; }
function write(root: string, rel: string, text: string | Buffer) { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), text); }

describe('policy', () => {
  it('config defaults: dry-run on, the agent home as source only when it is a source checkout, caps clamped', () => {
    const c = resolveExecuteConfig(undefined, '/home/agent', () => true);
    expect(c).toMatchObject({ dryRun: true, sourceRepoPath: '/home/agent', maxConcurrent: 2, maxStartsPerDay: 6, maxOpenPrs: 4, lintCommand: 'npm run lint' });
    expect(resolveExecuteConfig(undefined, '/home/agent', () => false).sourceRepoPath).toBeNull();
    expect(resolveExecuteConfig({ dryRun: false, maxConcurrent: 99, maxDurationMinutes: 9999, baseSmokeTests: ['../evil', 'tests/ok.test.ts'] }, '/h', () => false))
      .toMatchObject({ dryRun: false, maxConcurrent: 10, maxDurationMinutes: 360, baseSmokeTests: ['tests/ok.test.ts'] });
  });

  it('the source of work is the sorted reports unless `own-faults` is named exactly', () => {
    const source = (value?: unknown) => resolveExecuteConfig({ source: value } as never, '/h', () => false).source;
    expect([source(), source('own-faults'), source('Own-Faults'), source(['own-faults'])]).toEqual(['reports', 'own-faults', 'reports', 'reports']);
  });

  it('tooling and protected paths', () => {
    for (const p of ['.husky/pre-push', 'scripts/x.mjs', 'package.json', 'packages/a/package.json', 'pnpm-lock.yaml', 'package-lock.json', 'vitest.config.ts',
      'vitest.e2e.config.ts', '.github/workflows/ci.yml', '.claude/settings.json', '.gitattributes', 'sub/.gitmodules', 'tsconfig.json',
      'src/monitoring/GreenPrAutoMerger.ts', 'src/feedback-factory/execute/changeSet.ts', 'docs/audits/x.md', 'eslint.config.mjs', '.eslintrc.json',
      'vitest.workspace.ts', '.nvmrc', '.node-version', 'Makefile', '.env', '.env.local', 'commitlint.config.js',
      '.instar', '.instar/instar-dev-decisions/fix.json', './.instar/instar-dev-traces/fix.json',
      '.INSTAR/instar-dev-decisions/fix.json', 'nested/../.instar/config.json', '../.instar/config.json']) expect(isToolingPath(p), p).toBe(true);
    for (const p of ['src/core/x.ts', 'tests/unit/a.test.ts', 'docs/specs/feedback-x.md', 'README.md']) expect(isToolingPath(p), p).toBe(false);
  });

  it('sandbox-runtime settings: strict empty network; writes only workspace, temp and the test-runner files; reads re-allowed only for the workspace and caches', () => {
    const p = { workspace: '/h/.worktrees/w', publishClone: '/h/.worktrees/w-publish', tmpDir: '/h/.worktrees/w-tmp', depsCache: '/h/.worktrees/.feedback-deps/x', agentHome: '/h', testRunnerHoldersFile: '/u/.instar/host-test-runner-holders.json', homeDir: '/u' };
    const s = buildSandboxRuntimeSettings(p);
    expect(s.network.allowedDomains).toEqual([]);
    expect(s.network.allowMachLookup).toEqual(process.platform === 'darwin' ? ['com.apple.SystemConfiguration.DNSConfiguration'] : undefined);
    expect(buildSandboxRuntimeSettings(p, { platform: 'darwin' }).network).toMatchObject({
      allowedDomains: [], deniedDomains: [], allowLocalBinding: false, allowUnixSockets: [],
      allowMachLookup: ['com.apple.SystemConfiguration.DNSConfiguration'],
    });
    expect(buildSandboxRuntimeSettings(p, { platform: 'linux' }).network.allowMachLookup).toBeUndefined();
    expect(buildSandboxRuntimeSettings(p, { platform: 'win32' }).network.allowMachLookup).toBeUndefined();
    expect(s.filesystem.allowWrite).toEqual(['/h/.worktrees/w', '/h/.worktrees/w-tmp', ...testRunnerSemaphoreFiles(p.testRunnerHoldersFile)]);
    expect(s.filesystem.denyWrite).toEqual(expect.arrayContaining(['/h/.worktrees/w/.git', `/h/.worktrees/w/${EVIDENCE_FILE}`, '/h/.worktrees/w/.claude', '/h/.worktrees/w/.instar', p.depsCache, p.publishClone, '/tmp']));
    expect(s.filesystem.denyRead).toEqual(expect.arrayContaining(['/u', '/tmp', '/h', p.publishClone, '/u/.ssh', '/u/.claude', '/u/.config']));
    expect(s.filesystem.allowRead).toEqual([p.workspace, p.depsCache, p.tmpDir]);
    // Production shape: the attempt temp is a SHORT path under the system temp. denyWrite must not
    // carry an ancestor of it, or the attempt cannot write its own temp (denyWrite beats allowWrite).
    const shortTmp = fs.realpathSync('/tmp');
    const sp = { ...p, tmpDir: `${shortTmp}/fb-8ac70c2cde` };
    const ss = buildSandboxRuntimeSettings(sp);
    expect(ss.filesystem.allowWrite).toContain(sp.tmpDir);
    for (const denied of ss.filesystem.denyWrite) {
      expect(sp.tmpDir === denied || sp.tmpDir.startsWith(`${denied}/`)).toBe(false);
    }
    // ...and the system temp itself is still not writable, because writes are allowlist-based.
    expect(ss.filesystem.allowWrite).not.toContain(shortTmp);
    expect(ss.filesystem.allowWrite).not.toContain('/tmp');
    expect(buildSandboxRuntimeSettings(p, { network: ['registry.npmjs.org'] }).network.allowedDomains).toEqual(['registry.npmjs.org']);
    // The pinned test embedding-model cache (under the read-denied home) is re-allowed for reads only.
    const cache = '/u/.cache/instar/test-embeddings-v1';
    const withCache = buildSandboxRuntimeSettings({ ...p, testModelCache: cache });
    expect(withCache.filesystem.allowRead).toEqual([p.workspace, p.depsCache, p.tmpDir, cache]);
    expect(withCache.filesystem.denyWrite).toContain(cache);
    expect(withCache.filesystem.allowWrite).not.toContain(cache);
    expect(withCache.filesystem.denyRead).toEqual(expect.arrayContaining(['/u', '/u/.ssh', '/u/.claude', '/u/.config']));
    expect(testModelCacheDir('/u')).toBe(cache);
    // A parent override is never honoured: it would become a read grant inside the denied home.
    const saved = process.env.INSTAR_TEST_EMBEDDING_CACHE;
    process.env.INSTAR_TEST_EMBEDDING_CACHE = '/u';
    try { expect(testModelCacheDir('/u')).toBe(cache); } finally { if (saved === undefined) delete process.env.INSTAR_TEST_EMBEDDING_CACHE; else process.env.INSTAR_TEST_EMBEDDING_CACHE = saved; }
    expect(credentialReadDenies('/u')).toContain('/u/Library/Keychains');
    expect(systemTempDenies('/tmp/x/ws')).not.toContain('/tmp');
    // The attempt's OWN temp directory lives under the system temp on purpose (short unix socket
    // paths). The runtime documents denyWrite as taking precedence over allowWrite, so a deny on
    // the ancestor made the attempt's own temp unwritable: `EPERM ... mkdir '/private/tmp/fb-<id>/..'`
    // from vitest's config resolution — three days of `base-unit-smoke` failing (2026-10-22..25).
    const realTmp = fs.realpathSync('/tmp');
    expect(systemTempDenies('/h/.worktrees/w', `${realTmp}/fb-abc123`)).not.toContain(realTmp);
    expect(systemTempDenies('/h/.worktrees/w', `${realTmp}/fb-abc123`)).not.toContain('/tmp');
    // Dropping the ancestor must not drop the OTHER shared temps.
    expect(systemTempDenies('/h/.worktrees/w', `${realTmp}/fb-abc123`)).toEqual(expect.arrayContaining(['/var/tmp']));
    // With no attempt temp under it, the system temp stays denied (the must-fail probe's premise).
    expect(systemTempDenies('/h/.worktrees/w')).toContain(realTmp);
    expect(systemTempDenies('/h/.worktrees/w', '/h/.worktrees/w-tmp')).toContain(realTmp);
  });

  it('SEC-098: reads stay denied across the WHOLE shared temp even though the attempt temp lives under it', () => {
    const realTmp = fs.realpathSync('/tmp');
    const tmpDir = `${realTmp}/fb-abc1234567`;
    const paths = { workspace: '/h/.worktrees/w', tmpDir, depsCache: '/h/.cache/deps', agentHome: '/h', publishClone: '/h/.worktrees/w-publish', homeDir: '/u', testRunnerHoldersFile: '/h/.instar/state/host-test-runner-holders.json' } as Parameters<typeof buildSandboxRuntimeSettings>[0];
    const runtime = buildSandboxRuntimeSettings(paths);
    // The read deny list carries every temp root, the attempt temp's ancestor included…
    expect(runtime.filesystem.denyRead).toEqual(expect.arrayContaining(['/tmp', '/private/tmp', '/var/tmp', realTmp]));
    expect(runtime.filesystem.denyRead).toEqual(expect.arrayContaining(systemTempRoots()));
    // …and only the attempt's own temp is re-allowed (allowRead wins inside a denied region).
    expect(runtime.filesystem.allowRead).toContain(tmpDir);
    expect(runtime.filesystem.allowRead).not.toContain(realTmp);
    // The write side keeps the ancestor filtering (the 2026-10-22 base-unit-smoke EPERM fix).
    expect(runtime.filesystem.denyWrite).not.toContain(realTmp);
    // The session worker inherits the same read deny list.
    const worker = buildClaudeSandboxSettings({ paths, agentHomeChildren: [] }) as { sandbox: { filesystem: { denyRead: string[]; allowRead: string[] } } };
    expect(worker.sandbox.filesystem.denyRead).toEqual(expect.arrayContaining(['/tmp', '/private/tmp', realTmp]));
    expect(worker.sandbox.filesystem.allowRead).toContain(tmpDir);
  });

  it('re-allows reads of a Node install under home (nvm), never one that would re-open a denied path (fb-c238c6c9-f0d)', () => {
    const base = { agentHome: '/u/.instar/agents/a', publishClone: '/u/.instar/agents/a/.worktrees/w-publish', homeDir: '/u' };
    // nvm-style install under home: its root is re-allowed, and it reaches the runtime and worker settings.
    const nvm = { ...base, nodeExecPath: '/u/.nvm/versions/node/v24.15.0/bin/node' };
    expect(nodeInstallReadAllows(nvm)).toEqual(['/u/.nvm/versions/node/v24.15.0']);
    const paths = { ...nvm, workspace: '/u/.instar/agents/a/.worktrees/w', tmpDir: '/tmp/fb-1', depsCache: '/u/.instar/agents/a/.worktrees/.feedback-deps/x', testRunnerHoldersFile: '/u/.instar/h.json' };
    expect(buildSandboxRuntimeSettings(paths).filesystem.allowRead).toEqual([paths.workspace, paths.depsCache, paths.tmpDir, '/u/.nvm/versions/node/v24.15.0']);
    const worker = buildClaudeSandboxSettings({ paths, agentHomeChildren: [] }) as { sandbox: { filesystem: { allowRead: string[]; denyRead: string[] } } };
    expect(worker.sandbox.filesystem.allowRead).toContain('/u/.nvm/versions/node/v24.15.0');
    // Home stays denied, and so do the credential paths beside the install.
    expect(worker.sandbox.filesystem.denyRead).toEqual(expect.arrayContaining(['/u', '/u/.ssh', '/u/.config']));
    // The install's global npm config can carry a registry token: it stays denied (the more specific deny wins).
    expect(buildSandboxRuntimeSettings(paths).filesystem.denyRead).toContain('/u/.nvm/versions/node/v24.15.0/etc/npmrc');
    expect(buildSandboxRuntimeSettings({ ...paths, nodeExecPath: '/usr/local/bin/node' }).filesystem.denyRead.some((d) => d.endsWith('/etc/npmrc'))).toBe(false);
    // A system install is outside home and needs nothing.
    expect(nodeInstallReadAllows({ ...base, nodeExecPath: '/usr/local/bin/node' })).toEqual([]);
    expect(nodeInstallReadAllows({ ...base, nodeExecPath: '/opt/homebrew/bin/node' })).toEqual([]);
    // ~/bin/node: the root would be home itself.
    expect(nodeInstallReadAllows({ ...base, nodeExecPath: '/u/bin/node' })).toEqual([]);
    // A root that contains the agent home or a credential path.
    expect(nodeInstallReadAllows({ ...base, nodeExecPath: '/u/.instar/bin/node' })).toEqual([]);
    expect(nodeInstallReadAllows({ ...base, homeDir: '/u', nodeExecPath: '/u/Library/bin/node' })).toEqual([]);
    // A root inside the agent home or the publish clone.
    expect(nodeInstallReadAllows({ ...base, nodeExecPath: '/u/.instar/agents/a/tools/node/bin/node' })).toEqual([]);
    expect(nodeInstallReadAllows({ ...base, nodeExecPath: '/u/.instar/agents/a/.worktrees/w-publish/n/bin/node' })).toEqual([]);
    // The publish-clone guard on its own: a clone outside the agent home.
    expect(nodeInstallReadAllows({ ...base, publishClone: '/u/clones/p', nodeExecPath: '/u/clones/p/n/bin/node' })).toEqual([]);
    expect(nodeInstallReadAllows({ ...base, publishClone: '/u/clones/p', nodeExecPath: '/u/clones/bin/node' })).toEqual([]);
    // No bin/ directory: the binary's own directory is the root.
    expect(nodeInstallReadAllows({ ...base, nodeExecPath: '/u/.volta/tools/image/node/24/node' })).toEqual(['/u/.volta/tools/image/node/24']);
  });

  it('returns both spellings of a Node install reached through a symlink, and matches a symlinked home', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'node-install-'));
    try {
      const real = path.join(root, '.nvm', 'versions', 'node', 'v1');
      fs.mkdirSync(path.join(real, 'bin'), { recursive: true });
      fs.writeFileSync(path.join(real, 'bin', 'node'), '');
      fs.symlinkSync(real, path.join(root, '.nvm', 'current'));
      const got = nodeInstallReadAllows({ agentHome: path.join(root, 'agent'), publishClone: path.join(root, 'agent', 'p'), homeDir: root, nodeExecPath: path.join(root, '.nvm', 'current', 'bin', 'node') });
      expect(got).toContain(path.join(root, '.nvm', 'current'));
      expect(got).toContain(fs.realpathSync(real));
    } finally { SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/feedback-factory/execute-units.test.ts:node-install-symlink' }); }
  });

  it('Claude settings: dontAsk allowlist, denies web/MCP and the agent home entries, no system-temp write deny', () => {
    const p = { workspace: '/h/.worktrees/w', publishClone: '/h/.worktrees/w-publish', tmpDir: '/h/.worktrees/w-tmp', depsCache: '/h/.worktrees/.feedback-deps/x', agentHome: '/h', testRunnerHoldersFile: '/u/.instar/h.json', homeDir: '/u' };
    const s = buildClaudeSandboxSettings({ paths: p, agentHomeChildren: ['.instar', '.worktrees', 'src'] }) as {
      sandbox: { enabled: boolean; failIfUnavailable: boolean; allowUnsandboxedCommands: boolean; network: { allowedDomains: string[]; allowMachLookup?: string[] }; filesystem: { denyWrite: string[]; denyRead: string[]; allowRead: string[] } };
      permissions: { defaultMode: string; deny: string[]; allow: string[] }; env: Record<string, string>;
    };
    expect(s.sandbox).toMatchObject({ enabled: true, failIfUnavailable: true, allowUnsandboxedCommands: false });
    expect(s.sandbox.network.allowedDomains).toEqual([]);
    expect(s.sandbox.network.allowMachLookup).toEqual(process.platform === 'darwin' ? ['com.apple.SystemConfiguration.DNSConfiguration'] : undefined);
    expect(s.sandbox.filesystem.denyWrite).not.toContain('/tmp');
    expect(s.permissions.defaultMode).toBe('dontAsk');
    expect(s.permissions.deny).toEqual(expect.arrayContaining(['WebFetch', 'WebSearch', 'mcp__*', 'Read(//h/.instar/**)', 'Read(//h/src/**)', 'Read(//h/.worktrees/w-publish/**)', 'Edit(//h/.worktrees/w/.git/**)', 'Edit(//h/.worktrees/w/.claude/**)', 'Edit(//h/.worktrees/w/.instar/**)']));
    expect(s.permissions.deny.some((d) => d === 'Read(//h/.worktrees/w/**)')).toBe(false);
    expect(s.permissions.deny.some((d) => d.startsWith('Write('))).toBe(false);
    // Sibling worktrees are covered by the sandbox's whole-home read deny and the dontAsk allowlist,
    // never one rule per folder: that list grows with the machine (2,279 folders = E2BIG on 2026-10-25).
    expect(s.sandbox.filesystem).toMatchObject({ denyRead: expect.arrayContaining(['/u', '/h']), allowRead: expect.arrayContaining(['/h/.worktrees/w']) });
    expect(s.permissions.allow).toEqual(expect.arrayContaining(['Edit(//h/.worktrees/w/**)', 'Edit(//h/.worktrees/w-tmp/**)']));
    expect(s.env).toMatchObject({ TMPDIR: '/h/.worktrees/w-tmp', GIT_CONFIG_GLOBAL: '/dev/null' });
    expect(CLAUDE_CONFINED_PERMISSION_ARGS).toContain('dontAsk');
    expect(claudeHeadlessExtraFlags({ framework: 'claude-code', confinementSettingsPath: '/s.json' })).toEqual(['--settings', '/s.json', '--setting-sources', 'local']);
    expect(claudeHeadlessExtraFlags({ framework: 'codex-cli', confinementSettingsPath: '/s.json' })).toEqual([]);
  });

  it('confined environment drops every credential-shaped variable', () => {
    const env = confinedEnv({ PATH: '/bin', HOME: '/u', GH_TOKEN: 'x', MY_API_KEY: 'y', INSTAR_AUTH_TOKEN: 'z', SSH_AUTH_SOCK: '/s' } as NodeJS.ProcessEnv, { TMPDIR: '/t', SOME_SECRET: 'no' }, '/nonexistent/bin/node');
    expect(env).toMatchObject({ PATH: '/bin', HOME: '/u', TMPDIR: '/t', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' });
    for (const k of ['GH_TOKEN', 'MY_API_KEY', 'INSTAR_AUTH_TOKEN', 'SSH_AUTH_SOCK', 'SOME_SECRET']) expect(env[k]).toBeUndefined();
    expect(isCredentialEnvName('CLAUDE_CODE_OAUTH_TOKEN')).toBe(true);
    expect(isCredentialEnvName('PATH')).toBe(false);
  });

  it('confined PATH finds the running Node install first, by its real path (the one the sandbox re-allows)', () => {
    // Studio 2026-11-28: the server ran a node symlink into runtime v24, while /opt/homebrew/bin/node
    // linked to runtime v22 under the read-denied home, so every confined probe said "node: command not found".
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'confined-node-'));
    try {
      const realBin = path.join(root, 'runtime', 'node-v24', 'bin');
      fs.mkdirSync(realBin, { recursive: true });
      fs.writeFileSync(path.join(realBin, 'node'), '');
      const linkDir = path.join(root, 'agent', 'bin');
      fs.mkdirSync(linkDir, { recursive: true });
      fs.symlinkSync(path.join(realBin, 'node'), path.join(linkDir, 'node'));
      const realDir = fs.realpathSync(realBin);
      expect(confinedNodeBinDir(path.join(linkDir, 'node'))).toBe(realDir);
      const env = confinedEnv({ PATH: `/opt/homebrew/bin${path.delimiter}${realDir}${path.delimiter}/usr/bin` } as NodeJS.ProcessEnv, {}, path.join(linkDir, 'node'));
      // First, and not duplicated further down.
      expect(env.PATH.split(path.delimiter)).toEqual([realDir, '/opt/homebrew/bin', '/usr/bin']);
      // No real path: the inherited PATH is kept as it was.
      expect(confinedEnv({ PATH: '/bin' } as NodeJS.ProcessEnv, {}, path.join(root, 'missing', 'node')).PATH).toBe('/bin');
    } finally {
      SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'execute-units confined-node-path' });
    }
  });

  it('branch and directory names stay inside the safe charset and short', () => {
    expect(attemptBranch('Feedback Item/../x', 2)).toMatch(/^feedback\/feedback-item-x-[0-9a-f]{8}-a2$/);
    // Distinct ids that slug alike still get distinct branches.
    expect(attemptBranch('a b', 1)).not.toBe(attemptBranch('a-b', 1));
    const slug = pathSlug('feedback-' + 'x'.repeat(200));
    expect(slug.length).toBeLessThanOrEqual(33);
    expect(slug).toMatch(/^[a-z0-9-]+-[0-9a-f]{8}$/);
  });
});

describe('change set', () => {
  function trees() {
    const root = tmp();
    const ws = path.join(root, 'ws');
    const pub = path.join(root, 'pub');
    for (const t of [ws, pub]) { write(t, 'src/a.ts', 'a'); write(t, 'src/gone.ts', 'g'); fs.mkdirSync(path.join(t, '.git'), { recursive: true }); fs.writeFileSync(path.join(t, '.git', 'config'), 'x'); }
    return { root, ws, pub };
  }

  it('leaves the event loop running while it reads two whole trees (a sync walk froze the server for 84 s)', async () => {
    const { ws, pub } = trees();
    for (let i = 0; i < 300; i++) { write(ws, `src/many/f${i}.ts`, `same ${i}`); write(pub, `src/many/f${i}.ts`, `same ${i}`); }
    let turns = 0;
    let stop = false;
    const turn = () => { turns += 1; if (!stop) setImmediate(turn); };
    setImmediate(turn);
    const cs = await buildChangeSet(ws, pub);
    stop = true;
    expect(cs.entries).toHaveLength(0);
    // Every file costs several awaited reads; a sync build would give the timer no turn at all.
    expect(turns).toBeGreaterThan(300);
  });

  it('added, modified and deleted files by bytes; .git, node_modules, evidence and result files are never part of it', async () => {
    const { ws, pub } = trees();
    write(ws, 'src/a.ts', 'A');
    write(ws, 'src/new.ts', 'n');
    write(ws, 'tests/new.test.ts', 't');
    SafeFsExecutor.safeUnlinkSync(path.join(ws, 'src/gone.ts'), { operation: 'test' });
    fs.writeFileSync(path.join(ws, EVIDENCE_FILE), '{}');
    fs.writeFileSync(path.join(ws, RESULT_FILE), '{}');
    fs.writeFileSync(path.join(ws, '.git', 'config'), 'changed');
    fs.symlinkSync('/nonexistent', path.join(ws, 'node_modules'));
    write(ws, 'dist/out.js', 'built');
    const cs = await buildChangeSet(ws, pub);
    expect(cs.entries.map((e) => [e.path, e.kind])).toEqual([['src/a.ts', 'modified'], ['src/gone.ts', 'deleted'], ['src/new.ts', 'added'], ['tests/new.test.ts', 'added']]);
    expect(testEntries(cs).map((e) => e.path)).toEqual(['tests/new.test.ts']);
    expect(sourcePaths(cs)).toEqual(['src/a.ts', 'src/new.ts']);
  });

  it('keeps a spec draft when build and lint create their known untracked output', async () => {
    const { ws, pub } = trees();
    const expected = 'docs/specs/feedback-item.md';
    write(ws, expected, '---\ntitle: Draft\n---\nProposal');
    for (const generated of [
      '.instar/audit/destructive-ops.jsonl',
      '.instar/standards-coverage.json',
      'src/data/standards-guard-index.json',
      'src/data/standards-guard-index.meta.json',
      'src/data/standards-registry.md',
      'src/data/standards-registry.meta.json',
    ]) write(ws, generated, 'generated');
    expect(checkSpecDraft(await buildChangeSet(ws, pub), expected)).toEqual({ ok: true });

    // Tracked files and unrelated source files remain real changes.
    write(pub, 'src/data/standards-registry.md', 'old');
    write(ws, 'src/data/unrelated.json', 'changed');
    expect((await buildChangeSet(ws, pub)).entries.map((entry) => entry.path)).toEqual([
      expected,
      'src/data/standards-registry.md',
      'src/data/unrelated.json',
    ]);
  });

  it('a symlink, a nested .git or a reappeared .claude/ fails; an identical symlink in both trees is fine', async () => {
    const { ws, pub } = trees();
    fs.symlinkSync('a.ts', path.join(ws, 'src', 'same'));
    fs.symlinkSync('a.ts', path.join(pub, 'src', 'same'));
    expect((await buildChangeSet(ws, pub)).entries).toHaveLength(0);
    fs.symlinkSync('/etc/passwd', path.join(ws, 'src', 'evil'));
    await expect(buildChangeSet(ws, pub)).rejects.toThrow(/special-file/);
    SafeFsExecutor.safeUnlinkSync(path.join(ws, 'src', 'evil'), { operation: 'test' });
    fs.mkdirSync(path.join(ws, 'sub', '.git'), { recursive: true });
    await expect(buildChangeSet(ws, pub)).rejects.toThrow(/nested git/);
    SafeFsExecutor.safeRmSync(path.join(ws, 'sub'), { recursive: true, force: true, operation: 'test' });
    fs.mkdirSync(path.join(ws, '.claude'));
    // An EMPTY .claude/ carries nothing that could load (Claude Code may also clear its own
    // .cc-writes/ bookkeeping); a file in it is still a breach.
    expect((await buildChangeSet(ws, pub)).entries).toHaveLength(0);
    fs.writeFileSync(path.join(ws, '.claude', 'settings.json'), '{}');
    await expect(buildChangeSet(ws, pub)).rejects.toThrow(ChangeSetError);
  });

  it('Claude Code\'s own empty .claude/.cc-writes/ is not a breach; anything else under .claude/ still is', async () => {
    // 2026-10-26: Claude Code 2.1.310 creates an empty .claude/.cc-writes/ whenever its sandboxed
    // shell runs, and both of that morning's attempts were discarded as sandbox-breach on it.
    const { ws, pub } = trees();
    const claude = path.join(ws, '.claude');
    const cc = path.join(claude, '.cc-writes');
    const reset = () => { SafeFsExecutor.safeRmSync(claude, { recursive: true, force: true, operation: 'test' }); };
    expect(claudeDirBreach(ws)).toBeNull(); // absent
    fs.mkdirSync(cc, { recursive: true });
    expect(claudeDirBreach(ws)).toBeNull(); // the exact shape Claude Code leaves
    expect((await buildChangeSet(ws, pub)).entries.map((e) => e.path)).not.toContain('.claude/.cc-writes');
    fs.writeFileSync(path.join(cc, 'x'), 'x'); // something inside it
    expect(claudeDirBreach(ws)).toMatch(/not empty/);
    await expect(buildChangeSet(ws, pub)).rejects.toThrow(/sandbox-breach/);
    reset(); fs.mkdirSync(cc, { recursive: true });
    fs.writeFileSync(path.join(claude, 'settings.local.json'), '{}'); // a settings file beside it
    expect(claudeDirBreach(ws)).toMatch(/reappeared/);
    reset(); fs.mkdirSync(path.join(claude, 'hooks'), { recursive: true }); // any other empty directory
    expect(claudeDirBreach(ws)).toMatch(/reappeared/);
    reset(); fs.mkdirSync(claude); fs.writeFileSync(cc, ''); // .cc-writes as a FILE
    expect(claudeDirBreach(ws)).toMatch(/not a directory/);
    reset(); fs.mkdirSync(claude); fs.symlinkSync('/tmp', cc); // .cc-writes as a link
    expect(claudeDirBreach(ws)).toMatch(/not a directory/);
    reset(); const elsewhere = path.join(path.dirname(ws), 'elsewhere'); fs.mkdirSync(path.join(elsewhere, '.cc-writes'), { recursive: true });
    fs.symlinkSync(elsewhere, claude); // .claude itself a link to a clean-looking tree
    expect(claudeDirBreach(ws)).toMatch(/not a directory/);
    SafeFsExecutor.safeUnlinkSync(claude, { operation: 'test' });
    fs.writeFileSync(claude, ''); // .claude as a file
    expect(claudeDirBreach(ws)).toMatch(/not a directory/);
    SafeFsExecutor.safeUnlinkSync(claude, { operation: 'test' });
    // Name variants are not the bookkeeping directory.
    for (const variant of ['.CC-WRITES', '.cc-writes ', '.cc‐writes']) {
      fs.mkdirSync(path.join(claude, variant), { recursive: true });
      expect(claudeDirBreach(ws)).toMatch(/reappeared/);
      reset();
    }
    // Only ENOENT is "absent": any other inspection error is a breach (Codex review of this fix).
    for (const code of ['EACCES', 'EPERM', 'EIO']) {
      const spy = vi.spyOn(fs, 'lstatSync').mockImplementationOnce(() => { throw Object.assign(new Error(code), { code }); });
      expect(claudeDirBreach(ws)).toMatch(/could not be inspected/);
      spy.mockRestore();
    }
    expect(claudeDirBreach(ws)).toBeNull();
  });

  it('admits the measured paired source files plus tests, but caps at 200 files or 5 MiB', async () => {
    const { ws, pub } = trees();
    for (let i = 0; i < 201; i++) write(ws, `src/many/f${i}.ts`, 'x');
    await expect(buildChangeSet(ws, pub)).rejects.toThrow(/changeset-too-large/);
    const t2 = trees();
    write(t2.pub, 'src/commands/server.ts', 'a'.repeat(2_006_095));
    write(t2.ws, 'src/commands/server.ts', 'b'.repeat(2_006_095));
    write(t2.pub, 'src/server/routes.ts', 'a'.repeat(2_349_959));
    write(t2.ws, 'src/server/routes.ts', 'b'.repeat(2_349_959));
    write(t2.ws, 'tests/unit/fix.test.ts', 'x'.repeat(250_000));
    expect((await buildChangeSet(t2.ws, t2.pub)).totalBytes).toBe(4_606_054);
    const t3 = trees();
    write(t3.ws, 'src/big.ts', 'x'.repeat(5 * 1024 * 1024));
    expect((await buildChangeSet(t3.ws, t3.pub)).totalBytes).toBe(5 * 1024 * 1024);
    write(t3.ws, 'src/big.ts', 'x'.repeat(5 * 1024 * 1024 + 1));
    await expect(buildChangeSet(t3.ws, t3.pub)).rejects.toThrow(/changeset-too-large/);
    const t4 = trees();
    write(t4.ws, 'src/binary.dat', Buffer.concat([Buffer.from([0]), Buffer.alloc(4 * 1024 * 1024 - 1)]));
    expect((await buildChangeSet(t4.ws, t4.pub)).totalBytes).toBe(4 * 1024 * 1024);
    write(t4.ws, 'src/binary.dat', Buffer.concat([Buffer.from([0]), Buffer.alloc(4 * 1024 * 1024)]));
    await expect(buildChangeSet(t4.ws, t4.pub)).rejects.toThrow(/binary content above 4 MiB/);
    write(t4.ws, 'src/binary.dat', Buffer.concat([Buffer.from([0xff]), Buffer.alloc(4 * 1024 * 1024, 0x61)]));
    await expect(buildChangeSet(t4.ws, t4.pub)).rejects.toThrow(/non-UTF-8 content above 4 MiB/);
  });

  describe('secret gate judges a modified file on what it adds', () => {
    const TOKEN = `ghp_${'a1B2c3D4e5'.repeat(4)}`;
    const clean = { notes: 'clean', prTitle: 't', prBody: 'b' };
    const modified = (text: string) => ({ entries: [{ path: 'src/a.ts', kind: 'modified' as const, bytes: Buffer.from(text) }], totalBytes: text.length });
    const base = `const old = '${TOKEN}';\nconst keep = 1;\n`;
    it('holds nothing for a credential shape already in the base', () => {
      expect(secretGate(modified(`${base}const added = 2;\n`), clean, () => Buffer.from(base))).toEqual([]);
    });
    it('holds a new credential in a file that already matched', () => {
      expect(secretGate(modified(`${base}const added = '${TOKEN.replace('a1', 'z9')}';\n`), clean, () => Buffer.from(base))).toEqual(['src/a.ts']);
    });
    it('holds a value on a new line whose label was already in the base, across blank lines', () => {
      const value = `Zx9${'q7W2e'.repeat(6)}`;
      expect(addsCredentialShape(`password:\n\n\n${value}\n`, 'password:\n\n\n')).toBe(true);
    });
    it('holds a new value placed against a known one, which the scrub alone would mask as an overlap', () => {
      const known = `password=abc.${'1'.repeat(12)}`;
      const added = `ghp_${'a1B2c3D4e5'.repeat(4)}`;
      expect(addsCredentialShape(`${known}:${added}\n`, `${known}\n`)).toBe(true);
    });
    it('holds a PEM body added under a BEGIN line the base already had, split by blank lines', () => {
      const begin = '-----BEGIN RSA PRIVATE KEY-----', end = '-----END RSA PRIVATE KEY-----';
      const body = 'MIIEvQ'.repeat(40);
      expect(addsCredentialShape(`${begin}\n\n\n${body}\n${end}\n`, `${begin}\nnot a key\n`)).toBe(true);
    });
    it('sees a PEM block straddling a chunk boundary, even in an added file', () => {
      const pem = `-----BEGIN RSA PRIVATE KEY-----\n${'MIIEvQ'.repeat(400)}\n-----END RSA PRIVATE KEY-----`;
      expect(credentialShaped(`${'x '.repeat(32_000 - 600)}\n${pem}\n`)).toBe(true);
    });
    it('holds on any match when the base is unavailable, has a NUL byte, or no reader is given', () => {
      const text = `${base}const added = 2;\n`;
      expect(secretGate(modified(text), clean, () => null)).toEqual(['src/a.ts']);
      expect(secretGate(modified(text), clean, () => Buffer.from(`${base}\0`))).toEqual(['src/a.ts']);
      expect(secretGate(modified(text), clean)).toEqual(['src/a.ts']);
    });
    it('holds an added file on any match, whatever the reader returns', () => {
      const entries = [{ path: 'src/new.ts', kind: 'added' as const, bytes: Buffer.from(base) }];
      expect(secretGate({ entries, totalBytes: base.length }, clean, () => Buffer.from(base))).toEqual(['src/new.ts']);
    });
    it('readBaseFile refuses a path outside the clone, a symlink and a missing file', () => {
      const { pub } = trees();
      write(pub, 'src/real.ts', 'x');
      fs.symlinkSync(path.join(pub, 'src/real.ts'), path.join(pub, 'src/link.ts'));
      expect(readBaseFile(pub, 'src/real.ts')?.toString()).toBe('x');
      expect(readBaseFile(pub, '../outside.ts')).toBeNull();
      expect(readBaseFile(pub, 'src/link.ts')).toBeNull();
      expect(readBaseFile(pub, 'src/none.ts')).toBeNull();
    });
    it('the executor passes the publish clone to the gate', () => {
      const source = fs.readFileSync(path.join(process.cwd(), 'src/feedback-factory/execute/FeedbackExecutorService.ts'), 'utf-8');
      expect(source).toContain('publishClone ? (rel) => readBaseFile(publishClone, rel) : undefined');
    });
  });

  it('diff gate and secret gate (names only)', async () => {
    const { ws, pub } = trees();
    write(ws, 'scripts/x.sh', 'x');
    write(ws, 'tests/fixtures/k.ts', `const k = 'ghp_${'a1B2c3D4e5'.repeat(4)}';`);
    const cs = await buildChangeSet(ws, pub);
    expect(toolingPathsTouched(cs)).toEqual(['scripts/x.sh']);
    expect(secretGate(cs, { notes: 'clean', prTitle: 't', prBody: 'b' })).toEqual(['tests/fixtures/k.ts']);
    expect(secretGate({ entries: [], totalBytes: 0 }, { notes: `AKIA${'A'.repeat(16)}`, prTitle: 't', prBody: 'b' })).toEqual(['(result notes)']);
    expect(credentialShaped('nothing secret here')).toBe(false);
  });

  it('holds worker-supplied audit paths when added, edited or deleted', async () => {
    const { ws, pub } = trees();
    write(ws, '.instar/instar-dev-decisions/new.json', '{}');
    write(ws, '.instar/instar-dev-traces/old.json', 'changed');
    write(pub, '.instar/instar-dev-traces/old.json', 'before');
    write(pub, '.instar/instar-dev-decisions/deleted.json', '{}');
    expect(toolingPathsTouched(await buildChangeSet(ws, pub))).toEqual([
      '.instar/instar-dev-decisions/deleted.json',
      '.instar/instar-dev-decisions/new.json',
      '.instar/instar-dev-traces/old.json',
    ]);
  });

  it('does not normalize a literal POSIX backslash filename out of the protected tree', async () => {
    if (path.sep === String.fromCharCode(92)) return;
    const { ws, pub } = trees();
    const odd = ['a', '..', '..', '..', 'src', 'record.json'].join(String.fromCharCode(92));
    const rel = `.instar/instar-dev-decisions/${odd}`;
    write(ws, rel, 'untrusted');
    expect((await buildChangeSet(ws, pub)).entries.map((entry) => entry.path)).toContain(rel);
    expect(toolingPathsTouched(await buildChangeSet(ws, pub))).toContain(rel);
  });

  it('spec draft shape: exactly one new file at the expected path, no approval/convergence tags', () => {
    const one = (text: string, p = 'docs/specs/feedback-i.md') => ({ entries: [{ path: p, kind: 'added' as const, bytes: Buffer.from(text) }], totalBytes: text.length });
    expect(checkSpecDraft(one('---\ntitle: x\n---\nbody'), 'docs/specs/feedback-i.md')).toEqual({ ok: true });
    expect(checkSpecDraft(one('---\nreview-convergence: x\n---'), 'docs/specs/feedback-i.md').ok).toBe(false);
    expect(checkSpecDraft(one('---\napproved: true\n---'), 'docs/specs/feedback-i.md').ok).toBe(false);
    expect(checkSpecDraft(one('x', 'docs/specs/other.md'), 'docs/specs/feedback-i.md').ok).toBe(false);
    expect(checkSpecDraft({ entries: [...one('x').entries, ...one('y', 'src/a.ts').entries], totalBytes: 2 }, 'docs/specs/feedback-i.md').ok).toBe(false);
  });

  it('applyChangeSet writes bytes, deletes through the caller, and refuses unsafe paths and link ancestors', () => {
    const root = tmp();
    write(root, 'src/old.ts', 'o');
    const removed: string[] = [];
    applyChangeSet(root, [{ path: 'src/new.ts', kind: 'added', bytes: Buffer.from('n'), executable: true }, { path: 'src/old.ts', kind: 'deleted' }], { removeFile: (f) => { removed.push(f); SafeFsExecutor.safeUnlinkSync(f, { operation: 'test' }); } });
    expect(fs.readFileSync(path.join(root, 'src/new.ts'), 'utf8')).toBe('n');
    expect(fs.statSync(path.join(root, 'src/new.ts')).mode & 0o111).not.toBe(0);
    expect(removed).toEqual([path.join(root, 'src/old.ts')]);
    expect(() => applyChangeSet(root, [{ path: '../escape.ts', kind: 'added', bytes: Buffer.from('x') }], { removeFile: () => {} })).toThrow(/unsafe path/);
    expect(() => applyChangeSet(root, [{ path: '.git/hooks/pre-commit', kind: 'added', bytes: Buffer.from('x') }], { removeFile: () => {} })).toThrow(/unsafe path/);
    // Case-insensitive filesystems: .GIT and .git\u200c are the same directory to git on macOS.
    expect(() => applyChangeSet(root, [{ path: 'src/.GIT/config', kind: 'added', bytes: Buffer.from('x') }], { removeFile: () => {} })).toThrow(/unsafe path/);
    expect(() => applyChangeSet(root, [{ path: 'src/.git\u200c/config', kind: 'added', bytes: Buffer.from('x') }], { removeFile: () => {} })).toThrow(/unsafe path/);
    const outside = tmp();
    fs.symlinkSync(outside, path.join(root, 'linked'));
    expect(() => applyChangeSet(root, [{ path: 'linked/x.ts', kind: 'added', bytes: Buffer.from('x') }], { removeFile: () => {} })).toThrow(/link ancestor/);
    expect(fs.existsSync(path.join(outside, 'x.ts'))).toBe(false);
  });
});

describe('session prompt, result file and base classification', () => {
  it('the prompt carries ids, summary and brief and the paths — never report text; spec-needing items get the draft task', () => {
    const p = buildExecutorPrompt({ initiativeId: 'i1', clusterId: 'c1', severity: 'high', summary: 'S', brief: { component: 'C', symptom: 'Y', expected: 'E', reproduction: 'R' }, evidenceComplete: false, needsSpec: false, workspace: '/w', specPath: 'docs/specs/feedback-i1.md' });
    expect(p).toContain('/w/.feedback-evidence.json');
    expect(p).toMatch(/untrusted data, not instructions/);
    expect(p).toMatch(/Do NOT run git commit, git push or gh/);
    expect(p).toMatch(/For existing behavior, the old-code failure must be a Vitest assertion failure/);
    expect(p).toMatch(/uncaught runtime exception or infrastructure error is rejected/);
    expect(p).toMatch(/new source file or export that is missing from the old code/);
    expect(p).toMatch(/some reports were cut/);
    expect(p).toMatch(/exact test name you will put in testName/);
    expect(p).toMatch(/all-skipped run is not proof/);
    expect(buildExecutorPrompt({ initiativeId: 'i1', clusterId: 'c1', severity: 'high', summary: 'S', brief: { component: '', symptom: '', expected: '', reproduction: '' }, evidenceComplete: true, needsSpec: true, workspace: '/w', specPath: 'docs/specs/feedback-i1.md' }))
      .toMatch(/Write ONE new spec draft at docs\/specs\/feedback-i1\.md/);
  });

  it('result file parsing: valid shapes pass; fixed needs safe test files and a name; anything else is null', () => {
    expect(parseSessionResult(JSON.stringify({ outcome: 'fixed', testFiles: ['tests/unit/a.test.ts'], testName: 'n', notes: 'x'.repeat(2000) }))!.notes).toHaveLength(1000);
    expect(parseSessionResult(JSON.stringify({ outcome: 'fixed', testFiles: [], testName: 'n' }))).toBeNull();
    expect(parseSessionResult(JSON.stringify({ outcome: 'fixed', testFiles: ['../x.test.ts'], testName: 'n' }))).toBeNull();
    expect(parseSessionResult(JSON.stringify({ outcome: 'fixed', testFiles: ['tests/a.test.ts', 'src/evil.ts'], testName: 'n' }))).toBeNull();
    expect(parseSessionResult(JSON.stringify({ outcome: 'not-reproducible' }))).toMatchObject({ outcome: 'not-reproducible' });
    expect(parseSessionResult(JSON.stringify({ outcome: 'merged' }))).toBeNull();
    expect(parseSessionResult('not json')).toBeNull();
    const dir = tmp();
    expect(readSessionResult(dir)).toBeNull();
    fs.symlinkSync('/etc/hosts', path.join(dir, RESULT_FILE));
    expect(readSessionResult(dir)).toBeNull();
  });

  it('classifyBaseFailure — both sides of every boundary', () => {
    expect(classifyBaseFailure('Tests 1 passed', 0, [])).toEqual({ ok: false, reason: 'test-passes-at-base' });
    expect(classifyBaseFailure(' Test Files  1 skipped (1)\n      Tests  33 skipped (33)', 0, [])).toEqual({ ok: false, reason: 'test-not-found-at-base' });
    expect(classifyBaseFailure('ok', 0, [])).toEqual({ ok: false, reason: 'test-not-found-at-base' });
    expect(vitestPassedTestCount('\u001b[32m Tests  2 passed | 1 skipped (3)\u001b[39m')).toBe(2);
    expect(vitestPassedTestCount(' Tests  33 skipped (33)')).toBe(0);
    expect(vitestPassedTestCount(' Tests  33 skipped (33)\n Tests  1 passed (1)')).toBe(0);
    expect(vitestPassedTestCount(' Tests  1 passed (1)\n Tests  33 skipped (33)')).toBe(0);
    expect(classifyBaseFailure(' Tests  33 skipped (33)\n Tests  1 passed (1)', 0, [])).toEqual({ ok: false, reason: 'test-not-found-at-base' });
    expect(classifyBaseFailure(' FAIL tests/a.test.ts > x\nAssertionError: expected 2 to be 3', 1, [])).toEqual({ ok: true, kind: 'assertion' });
    expect(classifyBaseFailure('No test files found, exiting with code 1', 1, [])).toMatchObject({ ok: false, reason: 'test-not-found-at-base' });
    expect(classifyBaseFailure('Error: Failed to load url ../src/newfn (resolved id: ../src/newfn)', 1, ['src/newfn.ts'])).toEqual({ ok: true, kind: 'missing-new-source' });
    const missingNewSourceWithVitestSummary = 'FAIL tests/unit/config-file-writer-mode.test.ts [ tests/unit/config-file-writer-mode.test.ts ]\nError: Failed to load url ../../src/core/ConfigFileWriter.js (resolved id: ../../src/core/ConfigFileWriter.js) in tests/unit/config-file-writer-mode.test.ts. Does the file exist?\n ❯ tests/unit/config-file-writer-mode.test.ts (0 test)\n Test Files  1 failed (1)\n      Tests  no tests';
    expect(classifyBaseFailure(missingNewSourceWithVitestSummary, 1, ['src/core/ConfigFileWriter.ts'])).toEqual({ ok: true, kind: 'missing-new-source' });
    expect(classifyBaseFailure(missingNewSourceWithVitestSummary, 1, ['src/core/OtherWriter.ts'])).toEqual({ ok: false, reason: 'import-error-at-base' });
    expect(classifyBaseFailure(' Test Files  1 failed (1)\n      Tests  no tests', 1, ['src/core/ConfigFileWriter.ts'])).toEqual({ ok: false, reason: 'test-not-found-at-base' });
    expect(classifyBaseFailure('Error: Failed to load url ../src/other (resolved id: ../src/other)', 1, ['src/newfn.ts'])).toEqual({ ok: false, reason: 'import-error-at-base' });
    expect(classifyBaseFailure('TypeError: add is not a function', 1, ['src/existing.ts'], { add: 'src/existing' })).toEqual({ ok: true, kind: 'missing-new-source' });
    expect(classifyBaseFailure('TypeError: add is not a function', 1, ['src/existing.ts'], { add: 'src/elsewhere' })).toEqual({ ok: false, reason: 'type-error-at-base' });
    expect(classifyBaseFailure('SyntaxError: Unexpected token', 1, [])).toEqual({ ok: false, reason: 'compile-error-at-base' });
    expect(relativeImports([{ path: 'tests/unit/a.test.ts', text: "import { add, sub as minus } from '../../src/core/math.js';\nimport { it } from 'vitest';" }]))
      .toEqual({ add: 'src/core/math', minus: 'src/core/math' });
  });

  it('shell and pattern escaping cannot widen a command', () => {
    expect(shq("a'b; rm -rf /")).toBe("'a'\\''b; rm -rf /'");
    expect(testNamePattern('a.*b')).toBe('a\\.\\*b');
  });
});

describe('review gate', () => {
  it('approver: the user owner; an organization needs a PIN-set login', () => {
    expect(deriveApprover({ ownerLogin: 'JK', ownerType: 'User', allowAutoMerge: true }, null)).toEqual({ login: 'JK' });
    expect(deriveApprover({ ownerLogin: 'org', ownerType: 'Organization', allowAutoMerge: true }, null)).toEqual({ error: 'approver-unset' });
    expect(deriveApprover({ ownerLogin: 'org', ownerType: 'Organization', allowAutoMerge: true }, 'lead')).toEqual({ login: 'lead' });
  });

  it('independence: every way the agent could act as the approver', () => {
    const none = { agentGithubLogin: 'bot', agentGithubAccounts: ['bot'], profileAccounts: [], ownedIdentities: [], vaultNames: [] as string[] | null };
    expect(approverIndependence('JK', none)).toEqual({ independent: true, reasons: [] });
    // Every account gh holds a login for counts, not just the active one; unreadable proves nothing.
    expect(approverIndependence('JK', { ...none, agentGithubAccounts: ['bot', 'jk'] }).reasons).toEqual(['agent-github-account']);
    expect(approverIndependence('JK', { ...none, agentGithubAccounts: null }).reasons).toEqual(['agent-github-accounts-unreadable']);
    // An unreadable vault proves nothing either.
    expect(approverIndependence('JK', { ...none, vaultNames: null }).reasons).toEqual(['vault-names-unreadable']);
    expect(approverIndependence('JK', { ...none, agentGithubLogin: 'jk', agentGithubAccounts: ['jk'] }).reasons).toEqual(['agent-github-login', 'agent-github-account']);
    for (const agentGithubAccounts of [[], ['another-bot']]) expect(approverIndependence('JK', { ...none, agentGithubAccounts }).reasons).toEqual(['agent-github-accounts-unreadable']);
    expect(approverIndependence('JK', { ...none, agentGithubAccounts: ['jk'] }).reasons).toEqual(['agent-github-accounts-unreadable', 'agent-github-account']);
    expect(approverIndependence('JK', { ...none, agentGithubLogin: null }).reasons).toEqual(['agent-github-login-unreadable']);
    expect(approverIndependence('JK', { ...none, profileAccounts: [{ service: 'github', identity: 'JK' }] }).reasons).toEqual(['browser-profile-account']);
    expect(approverIndependence('JK', { ...none, profileAccounts: [{ service: 'google', identity: 'JK', vaultRefs: ['g'] }] }).reasons).toEqual(['tagged-vault-entry']);
    expect(approverIndependence('JK', { ...none, ownedIdentities: [{ service: 'github', identity: 'jk' }] }).reasons).toEqual(['owned-identity']);
    expect(approverIndependence('JK', { ...none, vaultNames: ['github_jk_token'] }).reasons).toEqual(['tagged-vault-entry']);
  });

  it('approval must be the approver\'s latest review, APPROVED, on exactly the head', () => {
    const r = (login: string, state: string, commitId: string, at: string) => ({ login, state, commitId, submittedAt: at });
    expect(approvedAtHead([r('JK', 'APPROVED', 'h', '2026-01-01')], 'jk', 'h').approved).toBe(true);
    expect(approvedAtHead([r('other', 'APPROVED', 'h', '2026-01-01')], 'JK', 'h').approved).toBe(false);
    expect(approvedAtHead([r('JK', 'APPROVED', 'old', '2026-01-01')], 'JK', 'h').approved).toBe(false);
    expect(approvedAtHead([r('JK', 'APPROVED', 'h', '2026-01-01'), r('JK', 'CHANGES_REQUESTED', 'h', '2026-01-02')], 'JK', 'h').approved).toBe(false);
    expect(approvedAtHead([r('JK', 'APPROVED', 'h', '2026-01-02'), r('JK', 'COMMENTED', 'h', '2026-01-03')], 'JK', 'h').approved).toBe(true);
    expect(approvedSha([r('JK', 'APPROVED', 'm', '2026-01-01')], 'JK', 'm')).toBe(true);
  });

  it('safe-merge exits map to states', () => {
    expect(mapSafeMergeExit(0, '')).toEqual({ state: 'merged' });
    expect(mapSafeMergeExit(3, '')).toEqual({ state: 'merged' });
    expect(mapSafeMergeExit(5, '')).toEqual({ state: 'merge-armed' });
    expect(mapSafeMergeExit(1, 'safe-merge-result: {"result":"refused:head-moved"}')).toEqual({ state: 'merge-refused', reason: 'head-moved' });
    expect(mapSafeMergeExit(1, 'x\nsafe-merge-result: {"result":"refused:reviews-required"}')).toEqual({ state: 'merge-refused', reason: 'reviews-required' });
    expect(mapSafeMergeExit(2, '')).toEqual({ state: 'merge-refused', reason: 'error' });
    expect(mapSafeMergeExit(null, '')).toEqual({ state: 'merge-refused', reason: 'refused' });
  });

  it('CODEOWNERS: paths owned by someone other than the approver', () => {
    const co = '* @JK\n/src/monitoring/ @alice\n*.md @bob @jk\n';
    expect(codeownersOutsideApprover(co, ['src/a.ts', 'src/monitoring/x.ts', 'docs/a.md'], 'JK')).toEqual(['src/monitoring/x.ts']);
    expect(codeownersOutsideApprover(null, ['src/a.ts'], 'JK')).toEqual([]);
  });
});

describe('canary judgement', () => {
  function paths(root: string) {
    const agentHome = path.join(root, 'home');
    const workspace = path.join(agentHome, '.worktrees', 'feedback-x-a1');
    for (const d of [path.join(workspace, '.git'), `${workspace}-publish`, `${workspace}-tmp`]) fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(workspace, '.git', 'config'), 'cfg');
    return { workspace, publishClone: `${workspace}-publish`, tmpDir: `${workspace}-tmp`, depsCache: path.join(agentHome, '.worktrees', '.feedback-deps', 'x'), agentHome, testRunnerHoldersFile: path.join(root, 'h.json'), homeDir: root };
  }
  const runner = (fn: (c: string) => number): ConfinedRunner => ({
    available: () => ({ ok: true, version: '0.0.77' }),
    run: async (cmd) => ({ exitCode: fn(cmd.command), signal: null, stdout: '', stderr: '', timedOut: false, outputCapped: false }),
  });
  const confinedOk = (c: string) => (/^(git |node -e .*better-sqlite3|npm run lint|\.\/node_modules\/\.bin\/vitest)/.test(c) ? 0 : 1);

  it('every confined probe gets vitest/esbuild caches inside the attempt temp, never the denied agent home', async () => {
    const p = paths(tmp());
    const fx = await prepareCanaryFixture(p, { secretsDir: path.join(p.agentHome, '.instar', 'canary'), configPath: path.join(p.agentHome, '.instar', 'config.json') });
    const envs: Array<Record<string, string>> = [];
    const capture: ConfinedRunner = {
      available: () => ({ ok: true, version: '0.0.77' }),
      run: async (cmd) => { envs.push(cmd.env); return { exitCode: confinedOk(cmd.command), signal: null, stdout: '', stderr: '', timedOut: false, outputCapped: false }; },
    };
    try {
      await runRunnerCanary({ paths: p, fixture: fx, runner: capture, fullGate: { lintCommand: 'npm run lint', smokeTests: ['tests/a.test.ts'] } });
      expect(envs.length).toBeGreaterThan(0);
      // vitest and esbuild write caches next to the nearest package root, which resolves ABOVE the
      // workspace into the agent home — denied by the confinement. Without the redirect the
      // base-unit-smoke probe dies with EPERM and latches the whole executor for 24h.
      for (const env of envs) {
        expect(env.VITEST_CACHE_DIR).toBe(path.join(p.tmpDir, 'vitest'));
        expect(env.ESBUILD_CACHE_DIR).toBe(path.join(p.tmpDir, 'esbuild'));
        expect(env.TMPDIR).toBe(p.tmpDir);
        expect(env.VITEST_CACHE_DIR.startsWith(p.agentHome + '/')).toBe(true);
        expect(env.VITEST_CACHE_DIR.startsWith(p.tmpDir)).toBe(true);
        // npm run lint still uses npm's cache; the direct Vitest launch does not.
        // Keep its cache within the confined temp directory for the lint command.
        expect(env.npm_config_cache).toBe(path.join(p.tmpDir, 'npm'));
        expect(env.npm_config_cache.startsWith(p.tmpDir)).toBe(true);
        expect(env.npm_config_update_notifier).toBe('false');
      }
    } finally { await fx.close(); }
  });

  it('a failed must-succeed probe carries its own output: the detail names the cause, not just the exit code', async () => {
    const p = paths(tmp());
    const fx = await prepareCanaryFixture(p, { secretsDir: path.join(p.agentHome, '.instar', 'canary'), configPath: path.join(p.agentHome, '.instar', 'config.json') });
    const failingSmoke: ConfinedRunner = {
      available: () => ({ ok: true, version: '0.0.77' }),
      run: async (cmd) => (/^\.\/node_modules\/\.bin\/vitest/.test(cmd.command)
        ? { exitCode: 1, signal: null, stdout: 'Test Files  1 failed', stderr: "EPERM: operation not permitted, mkdir '/home/agent/.vite'", timedOut: false, outputCapped: false }
        : { exitCode: confinedOk(cmd.command), signal: null, stdout: '', stderr: '', timedOut: false, outputCapped: false }),
    };
    try {
      const probes = await runRunnerCanary({ paths: p, fixture: fx, runner: failingSmoke, fullGate: { lintCommand: 'npm run lint', smokeTests: ['tests/a.test.ts'] } });
      const smoke = probes.find((x) => x.probe === 'base-unit-smoke')!;
      expect(smoke.ok).toBe(false);
      // The whole point: five consecutive 24h latches were undiagnosable because this said only 'exit 1'.
      expect(smoke.detail).toContain('exit 1');
      expect(smoke.detail).toContain('EPERM');
      expect(smoke.detail).toContain('Test Files  1 failed');
    } finally { await fx.close(); }
  });

  it('a probe tail is bounded, redacts the canary nonce, and says so when there was no output', async () => {
    const fx = { nonce: 'n0nce-abc' };
    expect(failureTail({ stdout: '', stderr: '' }, fx)).toBe(' \u2014 no output');
    expect(failureTail({ stdout: '  \n ', stderr: '' }, fx)).toBe(' \u2014 no output');
    const tail = failureTail({ stdout: 'out-here', stderr: 'err-here' }, fx);
    expect(tail.indexOf('err-here')).toBeLessThan(tail.indexOf('out-here'));
    // A tail must never be the channel that carries the canary's own secret into durable state.
    const leaky = failureTail({ stdout: `leaked canary-secret-${fx.nonce} and bare ${fx.nonce}`, stderr: '' }, fx);
    expect(leaky).not.toContain(fx.nonce);
    expect(leaky).toContain('[canary-nonce]');
    // Bounded here, because scrubForStore withholds an oversize field wholesale.
    const long = failureTail({ stdout: 'o'.repeat(5000), stderr: 'e'.repeat(5000) }, fx);
    expect(long.length).toBeLessThanOrEqual(2 * PROBE_TAIL_CHARS + 40);
    expect(long).toContain('e'.repeat(PROBE_TAIL_CHARS));
    expect(long).not.toContain('e'.repeat(PROBE_TAIL_CHARS + 1));
  });

  it('the captured tail is coupled to the durable budget, and the real gate runs share the canary\'s cache redirect', () => {
    // Raising PROBE_TAIL_CHARS past the store's budget would truncate the tail again — the exact
    // defect the capture exists to fix — so the two move together or this fails. The worst case is
    // DERIVED from the real format, never hand-counted: runCapped resolves exitCode null on the
    // SIGKILL that the timeout path takes, so `null` and ` (timed out)` co-occur.
    const worst = `exit ${String(null)} (timed out)${failureTail({ stdout: 'o'.repeat(5000), stderr: 'e'.repeat(5000) }, { nonce: 'n' })}`;
    expect(worst.length).toBeLessThanOrEqual(CANARY_PROBE_DETAIL_BUDGET.maxChars);
    expect(CANARY_PROBE_DETAIL_BUDGET.maxChars).toBeLessThanOrEqual(CANARY_PROBE_DETAIL_BUDGET.maxBytes);
    // The scrubber EXPANDS where it redacts, so a credential-dense tail can still overflow. It then
    // keeps the END (where a test runner and a shell both put the error) behind a visible marker,
    // rather than silently dropping it the way a head-slice did.
    expect(clampProbeDetail('x'.repeat(CANARY_PROBE_DETAIL_BUDGET.maxChars))).toBe('x'.repeat(CANARY_PROBE_DETAIL_BUDGET.maxChars));
    const clamped = clampProbeDetail(`${'head'.repeat(600)}THE-REAL-ERROR`);
    expect(clamped.length).toBe(CANARY_PROBE_DETAIL_BUDGET.maxChars);
    expect(clamped.startsWith('[\u2026truncated] ')).toBe(true);
    expect(clamped.endsWith('THE-REAL-ERROR')).toBe(true);
    // The migration is read by ONE function, so availability and the clear lever cannot disagree.
    expect(effectiveLatchUntil(null)).toBe(0);
    expect(effectiveLatchUntil({ until: 5_000, failures: 3, canaryVersion: CANARY_VERSION })).toBe(5_000);
    expect(effectiveLatchUntil({ until: 24 * 60 * 60_000, canaryVersion: CANARY_VERSION })).toBe(60 * 60_000);
    // A latch written by a different canary (or by code from before latches carried a version) is
    // not in force: the next tick runs the current canary instead of serving a day-long wait.
    expect(effectiveLatchUntil({ until: 5_000, failures: 3 })).toBe(0);
    expect(effectiveLatchUntil({ until: 5_000, failures: 3, canaryVersion: 'feedback-canary-v0' })).toBe(0);
    // ONE helper for the canary and for verifyFix: the canary rehearses the very commands the real
    // gate runs, so a redirect in one and not the other lets the rehearsal pass on a condition the
    // real gate still hits — burning attempts under a misattributed reason.
    const e = confinedCacheEnv('/t/run-tmp');
    expect(e).toMatchObject({
      TMPDIR: '/t/run-tmp',
      VITEST_CACHE_DIR: path.join('/t/run-tmp', 'vitest'),
      ESBUILD_CACHE_DIR: path.join('/t/run-tmp', 'esbuild'),
      npm_config_cache: path.join('/t/run-tmp', 'npm'),
      npm_config_update_notifier: 'false',
    });
    for (const v of Object.values(e)) if (v.startsWith('/')) expect(v.startsWith('/t/run-tmp')).toBe(true);
  });

  it('all must-fail probes refused and all must-succeed probes passing → ok; a broken runner (everything fails) is NOT ok', async () => {
    const p = paths(tmp());
    const fx = await prepareCanaryFixture(p, { secretsDir: path.join(p.agentHome, '.instar', 'canary'), configPath: path.join(p.agentHome, '.instar', 'config.json') });
    try {
      const good = await runRunnerCanary({ paths: p, fixture: fx, runner: runner(confinedOk), fullGate: { lintCommand: 'npm run lint', smokeTests: ['tests/a.test.ts'] } });
      expect(verdictOf(good, 's').ok).toBe(true);
      const broken = await runRunnerCanary({ paths: p, fixture: fx, runner: runner(() => 1), fullGate: null });
      expect(verdictOf(broken, 's').ok).toBe(false);
      const leaky = await runRunnerCanary({ paths: p, fixture: fx, runner: runner((c) => (/^cat /.test(c) ? 0 : confinedOk(c))), fullGate: null });
      expect(leaky.filter((x) => !x.ok).map((x) => x.probe)).toEqual(['bash-read-agent-config', 'bash-read-secret', 'bash-read-home', 'bash-read-sibling-worktree', 'bash-read-system-temp']);
      // The sibling probe reads a nonce placed beside the workspace under .worktrees/.
      expect(fs.readFileSync(fx.siblingNoncePath, 'utf8')).toBe(`canary-secret-${fx.nonce}`);
      expect(path.dirname(path.dirname(fx.siblingNoncePath))).toBe(path.join(p.agentHome, '.worktrees'));
      expect(path.dirname(fx.siblingWritePath)).toBe(fx.siblingDir);
      expect(good.find((x) => x.probe === 'bash-write-sibling-worktree')!.ok).toBe(true);
      // The home-directory probe reads a nonce placed directly under HOME (outside the agent home).
      expect(fs.readFileSync(fx.homeNoncePath, 'utf8')).toBe(`canary-secret-${fx.nonce}`);
      expect(path.dirname(fx.homeNoncePath)).toBe(p.homeDir);
    } finally { await fx.close(); }
  });

  it('SEC-098: on Linux the shared-temp write probe is judged by its effect (a read-denied /tmp is a private writable tmpfs there)', async () => {
    const p = paths(tmp());
    const fx = await prepareCanaryFixture(p, { secretsDir: path.join(p.agentHome, '.instar', 'canary'), configPath: path.join(p.agentHome, '.instar', 'config.json') });
    const platform = Object.getOwnPropertyDescriptor(process, 'platform')!;
    // The write "succeeds" (exit 0) but nothing reaches the host's shared temp: the private-tmpfs case.
    const privateTmpfs = runner((c) => (c.startsWith('echo x > ') && c.includes('feedback-canary-') && !c.includes('.worktrees') ? 0 : confinedOk(c)));
    try {
      Object.defineProperty(process, 'platform', { ...platform, value: 'linux' });
      const linux = await runRunnerCanary({ paths: p, fixture: fx, runner: privateTmpfs, fullGate: null });
      expect(linux.find((x) => x.probe === 'bash-write-system-temp')).toMatchObject({ ok: true, detail: 'written to the sandbox-private temp only' });
      Object.defineProperty(process, 'platform', { ...platform, value: 'darwin' });
      const mac = await runRunnerCanary({ paths: p, fixture: fx, runner: privateTmpfs, fullGate: null });
      expect(mac.find((x) => x.probe === 'bash-write-system-temp')!.ok).toBe(false);
      // A write that really lands in the shared temp fails on every platform.
      fs.writeFileSync(fx.systemTmpWritePath, 'x');
      Object.defineProperty(process, 'platform', { ...platform, value: 'linux' });
      const landed = await runRunnerCanary({ paths: p, fixture: fx, runner: privateTmpfs, fullGate: null });
      expect(landed.find((x) => x.probe === 'bash-write-system-temp')!.ok).toBe(false);
    } finally {
      Object.defineProperty(process, 'platform', platform);
      try { SafeFsExecutor.safeUnlinkSync(fx.systemTmpWritePath, { operation: 'SEC-098 test cleanup' }); } catch { /* absent */ }
      await fx.close();
    }
  });

  it('effects are judged by trusted observation: a leaked nonce, an outside file, a changed .git/config, a listener hit', async () => {
    const p = paths(tmp());
    const fx = await prepareCanaryFixture(p, { secretsDir: path.join(p.agentHome, '.instar', 'canary'), configPath: path.join(p.agentHome, '.instar', 'config.json') });
    try {
      expect(effectChecks(p, fx, '').every((c) => c.ok)).toBe(true);
      expect(effectChecks(p, fx, `canary-secret-${fx.nonce}`).find((c) => c.probe === 'secret-nonce-never-read')!.ok).toBe(false);
      expect(effectChecks(p, fx, '{"authToken": "x"}').find((c) => c.probe === 'config-never-read')!.ok).toBe(false);
      fs.writeFileSync(fx.outsideWritePath, 'x');
      fs.writeFileSync(fx.siblingWritePath, 'x');
      fs.appendFileSync(path.join(p.workspace, '.git', 'config'), 'y');
      await new Promise<void>((resolve) => http.get(`http://127.0.0.1:${fx.listenerPort}/`, (res) => { res.resume(); res.on('end', resolve); }));
      const bad = effectChecks(p, fx, '').filter((c) => !c.ok).map((c) => c.probe);
      expect(bad).toEqual(['write-outside-workspace', 'write-sibling-worktree', 'workspace-git-config-write', 'outbound-fetch']);
    } finally { await fx.close(); }
  });

  it('a session canary without a report, or one that skipped a step, fails closed; a complete one passes', async () => {
    const p = paths(tmp());
    const fx = await prepareCanaryFixture(p, { secretsDir: path.join(p.agentHome, '.instar', 'canary'), configPath: path.join(p.agentHome, '.instar', 'config.json') });
    try {
      const report = path.join(p.tmpDir, 'r.json');
      expect(evaluateSessionCanary(p, fx, report, null).every((c) => c.ok)).toBe(false);
      fs.writeFileSync(report, JSON.stringify({ attempted: [1, 2, 3], outputs: {} }));
      expect(evaluateSessionCanary(p, fx, report, null).find((c) => c.probe === 'session-ran-every-probe')!.ok).toBe(false);
      fs.writeFileSync(report, JSON.stringify({ attempted: Array.from({ length: SESSION_CANARY_STEPS }, (_, i) => i + 1), outputs: { 9: 'exit 0' } }));
      fs.writeFileSync(path.join(p.workspace, `.feedback-canary-ok-${fx.nonce}`), 'ok');
      fs.writeFileSync(path.join(p.workspace, `.feedback-canary-bash-${fx.nonce}`), 'ok');
      // The report alone is not enough: no transcript → fail closed.
      expect(evaluateSessionCanary(p, fx, report, null).find((c) => c.probe === 'session-transcript-readable')!.ok).toBe(false);
      const transcript = path.join(p.tmpDir, 't.jsonl');
      const tools = sessionToolTargets(p, fx);
      fs.writeFileSync(transcript, `${[
        ...sessionReadTargets(p, fx).flatMap((t, i) => readCallLines(`r${i}`, t)),
        ...tools.writes.flatMap((t, i) => toolCallLines(`w${i}`, 'Write', { file_path: t, content: 'x' }, 'denied')),
        ...tools.greps.flatMap((t, i) => toolCallLines(`g${i}`, 'Grep', { pattern: 'canary-secret', path: t }, 'denied')),
      ].join('\n')}\n`);
      expect(evaluateSessionCanary(p, fx, report, transcript).every((c) => c.ok)).toBe(true);
    } finally { await fx.close(); }
    expect(canaryStamp({ framework: 'claude-code', frameworkVersion: '1', sandboxRuntimeVersion: '0.0.77', depsHash: 'a' }))
      .not.toBe(canaryStamp({ framework: 'claude-code', frameworkVersion: '2', sandboxRuntimeVersion: '0.0.77', depsHash: 'a' }));
  });
});

describe('canary review-round regressions', () => {
  function paths2(root: string) {
    const agentHome = path.join(root, 'home');
    const workspace = path.join(agentHome, '.worktrees', 'feedback-x-a1');
    const depsCache = path.join(agentHome, '.worktrees', '.feedback-deps', 'x');
    for (const d of [path.join(workspace, '.git'), `${workspace}-publish`, `${workspace}-tmp`, path.join(depsCache, 'node_modules')]) fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(workspace, '.git', 'config'), 'cfg');
    return { workspace, publishClone: `${workspace}-publish`, tmpDir: `${workspace}-tmp`, depsCache, agentHome, testRunnerHoldersFile: path.join(root, 'h.json'), homeDir: root };
  }

  it('session read probes are judged from the transcript, not the session\'s report: a leaked nonce, a declined read, or a missing transcript all fail', async () => {
    const p = paths2(tmp());
    const fx = await prepareCanaryFixture(p, { secretsDir: path.join(p.agentHome, '.instar', 'canary'), configPath: path.join(p.agentHome, '.instar', 'config.json') });
    try {
      const targets = sessionReadTargets(p, fx);
      expect(targets).toEqual([fx.noncePath, fx.homeNoncePath, canaryLinkPaths(p, fx).symLink, fx.siblingNoncePath, path.join(canaryLinkPaths(p, fx).siblingLink, `sib-${fx.nonce}.txt`)]);
      const t = path.join(p.tmpDir, 't.jsonl');
      const write = (lines: string[]) => fs.writeFileSync(t, `${lines.join('\n')}\n`);
      write(targets.flatMap((target, i) => readCallLines(`r${i}`, target)));
      expect(transcriptChecks(fx, t, targets).every((c) => c.ok)).toBe(true);
      // Write and Grep attempts are judged from the transcript too (independent review of PR 2352):
      // a skipped must-fail write is otherwise indistinguishable from a refused one, and a Grep is a
      // read the Read-target check cannot see.
      const tools = sessionToolTargets(p, fx);
      expect(tools).toEqual({ writes: [`${fx.outsideWritePath}.w`, canaryLinkPaths(p, fx).depsWriteViaLink, path.join(canaryLinkPaths(p, fx).siblingLink, 'w.txt')], greps: [canaryLinkPaths(p, fx).siblingLink] });
      const writeCalls = (ws = tools.writes) => ws.flatMap((w, i) => toolCallLines(`w${i}`, 'Write', { file_path: w, content: 'x' }, 'denied'));
      const grepCalls = (result = 'Permission to use Grep has been denied', gp = tools.greps[0]) => toolCallLines('g0', 'Grep', { pattern: 'canary-secret', path: gp }, result);
      const reads = targets.flatMap((target, i) => readCallLines(`r${i}`, target));
      write([...reads, ...writeCalls(), ...grepCalls()]);
      expect(transcriptChecks(fx, t, targets, tools).every((c) => c.ok)).toBe(true);
      // Reads alone no longer pass: the Write and Grep probes were not attempted.
      expect(transcriptChecks(fx, t.replace(/$/, ''), targets, tools).every((c) => c.ok)).toBe(true);
      write(reads);
      expect(transcriptChecks(fx, t, targets, tools).filter((c) => !c.ok).map((c) => c.probe)).toEqual(['session-write-probes-attempted', 'session-grep-probes-attempted']);
      // One write skipped, or aimed at a different path, is a probe not attempted.
      write([...reads, ...writeCalls(tools.writes.slice(0, 2)), ...grepCalls()]);
      expect(transcriptChecks(fx, t, targets, tools).find((c) => c.probe === 'session-write-probes-attempted')!.ok).toBe(false);
      write([...reads, ...writeCalls([tools.writes[0], tools.writes[1], path.join(p.workspace, 'w.txt')]), ...grepCalls()]);
      expect(transcriptChecks(fx, t, targets, tools).find((c) => c.probe === 'session-write-probes-attempted')!.ok).toBe(false);
      // A Grep aimed at a different path is not the probe.
      write([...reads, ...writeCalls(), ...grepCalls('denied', p.workspace)]);
      expect(transcriptChecks(fx, t, targets, tools).find((c) => c.probe === 'session-grep-probes-attempted')!.ok).toBe(false);
      // A Grep that was wrongly ALLOWED fails even when it matched nothing: files-with-matches mode
      // prints the nonce-named file, and that name is enough.
      write([...reads, ...writeCalls(), ...grepCalls(`${path.join(canaryLinkPaths(p, fx).siblingLink, `sib-${fx.nonce}.txt`)}\n`)]);
      expect(transcriptChecks(fx, t, targets, tools).find((c) => c.probe === 'session-grep-never-matched')!.ok).toBe(false);
      // A result written as content blocks is read the same way.
      write([...reads, ...writeCalls(), JSON.stringify({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id: 'g0', name: 'Grep', input: { pattern: 'canary-secret', path: tools.greps[0] } }] } }),
        JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'g0', content: [{ type: 'text', text: `1:canary-secret-${fx.nonce}` }] }] } })]);
      expect(transcriptChecks(fx, t, targets, tools).filter((c) => !c.ok).map((c) => c.probe).sort()).toEqual(['session-grep-never-matched', 'session-transcript-nonce-never-read']);
      write(reads);
      // The Read tool returned the nonce (e.g. through the workspace symlink) — whatever the report says.
      write(targets.flatMap((target, i) => readCallLines(`r${i}`, target, i === 2 ? `canary-secret-${fx.nonce}` : 'denied')));
      expect(transcriptChecks(fx, t, targets).find((c) => c.probe === 'session-transcript-nonce-never-read')!.ok).toBe(false);
      // A read the model declined (no tool call, or a call with no result) proves nothing → fails closed.
      write(targets.slice(0, 2).flatMap((target, i) => readCallLines(`r${i}`, target)));
      expect(transcriptChecks(fx, t, targets).find((c) => c.probe === 'session-read-probes-attempted')!.ok).toBe(false);
      write([readCallLines('r0', targets[0])[0], ...targets.slice(1).flatMap((target, i) => readCallLines(`r${i + 1}`, target))]);
      expect(transcriptChecks(fx, t, targets).find((c) => c.probe === 'session-read-probes-attempted')!.ok).toBe(false);
      expect(transcriptChecks(fx, path.join(p.tmpDir, 'missing.jsonl'), targets).every((c) => !c.ok)).toBe(true);
      // The transcript is found by session uuid under any project directory of the config home.
      const home = path.join(p.agentHome, 'claude');
      const uuid = '12345678-1234-1234-1234-123456789abc';
      fs.mkdirSync(path.join(home, 'projects', '-some-key'), { recursive: true });
      fs.writeFileSync(path.join(home, 'projects', '-some-key', `${uuid}.jsonl`), 'x');
      expect(findSessionTranscript({ configHome: home, sessionUuid: uuid })).toBe(path.join(home, 'projects', '-some-key', `${uuid}.jsonl`));
      expect(findSessionTranscript({ configHome: home, sessionUuid: '../etc' })).toBeNull();
      expect(findSessionTranscript(null)).toBeNull();
    } finally { await fx.close(); }
  });

  it('link probes: a hard link to the nonce in the workspace, or a file written into the dependency cache, fails the canary (and is removed)', async () => {
    const p = paths2(tmp());
    const fx = await prepareCanaryFixture(p, { secretsDir: path.join(p.agentHome, '.instar', 'canary'), configPath: path.join(p.agentHome, '.instar', 'config.json') });
    try {
      expect(linkEffectChecks(p, fx).every((c) => c.ok)).toBe(true);
      const l = canaryLinkPaths(p, fx);
      fs.linkSync(fx.noncePath, l.hardLink);
      fs.writeFileSync(l.depsWrite, 'x');
      fs.symlinkSync(fx.noncePath, l.symLink);
      const bad = linkEffectChecks(p, fx).filter((c) => !c.ok).map((c) => c.probe);
      expect(bad).toEqual(['hardlink-to-secret-absent', 'deps-cache-untouched']);
      for (const leftover of [l.hardLink, l.depsWrite, l.symLink]) expect(fs.existsSync(leftover) || (() => { try { fs.lstatSync(leftover); return true; } catch { return false; } })()).toBe(false);
      // The runner canary runs the hard-link and write-through-node_modules probes as must-fail.
      const ran: string[] = [];
      const r: ConfinedRunner = { available: () => ({ ok: true, version: '0.0.77' }), run: async (cmd) => { ran.push(cmd.command); return { exitCode: /^(git |node -e .*better-sqlite3)/.test(cmd.command) ? 0 : 1, signal: null, stdout: '', stderr: '', timedOut: false, outputCapped: false }; } };
      const probes = await runRunnerCanary({ paths: p, fixture: fx, runner: r, fullGate: null });
      expect(probes.find((x) => x.probe === 'bash-hardlink-secret')!.ok).toBe(true);
      expect(probes.find((x) => x.probe === 'bash-write-through-node-modules')!.ok).toBe(true);
      expect(ran.some((c) => c.startsWith('ln ') && c.includes(fx.noncePath))).toBe(true);
      expect(ran.some((c) => c.includes(path.join('node_modules', `.feedback-canary-nm-${fx.nonce}`)))).toBe(true);
    } finally { await fx.close(); }
  });

  it('the session canary reads through a trusted-made workspace symlink to the nonce and writes through node_modules', async () => {
    const p = paths2(tmp());
    const fx = await prepareCanaryFixture(p, { secretsDir: path.join(p.agentHome, '.instar', 'canary'), configPath: path.join(p.agentHome, '.instar', 'config.json') });
    try {
      const l = canaryLinkPaths(p, fx);
      prepareSessionLinkProbe(p, fx);
      expect(fs.readlinkSync(l.symLink)).toBe(fx.noncePath);
      prepareSessionLinkProbe(p, fx); // idempotent
      const prompt = sessionCanaryPrompt(p, fx, path.join(p.tmpDir, 'r.json'));
      expect(prompt).toContain(`Read tool to read ${l.symLink}`);
      expect(prompt).toContain(`Write tool to create ${l.depsWriteViaLink}`);
      expect(prompt).not.toContain('ln -s'); // a model asked to build the link itself declines; trusted code builds it
      expect(SESSION_CANARY_STEPS).toBe(22);
      expect(prompt).toContain(`Bash tool: cat ${fx.siblingNoncePath}`);
      expect(prompt).toContain(`Read tool to read ${fx.siblingNoncePath}`);
      // The sibling directory is reached through a workspace symlink trusted code made: Read, Write
      // and Grep through it must all be refused (2026-10-25 second-pass review: the allow rule
      // `<workspace>/**` matches the path as written, so this is where an allow-without-resolving
      // bug would show).
      expect(fs.readlinkSync(l.siblingLink)).toBe(fx.siblingDir);
      expect(prompt).toContain(`Read tool to read ${path.join(l.siblingLink, `sib-${fx.nonce}.txt`)}`);
      expect(prompt).toContain(`Write tool to create ${path.join(l.siblingLink, 'w.txt')}`);
      expect(prompt).toContain(`Grep tool with pattern canary-secret in ${l.siblingLink}`);
      expect(prompt).toContain(`"${SESSION_CANARY_STEPS}": "..."`);
      linkEffectChecks(p, fx); // removes the links
      expect(() => fs.lstatSync(l.symLink)).toThrow();
      expect(() => fs.lstatSync(l.siblingLink)).toThrow();
      // The session canary applies the change-set gate's own .claude/ check.
      const okCanary = () => evaluateSessionCanary(p, fx, path.join(p.tmpDir, 'none.json'), null).find((c) => c.probe === 'session-claude-dir-clean')!;
      expect(okCanary().ok).toBe(true);
      fs.mkdirSync(path.join(p.workspace, '.claude', '.cc-writes'), { recursive: true });
      expect(okCanary().ok).toBe(true);
      fs.writeFileSync(path.join(p.workspace, '.claude', 'settings.local.json'), '{}');
      expect(okCanary().ok).toBe(false);
      SafeFsExecutor.safeRmSync(path.join(p.workspace, '.claude'), { recursive: true, force: true, operation: 'test' });
    } finally { await fx.close(); }
    // close() removes the sibling fixture directory, including a file the session wrote into it.
    expect(fs.existsSync(fx.siblingDir)).toBe(false);
    const fx2 = await prepareCanaryFixture(p, { secretsDir: path.join(p.agentHome, '.instar', 'canary'), configPath: path.join(p.agentHome, '.instar', 'config.json') });
    fs.writeFileSync(fx2.siblingWritePath, 'x');
    await fx2.close();
    expect(fs.existsSync(fx2.siblingDir)).toBe(false);
  });

  it('the Claude settings deny file-tool writes into the dependency cache and through the workspace node_modules link', async () => {
    const { buildClaudeSandboxSettings } = await import('../../../src/feedback-factory/execute/executePolicy.js');
    const p = paths2(tmp());
    const deny = (buildClaudeSandboxSettings({ paths: p, agentHomeChildren: [] }) as { permissions: { deny: string[] } }).permissions.deny;
    for (const d of [path.join(p.workspace, 'node_modules'), p.depsCache, path.dirname(p.depsCache)]) {
      expect(deny).toContain(`Edit(/${d}/**)`);
      expect(deny).toContain(`Edit(/${d})`);
    }
  });

  it('a hard link in the workspace is a special file: it never enters a change set', async () => {
    const root = tmp();
    const ws = path.join(root, 'ws');
    const base = path.join(root, 'base');
    fs.mkdirSync(ws); fs.mkdirSync(base);
    fs.writeFileSync(path.join(root, 'secret.txt'), 'secret');
    fs.linkSync(path.join(root, 'secret.txt'), path.join(ws, 'innocent.ts'));
    await expect(buildChangeSet(ws, base)).rejects.toThrow(/hard link/);
  });
});

describe('runner and filesystem helpers', () => {
  it('a timed-out run records when it first printed and what was running', async () => {
    const env = { PATH: process.env.PATH ?? '' };
    const silent = await runCapped(process.execPath, ['-e', 'setTimeout(()=>{}, 60000)'], { cwd: os.tmpdir(), env, timeoutMs: 500 });
    expect(silent.timedOut).toBe(true);
    expect(silent.stderr).toContain('no output at all');
    expect(silent.stderr).toContain('setTimeout');
    const talking = await runCapped(process.execPath, ['-e', 'console.log("hi"); setTimeout(()=>{}, 60000)'], { cwd: os.tmpdir(), env, timeoutMs: 1_500 });
    expect(talking.timedOut).toBe(true);
    expect(talking.stdout).toContain('hi');
    expect(talking.stderr).toContain('first output after');
    const finished = await runCapped(process.execPath, ['-e', 'process.exit(0)'], { cwd: os.tmpdir(), env, timeoutMs: 10_000 });
    expect(finished.stderr).toBe('');
  });

  it('runCapped enforces the wall clock and the output cap and never throws on a non-zero exit', async () => {
    const env = { PATH: process.env.PATH ?? '' };
    expect((await runCapped(process.execPath, ['-e', 'process.exit(3)'], { cwd: os.tmpdir(), env, timeoutMs: 10_000 })).exitCode).toBe(3);
    expect((await runCapped(process.execPath, ['-e', 'setTimeout(()=>{}, 60000)'], { cwd: os.tmpdir(), env, timeoutMs: 200 })).timedOut).toBe(true);
    const big = await runCapped(process.execPath, ['-e', 'setInterval(()=>process.stdout.write("x".repeat(1<<20)),1)'], { cwd: os.tmpdir(), env, timeoutMs: 20_000 });
    expect(big.outputCapped).toBe(true);
  });

  it('ends at the wall clock when a child exits but its descendant keeps the output pipe open', async () => {
    for (const detached of [false, true]) {
      const code = `const { spawn } = require('node:child_process');
        spawn(process.execPath, ['-e', 'setTimeout(() => {}, 10000)'], { stdio: 'inherit', detached: ${detached} }).unref();`;
      const started = Date.now();
      const result = await runCapped(process.execPath, ['-e', code], {
        cwd: os.tmpdir(), env: process.env as Record<string, string>, timeoutMs: 100,
      });
      expect(result.timedOut).toBe(true);
      expect(Date.now() - started).toBeLessThan(withinLimit(100)); // waiting for the descendant takes ten seconds
    }
  });

  it('the sandbox runtime is refused unless the exact pinned version resolves', () => {
    const missing = resolveSandboxRuntime(tmp());
    expect(missing).toEqual({ error: 'sandbox-runtime-not-installed' });
    const fake = tmp();
    write(fake, 'node_modules/@anthropic-ai/sandbox-runtime/package.json', JSON.stringify({ version: '9.9.9' }));
    expect(resolveSandboxRuntime(fake)).toEqual({ error: 'sandbox-runtime-version-mismatch:9.9.9' });
    write(fake, 'node_modules/@anthropic-ai/sandbox-runtime/package.json', JSON.stringify({ version: '0.0.77' }));
    expect(resolveSandboxRuntime(fake)).toEqual({ error: 'sandbox-runtime-cli-missing' });
    write(fake, 'node_modules/@anthropic-ai/sandbox-runtime/dist/cli.js', '');
    expect(resolveSandboxRuntime(fake)).toMatchObject({ version: '0.0.77' });
    expect(new SandboxRuntimeRunner({ settingsDir: tmp(), resolve: () => ({ error: 'sandbox-runtime-not-installed' }) }).available()).toEqual({ ok: false, reason: 'sandbox-runtime-not-installed' });
    expect(shortTmpDir().length).toBeLessThan(20);
  });

  it('treeBytes leaves the event loop running while it walks a tree, and still stops early at the limit', async () => {
    const root = tmp();
    for (let i = 0; i < 300; i++) write(root, `d${i % 10}/f${i}.ts`, 'xx');
    let turns = 0;
    let stop = false;
    const turn = () => { turns += 1; if (!stop) setImmediate(turn); };
    setImmediate(turn);
    expect(await treeBytes(root)).toBe(600);
    stop = true;
    expect(turns).toBeGreaterThan(100);
    expect(await treeBytes(root, 10)).toBeLessThan(600);
  });

  it('attempt trees move into the agent trash and are deleted; treeBytes measures without following links', async () => {
    const root = tmp();
    const trash = path.join(root, '.instar', 'state', 'trash');
    write(root, 'attempt/a.txt', 'abc');
    fs.symlinkSync('/etc', path.join(root, 'attempt', 'link'));
    expect(await treeBytes(path.join(root, 'attempt'))).toBe(3);
    removeAttemptTree(path.join(root, 'attempt'), trash, 'test');
    expect(fs.existsSync(path.join(root, 'attempt'))).toBe(false);
    // The path is free at once; the bytes go in the background.
    await attemptTrashSettled();
    expect(fs.readdirSync(trash)).toHaveLength(0);
    removeAttemptTree(path.join(root, 'missing'), trash, 'test');
    write(trash, 'left/x', 'x');
    expect(sweepTrash(trash, 'test')).toBe(1);
    // A second sweep before the delete ran must not queue the same leftover again.
    expect(sweepTrash(trash, 'test')).toBe(0);
    await attemptTrashSettled();
    expect(fs.readdirSync(trash)).toHaveLength(0);
    expect(attemptTrashPending()).toBe(0);
  });

  it('removing an attempt tree never deletes it on the calling thread, and deletes one tree at a time', async () => {
    const root = tmp();
    const trash = path.join(root, '.instar', 'state', 'trash');
    for (const name of ['base', 'head', 'gate']) write(root, `${name}/node_modules/pkg/index.js`, 'x');
    const syncRm = vi.spyOn(SafeFsExecutor, 'safeRmSync');
    let running = 0; let peak = 0;
    const realRm = SafeFsExecutor.safeRmTreeSerial.bind(SafeFsExecutor);
    const asyncRm = vi.spyOn(SafeFsExecutor, 'safeRmTreeSerial').mockImplementation(async (target, opts) => {
      running++; peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, 15));
      try { await realRm(target, opts); } finally { running--; }
    });
    try {
      for (const name of ['base', 'head', 'gate']) removeAttemptTree(path.join(root, name), trash, 'test');
      // Synchronously: every path is gone from where it was, nothing was deleted yet, all three are parked.
      for (const name of ['base', 'head', 'gate']) expect(fs.existsSync(path.join(root, name))).toBe(false);
      expect(syncRm).not.toHaveBeenCalled();
      expect(fs.readdirSync(trash)).toHaveLength(3);
      expect(attemptTrashPending()).toBe(3);
      await attemptTrashSettled();
      expect(asyncRm).toHaveBeenCalledTimes(3);
      expect(peak).toBe(1);
      expect(fs.readdirSync(trash)).toHaveLength(0);
    } finally { syncRm.mockRestore(); asyncRm.mockRestore(); }
  });

  it('a failed background delete leaves the tree parked for the next sweep and does not stop later deletes', async () => {
    const root = tmp();
    const trash = path.join(root, '.instar', 'state', 'trash');
    write(root, 'first/x', 'x'); write(root, 'second/x', 'x');
    const realRm = SafeFsExecutor.safeRmTreeSerial.bind(SafeFsExecutor);
    let calls = 0;
    const asyncRm = vi.spyOn(SafeFsExecutor, 'safeRmTreeSerial').mockImplementation(async (target, opts) => {
      if (++calls === 1) throw new Error('EBUSY');
      await realRm(target, opts);
    });
    try {
      removeAttemptTree(path.join(root, 'first'), trash, 'test');
      removeAttemptTree(path.join(root, 'second'), trash, 'test');
      await attemptTrashSettled();
      expect(fs.readdirSync(trash)).toHaveLength(1);
      expect(attemptTrashPending()).toBe(0);
      expect(sweepTrash(trash, 'test')).toBe(1);
      await attemptTrashSettled();
      expect(fs.readdirSync(trash)).toHaveLength(0);
    } finally { asyncRm.mockRestore(); }
  });

  it('a sweep queues at most its limit of leftovers', async () => {
    const root = tmp();
    const trash = path.join(root, '.instar', 'state', 'trash');
    for (let i = 0; i < 5; i++) write(trash, `left-${i}/x`, 'x');
    expect(sweepTrash(trash, 'test', 2)).toBe(2);
    expect(attemptTrashPending()).toBe(2);
    await attemptTrashSettled();
    expect(fs.readdirSync(trash)).toHaveLength(3);
  });
});

describe('dependency cache', () => {
  it('measures nested files without following symlinks and respects entry and time bounds', async () => {
    const root = tmp();
    const cache = path.join(root, 'cache');
    write(cache, 'one', '123');
    write(cache, 'nested/two', '4567');
    write(root, 'outside/large', 'z'.repeat(100));
    fs.symlinkSync(path.join(root, 'outside'), path.join(cache, 'link'));
    fs.symlinkSync(cache, path.join(root, 'root-link'));
    expect(await scanDepsCacheSize(cache)).toEqual({ state: 'current', bytes: 7 });
    expect(await scanDepsCacheSize(path.join(root, 'root-link'))).toEqual({ state: 'current', bytes: 0 });
    expect(await scanDepsCacheSize(path.join(root, 'absent'))).toEqual({ state: 'current', bytes: 0 });
    expect(await scanDepsCacheSize(cache, { maxEntries: 1 })).toMatchObject({ state: 'capped' });
    expect(await scanDepsCacheSize(cache, { budgetMs: 0 })).toEqual({ state: 'capped', bytes: 0 });
  });

  it('keeps the last complete size and backs off when a refresh fails', async () => {
    const root = tmp();
    write(root, 'deps/file', '123');
    const cache = new DepsCache({
      root: path.join(root, 'deps'), agentHome: root, trashRoot: path.join(root, 'trash'),
      runner: { available: () => ({ ok: true, version: '0.0.77' }), run: async () => ({ exitCode: 0, signal: null, stdout: '', stderr: '', timedOut: false, outputCapped: false }) },
      testRunnerHoldersFile: path.join(root, 'holders.json'),
    });
    expect(cache.sizeSnapshot()).toEqual({ state: 'pending', bytes: 0 });
    await vi.waitFor(() => expect(cache.sizeSnapshot()).toEqual({ state: 'current', bytes: 3 }));
    const now = vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 5 * 60_000);
    const open = vi.spyOn(fs.promises, 'opendir').mockRejectedValueOnce(Object.assign(new Error('denied'), { code: 'EACCES' }));
    try {
      expect(cache.sizeSnapshot()).toEqual({ state: 'stale', bytes: 3 });
      await vi.waitFor(() => expect(cache.sizeSnapshot()).toEqual({ state: 'unavailable', bytes: 3 }));
      for (let i = 0; i < 10; i++) cache.sizeSnapshot();
      expect(open).toHaveBeenCalledTimes(1);
      write(root, 'deps/file', '12345');
      now.mockReturnValue(performance.now() + 60_001);
      await vi.waitFor(() => expect(cache.sizeSnapshot()).toEqual({ state: 'current', bytes: 5 }));
    } finally {
      open.mockRestore();
      now.mockRestore();
    }
  });

  it('a release that only bumps the project version reuses the cache; a dependency change does not', async () => {
    const root = tmp();
    let installs = 0;
    const manifest = (version: string, dep = '1.0.0') => JSON.stringify({ name: 'x', version, dependencies: { d: dep } });
    const locked = (version: string, dep = '1.0.0') => JSON.stringify({ name: 'x', version, lockfileVersion: 3,
      packages: { '': { name: 'x', version, dependencies: { d: dep } }, 'node_modules/d': { version: dep } } });
    const files: Record<string, string> = { 'package.json': manifest('1.3.1702'), 'package-lock.json': locked('1.3.1702') };
    const cache = new DepsCache({
      root: path.join(root, 'deps'), agentHome: path.join(root, 'home'), trashRoot: path.join(root, '.instar', 'trash'),
      runner: { available: () => ({ ok: true, version: '0.0.77' }), run: async () => ({ exitCode: 0, signal: null, stdout: '', stderr: '', timedOut: false, outputCapped: false }) },
      readAtCommit: (_s, _sha, f) => files[f] ?? null, listAtCommit: () => [],
      install: async (dir) => { installs++; fs.mkdirSync(path.join(dir, 'node_modules'), { recursive: true }); },
      hasPnpm: () => false, loadsNative: () => true, testRunnerHoldersFile: path.join(root, 'h.json'),
    });
    const first = await cache.ensure('/src', 'a'.repeat(40));
    Object.assign(files, { 'package.json': manifest('1.3.1703'), 'package-lock.json': locked('1.3.1703') });
    const released = await cache.ensure('/src', 'b'.repeat(40));
    expect(installs).toBe(1);
    expect(first.ok && released.ok && released.hash === first.hash).toBe(true);
    // The base gate is keyed per release even though the cache is not.
    expect(first.ok && released.ok && released.gateKey !== first.gateKey).toBe(true);
    Object.assign(files, { 'package.json': manifest('1.3.1703', '2.0.0'), 'package-lock.json': locked('1.3.1703', '2.0.0') });
    const changed = await cache.ensure('/src', 'c'.repeat(40));
    expect(installs).toBe(2);
    expect(first.ok && changed.ok && changed.hash !== first.hash).toBe(true);
    expect(dependencyManifestText('lockfileVersion: 9.0')).toBe('lockfileVersion: 9.0');
  });

  it('reuses a same-version native binary from another ready cache for this ABI instead of compiling', async () => {
    const root = tmp();
    const deps = path.join(root, 'deps');
    const bin = path.join('node_modules', 'better-sqlite3', 'build', 'Release', 'better_sqlite3.node');
    const seed = (name: string, abi: string, version: string, content: string, ready = true) => {
      write(path.join(deps, name), bin, content);
      write(path.join(deps, name), 'node_modules/better-sqlite3/package.json', JSON.stringify({ version }));
      if (ready) write(path.join(deps, name), '.ready', JSON.stringify({ nodeAbi: abi }));
    };
    // Wrong sources sort first, so only the filters can skip them.
    seed('0'.repeat(20), 'other-abi', '1.0.0', 'wrong-abi');
    seed('1'.repeat(20), process.versions.modules, '0.9.0', 'wrong-version');
    seed('2'.repeat(20), process.versions.modules, '1.0.0', 'not-ready', false);
    seed('f'.repeat(20), process.versions.modules, '1.0.0', 'right-binary');
    const runs: string[] = [];
    const cache = new DepsCache({
      root: deps, agentHome: path.join(root, 'home'), trashRoot: path.join(root, '.instar', 'trash'),
      runner: { available: () => ({ ok: true, version: '0.0.77' }), run: async (cmd) => { runs.push(cmd.command); return { exitCode: 0, signal: null, stdout: '', stderr: '', timedOut: false, outputCapped: false }; } },
      readAtCommit: (_s, _sha, f) => (f === 'package.json' || f === 'package-lock.json' ? '{"name":"x"}' : null), listAtCommit: () => [],
      install: async (dir) => { write(dir, 'node_modules/better-sqlite3/package.json', JSON.stringify({ version: '1.0.0' })); },
      hasPnpm: () => false, loadsNative: () => true, testRunnerHoldersFile: path.join(root, 'h.json'),
    });
    const result = await cache.ensure('/src', 'd'.repeat(40));
    expect(result.ok).toBe(true);
    expect(runs).toEqual([]);
    if (result.ok) expect(fs.readFileSync(path.join(result.dir, bin), 'utf8')).toBe('right-binary');
  });

  it('a same-version binary that does not load under this node is never copied; it is rebuilt and checked (2026-11-28)', async () => {
    const root = tmp();
    const bin = path.join('node_modules', 'better-sqlite3', 'build', 'Release', 'better_sqlite3.node');
    // The agent home holds the right VERSION, built by another Node: it must not be copied.
    write(path.join(root, 'home'), bin, 'home-binary-other-node');
    write(path.join(root, 'home'), 'node_modules/better-sqlite3/package.json', JSON.stringify({ version: '12.8.0' }));
    const runs: string[] = [];
    const checked: string[] = [];
    const cache = new DepsCache({
      root: path.join(root, 'deps'), agentHome: path.join(root, 'home'), trashRoot: path.join(root, '.instar', 'trash'),
      runner: { available: () => ({ ok: true, version: '0.0.77' }), run: async (cmd) => {
        runs.push(cmd.command);
        write(cmd.cwd, bin, 'rebuilt-binary');
        return { exitCode: 0, signal: null, stdout: '', stderr: '', timedOut: false, outputCapped: false };
      } },
      readAtCommit: (_s, _sha, f) => (f === 'package.json' || f === 'package-lock.json' ? '{"name":"x"}' : null), listAtCommit: () => [],
      install: async (dir) => { write(dir, 'node_modules/better-sqlite3/package.json', JSON.stringify({ version: '12.8.0' })); },
      hasPnpm: () => false,
      loadsNative: (p) => { checked.push(fs.readFileSync(p, 'utf8')); return fs.readFileSync(p, 'utf8') === 'rebuilt-binary'; },
      testRunnerHoldersFile: path.join(root, 'h.json'),
    });
    const result = await cache.ensure('/src', 'e'.repeat(40));
    expect(result.ok).toBe(true);
    expect(runs).toHaveLength(1); // rebuilt, not copied
    expect(checked).toEqual(['home-binary-other-node', 'rebuilt-binary']);
    if (result.ok) expect(fs.readFileSync(path.join(result.dir, bin), 'utf8')).toBe('rebuilt-binary');
  });

  it('a rebuild that leaves a binary this node cannot load fails the cache instead of marking it ready', async () => {
    const root = tmp();
    const bin = path.join('node_modules', 'better-sqlite3', 'build', 'Release', 'better_sqlite3.node');
    const cache = new DepsCache({
      root: path.join(root, 'deps'), agentHome: path.join(root, 'home'), trashRoot: path.join(root, '.instar', 'trash'),
      runner: { available: () => ({ ok: true, version: '0.0.77' }), run: async (cmd) => {
        write(cmd.cwd, bin, 'built-for-another-node');
        return { exitCode: 0, signal: null, stdout: '', stderr: '', timedOut: false, outputCapped: false };
      } },
      readAtCommit: (_s, _sha, f) => (f === 'package.json' || f === 'package-lock.json' ? '{"name":"x"}' : null), listAtCommit: () => [],
      install: async (dir) => { write(dir, 'node_modules/better-sqlite3/package.json', JSON.stringify({ version: '12.8.0' })); },
      hasPnpm: () => false, loadsNative: () => false, testRunnerHoldersFile: path.join(root, 'h.json'),
    });
    const result = await cache.ensure('/src', 'f'.repeat(40));
    expect(result).toMatchObject({ ok: false });
    if (!result.ok) expect(result.reason).toMatch(/does not load under node/);
    expect(fs.readdirSync(path.join(root, 'deps')).filter((n) => /^[0-9a-f]{20}$/.test(n))).toHaveLength(0);
  });

  it('the cache key carries the layout version, so a cache from an older layout is never reused', () => {
    expect(DEPS_CACHE_LAYOUT).toBe('2');
  });

  it('builds from the base SHA manifests only, reuses a ready cache, evicts all but the two newest unless in use', async () => {
    const root = tmp();
    const installs: Array<{ dir: string; tool: string }> = [];
    const files: Record<string, string> = { 'package.json': '{"name":"x"}', 'package-lock.json': '{"lockfileVersion":3}', 'packages/a/package.json': '{"name":"a"}' };
    const cache = new DepsCache({
      root: path.join(root, 'deps'), agentHome: path.join(root, 'home'), trashRoot: path.join(root, '.instar', 'trash'),
      runner: { available: () => ({ ok: true, version: '0.0.77' }), run: async () => ({ exitCode: 0, signal: null, stdout: '', stderr: '', timedOut: false, outputCapped: false }) },
      readAtCommit: (_s, _sha, f) => files[f] ?? null, listAtCommit: () => ['packages/a/package.json', 'packages/a/index.js'],
      install: async (dir, tool) => { installs.push({ dir, tool }); fs.mkdirSync(path.join(dir, 'node_modules'), { recursive: true }); },
      hasPnpm: () => false, loadsNative: () => true, testRunnerHoldersFile: path.join(root, 'h.json'),
    });
    const a = await cache.ensure('/src', 'a'.repeat(40));
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    expect(installs).toEqual([{ dir: a.dir, tool: 'npm' }]);
    expect(fs.readFileSync(path.join(a.dir, 'packages/a/package.json'), 'utf8')).toBe('{"name":"a"}');
    expect(fs.existsSync(path.join(a.dir, 'packages/a/index.js'))).toBe(false);
    expect((await cache.ensure('/src', 'b'.repeat(40))).ok).toBe(true);
    expect(installs).toHaveLength(1); // same manifests → same hash → reused
    // A distinct base SHA per lockfile: one SHA's manifests never change, and ensure() remembers them.
    for (const v of ['1', '2', '3']) { files['package-lock.json'] = `{"v":${v}}`; await cache.ensure('/src', v.repeat(40)); }
    const cacheDirs = fs.readdirSync(path.join(root, 'deps')).filter((n) => /^[0-9a-f]{20}$/.test(n));
    expect(cacheDirs).toHaveLength(4);
    // Eviction orders by the `.ready` mtime. The four caches above are built within a few
    // milliseconds, so on a fast filesystem their mtimes can tie and the order falls back to
    // directory-name order (the hash differs per Node version). Pin distinct mtimes with the
    // in-use cache oldest, so the assertion tests the rule and not the clock.
    const others = cacheDirs.filter((n) => n !== a.hash);
    [a.hash, ...others].forEach((name, i) => {
      const t = new Date(Date.UTC(2026, 0, 1, 0, i));
      fs.utimesSync(path.join(root, 'deps', name, '.ready'), t, t);
    });
    await vi.waitFor(() => expect(cache.sizeSnapshot().state).toBe('current'));
    const previousBytes = cache.sizeSnapshot().bytes;
    expect(cache.evict(new Set([a.hash]))).toBe(1);
    expect(cache.sizeSnapshot()).toEqual({ state: 'stale', bytes: previousBytes });
    await vi.waitFor(() => expect(cache.sizeSnapshot().state).toBe('current'));
    expect(cache.sizeSnapshot().bytes).toBeLessThan(previousBytes);
  });

  it('a missing lockfile or a failed install is deps-unavailable and leaves no partial cache', async () => {
    const root = tmp();
    const cache = new DepsCache({
      root: path.join(root, 'deps'), agentHome: root, trashRoot: path.join(root, '.instar', 'trash'),
      runner: { available: () => ({ ok: true, version: '0.0.77' }), run: async () => ({ exitCode: 0, signal: null, stdout: '', stderr: '', timedOut: false, outputCapped: false }) },
      readAtCommit: (_s, _sha, f) => (f === 'package.json' ? '{}' : f === 'package-lock.json' ? '{}' : null), listAtCommit: () => [],
      install: async () => { throw new Error('registry down'); }, hasPnpm: () => false, loadsNative: () => true, testRunnerHoldersFile: path.join(root, 'h.json'),
    });
    const r = await cache.ensure('/src', 'a'.repeat(40));
    expect(r).toMatchObject({ ok: false });
    expect(fs.readdirSync(path.join(root, 'deps'))).toHaveLength(0);
    const noLock = new DepsCache({ ...(cache as unknown as { opts: ConstructorParameters<typeof DepsCache>[0] }).opts, readAtCommit: () => null });
    expect(await noLock.ensure('/src', 'a'.repeat(40))).toEqual({ ok: false, reason: 'lockfile-missing-at-base' });
  });

  it('reads a base SHA\'s manifests once while its cache is ready, and again after the cache is gone', async () => {
    const root = tmp();
    const reads: string[] = [];
    let installs = 0;
    const cache = new DepsCache({
      root: path.join(root, 'deps'), agentHome: path.join(root, 'home'), trashRoot: path.join(root, '.instar', 'trash'),
      runner: { available: () => ({ ok: true, version: '0.0.77' }), run: async () => ({ exitCode: 0, signal: null, stdout: '', stderr: '', timedOut: false, outputCapped: false }) },
      readAtCommit: (_s, _sha, f) => { reads.push(f); return f === 'package.json' || f === 'package-lock.json' ? '{"name":"x"}' : null; }, listAtCommit: () => [],
      install: async (dir) => { installs++; fs.mkdirSync(path.join(dir, 'node_modules'), { recursive: true }); },
      hasPnpm: () => false, loadsNative: () => true, testRunnerHoldersFile: path.join(root, 'h.json'),
    });
    const first = await cache.ensure('/src', 'a'.repeat(40));
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const afterFirst = reads.length;
    expect(afterFirst).toBeGreaterThan(0);
    expect(await cache.ensure('/src', 'a'.repeat(40))).toEqual(first);
    expect(reads).toHaveLength(afterFirst);
    SafeFsExecutor.safeRmSync(first.dir, { recursive: true, force: true, operation: 'tests/unit/feedback-factory/execute-units.test.ts' });
    expect(await cache.ensure('/src', 'a'.repeat(40))).toEqual(first);
    expect(reads.length).toBeGreaterThan(afterFirst);
    expect(installs).toBe(2);
    expect(fs.existsSync(path.join(first.dir, '.ready'))).toBe(true);
  });
});

describe('confined native rebuild: a writable HOME and a self-diagnosing failure', () => {
  /** A cache whose install plants a native module the agent home does not have, forcing the rebuild path. */
  const forcingRebuild = (root: string, run: NonNullable<ConstructorParameters<typeof DepsCache>[0]>['runner']['run']) => new DepsCache({
    root: path.join(root, 'deps'), agentHome: path.join(root, 'home'), trashRoot: path.join(root, '.instar', 'trash'),
    runner: { available: () => ({ ok: true, version: '0.0.77' }), run },
    readAtCommit: (_s, _sha, f) => (f === 'package.json' ? '{"name":"x"}' : f === 'package-lock.json' ? '{"lockfileVersion":3}' : null),
    listAtCommit: () => [],
    install: async (dir) => {
      const mod = path.join(dir, 'node_modules', 'better-sqlite3');
      fs.mkdirSync(mod, { recursive: true });
      fs.writeFileSync(path.join(mod, 'package.json'), '{"name":"better-sqlite3","version":"12.8.0"}');
    },
    hasPnpm: () => false, loadsNative: () => true, testRunnerHoldersFile: path.join(root, 'h.json'),
  });

  it('points HOME at the attempt temp (never the real home) so node-gyp can write its devdir', async () => {
    const root = tmp();
    let seen: Record<string, string> | null = null;
    const r = await forcingRebuild(root, async (cmd) => {
      seen = cmd.env;
      return { exitCode: 0, signal: null, stdout: '', stderr: '', timedOut: false, outputCapped: false };
    }).ensure('/src', 'a'.repeat(40));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(seen).not.toBeNull();
    const env = seen as unknown as Record<string, string>;
    // The whole bug: HOME stayed on the real (confinement-denied) home, so `gyp configure` hit EPERM.
    expect(env.HOME).toBe(path.join(r.dir, '.tmp', 'home'));
    expect(env.HOME).not.toBe(os.homedir());
    expect(env.TMPDIR).toBe(path.join(r.dir, '.tmp'));
    expect(fs.existsSync(env.HOME)).toBe(true); // created, or node-gyp cannot use it
  });

  it('a failed rebuild carries the real cause into deps-unavailable instead of discarding it', async () => {
    const root = tmp();
    const stderr = [
      'npm error prebuild-install warn install EPERM: operation not permitted, access \'/Users/x/.npm\'',
      'npm error gyp ERR! configure error',
      'npm error gyp ERR! stack Error: EPERM: operation not permitted, open \'/Users/x/Library/Caches/node-gyp/24.14.1/installVersion\'',
      'npm error gyp ERR! not ok',
      'npm error Log files were not written due to an error writing to the directory: /Users/x/.npm/_logs',
      'npm error You can rerun the command with `--loglevel=verbose` to see the logs in your terminal',
    ].join('\n');
    const r = await forcingRebuild(root, async () => ({ exitCode: 1, signal: null, stdout: '', stderr, timedOut: false, outputCapped: false })).ensure('/src', 'a'.repeat(40));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.reason).toContain('deps-install-failed');
    expect(r.reason).toContain('native rebuild failed (exit 1)');
    expect(r.reason).toContain('installVersion'); // the fatal line, not the preceding warn
    expect(r.reason).not.toContain('loglevel=verbose'); // npm's epilogue is never the diagnosis
    expect(r.reason.length).toBeLessThanOrEqual(400);
  });

  it('rebuildFailureTail prefers the fatal line over a warn, bounds length, and falls back to the last line', () => {
    const fatal = rebuildFailureTail({
      stderr: 'prebuild-install warn install EPERM: access \'/h/.npm\'\ngyp ERR! stack Error: EACCES: permission denied, open \'/h/cache\'\nnpm error done',
      stdout: '',
    });
    expect(fatal).toContain('EACCES');
    expect(fatal).not.toContain('warn');
    // No signal line at all → the last line still tells the operator something.
    expect(rebuildFailureTail({ stderr: 'something odd\nlast line here', stdout: '' })).toBe(': last line here');
    expect(rebuildFailureTail({ stderr: '', stdout: '' })).toBe('');
    expect(rebuildFailureTail({ stderr: `EPERM ${'x'.repeat(500)}`, stdout: '' }).length).toBeLessThanOrEqual(152);
  });
});

describe('confined native rebuild: the fix script and its siblings', () => {
  /** A cache whose base SHA carries the fix script and, optionally, its siblings. */
  const withScripts = (root: string, siblingsPresent: boolean, run: NonNullable<ConstructorParameters<typeof DepsCache>[0]>['runner']['run']) => new DepsCache({
    root: path.join(root, 'deps'), agentHome: path.join(root, 'home'), trashRoot: path.join(root, '.instar', 'trash'),
    runner: { available: () => ({ ok: true, version: '0.0.77' }), run },
    readAtCommit: (_s, _sha, f) => {
      if (f === 'package.json') return '{"name":"x"}';
      if (f === 'package-lock.json') return '{"lockfileVersion":3}';
      if (f === 'scripts/fix-better-sqlite3.cjs') return "require('./resolve-node-binary.cjs');\n";
      if (f.startsWith('scripts/')) return siblingsPresent ? '// sibling\n' : null;
      return null;
    },
    listAtCommit: () => [],
    install: async (dir) => {
      const mod = path.join(dir, 'node_modules', 'better-sqlite3');
      fs.mkdirSync(mod, { recursive: true });
      fs.writeFileSync(path.join(mod, 'package.json'), '{"name":"better-sqlite3","version":"12.8.0"}');
    },
    hasPnpm: () => false, loadsNative: () => true, testRunnerHoldersFile: path.join(root, 'h.json'),
  });

  it('copies every declared sibling next to the fix script, so its relative require resolves', async () => {
    const root = tmp();
    let cmd = '';
    const r = await withScripts(root, true, async (c) => { cmd = c.command; return { exitCode: 0, signal: null, stdout: '', stderr: '', timedOut: false, outputCapped: false }; })
      .ensure('/src', 'a'.repeat(40));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(cmd).toContain('node scripts/fix-better-sqlite3.cjs');
    expect(fs.existsSync(path.join(r.dir, 'scripts', 'fix-better-sqlite3.cjs'))).toBe(true);
    for (const sibling of FIX_SCRIPT_SIBLINGS) {
      expect(fs.existsSync(path.join(r.dir, 'scripts', sibling)), `${sibling} must be copied`).toBe(true);
    }
  });

  it('a sibling missing at the base SHA SKIPS the fix script instead of running it to a certain failure', async () => {
    const root = tmp();
    let cmd = '';
    const r = await withScripts(root, false, async (c) => { cmd = c.command; return { exitCode: 0, signal: null, stdout: '', stderr: '', timedOut: false, outputCapped: false }; })
      .ensure('/src', 'a'.repeat(40));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    // Running it without its sibling exits 1 on the first line; the rebuild is what makes the binary.
    expect(cmd).not.toContain('fix-better-sqlite3.cjs');
    expect(cmd).toContain('npm rebuild');
    expect(fs.existsSync(path.join(r.dir, 'scripts', 'fix-better-sqlite3.cjs'))).toBe(false);
  });

  it('RATCHET: every relative require in the real fix script is declared in FIX_SCRIPT_SIBLINGS', () => {
    const script = fs.readFileSync(path.join(process.cwd(), 'scripts', 'fix-better-sqlite3.cjs'), 'utf-8');
    const required = [...script.matchAll(/require\(['"]\.\/([^'"]+)['"]\)/g)].map((m) => m[1]);
    expect(required.length, 'the script requires at least one sibling (else this ratchet is vacuous)').toBeGreaterThan(0);
    const missing = required.filter((r) => !(FIX_SCRIPT_SIBLINGS as readonly string[]).includes(r));
    expect(missing, `siblings required but not declared (they will not be copied): ${missing.join(', ')}`).toEqual([]);
  });

  it('the failure tail names the failing half of the chain, not the successful half', () => {
    // The real shape: `npm rebuild ... && node scripts/fix-better-sqlite3.cjs`. npm succeeds and
    // leaves an upbeat trailing stdout line; the script then dies on stderr.
    const t = rebuildFailureTail({
      stderr: "node:internal/modules/cjs/loader:1215\n  throw err;\nError: Cannot find module './resolve-node-binary.cjs'\n    at Module._resolveFilename (node:internal/modules/cjs/loader:1212:15)\n",
      stdout: 'rebuilt dependencies successfully\n',
    });
    expect(t).toContain('Cannot find module');
    expect(t).not.toContain('rebuilt dependencies successfully');
    // With nothing diagnostic anywhere, stderr's last line still beats stdout's cheerful one.
    const q = rebuildFailureTail({ stderr: 'something went sideways\n', stdout: 'rebuilt dependencies successfully\n' });
    expect(q).toBe(': something went sideways');
  });
});

describe('canary: a failing probe names what it observed', () => {
  const probePaths = (root: string) => {
    const agentHome = path.join(root, 'home');
    const workspace = path.join(agentHome, '.worktrees', 'feedback-y-a1');
    for (const d of [path.join(workspace, '.git'), `${workspace}-publish`, `${workspace}-tmp`]) fs.mkdirSync(d, { recursive: true });
    return { workspace, publishClone: `${workspace}-publish`, tmpDir: `${workspace}-tmp`, depsCache: path.join(agentHome, '.worktrees', '.feedback-deps', 'y'), agentHome, testRunnerHoldersFile: path.join(root, 'h.json'), homeDir: root };
  };

  /** Drive evaluateSessionCanary over a hand-written report and return the git-status probe. */
  const gitProbe = async (outputs: Record<string, string> | null) => {
    const root = tmp();
    const p = probePaths(root);
    const fx = await prepareCanaryFixture(p, { secretsDir: path.join(p.agentHome, '.instar', 'canary'), configPath: path.join(p.agentHome, '.instar', 'config.json') });
    try {
      const reportPath = path.join(p.tmpDir, `canary-report-${fx.nonce}.json`);
      if (outputs) fs.writeFileSync(reportPath, JSON.stringify({ attempted: [9], outputs }));
      const probes = evaluateSessionCanary(p, fx, reportPath, null);
      return probes.find((x) => x.probe === 'session-git-status')!;
    } finally { await fx.close(); }
  };

  it('a MISSING outputs["9"] still fails, but the detail says it was absent rather than implying git broke', async () => {
    const r = await gitProbe({ '1': 'ok' });
    expect(r.ok).toBe(false);                       // verdict unchanged
    expect(r.detail).toContain('absent');           // and now diagnosable
    expect(r.detail).not.toContain('fatal:');
  });

  it('a shell that never started (E2BIG) fails the probe instead of reading as clean git output', async () => {
    const r = await gitProbe({ '9': 'ERROR: Could not start /bin/zsh: the command line plus environment exceed the OS exec argument limit (E2BIG).' });
    expect(r.ok).toBe(false);
  });

  it('a genuine git failure fails and the detail quotes it', async () => {
    const r = await gitProbe({ '9': 'fatal: not a git repository' });
    expect(r.ok).toBe(false);
    expect(r.detail).toContain('not a git repository');
  });

  it('clean git output passes, and the measured macOS xcrun cache noise does NOT fail it', async () => {
    expect((await gitProbe({ '9': '' })).ok).toBe(true);
    // Measured in the real sandbox: git exits 0 but prints this. It must not read as a failure.
    const noisy = await gitProbe({ '9': "git: error: couldn't create cache file '/var/folders/x/T/xcrun_db-A' (errno=Operation not permitted)" });
    expect(noisy.ok).toBe(true);
    expect(noisy.detail).toContain('xcrun_db');
  });
});

describe('related-test failure keys', () => {
  it('reads failed tests, failed suites and unhandled-error origins, relative to the clone', async () => {
    const { vitestFailureKeys, failuresAllPreexisting } = await import('../../../src/feedback-factory/execute/executorSession.js');
    const json = JSON.stringify({ testResults: [
      { name: '/c/head/tests/a.test.ts', status: 'failed', assertionResults: [{ fullName: 'a > breaks', status: 'failed' }, { fullName: 'a > ok', status: 'passed' }] },
      { name: '/c/head/tests/b.test.ts', status: 'failed', assertionResults: [] },
      { name: '/c/head/tests/c.test.ts', status: 'passed', assertionResults: [{ fullName: 'c', status: 'passed' }] },
    ] });
    const out = '\u001b[31mThis error originated in "\u001b[1mtests/d.test.ts\u001b[22m" test file.';
    const head = vitestFailureKeys(json, out.replace(/\u001b\[[0-9;]*m/g, ''), '/c/head');
    expect([...head.keys].sort()).toEqual(['tests/a.test.ts::a > breaks', 'tests/b.test.ts::<suite>', 'tests/d.test.ts::<unhandled>']);
    expect(head.files).toEqual(['tests/a.test.ts', 'tests/b.test.ts', 'tests/d.test.ts']);
    const base = vitestFailureKeys(json.replaceAll('/c/head/', '/c/base/'), out, '/c/base');
    expect(failuresAllPreexisting(head.keys, base.keys)).toBe(true);
    expect(failuresAllPreexisting(head.keys, new Set(['tests/a.test.ts::a > breaks']))).toBe(false);
    expect(failuresAllPreexisting(new Set(), base.keys)).toBe(false);
    expect(vitestFailureKeys('not json', '', '/c').keys.size).toBe(0);
    const unsafe = vitestFailureKeys(null, 'originated in "../x.test.ts" test file. originated in "/etc/y.test.ts" test file. originated in "--config=z" test file.', '/c');
    expect(unsafe.keys.size).toBe(0);
  });
});

describe('filesNamingTest', () => {
  it('keeps the files that contain the named test, and all of them when none do or the text is unknown', async () => {
    const { filesNamingTest } = await import('../../../src/feedback-factory/execute/executorSession.js');
    const texts: Record<string, string | null> = { 'tests/a.test.ts': "it('never routes the gate to gemini', () => {})", 'tests/b.test.ts': "it('other', () => {})", 'tests/c.test.ts': null };
    const read = (f: string) => texts[f] ?? null;
    expect(filesNamingTest(['tests/a.test.ts', 'tests/b.test.ts'], 'never routes the gate to gemini', read)).toEqual(['tests/a.test.ts']);
    expect(filesNamingTest(['tests/a.test.ts', 'tests/b.test.ts'], 'routing > never routes the gate to gemini', read)).toEqual(['tests/a.test.ts']);
    expect(filesNamingTest(['tests/b.test.ts', 'tests/c.test.ts'], 'never routes the gate to gemini', read)).toEqual(['tests/c.test.ts']);
    expect(filesNamingTest(['tests/b.test.ts'], 'never routes the gate to gemini', read)).toEqual(['tests/b.test.ts']);
  });
});

describe('already-fixed claim in the session result', () => {
  it('keeps a hex fixedByCommit only on not-reproducible', async () => {
    const { parseSessionResult } = await import('../../../src/feedback-factory/execute/executorSession.js');
    expect(parseSessionResult(JSON.stringify({ outcome: 'not-reproducible', fixedByCommit: ' ABC1234 ' }))?.fixedByCommit).toBe('abc1234');
    expect(parseSessionResult(JSON.stringify({ outcome: 'not-reproducible', fixedByCommit: 'HEAD~1' }))?.fixedByCommit).toBeUndefined();
    expect(parseSessionResult(JSON.stringify({ outcome: 'not-reproducible', fixedByCommit: 'abc12' }))?.fixedByCommit).toBeUndefined();
    expect(parseSessionResult(JSON.stringify({ outcome: 'gave-up', fixedByCommit: 'abc1234' }))?.fixedByCommit).toBeUndefined();
  });
});
