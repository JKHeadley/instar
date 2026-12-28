/**
 * ParallelDevWiring — composition helper for turning a ParallelDevConfig into
 * a running WorktreeManager (PARALLEL-DEV-ISOLATION-SPEC.md).
 *
 * Kept tiny on purpose so the composition root in `commands/server.ts` stays
 * a one-line call and the wiring logic is unit-testable on its own.
 */

import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import type { ParallelDevConfig } from './types.js';
import { DegradationReporter } from '../monitoring/DegradationReporter.js';
import { MacWorktreeKeyError, WorktreeKeyVault } from './WorktreeKeyVault.js';
import { WorktreeManager } from './WorktreeManager.js';
import { SafeGitExecutor } from './SafeGitExecutor.js';

export interface ParallelDevWiringOptions {
  config: ParallelDevConfig;
  projectDir: string;
  stateDir: string;
  /** Overridable for tests (defaults to reading `git remote get-url origin`). */
  repoOriginUrlResolver?: (projectDir: string) => string;
  /** Overridable for tests (defaults to `process.env.INSTAR_WORKTREE_PASSPHRASE`). */
  passphraseResolver?: () => Promise<string> | string;
  /** Force keyvault backend (tests only). */
  keyVaultBackend?: 'keychain' | 'flatfile';
}

export interface ParallelDevWiringResult {
  worktreeManager: WorktreeManager;
  shimRoot: string;
}

function defaultRepoOriginUrl(projectDir: string): string {
  try {
    return SafeGitExecutor.readSync(['remote', 'get-url', 'origin'], { cwd: projectDir,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'], operation: 'src/core/ParallelDevWiring.ts:36' }).trim();
  } catch {
    return '';
  }
}

/**
 * Builds + initializes a WorktreeManager per the supplied ParallelDevConfig.
 *
 * Returns null when disabled or when the Mac vault cannot supply worktree keys.
 * Throws when headless-fallback is chosen but no passphrase is reachable
 * (K1 mitigation — no silent weak-key material).
 */
export async function wireParallelDev(
  opts: ParallelDevWiringOptions,
): Promise<ParallelDevWiringResult | null> {
  if (opts.config.phase === 'off') return null;

  const vault = new WorktreeKeyVault({
    stateDir: opts.stateDir,
    headlessAllowed: opts.config.headlessAllowed ?? false,
    passphraseResolver: opts.config.headlessAllowed
      ? (opts.passphraseResolver ?? (() => process.env.INSTAR_WORKTREE_PASSPHRASE ?? ''))
      : undefined,
    forceBackend: opts.keyVaultBackend,
  });
  let keys;
  try {
    keys = await vault.loadOrInit();
  } catch (error) {
    if (!(error instanceof MacWorktreeKeyError)) throw error;
    const impact = 'Sessions will use the shared project folder until the next server start.';
    console.error(`Worktree isolation is unavailable. ${error.message} ${impact}`);
    DegradationReporter.getInstance().report({
      feature: 'parallel-dev-worktree-vault',
      primary: 'Start sessions in separate worktrees',
      fallback: 'Start the server without the worktree manager',
      reason: error.message,
      impact,
    });
    return null;
  }

  const repoOriginUrl = (opts.repoOriginUrlResolver ?? defaultRepoOriginUrl)(opts.projectDir);

  const worktreeManager = new WorktreeManager({
    projectDir: opts.projectDir,
    stateDir: opts.stateDir,
    signingKey: keys.signing,
    hmacKey: keys.hmacKey,
    machineId: keys.machineId,
    bootId: crypto.randomUUID(),
    repoOriginUrl,
    maxPushDelaySeconds: opts.config.maxPushDelaySeconds,
  });
  worktreeManager.initialize();

  return {
    worktreeManager,
    shimRoot: path.join(opts.stateDir, 'session-shims'),
  };
}
