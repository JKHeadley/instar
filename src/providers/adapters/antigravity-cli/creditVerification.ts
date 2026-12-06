/**
 * D117–D120: the AI-credit override verification, the agent side (helper A).
 *
 * Helper C's gate (admission.ts) refuses an Antigravity account whose AI-credit balance is
 * above 0 (or was never read) until the override (`useG1Credits:false`) is verified for the
 * installed agy version (`antigravity-credit-override-unverified`, repairBy 'owner'). This
 * module answers that refusal:
 *
 *  - Authority (D120). A recorded standing discretionary spend grant the owner set
 *    (`spend.discretionaryDailyUsd` + `spend.discretionarySource`) lets the agent run the
 *    check itself and book it in the discretionary spend ledger. With no grant (or the day's
 *    grant used up), the owner gets ONE Face ID card per agy version (D118) that names the
 *    account and says it may use "up to one run's worth of AI credits, once". A decline or
 *    no answer leaves the account refused; a later ask for the same version waits out the
 *    cool-off and needs a fresh refusal (the ask-again rule).
 *  - When (D120). Only while the account is ALREADY at its quota wall (from any use), never
 *    pushing it there: the reader's at-the-wall evidence no older than 10 minutes.
 *  - How. An exclusive hold on this machine (helper C's begin), the same hold on every other
 *    machine that holds the account (the peer hold route), one /credits read, ONE minimal
 *    `agy -p` (accept-edits, useG1Credits:false — never the review lane's plan+sandbox mode),
 *    a second /credits read, then `recordAgyCreditVerification` (verified only for a quota
 *    error with no balance drop). The hold always ends, here and on the peers.
 *
 * Nothing here reads or copies agy's OAuth token; the run is agy's own process.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  agyCreditAccountKey,
  agyCreditVerified,
  beginAgyCreditVerificationHold,
  endAgyCreditVerificationHold,
  recordAgyCreditVerification,
  reopenAgyHome,
  readAgyCreditVerification,
  agyCreditVerificationKey,
  type AgyCreditFloorBasis,
  type AgyHolderAck,
  type AgyLaunchMode,
  type AgyHolderAckRequest,
} from './admission.js';
import { agyHomeForPurpose } from './config.js';
import { isFaceIdOwnerTap, type AskCardPort, type WorkBoardLike } from './internalKeyAsk.js';

// ── The standing spend grant (D120) ─────────────────────────────────────────

export interface StandingSpendGrant {
  dailyUsd: number;
  /** Who set it and when, in their words or a pointer to them (required: a grant with no basis is void). */
  source: string;
}

/** `spend.discretionaryDailyUsd` (> 0) + a non-empty `spend.discretionarySource`, or null. */
export function readStandingSpendGrant(config: unknown): StandingSpendGrant | null {
  const spend = config && typeof config === 'object' ? (config as { spend?: unknown }).spend : null;
  if (!spend || typeof spend !== 'object') return null;
  const usd = (spend as { discretionaryDailyUsd?: unknown }).discretionaryDailyUsd;
  const src = (spend as { discretionarySource?: unknown }).discretionarySource;
  if (typeof usd !== 'number' || !Number.isFinite(usd) || usd <= 0) return null;
  if (typeof src !== 'string' || !src.trim()) return null;
  return { dailyUsd: usd, source: src.trim().slice(0, 300) };
}

/**
 * D124: the stated ceiling of ONE verification run (one turn, a fixed tiny prompt, a 30 s
 * print timeout): estimated at most $0.05. Checked against the remaining daily grant before
 * the run starts, and reserved in the metered spend ledger (the PAYG lane's proof path).
 */
export const AGY_VERIFICATION_RUN_BOOKED_USD = 0.05;
/** D124: the run's fixed prompt and print timeout. */
export const AGY_VERIFICATION_PROMPT = 'Reply with the single word: ok';
export const AGY_VERIFICATION_TIMEOUT_SEC = 30;

/** D124: the slice of the PAYG metered ledger this run books through (reserve, then settle). */
export interface VerificationSpendLedger {
  reserve(req: {
    keyRef: string; door: string; modelId: string; reserveUsd: number; leaseEpoch: number;
    admitOnlyUnderCaps?: { dailyCapUsd?: number; perCallCeilingUsd?: number };
    callId?: string; requestSha256?: string; caller?: string; component?: string;
  }): Promise<{ reserveId: string; deduped?: boolean }>;
  settle(keyRef: string, reserveId: string, actualUsd: number, opts?: { noCharge?: boolean }): Promise<void>;
}
export const AGY_VERIFICATION_LEDGER_KEY = 'agy-credit-verification';

export const DISCRETIONARY_SPEND_LEDGER_RELATIVE = 'state/discretionary-spend.jsonl';

export interface DiscretionarySpendRow {
  at: string;
  what: string;
  bookedUsd: number;
  authority: string;
  detail: string;
}

export function appendDiscretionarySpend(stateDir: string, row: DiscretionarySpendRow): void {
  const file = path.join(stateDir, ...DISCRETIONARY_SPEND_LEDGER_RELATIVE.split('/'));
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.appendFileSync(file, JSON.stringify(row) + '\n', { mode: 0o600 });
}

