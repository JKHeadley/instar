#!/usr/bin/env node
// safe-git-allow: pre-push smoke runner — read-only git, then Vitest.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  changedFilesSince,
  LOCAL_VERIFY_SMOKE_SOURCE,
  directSmokeCheckoutClean,
  directSmokeReportMatches,
  supportsDirectSmoke,
  trackedDirectSmokeTests,
  classifySmokeInputs,
  classifyVitestListRun,
  createDiscoveryReporter,
  evaluateAffectedSmokeSelection,
  evaluateSmokeBreadth,
  decideStaticSkip,
  failedTestFilesFromVitestJson,
  readSmokeLimits,
  relatedCandidateTests,
  resolvePrePushBase,
  smokeListBase,
  summarizeVitestFilesOnlyJson,
  summarizeVitestListJson,
  withoutGitEnv,
} from './lib/pre-push-scope.mjs';

// Discovery timing starts here and stops at the selection outcome, before any test runs.
const discovery = createDiscoveryReporter();

// Every caller of run() starts Vitest, so this is the one place the hook's GIT_*
// variables are dropped before any test can run git with them.
function run(command, args, opts = {}) {
  return spawnSync(command, args, {
    cwd: opts.cwd ?? process.cwd(),
    env: withoutGitEnv(opts.env ?? process.env),
    encoding: 'utf-8',
    stdio: opts.stdio ?? ['ignore', 'pipe', 'pipe'],
    timeout: opts.timeout,
  });
}

function printSkip(reason) {
  console.log(`⏭️  Local smoke too broad; CI is the authority. ${reason}.`);
  console.log('   The PR test matrix still runs the full suite before merge.');
}

function printIndeterminateFailure(reason) {
  console.warn(`LOCAL SMOKE REQUIRES VERIFICATION — affected set indeterminate; tests run: 0. ${reason}.`);
  console.warn('   PRE_PUSH_SMOKE_RESULT=VERIFY reason=affected-set-indeterminate tests_run=0');
  console.warn('   The local tier did not pass; CI remains the authority and runs the full suite before merge.');
}

function readFailedFiles(reportFile) {
  try {
    return failedTestFilesFromVitestJson(fs.readFileSync(reportFile, 'utf-8'), { cwd: process.cwd() });
  } catch (err) {
    console.warn(`pre-push smoke: could not read failed test files from Vitest JSON (${err instanceof Error ? err.message : err}).`);
    return [];
  }
}

function listSmokeTests(selection, { filesOnly = false } = {}) {
  const reportDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-pre-push-list-'));
  const reportFile = path.join(reportDir, 'vitest-list.json');
  try {
    const result = run('npx', [
      'vitest',
      'list',
      ...(filesOnly ? ['--filesOnly'] : []),
      '--config',
      'vitest.push.config.ts',
      ...selection,
      `--json=${reportFile}`,
    ], {
      // A 21-file change needed nearly five minutes to enumerate affected files on Studio.
      // Keep discovery fail-closed while the test selection work reduces that cost.
      timeout: Number.parseInt(process.env.INSTAR_PRE_PUSH_SMOKE_LIST_TIMEOUT_MS ?? '', 10) || 360_000,
    });

    if (result.status !== 0) return { result };

    try {
      const text = fs.readFileSync(reportFile, 'utf-8');
      const selected = filesOnly ? summarizeVitestFilesOnlyJson(text, { includeFiles: true }) : summarizeVitestListJson(text, { includeCounts: true });
      return { result, selected };
    } catch (err) {
      return { result, selectionError: err };
    }
  } finally {
    fs.rmSync(reportDir, { recursive: true, force: true });
  }
}

/** Shared handling of a listing run that did not produce a usable selection. */
function exitOnUnusableListing(listed, counts = {}) {
  const list = listed.result;
  const listDisposition = classifyVitestListRun(list);
  if (listDisposition.action === 'verify-indeterminate') {
    discovery.report('discovery-failed', counts);
    process.stdout.write(list.stdout ?? '');
    process.stderr.write(list.stderr ?? '');
    printIndeterminateFailure(listDisposition.reason);
    process.exit(75); // Read by .husky/pre-push: not verified, 0 tests ran.
  }
  if (listDisposition.action === 'fail') {
    discovery.report('discovery-failed', counts);
    process.stdout.write(list.stdout ?? '');
    process.stderr.write(list.stderr ?? '');
    process.exit(listDisposition.exitCode);
  }
  if (listed.selectionError || !listed.selected) {
    discovery.report('discovery-failed', counts);
    process.stdout.write(list.stdout ?? '');
    process.stderr.write(list.stderr ?? '');
    console.error(
      `pre-push smoke: could not determine the affected test set from Vitest JSON (${listed.selectionError instanceof Error ? listed.selectionError.message : listed.selectionError ?? 'missing structured result'}) — refusing a reassuring local pass.`,
    );
    process.exit(1);
  }
}

