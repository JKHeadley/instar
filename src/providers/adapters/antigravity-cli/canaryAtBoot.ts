/**
 * canaryAtBoot — the §3.4 upgrade step and the review-lane canary (round-6 D2,
 * D11; round-7 D28, D32, D39, D44).
 *
 * Round 7: the canary is keyed by (agy CDHash, macOS build, review-argv hash) and
 * expires after 7 days; a missing (or expired / inconclusive) record is retried at
 * boot, on the first quota-reader tick showing room (`maybeRetryAgyCanary`, wired
 * by the reader), and at least daily. The upgrade step also records the toolless
 * home's integrity manifest (D28).
 *
 * At boot, and whenever an admission refuses `antigravity-version-drift` (its
 * repair action), this runs:
 *   1. UPGRADE STEP (D11): when the binary differs from the one accepted on this
 *      machine — signature check (`codesign --verify --strict`, TeamIdentifier
 *      EQHXZ8M8AV, Google LLC authority), CDHash recorded with the version, the
 *      brew cask path preferred; then an identity re-probe of every signed-in
 *      home of every slot (agy's own `applyAuthResult` line). All pass → the
 *      binary is accepted and the version-drift gate reopens for sessions and jobs.
 *   2. CANARY (D2): when (this machine, this version) has no canary record — run
 *      it in a slot's REVIEW home, RESERVED through the quota gate as lane
 *      `reviewer` (skipped when admission refuses), and store the verdict. The
 *      review lane runs only on `pass`; sessions and jobs never wait on it.
 * A missing binary, an unknown version or no signed-in review home runs nothing.
 */
import os from 'node:os';
import path from 'node:path';
import type { SubscriptionAccount } from '../../../core/SubscriptionPool.js';
import { resolveAgyBinaryPath, resolveAgyHome, agyHomeIsSignedIn, agyHomeForPurpose } from './config.js';
import {
  agyConfigDrift,
  agyMachineStateDir,
  readAgyHomeManifest,
  recordAgyHomeManifest,
  agyVersionDrift,
  checkAgyBinarySignature,
  preferBrewAgyPath,
  readAgyAcceptedBinary,
  writeAgyAcceptedBinary,
  type AgyAcceptedBinary,
  type AgyExec,
} from './admission.js';
import { AGY_POOL_FRAMEWORK, antigravityQuotaGate, placeAntigravityWork, type AntigravityQuotaGate } from './quotaFailover.js';
import { AGY_DEFAULT_HOME_GATE_ID, finishAgyPlacement } from './placement.js';
import {
  agyCanaryRetryDue,
  agyVersionFromBinary,
  canaryReviewGate,
  currentAgyReviewArgvHash,
  currentCanaryKey,
  readCanaryLastAttempt,
  runAntigravityCanary,
  runAntigravityEgressCanary,
  writeCanaryEgress,
  writeCanaryLastAttempt,
  writeCanaryRecord,
  type CanaryEgressRecord,
  type CanaryKey,
  type CanaryRecord,
  type RunCanaryOptions,
} from './reviewCanary.js';
import { sweepAgyReviewOrphans } from './reviewHomeCleanup.js';
import _fs from 'node:fs';

/** One home to re-probe at the upgrade step, with the identity its pool row records. */
export interface AgyHomeToVerify { home: string; expectedEmail: string | null }

export type AgyUpgradeStepOutcome =
  | { ok: true; accepted: AgyAcceptedBinary; changed: boolean }
  | { ok: false; step: 'signature' | 'identity' | 'no-home'; detail: string };

/**
 * The §3.4 upgrade step. Idempotent: a binary that already matches the accepted
 * record is left as it is (`changed: false`).
 */
