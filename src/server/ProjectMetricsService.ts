/**
 * Project metrics, the live half: runs each project's reader programs, keeps the readings and answers the page.
 *
 * A project's numbers stand in `<state>/project-metrics/<conversation key>.json`. The server runs the named program and
 * writes the reading itself; no route takes a number. One program at a time, on the machine whose disk
 * holds the project's metrics file (its programs and their sources stand there too), whoever holds the lease. Every other
 * machine asks for the finished view and keeps it for a few minutes.
 * Colours: src/core/ProjectMetrics.ts. Dates: Project Momentum's milestones.
 */
import { nextStep, readSharedMilestones } from './projectMomentumWatch.js';
import { definitionHash, milestoneRule, parseMetricSpec, readMilestone } from '../core/ProjectMetricMilestone.js';
import { dayOf, judgeRun, parsePeriods, rowFor, type Period, type Run } from '../core/ProjectMetricRuns.js';
import type { SourceReading } from '../core/MomentumWaitCheck.js';
import { ProjectPurposes, type ProjectPurpose, type PurposeStore } from './projectPurposes.js';
import { createListReads } from './projectListMomentum.js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { atLeast, checkDefinitions, dailyValues, judgeProject, type MetricColour, type MetricReading, type MetricVerdict, type ProjectMetric } from '../core/ProjectMetrics.js';
import { isValidConversationKey } from '../core/ChiefOfStaffStore.js';

/** The picture a page leads with; a project picks the one that fits its subject. */
export const METRIC_PICTURES = ['stopwatch', 'stairs', 'tank', 'band'] as const;
export type MetricPicture = typeof METRIC_PICTURES[number];

export interface MetricDefinition extends ProjectMetric { reader: { program: string; args?: string[] } | null }
export interface ProjectMetricsDefinition { conversationKey: string; picture: MetricPicture; metrics: MetricDefinition[] }
export interface StoredReading extends MetricReading { key: string; id: string; recordedAt: number; worst?: number; leftOut?: number; why?: string; reader: string; periods?: Period[] }
export interface Milestone { nodeId: string; target: string; status: string; completedAt?: string | null }

export interface PeerMeasurement { machineId: string; view: ProjectMetricsView }
interface PeerRound { views: PeerMeasurement[]; away: string[] }
const newestMeasurement = ({ view }: PeerMeasurement): number =>
  view.metrics.reduce((at, m) => Math.max(at, m.verdict.measuredAt ?? -Infinity), -Infinity);

export interface ProjectMetricsDeps {
  stateDir: string;
  /** Programs must lie inside it. */
  projectDir: string;
  now?: () => number;
  machineName?: () => string;
  ownerId?: () => number | undefined;
  purposeStore?: () => PurposeStore | undefined;
  /** What the agent's other machines measure, and which machines did not answer. Absent: there is no other machine. */
  elsewhere?: () => Promise<PeerRound>;
  /** `paused`: its page and its last numbers stay, nothing is measured, and no list counts it. */
  projects: () => Array<{ key: string; title: string; paused?: boolean }>;
  milestones: (conversationKey: string) => Milestone[];
  /** Runs one program without a shell; resolves with what it printed, also after a non-zero exit. */
  run: (file: string, args: string[]) => Promise<{ stdout: string; error?: string }>;
  /** A new reading landed (the Work row's cache may be stale). */
  onReading?: (conversationKey: string) => void;
  /** Sends one letter to the running session of a project; false when there is none (it starts no session) or this machine does not lead. */
  tell?: (conversationKey: string, subject: string, text: string) => Promise<boolean>;
  /** Something went wrong with one number; the others go on. */
  report?: (text: string) => void;
}

