/**
 * Faults of this server's own code, as work for the feedback executor (docs/specs/feedback-triage-and-execution.md §4).
 *
 * Where the proof comes from: DegradationReporter.report() is called by code inside this server only, and the record is
 * made there and nowhere else. A report that arrives through a route never reaches this file.
 *
 * What is kept: the place in our own source (file and function), an error code from the fixed list here, the version and
 * the time. Never the reason, the impact or any other free text, so nothing foreign can get in and nothing has to be
 * cleaned. The fault's name is kept as a keyed hash; it is spelled out only when the same words stand as a fixed text in
 * the source file itself.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FeedbackDrainStore } from '../drain/FeedbackDrainStore.js';
import type { TriageBrief } from '../triage/triageFloors.js';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** Older lines are not read. They stay: one line an hour for each place is little. */
const READ_MS = 30 * DAY_MS;
/** A line dated later than this from now was not written by this clock. */
const CLOCK_SLACK_MS = 5 * 60_000;
export const OWN_FAULT_PREFIX = 'own-fault-';

/** The extractor can hand back any code it finds in a text, so only these are kept; anything else is `none`. */
export const OWN_FAULT_CODES: ReadonlySet<string> = new Set([
  'NATIVE_MODULE_ABI_MISMATCH', 'PERMISSION_DENIED', 'CONNECTION_FAILURE',
  'SQLITE_BUSY', 'SQLITE_CORRUPT', 'SQLITE_FULL', 'SQLITE_IOERR', 'SQLITE_READONLY', 'SQLITE_LOCKED',
]);

export interface OwnFaultFacts { file: string; fn: string; code: string; name: string | null; version: string }
export interface OwnFaultSighting { at: number; version: string }
interface OwnFaultGroup { id: string; file: string; fn: string; code: string; nameTag: string; sightings: OwnFaultSighting[] }
export interface ReadyOwnFault { id: string; facts: OwnFaultFacts; sightings: OwnFaultSighting[] }
/** How the file stands on main: its text, and whether it is still the file of that release. Null = could not be compared. */
export type FileAgainstRelease = (file: string, version: string) => Promise<{ text: string; unchanged: boolean } | null>;
export interface OwnFaultCounts { seen: number; ready: number; onlyOneHour: number; notInPastDay: number; fileChanged: number; notComparable: number; forPerson: number; inWork: number; draftClosed: number }

export function isOwnFaultKey(feedbackWorkKey: string): boolean { return feedbackWorkKey.startsWith(`feedback-work:${OWN_FAULT_PREFIX}`); }
export function ownFaultKey(id: string): string { return `feedback-work:${id}`; }

/** Functions with these names hand a report on; many parts get theirs as `reportDegradation: (event) => …`. */
const MESSENGER = /^(?:report|degrade|(?:report|note|emit|raise|record)Degrad\w*)$/;

/** The folder that holds this program's `dist` (or `src` when it runs from source). */
const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/**
 * The first place in our own source on this call stack, the reporters themselves left out: its file, and the first named
 * function of that file. Null (nothing is recorded) when the call came from elsewhere or no function has a name.
 */
export function placeOf(stack: string, root = PACKAGE_ROOT): { file: string; fn: string } | null {
  let file: string | null = null;
  for (const line of stack.split('\n')) {
    const m = /^\s*at (?:async )?(?:new )?(?:(.+?) \()?(file:\/\/)?(\/[^()]+?):\d+:\d+\)?$/.exec(line);
    if (!m) continue;
    let full = m[3];
    if (m[2]) { try { full = decodeURIComponent(full); } catch { continue; } } // @silent-fallback-ok: an unreadable frame is no place of ours
    const own = /^(?:dist|src)\/([\w./-]+)\.(?:js|ts)$/.exec(path.relative(root, full).split(path.sep).join('/'));
    const source = own ? `src/${own[1]}.ts` : null;
    const fn = (m[1] ?? '').replace(/ \[as [^\]]+\]$/, '').split('.').pop() ?? '';
    // The reporter, and whatever only passes a report on to it, is not where the fault is.
    if (source && (/DegradationReporter\.ts$/i.test(source) || MESSENGER.test(fn))) { file = null; continue; }
    if (file === null) { if (!source) continue; file = source; } else if (source !== file) return null;
    if (/^[A-Za-z_$][\w$]{0,79}$/.test(fn)) return { file, fn };
  }
  return null;
}

