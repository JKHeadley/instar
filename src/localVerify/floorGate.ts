/**
 * The floor follows what GitHub actually enforces (spec
 * docs/specs/local-verify-merge-authority.md §4 "The floor follows what GitHub
 * actually enforces", §3 "Floor selection is one function", Rollback).
 *
 * Each reconcile pass reads two non-admin endpoints:
 *   GET /repos/{o}/{r}/rules/branches/main  (ruleset rules)        — edit A
 *   GET /repos/{o}/{r}/branches/main        (classic protection)   — edit B
 * plus `current_user_can_bypass` from GET /repos/{o}/{r}/rulesets/{id}.
 *
 * The `local` floor is EFFECTIVE only when the ruleset requires
 * `instar/local-verify` (no integration_id, strict off) AND classic protection has
 * no required contexts AND the agent cannot bypass the ruleset (`never`); otherwise
 * `awaiting-edit-a` / `awaiting-edit-b` / `bypass-not-never` / `settings-unreadable`.
 * Neither endpoint requiring any status check ⇒ ONE HIGH signal.
 *
 * `floorFor(pr)` is the ONE floor-selection function, used by the status
 * projection now and by safe-merge (via the server) and the watcher later.
 * The mirror stays on whenever the check is required; unreadable ⇒ treated as
 * required — independent of `monitoring.localVerify.enabled`.
 *
 * Fail closed (2026-10-25): the CONFIGURED floor decides which authority may say
 * `success`. An eligible PR of a configured-local install is on the local floor
 * even while the settings are not (yet, or transiently not) effective — it then
 * carries a named `localHold()` and projects `pending`, never the Actions mirror.
 * On 2026-10-25T04:08:46Z one of the three settings reads (the ruleset bypass)
 * failed, `state()` read `settings-unreadable`, `floorFor` answered `actions`,
 * and the mirror posted `success · actions-floor green` on five heads the local
 * suite had never passed; GitHub's native auto-merge merged all five. The Actions
 * floor is for installs whose configured floor IS `actions` (and for ineligible
 * PRs, whose merge authority was never local).
 */

import { LOCAL_VERIFY_STATUS_CONTEXT, type FloorMode } from './statusProjection.js';

/** The `instar-main-protection` ruleset (current_user_can_bypass is readable without admin). */
export const MAIN_PROTECTION_RULESET_ID = 15247386;

/** Why each of the three settings reads failed on the last refresh (absent = that read succeeded). */
export interface FloorReadErrors { rules?: string; branch?: string; bypass?: string }
const FLOOR_READ_LABEL: Record<keyof FloorReadErrors, string> = { rules: 'branch rules', branch: 'branch protection', bypass: 'ruleset bypass' };
/**
 * A transport timeout or a cut connection as Go's HTTP client reports them, with no HTTP answer: the only
 * failures read once more. Narrow on purpose: an arbitrary "timeout" (a credential helper's) is not one.
 */
export const FLOOR_READ_TRANSIENT = /net\/http: TLS handshake timeout|: i\/o timeout\b|\(Client\.Timeout exceeded while awaiting headers\)|: context deadline exceeded\b|: unexpected EOF\b|^unexpected EOF$/m;
/** Each settings read has 30 s; a re-read only uses what is left of that same budget. */
export const FLOOR_READ_BUDGET_MS = 30_000;
/** A re-read is not started with less than this left of the budget. */
export const FLOOR_REREAD_MIN_MS = 2_000;
/** The last good read is used for a read lost to a slow line only while it is at most this old (longest spell: 202 s). */
export const FLOOR_LAST_GOOD_MAX_MS = 5 * 60_000;
export function markFloorReadTransient(e: Error): void { (e as Error & { transient?: true }).transient = true; }
function isTransient(e: unknown): boolean { return e instanceof Error && (e as Error & { transient?: true }).transient === true; }

/** Pure: a short, single-line reason for a failed read (first line, at most 200 characters). */
export function floorReadErrorText(e: unknown): string {
  const raw = e instanceof Error ? e.message : typeof e === 'string' ? e : 'unknown error';
  const line = raw.split('\n').map((l) => l.trim()).find((l) => l.length > 0) ?? 'unknown error';
  return line.length > 200 ? `${line.slice(0, 197)}...` : line;
}

export type FloorSettingsState =
  | 'effective'
  | 'awaiting-edit-a'
  | 'awaiting-edit-b'
  | 'bypass-not-never'
  | 'settings-unreadable'
  | 'config-actions';

