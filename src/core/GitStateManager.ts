import { ORIGIN_LOCAL_GITIGNORE } from '../messaging/telegram-origin/OriginLocalPaths.js';
import { gitAddressReaders } from './gitAddressReaders.js';
import { noteAddress, noteBeginning, noteNoSignIn, noteSent, placeQuestionApplies, sentHereLast, sentSignedInLast, shownAddress, type OwnerSays } from './backupPlaceQuestion.js';
import { isSettingsFile, KEY_MATERIAL_GITIGNORE_STATE, KEY_MATERIAL_PATHS, PRIVATE_IMPORT_DIRECTORIES, SETTINGS_FILE_GLOBS, SETTINGS_GITIGNORE_STATE } from './keyMaterialPaths.js';
/**
 * Git State Manager — optional git tracking of agent state files.
 *
 * Only supported for standalone agents. Project-bound agents already
 * live inside a git repository — use the parent repo directly.
 *
 * Security:
 *   - Remote URL validation: only https://, git@, ssh:// allowed
 *   - Re-validates remote URL before every push/pull (defense against config poisoning)
 *   - Auto-commit messages avoid PII
 *   - config.json is always in .gitignore
 *   - relationships/ is git-ignored by default (GDPR Article 6)
 */

import { SafeGitExecutor, withoutSignIn } from './SafeGitExecutor.js';
import fs from 'node:fs';
import path from 'node:path';
import type { GitStateConfig, GitLogEntry, GitStatus } from './types.js';
import { mergeDefaults } from './mergeDefaults.js';
import { takeStagedKeysOut } from './keysLeftOutOfSave.js';

const ALLOWED_REMOTE_SCHEMES = [
  /^https:\/\//,
  /^git@/,
  /^ssh:\/\//,
];

const BLOCKED_REMOTE_SCHEMES = [
  /^git:\/\//,
  /^file:\/\//,
  /^ftp:\/\//,
];

// F-7 / A35 — Remediation runtime paths are per-machine and MUST NOT
// be tracked in the cross-machine state repo. They contain
// agent-internal scratch data (cluster cursor state, audit projections,
// inbox queues, raw LLM responses, cross-process attempt ledgers) that
// would otherwise pollute git history and create cross-machine race
// conditions. See docs/specs/SELF-HEALING-REMEDIATOR-V2-SPEC.md §A14 +
// §A35 + §A50 for the per-path rationale. The globs match the file
// naming conventions used by the Remediator family (system-reviewer-
// state, inbox, audit-projection, cross-process-attempts, llm-raw).
const REMEDIATION_GITIGNORE_BLOCK = `# Remediation runtime (F-7/A35) -- per-machine, NEVER synced
remediation/system-reviewer-state-*.json
remediation/inbox-*.jsonl
remediation/audit-projection-*.jsonl
remediation/cross-process-attempts-*.jsonl
remediation/llm-raw-*.jsonl
`;

export const DEFAULT_GITIGNORE = `# Telegram origin custody -- machine-local
${ORIGIN_LOCAL_GITIGNORE.join('\n')}

# Personal history and unreviewed export files belong to this machine
${PRIVATE_IMPORT_DIRECTORIES.join('\n')}

# Runtime state -- NOT tracked
state/
logs/
*.tmp
*.pid

# Secrets -- NEVER tracked
config.json
config.json*
${SETTINGS_GITIGNORE_STATE.join('\n')}
secrets/
${KEY_MATERIAL_GITIGNORE_STATE.join('\n')}

# Derived data -- reconstructable
memory.db
memory.db-wal
memory.db-shm
backups/

${REMEDIATION_GITIGNORE_BLOCK}
# Tracked state:
# AGENT.md, USER.md, MEMORY.md
# jobs.json
# users.json
# hooks/ (generated but version-trackable)
# evolution/ (proposals, learnings, gaps)
`;