/** Dollars booked against the grant on the UTC day of `nowMs`. */
export function discretionarySpentToday(stateDir: string, nowMs: number): number {
  const day = new Date(nowMs).toISOString().slice(0, 10);
  let total = 0;
  try {
    const text = fs.readFileSync(path.join(stateDir, ...DISCRETIONARY_SPEND_LEDGER_RELATIVE.split('/')), 'utf8');
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      try {
        const r = JSON.parse(line) as DiscretionarySpendRow;
        if (typeof r.at === 'string' && r.at.slice(0, 10) === day && typeof r.bookedUsd === 'number' && Number.isFinite(r.bookedUsd)) total += r.bookedUsd;
      } catch { /* @silent-fallback-ok — a torn line books nothing */ }
    }
  } catch { /* @silent-fallback-ok — no ledger yet = nothing spent */ }
  return total;
}

// ── The owner card (D118) ───────────────────────────────────────────────────

export const CREDIT_VERIFICATION_ASK_RELATIVE = 'state/agy-credit-verification-ask.json';
/** A card left unanswered this long counts as no answer. */
export const CREDIT_VERIFICATION_CARD_TTL_MS = 7 * 24 * 60 * 60_000;
/** The ask-again cool-off after a decline or no answer (a fresh refusal is also needed). */
export const CREDIT_VERIFICATION_REASK_COOLOFF_MS = 7 * 24 * 60 * 60_000;

export interface CreditVerificationAsk {
  cdHash: string;
  accountId: string | null;
  email: string | null;
  cardId: string;
  askedAt: string;
  asks: number;
  decision?: { kind: 'approved' | 'declined' | 'no-answer'; at: string; principal?: string };
  /** The last refusal the gate raised for this version (drives the ask-again rule). */
  lastNeedAt?: string;
  /** Set once the approved run has been tried (the approval covers ONE run). */
  usedAt?: string;
  result?: string;
}

type AskFile = {
  byCdHash: Record<string, CreditVerificationAsk>;
  /**
   * Runs made under the standing spend grant, keyed by the ask key (version, account,
   * mode). A run that did not verify is not repeated under the grant for
   * CREDIT_VERIFICATION_REASK_COOLOFF_MS (without this, every tick at the wall would spend
   * one more run, up to the daily grant). Served to peers (creditGrantShare), which honor it.
   */
  grantRuns?: Record<string, GrantRun>;
};

export interface GrantRun { at: string; verified: boolean }

/**
 * What this machine serves its peers on the quota route (proxied on read): its grant runs
 * and the discretionary dollars it booked today. The grant is agent-wide, so each machine
 * adds its peers' spend for the day and honors a peer's cool-off for the same key.
 */
export interface CreditGrantShare { grantRuns: Record<string, GrantRun>; spent: { day: string; usd: number } }

export function readCreditGrantShare(stateDir: string, nowMs: number): CreditGrantShare {
  return {
    grantRuns: readCreditVerificationAsks(stateDir).grantRuns ?? {},
    spent: { day: new Date(nowMs).toISOString().slice(0, 10), usd: discretionarySpentToday(stateDir, nowMs) },
  };
}

/** A peer's share as served, validated (anything malformed is dropped). */
export function parseCreditGrantShare(raw: unknown): CreditGrantShare | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as { grantRuns?: unknown; spent?: unknown };
  const grantRuns: Record<string, GrantRun> = {};
  if (r.grantRuns && typeof r.grantRuns === 'object') {
    for (const [k, v] of Object.entries(r.grantRuns as Record<string, unknown>)) {
      const g = v as { at?: unknown; verified?: unknown } | null;
      if (g && typeof g.at === 'string' && Number.isFinite(Date.parse(g.at)) && typeof g.verified === 'boolean') grantRuns[k] = { at: g.at, verified: g.verified };
    }
  }
  const sp = r.spent as { day?: unknown; usd?: unknown } | null | undefined;
  const spent = sp && typeof sp.day === 'string' && typeof sp.usd === 'number' && Number.isFinite(sp.usd) && sp.usd >= 0
    ? { day: sp.day, usd: sp.usd } : { day: '', usd: 0 };
  return { grantRuns, spent };
}

function askFilePath(stateDir: string): string {
  return path.join(stateDir, ...CREDIT_VERIFICATION_ASK_RELATIVE.split('/'));
}
export function readCreditVerificationAsks(stateDir: string): AskFile {
  try {
    const f = JSON.parse(fs.readFileSync(askFilePath(stateDir), 'utf8')) as AskFile;
    if (f && typeof f.byCdHash === 'object' && f.byCdHash) return f;
  } catch { /* @silent-fallback-ok — no asks yet */ }
  return { byCdHash: {} };
}
function writeAsks(stateDir: string, f: AskFile): void {
  const file = askFilePath(stateDir);
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(f, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, file);
}

/** Deterministic Work Board card id per (agent, agy version, ask number). */
export function creditVerificationCardId(agentId: string, cdHash: string, asks: number): string {
  const h = crypto.createHash('sha256').update(`agy-credit-verification|${agentId}|${cdHash}|${asks}`).digest('hex');
  return `wc_${h.slice(0, 16)}`;
}