export interface MetricView extends Omit<MetricDefinition, 'reader' | 'steps' | 'stepDays' | 'inARow'> {
  /** Where the row of days or weeks stands that this goal needs; null when it needs none. */
  run: (Run & { breakName: string | null }) | null;
  definitionHash: string | null;
  verdict: MetricVerdict;
  due: number | null;
  /** One value per day, oldest first (ms at the start of the UTC day). */
  days: Array<{ at: number; value: number }>;
  /** Newest reading's worst case, when the program gave one. */
  worst: number | null;
  /** How many cases stand behind the newest reading. */
  cases: number | null;
  /** Cases the program could not count, when it says so. */
  leftOut: number | null;
  steps: Array<{ nodeId: string; value: number; due: number | null; reachedAt: string | null }>;
  measurable: boolean;
  /** Has a second reader confirmed the program behind the newest reading? `changed`: another version of it was confirmed. */
  confirmed: 'yes' | 'changed' | 'no';
}
/** What the project is for: the owner's own words with their day, a goal the owner set, and the goal the agent derived. */
export interface ProjectMetricsView {
  purpose?: ProjectPurpose;
  measuredOn?: string;
  key: string; title: string; colour: MetricColour;
  /** The result the colour comes from. */
  decidedBy: string | null;
  state: 'ok' | 'not-measured-yet' | 'definition-refused' | 'not-answering';
  picture: MetricPicture | null;
  metrics: MetricView[];
  /** Why the definition was refused, in plain words (the project's session repairs it). */
  problems: string[];
}

const DAY = 86_400_000;
const KEEP_DAYS = 120;
/** However long a reading counts, a newer one is looked for at least this often: a daily number shows the new day by the morning. */
const LONGEST_WAIT = 6 * 3_600_000;
const ELSEWHERE_EVERY = 5 * 60_000;
/** An update can meet many old projects without numbers: they are asked one after the other, never all at once. */
const ASK_EVERY = 10 * 60_000;
/** A new project is asked at once and a day later, then no more: its page says openly that nothing is measured. */
const ASKS = 2;
/** A view from another machine is shown this long; then the page says that the machine doesn't answer. */
const ELSEWHERE_KEPT = 15 * 60_000;
/** The source's clock may run ahead by this much. */
const FUTURE_SLACK = 5 * 60_000;
const ASK_SUBJECT = 'This project has no numbers yet';
const askText = (key: string): string => `Every project shows with one to three measured results whether it is getting closer to its goal, and with at least one counter-number whether a result only looks good. Yours has none, so its Metrics page says that nothing is measured.\nPlease name them now: write .instar/project-metrics/${fileOf(key)} and a small program for each number. How: the section on project metrics in my reference files (.instar/reference/INDEX.md names the file). Derive the goal from what the owner said the project is for, and don't ask the owner for numbers. A number without a program yet is allowed: "reader": null, with "firstOn" for the day it first comes.\nIf another of my machines already measures it, or this conversation is not a project of its own, or it is finished, there is nothing to do. No answer is needed.`;
const fileOf = (key: string) => `${key.replace(/[^A-Za-z0-9]+/g, '-')}.json`;

/** The program's last line of JSON as a reading. Anything else is an unreadable reading, never a skipped one. */
export function parseReaderOutput(stdout: string, now: number): { at: number; value: number | null; cases: number; worst?: number; leftOut?: number; why?: string; periods?: Period[] } {
  const line = stdout.trim().split('\n').pop() ?? '';
  let d: Record<string, unknown> | null = null;
  try { const p = JSON.parse(line) as unknown; d = p && typeof p === 'object' && !Array.isArray(p) ? p as Record<string, unknown> : null; } catch { d = null; } // @silent-fallback-ok — recorded below as an unreadable reading, which shows grey
  if (!d) return { at: now, value: null, cases: 0, why: 'no JSON line' };
  const at = typeof d.at === 'string' ? Date.parse(d.at) : NaN;
  // Finished periods stay finished: they are kept also when the line has no number for today.
  const finished = parsePeriods(d.periods); const more = finished ? { periods: finished } : {};
  if (Number.isFinite(at) && at > now + FUTURE_SLACK) return { at: now, value: null, cases: 0, why: 'a source time in the future', ...more };
  if (!Number.isFinite(at)) return { at: now, value: null, cases: 0, why: 'no time of the source', ...more };
  const value = typeof d.value === 'number' && Number.isFinite(d.value) ? d.value : null;
  return {
    ...more, at, value,
    cases: typeof d.cases === 'number' && Number.isFinite(d.cases) ? d.cases : 0,
    ...(typeof d.worst === 'number' && Number.isFinite(d.worst) ? { worst: d.worst } : {}),
    ...(typeof d.leftOut === 'number' && d.leftOut > 0 && Number.isFinite(d.leftOut) ? { leftOut: d.leftOut } : {}),
    // Only a program that says null has found nothing; a missing or wrong value is a failed reading.
    ...(typeof d.why === 'string' ? { why: d.why.slice(0, 200) } : value === null && d.value !== null ? { why: 'neither a number nor null' } : {}),
  };
}