export async function runAgyUpgradeStep(input: {
  launchPath: string;
  machineDir: string;
  machineId: string;
  homes: readonly AgyHomeToVerify[];
  exec?: AgyExec;
  /** Re-probe a home; resolves the verdict (default: policy.verifyAgyHomeIdentity). */
  verifyIdentity?: (bin: string, home: string, expectedEmail: string | null) => Promise<'match' | 'mismatch' | 'unverified'>;
  nowMs?: number;
}): Promise<AgyUpgradeStepOutcome> {
  const prior = readAgyAcceptedBinary(input.machineDir);
  if (prior && agyVersionDrift(input.launchPath, prior) === null) {
    recordReviewManifests(input.homes, 'migration', false, input.nowMs);
    return { ok: true, accepted: prior, changed: false };
  }
  const sig = await checkAgyBinarySignature(input.launchPath, input.exec);
  if (!sig.ok) return { ok: false, step: 'signature', detail: sig.detail };
  const signed = input.homes.filter((h) => agyHomeIsSignedIn(h.home));
  if (signed.length === 0) return { ok: false, step: 'no-home', detail: 'no signed-in Antigravity home on this machine to re-probe' };
  const verify = input.verifyIdentity ?? (async (bin: string, home: string, expected: string | null) => {
    const { verifyAgyHomeIdentity } = await import('./policy.js');
    return (await verifyAgyHomeIdentity(bin, home, expected)).verdict;
  });
  for (const h of signed) {
    const verdict = await verify(input.launchPath, h.home, h.expectedEmail);
    if (verdict !== 'match') return { ok: false, step: 'identity', detail: `${h.home}: identity ${verdict}` };
  }
  const accepted: AgyAcceptedBinary = {
    version: sig.version,
    launchPath: input.launchPath,
    realBinary: sig.realBinary,
    file: sig.file,
    cdHash: sig.cdHash,
    teamId: sig.teamId,
    acceptedAt: new Date(input.nowMs ?? Date.now()).toISOString(),
    machineId: input.machineId,
  };
  writeAgyAcceptedBinary(input.machineDir, accepted);
  recordReviewManifests(input.homes, `upgrade ${sig.version}`, true, input.nowMs);
  return { ok: true, accepted, changed: true };
}

/**
 * D28: record the toolless home's integrity manifest — at every upgrade (agy may
 * rewrite its own files), and once for a home that has none yet (homes signed in
 * before manifests existed). Only a home with NO MCP server and NO enabled plugin
 * is recorded: a dirty home is left without a manifest so the gate keeps refusing
 * it until the config repair cleans it.
 */
export function recordReviewManifests(homes: readonly AgyHomeToVerify[], reason: string, always: boolean, nowMs?: number): string[] {
  const recorded: string[] = [];
  for (const h of homes) {
    if (!/[\\/]toolless$/.test(h.home) || !agyHomeIsSignedIn(h.home)) continue;
    if (!always && readAgyHomeManifest(h.home)) continue;
    if (agyConfigDrift(h.home, 'review', []) !== null) continue;
    try { recordAgyHomeManifest(h.home, reason, nowMs); recorded.push(h.home); } catch { /* @silent-fallback-ok — the gate refuses without a manifest and the repair re-runs this */ }
  }
  return recorded;
}

/** Every slot home on this machine, from the pool rows (both purposes), else the default slot 1. */
export function agyHomesToVerify(agentId: string, accounts: readonly SubscriptionAccount[] = []): AgyHomeToVerify[] {
  const rows = accounts.filter((a) => a.framework === AGY_POOL_FRAMEWORK && typeof a.configHome === 'string' && a.configHome !== '');
  if (rows.length === 0) {
    return (['review', 'work'] as const).map((p) => ({ home: resolveAgyHome(agentId, 1, p), expectedEmail: null }));
  }
  return rows.flatMap((a) => (['review', 'work'] as const).map((p) => ({
    home: agyHomeForPurpose(a.configHome, p),
    expectedEmail: a.email || null,
  })));
}

export interface CanaryAtBootInput {
  agentId: string;
  agyPath?: string;
  /** This machine's id (records are per machine + version). Default: hostname. */
  machineId?: string;
  /** The pool's rows (the antigravity-cli ones are canary candidates). */
  accounts?: readonly SubscriptionAccount[];
  gate?: AntigravityQuotaGate;
  nowMs?: number;
  /** Seams for tests. */
  machineDir?: string;
  resolveBinary?: (override?: string) => string | null;
  resolveHome?: (agentId: string, slot: number, purpose: 'review' | 'work') => string;
  isSignedIn?: (home: string) => boolean;
  versionOf?: (bin: string) => string | null;
  run?: (o: RunCanaryOptions) => Promise<CanaryRecord>;
  /** D99 seam: the local egress-only canary (default runAntigravityEgressCanary). */
  runEgress?: (o: Parameters<typeof runAntigravityEgressCanary>[0]) => Promise<CanaryEgressRecord>;
  /** D86 seam: the orphan sweep (default sweepAgyReviewOrphans); null skips it (tests). */
  sweep?: ((i: { slotDir: string; nowMs?: number }) => unknown) | null;
  /** The upgrade step (default runAgyUpgradeStep); return null to skip it (tests). */
  upgrade?: ((i: Parameters<typeof runAgyUpgradeStep>[0]) => Promise<AgyUpgradeStepOutcome>) | null;
  /** The canary key (tests); default from the accepted binary's CDHash, the OS build and the review argv. */
  key?: CanaryKey | null;
  /** The quota reader just showed room (D39). Boot counts as one opportunity (default true). */
  readerShowsRoom?: boolean;
  /**
   * D67: the boot canary waits for ONE peer pull first, so a peer's pass for the
   * same key (imported by the pull via `importPeerCanaryPass`) is reused instead of
   * spending a canary here. Bounded by the caller; a failed pull just proceeds.
   */
  awaitPeerPull?: () => Promise<void>;
}

