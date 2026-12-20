/**
 * One shared release-equal rule for any number of certified releases (Chief 884b32ec, parallel-lines-20261218.md).
 *
 * A pass is credited across a moved main when live main is the tested base followed ONLY by
 * certified release commits (each one proven exactly as a single release is today) and, for a
 * train, landings the car was tested on. The change a car's merge makes on live main must then
 * differ from its tested merge by exactly the releases' combined change, path by path.
 *
 * Releases are combined by their rows, never by their digests: two releases both edit the
 * version line of package.json, so the combined change is (old blob of the first, new blob of
 * the last) for that path, which no pair of digests describes. A path whose rows do not chain
 * (the next release's old blob is not the previous release's new blob, for example a landing
 * edited package.json between them) is refused: no credit, an ordinary run.
 *
 * Pure. Never throws.
 */

import { digestRows } from './releaseDelta.js';

const SHA = /^[0-9a-f]{40}$/;

export const RELEASE_CHAIN_LIMITS = Object.freeze({
  /** Commits walked from live main back to the tested base (releases plus train landings). */
  maxSteps: 12,
});

type Row = [path: string, oldBlob: string | undefined, newBlob: string | undefined];

function parseRow(row: string): Row | null {
  try {
    const v = JSON.parse(row);
    if (!Array.isArray(v) || v.length < 1 || v.length > 3 || typeof v[0] !== 'string' || !v[0]) return null;
    const blob = (b: unknown) => (b === undefined || b === null ? undefined : (typeof b === 'string' && SHA.test(b) ? b : null));
    const o = blob(v[1]), n = blob(v[2]);
    if (o === null || n === null || o === n) return null;
    return [v[0], o, n];
  } catch { return null; } // @silent-fallback-ok: an unreadable row refuses the composition (null)
}

/**
 * Compose the rows of consecutive certified releases, oldest first, into the rows of their
 * combined change, in releaseDelta's own form (sorted JSON rows). One release composes to its
 * own rows, so its digest is the certified digest unchanged. null = not composable (fail closed).
 */
export function composeReleaseRows(perRelease: ReadonlyArray<ReadonlyArray<string>>): string[] | null {
  if (!Array.isArray(perRelease) || perRelease.length === 0) return null;
  const net = new Map<string, { old: string | undefined; next: string | undefined }>();
  for (const rows of perRelease) {
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const seen = new Set<string>();
    for (const raw of rows) {
      const r = parseRow(raw);
      if (!r || seen.has(r[0])) return null;
      seen.add(r[0]);
      const [p, o, n] = r;
      const prior = net.get(p);
      if (!prior) { net.set(p, { old: o, next: n }); continue; }
      // The path must continue exactly where the previous release left it.
      if (prior.next !== o) return null;
      prior.next = n;
    }
  }
  const out: string[] = [];
  for (const [p, { old, next }] of net) {
    if (old === next) continue; // changed and changed back: no net change
    out.push(JSON.stringify([p, old, next]));
  }
  return out.sort();
}

/** The digest a composed chain is compared by (releaseDelta's digest form). */
export function composedReleaseDigest(perRelease: ReadonlyArray<ReadonlyArray<string>>): string | null {
  const rows = composeReleaseRows(perRelease);
  return rows ? digestRows(rows) : null;
}

/** What the walk needs to know about one commit on main. */
export interface ChainCommit {
  parents: string[];
  /** Set only for a certified release commit (mainHealth's releaseCollapsesInto test passed). */
  certifiedRelease?: { delta: string };
  /** The subject claims a release. Only names the refusal when the commit is not certified; never a credit. */
  releaseSubject?: boolean;
  tree?: string;
}

export type ChainWalk =
  | { ok: true; releases: Array<{ sha: string; parent: string; delta: string }>; landings: string[] }
  | { ok: false; reason: 'invalid-input' | 'unreadable' | 'merge-commit' | 'unexpected-commit' | 'uncertified-release' | 'too-long' | 'no-release'; at?: string };

/**
 * Walk live main back to the tested base through sole parents. Every commit on the way must be a
 * certified release, or a landing of a change the car was tested on top of (`landings`, the
 * landing commits of the car's tested prefix; empty for a single car). The walk ends exactly at
 * the tested base, or refuses. Releases come back oldest first. A walk with no release is refused:
 * that is not a release crossing (the ordinary equal-tree credit decides it).
 *
 * A landing is only an identity filter here, not a content proof. After a release, a landing's tree
 * differs from the car's tested prefix by that release, so an exact-tree test would refuse every
 * train. The content proof is the final comparison: the car's merge on live main must differ from
 * its tested merge by exactly the composed releases, so any other difference refuses.
 */
export async function walkReleaseChain(input: {
  testedBase: string;
  mainSha: string;
  landings?: ReadonlySet<string>;
  commit: (sha: string) => Promise<ChainCommit | null>;
}): Promise<ChainWalk> {
  const { testedBase, mainSha } = input;
  if (!SHA.test(testedBase) || !SHA.test(mainSha) || testedBase === mainSha) return { ok: false, reason: 'invalid-input' };
  const landings = input.landings ?? new Set<string>();
  const releases: Array<{ sha: string; parent: string; delta: string }> = [];
  const passed: string[] = [];
  let at = mainSha;
  for (let step = 0; step < RELEASE_CHAIN_LIMITS.maxSteps; step++) {
    let c: ChainCommit | null;
    try { c = await input.commit(at); } catch { c = null; } // @silent-fallback-ok: an unreadable commit refuses the walk
    if (!c || !Array.isArray(c.parents)) return { ok: false, reason: 'unreadable', at };
    if (c.parents.length !== 1 || !SHA.test(c.parents[0])) return { ok: false, reason: 'merge-commit', at };
    const parent = c.parents[0];
    if (c.certifiedRelease && /^[0-9a-f]{64}$/.test(c.certifiedRelease.delta)) {
      releases.push({ sha: at, parent, delta: c.certifiedRelease.delta });
    } else if (landings.has(at)) {
      passed.push(at);
    } else {
      return { ok: false, reason: c.releaseSubject ? 'uncertified-release' : 'unexpected-commit', at };
    }
    if (parent === testedBase) {
      if (releases.length === 0) return { ok: false, reason: 'no-release' };
      return { ok: true, releases: releases.reverse(), landings: passed.reverse() };
    }
    at = parent;
  }
  return { ok: false, reason: 'too-long', at };
}
