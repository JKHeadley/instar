#!/usr/bin/env node
/**
 * lint-alignment-map-counts.mjs — the alignment map's summary figures must
 * equal what its own table and the registry hold.
 *
 * Governed by: *One Constitution, Two Books Aligned* (docs/STANDARDS-REGISTRY.md).
 * That article says existing differences between the two books "are listed by
 * name in docs/constitution-alignment-map.md" and that no difference is silent;
 * a map whose totals disagree with its own rows is a symbol standing in for the
 * state (*Verify the State, Not Its Symbol*).
 *
 * Why this exists: docs/constitution-alignment-map.md states its totals in
 * several hand-kept places; this check covers eight of them. On 2026-12-12 they had drifted: the summary said
 * three 1.x-only rows where the table held four, and 100 articles where the
 * registry held 111. Nothing recounted them.
 *
 * MEASURED  — (1) the registry's count of `**Rule.**` lines equals the count
 *                 cell's "N in the registry" and "all N have a row";
 *             (2) the 1.x table has exactly that many rows, numbered 1..N
 *                 with no gap or duplicate;
 *             (3) the "Map result" line's aligned / differs / 1.x-only
 *                 figures equal the table's Status column;
 *             (4) the "One-sided additions" sentence spells the same
 *                 1.x-only figure in words;
 *             (5) the registry-header bullet's figure equals the number of
 *                 entries under "Proposed 2.0 amendments" in the registry;
 *             (6) the "<Word> more articles have no 2.0 counterpart" figure
 *                 equals 1.x-only rows minus the registry's listed amendments;
 *             (7) each "Of the differs rows" class figure equals the differs
 *                 rows of that Class, and the figures sum to the differs total;
 *             (8) the Map result's "plus N rule rows 2.0-only" equals the
 *                 2.0-only rows of the "| R | Rule | Status |" table;
 *             (9) its "N purpose rules 2.0-only (M partial)" equals the
 *                 "| Purpose rule | Status | Note |" table: N rows whose
 *                 Status is exactly 2.0-only, M whose Status begins partial.
 * CERTIFIED — those summary figures are not stale against the table and the
 *             registry at the commit checked.
 * It does NOT certify that any row's status is right, that a title matches
 * its article, that a row's Class is right, the article-number lists beside
 * the "more articles" figure, or the parenthetical list in the count cell.
 * Those are still hand-kept.
 *
 * Exit codes: 0 — clean; 1 — at least one difference; 2 — a summary line the
 * check needs was not found (the map's wording changed: update this check).
 */
import { readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ONES = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
const TENS = ['', '', 'twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
/** 0..99 in words ("twenty-one"); null above that, so the caller can say the check needs extending. */
export function numberWord(n) {
  if (!Number.isInteger(n) || n < 0 || n > 99) return null;
  if (n < 20) return ONES[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
}

export function checkAlignmentMapCounts(mapText, registryText) {
  const problems = [];
  const missing = [];
  const ruleLines = registryText.split('\n').filter((l) => l.startsWith('**Rule.**')).length;

  // the 1.x table: rows after the header whose second column is "1.x article"
  const lines = mapText.split('\n');
  const head = lines.findIndex((l) => /^\|\s*#\s*\|\s*1\.x article\s*\|/.test(l));
  const rows = [];
  if (head < 0) missing.push('the 1.x table header (| # | 1.x article | ...)');
  else {
    for (let i = head + 2; i < lines.length && lines[i].startsWith('|'); i++) {
      const cells = lines[i].split('|').map((c) => c.trim());
      rows.push({ n: Number(cells[1]), status: cells[4], cls: cells[5] });
    }
  }
  const tally = { aligned: 0, differs: 0, '1.x-only': 0 };
  for (const r of rows) {
    if (Object.hasOwn(tally, r.status)) tally[r.status] += 1;
    else problems.push(`row ${r.n}: status "${r.status}" is not aligned, differs or 1.x-only`);
  }
  rows.forEach((r, i) => {
    if (r.n !== i + 1) problems.push(`table row ${i + 1} is numbered ${r.n}; rows must run 1..N with no gap or duplicate`);
  });

  const cell = mapText.match(/\| 1\.x articles with a `\*\*Rule\.\*\*` line \| (\d+) in the registry; all (\d+) have a row below/);
  if (!cell) missing.push('the count cell ("N in the registry; all N have a row below")');
  else {
    if (Number(cell[1]) !== ruleLines) problems.push(`count cell says ${cell[1]} in the registry; the registry has ${ruleLines} Rule lines`);
    if (Number(cell[2]) !== rows.length) problems.push(`count cell says all ${cell[2]} have a row; the table has ${rows.length} rows`);
  }
  if (head >= 0 && rows.length !== ruleLines) problems.push(`the table has ${rows.length} rows; the registry has ${ruleLines} Rule lines`);

  const res = mapText.match(/Map result: \*\*(\d+) aligned, (\d+) differs, (\d+) 1\.x-only\*\*/);
  if (!res) missing.push('the "Map result" line');
  else {
    [['aligned', 1], ['differs', 2], ['1.x-only', 3]].forEach(([k, i]) => {
      if (Number(res[i]) !== tally[k]) problems.push(`Map result says ${res[i]} ${k}; the table has ${tally[k]}`);
    });
  }

  const one = mapText.match(/the ([a-z-]+) 1\.x-only articles/);
  if (!one) missing.push('the "One-sided additions" sentence ("the <number word> 1.x-only articles")');
  else if (one[1] !== numberWord(tally['1.x-only'])) problems.push(`the map says "the ${one[1]} 1.x-only articles"; the table has ${tally['1.x-only']}, so it should read "the ${numberWord(tally['1.x-only']) ?? tally['1.x-only']} 1.x-only articles"`);

  const hdr = mapText.match(/The registry header lists ([a-z-]+) proposed amendments/);
  const start = registryText.indexOf('**Proposed 2.0 amendments**');
  let listed = -1;
  if (start >= 0) {
    const after = registryText.slice(start).split('\n');
    const first = after.findIndex((l) => l.startsWith('- ['));
    listed = 0;
    for (let i = first; first >= 0 && i < after.length && after[i].startsWith('- ['); i++) listed += 1;
  }
  if (!hdr) missing.push('the registry-header bullet ("The registry header lists <number word> proposed amendments")');
  else if (listed < 0) missing.push('the registry\'s "Proposed 2.0 amendments" list');
  else if (hdr[1] !== numberWord(listed)) problems.push(`map says the registry header lists ${hdr[1]} proposed amendments; the registry lists ${listed}${numberWord(listed) ? ` (${numberWord(listed)})` : ''}`);

  const more = mapText.match(/\. ([A-Z][a-z-]+) more articles have no 2\.0 counterpart/);
  if (!more) missing.push('the "<Word> more articles have no 2.0 counterpart" sentence');
  else if (listed >= 0 && more[1].toLowerCase() !== numberWord(tally['1.x-only'] - listed)) problems.push(`map says ${more[1]} more articles have no 2.0 counterpart; 1.x-only (${tally['1.x-only']}) minus listed amendments (${listed}) is ${tally['1.x-only'] - listed}`);

  const brk = mapText.match(/^Of the differs rows: (.+)\.$/m);
  if (!brk) missing.push('the Class breakdown line ("Of the differs rows: ...")');
  else {
    let sum = 0;
    for (const [, n, c] of brk[1].matchAll(/(\d+) `([^`]+)`/g)) {
      sum += Number(n);
      const have = rows.filter((r) => r.status === 'differs' && r.cls === c).length;
      if (Number(n) !== have) problems.push(`"Of the differs rows" says ${n} ${c}; the table has ${have}`);
    }
    if (sum !== tally.differs) problems.push(`"Of the differs rows" figures sum to ${sum}; the table has ${tally.differs} differs rows`);
  }

  const two = mapText.match(/plus (\d+) rule rows 2\.0-only/);
  const twoHead = lines.findIndex((l) => /^\|\s*R\s*\|\s*Rule\s*\|\s*Status\s*\|/.test(l));
  if (!two) missing.push('the Map result\'s "plus N rule rows 2.0-only"');
  else if (twoHead < 0) missing.push('the 2.0-only rule table header (| R | Rule | Status | ...)');
  else {
    let twoRows = 0;
    for (let i = twoHead + 2; i < lines.length && lines[i].startsWith('|'); i++) if (lines[i].split('|').map((c) => c.trim())[3] === '2.0-only') twoRows += 1;
    if (Number(two[1]) !== twoRows) problems.push(`Map result says plus ${two[1]} rule rows 2.0-only; the 2.0-only table has ${twoRows}`);
  }

  const purpose = mapText.match(/(\d+) purpose rules 2\.0-only \((\d+) partial\)/);
  const purposeHead = lines.findIndex((l) => /^\|\s*Purpose rule\s*\|\s*Status\s*\|\s*Note\s*\|/.test(l));
  if (!purpose) missing.push('the Map result\'s "N purpose rules 2.0-only (M partial)"');
  else if (purposeHead < 0) missing.push('the purpose-rule table header (| Purpose rule | Status | Note |)');
  else {
    let only = 0;
    let partial = 0;
    for (let i = purposeHead + 2; i < lines.length && lines[i].startsWith('|'); i++) {
      const status = lines[i].split('|').map((c) => c.trim())[2];
      // A row cut short (fewer than three cells) is reported, not left to throw on the next line.
      if (status === undefined) problems.push(`purpose-rule table line ${i + 1} has no Status cell`);
      else if (status === '2.0-only') only += 1;
      else if (status.startsWith('partial')) partial += 1;
    }
    if (Number(purpose[1]) !== only) problems.push(`Map result says ${purpose[1]} purpose rules 2.0-only; the purpose-rule table has ${only} rows with Status 2.0-only`);
    if (Number(purpose[2]) !== partial) problems.push(`Map result says ${purpose[2]} partial purpose rules; the purpose-rule table has ${partial} rows with Status partial`);
  }

  return { problems, missing, ruleLines, rows: rows.length, tally, listed };
}

const isMain = Boolean(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
if (isMain) {
  const root = process.cwd();
  const mapPath = process.argv[2] || path.join(root, 'docs/constitution-alignment-map.md');
  const regPath = process.argv[3] || path.join(root, 'docs/STANDARDS-REGISTRY.md');
  let mapText, regText;
  try { mapText = readFileSync(mapPath, 'utf8'); regText = readFileSync(regPath, 'utf8'); }
  catch (e) { console.error(`lint-alignment-map-counts: cannot read ${e.path ?? 'an input file'}. Usage: node scripts/lint-alignment-map-counts.mjs [map] [registry], run from the repository root.`); process.exit(2); }
  const r = checkAlignmentMapCounts(mapText, regText);
  if (r.problems.length) {
    console.error('lint-alignment-map-counts: the map\'s summary differs from its table or the registry. Correct these in ' + mapPath + ':\n  - ' + r.problems.join('\n  - '));
  }
  if (r.missing.length) {
    console.error('lint-alignment-map-counts: cannot find ' + r.missing.join('; ') + '. Either restore that wording in the map or the registry, or update scripts/lint-alignment-map-counts.mjs to the new wording.');
    process.exit(2);
  }
  if (r.problems.length) process.exit(1);
  console.log(`lint-alignment-map-counts: clean (${r.rows} rows, ${r.tally.aligned} aligned, ${r.tally.differs} differs, ${r.tally['1.x-only']} 1.x-only, ${r.listed} listed amendments)`);
}