export function buildCreditVerificationCard(cardId: string, account: { id: string | null; email: string | null }, basis: AgyCreditFloorBasis, mode: AgyLaunchMode = 'headless'): Parameters<AskCardPort['create']>[0] {
  const who = account.email ?? account.id ?? 'your Antigravity account';
  const why = basis === 'never-read'
    ? 'its AI-credit balance has not been read yet'
    : basis === 'positive'
      ? 'it has AI credits'
      : 'it had AI credits and the latest balance could not be read';
  return {
    cardId,
    title: `Check that Antigravity cannot spend AI credits on ${who}`,
    need: `I stopped using the Antigravity account ${who}${mode === 'interactive' ? ' for conversations' : ''} because ${why}, and this version of Antigravity has not been checked to keep ${mode === 'interactive' ? 'conversations' : 'agent work'} off paid credits. `
      + `Approve one check: while the account is already at its usage limit, I run one tiny request${mode === 'interactive' ? ' in a conversation window' : ''} with paid credits turned off and read the balance before and after. `
      + `It may use up to one run's worth of AI credits, once.`,
    recommendation: 'Approve. If the balance stays the same, the account comes back for agent work on this version; if it drops, I keep it off and tell you.',
    whyYou: 'It could spend a small amount of your AI credits, and only you can approve spending on your account.',
    links: [],
  };
}

/** The card port with the D118 Face-ID-only read (the internal-key card port's rules). */
export function creditVerificationCardPort(svc: WorkBoardLike): AskCardPort {
  return {
    create(card) {
      const r = svc.createCard({ kind: 'agent' }, {
        title: card.title,
        need: card.need,
        recommendation: card.recommendation,
        whyYou: card.whyYou,
        doneWhen: [{ id: 'd1', text: 'The owner approved or declined' }],
        carrier: 'owner',
        outward: true,
      }, { cardId: card.cardId });
      if (r.ok) return { ok: true };
      return { ok: false, exists: r.error === 'card-exists', error: r.error };
    },
    read(cardId) {
      const v = svc.view(cardId);
      if (!v) return { state: 'gone' };
      const c = v.card;
      if (c.approvedBy && c.approvalValid && isFaceIdOwnerTap(c.approvedBy)) {
        return { state: 'approved', principal: c.approvedBy.by.personKey ?? 'owner', at: c.approvedBy.at };
      }
      if (c.closeout && c.closeout.as === 'not-important' && c.closeout.by.kind === 'person') {
        return { state: 'declined', principal: c.closeout.by.personKey ?? 'owner', at: c.closeout.at };
      }
      if (c.withdrawn || v.status === 'removed') return { state: 'gone' };
      return { state: 'pending' };
    },
  };
}

// ── The coordinator ─────────────────────────────────────────────────────────

export interface CreditNeed {
  accountId: string | null;
  email: string | null;
  home: string;
  basis: AgyCreditFloorBasis;
  /**
   * Wave 3 (D121): the launch mode that was refused. Each mode is verified by a run in that
   * mode: 'headless' (`agy -p`, jobs and reviews) or 'interactive' (a tmux pane, sessions).
   */
  mode: AgyLaunchMode;
  /**
   * D64 via B1: the account is closed for a credit overflow. A verified run reopens it
   * (the closure repair itself never runs agy; it routes the run here, under authority).
   */
  reopenClosure?: boolean;
}

/**
 * The ask record's key: one per agy version, ACCOUNT and mode, so one account's approval
 * never authorizes a run on another account (reviewer B2). Records under the older
 * version-only key are not reused (a new ask follows, which is the safe side).
 */
export function creditVerificationAskKey(cdHash: string, accountKey: string, mode: AgyLaunchMode): string {
  return `${cdHash}|${accountKey}|${mode}`;
}

/** The closure's time (`<home>-closed.json` beside the home, as admission.ts writes it); null = no closure. */
function closureAtMs(home: string): number | null {
  try {
    const c = JSON.parse(fs.readFileSync(path.join(path.dirname(home), `${path.basename(home)}-closed.json`), 'utf8')) as { atMs?: unknown };
    return typeof c.atMs === 'number' && Number.isFinite(c.atMs) ? c.atMs : null;
  } catch { return null; /* @silent-fallback-ok — no closure file: nothing to reopen */ }
}

/** Was the (version, account, mode) record verified strictly after the home's closure? */
export function verifiedAfterClosure(machineDir: string, cd: string, need: { accountId: string | null; home: string; mode: AgyLaunchMode }): boolean {
  const closedAt = closureAtMs(need.home);
  if (closedAt === null) return false;
  const e = readAgyCreditVerification(machineDir).byKey[agyCreditVerificationKey(cd, agyCreditAccountKey(need.accountId, need.home), need.mode)];
  return !!e && typeof e.verifiedAtMs === 'number' && e.verifiedAtMs > closedAt;
}

/* @self-action-controller: agy-credit-verification-grant-run */
/* @self-action-controller: agy-credit-verification-owner-ask */
// ── the coordinator's brakes, as pure decisions (the self-action registry drives these) ──

/**
 * A run under the standing grant: 'cooling-off' while the latest run for this key (here or
 * on a peer) did not verify and is inside CREDIT_VERIFICATION_REASK_COOLOFF_MS; 'over-budget'
 * when one more run would pass the daily discretionary cap (the card path decides then);
 * otherwise 'run'.
 */
export function creditGrantRunDecision(i: { last: GrantRun | null; spentTodayUsd: number; dailyUsd: number; nowMs: number }): 'cooling-off' | 'over-budget' | 'run' {
  if (i.last && !i.last.verified && i.nowMs - Date.parse(i.last.at) < CREDIT_VERIFICATION_REASK_COOLOFF_MS) return 'cooling-off';
  return i.spentTodayUsd + AGY_VERIFICATION_RUN_BOOKED_USD <= i.dailyUsd ? 'run' : 'over-budget';
}

/**
 * The owner-card ask-again rule after a decline, a no-answer or a used approval (`sinceMs`):
 * ask again only after a fresh refusal (a need raised after it) AND the cool-off.
 */
