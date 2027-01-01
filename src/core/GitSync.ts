/**
 * Git-based state synchronization for multi-machine coordination.
 *
 * Handles:
 * - Configuring git commit signing with machine Ed25519 keys
 * - Commit signing verification on pull
 * - Debounced auto-commit + push
 * - Relationship merge with field-level resolution
 * - Conflict resolution strategies
 *
 * Part of Phase 3 (state sync via git).
 */

import { execFileSync, spawnSync } from 'node:child_process';
import { createPublicKey } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { isRegistryEntryActive, type MachineIdentityManager } from './MachineIdentity.js';
import type { SecurityLog } from './SecurityLog.js';
import type { IntelligenceProvider } from './types.js';
import { LLMConflictResolver } from './LLMConflictResolver.js';
import type { ConflictFile, EscalationContext, ResolutionResult } from './LLMConflictResolver.js';
import { FileClassifier } from './FileClassifier.js';
import type { ClassificationResult } from './FileClassifier.js';
import { DegradationReporter } from '../monitoring/DegradationReporter.js';
import { assertNotInstarSourceTree, SourceTreeGuardError } from './SourceTreeGuard.js';
import { reconcileRegistryEntries } from './registryReplayGuard.js';
import { mergeRegistry } from './mergeRegistry.js';
import type { MachineRegistry } from './types.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { SafeGitExecutor, SafeGitExecutorError } from './SafeGitExecutor.js';
import { withSyncOp } from './InFlightSyncOpMarker.js';
import { keyKindsInFile, leavesOutKeys, noteLeftOut, takeStagedKeysOut } from './keysLeftOutOfSave.js';

// ── Types ────────────────────────────────────────────────────────────

export interface GitSyncConfig {
  /** Project directory (repo root). */
  projectDir: string;
  /** State directory (.instar). */
  stateDir: string;
  /** Machine identity manager. */
  identityManager: MachineIdentityManager;
  /** Security log. */
  securityLog: SecurityLog;
  /** This machine's ID. */
  machineId: string;
  /** Auto-push after commits (default: true). */
  autoPush?: boolean;
  /** Debounce interval in ms for auto-commit (default: 30000). */
  debounceMs?: number;
  /** Intelligence provider for LLM-based conflict resolution. */
  intelligence?: IntelligenceProvider;
}

interface SigningSnapshot {
  lines: string[];
  complete: boolean;
}

interface CommitCheck {
  commit: string;
  status: 'verified' | 'unsigned' | 'failed' | 'unchecked';
}

export interface SyncResult {
  /** Whether changes were pulled. */
  pulled: boolean;
  /** Whether changes were pushed. */
  pushed: boolean;
  /** Number of commits pulled. */
  commitsPulled: number;
  /** Number of commits pushed. */
  commitsPushed: number;
  /** Applied commits are reported separately from any rejection. */
  commitChecks?: CommitCheck[] | 'unchecked';
  /** Signature checks are advisory and never populate this list. */
  rejectedCommits: string[];
  /** Merge conflicts that need manual review. */
  conflicts: string[];
}

export interface RelationshipRecord {
  id: string;
  name: string;
  channels: Array<{ type: string; identifier: string }>;
  firstInteraction: string;
  lastInteraction: string;
  interactionCount: number;
  themes: string[];
  notes: string;
  significance: number;
  arcSummary: string;
  recentInteractions: Array<{ timestamp: string; [key: string]: unknown }>;
  [key: string]: unknown;
}

// ── Git Sync Manager ─────────────────────────────────────────────────

export class GitSyncManager {
  private projectDir: string;
  private stateDir: string;
  private identityManager: MachineIdentityManager;
  private securityLog: SecurityLog;
  private machineId: string;
  private autoPush: boolean;
  private debounceMs: number;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingPaths: Set<string> = new Set();
  private llmResolver: LLMConflictResolver | null = null;
  private fileClassifier: FileClassifier;

  constructor(config: GitSyncConfig) {
    assertNotInstarSourceTree(config.projectDir, 'GitSyncManager');
    this.projectDir = config.projectDir;
    this.stateDir = config.stateDir;
    this.identityManager = config.identityManager;
    this.securityLog = config.securityLog;
    this.machineId = config.machineId;
    this.autoPush = config.autoPush ?? true;
    this.debounceMs = config.debounceMs ?? 30_000;

    // Initialize file classifier
    this.fileClassifier = new FileClassifier({ projectDir: config.projectDir });

    // Initialize LLM resolver if intelligence provider is available
    if (config.intelligence) {
      this.llmResolver = new LLMConflictResolver({
        intelligence: config.intelligence,
        projectDir: config.projectDir,
        stateDir: config.stateDir,
      });
    }
  }