const put = (all: Map<string, StoredReading[]>, r: StoredReading): void => { const k = `${r.key} ${r.id}`; const mine = all.get(k); if (mine) mine.push(r); else all.set(k, [r]); };

export class ProjectMetricsService {
  /** Readings by project and number, so one number's answer never walks through all the others. */
  private readings: Map<string, StoredReading[]> | null = null;
  private readonly elsewhere = new Map<string, PeerMeasurement & { seenAt: number; expired: boolean }>();
  private lookedAt = -Infinity;
  private looking: Promise<void> | null = null;
  private busy = false;
  private askedAt = -Infinity;
  /** Asked, not yet written down. If that fails the project rests until the next start: no letter without a record goes out again. */
  private readonly asking = new Set<string>();
  /** Last try per number, also a failed one: a full disk must not start the program every minute. */
  private readonly tried = new Map<string, number>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private readonly purposes = new ProjectPurposes();

  /** The project's next step from the shared record. Without a readable record the page shows no line. */
  async next(key: string): Promise<{ words: string; due: string | null } | undefined> {
    try { return nextStep(await readSharedMilestones(this.d.stateDir), key, this.now()); }
    catch { return undefined; } // @silent-fallback-ok: the work list already names an unreadable record; the numbers stay
  }

  async purpose(key: string): Promise<ProjectPurpose | undefined> {
    return this.purposes.get(this.d.stateDir, key, this.d.ownerId?.(), this.d.purposeStore?.());
  }

  constructor(private readonly d: ProjectMetricsDeps) {}

  private now(): number { return this.d.now ? this.d.now() : Date.now(); }
  private get dir(): string { return path.join(this.d.stateDir, 'project-metrics'); }
  private get log(): string { return path.join(this.dir, 'readings.jsonl'); }

