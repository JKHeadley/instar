/**
 * The Antigravity quota reader (antigravity parity; spec §6.2; round-6 D6).
 *
 * For EVERY `antigravity-cli` account in the pool (N accounts, none hard-coded) it:
 *   1. resolves that account's own browser profile from the Playwright profile
 *      registry by identity (`google` service, exact email match — a service-only
 *      fallback could name another person's profile, so it is refused);
 *   2. opens Antigravity's "Models & Usage" settings page in that profile and takes
 *      the page's visible text;
 *   3. parses it with `usagePage.ts` (which rejects a page naming any other account)
 *      and writes the snapshot to the pool row with source `antigravity-usage-page`.
 *
 * A failed read never writes: the last good reading stays, and its age shows it is
 * old (unmeasurable stays unmeasurable, never 0 or 100). Nothing here touches agy's
 * OAuth token (Google terms clause 6): the page is the operator's own settings page
 * in their own signed-in browser.
 *
 * The production page port drives a NORMAL Chrome through the installed
 * normal-Chrome scripts (`.instar/scripts/browser/`), never a debugging port: a
 * Google sign-in profile refuses CDP automation (SigninProfileGuard), and the
 * normal-Chrome path is the sanctioned way to read a signed-in page.
 *
 * Round-6 D6 / round-7 D35, D36 brakes (the same for the timer and an on-demand read):
 *   - runs only when enabledFrameworks includes antigravity-cli (server wiring);
 *   - one reader per account across machines (D35): among live machines that hold the
 *     account's browser profile AND run the reader, the lowest id reads every 45 minutes;
 *     the next-lowest reads only once the newest fresh, successful, non-suspect reading
 *     is over 60 minutes old (cadence 45 + pull 10 + slack 5, under the 90-minute
 *     freshness), the one after it 15 minutes later still, and so on — on a failure the
 *     next machine in line takes over, never all of them at once. Every machine checks
 *     the reading's age every 10 minutes;
 *   - an on-demand read (D36) joins a read already in flight, and returns a reading
 *     under 10 minutes old instead of reading again; accounts are read one at a time
 *     per machine, and a read that launched a browser closes that browser;
 *   - the profile mutex (`state/browser-profile-locks/<profile>.lock/`) is taken for the
 *     read; contention is a `busy` tick, never a fault;
 *   - in an already-open browser a NEW tab is opened and only that tab is closed;
 *   - one 60-second budget (AbortSignal) per account;
 *   - the page is parsed only once both window labels carry values; a plan line that
 *     differs from the account's recorded plan makes every window unknown.
 */
/*
 * RULE 3.1 RATIONALE (JSON.parse of the browser helper's Models & Usage page text, and of the reader lock's owner file):
 * - Criticality: High: it feeds quota placement and the wall.
 * - Frequency: about hourly per account (45 min cadence floor).
 * - Stability: Unstable: the settings page is a private surface.
 * - Fallback: a parse failure is an error reading and writes no snapshot; the page parser refuses a page naming another account; the CLI /usage cross-check and the D117 no-spend floor stay in force.
 * - Verdict: deterministic + captured-page fixtures; unknown stays unknown.
 */

import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { AccountQuotaSnapshot, SubscriptionAccount } from '../../../core/SubscriptionPool.js';
import { SafeFsExecutor } from '../../../core/SafeFsExecutor.js';
import { antigravityReadingToSnapshot, antigravityUsagePageReady, parseAntigravityUsagePage, withPlanCheck } from './usagePage.js';
import { AGY_POOL_FRAMEWORK, ANTIGRAVITY_READING_SOURCES, type AgyPeerAccountState } from './quotaFailover.js';

/** A snapshot carrying at least one window value (an all-unknown plan-mismatch write is not a good reading). */
function snapshotHasValues(snap: AccountQuotaSnapshot): boolean {
  const groups = (snap as { groups?: Record<string, { fiveHour?: { utilizationPct?: unknown } | null; sevenDay?: { utilizationPct?: unknown } | null } | null> }).groups;
  if (!groups) return false;
  return Object.values(groups).some((g) => !!g && (typeof g.fiveHour?.utilizationPct === 'number' || typeof g.sevenDay?.utilizationPct === 'number'));
}

export const ANTIGRAVITY_USAGE_URL = 'https://antigravity.google.com/remote?settingsOpen=true&settingsScreen=Models';
export const ANTIGRAVITY_USAGE_ORIGIN = 'https://antigravity.google.com';
/**
 * Every 45 minutes (round-6 D6). Basis: the 90-minute freshness window admission uses;
 * two chances to read inside every window. On-demand reads run under the same brakes.
 */
export const ANTIGRAVITY_QUOTA_READ_INTERVAL_MS = 45 * 60_000;
/** D35: a machine second in line reads once the newest good reading is older than this. */
export const ANTIGRAVITY_REPLICATED_READING_FRESH_MS = 60 * 60_000;
/** D35: each further machine in line waits this much longer (one pull + slack). */
export const ANTIGRAVITY_READER_FAILOVER_STEP_MS = 15 * 60_000;
/** D35: every machine checks the reading's age this often. */
export const ANTIGRAVITY_READER_CHECK_MS = 10 * 60_000;
/** D36: an on-demand read returns a reading younger than this instead of reading again. */
export const ANTIGRAVITY_ON_DEMAND_FRESH_MS = 10 * 60_000;
/** D6: one budget per account for the whole page read. */
export const ANTIGRAVITY_READ_BUDGET_MS = 60_000;
/** A peer state older than this is not a live holder. */
const LIVE_PEER_MAX_AGE_MS = 30 * 60_000;
/** Consecutive failed reads of one account before ONE Attention item is raised (spec §6.2). */
export const ANTIGRAVITY_QUOTA_ATTENTION_AFTER = 3;