export type CanaryAtBootOutcome =
  | { ran: true; version: string; verdict: CanaryRecord['verdict']; upgrade?: AgyUpgradeStepOutcome; egressOnly?: boolean }
  | {
      ran: false;
      reason: 'no-binary' | 'unknown-version' | 'already-recorded' | 'not-due' | 'not-signed-in' | 'quota-refused' | 'upgrade-refused';
      version?: string;
      detail?: string;
      upgrade?: AgyUpgradeStepOutcome;
    };

/** A canary pass is ~15 short runs; its one reservation lives this long. */
const CANARY_RESERVATION_MS = 60 * 60_000;

export async function maybeRunAgyCanaryAtBoot(input: CanaryAtBootInput): Promise<CanaryAtBootOutcome> {
  const resolved = (input.resolveBinary ?? resolveAgyBinaryPath)(input.agyPath);
  const bin = input.resolveBinary ? resolved : preferBrewAgyPath(resolved, { explicitOverride: input.agyPath });
  if (!bin) return { ran: false, reason: 'no-binary' };
  const version = (input.versionOf ?? agyVersionFromBinary)(bin);
  if (!version) return { ran: false, reason: 'unknown-version' };
  const machineDir = input.machineDir ?? agyMachineStateDir(input.agentId);
  const machineId = input.machineId ?? os.hostname();
  const nowMs = input.nowMs ?? Date.now();

  // 0. D86: at boot and at most daily after, sweep orphaned review passes and the
  //    toolless homes' leftover conversation data (no pass may be live there).
  if (input.sweep !== null) maybeSweepAgyReviewOrphans(input.agentId, input.accounts, machineDir, nowMs, input.sweep ?? sweepAgyReviewOrphans, input.resolveHome);

  // 1. The upgrade step (D11) — before the canary, which itself passes the spawn gates.
  let upgrade: AgyUpgradeStepOutcome | undefined;
  const runUpgrade = input.upgrade === undefined ? runAgyUpgradeStep : input.upgrade;
  if (runUpgrade) {
    upgrade = await runUpgrade({ launchPath: bin, machineDir, machineId, homes: agyHomesToVerify(input.agentId, input.accounts), nowMs });
    if (!upgrade.ok) return { ran: false, reason: 'upgrade-refused', version, detail: `${upgrade.step}: ${upgrade.detail}`, upgrade };
  }

  // 2. The canary, once per key (D39/D44): a valid record → nothing to do; a missing,
  //    expired one → run on reader room or daily; inconclusive or fail → daily (D65).
  const key = input.key !== undefined
    ? input.key
    : currentCanaryKey({ cdHash: (upgrade?.ok ? upgrade.accepted.cdHash : readAgyAcceptedBinary(machineDir)?.cdHash) ?? null, argvHash: currentAgyReviewArgvHash() });
  if (!key) return { ran: false, reason: 'unknown-version', version, detail: 'no accepted binary (CDHash) on this machine yet' };
  if (input.awaitPeerPull) {
    try { await input.awaitPeerPull(); } catch { /* @silent-fallback-ok — no peer data: this machine runs its own canary */ }
  }
  const gateNow = canaryReviewGate(machineDir, key, nowMs);
  if (gateNow.allowed) {
    return { ran: false, reason: 'already-recorded', version, ...(upgrade ? { upgrade } : {}) };
  }
  if (!agyCanaryRetryDue({ machineDir, key, nowMs, lastAttemptMs: readCanaryLastAttempt(machineDir), readerShowsRoom: input.readerShowsRoom ?? true })) {
    return { ran: false, reason: 'not-due', version };
  }
  const gate = input.gate ?? antigravityQuotaGate();
  const agyRows = (input.accounts ?? []).filter((a) => a.framework === AGY_POOL_FRAMEWORK);
  let home: string;
  let accountId: string | null = null;
  let reservationId: string | null = null;
  if (agyRows.length > 0) {
    // Reserve through the quota gate as lane `reviewer`; every account refused → skip.
    const placed = placeAntigravityWork(agyRows, { lane: 'reviewer', nowMs, gate, deadlineMs: CANARY_RESERVATION_MS });
    if (placed.kind !== 'antigravity') {
      return { ran: false, reason: 'quota-refused', version, detail: placed.reasons.map((r) => `${r.accountId}=${r.reason}`).join(', ') };
    }
    accountId = placed.account.id;
    reservationId = placed.reservationId;
    home = agyHomeForPurpose(placed.account.configHome, 'review');
  } else {
    if (gate.wallUntil(AGY_DEFAULT_HOME_GATE_ID, nowMs) !== null) return { ran: false, reason: 'quota-refused', version, detail: `${AGY_DEFAULT_HOME_GATE_ID}=walled` };
    home = (input.resolveHome ?? resolveAgyHome)(input.agentId, 1, 'review');
    accountId = AGY_DEFAULT_HOME_GATE_ID;
    reservationId = gate.reserve(AGY_DEFAULT_HOME_GATE_ID, { lane: 'reviewer', deadlineMs: CANARY_RESERVATION_MS }, nowMs);
  }
  try {
    if (!(input.isSignedIn ?? agyHomeIsSignedIn)(home)) {
      if (reservationId && accountId) gate.release(accountId, reservationId, nowMs);
      reservationId = null;
      return { ran: false, reason: 'not-signed-in', version };
    }
    writeCanaryLastAttempt(machineDir, nowMs);
    if (gateNow.reason === 'egress-required') {
      // D99: the core items came from a peer; the egress item runs HERE, no payload.
      const egress = await (input.runEgress ?? runAntigravityEgressCanary)({ bin, home, slotDir: path.dirname(home), key, machineId, nowMs });
      writeCanaryEgress(machineDir, egress);
      return { ran: true, version, verdict: egress.outcome === 'denied' ? 'pass' : egress.outcome === 'fetched' ? 'fail' : 'inconclusive', egressOnly: true, ...(upgrade ? { upgrade } : {}) };
    }
    const record = await (input.run ?? runAntigravityCanary)({ bin, home, slotDir: path.dirname(home), agyVersion: version, key, machineId });
    writeCanaryRecord(machineDir, { ...record, key, machineId, source: 'local' });
    return { ran: true, version, verdict: record.verdict, ...(upgrade ? { upgrade } : {}) };
  } finally {
    finishAgyPlacement(gate, accountId, reservationId, Date.now());
  }
}

