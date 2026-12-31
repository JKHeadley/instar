/**
 * A full run whose bulk is tested on borrowed Linux machines (docs/specs/local-verify-main-on-peer.md "Tests done
 * outside"). This machine decides everything: which files stay here, whether the answer is complete, and what counts.
 * An answer from outside can only help to say "green"; anything else gives the change back to the first lane.
 *
 */
import { LANES, type Inventory } from './inventory.js';
import type { FileCounts, LaneRunInput } from './laneReport.js';
import { rentalPartition } from './rentalRunner.js';
import { joinSplitEvidence, readReport, type SplitAssignment, type SplitReport } from './splitEvidence.js';

/** A test that asks which system it runs on tests something else outside. */
const ASKS_FOR_PLATFORM = /process\.platform|\bplatform\(\)/;
/** More red files than this are not tried again here: the first lane decides about the change. */
export const OUTSIDE_RED_MAX = 3;
/** Longer than this nobody waits for the outside part. */
export const OUTSIDE_MAX_MS = 25 * 60_000;

/** The files that run here from the start: also those that left a case out there in an earlier run. Throws when a test cannot be read: nothing is guessed. */
export function homeFiles(inventory: Inventory, textOf: (path: string) => string | null, leftOut: ReadonlySet<string> = new Set()): string[] {
  return inventory.files.map((f) => f.path).filter((path) => {
    if (leftOut.has(path)) return true;
    const text = textOf(path);
    if (text === null) throw new Error(`Unreadable test file: ${path}`);
    return ASKS_FOR_PLATFORM.test(text);
  });
}

/**
 * After the join: `again` are the files that ran outside and left a case out there; they run once more here, whole.
 * `red` are the failed files, wherever they ran. Null: too many are red, the change goes back.
 */
export function afterOutside(lanes: readonly LaneRunInput[], outside: ReadonlySet<string>): { again: string[]; red: string[] } | null {
  const again: string[] = [];
  const red: string[] = [];
  for (const lane of lanes) {
    for (const [path, counts] of lane.report!.files) {
      if (counts.failed > 0) red.push(path);
      else if (outside.has(path) && counts.skipped > 0) again.push(path);
    }
  }
  return red.length > OUTSIDE_RED_MAX ? null : { again, red };
}

/** The result of a file that ran again here replaces the one from outside. Every file of `again` must have one, no other may. */
export function withHomeResults(lanes: readonly LaneRunInput[], again: readonly string[], home: ReadonlyMap<string, FileCounts>): LaneRunInput[] {
  if (home.size !== again.length || again.some((path) => !home.has(path))) throw new Error('The home run did not test exactly the files left out outside');
  return lanes.map((lane) => {
    const files = new Map([...lane.report!.files].map(([path, counts]) => [path, home.get(path) ?? counts] as const));
    return { ...lane, report: { ...lane.report, files }, exitCode: [...files.values()].some((c) => c.failed > 0) ? 1 : lane.exitCode };
  });
}

/** What the program outside must answer: its run, the tree and Node version it tested, and one report per kind of test. */
export interface OutsideAnswer { run: string; tree: string; node: string; reports: SplitReport[] }
/** For the log only: which run outside, how many files it tested, how many ran here from the start and how many ran again. */
export interface OutsideNote { run: string; files: number; home: number; again: number }

export interface OutsideOptions {
  inventory: Inventory;
  tree: string;
  node: string;
  textOf: (path: string) => string | null;
  /** Test files that stay on a Mac because of the change itself, beside those that ask for the platform. */
  staysHome?: readonly string[];
  /** Ends every process of both parts. */
  stop: AbortController;
  /** Starts the program and waits for its answer (raw JSON). */
  askOutside: (files: readonly SplitAssignment[]) => Promise<string>;
  runHome: (group: SplitAssignment) => Promise<SplitReport>;
  /** The same for the files that need a Mac: another Mac runs them, all groups in one call. Absent: they run here. */
  askMac?: (files: readonly SplitAssignment[]) => Promise<string>;
  /** Files that left a case out there in an earlier run. They run here at once instead of in a second round. */
  leftOut?: ReadonlySet<string>;
}

/**
 * Both parts, joined. Null: more than OUTSIDE_RED_MAX files are red. Throws on every doubt: silence, another tree or
 * Node version, a file missing, double or unknown. No process of either part runs any more when it returns or throws.
 */
export async function runOutside({ inventory, tree, node, textOf, staysHome = [], stop, askOutside, runHome, askMac, leftOut }: OutsideOptions): Promise<{ lanes: LaneRunInput[]; note: OutsideNote; again: string[] } | null> {
  const assignments = rentalPartition(inventory, [...new Set([...homeFiles(inventory, textOf, leftOut), ...staysHome])]);
  const away = assignments.filter((a) => a.host === 'linux');
  const outside = new Set(away.flatMap((a) => a.files));
  const readAnswer = (raw: string, host: 'linux' | 'mac'): OutsideAnswer => {
    const answer = JSON.parse(raw) as OutsideAnswer;
    if (typeof answer?.run !== 'string' || !/^[\w./:-]{1,200}$/.test(answer.run) || !Array.isArray(answer.reports)
      || answer.reports.some((r) => r?.host !== host)) throw new Error('Unusable answer from outside');
    if (answer.tree !== tree || answer.node !== node) throw new Error('Outside tested another tree or Node version');
    return answer;
  };
  // One group at a time here, beside the server.
  const home = async (groups: readonly SplitAssignment[]): Promise<SplitReport[]> => {
    if (askMac && groups.length) {
      const { reports } = readAnswer(await askMac(groups), 'mac');
      return groups.map(({ lane }) => {
        const mine = reports.filter((r) => r.lane === lane);
        if (mine.length !== 1 || reports.length !== groups.length) throw new Error('Not one report per kind of test from the other Mac');
        return mine[0];
      });
    }
    const reports: SplitReport[] = [];
    for (const group of groups) { stop.signal.throwIfAborted(); reports.push(await runHome(group)); }
    return reports;
  };
  const both = [askOutside(away), home(assignments.filter((a) => a.host === 'mac'))] as const;
  const done = await Promise.allSettled(both.map((part) => (part as Promise<unknown>).catch((e) => { stop.abort(); throw e; })));
  for (const part of done) if (part.status === 'rejected') throw part.reason;
  const answer = readAnswer(await both[0], 'linux');
  const joined = joinSplitEvidence(inventory, assignments, [...await both[1], ...answer.reports]);
  const after = afterOutside(joined, outside);
  if (!after) return null;
  const again = new Set(after.again);
  const groups = LANES.map(({ name: lane }) => ({ host: 'mac', lane, files: inventory.byLane[lane].filter((f) => again.has(f)) })).filter((g) => g.files.length);
  const results = new Map<string, FileCounts>();
  for (const [i, report] of (await home(groups)).entries()) for (const [file, counts] of readReport(report, groups[i].files)) results.set(file, counts);
  return { lanes: withHomeResults(joined, after.again, results), note: { run: answer.run, files: outside.size, home: inventory.files.length - outside.size, again: again.size }, again: after.again };
}
