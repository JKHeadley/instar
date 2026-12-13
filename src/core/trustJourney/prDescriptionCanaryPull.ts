/**
 * How the serving agent reads the test agent's canary (docs/specs/pr-description-route.md section 6, "How the serving agent reads the
 * canary").
 *
 * The daily end-to-end canary runs on a fixture test agent, never on the serving agent, so its `pr-description-canary` records live in
 * the test agent's journal. The serving agent PULLS the latest result over loopback HTTP from a fixture source named in config:
 *
 *   trustJourney.prDescriptionCanarySource = { host: '127.0.0.1' | '::1', port: <the fixture's port>, tokenSecret: '<secret name>' }
 *
 * `tokenSecret` is the NAME of a secret in the serving agent's vault holding the test agent's bearer token. The token value is never in
 * config, never in a record, never in a log line and never in an error text (`maskToken`). A `token` key in the source is
 * refused outright, so the value cannot be pasted into config by mistake.
 *
 * Readiness is a health signal, not authority: during a lapse the shell guard keeps refusing raw edits and the readiness
 * degradation is raised either way, so a forged "ready" opens nothing. That is why a loopback pull with a bearer token is
 * enough. Only a literal loopback source is accepted, IPv4 127.0.0.1 or IPv6 ::1 (no hostname, no other address, no
 * redirects); the same-machine requirement is what matters, not the address family. A missing, refused, unreachable or
 * malformed source means not ready, with the existing degradation.
 *
 * Brakes (round 6): a failed pull is not repeated at the pass cadence. After a failure the next contact waits
 * canaryPullBackoffStartMs, doubling per consecutive failure to canaryPullBackoffCapMs; after canaryPullBreakerFailures
 * consecutive failures the breaker opens for canaryPullBreakerOpenMs, and then one half-open pull decides (a success
 * closes it, a failure reopens it). While waiting, the pass contacts nothing and readiness reports `source-backing-off`.
 * All four numbers are tunables with bounded overrides (prDescriptionTuning).
 *
 * Multi-machine (decision 11, K): the source may name a `machineId`. Absent, or naming this machine, means the local
 * loopback read above. The serving agent's server on the fixture's own machine, holder or standby, pulls over loopback on its own
 * timer and writes the pull record with `machine` = that machine (the journal's origin is that machine too). Trust records
 * replicate from any machine: the replicated record emitter has no holder check, and only the dispatch resolution and the
 * baseline claim are lease-fenced, so a standby may write this record kind. Readiness on any holder reads it. A server
 * whose source names another machine does not read across machines (no authenticated cross-machine read of another
 * agent's canary exists); it relies on that machine's replicated records.
 *
 * Each newly seen run is recorded once in the serving agent's trust journal as a `pr-description-canary-pull` record (keyed by source
 * and run id, so a repeat pull writes nothing), with its source, its machine and the pull time. Readiness reads those
 * records, and judges staleness on the run's own time, not the pull time. No self-action: one GET per repository per pull
 * pass (every 15 minutes by default, on each machine with a local source), and a record only for a run the test agent has
 * not reported before, which its own daily cap bounds.
 */
import { tuned, PR_DESCRIPTION_TUNING_DEFAULTS } from './prDescriptionTuning.js';
import { foldableCanary, repoKeySegment, type PrDescriptionCanaryPullRecord, type PrDescriptionCanaryRecord, type TrustJourneyStore } from './TrustJourneyStore.js';

/** The pull's own deadline, inside the readiness check's 15-minute cadence and well under any request limit. */
export const CANARY_PULL_TIMEOUT_MS = PR_DESCRIPTION_TUNING_DEFAULTS.canaryPullTimeoutMs;
/** Largest status body read (one record and its repository fit in far less). */
export const CANARY_PULL_MAX_BYTES = PR_DESCRIPTION_TUNING_DEFAULTS.canaryPullMaxBytes;
/** The default host when a source names none. */
export const CANARY_SOURCE_HOST = '127.0.0.1';
/** The only hosts a source may name: literal loopback, IPv4 or IPv6. */
export const CANARY_SOURCE_HOSTS = ['127.0.0.1', '::1'] as const;
export type CanarySourceHost = typeof CANARY_SOURCE_HOSTS[number];