function checkedReport(file, expected, status) {
  try {
    const text = fs.readFileSync(file, 'utf8');
    if (!directSmokeReportMatches(text, expected)) return null;
    const failed = failedTestFilesFromVitestJson(text, { cwd: process.cwd() });
    if (status === 0 && (failed.length || JSON.parse(text).success === false)) return null;
    return failed;
  } catch {
    return null;
  }
}

function runAffectedSmoke(selection, expected) {
  const reportDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-pre-push-smoke-'));
  const reportFile = path.join(reportDir, 'vitest-results.json');
  try {
    const result = run('npx', [
      'vitest',
      'run',
      '--config',
      'vitest.push.config.ts',
      ...selection,
      '--reporter=default',
      '--reporter=json',
      `--outputFile.json=${reportFile}`,
    ], {
      stdio: 'inherit',
    });

    const checked = expected && checkedReport(reportFile, expected, result.status);
    if (expected && (!checked || result.signal || result.error)) {
      console.error('Direct smoke results did not contain the expected files and case counts.');
      return 1;
    }
    if ((result.status ?? 1) === 0) return 0;

    const failedFiles = checked ?? readFailedFiles(reportFile);
    if (failedFiles.length === 0) {
      console.warn('pre-push smoke: no failed test files were found for focused retry; preserving original failure.');
      return result.status ?? 1;
    }

    console.log('');
    console.log(`⚠️  Attempt 1 failed — retrying ${failedFiles.length} failed test file${failedFiles.length === 1 ? '' : 's'} once.`);
    for (const file of failedFiles) console.log(`   - ${file}`);
    console.log('');

    const retryReport = path.join(reportDir, 'vitest-retry-results.json');
    const retryFiles = expected ? failedFiles.map(file => path.resolve(file)) : failedFiles;
    const retry = run('npx', ['vitest', 'run', '--config', 'vitest.push.config.ts', ...retryFiles,
      ...(expected ? ['--reporter=default', '--reporter=json', `--outputFile.json=${retryReport}`] : [])], {
      stdio: 'inherit',
    });
    if (expected) {
      const retryPlan = new Map(retryFiles.map(file => [
        file, { cases: expected.get(file).cases, mustExecute: true },
      ]));
      if (retry.signal || retry.error || !checkedReport(retryReport, retryPlan, retry.status)) {
        console.error('Direct smoke retry did not contain the expected files and case counts.');
        return 1;
      }
    }
    return retry.status ?? 1;
  } finally {
    fs.rmSync(reportDir, { recursive: true, force: true });
  }
}

const base = resolvePrePushBase();
const limits = readSmokeLimits();
let changed = [];

try {
  changed = changedFilesSince(base.ref);
} catch (err) {
  discovery.report('discovery-failed');
  console.warn(`pre-push smoke: could not compute changed files from ${base.ref} (${err instanceof Error ? err.message : err}) — local verification required.`);
  process.exit(1);
}

console.log(`🧪 Running smoke tier against ${base.ref} (${base.reason}); changed files: ${changed.length}.`);

if (changed.length === 0) {
  discovery.report('no-changes', { changed: 0, files: 0, cases: 0 });
  console.log('✅ No changed files relative to smoke base; skipping local smoke.');
  process.exit(0);
}

let breadth = evaluateSmokeBreadth({ changedFileCount: changed.length, testFileCount: 0, testCaseCount: 0 }, limits);
if (breadth.skip) {
  discovery.report('broad-skip', { changed: changed.length });
  printSkip(breadth.reason);
  process.exit(0);
}

