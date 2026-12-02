/**
 * Retention for an agy WORK (`tools`) home (round-8 decision D73).
 *
 * agy itself keeps, under `<home>/.gemini/antigravity-cli/`:
 *   - `log/`              its own per-process logs (`cli-<date>_<time>.log`, plus a
 *                         `latest`-style symlink) — these name the signed-in email;
 *   - `implicit/<id>.pb`  per-conversation context blobs;
 *   - `history.jsonl`     one line per typed prompt (`{display, timestamp, workspace, type}`);
 *   - `conversations/<id>.db(-wal|-shm)`, `brain/<id>/`, `annotations/<id>.pbtxt`.
 * Left alone these grow without bound and keep prompt text forever. Retention:
 *   - anything older than AGY_TOOLS_HOME_MAX_AGE_MS (7 days) is removed;
 *   - then, while the home's retained total is over AGY_TOOLS_HOME_CEILING_BYTES
 *     (200 MB), the oldest removable item goes first;
 *   - a conversation a topic still references (its .db and side files, brain/<id>,
 *     annotations, implicit/<id>.pb) is NEVER removed, at any age or size;
 *   - nothing modified within AGY_TOOLS_HOME_LIVE_GRACE_MS (a running agy is
 *     writing it) is removed by the size rule; symlinks are never followed or removed;
 *   - `history.jsonl` keeps only lines whose `timestamp` is within the age bound
 *     (unparseable lines are kept), rewritten atomically 0600.
 * Every removal goes through SafeFsExecutor. Never throws; returns what it removed.
 * The OAuth token, settings and every other file are never touched (terms clause 6).
 */

import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from '../../../core/SafeFsExecutor.js';
import { withUmask077 } from './slotFolder.js';

export const AGY_TOOLS_HOME_MAX_AGE_MS = 7 * 24 * 3_600_000;
export const AGY_TOOLS_HOME_CEILING_BYTES = 200 * 1024 * 1024;
export const AGY_TOOLS_HOME_LIVE_GRACE_MS = 10 * 60_000;

const UUID_IN_NAME_RE = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\.|$|-)/;

interface Item {
  /** Paths removed together (a conversation's .db and its side files). */
  paths: string[];
  mtimeMs: number;
  size: number;
  /** The conversation id the item belongs to, when its name carries one. */
  conversationId: string | null;
}

export interface AgyToolsHomePruneOptions {
  nowMs?: number;
  maxAgeMs?: number;
  ceilingBytes?: number;
  /** Conversation ids a topic still references — never removed. */
  keepConversationIds?: ReadonlySet<string>;
}

export interface AgyToolsHomePruneResult {
  removed: string[];
  historyLinesDropped: number;
}

function lstatOrNull(p: string): fs.Stats | null {
  try { return fs.lstatSync(p); } catch { /* @silent-fallback-ok — vanished: nothing to keep or remove */ return null; }
}

/** Total size and newest mtime of a file or folder (symlinks counted as 0 and never followed). */
function measure(p: string): { size: number; mtimeMs: number } {
  const st = lstatOrNull(p);
  if (!st || st.isSymbolicLink()) return { size: 0, mtimeMs: st?.mtimeMs ?? 0 };
  if (!st.isDirectory()) return { size: st.size, mtimeMs: st.mtimeMs };
  let size = 0;
  let mtimeMs = st.mtimeMs;
  let names: string[] = [];
  try { names = fs.readdirSync(p); } catch { /* @silent-fallback-ok — unreadable folder measures as itself */ }
  for (const n of names) {
    const m = measure(path.join(p, n));
    size += m.size;
    if (m.mtimeMs > mtimeMs) mtimeMs = m.mtimeMs;
  }
  return { size, mtimeMs };
}

function listNames(dir: string): string[] {
  try { return fs.readdirSync(dir); } catch { /* @silent-fallback-ok — a folder agy has not created yet */ return []; }
}