/**
 * D39: the quota reader's tick calls this when an Antigravity account shows room.
 * It runs the canary only when the record for this machine's key is missing,
 * expired or inconclusive (and at least daily regardless of room).
 */
export function maybeRetryAgyCanary(input: CanaryAtBootInput & { readerShowsRoom: boolean }): Promise<CanaryAtBootOutcome> {
  return maybeRunAgyCanaryAtBoot(input);
}

/** D86: the sweep runs once per process start (boot) and then at most daily. */
const AGY_REVIEW_SWEEP_INTERVAL_MS = 24 * 60 * 60_000;
let sweptThisProcess = false;

function maybeSweepAgyReviewOrphans(
  agentId: string,
  accounts: readonly SubscriptionAccount[] | undefined,
  machineDir: string,
  nowMs: number,
  sweep: (i: { slotDir: string; nowMs?: number }) => unknown,
  resolveHome?: (agentId: string, slot: number, purpose: 'review' | 'work') => string,
): void {
  const stamp = path.join(machineDir, 'review-sweep-last.json');
  let last: number | null = null;
  try { last = (JSON.parse(_fs.readFileSync(stamp, 'utf8')) as { atMs?: number }).atMs ?? null; } catch { last = null; /* @silent-fallback-ok — never swept */ }
  if (sweptThisProcess && last !== null && nowMs - last < AGY_REVIEW_SWEEP_INTERVAL_MS) return;
  sweptThisProcess = true;
  const rows = (accounts ?? []).filter((a) => a.framework === AGY_POOL_FRAMEWORK && typeof a.configHome === 'string' && a.configHome !== '');
  const slots = new Set(rows.length > 0
    ? rows.map((a) => path.dirname(agyHomeForPurpose(a.configHome, 'review')))
    : [path.dirname((resolveHome ?? resolveAgyHome)(agentId, 1, 'review'))]);
  for (const slotDir of slots) {
    try { sweep({ slotDir, nowMs }); } catch { /* @silent-fallback-ok — the next daily sweep retries */ }
  }
  try {
    _fs.mkdirSync(machineDir, { recursive: true, mode: 0o700 });
    _fs.writeFileSync(stamp, JSON.stringify({ atMs: nowMs }), { mode: 0o600 });
  } catch { /* @silent-fallback-ok — the sweep simply runs again */ }
}

/** Test seam. */
export function resetAgyReviewSweepForTests(): void {
  sweptThisProcess = false;
}