/** The rules above without comments: what an ignore file that is already there gets where it lacks them. */
const OWN_IGNORE_RULES = [...new Set(DEFAULT_GITIGNORE.split('\n').filter(line => line && !line.startsWith('#')))];
/** Files that stay on this machine, as path prefixes from the root of the copy. */
const PRIVATE_DECISIONS = 'state/judgment-provenance/';
/** Pages of chats that belong to other machines. */
const CHAT_COPIES = 'state/chat-copies/';
const LOCAL_ONLY_PATHS = [PRIVATE_DECISIONS, CHAT_COPIES, 'secrets/', ...KEY_MATERIAL_PATHS];

/**
 * F-7 / A35 — exported for the F-7 atomic step that patches the user's
 * `.instar/.gitignore` post-update. Tests assert presence of these
 * entries. The list is the source of truth for the gitignore-extension
 * atomic step.
 */
export const REMEDIATION_GITIGNORE_ENTRIES: readonly string[] = Object.freeze([
  'remediation/system-reviewer-state-*.json',
  'remediation/inbox-*.jsonl',
  'remediation/audit-projection-*.jsonl',
  'remediation/cross-process-attempts-*.jsonl',
  'remediation/llm-raw-*.jsonl',
]);

const DEFAULT_CONFIG: GitStateConfig = {
  enabled: false,
  branch: 'main',
  autoCommit: true,
  autoPush: false,
  commitDebounceSeconds: 60,
};

/** The same files as Git patterns, to ask a history for them. */
export const LOCAL_ONLY_HISTORY = ['log', '--full-history', '-m', '--format=', '--name-only', '--no-renames', '-z'];
export const LOCAL_ONLY_PATTERNS = [PRIVATE_DECISIONS, CHAT_COPIES, ...SETTINGS_FILE_GLOBS.map((p) => `:(glob)${p}`), 'secrets/', ...KEY_MATERIAL_GITIGNORE_STATE];

function localOnly(namesNul: string): string[] {
  return [...new Set(namesNul.split('\0'))].filter(name => isSettingsFile(name) || LOCAL_ONLY_PATHS.some(prefix => name.startsWith(prefix)));
}
function named(files: string[]): string {
  return files.slice(0, 3).join(', ') + (files.length > 3 ? ` and ${files.length - 3} more` : '');
}

export class GitStateManager {
  private readonly stateDir: string;
  private readonly config: GitStateConfig;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private lastCommitTime: number = 0;

  constructor(stateDir: string, config?: Partial<GitStateConfig>, private readonly readers = gitAddressReaders) {
    this.stateDir = path.resolve(stateDir);
    this.config = mergeDefaults(DEFAULT_CONFIG, config);
  }

  /**
   * Validate a remote URL — only https://, git@, ssh:// allowed.
   * Called at three points: CLI remote set, push(), pull().
   */
  static validateRemoteUrl(url: string): boolean {
    if (!url || typeof url !== 'string') return false;

    // Check for blocked schemes first
    for (const pattern of BLOCKED_REMOTE_SCHEMES) {
      if (pattern.test(url)) return false;
    }

    // Must match an allowed scheme
    for (const pattern of ALLOWED_REMOTE_SCHEMES) {
      if (pattern.test(url)) return true;
    }

    return false;
  }

  /**
   * Initialize git tracking in the .instar/ directory.
   * Creates .gitignore and runs git init.
   */
  init(): void {
    if (this.isInitialized()) {
      throw new Error('Git tracking is already initialized in this directory.');
    }

    // Write .gitignore before git init
    const gitignorePath = path.join(this.stateDir, '.gitignore');
    const ignoreStat = fs.lstatSync(gitignorePath, { throwIfNoEntry: false });
    const sharedIgnore = ignoreStat && (!ignoreStat.isFile() || ignoreStat.nlink !== 1);
    if (!ignoreStat) fs.writeFileSync(gitignorePath, DEFAULT_GITIGNORE, { flag: 'wx' });
    else if (!sharedIgnore) this.addOwnIgnoreRules(gitignorePath);

    noteBeginning(this.stateDir);
    this.git('init', '-b', this.config.branch);
    // Preserve the owner's symlink or shared file. These rules belong only to the new local repository.
    if (sharedIgnore) this.addOwnIgnoreRules(path.join(this.stateDir, '.git', 'info', 'exclude'));

    // Initial commit
    this.git('add', '-A');
    this.refuseLocalOnlyFiles();
    takeStagedKeysOut(this.stateDir, this.stateDir);
    this.git('commit', '-m', '[instar] init: initialized git state tracking');
  }

