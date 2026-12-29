/**
 * `instar git` — Git-backed state tracking for standalone agents.
 *
 * Commands:
 *   instar git init             Initialize git tracking (standalone only)
 *   instar git status           Show tracked vs untracked state
 *   instar git push             Push to remote
 *   instar git pull             Pull from remote
 *   instar git log              Show commit history
 *   instar git remote <url>     Set remote URL
 *   instar git commit [message] Manual commit
 */

import fs from 'node:fs';
import path from 'node:path';
import pc from 'picocolors';
import { loadConfig } from '../core/Config.js';
import { shownAddress } from '../core/backupPlaceQuestion.js';
import { GitStateManager } from '../core/GitStateManager.js';
import type { GitStateConfig } from '../core/types.js';

interface GitOptions {
  dir?: string;
  confirm?: boolean;
}

function loadGitManager(dir?: string): { manager: GitStateManager; config: ReturnType<typeof loadConfig> } {
  const config = loadConfig(dir);
  const gitConfig: Partial<GitStateConfig> = (config as any).git || {};
  const manager = new GitStateManager(config.stateDir, gitConfig);
  return { manager, config };
}

export async function gitInit(opts: GitOptions): Promise<void> {
  const { manager, config } = loadGitManager(opts.dir);

  // Block project-bound agents
  if (config.agentType === 'project-bound') {
    console.log(pc.red(
      'Git state tracking is only supported for standalone agents.\n' +
      'Project-bound agents live inside an existing git repository — ' +
      'commit your .instar/ identity files directly to the parent repo.'
    ));
    process.exit(1);
  }

  if (manager.isInitialized()) {
    console.log(pc.yellow('Git tracking is already initialized.'));
    return;
  }

  manager.init();
  console.log(pc.green('Git tracking initialized.'));
  console.log(pc.dim('Auto-generated .gitignore excludes secrets and runtime state.'));
  console.log(pc.dim('Use `instar git remote <url>` to configure a remote for sync.'));
}

export async function gitStatus(opts: GitOptions): Promise<void> {
  const { manager } = loadGitManager(opts.dir);
  const status = manager.status();

  if (!status.initialized) {
    console.log(pc.dim('Git tracking is not initialized.'));
    console.log(pc.dim(`Initialize with: ${pc.cyan('instar git init')}`));
    return;
  }

  console.log(pc.bold('\n  Git State\n'));
  console.log(`  Branch:    ${pc.cyan(status.branch)}`);
  console.log(`  Staged:    ${status.staged > 0 ? pc.green(String(status.staged)) : pc.dim('0')}`);
  console.log(`  Modified:  ${status.modified > 0 ? pc.yellow(String(status.modified)) : pc.dim('0')}`);
  console.log(`  Untracked: ${status.untracked > 0 ? pc.red(String(status.untracked)) : pc.dim('0')}`);

  if (status.remote) {
    console.log(`  Remote:    ${pc.dim(status.remote)}`);
    if (status.ahead > 0) console.log(`  Ahead:     ${pc.green(`+${status.ahead}`)}`);
    if (status.behind > 0) console.log(`  Behind:    ${pc.yellow(`-${status.behind}`)}`);
  } else {
    console.log(`  Remote:    ${pc.dim('none')}`);
  }
  console.log();
}

/** Only the running agent has the owner's answer about an address, so it makes that push. Null when it does not run. */
async function pushThroughServer(config: { port?: number; authToken?: string }, to: string | undefined): Promise<{ firstPush: boolean; notice?: string } | null> {
  let r: Response;
  try {
    r = await fetch(`http://127.0.0.1:${config.port ?? 4040}/git/push`, {
      method: 'POST', headers: { Authorization: `Bearer ${config.authToken ?? ''}`, 'Content-Type': 'application/json', Connection: 'close' },
      body: JSON.stringify({ force: true, to }), signal: AbortSignal.timeout(120_000),
    });
  } catch (err) {
    if ((err as { cause?: { code?: string } }).cause?.code === 'ECONNREFUSED') return null; // @silent-fallback-ok: the agent does not run; the caller tells the person what follows
    throw new Error('The running agent did not answer. Look at its Git status before you push again.');
  }
  const answer = await r.json().catch(() => ({})) as { firstPush?: boolean; notice?: string; error?: string };
  if (!r.ok) throw new Error(answer.error ?? `The running agent refused the push (${r.status}).`);
  return { firstPush: answer.firstPush === true, ...(answer.notice && { notice: answer.notice }) };
}

