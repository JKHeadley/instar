/**
 * Quota admission for the antigravity-cli lanes (spec
 * docs/specs/antigravity-ai-pro-lane.md §6.4). Pure: the caller supplies the
 * freshest reading of the model group the run draws on, the wall state, the
 * outstanding reservations and the run's own estimate.
 *
 * The rule, in order:
 *   1. A local wall (set by an exhaustion response) refuses until its reset, unless a
 *      reading measured after the wall shows room.
 *   2. Known evidence first: any KNOWN window of a recent reading whose effective
 *      remaining (reading − outstanding reservations − this run's estimate) is below
 *      its threshold refuses, even when the other window is unknown.
 *   3. Every known window permits: admitted on the reading (`reading`), or, when a
 *      window is unknown, admitted and booked `unmeasured`.
 *   4. A missing or stale reading: admitted in every lane and booked `unmeasured`.
 *      There is no blind floor (Justin: no unnecessary limitations; the previous
 *      one-review-per-five-hours floor had no evidence and no clause-6 basis). The
 *      backstop is agy's own exhaustion response, which sets the wall.
 *
 * The thresholds are config the agent may change with a logged reason.
 */

import { SafeFsExecutor } from '../../../core/SafeFsExecutor.js';
import { agyLogFirstAuthEmail, agyOwnLogRecords } from './observability/sessionId.js';
import { execFile as _execFile } from 'node:child_process';
import _crypto from 'node:crypto';
import _fs from 'node:fs';
import _os from 'node:os';
import _path from 'node:path';
import { agyHomeForPurpose, agySlotFolderOf, agyTokenPath, resolveAgyHome, type AgyHomePurpose } from './config.js';
import { agyMcpEntryHash, readAgyHomeMcpServers, readAgyManagedMcp } from './workHomeMcp.js';
import { agyHooksDrift } from './workHomeHooks.js';

export type { AgyHomePurpose };

/**
 * - `reviewer`: a read-only review pass.
 * - `job`: a scheduled headless run.
 * - `session`: an interactive topic session.
 */
export type AntigravityLane = 'reviewer' | 'job' | 'session';

/** The model group a run draws on (Antigravity meters them separately, §6.1). */
export type AntigravityQuotaGroup = 'gemini' | 'claude-gpt';

/** Percent of each window. */
export interface QuotaCost { fiveHourPct: number; weeklyPct: number }

export interface AntigravityAdmissionInput {
  lane: AntigravityLane;
  nowMs: number;
  /** The run's group's remaining percentages from the freshest good reading, or null. */
  reading: { fiveHourRemainingPct: number | null; weeklyRemainingPct: number | null; measuredAtMs: number } | null;
  thresholds?: { minFiveHourPct?: number; minWeeklyPct?: number; maxReadingAgeMs?: number };
  /** Local wall from an exhaustion response: no admission before this instant ... */
  wallUntilMs?: number | null;
  /** ... unless a reading measured after this instant shows room (spec §6.4). */
  wallSetAtMs?: number | null;
  /** Sum of every outstanding reservation on this account and group (spec §6.4). */
  outstandingReservations?: QuotaCost;
  /** This run's own estimated cost (laneEstimate). */
  candidateEstimate?: QuotaCost;
  /**
   * @deprecated The blind floor is gone (spec §6.4, 2026-12-01). Accepted and ignored so
   * existing callers keep compiling until they drop it.
   */
  blindPassesInWindow?: number;
}

export type AntigravityAdmission =
  | { admit: true; basis: 'reading' | 'unmeasured' }
  | { admit: false; reason: 'walled' | 'quota-reserve' | AgySpawnRefusal };

export const ANTIGRAVITY_ADMISSION_DEFAULTS = {
  minFiveHourPct: 20,
  minWeeklyPct: 15,
  maxReadingAgeMs: 90 * 60_000,
} as const;

/**
 * Seed estimates per lane (spec §6.4). They are FLOORS: the estimate is
 * max(measured median, seed). A session's seed is per hour of the session.
 */
export const ANTIGRAVITY_SEED_ESTIMATES: Readonly<Record<AntigravityLane, QuotaCost>> = Object.freeze({
  reviewer: { fiveHourPct: 1, weeklyPct: 0.25 },
  job: { fiveHourPct: 3, weeklyPct: 0.75 },
  session: { fiveHourPct: 2, weeklyPct: 0.5 },
});

/** A run's estimated cost: the measured median per window, never below the lane's seed. */
export function laneEstimate(
  lane: AntigravityLane,
  measuredMedian?: Partial<QuotaCost> | null,
  sessionHours = 1,
): QuotaCost {
  const seed = ANTIGRAVITY_SEED_ESTIMATES[lane];
  const scale = lane === 'session' ? Math.max(1, sessionHours) : 1;
  const pick = (median: number | undefined, floor: number) =>
    Math.max(typeof median === 'number' && Number.isFinite(median) ? median : 0, floor) * scale;
  return { fiveHourPct: pick(measuredMedian?.fiveHourPct, seed.fiveHourPct), weeklyPct: pick(measuredMedian?.weeklyPct, seed.weeklyPct) };
}

/**
 * The group a run's model draws on: a Claude or GPT model run inside agy uses the
 * `claude-gpt` group; every other model (Gemini, or none named) uses `gemini`.
 */
export function quotaGroupForModel(model?: string | null): AntigravityQuotaGroup {
  const m = (model ?? '').trim().toLowerCase();
  return /^(claude|gpt|o\d)/.test(m) || /(^|[/-])(claude|gpt)/.test(m) ? 'claude-gpt' : 'gemini';
}

export function decideAntigravityAdmission(input: AntigravityAdmissionInput): AntigravityAdmission {
  const minFive = input.thresholds?.minFiveHourPct ?? ANTIGRAVITY_ADMISSION_DEFAULTS.minFiveHourPct;
  const minWeek = input.thresholds?.minWeeklyPct ?? ANTIGRAVITY_ADMISSION_DEFAULTS.minWeeklyPct;
  const maxAge = input.thresholds?.maxReadingAgeMs ?? ANTIGRAVITY_ADMISSION_DEFAULTS.maxReadingAgeMs;

  const r = input.reading;
  const recent = r !== null && input.nowMs >= r.measuredAtMs && input.nowMs - r.measuredAtMs <= maxAge;
  const wallActive = input.wallUntilMs != null && input.nowMs < input.wallUntilMs;
  const readingAfterWall = recent && input.wallSetAtMs != null && r!.measuredAtMs > input.wallSetAtMs;
  if (wallActive && !readingAfterWall) return { admit: false, reason: 'walled' };

  if (!recent) return { admit: true, basis: 'unmeasured' };

  const effective = (remaining: number | null, reserved: number | undefined, estimate: number | undefined) =>
    remaining === null ? null : remaining - (reserved ?? 0) - (estimate ?? 0);
  const five = effective(r!.fiveHourRemainingPct, input.outstandingReservations?.fiveHourPct, input.candidateEstimate?.fiveHourPct);
  const week = effective(r!.weeklyRemainingPct, input.outstandingReservations?.weeklyPct, input.candidateEstimate?.weeklyPct);

  // Known evidence first: a known window below its threshold refuses, whatever the other says.
  if ((five !== null && five < minFive) || (week !== null && week < minWeek)) {
    return { admit: false, reason: 'quota-reserve' };
  }
  return five !== null && week !== null
    ? { admit: true, basis: 'reading' }
    : { admit: true, basis: 'unmeasured' };
}

// ════════════════════════════════════════════════════════════════════════════
// Spawn gates (spec §3.2 steps 1, 2, 4, 5, 6; round-6 decision D11).
//
// Checked before EVERY agy spawn in every lane, from one entry: `runAgySpawnGates`,
// which the process-wide quota gate's `peek` calls before its quota decision (so
// `placeAntigravityWork`, the reviewer door, the session placement and the job
// placement all pass through it). Order, cheapest first (round-7 D33), with the
// binary verified before anything touches the account home (D24):
//   1. owner work (T3) — a conversation is the account owner's own, confirmed live;
//               jobs and reviews are the agent's own work.
//   2. home   — the lane's home ('review' → toolless, 'work' → tools) holds agy's
//               token file. EXISTENCE IS ONLY A SYMBOL (adversarial P1).
//   3. closed — a home closed after a run's own log named another account, or
//               showed paid-credit overflow, stays closed until repaired.
//   4. config — tools home: no MCP entry Instar did not write, and Instar's set
//               present (D57); toolless home: no MCP server, no enabled plugin (D44).
//   5. integrity (review lane only, D28) — the toolless `.gemini/` tree hashes to
//               the manifest recorded at sign-in or the §3.4 upgrade step.
//   6. version — the binary matches the one accepted at the last upgrade step
//               (signature, TeamIdentifier EQHXZ8M8AV, CDHash checked then), compared
//               on its stat only (D32: dev, ino, size, mtime, ctime; no codesign here).
//   (quota follows, in the caller's peek.)
//   7. identity — for the CHOSEN candidate only (D33), async, before the spawn:
//               `confirmAgyChosenIdentity` uses the cached `applyAuthResult` line
//               (probe or run log, 10-min expiry, refreshed ahead of expiry) or runs
//               one 15 s `agy models` probe; timeout = unverified = refused.
// After the run, `checkAgyRunLog` corroborates (D24): a log naming another account
// discards the result and closes the home; a log showing paid-credit use closes it.
// Every refusal except a member's conversation is agent-fixable and goes to the
// agent's repair queue (DegradationReporter, internal; a registered repair action
// runs), NEVER Needs-you. A mismatch is repaired by re-signing the home in as the
// RECORDED identity via the §3.3 hand-off (D52); the owner hears only when that
// needs a physical step, through the hand-off's own one-action item.
// ════════════════════════════════════════════════════════════════════════════


export type AgySpawnRefusal =
  | 'antigravity-not-signed-in'
  | 'antigravity-work-home-not-signed-in'
  | 'antigravity-identity-unverified'
  | 'antigravity-identity-mismatch'
  | 'antigravity-config-drift'
  | 'antigravity-version-drift'
  | 'antigravity-home-integrity'
  | 'antigravity-credit-overflow'
  /** D117/D118: AI credits may be > 0 and no verification record exists for this agy code-signature hash. */
  | 'antigravity-credit-override-unverified'
  /** D118/D120: a verification run holds this account exclusively. */
  | 'antigravity-credit-verification-hold'
  /**
   * B3: this agent has Antigravity switched on but the spawn gates are not installed yet
   * (the boot window) or their wiring failed. Every spawn waits; nothing is admitted unchecked.
   */
  | 'antigravity-gates-not-ready'
  | 'antigravity-not-owner-work';

/** Which home a lane runs in (D1): review passes + canary → toolless; sessions + jobs → tools. */
export function agyPurposeForLane(lane: AntigravityLane): AgyHomePurpose {
  return lane === 'reviewer' ? 'review' : 'work';
}

/** The home a lane must use, given a pool row's configHome (the slot folder or either of its homes). */
export function agyHomeForLane(configHome: string, lane: AntigravityLane): string {
  return agyHomeForPurpose(configHome, agyPurposeForLane(lane));
}

/** Where the work came from (T3). The server confirms a conversation's session is live. */
export type AgyWorkOrigin =
  | { kind: 'job' }
  | { kind: 'review' }
  | {
      kind: 'conversation';
      /** The conversation's bound principal relative to the account owner. */
      principal: 'owner' | 'member' | 'unknown';
      /** The server itself confirmed the session is live (never a `self-reported:*` id). */
      sessionConfirmedLive: boolean;
    };

/**
 * A conversation's principal for T3: on an agent with no team members other than the
 * owner, every conversation is the owner's; otherwise the bound principal decides.
 */
export function agyConversationPrincipal(input: {
  teamHasOtherMembers: boolean;
  boundPrincipalIsOwner: boolean | null;
}): 'owner' | 'member' | 'unknown' {
  if (!input.teamHasOtherMembers) return 'owner';
  if (input.boundPrincipalIsOwner === true) return 'owner';
  if (input.boundPrincipalIsOwner === false) return 'member';
  return 'unknown';
}

// ── version facts (D11: brew path preferred, code-signature hash recorded) ──────

export const AGY_EXPECTED_TEAM_ID = 'EQHXZ8M8AV';
export const AGY_EXPECTED_AUTHORITY = 'Developer ID Application: Google LLC';
export const AGY_BREW_WRAPPER_PATH = '/opt/homebrew/bin/agy';

/**
 * Prefer the Homebrew cask path (D11): when the brew wrapper exists and the caller
 * was not explicitly configured to another binary, the cask is what we run, so the
 * version we record is the cask's and an upgrade is a deliberate `brew upgrade`.
 */
export function preferBrewAgyPath(
  resolved: string | null,
  opts: { explicitOverride?: string; brewPath?: string; exists?: (p: string) => boolean } = {},
): string | null {
  if (opts.explicitOverride && opts.explicitOverride.trim() !== '') return opts.explicitOverride;
  const brew = opts.brewPath ?? AGY_BREW_WRAPPER_PATH;
  const exists = opts.exists ?? ((p: string) => { try { return _fs.existsSync(p); } catch { return false; /* @silent-fallback-ok — absent */ } });
  if (exists(brew)) return brew;
  return resolved;
}

/**
 * The real binary behind a launch path. The cask's wrapper is a short bash script
 * (`exec "<Caskroom>/…/antigravity" "$@"`); the signature and version belong to the
 * binary it execs. Any other path resolves through realpath.
 */
