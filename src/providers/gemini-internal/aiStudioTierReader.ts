/**
 * The AI Studio tier reader (antigravity round-7 D23/D23b; Echo's follow-up).
 *
 * The internal Gemini key runs only while its project is verified "Free tier".
 * This reader is how the agent verifies it: it opens the AI Studio API-keys page
 * (https://aistudio.google.com/apikey) in the owner's agent-held browser profile,
 * finds the row for THIS key, reads that project's tier, and writes the
 * verification record (project id + the key's sha256 fingerprint, never the key).
 *
 * Built the way the Antigravity quota reader reads its page (quotaReader.ts):
 *   - the profile is resolved by EXACT Google identity from the Playwright profile
 *     registry (resolveAntigravityProfile — a service-only fallback is refused);
 *   - a normal, non-automated Chrome through the installed normal-Chrome scripts,
 *     never a debugging port; an already-open browser gets a NEW tab carrying a
 *     one-time fragment, and only that tab is closed; a browser this read
 *     launched is closed;
 *   - exact host match: only aistudio.google.com is read; accounts.google.com is
 *     "signed out"; any other host is refused (wrong-site);
 *   - one 60-second budget per read; the profile mutex is taken (contention is
 *     `busy`, never a fault).
 *
 * Matching the key: the page shows each key masked to its last four characters.
 * The row whose tail equals the vault key's tail is THIS key; two rows with that
 * tail in different projects (or tiers) is `ambiguous` and nothing is written.
 *
 * Outcomes:
 *   - "Free tier" → record {tier:'free'}; the door runs for 24 h.
 *   - a paid marker (Tier 1/2/3, Paid tier, pay-as-you-go, billing enabled) →
 *     record {tier:'paid'} so the door refuses at once. Round-8 D77 (replaces
 *     the D23b re-ask): the agent retries ONCE in a fresh no-billing project
 *     (`createFreshProject`, covered by the External Operation gate — the
 *     ExternalOperationGate in src/core, which classifies creating an AI Studio
 *     project and key as an external write on the owner's Google account) and
 *     re-reads; still paid → the floor, a repair record
 *     (state/gemini-internal-paid-tier.json) and a /capabilities note
 *     (AGY_ONLY_PAID_TIER_CAPABILITY_NOTE). The owner is never asked again.
 *   - anything else (unreadable, unclear tier, no matching row, signed out,
 *     another account's page) → nothing is written; the record lapses on its own
 *     and the door falls to the deterministic floor.
 *
 * When it runs (server wiring): daily (an hourly check reads once the record is
 * 20 h old, inside the 24 h validity) on the LEASE HOLDER only (P11; the
 * record replicates to peers), on a Google 429 (at most once per 10 minutes),
 * on demand from the repair queue, and right after the agent creates a key.
 *
 * The record is bound to the project id and the displayed key suffix (P11).
 */
/*
 * RULE 3.1 RATIONALE (JSON.parse of the browser helper's AI Studio API-keys page text, and of the paid-tier record):
 * - Criticality: High: it decides whether the internal Gemini key may run (Free tier only).
 * - Frequency: on key creation and on its verification cadence.
 * - Stability: Unstable: AI Studio's pages are a private surface.
 * - Fallback: an unreadable page or a missing row is 'not verified', so the key does not run; the key's fingerprint must match the row.
 * - Verdict: deterministic + fixtures; fails closed.
 */
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  resolveAntigravityProfile,
  type BrowserProfileMutex,
  type ProfileRegistryLike,
} from '../adapters/antigravity-cli/quotaReader.js';
import { checkProfileIdentity } from '../adapters/antigravity-cli/internalKeyAsk.js';
import {
  keyFingerprint,
  verificationState,
  type GeminiInternalTierVerification,
  type GeminiProjectTier,
} from './internalKeyRecords.js';

export const AI_STUDIO_API_KEYS_URL = 'https://aistudio.google.com/apikey';
export const AI_STUDIO_ORIGIN = 'https://aistudio.google.com';
export const AI_STUDIO_READ_BUDGET_MS = 60_000;
/** Re-read once the record is this old (inside the 24 h validity: "daily"). */
export const AI_STUDIO_REVERIFY_AFTER_MS = 20 * 60 * 60_000;
/** The hourly check that decides whether the daily read is due. */
export const AI_STUDIO_CHECK_INTERVAL_MS = 60 * 60_000;
/** A burst of 429s triggers at most one read in this window. */
export const AI_STUDIO_429_MIN_GAP_MS = 10 * 60_000;

