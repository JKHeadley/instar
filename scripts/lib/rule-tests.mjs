// Rule tests: the always-run list for the pre-push check, and the ranking that keeps it honest.
// Pure functions only (no git, no process spawning) so they are unit-tested directly.

/**
 * Parse tests/rule-tests.json. Returns the usable files and every problem found; a problem never
 * hides a usable entry, and an unusable list is reported, never silently treated as empty.
 * @param {string} jsonText
 * @param {{ exists?: (file: string) => boolean }} [opts]
 */
export function parseRuleTestList(jsonText, opts = {}) {
  const exists = opts.exists ?? (() => true);
  const problems = [];
  let data;
  try {
    data = JSON.parse(jsonText);
  } catch (err) {
    return { files: [], problems: [`not valid JSON: ${err instanceof Error ? err.message : String(err)}`], usable: false };
  }
  if (!data || typeof data !== 'object' || !Array.isArray(data.tests)) {
    return { files: [], problems: ['expected an object with a "tests" array'], usable: false };
  }
  const files = [];
  const seen = new Set();
  data.tests.forEach((entry, i) => {
    const file = entry && typeof entry === 'object' ? entry.file : undefined;
    if (typeof file !== 'string' || file.length === 0) { problems.push(`entry ${i}: missing "file"`); return; }
    if (!/^tests\/(unit|integration)\/[A-Za-z0-9_./-]+\.test\.ts$/.test(file) || file.includes('..')) {
      problems.push(`entry ${i}: "${file}" is not a test file under tests/unit or tests/integration`); return;
    }
    if (typeof entry.why !== 'string' || entry.why.trim().length === 0) { problems.push(`entry ${i}: "${file}" has no "why"`); return; }
    if (seen.has(file)) { problems.push(`entry ${i}: "${file}" is listed twice`); return; }
    if (!exists(file)) { problems.push(`entry ${i}: "${file}" does not exist`); return; }
    seen.add(file); files.push(file);
  });
  return { files, problems, usable: true };
}

/**
 * Rank test files by how many distinct pull requests they failed in a window of verify records.
 * A record is one line's `record` object from the verifier's journal: { pr, outcome, startedAt,
 * failedFiles?, kind? }. Main-branch records and records without named failed files are ignored
 * (a run names its failed files only when there are one to three of them).
 * @param {Array<Record<string, unknown>>} records
 * @param {{ sinceMs: number, listed?: Iterable<string> }} opts
 */
export function rankFailedTestFiles(records, opts) {
  const listed = new Set(opts.listed ?? []);
  const byFile = new Map();
  let considered = 0;
  for (const r of records) {
    if (!r || typeof r !== 'object' || r.kind === 'main' || r.outcome !== 'failure') continue;
    const started = Date.parse(String(r.startedAt ?? ''));
    if (!Number.isFinite(started) || started < opts.sinceMs) continue;
    const failed = Array.isArray(r.failedFiles) ? r.failedFiles.filter((f) => typeof f === 'string') : [];
    if (failed.length === 0) continue;
    considered += 1;
    for (const file of failed) {
      const row = byFile.get(file) ?? { file, runs: 0, prs: new Set() };
      row.runs += 1;
      if (typeof r.pr === 'number') row.prs.add(r.pr);
      byFile.set(file, row);
    }
  }
  const rows = [...byFile.values()]
    .map((row) => ({ file: row.file, runs: row.runs, pullRequests: row.prs.size, listed: listed.has(row.file) }))
    .sort((a, b) => b.pullRequests - a.pullRequests || b.runs - a.runs || a.file.localeCompare(b.file));
  return { rows, failedRunsConsidered: considered };
}

/**
 * The rule list a push is checked against: the merge target's list united with the branch's own.
 * A branch cut before a rule was enrolled does not carry it (20 of 25 runs that failed a listed rule
 * in verify, 3 to 5 Dec 2026), and the full verify runs the change merged with main, so main's list
 * decides. Usable when either side parses; existence is checked against the merged tree.
 * @param {{ baseText: string | null, headText: string | null, exists?: (file: string) => boolean }} input
 */
export function unionRuleTestLists({ baseText, headText, exists }) {
  const sides = [['main', baseText], ['branch', headText]];
  const files = [];
  const problems = [];
  let usable = false;
  for (const [side, text] of sides) {
    if (text == null) { problems.push(`${side}: no tests/rule-tests.json`); continue; }
    const r = parseRuleTestList(text, { exists });
    for (const p of r.problems) problems.push(`${side}: ${p}`);
    if (!r.usable) continue;
    usable = true;
    for (const f of r.files) if (!files.includes(f)) files.push(f);
  }
  return { files, problems, usable };
}

/**
 * The remote that holds the repository's real main, from `git remote -v` output: the one whose fetch
 * URL is github.com/JKHeadley/instar. A fork's main can be months old, and testing against it is the
 * leak this check exists to close (CMT-2925 review). Prefers a remote named JKHeadley, then origin,
 * then upstream, then the first match. Returns null when no remote points at the canonical repository.
 */
export function pickCanonicalRemote(remoteVerboseText) {
  const names = [];
  for (const line of String(remoteVerboseText ?? '').split('\n')) {
    const m = line.match(/^(\S+)\s+(\S+)\s+\(fetch\)\s*$/);
    if (m && /github\.com[:/]JKHeadley\/instar(?:\.git)?\/?$/i.test(m[2]) && !names.includes(m[1])) names.push(m[1]);
  }
  for (const preferred of ['JKHeadley', 'origin', 'upstream']) if (names.includes(preferred)) return preferred;
  return names[0] ?? null;
}