export class OwnFaultStore {
  private readonly db;
  private readonly now: () => number;
  /** The hour each place was last written for, so a fault that repeats fast costs one write an hour. */
  private readonly written = new Map<string, number>();

  constructor(drain: FeedbackDrainStore, private readonly seal: (label: string, text: string) => string, opts: { clock?: () => number } = {}) {
    this.db = drain.sharedDatabase();
    this.now = opts.clock ?? Date.now;
    this.db.exec(`CREATE TABLE IF NOT EXISTS own_faults (
      file TEXT NOT NULL, fn TEXT NOT NULL, code TEXT NOT NULL, version TEXT NOT NULL, hour INTEGER NOT NULL,
      name_tag TEXT NOT NULL, at INTEGER NOT NULL, sum TEXT NOT NULL, PRIMARY KEY (file, fn, code, version, hour))`);
  }

  private nameTag(name: string): string { return this.seal('own-fault-name', name); }
  private sumOf(r: { file: string; fn: string; code: string; version: string; name_tag: string; at: number }): string {
    return this.seal('own-fault-line', JSON.stringify([r.file, r.fn, r.code, r.version, r.name_tag, r.at]));
  }

  /** One sighting, written down at the moment our own code reports it. At most one line an hour for each place, code and version. */
  record(input: { stack: string; code: string | null; name: string; version: string }): boolean {
    const place = placeOf(input.stack);
    if (!place) return false;
    const at = this.now();
    const hour = Math.floor(at / HOUR_MS);
    const code = input.code !== null && OWN_FAULT_CODES.has(input.code) ? input.code : 'none';
    const version = /^\d+\.\d+\.\d+$/.test(input.version) ? input.version : 'unknown';
    const key = JSON.stringify([place.file, place.fn, code, version]);
    if (this.written.get(key) === hour) return false;
    const line = { ...place, code, version, name_tag: this.nameTag(input.name), at };
    const result = this.db.prepare('INSERT OR IGNORE INTO own_faults(file,fn,code,version,hour,name_tag,at,sum) VALUES (?,?,?,?,?,?,?,?)')
      .run(line.file, line.fn, code, version, hour, line.name_tag, at, this.sumOf(line));
    this.written.set(key, hour);
    return result.changes > 0;
  }

  /** The faults on record, counted only from lines whose checksum is right. Versions and names do not separate them. */
  private groups(): OwnFaultGroup[] {
    const rows = this.db.prepare('SELECT file,fn,code,version,name_tag,at,sum FROM own_faults WHERE at BETWEEN ? AND ? ORDER BY at')
      .all(this.now() - READ_MS, this.now() + CLOCK_SLACK_MS) as Array<{ file: string; fn: string; code: string; version: string; name_tag: string; at: number; sum: string }>;
    const out = new Map<string, OwnFaultGroup>();
    for (const r of rows) {
      if (this.sumOf(r) !== r.sum) continue;
      const id = this.idOf(r);
      const group = out.get(id) ?? { id, file: r.file, fn: r.fn, code: r.code, nameTag: r.name_tag, sightings: [] };
      group.nameTag = r.name_tag;
      group.sightings.push({ at: r.at, version: r.version });
      out.set(id, group);
    }
    return [...out.values()];
  }

  /** Keyed, because it also stands in the public branch name: nobody can work back from it to the code. */
  private idOf(f: { file: string; fn: string; code: string }): string {
    return `${OWN_FAULT_PREFIX}${this.seal('own-fault-id', JSON.stringify([f.file, f.fn, f.code])).slice(0, 20)}`;
  }