/* @self-action-controller: agy-quota-reader-read */
/* @self-action-controller: agy-sign-in-hand-off */
/** Pure (self-action brake): how old the newest reading attempt may get before a machine at
 * this place in line reads the account (the elected reader every 45 min; the others later). */
export function antigravityReadDueAfterMs(rank: number): number {
  return rank === 0
    ? ANTIGRAVITY_QUOTA_READ_INTERVAL_MS
    : ANTIGRAVITY_REPLICATED_READING_FRESH_MS + (rank - 1) * ANTIGRAVITY_READER_FAILOVER_STEP_MS;
}

/** The signed-out → sign-in hand-off backoff ceiling (one helper per profile at a time). */
export const AGY_SIGN_IN_HANDOFF_MAX_BACKOFF_MS = 24 * 3_600_000;

/** Pure (self-action brake): the next hand-off time after `failures` failed hand-offs: 1 h, 2 h, 4 h … 24 h; 0 after a success. */
export function agySignInHandOffNextAtMs(failures: number, nowMs: number): number {
  return failures > 0 ? nowMs + Math.min(AGY_SIGN_IN_HANDOFF_MAX_BACKOFF_MS, 2 ** (failures - 1) * 3_600_000) : 0;
}
/** The Attention dedupe key for an account's unreadable quota page. */
export const antigravityQuotaAttentionKey = (accountId: string): string => `antigravity-quota:${accountId}`;
/** The only hosts the reader reads from or hands off on (spec §6.2 step 3). */
export const ANTIGRAVITY_ALLOWED_HOSTS: readonly string[] = ['antigravity.google.com', 'accounts.google.com'];

/** Which allowed host an origin/URL is on, or 'other'. */
export function classifyAntigravityHost(originOrUrl: string): 'antigravity' | 'sign-in' | 'other' {
  let host = '';
  try { host = new URL(originOrUrl).hostname.toLowerCase(); } catch { return 'other'; }
  if (host === 'antigravity.google.com') return 'antigravity';
  if (host === 'accounts.google.com') return 'sign-in';
  return 'other';
}

export type AntigravityReadFailure =
  | 'no-email'
  | 'no-profile'
  | 'profile-dir-missing'
  | 'browser-unavailable'
  | 'browser-failed'
  | 'signed-out'
  | 'wrong-site'
  | 'wrong-identity'
  | 'ambiguous-identity'
  | 'not-usage-page'
  | 'incomplete'
  | 'plan-changed'
  | 'busy'
  | 'other-machine-reads'
  | 'write-failed';

export type AntigravityReadResult =
  | { accountId: string; ok: true; measuredAt: string; snapshot: AccountQuotaSnapshot }
  | { accountId: string; ok: false; reason: AntigravityReadFailure; detail?: string; at: string };

/** The registry's selector shape (PlaywrightProfileRegistry.resolve). */
export interface ProfileRegistryLike {
  resolve(service: string, identity?: string): {
    profile: { id: string; accounts: Array<{ service: string; identity: string }> } | null;
    ambiguous?: boolean;
    dirExists?: boolean;
  };
}

/**
 * The browser profile that holds `email`'s Google sign-in, by EXACT identity
 * (case-insensitive). A service-only fallback match is refused: it could be another
 * account's browser.
 */
export function resolveAntigravityProfile(
  registry: ProfileRegistryLike,
  email: string,
): { profileId: string } | { error: 'no-profile' | 'profile-dir-missing' } {
  const want = email.trim().toLowerCase();
  const tries = [...new Set([email.trim(), want])];
  for (const identity of tries) {
    const r = registry.resolve('google', identity);
    const p = r.profile;
    if (!p) continue; // none, or a service-only ambiguity: neither names THIS account
    const exact = p.accounts.some((a) => a.service === 'google' && a.identity.trim().toLowerCase() === want);
    if (!exact) continue;
    if (r.dirExists === false) return { error: 'profile-dir-missing' };
    return { profileId: p.id };
  }
  return { error: 'no-profile' };
}

/** Reads one page's visible text in a named browser profile, within `signal`'s budget. */
export interface AntigravityPagePort {
  readPageText(profileId: string, url: string, expectedOrigin: string, signal?: AbortSignal): Promise<string>;
}

/** The profile mutex shared with normal-Chrome work and /subscription-signin (D6). */
export interface BrowserProfileMutex {
  /** The release function, or null when another holder has the profile (a `busy` tick). */
  tryAcquire(profileId: string, purpose: string): (() => void) | null;
}

/**
 * The file-system profile mutex: an atomic `mkdir` of
 * `<stateDir>/state/browser-profile-locks/<profileId>.lock/` with an `owner.json`
 * (pid, purpose, time). A shell script takes the same lock with `mkdir`. A lock whose
 * holder process is gone, or older than `staleMs`, is taken over.
 */
export class FileBrowserProfileMutex implements BrowserProfileMutex {
  private readonly dir: string;
  constructor(stateDir: string, private readonly staleMs = 10 * 60_000, private readonly now: () => number = Date.now) {
    this.dir = path.join(stateDir, 'state', 'browser-profile-locks');
  }