  start(everyMs = 60_000): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      this.purposes.invalidate(); // Recheck removals even when the purpose file has not changed.
      void this.tick();
    }, everyMs);
    this.timer.unref?.();
  }
  stop(): void { if (this.timer) clearInterval(this.timer); this.timer = null; }

  /** A project's definition: accepted, refused with reasons, or null when it has none. */
  definition(key: string): { def: ProjectMetricsDefinition | null; problems: string[] } | null {
    if (!isValidConversationKey(key)) return null;
    let raw: string;
    try { raw = fs.readFileSync(path.join(this.dir, fileOf(key)), 'utf8'); } catch { return null; } // @silent-fallback-ok — no file is "not measured yet", shown openly
    const bad = (p: string[]) => ({ def: null, problems: p });
    let d: ProjectMetricsDefinition;
    try { d = JSON.parse(raw) as ProjectMetricsDefinition; } catch { return bad(['The file is not valid JSON.']); } // @silent-fallback-ok — shown as refused
    if (!d || typeof d !== 'object' || d.conversationKey !== key) return bad(['The file names another conversation.']);
    if (!METRIC_PICTURES.includes(d.picture)) return bad([`The picture is one of ${METRIC_PICTURES.join(', ')}.`]);
    if (!Array.isArray(d.metrics) || !d.metrics.length) return bad(['The file names no numbers.']);
    for (const m of d.metrics) {
      if (!m || typeof m !== 'object' || typeof m.id !== 'string' || typeof m.name !== 'string' || typeof m.unit !== 'string' || !['result', 'counter', 'cause'].includes(m.role) || !['climb', 'hold'].includes(m.kind) || !['up', 'down'].includes(m.better)) return bad(['A number lacks its id, name, unit, role, kind or direction.']);
      if (m.sentence !== undefined && (typeof m.sentence !== 'string' || !m.sentence.includes('{value}'))) return bad([`${m.id}: the sentence holds {value}.`]);
      if (m.reader !== null && !this.program(m)) return bad([`${m.id}: the reader is a .py, .js or .mjs file inside the agent's folder, or null while there is none.`]);
    }
    const problems = checkDefinitions(d.metrics);
    return problems.length ? bad(problems) : { def: d, problems: [] };
  }

  private program(m: MetricDefinition): string | null {
    const p = m.reader?.program;
    if (typeof p !== 'string' || !/\.(py|m?js)$/.test(p) || (m.reader!.args ?? []).some((a) => typeof a !== 'string')) return null;
    try {
      const real = fs.realpathSync(path.resolve(this.d.projectDir, p)); const rel = path.relative(fs.realpathSync(this.d.projectDir), real);
      return rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? real : null;
    } catch { return null; } // @silent-fallback-ok — a missing program refuses the definition
  }

  /** The reader program as it stands now: its text and its arguments. */
  private fingerprint(m: MetricDefinition): string | null {
    const file = m.reader ? this.program(m) : null;
    try { return file ? crypto.createHash('sha256').update(fs.readFileSync(file)).update(JSON.stringify(m.reader!.args ?? [])).digest('hex').slice(0, 16) : null; } catch { return null; } // @silent-fallback-ok — an unreadable program matches no reading
  }

  private load(): Map<string, StoredReading[]> {
    if (this.readings) return this.readings;
    const out = new Map<string, StoredReading[]>();
    let raw = '';
    try { raw = fs.readFileSync(this.log, 'utf8'); } catch { raw = ''; } // @silent-fallback-ok — no readings yet
    for (const l of raw.split('\n')) { if (!l) continue; try { put(out, JSON.parse(l) as StoredReading); } catch { /* @silent-fallback-ok — a torn last line is not a reading */ } }
    this.readings = out;
    return out;
  }

  /** A number's readings: the last 120 days, and always the first one, which is its start. */
  private of(key: string, id: string): StoredReading[] {
    const mine = this.load().get(`${key} ${id}`) ?? [];
    const since = this.now() - KEEP_DAYS * DAY;
    return mine.filter((r, i) => i === 0 || r.recordedAt >= since);
  }

  private append(r: StoredReading): void {
    fs.mkdirSync(this.dir, { recursive: true });
    fs.appendFileSync(this.log, `${JSON.stringify(r)}\n`);
    put(this.load(), r);
  }

  /**
   * Runs every program whose number is due: twice within the time a reading counts and at least every six hours, sooner after a failed run. One number's trouble is reported and
   * the next one goes on; the number itself goes grey when its last reading is too old.
   */
  async tick(): Promise<number> {
    if (this.busy) return 0;
    this.busy = true;
    let ran = 0;
    try {
      await this.lookElsewhere(ELSEWHERE_EVERY);
      for (const { key, paused } of this.d.projects()) {
        if (paused) continue;
        for (const m of this.definition(key)?.def?.metrics ?? []) {
          try { if (await this.measure(key, m)) ran++; } catch (e) { this.trouble(`${key} ${m.id}`, e); } // @silent-fallback-ok — trouble() reports it, and the number goes grey by its age
        }
      }
      await this.askForNumbers();
    } catch (e) { this.trouble('the round', e); } finally { this.busy = false; } // @silent-fallback-ok — trouble() reports it, the next round tries again
    return ran;
  }

  /** The requirement itself: a project nobody has given numbers is asked for them, its session and never its owner. */
  private async askForNumbers(): Promise<void> {
    if (!this.d.tell || this.now() - this.askedAt < ASK_EVERY) return;
    this.askedAt = this.now();
    const file = path.join(this.dir, 'asked.json');
    const asked = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, number[]> : {}; // an unreadable record asks nobody: tick() reports it
    for (const { key, paused } of this.d.projects()) {
      const before = Array.isArray(asked[key]) ? asked[key] : [];
      if (paused || this.asking.has(key) || this.here(key) || this.elsewhere.has(key) || before.length >= ASKS || (before.length && this.now() - before[before.length - 1] < DAY)) continue;
      this.asking.add(key);
      if (!(await this.d.tell(key, ASK_SUBJECT, askText(key)))) { this.asking.delete(key); continue; } // no session runs: the next project's turn
      fs.mkdirSync(this.dir, { recursive: true });
      fs.writeFileSync(`${file}.new`, JSON.stringify({ ...asked, [key]: [...before, this.now()] })); fs.renameSync(`${file}.new`, file);
      this.asking.delete(key);
      return;
    }
  }

  private trouble(what: string, e: unknown): void { (this.d.report ?? console.warn)(`[project-metrics] ${what}: ${e instanceof Error ? e.message : String(e)}`); }

  private async measure(key: string, m: MetricDefinition): Promise<boolean> {
    const file = m.reader ? this.program(m) : null;
    if (!file) return false;
    const mine = this.of(key, m.id); const id = `${key} ${m.id}`;
    const kept = mine[mine.length - 1]; const last = Math.max(kept?.recordedAt ?? 0, this.tried.get(id) ?? 0);
    const wait = Math.min(LONGEST_WAIT, (m.freshForMinutes * 60_000) / (kept && kept.value !== null && kept.recordedAt >= last ? 2 : 8));
    const args = m.reader!.args ?? []; const reader = this.fingerprint(m);
    if (reader === null) throw new Error('the reader program cannot be read');
    // A changed program is run at once, and once: what its earlier version read is no evidence for this one.
    const changed = !!kept && kept.reader !== reader && !this.tried.has(`${id} ${reader}`);
    if (!changed && last && this.now() - last < wait) return false;
    this.tried.set(id, this.now()); this.tried.set(`${id} ${reader}`, this.now());
    let out: { stdout: string; error?: string };
    try { out = await this.d.run(file, args); } catch (e) { out = { stdout: '', error: e instanceof Error ? e.message : String(e) }; }
    const got = parseReaderOutput(out.stdout, this.now());
    this.append({ key, id: m.id, recordedAt: this.now(), reader, ...got, ...(got.value === null && out.error ? { why: out.error.slice(0, 200) } : {}) });
    this.d.onReading?.(key);
    return true;
  }

  /** Program versions a second reader confirmed: `confirmed.json`, conversation key -> number -> the reading's `reader`. */
  private confirmations(key: string): Record<string, unknown> {
    try { const d = JSON.parse(fs.readFileSync(path.join(this.dir, 'confirmed.json'), 'utf8')) as Record<string, Record<string, unknown>>; return d?.[key] ?? {}; } catch { return {}; } // @silent-fallback-ok — unreadable reads as not confirmed, which the page says
  }

  view(key: string, title: string): ProjectMetricsView {
    const d = this.definition(key);
    const none = { key, title, colour: 'grey' as const, decidedBy: null, picture: null, metrics: [] };
    if (!d) return { ...none, state: 'not-measured-yet', problems: [] };
    if (!d.def) return { ...none, state: 'definition-refused', problems: d.problems };
    let nodes: Milestone[] = [];
    try { nodes = this.d.milestones(key); } catch { nodes = []; } // @silent-fallback-ok — without milestones a number has no date and cannot be green on its way
    const byId = (id: string) => nodes.find((n) => n.nodeId === id);
    const when = (m: MetricDefinition, id: string): number | null => {
      const node = byId(id); const on = m.stepDays?.[id];
      const t = node ? Date.parse(node.target) : on ? Date.parse(`${on}T23:59:59`) : NaN; // the end of that day, here
      return Number.isFinite(t) ? t : null;
    };
    const inputs = d.def.metrics.map((m) => {
      const last = Object.entries(m.steps ?? {}).find(([, v]) => v === m.target);
      return { metric: m, readings: this.of(key, m.id), due: last ? when(m, last[0]) : null };
    });
    const j = judgeProject(inputs, this.now()); const sure = this.confirmations(key);
    /** A step of its own is reached at the first moment at which its value and every counter-number held together, for a step with a row not before the row was complete; that day stays. */
    const reached = (own: MetricDefinition, node: string, value: number): string | null => {
      const id = own.id; const times = rowFor(own, node);
      const complete = times ? judgeRun(inputs, id, { ...own.inARow!, count: times }, this.now(), value)?.done : null;
      if (times && !complete) return null;
      const needs = inputs.filter((i) => i.metric.id === id || i.metric.role === 'counter').map((i) => ({ m: i.metric, readings: i.readings, goal: i.metric.id === id ? value : i.metric.target }));
      const newest = new Map<string, MetricReading>();
      const all = needs.flatMap((n) => n.readings.map((r) => ({ m: n.m, r }))).sort((a, b) => a.r.at - b.r.at);
      for (const [i, { m, r }] of all.entries()) {
        newest.set(m.id, r);
        if (all[i + 1]?.r.at === r.at) continue; // numbers of one moment are judged together
        if (complete && dayOf(r.at) < complete) continue;
        const held = needs.every((n) => { const x = newest.get(n.m.id); return !!x && x.value !== null && x.cases >= n.m.minCases && r.at - x.at <= n.m.freshForMinutes * 60_000 && n.m.goalFrom === undefined && atLeast(n.m, x.value, n.goal); });
        if (held) return new Date(r.at).toISOString();
      }
      return null;
    };
    return {
      key, title, measuredOn: this.d.machineName?.(), colour: j.colour, decidedBy: j.decidedBy, state: 'ok', picture: d.def.picture, problems: [],
      metrics: inputs.map(({ metric, readings, due }) => {
        const { reader, steps, stepDays, inARow, ...m } = metric; const run = inARow ? judgeRun(inputs, m.id, inARow, this.now()) : null; const newest = readings[readings.length - 1] as StoredReading | undefined; const by = Object.hasOwn(sure, m.id) ? sure[m.id] : undefined;
        return {
          ...m, run: run && { ...run, breakName: d.def!.metrics.find((x) => x.id === run.lastBreak?.id)?.name ?? null }, definitionHash: definitionHash(d.def!.metrics, m.id), due, verdict: j.metrics[m.id], measurable: reader !== null, confirmed: newest && by === newest.reader ? 'yes' : by === undefined ? 'no' : 'changed',
          worst: newest?.worst ?? null, cases: newest?.cases ?? null, leftOut: newest?.leftOut ?? null,
          days: dailyValues(metric, readings).map((x) => ({ at: x.day * DAY, value: x.value })),
          steps: Object.entries(steps ?? {}).map(([nodeId, value]) => ({ nodeId, value, due: when(metric, nodeId), reachedAt: byId(nodeId) ? byId(nodeId)!.completedAt ?? null : stepDays?.[nodeId] ? reached(metric, nodeId, value) : null })),
        };
      }),
    };
  }

  milestoneRule(key: string, nodeId: string, spec: string): string | null {
    const d = this.definition(key)?.def;
    return d ? milestoneRule(d.metrics, nodeId, spec) : null;
  }

  /** Has this milestone's number been reached? Only the machine that runs the programs can tell. */
  milestone(key: string, nodeId: string, spec: string): SourceReading {
    if (this.far(key)) return { ok: false, reason: 'metrics-on-another-machine' };
    const d = this.definition(key)?.def;
    return d ? readMilestone(d.metrics.map((metric) => ({ metric, readings: this.of(key, metric.id), program: this.fingerprint(metric) })), nodeId, spec, this.now()) : { ok: false, reason: 'metrics-definition-missing' };
  }

  /** When the newest reading behind this milestone was written: its own number's or a counter-number's. */
  newestAt(key: string, spec: string): number | null {
    const own = parseMetricSpec(spec)?.metricId;
    const at = (this.definition(key)?.def?.metrics ?? []).filter((m) => m.id === own || m.role === 'counter').map((m) => this.of(key, m.id).at(-1)?.recordedAt ?? 0);
    return at.length ? Math.max(...at) || null : null;
  }

  /** No observed improvement cannot establish a stall. Readings have no
   * reset marker, so never infer a reset from a timestamp or metric name. */
  improvedSince(key: string, after: number): boolean {
    const now = this.now();
    return (this.definition(key)?.def?.metrics ?? []).some(m => {
      if (m.role !== 'result') return false;
      const limit = Math.min(DAY, m.freshForMinutes * 60_000);
      if (!Number.isFinite(after) || now < after || now - after > DAY) return false;
      const reader = this.fingerprint(m);
      if (!reader) return false;
      let a: StoredReading | undefined, b: StoredReading | undefined;
      for (const row of this.of(key, m.id)) {
        if (row.reader !== reader || !Number.isFinite(row.value) || !(row.cases >= m.minCases) ||
            !Number.isFinite(row.at) || row.at > now) continue;
        if (row.at <= after) {
          if (after - row.at <= limit && (!a || row.at >= a.at)) a = row;
        } else if (now - row.at <= limit && (!b || row.at >= b.at)) b = row;
      }
      if (!a || !b || a.value === null || b.value === null) return false;
      return m.better === 'up' ? b.value > a.value : b.value < a.value;
    });
  }

  /**
   * The project's results as sources of the steps they count for (Momentum's turn-end look). The value is the best one this
   * program version read under this definition, cut off at the step's own value. Only a reading of a NEWER source time than
   * all before it can raise it: a repeated, older, stale or worse one leaves it as it is, and a changed definition or
   * program is another source with a new start. `fresh`: a reading that reached the best is still recent enough now.
   */
  stepMarks(key: string): Array<{ nodeId: string; sourceId: string; best: number; better: 'up' | 'down'; at: number; fresh: boolean }> {
    const metrics = this.definition(key)?.def?.metrics ?? [];
    return metrics.filter((m) => m.role === 'result' && m.steps).flatMap((m) => {
      const reader = this.fingerprint(m);
      if (!reader) return [];
      const good = (this.load().get(`${key} ${m.id}`) ?? []).filter((r) => r.reader === reader && typeof r.value === 'number' && Number.isFinite(r.value) &&
        r.cases >= m.minCases && Number.isFinite(r.at) && r.recordedAt - r.at <= m.freshForMinutes * 60_000);
      let newest = -Infinity;
      const inOrder = good.filter((r) => { const newer = r.at > newest; if (newer) newest = r.at; return newer; });
      if (!inOrder.length) return [];
      const start = crypto.createHash('sha256').update(JSON.stringify([key, reader, definitionHash(metrics, m.id)])).digest('hex').slice(0, 16);
      return Object.entries(m.steps!).filter(([, goal]) => Number.isFinite(goal)).map(([nodeId, goal]) => {
        const capped = (r: StoredReading): number => (m.better === 'up' ? Math.min(r.value!, goal) : Math.max(r.value!, goal));
        const first = inOrder.reduce((a, r) => ((m.better === 'up' ? capped(r) > capped(a) : capped(r) < capped(a)) ? r : a));
        return { nodeId, sourceId: `metric:${m.id}/${nodeId}#${start}`, best: capped(first), better: m.better, at: first.at,
          fresh: inOrder.some((r) => capped(r) === capped(first) && this.now() - r.at <= m.freshForMinutes * 60_000) };
      });
    });
  }

  /** Is this project measured here? */
  here(key: string): boolean { return this.definition(key) !== null; }

  /** Another machine's view of a project this one has no file for, while it is young enough to be true. */
  private far(key: string): ProjectMetricsView | null {
    const f = this.elsewhere.get(key);
    if (!f || f.expired || this.here(key) || this.now() - f.seenAt > ELSEWHERE_KEPT) return null;
    const expired = (m: MetricView) => m.verdict.measuredAt !== null && this.now() - m.verdict.measuredAt > m.freshForMinutes * 60_000;
    if (f.view.metrics.some(expired)) {
      return { ...f.view, colour: 'grey', metrics: f.view.metrics.map((m) => expired(m)
        ? { ...m, verdict: { ...m.verdict, colour: 'grey', why: 'stale', value: null } } : m) };
    }
    return f.view;
  }

  /** Asks the other machines for the projects without a file here, at most once in `every` ms. A miss never renews a cached measurement. */
  lookElsewhere(every: number): Promise<void> {
    // Whoever comes while a round is under way waits for that round.
    return (this.looking ??= this.look(every).finally(() => { this.looking = null; }));
  }

  private async look(every: number): Promise<void> {
    if (!this.d.elsewhere) return;
    // Even a throttled read can cross the age limit. Invalidate the Work row once.
    for (const [key, cached] of this.elsewhere) {
      if (!cached.expired && this.now() - cached.seenAt > ELSEWHERE_KEPT) {
        cached.expired = true;
        this.d.onReading?.(key);
      }
    }
    if (this.now() - this.lookedAt < every) return;
    const mine = new Set(this.d.projects().filter((p) => !this.here(p.key)).map((p) => p.key));
    for (const key of this.elsewhere.keys()) if (!mine.has(key)) this.elsewhere.delete(key);
    if (!mine.size) return;
    this.lookedAt = this.now();
    let got: PeerRound;
    try { got = await this.d.elsewhere(); }
    catch (e) {
      // @silent-fallback-ok — trouble() reports it. No peer confirmed a removal, and every cached view still expires.
      this.trouble('asking the other machines', e);
      return;
    }
    const latest = new Map<string, PeerMeasurement>();
    for (const candidate of got.views) {
      const key = candidate.view.key;
      if (!mine.has(key) || this.here(key)) continue;
      const prior = latest.get(key);
      if (!prior || newestMeasurement(candidate) > newestMeasurement(prior) ||
          (newestMeasurement(candidate) === newestMeasurement(prior) && candidate.machineId < prior.machineId)) latest.set(key, candidate);
    }
    for (const [key, cached] of this.elsewhere) {
      if (got.away.includes(cached.machineId)) {
        const other = latest.get(key);
        if (other && !cached.expired && newestMeasurement(other) <= newestMeasurement(cached)) latest.delete(key);
      } else if (!latest.has(key)) {
        this.elsewhere.delete(key);
        this.d.onReading?.(key);
      }
    }
    for (const [key, chosen] of latest) {
      const was = this.far(key);
      this.elsewhere.set(key, { ...chosen, seenAt: this.now(), expired: false });
      if (JSON.stringify(was) !== JSON.stringify(chosen.view)) this.d.onReading?.(key);
    }
  }

  /** What this machine can say: its own numbers, or another machine's young view under this machine's title. */
  private seen(key: string, title: string): ProjectMetricsView {
    const f = this.far(key);
    if (f) return { ...f, title, purpose: undefined }; // Never trust attribution from a peer.
    const v = this.view(key, title);
    // Known from another machine that has gone quiet: "not measured yet" would be untrue.
    return !this.here(key) && this.elsewhere.has(key) ? { ...v, state: 'not-answering', measuredOn: this.elsewhere.get(key)?.view.measuredOn } : v;
  }

  /** One of the agent's own projects, or null. */
  project(key: string): ProjectMetricsView | null { const p = this.d.projects().find((x) => x.key === key); return p ? this.seen(p.key, p.title) : null; }

  overview(): ProjectMetricsView[] {
    const projects = this.d.projects().filter((p) => !p.paused);
    return createListReads().run(() => projects.map((p) => this.seen(p.key, p.title)));
  }

  /** For another machine: only what is measured here. */
  own(): ProjectMetricsView[] {
    const projects = this.d.projects().filter((p) => this.here(p.key));
    return createListReads().run(() => projects.map((p) => this.view(p.key, p.title)));
  }

  /** The project row's line. `pending` until a number was measured, so nothing empty is pinned. */
  summary(key: string): { state: 'pending'; why?: string } | { state: 'ok'; headline: string; counts: []; asOf: string } {
    const v = this.seen(key, '');
    const has = (x: MetricView | undefined) => (x && x.verdict.value !== null ? x : undefined);
    const result = v.metrics.find((x) => x.id === v.decidedBy);
    const m = has(result) ?? v.metrics.find((x) => x.role !== 'counter' && has(x));
    if (!m && v.state === 'not-answering') return { state: 'pending' }; // measured on another machine: not known here
    if (!m) return { state: 'pending', why: 'Waiting for the first measurement.' };
    const say = (n: number) => `${n}${m.unit === '%' ? '%' : ` ${m.unit}`}`.trim();
    // One decimal is enough in a line, but rounding never puts a value onto its goal.
    const value = m.verdict.value!; const short = Number(value.toFixed(1));
    const now = `${m.name}: ${say(short === m.target && value !== m.target ? Number(value.toFixed(3)) : short)}`;
    if (m.goalFrom !== undefined) {
      const reason = m.verdict.why === 'stale' ? 'This reading is out of date.'
        : m.verdict.why === 'unreadable' ? 'The latest measurement failed.'
        : m.verdict.why === 'too-few-cases' ? 'There are too few cases for a new reading.'
        : 'The goal is set later.';
      return { state: 'ok', headline: `${now}. ${reason}`, counts: [], asOf: new Date(m.verdict.measuredAt!).toISOString() };
    }
    const word = { green: 'on course', amber: 'not there yet', red: 'not getting closer', grey: 'not measured since then' }[m.verdict.colour];
    const line = `${now}, goal ${say(m.target)} (${word})`;
    return { state: 'ok', headline: m === result ? line : `${result?.name ?? 'The result'} not measured yet. ${line}`, counts: [], asOf: new Date(m.verdict.measuredAt!).toISOString() };
  }
}