  /** The fault's name in clear, only when exactly this name stands as a fixed text in the source file. */
  private nameIn(text: string, tag: string): string | null {
    for (const m of text.matchAll(/(['"`])([\w.:/ -]{1,80})\1/g)) if (this.nameTag(m[2]) === tag) return m[2];
    return null;
  }

  /**
   * Which faults may be taken: seen in two different hours, last within a day, and the file they name is still the one
   * of the release they were last seen on (otherwise it may be repaired already). What cannot be compared waits.
   */
  async survey(against: FileAgainstRelease, waits: (id: string) => 'forPerson' | 'inWork' | 'draftClosed' | null = () => null): Promise<{ ready: ReadyOwnFault[]; counts: OwnFaultCounts }> {
    const ready: ReadyOwnFault[] = [];
    const counts: OwnFaultCounts = { seen: 0, ready: 0, onlyOneHour: 0, notInPastDay: 0, fileChanged: 0, notComparable: 0, forPerson: 0, inWork: 0, draftClosed: 0 };
    for (const g of this.groups().sort((a, b) => b.sightings.length - a.sightings.length || a.id.localeCompare(b.id))) {
      counts.seen++;
      const why = waits(g.id);
      if (why) { counts[why]++; continue; }
      const last = g.sightings[g.sightings.length - 1];
      if (this.now() - last.at > DAY_MS) { counts.notInPastDay++; continue; }
      if (new Set(g.sightings.map((s) => Math.floor(s.at / HOUR_MS))).size < 2) { counts.onlyOneHour++; continue; }
      const file = last.version === 'unknown' ? null : await against(g.file, last.version);
      if (!file || !file.text.split(/[^\w$]+/).includes(g.fn)) { counts.notComparable++; continue; }
      if (!file.unchanged) { counts.fileChanged++; continue; }
      counts.ready++;
      ready.push({ id: g.id, sightings: g.sightings, facts: { file: g.file, fn: g.fn, code: g.code, name: this.nameIn(file.text, g.nameTag), version: last.version } });
    }
    return { ready, counts };
  }

  /** The evidence one attempt was started on, sealed to that attempt and item, so a later record cannot take its place. */
  freeze(attemptId: string, initiativeId: string, fault: ReadyOwnFault): { body: string; sum: string } {
    const body = JSON.stringify({ attemptId, initiativeId, facts: fault.facts, sightings: fault.sightings });
    return { body, sum: this.seal('own-fault-attempt', body) };
  }

  /** The frozen facts, or null when they are missing, altered or belong to another attempt. */
  frozen(kept: { body?: unknown; sum?: unknown } | null, attemptId: string, initiativeId: string): OwnFaultFacts | null {
    if (typeof kept?.body !== 'string' || this.seal('own-fault-attempt', kept.body) !== kept.sum) return null;
    const body = JSON.parse(kept.body) as { attemptId: string; initiativeId: string; facts: OwnFaultFacts };
    return body.attemptId === attemptId && body.initiativeId === initiativeId ? body.facts : null;
  }

  /** True when the same fault was seen after `since` by a version that is not older than the release `tag`. */
  seenAgain(facts: OwnFaultFacts, tag: string, since: number): boolean {
    const parts = (v: string) => v.replace(/^v/, '').split('.').map(Number);
    const notOlder = (v: string) => { const a = parts(v); const b = parts(tag); for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]; return true; };
    return this.groups().find((g) => g.id === this.idOf(facts))?.sightings.some((s) => s.at > since && s.version !== 'unknown' && notOlder(s.version)) === true;
  }
}

/** Fixed sentences around the facts. No time and no count: no model gets them. */
export function ownFaultTexts(f: OwnFaultFacts): { summary: string; brief: TriageBrief } {
  return {
    summary: `Our own server reported a fault from the function ${f.fn} in ${f.file}.`,
    brief: {
      component: f.file,
      symptom: `The function ${f.fn} reached the place where it reports a fault.${f.code === 'none' ? '' : ` Error code: ${f.code}.`}${f.name ? ` Name of the fault: ${f.name}.` : ''}`,
      expected: 'The work of this function succeeds, or the condition behind the fault no longer arises.',
      reproduction: `Not known. Read ${f.fn}, find what leads to the report, and build exactly that in a test.`,
    },
  };
}

/** Why faults are or are not taken, for the internal status only. */
export function ownFaultSentence(c: OwnFaultCounts): string {
  if (c.seen === 0) return 'No fault of our own code is on record in the past 30 days.';
  const parts: Array<[number, string]> = [
    [c.ready, 'may be taken'], [c.onlyOneHour, 'seen in one hour only'], [c.notInPastDay, 'not seen in the past day'],
    [c.fileChanged, 'the named file has changed since'], [c.notComparable, 'could not be compared with main'],
    [c.forPerson, 'left to a person (held, paused or closed)'], [c.inWork, 'behind the one in work or waiting for its release'],
    [c.draftClosed, 'waiting a week, as the draft was closed without landing'],
  ];
  return `${c.seen} on record: ${parts.filter(([n]) => n > 0).map(([n, text]) => `${n} ${text}`).join('; ')}.`;
}