export function creditReaskDecision(i: { sinceMs: number; lastNeedAtMs: number | null; nowMs: number }): 'hold' | 'ask' {
  const fresh = i.lastNeedAtMs !== null && i.lastNeedAtMs > i.sinceMs;
  return !fresh || i.nowMs - i.sinceMs < CREDIT_VERIFICATION_REASK_COOLOFF_MS ? 'hold' : 'ask';
}

/** The PAYG reservation's callId: one per (version, account, mode) per UTC day, so a repeat dedupes. */
export function creditVerificationCallId(askKey: string, nowMs: number): string {
  return `agy-credit-verify:${askKey}:${new Date(nowMs).toISOString().slice(0, 10)}`;
}

function askKeyFor(cd: string, need: { accountId: string | null; home: string; mode: AgyLaunchMode }): string {
  return creditVerificationAskKey(cd, agyCreditAccountKey(need.accountId, need.home), need.mode);
}

export interface WallEvidence { atWall: boolean; observedAtMs: number; source: string }

export type VerificationRunOutcome = 'quota-error' | 'completed' | 'failed';
export type OverflowSetting = 'on' | 'off' | 'unreadable';

export interface AgyCreditVerificationDeps {
  stateDir: string;
  agentId: string;
  /** This machine's agy state folder (verification records, accepted binary). */
  machineDir: string;
  acceptedCdHash: () => string | null;
  readGrant: () => StandingSpendGrant | null;
  workBoard: () => WorkBoardLike | null;
  /** One plain-words owner notice (deduped by key by the caller's outbox). */
  ownerLine: (text: string, key: string) => void;
  /** The reader's at-the-wall evidence for the account, or null when it is not known to be at the wall. */
  wallEvidence: (accountId: string | null, nowMs: number) => WallEvidence | null;
  /** D121: the account's AI-credit overflow setting, read from its settings page now. */
  overflowSetting: (need: CreditNeed) => Promise<OverflowSetting>;
  /** D122: unfinished agy runs on this account on THIS machine. */
  localLiveRuns: (accountId: string | null) => number;
  /** D122: helper C's run-side handshake (makeAgyHolderAckFns). */
  ackFns: {
    ackFromHolders: (req: AgyHolderAckRequest) => Promise<readonly AgyHolderAck[]>;
    releaseHolders: (holdId: string) => Promise<void>;
  };
  readCredits: (home: string) => Promise<number | null>;
  /** The spawn gates for this launch, passing the hold id (only the holder passes the hold and the floor). */
  gates: (need: CreditNeed, holdId: string) => { admit: true } | { admit: false; reason: string };
  /**
   * ONE turn, AGY_VERIFICATION_PROMPT, AGY_VERIFICATION_TIMEOUT_SEC, useG1Credits:false, in the
   * refused mode: 'headless' = `agy -p` accept-edits; 'interactive' = one turn in a tmux agy pane
   * (transport/agyInteractiveVerify.ts). Never the review lane's plan+sandbox mode.
   */
  runMinimal: (home: string, mode: AgyLaunchMode) => Promise<{ outcome: VerificationRunOutcome; logShowsOverride?: boolean | null }>;
  /** D124: the metered spend ledger (the PAYG lane's); absent = the run is refused (no unbooked spend). */
  spendLedger: () => VerificationSpendLedger | null;
  /** Should-fix 3: peers' served grant runs and today's spend (identity-verified pool members only). */
  peerGrantShares?: () => readonly CreditGrantShare[];
  now?: () => number;
  log?: (line: string) => void;
}

export type VerificationTick =
  | { state: 'verified' }
  | { state: 'no-version' }
  | { state: 'asked' | 'waiting-for-owner' | 'declined' | 'cooling-off' | 'already-booked-today' | 'waiting-for-wall' | 'running' | 'deferred' | 'hold-refused' | 'gate-refused' | 'no-board' | 'overflow-not-on' | 'over-grant' | 'no-ledger' }
  | { state: 'ran'; verified: boolean; why?: string };

/** Wave 3: a need with no mode (an older caller) is the headless one, as before. */
const DEFAULT_RUN_MODE: AgyLaunchMode = 'headless';

type TickEntry = { key: string; result: VerificationTick; closed: boolean };