/** Which allowed host a URL/origin is on. Exact match only. */
export function classifyAiStudioHost(originOrUrl: string): 'aistudio' | 'sign-in' | 'other' {
  let host = '';
  try { host = new URL(originOrUrl).hostname.toLowerCase(); } catch { return 'other'; }
  if (host === 'aistudio.google.com') return 'aistudio';
  if (host === 'accounts.google.com') return 'sign-in';
  return 'other';
}

// ── page parsing (pure) ────────────────────────────────────────────────────────

const MASKED_KEY_RE = /(?:\.{3}|…|[•*]{3,})\s?([A-Za-z0-9_-]{4})(?![A-Za-z0-9_-])/g;
const PROJECT_ID_RE = /\b(gen-lang-client-\d{6,})\b|projects\/([a-z][a-z0-9-]{4,28}[a-z0-9])\b|Project ID:?\s*([a-z][a-z0-9-]{4,28}[a-z0-9])\b/g;
const PAID_RE = /\b(paid tier|tier\s*[123]\b|pay[- ]as[- ]you[- ]go|billing (?:is )?enabled|postpay)/i;
const FREE_RE = /\bfree tier\b/i;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

export function aiStudioPageSignedOut(text: string): boolean {
  return /\bSign in\b[\s\S]{0,200}\bto continue to\b/i.test(text) || /\bChoose an account\b/i.test(text);
}

/** The keys table has rendered: the heading plus a masked key, or the empty-state button. */
export function aiStudioKeysPageReady(text: string): boolean {
  if (aiStudioPageSignedOut(text)) return true;
  if (!/\bAPI keys?\b/i.test(text)) return false;
  MASKED_KEY_RE.lastIndex = 0;
  return MASKED_KEY_RE.test(text) || /\bCreate API key\b/i.test(text);
}

export function tierOf(region: string): GeminiProjectTier {
  if (PAID_RE.test(region)) return 'paid';
  if (FREE_RE.test(region)) return 'free';
  return 'unknown';
}

export type AiStudioParse =
  | { kind: 'ok'; projectId: string; tier: GeminiProjectTier }
  | { kind: 'signed-out' }
  | { kind: 'not-keys-page' }
  | { kind: 'not-found' }
  | { kind: 'no-project' }
  | { kind: 'ambiguous' }
  | { kind: 'wrong-identity'; found: string[] };

/**
 * Find THIS key's project and tier. Two page layouts are handled:
 *  - row layout: key, then project id, then tier, per row;
 *  - grouped layout: a project header (id + tier), then its keys.
 */
export function parseAiStudioKeysPage(text: string, key: string, expectedAccount?: string | null): AiStudioParse {
  if (aiStudioPageSignedOut(text)) return { kind: 'signed-out' };
  if (!/\bAPI keys?\b/i.test(text)) return { kind: 'not-keys-page' };
  if (expectedAccount) {
    const emails = [...new Set((text.match(EMAIL_RE) ?? []).map((e) => e.toLowerCase()))];
    if (emails.length > 0 && !emails.some((e) => checkProfileIdentity(e, expectedAccount).ok)) return { kind: 'wrong-identity', found: emails };
  }
  const tail = key.slice(-4);
  const keys: Array<{ start: number; end: number; tail: string }> = [];
  MASKED_KEY_RE.lastIndex = 0;
  for (let m = MASKED_KEY_RE.exec(text); m; m = MASKED_KEY_RE.exec(text)) keys.push({ start: m.index, end: m.index + m[0].length, tail: m[1]! });
  const projects: Array<{ pos: number; id: string }> = [];
  PROJECT_ID_RE.lastIndex = 0;
  for (let m = PROJECT_ID_RE.exec(text); m; m = PROJECT_ID_RE.exec(text)) projects.push({ pos: m.index, id: (m[1] ?? m[2] ?? m[3])! });

  const hits: Array<{ projectId: string; tier: GeminiProjectTier }> = [];
  keys.forEach((k, i) => {
    if (k.tail !== tail) return;
    const nextKey = i + 1 < keys.length ? keys[i + 1]!.start : text.length;
    const inRow = projects.find((p) => p.pos > k.end && p.pos < nextKey);
    if (inRow) {
      hits.push({ projectId: inRow.id, tier: tierOf(text.slice(k.end, nextKey)) });
      return;
    }
    const before = [...projects].reverse().find((p) => p.pos < k.start);
    if (!before) { hits.push({ projectId: '', tier: 'unknown' }); return; }
    const nextProject = projects.find((p) => p.pos > before.pos);
    hits.push({ projectId: before.id, tier: tierOf(text.slice(before.pos, nextProject ? nextProject.pos : text.length)) });
  });
  if (hits.length === 0) return { kind: 'not-found' };
  const distinct = new Set(hits.map((h) => `${h.projectId}|${h.tier}`));
  if (distinct.size > 1) return { kind: 'ambiguous' };
  const h = hits[0]!;
  if (!h.projectId) return { kind: 'no-project' };
  return { kind: 'ok', projectId: h.projectId, tier: h.tier };
}