export interface FloorSettings {
  /** The ruleset requires instar/local-verify (any form); null = unreadable. */
  rulesetRequiresCheck: boolean | null;
  /** …and in the form edit A specifies (no integration_id, strict off). */
  rulesetEditA: boolean;
  /** Every context the ruleset requires (for the mirror's union). */
  rulesetContexts: string[];
  /** Classic protection's required contexts; null = unreadable. */
  classicContexts: string[] | null;
  /** `current_user_can_bypass`; null = unreadable. */
  bypass: string | null;
  /** True when both endpoints were read and neither requires any status check. */
  noRequiredChecksAnywhere: boolean;
}

/** Pure: parse the two endpoint bodies + the bypass value. */
export function evaluateFloorSettings(rules: unknown, branch: unknown, bypass: string | null): FloorSettings {
  let rulesetRequiresCheck: boolean | null = null;
  let rulesetEditA = false;
  let rulesetContexts: string[] = [];
  if (Array.isArray(rules)) {
    rulesetRequiresCheck = false;
    rulesetContexts = [];
    for (const rule of rules as Array<Record<string, unknown>>) {
      if (rule?.type !== 'required_status_checks') continue;
      const params = (rule.parameters ?? {}) as { required_status_checks?: Array<{ context?: string; integration_id?: number | null }>; strict_required_status_checks_policy?: boolean };
      for (const c of params.required_status_checks ?? []) {
        if (typeof c?.context !== 'string') continue;
        rulesetContexts.push(c.context);
        if (c.context === LOCAL_VERIFY_STATUS_CONTEXT) {
          rulesetRequiresCheck = true;
          if ((c.integration_id === undefined || c.integration_id === null) && params.strict_required_status_checks_policy !== true) rulesetEditA = true;
        }
      }
    }
  }
  // Classic protection: `protected: false` is the only "requires nothing" answer.
  // `protected: true` without a readable `protection` block (or no `protected`
  // field at all) is unreadable — never read as "no required contexts".
  let classicContexts: string[] | null = null;
  if (branch && typeof branch === 'object') {
    const b = branch as { protected?: boolean; protection?: { enabled?: boolean; required_status_checks?: { contexts?: unknown; checks?: Array<{ context?: string }> } | null } };
    if (b.protected === false) {
      classicContexts = [];
    } else if (b.protection && typeof b.protection === 'object') {
      const rsc = b.protection.required_status_checks;
      const set = new Set<string>();
      if (rsc && Array.isArray(rsc.contexts)) for (const c of rsc.contexts) if (typeof c === 'string') set.add(c);
      if (rsc && Array.isArray(rsc.checks)) for (const c of rsc.checks) if (typeof c?.context === 'string') set.add(c.context);
      classicContexts = [...set];
    }
  }
  const noRequiredChecksAnywhere = rulesetRequiresCheck !== null && classicContexts !== null
    && rulesetContexts.length === 0 && classicContexts.length === 0;
  return { rulesetRequiresCheck, rulesetEditA, rulesetContexts, classicContexts, bypass, noRequiredChecksAnywhere };
}

/** Pure: the settings state for a configured floor. */
export function floorSettingsState(s: FloorSettings, configFloor: FloorMode): FloorSettingsState {
  if (configFloor !== 'local') return 'config-actions';
  if (s.rulesetRequiresCheck === null || s.classicContexts === null || s.bypass === null) return 'settings-unreadable';
  if (!s.rulesetEditA) return 'awaiting-edit-a';
  if (s.classicContexts.length > 0) return 'awaiting-edit-b';
  if (s.bypass !== 'never') return 'bypass-not-never';
  return 'effective';
}

export interface FloorGateSeams {
  /** GET /repos/{o}/{r}/rules/branches/main → parsed array; null on read failure. */
  readRulesBranches(timeoutMs?: number): Promise<unknown | null>;
  /** GET /repos/{o}/{r}/branches/main → parsed object; null on read failure. */
  readBranch(timeoutMs?: number): Promise<unknown | null>;
  /** GET /repos/{o}/{r}/rulesets/{id} → `current_user_can_bypass`; null on read failure. */
  readRulesetBypass(timeoutMs?: number): Promise<string | null>;
  now(): number;
  /** The short pause before a re-read (default: a real timer). */
  sleep?(ms: number): Promise<void>;
  /** 0..1 for the re-read jitter (default Math.random). */
  random?(): number;
  signal?(key: string, detail: Record<string, unknown>): void;
  audit(event: Record<string, unknown>): void;
}

