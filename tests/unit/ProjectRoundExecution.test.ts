/**
 * Unit tests for ProjectRoundExecution.runRound.
 *
 * Covers:
 *   - Lock-already-held returns failed without spawning.
 *   - First-attempt complete: verifyMergedItems returns the full set
 *     on first pass, child never spawns.
 *   - Natural exit → verifyMergedItems gates outcome.
 *   - Partially-complete when subset verified.
 *   - Dynamic stop revalidation: itemIds mutation mid-run triggers
 *     relaunch; relaunchCount increments.
 *   - Halt mid-run: haltedAt set while child is running → SIGTERM.
 *   - Worktrees allocated lazily.
 *   - `.worktrees/` is appended to `.git/info/exclude`.
 *
 * The autonomous child is replaced with a harmless `bash -c "..."`
 * command so the test doesn't require `claude` or the autonomous
 * skill on PATH.
 */

import { describe, it, expect, beforeEach, afterAll, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SessionManager } from '../../src/core/SessionManager.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { SessionManagerConfig } from '../../src/core/types.js';
import { configureClaudeChildAuth } from '../../src/core/claudeChildAuth.js';
import { FileClassifier } from '../../src/core/FileClassifier.js';
import { InitiativeTracker } from '../../src/core/InitiativeTracker.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import { readProjectRoundDiagnostic } from '../../src/core/ProjectRoundDiagnostics.js';
import { ProjectRoundLock } from '../../src/core/ProjectRoundLock.js';
import { createProjectRoundExecutor, runRound, type MergedVerificationResult } from '../../src/core/ProjectRoundExecution.js';
import { ProjectRoundWorktrees } from '../../src/core/ProjectRoundWorktrees.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';
import { waitFor } from '../helpers/setup.js';
import { writeStandInScript } from '../helpers/standInScript.js';

/**
 * These stubs return the SAME three-state verdict the real verifier returns, so
 * the tests exercise the contract production runs rather than a simpler one.
 *
 * `notLanded` uses the no-mergeCommitOid reason deliberately: that is exactly
 * what `verifyMergedItemsViaGit` reports for work that has not landed yet, and
 * the runner must read it as work-to-do — never as "could not check", which
 * would stall every fresh round.
 */
const allVerified = (ids: string[]): MergedVerificationResult =>
  ({ verified: new Set(ids), regressed: new Set(), unverifiable: new Map() });
const notLanded = (ids: string[]): MergedVerificationResult =>
  ({
    verified: new Set(),
    regressed: new Set(),
    unverifiable: new Map(ids.map((i) => [i, 'no mergeCommitOid recorded on the item'])),
  });
const someVerified = (verifiedIds: string[], regressedIds: string[]): MergedVerificationResult =>
  ({ verified: new Set(verifiedIds), regressed: new Set(regressedIds), unverifiable: new Map() });

function makeStateDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pre-state-'));
}
let repoTemplate: string | undefined;
afterAll(() => {
  if (repoTemplate) SafeFsExecutor.safeRmSync(repoTemplate, { recursive: true, force: true, operation: 'tests/unit/ProjectRoundExecution.test.ts:template' });
});
/** A private copy, per case, of one repository built once: six git processes per file instead of per case. */
function makeGitRepo(): string {
  repoTemplate ??= buildGitRepo();
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pre-target-'));
  fs.cpSync(repoTemplate, d, { recursive: true });
  return d;
}
function buildGitRepo(): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pre-template-'));
  SafeGitExecutor.run(['init', '-q'], { cwd: d, operation: 'tests/unit/ProjectRoundExecution.test.ts:makeGitRepo' });
  // A commit is required before `git worktree add --detach` will succeed.
  SafeGitExecutor.run(['config', 'user.email', 'test@test'], { cwd: d, operation: 'cfg' });
  SafeGitExecutor.run(['config', 'user.name', 'test'], { cwd: d, operation: 'cfg' });
  fs.writeFileSync(path.join(d, 'README'), 'x');
  SafeGitExecutor.run(['add', '.'], { cwd: d, operation: 'cfg' });
  SafeGitExecutor.run(['commit', '-m', 'init', '-q'], { cwd: d, operation: 'cfg' });
  return d;
}

async function newProject(
  tracker: InitiativeTracker,
  id: string,
  itemIds: string[],
  targetRepo: string
) {
  await tracker.create({
    id,
    title: `Project ${id}`,
    description: 'fixture',
    phases: [{ id: 'overview', name: 'overview' }],
    kind: 'project',
    rounds: [{ name: 'r0', itemIds }],
    targetRepoPath: targetRepo,
  });
  for (const child of itemIds) {
    await tracker.create({
      id: child,
      title: `Item ${child}`,
      description: 'item',
      phases: [{ id: 'p', name: 'p' }],
      parentProjectId: id,
      pipelineStage: 'outline',
    });
  }
}

