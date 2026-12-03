/**
 * `monitoring.localVerify.selfHeal` (spec docs/specs/test-machine-version-self-heal.md,
 * "Decision points touched": timing knobs and history bounds).
 *
 * Every knob is a judgment-candidate with a deterministic floor: a value outside its range
 * falls back to the default with a logged warning (never silently), and `enabled` is NOT
 * written by migration: omitted follows the development-agent gate (live on a development
 * agent, dark on the fleet), so `resolveDevAgentGate` is the caller's job.
 */

export interface SelfHealConfigBlock {
  /** Omitted ⇒ the development-agent gate decides. */
  enabled?: boolean;
  /** The session the out-of-line and repair alarms go to. Omitted ⇒ `monitoring.localVerify.operatorSession`. */
  alarmSession?: string;
  /** Out-of-line episode closes only after this long in line (default 5 min, range 1–15 min). */
  closeHysteresisMs?: number;
  /** Minimum spacing between two repair attempts (default 10 min; range from the measured boot time up to 30 min minus one boot). */
  attemptSpacingMs?: number;
  /** Retry rungs after the second failure (default 60 min, 4 h, 24 h). */
  retryBackoffMs?: number[];
  /** Reminder rungs after the 30-minute alarm (default 2 h, 6 h, 24 h). */
  reminderBackoffMs?: number[];
  /** At most this many daily reminders, then silence (default 3). */
  maxDailyReminders?: number;
  /** More than this many non-superseded episodes in the window is flapping (default 3, range 2–10). */
  flappingEpisodes?: number;
  /** The flapping window (default 24 h, range 6–72 h). */
  flappingWindowMs?: number;
  /** The steward tick (default 60 s, range 30–300 s). */
  tickMs?: number;
  /** Advert freshness in full capacity beats (default 3, range 2–10). */
  advertFreshnessBeats?: number;
  /** How long a held steward restart waits before the alarm names it (default 2 h, range 30 min–12 h). */
  restartHoldMaxMs?: number;
  /** An `until:` fence may lie at most this far ahead (default 30 days, range 1–90). */
  untilHorizonDays?: number;
  /** Attempts kept per open skew row (default 20). */
  attemptsKept?: number;
  /** Closed rows / episodes kept per machine (default 50) and the hard ceiling (default 300). */
  ringKeep?: number;
  ringCeiling?: number;
  /** An ack expires after this long (default 24 h). */
  ackExpiryMs?: number;
  /** A fence note is capped at this many characters (default 200). */
  noteMaxChars?: number;
  /** An attempt record body is capped at this many bytes (default 8 KiB). */
  attemptBodyMaxBytes?: number;
  /** Active fence records per machine (default 16). */
  maxActiveFences?: number;
  /** The out-of-line alarm fires after this long out (default 30 min; the operator's rule, range 10–120 min). */
  outOfLineAlarmMs?: number;
}

export interface ResolvedSelfHealConfig {
  alarmSession: string | null;
  closeHysteresisMs: number;
  attemptSpacingMs: number;
  retryBackoffMs: number[];
  reminderBackoffMs: number[];
  maxDailyReminders: number;
  flappingEpisodes: number;
  flappingWindowMs: number;
  tickMs: number;
  advertFreshnessBeats: number;
  restartHoldMaxMs: number;
  untilHorizonDays: number;
  attemptsKept: number;
  ringKeep: number;
  ringCeiling: number;
  ackExpiryMs: number;
  noteMaxChars: number;
  attemptBodyMaxBytes: number;
  maxActiveFences: number;
  outOfLineAlarmMs: number;
  /** Every knob that fell back to its default, with why. Never silent. */
  warnings: string[];
}

const MIN = 60_000;
const HOUR = 3_600_000;

export const SELF_HEAL_DEFAULTS: Omit<ResolvedSelfHealConfig, 'alarmSession' | 'warnings'> = Object.freeze({
  closeHysteresisMs: 5 * MIN,
  attemptSpacingMs: 10 * MIN,
  retryBackoffMs: [60 * MIN, 4 * HOUR, 24 * HOUR],
  reminderBackoffMs: [2 * HOUR, 6 * HOUR, 24 * HOUR],
  maxDailyReminders: 3,
  flappingEpisodes: 3,
  flappingWindowMs: 24 * HOUR,
  tickMs: 60_000,
  advertFreshnessBeats: 3,
  restartHoldMaxMs: 2 * HOUR,
  untilHorizonDays: 30,
  attemptsKept: 20,
  ringKeep: 50,
  ringCeiling: 300,
  ackExpiryMs: 24 * HOUR,
  noteMaxChars: 200,
  attemptBodyMaxBytes: 8192,
  maxActiveFences: 16,
  outOfLineAlarmMs: 30 * MIN,
});

/** The defaults `migrateConfig` writes for a missing block (without `enabled` and `alarmSession`). */
export function selfHealMigrationDefaults(): Record<string, unknown> {
  return { ...SELF_HEAL_DEFAULTS, retryBackoffMs: [...SELF_HEAL_DEFAULTS.retryBackoffMs], reminderBackoffMs: [...SELF_HEAL_DEFAULTS.reminderBackoffMs] };
}

interface Range { min: number; max: number }

