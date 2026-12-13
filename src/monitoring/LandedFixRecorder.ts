/**
 * LandedFixRecorder — one FailureLedger record for every landed fix.
 *
 * The failure log is the first place a "have we seen this before?" lookup
 * reads, and until now it held almost nothing a lookup could match: CI rows
 * with no problem words and no cause. This scan reads the recent commits of
 * the main line and, for every fix that landed, writes ONE resolved record
 * saying what was wrong, why, what fixed it, and which change carried it.
 * Nobody types anything new: every word comes from text the fix already
 * shipped in the repository (its commit message, its side-effects file, its
 * decision record).
 *
 * What counts as a landed fix. A commit is a fix when either
 *  - a side-effects file it added or edited (`upgrades/side-effects/<slug>.md`)
 *    carries a `Change class: correction` line (one record per such file, so a
 *    commit that lands several fixes leaves several records), or
 *  - its own message carries a `Change class: correction` / `Change-Class:
 *    correction` line (one record, when no side-effects file says so).
 * A capability or no-behaviour-change commit leaves nothing.
 *
 * Shape (modelled on RevertDetector): read-only git through SafeGitExecutor,
 * a bounded window per pass, the same cadence, fail-open everywhere. A parse
 * miss writes nothing and is logged once; nothing here throws into the scan.
 *
 * Safety of the inputs. Commit messages and side-effects files are text any
 * author can write, so:
 *  - a record is only ever OPENED for a new key; no existing record is
 *    updated or deleted (the one update is this recorder flipping the record
 *    it just opened to `resolved`, as RevertDetector does);
 *  - records are `inferred`, confidence 0, with no cause commit and no
 *    initiative, so they never enter toolchain-blame or pattern clustering;
 *  - every field is passed through publicText() and capped, and a file path
 *    is only read when it matches a strict name pattern.
 */
import { SafeGitExecutor } from '../core/SafeGitExecutor.js';
import { FailureAttributionEngine } from './FailureAttributionEngine.js';
import type { FailureLedger } from './FailureLedger.js';

export interface LandedFixRecorderOptions {
  ledger: FailureLedger;
  /** Repo dir for git reads. */
  cwd: string;
  /** Injectable git runner (args → stdout, plain or awaited). Default: SafeGitExecutor.read. */
  git?: (args: string[]) => string | Promise<string>;
  isLeaseHolder?: () => boolean;
  intervalMs?: number;
  /** How many recent commits to look at per pass. Default 150, max 500. */
  scanWindow?: number;
  /** Most records written per pass. Default 40. */
  maxRecordsPerTick?: number;
  /**
   * Refs to read, first that resolves wins. Default: the fetched main line,
   * then whatever is checked out.
   */
  refs?: string[];
  onError?: (err: unknown) => void;
}

export const LANDED_FIX_FILED_BY = 'source:landed-fix';
/** Cap on each written field. */
export const LANDED_FIX_FIELD_CAP = 300;

const SEP_FIELD = '\x1f';
const SEP_REC = '\x1e';
const DEFAULT_REFS = ['refs/remotes/origin/main', 'HEAD'];
const SIDE_EFFECTS_RE = /^upgrades\/side-effects\/([A-Za-z0-9][A-Za-z0-9._-]{0,120})\.md$/;
const DECISION_RE = /^\.instar\/instar-dev-(?:decisions|traces)\/[A-Za-z0-9][A-Za-z0-9._-]{0,200}\.json$/;
const OID_RE = /^[0-9a-f]{40}$/;
const MAX_FILES_PER_COMMIT = 8;
const MAX_SEEN = 2000;

/** A class line: `Change class:`, `**Change class:**` or the `Change-Class:` trailer. */
const CLASS_LINE_RE = /^[ \t>*_-]*Change[- ]class:[*_ \t]*(.*)$/im;

export interface LandedCommit { oid: string; subject: string; date: string; body: string; }

export interface LandedFix {
  /** Dedupe key: unique per commit, and per side-effects file within it. */
  key: string;
  summary: string;
  problem: string;
  cause: string;
  fix: string;
  change: string;
  earlier: string;
  category: string | undefined;
  prNumber: number | undefined;
  detectedAt: string | undefined;
}

/**
 * Remove what must not be copied into a record: emails, home paths, agent
 * state paths, channel and message ids, topic numbers, session names, and
 * token-shaped strings. The same rules the seen-before lookup applies to the
 * text it prints into a public file.
 */