describe('ProjectRoundExecution.runRound', () => {
  let stateDir: string;
  let targetRepo: string;
  let tracker: InitiativeTracker;

  beforeEach(() => {
    stateDir = makeStateDir();
    targetRepo = makeGitRepo();
    tracker = new InitiativeTracker(stateDir);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    configureClaudeChildAuth(null);
    try { SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/unit/ProjectRoundExecution.test.ts:state' }); } catch { /* ignore */ }
    try { SafeFsExecutor.safeRmSync(targetRepo, { recursive: true, force: true, operation: 'tests/unit/ProjectRoundExecution.test.ts:repo' }); } catch { /* ignore */ }
  });

  it('classifies the child diagnostic root as excluded from sync', () => {
    const classifier = new FileClassifier({ projectDir: targetRepo });
    const diagnostic = path.join(targetRepo, '.instar', 'logs', 'project-round-diagnostics', 'latest.json');
    expect(classifier.classify(diagnostic).strategy).toBe('exclude');
  });

  it.each([false, true])('launches the selected Codex model and records the child exit and stderr (leased=%s)', async (leased) => {
    await newProject(tracker, 'p-profile', ['i1'], targetRepo);
    const binaryPath = path.join(targetRepo, 'codex-fixture');
    writeStandInScript(binaryPath, [
      '#!/bin/sh',
      'if [ "$1" = "--version" ]; then echo "codex-cli 0.170.0"; exit 0; fi',
      'case "$*" in *INSTAR_STOP_CONDITION*) ;; *) exit 0 ;; esac',
      'printf "%s\\n" "$@" > argv.log',
      'printf "%s" "$CODEX_HOME" > login.log',
      'printf "%s" "${OPENAI_API_KEY}${OPENAI_BASE_URL}${OPENAI_ORG_ID}${OPENAI_PROJECT_ID}${INSTAR_DISABLE_RULE1_OPENAI}" > auth.log',
      'echo "subscription unavailable" >&2',
      'exit 23',
    ].join('\n'));

    const manager = new SessionManager({
      tmuxPath: '/usr/bin/false', claudePath: '/usr/bin/false', projectDir: targetRepo,
      maxSessions: 1, protectedSessions: [], completionPatterns: [],
    } as SessionManagerConfig, new StateManager(stateDir));
    const configHome = path.join(stateDir, 'codex-login');
    vi.stubEnv('OPENAI_API_KEY', 'fixture-key');
    vi.stubEnv('OPENAI_BASE_URL', 'fixture-url');
    vi.stubEnv('OPENAI_ORG_ID', 'fixture-org');
    vi.stubEnv('OPENAI_PROJECT_ID', 'fixture-project');
    vi.stubEnv('INSTAR_DISABLE_RULE1_OPENAI', 'fixture-override');
    const account = { accountId: 'fixture-account', configHome };
    const resolveAccount = vi.fn(() => leased ? { ...account, validUntil: Date.now() + 60_000 } : account);
    manager.setCodexSpawnAccountResolver(resolveAccount);

    const result = await runRound({
      tracker,
      projectId: 'p-profile',
      roundIndex: 0,
      targetRepoPath: targetRepo,
      initialWorkdir: targetRepo,
      launchProfile: { framework: 'codex-cli', model: 'gpt-6.2-sol', binaryPath },
      pollIntervalMs: 25,
      maxResumeAttempts: 1,
      verifyMergedItems: async (ids) => notLanded(ids),
    }, { stateDir, prepareLaunch: (profile, cwd) => manager.prepareProjectRoundLaunch(profile, cwd) });

    expect(result.outcome).toBe('failed');
    const args = fs.readFileSync(path.join(targetRepo, 'argv.log'), 'utf8').trim().split('\n');
    expect(fs.readFileSync(path.join(targetRepo, 'login.log'), 'utf8')).toBe(configHome);
    expect(args[0]).toBe('exec');
    expect(args.includes('cli_auth_credentials_store="file"')).toBe(leased);
    expect(resolveAccount).toHaveBeenCalledWith({ routine: true, model: 'gpt-6.2-sol' });
    expect(resolveAccount).toHaveBeenCalledTimes(leased ? 2 : 1);
    expect(fs.readFileSync(path.join(targetRepo, 'auth.log'), 'utf8'))
      .toBe(leased ? '' : 'fixture-urlfixture-orgfixture-projectfixture-override');
    expect(args[args.indexOf('-m') + 1]).toBe('gpt-6.2-sol');
    const exit = tracker.get('p-profile')?.rounds?.[0]?.lastChildExit;
    expect(exit).toMatchObject({
      framework: 'codex-cli', model: 'gpt-6.2-sol', code: 23, signal: null,
    });
    expect(exit).not.toHaveProperty('stderr');
    expect(readProjectRoundDiagnostic(stateDir, 'p-profile', 0, exit?.diagnosticRef)?.stderr)
      .toBe('subscription unavailable');
  });

  it.each([
    { changed: false, label: 'starts with the selected Codex lease' },
    { changed: true, label: 'refuses to start after the selected Codex lease changes' },
  ])('$label', async ({ changed }) => {
    await newProject(tracker, 'p-stale-lease', ['i1'], targetRepo);
    const binaryPath = path.join(targetRepo, 'codex-fixture');
    const launchMarker = path.join(stateDir, 'codex-round-launched');
    const shellMarker = "'" + launchMarker.replaceAll("'", "'\"'\"'") + "'";
    writeStandInScript(binaryPath, [
      '#!/bin/sh',
      'if [ "$1" = "--version" ]; then echo "codex-cli 0.170.0"; exit 0; fi',
      'if [ "$1" != "exec" ]; then exit 64; fi',
      `printf 'actual launch' > ${shellMarker}`,
      'exit 23',
    ].join('\n'));
    const manager = new SessionManager({
      tmuxPath: '/usr/bin/false', claudePath: '/usr/bin/false', projectDir: targetRepo,
      maxSessions: 1, protectedSessions: [], completionPatterns: [],
    } as SessionManagerConfig, new StateManager(stateDir));
    let selected = 'first';
    manager.setCodexSpawnAccountResolver(() => ({
      accountId: selected, configHome: path.join(stateDir, selected), validUntil: Date.now() + 60_000,
    }));
    const result = await runRound({
      tracker, projectId: 'p-stale-lease', roundIndex: 0, targetRepoPath: targetRepo,
      initialWorkdir: targetRepo,
      launchProfile: { framework: 'codex-cli', model: 'gpt-6.2-sol', binaryPath },
      // The launched child exits 23 at once; relaunching it would only sit out the 1 s and 2 s pauses.
      ...(changed ? {} : { maxResumeAttempts: 1 }),
      verifyMergedItems: async (ids) => notLanded(ids),
    }, {
      stateDir,
      prepareLaunch: async (profile, cwd) => {
        const launch = await manager.prepareProjectRoundLaunch(profile, cwd);
        if (changed) selected = 'second';
        return launch;
      },
    });
    expect(result.outcome).toBe('failed');
    if (changed) {
      expect(result.reason).toContain('account placement changed before launch');
      expect(fs.existsSync(launchMarker)).toBe(false);
    } else {
      expect(fs.readFileSync(launchMarker, 'utf8')).toBe('actual launch');
      expect(tracker.get('p-stale-lease')?.rounds?.[0]?.lastChildExit?.code).toBe(23);
    }
  });

  it('records folder trust for a Codex round in the agent folder, never for another work folder', async () => {
    const manager = new SessionManager({
      tmuxPath: '/usr/bin/false', claudePath: '/usr/bin/false', projectDir: targetRepo,
      maxSessions: 1, protectedSessions: [], completionPatterns: [],
    } as unknown as SessionManagerConfig, new StateManager(stateDir));
    const configHome = path.join(stateDir, 'codex-login');
    manager.setCodexSpawnAccountResolver(() => ({ accountId: 'fixture', configHome, validUntil: Date.now() + 60_000 }));
    const profile = { framework: 'codex-cli' as const, model: 'gpt-6.2-sol', binaryPath: '/usr/bin/false' };
    const file = path.join(configHome, 'config.toml');
    await manager.prepareProjectRoundLaunch(profile, path.join(stateDir, 'other-folder'));
    expect(fs.existsSync(file)).toBe(false);
    await manager.prepareProjectRoundLaunch(profile, targetRepo);
    expect(fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null).toBe(`\n[projects."${targetRepo}"]\ntrust_level = "trusted"\n`);
  });

  it('keeps local Codex rounds outside subscription placement', async () => {
    const manager = new SessionManager({
      tmuxPath: '/usr/bin/false', claudePath: '/usr/bin/false', projectDir: targetRepo,
      maxSessions: 1, protectedSessions: [], completionPatterns: [],
    } as SessionManagerConfig, new StateManager(stateDir));
    const resolveAccount = vi.fn(() => ({ refused: 'subscription unavailable' }));
    manager.setCodexSpawnAccountResolver(resolveAccount);
    const launch = await manager.prepareProjectRoundLaunch({
      framework: 'codex-cli', binaryPath: '/usr/bin/false', codexLocalProvider: 'ollama', model: 'fixture',
    }, targetRepo);
    expect(launch.args).toEqual(expect.arrayContaining(['--oss', '--local-provider', 'ollama']));
    expect(launch.args).not.toContain('cli_auth_credentials_store="file"');
    expect(resolveAccount).not.toHaveBeenCalled();
  });

  it.each([
    { pinned: true, configured: true, own: undefined },
    { pinned: true, configured: false, own: undefined },
    { pinned: true, configured: true, own: 'made-up-own-token' },
    { pinned: true, configured: true, own: null },
    { pinned: false, configured: true, own: 'made-up-own-token' },
    { pinned: false, configured: false, own: undefined },
  ])('uses the Claude pool login only when selected ($pinned, $configured, $own)', async ({ pinned, configured, own }) => {
    const manager = new SessionManager({
      tmuxPath: '/usr/bin/false', claudePath: '/usr/bin/false', projectDir: targetRepo,
      maxSessions: 1, protectedSessions: [], completionPatterns: [],
    } as SessionManagerConfig, new StateManager(stateDir));
    const configHome = path.join(stateDir, 'claude-login');
    if (pinned) manager.setSpawnAccountResolver(() => ({ accountId: 'fixture-account', configHome }));
    manager.setAccountTokenSource((id) => id === 'fixture-account' && own !== undefined ? { token: own } : null);
    vi.stubEnv('CLAUDE_CONFIG_DIR', path.join(stateDir, 'ambient-login'));
    vi.stubEnv('ANTHROPIC_API_KEY', 'fixture-api-key');
    vi.stubEnv('CLAUDE_CODE_OAUTH_TOKEN', 'fixture-ambient-token');
    vi.stubEnv('ANTHROPIC_BASE_URL', 'https://ambient.example');
    vi.stubEnv('ANTHROPIC_AUTH_TOKEN', 'fixture-auth-token');
    vi.stubEnv('CLAUDE_API_KEY', 'fixture-claude-api-key');
    vi.stubEnv('ANTHROPIC_CUSTOM_HEADERS', 'fixture-custom-headers');
    vi.stubEnv('CLAUDE_CODE_USE_BEDROCK', '1');
    const paid = ['XAI_API_KEY', 'GROK_DEPLOYMENT_KEY', 'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'OPENROUTER_API_KEY'];
    for (const key of paid) vi.stubEnv(key, 'fixture-paid-key');
    if (configured) configureClaudeChildAuth(() => 'sk-ant-oat-fixture', () => 'https://configured.example');

    const { env } = await manager.prepareProjectRoundLaunch({
      framework: 'claude-code', binaryPath: '/usr/bin/false', model: 'sonnet',
    }, targetRepo);
    // The round gets none of them; the server that starts it keeps its own.
    expect(paid.map((key) => env[key])).toEqual(paid.map(() => ''));
    expect(paid.map((key) => process.env[key])).toEqual(paid.map(() => 'fixture-paid-key'));
    if (pinned) {
      expect(env.CLAUDE_CONFIG_DIR).toBe(configHome);
      expect(env.CLAUDE_CODE_OAUTH_TOKEN).toBe(own ?? undefined);
      expect(env.ANTHROPIC_API_KEY).toBeUndefined();
      expect(env.ANTHROPIC_BASE_URL).toBeUndefined();
      expect(env.ANTHROPIC_AUTH_TOKEN).toBeUndefined();
      expect(env.CLAUDE_API_KEY).toBeUndefined();
      expect(env.ANTHROPIC_CUSTOM_HEADERS).toBeUndefined();
      expect(env.CLAUDE_CODE_USE_BEDROCK).toBeUndefined();
    } else {
      expect(env.CLAUDE_CODE_OAUTH_TOKEN).toBe(configured ? 'sk-ant-oat-fixture' : 'fixture-ambient-token');
      expect(env.ANTHROPIC_API_KEY).toBe(configured ? undefined : 'fixture-api-key');
      expect(env.ANTHROPIC_AUTH_TOKEN).toBe('fixture-auth-token');
      expect(env.CLAUDE_API_KEY).toBe('fixture-claude-api-key');
      expect(env.ANTHROPIC_CUSTOM_HEADERS).toBe('fixture-custom-headers');
      expect(env.CLAUDE_CODE_USE_BEDROCK).toBe('1');
      expect(env.ANTHROPIC_BASE_URL).toBe(configured ? 'https://configured.example' : 'https://ambient.example');
    }
  });

  it('treats a missing local diagnostic as normal and reports a malformed one safely', () => {
    const report = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {});
    try {
      expect(readProjectRoundDiagnostic(stateDir, 'p-diagnostic', 0, 'fixture-ref')).toBeUndefined();
      expect(report).not.toHaveBeenCalled();
      const read = vi.spyOn(fs, 'readFileSync').mockReturnValueOnce('fixture-private-text');
      const stat = vi.spyOn(fs, 'statSync').mockReturnValueOnce({ size: 20 } as fs.Stats);
      try {
        expect(readProjectRoundDiagnostic(stateDir, 'p-diagnostic', 0, 'fixture-ref')).toBeUndefined();
      } finally {
        read.mockRestore();
        stat.mockRestore();
      }
      expect(report).toHaveBeenCalledWith(expect.objectContaining({ feature: 'project-round-diagnostics' }));
      expect(JSON.stringify(report.mock.calls)).not.toContain('fixture-private-text');
    } finally {
      report.mockRestore();
    }
  });

  it('withholds truncated stderr and records a signal exit', async () => {
    await newProject(tracker, 'p-signal', ['i1'], targetRepo);
    await runRound({
      tracker, projectId: 'p-signal', roundIndex: 0, targetRepoPath: targetRepo,
      spawnCommand: 'bash',
      spawnArgs: ['-c', 'printf "partial record\\n%20000s" x >&2; kill -TERM "$$"'],
      pollIntervalMs: 25,
      maxResumeAttempts: 1,
      verifyMergedItems: async (ids) => notLanded(ids),
    }, { stateDir });

    const exit = tracker.get('p-signal')?.rounds?.[0]?.lastChildExit;
    expect(exit).toMatchObject({ code: null, signal: 'SIGTERM', stderrTruncated: true });
    expect(readProjectRoundDiagnostic(stateDir, 'p-signal', 0, exit?.diagnosticRef)?.stderr)
      .toBe('[stderr withheld because the capture was incomplete]');
  });

  it('records the Claude billing-policy refusal without starting a child', async () => {
    await newProject(tracker, 'p-billing', ['i1'], targetRepo);
    const manager = new SessionManager({
      tmuxPath: '/usr/bin/false', claudePath: '/usr/bin/false', projectDir: targetRepo,
      maxSessions: 1, protectedSessions: [], completionPatterns: [], subscriptionPathMode: 'force',
    } as SessionManagerConfig, new StateManager(stateDir));
    const result = await runRound({
      tracker, projectId: 'p-billing', roundIndex: 0, targetRepoPath: targetRepo,
      launchProfile: { framework: 'claude-code', model: 'sonnet' },
      verifyMergedItems: async (ids) => notLanded(ids),
    }, { stateDir, prepareLaunch: (profile, cwd) => manager.prepareProjectRoundLaunch(profile, cwd) });

    expect(result.resumeAttempts).toBe(0);
    const exit = tracker.get('p-billing')?.rounds?.[0]?.lastChildExit;
    expect(exit).toMatchObject({ framework: 'claude-code', code: null, startFailed: true });
    expect(readProjectRoundDiagnostic(stateDir, 'p-billing', 0, exit?.diagnosticRef)?.spawnError)
      .toContain('requires the interactive subscription lane');
  });

  it('gives the child only unfinished items in a mixed round', async () => {
    await newProject(tracker, 'p-mixed', ['finished', 'unfinished'], targetRepo);
    const result = await runRound({
      tracker, projectId: 'p-mixed', roundIndex: 0, targetRepoPath: targetRepo,
      initialWorkdir: targetRepo,
      spawnCommand: 'bash',
      spawnArgs: ['-c', 'printf "%s" "$INSTAR_ROUND_ITEM_IDS" > item-ids.json'],
      pollIntervalMs: 25,
      verifyMergedItems: async () => someVerified(['finished'], ['unfinished']),
    }, { stateDir });

    expect(result.outcome).toBe('partially-complete');
    expect(JSON.parse(fs.readFileSync(path.join(targetRepo, 'item-ids.json'), 'utf8'))).toEqual(['unfinished']);
  });

  it('checks again when work completes during asynchronous launch preparation', async () => {
    await newProject(tracker, 'p-launch-race', ['i1'], targetRepo);
    let completed = false;
    const result = await runRound({
      tracker, projectId: 'p-launch-race', roundIndex: 0, targetRepoPath: targetRepo,
      initialWorkdir: targetRepo, pollIntervalMs: 25,
      verifyMergedItems: async (ids) => completed ? allVerified(ids) : notLanded(ids),
    }, {
      stateDir,
      prepareLaunch: async () => {
        const item = tracker.get('i1')!;
        await tracker.update(item.id, { title: 'Completion was recorded', ifMatch: item.version });
        completed = true;
        return { command: 'bash', args: ['-c', 'touch launched'], env: process.env };
      },
    });

    expect(result.outcome).toBe('complete');
    expect(fs.existsSync(path.join(targetRepo, 'launched'))).toBe(false);
    expect(tracker.get('p-launch-race')?.rounds?.[0]?.lastChildExit).toBeUndefined();
  });

  it('a rebind during launch preparation re-resolves the engine from the new linked topic', async () => {
    // Second-pass review of #3791: the retry must not start in the old conversation's engine profile.
    await newProject(tracker, 'p-rebind', ['i1'], targetRepo);
    const p = tracker.get('p-rebind')!;
    await tracker.update(p.id, { telegramTopicId: 'old-topic', ifMatch: p.version });
    const resolvedFor: Array<string | undefined> = [];
    const launchedWith: Array<string | undefined> = [];
    let rebound = false;
    await runRound({
      tracker, projectId: 'p-rebind', roundIndex: 0, targetRepoPath: targetRepo,
      initialWorkdir: targetRepo, pollIntervalMs: 25, maxResumeAttempts: 1,
      verifyMergedItems: async (ids) => notLanded(ids),
      resolveLaunchProfile: (topicId) => { resolvedFor.push(topicId); return { framework: 'claude-code', model: `model-for-${topicId}` }; },
    }, {
      stateDir,
      prepareLaunch: async (profile) => {
        launchedWith.push(profile.model);
        if (!rebound) {
          rebound = true;
          const cur = tracker.get('p-rebind')!;
          await tracker.update(cur.id, { telegramTopicId: 'new-topic', ifMatch: cur.version });
        }
        return {
          command: 'bash',
          args: ['-c', 'printf "%s\n" "$1" >> launches.log', 'fixture', profile.model ?? 'unset'],
          env: process.env,
          model: profile.model,
        };
      },
    });

    expect(resolvedFor.slice(0, 2)).toEqual(['old-topic', 'new-topic']);
    expect(launchedWith.slice(0, 2)).toEqual(['model-for-old-topic', 'model-for-new-topic']);
    expect(fs.readFileSync(path.join(targetRepo, 'launches.log'), 'utf8').trim()).toBe('model-for-new-topic');
    expect(tracker.get('p-rebind')?.rounds?.[0]?.lastChildExit?.model).toBe('model-for-new-topic');
  });

  it('refuses a stale owner admission before preparing a child', async () => {
    await newProject(tracker, 'p-owner-change', ['i1'], targetRepo);
    const project = tracker.get('p-owner-change')!;
    await tracker.update(project.id, { ownerMachineId: 'new-owner', ifMatch: project.version });
    const prepareLaunch = vi.fn();
    const executor = createProjectRoundExecutor(tracker, { stateDir, prepareLaunch }, () => ({
      framework: 'claude-code',
    }));
    await expect(executor({
      projectId: project.id, roundIndex: 0, admission: { ownerMachineId: 'old-owner', targetRepoPath: targetRepo },
    })).rejects.toThrow('Project ownership or target repository changed');
    expect(prepareLaunch).not.toHaveBeenCalled();
  });

  it('does not start the prepared child after the target repository changes', async () => {
    await newProject(tracker, 'p-target-change', ['i1'], targetRepo);
    const prepareLaunch = vi.fn(async () => {
      const project = tracker.get('p-target-change')!;
      await tracker.update(project.id, { targetRepoPath: path.join(targetRepo, 'other'), ifMatch: project.version });
      return { command: 'bash', args: ['-c', 'touch launched-against-stale-target'], env: process.env };
    });
    const result = await runRound({
      tracker, projectId: 'p-target-change', roundIndex: 0, targetRepoPath: targetRepo,
      admission: {}, initialWorkdir: targetRepo, verifyMergedItems: async (ids) => notLanded(ids),
    }, { stateDir, prepareLaunch });

    expect(result.outcome).toBe('unverifiable');
    expect(prepareLaunch).toHaveBeenCalledTimes(1);
    expect(fs.existsSync(path.join(targetRepo, 'launched-against-stale-target'))).toBe(false);
  });

  it('lock-already-held returns failed without spawning anything', async () => {
    // Take the lock from a separate "machine" so our runner sees it held.
    const lock = new ProjectRoundLock({ stateDir });
    lock.acquire('p-already', 0);
    await newProject(tracker, 'p-already', ['i1'], targetRepo);

    let spawned = 0;
    const r = await runRound(
      {
        tracker,
        projectId: 'p-already',
        roundIndex: 0,
        targetRepoPath: targetRepo,
        spawnCommand: 'bash',
        spawnArgs: ['-c', 'exit 0'],
        pollIntervalMs: 50,
        sigtermGraceMs: 100,
        verifyMergedItems: async (ids) => { spawned++; return notLanded(ids); },
      },
      { stateDir }
    );
    expect(r.outcome).toBe('failed');
    expect(r.reason).toMatch(/lock held/);
    expect(spawned).toBe(0);
  });

  it('first-pass complete: verifyMergedItems returns the full set, no child spawn', async () => {
    await newProject(tracker, 'p-instant', ['i1', 'i2'], targetRepo);
    let spawnedCalls = 0;
    const r = await runRound(
      {
        tracker,
        projectId: 'p-instant',
        roundIndex: 0,
        targetRepoPath: targetRepo,
        // Use a command that would fail loudly if invoked, so we know
        // it wasn't.
        spawnCommand: 'bash',
        spawnArgs: ['-c', 'exit 99'],
        pollIntervalMs: 50,
        sigtermGraceMs: 100,
        verifyMergedItems: async (ids) => {
          spawnedCalls++;
          return allVerified(ids);
        },
      },
      { stateDir }
    );
    expect(r.outcome).toBe('complete');
    expect(r.mergedItemIds).toEqual(['i1', 'i2']);
    expect(r.relaunchCount).toBe(0);
    expect(r.resumeAttempts).toBe(0);
    // verifyMergedItems was called exactly once (the pre-spawn check),
    // not after a spawn.
    expect(spawnedCalls).toBe(1);
  });

  it('a historical merged claim without evidence is unverifiable and is never re-run', async () => {
    await newProject(tracker, 'p-evidence-hole', ['i1'], targetRepo);
    const child = tracker.get('i1')!;
    await tracker.update('i1', { pipelineStage: 'merged', ifMatch: child.version });
    let verifyCalls = 0;
    const r = await runRound(
      {
        tracker,
        projectId: 'p-evidence-hole',
        roundIndex: 0,
        targetRepoPath: targetRepo,
        spawnCommand: 'bash',
        spawnArgs: ['-c', 'exit 99'],
        pollIntervalMs: 50,
        sigtermGraceMs: 100,
        verifyMergedItems: async (ids) => {
          verifyCalls += 1;
          // Even a positive git reachability result is not enough to launder
          // the missing PR + CI evidence into a complete round.
          return allVerified(ids);
        },
      },
      { stateDir },
    );
    expect(r.outcome).toBe('unverifiable');
    expect(r.reason).toMatch(/refusing to respawn/i);
    expect(verifyCalls).toBe(1);
  });

  it('natural exit + full verification → complete', async () => {
    await newProject(tracker, 'p-nat', ['i1'], targetRepo);
    // Step 1: pre-spawn check returns 0 → child spawns.
    // Step 2 (post-spawn): we verify-merged on natural exit.
    let calls = 0;
    const verify = async (ids: string[]): Promise<MergedVerificationResult> => {
      calls++;
      // First call (pre-spawn): nothing landed yet. Second (post-spawn): all verified.
      return calls === 1 ? notLanded(ids) : allVerified(ids);
    };
    const r = await runRound(
      {
        tracker,
        projectId: 'p-nat',
        roundIndex: 0,
        targetRepoPath: targetRepo,
        spawnCommand: 'bash',
        spawnArgs: ['-c', 'exit 0'], // exits immediately
        pollIntervalMs: 50,
        sigtermGraceMs: 100,
        verifyMergedItems: verify,
      },
      { stateDir }
    );
    expect(r.outcome).toBe('complete');
    expect(r.mergedItemIds).toEqual(['i1']);
  });

  it('natural exit + subset verified → partially-complete', async () => {
    await newProject(tracker, 'p-part', ['i1', 'i2', 'i3'], targetRepo);
    let calls = 0;
    const verify = async (ids: string[]): Promise<MergedVerificationResult> => {
      calls++;
      if (calls === 1) return notLanded(ids);
      // Only the first landed; the rest are GENUINELY not merged (git exit 1).
      // They must be `regressed`, not `unverifiable` — `partially-complete`
      // asserts real non-landing, and an uncheckable item cannot support it.
      return someVerified([ids[0]], ids.slice(1));
    };
    const r = await runRound(
      {
        tracker,
        projectId: 'p-part',
        roundIndex: 0,
        targetRepoPath: targetRepo,
        spawnCommand: 'bash',
        spawnArgs: ['-c', 'exit 0'],
        pollIntervalMs: 50,
        sigtermGraceMs: 100,
        verifyMergedItems: verify,
      },
      { stateDir }
    );
    expect(r.outcome).toBe('partially-complete');
    expect(r.mergedItemIds).toEqual(['i1']);
    expect(r.unmergedItemIds).toEqual(['i2', 'i3']);
    // round.status updated.
    const after = tracker.get('p-part')!;
    expect(after.rounds![0].status).toBe('partially-complete');
  });

  it('halt mid-run: haltedAt set during child sleep → outcome=halted', async () => {
    const started = path.join(stateDir, 'p-halt-child-started');
    await newProject(tracker, 'p-halt', ['i1'], targetRepo);
    let phase = 0;
    const verify = async (ids: string[]): Promise<MergedVerificationResult> => {
      phase++;
      return notLanded(ids); // never landed — child has to run
    };
    // The child sleeps 10s but the runner halts mid-poll.
    const runPromise = runRound(
      {
        tracker,
        projectId: 'p-halt',
        roundIndex: 0,
        targetRepoPath: targetRepo,
        spawnCommand: 'bash',
        spawnArgs: ['-c', 'touch "$1" && exec sleep 10', 'round-fixture', started],
        pollIntervalMs: 100,
        sigtermGraceMs: 200,
        verifyMergedItems: verify,
      },
      { stateDir }
    );
    await waitFor(() => fs.existsSync(started), 5000, 25);
    const proj = tracker.get('p-halt')!;
    const rounds = (proj.rounds ?? []).map((r, i) => i === 0 ? { ...r, haltedAt: new Date().toISOString(), haltReason: 'test' } : r);
    await tracker.update('p-halt', { rounds, ifMatch: proj.version });

    const r = await runPromise;
    expect(r.outcome).toBe('halted');
    expect(r.reason).toMatch(/halted/i);
    expect(phase).toBeGreaterThan(0);
  });

  it('dynamic stop revalidation: itemIds change → relaunch counter increments', async () => {
    const started = path.join(stateDir, 'p-dyn-child-started');
    await newProject(tracker, 'p-dyn', ['i1', 'i2'], targetRepo);
    let calls = 0;
    const verify = async (ids: string[]): Promise<MergedVerificationResult> => {
      calls++;
      // 1st pre-spawn: nothing landed. After relaunch: all verified (clean exit).
      return calls >= 2 ? allVerified(ids) : notLanded(ids);
    };
    // Long-running child, runner relaunches it on itemIds change.
    const runPromise = runRound(
      {
        tracker,
        projectId: 'p-dyn',
        roundIndex: 0,
        targetRepoPath: targetRepo,
        spawnCommand: 'bash',
        spawnArgs: ['-c', 'touch "$1" && exec sleep 10', 'round-fixture', started],
        pollIntervalMs: 100,
        sigtermGraceMs: 200,
        verifyMergedItems: verify,
      },
      { stateDir }
    );
    await waitFor(() => fs.existsSync(started), 5000, 25);
    const proj = tracker.get('p-dyn')!;
    const rounds = (proj.rounds ?? []).map((r, i) => i === 0 ? { ...r, itemIds: ['i1'] } : r); // dropped i2
    await tracker.update('p-dyn', { rounds, ifMatch: proj.version });

    const r = await runPromise;
    expect(r.relaunchCount).toBeGreaterThanOrEqual(1);
    expect(r.outcome).toBe('complete');
    expect(r.mergedItemIds).toEqual(['i1']);
  });

  it('allocates a worktree for the first item and appends .worktrees/ to .git/info/exclude', async () => {
    await newProject(tracker, 'p-ex', ['i1'], targetRepo);
    await runRound(
      {
        tracker,
        projectId: 'p-ex',
        roundIndex: 0,
        targetRepoPath: targetRepo,
        spawnCommand: 'bash',
        spawnArgs: ['-c', 'exit 0'],
        pollIntervalMs: 50,
        sigtermGraceMs: 100,
        verifyMergedItems: async (ids) => notLanded(ids),
      },
      { stateDir }
    );
    const wt = ProjectRoundWorktrees.pathFor({ targetRepoPath: targetRepo, projectId: 'p-ex', roundIndex: 0, itemId: 'i1' });
    expect(fs.existsSync(wt)).toBe(true);
    const exclude = fs.readFileSync(path.join(targetRepo, '.git', 'info', 'exclude'), 'utf-8');
    expect(exclude).toContain('.worktrees/');
  });
});

/**
 * A child that cannot START is a different fact from a child that started and
 * failed, and the round record must not render them the same.
 *
 * `child_process.spawn` reports a failure to start by emitting `'error'`, NOT
 * `'exit'`. Before this change nothing listened for it, so:
 *   - the unhandled `'error'` became a process-level uncaught exception, which
 *     `uncaughtExceptionPolicy` correctly crashes on (it cannot know an unknown
 *     exception is safe to swallow) — taking the whole agent server down; and
 *   - `'exit'` never fires, so a waiter listening only for `'exit'` waits for an
 *     event that cannot arrive.
 *
 * These tests use a genuinely nonexistent binary, so the ENOENT is REAL rather
 * than mocked — the same failure the server hit twice on 2026-07-30.
 *
 * DISCRIMINATION: the first test's assertions were run against the pre-change source
 * and FAIL there. The second test is a CONTROL — it passes on both revisions and is included to
 * prove the ordinary exit path is untouched, not as evidence for this change.
 */
describe('ProjectRoundExecution.runRound — child that cannot start', () => {
  let stateDir: string;
  let targetRepo: string;
  let tracker: InitiativeTracker;

  beforeEach(() => {
    stateDir = makeStateDir();
    targetRepo = makeGitRepo();
    tracker = new InitiativeTracker(stateDir);
  });
  afterEach(() => {
    try { SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/unit/ProjectRoundExecution.test.ts:state' }); } catch { /* ignore */ }
    try { SafeFsExecutor.safeRmSync(targetRepo, { recursive: true, force: true, operation: 'tests/unit/ProjectRoundExecution.test.ts:repo' }); } catch { /* ignore */ }
  });

  const MISSING_BINARY = '/nonexistent/instar-test-definitely-not-a-real-binary';

  it('DISCRIMINATING: an unstartable child resolves as a failed round that names the start failure and spends no resume attempt', async () => {
    await newProject(tracker, 'p-nospawn', ['i1'], targetRepo);
    const r = await runRound(
      {
        tracker,
        projectId: 'p-nospawn',
        roundIndex: 0,
        targetRepoPath: targetRepo,
        spawnCommand: MISSING_BINARY,
        spawnArgs: [],
        pollIntervalMs: 50,
        sigtermGraceMs: 100,
        verifyMergedItems: async (ids) => notLanded(ids),
      },
      { stateDir }
    );
    expect(r.outcome).toBe('failed');
    expect(tracker.get('p-nospawn')?.rounds?.[0]?.lastChildExit).toMatchObject({
      code: null, signal: null, startFailed: true,
    });
    // The honest cause, not a proxy for it.
    expect(r.reason).toMatch(/could not start/i);
    expect(r.reason).toMatch(/ENOENT/);
    // "attempts exhausted" would be a TRUE-sounding but WRONG reason: the
    // problem is not that retries ran out, it is that the binary is not there.
    expect(r.reason).not.toMatch(/attempts exhausted/i);
    // Relaunching a binary that does not exist cannot succeed, so spending the
    // budget on it only delays the honest answer and mislabels the cause.
    expect(r.resumeAttempts).toBe(0);
  });

  it('CONTROL (passes on both revisions): an ordinary non-zero exit still exhausts resumes and reports that', async () => {
    await newProject(tracker, 'p-control-exit', ['i1'], targetRepo);
    const r = await runRound(
      {
        tracker,
        projectId: 'p-control-exit',
        roundIndex: 0,
        targetRepoPath: targetRepo,
        spawnCommand: 'bash',
        spawnArgs: ['-c', 'exit 3'],
        pollIntervalMs: 50,
        maxResumeAttempts: 2, // one real 1 s pause and one relaunch; the default of 3 adds a 2 s pause
        sigtermGraceMs: 100,
        verifyMergedItems: async (ids) => notLanded(ids),
      },
      { stateDir }
    );
    expect(r.outcome).toBe('failed');
    expect(r.reason).toMatch(/attempts exhausted/i);
    expect(r.resumeAttempts).toBe(2);
  });
});