const { directTests, deferredE2e, sharedInput, hasSourceChange } = classifySmokeInputs(changed);
let files;
const eligible = supportsDirectSmoke(changed);
let selector;
if (eligible && directSmokeCheckoutClean()) {
  discovery.setMode('direct');
  const tracked = trackedDirectSmokeTests();
  if (tracked) {
    const selectorModule = await import('./lib/pre-push-direct.mjs').catch(() => {
      console.warn('Direct selector unavailable. Using related discovery.');
      return null;
    });
    if (selectorModule) {
      const inventory = listSmokeTests([], { filesOnly: true });
      exitOnUnusableListing(inventory, { changed: changed.length });
      if (!inventory.selected.files.length || inventory.selected.files.some(file =>
        !file.startsWith(process.cwd() + path.sep))) {
        discovery.report('discovery-failed', { changed: changed.length });
        console.error('Invalid Local Verify smoke inventory.');
        process.exit(1);
      }
      files = selectorModule.selectDirectSmokeFiles(changed, inventory.selected.files, process.cwd(), tracked);
      if (files) selector = selectorModule;
    }
  }
}
// Without a usable plan, even a mixed verifier change needs related discovery.
const touchesVerifier = changed.some(file => file.startsWith(LOCAL_VERIFY_SMOKE_SOURCE));
const direct = Boolean(selector) || (!touchesVerifier && (Boolean(sharedInput) || !hasSourceChange));
discovery.setMode(direct ? 'direct' : 'related');
if (selector) {
  console.log(`Direct Local Verify smoke includes ${files.length} candidates. Full shared verification still applies.`);
} else if (direct) {
  if (sharedInput) console.log(`Local smoke: shared input ${sharedInput}; related coverage deferred to CI.`);
  if (deferredE2e.length > 0) console.log(`Local smoke: ${deferredE2e.length} directly changed E2E files deferred to the CI E2E job.`);
  files = directTests.filter(file => fs.existsSync(file)).map(file => path.resolve(file));
} else {
  // A static import scan first: when it is far over the cap, the exact listing
  // (minutes and GBs on a loaded machine) would only confirm a skip.
  // A scan error never blocks: decideStaticSkip returns skip:false and the exact listing decides.
  const staticBreadth = decideStaticSkip(changed, limits);
  if (staticBreadth.error) console.warn(`pre-push smoke: static import scan failed (${staticBreadth.error}); using the exact listing.`);
  if (staticBreadth.skip) {
    discovery.report('broad-skip', { changed: changed.length });
    printSkip(staticBreadth.reason);
    process.exit(0);
  }
  // Related discovery transforms imports. Do it once and reuse the file list.
  // The static scan's candidate tests are passed as file filters, so Vitest transforms only
  // their import graphs instead of the whole suite (about 150 s on 13 Dec 2026 for 7-10 files).
  // No candidate, or a scan error, keeps the whole-suite listing.
  let candidates = [];
  try { candidates = relatedCandidateTests(changed); }
  catch (err) { console.warn(`pre-push smoke: candidate scan failed (${err instanceof Error ? err.message : String(err)}); listing the whole suite.`); }
  console.log(candidates.length > 0
    ? `Local smoke: related listing over ${candidates.length} candidate test files from the import scan.`
    : 'Local smoke: related listing over the whole suite (the import scan found no candidate).');
  const filenames = listSmokeTests(['--changed', smokeListBase(base.ref), ...candidates.map(file => path.resolve(file))], { filesOnly: true });
  exitOnUnusableListing(filenames, { changed: changed.length });
  files = filenames.selected.files;
}

breadth = evaluateSmokeBreadth({ changedFileCount: changed.length, testFileCount: files.length, testCaseCount: 0 }, limits);
if (breadth.skip) {
  discovery.report('broad-skip', { changed: changed.length, files: files.length });
  printSkip(breadth.reason);
  process.exit(0);
}
if (files.length === 0) {
  discovery.report('zero-tests', { changed: changed.length, files: 0, cases: 0 });
  console.log('Local smoke: zero test files selected. CI supplies full coverage.');
  process.exit(0);
}

// Collect and run the exact bounded file selection without another related scan.
const listed = listSmokeTests(files);
exitOnUnusableListing(listed, { changed: changed.length, files: files.length });

const selected = listed.selected;
let expected;
if (selector) {
  const counts = selected.casesByFile;
  if (files.length !== selected.testFileCount || files.some(file => !Object.hasOwn(counts, file))) {
    discovery.report('discovery-failed', { changed: changed.length, files: files.length });
    console.error('Direct smoke collection differs from the selected files.');
    process.exit(1);
  }
  const bounded = selector.boundDirectSmokeCases(changed, counts, process.cwd(), limits.maxTestCases);
  if (bounded) {
    const required = new Set(selector.mandatoryDirectSmokeFiles(changed).map(file => path.resolve(file)));
    files = bounded.files;
    expected = new Map(files.map(file => [file, { cases: counts[file], mustExecute: required.has(file) }]));
    selected.testFileCount = files.length;
    selected.testCaseCount = bounded.cases;
  }
  // If required files alone exceed the limit, retain the unbounded counts
  // for the existing broad-skip decision below.
}
const discoveryCounts = { changed: changed.length, files: selected.testFileCount, cases: selected.testCaseCount };
console.log(`🧪 Local smoke ${direct ? 'direct' : 'related'} selection: ${selected.testFileCount} test files / ${selected.testCaseCount} test cases.`);

const selection = evaluateAffectedSmokeSelection(
  { changedFileCount: changed.length, testFileCount: selected.testFileCount, testCaseCount: selected.testCaseCount },
  limits,
);
if (selection.action === 'skip') {
  discovery.report('broad-skip', discoveryCounts);
  printSkip(selection.reason);
  process.exit(0);
}

if (selection.action === 'no-tests') {
  discovery.report('zero-tests', discoveryCounts);
  console.log(direct ? 'Local smoke: zero test cases selected from directly changed files under the push config.' : 'Local smoke: zero test cases selected from the related file list.');
  process.exit(0);
}

discovery.report('selected', discoveryCounts);
process.exit(runAffectedSmoke(files, expected));
