/**
 * codexTurnState — the Codex turn leg of the busy-turn gate
 * (docs/specs/account-move-continuity-repair.md §5, "Codex turn signal").
 *
 * The Claude on-screen activity indicators are unproven for Codex panes, so for
 * a Codex session the gate reads the session's own rollout JSONL instead:
 *
 *   - First probe of a file: read backwards from the end, in chunks, with async
 *     fs (off the event loop), to the most recent `task_started` event. No size
 *     cap — a turn with huge tool output is read in full.
 *   - The scan keeps, per file (keyed by path, device and inode), the offset it
 *     reached and the turn state there. A later probe reads only appended bytes;
 *     an unchanged file (same size, mtime, device, inode) is not re-read; a file
 *     that shrank or whose inode/device changed is read afresh.
 *   - A final line without a trailing newline is never consumed: the kept offset
 *     stops before it, so a line still being written is read once it is whole.
 *   - The cache is LRU-bounded (CODEX_TURN_STATE_MAX_ENTRIES); callers drop an
 *     entry when its session ends via forgetCodexTurnState().
 *
 * Verdict rules (no time threshold anywhere):
 *   - no `task_started` anywhere in the file            ⇒ 'indeterminate'
 *   - the turn opened by the most recent `task_started` is closed by a later
 *     `task_complete` or `turn_aborted`; when both events carry a `turn_id` they
 *     must match (a mismatched end does not close the turn), otherwise file
 *     order decides (one Codex session runs one turn at a time)
 *   - tool calls left unmatched inside a CLOSED turn are ignored
 *   - an open turn, or a `function_call` / `custom_tool_call` without a matching
 *     output (by `call_id`) inside the open turn                  ⇒ 'working'
 *   - a closed last turn                                          ⇒ 'idle'
 *   - an unreadable file, or an unparseable complete line inside the current
 *     turn region                                                 ⇒ 'indeterminate'
 *
 * Event shapes (as already parsed in CodexDeliveryObserver / MomentumCodexTurnEnds):
 *   {"type":"event_msg","payload":{"type":"task_started","turn_id":"…"}}
 *   {"type":"event_msg","payload":{"type":"task_complete"|"turn_aborted","turn_id":"…"}}
 *   {"type":"response_item","payload":{"type":"function_call"|"custom_tool_call","call_id":"…"}}
 *   {"type":"response_item","payload":{"type":"function_call_output"|"custom_tool_call_output","call_id":"…"}}
 */

import { promises as fsp } from 'node:fs';

export type CodexTurnState = 'working' | 'idle' | 'indeterminate';

/** Upper bound on cached rollout entries (LRU). Sized to the live sessions. */
export const CODEX_TURN_STATE_MAX_ENTRIES = 64;

/** Backward-read chunk size. */
const CHUNK_BYTES = 1024 * 1024;
/** Yield to the event loop after parsing this many bytes of lines. */
const YIELD_EVERY_BYTES = 2 * 1024 * 1024;

interface ScanState {
  /** A task_started has been seen at or before the kept offset. */
  sawStart: boolean;
  /** The most recent turn is still open. */
  open: boolean;
  /** turn_id of the most recent task_started (null when it carried none). */
  turnId: string | null;
  /** call_ids of tool calls without output inside the open turn. */
  pendingCalls: Set<string>;
  /** An unparseable complete line appeared inside the current turn region. */
  corrupt: boolean;
}

interface CacheEntry {
  dev: number;
  ino: number;
  size: number;
  mtimeMs: number;
  /** Absolute offset just past the last consumed complete line. */
  offset: number;
  state: ScanState;
}

const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<CodexTurnState>>();
const stats = { reads: 0, bytesRead: 0 };

function freshState(): ScanState {
  return { sawStart: false, open: false, turnId: null, pendingCalls: new Set(), corrupt: false };
}

function cloneState(s: ScanState): ScanState {
  return { ...s, pendingCalls: new Set(s.pendingCalls) };
}

function verdict(s: ScanState): CodexTurnState {
  if (!s.sawStart || s.corrupt) return 'indeterminate';
  if (s.open || s.pendingCalls.size > 0) return 'working';
  return 'idle';
}

