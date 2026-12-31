/** Complete, non-flushing Chief placement read kept off conversation HTTP handlers. */
import fs from 'node:fs';
import path from 'node:path';
import { CHIEF_OF_STAFF_RECORD_KIND, foldTreeState, foldBindingState, foldChatGroups, type ChatGroup, type UnionEntry } from './ChiefOfStaffStore.js';
import { sanitizeMachineId } from './CoherenceJournal.js';

export interface CreationPlacementView {
  version: string;
  complete: boolean;
  parents: ReadonlyMap<string, string | null>;
  confirmedProjects: ReadonlySet<string>;
  groups?: readonly ChatGroup[];
}

/** Failures are unknown; ENOENT is a genuinely absent stream directory only. */
export function creationPlacementSourceVersion(stateDir: string, pending: unknown): string | null {
  try {
    // A stable queue signature is still an incomplete durable view. Do not publish absence
    // while a recorded placement is waiting to reach the journal's high-water mark.
    if (Array.isArray(pending) && pending.some(status => status && typeof status === 'object'
      && typeof status.lastSeq === 'number' && typeof status.highWaterSeq === 'number'
      && status.lastSeq > status.highWaterSeq)) return null;
    const source = journalSourceSnapshot(stateDir, CHIEF_OF_STAFF_RECORD_KIND);
    return source === null ? null : JSON.stringify([source.version, pending]);
  } catch { return null; /* @silent-fallback-ok: null explicitly means unavailable, never an empty authoritative tree. */ }
}

/** Metadata-only snapshot for one journal kind. Dashboard callers also use these exact filenames for their scan. */
export function journalSourceSnapshot(stateDir: string, kind: string, ownMachine?: string): {
  version: string;
  files: string[];
  bytes: number;
} | null {
  try {
    const root = path.join(stateDir, 'state', 'coherence-journal');
    const observations: unknown[] = [];
    const files: string[] = [];
    let bytes = 0;
    for (const dir of [root, path.join(root, 'peers')]) {
      let names: string[];
      try { names = fs.readdirSync(dir); }
      catch (err) { if ((err as NodeJS.ErrnoException).code === 'ENOENT') { observations.push([dir, 'absent']); continue; } throw err; }
      const relevant = names.filter((name) => {
        const match = /^(.+)\.([a-z-]+)(?:\.\d+)?\.jsonl$/.exec(name);
        return match?.[2] === kind && (dir === root
          ? ownMachine === undefined || match[1] === sanitizeMachineId(ownMachine)
          : !name.includes('.quarantine.'));
      });
      const observedFiles = new Map<string, string>();
      observations.push([dir, [...relevant].sort().map((name) => {
        const file = path.join(dir, name);
        const s = fs.statSync(file);
        if (!s.isFile()) throw new Error('Journal path is not a regular file');
        observedFiles.set(name, file);
        bytes += s.size;
        return [name, s.dev, s.ino, s.size, s.mtimeMs, s.ctimeMs];
      })]);
      // Match the replicated fold's order: own current, newest own archives, then peer listing order.
      if (dir === root && ownMachine !== undefined) {
        const archiveStamp = (name: string) => Number(/\.(\d+)\.jsonl$/.exec(name)?.[1] ?? Infinity);
        relevant.sort((a, b) => archiveStamp(b) - archiveStamp(a));
      }
      for (const name of relevant) files.push(observedFiles.get(name)!);
    }
    return { version: JSON.stringify(observations), files, bytes };
  } catch { return null; /* @silent-fallback-ok: metadata failures prevent a complete or reusable view. */ }
}

/** Where each chat stands, which conversations are open projects, and which groups stand, in one complete set of records. */
export function placementsIn(union: UnionEntry[]): Pick<CreationPlacementView, 'parents' | 'confirmedProjects' | 'groups'> {
  return {
    parents: new Map([...foldTreeState(union)].map(([key, node]) => [key, node.parentConversationKey])),
    confirmedProjects: new Set([...foldBindingState(union)].filter(([, b]) => !!b.binding && b.confirmed && !b.closed).map(([key]) => key)),
    groups: foldChatGroups(union),
  };
}

/** How long a list may show the last complete places while newer records wait to be read. */
export const SHOWN_BEHIND_MAX_MS = 60_000;

export class CreationPlacementSnapshot {
  private view: CreationPlacementView | null = null;
  /** The last complete view, for showing only (`shown`): kept while the next one is read, dropped when a read fails. */
  private last: CreationPlacementView | null = null;
  private behindSince: number | null = null;
  private attempted: string | null | undefined = undefined;
  private queued = false;
  /** Every tree write of the last complete read: a change taken back later uncovers the one before it. */
  private tree: UnionEntry[] = [];
  constructor(private readonly deps: { enabled(): boolean; version(): string | null; load(): UnionEntry[] | null; now(): number }) {}

  /** Older than the newest records perhaps, never wrong: a reader folds them together with those. */
  treeEntries(): readonly UnionEntry[] { return this.tree; }

  get(): CreationPlacementView {
    if (!this.deps.enabled()) return this.unknown('disabled');
    const version = this.deps.version();
    if (version !== null && this.view?.version === version) return this.view;
    if (version !== this.attempted) this.refresh();
    return this.unknown(version ?? 'unavailable');
  }

  /**
   * What a list draws. Every write makes `get` unknown until the records are read again; a list drawn from that would
   * put all chats outside their projects. So the last complete view stays meanwhile, with the newest places in it:
   * a chat just moved stands at its new place. Never for a decision: those ask `get`.
   */
  shown(newestPlaces: () => ReadonlyMap<string, string | null>): CreationPlacementView {
    const current = this.get();
    if (current.complete) { this.behindSince = null; return current; }
    if (!this.last || !this.deps.enabled()) return current;
    this.behindSince ??= this.deps.now();
    if (this.deps.now() - this.behindSince > SHOWN_BEHIND_MAX_MS) return current;
    const last = this.last, newest = newestPlaces();
    if (!newest.size) return last; // the newest records could not be read
    const changed = [...new Set([...last.parents.keys(), ...newest.keys()])].filter((key) => last.parents.get(key) !== newest.get(key));
    // Its own version: a page built from it is built again as soon as a place or the complete view changes.
    return changed.length ? { ...last, version: JSON.stringify([last.version, changed.map((key) => [key, newest.get(key)])]), parents: newest } : last;
  }

  refresh(): void {
    if (this.queued || !this.deps.enabled()) return;
    this.queued = true;
    setImmediate(() => {
      this.queued = false;
      const before = this.deps.version();
      this.attempted = before;
      if (before === null) { this.view = null; return; }
      // The held view was built from exactly these files (get() already serves it for this version), so the
      // Chief tick must not re-read the whole journal and every peer stream on the main thread to rebuild it.
      if (this.view?.version === before) return;
      try {
        const union = this.deps.load();
        const after = this.deps.version();
        if (!union) this.last = null;
        if (!union || after !== before || !this.deps.enabled()) { this.view = null; return; }
        this.tree = union.filter((e) => e.data.recordType === 'tree');
        this.view = this.last = { version: before, complete: true, ...placementsIn(union) };
        this.behindSince = null;
      } catch { this.view = this.last = null; /* @silent-fallback-ok: exposed as incomplete and retried by existing Chief ticks/source changes. */ }
    });
  }
  private unknown(version: string): CreationPlacementView { return { version, complete: false, parents: new Map(), confirmedProjects: new Set() }; }
}