export interface CanarySource { host: CanarySourceHost; port: number; tokenSecret: string; machineId?: string }

export type CanaryPullFailure =
  | 'no-canary-source' | 'source-not-loopback' | 'source-malformed' | 'source-token-value-in-config' | 'source-token-missing'
  | 'source-unreachable' | 'source-refused' | 'source-body-malformed' | 'source-has-no-run' | 'source-on-another-machine' | 'source-backing-off';

const SECRET_NAME = /^[A-Za-z0-9_.-]{1,100}$/;

/** Reads the configured source. Strict: unknown keys, a token value, or any host but 127.0.0.1 or ::1 are refused. Pure. */
export function parseCanarySource(raw: unknown): { ok: true; source: CanarySource } | { ok: false; reason: CanaryPullFailure } {
  if (raw === undefined || raw === null) return { ok: false, reason: 'no-canary-source' };
  if (typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, reason: 'source-malformed' };
  const r = raw as Record<string, unknown>;
  if ('token' in r || 'authToken' in r || 'bearer' in r) return { ok: false, reason: 'source-token-value-in-config' };
  if ('url' in r || ('host' in r && !(CANARY_SOURCE_HOSTS as readonly unknown[]).includes(r.host))) return { ok: false, reason: 'source-not-loopback' };
  if (Object.keys(r).some((k) => !['host', 'port', 'tokenSecret', 'machineId'].includes(k))) return { ok: false, reason: 'source-malformed' };
  if (r.machineId !== undefined && !(typeof r.machineId === 'string' && /^[A-Za-z0-9_.:-]{1,200}$/.test(r.machineId))) return { ok: false, reason: 'source-malformed' };
  if (!(typeof r.port === 'number' && Number.isSafeInteger(r.port) && r.port >= 1 && r.port <= 65_535)) return { ok: false, reason: 'source-malformed' };
  if (typeof r.tokenSecret !== 'string' || !SECRET_NAME.test(r.tokenSecret)) return { ok: false, reason: 'source-malformed' };
  const host: CanarySourceHost = r.host === '::1' ? '::1' : CANARY_SOURCE_HOST;
  return { ok: true, source: { host, port: r.port, tokenSecret: r.tokenSecret, ...(typeof r.machineId === 'string' ? { machineId: r.machineId } : {}) } };
}

/** `127.0.0.1:<port>` or `[::1]:<port>`: how a source is named in URLs, records and logs (never with its token). */
export const sourceLabel = (s: CanarySource): string => `${s.host === '::1' ? '[::1]' : s.host}:${s.port}`;

/** One source's pull brakes (round 6), per repository. */
export interface CanaryPullBrake { failures: number; nextAtMs: number; openUntilMs: number | null }
export const CLOSED_PULL_BRAKE: CanaryPullBrake = { failures: 0, nextAtMs: 0, openUntilMs: null };

/** May the pass contact the source now? Pure. A half-open contact is allowed once the open period has passed. */
export function canaryPullGate(b: CanaryPullBrake, nowMs: number): { allowed: true; halfOpen: boolean } | { allowed: false; untilMs: number } {
  if (b.openUntilMs !== null) return nowMs >= b.openUntilMs ? { allowed: true, halfOpen: true } : { allowed: false, untilMs: b.openUntilMs };
  return nowMs >= b.nextAtMs ? { allowed: true, halfOpen: false } : { allowed: false, untilMs: b.nextAtMs };
}