export class AgyCreditVerificationCoordinator {
  private readonly needs = new Map<string, CreditNeed>();
  private running = false;
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly d: AgyCreditVerificationDeps) {}

  private now(): number { return this.d.now?.() ?? Date.now(); }
  private log(line: string): void { try { this.d.log?.(`[antigravity-credits] ${line}`); } catch { /* @silent-fallback-ok — logging only */ } }

  /** Helper C's `ownerCreditVerificationNeeded`: remember the account and work the need at once. */
  onNeeded(e: { accountId: string | null; home: string; expectedEmail?: string | null; basis: AgyCreditFloorBasis; mode?: AgyLaunchMode; reopenClosure?: boolean }): void {
    const mode: AgyLaunchMode = e.mode === 'interactive' ? 'interactive' : DEFAULT_RUN_MODE;
    const key = `${e.accountId ?? e.home}|${mode}`;
    const reopenClosure = !!e.reopenClosure || !!this.needs.get(key)?.reopenClosure;
    const need: CreditNeed = { accountId: e.accountId, email: e.expectedEmail ?? null, home: agyHomeForPurpose(e.home, 'work'), basis: e.basis, mode, ...(reopenClosure ? { reopenClosure } : {}) };
    this.needs.set(key, need);
    const cd = this.d.acceptedCdHash();
    if (cd) {
      const f = readCreditVerificationAsks(this.d.stateDir);
      const rec = f.byCdHash[askKeyFor(cd, need)];
      if (rec) { rec.lastNeedAt = new Date(this.now()).toISOString(); writeAsks(this.d.stateDir, f); }
    }
    void this.tick().catch((err) => this.log(`tick failed: ${err instanceof Error ? err.message : String(err)}`));
  }

  /** A wall event (or the periodic tick) retries deferred and waiting needs. */
  start(intervalMs = 5 * 60_000): void {
    if (this.timer) return;
    this.timer = setInterval(() => { void this.tick().catch(() => undefined); }, intervalMs);
    this.timer.unref?.();
  }
  stop(): void { if (this.timer) clearInterval(this.timer); this.timer = null; }

  pending(): CreditNeed[] { return [...this.needs.values()]; }

  /**
   * Work every open need once. One verification run at a time per machine. A tick asked
   * for while one is in flight (onNeeded starts one; the periodic timer or a wall event
   * may start another) never runs beside it: two concurrent ticks would both pass the
   * checks before the first takes its hold, and the second would fail on the first's
   * own hold. It runs once the in-flight tick ends (callers asking meanwhile share it),
   * so it sees the state that tick left (e.g. 'waiting-for-owner' once the card is out,
   * never a second card). A need the in-flight tick closed (it ran) is reported with
   * that run's result.
   */
  tick(): Promise<VerificationTick[]> {
    if (!this.inflight) return this.startTick().then((es) => es.map((e) => e.result));
    if (this.queued) return this.queued;
    const prev = this.inflight;
    const q: Promise<VerificationTick[]> = prev.catch((): TickEntry[] => []).then(async (prevEntries) => {
      if (this.queued === q) this.queued = null;
      const next = await (this.inflight ?? this.startTick());
      return [...prevEntries.filter((e) => e.closed).map((e) => e.result), ...next.map((e) => e.result)];
    });
    this.queued = q;
    return q;
  }

  private inflight: Promise<TickEntry[]> | null = null;
  private queued: Promise<VerificationTick[]> | null = null;

  private startTick(): Promise<TickEntry[]> {
    const p: Promise<TickEntry[]> = this.tickOnce().finally(() => { if (this.inflight === p) this.inflight = null; });
    this.inflight = p;
    return p;
  }

  private async tickOnce(): Promise<TickEntry[]> {
    const out: TickEntry[] = [];
    for (const [key, need] of [...this.needs]) {
      const r = await this.work(need);
      // A run (verified or not) closes the need: the account stays off when it did not
      // verify, and the next refusal raises a fresh need under the ask-again rules.
      const closed = r.state === 'verified' || r.state === 'ran';
      if (closed) this.needs.delete(key);
      out.push({ key, result: r, closed });
    }
    return out;
  }

  private async work(need: CreditNeed): Promise<VerificationTick> {
    const cd = this.d.acceptedCdHash();
    if (!cd) return { state: 'no-version' };
    if (agyCreditVerified(this.d.machineDir, cd, agyCreditAccountKey(need.accountId, need.home), need.mode)) {
      // Round 2: a closure raised after the version was already verified still reopens
      // (the verified record is the proof); otherwise it would stay shut forever.
      // Only a record verified AFTER the closure proves anything about it: an older record
      // (e.g. one a swallowed cancel-write left standing) keeps the account closed.
      if (need.reopenClosure && verifiedAfterClosure(this.d.machineDir, cd, need)) this.reopenClosure(need, 'the version was verified for this account after the closure');
      return { state: 'verified' };
    }
    if (this.running) return { state: 'running' };
    const nowMs = this.now();
    const authority = this.authority(need, cd, nowMs);
    if ('state' in authority) return authority;
    const wall = this.d.wallEvidence(need.accountId, nowMs);
    if (!wall || !wall.atWall) return { state: 'waiting-for-wall' };
    return this.run(need, cd, authority.authority, wall, authority.viaGrant);
  }

  /** The grant if it covers one more run today; otherwise the owner's Face ID card. */
  private authority(need: CreditNeed, cd: string, nowMs: number):
    | { authority: { kind: 'owner-face-id' | 'standing-spend-grant'; ref: string }; viaGrant: StandingSpendGrant | null }
    | VerificationTick {
    const grant = this.d.readGrant();
    const askKey = askKeyFor(cd, need);
    if (grant) {
      // One grant run per version, account and mode, on ANY machine: a run that did not
      // verify waits out the cool-off (the latest run, here or on a peer, decides).
      const g = creditGrantRunDecision({ last: this.latestGrantRun(askKey), spentTodayUsd: this.spentToday(nowMs), dailyUsd: grant.dailyUsd, nowMs });
      if (g === 'cooling-off') return { state: 'cooling-off' };
      if (g === 'run') {
        return { authority: { kind: 'standing-spend-grant', ref: `discretionary $${grant.dailyUsd}/day (${grant.source})` }, viaGrant: grant };
      }
    }
    const f = readCreditVerificationAsks(this.d.stateDir);
    // B2: the record must be this account's (a record for another account authorizes nothing).
    let rec: CreditVerificationAsk | undefined = f.byCdHash[askKey];
    if (rec && rec.accountId !== need.accountId) rec = undefined;
    const board = this.d.workBoard();
    const port = board ? creditVerificationCardPort(board) : null;
    if (rec && !rec.decision && port) {
      const read = port.read(rec.cardId);
      if (read.state === 'approved' || read.state === 'declined') {
        rec.decision = { kind: read.state, at: read.at, principal: read.principal };
        writeAsks(this.d.stateDir, f);
      } else if (read.state === 'gone' || nowMs - Date.parse(rec.askedAt) > CREDIT_VERIFICATION_CARD_TTL_MS) {
        rec.decision = { kind: 'no-answer', at: new Date(nowMs).toISOString() };
        writeAsks(this.d.stateDir, f);
      }
    }
    if (rec?.decision?.kind === 'approved' && !rec.usedAt) {
      return { authority: { kind: 'owner-face-id', ref: `work card ${rec.cardId} approved by ${rec.decision.principal ?? 'owner'} at ${rec.decision.at}` }, viaGrant: null };
    }
    if (rec && !rec.decision) return { state: 'waiting-for-owner' };
    if (rec?.decision && rec.decision.kind !== 'approved') {
      // Ask again only after a fresh refusal and the cool-off (the ask-again rule).
      // Should-fix 4: the cool-off runs from the decline (or the no-answer), not from the ask.
      if (creditReaskDecision({ sinceMs: Date.parse(rec.decision.at), lastNeedAtMs: rec.lastNeedAt ? Date.parse(rec.lastNeedAt) : null, nowMs }) === 'hold') return { state: 'declined' };
    }
    if (rec?.usedAt && rec.decision?.kind === 'approved') {
      // The one approved run was used and did not verify: a new ask follows the same rule.
      if (creditReaskDecision({ sinceMs: Date.parse(rec.usedAt), lastNeedAtMs: rec.lastNeedAt ? Date.parse(rec.lastNeedAt) : null, nowMs }) === 'hold') return { state: 'declined' };
    }
    if (!port) return { state: 'no-board' };
    const asks = (rec?.asks ?? 0) + 1;
    const cardId = creditVerificationCardId(this.d.agentId, askKey, asks);
    const created = port.create(buildCreditVerificationCard(cardId, { id: need.accountId, email: need.email }, need.basis, need.mode));
    if (!created.ok && !created.exists) { this.log(`owner card not created: ${created.error}`); return { state: 'no-board' }; }
    rec = { cdHash: cd, accountId: need.accountId, email: need.email, cardId, askedAt: new Date(nowMs).toISOString(), asks };
    f.byCdHash[askKey] = rec;
    writeAsks(this.d.stateDir, f);
    const who = need.email ?? need.accountId ?? 'an Antigravity account';
    const forWhat = need.mode === 'interactive' ? 'conversations' : 'agent work';
    this.d.ownerLine(
      `I stopped using the Antigravity account ${who} for ${forWhat}: it may have AI credits, and this version of Antigravity has not been checked to keep ${forWhat} off paid credits. `
      + `There is one approval waiting for you in the Instar app (Work, Needs you) to run that check once.`,
      `agy-credit-verification:${askKey}:${asks}`,
    );
    return { state: 'asked' };
  }

  private async run(need: CreditNeed, cd: string, authority: { kind: 'owner-face-id' | 'standing-spend-grant'; ref: string }, wall: WallEvidence, grant: StandingSpendGrant | null): Promise<VerificationTick> {
    const accountKey = agyCreditAccountKey(need.accountId, need.home);
    const overflowSetting = await this.d.overflowSetting(need).catch((): OverflowSetting => 'unreadable');
    if (overflowSetting !== 'on') {
      // D121: the run would prove nothing; no run until the setting reads on (re-read every tick).
      return { state: 'overflow-not-on' };
    }
    // D124: the ceiling is checked against the remaining daily grant (owner approval: the
    // card names "up to one run's worth"), and reserved in the PAYG lane's ledger first.
    const nowMs0 = this.now();
    const remaining = grant ? grant.dailyUsd - this.spentToday(nowMs0) : AGY_VERIFICATION_RUN_BOOKED_USD;
    const askKey = askKeyFor(cd, need);
    if (remaining < AGY_VERIFICATION_RUN_BOOKED_USD) return { state: 'over-grant' };
    const ledger = this.d.spendLedger();
    if (!ledger) { this.log('no spend ledger: the verification run is not started'); return { state: 'no-ledger' }; }
    this.running = true;
    let holdId: string | null = null;
    let reserveId: string | null = null;
    try {
      const begin = await beginAgyCreditVerificationHold({
        home: need.home, accountId: need.accountId, cdHash: cd, mode: need.mode, authority, wall,
        overflowSetting, localLiveRuns: this.d.localLiveRuns(need.accountId),
        ackFromHolders: this.d.ackFns.ackFromHolders, releaseHolders: this.d.ackFns.releaseHolders,
        nowMs: nowMs0,
      });
      if (!begin.ok) {
        this.log(`hold not taken: ${begin.why}${(begin as { deferred?: boolean }).deferred ? ' (retried at the next wall event)' : ''}`);
        return { state: (begin as { deferred?: boolean }).deferred ? 'deferred' : 'hold-refused' };
      }
      holdId = begin.holdId;
      const g = this.d.gates(need, holdId);
      if (!g.admit) { this.log(`gates refused the verification launch: ${g.reason}`); return { state: 'gate-refused' }; }
      const callId = creditVerificationCallId(askKey, nowMs0);
      try {
        const r = await ledger.reserve({
          keyRef: AGY_VERIFICATION_LEDGER_KEY, door: 'antigravity-ai-credits', modelId: 'agy-default',
          reserveUsd: AGY_VERIFICATION_RUN_BOOKED_USD, leaseEpoch: 0,
          admitOnlyUnderCaps: { perCallCeilingUsd: AGY_VERIFICATION_RUN_BOOKED_USD, ...(grant ? { dailyCapUsd: grant.dailyUsd } : {}) },
          // Should-fix 5: stable per (version, account, mode, attempt day), so the PAYG
          // ledger dedupes a repeat; a deduped reservation means today's run was already booked.
          // Round 2: the ledger dedupes only a matching request digest (no digest = conflict).
          callId,
          requestSha256: crypto.createHash('sha256').update(callId).digest('hex'),
          caller: 'agy-credit-verification', component: 'antigravity',
        });
        if (r.deduped) {
          this.log(`today's verification run for ${askKey} is already booked: not run again today`);
          return { state: 'already-booked-today' };
        }
        reserveId = r.reserveId;
      } catch (err) {
        // A callId conflict is the same day's booking under an older digest: already booked.
        if (err instanceof Error && err.name === 'CallIdConflictError') {
          this.log(`today's verification run for ${askKey} is already booked (callId conflict): not run again today`);
          return { state: 'already-booked-today' };
        }
        this.log(`spend reservation refused: ${err instanceof Error ? err.message : String(err)}`);
        return { state: 'over-grant' };
      }
      // The approval (or the grant's share) is spent from here: one run, whatever its result.
      // Should-fix 6: only an owner approval is consumed; a grant run never touches the card record.
      if (authority.kind === 'owner-face-id') this.markUsed(askKey, need.accountId, 'started');
      const before = await this.d.readCredits(need.home).catch(() => null);
      let run: { outcome: VerificationRunOutcome; logShowsOverride?: boolean | null };
      try { run = await this.d.runMinimal(need.home, need.mode); } catch { run = { outcome: 'failed' }; }
      const after = await this.d.readCredits(need.home).catch(() => null);
      const overflowSettingAtTest = await this.d.overflowSetting(need).catch((): OverflowSetting => 'unreadable');
      const result = recordAgyCreditVerification({
        home: need.home, holdId, machineDir: this.d.machineDir, overflowSettingAtTest, runOutcome: run.outcome, before, after,
        ...(run.logShowsOverride !== undefined ? { logShowsOverride: run.logShowsOverride } : {}),
        nowMs: this.now(),
      });
      // Settle: no balance drop = nothing spent; otherwise the ceiling (the drop is bounded by it).
      const spentUsd = before !== null && after !== null && after >= before ? 0 : AGY_VERIFICATION_RUN_BOOKED_USD;
      try { await ledger.settle(AGY_VERIFICATION_LEDGER_KEY, reserveId, spentUsd, spentUsd === 0 ? { noCharge: true } : undefined); } catch (err) { this.log(`spend settle failed: ${err instanceof Error ? err.message : String(err)}`); }
      const detail = `agy ${cd.slice(0, 12)} (${need.mode}), account ${need.email ?? need.accountId ?? '?'}: run ${run.outcome}, credits ${before ?? 'unread'} → ${after ?? 'unread'}, setting ${overflowSettingAtTest}, ${result.verified ? 'verified' : `not verified (${result.why})`}`;
      if (authority.kind === 'owner-face-id') this.markUsed(askKey, need.accountId, detail);
      // B1: a verified run reopens an account the credit-overflow repair closed.
      if (result.verified && need.reopenClosure) this.reopenClosure(need, 'the verified run');
      if (grant) {
        try {
          const gf = readCreditVerificationAsks(this.d.stateDir);
          gf.grantRuns = { ...(gf.grantRuns ?? {}), [askKey]: { at: new Date(this.now()).toISOString(), verified: result.verified } };
          writeAsks(this.d.stateDir, gf);
        } catch (err) { this.log(`grant-run record write failed: ${err instanceof Error ? err.message : String(err)}`); }
        try {
          appendDiscretionarySpend(this.d.stateDir, {
            at: new Date(this.now()).toISOString(),
            what: `Antigravity AI-credit override verification, ${need.mode} mode (one turn at the quota wall)`,
            bookedUsd: AGY_VERIFICATION_RUN_BOOKED_USD,
            authority: authority.ref,
            detail,
          });
        } catch (err) { this.log(`spend ledger write failed: ${err instanceof Error ? err.message : String(err)}`); }
      }
      const who = need.email ?? need.accountId ?? 'the Antigravity account';
      const forWhat = need.mode === 'interactive' ? 'conversations' : 'agent work';
      this.d.ownerLine(result.verified
        ? `I checked that Antigravity keeps ${forWhat} off paid AI credits on ${who} (the balance did not change), so the account is back in use for ${forWhat} on this version.`
        : `I checked whether Antigravity keeps ${forWhat} off paid AI credits on ${who}, and could not confirm it${result.why === 'balance-dropped' ? ': the balance dropped' : ''}. The account stays off for ${forWhat} on this version.`,
      `agy-credit-verification-result:${cd}:${accountKey}:${need.mode}`);
      this.log(detail);
      return { state: 'ran', verified: result.verified, ...(result.verified ? {} : { why: result.why }) };
    } finally {
      if (holdId) {
        endAgyCreditVerificationHold(need.home, holdId);
        await this.d.ackFns.releaseHolders(holdId).catch(() => undefined);
      }
      this.running = false;
    }
  }

  private reopenClosure(need: CreditNeed, why: string): void {
    try { reopenAgyHome(need.home); this.log(`${need.home}: credit closure reopened (${why})`); } catch (err) { this.log(`closure reopen failed: ${err instanceof Error ? err.message : String(err)}`); }
  }

  /** This machine's discretionary spend today plus what identity-verified peers booked today. */
  private spentToday(nowMs: number): number {
    const day = new Date(nowMs).toISOString().slice(0, 10);
    let usd = discretionarySpentToday(this.d.stateDir, nowMs);
    for (const p of this.peerShares()) if (p.spent.day === day) usd += p.spent.usd;
    return usd;
  }

  /** The latest grant run for the key, here or on a peer. */
  private latestGrantRun(askKey: string): GrantRun | null {
    const runs = [readCreditVerificationAsks(this.d.stateDir).grantRuns?.[askKey], ...this.peerShares().map((p) => p.grantRuns[askKey])]
      .filter((g): g is GrantRun => !!g && Number.isFinite(Date.parse(g.at)));
    runs.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    return runs[0] ?? null;
  }

  private peerShares(): readonly CreditGrantShare[] {
    try { return this.d.peerGrantShares?.() ?? []; } catch { return []; /* @silent-fallback-ok — no peer view: this machine's own records decide */ }
  }

  private markUsed(askKey: string, accountId: string | null, result: string): void {
    const f = readCreditVerificationAsks(this.d.stateDir);
    const rec = f.byCdHash[askKey];
    if (!rec || rec.accountId !== accountId || rec.decision?.kind !== 'approved') return;
    rec.usedAt = rec.usedAt ?? new Date(this.now()).toISOString();
    rec.result = result;
    writeAsks(this.d.stateDir, f);
  }
}