export function publicText(input: string): string {
  return String(input ?? '')
    .replace(/\b(?:sk-[A-Za-z0-9_-]{8,}|gh[pousr]_[A-Za-z0-9]{8,}|xox[a-z]-[A-Za-z0-9-]{8,}|[A-Fa-f0-9]{40,})\b/g, '')
    .replace(/[A-Za-z0-9+=-]{32,}/g, (m) => (/\d/.test(m) && /[A-Z]/.test(m) && /[a-z]/.test(m) ? '' : m))
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '')
    .replace(/(?:\/Users|\/home|\/root|~)\/[^\s)'"`,;]+/g, (m) => baseName(m))
    .replace(/\.instar\/[^\s)'"`,;]+/g, (m) => baseName(m))
    .replace(/\b(?:telegram|slack|app):-?\d+\b/gi, '')
    .replace(/\b(?:in|out):\d+\b/g, '')
    .replace(/\btopic[:#]?\s*#?\d{3,}(?:#\d+)?\b/gi, 'a topic')
    .replace(/\b\d{5,}\b/g, '')
    .replace(/\becho-[a-z0-9-]+/gi, 'a session')
    // internal message ids (7-12 hex with a digit and a letter) and the role word before them
    .replace(/\b(?:[A-Z][A-Za-z]+(?: [A-Z][A-Za-z]+)? )?(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,12}\b/g, '')
    .replace(/\(\s*\)/g, '')
    .replace(/\s+([,;:.)])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function baseName(p: string): string {
  const parts = p.replace(/\/+$/, '').split('/');
  return parts[parts.length - 1] || '';
}

function cap(text: string, n = LANDED_FIX_FIELD_CAP): string {
  const t = text.replace(/^[\s:;,.-]+/, '').trim();
  return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t;
}

/** Clean + cap one field. */
function field(text: string | undefined, n = LANDED_FIX_FIELD_CAP): string {
  return cap(publicText(String(text ?? '').replace(/`|\*\*/g, '')), n);
}

/** The text of a `Change class:` line after the label, or '' when there is none. */
export function classLine(text: string): string {
  const m = CLASS_LINE_RE.exec(text || '');
  return m ? m[1].trim().replace(/^`+|`+$/g, '').trim() : '';
}

export function isCorrection(line: string): boolean {
  return /^correction\b/i.test(line);
}

/**
 * Split a correction line into what was observed and the surface it fixes.
 * `correction — corrects: observed: <text> — surface: <text>`; the evidence may
 * also be an id (a card, a commitment, a feedback id), which says nothing a
 * lookup can match, so `observed` is then empty.
 */
export function parseCorrection(line: string): { observed: string; surface: string } {
  const afterCorrects = /corrects:\s*([\s\S]*)$/i.exec(line)?.[1] ?? '';
  const cut = afterCorrects.search(/\s+[—–-]{1,2}\s+surface:/i);
  const evidence = (cut >= 0 ? afterCorrects.slice(0, cut) : afterCorrects).trim();
  const surface = (/[—–-]{1,2}\s+surface:\s*([\s\S]*)$/i.exec(line)?.[1] ?? '').trim();
  const observed = /^observed:\s*([\s\S]*)$/i.exec(evidence)?.[1]?.trim() ?? '';
  return { observed, surface };
}

/** The body of a `## <heading>` (or `###`) section, up to the next heading. */
export function section(text: string, heading: RegExp): string {
  const lines = (text || '').split('\n');
  const start = lines.findIndex((l) => /^#{2,3}\s*\S/.test(l) && heading.test(l.replace(/^#{2,3}\s*/, '').trim()));
  if (start < 0) return '';
  const out: string[] = [];
  for (let i = start + 1; i < lines.length; i++) {
    if (/^#{1,3}\s/.test(lines[i])) break;
    out.push(lines[i]);
  }
  return out.join('\n').trim();
}

/** The value of a `Label: value` line inside a block, or ''. */
function labelled(block: string, label: string): string {
  const re = new RegExp(`^[ \\t>*_-]*${label}[*_]*:[*_ \\t]*(.*)$`, 'im');
  return (re.exec(block)?.[1] ?? '').trim();
}

/** First sentence of a block of prose (bullets and blank lines skipped). */
export function firstSentence(block: string): string {
  const para = (block || '').split(/\n\s*\n/).map((p) => p.trim()).find((p) => p && !/^[-*]\s/.test(p) && !/^\|/.test(p))
    ?? (block || '').split('\n').map((l) => l.replace(/^[-*]\s+/, '').trim()).find(Boolean)
    ?? '';
  const flat = para.replace(/\s+/g, ' ').trim();
  const m = /^(.+?[.!?])(?:\s|$)/.exec(flat);
  return (m ? m[1] : flat).trim();
}

/** `causalAutopsy.notes` out of a decision or trace record, or ''. */
export function autopsyNotes(json: string): string {
  try {
    const parsed = JSON.parse(json) as { causalAutopsy?: { notes?: unknown } | null };
    const notes = parsed?.causalAutopsy?.notes;
    return typeof notes === 'string' ? notes.trim() : '';
  } catch { // @silent-fallback-ok: a record that is not JSON has no cause notes; the side-effects summary is used instead
    return '';
  }
}

function prNumberOf(subject: string): number | undefined {
  const m = /\(#(\d{1,7})\)\s*$/.exec(subject);
  const n = m ? Number(m[1]) : NaN;
  return Number.isInteger(n) && n > 0 ? n : undefined;
}

function isoDay(date: string): string {
  const t = Date.parse(date);
  return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : '';
}

/**
 * Build one record's text. Pure (testable). `sideEffects` is the fix's
 * side-effects file when it has one; `notes` is its decision record's cause
 * notes when present. Returns null when no problem words can be found: a
 * record nobody could match is not worth writing.
 */
export function buildLandedFix(input: {
  commit: LandedCommit;
  slug?: string;
  sideEffects?: string;
  notes?: string;
}): LandedFix | null {
  const { commit, slug, sideEffects, notes } = input;
  const line = sideEffects !== undefined ? classLine(sideEffects) : classLine(commit.body);
  if (!isCorrection(line)) return null;
  const { observed, surface } = parseCorrection(line);

  const seen = sideEffects ? section(sideEffects, /^seen before\b/i) : '';
  const searched = labelled(seen, 'Searched').replace(/\s*\((?:seen-before|searched)[^)]*\)\s*$/i, '');
  const found = labelled(seen, 'Found');
  const differs = labelled(seen, 'Differs');

  const subject = commit.subject.replace(/\s*\(#\d+\)\s*$/, '').trim();
  const problem = field(observed || surface);
  const summary = field(searched || observed || surface);
  if (!problem || !summary) return null;

  const summaryOfChange = sideEffects ? firstSentence(section(sideEffects, /^summary of the change\b/i)) : '';
  const cause = field(notes || summaryOfChange) || 'not stated';
  const usableDiffers = differs && !/^tbd\b/i.test(differs) ? differs : '';
  const fix = field(usableDiffers ? `${subject}. Differs: ${usableDiffers}` : subject) || 'not stated';
  const earlier = found && !/^none found\b/i.test(found) ? field(found) : '';

  const pr = prNumberOf(commit.subject);
  const day = isoDay(commit.date);
  const change = [pr ? `#${pr}` : '', commit.oid.slice(0, 10), day].filter(Boolean).join(', ');
  const category = sideEffects ? labelled(sideEffects, 'Failure category').toLowerCase() || undefined : undefined;

  return {
    key: slug ? `bugfix-commit:${commit.oid}:${slug}` : `bugfix-commit:${commit.oid}`,
    summary, problem, cause, fix, change, earlier, category,
    prNumber: pr,
    detectedAt: Number.isFinite(Date.parse(commit.date)) ? new Date(Date.parse(commit.date)).toISOString() : undefined,
  };
}

/** The record body: four labelled lines, then the earlier records when there are any. */
export function renderDetail(fix: LandedFix): string {
  const lines = [`problem: ${fix.problem}`, `cause: ${fix.cause}`, `fix: ${fix.fix}`, `change: ${fix.change}`];
  if (fix.earlier) lines.push(`earlier: ${fix.earlier}`);
  return lines.join('\n');
}

export class LandedFixRecorder {
  private readonly ledger: FailureLedger;
  private readonly cwd: string;
  private readonly git: (args: string[]) => string | Promise<string>;
  private readonly isLeaseHolder: () => boolean;
  private readonly intervalMs: number;
  private readonly scanWindow: number;
  private readonly maxRecordsPerTick: number;
  private readonly refs: string[];
  private readonly onError: (err: unknown) => void;
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;
  /** Commits already looked at in this process that need nothing more. */
  private readonly settled = new Set<string>();
  /** Commits whose text could not be parsed: logged once, not once per pass. */
  private readonly missLogged = new Set<string>();

  constructor(opts: LandedFixRecorderOptions) {
    this.ledger = opts.ledger;
    this.cwd = opts.cwd;
    // sourceTreeReadOk: like RevertDetector, this reads git history from the
    // instar source tree on agents whose projectDir IS the instar checkout.
    // Both verbs used (`log`, `show`) are in SOURCE_TREE_READ_TIER_VERBS.
    // Awaited read, never readSync: a pass runs a few git commands per commit.
    this.git = opts.git ?? ((args) => SafeGitExecutor.read(args, {
      cwd: this.cwd,
      operation: 'failure-learning:landed-fix-record',
      sourceTreeReadOk: true,
    }));
    this.isLeaseHolder = opts.isLeaseHolder ?? (() => true);
    this.intervalMs = opts.intervalMs && opts.intervalMs > 0 ? opts.intervalMs : 6 * 60 * 60 * 1000;
    this.scanWindow = opts.scanWindow && opts.scanWindow > 0 ? Math.min(opts.scanWindow, 500) : 150;
    this.maxRecordsPerTick = opts.maxRecordsPerTick && opts.maxRecordsPerTick > 0 ? opts.maxRecordsPerTick : 40;
    this.refs = opts.refs && opts.refs.length > 0 ? opts.refs : DEFAULT_REFS;
    this.onError = opts.onError ?? ((err) => console.warn('[landed-fix-recorder]', err));
  }

  start(): void {
    if (this.timer) return;
    // tick() reports its own failures through onError; the catch is for an
    // onError that itself throws, which would otherwise be an unhandled rejection.
    const run = (): void => { this.tick().catch((err) => console.warn('[landed-fix-recorder]', err)); }; // @silent-fallback-ok: logged, not swallowed; tick reports its own failures through onError
    queueMicrotask(run);
    this.timer = setInterval(run, this.intervalMs);
    if (typeof this.timer.unref === 'function') this.timer.unref();
  }

  stop(): void {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  /** Parse `git log` output into commits. Pure (testable). */
  parseLog(logOut: string): LandedCommit[] {
    const out: LandedCommit[] = [];
    for (const rec of logOut.split(SEP_REC)) {
      const trimmed = rec.trim();
      if (!trimmed) continue;
      const [oid, date, subject, body] = trimmed.split(SEP_FIELD);
      if (!oid || !OID_RE.test(oid.trim()) || !subject) continue;
      out.push({ oid: oid.trim(), date: (date || '').trim(), subject: subject.trim(), body: body || '' });
    }
    return out;
  }

  private async readLog(): Promise<string> {
    let lastErr: unknown = null;
    for (const ref of this.refs) {
      try {
        return await this.git([
          'log', '-n', String(this.scanWindow),
          `--format=%H${SEP_FIELD}%cI${SEP_FIELD}%s${SEP_FIELD}%B${SEP_REC}`,
          ref, '--',
        ]);
      } catch (err) { lastErr = err; } // @silent-fallback-ok: this ref is not present here; the next ref is tried and the last failure is reported
    }
    throw lastErr ?? new Error('no ref to read');
  }

  private async touchedFiles(oid: string): Promise<string[]> {
    try {
      return (await this.git(['show', '--name-only', '--diff-filter=AM', '--pretty=format:', oid, '--']))
        .split('\n').map((s) => s.trim()).filter(Boolean);
    } catch { return []; } // @silent-fallback-ok: no file list means the commit message alone decides, as for a commit with no files
  }

  private async fileAt(oid: string, file: string): Promise<string> {
    try { return await this.git(['show', `${oid}:${file}`]); } catch { return ''; } // @silent-fallback-ok: an unreadable file is treated as absent; nothing is written from it
  }

  private remember(set: Set<string>, key: string): void {
    if (set.size >= MAX_SEEN) set.clear();
    set.add(key);
  }

  private missOnce(oid: string, what: string): void {
    if (this.missLogged.has(oid)) return;
    this.remember(this.missLogged, oid);
    this.onError(new Error(`landed fix ${oid.slice(0, 10)} left no record: ${what}`));
  }

  /** One scan. Public for tests. Returns the number of records written. */
  async tick(): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    let written = 0;
    try {
      if (!this.isLeaseHolder()) return 0;
      // An unreadable history is reported and leaves nothing to scan.
      let logOut = '';
      try { logOut = await this.readLog(); } catch (err) { this.onError(err); }
      for (const commit of this.parseLog(logOut)) {
        if (written >= this.maxRecordsPerTick) break;
        if (this.settled.has(commit.oid)) continue;
        try {
          const done = await this.recordCommit(commit, this.maxRecordsPerTick - written);
          written += done.written;
          if (done.settled) this.remember(this.settled, commit.oid);
        } catch (err) {
          this.onError(err); // per-commit fail-open
        }
      }
    } catch (err) {
      this.onError(err);
    } finally {
      this.running = false;
    }
    return written;
  }

  private async recordCommit(commit: LandedCommit, budget: number): Promise<{ written: number; settled: boolean }> {
    const messageIsFix = isCorrection(classLine(commit.body));
    const files = await this.touchedFiles(commit.oid);
    const sideEffects = files.filter((f) => SIDE_EFFECTS_RE.test(f)).slice(0, MAX_FILES_PER_COMMIT);
    const decisions = files.filter((f) => DECISION_RE.test(f));

    const fixes: LandedFix[] = [];
    let sawFixFile = false;
    for (const file of sideEffects) {
      const slug = SIDE_EFFECTS_RE.exec(file)![1];
      const key = `bugfix-commit:${commit.oid}:${slug}`;
      const existing = this.ledger.getByDedupeKey(key);
      if (existing) { sawFixFile = true; this.resolveOwn(existing.id); continue; }
      const text = await this.fileAt(commit.oid, file);
      if (!isCorrection(classLine(text))) continue;
      sawFixFile = true;
      let notes = '';
      // The fix's own decision record or trace: its name ends with the slug.
      for (const d of decisions.filter((f) => new RegExp(`-${escapeRe(slug)}(?:-[0-9a-f]{6,12})?\\.json$`).test(f)).slice(0, 2)) {
        notes = autopsyNotes(await this.fileAt(commit.oid, d));
        if (notes) break;
      }
      const fix = buildLandedFix({ commit, slug, sideEffects: text, notes });
      if (fix) fixes.push(fix); else this.missOnce(commit.oid, `no problem words in ${slug}`);
    }

    if (!sawFixFile && messageIsFix) {
      const key = `bugfix-commit:${commit.oid}`;
      const existing = this.ledger.getByDedupeKey(key);
      if (existing) this.resolveOwn(existing.id);
      else {
        const fix = buildLandedFix({ commit });
        if (fix) fixes.push(fix); else this.missOnce(commit.oid, 'no problem words in the commit message');
      }
    }

    let written = 0;
    let settled = true;
    for (const fix of fixes) {
      if (written >= budget) { settled = false; break; } // the rest is picked up next pass
      const body = renderDetail(fix);
      const rec = this.ledger.open({
        source: 'bugfix-commit',
        severity: 'low',
        category: FailureAttributionEngine.coerceCategory(fix.category),
        summary: fix.summary,
        detail: { redacted: body, full: body },
        prNumber: fix.prNumber,
        detectedAt: fix.detectedAt,
        filedBy: LANDED_FIX_FILED_BY,
        attribution: 'inferred',
        attributionConfidence: 0,
        dedupeKey: fix.key,
      });
      // open() inserts 'open'; a landed fix is already resolved (so it stays
      // out of active clustering). A failed write leaves the commit unsettled
      // so the next pass tries again.
      if (rec) { this.resolveOwn(rec.id); written += 1; } else settled = false;
    }
    return { written, settled };
  }

  /**
   * Mark a record this recorder opened as resolved, with a bounded ifMatch
   * retry. Refuses any record it did not file, so a key that somehow matched
   * someone else's record never changes it.
   */
  private resolveOwn(id: string): boolean {
    for (let attempt = 0; attempt < 3; attempt++) {
      const cur = this.ledger.get(id);
      if (!cur || cur.filedBy !== LANDED_FIX_FILED_BY || cur.source !== 'bugfix-commit') return false;
      if (cur.status !== 'open') return true; // resolved already, or moved on by a person: leave it
      const res = this.ledger.update(id, { status: 'resolved' }, cur.version);
      if (res.ok) return true;
      if (!res.conflict) return false;
    }
    return false;
  }
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
