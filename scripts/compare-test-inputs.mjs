#!/usr/bin/env node
// safe-git-allow: read-only `git ls-tree`, `git diff --name-status` and `git show` of two commits.
/**
 * Which test files would have been left out of a run, had results been kept? Nothing is kept or left out: this only
 * reads what tests/setup/record-inputs.cjs wrote in two runs, and compares the answer with how the later run ended.
 *
 *   node scripts/compare-test-inputs.mjs --before DIR --from COMMIT --to COMMIT [--after DIR] [--red FILE] [--list]
 *
 *   --before, --after  folders with inputs.jsonl of the run on --from and of the run on --to
 *   --red              more red test files of the later run, one path per line (a file that broke before its first test
 *                      leaves no line, so the names from the run's own report belong here)
 *   --list             one line per test file: keep or run, and why
 *
 * Exit: 0 no wrong keep, 1 at least one (a file that would have been kept and was red), 2 could not compare.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const KINDS = ['modules', 'files', 'missing', 'folders', 'trees'];
/** Read by the test runner's main process, which nobody records: a change here runs every file. */
const FOR_EVERY_TEST = [/^vitest[^/]*\.config\.ts$/, /^tests\/setup\//, /^tests\/vitest-setup\.ts$/, /^tsconfig[^/]*\.json$/, /^pnpm-/, /^\.npmrc$/, /^patches\//,
  /^src\/core\/(?:hostTestRunnerSemaphore|testRunnerRunClassifier)\.ts$/];
const VERSIONED = new Set(['package.json', 'package-lock.json']);

/** Every line of a run by test file. Two lines for one file (it ran twice) or an unreadable line count as no record. */
export function readRun(text) {
  const lines = new Map();
  for (const row of text.split('\n')) {
    if (!row) continue;
    let line;
    try { line = JSON.parse(row); } catch { continue; }
    if (line?.v !== 1 || typeof line.file !== 'string') continue;
    lines.set(line.file, lines.has(line.file) ? { ...line, always: ['ran-twice'] } : line);
  }
  return lines;
}

const names = (grouped = {}) => Object.entries(grouped).flatMap(([dir, list]) => list.map((name) => (dir === '.' ? name : `${dir}/${name}`)));

/** The folders of a commit, each with the names directly in it. */
export function treeOf(files) {
  const folders = new Map([['', new Set()]]);
  for (const file of files) {
    let name = file;
    while (name) {
      const cut = name.lastIndexOf('/');
      const dir = cut < 0 ? '' : name.slice(0, cut);
      const known = folders.has(dir);
      if (!known) folders.set(dir, new Set());
      folders.get(dir).add(name.slice(cut + 1));
      if (known) break;
      name = dir;
    }
  }
  return { files: new Set(files), folders };
}

/** The names under which an import can mean this file: without its ending, and the folder of an index file. */
function importNames(file) {
  const bare = file.replace(/\.[^./]+$/, '');
  return /(?:^|\/)index$/.test(bare) ? [bare, bare.slice(0, -'/index'.length)] : [bare];
}

/**
 * Why a test file has to run, or null when everything it read is unchanged.
 * `changes`: [status, path] of git's name-status between the two commits; `everyTest`: a change that concerns every test.
 */
export function whyRun(line, { oldTree, newTree, changes, everyTest }) {
  if (!line) return 'no-record';
  if (line.always.length > 0) return line.always[0];
  if (line.tests === 0) return 'no-test-ran';
  if (line.failed > 0) return 'was-red';
  if (everyTest) return `for-every-test:${everyTest}`;
  const changed = new Set(changes.map(([, file]) => file));
  const cameOrWent = new Set(changes.filter(([status]) => status !== 'M').flatMap(([, file]) => importNames(file)));
  const exists = (tree, name) => tree.files.has(name) || tree.folders.has(name);
  for (const file of names(line.modules)) {
    if (changed.has(file)) return `changed:${file}`;
    if (importNames(file).some((name) => cameOrWent.has(name))) return `other-file-of-this-name:${file}`;
  }
  for (const file of [...names(line.modules), ...names(line.files), ...names(line.folders), ...names(line.trees)]) {
    if (changed.has(file)) return `changed:${file}`;
    if (!exists(oldTree, file)) return `not-in-the-commit:${file}`; // built or left over: its own inputs are unknown
    if (!exists(newTree, file)) return `gone:${file}`;
  }
  for (const file of names(line.missing)) if (exists(newTree, file)) return `now-there:${file}`;
  for (const dir of names(line.folders)) {
    const before = oldTree.folders.get(dir) ?? new Set();
    const after = newTree.folders.get(dir) ?? new Set();
    if (before.size !== after.size || [...before].some((name) => !after.has(name))) return `folder:${dir}`;
  }
  for (const dir of names(line.trees)) {
    const hit = changes.find(([, file]) => dir === '' || file.startsWith(`${dir}/`));
    if (hit) return `folder:${dir}`;
  }
  return null;
}

