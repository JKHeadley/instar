/**
 * Which login is slow right now, for one model, seen from the short checks themselves.
 *
 * A usage limit answers at once and has its own hold (internalCodexAccount.ts). A slow login does
 * not: every check waits on it until its time runs out. One login usually carries nearly all
 * checks, so there is nothing beside it to compare with. The measure is therefore the usual time
 * of the model: the middle of all its calls in the last hours, over all logins.
 *
 * In memory only. After a restart the usual time is unknown for a few minutes; until then only a
 * call that ran out of time moves the next one.
 */

/** A short check under this is never slow. */
export const SLOW_CALL_MS = 10_000;
/**
 * A deadline counts against a login only when the call had this long. The caller's clock starts
 * before ours, and a call that was handed over with its time nearly gone proves nothing.
 */
const FAIR_TIME_MS = 8_000;
/** The slow calls must lie this close together, and a slow login rests this long. */
export const SLOW_REST_MS = 15 * 60_000;
/** After one call ran out of time: short, because a single one also happens on a healthy login. */
export const AFTER_TIMEOUT_REST_MS = 60_000;
/** Two different logins out of time within this span bring the light model, for this span. */
export const LIGHT_MODEL_MS = 5 * 60_000;
/** A try that never reports back (stopped before it started) is given up after this. */
export const TRY_LOST_MS = 60_000;
/** The usual time: how far back, from how many calls on, and how many are kept. */
const USUAL_SPAN_MS = 12 * 3_600_000;
export const USUAL_MIN_CALLS = 20;
const USUAL_MAX_CALLS = 4_000;
const SLOW_CALLS_IN_A_ROW = 3;
const TIMES_USUAL = 3;

/** Names one try. Only the call that carries it settles that try. */
export type TryToken = object;

export interface SpeedSample { ms: number; ok: boolean; timedOut?: boolean; tryToken?: TryToken }

export type RestReason = 'ran-out-of-time' | 'slower-than-usual' | 'slow-again';
/** A rest that began, for the log. */
export interface RestStarted { at: number; until: number; model: string; reason: RestReason }

interface ModelState {
  /** Every call of the last hours, oldest first. */
  all: Array<{ at: number; ms: number }>;
  /** Per login: when its newest calls in a row were slow. A quick one empties it. */
  slowInARow: Map<string, number[]>;
  resting: Map<string, { until: number; trying?: { token: TryToken; at: number } }>;
  ranOut: Map<string, number>;
  lightUntil: number;
}

export class CodexAccountSpeed {
  private readonly models = new Map<string, ModelState>();

  clear(): void { this.models.clear(); }

  /** True while no check of this model should go to this login: it rests, or one check is trying it. */
  isResting(accountId: string, model: string, now: number): boolean {
    const rest = this.models.get(model)?.resting.get(accountId);
    if (!rest) return false;
    return now < rest.until || (rest.trying !== undefined && now - rest.trying.at < TRY_LOST_MS);
  }

  /** The login a check was given. The first check after its rest gets the token and tries it. */
  picked(accountId: string, model: string, now: number): TryToken | undefined {
    const rest = this.models.get(model)?.resting.get(accountId);
    // Still resting, or being tried: it was picked because every login rests. That is no try.
    if (!rest || this.isResting(accountId, model, now)) return undefined;
    rest.trying = { token: {}, at: now };
    return rest.trying.token;
  }

  useLightModel(model: string, now: number): boolean {
    return now < (this.models.get(model)?.lightUntil ?? 0);
  }

  /** Returns the rest that this call began, if any. */
  record(accountId: string, model: string, sample: SpeedSample, now: number): RestStarted | undefined {
    const { ms, ok } = sample;
    const ranOut = !ok && sample.timedOut === true && ms >= FAIR_TIME_MS;
    const rest = this.models.get(model)?.resting.get(accountId);
    const isTry = sample.tryToken !== undefined && rest?.trying?.token === sample.tryToken;
    // A quick failure says nothing about speed. The breakers handle it, and the next check may try.
    if (!ok && !ranOut && ms < SLOW_CALL_MS) {
      if (isTry) delete rest!.trying;
      return undefined;
    }
    let state = this.models.get(model);
    if (!state) {
      state = { all: [], slowInARow: new Map(), resting: new Map(), ranOut: new Map(), lightUntil: 0 };
      this.models.set(model, state);
    }
    const usual = ms >= SLOW_CALL_MS ? this.usualMs(state, now) : null;
    const slow = ranOut || (usual !== null && ms >= TIMES_USUAL * usual);
    state.all.push({ at: now, ms });
    if (state.all.length > USUAL_MAX_CALLS) state.all.shift();
    const inARow = slow ? [...(state.slowInARow.get(accountId) ?? []), now].slice(-SLOW_CALLS_IN_A_ROW) : [];
    state.slowInARow.set(accountId, inARow);

    if (ranOut) {
      for (const [id, at] of state.ranOut) if (now - at >= LIGHT_MODEL_MS) state.ranOut.delete(id);
      state.ranOut.set(accountId, now);
      if (state.ranOut.size >= 2) {
        state.lightUntil = now + LIGHT_MODEL_MS;
        state.ranOut.clear();
      }
    }
    if (isTry) {
      state.resting.delete(accountId);
      if (!slow) state.ranOut.delete(accountId);
    }
    const trying = state.resting.get(accountId)?.trying;
    // While one call tries the login, an older one that comes back late decides nothing.
    if (!slow || (trying && now - trying.at < TRY_LOST_MS)) return undefined;
    const reason: RestReason | null = isTry ? 'slow-again'
      : inARow.length === SLOW_CALLS_IN_A_ROW && now - inARow[0] < SLOW_REST_MS ? 'slower-than-usual'
        : ranOut ? 'ran-out-of-time' : null;
    if (!reason) return undefined;
    const until = now + (reason === 'ran-out-of-time' ? AFTER_TIMEOUT_REST_MS : SLOW_REST_MS);
    const before = state.resting.get(accountId)?.until ?? 0;
    if (until <= before) return undefined;
    state.resting.set(accountId, { until });
    // One line per rest: calls that were still running only lengthen it.
    const goesOn = before > now && before - now > AFTER_TIMEOUT_REST_MS;
    return goesOn || (before > now && reason === 'ran-out-of-time') ? undefined : { at: now, until, model, reason };
  }

  /** The middle of all calls of this model in the last hours; null while there are too few. */
  private usualMs(state: ModelState, now: number): number | null {
    const recent = state.all.filter((c) => now - c.at < USUAL_SPAN_MS);
    if (recent.length < USUAL_MIN_CALLS) return null;
    return recent.map((c) => c.ms).sort((a, b) => a - b)[recent.length >> 1];
  }
}
