import fs from 'node:fs';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';

type Seen = { id: number; machine: string };

/** A positive observation survives a missing peer and a restart. Never persist
 * messages, titles, negative answers or the set of conversations a device sees.
 * Topic numbers are unique for the lifetime of the forum. A missing mapping is
 * not a deletion, so it cannot erase another computer's observation. */
export class TelegramHumanHistory {
  private readonly seen = new Map<number, string>();
  private loaded = false;
  private unavailable = false;

  constructor(private readonly file: string) {}

  private load(): void {
    if (this.loaded) return;
    this.loaded = true;
    try {
      const rows: unknown = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (!Array.isArray(rows)) throw new Error('invalid topic evidence');
      for (const row of rows) {
        if (!Number.isSafeInteger(row?.id) || row.id <= 1 || typeof row.machine !== 'string' || !row.machine)
          throw new Error('invalid observation');
        this.seen.set(row.id, row.machine);
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
      this.unavailable = true;
      console.warn('[telegram] Could not read topic evidence. Keeping chats visible.');
    }
  }

  has(id: number): boolean {
    this.load();
    return this.unavailable || this.seen.has(id);
  }

  remember(rows: readonly Seen[]): void {
    this.load();
    if (this.unavailable) return;
    let changed = false;
    for (const { id, machine } of rows) {
      if (this.seen.has(id) || !Number.isSafeInteger(id) || id <= 1 || !machine) continue;
      this.seen.set(id, machine);
      changed = true;
    }
    if (!changed) return;
    try {
      SafeFsExecutor.atomicWriteJsonSync(this.file, Array.from(this.seen, ([id, machine]) => ({ id, machine })),
        { operation: 'TelegramHumanHistory.remember', mode: 0o600 });
    } catch {
      this.unavailable = true;
      console.warn('[telegram] Could not save topic evidence. Keeping chats visible.');
    }
  }
}
