/**
 * Deterministic evidence readers for the Project Momentum wait-check service
 * (docs/specs/project-momentum-registry-additions.md §4.1, §4.2).
 *
 * Each reader turns one typed evidence reference into a SourceReading. The fingerprint
 * changes exactly when the observable state changes. Any failure (unreachable, unparseable,
 * unknown id) is a failed read with a reason. A reader never guesses a state.
 *
 * Reference formats (closed list, §4.1):
 *   pr            "<number>"                    in the agent's configured repo
 *   ci-run        "<run id>"
 *   queue-booking "<pr>@<headSha>"              a Local Verify queue entry (there is no separate booking object)
 *   test-slot     "<pr>@<headSha>"              same identity: the PR head waiting for or in the test line
 *   quota-reading "<subscription account id>"   usable when the account has room now
 *   commitment    "CMT-<n>"
 *   message-ref   "telegram:<topic>/<messageId>" (read by the small-model path, not here)
 *
 * Built only from existing server seams: the authenticated gh runner, the Local Verify
 * service, the subscription pool and the commitment tracker. All of them are injected.
 */
// RULE 3: EXEMPT — reads GitHub's documented `gh --json` / REST output for a PR or CI run named by id; it infers no agent-framework or provider state, and any unparseable or unexpected value is a failed read, never a state.
import type { SourceReading, DeterministicEvidenceType } from './MomentumWaitCheck.js';

export type GhExec = (args: string[]) => Promise<{ code: number; stdout: string; stderr: string }>;

export interface EvidenceReaderSeams {
  repo: string;
  gh: GhExec | null;
  localVerify: {
    isVerifying(pr: number, headSha: string): boolean;
    queuedPrs(): Array<{ pr: number; headSha: string }>;
    recordFor(pr: number, headSha: string): { verdict: string } | null;
  } | null;
  /** `room` is null when the reading carries no utilisation figure (unknown, never "usable"). */
  quotaAccount: (id: string) => { room: boolean | null; measuredAt: string | null; nextResetAt: string | null } | null;
  commitment: (id: string) => { status: string } | null;
  now: () => number;
  /** A quota reading older than this is couldn't-check, not "usable". */
  quotaMaxAgeMs?: number;
  timeoutMs?: number;
}

const PR_RE = /^\d{1,7}$/;
const RUN_RE = /^\d{1,20}$/;
const BOOKING_RE = /^(\d{1,7})@([0-9a-f]{40})$/; // full head SHA: the Local Verify lookups match exactly
const ACCOUNT_RE = /^[a-z0-9-]{1,64}$/;
const CMT_RE = /^CMT-\d{1,7}$/;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