  /**
   * Check if the project directory is a git repository with at least one commit.
   * Returns false if .git/ doesn't exist or if git rev-parse HEAD fails
   * (e.g., empty repo with no commits) — prevents crashes when git sync
   * is called on a standalone agent that hasn't opted into git backup.
   */
  isGitRepo(): boolean {
    if (!fs.existsSync(path.join(this.projectDir, '.git'))) return false;
    try {
      this.gitExec(['rev-parse', '--verify', 'HEAD']);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Set the intelligence provider for LLM-based conflict resolution.
   * Can be called after construction when the provider becomes available.
   */
  setIntelligence(intelligence: IntelligenceProvider): void {
    if (!this.llmResolver) {
      this.llmResolver = new LLMConflictResolver({
        intelligence,
        projectDir: this.projectDir,
        stateDir: this.stateDir,
      });
    }
  }

  // ── Setup ───────────────────────────────────────────────────────

  /**
   * Configure git commit signing with this machine's Ed25519 key.
   * Requires git >= 2.34 for SSH signing support.
   * Returns null when signing works, else the sentence that says why it does not.
   */
  configureCommitSigning(): string | null {
    const machineDir = path.join(this.stateDir, 'machine');
    const canonicalKeyPath = path.join(machineDir, 'signing-key.pem');
    const legacyKeyPath = path.join(machineDir, 'signing-private.pem');
    const keyPath = fs.existsSync(canonicalKeyPath)
      ? canonicalKeyPath
      : fs.existsSync(legacyKeyPath)
        ? legacyKeyPath
        : null;
    if (!keyPath) {
      throw new Error('Machine signing key not found. Run `instar pair` first.');
    }

    // Git's SSH signer requires a loadable private key and a public-key
    // sibling. The codebase's historical PKCS#8 PEM key is valid for mesh
    // signatures but is not accepted by every ssh-keygen build. Enabling
    // commit.gpgsign without proving this exact path makes every later commit
    // fail, which stops cross-machine sync entirely.
    const pubPath = `${keyPath}.pub`;
    const probePath = path.join(machineDir, '.sign-probe');
    let program = 'ssh-keygen';
    let problem: string | null = 'The commit signing check failed; sync commits will be unsigned.';
    try {
      if (!fs.existsSync(pubPath)) {
        const publicKey = withSyncOp(() => execFileSync('ssh-keygen', ['-y', '-f', keyPath], {
          timeout: 20_000, env: { ...process.env, LC_ALL: 'C' },
          encoding: 'utf-8',
          stdio: ['pipe', 'pipe', 'pipe'],
        }));
        fs.writeFileSync(pubPath, publicKey, { mode: 0o644 });
      }

      fs.writeFileSync(probePath, 'instar-sign-probe');
      withSyncOp(() => execFileSync('ssh-keygen', ['-Y', 'sign', '-n', 'git', '-f', keyPath, probePath], {
        timeout: 20_000, env: { ...process.env, LC_ALL: 'C' },
        stdio: ['pipe', 'pipe', 'pipe'],
      }));
      problem = null;
    } catch (error) {
      // @silent-fallback-ok — the explicit unsigned configuration below keeps
      // commits working and reports the degraded signing state.
      // Only ssh-keygen's own answer names the format; a missing tool or a refused write does not.
      const diagnostic = String((error as { stderr?: unknown })?.stderr ?? '');
      if (/invalid format/i.test(diagnostic)) {
        problem = 'The installed ssh-keygen does not accept the format of the machine key; sync commits will be unsigned.';
      }
      if (/invalid format|error in libcrypto|couldn.t load public key/i.test(diagnostic)) {
        // The same relative location works from src/core and dist/core.
        const helper = fileURLToPath(new URL('../../scripts/git-machine-sign.mjs', import.meta.url));
        try {
          fs.writeFileSync(probePath, 'instar-sign-probe');
          withSyncOp(() => execFileSync(helper, ['-Y', 'sign', '-n', 'git', '-f', keyPath, probePath], {
            timeout: 20_000, stdio: 'pipe',
          }));
          withSyncOp(() => execFileSync('ssh-keygen', ['-Y', 'check-novalidate', '-n', 'git', '-s', probePath + '.sig'], {
            input: 'instar-sign-probe', timeout: 5_000, stdio: 'pipe',
          }));
          program = helper;
          problem = null;
        } catch { /* @silent-fallback-ok — retain the original probe failure and commit unsigned */ }
      }
    } finally {
      SafeFsExecutor.safeRmSync(probePath, {
        force: true,
        operation: 'src/core/GitSync.ts:configureCommitSigning',
      });
      SafeFsExecutor.safeRmSync(`${probePath}.sig`, {
        force: true,
        operation: 'src/core/GitSync.ts:configureCommitSigning',
      });
    }

    if (!problem) {
      this.gitConfig('user.signingkey', keyPath);
      const previous = this.gitExec(['config', '--default', 'ssh-keygen', '--get', 'gpg.ssh.program']);
      if (program !== previous && (program !== 'ssh-keygen' || path.basename(previous) === 'git-machine-sign.mjs')) {
        this.gitConfig('gpg.ssh.program', program);
      }
      this.gitConfig('gpg.format', 'ssh');
      this.gitConfig('commit.gpgsign', 'true');
      DegradationReporter.getInstance().resolveFeature('GitSync.commitSigning');
      SafeFsExecutor.safeRmSync(this.signingNoticePath(), { force: true, operation: 'src/core/GitSync.ts:configureCommitSigning' });
      return null;
    }

    // A stale true value is as dangerous as setting one here, so turn signing
    // off explicitly when the live probe fails.
    this.gitConfig('commit.gpgsign', 'false');
    this.noteSigningProblem(problem);
    return problem;
  }

  /** Beside the machine key: never committed, so machines do not overwrite each other's note. */
  private signingNoticePath(): string {
    return path.join(this.stateDir, 'machine', 'commit-signing-notice.json');
  }

  /**
   * Tell a signing problem once. The probe runs at every start, so an unchanged case (same public
   * identity, tool version and reason) stays visible in health but is not filed as a new event.
   */
  private noteSigningProblem(problem: string): void {
    const reporter = DegradationReporter.getInstance();
    const event = {
      feature: 'GitSync.commitSigning',
      primary: 'Sign mesh commits with the machine SSH key',
      fallback: 'Commit unsigned while incoming signatures are checked separately',
      reason: `Why: ${problem}`,
      impact: 'Mesh commits are unsigned until signing is repaired; cross-machine sync remains operational',
    };
    let identity = 'unknown';
    try { identity = this.identityManager.loadIdentity().signingPublicKey; } catch { /* @silent-fallback-ok — an unreadable identity is a case of its own */ }
    // ssh prints its version on stderr; ssh-keygen comes from the same package and has no version option.
    const tool = withSyncOp(() => spawnSync('ssh', ['-V'], { encoding: 'utf-8', timeout: 5_000 })).stderr?.trim() || 'unknown';
    const current = JSON.stringify({ identity, tool, problem });
    let told = '';
    try { told = fs.readFileSync(this.signingNoticePath(), 'utf-8'); } catch { /* @silent-fallback-ok — nothing told yet, or unreadable: tell it */ }
    if (told === current) {
      reporter.noteInMemory(event, true);
      return;
    }
    reporter.report(event);
    try { fs.writeFileSync(this.signingNoticePath(), current, { mode: 0o600 }); } catch { /* @silent-fallback-ok — not remembered, so the next start tells it again */ }
  }

  /**
   * Check if commit signing is configured for this repo.
   */
  isSigningConfigured(): boolean {
    try {
      const format = this.gitConfigGet('gpg.format');
      const signing = this.gitConfigGet('commit.gpgsign');
      if (format !== 'ssh' || signing !== 'true') return false;
      // A package update can move the helper. Let startup probe the new path.
      const program = this.gitExec(['config', '--default', 'ssh-keygen', '--get', 'gpg.ssh.program']);
      return path.basename(program) !== 'git-machine-sign.mjs' ||
        (program === fileURLToPath(new URL('../../scripts/git-machine-sign.mjs', import.meta.url)) && fs.existsSync(program));
    } catch {
      // @silent-fallback-ok — git config read, signing detection
      return false;
    }
  }

  // ── Sync Operations ─────────────────────────────────────────────

  /**
   * Full sync: pull → verify → resolve → push.
   */
  async sync(): Promise<SyncResult> {
    const result: SyncResult = {
      pulled: false,
      pushed: false,
      commitsPulled: 0,
      commitsPushed: 0,
      rejectedCommits: [],
      conflicts: [],
    };

    // No git repo — return clean no-op (standalone agent without git backup)
    if (!this.isGitRepo()) return result;

    // Cross-Machine Seamlessness §8 G2 — snapshot the registry BEFORE the pull
    // so we can apply the replay/freshness + unknown-key guard to whatever the
    // pull brings in (a clean fast-forward can still deliver a stale or
    // unknown-key registry that signed-commit verification alone won't catch).
    let registryBefore: MachineRegistry | null = null;
    try {
      registryBefore = this.identityManager.loadRegistry();
    } catch { /* @silent-fallback-ok — reconcile skipped if snapshot unreadable */ }

    let keysBefore: SigningSnapshot | null = null;
    try {
      if (registryBefore) keysBefore = this.signingKeys(registryBefore);
    } catch { /* @silent-fallback-ok — incoming signatures remain unchecked without a snapshot */ }

    // 0. Pre-flight: detect and fix stuck rebase / detached HEAD before attempting pull
    let rebaseJustAborted = false;
    try {
      const statusOut = this.gitExec(['status']);
      if (statusOut.includes('rebase in progress') || statusOut.includes('interactive rebase in progress')) {
        console.log('[GitSync] Pre-flight: stuck rebase detected — aborting before pull');
        try {
          this.gitExec(['rebase', '--abort']);
          rebaseJustAborted = true;
          console.log('[GitSync] Pre-flight: rebase aborted successfully');
        } catch (abortErr) {
          console.error(`[GitSync] Pre-flight: rebase abort failed: ${abortErr}`);
        }
      }
      // Check for detached HEAD (no branch)
      try {
        const branch = this.gitExec(['symbolic-ref', '--short', 'HEAD']).trim();
        if (!branch) throw new Error('no branch');
      } catch {
        // Detached HEAD — try to get back on main/master
        console.log('[GitSync] Pre-flight: detached HEAD detected — attempting to checkout main branch');
        const refusals: string[] = [];
        const reasons: string[] = [];
        const advice = new Set<string>();
        for (const branch of ['main', 'master']) {
          try {
            // Only these diagnostics need a stable language for classification.
            SafeGitExecutor.run(['checkout', branch], {
              env: { LC_ALL: 'C' }, cwd: this.projectDir, encoding: 'utf-8', timeout: 30_000,
              stdio: ['pipe', 'pipe', 'pipe'], operation: 'src/core/GitSync.ts:recoverBranch',
            });
            console.log(`[GitSync] Pre-flight: back on ${branch} branch`);
            break;
          } catch (error) {
            const diagnostic = String(error);
            refusals.push(diagnostic);
            if (/^error: .*would be overwritten by checkout/m.test(diagnostic)) {
              reasons.push(`${branch}: local changes would be overwritten.`);
              advice.add('Save your local changes before switching branches.');
            } else if (/^error: pathspec .* did not match any file\(s\) known to git/m.test(diagnostic)) {
              reasons.push(`${branch}: the branch does not exist here.`);
              advice.add('Check which branch this repository uses.');
            } else if (/^fatal: .*already (checked out|used by worktree)/m.test(diagnostic)) {
              reasons.push(`${branch}: the branch is checked out in another work folder.`);
              advice.add('Check the other work folder before switching branches.');
            } else {
              reasons.push(`${branch}: other reason.`);
              advice.add('See the server log for both Git errors.');
            }
          }
        }
        if (refusals.length === 2) {
          console.error(`[GitSync] Pre-flight: main: ${refusals[0]}\nmaster: ${refusals[1]}`);
          DegradationReporter.getInstance().report({
            feature: 'GitSync.pull',
            primary: 'Clean git pull',
            fallback: 'Skipping pull (detached HEAD)',
            reason: `Git is in detached HEAD state. ${reasons.join(' ')} ${[...advice].join(' ')}`,
            impact: 'Git sync disabled until HEAD is reattached to a branch.',
          });
          return result;
        }
      }
    } catch (preflightErr) {
      // Non-fatal — continue with pull attempt
      console.warn(`[GitSync] Pre-flight check warning: ${preflightErr}`);
    }

    let beforeHead = 'unknown';
    // 1. Pull (use merge instead of rebase if we just aborted a stuck rebase, to avoid recreating the same conflict)
    try {
      beforeHead = this.gitHead();
      if (rebaseJustAborted) {
        console.log('[GitSync] Using merge pull (not rebase) after stuck rebase recovery');
        this.gitExec(['pull', '--no-rebase', '--autostash']);
      } else {
        this.gitExec(['pull', '--rebase', '--autostash']);
      }
      const afterHead = this.gitHead();
      result.pulled = beforeHead !== afterHead;

      await this.resolvePostPullAutostashConflicts(result);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      // Check for merge conflicts
      if (errMsg.includes('CONFLICT') || errMsg.includes('could not apply')) {
        result.conflicts = this.detectConflicts();
        await this.resolveConflicts(result);
      } else if (errMsg.includes('untracked working tree files would be overwritten')) {
        // Untracked local files conflict with incoming remote files (e.g. .instar/ hooks
        // generated by setup but not committed to the repo). Auto-resolve by backing up
        // the conflicting files and retrying the pull.
        console.log('[GitSync] Untracked files blocking pull — auto-resolving by backing up and retrying');
        try {
          // Extract conflicting file paths from the error message
          const lines = errMsg.split('\n');
          const conflictingFiles: string[] = [];
          for (const line of lines) {
            const trimmed = line.trim();
            // Git lists files as indented paths after the error message
            if (trimmed && !trimmed.startsWith('error:') && !trimmed.startsWith('Please move') &&
                !trimmed.startsWith('Aborting') && !trimmed.includes('untracked working tree') &&
                trimmed.length < 200 && !trimmed.includes(':')) {
              conflictingFiles.push(trimmed);
            }
          }

          if (conflictingFiles.length > 0) {
            // Back up conflicting files to .instar/git-sync-backup/
            const backupDir = path.join(this.projectDir, '.instar', 'git-sync-backup', new Date().toISOString().replace(/[:.]/g, '-'));
            fs.mkdirSync(backupDir, { recursive: true });

            for (const file of conflictingFiles) {
              const srcPath = path.join(this.projectDir, file);
              const destPath = path.join(backupDir, file);
              try {
                fs.mkdirSync(path.dirname(destPath), { recursive: true });
                fs.renameSync(srcPath, destPath);
                console.log(`[GitSync] Backed up: ${file} → ${path.relative(this.projectDir, destPath)}`);
              } catch { /* file may already be gone */ }
            }

            // Retry the pull
            beforeHead = this.gitHead();
            this.gitExec(['pull', '--rebase', '--autostash']);
            const afterHead = this.gitHead();
            result.pulled = beforeHead !== afterHead;
            await this.resolvePostPullAutostashConflicts(result);
            console.log(`[GitSync] Auto-resolved untracked file conflict — ${conflictingFiles.length} file(s) backed up, pull succeeded`);
          } else {
            // Couldn't parse files — fall back to degradation report
            DegradationReporter.getInstance().report({
              feature: 'GitSync.pull',
              primary: 'Clean git pull',
              fallback: 'Manual resolution required',
              reason: `Why: Untracked local files would be overwritten by incoming commits. ${errMsg.slice(0, 200)}`,
              impact: 'Git pull blocked. To fix: either (1) commit the local files to your repo, or (2) add them to .gitignore and remove them from your working tree, then retry.',
            });
            return result;
          }
        } catch (retryErr) {
          // Auto-resolve failed — report degradation
          const retryMsg = retryErr instanceof Error ? retryErr.message : String(retryErr);
          console.error(`[GitSync] Auto-resolve failed: ${retryMsg}`);
          DegradationReporter.getInstance().report({
            feature: 'GitSync.pull',
            primary: 'Clean git pull',
            fallback: 'Auto-resolve failed, manual resolution required',
            reason: `Why: Backed up conflicting files but pull still failed. ${retryMsg.slice(0, 200)}`,
            impact: 'Git pull blocked. Check .instar/git-sync-backup/ for backed-up files.',
          });
          return result;
        }
      } else if (errMsg.includes('rebase-merge') || errMsg.includes('rebase in progress') || errMsg.includes('rebase-apply')) {
        // Stuck rebase state from a previously interrupted pull — abort and retry with MERGE (not rebase)
        console.log('[GitSync] Stuck rebase detected — aborting and retrying pull (merge mode)');
        try {
          try {
            this.gitExec(['rebase', '--abort']);
          } catch (abortErr) {
            // rebase --abort can fail if .git/rebase-merge/head-name is missing (corrupted state)
            // Manually clean up the rebase state directories as a fallback
            console.warn(`[GitSync] rebase --abort failed, cleaning up rebase state manually: ${abortErr}`);
            const rebaseMerge = path.join(this.projectDir, '.git', 'rebase-merge');
            const rebaseApply = path.join(this.projectDir, '.git', 'rebase-apply');
            if (fs.existsSync(rebaseMerge)) SafeFsExecutor.safeRmSync(rebaseMerge, { recursive: true, force: true, operation: 'src/core/GitSync.ts:346' });
            if (fs.existsSync(rebaseApply)) SafeFsExecutor.safeRmSync(rebaseApply, { recursive: true, force: true, operation: 'src/core/GitSync.ts:348' });
          }
          beforeHead = this.gitHead();
          // Use merge (not rebase) to avoid recreating the same stuck rebase
          this.gitExec(['pull', '--no-rebase', '--autostash']);
          const afterHead = this.gitHead();
          result.pulled = beforeHead !== afterHead;
          await this.resolvePostPullAutostashConflicts(result);
          console.log('[GitSync] Auto-resolved stuck rebase — pull succeeded (merge mode)');
        } catch (retryErr) {
          const retryMsg = retryErr instanceof Error ? retryErr.message : String(retryErr);
          console.error(`[GitSync] Stuck rebase auto-resolve failed: ${retryMsg}`);
          DegradationReporter.getInstance().report({
            feature: 'GitSync.pull',
            primary: 'Clean git pull',
            fallback: 'Stuck rebase abort + retry failed',
            reason: `Why: Aborted stuck rebase but pull still failed. ${retryMsg.slice(0, 200)}`,
            impact: 'Git pull blocked. Manual intervention may be needed: cd to project and run git rebase --abort, then git pull.',
          });
          return result;
        }
      } else if (errMsg.includes('Cannot rebase onto multiple branches')) {
        // Ambiguous upstream tracking — fall back to explicit origin pull with merge
        console.log('[GitSync] Ambiguous tracking detected — falling back to explicit origin/main merge pull');
        try {
          const branch = this.gitExec(['symbolic-ref', '--short', 'HEAD']).trim() || 'main';
          beforeHead = this.gitHead();
          this.gitExec(['pull', '--no-rebase', '--autostash', 'origin', branch]);
          const afterHead = this.gitHead();
          result.pulled = beforeHead !== afterHead;
          await this.resolvePostPullAutostashConflicts(result);
          console.log(`[GitSync] Explicit origin/${branch} merge pull succeeded`);
        } catch (retryErr) {
          const retryMsg = retryErr instanceof Error ? retryErr.message : String(retryErr);
          console.error(`[GitSync] Explicit origin pull failed: ${retryMsg}`);
          DegradationReporter.getInstance().report({
            feature: 'GitSync.pull',
            primary: 'Clean git pull',
            fallback: 'Explicit origin pull with merge failed',
            reason: `Why: Cannot rebase onto multiple branches, and explicit merge pull also failed. ${retryMsg.slice(0, 200)}`,
            impact: 'Git pull blocked. Check git remote configuration: git remote -v',
          });
          return result;
        }
      }
      DegradationReporter.getInstance().report({
        feature: 'GitSync.pull',
        primary: 'Clean git pull',
        fallback: 'Attempt auto-resolution of conflicts',
        reason: `Why: ${errMsg}`,
        impact: 'Conflicts may not auto-resolve correctly',
      });
    }

    // 2. Verify pulled commits
    if (result.pulled) {
      try {
        const checks = this.verifyPulledCommits(beforeHead, keysBefore);
        result.commitChecks = checks;
        result.commitsPulled = checks.length;
      } catch {
        // @silent-fallback-ok — a failed range read must not interrupt sync or imply success.
        result.commitChecks = 'unchecked';
      }
      // §8 G2 — apply the replay/freshness + unknown-key guard to the pulled
      // registry, scrubbing any stale or unauthorized entries before we trust it.
      if (registryBefore) {
        try {
          this.reconcilePulledRegistry(registryBefore);
        } catch (err) {
          console.warn(`[GitSync] registry reconcile warning: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    }

    // 3. Push pending changes
    if (this.autoPush) {
      try {
        const status = this.gitExec(['status', '--porcelain']);
        if (status.trim()) {
          // There are changes to push
          result.pushed = this.commitAndPush('sync: auto-commit');
        }
      } catch {
        // Push failures are non-fatal for sync
      }
    }

    this.securityLog.append({
      event: 'git_sync',
      machineId: this.machineId,
      pulled: result.pulled,
      pushed: result.pushed,
      commitsPulled: result.commitsPulled,
      commitChecks: result.commitChecks,
      rejectedCommits: result.rejectedCommits.length,
    });

    return result;
  }

  /**
   * §8 G2 — reconcile a freshly-pulled registry against the pre-pull snapshot,
   * scrubbing any entry that fails the replay/freshness or unknown-key guard.
   * Commit checks are advisory. This rejects stale/unauthorized registry entries that a
   * valid signature alone would let through (e.g. a re-keyed machine whose
   * per-author sequence reset, or an unknown key asserting an awake role). The
   * lease object itself is reconciled by the FencedLease layer (epoch CAS), not
   * here. Returns the rejected machineIds (for the caller's diagnostics/tests).
   */
  reconcilePulledRegistry(registryBefore: MachineRegistry): string[] {
    const afterPull = this.identityManager.loadRegistry();
    const committedEpoch = registryBefore.lease?.epoch ?? 0;
    const { accepted, rejected } = reconcileRegistryEntries({
      localEntries: registryBefore.machines ?? {},
      incomingEntries: afterPull.machines ?? {},
      currentCommittedEpoch: committedEpoch,
    });
    if (rejected.length === 0) return [];

    // Rebuild a clean registry: start from the trusted pre-pull entries, then
    // overlay the accepted incoming entries. Rejected entries fall back to the
    // pre-pull value (or are omitted if they were never known locally).
    const merged: typeof afterPull.machines = { ...(registryBefore.machines ?? {}) };
    for (const [id, entry] of Object.entries(accepted)) merged[id] = entry;
    afterPull.machines = merged;
    this.identityManager.saveRegistry(afterPull);

    for (const r of rejected) {
      this.securityLog.append({
        event: 'registry_entry_rejected',
        machineId: this.machineId,
        rejectedMachine: r.machineId,
        reason: r.reason,
      });
      console.warn(`[GitSync] Rejected pulled registry entry for ${r.machineId}: ${r.reason}`);
    }
    return rejected.map((r) => r.machineId);
  }

  /**
   * Targeted pull-rebase (no auto-commit). Used by the lease CAS to minimize
   * the push-reject window before writing a lease candidate. Returns true if
   * the pull succeeded (HEAD may or may not have moved). Best-effort: returns
   * false on any error rather than throwing.
   */
  pullRebase(): boolean {
    if (!this.isGitRepo()) return false;
    try {
      this.gitExec(['pull', '--rebase', '--autostash']);
      return true;
    } catch {
      // @silent-fallback-ok — lease CAS re-reads and retries on failure
      return false;
    }
  }

  /**
   * Stage files and commit with machine signing.
   */
  commitAndPush(message: string, paths?: string[]): boolean {
    let step = 'read the changed files';
    try {
      let only: string[] | undefined;
      const { filesToAdd, selected, stagedConflict } = this.syncEligibleDirtyPaths(paths || [this.stateDir]);
      step = 'check the staged files';
      const local = this.stagedLocalPaths();
      if (local.length) {
        // Do this before add. In particular, AD and MD have no worktree copy.
        const changed = new Set(this.gitExecRaw(['diff', '--no-renames', '--name-only', '-z'], [this.stateDir]).split('\0'));
        const differing = local.filter(file => changed.has(file));
        const blocked = differing.length ? this.protectedVersions(differing) : [];
        if (blocked.length) {
          // A lease renewal can still commit its own file. --only reads the
          // working copy, so never replace a different staged version of it.
          const named = new Set(paths?.map(file => path.resolve(this.projectDir, file)));
          if (!selected.length || stagedConflict || selected.some(file => {
            const full = path.join(this.projectDir, file);
            return !named.has(full) || this.staysLocal(file) || !fs.lstatSync(full, { throwIfNoEntry: false })?.isFile();
          })) {
            console.warn(`[GitSync] Save stopped. Local files with a different or missing disk copy: ${blocked.length}. Review the staged versions and save any needed copies before unstaging them.`);
            return false;
          }
          only = selected;
        } else {
          step = 'unstage files that must stay local';
          this.gitExec(['reset', '-q', '--pathspec-from-file=-', '--pathspec-file-nul'], local.join('\0') + '\0');
        }
      }
      step = 'stage the selected files';
      const addOne = (file: string) => this.gitExec(file.startsWith('-') ? ['add', '--', file] : ['add', file]);
      if (filesToAdd.length === 1) {
        addOne(filesToAdd[0]);
      } else if (filesToAdd.length > 1) {
        // A release can remove thousands of tracked files. Pass the selected paths
        // through stdin so Git writes the index once without hitting argv limits.
        try {
          this.gitExec(['add', '--pathspec-from-file=-', '--pathspec-file-nul'], filesToAdd.join('\0') + '\0');
        } catch (err) {
          // @silent-fallback-ok — older Git or an unreadable file: retry each selected path.
          if (err instanceof SourceTreeGuardError || err instanceof SafeGitExecutorError) throw err;
          let failed = false;
          for (const p of filesToAdd) {
            try { addOne(p); }
            catch (error) {
              // @silent-fallback-ok — stage the rest but never commit a partial batch.
              if (error instanceof SourceTreeGuardError || error instanceof SafeGitExecutorError) throw error;
              failed = true;
            }
          }
          if (failed) throw new Error('Incomplete staging');
        }
      }

      step = 'look for keys in the files of this save';
      if (!only) takeStagedKeysOut(this.projectDir, this.stateDir);
      else if (leavesOutKeys(this.stateDir)) {
        // --only takes the working copies.
        const held = only.map(file => ({ file, kinds: keyKindsInFile(path.join(this.projectDir, file)) })).filter(({ kinds }) => kinds.length);
        noteLeftOut(this.projectDir, this.stateDir, held);
        only = only.filter(file => !held.some(h => h.file === file));
        if (!only.length) return false;
      }

      step = 'verify the staged files';
      if (this.stagedLocalPaths(only).length) throw new Error('Local files are still staged');
      if (!selected.length || !this.gitExecRaw(['diff', '--cached', '--name-only', '-z'], only)) return false;

      step = 'commit the selected files';
      this.gitExec(['commit', '-m', message, ...(only ? ['--only', '--', ...only] : [])]);
      step = 'push the saved commit';

      if (this.autoPush) {
        try {
          this.gitExec(['push']);
        } catch (pushErr) {
          // A branch with NO upstream cannot be pushed by a bare `git push` —
          // git exits non-zero, the catch below returns `false`, and `false` is
          // the SAME value this method returns for "no dirty paths" and
          // "nothing staged". So the caller cannot tell a failed sync from
          // having nothing to sync, and cross-machine state goes quiet with no
          // signal: commits land locally and never reach origin.
          //
          // Retry ONCE with an explicit upstream. This is a no-op when tracking
          // already exists, so the happy path is unchanged — the bare push is
          // still attempted first and only a failure reaches here.
          const branch = this.gitExec(['symbolic-ref', '--short', 'HEAD']).trim();
          if (!branch) throw pushErr;
          this.gitExec(['push', '-u', 'origin', branch]);
        }
      }

      return true;
    } catch {
      // @silent-fallback-ok — report the failed step without exposing private paths in Git stderr.
      console.warn(`[GitSync] Could not ${step}.`);
      return false;
    }
  }

  private protectedVersions(files: string[]): string[] {
    // AppMediaStore continually updates this live database. Its staged snapshot
    // may be stale even on a healthy installation. Never touch the working file.
    const db = path.join(this.stateDir, 'app-media', 'uploads', 'index.sqlite');
    const relative = path.relative(this.projectDir, db).split(path.sep).join('/');
    return files.filter(file => {
      if (file !== relative || !fs.lstatSync(db, { throwIfNoEntry: false })?.isFile()) return true;
      const entry = this.gitExecRaw(['ls-files', '--stage', '-z'], [db]);
      return !/^100(644|755) [0-9a-f]+ 0\t/.test(entry);
    });
  }

  private staysLocal(file: string): boolean {
    const { strategy } = this.fileClassifier.classify(path.join(this.projectDir, file));
    return strategy === 'never-sync' || strategy === 'exclude';
  }

  // Git commits the whole index. Disable rename detection so the destination is
  // checked as an addition. Deletions carry no private contents into the commit.
  private stagedLocalPaths(scope: string[] = [this.stateDir]): string[] {
    const raw = this.gitExecRaw(['diff', '--cached', '--no-renames', '--diff-filter=d', '--name-only', '-z'], scope);
    return raw.split('\0').filter(file => file && this.staysLocal(file));
  }

  /**
   * Return dirty paths that are eligible for git-sync staging.
   *
   * The important distinction: `.instar/` contains both source-like state that
   * should sync (jobs, identity docs, durable registries) and local runtime or
   * secret material that must never be swept into Git. `git add .instar` erases
   * that boundary, especially for repos that already tracked bad paths before a
   * newer .gitignore existed. Enumerating porcelain status first lets the
   * FileClassifier make the sync decision path-by-path.
   */
  private syncEligibleDirtyPaths(paths: string[]): { filesToAdd: string[]; selected: string[]; stagedConflict: boolean } {
    const raw = this.gitExecRaw(['status', '--porcelain', '-z', '--untracked-files=all'], paths);
    const selected: string[] = [];
    let stagedConflict = false;
    let keptLocal = 0;
    const eligible: string[] = [];
    const seen = new Set<string>();
    const entries = raw.split('\0').filter(Boolean);

    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (entry.length < 4) continue;

      const status = entry.slice(0, 2);
      let relPath = entry.slice(3);
      if ((status[0] === 'R' || status[0] === 'C') && entries[i + 1]) {
        // In porcelain -z mode, rename/copy records emit the destination path
        // first, followed by the source path as the next NUL-delimited field.
        i++;
      }

      if (!relPath || seen.has(relPath)) continue;
      seen.add(relPath);

      if (status !== 'D ' && status !== ' D' && this.staysLocal(relPath)) {
        keptLocal++;
        continue;
      }

      selected.push(relPath);
      if (status[0] === 'D' || (status !== '??' && status[0] !== ' ' && status[1] !== ' ')) stagedConflict = true;
      if (status[1] !== ' ') eligible.push(relPath);
    }

    if (keptLocal > 0) {
      console.log(`[GitSync] Kept ${keptLocal} ${keptLocal === 1 ? 'file' : 'files'} local by policy.`);
    }
    return { filesToAdd: eligible, selected, stagedConflict };
  }

  /**
   * Queue a file path for debounced auto-commit.
   * After debounceMs, all pending paths are committed in one batch.
   */
  queueAutoCommit(filePath: string): void {
    this.pendingPaths.add(filePath);

    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }

    this.debounceTimer = setTimeout(() => {
      this.flushAutoCommit();
    }, this.debounceMs);

    if (this.debounceTimer.unref) {
      this.debounceTimer.unref();
    }
  }

  /**
   * Immediately commit all pending paths.
   */
  flushAutoCommit(): void {
    if (this.pendingPaths.size === 0) return;

    const paths = [...this.pendingPaths];
    this.pendingPaths.clear();

    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }

    const categories = categorizePaths(paths, this.stateDir);
    const message = `sync(${this.machineId.slice(0, 8)}): ${categories.join(', ')}`;
    this.commitAndPush(message, paths);
  }

  /**
   * Stop debounce timer and flush pending commits.
   */
  stop(): void {
    this.flushAutoCommit();
  }

  // ── Commit Verification ─────────────────────────────────────────

  /** Freeze public keys as well as membership. A pull can change both. */
  private signingKeys(registry: MachineRegistry): SigningSnapshot {
    const lines: string[] = [];
    let active = 0;
    for (const [id, entry] of Object.entries(registry.machines)) {
      if (!isRegistryEntryActive(entry)) continue;
      active++;
      if (!/^[\w.-]+$/.test(id) || id === '.' || id === '..') continue;
      try {
        const identity = id === this.machineId
          ? this.identityManager.loadIdentity() : this.identityManager.loadRemoteIdentity(id);
        if (!identity || identity.machineId !== id) continue;
        const key = createPublicKey({
          key: Buffer.from(identity.signingPublicKey, 'base64'), type: 'spki', format: 'der',
        });
        if (key.asymmetricKeyType !== 'ed25519') continue;
        const raw = Buffer.from(key.export({ format: 'jwk' }).x!, 'base64url');
        // SSH string "ssh-ed25519" followed by the 32-byte public key.
        const blob = Buffer.concat([Buffer.from('0000000b7373682d6564323535313900000020', 'hex'), raw]);
        lines.push(`${id} namespaces="git" ssh-ed25519 ${blob.toString('base64')}`);
      } catch {
        // @silent-fallback-ok — keep other keys, but this missing line makes a nonmatch inconclusive.
      }
    }
    // An absent registry loads as an empty machine map.
    return { lines, complete: active > 0 && lines.length === active };
  }

  private verifyPulledCommits(before: string, keys: SigningSnapshot | null): CommitCheck[] {
    // FETCH_HEAD excludes our merge commit and any local commits replayed by rebase.
    const tip = this.gitExec(['rev-parse', '--verify', 'FETCH_HEAD']);
    this.gitExec(['merge-base', '--is-ancestor', tip, 'HEAD']);
    const commits = this.gitExec(['rev-list', '--reverse', `${before}..${tip}`]).split('\n').filter(Boolean);
    const checks: CommitCheck[] = commits.map(commit => ({ commit, status: 'unchecked' }));
    if (!checks.length) return checks;
    let dir: string | undefined;
    try {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sync-check-'));
      const allowed = path.join(dir, 'allowed');
      const sig = path.join(dir, 'commit.sig');
      // The question is membership, independent of the author email.
      fs.writeFileSync(allowed, (keys?.lines ?? []).map(line => 'machine' + line.slice(line.indexOf(' '))).join('\n') + '\n');
      // Keep a large backlog from blocking the server for one verification per commit.
      const deadline = Date.now() + 5_000;
      for (const check of checks) {
        if (Date.now() >= deadline) break;
        try {
          const raw = this.gitExecRaw(['cat-file', 'commit', check.commit]);
          const end = raw.indexOf('\n\n');
          if (end < 0 || raw.includes('\uFFFD')) continue;
          const headers = raw.slice(0, end + 1);
          const signatures = headers.match(/^gpgsig(?:-sha256)? [^\n]*\n(?: [^\n]*\n)*/gm);
          if (!signatures) {
            check.status = 'unsigned';
            continue;
          }
          if (!keys?.lines.length || signatures.length !== 1 || !signatures[0].startsWith('gpgsig -----BEGIN SSH SIGNATURE-----')) continue;
          const header = signatures[0];
          fs.writeFileSync(sig, header.slice('gpgsig '.length).replace(/^ /gm, ''));
          const input = raw.replace(header, '');
          const answer = withSyncOp(() => spawnSync('ssh-keygen',
            ['-Y', 'verify', '-n', 'git', '-I', 'machine', '-f', allowed, '-s', sig],
            { input, timeout: 2_000 }));
          if (!answer.error && answer.status === 0) check.status = 'verified';
          else if (keys.complete && !answer.error && answer.status !== null) {
            // ssh-keygen gives every refusal, its own trouble included, the same exit code. Only a named mismatch
            // or an intact signature whose own key is absent from the frozen list is a finding.
            const blob = Buffer.from(header.replace(/^gpgsig |-----[A-Z ]+-----|\s/gm, ''), 'base64');
            // SSHSIG: 6 bytes of magic, 4 of version, then the length and bytes of the signer's public key.
            const signer = blob.subarray(14, 14 + blob.readUInt32BE(10)).toString('base64');
            const foreign = signer !== '' && !keys.lines.some(line => line.endsWith(' ' + signer));
            const intact = withSyncOp(() => spawnSync('ssh-keygen',
              ['-Y', 'check-novalidate', '-n', 'git', '-s', sig], { input, timeout: 2_000 }));
            if ((foreign && intact.status === 0) || /incorrect signature/i.test(String(answer.stderr))) check.status = 'failed';
          }
        } catch { /* @silent-fallback-ok — this commit remains explicitly unchecked */ }
      }
    } catch { /* @silent-fallback-ok — no scratch space, keep the unchecked results */ }
    finally {
      if (dir) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'GitSync.verifyPulledCommits' });
    }
    return checks;
  }

  /**
   * Install git hooks for commit verification.
   */
  installVerificationHooks(): void {
    const hooksDir = path.join(this.projectDir, '.git', 'hooks');
    if (!fs.existsSync(hooksDir)) {
      fs.mkdirSync(hooksDir, { recursive: true });
    }

    // Write allowed-signers file from machine registry
    this.updateAllowedSigners();
  }

  /**
   * Update the allowed-signers file from the machine registry.
   * This maps machine IDs to their SSH public keys for git verification.
   */
  updateAllowedSigners(): void {
    const registry = this.identityManager.loadRegistry();
    const allowedSignersPath = path.join(this.stateDir, 'machine', 'allowed-signers');
    const { lines } = this.signingKeys(registry);

    const dir = path.dirname(allowedSignersPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(allowedSignersPath, lines.join('\n') + '\n');

    // Configure git to use this file
    this.gitConfig('gpg.ssh.allowedSignersFile', allowedSignersPath);
  }

  // ── Conflict Resolution ─────────────────────────────────────────

  /**
   * Detect files in conflict state.
   */
  private detectConflicts(): string[] {
    try {
      const status = this.gitExec(['diff', '--name-only', '--diff-filter=U']);
      return status.trim().split('\n').filter(l => l.trim());
    } catch {
      // @silent-fallback-ok — conflict list returns empty
      return [];
    }
  }

  /**
   * Resolve conflicts left behind by a successful `git pull --autostash`.
   *
   * Git exits zero after the pull/rebase succeeds even when applying the
   * autostash leaves unmerged files. Without this postcondition check, those
   * files bypass the catch-path resolver and can remain full of conflict
   * markers while sync reports success.
   */
  private async resolvePostPullAutostashConflicts(result: SyncResult): Promise<void> {
    const unmerged = this.detectConflicts();
    if (unmerged.length === 0) return;

    result.conflicts = Array.from(new Set([...result.conflicts, ...unmerged]));
    await this.resolveConflicts(result);

    // A failed autostash pop leaves an autostash entry behind. Once every
    // unmerged file is resolved, its content has already been incorporated;
    // retaining the stash only risks a later stale re-application.
    if (this.detectConflicts().length > 0) return;
    try {
      const latestStash = this.gitExec(['stash', 'list', '-1']);
      if (/autostash/i.test(latestStash)) {
        this.gitExec(['stash', 'drop']);
      }
    } catch {
      // @silent-fallback-ok — the working tree is resolved; a retained stash
      // is non-blocking and remains visible to the operator.
    }
  }

  /**
   * Attempt auto-resolution for known file types, then escalate to LLM.
   *
   * Resolution flow:
   *   1. Try programmatic strategies (Tier 0) for each file
   *   2. For remaining conflicts, try LLM resolution (Tier 1 → 2)
   *   3. If LLM resolves: validate (build/test), rollback on failure
   *   4. Any still-unresolved files: report as Tier 3 (human escalation)
   */
  private async resolveConflicts(result: SyncResult): Promise<void> {
    // Step 1: Classify all conflicts and handle non-LLM strategies first
    const llmCandidates: string[] = [];

    for (const conflict of [...result.conflicts]) {
      const classification = this.fileClassifier.classify(conflict);

      switch (classification.strategy) {
        case 'never-sync':
        case 'exclude':
          // These shouldn't be in the repo — accept ours and move on
          try {
            this.gitExec(['checkout', '--ours', conflict]);
            this.gitExec(['add', conflict]);
            result.conflicts = result.conflicts.filter(c => c !== conflict);
          } catch {
            // Leave in conflict list for manual review
          }
          break;

        case 'regenerate':
          // Lockfile — regenerate from manifest
          {
            const regenResult = this.fileClassifier.regenerateLockfile(conflict, classification);
            if (regenResult.success) {
              result.conflicts = result.conflicts.filter(c => c !== conflict);
            } else {
              // Regen failed — escalate to Tier 3 (human)
              DegradationReporter.getInstance().report({
                feature: 'GitSync.lockfileRegeneration',
                primary: `Regenerate ${path.basename(conflict)} via ${classification.regenCommands?.join(' / ') ?? 'package manager'}`,
                fallback: 'Human must resolve lockfile conflict manually',
                reason: regenResult.error ?? 'Regeneration failed',
                impact: `Lockfile ${path.basename(conflict)} remains in conflict state`,
              });
            }
          }
          break;

        case 'ours-theirs':
          // Binary file — hash divergence detection
          {
            const binaryResult = this.fileClassifier.resolveBinary(conflict);
            if (binaryResult.resolution === 'ours' || binaryResult.resolution === 'theirs') {
              try {
                this.gitExec(['checkout', `--${binaryResult.resolution}`, conflict]);
                this.gitExec(['add', conflict]);
                result.conflicts = result.conflicts.filter(c => c !== conflict);
              } catch {
                // Leave in conflict list
              }
            }
            // 'conflict' means both sides changed — stays in conflict list for Tier 3
          }
          break;

        case 'programmatic':
          // Tier 0 — existing field-merge, newer-wins, union-by-id
          {
            const resolved = this.tryAutoResolve(conflict);
            if (resolved) {
              result.conflicts = result.conflicts.filter(c => c !== conflict);
            } else {
              // Programmatic failed — eligible for LLM
              llmCandidates.push(conflict);
            }
          }
          break;

        case 'llm':
          // Source code, docs — eligible for LLM resolution
          llmCandidates.push(conflict);
          break;
      }
    }

    // Step 2: Tier 1+2 — LLM resolution for remaining eligible conflicts
    if (llmCandidates.length > 0 && this.llmResolver) {
      // Replace result.conflicts temporarily with only LLM candidates
      const nonLlmConflicts = result.conflicts.filter(c => !llmCandidates.includes(c));
      result.conflicts = llmCandidates;
      await this.resolveLLMConflicts(result);
      // Merge back any non-LLM conflicts that weren't resolved above
      result.conflicts = [...result.conflicts, ...nonLlmConflicts];
    }

    if (result.conflicts.length === 0) {
      // All conflicts resolved — continue rebase
      try {
        this.gitExec(['rebase', '--continue']);
      } catch {
        // May need manual intervention
      }
    }
  }

  /**
   * Use LLM intelligence to resolve conflicts that programmatic strategies couldn't handle.
   */
  private async resolveLLMConflicts(result: SyncResult): Promise<void> {
    if (!this.llmResolver) return;

    // Create snapshot tag for rollback
    const snapshotTag = `sync-snapshot-${Date.now()}`;
    try {
      this.gitExec(['tag', snapshotTag]);
    } catch {
      // Tag creation failed — proceed without snapshot (degraded safety)
    }

    const llmResolved: string[] = [];
    const humanEscalations: ResolutionResult[] = [];

    for (const conflictPath of [...result.conflicts]) {
      try {
        const conflict = this.buildConflictFile(conflictPath);
        if (!conflict) continue;

        const context = this.buildEscalationContext(conflictPath);
        const resolution = await this.llmResolver.resolve(conflict, context);

        if (resolution.resolved && resolution.resolvedContent) {
          // Apply the resolution
          fs.writeFileSync(conflictPath, resolution.resolvedContent);
          this.gitExec(['add', conflictPath]);
          llmResolved.push(conflictPath);
          result.conflicts = result.conflicts.filter(c => c !== conflictPath);
        } else if (resolution.tier === 3) {
          humanEscalations.push(resolution);
        }
      } catch (err) {
        // Individual file resolution failure — continue with next file
        DegradationReporter.getInstance().report({
          feature: 'GitSync.resolveLLMConflicts',
          primary: 'LLM conflict resolution',
          fallback: 'Leave conflict for human review',
          reason: `Why: ${err instanceof Error ? err.message : String(err)}`,
          impact: `File ${conflictPath} remains in conflict state`,
        });
      }
    }

    // Post-merge validation for LLM-resolved files
    if (llmResolved.length > 0) {
      const validationPassed = this.validatePostMerge();

      if (!validationPassed) {
        // Rollback to snapshot
        try {
          this.gitExec(['reset', '--hard', snapshotTag]);
          // All LLM resolutions are reverted — re-add to conflicts list
          for (const filePath of llmResolved) {
            if (!result.conflicts.includes(filePath)) {
              result.conflicts.push(filePath);
            }
          }
        } catch {
          // Rollback failed — critical state, report
          DegradationReporter.getInstance().report({
            feature: 'GitSync.rollbackSnapshot',
            primary: 'Rollback to pre-merge snapshot',
            fallback: 'Manual intervention required',
            reason: 'git reset --hard failed after validation failure',
            impact: 'Repository may be in inconsistent state',
          });
        }
      }
    }

    // Report human escalations
    for (const escalation of humanEscalations) {
      DegradationReporter.getInstance().report({
        feature: 'GitSync.LLMConflictResolution',
        primary: 'Auto-resolve via LLM (Tier 1 → Tier 2)',
        fallback: 'Human review required (Tier 3)',
        reason: escalation.reason ?? 'LLM could not resolve conflict',
        impact: `File ${escalation.filePath} needs manual resolution. ${escalation.humanSummary ?? ''}`,
      });
    }

    // Clean up old snapshot tags (keep last 5)
    this.cleanupSnapshotTags(5);
  }

  /**
   * Build a ConflictFile from a file path in conflict state.
   */
  private buildConflictFile(filePath: string): ConflictFile | null {
    try {
      const oursContent = this.gitExec(['show', ':2:' + filePath]);
      const theirsContent = this.gitExec(['show', ':3:' + filePath]);
      const conflictedContent = fs.readFileSync(filePath, 'utf-8');
      const relativePath = path.relative(this.projectDir, filePath);

      return { filePath, relativePath, oursContent, theirsContent, conflictedContent };
    } catch (err) {
      DegradationReporter.getInstance().report({
        feature: 'GitSync.buildConflictFile',
        primary: 'Extract ours/theirs content for conflict resolution',
        fallback: 'Conflict file skipped — cannot read merge stages',
        reason: `Why: ${err instanceof Error ? err.message : String(err)}`,
        impact: 'This file will be excluded from LLM conflict resolution',
      });
      return null;
    }
  }

  /**
   * Build escalation context for Tier 2 (commit messages, related files).
   */
  private buildEscalationContext(filePath: string): EscalationContext {
    const context: EscalationContext = {};

    try {
      // Get recent commit messages touching this file from each side
      const oursLog = this.gitExec(['log', '--oneline', '-5', '--', filePath]);
      context.oursCommitMessages = oursLog.split('\n').filter(l => l.trim()).map(l => l.trim());
    } catch { /* no commit context available */ }

    try {
      // Get related files from the same commits
      const oursFiles = this.gitExec(['diff', '--name-only', 'HEAD~5..HEAD', '--', '.']);
      context.relatedFiles = {
        ours: oursFiles.split('\n').filter(l => l.trim() && l !== filePath).slice(0, 10),
        theirs: [], // Would need MERGE_HEAD context
      };
    } catch { /* no related files context */ }

    return context;
  }

  /**
   * Run post-merge validation (syntax check, build, tests).
   * Returns true if validation passes.
   */
  private validatePostMerge(): boolean {
    try {
      // Read validation config
      const configPath = path.join(this.stateDir, 'config.json');
      let validationConfig = { enabled: true, buildCommand: '', testCommand: '', timeout: 300000 };

      if (fs.existsSync(configPath)) {
        try {
          const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
          const pmv = config.sync?.postMergeValidation;
          if (pmv) {
            validationConfig = { ...validationConfig, ...pmv };
          }
        } catch { /* @silent-fallback-ok — malformed config file; built-in defaults are safe */ }
      }

      if (!validationConfig.enabled) return true;

      // Run build command if configured
      if (validationConfig.buildCommand) {
        try {
          execFileSync('sh', ['-c', validationConfig.buildCommand], {
            cwd: this.projectDir,
            timeout: validationConfig.timeout,
            stdio: ['pipe', 'pipe', 'pipe'],
          });
        } catch {
          // @silent-fallback-ok — build failure is an expected validation result; false signals merge should not proceed
          return false;
        }
      }

      // Run test command if configured
      if (validationConfig.testCommand) {
        try {
          execFileSync('sh', ['-c', validationConfig.testCommand], {
            cwd: this.projectDir,
            timeout: validationConfig.timeout,
            stdio: ['pipe', 'pipe', 'pipe'],
          });
        } catch {
          // @silent-fallback-ok — test failure is an expected validation result; false signals merge should not proceed
          return false;
        }
      }

      return true;
    } catch {
      // If we can't even read config, skip validation
      return true;
    }
  }

  /**
   * Clean up old sync snapshot tags, keeping the most recent N.
   */
  private cleanupSnapshotTags(keep: number): void {
    try {
      const tags = this.gitExec(['tag', '-l', 'sync-snapshot-*']);
      const tagList = tags.split('\n').filter(t => t.trim()).sort();
      if (tagList.length > keep) {
        for (const tag of tagList.slice(0, tagList.length - keep)) {
          try { this.gitExec(['tag', '-d', tag]); } catch { /* best effort */ }
        }
      }
    } catch { /* best effort */ }
  }

  /**
   * Try to auto-resolve a specific file conflict.
   */
  private tryAutoResolve(filePath: string): boolean {
    const relPath = path.relative(this.projectDir, filePath);

    // Relationship files: field-level merge
    if (relPath.includes('relationships/') && relPath.endsWith('.json')) {
      return this.resolveRelationshipConflict(filePath);
    }

    // Jobs file: newer timestamp wins
    if (relPath.endsWith('jobs.json')) {
      return this.resolveNewerWins(filePath);
    }

    // Evolution proposals: union by ID
    if (relPath.includes('evolution/') && relPath.endsWith('.json')) {
      return this.resolveUnionById(filePath);
    }

    // Mesh registry: union machines (later lastSeen wins per id; revocation
    // sticky) + lease higher-epoch-wins. Closes the 2026-05-27 divergence where
    // a concurrent lease-bump + join collided on registry.json and fell to
    // LLM/manual, leaving the mesh split (one side saw 1 machine, the other 2).
    if (relPath.endsWith('machines/registry.json') || relPath.endsWith('machines\\registry.json')) {
      return this.resolveRegistryConflict(filePath);
    }

    return false;
  }

  /**
   * Resolve a `machines/registry.json` conflict via deterministic semantic
   * merge (mergeRegistry): union machines by id, lease by higher epoch. Both
   * machines compute the identical merged registry, so the mesh converges
   * without coordination.
   */
  private resolveRegistryConflict(filePath: string): boolean {
    try {
      const oursContent = this.gitExec(['show', ':2:' + filePath]); // ours
      const theirsContent = this.gitExec(['show', ':3:' + filePath]); // theirs
      const ours = JSON.parse(oursContent) as MachineRegistry;
      const theirs = JSON.parse(theirsContent) as MachineRegistry;

      const merged = mergeRegistry(ours, theirs);
      fs.writeFileSync(filePath, JSON.stringify(merged, null, 2));
      this.gitExec(['add', filePath]);
      return true;
    } catch (err) {
      DegradationReporter.getInstance().report({
        feature: 'GitSync.resolveRegistryConflict',
        primary: 'Auto-merge mesh registry conflict (union machines + higher-epoch lease)',
        fallback: 'Leave conflict for LLM/manual resolution',
        reason: `Why: ${err instanceof Error ? err.message : String(err)}`,
        impact: 'Mesh registry may diverge until the conflict is resolved another way.',
      });
      return false;
    }
  }

  /**
   * Resolve relationship file conflict using field-level merge.
   */
  private resolveRelationshipConflict(filePath: string): boolean {
    try {
      const oursContent = this.gitExec(['show', ':2:' + filePath]); // ours
      const theirsContent = this.gitExec(['show', ':3:' + filePath]); // theirs
      const ours = JSON.parse(oursContent) as RelationshipRecord;
      const theirs = JSON.parse(theirsContent) as RelationshipRecord;

      const merged = mergeRelationship(ours, theirs);
      fs.writeFileSync(filePath, JSON.stringify(merged, null, 2));
      this.gitExec(['add', filePath]);
      return true;
    } catch (err) {
      DegradationReporter.getInstance().report({
        feature: 'GitSync.resolveRelationshipConflict',
        primary: 'Auto-resolve relationship file conflicts',
        fallback: 'Leave conflict unresolved',
        reason: `Why: ${err instanceof Error ? err.message : String(err)}`,
        impact: 'Relationship data may be inconsistent',
      });
      return false;
    }
  }

  /**
   * Resolve conflict by taking the newer version (by embedded timestamp).
   */
  private resolveNewerWins(filePath: string): boolean {
    try {
      const oursContent = this.gitExec(['show', ':2:' + filePath]);
      const theirsContent = this.gitExec(['show', ':3:' + filePath]);
      const ours = JSON.parse(oursContent);
      const theirs = JSON.parse(theirsContent);

      // Use lastModified or updatedAt if present
      const oursTime = ours.lastModified || ours.updatedAt || '';
      const theirsTime = theirs.lastModified || theirs.updatedAt || '';

      const winner = theirsTime > oursTime ? theirsContent : oursContent;
      fs.writeFileSync(filePath, winner);
      this.gitExec(['add', filePath]);
      return true;
    } catch (err) {
      DegradationReporter.getInstance().report({
        feature: 'GitSync.resolveNewerWins',
        primary: 'Auto-resolve via newer-wins strategy',
        fallback: 'Leave conflict unresolved',
        reason: `Why: ${err instanceof Error ? err.message : String(err)}`,
        impact: 'File may remain in conflict state',
      });
      return false;
    }
  }

  /**
   * Resolve conflict by taking the union of arrays by ID field.
   */
  private resolveUnionById(filePath: string): boolean {
    try {
      const oursContent = this.gitExec(['show', ':2:' + filePath]);
      const theirsContent = this.gitExec(['show', ':3:' + filePath]);
      const ours = JSON.parse(oursContent);
      const theirs = JSON.parse(theirsContent);

      if (Array.isArray(ours) && Array.isArray(theirs)) {
        const map = new Map<string, unknown>();
        for (const item of ours) {
          if (item.id) map.set(item.id, item);
        }
        for (const item of theirs) {
          if (item.id && !map.has(item.id)) map.set(item.id, item);
        }
        fs.writeFileSync(filePath, JSON.stringify([...map.values()], null, 2));
        this.gitExec(['add', filePath]);
        return true;
      }
      return false;
    } catch (err) {
      DegradationReporter.getInstance().report({
        feature: 'GitSync.resolveUnionById',
        primary: 'Auto-resolve via union-by-ID',
        fallback: 'Leave conflict unresolved',
        reason: `Why: ${err instanceof Error ? err.message : String(err)}`,
        impact: 'Array-based files may remain in conflict state',
      });
      return false;
    }
  }

  // ── Git Helpers ─────────────────────────────────────────────────

  private gitExec(args: string[], input?: string): string {
    // Hooks inherit this setting. Skip the -m argument and its value on ordinary commits.
    const literalPaths = ['add', 'reset'].includes(args[0]) || (args[0] === 'commit' && args[3] === '--only');
    return SafeGitExecutor.run(args, {
      cwd: this.projectDir,
      encoding: 'utf-8',
      ...(literalPaths ? { env: { GIT_LITERAL_PATHSPECS: '1' } } : {}),
      // Allow a full minute for bulk staging. execFileSync uses SIGTERM so Git
      // can remove its own index lock before the per-path retry.
      input,
      timeout: input === undefined ? 30_000 : 60_000,
      stdio: ['pipe', 'pipe', 'pipe'],
      operation: 'src/core/GitSync.ts:gitExec',
    }).trim();
  }

  private gitExecRaw(args: string[], paths: string[] = []): string {
    // These reads take pathspecs. Keep names such as *.md literal without changing Git's environment.
    const specs = paths.map(file => `:(literal)${file}`);
    return SafeGitExecutor.run(specs.length ? [...args, '--', ...specs] : args, {
      cwd: this.projectDir,
      encoding: 'utf-8',
      timeout: 30_000,
      stdio: ['pipe', 'pipe', 'pipe'],
      maxBuffer: 32 * 1024 * 1024,
      operation: 'src/core/GitSync.ts:gitExecRaw',
    });
  }

  private gitConfig(key: string, value: string): void {
    this.gitExec(['config', '--local', key, value]);
  }

  private gitConfigGet(key: string): string {
    return this.gitExec(['config', '--get', key]);
  }

  private gitHead(): string {
    try {
      return this.gitExec(['rev-parse', 'HEAD']);
    } catch {
      // @silent-fallback-ok — HEAD lookup may fail in empty repos; 'unknown' is safe fallback
      return 'unknown';
    }
  }
}

// ── Relationship Merge ───────────────────────────────────────────────

/**
 * Merge two relationship records using field-level resolution.
 * From the spec: channels union, themes union, timestamps min/max,
 * text fields from whichever has newer lastInteraction.
 */
export function mergeRelationship(
  ours: RelationshipRecord,
  theirs: RelationshipRecord,
): RelationshipRecord {
  const oursNewer = ours.lastInteraction >= theirs.lastInteraction;
  const primary = oursNewer ? ours : theirs;
  const secondary = oursNewer ? theirs : ours;

  // Union channels by type:identifier
  const channelMap = new Map<string, { type: string; identifier: string }>();
  for (const ch of [...(ours.channels || []), ...(theirs.channels || [])]) {
    channelMap.set(`${ch.type}:${ch.identifier}`, ch);
  }

  // Union themes
  const themes = [...new Set([...(ours.themes || []), ...(theirs.themes || [])])];

  // Merge recent interactions, deduplicate by timestamp, keep last 20
  const allInteractions = [
    ...(ours.recentInteractions || []),
    ...(theirs.recentInteractions || []),
  ];
  const seen = new Set<string>();
  const deduped = allInteractions.filter(i => {
    const key = i.timestamp;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  deduped.sort((a, b) => a.timestamp < b.timestamp ? 1 : -1);
  const recentInteractions = deduped.slice(0, 20);

  return {
    ...primary,
    id: ours.id, // Always keep original ID
    channels: [...channelMap.values()],
    firstInteraction: ours.firstInteraction < theirs.firstInteraction
      ? ours.firstInteraction : theirs.firstInteraction,
    lastInteraction: primary.lastInteraction,
    interactionCount: Math.max(ours.interactionCount || 0, theirs.interactionCount || 0),
    themes,
    notes: primary.notes,
    significance: Math.max(ours.significance || 0, theirs.significance || 0),
    arcSummary: primary.arcSummary,
    recentInteractions,
  };
}

// ── Helpers ──────────────────────────────────────────────────────────

/**
 * Categorize file paths into human-readable labels for commit messages.
 */
function categorizePaths(paths: string[], stateDir: string): string[] {
  const categories = new Set<string>();
  for (const p of paths) {
    const rel = path.relative(stateDir, p);
    if (rel.startsWith('relationships')) categories.add('relationships');
    else if (rel.startsWith('evolution')) categories.add('evolution');
    else if (rel.includes('jobs.json')) categories.add('jobs');
    else if (rel.includes('config.json')) categories.add('config');
    else if (rel.startsWith('machines')) categories.add('machines');
    else categories.add('state');
  }
  return [...categories];
}
