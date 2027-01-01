/**
 * Account placement exclusions: the operator's record of subscription accounts
 * this agent must not place sessions on (for example an account that carries a
 * person's own use). One reader, used by every automatic account chooser:
 * spawn placement, reactive and proactive swaps, the wall rescue, the
 * default-slot repoint, manual balance, Antigravity placement, internal-call
 * account picks (Codex internal calls and the Claude internal-call login), feedback
 * triage, the credential rebalancer, the silence referee, the usage-limit room check
 * and the pool-aware quota throttle.
 *
 * Record: `<stateDir>/state/account-placement-exclusions.json`
 *   { entries: [{ accountId, scope, source: { by, messageId, quote }, expires }] }
 *
 * An entry is honoured when its scope is `session-placement` (or ends with
 * `-session-placement`), its accountId is a non-empty string and its source
 * names who, which message and the quote (the same well-formedness rule as the
 * record's own checker; the source is NOT verified against a real message, and
 * honouring an entry can only narrow automatic choice, never grant it).
 *  - `expires` null = standing; a time at or before now = lifted (an expiry exactly
 *    equal to now is lifted); a time after now = standing. Only a full ISO-8601
 *    timestamp is accepted: `YYYY-MM-DDTHH:MM:SS`, optional 1-3 fraction digits, then
 *    `Z` or a numeric `+HH:MM`/`-HH:MM` offset, with a real calendar date (no 30 Feb).
 *    Anything else is honoured as standing (counted as badExpiry): a typo must not
 *    reopen the account (Date.parse alone reads "12-21" as 2001 and rolls 30 Feb over).
 *  - A non-object entry or a blank accountId is counted as malformed and ignored.
 *  - A placement entry with an incomplete source is counted as unsourced and not honoured.
 *  - An excluded account's login twins (pool rows with the same provider and email) are excluded too.
 *
 * File states:
 *  - absent: no exclusions (agents that never wrote one are unaffected).
 *  - unreadable (read error, not JSON after one re-read, or no `entries` array):
 *    the gate keeps using the LAST GOOD record this process read (its expiries
 *    still evaluated against now). Only when no good read ever happened does it
 *    exclude every account. A torn write or a typo therefore never reopens a
 *    listed account and never funnels every session onto the default login.
 *
 * Signal, not authority: an explicit pin (repair target, accountPin, an explicit
 * config home) is not filtered here.
 */
import fs from 'node:fs';
import path from 'node:path';

export const PLACEMENT_EXCLUSIONS_FILE = 'account-placement-exclusions.json';

export function placementExclusionsPath(stateDir: string): string {
  return path.join(stateDir, 'state', PLACEMENT_EXCLUSIONS_FILE);
}

export interface PlacementExclusionsRead {
  state: 'absent' | 'ok' | 'unreadable';
  /** Account ids honoured as excluded right now (empty unless state is 'ok'). */
  excluded: Set<string>;
  /** Explicit no-touch orders only. They do not change the placement decision. */
  handsOff?: Set<string>;
  /** Entries ignored as malformed (not an object, blank accountId). */
  malformed: number;
  /** Placement entries not honoured because their source is incomplete. */
  unsourced: number;
  /** Placement entries whose expiry would not parse; honoured as standing. */
  badExpiry: number;
  error?: string;
}

function isPlacementScope(scope: unknown): boolean {
  return typeof scope === 'string' && (scope === 'session-placement' || scope.endsWith('-session-placement'));
}

function nonEmpty(v: unknown): boolean {
  return typeof v === 'string' && v.trim().length > 0;
}

const empty = (state: PlacementExclusionsRead['state'], error?: string): PlacementExclusionsRead =>
  ({ state, excluded: new Set(), malformed: 0, unsourced: 0, badExpiry: 0, ...(error ? { error } : {}) });

const EXPIRY_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(?:Z|([+-])(\d{2}):(\d{2}))$/;

/**
 * Parse an expiry in the one supported form (see the header), or NaN. The calendar date is
 * checked by round-tripping its parts, so a rolled-over date (30 Feb) is NaN, never 2 March.
 */
