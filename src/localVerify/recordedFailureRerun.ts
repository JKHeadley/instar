/**
 * One explicit full rerun of a recorded pull-request failure (docs/specs/local-verify-recorded-failure-rerun.md).
 *
 * A recorded failure stays recorded: an ordinary request for the same head and base answers it
 * and runs nothing. The line's admission session may spend ONE same-head rerun, naming the exact
 * failure and two readers who judged it unrelated to the change. The spend is durable (this
 * file), keyed by repository, pull request and head, so a restart or a second request never
 * grants another. A second red closes the route for that head; a new head goes through ordinary
 * admission. The rerun is an ordinary full verify with the ordinary merge hand-off; it is counted
 * as a first-pass rerun, never as a first-pass green.
 *
 * This module holds the pure parts and the store. LocalVerifyService owns admission and results.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { OPERATOR_QUEUE_LIMITS, cleanLabel } from './operatorQueue.js';

export const FAILURE_RERUN_LIMITS = Object.freeze({
  /** Exactly two readers, each judging the failure unrelated to the change. */
  readers: 2,
  readerNameChars: 80,
  rationaleChars: 400,
  /** Spent reruns kept (oldest dropped first). Each keeps its original failure's journal line. */
  maxRecords: 200,
});

export const FAILURE_REF_RE = /^[0-9a-f]{16}$/;
const SHA_RE = /^[0-9a-f]{40}$/;

/** The parts of a journal record that name one recorded failure exactly. */
export interface FailureRefInput {
  repo: string; pr: number; headSha: string; baseSha: string; baseRefName: string;
  startedAt: string; finishedAt: string; machineId: string;
}

/** The non-secret name of one recorded failure: shown with the recorded answer, quoted back to rerun it. */
export function failureRefOf(r: FailureRefInput): string {
  const parts = [r.repo, r.pr, r.headSha, r.baseSha, r.baseRefName, r.startedAt, r.finishedAt, r.machineId];
  return crypto.createHash('sha256').update(`local-verify-failure-ref:${JSON.stringify(parts)}`).digest('hex').slice(0, 16);
}

export interface ReaderVerdict { name: string; verdict: 'unrelated'; rationale: string }

export interface FailureRerunRequest {
  pr: number; headSha: string; failureRef: string; by: string; reason: string; readers: ReaderVerdict[];
}

/** Parse the POST body. Exactly the named fields; two distinct readers, both `unrelated`. Exported for tests. */
export function parseFailureRerunBody(body: unknown): ({ ok: true } & FailureRerunRequest) | { ok: false; error: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, error: 'body must be a JSON object' };
  const b = body as Record<string, unknown>;
  const allowed = ['pr', 'headSha', 'failureRef', 'by', 'reason', 'readers'];
  const extra = Object.keys(b).filter((k) => !allowed.includes(k));
  if (extra.length > 0) return { ok: false, error: `unknown field: ${extra.slice(0, 3).join(', ')} (allowed: ${allowed.join(', ')})` };
  if (typeof b.pr !== 'number' || !Number.isSafeInteger(b.pr) || b.pr <= 0) return { ok: false, error: 'pr must be a positive integer' };
  if (typeof b.headSha !== 'string' || !SHA_RE.test(b.headSha)) return { ok: false, error: 'headSha must be the full 40-character head commit' };
  if (typeof b.failureRef !== 'string' || !FAILURE_REF_RE.test(b.failureRef)) return { ok: false, error: 'failureRef must be the 16-character failureRef of the recorded failure' };
  const by = cleanLabel(b.by, OPERATOR_QUEUE_LIMITS.byChars);
  if (!by) return { ok: false, error: `by is required (1 to ${OPERATOR_QUEUE_LIMITS.byChars} characters)` };
  const reason = cleanLabel(b.reason, OPERATOR_QUEUE_LIMITS.reasonChars);
  if (!reason) return { ok: false, error: `reason is required (1 to ${OPERATOR_QUEUE_LIMITS.reasonChars} characters)` };
  if (!Array.isArray(b.readers) || b.readers.length !== FAILURE_RERUN_LIMITS.readers) return { ok: false, error: 'readers must list exactly two reader verdicts' };
  const readers: ReaderVerdict[] = [];
  for (const raw of b.readers) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'each reader must be an object { name, verdict, rationale }' };
    const r = raw as Record<string, unknown>;
    if (Object.keys(r).some((k) => k !== 'name' && k !== 'verdict' && k !== 'rationale')) return { ok: false, error: 'a reader has only name, verdict and rationale' };
    const name = cleanLabel(r.name, FAILURE_RERUN_LIMITS.readerNameChars);
    if (!name) return { ok: false, error: `each reader needs a name (1 to ${FAILURE_RERUN_LIMITS.readerNameChars} characters)` };
    if (r.verdict !== 'unrelated') return { ok: false, error: 'each reader verdict must be "unrelated" (a rerun needs both readers to judge the failure unrelated to the change)' };
    const rationale = cleanLabel(r.rationale, FAILURE_RERUN_LIMITS.rationaleChars);
    if (!rationale) return { ok: false, error: `each reader needs a rationale (1 to ${FAILURE_RERUN_LIMITS.rationaleChars} characters)` };
    readers.push({ name, verdict: 'unrelated', rationale });
  }
  if (readers[0].name.toLowerCase() === readers[1].name.toLowerCase()) return { ok: false, error: 'the two readers must be different' };
  if (readers.some((r) => r.name.toLowerCase() === by.toLowerCase())) return { ok: false, error: 'a reader cannot be the requester' };
  return { ok: true, pr: b.pr, headSha: b.headSha, failureRef: b.failureRef, by, reason, readers };
}

