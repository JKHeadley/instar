/**
 * FileWriterRecord — which conversation wrote a file with the Write or Edit tool.
 *
 * Its one reader is the scope-accretion sweep. The hold may stop counting a file only when this
 * record PROVES that another conversation made it. So every doubt reads as "cannot tell", and the
 * hold goes on counting: a session without a known conversation, a write by the run itself, and
 * a run that began before `since` (the moment from which nothing was forgotten or damaged).
 * Not seen here: files made by shell commands, and writes whose event never reached the server.
 *
 * Kept per path: conversation and time. Never contents. One file, one writer (the server).
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { classifyArtifactPath } from './ScopeAccretionSweep.js';

const MAX_PATHS = 1000;
const KEEP_MS = 7 * 24 * 60 * 60_000;
/** Longer than this a path is not stored; it counts as a gap. */
const MAX_PATH_CHARS = 1000;
/** A repeated write of the same file by the same conversation is not saved again this soon. */
const REPEAT_MS = 30_000;
const UNKNOWN = 'unknown';

/** path → conversation (or `unknown`) → time of its last write (ms). */
type Writers = Map<string, Record<string, number>>;

export interface ForeignFiles {
  /** Proven: only other conversations wrote this file, at least once since the run began. */
  isForeign(file: string): boolean;
  /**
   * The checkouts in which `relPath` exists and is proven foreign. Empty as soon as the run itself
   * or an unknown session wrote a file with this path in any checkout.
   */
  foreignCheckouts(relPath: string): string[];
}

/** The file's real path. A missing file is resolved through its nearest existing folder. */
function realPath(p: string): string {
  try {
    return fs.realpathSync.native(p);
  } catch {
    const parent = path.dirname(p);
    return parent === p ? p : path.join(realPath(parent), path.basename(p));
  }
}

/** Could the sweep ever charge this file? The checkout is not known here, so every tail is tried. */
function canBeCharged(abs: string): boolean {
  const parts = abs.split(path.sep).filter(Boolean);
  return parts.some((_, i) => {
    const cls = classifyArtifactPath(parts.slice(i).join('/'));
    return cls === 'deliverable' || cls === 'companion';
  });
}

export class FileWriterRecord {
  private readonly file: string;
  private readonly now: () => number;
  private since = 0;
  private loaded = false;
  private writers: Writers = new Map();

  constructor(stateDir: string, now: () => number = Date.now) {
    this.file = path.join(stateDir, 'state', 'file-writers.json');
    this.now = now;
  }

  /** Remember one write. `conversation` is null when the session's conversation is not known. */
  record(filePath: string, cwd: string | undefined, conversation: string | null): void {
    this.load();
    const at = this.now();
    if (!path.isAbsolute(filePath) && !cwd) {
      this.gap(at);
      return;
    }
    const abs = realPath(path.resolve(cwd ?? '/', filePath));
    if (!canBeCharged(abs)) return;
    if (abs.length > MAX_PATH_CHARS) {
      this.gap(at);
      return;
    }
    const by = this.writers.get(abs) ?? {};
    const who = conversation ?? UNKNOWN;
    if (at - (by[who] ?? 0) < REPEAT_MS) return;
    by[who] = at;
    // Oldest first, so the limit drops what was written longest ago.
    this.writers.delete(abs);
    this.writers.set(abs, by);
    for (const [p, seen] of this.writers) {
      const last = Math.max(...Object.values(seen));
      if (this.writers.size <= MAX_PATHS && at - last < KEEP_MS) break;
      this.writers.delete(p);
      // A forgotten path must not look foreign later: a run from before this moment gets no proof.
      this.since = Math.max(this.since, last + 1);
    }
    this.save(at);
  }

  /** The proofs for one run. `startedAt` unreadable → no proof at all. */
  forRun(conversation: string, startedAt: string): ForeignFiles {
    this.load();
    const start = Date.parse(startedAt);
    const complete = Number.isFinite(start) && this.since <= start;
    const others = (by: Record<string, number>) => Object.keys(by).every((who) => who !== UNKNOWN && who !== conversation);
    const proven = (by: Record<string, number> | undefined) => !!by && complete && others(by) && Object.values(by).some((t) => t >= start);
    return {
      isForeign: (file) => proven(this.writers.get(realPath(file))),
      foreignCheckouts: (relPath) => {
        const tail = path.sep + path.normalize(relPath);
        const same = complete ? [...this.writers].filter(([p]) => p.endsWith(tail)) : [];
        if (!same.every(([, by]) => others(by))) return [];
        return same.filter(([p, by]) => proven(by) && fs.existsSync(p)).map(([p]) => p.slice(0, -tail.length));
      },
    };
  }

  /** From here back the record is not complete. */
  private gap(at: number): void {
    this.since = at + 1;
    this.save(at);
  }

  /** Once, at the first use. */
  private load(): void {
    if (this.loaded) return;
    this.loaded = true;
    let text: string;
    try {
      text = fs.readFileSync(this.file, 'utf8');
    } catch {
      /* @silent-fallback-ok — no readable record yet: it is complete only from now on */
      this.gap(this.now());
      return;
    }
    try {
      const saved = JSON.parse(text) as { since: unknown; files: unknown };
      const files = Object.entries(saved.files as Record<string, Record<string, number>>);
      const whole = Number.isFinite(saved.since) && files.every(([p, by]) =>
        path.isAbsolute(p) && !!by && typeof by === 'object' && Object.keys(by).length > 0 && Object.values(by).every(Number.isFinite));
      if (!whole) throw new Error('not a writer record');
      this.since = saved.since as number;
      this.writers = new Map(files);
    } catch (err) {
      console.warn(`[file-writers] the record was damaged and starts again: ${err instanceof Error ? err.message : String(err)}`);
      this.gap(this.now());
    }
  }

  private save(at: number): void {
    const tmp = `${this.file}.${process.pid}.tmp`;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(tmp, JSON.stringify({ since: this.since, files: Object.fromEntries(this.writers) }), { mode: 0o600 });
      fs.renameSync(tmp, this.file);
    } catch (err) {
      // @silent-fallback-ok — a write that is not on disk is a gap: the hold goes on counting
      this.since = at + 1;
      console.warn(`[file-writers] could not save: ${err instanceof Error ? err.message : String(err)}`);
      // The record on disk lacks this write. Emptied, it proves nothing after a restart either.
      try {
        fs.truncateSync(this.file, 0);
      } catch {
        /* @silent-fallback-ok — reported above; usually there is no older record to empty */
      }
    }
  }
}