  lockPath(profileId: string): string {
    return path.join(this.dir, `${profileId.replace(/[^a-z0-9-]/gi, '_')}.lock`);
  }

  tryAcquire(profileId: string, purpose: string): (() => void) | null {
    const lock = this.lockPath(profileId);
    try { fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 }); } catch { return null; /* @silent-fallback-ok — no lock folder: treated as busy */ }
    const take = (): boolean => {
      try {
        fs.mkdirSync(lock, { mode: 0o700 });
        fs.writeFileSync(path.join(lock, 'owner.json'), JSON.stringify({ pid: process.pid, purpose, atMs: this.now() }) + '\n', { mode: 0o600 });
        return true;
      } catch {
        return false; // @silent-fallback-ok — EEXIST: someone holds it
      }
    };
    if (!take()) {
      if (!this.isStale(lock)) return null;
      try { SafeFsExecutor.safeRmSync(lock, { recursive: true, force: true, operation: 'antigravity-quota:stale-profile-lock' }); } catch { return null; /* @silent-fallback-ok — busy */ }
      if (!take()) return null;
    }
    let released = false;
    return () => {
      if (released) return;
      released = true;
      try { SafeFsExecutor.safeRmSync(lock, { recursive: true, force: true, operation: 'antigravity-quota:release-profile-lock' }); } catch { /* @silent-fallback-ok — goes stale and is taken over */ }
    };
  }

  private isStale(lock: string): boolean {
    let owner: { pid?: unknown; atMs?: unknown } = {};
    try { owner = JSON.parse(fs.readFileSync(path.join(lock, 'owner.json'), 'utf8')); } catch {
      // A lock folder with no readable owner: stale once the folder itself is old.
      try { return this.now() - fs.statSync(lock).mtimeMs > this.staleMs; } catch { return true; /* @silent-fallback-ok — vanished */ }
    }
    if (typeof owner.atMs === 'number' && this.now() - owner.atMs > this.staleMs) return true;
    if (typeof owner.pid === 'number' && owner.pid !== process.pid) {
      try { process.kill(owner.pid, 0); } catch (err) { return (err as NodeJS.ErrnoException).code === 'ESRCH'; }
    }
    return false;
  }
}

/** A page-port failure the reader can name. */
export class AntigravityPageError extends Error {
  constructor(readonly reason: 'browser-unavailable' | 'browser-failed' | 'signed-out' | 'wrong-site', detail: string) {
    super(detail);
    this.name = 'AntigravityPageError';
  }
}

export interface AntigravityQuotaReaderDeps {
  listAccounts: () => SubscriptionAccount[];
  writeSnapshot: (accountId: string, snapshot: AccountQuotaSnapshot) => void;
  resolveProfile: (email: string) => ReturnType<typeof resolveAntigravityProfile>;
  pages: AntigravityPagePort;
  now?: () => number;
  logger?: { log: (m: string) => void; warn: (m: string) => void };
  /**
   * Raise ONE Attention item (dedupe key `antigravity-quota:<accountId>`) after
   * ANTIGRAVITY_QUOTA_ATTENTION_AFTER consecutive failures. Not raised for an account
   * whose browser profile is simply not on this machine (another machine reads it).
   */
  raiseAttention?: (item: { key: string; accountId: string; title: string; body: string }) => void;
  /** Close it on the next good reading (also the first good reading after a restart; the host closes it only if still open). */
  resolveAttention?: (key: string) => void;
  /**
   * Self-heal for a signed-out page (spec §6.2 (b)): hand the profile to the supervised
   * sign-in procedure. Returns true when a hand-off is (now) pending. At most one hand-off
   * is outstanding per profile; after a failed one the next waits 1 h, 2 h, 4 h ... 24 h.
   */
  handOffSignIn?: (input: { accountId: string; email: string; profileId: string }) => Promise<boolean>;
  /** D6: this machine's id (the one-reader-per-account rule compares ids). */
  selfMachineId?: string | null | (() => string | null);
  /** D6: peer machines' published state of the account (by email), from the 10-minute pull. */
  peerStates?: (email: string) => ReadonlyArray<AgyPeerAccountState>;
  /** D6: the profile mutex; absent ⇒ no mutex (tests). */
  profileMutex?: BrowserProfileMutex;
  /** D6: the account's recorded plan line (e.g. "Google AI Pro"). */
  planStore?: { get(accountId: string): string | null; set(accountId: string, plan: string): void };
  /** D6: per-account budget (default 60 s). */
  budgetMs?: number;
  /** D45: this machine judges the account's reading suspect (the gate's view). */
  isSuspect?: (accountId: string) => boolean;
  /**
   * D63: refresh a suspect reading with the CLI /usage cross-check (helper C's
   * `requestAntigravityCliUsageCheck`). Only the elected reader calls it, at most once per
   * cadence per account (pool-wide, since only one machine is the reader).
   */
  cliUsageCheck?: (accountId: string) => unknown;
  /**
   * D39: after each scheduled check, with whether any reading now shows room — the
   * server retries a deferred review canary (maybeRetryAgyCanary). Never throws into the tick.
   */
  afterTick?: (results: readonly AntigravityReadResult[]) => void;
  /**
   * P9 (round 8): the election source is /capability-registry. When it returns a list (the
   * live machines that run the reader AND hold this account's profile), that list decides
   * the line; null/absent ⇒ the interim source, the peers' quota-route state.
   */
  registryReaders?: (email: string) => readonly string[] | null;
  /** D35: the pool's liveness view (machine ids that are live now). Absent ⇒ a peer state pulled in the last 30 minutes counts as live. */
  liveMachineIds?: () => readonly string[];
}