// ── Reader-side evidence (pure) ─────────────────────────────────────────────

export interface ReadingLike { fiveHourRemainingPct: number | null; weeklyRemainingPct: number | null; measuredAtMs: number }
export interface WallLike { untilMs: number; setAtMs: number; source?: string }

/** How old an at-the-wall reading may be (helper C's AGY_WALL_CONFIRMATION_MAX_AGE_MS). */
const WALL_EVIDENCE_MAX_AGE_MS = 10 * 60_000;

/**
 * D120: is the account ALREADY at its quota wall, by the reader? A fresh reading showing a
 * window at 0 % is the evidence; failing that, a live wall raised in the last 10 minutes
 * (a run's own quota error). Nothing here pushes an account toward the wall.
 */
export function agyWallEvidence(reading: ReadingLike | null, wall: WallLike | null, nowMs: number): WallEvidence | null {
  if (reading && nowMs - reading.measuredAtMs <= WALL_EVIDENCE_MAX_AGE_MS && reading.measuredAtMs <= nowMs + 60_000) {
    const zero = (v: number | null) => v !== null && v <= 0;
    if (zero(reading.fiveHourRemainingPct) || zero(reading.weeklyRemainingPct)) {
      return { atWall: true, observedAtMs: reading.measuredAtMs, source: 'quota reader: a window at 0%' };
    }
  }
  if (wall && wall.untilMs > nowMs && nowMs - wall.setAtMs <= WALL_EVIDENCE_MAX_AGE_MS) {
    return { atWall: true, observedAtMs: wall.setAtMs, source: `quota wall (${wall.source ?? 'run error'})` };
  }
  return null;
}