export type FailureRerunRefusal =
  | 'disabled' | 'peer-only' | 'stopping' | 'lease-lost' | 'state-unwritable'
  | 'pr-unreadable' | 'pr-closed' | 'pr-invalid-shas' | 'untrusted-head' | 'held' | 'merge-conflict'
  /** The live head is not the head named: a new head goes through ordinary admission. */
  | 'head-moved'
  /** The current record for this head is not the failure named (none, a newer one, or not a failure). */
  | 'failure-not-current'
  /** This head already spent its one rerun (and it is not waiting to run). */
  | 'rerun-spent'
  | 'queue-full' | 'overflow-full' | 'main-unhealthy' | 'invalid-pr';

/** HTTP status for a refused rerun. Exported for tests. */
export function statusForFailureRerunRefusal(code: string): number {
  switch (code) {
    case 'disabled': return 404;
    case 'invalid-pr': return 400;
    case 'untrusted-head': return 403;
    case 'head-moved':
    case 'failure-not-current':
    case 'rerun-spent':
    case 'already-running':
    case 'held':
    case 'merge-conflict':
    case 'main-unhealthy':
    case 'pr-closed':
    case 'lease-lost': return 409;
    case 'queue-full':
    case 'overflow-full': return 429;
    case 'pr-unreadable':
    case 'pr-invalid-shas': return 502;
    case 'peer-only':
    case 'stopping':
    case 'state-unwritable': return 503;
    default: return 500;
  }
}

/** One spent rerun: the failure it answers, who asked and on whose reading, and (once known) its result. */
export interface FailureRerunRecord {
  repo: string; pr: number; headSha: string; baseRefName: string;
  failureRef: string;
  /** The original failure (it also stays in the journal while this record exists). */
  failure: { baseSha: string; startedAt: string; finishedAt: string; failedFiles?: string[] };
  by: string; reason: string; readers: ReaderVerdict[];
  admittedAt: string;
  /** Always 'first-pass-rerun': this attempt never counts as a first-pass green. */
  counts: 'first-pass-rerun';
  result?: { outcome: 'success' | 'failure' | 'error'; baseSha: string; finishedAt: string; source: string; settledAt: string };
}

export function rerunKey(repo: string, pr: number, headSha: string): string { return `${repo}#${pr}@${headSha}`; }

