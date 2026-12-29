/**
 * Tells the owner once a week that the agent has no online backup at all, until there is one
 * or the owner says no. OnlineBackupWatch speaks when a backup has STOPPED; an agent that never
 * had one was not covered: its setting could say "on" with no place to send to, or with a place
 * where nothing ever arrived.
 *
 * "None" means: no `online-backup.json`, and the folder of the agent's state is in no git
 * repository, or in one without a remote, or in one that holds nothing of it, or no branch of the
 * remote ever held a commit of it (what arrived counts, not that a push was tried). The owner's no is
 * `gitBackup.enabled: false` (or `autoPush: false`), read fresh at every look. A test agent and a
 * source checkout are not asked, nor an agent on several computers: the copy or the no can lie on
 * another one, and this one cannot see that. It only reminds; it sets nothing up.
 */
import path from 'node:path';
import fs from 'node:fs';
import { MachineIdentityManager, isRegistryEntryActive } from '../core/MachineIdentity.js';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { SafeGitExecutor } from '../core/SafeGitExecutor.js';
import { isInstarSourceTree } from '../core/SourceTreeGuard.js';
import { requireTelegramDelivery } from '../messaging/NotificationSelectivityGate.js';
import type { OnlineBackupWatchDeps } from './OnlineBackupWatch.js';

/** A new agent is left alone for its first days; a machine that leads only for a while never gets this far. */
export const NO_BACKUP_FIRST_MS = 3 * 24 * 60 * 60 * 1000;
export const NO_BACKUP_REPEAT_MS = 7 * 24 * 60 * 60 * 1000;
export const NO_BACKUP_TEXT = 'I have no online backup: my memory and our conversations are only on your own computers. If those are lost or break, everything is gone. '
  + 'Answer "set up the backup" and I set up a private online copy with you. Answer "no backup" and I will not ask again. Otherwise I remind you once a week.';
const OP = 'src/monitoring/NoOnlineBackupReminder.ts';

interface Note { since: string; toldAt?: string }

/** Throws unless the message reached the owner: a Telegram message number, or the message stored in the owner's app chat. */
export function requireOwnerDelivery(sent: Awaited<ReturnType<OnlineBackupWatchDeps['send']>>): void {
  if (!sent.appMessageId) requireTelegramDelivery(sent);
}

export class NoOnlineBackupReminder {
  private readonly file: string;

  constructor(private readonly deps: OnlineBackupWatchDeps) {
    this.file = path.join(deps.stateDir, 'state', 'no-online-backup.json');
  }

  /** True: nothing is copied online and nobody declined it. Undefined: nobody can tell now. */
  private async none(): Promise<boolean | undefined> {
    const { projectDir, stateDir } = this.deps;
    if (fs.existsSync(path.join(stateDir, 'state', 'online-backup.json')) || isInstarSourceTree(projectDir)) return false;
    try {
      const config = JSON.parse(await fs.promises.readFile(path.join(stateDir, 'config.json'), 'utf-8'));
      if (config.throwawayAgent || config.gitBackup?.enabled === false || config.gitBackup?.autoPush === false) return false;
      if (Object.values(new MachineIdentityManager(stateDir).loadRegistry().machines).filter(isRegistryEntryActive).length > 1) return false;
      if (!this.insideRepository()) return true;
      const read = async (args: string[]) => (await SafeGitExecutor.read(args, { cwd: stateDir, operation: `${OP}:look`, timeout: 20_000 })).trim();
      return !(await read(['remote'])) || !(await read(['ls-files', '--', '.'])) || !(await read(['log', '-1', '--remotes', '--format=%h', '--', '.']));
    } catch { /* @silent-fallback-ok: without the settings or git's answer nothing may be claimed; the next look asks again */ return undefined; }
  }

  private insideRepository(): boolean {
    for (let dir = path.resolve(this.deps.stateDir); ; dir = path.dirname(dir)) {
      if (fs.existsSync(path.join(dir, '.git'))) return true;
      if (path.dirname(dir) === dir) return false;
    }
  }

  private write(note: Note | null): void {
    if (note) SafeFsExecutor.atomicWriteJsonSync(this.file, note, { operation: OP });
    else if (fs.existsSync(this.file)) SafeFsExecutor.safeUnlinkSync(this.file, { operation: OP });
  }

  private readNote(): Note | null {
    try {
      const note = JSON.parse(fs.readFileSync(this.file, 'utf-8')) as Note;
      return Number.isFinite(Date.parse(note.since)) ? note : null;
    } catch { /* @silent-fallback-ok: no note, or one that cannot be read: the first days start again */ return null; }
  }

  /** True when this reminder speaks for the agent's backup, so nobody else does. */
  async look(): Promise<boolean> {
    const note = this.readNote();
    if (!this.deps.speaks()) { if (note && !note.toldAt) this.write(null); return false; }
    const none = await this.none();
    if (none === undefined) return false;
    if (!none) { this.write(null); return false; }
    const now = (this.deps.now ?? Date.now)();
    const iso = new Date(now).toISOString();
    if (!note) { this.write({ since: iso }); return true; }
    if (now - Date.parse(note.since) < NO_BACKUP_FIRST_MS || (note.toldAt && now - Date.parse(note.toldAt) < NO_BACKUP_REPEAT_MS)) return true;
    // Written first: a note that cannot be written must not become a message every hour.
    this.write({ ...note, toldAt: iso });
    try { requireOwnerDelivery(await this.deps.send(NO_BACKUP_TEXT, `none:${iso.slice(0, 10)}`)); } catch (err) { this.write(note); throw err; }
    return true;
  }
}
