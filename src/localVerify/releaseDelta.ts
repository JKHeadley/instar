import { createHash } from 'node:crypto';

type Read = (resource: string) => Promise<string | null>;
const oid = /^[0-9a-f]{40}$/;
const bot = 'github-actions[bot]';
export function releaseVersion(subject: string, author: string, committer: string): string | null {
  const identity = bot + ' <' + bot + '@users.noreply.github.com>';
  return author === identity && committer === identity
    ? /^chore: release v(\d+\.\d+\.\d+) \[skip ci\]$/.exec(subject)?.[1] ?? null : null;
}

// The commit file list can stop at 300. Compare complete shallow trees, descending
// only through the two directories where the publisher writes release notes.
async function entries(read: Read, sha: string): Promise<Map<string, string>> {
  if (!oid.test(sha)) throw new Error('invalid tree');
  const data = JSON.parse(await read('trees/' + sha) ?? 'null');
  if (data?.sha !== sha || data.truncated !== false || !Array.isArray(data.tree)) throw new Error('incomplete tree');
  const result = new Map<string, string>();
  for (const row of data.tree) {
    if (typeof row.path !== 'string' || !row.path || row.path.includes('/') || result.has(row.path)
      || !oid.test(row.sha) || !['blob', 'tree', 'commit'].includes(row.type)) throw new Error('invalid tree entry');
    result.set(row.path, row.mode + ':' + row.type + ':' + row.sha);
  }
  return result;
}

async function delta(read: Read, before: string, after: string, prefix = ''): Promise<string[]> {
  const [a, b] = await Promise.all([entries(read, before), entries(read, after)]);
  const changes: string[] = [];
  for (const name of new Set([...a.keys(), ...b.keys()])) {
    const old = a.get(name), next = b.get(name);
    if (old === next) continue;
    const path = prefix + name;
    if (path === 'upgrades' || path === 'upgrades/next') {
      if (!old?.startsWith('040000:tree:') || !next?.startsWith('040000:tree:')) throw new Error('unexpected directory change');
      changes.push(...await delta(read, old.slice(-40), next.slice(-40), path + '/'));
    } else {
      if ([old, next].some(id => id !== undefined && !id.startsWith('100644:blob:'))) throw new Error('unexpected mode');
      changes.push(JSON.stringify([path, old?.slice(-40), next?.slice(-40)]));
    }
  }
  return changes;
}

async function versionOnly(read: Read, before: string, after: string, version: string, lock: boolean): Promise<string> {
  const blob = JSON.parse(await read('blobs/' + before) ?? 'null');
  if (blob?.sha !== before || blob.encoding !== 'base64') throw new Error('missing package');
  const text = Buffer.from(blob.content, 'base64').toString('utf8');
  const pkg = JSON.parse(text);
  const prior = pkg.version;
  if (typeof prior !== 'string' || !/^\d+\.\d+\.\d+$/.test(prior) || prior === version
    || (lock && pkg.packages?.['']?.version !== prior)) throw new Error('invalid package version');
  const updated = text.replace(/^  "version": "[0-9.]+",$/m, '  "version": "' + version + '",');
  const result = lock ? updated.replace(/("packages": \{\n    "": \{\n(?:      "name": .*\n)?      "version": ")[0-9.]+"/, '$1' + version + '"') : updated;
  const parsed = JSON.parse(result);
  const hash = createHash('sha1').update('blob ' + Buffer.byteLength(result) + '\0').update(result).digest('hex');
  if (parsed.version !== version || (lock && parsed.packages[''].version !== version) || hash !== after) throw new Error('extra package edits');
  return prior;
}

/** The digest of a sorted row list: what releaseDelta returns, and what a composed chain is compared by. */
export function digestRows(rows: readonly string[]): string {
  return createHash('sha256').update(JSON.stringify(rows)).digest('hex');
}

/** Bind every changed path and both blob IDs. The same digest on a merge preview
 * excludes changes to the PR's own files, including locally edited fragments. */
export async function releaseDelta(read: Read, before: string, after: string, version?: string, onError?: (why: string) => void): Promise<string | null> {
  const rows = await releaseDeltaRows(read, before, after, version, onError);
  return rows ? digestRows(rows) : null;
}

/** releaseDelta's rows before hashing (sorted JSON `[path, oldBlob?, newBlob?]`), so several
 * certified releases can be composed path by path (releaseChain.ts). Same checks, same nulls. */
export async function releaseDeltaRows(read: Read, before: string, after: string, version?: string, onError?: (why: string) => void): Promise<string[] | null> {
  try {
    const rows = (await delta(read, before, after)).sort();
    if (version) {
      const versions: string[] = [];
      let guide = false;
      for (const row of rows) {
        const [path, old, next] = JSON.parse(row);
        if (path === 'package.json' || path === 'package-lock.json') {
          if (!old || !next) return null;
          versions.push(await versionOnly(read, old, next, version, path === 'package-lock.json'));
        } else if (path === 'upgrades/' + version + '.md' && !old && next) guide = true;
        else if (!/^upgrades\/next\/[^/]+\.md$/.test(path) || !old || next) return null;
      }
      const prior = versions;
      if (!guide || prior.length !== 2 || prior[0] !== prior[1]) return null;
    }
    return rows;
  } catch (e) {
    // The caller may log why (the local release proof does); the answer stays null either way.
    try { onError?.(e instanceof Error ? e.message : String(e)); } catch { /* @silent-fallback-ok: a diagnostic sink never changes the answer */ }
    return null;
  } // @silent-fallback-ok: incomplete Git objects force ordinary verification
}