  /** A rule of the owner or a forced add can still stage one of these files. Then nothing is committed. */
  private refuseLocalOnlyFiles(): void {
    // New, changed, or of another type. Taking one out is always possible.
    const staged = localOnly(this.git('diff', '--cached', '--name-only', '--no-renames', '--diff-filter=d', '-z'));
    if (staged.length === 0) return;
    this.git('reset', '-q', '--', ...staged.map(file => `:(literal)${file}`)); // off the stage; the files themselves stay
    throw new Error(`Nothing was committed: ${named(staged)} must stay on this machine. Check the rules in .gitignore, then commit again.`);
  }

  /**
   * Before every push: no such file may be anywhere in the history that would be sent, not even a
   * deleted one. Changes nothing; throws with the reason.
   */
  checkOutgoingHistory(ref: string): void {
    const past = localOnly(this.git(...LOCAL_ONLY_HISTORY, ref, '--', ...LOCAL_ONLY_PATTERNS));
    if (past.length) {
      throw new Error(`Nothing was sent: the history of this copy holds ${named(past)}, which must stay on this machine. The copy was not changed.`);
    }
  }

  private addOwnIgnoreRules(file: string): void {
    const existing = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    const rules = new Set(existing.split(/\r?\n/));
    const missing = OWN_IGNORE_RULES.filter(rule => !rules.has(rule));
    if (missing.length) fs.appendFileSync(file, '\n' + missing.join('\n') + '\n');
  }

  /**
   * Check if git tracking is active.
   */
  isInitialized(): boolean {
    return fs.existsSync(path.join(this.stateDir, '.git'));
  }

  /**
   * Stage and commit specific files (or all tracked).
   */
  commit(message: string, files?: string[]): void {
    if (!this.isInitialized()) {
      throw new Error('Git tracking is not initialized. Run `instar git init` first.');
    }

    if (files && files.length > 0) {
      for (const file of files) {
        // Validate path containment
        const resolved = path.resolve(this.stateDir, file);
        if (!resolved.startsWith(this.stateDir + path.sep) && resolved !== this.stateDir) {
          throw new Error(`File outside state directory: ${file}`);
        }
        if (fs.existsSync(resolved)) {
          this.git('add', file);
        }
      }
    } else {
      this.git('add', '-A');
    }

    this.refuseLocalOnlyFiles();
    if (takeStagedKeysOut(this.stateDir, this.stateDir) && !this.git('diff', '--cached', '--name-only', '-z')) return;

    // Check if there's anything to commit
    const status = this.git('status', '--porcelain');
    if (!status.trim()) {
      return; // Nothing to commit
    }

    this.git('commit', '-m', message);
    this.lastCommitTime = Date.now();
  }

  /**
   * Debounced auto-commit with structured message format.
   */
  autoCommit(category: string, brief: string): void {
    if (!this.config.autoCommit || !this.isInitialized()) return;

    // Clear any pending debounce
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }

    const debounceMs = this.config.commitDebounceSeconds * 1000;
    // A fixed text: Git's own words may name private files.
    const stopped = () => console.warn('[GitStateManager] Automatic Git backup stopped. Check backup status before retrying.');