const RANGES: Partial<Record<keyof typeof SELF_HEAL_DEFAULTS, Range>> = {
  closeHysteresisMs: { min: 1 * MIN, max: 15 * MIN },
  flappingEpisodes: { min: 2, max: 10 },
  flappingWindowMs: { min: 6 * HOUR, max: 72 * HOUR },
  tickMs: { min: 30_000, max: 300_000 },
  advertFreshnessBeats: { min: 2, max: 10 },
  restartHoldMaxMs: { min: 30 * MIN, max: 12 * HOUR },
  untilHorizonDays: { min: 1, max: 90 },
  attemptsKept: { min: 2, max: 200 },
  ringKeep: { min: 10, max: 300 },
  ringCeiling: { min: 50, max: 2000 },
  ackExpiryMs: { min: 1 * HOUR, max: 7 * 24 * HOUR },
  noteMaxChars: { min: 40, max: 1000 },
  attemptBodyMaxBytes: { min: 1024, max: 65_536 },
  maxActiveFences: { min: 1, max: 64 },
  maxDailyReminders: { min: 0, max: 30 },
  outOfLineAlarmMs: { min: 10 * MIN, max: 120 * MIN },
};

/**
 * Resolve the block. `bootDurationMs` is this machine's own measured boot time
 * (LeaseContinuity); until one is measured the attempt-spacing range check is skipped and
 * the default applies.
 */
export function resolveSelfHealConfig(raw: unknown, opts: { operatorSession?: string | null; bootDurationMs?: number | null } = {}): ResolvedSelfHealConfig {
  const block = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw as Record<string, unknown> : {};
  const warnings: string[] = [];
  const out: Record<string, unknown> = { ...SELF_HEAL_DEFAULTS, retryBackoffMs: [...SELF_HEAL_DEFAULTS.retryBackoffMs], reminderBackoffMs: [...SELF_HEAL_DEFAULTS.reminderBackoffMs] };

  for (const [key, range] of Object.entries(RANGES) as Array<[keyof typeof SELF_HEAL_DEFAULTS, Range]>) {
    const v = block[key];
    if (v === undefined) continue;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < range.min || v > range.max) {
      warnings.push(`selfHeal.${key}=${JSON.stringify(v)} is outside ${range.min}..${range.max}; using the default ${String(SELF_HEAL_DEFAULTS[key])}`);
      continue;
    }
    out[key] = Math.round(v);
  }

  // attemptSpacingMs: range from the measured boot time up to 30 min minus one measured boot.
  const spacing = block.attemptSpacingMs;
  if (spacing !== undefined) {
    const boot = typeof opts.bootDurationMs === 'number' && Number.isFinite(opts.bootDurationMs) && opts.bootDurationMs > 0 ? opts.bootDurationMs : null;
    if (typeof spacing !== 'number' || !Number.isFinite(spacing) || spacing <= 0) {
      warnings.push(`selfHeal.attemptSpacingMs=${JSON.stringify(spacing)} is not a positive number; using the default ${SELF_HEAL_DEFAULTS.attemptSpacingMs}`);
    } else if (boot !== null && (spacing < boot || spacing > 30 * MIN - boot)) {
      warnings.push(`selfHeal.attemptSpacingMs=${spacing} is outside this machine's range ${boot}..${30 * MIN - boot} (measured boot ${boot} ms); using the default ${SELF_HEAL_DEFAULTS.attemptSpacingMs}`);
    } else {
      out.attemptSpacingMs = Math.round(spacing);
    }
  }

  for (const key of ['retryBackoffMs', 'reminderBackoffMs'] as const) {
    const v = block[key];
    if (v === undefined) continue;
    const ok = Array.isArray(v) && v.length >= 1 && v.length <= 6 && v.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= MIN && n <= 7 * 24 * HOUR)
      && v.every((n, i) => i === 0 || n >= (v[i - 1] as number));
    if (!ok) {
      warnings.push(`selfHeal.${key} must be 1..6 non-decreasing durations between 1 min and 7 days; using the default`);
      continue;
    }
    out[key] = (v as number[]).map((n) => Math.round(n));
  }

  if ((out.ringKeep as number) > (out.ringCeiling as number)) {
    warnings.push(`selfHeal.ringKeep (${String(out.ringKeep)}) exceeds ringCeiling (${String(out.ringCeiling)}); using the defaults for both`);
    out.ringKeep = SELF_HEAL_DEFAULTS.ringKeep;
    out.ringCeiling = SELF_HEAL_DEFAULTS.ringCeiling;
  }

  const rawSession = block.alarmSession;
  let alarmSession: string | null = null;
  if (typeof rawSession === 'string' && rawSession.trim() && rawSession.trim().length <= 200) alarmSession = rawSession.trim();
  else if (rawSession !== undefined) warnings.push('selfHeal.alarmSession is not a session name; falling back to monitoring.localVerify.operatorSession');
  if (alarmSession === null) {
    const op = typeof opts.operatorSession === 'string' ? opts.operatorSession.trim() : '';
    alarmSession = op && op.length <= 200 ? op : null;
  }

  return { ...(out as Omit<ResolvedSelfHealConfig, 'alarmSession' | 'warnings'>), alarmSession, warnings };
}

/** The config keys under `monitoring.localVerify` whose PATCH must merge deeply (spec Deliverables). */
export const LOCAL_VERIFY_DEEP_MERGE_KEYS = Object.freeze(['peer', 'selfHeal', 'laneShards', 'helper', 'smallPeerTrial'] as const);