/** The brake after a contact's outcome. Pure. Backoff doubles from its start to its cap; enough failures open the breaker. */
export function canaryPullBrakeAfter(b: CanaryPullBrake, ok: boolean, nowMs: number): CanaryPullBrake {
  if (ok) return CLOSED_PULL_BRAKE;
  const failures = b.failures + 1;
  if (b.openUntilMs !== null || failures >= tuned('canaryPullBreakerFailures')) return { failures, nextAtMs: nowMs + tuned('canaryPullBreakerOpenMs'), openUntilMs: nowMs + tuned('canaryPullBreakerOpenMs') };
  const wait = Math.min(tuned('canaryPullBackoffCapMs'), tuned('canaryPullBackoffStartMs') * 2 ** Math.min(failures - 1, 30));
  return { failures, nextAtMs: nowMs + wait, openUntilMs: null };
}

/** Replaces every occurrence of the token in a text (an error message, a body excerpt) before it is logged. Pure. */
export function maskToken(text: string, token: string | null): string {
  return token && token.length >= 4 ? text.split(token).join('[token]') : text;
}

/**
 * Checks the canary-status body the test agent served: `{repository, latest}` with `latest` a well-formed canary record
 * for the asked repository, or null. Unknown top-level keys are refused. Pure.
 */
export function parseCanaryStatusBody(body: unknown, repository: string): { ok: true; latest: PrDescriptionCanaryRecord | null } | { ok: false; reason: 'source-body-malformed' } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, reason: 'source-body-malformed' };
  const b = body as Record<string, unknown>;
  if (Object.keys(b).some((k) => !['repository', 'latest'].includes(k))) return { ok: false, reason: 'source-body-malformed' };
  if (typeof b.repository !== 'string' || b.repository.toLowerCase() !== repository.toLowerCase()) return { ok: false, reason: 'source-body-malformed' };
  if (b.latest === null) return { ok: true, latest: null };
  const l = b.latest as Partial<PrDescriptionCanaryRecord>;
  if (!l || typeof l !== 'object' || !foldableCanary(l) || l.repository.toLowerCase() !== repository.toLowerCase()) return { ok: false, reason: 'source-body-malformed' };
  return { ok: true, latest: { runId: l.runId, repository: l.repository, prNumber: l.prNumber, result: l.result, steps: [...l.steps], ...(l.failedStep ? { failedStep: l.failedStep } : {}), ...(l.approvalId ? { approvalId: l.approvalId } : {}), at: l.at } };
}

export interface PrDescriptionCanaryPullDeps {
  store: TrustJourneyStore;
  /** The raw `trustJourney.prDescriptionCanarySource` value, read live. */
  source: () => unknown;
  /** Reads a secret from the serving agent's vault by name, or null. */
  resolveSecret: (name: string) => string | null;
  /** This machine's id. A source naming another machine is refused (decision 11); absent means every named machine is another. */
  selfMachineId?: () => string | null;
  fetchImpl?: typeof fetch;
  now?: () => number;
  log?: (event: string, detail: Record<string, unknown>) => void;
}

/** Plain sentences for the readiness reasons, one per failure. */
const SENTENCE: Record<CanaryPullFailure, (repo: string) => string> = {
  'no-canary-source': (repo) => `no test agent canary source is configured, so the end-to-end canary for ${repo} cannot be read`,
  'source-not-loopback': (repo) => `the test agent canary source is not a loopback address (127.0.0.1 or ::1), so it is refused and the canary for ${repo} cannot be read`,
  'source-backing-off': (repo) => `the test agent canary source failed recently, so this agent is waiting before asking it again, and the canary for ${repo} cannot be read yet`,
  'source-malformed': (repo) => `the test agent canary source setting is malformed, so the canary for ${repo} cannot be read`,
  'source-token-value-in-config': (repo) => `the test agent canary source setting holds a token value instead of a secret name, so it is refused and the canary for ${repo} cannot be read`,
  'source-token-missing': (repo) => `the secret named for the test agent canary source is not in this agent's vault, so the canary for ${repo} cannot be read`,
  'source-unreachable': (repo) => `the test agent canary source did not answer, so the canary for ${repo} cannot be read`,
  'source-refused': (repo) => `the test agent canary source refused the request, so the canary for ${repo} cannot be read`,
  'source-body-malformed': (repo) => `the test agent canary source answered with something that is not a canary result for ${repo}`,
  'source-has-no-run': (repo) => `the test agent has no end-to-end canary run for ${repo}`,
  'source-on-another-machine': (repo) => `the test agent canary source names another machine, and that machine's own server has not recorded a canary result for ${repo} yet`,
};