export function agyRealBinary(launchPath: string): string {
  let real = launchPath;
  try { real = _fs.realpathSync(launchPath); } catch { /* @silent-fallback-ok — keep the given path */ }
  try {
    const st = _fs.statSync(real);
    if (st.isFile() && st.size > 0 && st.size <= 4096) {
      const text = _fs.readFileSync(real, 'utf8');
      if (text.startsWith('#!')) {
        const m = text.match(/exec\s+"([^"]+)"/);
        if (m && m[1]) return m[1];
      }
    }
  } catch {
    // @silent-fallback-ok — an unreadable launch path keeps its realpath; the version check then reports drift.
  }
  return real;
}

/** The cask version from a Caskroom path (`…/antigravity-cli/1.5.21,…/antigravity`), or null. */
export function agyVersionFromPath(p: string): string | null {
  const m = p.match(/antigravity-cli\/(\d+\.\d+\.\d+)/);
  return m ? m[1]! : null;
}

/** Cheap file identity (D32): a change means the file was replaced or touched. */
export interface AgyFileIdentity { dev?: number; ino: number; size: number; mtimeMs: number; ctimeMs?: number }

const sameFile = (a: AgyFileIdentity, b: AgyFileIdentity): boolean =>
  a.ino === b.ino && a.size === b.size && a.mtimeMs === b.mtimeMs
  && (a.dev ?? null) === (b.dev ?? null) && (a.ctimeMs ?? null) === (b.ctimeMs ?? null);

/** launch path → (its stat, the real binary it execs): the wrapper is re-read only when it changes (D32). */
const realBinaryCache = new Map<string, { stat: AgyFileIdentity; real: string }>();

/** What the upgrade step checked and accepted for this machine's agy binary. */
export interface AgyAcceptedBinary {
  version: string;
  launchPath: string;
  realBinary: string;
  file: AgyFileIdentity;
  /** `codesign -dvvv` CDHash of the real binary. */
  cdHash: string;
  teamId: string;
  acceptedAt: string;
  machineId: string;
}

/** The sync drift check against the accepted record. Null = no drift. */
export function agyVersionDrift(
  launchPath: string,
  accepted: AgyAcceptedBinary | null,
  stat: (p: string) => AgyFileIdentity | null = statIdentity,
): string | null {
  if (!accepted) return 'no binary has been checked and accepted on this machine yet';
  const launchStat = stat(launchPath);
  if (!launchStat) return 'binary is missing';
  const cached = realBinaryCache.get(launchPath);
  let real: string;
  if (cached && sameFile(cached.stat, launchStat)) {
    real = cached.real;
  } else {
    real = agyRealBinary(launchPath);
    realBinaryCache.set(launchPath, { stat: launchStat, real });
  }
  const version = agyVersionFromPath(real);
  if (version !== accepted.version) return `binary version ${version ?? 'unknown'} differs from accepted ${accepted.version}`;
  if (real !== accepted.realBinary) return 'binary path differs from the accepted one';
  const now = stat(real);
  if (!now) return 'binary is missing';
  if (!sameFile(now, accepted.file)) return 'binary file changed since it was accepted';
  return null;
}

function statIdentity(p: string): AgyFileIdentity | null {
  try {
    const st = _fs.statSync(p);
    return { dev: st.dev, ino: st.ino, size: st.size, mtimeMs: st.mtimeMs, ctimeMs: st.ctimeMs };
  } catch {
    return null; // @silent-fallback-ok — missing binary is reported as drift by the caller
  }
}

