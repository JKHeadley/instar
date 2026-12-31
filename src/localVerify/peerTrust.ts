/**
 * How far a peer's `main` green is trusted (docs/specs/local-verify-peer-result-trust.md, D2).
 *
 * Lease-holder state, persisted in `state/local-verify/peer-trust.json`:
 *  - the LOCAL ANCHOR: the last main green this machine ran itself on the head current at its start;
 *  - the SECOND CLOCK (`notLocallyVerifiedAt`): when the first merge this machine has not verified
 *    itself was seen. Peers can never move it, so main turns suspect at most `unverifiedSuspectMs`
 *    after that merge whatever peers report;
 *  - `locallyVerified`: heads this machine verified green itself (the only "already covered" set
 *    while main is routed local);
 *  - `peerMainGreens`: which peer reported which head green, under which verifier and policy;
 *  - `quarantine`: peers no longer sent `main` after a same-head disagreement;
 *  - `durations`: this machine's recent local main verify durations (the refresh age is derived from them);
 *  - `holding`: the lease holding this state belongs to (see `holdingDecision`).
 *
 * Pure apart from `readPeerTrust` / `writePeerTrust`.
 */
import fs from 'node:fs';
import path from 'node:path';

export const PEER_TRUST_LIMITS = Object.freeze({
  peerMainGreensKept: 50,
  locallyVerifiedKept: 20,
  durationsKept: 10,
  /** Upper cap on the refresh age: this machine checks main itself at least this often (under the 6 h suspect bound, with room for a local run). */
  refreshCapMs: 4 * 60 * 60 * 1000,
  /** How old saved proof of a local main check may be after a restart. */
  receiptMaxAgeMs: 2.5 * 60 * 60 * 1000,
});

export interface PeerMainGreen { head: string; peer: string; verifierVersion: string; policyHash: string; at: number }
export interface QuarantineEntry { head: string; at: number; arbitrated: boolean }
export interface ArbitrationMarker { attemptId: string; peer: string; head: string; forPeer: string; requestDigest: string; sentAt: number }

export interface PeerTrustState {
  v: 1;
  /**
   * `since` (docs/specs/local-verify-peer-works-through-restart.md C.1): the first lease epoch of this
   * unbroken holding. Set on first creation, on every reset, and on a keep that finds it missing or
   * invalid (a record written before this field never vouches for an earlier dispatch); unchanged on an
   * ordinary keep.
   */
  holding: { holder: string | null; epoch: number | null; since?: number | null } | null;
  anchor: { head: string; finishedAt: string; verifierVersion?: string; policyHash?: string; machineId?: string; nodeVersion?: string; fullEvidence?: true } | null;
  notLocallyVerifiedAt: number | null;
  locallyVerified: string[];
  peerMainGreens: PeerMainGreen[];
  quarantine: Record<string, QuarantineEntry>;
  arbitration: ArbitrationMarker | null;
  durations: number[];
  /**
   * The newest equal-tree credit of a `main` head, kept so a compatible restart can re-prove it
   * instead of running that head again. Absent until a clean credit is recorded; dropped with the
   * rest of this state when the holding is broken. Never an authority by itself: see
   * `LocalVerifyService.restoreCreditedMainAtStartup`.
   */
  mainCredit?: MainCreditReceipt | null;
  /**
   * The green `main` head whose only blemish is a test that passed on its second try, so it left no
   * receipt. A restart on exactly this head knows why the receipt is missing and leaves the full check
   * to the clock. Gone when a check of the head is ordered and when the holding is broken.
   */
  mainSecondTry?: { head: string; verifierVersion: string; policyHash: string; nodeVersion: string };
  /**
   * When a retry-history persistence failure was recorded (ISO time). Written with the same trust
   * write that strips the anchor's full evidence, so a restart refuses the saved retry history even
   * when the history file itself could not be rewritten as not known. Cleared only after a clean
   * main established in a later process state has been durably saved as the new history. Dropped
   * with the rest of this state when the holding is broken, which refuses the history anyway.
   */
  retryHistoryInvalidatedAt?: string | null;
  /**
   * Pull requests handed over for landing on a main their run never saw (landingApart.ts), each open until
   * a complete pass has run on a main that holds its landing. Null: the file could not be read, so an open
   * one may be forgotten and no other is let through. Kept when the holding is broken: main keeps them too.
   */
  openSurvivors?: number[] | null;
  /** Per open survivor: when it was handed over (ms), and its own commit on main once GitHub names it. */
  survivorLandings?: Record<string, { at: number; mainSha: string | null }>;
  /** The last red of GitHub's run of main that was told (hostMain.ts, hostRedKey); absent once that run is green. */
  hostRedTold?: { key: string; at: number };
}

