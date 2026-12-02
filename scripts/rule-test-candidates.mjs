#!/usr/bin/env node
// Which test files keep failing pull requests? Reads a verifier journal and ranks failed files by
// the number of distinct pull requests they failed, marking which are already in
// tests/rule-tests.json. A file that fails many different pull requests is either an unreliable
// test (fix the test) or a rule test the pre-push check should run (add it to the list).
// This prints a report; it decides nothing.
//
// Usage: node scripts/rule-test-candidates.mjs --journal <path to local-verify journal.jsonl> [--days 7] [--top 20] [--json]
import fs from 'node:fs';
import { parseRuleTestList, rankFailedTestFiles } from './lib/rule-tests.mjs';

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const journal = arg('journal', '');
const days = Number(arg('days', '7'));
const top = Number(arg('top', '20'));
if (!journal || !Number.isFinite(days) || days <= 0 || !Number.isFinite(top) || top <= 0) {
  console.error('usage: node scripts/rule-test-candidates.mjs --journal <journal.jsonl> [--days 7] [--top 20] [--json]');
  process.exit(2);
}
let lines;
try {
  lines = fs.readFileSync(journal, 'utf-8').split('\n');
} catch (err) {
  console.error(`could not read ${journal}: ${err instanceof Error ? err.message : err}`);
  process.exit(2);
}
const records = [];
let unreadable = 0;
for (const line of lines) {
  if (!line.trim()) continue;
  try {
    const row = JSON.parse(line);
    if (row && row.record) records.push(row.record); else unreadable += 1;
  } catch { unreadable += 1; }
}
let listed = [];
try {
  listed = parseRuleTestList(fs.readFileSync('tests/rule-tests.json', 'utf-8')).files;
} catch { /* no list in this checkout: every file shows as not listed */ }
const ranked = rankFailedTestFiles(records, { sinceMs: Date.now() - days * 86_400_000, listed });
if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ days, journalRecords: records.length, unreadableLines: unreadable, ...ranked, rows: ranked.rows.slice(0, top) }, null, 1));
  process.exit(0);
}
console.log(`Failed test files over the last ${days} days: ${ranked.failedRunsConsidered} failed pull-request runs in that window named their failed files (journal holds ${records.length} records in all, ${unreadable} unreadable lines).`);
console.log('pull requests | runs | in the rule list | file');
for (const row of ranked.rows.slice(0, top)) {
  console.log(`${String(row.pullRequests).padStart(13)} | ${String(row.runs).padStart(4)} | ${row.listed ? 'yes' : 'no '}              | ${row.file}`);
}
if (ranked.rows.length > top) console.log(`${ranked.rows.length - top} more files not shown.`);