export function createEvidenceReaders(s: EvidenceReaderSeams): Partial<Record<DeterministicEvidenceType, (ref: string) => Promise<SourceReading>>> {
  const timeout = s.timeoutMs ?? 20_000;
  const quotaMaxAge = s.quotaMaxAgeMs ?? 30 * 60_000;
  return {
    pr: async (ref) => {
      if (!PR_RE.test(ref)) return { ok: false, reason: 'bad-ref' };
      if (!s.gh) return { ok: false, reason: 'no-github-runner' };
      try {
        const r = await withTimeout(s.gh(['pr', 'view', ref, '--repo', s.repo, '--json', 'state,mergedAt,headRefOid,commits,closedAt']), timeout);
        if (r.code !== 0) return { ok: false, reason: 'gh-failed' };
        const j = JSON.parse(r.stdout) as { state?: string; mergedAt?: string | null; closedAt?: string | null; headRefOid?: string; commits?: Array<{ oid?: string; committedDate?: unknown; authors?: Array<{ login?: unknown; email?: unknown }> }> };
        const state = String(j.state ?? '');
        if (!['OPEN', 'CLOSED', 'MERGED'].includes(state)) return { ok: false, reason: 'unknown-state' };
        // The head commit's author (§6: progress is a push by the project's own identity, not churn on a shared PR).
        // Kept out of the fingerprint, so every stored fingerprint and artifact hash keeps its STATE:HEAD format.
        const head = j.headRefOid ? (j.commits ?? []).find((c) => c.oid === j.headRefOid) : undefined; // exact head only: never guessed
        // The author's GitHub login, or (an email no account links has no login) the author's email, lower-cased.
        const login = head?.authors?.map((a) => a.login).find((l): l is string => typeof l === 'string' && l.length > 0);
        const email = head?.authors?.map((a) => a.email).find((l): l is string => typeof l === 'string' && /^[^\s@:]{1,64}@[^\s@:]{1,190}$/.test(l));
        const headAuthor = login ? login.replace(/[^A-Za-z0-9_.\[\]-]/g, '').slice(0, 60) : email ? email.toLowerCase().slice(0, 254) : '';
        // s10 §7.2: the event time of the current state (the merge for a merged PR, else the head commit's committed time).
        const evt = state === 'MERGED' && typeof j.mergedAt === 'string' ? Date.parse(j.mergedAt) : typeof head?.committedDate === 'string' ? Date.parse(head.committedDate) : NaN;
        return { ok: true, state: state.toLowerCase(), fingerprint: `${state}:${j.headRefOid ?? ''}`, terminal: state !== 'OPEN', headAuthor,
          ...(state === 'CLOSED' && typeof j.closedAt === 'string' && Number.isFinite(Date.parse(j.closedAt)) ? { closedAt: j.closedAt } : {}), ...(Number.isFinite(evt) ? { eventAt: evt } : {}) };
      } catch (e) {
        return { ok: false, reason: (e as Error).message === 'timeout' ? 'timeout' : 'unparseable' };
      }
    },
    'ci-run': async (ref) => {
      if (!RUN_RE.test(ref)) return { ok: false, reason: 'bad-ref' };
      if (!s.gh) return { ok: false, reason: 'no-github-runner' };
      try {
        const r = await withTimeout(s.gh(['api', `repos/${s.repo}/actions/runs/${ref}`, '--jq', '{status,conclusion,updated_at}']), timeout);
        if (r.code !== 0) return { ok: false, reason: 'gh-failed' };
        const j = JSON.parse(r.stdout) as { status?: string; conclusion?: string | null; updated_at?: unknown };
        if (!j.status) return { ok: false, reason: 'unknown-state' };
        const state = j.status === 'completed' ? `completed:${j.conclusion ?? 'none'}` : j.status;
        // s10 §7.2: a run's last state change (its completion, once completed) is its event time.
        const evt = typeof j.updated_at === 'string' ? Date.parse(j.updated_at) : NaN;
        return { ok: true, state, fingerprint: state, terminal: j.status === 'completed', ...(Number.isFinite(evt) ? { eventAt: evt } : {}) };
      } catch (e) {
        return { ok: false, reason: (e as Error).message === 'timeout' ? 'timeout' : 'unparseable' };
      }
    },
    'queue-booking': async (ref) => bookingReading(ref, s),
    'test-slot': async (ref) => bookingReading(ref, s),
    'quota-reading': async (ref) => {
      if (!ACCOUNT_RE.test(ref)) return { ok: false, reason: 'bad-ref' };
      const a = s.quotaAccount(ref);
      if (!a) return { ok: false, reason: 'unknown-account' };
      const age = a.measuredAt ? s.now() - Date.parse(a.measuredAt) : Infinity;
      // A stale cache is not a retry time the source stated: normal backoff applies, so a refreshed reading is seen soon.
      if (!Number.isFinite(age) || age > quotaMaxAge) return { ok: false, reason: 'stale-reading' };
      if (a.room === null) return { ok: false, reason: 'no-utilisation-figure' };
      return { ok: true, state: a.room ? 'usable' : 'exhausted', fingerprint: a.room ? 'usable' : `exhausted:${a.nextResetAt ?? ''}`, quotaUsable: a.room, terminal: a.room };
    },
    commitment: async (ref) => {
      if (!CMT_RE.test(ref)) return { ok: false, reason: 'bad-ref' };
      const c = s.commitment(ref);
      if (!c) return { ok: false, reason: 'unknown-commitment' };
      return { ok: true, state: c.status, fingerprint: c.status, terminal: c.status !== 'pending' };
    },
  };
}

function bookingReading(ref: string, s: EvidenceReaderSeams): SourceReading {
  const m = BOOKING_RE.exec(ref);
  if (!m) return { ok: false, reason: 'bad-ref' };
  if (!s.localVerify) return { ok: false, reason: 'no-local-verify' };
  const pr = Number(m[1]); const sha = m[2];
  const rec = s.localVerify.recordFor(pr, sha);
  if (rec) return { ok: true, state: `done:${rec.verdict}`, fingerprint: `done:${rec.verdict}`, terminal: true };
  if (s.localVerify.isVerifying(pr, sha)) return { ok: true, state: 'running', fingerprint: 'running' };
  const queued = s.localVerify.queuedPrs().some((q) => q.pr === pr && q.headSha === sha);
  return { ok: true, state: queued ? 'queued' : 'absent', fingerprint: queued ? 'queued' : 'absent' };
}