/** The saved survivors, or null when the saved value cannot be trusted. */
export function readOpenSurvivors(s: PeerTrustState): number[] | null {
  const v: unknown = s.openSurvivors === undefined ? [] : s.openSurvivors;
  return Array.isArray(v) && v.every((pr) => Number.isSafeInteger(pr) && pr > 0) ? v : null;
}

/**
 * What a credited `main` head was credited on. It stores no baseline time: after a restart the
 * baseline is read again from the evidence itself (the full-evidence anchor for a signed import,
 * the run's own finish time for a local run), so this record cannot make a baseline look newer.
 */
export interface MainCreditReceipt {
  head: string;
  tree: string;
  pr: number;
  prHead: string;
  proofBaseSha: string;
  evidenceSource: 'signed-import' | 'local-run';
  /** The signed import's attempt id; null for a local run. */
  attemptId: string | null;
  creditedAt: string;
  /** Credits used since the independent baseline, this head's included (0 when a local run set the baseline). */
  credits: number;
  machineId: string;
  verifierVersion: string;
  policyHash: string;
  nodeVersion: string;
  /** The full-evidence anchor a signed-import credit's baseline came from; null for a local run. */
  anchor: { head: string; finishedAt: string } | null;
  /** This release followed the credited landing. Its sole parent must be head.
   * It shares the original credit count, timestamp and evidence. */
  followingRelease?: { head: string; tree: string; delta: string };
  /**
   * A release-carried credit (Operations release-proof-20261218.md): the evidence is keyed by the tested
   * base (`proofBaseSha`) and has the tested tree; the landing's parent is the certified release. A restart
   * re-proves the release and the prediction from these before restoring. Its baseline is always the anchor.
   */
  releaseCarried?: { release: string; testedBase: string; testedTree: string; releaseDelta: string; predictedTree: string };
}

const RECEIPT_SHA_RE = /^[0-9a-f]{40}$/;

/** Shape check only (pure). Every field is compared with live evidence by the caller. */
export function validMainCreditReceipt(value: unknown, maxCredits: number): value is MainCreditReceipt {
  if (!value || typeof value !== 'object') return false;
  const r = value as Partial<MainCreditReceipt>;
  const text = (x: unknown): x is string => typeof x === 'string' && x.length > 0;
  const sha = (x: unknown): x is string => typeof x === 'string' && RECEIPT_SHA_RE.test(x);
  if (!sha(r.head) || !sha(r.tree) || !sha(r.prHead) || !sha(r.proofBaseSha)) return false;
  if (typeof r.pr !== 'number' || !Number.isSafeInteger(r.pr) || r.pr <= 0) return false;
  if (!text(r.creditedAt) || !Number.isFinite(Date.parse(r.creditedAt))) return false;
  if (!text(r.machineId) || !text(r.verifierVersion) || !text(r.policyHash) || !text(r.nodeVersion)) return false;
  if (typeof r.credits !== 'number' || !Number.isSafeInteger(r.credits)) return false;
  const a0 = r.anchor as { head?: unknown; finishedAt?: unknown } | null | undefined;
  const anchorOk = !!a0 && sha(a0.head) && text(a0.finishedAt) && Number.isFinite(Date.parse(a0.finishedAt));
  if (r.followingRelease !== undefined) {
    const release = r.followingRelease;
    if (!release || !sha(release.head) || release.head === r.head || !sha(release.tree)
      || typeof release.delta !== 'string' || !/^[0-9a-f]{64}$/.test(release.delta)) return false;
  }
  if (r.releaseCarried !== undefined) {
    // Carried: the run tested the pre-release tree, so it is never the baseline: one or more credits, an anchor.
    const c = r.releaseCarried as Partial<NonNullable<MainCreditReceipt['releaseCarried']>> | null;
    if (!c || !sha(c.release) || !sha(c.testedBase) || !sha(c.testedTree) || !sha(c.predictedTree)
      || typeof c.releaseDelta !== 'string' || !/^[0-9a-f]{64}$/.test(c.releaseDelta)) return false;
    if (c.testedBase !== r.proofBaseSha || c.predictedTree !== r.tree || c.release === c.testedBase) return false;
    if (r.credits < 1 || r.credits > maxCredits || !anchorOk) return false;
    if (r.evidenceSource === 'local-run') return r.attemptId === null;
    return r.evidenceSource === 'signed-import' && text(r.attemptId);
  }
  if (r.evidenceSource === 'local-run') {
    // A local run of the exact tree is its own baseline: it uses no credit and needs no anchor.
    return r.credits === 0 && r.attemptId === null && r.anchor === null;
  }
  if (r.evidenceSource !== 'signed-import') return false;
  const a = r.anchor as { head?: unknown; finishedAt?: unknown } | null | undefined;
  return r.credits >= 1 && r.credits <= maxCredits && text(r.attemptId)
    && !!a && sha(a.head) && text(a.finishedAt) && Number.isFinite(Date.parse(a.finishedAt));
}