type ExecResult = { code: number; stdout: string; stderr: string };
export type AgyExec = (file: string, args: string[]) => Promise<ExecResult>;
const defaultExec: AgyExec = (file, args) => new Promise((resolve) => {
  _execFile(file, args, { timeout: 30_000, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => {
    const code = err ? (typeof (err as { code?: unknown }).code === 'number' ? (err as { code: number }).code : 1) : 0;
    resolve({ code, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') });
  });
});

/** Parse `codesign -dvvv` output (it prints to stderr). */
export function parseCodesignDetails(text: string): { cdHash: string | null; teamId: string | null; authorities: string[] } {
  const cd = text.match(/^CDHash=([0-9a-f]{40,64})$/m);
  const team = text.match(/^TeamIdentifier=([A-Z0-9]{10})$/m);
  const authorities = [...text.matchAll(/^Authority=(.+)$/gm)].map((m) => m[1]!.trim());
  return { cdHash: cd ? cd[1]! : null, teamId: team ? team[1]! : null, authorities };
}

export type AgySignatureCheck =
  | { ok: true; realBinary: string; version: string; cdHash: string; teamId: string; file: AgyFileIdentity }
  | { ok: false; detail: string };

/**
 * The §3.4 signature check: `codesign --verify --strict`, then TeamIdentifier
 * EQHXZ8M8AV and the Google LLC Developer ID authority in `codesign -dvvv`.
 */
export async function checkAgyBinarySignature(launchPath: string, exec: AgyExec = defaultExec): Promise<AgySignatureCheck> {
  const real = agyRealBinary(launchPath);
  const version = agyVersionFromPath(real);
  if (!version) return { ok: false, detail: `cannot read the agy version from ${real}` };
  const file = statIdentity(real);
  if (!file) return { ok: false, detail: `agy binary missing at ${real}` };
  const verify = await exec('/usr/bin/codesign', ['--verify', '--strict', real]);
  if (verify.code !== 0) return { ok: false, detail: `codesign --verify failed: ${(verify.stderr || verify.stdout).trim().slice(0, 200)}` };
  const details = await exec('/usr/bin/codesign', ['-dvvv', real]);
  const parsed = parseCodesignDetails(`${details.stdout}\n${details.stderr}`);
  if (parsed.teamId !== AGY_EXPECTED_TEAM_ID) return { ok: false, detail: `unexpected TeamIdentifier ${parsed.teamId ?? 'none'}` };
  // codesign prints the leaf authority with its team: "Developer ID Application: Google LLC (EQHXZ8M8AV)".
  const googleAuthority = (a: string): boolean => a === AGY_EXPECTED_AUTHORITY || a === `${AGY_EXPECTED_AUTHORITY} (${AGY_EXPECTED_TEAM_ID})`;
  if (!parsed.authorities.some(googleAuthority)) return { ok: false, detail: 'Google LLC Developer ID authority missing' };
  if (!parsed.cdHash) return { ok: false, detail: 'no CDHash in codesign output' };
  return { ok: true, realBinary: real, version, cdHash: parsed.cdHash, teamId: parsed.teamId, file };
}

// ── machine-level state: accepted binary (per machine) ─────────────────────────

/** Machine-level agy state for an agent: `~/.instar/accounts/<agentId>/antigravity-machine/`. */
export function agyMachineStateDir(agentId: string, homedir: string = _os.homedir()): string {
  return _path.join(homedir, '.instar', 'accounts', agentId, 'antigravity-machine');
}

export function agyAcceptedBinaryPath(machineDir: string): string {
  return _path.join(machineDir, 'accepted-binary.json');
}

export function readAgyAcceptedBinary(machineDir: string): AgyAcceptedBinary | null {
  try {
    const v = JSON.parse(_fs.readFileSync(agyAcceptedBinaryPath(machineDir), 'utf8')) as AgyAcceptedBinary;
    return v && typeof v.version === 'string' && typeof v.cdHash === 'string' && v.file ? v : null;
  } catch {
    return null; // @silent-fallback-ok — no accepted binary yet; the gate refuses version-drift and the upgrade step runs
  }
}

export function writeAgyPrivateJson(file: string, value: unknown): void {
  const prev = process.umask(0o077);
  try {
    _fs.mkdirSync(_path.dirname(file), { recursive: true, mode: 0o700 });
    const tmp = `${file}.${process.pid}.tmp`;
    _fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
    _fs.renameSync(tmp, file);
  } finally {
    process.umask(prev);
  }
}

export function writeAgyAcceptedBinary(machineDir: string, record: AgyAcceptedBinary): void {
  writeAgyPrivateJson(agyAcceptedBinaryPath(machineDir), record);
}

// ── config drift (D1/D11/D44) ───────────────────────────────────────────────

export function agyMcpConfigPath(home: string): string {
  return _path.join(home, '.gemini', 'config', 'mcp_config.json');
}

export function agyPluginConfigPath(home: string): string {
  return _path.join(home, '.gemini', 'config', 'config.json');
}

/** MCP server names in a home's `mcp_config.json` (an empty or absent file = none). Null = unreadable JSON. */
export function readAgyMcpServerNames(home: string): string[] | null {
  let text = '';
  try {
    text = _fs.readFileSync(agyMcpConfigPath(home), 'utf8');
  } catch {
    return []; // @silent-fallback-ok — agy writes an empty file by default; absent means no servers
  }
  if (text.trim() === '') return [];
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const servers = (parsed.mcpServers && typeof parsed.mcpServers === 'object' && !Array.isArray(parsed.mcpServers))
      ? parsed.mcpServers as Record<string, unknown>
      : {};
    return Object.keys(servers).sort();
  } catch {
    return null; // @silent-fallback-ok — unparseable is reported as drift by the caller
  }
}

/**
 * Plugins a home's `config.json` leaves ENABLED (agy 1.5.21 writes
 * `{"plugins":{"swarm":{"enabled":true}}}` by default). Null = unreadable JSON.
 */
export function readAgyEnabledPlugins(home: string): string[] | null {
  let text = '';
  try {
    text = _fs.readFileSync(agyPluginConfigPath(home), 'utf8');
  } catch {
    return []; // @silent-fallback-ok — absent config means no plugin was enabled by config
  }
  if (text.trim() === '') return [];
  try {
    const parsed = JSON.parse(text) as { plugins?: Record<string, { enabled?: unknown }> };
    const plugins = parsed && typeof parsed === 'object' && parsed.plugins && typeof parsed.plugins === 'object' ? parsed.plugins : {};
    return Object.entries(plugins).filter(([, v]) => !(v && typeof v === 'object' && v.enabled === false)).map(([k]) => k).sort();
  } catch {
    return null; // @silent-fallback-ok — unparseable is reported as drift by the caller
  }
}

/**
 * Config drift for a home. The toolless (review) home has NO MCP server and NO
 * enabled plugin — no recorded-default exemption (D44). The tools (work) home has
 * no MCP entry Instar did not write (D57, helper B's managed sidecar) and no named hook other
 * than Instar's `instar-guards` in its hooks.json. Null = no drift.
 */
export function agyConfigDrift(home: string, purpose: AgyHomePurpose, instarMcpServers: readonly string[]): string | null {
  const names = readAgyMcpServerNames(home);
  if (names === null) return 'mcp_config.json is not valid JSON';
  const parts: string[] = [];
  if (purpose === 'review') {
    if (names.length) parts.push(`MCP server(s) ${names.join(', ')}`);
  } else {
    // D57: refuse only entries Instar did not write. Instar's own entries are the
    // ones recorded in helper B's sidecar with a matching hash; B rewrites them at
    // boot and on update, so a stale or missing Instar entry is not a refusal here.
    const current = readAgyHomeMcpServers(home) ?? {};
    const managed = readAgyManagedMcp(home);
    const foreign = names.filter((n) => {
      const entry = current[n];
      return !(entry && managed[n] && agyMcpEntryHash(entry) === managed[n] && instarMcpServers.includes(n));
    });
    if (foreign.length) parts.push(`MCP server(s) Instar did not write: ${foreign.join(', ')}`);
    // Pre-tool guard hooks (docs/specs/engine-guard-hooks-agy-gemini.md §2.3): the same D57 rule.
    // A named hook other than `instar-guards`, or a hooks.json that is not valid JSON, is drift
    // (repaired by rewriteConfig); a missing or stale `instar-guards` entry is not, because the
    // spawn path writes it. Read-only.
    const hooksDrift = agyHooksDrift(home);
    if (hooksDrift) parts.push(hooksDrift);
  }
  if (purpose === 'review') {
    const plugins = readAgyEnabledPlugins(home);
    if (plugins === null) parts.push('config.json is not valid JSON');
    else if (plugins.length) parts.push(`enabled plugin(s) ${plugins.join(', ')}`);
  }
  if (parts.length === 0) return null;
  return `${purpose === 'review' ? 'review (toolless)' : 'work (tools)'} home: ${parts.join('; ')}`;
}

// ── toolless home integrity (D28) ────────────────────────────────────────────

/**
 * D72: what the toolless-home integrity hash covers.
 *
 * NAMED runtime state — agy's own per-run files, rewritten by every pass — is
 * unhashed. D72 names conversations/, brain/, implicit/, log/, history.jsonl,
 * presence/, cache/ and conversation_summaries.db; the rest of this list is the
 * per-run state observed in the slot-1 toolless home on agy 1.5.21 (2026-12-01):
 * the login and install identity (existence-only, never opened, T1), cli.log,
 * annotations/, crashes/, daemon/, persistent_terminals/, and agy's state blobs.
 *
 * Everything else is hashed: config/, settings.json, bin/, builtin/, sandbox/ and
 * any file in an unknown path, so a new file anywhere is drift. And INSIDE the
 * runtime set, an instruction-shaped file (a rule, skill, workflow, plugin or MCP
 * config, GEMINI.md, AGENTS.md…) is still hashed — a rule planted in a runtime
 * dir is caught. `cache/marketplaces/` is agy's catalogue of installable plugins,
 * refreshed by agy itself; enabling one is a config.json change, which is hashed
 * and also refused by the config gate.
 */
export const AGY_RUNTIME_STATE: readonly string[] = Object.freeze([
  'antigravity-cli/conversations/',
  'antigravity-cli/brain/',
  'antigravity-cli/implicit/',
  'antigravity-cli/log/',
  'antigravity-cli/history.jsonl',
  'antigravity-cli/presence/',
  'antigravity-cli/cache/',
  'antigravity-cli/conversation_summaries.db',
  // observed on disk (see above)
  'antigravity-cli/antigravity-oauth-token',
  'antigravity-cli/installation_id',
  'antigravity-cli/cli.log',
  'antigravity-cli/annotations/',
  'antigravity-cli/crashes/',
  'antigravity-cli/daemon/',
  'antigravity-cli/persistent_terminals/',
  'antigravity-cli/jetski_state.pbtxt',
  'antigravity-cli/jetbox_summaries_proto.pb',
]);
/** @deprecated the round-7 name of AGY_RUNTIME_STATE. */
export const AGY_INTEGRITY_EXCLUDED = AGY_RUNTIME_STATE;

/** Never hashed, never opened, wherever they sit (T1: existence-only). */
const AGY_NEVER_OPENED = new Set(['antigravity-cli/antigravity-oauth-token']);
/** Runtime subtrees where instruction-shaped names are agy's own data, not config. */
const AGY_INSTRUCTION_SCAN_SKIPPED = ['antigravity-cli/cache/marketplaces/'];

function inRuntimeState(rel: string): boolean {
  return AGY_RUNTIME_STATE.some((x) => (x.endsWith('/') ? rel.startsWith(x) : rel === x || rel.startsWith(`${x}-`)));
}

const INSTRUCTION_SEGMENT_RE = /^(\.?agents?|rules?|skills?|workflows?|plugins?|extensions?|commands?|hooks?)$/i;
const INSTRUCTION_BASENAME_RE = /(^(gemini|agents?|claude)\.md$)|((^|[-_.])(mcp|rules?|skill|workflow|plugin|hooks?)([-_.]|$))|(^skill\.md$)/i;

/** An instruction / config-shaped path, wherever it sits (D72). */
export function agyInstructionShaped(rel: string): boolean {
  const segs = rel.split('/');
  const base = segs[segs.length - 1] ?? '';
  return INSTRUCTION_BASENAME_RE.test(base) || segs.slice(0, -1).some((s) => INSTRUCTION_SEGMENT_RE.test(s));
}

/** Whether a FILE path takes part in the integrity hash. */
export function agyIntegrityHashed(rel: string): boolean {
  if (AGY_NEVER_OPENED.has(rel)) return false;
  if (!inRuntimeState(rel)) return true;
  if (AGY_INSTRUCTION_SCAN_SKIPPED.some((x) => rel.startsWith(x))) return false;
  return agyInstructionShaped(rel.replace(/^antigravity-cli\/[^/]+\/?/, ''));
}

/** Visit every hashed file under `<home>/.gemini/` (descends into runtime dirs to find planted rules). */
function walkAgyIntegrity(home: string, visit: (rel: string, abs: string, e: _fs.Dirent) => void): void {
  const root = _path.join(home, '.gemini');
  const walk = (dir: string): void => {
    let entries: _fs.Dirent[] = [];
    try { entries = _fs.readdirSync(dir, { withFileTypes: true }); } catch { return; /* @silent-fallback-ok — absent dir hashes as empty */ }
    for (const e of entries) {
      const abs = _path.join(dir, e.name);
      const rel = _path.relative(root, abs).split(_path.sep).join('/');
      if (e.isDirectory()) {
        if (AGY_INSTRUCTION_SCAN_SKIPPED.some((x) => `${rel}/`.startsWith(x))) continue;
        walk(abs);
        continue;
      }
      if (!agyIntegrityHashed(rel)) continue;
      visit(rel, abs, e);
    }
  };
  walk(root);
}

/** The hashed file list of `<home>/.gemini/` (relpath → sha256). */
export function computeAgyHomeIntegrity(home: string): Record<string, string> {
  const out: Record<string, string> = {};
  walkAgyIntegrity(home, (rel, abs, e) => {
    if (e.isSymbolicLink()) { out[rel] = `symlink:${(() => { try { return _fs.readlinkSync(abs); } catch { return '?'; } })()}`; return; }
    if (!e.isFile()) return;
    try { out[rel] = _crypto.createHash('sha256').update(_fs.readFileSync(abs)).digest('hex'); } catch { out[rel] = 'unreadable'; }
  });
  return out;
}

export interface AgyHomeManifest { files: Record<string, string>; recordedAt: string; reason: string }

export function agyHomeManifestPath(home: string): string {
  return _path.join(_path.dirname(home), `${_path.basename(home)}-manifest.json`);
}

/**
 * D84: what a toolless-home manifest may record. Only `config/`,
 * `antigravity-cli/settings.json` (keys limited to the ones Instar pins),
 * `antigravity-cli/bin/` and `antigravity-cli/builtin/` (agy's own shipped
 * skills and plugins) are recordable. Any other hashed file — a rule, skill,
 * workflow, plugin, MCP config, GEMINI.md or AGENTS.md anywhere else, including
 * inside agy's runtime folders, or any unknown file — makes recording refuse, so
 * a planted instruction can never be blessed into the baseline.
 */
export const AGY_RECORDABLE_PREFIXES: readonly string[] = Object.freeze([
  'config/',
  'antigravity-cli/bin/',
  'antigravity-cli/builtin/',
]);
export const AGY_RECORDABLE_FILES: readonly string[] = Object.freeze(['antigravity-cli/settings.json']);
/** settings.json keys Instar expects in the toolless home (the D44 pinned set). */
export const AGY_TOOLLESS_SETTINGS_KEYS: readonly string[] = Object.freeze(['useG1Credits', 'enableTerminalSandbox', 'trustedWorkspaces']);
/** Files under config/ Instar knows; any other instruction-shaped name there is refused. */
const AGY_CONFIG_INSTRUCTION_ALLOWED = new Set(['config/mcp_config.json']);

/** Why recording would be refused (empty = recordable). */
export function agyManifestRecordingViolations(home: string): string[] {
  const out: string[] = [];
  const files = computeAgyHomeIntegrity(home);
  for (const rel of Object.keys(files).sort()) {
    if (AGY_RECORDABLE_FILES.includes(rel)) continue;
    if (rel.startsWith('config/')) {
      if (agyInstructionShaped(rel.slice('config/'.length)) && !AGY_CONFIG_INSTRUCTION_ALLOWED.has(rel)) out.push(`instruction file ${rel}`);
      continue;
    }
    if (AGY_RECORDABLE_PREFIXES.some((p) => rel.startsWith(p))) continue;
    out.push(agyInstructionShaped(rel) ? `instruction file ${rel}` : `unrecordable file ${rel}`);
  }
  const settingsPath = _path.join(home, '.gemini', 'antigravity-cli', 'settings.json');
  if (_fs.existsSync(settingsPath)) {
    try {
      const parsed = JSON.parse(_fs.readFileSync(settingsPath, 'utf8')) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) out.push('settings.json is not a JSON object');
      else {
        const extra = Object.keys(parsed as Record<string, unknown>).filter((k) => !AGY_TOOLLESS_SETTINGS_KEYS.includes(k));
        if (extra.length) out.push(`settings.json has unexpected key(s) ${extra.join(', ')}`);
      }
    } catch {
      out.push('settings.json is not valid JSON');
    }
  }
  return out;
}

export class AgyManifestRefusedError extends Error {
  constructor(readonly home: string, readonly violations: readonly string[]) {
    super(`refused to record the toolless home's manifest: ${violations.slice(0, 5).join('; ')}`);
    this.name = 'AgyManifestRefusedError';
  }
}

/**
 * Record the manifest of a toolless home (at sign-in, the §3.4 upgrade step or a
 * config rewrite). D84: throws AgyManifestRefusedError — and files the drift to the
 * repair queue — when the home holds anything not recordable; no manifest is written,
 * so the review gate keeps refusing until the home is cleaned.
 */
export function recordAgyHomeManifest(home: string, reason: string, nowMs: number = Date.now()): AgyHomeManifest {
  const violations = agyManifestRecordingViolations(home);
  if (violations.length > 0) {
    const cfg = gatesConfig;
    if (cfg) emitRepair(cfg, { reason: 'antigravity-home-integrity', accountId: null, home, detail: `manifest recording refused: ${violations.slice(0, 5).join('; ')}`, expectedEmail: null }, nowMs);
    throw new AgyManifestRefusedError(home, violations);
  }
  const m: AgyHomeManifest = { files: computeAgyHomeIntegrity(home), recordedAt: new Date(nowMs).toISOString(), reason };
  writeAgyPrivateJson(agyHomeManifestPath(home), m);
  integrityCache.delete(home);
  return m;
}

export function readAgyHomeManifest(home: string): AgyHomeManifest | null {
  try {
    const m = JSON.parse(_fs.readFileSync(agyHomeManifestPath(home), 'utf8')) as AgyHomeManifest;
    return m && m.files && typeof m.files === 'object' ? m : null;
  } catch {
    return null; // @silent-fallback-ok — no manifest = integrity unknown; the gate refuses and the agent records one
  }
}

/** home → (cheap tree signature, drift answer): re-hash only when the tree's stats change. */
const integrityCache = new Map<string, { sig: string; manifestAt: string; drift: string | null }>();

function treeSignature(home: string): string {
  const parts: string[] = [];
  walkAgyIntegrity(home, (rel, abs) => {
    try { const st = _fs.lstatSync(abs); parts.push(`${rel}|${st.size}|${st.mtimeMs}|${st.ino}`); } catch { parts.push(`${rel}|gone`); }
  });
  return parts.sort().join('\n');
}

/** D28: does the toolless home still match its manifest? Null = clean. */
export function agyHomeIntegrityDrift(home: string): string | null {
  const manifest = readAgyHomeManifest(home);
  if (!manifest) return 'no integrity manifest recorded for the review home';
  const sig = treeSignature(home);
  const cached = integrityCache.get(home);
  if (cached && cached.sig === sig && cached.manifestAt === manifest.recordedAt) return cached.drift;
  const now = computeAgyHomeIntegrity(home);
  const added = Object.keys(now).filter((k) => !(k in manifest.files));
  const removed = Object.keys(manifest.files).filter((k) => !(k in now));
  const changed = Object.keys(now).filter((k) => k in manifest.files && manifest.files[k] !== now[k]);
  const drift = added.length || removed.length || changed.length
    ? `review home differs from its manifest: ${[
      added.length ? `added ${added.slice(0, 5).join(', ')}` : '',
      removed.length ? `removed ${removed.slice(0, 5).join(', ')}` : '',
      changed.length ? `changed ${changed.slice(0, 5).join(', ')}` : '',
    ].filter(Boolean).join('; ')}`
    : null;
  integrityCache.set(home, { sig, manifestAt: manifest.recordedAt, drift });
  return drift;
}

// ── identity: token existence is the symbol, agy's own log line the corroboration ──

/** Existence + stat of the token file; never opened (terms clause 6). */
function tokenStat(home: string): AgyFileIdentity | null {
  return statIdentity(agyTokenPath(home));
}

export const AGY_IDENTITY_CACHE_MS = 10 * 60_000;
/** Refresh in the background this long before the cache expires, while in use (D33). */
export const AGY_IDENTITY_REFRESH_AHEAD_MS = 2 * 60_000;
/** The chosen candidate's probe budget (D33): timeout = unverified. */
export const AGY_CHOSEN_PROBE_TIMEOUT_MS = 15_000;
/** Only the first 64 KB of a run log is read for the identity line (D34). */
export const AGY_RUN_LOG_IDENTITY_BYTES = 64 * 1024;

interface IdentityEntry { email: string; observedAtMs: number; token: AgyFileIdentity | null; source: 'probe' | 'run-log' }
const identityCache = new Map<string, IdentityEntry>();

const norm = (e: string | null | undefined): string => (e ?? '').trim().toLowerCase();

// Closed homes persist beside the home (`<slot>/<home>-closed.json`) so a restart keeps them closed.
type Closure = { reason: 'antigravity-identity-mismatch' | 'antigravity-credit-overflow'; detail: string; atMs: number };
function closurePath(home: string): string {
  return _path.join(_path.dirname(home), `${_path.basename(home)}-closed.json`);
}
function readClosure(home: string): Closure | null {
  try {
    const c = JSON.parse(_fs.readFileSync(closurePath(home), 'utf8')) as Closure;
    return c && typeof c.reason === 'string' ? c : null;
  } catch {
    return null; // @silent-fallback-ok — no closure file = open
  }
}

/** Close a home (a run's own log named another account, or showed paid-credit use). */
export function closeAgyHome(home: string, reason: Closure['reason'], detail: string, nowMs: number = Date.now()): void {
  try { writeAgyPrivateJson(closurePath(home), { reason, detail, atMs: nowMs }); } catch { /* @silent-fallback-ok — the in-process cache below still refuses */ }
  identityCache.delete(home);
}

/** Reopen a home (a fresh probe named the recorded identity, or the agent repaired the settings). */
export function reopenAgyHome(home: string): void {
  try { SafeFsExecutor.safeRmSync(closurePath(home), { force: true, operation: 'antigravity-cli/admission:reopen-home' }); } catch { /* @silent-fallback-ok — reopened next time the file is removable */ }
}

/**
 * Record what agy itself said a home is signed in as (an identity probe, or the
 * `applyAuthResult` line of a run's own log). A different email than the pool row
 * records closes the home; the expected one reopens an identity closure.
 */
export function noteAgyIdentity(input: {
  home: string;
  observedEmail: string | null;
  expectedEmail?: string | null;
  nowMs: number;
  source: 'probe' | 'run-log';
}): 'match' | 'mismatch' | 'unverified' {
  const seen = norm(input.observedEmail);
  if (!seen || !seen.includes('@')) return 'unverified';
  const expected = norm(input.expectedEmail);
  if (expected && seen !== expected) {
    closeAgyHome(input.home, 'antigravity-identity-mismatch', `signed in as a different account than the pool row records`, input.nowMs);
    return 'mismatch';
  }
  identityCache.set(input.home, { email: seen, observedAtMs: input.nowMs, token: tokenStat(input.home), source: input.source });
  if (readClosure(input.home)?.reason === 'antigravity-identity-mismatch') reopenAgyHome(input.home);
  return 'match';
}

/** Test seam: forget every cached identity, integrity answer and resolved binary. */
export function resetAgyIdentityCacheForTests(): void {
  identityCache.clear();
  creditCache.clear();
  creditWatchLastRead.clear();
  creditWatchForced.clear();
  creditFloorStopRequested.clear();
  activeCreditWatch = null;
  integrityCache.clear();
  realBinaryCache.clear();
}

export type AgyIdentityState =
  | { state: 'verified'; email: string; refreshDue: boolean }
  | { state: 'unverified'; why: string };

/**
 * The home's identity from the cache. Verified for 10 minutes while the token
 * file's stat is unchanged (`refreshDue` 2 minutes before expiry, D33); a token
 * change or expiry voids it at once.
 */
export function agyIdentityState(home: string, expectedEmail: string | null | undefined, nowMs: number): AgyIdentityState {
  const entry = identityCache.get(home);
  if (!entry) return { state: 'unverified', why: 'no identity probe yet' };
  const t = tokenStat(home);
  if (!t || !entry.token || !sameFile(t, entry.token)) return { state: 'unverified', why: 'the login file changed since the last probe' };
  const expected = norm(expectedEmail);
  if (expected && entry.email !== expected) return { state: 'unverified', why: 'cached identity is not the recorded account' };
  const age = nowMs - entry.observedAtMs;
  if (age > AGY_IDENTITY_CACHE_MS) return { state: 'unverified', why: 'identity cache expired' };
  return { state: 'verified', email: entry.email, refreshDue: age > AGY_IDENTITY_CACHE_MS - AGY_IDENTITY_REFRESH_AHEAD_MS };
}

// ── the pure gate decision ───────────────────────────────────────────────────

export type AgySpawnGateDecision =
  | { admit: true }
  | { admit: false; reason: AgySpawnRefusal; detail: string; repairBy: 'agent' | 'owner' | 'none' };

export interface AgySpawnGateFacts {
  lane: AntigravityLane;
  home: string;
  work: AgyWorkOrigin;
  tokenPresent: boolean;
  closure: { reason: Closure['reason']; detail: string } | null;
  configDrift: string | null;
  /** Review lane only; null elsewhere. */
  integrityDrift: string | null;
  versionDrift: string | null;
  /** D118/D120: another launch's verification hold on this account (detail), or null. */
  creditHold?: string | null;
  /** D117/D118: why this account needs the AI-credit override verified first (detail), or null. */
  creditFloor?: string | null;
}

/** Pure: the sync gates, cheapest first (D33). Identity is checked for the chosen candidate only. */
export function decideAgySpawnGates(f: AgySpawnGateFacts): AgySpawnGateDecision {
  if (f.work.kind === 'conversation' && (f.work.principal !== 'owner' || !f.work.sessionConfirmedLive)) {
    return {
      admit: false,
      reason: 'antigravity-not-owner-work',
      detail: f.work.sessionConfirmedLive
        ? `conversation principal is ${f.work.principal}, not the account owner`
        : 'conversation session is not confirmed live by this server',
      // A member's conversation goes to another framework with the sender-rejection notice; nothing to repair.
      repairBy: 'none',
    };
  }
  const purpose = agyPurposeForLane(f.lane);
  if (!f.tokenPresent) {
    return {
      admit: false,
      reason: purpose === 'work' ? 'antigravity-work-home-not-signed-in' : 'antigravity-not-signed-in',
      detail: `${purpose} home ${f.home} has no agy login`,
      repairBy: 'agent',
    };
  }
  if (f.closure) return { admit: false, reason: f.closure.reason, detail: f.closure.detail, repairBy: 'agent' };
  if (f.configDrift) return { admit: false, reason: 'antigravity-config-drift', detail: f.configDrift, repairBy: 'agent' };
  if (f.integrityDrift) return { admit: false, reason: 'antigravity-home-integrity', detail: f.integrityDrift, repairBy: 'agent' };
  if (f.versionDrift) return { admit: false, reason: 'antigravity-version-drift', detail: f.versionDrift, repairBy: 'agent' };
  if (f.creditHold) return { admit: false, reason: 'antigravity-credit-verification-hold', detail: f.creditHold, repairBy: 'none' };
  // D118: lifting this is the OWNER's decision (or a recorded standing spend grant, D120), never an agent repair.
  if (f.creditFloor) return { admit: false, reason: 'antigravity-credit-override-unverified', detail: f.creditFloor, repairBy: 'owner' };
  return { admit: true };
}

// ── the single admission entry ───────────────────────────────────────────────

export interface AgyRepairEvent {
  reason: AgySpawnRefusal;
  accountId: string | null;
  home: string;
  detail: string;
  /** The account's recorded identity (a mismatch is repaired by signing back in as it, D52). */
  expectedEmail: string | null;
}

/**
 * D118 + wave 3: the owner-repair event for the credit floor. `mode` names the launch mode that
 * was refused (the verification is per mode, D121): 'headless' for jobs and reviews,
 * 'interactive' for sessions. The coordinator runs the check in that mode.
 */
export type AgyOwnerCreditVerificationEvent = AgyRepairEvent & { basis: AgyCreditFloorBasis; mode: AgyLaunchMode };

export interface AgySpawnGatesConfig {
  agentId: string;
  /** The Instar MCP server names written into every tools home (threadline, playwright, …). */
  instarMcpServers: readonly string[];
  /** The agy launch path this machine spawns (brew cask preferred). Null = not installed. */
  launchPath: () => string | null;
  machineDir?: string;
  /** Agent repair queue. Default: DegradationReporter, internal (never a user-facing alert). */
  repair?: (e: AgyRepairEvent) => void;
  /**
   * The async repair for a reason: identity mismatch → §3.3 hand-off as the RECORDED
   * identity (D52); version drift → the §3.4 upgrade step; config/integrity → rewrite
   * Instar's config and re-record; not signed in → the agent's own sign-in.
   */
  repairActions?: Partial<Record<AgySpawnRefusal, (e: AgyRepairEvent) => void | Promise<void>>>;
  /** Re-probe a home whose verification is due for refresh (background; never blocks). */
  revalidate?: (home: string, expectedEmail: string | null) => void;
  /** The identity probe for the chosen candidate (default: policy.verifyAgyHomeIdentity, 15 s). */
  probeIdentity?: (bin: string, home: string, expectedEmail: string | null) => Promise<'match' | 'mismatch' | 'unverified'>;
  /** Dedupe window for repair events per (reason, home). */
  repairDedupeMs?: number;
  /**
   * D64 (helper A): did an agent run on this account — any machine, from local and
   * peer reservations — overlap [fromMs, toMs]? Absent → never blamed on the agent.
   */
  creditDropOverlap?: (q: { accountId: string | null; home: string; fromMs: number; toMs: number }) => boolean;
  /** D64: book a credit drop the owner made (the account stays open). */
  bookOwnerCreditUse?: (e: { accountId: string | null; home: string; detail: string; fromMs: number; toMs: number }) => void;
  /**
   * D118: an account is refused until its AI-credit override is verified. The owner
   * notice (one plain-words notice + one Face ID card, or the standing-spend-grant
   * path of D120) is raised from here. Deduped per (reason, home) like repairs.
   */
  ownerCreditVerificationNeeded?: (e: AgyOwnerCreditVerificationEvent) => void;
  now?: () => number;
}

let gatesConfig: AgySpawnGatesConfig | null = null;
const lastRepair = new Map<string, number>();
/** B3: the agent's enabledFrameworks includes antigravity-cli, so unconfigured gates refuse. */
let gatesExpected = false;
/** B3: the wiring failed; every spawn is refused with this plain cause until gates are installed. */
let gatesRefuseAllCause: string | null = null;

/**
 * B3: call at server boot, BEFORE anything can spawn, with whether this agent's
 * enabledFrameworks includes antigravity-cli. While true and the gates are not
 * installed, every gate entry refuses ('antigravity-gates-not-ready') instead of
 * admitting. Unit contexts that never call this (framework not enabled) admit.
 */
export function expectAgySpawnGates(enabled: boolean): void {
  gatesExpected = enabled;
}

/**
 * B3: install the refuse-everything state — the wiring's catch calls this when building
 * the gates config throws. Every spawn is refused with 'antigravity-gates-not-ready'
 * (the capacity-wait path holds conversations; jobs are booked as missed) until a later
 * configureAgySpawnGates(cfg) succeeds.
 */
export function configureAgySpawnGatesRefuseAll(reason: string): void {
  gatesConfig = null;
  gatesExpected = true;
  gatesRefuseAllCause = (reason || 'the safety-check setup failed').slice(0, 200);
  lastRepair.clear();
}

/** Test-only: back to the unit-context default (not expected, not refusing, not configured). */
export function resetAgySpawnGatesForTests(): void {
  gatesConfig = null;
  gatesExpected = false;
  gatesRefuseAllCause = null;
  lastRepair.clear();
}

/** B3: why unconfigured gates must refuse, or null when this is a unit context (admit). */
function agyGatesNotReadyDetail(): string | null {
  if (gatesConfig) return null;
  if (gatesRefuseAllCause !== null) return `the Antigravity safety checks did not start: ${gatesRefuseAllCause}`;
  if (gatesExpected) return 'the Antigravity safety checks are still starting';
  return null;
}

/**
 * Install the gates (server boot). Until this runs the gates are not enforced — the
 * boot wiring is covered by a wiring test so a server can never run without them.
 */
export function configureAgySpawnGates(cfg: AgySpawnGatesConfig | null): void {
  gatesConfig = cfg;
  if (cfg) gatesRefuseAllCause = null;
  lastRepair.clear();
}

export function agySpawnGatesConfigured(): boolean {
  return gatesConfig !== null;
}

function defaultRepairSink(e: AgyRepairEvent): void {
  void import('../../../monitoring/DegradationReporter.js').then(({ DegradationReporter }) => {
    DegradationReporter.getInstance().report({
      feature: `antigravity-cli.admission.${e.reason}`,
      primary: 'Antigravity runs on this account',
      fallback: 'the work is placed on another account or framework until the agent repairs this',
      reason: `${e.accountId ?? 'default home'}: ${e.detail}`,
      impact: 'None for the person; the agent repairs this itself.',
      // Agent-fixable → the agent's repair queue only, never Needs-you (D11). A step
      // that needs the person (a phone tap during re-sign-in) is raised by the §3.3
      // hand-off itself, as one action (D52).
      internalOnly: true,
    });
  }).catch(() => undefined);
}

/* @self-action-controller: agy-repair-event-reemit */
/** The repair / owner-verification event re-emit window per (reason, home) while refused. */
export const AGY_REPAIR_DEDUPE_MS = 30 * 60_000;

/** Pure: is a repair (or owner-verification) event for this key due again? (self-action brake) */
export function agyRepairEmitDue(lastEmitMs: number | undefined, nowMs: number, windowMs: number = AGY_REPAIR_DEDUPE_MS): boolean {
  return lastEmitMs === undefined || nowMs - lastEmitMs >= windowMs;
}

function emitRepair(cfg: AgySpawnGatesConfig, e: AgyRepairEvent, nowMs: number): void {
  const key = `${e.reason}|${e.home}`;
  if (!agyRepairEmitDue(lastRepair.get(key), nowMs, cfg.repairDedupeMs ?? AGY_REPAIR_DEDUPE_MS)) return;
  lastRepair.set(key, nowMs);
  try { (cfg.repair ?? defaultRepairSink)(e); } catch { /* @silent-fallback-ok — repair queue is observability */ }
  const action = cfg.repairActions?.[e.reason];
  if (action) {
    try { void Promise.resolve(action(e)).catch(() => undefined); } catch { /* @silent-fallback-ok — the next spawn re-emits after the window */ }
  }
}

function emitOwnerCreditVerification(cfg: AgySpawnGatesConfig, e: AgyOwnerCreditVerificationEvent, nowMs: number): void {
  // Per mode: a refused session must raise its own (interactive) need even while a job's is deduped.
  const key = `owner|${e.reason}|${e.mode}|${agySlotFolderOf(e.home) ?? e.home}`;
  if (!agyRepairEmitDue(lastRepair.get(key), nowMs, cfg.repairDedupeMs ?? AGY_REPAIR_DEDUPE_MS)) return;
  lastRepair.set(key, nowMs);
  try { cfg.ownerCreditVerificationNeeded?.(e); } catch { /* @silent-fallback-ok — the next refused spawn re-raises after the window */ }
}

function resolveGateHome(cfg: AgySpawnGatesConfig, account: { configHome?: string | null } | null, lane: AntigravityLane, home?: string): string {
  const purpose = agyPurposeForLane(lane);
  const configHome = account?.configHome ?? null;
  return home ?? (configHome ? agyHomeForPurpose(configHome, purpose) : resolveAgyHome(cfg.agentId, 1, purpose));
}

/**
 * THE admission entry every lane calls (through the quota gate's `peek`), sync and
 * cheap. When the gates are not configured it returns `{ admit: true }` ONLY in a unit
 * context (expectAgySpawnGates never called with true); with Antigravity enabled, or
 * after configureAgySpawnGatesRefuseAll, it refuses 'antigravity-gates-not-ready' (B3).
 */
export function runAgySpawnGates(input: {
  account: { id: string | null; email?: string | null; configHome?: string | null } | null;
  lane: AntigravityLane;
  /** The home to check; default derived from the row's configHome (or slot 1 of the agent). */
  home?: string;
  work?: AgyWorkOrigin;
  nowMs?: number;
  /** D120: the verification run's own launch carries its hold id; it alone passes the hold and the floor. */
  verificationHoldId?: string;
  /** Round 2: screening only (a swap candidate): decide, but emit no repair, owner card or revalidation. */
  silent?: boolean;
}): AgySpawnGateDecision {
  const cfg = gatesConfig;
  if (!cfg) {
    // B3: admit only in a unit context; with Antigravity enabled, unconfigured = refuse.
    const notReady = agyGatesNotReadyDetail();
    if (notReady === null) return { admit: true };
    return { admit: false, reason: 'antigravity-gates-not-ready', detail: notReady, repairBy: gatesRefuseAllCause !== null ? 'agent' : 'none' };
  }
  const nowMs = input.nowMs ?? cfg.now?.() ?? Date.now();
  const purpose = agyPurposeForLane(input.lane);
  const home = resolveGateHome(cfg, input.account, input.lane, input.home);
  const work: AgyWorkOrigin = input.work ?? (input.lane === 'reviewer' ? { kind: 'review' } : input.lane === 'job' ? { kind: 'job' } : { kind: 'conversation', principal: 'unknown', sessionConfirmedLive: false });
  const launch = cfg.launchPath();
  // Each fact is computed only when every cheaper gate before it passed.
  const tokenPresent = tokenStat(home) !== null;
  const rawClosure = tokenPresent ? readClosure(home) : null;
  // R1-1: the D120 coordinator's own verification launch (it carries the live hold's id
  // on this account) passes a credit-overflow closure — that closure only. The hold
  // already proves the authority, the wall, overflow on and no live runs. An
  // identity-mismatch closure, a missing/expired/foreign hold id: still refused.
  const ownHoldThroughClosure = !!rawClosure && rawClosure.reason === 'antigravity-credit-overflow'
    && !!input.verificationHoldId && activeAgyCreditVerificationHold(home, nowMs)?.holdId === input.verificationHoldId;
  const closure = ownHoldThroughClosure ? null : rawClosure;
  const configDrift = tokenPresent && !closure ? agyConfigDrift(home, purpose, cfg.instarMcpServers) : null;
  const integrityDrift = tokenPresent && !closure && !configDrift && purpose === 'review' ? agyHomeIntegrityDrift(home) : null;
  const versionDrift = tokenPresent && !closure && !configDrift && !integrityDrift
    ? (launch ? agyVersionDrift(launch, readAgyAcceptedBinary(cfg.machineDir ?? agyMachineStateDir(cfg.agentId))) : 'agy is not installed')
    : null;
  const earlierPass = tokenPresent && !closure && !configDrift && !integrityDrift && !versionDrift;
  const hold = earlierPass ? activeAgyCreditVerificationHold(home, nowMs) : null;
  const ownHold = !!hold && !!input.verificationHoldId && hold.holdId === input.verificationHoldId;
  const creditHold = hold && !ownHold ? `an AI-credit verification run holds this account until ${new Date(hold.expiresAtMs).toISOString()}` : null;
  const floorBasis = earlierPass && !creditHold && !ownHold ? agyCreditFloorNeedsVerification(home) : null;
  const machineDir = cfg.machineDir ?? agyMachineStateDir(cfg.agentId);
  const creditFloor = floorBasis && !agyCreditVerified(machineDir, readAgyAcceptedBinary(machineDir)?.cdHash ?? null, agyCreditAccountKey(input.account?.id, home), agyLaunchModeForLane(input.lane))
    ? agyCreditFloorDetail(floorBasis)
    : null;
  const decision = decideAgySpawnGates({
    lane: input.lane, home, work, tokenPresent,
    closure: closure ? { reason: closure.reason, detail: closure.detail } : null,
    configDrift, integrityDrift, versionDrift, creditHold, creditFloor,
  });
  if (!decision.admit) {
    const ev: AgyRepairEvent = { reason: decision.reason, accountId: input.account?.id ?? null, home, detail: decision.detail, expectedEmail: input.account?.email ?? null };
    if (input.silent) return decision;
    if (decision.repairBy === 'agent') emitRepair(cfg, ev, nowMs);
    if (decision.repairBy === 'owner' && floorBasis) emitOwnerCreditVerification(cfg, { ...ev, basis: floorBasis, mode: agyLaunchModeForLane(input.lane) }, nowMs);
    return decision;
  }
  // Background refresh ahead of the identity cache's expiry while the account is in use (D33).
  const id = agyIdentityState(home, input.account?.email ?? null, nowMs);
  if (id.state === 'verified' && id.refreshDue && !input.silent) {
    try { cfg.revalidate?.(home, input.account?.email ?? null); } catch { /* @silent-fallback-ok — the chosen-candidate check probes if it lapses */ }
  }
  return decision;
}

export type AgyChosenIdentity =
  | { ok: true; email: string; probed: boolean }
  | { ok: false; reason: 'antigravity-identity-unverified' | 'antigravity-identity-mismatch' | 'antigravity-version-drift' | 'antigravity-gates-not-ready'; detail: string };

/**
 * Identity for the CHOSEN candidate only (D33), right before its spawn. The cached
 * verification serves; otherwise ONE `agy models` probe with a 15 s budget runs —
 * and only after the binary is verified (D24: no account-touching invocation of an
 * unverified binary). Timeout or no line = unverified = refused.
 */
export async function confirmAgyChosenIdentity(input: {
  bin: string;
  account: { id: string | null; email?: string | null; configHome?: string | null } | null;
  lane: AntigravityLane;
  home?: string;
  nowMs?: number;
}): Promise<AgyChosenIdentity> {
  const cfg = gatesConfig;
  const expected = input.account?.email ?? null;
  // Not configured: not enforced in unit contexts only; with Antigravity enabled it refuses (B3).
  if (!cfg) {
    const notReady = agyGatesNotReadyDetail();
    if (notReady === null) return { ok: true, email: norm(expected), probed: false };
    return { ok: false, reason: 'antigravity-gates-not-ready', detail: notReady };
  }
  const now = () => input.nowMs ?? cfg.now?.() ?? Date.now();
  const home = resolveGateHome(cfg, input.account, input.lane, input.home);
  if (!home) return { ok: false, reason: 'antigravity-identity-unverified', detail: 'no home to verify' };
  const cached = agyIdentityState(home, expected, now());
  if (cached.state === 'verified') return { ok: true, email: cached.email, probed: false };
  const drift = agyVersionDrift(input.bin, readAgyAcceptedBinary(cfg.machineDir ?? agyMachineStateDir(cfg.agentId)));
  if (drift) return { ok: false, reason: 'antigravity-version-drift', detail: drift };
  const probe = cfg.probeIdentity ?? (async (bin: string, h: string, e: string | null) => {
    const { verifyAgyHomeIdentity } = await import('./policy.js');
    return (await verifyAgyHomeIdentity(bin, h, e, undefined, Date.now, AGY_CHOSEN_PROBE_TIMEOUT_MS)).verdict;
  });
  let verdict: 'match' | 'mismatch' | 'unverified' = 'unverified';
  try {
    verdict = await Promise.race([
      probe(input.bin, home, expected),
      new Promise<'unverified'>((r) => { const t = setTimeout(() => r('unverified'), AGY_CHOSEN_PROBE_TIMEOUT_MS + 1_000); t.unref?.(); }),
    ]);
  } catch {
    verdict = 'unverified'; // @silent-fallback-ok — a failed probe is "not verified", refused below
  }
  if (verdict === 'match') {
    const st = agyIdentityState(home, expected, now());
    return { ok: true, email: st.state === 'verified' ? st.email : norm(expected), probed: true };
  }
  const reason = verdict === 'mismatch' ? 'antigravity-identity-mismatch' as const : 'antigravity-identity-unverified' as const;
  emitRepair(cfg, { reason, accountId: input.account?.id ?? null, home, detail: `identity probe: ${verdict}`, expectedEmail: expected }, now());
  return { ok: false, reason, detail: `identity probe: ${verdict}` };
}

/**
 * D24 for callers outside the gates (the boot model-list probe): may this binary
 * be invoked against an account home? True ONLY when the gates are installed and the
 * binary matches the accepted record. Fail closed (reviewer round 2): with no gate
 * config there is no accepted record to check against, so the answer is false in
 * every context — boot window, wiring failure, or an agent without Antigravity.
 */
export function agyBinaryVerifiedForAccountUse(bin: string): boolean {
  const cfg = gatesConfig;
  if (!cfg) return false;
  return agyVersionDrift(bin, readAgyAcceptedBinary(cfg.machineDir ?? agyMachineStateDir(cfg.agentId))) === null;
}

// ── AI-credit balance (D61) ─────────────────────────────────────────────────

/**
 * Balance state per ACCOUNT (slot folder: both homes share the account), persisted
 * beside the homes (`<slot>/credits-state.json`) so a restart keeps the floor (D117).
 */
interface AgyCreditState {
  /** Last READABLE balance, or null when never read. */
  remaining: number | null;
  atMs: number | null;
  /** P24: any readable read was ever above 0. */
  everPositive: boolean;
  /** Time of the latest unreadable read, or null. */
  lastUnknownAtMs: number | null;
}
const creditCache = new Map<string, AgyCreditState>();

function creditSlotOf(home: string): string {
  return agySlotFolderOf(home) ?? home;
}
function creditStatePath(slot: string): string | null {
  return agySlotFolderOf(slot) ? _path.join(slot, 'credits-state.json') : null;
}
function getCreditState(home: string): AgyCreditState | null {
  const slot = creditSlotOf(home);
  const mem = creditCache.get(slot);
  if (mem) return mem;
  const file = creditStatePath(slot);
  if (!file) return null;
  try {
    const v = JSON.parse(_fs.readFileSync(file, 'utf8')) as AgyCreditState;
    if (!v || typeof v !== 'object' || typeof v.everPositive !== 'boolean') return null;
    const st: AgyCreditState = {
      remaining: typeof v.remaining === 'number' && Number.isFinite(v.remaining) ? v.remaining : null,
      atMs: typeof v.atMs === 'number' ? v.atMs : null,
      everPositive: v.everPositive,
      lastUnknownAtMs: typeof v.lastUnknownAtMs === 'number' ? v.lastUnknownAtMs : null,
    };
    creditCache.set(slot, st);
    return st;
  } catch {
    return null; // @silent-fallback-ok — never read on this machine: the floor treats it as > 0 (D118, fail closed)
  }
}
function saveCreditState(home: string, st: AgyCreditState): void {
  const slot = creditSlotOf(home);
  creditCache.set(slot, st);
  const file = creditStatePath(slot);
  if (file) { try { writeAgyPrivateJson(file, st); } catch { /* @silent-fallback-ok — memory still holds it this run */ } }
}
/** Store a readable balance; returns the previous state. D119 fires on a 0 → above-0 move. */
function storeCreditRead(home: string, remaining: number, nowMs: number): AgyCreditState | null {
  const prev = getCreditState(home);
  saveCreditState(home, {
    remaining,
    atMs: nowMs,
    everPositive: (prev?.everPositive ?? false) || remaining > 0,
    lastUnknownAtMs: prev?.lastUnknownAtMs ?? null,
  });
  if (prev && prev.remaining === 0 && remaining > 0) onAgyCreditsBecamePositive(creditSlotOf(home), nowMs);
  return prev;
}
function storeCreditUnknown(home: string, nowMs: number): void {
  const prev = getCreditState(home);
  saveCreditState(home, { remaining: prev?.remaining ?? null, atMs: prev?.atMs ?? null, everPositive: prev?.everPositive ?? false, lastUnknownAtMs: nowMs });
}

export type AgyCreditVerdict = 'ok' | 'dropped-agent' | 'owner-credit-use' | 'unknown';

/**
 * Record a `/credits` balance read with the identity probe (D61, D64). A DECREASE
 * since the previous read is blamed on the agent ONLY when an agent run on that
 * account (any machine — helper A's overlap check over local and peer
 * reservations, `creditDropOverlap`) overlapped the gap between the two reads:
 * then the account's WORK home is closed and one repair record is filed.
 * Otherwise the owner spent credits themselves: booked `owner-credit-use`, the
 * account stays open. Unreadable (null) → unknown: the last readable balance is
 * kept. P24: admission continues on an unknown read ONLY for an account never seen
 * above 0; one ever seen positive stays under the D117 floor (P-d).
 */
export function noteAgyCredits(input: { home: string; remaining: number | null; nowMs: number; accountId?: string | null }): AgyCreditVerdict {
  if (input.remaining === null || !Number.isFinite(input.remaining)) { storeCreditUnknown(input.home, input.nowMs); return 'unknown'; }
  const prevState = storeCreditRead(input.home, input.remaining, input.nowMs);
  const prev = prevState && prevState.remaining !== null && prevState.atMs !== null ? { remaining: prevState.remaining, atMs: prevState.atMs } : null;
  if (!prev || input.remaining >= prev.remaining) return 'ok';
  const cfg = gatesConfig;
  const workHome = agyHomeForPurpose(input.home, 'work');
  const gap = { fromMs: prev.atMs, toMs: input.nowMs };
  let agentRan = false;
  try { agentRan = cfg?.creditDropOverlap?.({ accountId: input.accountId ?? null, home: workHome, ...gap }) === true; } catch { agentRan = false; /* @silent-fallback-ok — no overlap evidence = not blamed on the agent */ }
  const detail = `AI-credit balance dropped from ${prev.remaining} to ${input.remaining} between ${new Date(gap.fromMs).toISOString()} and ${new Date(gap.toMs).toISOString()}`;
  if (!agentRan) {
    try { cfg?.bookOwnerCreditUse?.({ accountId: input.accountId ?? null, home: workHome, detail, ...gap }); } catch { /* @silent-fallback-ok — booking is observability */ }
    return 'owner-credit-use';
  }
  closeAgyHome(workHome, 'antigravity-credit-overflow', `${detail}, while an agent run used this account (useG1Credits:false was passed)`, input.nowMs);
  if (cfg) {
    emitRepair(cfg, { reason: 'antigravity-credit-overflow', accountId: input.accountId ?? null, home: workHome, detail, expectedEmail: null }, input.nowMs);
    // D118 tripwire: a drop overlapping an agent run cancels this agy version's verification.
    cancelVerificationForCurrentBinary(cfg, detail, input.nowMs);
  }
  return 'dropped-agent';
}

/**
 * Reopen an agent-blamed credit closure (D64) from EVIDENCE ONLY — this repair never
 * runs agy (B1, R1-2). D88: a logged reason (`reason`) clears alone only while the
 * balance is 0; above 0 a later exhaustion with no balance drop (`exhaustionEvidence`)
 * clears. Anything else stays closed with `needsVerificationRun: true`: the only run
 * that can reopen it is the D120 coordinator's, under its own hold (R1-1 lets that
 * one launch through the credit-overflow closure), which then calls reopenAgyHome.
 */
/**
 * D88 (closure half): evidence that a later credit exhaustion happened without
 * a balance drop, so the agent did not draw paid credits after the close.
 */
export interface AgyExhaustionEvidence {
  /** When the exhaustion event was observed; must be after the closure. */
  atMs: number;
  /** Balance read just before the exhaustion event. */
  beforeRemaining: number;
  /** Balance read just after it. */
  afterRemaining: number;
}

export async function verifyAgyCreditClosure(input: {
  home: string;
  readCredits: () => Promise<number | null>;
  /**
   * @deprecated R1-2: IGNORED — never called. The repair path must not run agy; a
   * verification run belongs to the D120 coordinator alone. Kept optional only so an
   * older caller still compiles; drop it from callers.
   */
  runMinimal?: unknown;
  log?: (line: string) => void;
  /** Agent clearance with a logged reason (D64 lift). D88: clears alone only while the balance is 0. */
  reason?: string;
  /** D88: a later exhaustion event with no balance drop clears while the balance is above 0. */
  exhaustionEvidence?: AgyExhaustionEvidence;
}): Promise<{ reopened: boolean; detail: string; needsVerificationRun?: boolean }> {
  const workHome = agyHomeForPurpose(input.home, 'work');
  const closure = readClosure(workHome);
  if (!closure || closure.reason !== 'antigravity-credit-overflow') return { reopened: false, detail: 'no credit closure on this account' };
  const reason = input.reason?.trim() ?? '';
  const fresh = await input.readCredits();
  // P-d/P24: an unreadable read on an account seen above 0 is not a 0 balance.
  const balance = fresh ?? (agyCreditGuardActive(workHome) ? null : agyLastCredits(workHome));
  // D88: at a 0 balance no paid credits can be drawn, so a logged reason is enough.
  if (reason !== '' && balance === 0) {
    input.log?.(`[antigravity-credits] ${workHome}: credit closure cleared by the agent at a 0 balance: ${reason}`);
    reopenAgyHome(workHome);
    return { reopened: true, detail: `cleared: ${reason}` };
  }
  // D88: above 0 a reason alone is never enough; a later exhaustion with no drop is evidence.
  const ev = input.exhaustionEvidence;
  if (ev && Number.isFinite(ev.atMs) && ev.atMs > closure.atMs
    && Number.isFinite(ev.beforeRemaining) && Number.isFinite(ev.afterRemaining)
    && ev.afterRemaining >= ev.beforeRemaining) {
    input.log?.(`[antigravity-credits] ${workHome}: a later exhaustion showed no balance drop (${ev.beforeRemaining} → ${ev.afterRemaining}); reopened${reason ? `: ${reason}` : ''}`);
    reopenAgyHome(workHome);
    return { reopened: true, detail: 'exhaustion-evidence' };
  }
  if (reason !== '') input.log?.(`[antigravity-credits] ${workHome}: a reason alone does not clear while the balance is ${balance === null ? 'unknown' : balance}; a verification run is needed`);
  // R1-2: no run here. The D120 coordinator's own hold-carrying launch is the only path.
  return { reopened: false, detail: 'needs the AI-credit verification run (D120 coordinator)', needsVerificationRun: true };
}

/** The last balance read for a home's account, or null. */
export function agyLastCredits(home: string): number | null {
  return getCreditState(home)?.remaining ?? null;
}

/** When this machine last READ a balance for the home's account (readable reads only), or null. */
export function agyLastCreditReadAtMs(home: string): number | null {
  return getCreditState(home)?.atMs ?? null;
}

// ── D117/D118/D120: the no-spend floor and its verification record ─────────

/** Why an account needs the override verified before any lane uses it. */
export type AgyCreditFloorBasis = 'never-read' | 'positive' | 'unknown-after-positive';

/**
 * D117/D118: null = the balance is known to be 0 (no paid credit can be drawn).
 * Never read counts as above 0 (fail closed); an unknown read after the account was
 * ever seen above 0 keeps the floor (P-d, P24).
 */
export function agyCreditFloorNeedsVerification(home: string): AgyCreditFloorBasis | null {
  const st = getCreditState(home);
  if (!st || st.remaining === null || st.atMs === null) return st?.everPositive ? 'unknown-after-positive' : 'never-read';
  if (st.everPositive && st.lastUnknownAtMs !== null && st.lastUnknownAtMs > st.atMs) return 'unknown-after-positive';
  if (st.remaining > 0) return 'positive';
  return null;
}

function agyCreditFloorDetail(b: AgyCreditFloorBasis): string {
  const why = b === 'never-read' ? 'its AI-credit balance has not been read yet'
    : b === 'positive' ? 'it has AI credits'
    : 'its AI-credit balance could not be read after it was above 0';
  return `this account is not used because ${why} and the setting that stops agy spending them has not been verified for this agy version`;
}

/** D121: how a run launches agy; a verification never carries across modes. */
export type AgyLaunchMode = 'headless' | 'interactive';

/** The launch mode of a lane: interactive sessions vs headless jobs and review passes. */
export function agyLaunchModeForLane(lane: AntigravityLane): AgyLaunchMode {
  return lane === 'session' ? 'interactive' : 'headless';
}

/** The account part of a record key: the pool row id, else the slot (a row-less home). */
export function agyCreditAccountKey(accountId: string | null | undefined, home: string): string {
  return accountId && accountId.trim() !== '' ? accountId : `slot:${creditSlotOf(home)}`;
}

/** D121: one record per (code-signature hash, account, launch mode); never reused across accounts or modes. */
export function agyCreditVerificationKey(cdHash: string, account: string, mode: AgyLaunchMode): string {
  return `${cdHash}|${account}|${mode}`;
}

export interface AgyCreditVerificationEntry {
  cdHash: string;
  account: string;
  mode: AgyLaunchMode;
  verifiedAtMs: number | null;
  cancelledAtMs: number | null;
  source: 'local' | 'peer';
  peerMachineId?: string;
  detail: string;
}
export interface AgyCreditVerificationFile { byKey: Record<string, AgyCreditVerificationEntry> }

export function agyCreditVerificationPath(machineDir: string): string {
  return _path.join(machineDir, 'credit-override-verification.json');
}
export function readAgyCreditVerification(machineDir: string): AgyCreditVerificationFile {
  try {
    const v = JSON.parse(_fs.readFileSync(agyCreditVerificationPath(machineDir), 'utf8')) as AgyCreditVerificationFile;
    // An older file keyed by hash alone (D118) is not reused: D121 narrowed the scope.
    return v && v.byKey && typeof v.byKey === 'object' ? v : { byKey: {} };
  } catch {
    return { byKey: {} }; // @silent-fallback-ok — no record = unverified (the floor refuses)
  }
}
function entryVerified(e: AgyCreditVerificationEntry | undefined): boolean {
  return !!e && e.verifiedAtMs !== null && (e.cancelledAtMs === null || e.verifiedAtMs > e.cancelledAtMs);
}
/** Is the override verified for (this agy version, this account, this launch mode)? */
export function agyCreditVerified(machineDir: string, cdHash: string | null, account: string, mode: AgyLaunchMode): boolean {
  if (!cdHash) return false;
  return entryVerified(readAgyCreditVerification(machineDir).byKey[agyCreditVerificationKey(cdHash, account, mode)]);
}
/**
 * D118 tripwire: a drop overlapping an agent run cancels EVERY record for that agy
 * version (all accounts and modes): the override is applied by agy, so a failure on
 * one account puts every account with credits back under the floor. Returns true
 * when any record was verified.
 */
export function cancelAgyCreditVerification(machineDir: string, cdHash: string, detail: string, nowMs: number = Date.now()): boolean {
  const f = readAgyCreditVerification(machineDir);
  let was = false;
  for (const [k, e] of Object.entries(f.byKey)) {
    if (e.cdHash !== cdHash) continue;
    if (entryVerified(e)) was = true;
    f.byKey[k] = { ...e, cancelledAtMs: nowMs, detail };
  }
  if (was || Object.values(f.byKey).some((e) => e.cdHash === cdHash)) writeAgyPrivateJson(agyCreditVerificationPath(machineDir), f);
  return was;
}
function cancelVerificationForCurrentBinary(cfg: AgySpawnGatesConfig, detail: string, nowMs: number): boolean {
  const machineDir = cfg.machineDir ?? agyMachineStateDir(cfg.agentId);
  const cd = readAgyAcceptedBinary(machineDir)?.cdHash;
  if (!cd) return false;
  try { return cancelAgyCreditVerification(machineDir, cd, detail, nowMs); } catch { return false; /* @silent-fallback-ok — the drop already closed the account */ }
}

/** Proxied-on-read (D118, like canary records): what the route serves to pool peers. */
export function agyCreditVerificationForRoute(machineDir: string): AgyCreditVerificationFile {
  return readAgyCreditVerification(machineDir);
}

/**
 * Import a pool peer's verification records (P24: only from an identity-verified
 * pool peer), per (hash, account, mode) (D121). Per key the later verification and
 * the later cancellation are kept; a cancellation never loses to an older verification.
 */
export function importPeerAgyCreditVerification(input: {
  machineDir: string;
  peer: { machineId: string; identityVerified: boolean; poolMember: boolean };
  records: AgyCreditVerificationFile | null | undefined;
}): { accepted: number; refused?: 'peer-not-verified' } {
  if (!input.peer.identityVerified || !input.peer.poolMember) return { accepted: 0, refused: 'peer-not-verified' };
  const incoming = input.records?.byKey;
  if (!incoming || typeof incoming !== 'object') return { accepted: 0 };
  const f = readAgyCreditVerification(input.machineDir);
  let accepted = 0;
  for (const e of Object.values(incoming)) {
    if (!e || typeof e !== 'object') continue;
    if (typeof e.cdHash !== 'string' || !/^[0-9a-f]{40,64}$/i.test(e.cdHash)) continue;
    if (typeof e.account !== 'string' || e.account === '' || (e.mode !== 'headless' && e.mode !== 'interactive')) continue;
    const key = agyCreditVerificationKey(e.cdHash, e.account, e.mode);
    const pv = typeof e.verifiedAtMs === 'number' && Number.isFinite(e.verifiedAtMs) ? e.verifiedAtMs : null;
    const pc = typeof e.cancelledAtMs === 'number' && Number.isFinite(e.cancelledAtMs) ? e.cancelledAtMs : null;
    const cur = f.byKey[key];
    const v = Math.max(cur?.verifiedAtMs ?? -Infinity, pv ?? -Infinity);
    const c = Math.max(cur?.cancelledAtMs ?? -Infinity, pc ?? -Infinity);
    const peerNewer = pv !== null && pv > (cur?.verifiedAtMs ?? -Infinity);
    const next: AgyCreditVerificationEntry = {
      cdHash: e.cdHash, account: e.account, mode: e.mode,
      verifiedAtMs: Number.isFinite(v) ? v : null,
      cancelledAtMs: Number.isFinite(c) ? c : null,
      source: peerNewer ? 'peer' : cur?.source ?? 'peer',
      ...(peerNewer ? { peerMachineId: input.peer.machineId } : cur?.peerMachineId ? { peerMachineId: cur.peerMachineId } : {}),
      detail: typeof e.detail === 'string' ? e.detail.slice(0, 300) : cur?.detail ?? '',
    };
    if (JSON.stringify(next) !== JSON.stringify(cur)) { f.byKey[key] = next; accepted++; }
  }
  if (accepted > 0) writeAgyPrivateJson(agyCreditVerificationPath(input.machineDir), f);
  return { accepted };
}

/** D122: the verification hold's life (one minimal run + two reads + the holder handshake). */
export const AGY_CREDIT_VERIFICATION_HOLD_MS = 30 * 60_000;
/** D120: how old the reader's "at the quota wall" reading may be when the hold begins. */
export const AGY_WALL_CONFIRMATION_MAX_AGE_MS = 10 * 60_000;

export interface AgyCreditVerificationHold {
  holdId: string;
  account: string;
  accountId: string | null;
  cdHash: string;
  mode: AgyLaunchMode;
  beganAtMs: number;
  expiresAtMs: number;
  /** 'peer-hold' = placed on this machine for another machine's run (D122); never records a result here. */
  authority: { kind: 'owner-face-id' | 'standing-spend-grant' | 'peer-hold'; ref: string };
  wall: { observedAtMs: number; source: string };
}

/** D122: one other machine holding the account, as its direct authenticated pool request answered. */
export type AgyHolderAck =
  | { machineId: string; reachable: true; holdDurable: boolean; liveRuns: number }
  | { machineId: string; reachable: false; detail?: string };

/** D122: what `ackFromHolders` is asked to make every other holder confirm. */
export interface AgyHolderAckRequest {
  holdId: string;
  accountId: string | null;
  cdHash: string;
  mode: AgyLaunchMode;
  expiresAtMs: number;
}

function holdPath(home: string): string {
  return _path.join(creditSlotOf(home), 'credit-verification-hold.json');
}

/** The live hold on the home's account, or null (an expired hold is ignored). */
export function activeAgyCreditVerificationHold(home: string, nowMs: number = Date.now()): AgyCreditVerificationHold | null {
  try {
    const h = JSON.parse(_fs.readFileSync(holdPath(home), 'utf8')) as AgyCreditVerificationHold;
    return h && typeof h.holdId === 'string' && typeof h.expiresAtMs === 'number' && h.expiresAtMs > nowMs ? h : null;
  } catch {
    return null; // @silent-fallback-ok — no hold file = no hold
  }
}

export type AgyCreditHoldBegin =
  | { ok: true; holdId: string; expiresAtMs: number }
  | {
      ok: false;
      why: 'no-authority' | 'not-at-wall' | 'wall-reading-stale' | 'held' | 'no-code-signature'
        | 'overflow-setting-not-on' | 'local-runs-live' | 'holder-unreachable' | 'holder-not-quiet';
      /** 'holder-unreachable' = defer to the next wall event (D122); everything else is a plain refusal. */
      deferred?: true;
      detail?: string;
    };

/**
 * D118/D120/D121/D122: begin the exclusive hold for ONE verification run. Refused unless
 * (1) the authority is named — the owner's Face ID approval or a recorded standing
 *     spend grant covering this bounded spend;
 * (2) the reader confirms the account is ALREADY at the quota wall (from any use; the
 *     run never drives it there), with a reading no older than 10 min;
 * (3) the settings-page reader shows the account's AI-credit overflow setting ON (D121:
 *     with it off or unreadable the run proves nothing);
 * (4) no run is live on this machine on the account, and EVERY other machine holding
 *     it ACKs, through `ackFromHolders` (a direct authenticated pool request), a durable
 *     admission hold and zero live runs. An unreachable holder (or a failing callback)
 *     defers the run; a holder with live runs or no durable hold refuses it.
 * The local hold is written FIRST (so this machine refuses new launches during the
 * handshake) and removed again on any refusal; `releaseHolders` is then called so
 * holders that did ACK drop theirs. TTL 30 min.
 */
export async function beginAgyCreditVerificationHold(input: {
  home: string;
  accountId: string | null;
  cdHash: string | null;
  mode: AgyLaunchMode;
  authority: { kind: 'owner-face-id' | 'standing-spend-grant'; ref: string } | null;
  wall: { atWall: boolean; observedAtMs: number; source: string } | null;
  overflowSetting: 'on' | 'off' | 'unreadable';
  localLiveRuns: number;
  ackFromHolders: (req: AgyHolderAckRequest) => Promise<readonly AgyHolderAck[]>;
  releaseHolders?: (holdId: string) => void | Promise<void>;
  nowMs?: number;
  ttlMs?: number;
}): Promise<AgyCreditHoldBegin> {
  const nowMs = input.nowMs ?? Date.now();
  if (!input.authority || (input.authority.kind !== 'owner-face-id' && input.authority.kind !== 'standing-spend-grant') || !input.authority.ref?.trim()) return { ok: false, why: 'no-authority' };
  if (!input.cdHash) return { ok: false, why: 'no-code-signature' };
  if (!input.wall || input.wall.atWall !== true || !Number.isFinite(input.wall.observedAtMs)) return { ok: false, why: 'not-at-wall' };
  if (input.wall.observedAtMs > nowMs + 60_000 || nowMs - input.wall.observedAtMs > AGY_WALL_CONFIRMATION_MAX_AGE_MS) return { ok: false, why: 'wall-reading-stale' };
  if (input.overflowSetting !== 'on') return { ok: false, why: 'overflow-setting-not-on' };
  if (activeAgyCreditVerificationHold(input.home, nowMs)) return { ok: false, why: 'held' };
  if (!(input.localLiveRuns === 0)) return { ok: false, why: 'local-runs-live' };
  const hold: AgyCreditVerificationHold = {
    holdId: _crypto.randomUUID(),
    account: agyCreditAccountKey(input.accountId, input.home),
    accountId: input.accountId,
    cdHash: input.cdHash,
    mode: input.mode,
    beganAtMs: nowMs,
    expiresAtMs: nowMs + (input.ttlMs ?? AGY_CREDIT_VERIFICATION_HOLD_MS),
    authority: { kind: input.authority.kind, ref: input.authority.ref.trim() },
    wall: { observedAtMs: input.wall.observedAtMs, source: input.wall.source },
  };
  writeAgyPrivateJson(holdPath(input.home), hold);
  const undo = async (r: AgyCreditHoldBegin): Promise<AgyCreditHoldBegin> => {
    endAgyCreditVerificationHold(input.home, hold.holdId);
    try { await input.releaseHolders?.(hold.holdId); } catch { /* @silent-fallback-ok — peer holds expire with the TTL */ }
    return r;
  };
  let acks: readonly AgyHolderAck[];
  try {
    acks = await input.ackFromHolders({ holdId: hold.holdId, accountId: input.accountId, cdHash: input.cdHash, mode: input.mode, expiresAtMs: hold.expiresAtMs });
  } catch (err) {
    return undo({ ok: false, why: 'holder-unreachable', deferred: true, detail: err instanceof Error ? err.message : String(err) });
  }
  const down = acks.filter((a) => !a.reachable);
  if (down.length > 0) return undo({ ok: false, why: 'holder-unreachable', deferred: true, detail: down.map((a) => a.machineId).join(', ') });
  const busy = acks.filter((a) => a.reachable && (!a.holdDurable || !(a.liveRuns === 0)));
  if (busy.length > 0) return undo({ ok: false, why: 'holder-not-quiet', detail: busy.map((a) => a.machineId).join(', ') });
  return { ok: true, holdId: hold.holdId, expiresAtMs: hold.expiresAtMs };
}

export type AgyPeerHoldPlacement =
  | { held: true; liveRuns: number; expiresAtMs: number }
  | { held: false; why: 'held-by-other' | 'bad-request'; liveRuns: number };

/**
 * D122 holder side: place a DURABLE admission hold on this machine's copy of the
 * account for another machine's verification run, under THAT run's hold id (so its
 * release names the same id, and a restart keeps the hold until it expires). Reports
 * this machine's live runs on the account; the run may start only when every holder
 * answers held with zero live runs. Idempotent for the same hold id; a different
 * live hold is refused. The expiry is capped at 30 min from now.
 */
export function placeAgyCreditHoldForPeer(input: {
  home: string;
  holdId: string;
  fromMachineId: string;
  accountId: string | null;
  cdHash: string;
  mode: AgyLaunchMode;
  expiresAtMs: number;
  liveRuns: number;
  nowMs?: number;
}): AgyPeerHoldPlacement {
  const nowMs = input.nowMs ?? Date.now();
  const liveRuns = Number.isFinite(input.liveRuns) && input.liveRuns > 0 ? Math.floor(input.liveRuns) : 0;
  if (!input.holdId || !/^[0-9a-f]{40,64}$/i.test(input.cdHash) || (input.mode !== 'headless' && input.mode !== 'interactive') || !Number.isFinite(input.expiresAtMs) || input.expiresAtMs <= nowMs) {
    return { held: false, why: 'bad-request', liveRuns };
  }
  const cur = activeAgyCreditVerificationHold(input.home, nowMs);
  if (cur && cur.holdId !== input.holdId) return { held: false, why: 'held-by-other', liveRuns };
  const expiresAtMs = Math.min(input.expiresAtMs, nowMs + AGY_CREDIT_VERIFICATION_HOLD_MS);
  const hold: AgyCreditVerificationHold = {
    holdId: input.holdId,
    account: agyCreditAccountKey(input.accountId, input.home),
    accountId: input.accountId,
    cdHash: input.cdHash,
    mode: input.mode,
    beganAtMs: cur?.beganAtMs ?? nowMs,
    expiresAtMs,
    authority: { kind: 'peer-hold', ref: input.fromMachineId },
    wall: { observedAtMs: nowMs, source: `peer ${input.fromMachineId}` },
  };
  writeAgyPrivateJson(holdPath(input.home), hold);
  return { held: true, liveRuns, expiresAtMs };
}

/** End a hold (only its own id). Returns true when it was removed. Peer holds are released by the caller. */
export function endAgyCreditVerificationHold(home: string, holdId: string): boolean {
  try {
    const h = JSON.parse(_fs.readFileSync(holdPath(home), 'utf8')) as AgyCreditVerificationHold;
    if (!h || h.holdId !== holdId) return false;
    SafeFsExecutor.safeRmSync(holdPath(home), { force: true, operation: 'antigravity-cli/admission:end-credit-hold' });
    return true;
  } catch {
    return false; // @silent-fallback-ok — no hold to end
  }
}

export type AgyCreditVerificationResult =
  | { verified: true }
  | { verified: false; why: 'no-hold' | 'hold-mismatch' | 'proves-nothing' | 'not-a-quota-error' | 'balance-unreadable' | 'balance-dropped' | 'override-not-shown' };

/**
 * D120/D121: record the verification run's result for (the hold's agy version, its
 * account, its launch mode). Verified ONLY when the account's AI-credit overflow
 * setting read ON at test time (else 'proves-nothing': the account stays refused,
 * no re-run until it reads on), the run returned a quota error, and the balance
 * read before and after did not drop; an `applyUserSettings` log line, if agy
 * logged one, must not show the override off. Always ends the local hold.
 */
export function recordAgyCreditVerification(input: {
  home: string;
  holdId: string;
  machineDir: string;
  /** D121: helper A's settings-page reader, AT TEST TIME. */
  overflowSettingAtTest: 'on' | 'off' | 'unreadable';
  runOutcome: 'quota-error' | 'completed' | 'failed';
  before: number | null;
  after: number | null;
  /** null = agy logged no applyUserSettings line (1.5.21 never does). */
  logShowsOverride?: boolean | null;
  nowMs?: number;
}): AgyCreditVerificationResult {
  const nowMs = input.nowMs ?? Date.now();
  const hold = activeAgyCreditVerificationHold(input.home, nowMs);
  if (!hold) return { verified: false, why: 'no-hold' };
  if (hold.holdId !== input.holdId || hold.authority.kind === 'peer-hold') return { verified: false, why: 'hold-mismatch' };
  const done = (r: AgyCreditVerificationResult): AgyCreditVerificationResult => { endAgyCreditVerificationHold(input.home, hold.holdId); return r; };
  if (input.after !== null && Number.isFinite(input.after)) storeCreditRead(input.home, input.after, nowMs);
  if (input.overflowSettingAtTest !== 'on') return done({ verified: false, why: 'proves-nothing' });
  if (input.runOutcome !== 'quota-error') return done({ verified: false, why: 'not-a-quota-error' });
  if (input.before === null || input.after === null || !Number.isFinite(input.before) || !Number.isFinite(input.after)) return done({ verified: false, why: 'balance-unreadable' });
  if (input.after < input.before) return done({ verified: false, why: 'balance-dropped' });
  if (input.logShowsOverride === false) return done({ verified: false, why: 'override-not-shown' });
  const f = readAgyCreditVerification(input.machineDir);
  const key = agyCreditVerificationKey(hold.cdHash, hold.account, hold.mode);
  const cur = f.byKey[key];
  f.byKey[key] = {
    cdHash: hold.cdHash, account: hold.account, mode: hold.mode,
    verifiedAtMs: Math.max(nowMs, (cur?.cancelledAtMs ?? -Infinity) + 1),
    cancelledAtMs: cur?.cancelledAtMs ?? null,
    source: 'local',
    detail: `quota error with no balance drop (${input.before} → ${input.after}), overflow setting on; authority ${hold.authority.kind}: ${hold.authority.ref}`,
  };
  writeAgyPrivateJson(agyCreditVerificationPath(input.machineDir), f);
  return done({ verified: true });
}

/**
 * P-d / D88 / D108: the balance-above-0 guard. On when the last READABLE balance was
 * above 0. An unknown read never updates the cache (noteAgyCredits returns 'unknown'),
 * so an unknown read after a positive one keeps the guard on; only a read of 0 turns it off.
 */
export function agyCreditGuardActive(home: string): boolean {
  const b = agyCreditFloorNeedsVerification(home);
  return b === 'positive' || b === 'unknown-after-positive';
}

// ── D108: 5-minute balance watch on live sessions near the wall ─────────────

/** D108: each watched account's balance is read at most once per this interval. */
export const AGY_CREDIT_WATCH_INTERVAL_MS = 5 * 60_000;

/** A live agy session the watch may check (supplied by the session owner). */
export interface AgyCreditWatchSession {
  sessionId: string;
  accountId: string | null;
  /** Any home of the slot (work or toolless); the watch keys by slot. */
  home: string;
  /** D121: the verification record is per launch mode. Default 'interactive'. */
  mode?: AgyLaunchMode;
}

/** What the watch hands the stop callback (D108/D119: stop the session, keep its messages held). */
export interface AgyCreditWatchStop {
  session: AgyCreditWatchSession;
  /** Always true: the stopped session's pending and later messages stay held, never dropped or rerouted by this stop. */
  holdMessages: true;
  /**
   * 'antigravity-credit-overflow' = a balance drop: stop NOW.
   * 'antigravity-credit-override-unverified' (D119) = credits appeared and the override
   * is not verified for this agy version: stop at the session's next turn boundary.
   */
  reason: 'antigravity-credit-overflow' | 'antigravity-credit-override-unverified';
  when: 'now' | 'next-turn-boundary';
  detail: string;
}

export interface AgyCreditWatchConfig {
  /** Live agy sessions right now. */
  liveSessions: () => AgyCreditWatchSession[];
  /** Helper A: true when this session's account is within one lane seed of the wall. */
  nearWall: (s: AgyCreditWatchSession) => boolean;
  /** One /credits read for a home (null = unreadable). Use policy.readAgyCreditsNearWall (priority over routine probes). */
  readCredits: (home: string) => Promise<number | null>;
  /** Helper A wires this: stop the session (now, or at its next turn boundary) and keep its messages held. Errors are logged, never thrown. */
  stopSession: (stop: AgyCreditWatchStop) => void | Promise<void>;
  log?: (line: string) => void;
}

export type AgyCreditWatchOutcome = { slot: string; heldForVerification?: string[] } & (
  | { result: 'skipped'; why: 'guard-off' | 'not-near-wall' | 'read-recently' }
  | { result: 'unknown' | 'ok' }
  | { result: 'paused'; from: number; to: number; stopped: string[]; verificationCancelled: boolean }
);

const creditWatchLastRead = new Map<string, number>();
/** D119: slots whose balance just went 0 → above 0; read at once whatever the margin. */
const creditWatchForced = new Set<string>();
/** D119: `${slot}|${sessionId}` already asked to stop at its next turn boundary. */
const creditFloorStopRequested = new Set<string>();
let activeCreditWatch: AgyCreditWatchConfig | null = null;

/** D119: a 0 → above-0 move. New spawns are already refused by the floor; start the watch now. */
function onAgyCreditsBecamePositive(slot: string, _nowMs: number): void {
  creditWatchForced.add(slot);
  creditWatchLastRead.delete(slot);
  const cfg = activeCreditWatch;
  if (cfg) void agyCreditWatchTick(cfg).catch((err) => cfg.log?.(`[antigravity-credits] watch tick failed: ${err instanceof Error ? err.message : String(err)}`));
}

function currentFloorVerified(sess: AgyCreditWatchSession): boolean {
  const cfg = gatesConfig;
  if (!cfg) return false;
  const machineDir = cfg.machineDir ?? agyMachineStateDir(cfg.agentId);
  return agyCreditVerified(machineDir, readAgyAcceptedBinary(machineDir)?.cdHash ?? null, agyCreditAccountKey(sess.accountId, sess.home), sess.mode ?? 'interactive');
}

async function stopEach(cfg: AgyCreditWatchConfig, sessions: AgyCreditWatchSession[], base: Omit<AgyCreditWatchStop, 'session'>): Promise<string[]> {
  const stopped: string[] = [];
  for (const sess of sessions) {
    try { await cfg.stopSession({ ...base, session: sess }); stopped.push(sess.sessionId); }
    catch (err) { cfg.log?.(`[antigravity-credits] stopping ${sess.sessionId} failed: ${err instanceof Error ? err.message : String(err)}`); }
  }
  return stopped;
}

/**
 * D108/D117/D119 tick, per account with a live session.
 * - Guard on (balance > 0, or unknown after it was above 0) and the override NOT
 *   verified for this agy version (D119): each live session is asked once to stop at
 *   its next turn boundary, messages held.
 * - Guard on and a session within one lane seed of the wall (or the balance just
 *   went 0 → above 0): read /credits at most once per 5 min. Any drop pauses the
 *   account (work home closed 'antigravity-credit-overflow', one repair), cancels
 *   this version's verification record (D118 tripwire), and stops EVERY live
 *   session on it now, messages held.
 * A read of 0 turns the guard off; an unknown read keeps it.
 */
export async function agyCreditWatchTick(cfg: AgyCreditWatchConfig, nowMs: number = Date.now()): Promise<AgyCreditWatchOutcome[]> {
  const bySlot = new Map<string, AgyCreditWatchSession[]>();
  for (const sess of cfg.liveSessions()) {
    const slot = creditSlotOf(sess.home);
    const list = bySlot.get(slot) ?? [];
    list.push(sess);
    bySlot.set(slot, list);
  }
  const out: AgyCreditWatchOutcome[] = [];
  for (const [slot, sessions] of bySlot) {
    const first = sessions[0]!;
    if (!agyCreditGuardActive(first.home)) {
      for (const k of [...creditFloorStopRequested]) if (k.startsWith(`${slot}|`)) creditFloorStopRequested.delete(k);
      creditWatchForced.delete(slot);
      out.push({ slot, result: 'skipped', why: 'guard-off' });
      continue;
    }
    let held: string[] | undefined;
    {
      const toStop = sessions.filter((x) => !creditFloorStopRequested.has(`${slot}|${x.sessionId}`) && !currentFloorVerified(x));
      if (toStop.length > 0) {
        const detail = 'this account has AI credits and the setting that stops agy spending them is not verified for this agy version';
        cfg.log?.(`[antigravity-credits] ${slot}: ${detail}; ${toStop.length} session(s) stop at their next turn boundary, messages held`);
        held = await stopEach(cfg, toStop, { holdMessages: true, reason: 'antigravity-credit-override-unverified', when: 'next-turn-boundary', detail });
        for (const id of held) creditFloorStopRequested.add(`${slot}|${id}`);
      }
    }
    const withHeld = held && held.length > 0 ? { heldForVerification: held } : {};
    const forced = creditWatchForced.has(slot);
    let near = forced;
    for (const sess of sessions) {
      if (near) break;
      try { if (cfg.nearWall(sess)) near = true; } catch { near = true; /* @silent-fallback-ok — no margin answer = treat as near (fail closed) */ }
    }
    if (!near) { out.push({ slot, ...withHeld, result: 'skipped', why: 'not-near-wall' }); continue; }
    const last = creditWatchLastRead.get(slot);
    if (!forced && last !== undefined && nowMs - last < AGY_CREDIT_WATCH_INTERVAL_MS) { out.push({ slot, ...withHeld, result: 'skipped', why: 'read-recently' }); continue; }
    creditWatchLastRead.set(slot, nowMs);
    creditWatchForced.delete(slot);
    let read: number | null = null;
    try { read = await cfg.readCredits(first.home); } catch { read = null; /* @silent-fallback-ok — unreadable = unknown; the guard stays on (P-d) */ }
    if (read === null || !Number.isFinite(read)) { storeCreditUnknown(first.home, nowMs); out.push({ slot, ...withHeld, result: 'unknown' }); continue; }
    const prevState = getCreditState(first.home);
    const prev = prevState?.remaining ?? null;
    // Stored without the D119 hook firing back into this tick.
    saveCreditState(first.home, { remaining: read, atMs: nowMs, everPositive: (prevState?.everPositive ?? false) || read > 0, lastUnknownAtMs: prevState?.lastUnknownAtMs ?? null });
    if (prev === null || read >= prev) { out.push({ slot, ...withHeld, result: 'ok' }); continue; }
    const workHome = agyHomeForPurpose(first.home, 'work');
    const detail = `AI-credit balance dropped from ${prev} to ${read} while an agent session on this account was live (5-minute watch)`;
    closeAgyHome(workHome, 'antigravity-credit-overflow', detail, nowMs);
    const cfgGates = gatesConfig;
    let verificationCancelled = false;
    if (cfgGates) {
      emitRepair(cfgGates, { reason: 'antigravity-credit-overflow', accountId: first.accountId, home: workHome, detail, expectedEmail: null }, nowMs);
      verificationCancelled = cancelVerificationForCurrentBinary(cfgGates, detail, nowMs);
    }
    cfg.log?.(`[antigravity-credits] ${workHome}: ${detail}; account paused${verificationCancelled ? ', verification for this agy version cancelled' : ''}, stopping ${sessions.length} session(s) with messages held`);
    const stopped = await stopEach(cfg, sessions, { holdMessages: true, reason: 'antigravity-credit-overflow', when: 'now', detail });
    out.push({ slot, ...withHeld, result: 'paused', from: prev, to: read, stopped, verificationCancelled });
  }
  return out;
}

/** Run the D108 tick on a timer (unref'd, every minute; the tick keeps each account to one read per 5 min). Returns a stop function. */
export function startAgyCreditWatch(cfg: AgyCreditWatchConfig, intervalMs: number = 60_000): () => void {
  activeCreditWatch = cfg;
  let running = false;
  const t = setInterval(() => {
    if (running) return;
    running = true;
    void agyCreditWatchTick(cfg).catch((err) => cfg.log?.(`[antigravity-credits] watch tick failed: ${err instanceof Error ? err.message : String(err)}`)).finally(() => { running = false; });
  }, intervalMs);
  t.unref?.();
  return () => { clearInterval(t); if (activeCreditWatch === cfg) activeCreditWatch = null; };
}

/** Test seam: register a watch config for the D119 hook without a timer. */
export function setActiveAgyCreditWatchForTests(cfg: AgyCreditWatchConfig | null): void {
  activeCreditWatch = cfg;
}

/**
 * A run log shows paid AI-credit use enabled (D14/D24). agy 1.5.21 never logs the
 * setting (D61), so this is a harmless extra signal only; the balance is the check.
 */
/** D70: only an agy record (never tool or model text) can show paid-credit use. */
export function agyLogShowsCreditOverflow(logText: string): boolean {
  return agyOwnLogRecords(logText).some((r) => /useG1Credits\s*[=:]\s*true/i.test(r.message));
}

export interface AgyRunLogCheck {
  identity: 'match' | 'mismatch' | 'unverified';
  creditOverflow: boolean;
  /** The caller must discard the run's output. */
  discard: boolean;
}

/**
 * Post-run corroboration from a finished run's OWN log (D24). Reads the first 64 KB.
 * A log naming another account → discard + close the home (repair: re-sign-in as the
 * recorded identity, D52). A log showing paid-credit use → close the home (repair
 * queue). A log naming the right account renews the identity cache (D33).
 */
export function checkAgyRunLog(input: {
  home: string;
  logText: string;
  expectedEmail: string | null;
  accountId: string | null;
  nowMs?: number;
  /** When the log was last written (its mtime). A log older than the login file says nothing about the current login (D33). */
  logWrittenMs?: number;
}): AgyRunLogCheck {
  const text = input.logText.length > AGY_RUN_LOG_IDENTITY_BYTES ? input.logText.slice(0, AGY_RUN_LOG_IDENTITY_BYTES) : input.logText;
  // D70: the FIRST applyAuthResult among agy's own records only.
  const first = agyLogFirstAuthEmail(text);
  const seen = first && first.includes('@') ? first : null;
  const nowMs = input.nowMs ?? Date.now();
  const token = tokenStat(input.home);
  const predatesLogin = input.logWrittenMs !== undefined && token !== null && input.logWrittenMs < token.mtimeMs;
  const identity = predatesLogin
    ? 'unverified' as const
    : noteAgyIdentity({ home: input.home, observedEmail: seen, expectedEmail: input.expectedEmail, nowMs, source: 'run-log' });
  const creditOverflow = agyLogShowsCreditOverflow(text);
  if (creditOverflow) closeAgyHome(input.home, 'antigravity-credit-overflow', 'a run log showed paid AI-credit use enabled', nowMs);
  const cfg = gatesConfig;
  if (cfg && identity === 'mismatch') {
    emitRepair(cfg, { reason: 'antigravity-identity-mismatch', accountId: input.accountId, home: input.home, detail: 'a run\'s own log named a different account; its output was discarded', expectedEmail: input.expectedEmail }, nowMs);
  }
  if (cfg && creditOverflow) {
    emitRepair(cfg, { reason: 'antigravity-credit-overflow', accountId: input.accountId, home: input.home, detail: 'a run log showed paid AI-credit use enabled', expectedEmail: input.expectedEmail }, nowMs);
  }
  return { identity, creditOverflow, discard: identity === 'mismatch' || creditOverflow };
}

/** @deprecated use checkAgyRunLog. The identity verdict of a finished run's own log. */
export function checkAgyRunIdentity(input: {
  home: string;
  logText: string;
  expectedEmail: string | null;
  accountId: string | null;
  nowMs?: number;
}): 'match' | 'mismatch' | 'unverified' {
  return checkAgyRunLog(input).identity;
}
