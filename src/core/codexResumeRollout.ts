/**
 * Codex resume follows the account.
 *
 * `codex resume <thread>` finds the conversation only inside the `CODEX_HOME`
 * it runs under (`$CODEX_HOME/sessions/YYYY/MM/DD/rollout-<ts>-<thread>.jsonl`);
 * verified 2026-11-18 against codex 0.169.1: an empty home answers "no rollout
 * found for thread id", the same home with the rollout copied in resumes. So
 * when a Codex session is relaunched under another account's home (account swap,
 * pin), the freshest copy of its rollout must be placed there first, the Codex
 * sibling of `placeResumeTranscript` (claudeResumeTranscript.ts).
 *
 * Never deletes: a stale copy already in the target is renamed aside (the new
 * name no longer ends in `.jsonl`, so Codex and instar's lookups ignore it).
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import {
  findRolloutFile,
  invalidateRolloutLookup,
} from '../providers/adapters/openai-codex/observability/sessionPaths.js';

export type CodexRolloutPlacement = 'present' | 'copied' | 'replaced' | 'not-found';

interface Copy { file: string; home: string; mtimeMs: number }

async function copyIn(home: string, threadId: string): Promise<Copy | null> {
  const file = await findRolloutFile(threadId, home);
  if (!file) return null;
  try {
    const st = await fs.stat(file);
    return st.isFile() ? { file, home, mtimeMs: st.mtimeMs } : null;
  } catch {
    // @silent-fallback-ok — a file that vanished between lookup and stat is a copy this
    // home does not hold; the caller reports a conversation found nowhere.
    return null;
  }
}

/**
 * Make sure `targetHome` holds the freshest copy of thread `threadId`'s rollout,
 * looking for it in `sourceHomes`. Returns what it did.
 */
export async function placeCodexResumeRollout(
  threadId: string,
  targetHome: string,
  sourceHomes: readonly string[],
): Promise<{ outcome: CodexRolloutPlacement; from?: string }> {
  if (!/^[A-Za-z0-9._-]+$/.test(threadId) || threadId.includes('..')) return { outcome: 'not-found' };
  const target = path.resolve(targetHome);
  const seen = new Set<string>([target]);
  const sources: Copy[] = [];
  for (const h of sourceHomes) {
    const home = path.resolve(h);
    if (seen.has(home)) continue;
    seen.add(home);
    const c = await copyIn(home, threadId);
    if (c) sources.push(c);
  }
  const existing = await copyIn(target, threadId);
  const newest = sources.sort((a, b) => b.mtimeMs - a.mtimeMs)[0];
  if (existing && (!newest || newest.mtimeMs <= existing.mtimeMs)) return { outcome: 'present' };
  if (!newest) return { outcome: 'not-found' };

  return publish(threadId, targetHome, newest, existing);
}

async function publish(threadId: string, targetHome: string, newest: Copy, existing: Copy | null,
  stable?: () => Promise<boolean>): Promise<{ outcome: CodexRolloutPlacement; from?: string }> {
  const target = path.resolve(targetHome);
  const rel = path.relative(path.join(newest.home, 'sessions'), newest.file);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return { outcome: 'not-found' };
  const dest = existing ? existing.file : path.join(target, 'sessions', rel);
  await fs.mkdir(path.dirname(dest), { recursive: true });
  // Copy under a name Codex ignores, then swap it in: a copy cut off partway never
  // sits at the real name looking like the newest copy, and the old copy is moved
  // aside only once the new one is complete. A failed copy is left under its
  // ignored name (this module never deletes).
  const partial = `${dest}.partial-${process.pid}-${Date.now()}`;
  await fs.copyFile(newest.file, partial);
  if (stable && !await stable()) return { outcome: 'not-found' };
  if (existing) {
    await fs.rename(existing.file, `${existing.file}.set-aside-${Date.now()}`);
  }
  await fs.rename(partial, dest);
  invalidateRolloutLookup(threadId, targetHome);
  if (target !== targetHome) invalidateRolloutLookup(threadId, target);
  return { outcome: existing ? 'replaced' : 'copied', from: newest.home };
}

/** For a move the live pane identifies the source. A newer mtime on a
 * previous login does not authorize replacing the live thread with it. */