/** Outcomes that are not a fault on this machine (another machine reads, or the profile is briefly busy). */
const NOT_HERE: ReadonlySet<AntigravityReadFailure> = new Set(['no-profile', 'busy', 'other-machine-reads']);

export class AntigravityQuotaReader {
  private readonly now: () => number;
  private timer: NodeJS.Timeout | null = null;
  private inFlight: Promise<AntigravityReadResult[]> | null = null;
  private readonly last = new Map<string, AntigravityReadResult>();
  private readonly failures = new Map<string, number>();
  private readonly raised = new Set<string>();
  /** Keys already checked closed in this process (an item raised before a restart is closed by the first good read). */
  private readonly clearChecked = new Set<string>();
  private readonly handOff = new Map<string, { pending: boolean; failures: number; nextAtMs: number }>();
  /** A new plan line seen once; recorded when the next read shows it again (self-heal after a real plan change). */
  private readonly planCandidate = new Map<string, string>();

  constructor(private readonly deps: AntigravityQuotaReaderDeps) {
    this.now = deps.now ?? Date.now;
  }

  /** Every antigravity-cli account this pass will read. */
  accounts(): SubscriptionAccount[] {
    return this.deps.listAccounts().filter((a) => a.framework === AGY_POOL_FRAMEWORK && a.status !== 'disabled');
  }

  /** The latest outcome per account (for the route and the Accounts page). */
  lastResults(): AntigravityReadResult[] {
    return [...this.last.values()];
  }

  /** Read every account once, one after another (one browser at a time). Coalesces overlapping calls. */
  readAll(): Promise<AntigravityReadResult[]> {
    return this.pass(false);
  }

  /** The scheduled check (every 10 minutes, D35): read only the accounts that are due here. */
  tick(): Promise<AntigravityReadResult[]> {
    return this.pass(true).then((r) => {
      try { this.deps.afterTick?.(r); } catch { /* @silent-fallback-ok — a retry hook; the next tick calls it again */ }
      return r;
    });
  }

  private pass(onlyDue: boolean): Promise<AntigravityReadResult[]> {
    if (this.inFlight) return this.inFlight;
    const run = (async () => {
      const out: AntigravityReadResult[] = [];
      for (const account of this.accounts()) {
        if (onlyDue && !this.isDue(account)) continue;
        // D63: while the reading is suspect the elected reader refreshes it with CLI
        // /usage (deduped per account), not another page read.
        if (onlyDue && this.anySuspect(account) && this.electionRank(account) === 0) {
          this.requestSuspectCheck(account.id);
          continue;
        }
        out.push(await this.readOne(account));
      }
      return out;
    })();
    this.inFlight = run;
    return run.finally(() => { if (this.inFlight === run) this.inFlight = null; });
  }

  /**
   * D36: an on-demand read. Joins a read already in flight; then, per account, returns a
   * reading under 10 minutes old (from any machine) instead of reading again.
   */
  async readOnDemand(accountId?: string): Promise<AntigravityReadResult[]> {
    if (this.inFlight) {
      try { await this.inFlight; } catch { /* @silent-fallback-ok — the read below retries */ }
    }
    const nowMs = this.now();
    const out: AntigravityReadResult[] = [];
    for (const account of this.accounts().filter((a) => !accountId || a.id === accountId)) {
      const fresh = this.freshestGood(account);
      if (fresh && nowMs - fresh.atMs < ANTIGRAVITY_ON_DEMAND_FRESH_MS) {
        out.push({ accountId: account.id, ok: true, measuredAt: new Date(fresh.atMs).toISOString(), snapshot: fresh.snapshot });
        continue;
      }
      out.push(await this.readOne(account));
    }
    return out;
  }

  /** Whether this machine holds the account's browser profile (published to peers, D6). */
  holdsProfile(account: SubscriptionAccount): boolean {
    const email = (account.email ?? '').trim();
    if (!email) return false;
    try { return !('error' in this.deps.resolveProfile(email)); } catch { return false; /* @silent-fallback-ok — unreadable registry: not held */ }
  }

  private peerStatesFor(account: SubscriptionAccount): ReadonlyArray<AgyPeerAccountState> {
    const email = (account.email ?? '').trim();
    if (!email || !this.deps.peerStates) return [];
    try { return this.deps.peerStates(email); } catch { return []; /* @silent-fallback-ok — local view only */ }
  }