    this.debounceTimer = setTimeout(() => {
      try {
        this.commit(`[instar] ${category}: ${brief}`);

        if (this.config.autoPush && this.config.remote) {
          this.push().then(({ notice }) => { if (notice) console.warn(`[GitStateManager] ${notice}`); }).catch(stopped);
        }
      } catch {
        // @silent-fallback-ok — auto-commit non-fatal: the same fixed text as for a push that failed.
        stopped();
      }
      this.debounceTimer = null;
    }, debounceMs);
  }

  /**
   * Cancel any pending auto-commit timer.
   */
  cancelPendingCommit(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
  }

  /**
   * Before every push: an address that everybody can read gets nothing. One that asks for a sign-in gets the copy, unless the
   * owner took their yes back. Where nobody can tell, the owner's yes decides; when only this answer is missing, and the last
   * copy went there behind a sign-in, it goes on and says so.
   * Where no owner here could ever be asked, a copy goes on, and says so, if our own note says that the last one went
   * to this same address and it still stands there. An installation from before that note goes on once as it
   * did, if Git would send there already: the note begins then.
   */
  private async refuseOpenAddress(remote: string, commit: string, ownerSays: OwnerSays): Promise<{ signedIn: boolean; notice?: string }> {
    noteAddress(this.stateDir, remote);
    const who = await this.readers(remote);
    if (who !== 'signed-in' && who !== 'unreachable') noteNoSignIn(this.stateDir, who);
    if (who === 'anyone') throw new Error('Nothing was sent: everybody can read this address without signing in, and the copy holds memory and conversations. Make the repository private, then push again. The copy on this computer is saved.');
    if (who === 'moved') throw new Error('Nothing was sent: the server did not confirm this repository address. The copy on this computer is saved. Check the address, then push again.');
    const unread = 'Nothing was sent: the owner decides about this address on the Work page, and their answer cannot be read right now. Start the agent and check that the Work Board is on, then push again. The copy on this computer is saved.';
    if (who === 'signed-in') {
      const answer = placeQuestionApplies(this.stateDir) ? ownerSays(remote, true) : 'yes';
      if (answer === 'yes') return { signedIn: true };
      throw new Error(answer === 'ask' ? 'Nothing was sent: the owner stopped the copy to this address, on its card on the Work page. After the owner allows it there again, push again. The copy on this computer is saved.' : unread);
    }
    if (who === 'unreachable' && sentSignedInLast(this.stateDir, remote)) return { signedIn: false, notice: 'It could not be verified this time who can read this address. When a copy last went there after a check, it asked for a sign-in.' };
    if (!shownAddress(remote)) throw new Error('Nothing was sent: it could not be checked who can read this address, and it cannot be shown to the owner as it stands. Name it in plain letters, with at most 200 characters and without a part after ? or #, then push again. The copy on this computer is saved.');
    const answer = ownerSays(remote, false);
    if (answer === 'yes') return { signedIn: false };
    if (answer === 'ask') throw new Error('Nothing was sent: it could not be checked who can read this address, so the owner decides. The question stands as a card on the Work page and holds no yes now. After the owner approves it, push again. The copy on this computer is saved.');
    if (answer === 'failed' || placeQuestionApplies(this.stateDir)) throw new Error(unread);
    const sentHere = sentHereLast(this.stateDir, remote) ?? (this.pushAddress() === remote ? null : false);
    if (sentHere === false || (sentHere && !this.alreadyThere(remote, commit))) throw new Error('Nothing was sent: it could not be checked who can read this address, and this computer has no record that its last copy went there. The owner has to be asked first: start the agent with its Work Board switched on, then push again. The copy on this computer is saved.');
    return { signedIn: false, notice: 'It could not be verified who can read this address. The copy holds memory and conversations: please check that only the right people can read it.' };
  }

  private noteArrived(remote: string, signedIn: boolean): void {
    try { noteSent(this.stateDir, remote, signedIn); }
    catch { console.warn('[GitStateManager] It could not be noted where the copy went. If nobody can check the address, the next push has to ask the owner.'); }
  }

  /** The address holds an earlier state of this same copy: its branch names a commit from our own history. */
  private alreadyThere(remote: string, commit: string): boolean {
    try {
      // Asked over the same way as the push goes; it writes only FETCH_HEAD.
      this.git('-c', 'http.followRedirects=false', 'fetch', '-q', '--no-tags', remote, `refs/heads/${this.config.branch}`);
      return this.git('rev-list', commit).split('\n').includes(this.git('rev-parse', 'FETCH_HEAD').trim());
    } catch {
      return false; // @silent-fallback-ok: without proof it counts as a new address, which gets nothing
    }
  }

  /** Where Git would send the copy now; null when it knows no such address. */
  private pushAddress(): string | null {
    if (!this.isInitialized() || !this.git('remote').split('\n').includes('origin')) return null;
    return this.git('remote', 'get-url', '--push', '--all', 'origin').trim();
  }

  /** Before Git gets another address: an installation from before the note begins it here, so the new address does not count as the old one. */
  private noteOtherAddress(remote: string): void {
    if (this.pushAddress() !== remote) noteBeginning(this.stateDir);
    noteAddress(this.stateDir, remote);
  }

  /** `remote` becomes the push address, and Git itself says that it is the only one. If not, everything is as it was. */
  private useOnly(remote: string): void {
    this.noteOtherAddress(remote);
    const had = this.git('remote').split('\n').includes('origin');
    const before = had ? this.git('config', '--get', 'remote.origin.url').trim() : '';
    this.git('remote', ...(had ? ['set-url', 'origin', remote] : ['add', 'origin', remote]));
    if (this.pushAddress() === remote) return;
    this.git('remote', ...(had ? ['set-url', 'origin', before] : ['remove', 'origin']));
    throw new Error('Nothing was sent: Git is set to send this copy to another address than the one that was named. The copy on this computer is saved. Name the address again or remove the other one.');
  }

  /**
   * Push to remote. Re-validates remote URL, and asks who can read it, before every push.
   * `ownerSays` reads the owner's answer where nobody can check; only the running server has it.
   */
  async push(ownerSays: OwnerSays = () => 'no-board'): Promise<{ firstPush: boolean; notice?: string }> {
    if (!this.isInitialized()) {
      throw new Error('Git tracking is not initialized.');
    }

    const remote = this.config.remote;
    if (!remote) {
      throw new Error('No remote configured. Use `instar git remote <url>` to set one.');
    }

    // Re-validate remote at execution time (defense against config poisoning)
    if (!GitStateManager.validateRemoteUrl(remote)) {
      throw new Error(
        'Invalid remote URL: only https://, git@, and ssh:// schemes are allowed.'
      );
    }

    // What is checked is what goes out: one commit, also when another one is made meanwhile.
    const { branch } = this.config;
    const commit = this.git('rev-parse', '--verify', `refs/heads/${branch}^{commit}`).trim();
    this.checkOutgoingHistory(commit);
    const isFirstPush = this.config.lastPushedRemote !== remote;

    const { notice, signedIn } = await this.refuseOpenAddress(remote, commit, ownerSays);
    // From here to the push nothing waits, so nothing can change in between.
    this.useOnly(remote);
    // No redirect: the address that was asked is the one that gets it.
    this.git('-c', 'http.followRedirects=false', 'push', 'origin', `${commit}:refs/heads/${branch}`);
    // Track that we've pushed to this remote
    this.config.lastPushedRemote = remote;
    this.noteArrived(remote, signedIn);

    try {
      // What `push -u` writes for a branch; it cannot do it for a commit.
      this.git('config', `branch.${branch}.remote`, 'origin');
      this.git('config', `branch.${branch}.merge`, `refs/heads/${branch}`);
    } catch {
      // @silent-fallback-ok — the copy has arrived; only the note for a bare `git pull` is missing, and the next push writes it.
      console.warn('[GitStateManager] The copy was sent. Git could not note which branch it belongs to.');
    }

    return { firstPush: isFirstPush, ...(notice && { notice }) };
  }

  /**
   * Pull from remote. Re-validates remote URL before every pull.
   */
  pull(): void {
    if (!this.isInitialized()) {
      throw new Error('Git tracking is not initialized.');
    }

    const remote = this.config.remote;
    if (!remote) {
      throw new Error('No remote configured. Use `instar git remote <url>` to set one.');
    }

    // Re-validate remote at execution time
    if (!GitStateManager.validateRemoteUrl(remote)) {
      throw new Error(
        'Invalid remote URL: only https://, git@, and ssh:// schemes are allowed.'
      );
    }

    this.noteOtherAddress(remote);
    // Ensure remote is configured in git
    try {
      this.git('remote', 'get-url', 'origin');
      this.git('remote', 'set-url', 'origin', remote);
    } catch {
      // @silent-fallback-ok — remote URL set, try add instead
      this.git('remote', 'add', 'origin', remote);
    }

    this.git('pull', 'origin', this.config.branch);
  }

  /**
   * Get recent commit history.
   */
  log(limit: number = 20): GitLogEntry[] {
    if (!this.isInitialized()) return [];

    try {
      const output = this.git(
        'log',
        `--max-count=${limit}`,
        '--format=%h|%s|%an|%aI',
      );

      return output.trim().split('\n').filter(Boolean).map(line => {
        const [hash, message, author, date] = line.split('|');
        return { hash, message, author, date };
      });
    } catch {
      // @silent-fallback-ok — async pane fallback
      return [];
    }
  }

  /**
   * Get current git status.
   */
  status(): GitStatus {
    if (!this.isInitialized()) {
      return {
        initialized: false,
        branch: this.config.branch,
        staged: 0,
        modified: 0,
        untracked: 0,
        ahead: 0,
        behind: 0,
        remote: this.shownRemote(),
      };
    }

    // `status` refreshes the index itself and re-checks racily-clean entries
    // by content. (An `update-index --refresh` that stood here never ran: the
    // git funnel does not classify update-index — EVO-029.)
    const porcelain = this.git('status', '--porcelain');
    // Split into lines but preserve the 2-char status prefix (leading spaces are significant)
    const lines = porcelain.split('\n').filter(line => line.length >= 2);

    let staged = 0;
    let modified = 0;
    let untracked = 0;

    for (const line of lines) {
      const indexStatus = line[0];
      const workStatus = line[1];
      if (indexStatus === '?' && workStatus === '?') {
        untracked++;
      } else {
        if (indexStatus !== ' ' && indexStatus !== '?') staged++;
        if (workStatus !== ' ' && workStatus !== '?') modified++;
      }
    }

    // Get ahead/behind counts
    let ahead = 0;
    let behind = 0;
    try {
      const trackingBranch = this.git('rev-parse', '--abbrev-ref', '@{u}').trim();
      if (trackingBranch) {
        const aheadBehind = this.git('rev-list', '--left-right', '--count', `@{u}...HEAD`).trim();
        const [behindStr, aheadStr] = aheadBehind.split(/\s+/);
        behind = parseInt(behindStr, 10) || 0;
        ahead = parseInt(aheadStr, 10) || 0;
      }
    } catch {
      // @silent-fallback-ok — no upstream configured
    }

    // Get current branch
    let branch = this.config.branch;
    try {
      branch = this.git('rev-parse', '--abbrev-ref', 'HEAD').trim();
    } catch {
      // @silent-fallback-ok — head detection fallback to config
    }

    return {
      initialized: true,
      branch,
      staged,
      modified,
      untracked,
      ahead,
      behind,
      remote: this.shownRemote(),
    };
  }

  /**
   * Set the remote URL (validates scheme).
   */
  setRemote(url: string): void {
    if (!GitStateManager.validateRemoteUrl(url)) {
      throw new Error(
        'Invalid remote URL: only https://, git@, and ssh:// schemes are allowed.'
      );
    }
    this.noteOtherAddress(url);
    this.config.remote = url;

    // If git is initialized, also update the git remote
    if (this.isInitialized()) {
      try {
        this.git('remote', 'get-url', 'origin');
        this.git('remote', 'set-url', 'origin', url);
      } catch {
        this.git('remote', 'add', 'origin', url);
      }
    }
  }

  /** For people and logs: the address without a sign-in. */
  private shownRemote(): string | undefined {
    const { remote } = this.config;
    return remote && (shownAddress(remote) ?? 'an address that cannot be shown here');
  }

  /**
   * Get the current configuration.
   */
  getConfig(): GitStateConfig {
    return { ...this.config };
  }

  /**
   * Execute a git command in the state directory.
   */
  private git(...args: string[]): string {
    try {
      return SafeGitExecutor.run(args, {
        cwd: this.stateDir,
        encoding: 'utf-8',
        stdio: ['pipe', 'pipe', 'pipe'],
        operation: 'src/core/GitStateManager.ts:git',
      });
    } catch (err) {
      // The message names the whole command, and with it an address that may hold a sign-in.
      const { remote } = this.config;
      const text = err instanceof Error ? err.message : String(err);
      throw new Error(withoutSignIn(remote ? text.replaceAll(remote, this.shownRemote()!) : text));
    }
  }
}