export interface FloorGateConfig {
  repo: string;
  /** `monitoring.greenPrAutoMerge.floor`, read live. */
  configFloor(): FloorMode;
  /** `monitoring.greenPrAutoMerge.repo`, read live. */
  watcherRepo(): string;
}

export class FloorGate {
  private settings: FloorSettings | null = null;
  private lastReadAt: number | null = null;
  private lastReadErrors: FloorReadErrors = {};
  private lastState: FloorSettingsState | null = null;
  /** When the settings read last became readable again after `settings-unreadable` (record only). */
  private readableAgainAt: number | null = null;
  /** Set while a failed read is being read once more; nothing is handed off meanwhile. */
  private recheckingSince: number | null = null;
  private readonly raised = new Set<string>();
  /** The last fully fresh read whose settings were effective, with when it was read (memory only). */
  private lastEffective: { values: { rules: unknown | null; branch: unknown | null; bypass: string | null }; at: number } | null = null;
  /** While the published settings carry a reused read: when that reuse runs out (held from then until a fresh read). */
  private lastGoodExpiresAt: number | null = null;
  private reuseExpired(): boolean { return this.lastGoodExpiresAt !== null && this.seams.now() > this.lastGoodExpiresAt; }

  constructor(private readonly cfg: FloorGateConfig, private readonly seams: FloorGateSeams) {}

