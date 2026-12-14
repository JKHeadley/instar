/**
 * The reviewed flaky list (`tests/flaky-list.json`): a second source of evidence for the
 * import-related isolation re-run (flaky-test class fix, car 2). An entry lets a failed file that
 * reaches the change have the three solo passes only when every failed test in it matches an
 * entry by full name AND by its normalised first error line, the entry is owned and unexpired
 * (at most 14 days), and the change edits neither the file nor any of the entry's subject files.
 *
 * The list is read from the trusted main commit, never from the candidate tree, so a pull request
 * cannot grant itself a rescue by adding or renewing an entry. A hook (file-level) failure is
 * never rescued: it carries no test name and no complete cause. Nothing here writes the list.
 * Pure.
 */
import type { FileCounts, FlakyOnMainTest } from './laneReport.js';

/** The list's path in the repo. */
export const FLAKY_LIST_PATH = 'tests/flaky-list.json';

/** At most this many days between an entry's `added` and its `expires`. */
export const FLAKY_LIST_MAX_DAYS = 14;

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 200;
const MAX_SUBJECTS = 20;

/** One reviewed entry. */
export interface FlakyListEntry {
  /** The test file, repo-relative. */
  file: string;
  /** The failed test's full name, whole. */
  test: string;
  /** Its first error line as the lane report gives it (compared after `normaliseErrorLine`). */
  line: string;
  /** Who answers for the entry. */
  owner: string;
  /** When it was added (ISO). */
  added: string;
  /** When it stops rescuing (ISO), at most 14 days after `added`. */
  expires: string;
  /** The source the test exercises: a change that edits any of these gets no rescue. */
  subjects: string[];
}

export interface FlakyList {
  entries: FlakyListEntry[];
  /** Entries left out, each with why (bounded). */
  ignored: Array<{ index: number; reason: string }>;
}

const isIso = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) && !Number.isNaN(Date.parse(v));
const isPath = (v: unknown): v is string => typeof v === 'string' && v.length >= 1 && v.length <= 300 && !v.startsWith('/') && !v.split('/').includes('..');

/**
 * Parse the list text as of `now`. Throws on text that is not a `{ "entries": [...] }` object
 * (the caller then uses no list). An entry that is malformed, unowned, not yet added, expired,
 * or longer than 14 days is left out and named in `ignored`.
 */
export function parseFlakyList(text: string, now: number): FlakyList {
  const doc = JSON.parse(text) as unknown;
  if (!doc || typeof doc !== 'object' || Array.isArray(doc) || !Array.isArray((doc as { entries?: unknown }).entries)) {
    throw new Error('flaky list is not an object with an entries array');
  }
  const raw = (doc as { entries: unknown[] }).entries;
  if (raw.length > MAX_ENTRIES) throw new Error(`flaky list has ${raw.length} entries (at most ${MAX_ENTRIES})`);
  const entries: FlakyListEntry[] = [];
  const ignored: FlakyList['ignored'] = [];
  raw.forEach((e, index) => {
    const x = e as Record<string, unknown> | null;
    const no = (reason: string) => { ignored.push({ index, reason }); };
    if (!x || typeof x !== 'object' || Array.isArray(x)) return no('not an object');
    if (!isPath(x.file)) return no('file');
    if (typeof x.test !== 'string' || x.test.length < 1 || x.test.length > 300) return no('test');
    if (typeof x.line !== 'string' || x.line.trim().length < 1 || x.line.length > 400) return no('line');
    if (typeof x.owner !== 'string' || x.owner.trim().length < 1 || x.owner.length > 100) return no('owner');
    if (!isIso(x.added) || !isIso(x.expires)) return no('dates');
    if (!Array.isArray(x.subjects) || x.subjects.length < 1 || x.subjects.length > MAX_SUBJECTS || !x.subjects.every(isPath)) return no('subjects');
    const added = Date.parse(x.added);
    const expires = Date.parse(x.expires);
    if (expires <= added || expires - added > FLAKY_LIST_MAX_DAYS * DAY_MS) return no('longer than 14 days');
    if (added > now) return no('not yet added');
    if (expires <= now) return no('expired');
    entries.push({ file: x.file, test: x.test, line: x.line, owner: x.owner, added: x.added, expires: x.expires, subjects: [...x.subjects] as string[] });
  });
  return { entries, ignored };
}

/**
 * The comparable form of a first error line: whitespace collapsed, temp paths and digit runs
 * replaced. Durations, ports, pids and temp folder names differ run to run; the words and the
 * shape of the error do not. Safe to loosen this far: a rescue still needs three clean solo passes.
 */
export function normaliseErrorLine(line: string): string {
  return line
    .replace(/(?:\/private)?\/(?:var\/folders|tmp|var\/tmp)\/\S*/g, '<tmp>')
    .replace(/\d+/g, 'N')
    .replace(/\s+/g, ' ')
    .trim();
}

export type FlakyListRefusalReason = 'noListEntry' | 'lineDiffers' | 'subjectEdited' | 'fileLevelFailure' | 'namedCountMismatch' | 'duplicateTestName' | 'tooManyFailedTests';

/**
 * May this failed file have the three solo passes on the list's evidence? `c` is the lane run's
 * counts for the file, `changed` the paths the change edits. Every failed test must match an
 * entry of this file by full name and normalised line; a single unmatched failure refuses the
 * whole file. The returned evidence rows have the shape the three-pass path records
 * (`at` = the entry's `added`, `runLog` = 'flaky-list').
 */
export function flakyListEligibility(file: string, c: FileCounts | undefined, list: FlakyList | null, changed: ReadonlySet<string>, maxNames: number):
  | { eligible: true; evidence: FlakyOnMainTest[]; entries: FlakyListEntry[] }
  | { eligible: false; reason: FlakyListRefusalReason; test?: string } {
  const mine = (list?.entries ?? []).filter((e) => e.file === file);
  if (mine.length === 0) return { eligible: false, reason: 'noListEntry' };
  if (!c || c.fileLevelFailure !== false) return { eligible: false, reason: 'fileLevelFailure' };
  const named = c.failedTests ?? [];
  if (c.failed > maxNames) return { eligible: false, reason: 'tooManyFailedTests' };
  if (named.length < 1 || named.length !== c.failed) return { eligible: false, reason: 'namedCountMismatch' };
  if (c.duplicateFailedName !== false) return { eligible: false, reason: 'duplicateTestName' };
  if (typeof c.testSetHash !== 'string') return { eligible: false, reason: 'namedCountMismatch' };
  const used: FlakyListEntry[] = [];
  for (const t of named) {
    const byName = mine.filter((e) => e.test === t.name);
    if (byName.length === 0) return { eligible: false, reason: 'noListEntry', test: t.name };
    const e = byName.find((x) => normaliseErrorLine(x.line) === normaliseErrorLine(t.line));
    if (!e) return { eligible: false, reason: 'lineDiffers', test: t.name };
    const hit = e.subjects.find((s) => changed.has(s));
    if (hit !== undefined) return { eligible: false, reason: 'subjectEdited', test: t.name };
    used.push(e);
  }
  const evidence: FlakyOnMainTest[] = used.map((e) => ({ test: e.test, at: e.added, line: e.line.slice(0, 400), setHash: c.testSetHash!, runLog: 'flaky-list' }));
  return { eligible: true, evidence, entries: used };
}
