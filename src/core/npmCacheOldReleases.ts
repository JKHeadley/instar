/**
 * Drops the cached downloads of old instar releases after a successful update.
 *
 * npm keeps every package it downloads. Each instar release is about 47 MB, so a machine that
 * installs every release keeps filling its disk: on 2026-12-21 one test machine held 26 old releases
 * and was close to the free-space line where test runs stop starting. Only the two installed releases,
 * the running one and the rollback copy, can still be wanted; an older one is downloaded again if it
 * ever is.
 *
 * Rules:
 *   - only instar's own release tarballs from the public registry, only STRICTLY older than both
 *     installed versions; no other package, and never the whole cache;
 *   - removal goes through npm itself, `npm cache clean <key>`. No file inside the cache is touched
 *     by hand, and `npm cache verify` is not used: it also drops other packages' unused content;
 *   - checked before EVERY removal, skipped when any agent may be using the shared cache: an npm install
 *     of any age, a starting npx, or a write to the cache in the last two minutes. What cannot be read
 *     counts as in use. The next update tries again;
 *   - best effort inside a time budget. It never throws, so it can never fail an update.
 *
 * An install from the registry records one index key per download, the request used here. Cleaning it
 * removes the entry and its content. Another npm command can add a second key for the same content
 * (`pacote:tarball:instar@<version>`); it then points at nothing, which npm treats as "not cached".
 */

import fs from 'node:fs';
import path from 'node:path';
import { isNpmInstall, npmBusy, type ProcessRow } from '../monitoring/diskSteward/pruneCategories.js';

const OLD_RELEASE_KEY = /^make-fetch-happen:request-cache:https:\/\/registry\.npmjs\.org\/instar\/-\/instar-(\d+)\.(\d+)\.(\d+)\.tgz$/;
const RELEASE = /^(\d+)\.(\d+)\.(\d+)(?:-|$)/;

type Triple = readonly [number, number, number];

function triple(m: RegExpExecArray | null): Triple | null {
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

function older(a: Triple, b: Triple): boolean {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
}

/** The cache keys of instar releases strictly older than BOTH installed versions, oldest first. */
export function oldReleaseKeys(cacheList: string, installed: readonly [string, string]): string[] {
  const kept = installed.map((v) => triple(RELEASE.exec(v)));
  if (kept.some((k) => k === null)) return []; // an unreadable version protects everything
  const found = new Map<string, Triple>();
  for (const line of cacheList.split(/\r?\n/)) {
    const key = line.trim();
    const version = triple(OLD_RELEASE_KEY.exec(key));
    if (version && kept.every((k) => older(version, k as Triple))) found.set(key, version);
  }
  return [...found].sort(([, a], [, b]) => (older(a, b) ? -1 : 1)).map(([key]) => key);
}

const CACHE_WRITE_WINDOW_MS = 120_000;
const isMissing = (e: unknown) => (e as NodeJS.ErrnoException)?.code === 'ENOENT';

/**
 * npm writes each download to `_cacache/tmp` and moves it into place. An entry changed in the last two
 * minutes is a write in progress, whatever process does it. A missing folder or a vanished entry is no
 * writer; anything else that cannot be read counts as one.
 */
export async function cacheBeingWritten(cacheRoot: string, now: number): Promise<boolean> {
  const tmp = path.join(cacheRoot, '_cacache', 'tmp');
  let names: string[];
  try {
    names = await fs.promises.readdir(tmp);
  } catch (e) {
    return !isMissing(e); // @silent-fallback-ok: unreadable counts as being written, so nothing is removed and the caller logs "busy"
  }
  for (const name of names) {
    try {
      if ((await fs.promises.lstat(path.join(tmp, name))).mtimeMs >= now - CACHE_WRITE_WINDOW_MS) return true;
    } catch (e) {
      if (!isMissing(e)) return true; // @silent-fallback-ok: as above; a vanished entry is a write that just finished
    }
  }
  return false;
}

export interface OldReleaseSeams {
  /** Run npm with these arguments; rejects on failure or timeout. */
  npm(args: string[], timeoutMs: number): Promise<string>;
  /** Every process on the machine; null when the list cannot be read, which counts as busy. */
  processes(): Promise<readonly ProcessRow[] | null>;
  now?(): number;
}

export interface OldReleaseResult { found: number; removed: number; skipped?: 'busy' | 'error' | 'out-of-time' }

export const OLD_RELEASE_BUDGET_MS = 60_000;

export async function dropOldCachedReleases(installed: readonly [string, string], seams: OldReleaseSeams): Promise<OldReleaseResult> {
  const now = seams.now ?? Date.now;
  const end = now() + OLD_RELEASE_BUDGET_MS;
  let found = 0;
  let removed = 0;
  try {
    const keys = oldReleaseKeys(await seams.npm(['cache', 'ls'], 30_000), installed);
    found = keys.length;
    if (found === 0) return { found, removed };
    const cacheRoot = (await seams.npm(['config', 'get', 'cache'], 10_000)).trim();
    if (!path.isAbsolute(cacheRoot)) return { found, removed, skipped: 'error' };
    // One key per command: npm stops at the first key it cannot read and still exits 0.
    for (const key of keys) {
      const rows = await seams.processes();
      if (rows === null || npmBusy(rows) || rows.some((r) => isNpmInstall(r.command)) || await cacheBeingWritten(cacheRoot, now())) {
        return { found, removed, skipped: 'busy' };
      }
      const left = end - now(); // read after the checks above, which take time themselves
      if (left < 1_000) return { found, removed, skipped: 'out-of-time' };
      await seams.npm(['cache', 'clean', key], Math.min(left, 15_000));
      removed++;
    }
    return { found, removed };
  } catch {
    // @silent-fallback-ok: housekeeping after a finished update; the next update tries again, and the caller logs the result
    return { found, removed, skipped: 'error' };
  }
}