  async refresh(): Promise<FloorSettings> {
    // Each failed read keeps its reason, so a `settings-unreadable` hold says which GitHub read
    // failed and why (before 2026-12-11 the reasons were discarded and the hold could not say why).
    const errors: FloorReadErrors = {};
    const transient = new Set<keyof FloorReadErrors>();
    // From the FIRST failed read until the new evaluation is published, the last settings are not
    // vouched for (Scaling 58dc4224): a sibling may still be pending for many seconds.
    const why = (which: keyof FloorReadErrors) => (e: unknown): null => {
      if (this.recheckingSince === null) this.recheckingSince = this.seams.now();
      errors[which] = floorReadErrorText(e);
      if (isTransient(e)) transient.add(which); else transient.delete(which);
      return null;
    };
    const read = {
      rules: (ms?: number) => this.seams.readRulesBranches(ms).catch(why('rules')),
      branch: (ms?: number) => this.seams.readBranch(ms).catch(why('branch')),
      bypass: (ms?: number) => this.seams.readRulesetBypass(ms).catch(why('bypass')) as Promise<string | null>,
    };
    let s: FloorSettings;
    try {
      const startedAt = this.seams.now();
      const values: { rules: unknown | null; branch: unknown | null; bypass: string | null } = { rules: null, branch: null, bypass: null };
      [values.rules, values.branch, values.bypass] = await Promise.all([read.rules(), read.branch(), read.bypass()]);
      // One re-read of a read that failed on transport alone, inside what is left of the same 30 s budget
      // (GitHub settings reads time out for a minute or two about every half hour: 28 holds on 18 Dec).
      // Reads that succeeded are kept. A read still lost to the slow line after this may use the last good read below.
      const retry = [...transient];
      const lateValue: Partial<Record<keyof FloorReadErrors, unknown>> = {};
      if (retry.length > 0) {
        const sleep = this.seams.sleep ?? ((ms: number) => new Promise<void>((r) => { setTimeout(r, ms).unref?.(); }));
        const pause = 200 + Math.floor((this.seams.random ?? Math.random)() * 800);
        const leftAt = () => FLOOR_READ_BUDGET_MS - (this.seams.now() - startedAt);
        let left = leftAt() - pause;
        if (left >= FLOOR_REREAD_MIN_MS) {
          await sleep(pause);
          left = leftAt(); // after the ACTUAL pause, which may have overslept
        }
        if (left >= FLOOR_REREAD_MIN_MS) {
          for (const k of retry) delete errors[k];
          transient.clear();
          // Each answer is timed on its own: a read that answered inside the budget is taken even when a sibling
          // was late (18:00:59 PT on 18 Dec, rules answered in time and was dropped because bypass was slow).
          const again = await Promise.all(retry.map((k) => read[k](left).then((v) => ({ v, late: leftAt() < 0 }))));
          const lateReads = retry.filter((_k, i) => again[i].late);
          retry.forEach((k, i) => {
            // A late answer is not taken. It stays eligible for the last good read only if it failed on transport
            // (why() keeps that mark); a late HTTP error, malformed answer or late value never does (Scaling 04af6063).
            if (again[i].late && errors[k] === undefined) errors[k] = 'answered after the 30 s settings read budget';
            if (again[i].late && again[i].v !== null) lateValue[k] = again[i].v;
            (values as Record<string, unknown>)[k] = again[i].late ? null : again[i].v;
          });
          this.seams.audit({ event: 'floor-settings-reread', reads: retry, pauseMs: pause, budgetLeftMs: left,
            ...(lateReads.length > 0 ? { late: true, lateReads } : {}),
            recovered: retry.filter((k) => errors[k] === undefined), ...(Object.keys(errors).length > 0 ? { readErrors: { ...errors } } : {}) });
        } else {
          this.seams.audit({ event: 'floor-settings-reread-skipped', reads: retry, budgetLeftMs: left });
        }
      }
      // The last good read (Chief 312dc4da, 18 Dec): a read still missing ONLY because the line was slow takes its
      // value from the last fully effective fresh read, if that is at most FLOOR_LAST_GOOD_MAX_MS old. Spells last
      // 68-202 s (33 on 18 Dec), so no re-read inside 30 s recovers one. HTTP errors and malformed answers still
      // hold; GitHub enforces its own rules at merge, so an older read cannot land what the current rules forbid.
      const keys = ['rules', 'branch', 'bypass'] as const;
      // Any answer that contradicts the last good read, fresh or late, discards it first (Scaling 04af6063): it is
      // never used against evidence that the settings changed.
      if (this.lastEffective) {
        const was = this.lastEffective;
        const seen = (k: (typeof keys)[number]) => (values[k] !== null ? values[k] : lateValue[k] ?? null);
        const differed = keys.filter((k) => seen(k) !== null && JSON.stringify(seen(k)) !== JSON.stringify(was.values[k]));
        if (differed.length > 0) {
          this.seams.audit({ event: 'floor-settings-last-good-differed', reads: differed, ageMs: this.seams.now() - was.at });
          this.lastEffective = null;
        }
      }
      const missing = keys.filter((k) => values[k] === null);
      const lastGood = this.lastEffective;
      const ageMs = lastGood ? this.seams.now() - lastGood.at : null;
      const usable = missing.length > 0 && missing.every((k) => transient.has(k)) && lastGood !== null
        && ageMs !== null && ageMs >= 0 && ageMs <= FLOOR_LAST_GOOD_MAX_MS;
      if (usable) {
        for (const k of missing) (values as Record<string, unknown>)[k] = lastGood.values[k];
        this.seams.audit({ event: 'floor-settings-last-good', reads: missing, ageMs, readErrors: { ...errors } });
      }
      // The reuse is bounded in USE too: past the last good read's age limit the floor holds until a fresh read.
      this.lastGoodExpiresAt = usable && lastGood ? lastGood.at + FLOOR_LAST_GOOD_MAX_MS : null;
      s = evaluateFloorSettings(values.rules, values.branch, values.bypass);
      this.settings = s;
      if (missing.length === 0) {
        // Only a fully fresh read sets or clears the last good one, so its age is never extended by a reuse; a
        // fully fresh read that is not effective (a changed policy) leaves nothing to fall back on.
        this.lastEffective = floorSettingsState(s, this.cfg.configFloor()) === 'effective' ? { values: { ...values }, at: this.seams.now() } : null;
      }
    } catch (e) {
      // An unexpected failure mid-refresh publishes unreadable settings: the last ones are never vouched for again.
      this.settings = evaluateFloorSettings(null, null, null);
      throw e;
    } finally {
      this.recheckingSince = null; // released only once the new evaluation is published
    }
    this.lastReadErrors = errors;
    this.lastReadAt = this.seams.now();
    const state = this.state();
    if (state !== this.lastState) {
      if (this.lastState === 'settings-unreadable') this.readableAgainAt = this.lastReadAt;
      this.seams.audit({ event: 'floor-settings', state, from: this.lastState, rulesetRequiresCheck: s.rulesetRequiresCheck, classicContexts: s.classicContexts?.length ?? null, bypass: s.bypass,
        ...(Object.keys(errors).length > 0 ? { readErrors: errors } : {}) });
      this.lastState = state;
    }
    if (s.noRequiredChecksAnywhere) this.raise('local-verify:no-required-checks', { severity: 'HIGH' });
    else this.raised.delete('local-verify:no-required-checks');
    if (this.cfg.configFloor() === 'local' && s.bypass !== null && s.bypass !== 'never') this.raise('local-verify:bypass-not-never', { bypass: s.bypass });
    else if (s.bypass === 'never') this.raised.delete('local-verify:bypass-not-never');
    return s;
  }