export function emptyPeerTrust(): PeerTrustState {
  return { v: 1, holding: null, anchor: null, notLocallyVerifiedAt: null, locallyVerified: [], peerMainGreens: [], quarantine: {}, arbitration: null, durations: [] };
}

/** The lease-holder state that is reset when holding is broken (everything but the measured durations and the open survivors). A new holding starts at its own epoch. */
export function resetHoldingState(s: PeerTrustState, holding: PeerTrustState['holding']): PeerTrustState {
  return { ...emptyPeerTrust(), durations: s.durations, ...(s.openSurvivors !== undefined ? { openSurvivors: s.openSurvivors } : {}), ...(s.survivorLandings ? { survivorLandings: s.survivorLandings } : {}), ...(s.hostRedTold ? { hostRedTold: s.hostRedTold } : {}), holding: holding ? { ...holding, since: holding.epoch } : null };
}

/** Is `since` a usable holding start (a safe integer)? */
export function holdingSinceValid(h: PeerTrustState['holding']): boolean {
  return !!h && typeof h.since === 'number' && Number.isSafeInteger(h.since);
}

/**
 * The holding record after a readable `keep` naming this machine at `epoch`: created with `since = epoch`
 * when absent, given `since = epoch` when its `since` is missing or invalid, otherwise moved to the new
 * epoch with `since` unchanged. Pure.
 */
export function keptHolding(h: PeerTrustState['holding'], self: string, epoch: number | null): NonNullable<PeerTrustState['holding']> {
  if (!h || !holdingSinceValid(h)) return { holder: self, epoch, since: epoch };
  return { holder: self, epoch, since: h.since };
}

export interface LeaseRead { unreadable?: boolean; holds: boolean; epoch: number | null; holder: string | null }

/**
 * Is this the same unbroken holding the state was recorded under?
 *  - `skip`: the read is unreadable: decide nothing.
 *  - `keep`: holder = self and the epoch is the recorded one or the recorded one + 1 (a server takes a
 *    new epoch on every boot; another machine's acquisition in between would consume at least one more),
 *    or both epochs are null (no lease view: a single machine). The holding record moves to this epoch.
 *  - `other-holder`: a readable read naming another machine (the caller needs two in a row before deleting).
 *  - `reset`: holder = self but the epoch jumped by 2 or more (or went backwards): the holding was broken.
 *  - `not-held`: no one holds it (holder null) or this machine does not: nothing to keep or reset yet.
 */
export function holdingDecision(stored: PeerTrustState['holding'], read: LeaseRead, self: string): 'skip' | 'keep' | 'other-holder' | 'reset' | 'not-held' {
  if (read.unreadable) return 'skip';
  if (read.holder !== null && read.holder !== self) return 'other-holder';
  if (!read.holds || read.holder === null && read.epoch !== null) return 'not-held';
  if (read.epoch !== null && (!Number.isSafeInteger(read.epoch) || read.epoch < 0)) return 'skip';
  if (!stored) return 'keep';
  if (stored.holder !== self || (stored.epoch !== null && (!Number.isSafeInteger(stored.epoch) || stored.epoch < 0))) return 'reset';
  if (stored.epoch === null && read.epoch === null) return 'keep';
  // A null read while a numbered epoch is on record is a lease view that could not say: decide nothing.
  if (read.epoch === null) return 'skip';
  if (stored.epoch === null) return 'reset';
  const gap = read.epoch - stored.epoch;
  return gap === 0 || gap === 1 ? 'keep' : 'reset';
}

/** Verify a recent local full-run receipt in the same unbroken holding. */
export function matchingLocalMainReceipt(
  state: PeerTrustState,
  expected: { head: string; machineId: string; verifierVersion: string; policyHash: string; nodeVersion: string; now: number },
  lease: LeaseRead,
): NonNullable<PeerTrustState['anchor']> | null {
  const anchor = state.anchor;
  if (anchor?.fullEvidence !== true || anchor.head !== expected.head || anchor.machineId !== expected.machineId
    || anchor.verifierVersion !== expected.verifierVersion || anchor.policyHash !== expected.policyHash
    || anchor.nodeVersion !== expected.nodeVersion
    || !state.holding || !lease.holds || holdingDecision(state.holding, lease, expected.machineId) !== 'keep') return null;
  const finishedAt = Date.parse(anchor.finishedAt);
  if (!Number.isFinite(finishedAt) || finishedAt > expected.now
    || expected.now - finishedAt >= PEER_TRUST_LIMITS.receiptMaxAgeMs) return null;
  return anchor;
}

