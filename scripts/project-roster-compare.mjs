#!/usr/bin/env node
/**
 * project-roster-compare.mjs — report the independent cross-check recorded with each daily roster run
 * (docs/specs/project-roster-shadow-inventory.md, maturation plan, dev-agent-live stage).
 *
 * The cross-check itself runs inside the Chief of Staff tick, in the same read as the daily run
 * (src/core/projectRosterCompare.ts), and its verdict is written into each run's `comparator` field. This script only
 * reads the local history file and its archives and prints, per winning run, whether every compared row matched. It needs no
 * build and no server, and it changes nothing.
 *
 * Usage: node scripts/project-roster-compare.mjs [--state-dir .instar] [--json]
 * Exit code: 0 when every complete run matched with nothing left out, 1 when any complete run had a mismatch,
 * 2 when there is no complete run, 3 when a run matched only after leaving malformed rows out. The file is this
 * machine's own and unsigned: the check catches a wrong join or a damaged write, not deliberate editing.
 */
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const stateDir = flag('--state-dir') ?? '.instar';
const asJson = args.includes('--json');
const base = path.join(stateDir, 'state', 'project-roster-inventory.jsonl');
const files = [4, 3, 2, 1].map((i) => `${base}.${i}`).concat(base).filter((f) => fs.existsSync(f));

// Reassemble by runId: a run counts only when every chunk line is present once. Then one winner per date and
// registry machine (complete first, then newest writtenAt, then sequence), as the server reader does.
const parts = new Map();
let malformed = 0;
for (const f of files) {
  for (const raw of fs.readFileSync(f, 'utf8').split('\n')) {
    if (!raw.trim()) continue;
    let l;
    try { l = JSON.parse(raw); } catch { malformed++; continue; }
    // The same line-shape check as the server reader (isLine in src/core/projectRosterHistory.ts). The format version
    // is written out because this script runs without a build; a unit test pins HISTORY_FORMAT_VERSION to it.
    const shapeOk = !!l && typeof l === 'object' && l.v === 1 && typeof l.runId === 'string' && typeof l.manifest === 'string'
      && Number.isInteger(l.chunkIndex) && Number.isInteger(l.chunkCount) && l.chunkCount > 0
      && typeof l.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(l.date) && typeof l.writtenAt === 'string' && typeof l.seq === 'number'
      && typeof l.complete === 'boolean' && Array.isArray(l.rows) && (l.registryMachine === null || typeof l.registryMachine === 'string');
    if (!shapeOk) { malformed++; continue; }
    const p = parts.get(l.runId) ?? { lines: new Map(), head: null, dup: false };
    if (p.lines.has(l.chunkIndex)) p.dup = true; else p.lines.set(l.chunkIndex, l);
    if (l.chunkIndex === 0) p.head = l;
    parts.set(l.runId, p);
  }
}
let torn = 0;
const best = new Map();
for (const p of parts.values()) {
  const h = p.head;
  if (!h || p.dup || p.lines.size !== h.chunkCount || [...p.lines.keys()].some((i) => i < 0 || i >= h.chunkCount)) { torn++; continue; }
  // Every chunk must agree on the run's shape, exactly as the server's assembly requires.
  if ([...p.lines.values()].some((l) => l.chunkCount !== h.chunkCount || l.date !== h.date || l.registryMachine !== h.registryMachine || l.manifest !== h.manifest)) { torn++; continue; }
  // The same manifest check as the server reader (src/core/projectRosterHistory.ts): header fields in its order, then rows.
  const header = { date: h.date, writerMachine: h.writerMachine, writerEpoch: h.writerEpoch, registryMachine: h.registryMachine, writtenAt: h.writtenAt, seq: h.seq, previousRunDate: h.previousRunDate, previousWriteFailed: h.previousWriteFailed, complete: h.complete, counts: h.counts, comparator: h.comparator };
  const rows = [...p.lines.keys()].sort((a, b) => a - b).flatMap((i) => p.lines.get(i).rows ?? []);
  const manifestOk = [...p.lines.values()].every((l) => l.manifest === h.manifest) && createHash('sha256').update(JSON.stringify({ header, rows })).digest('hex') === h.manifest;
  if (!manifestOk) { torn++; continue; }
  const r = { date: h.date, registryMachine: h.registryMachine, writerMachine: h.writerMachine, complete: h.complete === true, comparator: h.comparator ?? null, writtenAt: h.writtenAt, seq: h.seq };
  const k = `${r.date}|${r.registryMachine ?? ''}`;
  const cur = best.get(k);
  const better = !cur || (r.complete !== cur.complete ? r.complete : r.writtenAt !== cur.writtenAt ? r.writtenAt > cur.writtenAt : r.seq !== cur.seq ? r.seq > cur.seq : String(r.writerMachine ?? '') > String(cur.writerMachine ?? ''));
  if (better) best.set(k, r);
}
const ordered = [...best.values()].sort((a, b) => (a.date === b.date ? String(a.registryMachine ?? '').localeCompare(String(b.registryMachine ?? '')) : a.date.localeCompare(b.date)));
const complete = ordered.filter((r) => r.complete && r.comparator);
const mismatched = complete.filter((r) => r.comparator.match !== true);
// Graduation evidence is a complete run that matched with nothing left out; a run that skipped malformed rows is reported, not counted.
const partial = complete.filter((r) => r.comparator.match === true && (r.comparator.skipped ?? 0) > 0);

if (asJson) {
  console.log(JSON.stringify({ files: files.length, winningRuns: ordered.length, unusableRuns: torn, completeCompared: complete.length, mismatchedRuns: mismatched.length, partialRuns: partial.length, malformedLines: malformed, runsDetail: ordered }, null, 2));
} else {
  console.log(`Roster daily record: ${ordered.length} winning run(s) in ${files.length} file(s); ${complete.length} complete run(s) cross-checked; ${torn} unusable run(s) skipped.`);
  for (const r of ordered) {
    const verdict = !r.comparator ? 'not cross-checked (a source was not current)' : r.comparator.match ? `all ${r.comparator.compared ?? '?'} compared row(s) matched${r.comparator.skipped ? `, ${r.comparator.skipped} malformed left out` : ''}` : `${r.comparator.mismatches} row(s) did not match`;
    console.log(`  ${r.date}  ${r.registryMachine ?? '(no registry machine)'}  ${r.complete ? 'complete' : 'incomplete'}  ${verdict}`);
  }
  if (malformed) console.log(`  ${malformed} unreadable line(s) skipped.`);
}
process.exit(complete.length === 0 ? 2 : mismatched.length > 0 ? 1 : partial.length > 0 ? 3 : 0);
