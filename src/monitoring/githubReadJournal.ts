/**
 * One journal line per failed GitHub call (read or write) on the service's merge path, and one when that call works again.
 *
 * Why (14 Dec 2026): #4707 sat green for twelve minutes and #4708 took twenty to be admitted, and the
 * journals could not say why. Each `gh` read is its own process and its error text was dropped, so a slow
 * network had to be diagnosed by hand. Now a failed read leaves `github-call-failed` with a fixed category
 * (never the raw text), how long it took and which failure in a row it is; the first success after a
 * streak leaves `github-call-recovered` with the streak's length and span. The next slow spell is then
 * named by reading the journal.
 *
 * Record only: nothing here retries, waits or decides. The wrapped runner's answer is returned unchanged.
 * Bounded: a call's lines are written for failures 1, 2, 3 and then each power of two (4, 8, 16, ...),
 * so a read that stays broken adds a logarithmic number of lines; at most MAX_CALLS distinct calls are
 * tracked (the labels are scrubbed of numbers and hashes, so they are few).
 */

export type GitHubFailureCategory =
  | 'network-timeout' | 'network-refused' | 'rate-limited' | 'auth-refused'
  | 'not-found' | 'conflict' | 'server-error' | 'no-identity' | 'unclassified';

/**
 * Reduce a failed GitHub call's text to a fixed category. The text is untrusted and never stored.
 * `timedOut` is the runner's own kill flag (the command ran past its timeout).
 */
export function classifyGitHubFailure(text: unknown, opts: { timedOut?: boolean; status?: number | null } = {}): GitHubFailureCategory {
  if (opts.timedOut) return 'network-timeout';
  const t = typeof text === 'string' ? text : '';
  const statusMatch = /\bHTTP\s+(\d{3})\b/i.exec(t);
  const status = typeof opts.status === 'number' ? opts.status : statusMatch ? Number(statusMatch[1]) : null;
  if (/rate.?limit|secondary rate|abuse detection/i.test(t) || status === 429) return 'rate-limited';
  if (/\b(ETIMEDOUT|ESOCKETTIMEDOUT)\b|timed? ?out|deadline exceeded|TLS handshake timeout/i.test(t)) return 'network-timeout';
  if (/\b(ECONNREFUSED|ECONNRESET|EAI_AGAIN|ENOTFOUND|ENETUNREACH|EHOSTUNREACH|EPIPE)\b|connection (refused|reset)|could not resolve host|no such host|network is unreachable/i.test(t)) return 'network-refused';
  if (/no explicit GitHub identity|github-auth-unavailable|github-cli-unavailable/i.test(t)) return 'no-identity';
  if (status === 401 || status === 403 || /bad credentials|requires authentication|must have (admin|push) access|resource not accessible/i.test(t)) return 'auth-refused';
  if (status === 404 || /could not resolve to a|not found/i.test(t)) return 'not-found';
  if (status === 409 || status === 422 || /conflict|not mergeable|base branch was modified|head branch was modified/i.test(t)) return 'conflict';
  if (status !== null && status >= 500) return 'server-error';
  return 'unclassified';
}

/** A short, bounded label for a `gh` call: no numbers, hashes, owners or query strings. */
export function githubCallLabel(args: readonly string[]): string {
  const words = args.filter((a) => typeof a === 'string' && !a.startsWith('-'));
  let label: string;
  if (words[0] === 'api') {
    // The path is the word with a slash, else a bare route word (`graphql`, `user`); a method value
    // such as POST is not it. A file path under contents/ can carry change-controlled text, so it
    // collapses to `contents`.
    const raw = words.slice(1).find((w) => w.includes('/'))
      ?? words.slice(1).find((w) => /^[a-z_]+$/.test(w)) ?? '';
    const p = raw.split('?')[0]
      .replace(/^repos\/[^/]+\/[^/]+\/?/, '')
      .replace(/^(contents)\/.*$/, '$1')
      .replace(/\b(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}\b/gi, ':sha')
      .replace(/\b\d+\b/g, ':n');
    label = `api ${p || 'repo'}`;
  } else {
    label = words.slice(0, 2).join(' ');
  }
  return label.replace(/\b\d+\b/g, ':n').slice(0, 80) || 'gh';
}