export class PrDescriptionCanaryPull {
  private readonly now: () => number;
  /** Per source and repository: the pull brakes (round 6). In memory: a restart starts closed, which costs one contact. */
  private readonly brakes = new Map<string, CanaryPullBrake>();
  constructor(private readonly d: PrDescriptionCanaryPullDeps) { this.now = d.now ?? (() => Date.now()); }

  /** The current brake for a source and repository (read by tests and the readiness basis). */
  brake(source: CanarySource, repository: string): CanaryPullBrake { return this.brakes.get(`${sourceLabel(source)}|${repository.toLowerCase()}`) ?? CLOSED_PULL_BRAKE; }

  /**
   * Pulls the test agent's latest canary result for one repository, records it if it is a run not yet recorded from this
   * source, and says whether the pull worked. Never throws; never logs or returns the token.
   */
  async pull(repository: string): Promise<{ ok: true } | { ok: false; reason: CanaryPullFailure; sentence: string }> {
    const fail = (reason: CanaryPullFailure) => ({ ok: false as const, reason, sentence: SENTENCE[reason](repository) });
    const parsed = parseCanarySource(this.d.source());
    if (!parsed.ok) return fail(parsed.reason);
    const source = parsed.source;
    if (source.machineId !== undefined && source.machineId !== (this.d.selfMachineId?.() ?? null)) return fail('source-on-another-machine');
    let token: string | null = null;
    try { token = this.d.resolveSecret(source.tokenSecret); } catch { token = null; } // @silent-fallback-ok: an unreadable vault is reported as source-token-missing
    if (!token) return fail('source-token-missing');
    // Brakes: a source that failed recently is not contacted until its backoff or open breaker allows it.
    const brakeKey = `${sourceLabel(source)}|${repository.toLowerCase()}`;
    const gate = canaryPullGate(this.brakes.get(brakeKey) ?? CLOSED_PULL_BRAKE, this.now());
    if (!gate.allowed) return fail('source-backing-off');
    const result = await this.contact(source, token, repository);
    const next = canaryPullBrakeAfter(this.brakes.get(brakeKey) ?? CLOSED_PULL_BRAKE, result.ok || result.reason === 'source-has-no-run', this.now());
    if (next.openUntilMs !== null && (this.brakes.get(brakeKey)?.openUntilMs ?? null) === null) this.d.log?.('pr-description-canary-pull-breaker-open', { source: sourceLabel(source), repository, failures: next.failures });
    if (next.failures === 0) this.brakes.delete(brakeKey); else this.brakes.set(brakeKey, next);
    return result;
  }