  private raise(key: string, detail: Record<string, unknown>): void {
    if (this.raised.has(key)) return;
    this.raised.add(key);
    this.seams.audit({ event: 'signal', key, ...detail });
    try { this.seams.signal?.(key, detail); } catch { /* @silent-fallback-ok: a sink failure never changes the floor */ }
  }

  /**
   * When GitHub's settings read last worked again after a `settings-unreadable` spell, or null if it has
   * not failed since boot. Record only: the hand-off retry's ready line reports the time since it.
   */
  settingsReadableAgainAt(): number | null {
    return this.readableAgainAt;
  }

  state(): FloorSettingsState {
    // While a failed read is read again the last settings are not vouched for: hold, as an unreadable read would.
    if (this.recheckingSince !== null && this.cfg.configFloor() === 'local') return 'settings-unreadable';
    if (this.reuseExpired() && this.cfg.configFloor() === 'local') return 'settings-unreadable';
    if (!this.settings) return this.cfg.configFloor() === 'local' ? 'settings-unreadable' : 'config-actions';
    return floorSettingsState(this.settings, this.cfg.configFloor());
  }

  /**
   * True when GitHub requires `instar/local-verify` — through the ruleset OR classic
   * protection. Unreadable ⇒ true (the mirror stays on).
   */
  checkRequired(): boolean {
    const known = this.checkRequiredKnown();
    return known === null ? true : known;
  }

  /** Required (true), readably not required (false), or unknown (null). */
  checkRequiredKnown(): boolean | null {
    const s = this.settings;
    if (!s) return null;
    if (s.rulesetRequiresCheck === true || (s.classicContexts ?? []).includes(LOCAL_VERIFY_STATUS_CONTEXT)) return true;
    if (s.rulesetRequiresCheck === null || s.classicContexts === null) return null;
    return false;
  }

  /** The two settings endpoints (rules + branch) were both read on the last refresh. */
  settingsReadable(): boolean {
    if (this.recheckingSince !== null) return false; // a failed read is being read again: admit and land nothing yet
    if (this.reuseExpired()) return false; // a reused read past its age limit: admit and land nothing until a fresh read
    return !!this.settings && this.settings.rulesetRequiresCheck !== null && this.settings.classicContexts !== null;
  }

  /** The configured floor is local for this install's repo (config local, the watcher's repo is this repo). */
  configuredLocal(): boolean {
    return this.cfg.configFloor() === 'local' && this.cfg.repo === this.cfg.watcherRepo();
  }

  /**
   * The single floor-selection function (§3). The CONFIGURED floor decides: an
   * eligible PR of a configured-local install is on the local floor whether or not
   * GitHub's settings are effective right now — see `localHold()` for the latter.
   * A settings state other than `effective` never moves a PR onto the Actions mirror.
   */
  floorFor(pr: { repo: string; eligible: boolean }): FloorMode {
    return this.configuredLocal() && pr.repo === this.cfg.repo && pr.eligible ? 'local' : 'actions';
  }

  /**
   * Why the local floor cannot vouch for a head right now: the settings state when
   * it is not `effective` (`settings-unreadable`, `awaiting-edit-a`, …); null when
   * effective or when the configured floor is not local. The projection turns a
   * hold into `pending · local-floor-held:<reason>` — never into the mirror.
   */
  localHold(): string | null {
    if (!this.configuredLocal()) return null;
    const state = this.state();
    return state === 'effective' ? null : state;
  }

  /** Contexts the mirror unions in (excluding instar/local-verify, done by the projection). */
  contexts(): { protectionContexts: string[]; rulesetContexts: string[] } {
    return { protectionContexts: this.settings?.classicContexts ?? [], rulesetContexts: this.settings?.rulesetContexts ?? [] };
  }

  status(): { state: FloorSettingsState; configFloor: FloorMode; checkRequired: boolean; settings: FloorSettings | null; lastReadAt: string | null; readErrors: FloorReadErrors } {
    return {
      state: this.state(), configFloor: this.cfg.configFloor(), checkRequired: this.checkRequired(), settings: this.settings,
      lastReadAt: this.lastReadAt === null ? null : new Date(this.lastReadAt).toISOString(),
      readErrors: { ...this.lastReadErrors },
    };
  }

  /** One plain line naming which settings reads failed on the last refresh and why; null when none failed. */
  readErrorSummary(): string | null {
    const parts = (Object.keys(this.lastReadErrors) as Array<keyof FloorReadErrors>)
      .map((k) => `${FLOOR_READ_LABEL[k]}: ${this.lastReadErrors[k]}`);
    return parts.length > 0 ? `GitHub settings read failed (${parts.join('; ')})` : null;
  }
}