/** Two runs with the same inputs have to record the same; if not, the record is not complete. */
const sameRecord = (a, b) => b.always.length === 0 && KINDS.every((kind) => JSON.stringify(a[kind]) === JSON.stringify(b[kind]));

export function compare({ before, after, red, ...change }) {
  const files = [...new Set([...before.keys(), ...(after?.keys() ?? []), ...red])].sort();
  const isRed = (file) => red.has(file) || (after?.get(file)?.failed ?? 0) > 0;
  const rows = files.map((file) => ({
    file, why: whyRun(before.get(file), change), red: isRed(file), seconds: after?.get(file)?.seconds ?? before.get(file)?.seconds ?? 0,
    ended: isRed(file) || !!after?.has(file), alike: !after?.has(file) || !before.has(file) || sameRecord(before.get(file), after.get(file)),
  }));
  return { rows, kept: rows.filter((row) => row.why === null), wrong: rows.filter((row) => row.why === null && row.red) };
}

function main(argv) {
  const value = (name) => { const at = argv.indexOf(name); return at < 0 ? undefined : argv[at + 1]; };
  const [before, after, from, to, redFile] = ['--before', '--after', '--from', '--to', '--red'].map(value);
  if (!before || !from || !to) throw new Error('needs --before DIR --from COMMIT --to COMMIT');
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const load = (dir) => readRun(fs.readFileSync(path.join(dir, 'inputs.jsonl'), 'utf8'));
  const parts = git('diff', '--name-status', '--no-renames', '-z', from, to).split('\0').filter(Boolean);
  const changes = [];
  for (let i = 0; i < parts.length; i += 2) changes.push([parts[i], parts[i + 1]]);
  // A release changes only the version in these two. Tests that read them have them in their own record.
  const withoutVersion = (commit, file) => {
    const { version: _own, ...rest } = JSON.parse(git('show', `${commit}:${file}`));
    if (rest.packages?.['']) delete rest.packages[''].version;
    return JSON.stringify(rest);
  };
  const everyTest = changes.map(([, file]) => file).find((file) => FOR_EVERY_TEST.some((rule) => rule.test(file))
    || (VERSIONED.has(file) && withoutVersion(from, file) !== withoutVersion(to, file)));
  const [oldTree, newTree] = [from, to].map((commit) => treeOf(git('ls-tree', '-r', '-z', '--name-only', commit).split('\0').filter(Boolean)));
  const red = new Set(redFile ? fs.readFileSync(redFile, 'utf8').split('\n').map((row) => row.trim()).filter(Boolean) : []);
  const later = after ? load(after) : null;
  const { rows, kept, wrong } = compare({ before: load(before), after: later, red, oldTree, newTree, changes, everyTest });

  const say = (text) => process.stdout.write(`${text}\n`);
  const seconds = (list) => list.reduce((sum, row) => sum + row.seconds, 0);
  if (argv.includes('--list')) for (const row of rows) say(row.why === null ? `keep\t${row.file}` : `run\t${row.file}\t${row.why}`);
  const share = seconds(rows) ? Math.round((100 * seconds(kept)) / seconds(rows)) : 0;
  say(`${changes.length} changed files. Would keep ${kept.length} of ${rows.length} test files, ${seconds(kept).toFixed(0)} of ${seconds(rows).toFixed(0)} s (${share} %)`);
  const reasons = new Map();
  for (const row of rows) if (row.why !== null) { const kind = row.why.replace(/^((?!program|addon)[^:]*):.*/, '$1'); reasons.set(kind, (reasons.get(kind) ?? 0) + 1); }
  say(`Would run: ${[...reasons].sort((a, b) => b[1] - a[1]).map(([kind, n]) => `${kind} ${n}`).join(', ') || 'none'}`);
  if (later) {
    const noLine = [...newTree.files].filter((file) => /^tests\/(?:unit|integration|e2e)\/.*\.test\.ts$/.test(file) && !later.has(file));
    say(`Later run: ${rows.filter((row) => row.red).length} red, ${noLine.length} test files of the commit without a line, ${kept.filter((row) => !row.ended).length} of the kept ones among them`);
    const unlike = kept.filter((row) => !row.alike);
    say(`Same inputs but another record: ${unlike.length}${unlike.length ? ` (${unlike.slice(0, 10).map((row) => row.file).join(', ')})` : ''}`);
  }
  say(`Wrong keeps: ${wrong.length}`);
  for (const row of wrong) say(`  ${row.file}`);
  return wrong.length > 0 ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  try { process.exitCode = main(process.argv.slice(2)); } catch (error) {
    process.stderr.write(`compare-test-inputs: ${error?.message ?? error}\n`);
    process.exitCode = 2;
  }
}