export interface GitHubReadJournalSeams {
  now(): number;
  audit(event: Record<string, unknown>): void;
}

const MAX_CALLS = 64;

/** True for the failure counts that get a line: 1, 2, 3, then each power of two. */
function loggedAttempt(n: number): boolean {
  return n <= 3 || (n & (n - 1)) === 0;
}

export class GitHubReadJournal {
  private readonly streaks = new Map<string, { failures: number; firstFailedAt: number }>();
  private recoveredAt: number | null = null;

  constructor(private readonly source: string, private readonly seams: GitHubReadJournalSeams) {}

  failed(call: string, category: GitHubFailureCategory, elapsedMs: number): void {
    let s = this.streaks.get(call);
    if (!s) {
      if (this.streaks.size >= MAX_CALLS) {
        const oldest = this.streaks.keys().next().value;
        if (oldest !== undefined) this.streaks.delete(oldest);
      }
      s = { failures: 0, firstFailedAt: this.seams.now() };
      this.streaks.set(call, s);
    }
    s.failures += 1;
    if (!loggedAttempt(s.failures)) return;
    this.write({ event: 'github-call-failed', source: this.source, call, category, elapsedMs: Math.max(0, Math.round(elapsedMs)), attempt: s.failures });
  }

  succeeded(call: string, elapsedMs: number): void {
    const s = this.streaks.get(call);
    if (!s) return;
    this.streaks.delete(call);
    const now = this.seams.now();
    this.recoveredAt = now;
    this.write({ event: 'github-call-recovered', source: this.source, call, failures: s.failures,
      failingForMs: Math.max(0, now - s.firstFailedAt), elapsedMs: Math.max(0, Math.round(elapsedMs)) });
  }

  /** When a read last worked again after failing (any call), or null. */
  lastRecoveredAt(): number | null {
    return this.recoveredAt;
  }

  private write(event: Record<string, unknown>): void {
    try { this.seams.audit(event); } catch { /* @silent-fallback-ok: the journal line is record only; a failed write never changes the read's answer */ }
  }
}

/** Wrap an arg-array `gh` runner that answers `{ code, stdout, stderr, timedOut? }`: same answer, plus the journal line. */
export function journaledGhExec<R extends { code: number; stdout: string; stderr: string; timedOut?: true }>(
  exec: (args: string[]) => Promise<R>, journal: GitHubReadJournal, now: () => number,
): (args: string[]) => Promise<R> {
  return async (args) => {
    const call = githubCallLabel(args);
    const started = now();
    let r: R;
    try {
      r = await exec(args);
    } catch (e) {
      journal.failed(call, classifyGitHubFailure(String((e as Error)?.message ?? e)), now() - started);
      throw e;
    }
    if (r.code === 0) journal.succeeded(call, now() - started);
    else journal.failed(call, classifyGitHubFailure(r.stderr, { timedOut: r.timedOut === true }), now() - started);
    return r;
  };
}

/** Wrap a `gh` runner that answers `{ ok: true, stdout } | { ok: false, status, stderr, timedOut? }`: same answer, plus the journal line. */
export function journaledGhRunner<R extends { ok: true; stdout: string } | { ok: false; status: number | null; stderr: string; timedOut?: true }>(
  gh: (args: string[], opts?: { timeoutMs?: number }) => Promise<R>, journal: GitHubReadJournal, now: () => number,
): (args: string[], opts?: { timeoutMs?: number }) => Promise<R> {
  return async (args, opts) => {
    const call = githubCallLabel(args);
    const started = now();
    let r: R;
    try {
      // The caller's options (a re-read's shorter time limit) reach the runner unchanged (2026-12-18).
      r = await (opts === undefined ? gh(args) : gh(args, opts));
    } catch (e) {
      journal.failed(call, classifyGitHubFailure(String((e as Error)?.message ?? e)), now() - started);
      throw e;
    }
    const f = r as { ok: boolean; status?: number | null; stderr?: string; timedOut?: true };
    if (f.ok) journal.succeeded(call, now() - started);
    else journal.failed(call, classifyGitHubFailure(f.stderr, { timedOut: f.timedOut === true, status: f.status ?? null }), now() - started);
    return r;
  };
}
