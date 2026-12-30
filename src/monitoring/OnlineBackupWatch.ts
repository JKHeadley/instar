/**
 * Tells the owner once when the online backup has stopped, and once when it works again.
 *
 * It looks at what ARRIVED, never at an attempt: a failed push returns the same
 * value as "nothing to do" (GitSync.commitAndPush), and several ways push. Two sources:
 *  1. `.instar/state/online-backup.json` ({ lastArrivedAt, destination }), kept by a
 *     backup of the agent's own after the other side confirmed the copy.
 *  2. Without that file, git: a commit of the agent's state that no remote has yet.
 *     An agent with nothing new to send is therefore never reported.
 * It repairs, retries and sends nothing else. An agent whose online copy never arrived is
 * NoOnlineBackupReminder's, asked first on the same hourly tick.
 */
import path from 'node:path';
import fs from 'node:fs';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { SafeGitExecutor } from '../core/SafeGitExecutor.js';
import { isInstarSourceTree } from '../core/SourceTreeGuard.js';
import { NoOnlineBackupReminder, requireOwnerDelivery } from './NoOnlineBackupReminder.js';
import type { OutboundEnvelope } from '../messaging/NotificationSelectivityGate.js';

export const ONLINE_BACKUP_CHECK_MS = 60 * 60 * 1000;
export const ONLINE_BACKUP_STALE_MS = 24 * 60 * 60 * 1000;
const OP = 'src/monitoring/OnlineBackupWatch.ts';

export interface OnlineBackupWatchDeps {
  projectDir: string;
  stateDir: string;
  gitBackup: { enabled?: boolean; autoPush?: boolean } | undefined;
  /** Only the machine that speaks for the agent reports. */
  speaks: () => boolean;
  /**
   * Rejects when the message did not reach the conversation; it is then tried again an hour later. After a failed send
   * the quiet rules only keep the next try: an answer without a message number is no delivery (requireTelegramDelivery).
   * An owner without Telegram reads it in the app; `appMessageId` names the message stored there.
   */
  send: (text: string, episode: string) => Promise<{ messageId?: number; recorded?: boolean; appMessageId?: string }>;
  now?: () => number;
  log?: (line: string) => void;
}

/** Automatic messages are kept in the quiet feed by default; a stopped backup must reach a person. */
export function onlineBackupEnvelope(episode: string): OutboundEnvelope {
  return { origin: 'automated', category: 'attention-item', significantClass: 'data-loss', sourceContext: `online-backup:${episode}` };
}

const day = (ms: number) => new Date(ms).toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export class OnlineBackupWatch {
  private staleLooks = 0;
  private busy = false;
  private told: boolean;
  private readonly noticeFile: string;
  private readonly reminder: NoOnlineBackupReminder;

  constructor(private readonly deps: OnlineBackupWatchDeps) {
    this.noticeFile = path.join(deps.stateDir, 'state', 'online-backup-notice.json');
    this.told = fs.existsSync(this.noticeFile);
    this.reminder = new NoOnlineBackupReminder(deps);
  }

  /** Since when the online copy is behind; null when it is not; undefined when nobody can tell. */
  async staleSince(): Promise<number | null | undefined> {
    const now = (this.deps.now ?? Date.now)();
    let own: string | null = null;
    try { own = await fs.promises.readFile(path.join(this.deps.stateDir, 'state', 'online-backup.json'), 'utf-8'); }
    catch (err) { if ((err as NodeJS.ErrnoException).code !== 'ENOENT') return undefined; }
    if (own !== null) {
      let at = NaN;
      try { at = Date.parse(JSON.parse(own).lastArrivedAt); } catch { /* @silent-fallback-ok: a half-written file cannot tell; the next look reads it again */ }
      return Number.isFinite(at) ? (now - at > ONLINE_BACKUP_STALE_MS ? at : null) : undefined;
    }
    const { gitBackup, projectDir, stateDir } = this.deps;
    // The built-in backup never runs in a source checkout, and an owner who wants no pushes gets no report.
    if (gitBackup?.enabled !== true || gitBackup.autoPush === false || isInstarSourceTree(projectDir)) return undefined;
    try {
      const read = (args: string[]) => SafeGitExecutor.read(args, { cwd: projectDir, operation: `${OP}:unsent`, timeout: 20_000 });
      if (!(await read(['remote'])).trim()) return undefined;
      const unsent = (await read(['log', 'HEAD', '--not', '--remotes', '--format=%ct', '--', path.relative(projectDir, stateDir) || '.'])).trim();
      if (!unsent) return null;
      const oldest = Math.min(...unsent.split('\n').map((s) => Number(s) * 1000));
      return now - oldest > ONLINE_BACKUP_STALE_MS ? oldest : null;
    } catch { /* @silent-fallback-ok: git could not answer; neither "stopped" nor "works" may be said from that */ return undefined; }
  }

  async tick(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const never = await this.reminder.look().catch((err) => {
        this.deps.log?.(`[online-backup] reminder: ${err instanceof Error ? err.message : String(err)}`);
        return true; // it had something to say and tries again in an hour
      });
      if (never || !this.deps.speaks()) { this.staleLooks = 0; return; }
      const since = await this.staleSince();
      if (since === undefined) return;
      if (since === null) {
        this.staleLooks = 0;
        if (!this.told) return;
        requireOwnerDelivery(await this.deps.send('My online backup works again.', 'works'));
        this.told = false;
        if (fs.existsSync(this.noticeFile)) SafeFsExecutor.safeUnlinkSync(this.noticeFile, { operation: OP });
        return;
      }
      // Two looks an hour apart: right after a start or a wake-up the copy is old only because the computer was off.
      if (this.told || ++this.staleLooks < 2) return;
      requireOwnerDelivery(await this.deps.send(`My online backup has not worked since ${day(since)}. The data is still on this computer; only the online copy is old. There is nothing you need to do. I will write here when it works again.`, String(since)));
      this.told = true;
      SafeFsExecutor.atomicWriteJsonSync(this.noticeFile, { toldAt: new Date((this.deps.now ?? Date.now)()).toISOString(), since: new Date(since).toISOString() }, { operation: OP });
    } catch (err) {
      this.deps.log?.(`[online-backup] ${err instanceof Error ? err.message : String(err)}`);
    } finally { this.busy = false; }
  }
}