/**
 * D108: the credit watch's "near the wall" test — within one lane seed of the wall, or at
 * it. No reading counts as near (one cheap /credits read, fail closed).
 */
export function agyNearWall(reading: ReadingLike | null, wallActive: boolean, seed: { fiveHourPct: number; weeklyPct: number }): boolean {
  if (wallActive || !reading) return true;
  const near = (v: number | null, s: number) => v === null || v <= s;
  return near(reading.fiveHourRemainingPct, seed.fiveHourPct) || near(reading.weeklyRemainingPct, seed.weeklyPct);
}

/** The run's result as the verification records it (a quota error is the expected, passing case). */
export function verificationOutcomeOf(r: { ok: boolean; kind?: string; creditOverflowOn?: boolean }): { outcome: VerificationRunOutcome; logShowsOverride: boolean | null } {
  if (r.creditOverflowOn) return { outcome: r.ok ? 'completed' : 'failed', logShowsOverride: false };
  if (r.ok) return { outcome: 'completed', logShowsOverride: null };
  return { outcome: r.kind === 'quota-exhausted' ? 'quota-error' : 'failed', logShowsOverride: null };
}

/**
 * D121: the AI-credit overflow setting from the Antigravity settings page text. Conservative:
 * only a line that names AI credits together with overflow (or "use AI credits") and carries
 * an explicit on/off word counts; anything else is 'unreadable' (no run). The page wording
 * has not been confirmed against the live page yet, so an unmatched page fails closed.
 */
export function agyOverflowSettingFromPageText(text: string): OverflowSetting {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    if (!/ai[\s-]*credit/i.test(l) || !/(overflow|use ai[\s-]*credits)/i.test(l)) continue;
    const window = [l, lines[i + 1] ?? '', lines[i + 2] ?? ''].join(' ');
    const on = /\b(on|enabled|turned on)\b/i.test(window);
    const off = /\b(off|disabled|turned off)\b/i.test(window);
    if (on && !off) return 'on';
    if (off && !on) return 'off';
    return 'unreadable';
  }
  return 'unreadable';
}