function touch(path: string, entry: CacheEntry): void {
  cache.delete(path);
  cache.set(path, entry);
  while (cache.size > CODEX_TURN_STATE_MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

/** Drop the cached scan for a rollout (call when its session ends). */
export function forgetCodexTurnState(rolloutPath: string): void {
  cache.delete(rolloutPath);
}

/** Test/diagnostic read counters (file read calls and bytes read). */
export function codexTurnStateReadStats(): { reads: number; bytesRead: number; cachedEntries: number } {
  return { reads: stats.reads, bytesRead: stats.bytesRead, cachedEntries: cache.size };
}

/** Test helper: clear the cache and the counters. */
export function resetCodexTurnStateForTests(): void {
  cache.clear();
  inflight.clear();
  stats.reads = 0;
  stats.bytesRead = 0;
}

const yieldToLoop = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

async function readAt(fh: fsp.FileHandle, position: number, length: number): Promise<Buffer> {
  const buf = Buffer.alloc(length);
  let got = 0;
  while (got < length) {
    const { bytesRead } = await fh.read(buf, got, length - got, position + got);
    stats.reads += 1;
    stats.bytesRead += bytesRead;
    if (bytesRead === 0) break;
    got += bytesRead;
  }
  return got === length ? buf : buf.subarray(0, got);
}

/** Apply one complete JSONL line to the scan state. */
function applyLine(state: ScanState, line: Buffer): void {
  if (line.length === 0) return;
  let event: { type?: unknown; payload?: { type?: unknown; turn_id?: unknown; call_id?: unknown } };
  try {
    event = JSON.parse(line.toString('utf8'));
  } catch {
    // @silent-fallback-ok: an unparseable line inside the current turn region
    // makes the verdict indeterminate (refuse/defer) until a newer task_started.
    state.corrupt = true;
    return;
  }
  if (!event || typeof event !== 'object') { state.corrupt = true; return; }
  const payload = event.payload;
  if (!payload || typeof payload !== 'object') return;
  const ptype = payload.type;
  if (event.type === 'event_msg') {
    if (ptype === 'task_started') {
      state.sawStart = true;
      state.open = true;
      state.turnId = typeof payload.turn_id === 'string' ? payload.turn_id : null;
      state.pendingCalls = new Set();
      state.corrupt = false;
    } else if (ptype === 'task_complete' || ptype === 'turn_aborted') {
      if (!state.open) return;
      const endId = typeof payload.turn_id === 'string' ? payload.turn_id : null;
      // Both carry a turn_id ⇒ they must match; otherwise file order decides.
      if (state.turnId !== null && endId !== null && endId !== state.turnId) return;
      state.open = false;
      // Calls left unmatched inside a closed turn are ignored.
      state.pendingCalls = new Set();
    }
    return;
  }
  if (event.type === 'response_item') {
    if (ptype === 'function_call' || ptype === 'custom_tool_call') {
      if (!state.open) return;
      // A call without a call_id can never be matched: keep it pending (busy)
      // for the rest of the open turn.
      const id = typeof payload.call_id === 'string' ? payload.call_id : `__no-call-id__${state.pendingCalls.size}`;
      state.pendingCalls.add(id);
    } else if (ptype === 'function_call_output' || ptype === 'custom_tool_call_output') {
      if (typeof payload.call_id === 'string') state.pendingCalls.delete(payload.call_id);
    }
  }
}

/** Apply every complete line in buf[0, buf.length) (buf must end on a newline or be empty). */
async function applyBuffer(state: ScanState, buf: Buffer): Promise<void> {
  let cursor = 0;
  let sinceYield = 0;
  while (cursor < buf.length) {
    const nl = buf.indexOf(0x0a, cursor);
    if (nl < 0) break;
    applyLine(state, buf.subarray(cursor, nl));
    sinceYield += nl + 1 - cursor;
    cursor = nl + 1;
    if (sinceYield >= YIELD_EVERY_BYTES) {
      sinceYield = 0;
      await yieldToLoop();
    }
  }
}

function lineMayBeTaskStarted(line: Buffer): boolean {
  if (!line.includes('task_started')) return false;
  try {
    const ev = JSON.parse(line.toString('utf8')) as { type?: unknown; payload?: { type?: unknown } };
    return ev?.type === 'event_msg' && ev.payload?.type === 'task_started';
  } catch {
    // @silent-fallback-ok: not a usable start; the forward pass sees the same
    // bytes and marks the region corrupt if it falls inside the current turn.
    return false;
  }
}

interface Chunk { base: number; buf: Buffer }

/** Assemble absolute byte range [a, b) from chunks read so far. */
function sliceChunks(chunks: Chunk[], a: number, b: number): Buffer {
  if (b <= a) return Buffer.alloc(0);
  const parts: Buffer[] = [];
  // chunks are in descending base order; walk ascending.
  for (let i = chunks.length - 1; i >= 0; i -= 1) {
    const c = chunks[i];
    const cEnd = c.base + c.buf.length;
    if (cEnd <= a || c.base >= b) continue;
    parts.push(c.buf.subarray(Math.max(a, c.base) - c.base, Math.min(b, cEnd) - c.base));
  }
  return parts.length === 1 ? parts[0] : Buffer.concat(parts);
}

/**
 * Read backwards from `size` to the most recent task_started line. Returns the
 * absolute end of the last complete line (`end`) and the start offset of the
 * task_started line (null when none exists), plus the chunks read.
 */
async function scanBackward(fh: fsp.FileHandle, size: number): Promise<{ start: number | null; end: number; chunks: Chunk[] }> {
  const chunks: Chunk[] = [];
  let pos = size;
  let end: number | null = null;
  let lineEnd = 0; // absolute offset of the newline closing the line being scanned
  while (pos > 0) {
    const n = Math.min(CHUNK_BYTES, pos);
    const base = pos - n;
    const buf = await readAt(fh, base, n);
    if (buf.length !== n) throw new Error('short read');
    chunks.push({ base, buf });
    pos = base;
    let i = buf.length;
    while (i > 0) {
      const nl = buf.lastIndexOf(0x0a, i - 1);
      if (nl < 0) break;
      const abs = base + nl;
      if (end === null) {
        end = abs + 1; // the final line without a trailing newline is not consumed
      } else if (lineMayBeTaskStarted(sliceChunks(chunks, abs + 1, lineEnd))) {
        return { start: abs + 1, end, chunks };
      }
      lineEnd = abs;
      i = nl;
    }
  }
  if (end === null) return { start: null, end: 0, chunks };
  // The file's first line, [0, lineEnd).
  if (lineMayBeTaskStarted(sliceChunks(chunks, 0, lineEnd))) return { start: 0, end, chunks };
  return { start: null, end, chunks };
}

async function probe(rolloutPath: string): Promise<CodexTurnState> {
  let fh: fsp.FileHandle | null = null;
  try {
    fh = await fsp.open(rolloutPath, 'r');
    const st = await fh.stat();
    const prior = cache.get(rolloutPath);
    const sameFile = prior !== undefined && prior.dev === st.dev && prior.ino === st.ino;

    // Unchanged file: no read.
    if (sameFile && prior.size === st.size && prior.mtimeMs === st.mtimeMs) {
      touch(rolloutPath, prior);
      return verdict(prior.state);
    }

    // Appended file: read only the bytes after the kept offset.
    if (sameFile && st.size > prior.size) {
      const appended = await readAt(fh, prior.offset, st.size - prior.offset);
      const lastNl = appended.lastIndexOf(0x0a);
      const state = cloneState(prior.state);
      let offset = prior.offset;
      if (lastNl >= 0) {
        await applyBuffer(state, appended.subarray(0, lastNl + 1));
        offset = prior.offset + lastNl + 1;
      }
      const entry: CacheEntry = { dev: st.dev, ino: st.ino, size: st.size, mtimeMs: st.mtimeMs, offset, state };
      touch(rolloutPath, entry);
      return verdict(state);
    }

    // New, shrunk, replaced, or rewritten-in-place (same size, new mtime) file:
    // read afresh, backwards to the latest start.
    const { start, end, chunks } = await scanBackward(fh, st.size);
    const state = freshState();
    if (start !== null) await applyBuffer(state, sliceChunks(chunks, start, end));
    const entry: CacheEntry = { dev: st.dev, ino: st.ino, size: st.size, mtimeMs: st.mtimeMs, offset: end, state };
    touch(rolloutPath, entry);
    return verdict(state);
  } catch {
    // @silent-fallback-ok: an unreadable rollout is indeterminate, which the
    // gate resolves as busy (refuse interactive, defer proactive).
    return 'indeterminate';
  } finally {
    if (fh) await fh.close().catch(() => undefined);
  }
}

/**
 * The Codex turn state of a rollout: 'working' | 'idle' | 'indeterminate'.
 * Never throws. Concurrent probes of the same path share one read.
 */
export function readCodexTurnState(rolloutPath: string): Promise<CodexTurnState> {
  const running = inflight.get(rolloutPath);
  if (running) return running;
  const p = probe(rolloutPath).finally(() => inflight.delete(rolloutPath));
  inflight.set(rolloutPath, p);
  return p;
}