  /**
   * D35: this machine's place in line for the account: 0 = the reader. Candidates are live
   * machines that hold the profile and run the reader (this one included when it holds it).
   */
  electionRank(account: SubscriptionAccount): number {
    const sv = this.deps.selfMachineId;
    let self: string | null = null;
    try { self = (typeof sv === 'function' ? sv() : sv) ?? null; } catch { self = null; /* @silent-fallback-ok — read here */ }
    if (!self) return 0;
    const email = (account.email ?? '').trim();
    let fromRegistry: readonly string[] | null = null;
    try { fromRegistry = email && this.deps.registryReaders ? this.deps.registryReaders(email) : null; } catch { fromRegistry = null; /* @silent-fallback-ok — interim source */ }
    if (fromRegistry) return [...new Set([self, ...fromRegistry])].sort().indexOf(self);
    const nowMs = this.now();
    const ids = new Set<string>([self]);
    let live: ReadonlySet<string> | null = null;
    try { live = this.deps.liveMachineIds ? new Set(this.deps.liveMachineIds()) : null; } catch { live = null; /* @silent-fallback-ok — pull age decides */ }
    for (const s of this.peerStatesFor(account)) {
      if (live ? !live.has(s.machineId) : nowMs - s.fetchedAtMs > LIVE_PEER_MAX_AGE_MS) continue;
      if (s.holdsProfile !== true || s.readerEnabled === false) continue;
      ids.add(s.machineId);
    }
    return [...ids].sort().indexOf(self);
  }

  /** D35/D45: the newest fresh, successful, non-suspect reading of the account, from any machine. */
  freshestGood(account: SubscriptionAccount): { atMs: number; snapshot: AccountQuotaSnapshot } | null {
    let best: { atMs: number; snapshot: AccountQuotaSnapshot } | null = null;
    const consider = (snap: AccountQuotaSnapshot | null | undefined, suspect: boolean) => {
      if (!snap || suspect || !ANTIGRAVITY_READING_SOURCES.includes(snap.source ?? '')) return;
      const t = Date.parse(snap.measuredAt ?? '');
      if (!Number.isFinite(t) || !snapshotHasValues(snap)) return;
      if (!best || t > best.atMs) best = { atMs: t, snapshot: snap };
    };
    let localSuspect = false;
    try { localSuspect = this.deps.isSuspect?.(account.id) === true; } catch { localSuspect = false; /* @silent-fallback-ok */ }
    consider(account.lastQuota, localSuspect);
    for (const s of this.peerStatesFor(account)) consider(s.snapshot, Object.values(s.suspect ?? {}).some(Boolean));
    return best;
  }

  /**
   * D63: the newest successful ATTEMPT (suspect or not), from any machine. The takeover
   * check uses this: a suspect reading still proves the reader is alive.
   */
  newestAttempt(account: SubscriptionAccount): { atMs: number; snapshot: AccountQuotaSnapshot } | null {
    let best: { atMs: number; snapshot: AccountQuotaSnapshot } | null = null;
    const consider = (snap: AccountQuotaSnapshot | null | undefined) => {
      if (!snap || !ANTIGRAVITY_READING_SOURCES.includes(snap.source ?? '')) return;
      const t = Date.parse(snap.measuredAt ?? '');
      if (!Number.isFinite(t) || !snapshotHasValues(snap)) return;
      if (!best || t > best.atMs) best = { atMs: t, snapshot: snap };
    };
    consider(account.lastQuota);
    for (const s of this.peerStatesFor(account)) consider(s.snapshot);
    return best;
  }

  /** Is the account's reading suspect here or on any peer (D45)? */
  anySuspect(account: SubscriptionAccount): boolean {
    let local = false;
    try { local = this.deps.isSuspect?.(account.id) === true; } catch { local = false; /* @silent-fallback-ok */ }
    return local || this.peerStatesFor(account).some((s) => Object.values(s.suspect ?? {}).some(Boolean));
  }

  private readonly suspectCheckAt = new Map<string, number>();

  /**
   * D63/P8: ask for the CLI /usage cross-check of a suspect reading — only on the elected
   * reader, at most once per cadence per account. Returns whether it was asked.
   */
  requestSuspectCheck(accountId: string): boolean {
    const account = this.accounts().find((a) => a.id === accountId);
    if (!account || !this.deps.cliUsageCheck) return false;
    if (this.electionRank(account) !== 0) return false;
    const nowMs = this.now();
    const last = this.suspectCheckAt.get(accountId);
    if (last !== undefined && nowMs - last < ANTIGRAVITY_QUOTA_READ_INTERVAL_MS) return false;
    this.suspectCheckAt.set(accountId, nowMs);
    try {
      void Promise.resolve(this.deps.cliUsageCheck(accountId)).catch((err) => {
        this.deps.logger?.warn(`[antigravity-quota] ${accountId}: CLI usage cross-check failed (${err instanceof Error ? err.message : String(err)})`);
      });
    } catch (err) {
      this.deps.logger?.warn(`[antigravity-quota] ${accountId}: CLI usage cross-check failed (${err instanceof Error ? err.message : String(err)})`);
    }
    return true;
  }

  /** How old the newest good reading may get before this machine reads (by its place in line). */
  private dueAfterMs(rank: number): number {
    return antigravityReadDueAfterMs(rank);
  }

  /** D35: due to read here now (the scheduled check). */
  isDue(account: SubscriptionAccount): boolean {
    const fresh = this.newestAttempt(account);
    if (!fresh) return true;
    return this.now() - fresh.atMs >= this.dueAfterMs(this.electionRank(account));
  }

  /**
   * D35: a machine ahead of this one in line reads this account, and the newest good
   * reading is still inside this machine's waiting time ⇒ skip.
   */
  otherMachineReads(account: SubscriptionAccount): boolean {
    const rank = this.electionRank(account);
    if (rank === 0) return false;
    const fresh = this.newestAttempt(account);
    return fresh !== null && this.now() - fresh.atMs < this.dueAfterMs(rank);
  }

