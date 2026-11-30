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