export async function placeCodexMove(thread: string, source: string, target: string): Promise<boolean> {
  if (!path.isAbsolute(target) || !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(thread)
    || !path.basename(source).endsWith(`-${thread}.jsonl`)) return false;
  const sessions = path.resolve(source, '../../../..');
  if (path.basename(sessions) !== 'sessions') return false;
  try {
    const before = await fs.lstat(source);
    if (!before.isFile() || !before.size) return false;
    invalidateRolloutLookup(thread, target);
    const dest = await findRolloutFile(thread, target);
    if (dest && !path.basename(dest).endsWith(`-${thread}.jsonl`)) return false;
    const prior = dest ? await fs.lstat(dest) : null;
    if (prior && (!prior.isFile() || !prior.size)) return false;
    const stable = async () => {
      const now = await fs.lstat(source);
      if (now.ino !== before.ino || now.ctimeMs !== before.ctimeMs || now.size !== before.size) return false;
      if (!dest || !prior) {
        const expected = path.join(target, path.relative(path.dirname(sessions), source));
        try {
          await fs.lstat(expected);
          return false;
        } catch (err) {
          // @silent-fallback-ok: only a still-absent destination permits publication.
          return (err as NodeJS.ErrnoException).code === 'ENOENT';
        }
      }
      const current = await fs.lstat(dest);
      return current.ino === prior.ino && current.ctimeMs === prior.ctimeMs && current.size === prior.size;
    };

    // Check the session_meta id, a complete line boundary, and that any
    // shorter copy is an exact prefix. Bound memory for long conversations.
    const src = await fs.open(source, 'r');
    try {
      const buf = Buffer.alloc(1024 * 1024);
      const n = (await src.read(buf, 0, buf.length, 0)).bytesRead;
      const end = buf.subarray(0, n).indexOf(10);
      if (end < 0) return false;
      const meta = JSON.parse(buf.toString('utf8', 0, end));
      if (meta.type !== 'session_meta' || meta.payload?.id !== thread) return false;
      if ((await src.read(buf, 0, 1, before.size - 1)).bytesRead !== 1 || buf[0] !== 10) return false;
      if (dest && prior && dest !== source) {
        const existing = await fs.open(dest, 'r');
        try {
          const other = Buffer.alloc(buf.length);
          if ((await existing.read(other, 0, 1, prior.size - 1)).bytesRead !== 1 || other[0] !== 10) return false;
          const common = Math.min(prior.size, before.size);
          for (let pos = 0; pos < common; pos += buf.length) {
            const len = Math.min(buf.length, common - pos);
            if ((await existing.read(other, 0, len, pos)).bytesRead !== len
              || (await src.read(buf, 0, len, pos)).bytesRead !== len
              || !buf.subarray(0, len).equals(other.subarray(0, len))) return false;
          }
        } finally { await existing.close(); }
      }
    } finally { await src.close(); }
    if (prior && prior.size >= before.size) return await stable();
    const result = await publish(thread, target, { home: path.dirname(sessions), file: source, mtimeMs: before.mtimeMs },
      dest && prior ? { home: target, file: dest, mtimeMs: prior.mtimeMs } : null, stable);
    return result.outcome !== 'not-found';
  } catch {
    // @silent-fallback-ok: unreadable or changing files are reported as not carried by SessionRefresh.
    return false;
  }
}

/** After a stop Codex may still be writing its last lines while it exits. Copy
 * until the source has stayed unchanged through one pause, for a bounded time.
 * False means the target may lack the newest lines; an earlier copy stays. */
export async function settleCodexMove(thread: string, source: string, target: string,
  tries = 10, pauseMs = 300): Promise<boolean> {
  const mark = async () => {
    const stat = await fs.lstat(source).catch(() => null); // @silent-fallback-ok: a missing source fails the copy below.
    return stat ? `${stat.ino}:${stat.size}:${stat.ctimeMs}` : '';
  };
  for (let i = 0; i < tries; i++) {
    const before = await mark();
    const placed = await placeCodexMove(thread, source, target);
    await new Promise<void>(resolve => setTimeout(resolve, pauseMs));
    if (placed && before === await mark()) return true;
  }
  return false;
}