  /** One account at a time per machine (D36): every read goes through this chain. */
  private chain: Promise<unknown> = Promise.resolve();

  readOne(account: SubscriptionAccount): Promise<AntigravityReadResult> {
    const run = this.chain.then(() => this.readOneNow(account));
    this.chain = run.catch(() => undefined);
    return run;
  }

  private async readOneNow(account: SubscriptionAccount): Promise<AntigravityReadResult> {
    if (this.otherMachineReads(account)) {
      // Not a read and not a fault: a machine ahead in line reads this account.
      const skipped: AntigravityReadResult = { accountId: account.id, ok: false, reason: 'other-machine-reads', at: new Date(this.now()).toISOString() };
      this.deps.logger?.log(`[antigravity-quota] ${account.id}: another machine reads this account; skipped`);
      return skipped;
    }
    let result = await this.readOneInner(account);
    if (!result.ok && result.reason === 'signed-out') result = await this.trySignInHandOff(account, result);
    this.last.set(account.id, result);
    this.trackAttention(account, result);
    if (result.ok) this.deps.logger?.log(`[antigravity-quota] ${account.id}: read at ${result.measuredAt}`);
    else this.deps.logger?.warn(`[antigravity-quota] ${account.id}: not read (${result.reason}${result.detail ? `: ${result.detail}` : ''}); last reading kept`);
    return result;
  }

  /** Consecutive-failure count per account (for diagnostics and tests). */
  consecutiveFailures(accountId: string): number {
    return this.failures.get(accountId) ?? 0;
  }

  private trackAttention(account: SubscriptionAccount, result: AntigravityReadResult): void {
    const key = antigravityQuotaAttentionKey(account.id);
    if (result.ok) {
      this.failures.set(account.id, 0);
      const wasRaised = this.raised.delete(key);
      if (wasRaised || !this.clearChecked.has(key)) {
        this.clearChecked.add(key);
        try { this.deps.resolveAttention?.(key); } catch { /* @silent-fallback-ok — closing is best-effort; a stale item says how old its cause is */ }
      }
      return;
    }
    if (NOT_HERE.has(result.reason)) return;
    const n = (this.failures.get(account.id) ?? 0) + 1;
    this.failures.set(account.id, n);
    if (n < ANTIGRAVITY_QUOTA_ATTENTION_AFTER || this.raised.has(key)) return;
    this.raised.add(key);
    this.clearChecked.delete(key);
    try {
      this.deps.raiseAttention?.({
        key,
        accountId: account.id,
        title: 'Antigravity usage could not be read',
        body: `The usage page for the Antigravity account ${account.email || account.id} could not be read ${n} times in a row `
          + `(last reason: ${result.reason}). Work keeps running; its quota is booked as unmeasured until a reading returns.`,
      });
    } catch { /* @silent-fallback-ok — attention is observability; the reader keeps going */ }
  }

  private async trySignInHandOff(
    account: SubscriptionAccount,
    failed: Extract<AntigravityReadResult, { ok: false }>,
  ): Promise<AntigravityReadResult> {
    const email = (account.email ?? '').trim();
    const profile = this.deps.handOffSignIn && email ? this.deps.resolveProfile(email) : null;
    if (!profile || 'error' in profile) return failed;
    const nowMs = this.now();
    const st = this.handOff.get(profile.profileId) ?? { pending: false, failures: 0, nextAtMs: 0 };
    if (st.pending || nowMs < st.nextAtMs) return { ...failed, detail: 'sign-in-pending' };
    st.pending = true;
    this.handOff.set(profile.profileId, st);
    try {
      const ok = await this.deps.handOffSignIn!({ accountId: account.id, email, profileId: profile.profileId });
      st.failures = ok ? 0 : st.failures + 1;
    } catch {
      // @silent-fallback-ok — a failed hand-off backs off; the Attention count still advances.
      st.failures += 1;
    } finally {
      st.pending = false;
      st.nextAtMs = agySignInHandOffNextAtMs(st.failures, nowMs);
    }
    return { ...failed, detail: 'sign-in-handed-off' };
  }

