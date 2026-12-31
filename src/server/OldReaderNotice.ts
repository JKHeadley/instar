/**
 * The owner's Telegram messages wait because the part that receives them runs another main version and
 * does not come back on the right one. Ordinarily its restart takes seconds and nobody is told. When it
 * lasts, this server starts a session that repairs it, and then tells the owner once. Both come from the
 * server, because the receiving part cannot.
 */
export const OLD_READER_AFTER_MS = 5 * 60_000;
export const OLD_READER_NOTICE_ID = 'messages-wait:old-reader';

export interface OldReaderDeps {
  /** Starts one session with this work. Rejects when none could be started. */
  repair(prompt: string): Promise<unknown>;
  /** One notice per case, also after a restart of this server. False while it waits, because the owner just got several others. */
  tell(title: string, text: string): Promise<boolean>;
  close(): void;
  /** Where the owner can write meanwhile, or null when no address can be made. */
  chatLink(): string | null;
}

export class OldReaderNotice {
  private timer: NodeJS.Timeout | null = null;
  constructor(private readonly deps: OldReaderDeps) {}

  /** A message was refused because of its reader's version; it waits on disk. */
  refused(readerVersion: string, serverVersion: string): void {
    if (this.timer) return; // one repair and one notice per case: the timer stays set until a message comes through
    this.timer = setTimeout(() => { void this.lasted(readerVersion, serverVersion); }, OLD_READER_AFTER_MS);
    this.timer.unref?.();
  }

  /** A message came through. The answer to it is the sign for the owner, so nothing more is said. */
  passed(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.deps.close();
  }

  private async lasted(readerVersion: string, serverVersion: string): Promise<void> {
    const thisCase = this.timer;
    let repairing = true;
    try {
      await this.deps.repair(
        `The lifeline of this agent (it receives the Telegram messages) still runs version ${readerVersion}, the server runs ${serverVersion}. `
        + `For ${OLD_READER_AFTER_MS / 60_000} minutes the owner's messages have been waiting on disk because of it. `
        + 'Find out why it did not start anew (its log, state/last-self-restart-at.json), start it anew with the lifeline restart command of this agent\'s own installation '
        + '(on some computers that also restarts the server, which is all right here), '
        + 'and check that it runs the version of the server and that the waiting messages arrived. '
        + 'Do not write to the owner: they get one notice, and the answer to their message is the sign that it works.');
    } catch (err) {
      // @silent-fallback-ok — logged; the notice below then does not promise a repair
      repairing = false;
      console.warn(`[telegram-forward] no session for the old lifeline: ${err instanceof Error ? err.message : err}`);
    }
    const link = this.deps.chatLink();
    await this.tellOwner(thisCase, 'I\'m not getting your Telegram messages',
      'The part of me that receives them didn\'t update properly. '
      + `${repairing ? 'I\'m repairing it, and I\'ll' : 'I\'ll'} answer what you sent as soon as it works again.`
      + (link ? ` Until then, you can write to me here: ${link}` : ''));
  }

  /** A notice that waits is offered again until it is out, or until a message comes through. */
  private async tellOwner(thisCase: NodeJS.Timeout | null, title: string, text: string): Promise<void> {
    if (this.timer !== thisCase) return; // a message came through meanwhile
    try {
      if (await this.deps.tell(title, text) || this.timer !== thisCase) return;
      const again: NodeJS.Timeout = setTimeout(() => { void this.tellOwner(again, title, text); }, OLD_READER_AFTER_MS);
      again.unref?.();
      this.timer = again;
    } catch (err) {
      // @silent-fallback-ok — logged; the send store keeps an accepted notice and sends it again by itself
      console.warn(`[telegram-forward] the notice about waiting messages failed: ${err instanceof Error ? err.message : err}`);
    }
  }
}
