#!/usr/bin/env node
// safe-git-allow: pre-push rule-test runner — removes only its own mkdtemp report dir under os.tmpdir().
// Pre-push rule tests: run the short list in tests/rule-tests.json before every push.
//
// Why: the smoke tier picks tests by following imports from the changed files. Tests that scan the
// repository as text (baseline counts, coverage registries) import nothing a change touches, so the
// smoke tier never ran them, and they failed a full verify run 20 minutes later for a reason the
// author could have seen in a second (45 such failed runs in nine days, 21 to 29 Nov 2026).
//
// This is a local early signal. It blocks the push only on a real, reported test failure. If the
// list is unusable or the tests could not be run at all, it says so loudly and lets the push go:
// the full verify run remains the authority. Opt out: INSTAR_PRE_PUSH_RULES_SKIP=1 git push
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseRuleTestList } from './lib/rule-tests.mjs';
import { failedTestFilesFromVitestJson } from './lib/pre-push-scope.mjs';

const LIST = 'tests/rule-tests.json';

if (process.env.INSTAR_PRE_PUSH_RULES_SKIP === '1') {
  console.log('⏭️  INSTAR_PRE_PUSH_RULES_SKIP=1 — skipping pre-push rule tests (the full verify run still runs them).');
  process.exit(0);
}

let text;
try {
  text = fs.readFileSync(LIST, 'utf-8');
} catch {
  console.warn(`RULE TESTS NOT RUN — ${LIST} could not be read. The full verify run still runs them.`);
  process.exit(0);
}
const list = parseRuleTestList(text, { exists: (file) => fs.existsSync(file) });
for (const problem of list.problems) console.warn(`pre-push rule tests: ${LIST}: ${problem}`);
if (!list.usable || list.files.length === 0) {
  console.warn(`RULE TESTS NOT RUN — ${LIST} lists no usable test file. The full verify run still runs them.`);
  process.exit(0);
}

console.log(`📏 Running ${list.files.length} rule test file${list.files.length === 1 ? '' : 's'} (repository-wide checks the import-based smoke tier cannot select)...`);
const reportDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-pre-push-rules-'));
const reportFile = path.join(reportDir, 'vitest-results.json');
// Ten minutes: the listed files take seconds; the bound exists so a hung runner cannot hang a push.
const RUN_TIMEOUT_MS = 10 * 60 * 1000;

function runRuleTests() {
  const result = spawnSync('npx', [
    'vitest', 'run', '--config', 'vitest.push.config.ts', ...list.files,
    '--reporter=default', '--reporter=json', `--outputFile.json=${reportFile}`,
  ], { stdio: 'inherit', encoding: 'utf-8', timeout: RUN_TIMEOUT_MS });
  if ((result.status ?? 1) === 0) return 0;

  let failed = [];
  try {
    failed = failedTestFilesFromVitestJson(fs.readFileSync(reportFile, 'utf-8'), { cwd: process.cwd() });
  } catch { /* no report: handled below as "could not run" */ }
  if (failed.length === 0) {
    console.warn('RULE TESTS NOT RUN TO A RESULT — the test runner stopped without reporting a failed test file.');
    console.warn('   PRE_PUSH_RULE_TESTS_RESULT=VERIFY reason=no-reported-failure. The push continues; the full verify run remains the authority.');
    return 0;
  }
  console.error('');
  console.error(`❌ ${failed.length} rule test file${failed.length === 1 ? '' : 's'} failed. A full verify run would fail the same way, about 20 minutes in:`);
  for (const file of failed) console.error(`   - ${path.relative(process.cwd(), file)}`);
  console.error(`   Re-run: npx vitest run --config vitest.push.config.ts ${list.files.join(' ')}`);
  console.error('   If a baseline legitimately moved, update it in the same change. Opt out: INSTAR_PRE_PUSH_RULES_SKIP=1 git push');
  return 1;
}

let code = 0;
try {
  code = runRuleTests();
} finally {
  fs.rmSync(reportDir, { recursive: true, force: true });
}
process.exit(code);