  private async readOneInner(account: SubscriptionAccount): Promise<AntigravityReadResult> {
    const at = new Date(this.now()).toISOString();
    const fail = (reason: AntigravityReadFailure, detail?: string): AntigravityReadResult =>
      ({ accountId: account.id, ok: false, reason, ...(detail ? { detail } : {}), at });
    const email = typeof account.email === 'string' ? account.email.trim() : '';
    if (!email) return fail('no-email');
    const profile = this.deps.resolveProfile(email);
    if ('error' in profile) return fail(profile.error);
    const release = this.deps.profileMutex ? this.deps.profileMutex.tryAcquire(profile.profileId, 'antigravity quota read') : () => undefined;
    if (!release) return fail('busy', 'the browser profile is in use; the next tick retries');
    const budgetMs = this.deps.budgetMs ?? ANTIGRAVITY_READ_BUDGET_MS;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), budgetMs);
    timer.unref?.();
    let text: string;
    try {
      const aborted = new Promise<never>((_, reject) => {
        ctl.signal.addEventListener('abort', () => reject(new AntigravityPageError('browser-failed', `the read used its ${Math.round(budgetMs / 1000)}-second budget`)), { once: true });
      });
      aborted.catch(() => undefined);
      text = await Promise.race([
        this.deps.pages.readPageText(profile.profileId, ANTIGRAVITY_USAGE_URL, ANTIGRAVITY_USAGE_ORIGIN, ctl.signal),
        aborted,
      ]);
    } catch (err) {
      if (err instanceof AntigravityPageError) return fail(err.reason, err.message);
      return fail('browser-failed', err instanceof Error ? err.message : String(err));
    } finally {
      clearTimeout(timer);
      ctl.abort();
      release();
    }
    const nowMs = this.now();
    const parsed0 = parseAntigravityUsagePage(text, email, nowMs);
    if (!parsed0.ok) return fail(parsed0.reason);
    // D6: a plan line that differs from the recorded plan makes every window unknown. A new
    // plan seen on two reads in a row is recorded (a real upgrade or downgrade self-heals).
    let recorded: string | null = null;
    try { recorded = this.deps.planStore?.get(account.id) ?? null; } catch { recorded = null; /* @silent-fallback-ok — no recorded plan: trust the page */ }
    const { reading: parsed, planMismatch } = withPlanCheck(parsed0, recorded);
    if (planMismatch && parsed0.plan) {
      if (this.planCandidate.get(account.id) === parsed0.plan) {
        try { this.deps.planStore?.set(account.id, parsed0.plan); } catch { /* @silent-fallback-ok — re-checked next read */ }
        this.planCandidate.delete(account.id);
      } else {
        this.planCandidate.set(account.id, parsed0.plan);
      }
    } else {
      this.planCandidate.delete(account.id);
      if (!recorded && parsed0.plan) {
        try { this.deps.planStore?.set(account.id, parsed0.plan); } catch { /* @silent-fallback-ok — recorded next read */ }
      }
    }
    const measuredAt = new Date(nowMs).toISOString();
    const snapshot = antigravityReadingToSnapshot(parsed, measuredAt);
    try {
      this.deps.writeSnapshot(account.id, snapshot);
    } catch (err) {
      return fail('write-failed', err instanceof Error ? err.message : String(err));
    }
    // The unknown windows are written (so nothing reads the old numbers), but the read counts
    // as not-good until the plan settles.
    if (planMismatch) return fail('plan-changed', `the page shows the plan "${parsed0.plan}"; recorded "${recorded}"`);
    return { accountId: account.id, ok: true, measuredAt, snapshot };
  }

  /** Check now, then every `intervalMs` (default every 10 minutes, D35); reads only what is due. Idempotent. */
  start(intervalMs: number = ANTIGRAVITY_READER_CHECK_MS, firstDelayMs = 60_000): void {
    if (this.timer) return;
    const tick = () => {
      void this.tick().catch((err) => {
        // @silent-fallback-ok — logged; the next tick retries and the last reading is kept.
        this.deps.logger?.warn(`[antigravity-quota] pass failed: ${err instanceof Error ? err.message : String(err)}`);
      });
    };
    const first = setTimeout(() => {
      tick();
      this.timer = setInterval(tick, Math.max(60_000, intervalMs));
      this.timer.unref?.();
    }, Math.max(0, firstDelayMs));
    first.unref?.();
    this.timer = first;
  }

  stop(): void {
    if (this.timer) { clearTimeout(this.timer); clearInterval(this.timer); }
    this.timer = null;
  }
}

// ── Production page port: normal Chrome through the installed scripts ──────────

type Exec = (file: string, args: string[], timeoutMs: number) => Promise<{ code: number; stdout: string; stderr: string }>;