// ── the page port ──────────────────────────────────────────────────────────────

export interface AiStudioPagePort {
  readPageText(profileId: string, url: string, expectedOrigin: string, signal?: AbortSignal): Promise<string>;
}

export class AiStudioPageError extends Error {
  constructor(readonly reason: 'browser-unavailable' | 'browser-failed' | 'signed-out' | 'wrong-site', detail: string) {
    super(detail);
    this.name = 'AiStudioPageError';
  }
}

type Exec = (file: string, args: string[], timeoutMs: number) => Promise<{ code: number; stdout: string; stderr: string }>;
const defaultExec: Exec = (file, args, timeoutMs) => new Promise((resolve) => {
  execFile(file, args, { timeout: timeoutMs, maxBuffer: 2 * 1024 * 1024 }, (err, stdout, stderr) => {
    const code = err ? (typeof (err as { code?: unknown }).code === 'number' ? (err as { code: number }).code : 1) : 0;
    resolve({ code, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') });
  });
});
const firstLine = (s: string): string => s.split(/\r?\n/).find((l) => l.trim())?.trim().slice(0, 200) ?? '';

/**
 * Production port: `chrome-launch.sh` (a normal Chrome for the profile, in the
 * background) and `chrome-js.sh --read-page <origin>` (read-only, origin-pinned),
 * exactly like the Antigravity quota reader's NormalChromePagePort.
 */
export class NormalChromeAiStudioPagePort implements AiStudioPagePort {
  private readonly dir: string;
  private readonly exec: Exec;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly platform: NodeJS.Platform;
  private readonly renderTimeoutMs: number;

  constructor(private readonly opts: { agentHome: string; exec?: Exec; sleep?: (ms: number) => Promise<void>; platform?: NodeJS.Platform; renderTimeoutMs?: number }) {
    this.dir = path.join(opts.agentHome, '.instar', 'scripts', 'browser');
    this.exec = opts.exec ?? defaultExec;
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.platform = opts.platform ?? process.platform;
    this.renderTimeoutMs = opts.renderTimeoutMs ?? 45_000;
  }

  async readPageText(profileId: string, url: string, expectedOrigin: string, signal?: AbortSignal): Promise<string> {
    if (this.platform !== 'darwin') throw new AiStudioPageError('browser-unavailable', 'the normal-Chrome reader runs on macOS only');
    const script = (name: string) => path.join(this.dir, name);
    if (!fs.existsSync(script('chrome-launch.sh')) || !fs.existsSync(script('chrome-js.sh'))) {
      throw new AiStudioPageError('browser-unavailable', 'normal-Chrome scripts are not installed');
    }
    const checkBudget = () => { if (signal?.aborted) throw new AiStudioPageError('browser-failed', 'the read used its budget'); };
    const launch = await this.exec(script('chrome-launch.sh'), ['--purpose', 'gemini key tier check', '--ttl-minutes', '10', profileId, url], 30_000);
    if (launch.code !== 0) throw new AiStudioPageError('browser-failed', `launch: ${firstLine(launch.stderr || launch.stdout)}`);
    const openedHere = !/already running/.test(launch.stdout);
    const tag = `instar-tier-${crypto.randomBytes(6).toString('hex')}`;
    let ownTab = false;
    try {
      if (!openedHere) {
        checkBudget();
        const userDataDir = path.join(this.opts.agentHome, '.instar', 'state', 'playwright-profiles', profileId);
        const open = await this.exec('/usr/bin/open', ['-g', '-na', 'Google Chrome', '--args', `--user-data-dir=${userDataDir}`, `${url}#${tag}`], 20_000);
        if (open.code !== 0) throw new AiStudioPageError('browser-failed', `new tab: ${firstLine(open.stderr || open.stdout)}`);
        ownTab = true;
      }
      const deadline = Date.now() + this.renderTimeoutMs;
      let lastOrigin = '';
      let lastText = '';
      while (Date.now() < deadline) {
        checkBudget();
        await this.sleep(3_000);
        checkBudget();
        const r = await this.exec(script('chrome-js.sh'), [profileId, '--read-page', expectedOrigin, '0'], 20_000);
        if (r.code === 3) {
          const m = r.stdout.match(/active tab is on (\S+)/);
          lastOrigin = m ? m[1]!.replace(/,$/, '') : '';
          if (lastOrigin && classifyAiStudioHost(lastOrigin) === 'other') throw new AiStudioPageError('wrong-site', `the page is on ${lastOrigin}`);
          continue;
        }
        if (r.code !== 0) continue;
        let page: { text?: unknown };
        try { page = JSON.parse(r.stdout.trim()); } catch { continue; } // @silent-fallback-ok — retried until the render deadline
        lastText = typeof page.text === 'string' ? page.text : '';
        if (aiStudioKeysPageReady(lastText)) return lastText;
      }
      if (lastText) return lastText;
      const host = lastOrigin ? classifyAiStudioHost(lastOrigin) : null;
      if (host === 'sign-in') throw new AiStudioPageError('signed-out', `redirected to ${lastOrigin}`);
      if (host === 'other') throw new AiStudioPageError('wrong-site', `the page ended on ${lastOrigin}`);
      throw new AiStudioPageError('browser-failed', 'page did not render');
    } finally {
      if (ownTab) {
        const js = `(location.hash.indexOf(${JSON.stringify(tag)})>=0)?(window.close(),'closed'):'kept'`;
        await this.exec(script('chrome-js.sh'), [profileId, js], 10_000).catch(() => undefined);
      }
      if (openedHere && fs.existsSync(script('chrome-close.sh'))) {
        await this.exec(script('chrome-close.sh'), [profileId], 30_000).catch(() => undefined);
      }
    }
  }
}

// ── the verifier ───────────────────────────────────────────────────────────────

export type TierCheckTrigger = 'daily' | 'google-429' | 'repair' | 'dropped-key' | 'boot';
export type TierCheckFailure =
  | 'no-key' | 'no-account' | 'no-profile' | 'profile-dir-missing' | 'busy'
  | 'browser-unavailable' | 'browser-failed' | 'signed-out' | 'wrong-site' | 'wrong-identity'
  | 'not-keys-page' | 'not-found' | 'no-project' | 'ambiguous' | 'tier-unclear' | 'throttled' | 'write-failed';

export type TierCheckResult =
  | { ok: true; trigger: TierCheckTrigger; projectId: string; tier: 'free' | 'paid'; at: string }
  | { ok: false; trigger: TierCheckTrigger; reason: TierCheckFailure; detail?: string; at: string };

export interface AiStudioTierVerifierDeps {
  /** Live vault read of gemini_api_key_internal. */
  readKey: () => string | null;
  /** The record store (GeminiInternalKeyRecords). */
  records: {
    readVerification(): GeminiInternalTierVerification | null;
    recordVerification(input: { key: string; projectId: string; tier: GeminiProjectTier; googleAccount: string | null }): unknown;
  };
  /** The owner's Google account the key belongs to (the bound account). */
  googleAccount: () => string | null;
  registry: ProfileRegistryLike;
  pages: AiStudioPagePort;
  profileMutex?: BrowserProfileMutex;
  /**
   * D77: create a NEW no-billing project and a key in it (through the External
   * Operation gate) and store the key in the vault. Called at most once per
   * paid episode. Absent = no retry (straight to the repair record).
   */
  createFreshProject?: () => Promise<{ ok: true } | { ok: false; reason: string }>;
  /** D77: still paid after the retry — the /capabilities note and repair item. */
  onStillPaid?: (info: { projectId: string; googleAccount: string | null }) => void;
  /** Where the D77 repair record is kept (state/gemini-internal-paid-tier.json). */
  stateDir?: string;
  /** P11: the daily read runs on the lease holder only (others get the replicated record). */
  isLeaseHolder?: () => boolean;
  /** D31/D52: the page shows another Google account — re-sign the profile in as the recorded one. */
  onWrongIdentity?: (info: { expected: string | null; found: string[] }) => void;
  now?: () => number;
  budgetMs?: number;
  logger?: { log: (m: string) => void; warn: (m: string) => void };
}

export class AiStudioTierVerifier {
  private readonly now: () => number;
  private inFlight: Promise<TierCheckResult> | null = null;
  private last429ReadAt = -Infinity;
  private timer: NodeJS.Timeout | null = null;
  private lastResult: TierCheckResult | null = null;

  constructor(private readonly deps: AiStudioTierVerifierDeps) {
    this.now = deps.now ?? Date.now;
  }

  last(): TierCheckResult | null { return this.lastResult; }

  /** Due for the daily read: no valid record for this key, or the record is 20 h old. */
  isDue(): boolean {
    let key: string | null = null;
    try { key = this.deps.readKey(); } catch { key = null; } // @silent-fallback-ok — no key: nothing to verify
    if (!key) return false;
    const v = this.deps.records.readVerification();
    if (verificationState(v, key, this.now()) !== 'verified') return true;
    return this.now() - Date.parse(v!.verifiedAt) >= AI_STUDIO_REVERIFY_AFTER_MS;
  }

  /** Read the page once. Overlapping calls join the read in flight; 429 triggers are throttled. */
  verify(trigger: TierCheckTrigger): Promise<TierCheckResult> {
    if (this.inFlight) return this.inFlight;
    if (trigger === 'google-429') {
      if (this.now() - this.last429ReadAt < AI_STUDIO_429_MIN_GAP_MS) {
        return Promise.resolve({ ok: false, trigger, reason: 'throttled', at: new Date(this.now()).toISOString() });
      }
      this.last429ReadAt = this.now();
    }
    const run = this.verifyNow(trigger).then((r) => {
      this.lastResult = r;
      if (r.ok) this.deps.logger?.log(`[gemini-internal-tier] ${trigger}: ${r.projectId} reads ${r.tier}`);
      else this.deps.logger?.warn(`[gemini-internal-tier] ${trigger}: not verified (${r.reason}${r.detail ? `: ${r.detail}` : ''})`);
      return r;
    });
    this.inFlight = run;
    return run.finally(() => { if (this.inFlight === run) this.inFlight = null; });
  }

  /** The hourly check: read when due. */
  start(intervalMs: number = AI_STUDIO_CHECK_INTERVAL_MS, firstDelayMs = 60_000): void {
    this.stop();
    const tick = () => {
      let holder = true;
      try { holder = this.deps.isLeaseHolder?.() ?? true; } catch { holder = false; } // @silent-fallback-ok — unknown lease: let the holder read
      if (holder && this.isDue()) void this.verify('daily').catch(() => undefined);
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

  private async verifyNow(trigger: TierCheckTrigger): Promise<TierCheckResult> {
    const at = new Date(this.now()).toISOString();
    const fail = (reason: TierCheckFailure, detail?: string): TierCheckResult => ({ ok: false, trigger, reason, ...(detail ? { detail } : {}), at });
    let key: string | null = null;
    try { key = this.deps.readKey(); } catch { key = null; } // @silent-fallback-ok — reported as no-key
    if (!key) return fail('no-key');
    const account = (this.deps.googleAccount() ?? '').trim();
    if (!account) return fail('no-account');
    const profile = resolveAntigravityProfile(this.deps.registry, account);
    if ('error' in profile) return fail(profile.error);
    const release = this.deps.profileMutex ? this.deps.profileMutex.tryAcquire(profile.profileId, 'gemini key tier check') : () => undefined;
    if (!release) return fail('busy', 'the browser profile is in use; the next check retries');
    const budgetMs = this.deps.budgetMs ?? AI_STUDIO_READ_BUDGET_MS;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), budgetMs);
    timer.unref?.();
    let text: string;
    try {
      const aborted = new Promise<never>((_, reject) => {
        ctl.signal.addEventListener('abort', () => reject(new AiStudioPageError('browser-failed', `the read used its ${Math.round(budgetMs / 1000)}-second budget`)), { once: true });
      });
      aborted.catch(() => undefined);
      text = await Promise.race([this.deps.pages.readPageText(profile.profileId, AI_STUDIO_API_KEYS_URL, AI_STUDIO_ORIGIN, ctl.signal), aborted]);
    } catch (err) {
      if (err instanceof AiStudioPageError) return fail(err.reason, err.message);
      return fail('browser-failed', err instanceof Error ? err.message : String(err));
    } finally {
      clearTimeout(timer);
      ctl.abort();
      release();
    }

    const parsed = parseAiStudioKeysPage(text, key, account);
    if (parsed.kind === 'wrong-identity') {
      try { this.deps.onWrongIdentity?.({ expected: account, found: parsed.found }); } catch { /* @silent-fallback-ok — signal only */ }
      return fail('wrong-identity', `the page shows ${parsed.found.join(', ')}`);
    }
    if (parsed.kind !== 'ok') return fail(parsed.kind);
    if (parsed.tier === 'unknown') return fail('tier-unclear', `project ${parsed.projectId}`);
    try {
      this.deps.records.recordVerification({ key, projectId: parsed.projectId, tier: parsed.tier, googleAccount: account });
    } catch (err) {
      return fail('write-failed', err instanceof Error ? err.message : String(err));
    }
    if (parsed.tier === 'paid') return this.handlePaid(trigger, parsed.projectId, account, at);
    if (this.deps.stateDir) clearPaidTierRecord(this.deps.stateDir);
    return { ok: true, trigger, projectId: parsed.projectId, tier: parsed.tier, at };
  }

  /** D77: retry once in a fresh no-billing project; still paid → floor + repair record + note. */
  private async handlePaid(trigger: TierCheckTrigger, projectId: string, account: string, at: string): Promise<TierCheckResult> {
    const rec = this.deps.stateDir ? readPaidTierRecord(this.deps.stateDir) : null;
    const paid: TierCheckResult = { ok: true, trigger, projectId, tier: 'paid', at };
    if (rec?.state === 'still-paid') return paid; // already settled: no second retry, no re-ask
    if (!rec && this.deps.createFreshProject && this.deps.stateDir) {
      writePaidTierRecord(this.deps.stateDir, { state: 'retrying', firstProjectId: projectId, at });
      let made: { ok: true } | { ok: false; reason: string };
      try { made = await this.deps.createFreshProject(); } catch (err) { made = { ok: false, reason: err instanceof Error ? err.message : String(err) }; }
      if (made.ok) {
        // Re-read the NEW key's project. Still paid lands in handlePaid with state
        // 'retrying', which settles it (record + note) — so return as is.
        return this.verifyNow(trigger);
      }
    }
    if (this.deps.stateDir) writePaidTierRecord(this.deps.stateDir, { state: 'still-paid', firstProjectId: rec?.firstProjectId ?? projectId, lastProjectId: projectId, at });
    try { this.deps.onStillPaid?.({ projectId, googleAccount: account }); } catch { /* @silent-fallback-ok — signal only */ }
    return { ...paid, projectId };
  }
}

/** The fingerprint the record is bound to (exported for the route / repair item). */
export const tierCheckKeyFingerprint = keyFingerprint;

// ── D77 repair record ──────────────────────────────────────────────────────────

export const GEMINI_INTERNAL_PAID_TIER_RELATIVE = 'state/gemini-internal-paid-tier.json';
type PaidTierRecord = { state: 'retrying' | 'still-paid'; firstProjectId: string; lastProjectId?: string; at: string };
const paidTierPath = (stateDir: string) => path.join(stateDir, ...GEMINI_INTERNAL_PAID_TIER_RELATIVE.split('/'));
export function readPaidTierRecord(stateDir: string): PaidTierRecord | null {
  try {
    const r = JSON.parse(fs.readFileSync(paidTierPath(stateDir), 'utf8')) as PaidTierRecord;
    return r && (r.state === 'retrying' || r.state === 'still-paid') ? r : null;
  } catch { return null; } // @silent-fallback-ok — no record
}
function writePaidTierRecord(stateDir: string, r: PaidTierRecord): void {
  const f = paidTierPath(stateDir);
  fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 });
  const tmp = `${f}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(r, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, f);
}
function clearPaidTierRecord(stateDir: string): void {
  try { fs.renameSync(paidTierPath(stateDir), `${paidTierPath(stateDir)}.resolved`); } catch { /* @silent-fallback-ok — nothing to clear */ }
}