export async function gitPush(opts: GitOptions): Promise<void> {
  const { manager, config: agent } = loadGitManager(opts.dir);

  if (!manager.isInitialized()) {
    console.log(pc.red('Git tracking is not initialized. Run `instar git init` first.'));
    process.exit(1);
  }

  const config = manager.getConfig();
  const address = (config.remote && shownAddress(config.remote)) || 'this address';

  // First-push confirmation gate
  if (config.lastPushedRemote !== config.remote && !opts.confirm) {
    console.log(pc.yellow(`First push to ${address}.`));
    console.log(pc.yellow('This will send all committed agent state to the remote.'));
    console.log(pc.dim(`Re-run with --confirm to proceed, or use the API with { "force": true }.`));
    process.exit(0);
  }

  try {
    let ownerDecides = false;
    let result = await manager.push(() => { ownerDecides = true; throw new Error('The running agent has the answer.'); })
      .catch((err: unknown) => { if (ownerDecides) return null; throw err; });
    result ??= await pushThroughServer(agent, config.remote) ?? await manager.push();
    if (result.firstPush) {
      console.log(pc.green(`First push to ${address} successful.`));
    } else {
      console.log(pc.green('Pushed to remote.'));
    }
    if (result.notice) console.log(pc.yellow(result.notice));
  } catch (err) {
    console.log(pc.red(`Push failed: ${err instanceof Error ? err.message : err}`));
    process.exit(1);
  }
}

export async function gitPull(opts: GitOptions): Promise<void> {
  const { manager } = loadGitManager(opts.dir);

  if (!manager.isInitialized()) {
    console.log(pc.red('Git tracking is not initialized. Run `instar git init` first.'));
    process.exit(1);
  }

  try {
    manager.pull();
    console.log(pc.green('Pulled from remote.'));
  } catch (err) {
    console.log(pc.red(`Pull failed: ${err instanceof Error ? err.message : err}`));
    process.exit(1);
  }
}

export async function gitLog(opts: GitOptions): Promise<void> {
  const { manager } = loadGitManager(opts.dir);

  if (!manager.isInitialized()) {
    console.log(pc.dim('Git tracking is not initialized.'));
    return;
  }

  const entries = manager.log(20);

  if (entries.length === 0) {
    console.log(pc.dim('No commits yet.'));
    return;
  }

  console.log(pc.bold('\n  Git Log\n'));
  for (const entry of entries) {
    console.log(`  ${pc.yellow(entry.hash)}  ${entry.message}  ${pc.dim(entry.date)}`);
  }
  console.log();
}

export async function gitRemote(url: string, opts: GitOptions): Promise<void> {
  const { manager } = loadGitManager(opts.dir);

  try {
    manager.setRemote(url);
    console.log(pc.green(`Remote set to: ${shownAddress(url) ?? 'the address you named'}`));
    console.log(pc.dim('Use `instar git push` to push state to this remote.'));
  } catch (err) {
    console.log(pc.red(err instanceof Error ? err.message : String(err)));
    process.exit(1);
  }
}

export async function gitCommit(message: string, opts: GitOptions): Promise<void> {
  const { manager } = loadGitManager(opts.dir);

  if (!manager.isInitialized()) {
    console.log(pc.red('Git tracking is not initialized. Run `instar git init` first.'));
    process.exit(1);
  }

  try {
    manager.commit(message || '[instar] manual commit');
    console.log(pc.green('Committed.'));
  } catch (err) {
    console.log(pc.red(`Commit failed: ${err instanceof Error ? err.message : err}`));
    process.exit(1);
  }
}