const defaultExec: Exec = (file, args, timeoutMs) => new Promise((resolve) => {
  execFile(file, args, { timeout: timeoutMs, maxBuffer: 2 * 1024 * 1024 }, (err, stdout, stderr) => {
    const code = err ? (typeof (err as { code?: unknown }).code === 'number' ? (err as { code: number }).code : 1) : 0;
    resolve({ code, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') });
  });
});

export interface NormalChromePagePortOptions {
  /** The agent home (projectDir): scripts live at `<home>/.instar/scripts/browser/`. */
  agentHome: string;
  exec?: Exec;
  sleep?: (ms: number) => Promise<void>;
  platform?: NodeJS.Platform;
  /** How long to wait for the page to render its usage panel. */
  renderTimeoutMs?: number;
}

/**
 * Reads the page through `chrome-launch.sh` (a normal, non-automated Chrome for the
 * profile, in the background) and `chrome-js.sh --read-page` (read-only, origin-pinned).
 * If the profile's browser is already open, a NEW tab is opened on the page (Chrome hands
 * the URL to the running instance of that profile) and only that tab is closed afterwards
 * (D6): it carries a one-time `#instar-quota-<nonce>` fragment, and the close runs only
 * when the active tab still carries it — the operator's own tabs are never touched.
 * The browser is marked finished with `chrome-close.sh` when this port opened it.
 */
export class NormalChromePagePort implements AntigravityPagePort {
  private readonly dir: string;
  private readonly exec: Exec;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly platform: NodeJS.Platform;
  private readonly renderTimeoutMs: number;
  private readonly agentHome: string;

  constructor(opts: NormalChromePagePortOptions) {
    this.agentHome = opts.agentHome;
    this.dir = path.join(opts.agentHome, '.instar', 'scripts', 'browser');
    this.exec = opts.exec ?? defaultExec;
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.platform = opts.platform ?? process.platform;
    this.renderTimeoutMs = opts.renderTimeoutMs ?? 45_000;
  }

  async readPageText(profileId: string, url: string, expectedOrigin: string, signal?: AbortSignal): Promise<string> {
    if (this.platform !== 'darwin') throw new AntigravityPageError('browser-unavailable', 'the normal-Chrome reader runs on macOS only');
    const script = (name: string) => path.join(this.dir, name);
    if (!fs.existsSync(script('chrome-launch.sh')) || !fs.existsSync(script('chrome-js.sh'))) {
      throw new AntigravityPageError('browser-unavailable', 'normal-Chrome scripts are not installed');
    }
    const checkBudget = () => {
      if (signal?.aborted) throw new AntigravityPageError('browser-failed', 'the read used its budget');
    };
    const launch = await this.exec(script('chrome-launch.sh'),
      ['--purpose', 'antigravity quota read', '--ttl-minutes', '10', profileId, url], 30_000);
    if (launch.code !== 0) throw new AntigravityPageError('browser-failed', `launch: ${firstLine(launch.stderr || launch.stdout)}`);
    const openedHere = !/already running/.test(launch.stdout);
    const tag = `instar-quota-${crypto.randomBytes(6).toString('hex')}`;
    let ownTab = false;
    try {
      if (!openedHere) {
        checkBudget();
        // A new tab in the running instance of THIS profile (never navigate the operator's tab).
        const userDataDir = path.join(this.agentHome, '.instar', 'state', 'playwright-profiles', profileId);
        const open = await this.exec('/usr/bin/open', ['-g', '-na', 'Google Chrome', '--args', `--user-data-dir=${userDataDir}`, `${url}#${tag}`], 20_000);
        if (open.code !== 0) throw new AntigravityPageError('browser-failed', `new tab: ${firstLine(open.stderr || open.stdout)}`);
        ownTab = true;
      }
      const deadline = Date.now() + this.renderTimeoutMs;
      let lastOrigin = '';
      let lastText = '';
      while (Date.now() < deadline) {
        checkBudget();
        await this.sleep(3_000);
        checkBudget();
        const page = await this.readAll(script('chrome-js.sh'), profileId, expectedOrigin);
        if (page.kind === 'wrong-origin') {
          lastOrigin = page.origin;
          // Neither Antigravity nor Google sign-in: never read it, never hand it off.
          if (page.origin && classifyAntigravityHost(page.origin) === 'other') throw new AntigravityPageError('wrong-site', `the page is on ${page.origin}`);
          continue;
        }
        if (page.kind === 'error') continue;
        lastText = page.text;
        // The settings panel renders after the app shell; wait until both window labels carry
        // values (D6), or a sign-in prompt.
        if (antigravityUsagePageReady(page.text)) return page.text;
      }
      if (lastText) return lastText; // the parser names what it is (not-usage-page / signed-out)
      // The final host decides: a Google sign-in is a hand-off; anything else is the wrong site.
      const host = lastOrigin ? classifyAntigravityHost(lastOrigin) : null;
      if (host === 'sign-in') throw new AntigravityPageError('signed-out', `redirected to ${lastOrigin}`);
      if (host === 'other') throw new AntigravityPageError('wrong-site', `the page ended on ${lastOrigin}`);
      throw new AntigravityPageError('browser-failed', 'page did not render');
    } finally {
      if (ownTab) {
        // Close only the tab this read opened: it still carries the one-time fragment.
        const js = `(location.hash.indexOf(${JSON.stringify(tag)})>=0)?(window.close(),'closed'):'kept'`;
        await this.exec(script('chrome-js.sh'), [profileId, js], 10_000).catch(() => undefined);
      }
      if (openedHere && fs.existsSync(script('chrome-close.sh'))) {
        await this.exec(script('chrome-close.sh'), [profileId], 30_000).catch(() => undefined);
      }
    }
  }

  private async readAll(js: string, profileId: string, origin: string): Promise<
    { kind: 'text'; text: string } | { kind: 'wrong-origin'; origin: string } | { kind: 'error' }
  > {
    let offset = 0;
    let text = '';
    for (let i = 0; i < 4; i++) {
      const r = await this.exec(js, [profileId, '--read-page', origin, String(offset)], 20_000);
      if (r.code === 3) {
        const m = r.stdout.match(/active tab is on (\S+)/);
        return { kind: 'wrong-origin', origin: m ? m[1].replace(/,$/, '') : '' };
      }
      if (r.code !== 0) return { kind: 'error' };
      let page: { text?: unknown; totalChars?: unknown; offset?: unknown };
      try { page = JSON.parse(r.stdout.trim()); } catch { return { kind: 'error' }; }
      const chunk = typeof page.text === 'string' ? page.text : '';
      text += chunk;
      const total = typeof page.totalChars === 'number' ? page.totalChars : text.length;
      offset += chunk.length;
      if (chunk.length === 0 || offset >= total) break;
    }
    return { kind: 'text', text };
  }
}

function firstLine(s: string): string {
  return s.split(/\r?\n/).find((l) => l.trim())?.trim().slice(0, 200) ?? '';
}

let activeReader: AntigravityQuotaReader | null = null;

/** server.ts registers the running reader here so the routes reuse it (one browser at a time). */
export function setActiveAntigravityQuotaReader(reader: AntigravityQuotaReader | null): void {
  activeReader = reader;
}

export function getActiveAntigravityQuotaReader(): AntigravityQuotaReader | null {
  return activeReader;
}