/**
 * When peers stop serving `main` here: `suspectMs` − 1.5 × p90 of the last 10 local main durations,
 * capped at `capMs` (4 h), no floor. `null` = not enough measurements yet (main stays local). `<= 0` = peers
 * never serve main on this machine (its own runs leave no room inside the bound).
 */
export function refreshAgeMs(durations: readonly number[], suspectMs: number, capMs: number = PEER_TRUST_LIMITS.refreshCapMs): number | null {
  const d = durations.filter((x) => Number.isFinite(x) && x >= 0).slice(-PEER_TRUST_LIMITS.durationsKept);
  if (d.length < PEER_TRUST_LIMITS.durationsKept) return null;
  const sorted = [...d].sort((a, b) => a - b);
  const p90 = sorted[Math.min(sorted.length - 1, Math.ceil(0.9 * sorted.length) - 1)];
  return Math.min(capMs, suspectMs - 1.5 * p90);
}

/** The latest `hour` o'clock (this machine's local time) at or before `now`. */
export function lastLocalHour(now: number, hour: number): number {
  const d = new Date(now);
  d.setHours(hour, 0, 0, 0);
  // The hour is set again: on a day whose clock change skips it, the step back would keep the shifted hour.
  if (d.getTime() > now) { d.setDate(d.getDate() - 1); d.setHours(hour, 0, 0, 0); }
  return d.getTime();
}

/** May a `main` verify go to a peer right now (before the per-peer quarantine check)? */
export function peerMainRoutingAllowed(s: PeerTrustState, now: number, suspectMs: number, capMs?: number): { allowed: boolean; why: 'no-anchor' | 'unmeasured' | 'refresh-age' | 'too-slow' | null } {
  if (!s.anchor) return { allowed: false, why: 'no-anchor' };
  const age = refreshAgeMs(s.durations, suspectMs, capMs);
  if (age === null) return { allowed: false, why: 'unmeasured' };
  if (age <= 0) return { allowed: false, why: 'too-slow' };
  if (s.notLocallyVerifiedAt !== null && now - s.notLocallyVerifiedAt > age) return { allowed: false, why: 'refresh-age' };
  return { allowed: true, why: null };
}

/** The older of the two unverified clocks (null = nothing unverified). */
export function olderClock(a: number | null, b: number | null): number | null {
  if (a === null) return b;
  if (b === null) return a;
  return Math.min(a, b);
}

/** A peer green to remember for the disagreement rule (bounded, newest last, one per head and peer). */
export function rememberPeerGreen(s: PeerTrustState, g: PeerMainGreen): void {
  s.peerMainGreens = [...s.peerMainGreens.filter((x) => !(x.head === g.head && x.peer === g.peer)), g].slice(-PEER_TRUST_LIMITS.peerMainGreensKept);
}

/** Peers that reported exactly this head green under the same verifier version and policy. */
export function peersGreenOn(s: PeerTrustState, head: string, verifierVersion: string, policyHash: string): string[] {
  return [...new Set(s.peerMainGreens.filter((g) => g.head === head && g.verifierVersion === verifierVersion && g.policyHash === policyHash).map((g) => g.peer))];
}

export function noteLocallyVerified(s: PeerTrustState, head: string): void {
  s.locallyVerified = [...s.locallyVerified.filter((h) => h !== head), head].slice(-PEER_TRUST_LIMITS.locallyVerifiedKept);
}

export function noteDuration(s: PeerTrustState, ms: number): void {
  if (!Number.isFinite(ms) || ms < 0) return;
  s.durations = [...s.durations, ms].slice(-PEER_TRUST_LIMITS.durationsKept);
}

function isState(o: unknown): o is PeerTrustState {
  if (!o || typeof o !== 'object') return false;
  const s = o as Partial<PeerTrustState>;
  return s.v === 1 && Array.isArray(s.locallyVerified) && Array.isArray(s.peerMainGreens) && Array.isArray(s.durations)
    && !!s.quarantine && typeof s.quarantine === 'object';
}

/** Unreadable or malformed reads as empty (no anchor, no quarantine): the safe direction. */
export function readPeerTrust(file: string): PeerTrustState {
  try {
    const o = JSON.parse(fs.readFileSync(file, 'utf-8')) as unknown;
    if (isState(o)) return { ...emptyPeerTrust(), ...o };
  } catch (e) { // @silent-fallback-ok: no peer-trust state yet, or unreadable: reads as no anchor, which keeps main local
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return emptyPeerTrust();
  }
  return { ...emptyPeerTrust(), openSurvivors: null };
}

export function writePeerTrust(file: string, s: PeerTrustState): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(s)); /* state-registry: local-verify-peer-trust */
  fs.renameSync(tmp, file);
}