/** The removable items of a tools home (log files, implicit blobs, conversations with their companions). */
function collectItems(base: string): Item[] {
  const items: Item[] = [];
  const single = (p: string, conversationId: string | null) => {
    const st = lstatOrNull(p);
    if (!st || st.isSymbolicLink()) return;
    const m = measure(p);
    items.push({ paths: [p], mtimeMs: m.mtimeMs, size: m.size, conversationId });
  };
  for (const n of listNames(path.join(base, 'log'))) single(path.join(base, 'log', n), null);
  for (const n of listNames(path.join(base, 'implicit'))) single(path.join(base, 'implicit', n), UUID_IN_NAME_RE.exec(n)?.[1] ?? null);
  // A conversation = its .db + side files + brain/<id> + annotations/<id>.pbtxt, removed together.
  const convDir = path.join(base, 'conversations');
  const ids = new Set<string>();
  for (const n of listNames(convDir)) { const id = UUID_IN_NAME_RE.exec(n)?.[1]; if (id) ids.add(id); }
  for (const n of listNames(path.join(base, 'brain'))) { const id = UUID_IN_NAME_RE.exec(n)?.[1]; if (id) ids.add(id); }
  for (const id of ids) {
    const paths = [
      path.join(convDir, `${id}.db`), path.join(convDir, `${id}.db-wal`), path.join(convDir, `${id}.db-shm`),
      path.join(base, 'brain', id), path.join(base, 'annotations', `${id}.pbtxt`),
    ].filter((p) => { const st = lstatOrNull(p); return !!st && !st.isSymbolicLink(); });
    if (paths.length === 0) continue;
    let size = 0;
    let mtimeMs = 0;
    for (const p of paths) { const m = measure(p); size += m.size; if (m.mtimeMs > mtimeMs) mtimeMs = m.mtimeMs; }
    items.push({ paths, mtimeMs, size, conversationId: id });
  }
  return items;
}

function removePath(p: string): boolean {
  try {
    SafeFsExecutor.safeRmSync(p, { recursive: true, force: true, operation: 'antigravity-cli:tools-home-retention' });
    return true;
  } catch {
    // @silent-fallback-ok — retried at the next prune.
    return false;
  }
}

/** Drop history.jsonl lines older than the age bound (atomic, 0600). Returns lines dropped. */
function trimHistory(file: string, cutoffMs: number): number {
  let text: string;
  try { text = fs.readFileSync(file, 'utf8'); } catch { /* @silent-fallback-ok — no history yet */ return 0; }
  const lines = text.split('\n').filter((l) => l.length > 0);
  const kept = lines.filter((l) => {
    try {
      const ts = (JSON.parse(l) as { timestamp?: unknown }).timestamp;
      return typeof ts !== 'number' || ts >= cutoffMs;
    } catch {
      // @silent-fallback-ok — a line Instar cannot read is agy's business; kept.
      return true;
    }
  });
  const dropped = lines.length - kept.length;
  if (dropped === 0) return 0;
  const tmp = `${file}.instar-tmp.${process.pid}`;
  try {
    withUmask077(() => fs.writeFileSync(tmp, kept.length ? `${kept.join('\n')}\n` : '', { mode: 0o600 }));
    fs.chmodSync(tmp, 0o600);
    fs.renameSync(tmp, file);
    return dropped;
  } catch {
    // @silent-fallback-ok — the history stays as it was; retried at the next prune.
    try { SafeFsExecutor.safeRmSync(tmp, { force: true, operation: 'antigravity-cli:tools-home-retention:tmp' }); } catch { /* @silent-fallback-ok — best-effort */ }
    return 0;
  }
}

/** Apply D73 retention to one agy WORK home. Never throws. */
export function pruneAgyToolsHome(home: string, opts: AgyToolsHomePruneOptions = {}): AgyToolsHomePruneResult {
  const nowMs = opts.nowMs ?? Date.now();
  const maxAge = opts.maxAgeMs ?? AGY_TOOLS_HOME_MAX_AGE_MS;
  const ceiling = opts.ceilingBytes ?? AGY_TOOLS_HOME_CEILING_BYTES;
  const keep = opts.keepConversationIds ?? new Set<string>();
  const base = path.join(home, '.gemini', 'antigravity-cli');
  const removed: string[] = [];
  try {
    const historyLinesDropped = trimHistory(path.join(base, 'history.jsonl'), nowMs - maxAge);
    const items = collectItems(base);
    const protectedItem = (it: Item) => it.conversationId !== null && keep.has(it.conversationId);
    const gone = new Set<Item>();
    for (const it of items) if (!protectedItem(it) && nowMs - it.mtimeMs > maxAge) gone.add(it);
    let total = items.filter((it) => !gone.has(it)).reduce((s, it) => s + it.size, 0);
    if (total > ceiling) {
      const oldestFirst = items
        .filter((it) => !gone.has(it) && !protectedItem(it) && nowMs - it.mtimeMs > AGY_TOOLS_HOME_LIVE_GRACE_MS)
        .sort((a, b) => a.mtimeMs - b.mtimeMs);
      for (const it of oldestFirst) {
        if (total <= ceiling) break;
        gone.add(it);
        total -= it.size;
      }
    }
    for (const it of gone) for (const p of it.paths) if (removePath(p)) removed.push(p);
    return { removed, historyLinesDropped };
  } catch {
    // @silent-fallback-ok — retention is housekeeping; the next run retries.
    return { removed, historyLinesDropped: 0 };
  }
}