function isRecord(x: unknown): x is FailureRerunRecord {
  if (!x || typeof x !== 'object') return false;
  const r = x as FailureRerunRecord;
  return typeof r.repo === 'string' && Number.isSafeInteger(r.pr) && r.pr > 0 && SHA_RE.test(r.headSha)
    && typeof r.baseRefName === 'string' && FAILURE_REF_RE.test(r.failureRef)
    && !!r.failure && typeof r.failure === 'object' && SHA_RE.test(r.failure.baseSha)
    && typeof r.failure.startedAt === 'string' && typeof r.failure.finishedAt === 'string'
    && typeof r.by === 'string' && typeof r.reason === 'string' && Array.isArray(r.readers) && r.readers.length === FAILURE_RERUN_LIMITS.readers
    && typeof r.admittedAt === 'string' && r.counts === 'first-pass-rerun';
}

/**
 * The durable spend: one record per (repository, pull request, head), written atomically BEFORE
 * the rerun's queue entry exists. Machine-local, like the queue it admits into. A file that exists
 * but cannot be read is left in place and every spend is refused (state-unwritable), so a damaged
 * file is never read as "nothing spent"; the refusal is audited by the caller.
 */
export class FailureRerunStore {
  private readonly records = new Map<string, FailureRerunRecord>();
  private readonly file: string;

  constructor(dir: string, private readonly now: () => number) {
    this.file = path.join(dir, 'failure-reruns.json');
    this.load();
  }

  get path(): string { return this.file; }

  private load(): void {
    let text: string;
    try { text = fs.readFileSync(this.file, 'utf-8'); } catch { return; } // @silent-fallback-ok: no file = nothing spent yet (first use)
    let o: { v?: number; records?: unknown } | null = null;
    try { o = JSON.parse(text) as { v?: number; records?: unknown }; } catch { o = null; } // @silent-fallback-ok: an unparseable file marks the store unreadable and refuses every spend
    if (!o || o.v !== 1 || !Array.isArray(o.records)) {
      this.unreadable = true;
      return;
    }
    for (const r of o.records) if (isRecord(r)) this.records.set(rerunKey(r.repo, r.pr, r.headSha), r);
  }

  /** Set when the file exists but cannot be read: every spend is refused while it stays unreadable. */
  unreadable = false;

  get(repo: string, pr: number, headSha: string): FailureRerunRecord | undefined {
    return this.records.get(rerunKey(repo, pr, headSha));
  }

  list(): FailureRerunRecord[] { return [...this.records.values()]; }

  /** Failure refs whose journal lines must survive compaction. */
  failureRefs(): Set<string> { return new Set([...this.records.values()].map((r) => r.failureRef)); }

  /** Spend: durable before it returns true. Never overwrites an existing record. */
  spend(r: FailureRerunRecord): boolean {
    if (this.unreadable) return false;
    const k = rerunKey(r.repo, r.pr, r.headSha);
    if (this.records.has(k)) return false;
    this.records.set(k, r);
    while (this.records.size > FAILURE_RERUN_LIMITS.maxRecords) {
      const oldest = [...this.records.entries()].sort((a, b) => (a[1].admittedAt < b[1].admittedAt ? -1 : 1))[0];
      if (!oldest || oldest[0] === k) break;
      this.records.delete(oldest[0]);
    }
    if (this.write()) return true;
    this.records.delete(k);
    return false;
  }

  /** Record the rerun's result once (the first record for that head after the spend). */
  settle(repo: string, pr: number, headSha: string, result: Omit<NonNullable<FailureRerunRecord['result']>, 'settledAt'>): FailureRerunRecord | null {
    const r = this.records.get(rerunKey(repo, pr, headSha));
    if (!r || r.result) return null;
    r.result = { ...result, settledAt: new Date(this.now()).toISOString() };
    this.write(); // best effort: the journal holds the result record itself; the link is re-derivable from it
    return r;
  }

  private write(): boolean {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify({ v: 1, records: this.list() }), { mode: 0o600 }); /* state-registry: local-verify-failure-rerun */
      fs.renameSync(tmp, this.file);
      return true;
    } catch {
      return false; // @silent-fallback-ok: the caller refuses the spend (state-unwritable) and audits it
    }
  }
}