export function parsePlacementExpiry(value: unknown): number {
  if (typeof value !== 'string') return Number.NaN;
  const m = EXPIRY_RE.exec(value);
  if (!m) return Number.NaN;
  const [y, mo, d, h, mi, se] = m.slice(1, 7).map(Number);
  if (mo < 1 || mo > 12 || d < 1 || h > 23 || mi > 59 || se > 59) return Number.NaN;
  if (m[7] && (Number(m[8]) > 23 || Number(m[9]) > 59)) return Number.NaN;
  const cal = new Date(0);
  cal.setUTCFullYear(y, mo - 1, d);
  if (cal.getUTCFullYear() !== y || cal.getUTCMonth() !== mo - 1 || cal.getUTCDate() !== d) return Number.NaN;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : Number.NaN;
}

/** Evaluate already-parsed record content at `nowMs`. */
export function evaluatePlacementExclusions(record: unknown, nowMs: number): PlacementExclusionsRead {
  const entries = record && typeof record === 'object' ? (record as { entries?: unknown }).entries : undefined;
  if (!Array.isArray(entries)) return empty('unreadable', 'record has no entries array');
  const out = empty('ok');
  for (const e of entries as unknown[]) {
    if (!e || typeof e !== 'object') { out.malformed++; continue; }
    const row = e as { accountId?: unknown; scope?: unknown; source?: { by?: unknown; messageId?: unknown; quote?: unknown } | null; expires?: unknown };
    if (!nonEmpty(row.accountId)) { out.malformed++; continue; }
    const handsOff = row.scope === 'hands-off';
    if (!handsOff && !isPlacementScope(row.scope)) continue;
    const src = row.source;
    if (!src || !nonEmpty(src.by) || !nonEmpty(src.messageId) || !nonEmpty(src.quote)) { out.unsourced++; continue; }
    if (row.expires !== null && row.expires !== undefined) {
      const endMs = parsePlacementExpiry(row.expires);
      if (!Number.isFinite(endMs)) out.badExpiry++;
      else if (endMs <= nowMs) continue;
    }
    if (handsOff) (out.handsOff ??= new Set()).add((row.accountId as string).trim());
    else out.excluded.add((row.accountId as string).trim());
  }
  return out;
}

function readRaw(file: string): { raw?: string; absent?: true; error?: string } {
  try {
    return { raw: fs.readFileSync(file, 'utf8') };
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') return { absent: true };
    return { error: err instanceof Error ? err.message : String(err) };
  }
}

/** Read and parse the record (one re-read on a parse failure, for a write caught mid-way). */
export function readPlacementExclusionsRecord(stateDir: string): { state: 'absent' } | { state: 'parsed'; record: unknown } | { state: 'unreadable'; error: string } {
  const file = placementExclusionsPath(stateDir);
  let lastError = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = readRaw(file);
    if (r.absent) return { state: 'absent' };
    if (r.error !== undefined) return { state: 'unreadable', error: r.error };
    try {
      return { state: 'parsed', record: JSON.parse(r.raw as string) };
    } catch {
      // A fixed reason only. The parser's message is never read: it can echo record text, digits included.
      lastError = 'parse-error';
    }
  }
  return { state: 'unreadable', error: lastError };
}

/** Read and evaluate the record in `stateDir` at `nowMs` (no last-good memory). */
export function readPlacementExclusions(stateDir: string, nowMs: number = Date.now()): PlacementExclusionsRead {
  const r = readPlacementExclusionsRecord(stateDir);
  if (r.state === 'absent') return empty('absent');
  if (r.state === 'unreadable') return empty('unreadable', r.error);
  return evaluatePlacementExclusions(r.record, nowMs);
}

/** True when automatic placement must not choose this account. Never throws. */
export type PlacementExcludedFn = (accountId: string) => boolean;

export interface PlacementGateState extends PlacementExclusionsRead {
  /** The record is unreadable and the gate is answering from the last good read. */
  usingLastGood: boolean;
  /** The account list for the login-twin rule threw: every account counts as excluded this call. */
  twinsUnknown?: boolean;
}

/**
 * The single gate every chooser calls. Reads the record on each call (a sub-kilobyte
 * sync read; a choice checks each candidate once), so an operator edit or an expiry
 * takes effect on the next choice without a restart. `onState` hears each change of
 * state, counts or excluded set once (log line and degradation report).
 * `accounts` lets the gate extend an exclusion to login twins (same email).
 */
