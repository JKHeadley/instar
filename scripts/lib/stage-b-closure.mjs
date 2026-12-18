/**
 * The Stage-B certified-set code check, shared by scripts/stage-b-certified-fingerprint.mjs
 * (working files, pre-push and publish) and scripts/landing-preflight.mjs (the merged tree of a
 * head onto its base, read-only from git). One definition of the closure, the fingerprint and
 * the partition rules, so the two can never judge the same code differently.
 *
 * Every function reads through a reader: { exists(rel) -> boolean, read(rel) -> Buffer }, with
 * paths relative to the repository root in POSIX form. A reader THROWS when it cannot tell (a read
 * that failed, as opposed to a file that is not there); callers report that as "could not
 * run", never as a mismatch.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const STAGE_B_MANIFEST = 'src/data/stageBCertifiedSet.ts';

function sha256(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }

/** A reader over working files under `root`. */
export function fsReader(root) {
  return {
    exists: (rel) => fs.existsSync(path.join(root, rel)),
    read: (rel) => fs.readFileSync(path.join(root, rel)),
  };
}

export function closureOf(reader, roots) {
  const seen = new Set();
  const work = [...roots];
  while (work.length) {
    const rel = work.pop();
    if (seen.has(rel)) continue;
    seen.add(rel);
    if (!reader.exists(rel)) continue; // reported by the partition check
    const src = reader.read(rel).toString('utf8');
    // Every relative-specifier form: static import/export-from (either quote),
    // side-effect import, dynamic import(), and require(). Fail-closed claim
    // depends on this breadth — a form the matcher misses escapes coverage.
    const specs = [];
    for (const m of src.matchAll(/(?:from|import)\s*\(?\s*(['"])(\.[^'"]+)\1/g)) specs.push(m[2]);
    for (const m of src.matchAll(/require\s*\(\s*(['"])(\.[^'"]+)\1\s*\)/g)) specs.push(m[2]);
    for (const spec of specs) {
      const dep = spec.replace(/\.js$/, '.ts');
      let depRel = path.posix.normalize(path.posix.join(path.posix.dirname(rel), dep));
      const indexRel = depRel.replace(/\.ts$/, '/index.ts');
      if (!reader.exists(depRel) && reader.exists(indexRel)) depRel = indexRel;
      work.push(depRel);
    }
  }
  return [...seen].sort();
}

export function fingerprintOf(reader, certified) {
  const h = crypto.createHash('sha256');
  for (const rel of [...certified].sort()) {
    h.update(sha256(Buffer.from(rel, 'utf8')));
    h.update(sha256(reader.read(rel)));
  }
  return h.digest('hex');
}

/** The manifest is a TS data module; its JSON payload sits between the export and `as const`. */
export function parseCertifiedManifest(src) {
  const m = String(src).match(/STAGE_B_CERTIFIED_SET[^=]*=\s*(\{[\s\S]*\})\s*as const/);
  if (!m) throw new Error(`cannot parse ${STAGE_B_MANIFEST}`);
  return JSON.parse(m[1]);
}

export function partitionProblemsOf(reader, man, closure) {
  const problems = [];
  const certified = new Set(man.certified);
  const excluded = new Set(man.excluded.map((e) => e.file));
  for (const f of closure) {
    if (!certified.has(f) && !excluded.has(f)) problems.push(`unclassified closure member: ${f} — add it to certified, or to excluded with a reason`);
    if (certified.has(f) && excluded.has(f)) problems.push(`${f} is both certified and excluded`);
  }
  for (const f of man.certified) {
    if (!reader.exists(f)) problems.push(`certified file missing on disk: ${f}`);
    if (!closure.includes(f)) problems.push(`certified file no longer in the closure: ${f} — remove or re-root`);
  }
  for (const e of man.excluded) {
    if (!e.reason || e.reason.trim().length < 8) problems.push(`excluded entry without a real reason: ${e.file}`);
    if (!closure.includes(e.file)) problems.push(`excluded entry no longer in the closure: ${e.file} — remove the stale exclusion`);
  }
  return problems;
}

/**
 * The code half of `--check`: partition, fingerprint and per-file drift, read through `reader`.
 * Returns the problems in the order the CLI prints them, plus what the CLI and --write need.
 * Throws only when a read fails or the manifest cannot be parsed.
 */
export function certifiedCodeCheck(reader) {
  const man = parseCertifiedManifest(reader.read(STAGE_B_MANIFEST));
  const closure = closureOf(reader, man.roots);
  const problems = partitionProblemsOf(reader, man, closure);
  const fingerprint = fingerprintOf(reader, man.certified.filter((f) => reader.exists(f)));
  const drifted = [];
  if (fingerprint !== man.fingerprint) {
    for (const f of man.certified) {
      if (reader.exists(f) && man.fileHashes && man.fileHashes[f] && man.fileHashes[f] !== sha256(reader.read(f))) {
        drifted.push(f);
        problems.push(`certified source drifted: ${f}`);
      }
    }
    problems.push(`fingerprint mismatch: manifest ${man.fingerprint.slice(0, 12)}… vs computed ${fingerprint.slice(0, 12)}… — the certified Stage-B code changed since the approved canary. Run and approve a fresh canary, embed its evidence, then rebind with --write.`);
  }
  return { man, closure, problems, fingerprint, drifted, sha256 };
}