  /** One contact with the source. Never throws; never logs or returns the token. */
  private async contact(source: CanarySource, token: string, repository: string): Promise<{ ok: true } | { ok: false; reason: CanaryPullFailure; sentence: string }> {
    const fail = (reason: CanaryPullFailure) => ({ ok: false as const, reason, sentence: SENTENCE[reason](repository) });
    const url = `http://${sourceLabel(source)}/github/pr-description/canary/status?repo=${encodeURIComponent(repository)}`;
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), tuned('canaryPullTimeoutMs'));
    let body: unknown;
    try {
      const res = await (this.d.fetchImpl ?? fetch)(url, { signal: ac.signal, redirect: 'manual', headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
      if (!res.ok) { this.d.log?.('pr-description-canary-pull-refused', { source: sourceLabel(source), status: res.status }); return fail('source-refused'); }
      const text = await res.text();
      if (text.length > tuned('canaryPullMaxBytes')) return fail('source-body-malformed');
      try { body = JSON.parse(text); } catch { return fail('source-body-malformed'); } // @silent-fallback-ok: a non-JSON body is reported as malformed
    } catch (err) {
      // @silent-fallback-ok: an unreachable source is reported as not ready; the logged text has the token masked
      this.d.log?.('pr-description-canary-pull-unreachable', { source: sourceLabel(source), error: maskToken(err instanceof Error ? err.message : String(err), token) });
      return fail('source-unreachable');
    } finally {
      clearTimeout(timer);
    }
    const status = parseCanaryStatusBody(body, repository);
    if (!status.ok) return fail(status.reason);
    if (!status.latest) return fail('source-has-no-run');
    const l = status.latest;
    const label = sourceLabel(source);
    const machine = this.d.selfMachineId?.() ?? 'self';
    const rec: PrDescriptionCanaryPullRecord = {
      repository: l.repository, prNumber: l.prNumber, runId: l.runId, result: l.result, steps: l.steps,
      ...(l.failedStep ? { failedStep: l.failedStep } : {}), runAt: l.at, source: label, machine, at: new Date(this.now()).toISOString(),
    };
    const key = `tj:pr-description-canary-pull:${repoKeySegment(l.repository)}:${machine}:${label}:${l.runId}`;
    if (!this.d.store.canaryPullRecords(repository).some((p) => p.source === label && p.runId === l.runId && (p.machine ?? machine) === machine)) {
      const w = await this.d.store.write('pr-description-canary-pull', rec as unknown as Record<string, unknown>, key);
      if (!w.ok) this.d.log?.('pr-description-canary-pull-not-recorded', { source: label, runId: l.runId });
    }
    return { ok: true };
  }

  /** Whether a configured source is read on this machine (absent machineId, or this machine's id). */
  private localSource(): CanarySource | null {
    const parsed = parseCanarySource(this.d.source());
    if (!parsed.ok) return null;
    return parsed.source.machineId === undefined || parsed.source.machineId === (this.d.selfMachineId?.() ?? null) ? parsed.source : null;
  }

  /**
   * K: one pull pass on this machine, holder or standby, for each repository, when the source is local. The records it
   * writes replicate, so readiness on whichever machine holds the lease reads them. Never throws.
   */
  async pullAll(repositories: readonly string[]): Promise<void> {
    if (!this.localSource()) return;
    for (const r of repositories) await this.pull(r);
  }

  /**
   * Readiness's view of the pull (K): with a local source, a fresh pull; without one, success when another machine's
   * replicated pull record exists for the repository, else the configured source's reason.
   */
  async pullForReadiness(repository: string): Promise<{ ok: true } | { ok: false; reason: CanaryPullFailure; sentence: string }> {
    if (this.localSource()) return this.pull(repository);
    const self = this.d.selfMachineId?.() ?? null;
    if (this.d.store.canaryPullRecords(repository).some((p) => !!p.machine && p.machine !== self)) return { ok: true };
    const parsed = parseCanarySource(this.d.source());
    const reason: CanaryPullFailure = parsed.ok ? 'source-on-another-machine' : parsed.reason;
    return { ok: false, reason, sentence: SENTENCE[reason](repository) };
  }

  /**
   * The pulled runs for one repository as canary records for `canaryReadiness`, in run order, each dated by its run time:
   * those this machine pulled from its local source, and those another machine's server pulled from its own loopback
   * source and replicated here (K).
   */
  records(repository: string): PrDescriptionCanaryRecord[] {
    const local = this.localSource();
    const label = local ? sourceLabel(local) : null;
    const self = this.d.selfMachineId?.() ?? null;
    return this.d.store.canaryPullRecords(repository).filter((p) => (p.machine && p.machine !== self) || (label !== null && p.source === label && (!p.machine || p.machine === self)))
      .map((p) => ({ runId: p.runId, repository: p.repository, prNumber: p.prNumber, result: p.result, steps: [...p.steps], ...(p.failedStep ? { failedStep: p.failedStep } : {}), at: p.runAt }))
      .sort((a, b) => a.at.localeCompare(b.at));
  }
}