export function createPlacementExclusionGate(
  stateDir: string | undefined,
  opts: {
    now?: () => number;
    onState?: (state: PlacementGateState) => void;
    accounts?: () => ReadonlyArray<{ id: string; provider?: string | null; email?: string | null }>;
  } = {},
): PlacementExcludedFn & {
  current: () => PlacementGateState;
  repairHold: (id: string) => 'hands-off' | 'exclusions-unreadable' | undefined;
  excludesLogin: (provider: string, email: string) => boolean;
} {
  let lastKey = '';
  let warned = new Set<string>();
  let lastGood: unknown = undefined;
  // One login = provider + email (the identity key manual balance uses); the same email on
  // another provider is a different subscription and is not a twin.
  const loginKey = (a: { provider?: string | null; email?: string | null }) => {
    const e = typeof a.email === 'string' ? a.email.trim().toLowerCase() : '';
    return e ? `${a.provider ?? ''}\u0000${e}` : '';
  };
  const current = (checkLogin?: (keys: Set<string>, missing: string[]) => void): PlacementGateState => {
    if (!stateDir) return { ...empty('absent'), usingLastGood: false };
    const nowMs = opts.now ? opts.now() : Date.now();
    const r = readPlacementExclusionsRecord(stateDir);
    let read: PlacementExclusionsRead;
    let usingLastGood = false;
    let twinsUnknown = false;
    if (r.state === 'absent') {
      read = empty('absent');
      lastGood = undefined; // the operator removed the record: nothing to remember
    } else if (r.state === 'parsed') {
      read = evaluatePlacementExclusions(r.record, nowMs);
      if (read.state === 'ok') lastGood = r.record;
      else if (lastGood !== undefined) { read = { ...evaluatePlacementExclusions(lastGood, nowMs), state: 'unreadable', error: read.error }; usingLastGood = true; }
    } else if (lastGood !== undefined) {
      read = { ...evaluatePlacementExclusions(lastGood, nowMs), state: 'unreadable', error: r.error };
      usingLastGood = true;
    } else {
      read = empty('unreadable', r.error);
    }
    if (read.excluded.size > 0 && opts.accounts) {
      try {
        const rows = opts.accounts();
        const keys = new Set(rows.filter((a) => read.excluded.has(a.id)).map(loginKey).filter((k) => k.length > 0));
        // An email-only chooser cannot rule out an excluded id with no known login.
        if (checkLogin) {
          const mapped = new Set(rows.filter(a => a.provider && loginKey(a)).map(a => a.id));
          checkLogin(keys, [...read.excluded].filter(id => !mapped.has(id)));
        }
        for (const a of rows) if (keys.has(loginKey(a))) read.excluded.add(a.id);
      } catch {
        // @silent-fallback-ok — hold automatic choices until the pool can identify logins.
        twinsUnknown = true; // the twins cannot be established: fail closed (no automatic choice this call)
      }
    }
    const state: PlacementGateState = { ...read, usingLastGood, twinsUnknown };
    const key = `${state.state}|${usingLastGood}|${twinsUnknown}|${state.malformed}|${state.unsourced}|${state.badExpiry}|${[...state.excluded].sort().join(',')}|${[...(state.handsOff ?? [])].sort().join(',')}`;
    if (key !== lastKey) {
      lastKey = key;
      try { opts.onState?.(state); } catch { /* @silent-fallback-ok: a log hook never changes the decision */ }
    }
    return state;
  };
  const decide = (accountId: string, candidate?: { provider: string; email: string }): boolean => {
    try {
      const login = candidate && loginKey(candidate);
      let held = false;
      let unmapped: string[] | undefined;
      const s = current(login === undefined ? undefined : (keys, missing) => {
        unmapped = missing;
        held = !login || keys.has(login);
      });
      if (s.state === 'unreadable' && !s.usingLastGood) return true;
      if (candidate) {
        // Without a pool snapshot no excluded id can be ruled out by email.
        const missing = new Set(unmapped ?? s.excluded);
        for (const id of missing) {
          if (!warned.has(id)) {
            console.warn(`[placement-exclusions] No known login for excluded account ${id}. Automatic email switches are on hold until this id maps to a login or its exclusion ends.`);
          }
        }
        warned = missing;
        if (missing.size) return true;
      }
      if (s.twinsUnknown) return true;
      return login === undefined ? s.excluded.has(accountId) : s.excluded.size > 0 && held;
    } catch {
      return true; // @silent-fallback-ok: fail closed, the account is not chosen
    }
  };
  return Object.assign((id: string) => decide(id), {
    current: () => current(),
    repairHold: (id: string) => {
      const s = current();
      if (s.state === 'unreadable' && !s.usingLastGood) return 'exclusions-unreadable' as const;
      return s.handsOff?.has(id) ? 'hands-off' as const : undefined;
    },
    excludesLogin: (provider: string, email: string) => decide('', { provider, email }),
  });
}
