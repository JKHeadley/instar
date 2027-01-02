// Accounts page — pure view-model (docs/specs/console-features/capacity.md, "Accounts").
//
// /subscription-pool?scope=pool returns one row per account per machine. The page
// shows each account once (its freshest reading), the machines it works on as
// chips, and every account×machine cell that needs a sign-in as one "Needs you" item.

import { repairHoldWords } from './auto-repair-model.js';
import { ago } from './home-model.js';
import { verifiedDisplayName } from './display-identity.js';
import { unreachableSentence, poolMachine } from './unreachable-model.js';

export const READING_STALE_MS = 60 * 60 * 1000;
const READING_FUTURE_SKEW_MS = 5 * 60 * 1000;
const NEEDS_SIGN_IN = new Set(['needs-reauth', 'signed-out', 'expired', 'broken']);
const FRAMEWORK_WORDS = { 'claude-code': 'Claude', 'codex-cli': 'Codex', 'gemini-cli': 'Gemini', 'grok-build': 'Grok', 'pi-cli': 'Pi', 'antigravity-cli': 'Antigravity' };

export function frameworkName(f) { return FRAMEWORK_WORDS[f] || f || 'Other'; }

export const ACCOUNT_SORTS = [
  ['reset', 'Soonest weekly reset'],
  ['used', 'Most used'],
  ['name', 'Name'],
];
export const ACCOUNT_GROUPS = [
  ['provider', 'Provider'],
  ['machine', 'Machine'],
  ['none', 'None'],
];

export function accountLayoutPreferences(value) {
  return {
    sort: ACCOUNT_SORTS.some(([key]) => key === value?.sort) ? value.sort : 'reset',
    group: ACCOUNT_GROUPS.some(([key]) => key === value?.group) ? value.group : 'provider',
  };
}

const compareNames = (a, b) => String(a ?? '').localeCompare(String(b ?? ''));
const compareAccounts = (a, b) => compareNames(a.name, b.name) || compareNames(a.id, b.id);
const compareWeeklyReset = (a, b) => (a.weeklyResetAt ?? Infinity) - (b.weeklyResetAt ?? Infinity) || compareAccounts(a, b);
const compareUsage = (a, b) => (b.tight?.pct ?? -Infinity) - (a.tight?.pct ?? -Infinity) || compareAccounts(a, b);

/** Group only the rows. Global totals, forecasts, and sign-in notices still use the original accounts. */
export function layoutAccounts(accounts, preferences) {
  const { sort, group } = accountLayoutPreferences(preferences);
  const compare = sort === 'used' ? compareUsage : sort === 'name' ? compareAccounts : compareWeeklyReset;
  const ordered = [...accounts].sort(compare);
  if (group === 'none') return [{ key: 'all', name: null, accounts: ordered }];

  const groups = new Map();
  function add(key, name, account) {
    if (!groups.has(key)) groups.set(key, { key, name, accounts: [] });
    groups.get(key).accounts.push(account);
  }
  for (const account of ordered) {
    if (group === 'provider') {
      add(account.framework || 'other', frameworkName(account.framework), account);
      continue;
    }
    const machines = new Map(account.cells.filter(cell => !cell.missing && cell.machineId).map(cell => [cell.machineId, cell]));
    if (!machines.size) add('unassigned', 'No machine listed', account);
    for (const cell of machines.values()) {
      add(`machine:${cell.machineId}`, cell.machine, { ...account, cells: [cell] });
    }
  }
  return [...groups.values()].sort((a, b) => compareNames(a.name, b.name) || compareNames(a.key, b.key));
}

/** The one blocker that is a decision only the operator can make (which accounts live on this machine). */
const OPERATOR_BLOCKERS = new Set(['device-limit-benched']);

// A wrong login can correct itself on a later poll; after a day it has stopped doing that.
export const WRONG_LOGIN_SETTLE_MS = 24 * 60 * 60 * 1000;

/**
 * A slot proven to hold another account's login: 'sign-in' is an owner re-login (the login is gone
 * here), 'settling' may still correct itself, and 'stuck' will not without a new sign-in.
 */
function wrongLogin(row, now) {
  if (row.identityDrifted !== true) return null;
  const drift = row.identityDrift || {};
  if (drift.actualAccountId === 'missing-local-login' || drift.repairState === 'owner-relogin-required') return { kind: 'sign-in' };
  const at = Date.parse(drift.detectedAt);
  const settling = drift.repairState === 'repairing' || (Number.isFinite(at) && now - at < WRONG_LOGIN_SETTLE_MS);
  return { kind: settling ? 'settling' : 'stuck', who: verifiedDisplayName(drift.actualEmail, drift.actualAccountId) || null };
}

function requiresOwnerSignIn(row, episode, blocker) {
  return episode?.state === 'waiting-operator-only'
    || blocker?.reason === 'device-limit-benched'
    || row.identityDrift?.repairState === 'owner-relogin-required';
}

/**
 * A cell's state in words, from the pool row, its repair episode and its repair blocker (when any).
 * `waiting` means a warning with nothing only the operator can do: it is shown, but it is not "needs you".
 */
export function cellState(row, episode, blocker, now = Date.now()) {
  const hold = repairHoldWords(blocker?.reason);
  if (hold) return { state: 'waiting', label: hold, held: true };
  if (episode && ['approved', 'starting', 'running', 'in-progress', 'navigating', 'awaiting-code'].includes(episode.state)) return { state: 'working', label: 'signing in' };
  const wrong = wrongLogin(row, now);
  if (wrong && wrong.kind === 'settling') return { state: 'waiting', label: "holds another account's login; checking if it corrects itself" };
  // warning-path: row
  if (wrong && wrong.kind === 'stuck') return { state: 'attn', label: wrong.who ? `holds ${wrong.who}'s login` : "holds another account's login", wrongLogin: true, wrongLoginWho: wrong.who };
  // warning-path: row
  if (wrong) return { state: 'attn', label: 'needs sign-in' };
  if (NEEDS_SIGN_IN.has(row.status) && blocker && !OPERATOR_BLOCKERS.has(blocker.reason)) {
    return blocker.reason === 'no-open-incident'
      ? { state: 'waiting', label: 'sign-in not confirmed; still checking' }
      : { state: 'waiting', label: "automatic repair can't start yet" };
  }
  // warning-path: row
  if (NEEDS_SIGN_IN.has(row.status)) return { state: 'attn', label: 'needs sign-in' };
  // A login that was really checked wins over a repair that has not closed yet.
  if (row.status === 'active' && row.loginCheck === 'ok') return { state: 'ok', label: 'signed in' };
  // Without that check, a failed login or an open or stopped repair stays visible, with no new owner action.
  const stopped = episode?.state === 'failed';
  if (row.status === 'active' && (stopped || requiresOwnerSignIn(row, episode, blocker) || row.loginCheck === 'signed-out')) {
    // warning-path: row
    return { state: 'attn', label: row.loginCheck === 'signed-out' ? 'login check failed' : stopped ? 'last repair stopped' : 'needs sign-in', checkOnly: true };
  }
  if (row.status === 'active') return { state: 'ok', label: 'signed in (not re-checked)' };
  return { state: 'unknown', label: String(row.status || 'unknown').replace(/-/g, ' ') };
}

function windowPercent(w) {
  if (!w || w.unknown === true) return null;
  const value = w.utilizationPct ?? w.usedPercent;
  return typeof value === 'string' && value.trim() ? Number(value) : value;
}

const ACCOUNT_WINDOW_FIELDS = { 'five-hour': 'fiveHour', weekly: 'sevenDay', fable: 'fable' };
const WINDOW_KEYS = [['fiveHour', '5-hour'], ['sevenDay', 'weekly'], ['fable', 'Fable weekly'], ['primary', '5-hour'], ['secondary', 'weekly']];

/**
 * Every usage window on a reading, in a fixed order (5-hour, weekly, Fable weekly), each with its own
 * reset. A window shows only when the reading has it: the 5-hour limit applies to some accounts some of
 * the time. A window whose reset time has passed rolled over after the reading: it is kept as `rolledOver`
 * (its old share is no longer true) and never counts as the tightest.
 */
export function usageWindows(q, now = Date.now()) {
  if (!q) return [];
  const seen = new Set();
  const out = [];
  for (const [k, label] of WINDOW_KEYS) {
    const w = q[k];
    if (!w || seen.has(label)) continue;
    const pct = windowPercent(w);
    if (!Number.isFinite(pct)) continue;
    seen.add(label);
    const resetsAt = w.resetsAt || w.resetsAtIso || null;
    const t = Date.parse(resetsAt);
    out.push({ key: label === '5-hour' ? 'five-hour' : label === 'weekly' ? 'weekly' : 'fable', label, pct, resetsAt, rolledOver: Number.isFinite(t) && t <= now });
  }
  return out;
}

/** Plain names for the model groups a plan meters separately (Antigravity). */
export const QUOTA_GROUP_NAMES = { gemini: 'Gemini models', 'claude-gpt': 'Claude and GPT models' };
/** Short names for the row labels ("Gemini · 5-hour"), so a label fits on one line. */
export const QUOTA_GROUP_SHORT_NAMES = { gemini: 'Gemini', 'claude-gpt': 'Claude & GPT' };
const GROUP_WINDOWS = [['fiveHour', '5-hour', 'five-hour'], ['sevenDay', 'weekly', 'weekly']];

/**
 * The per-model-group windows on a reading (Antigravity meters "Gemini models" and
 * "Claude and GPT models" separately). A window the page could not be read for stays
 * "unknown" — never shown as 0% or 100% — and a group with no windows at all is shown
 * with both windows unknown, so a missing reading is visible rather than silent.
 */
export function quotaGroups(q, now = Date.now()) {
  if (!q || !q.groups || typeof q.groups !== 'object' || Array.isArray(q.groups)) return [];
  const out = [];
  for (const key of Object.keys(QUOTA_GROUP_NAMES)) {
    const g = q.groups[key];
    if (!g || typeof g !== 'object') continue;
    const windows = GROUP_WINDOWS.map(([field, label, wkey]) => {
      const w = g[field];
      const pct = windowPercent(w);
      if (!Number.isFinite(pct)) {
        return { key: wkey, label, name: label.charAt(0).toUpperCase() + label.slice(1), unknown: true, pct: null, pctText: 'unknown', reset: null, tone: null, rolledOver: false };
      }
      const resetsAt = w.resetsAt || null;
      const t = Date.parse(resetsAt);
      return { ...windowRow({ key: wkey, label, pct, resetsAt, rolledOver: Number.isFinite(t) && t <= now }, now), unknown: false };
    });
    out.push({ key, name: QUOTA_GROUP_NAMES[key], short: QUOTA_GROUP_SHORT_NAMES[key], windows });
  }
  return out;
}

/** One plain sentence per group: "Gemini models: 5-hour 3% used, resets …; weekly unknown". */
export function quotaGroupsText(groups) {
  return groups.map((g) => `${g.name}: ${g.windows.map((w) => w.unknown ? `${w.label} unknown`
    : w.rolledOver ? `${w.label} ${w.reset}` : `${w.label} ${w.pctText} used${w.reset ? `, ${w.reset}` : ''}`).join('; ')}`);
}

/** Future weekly reset only; short-window and specialist limits do not reorder the account list. */
export function nextWeeklyReset(q, now = Date.now()) {
  const times = usageWindows(q, now).filter((w) => w.key === 'weekly').map((w) => Date.parse(w.resetsAt)).filter((t) => Number.isFinite(t) && t > now);
  return times.length ? Math.min(...times) : null;
}

/**
 * The tightest usage window on a reading: { pct, label, resetsAt, second }. With `groups`
 * (from quotaGroups), each known group window counts too, labelled "Claude & GPT 5-hour";
 * an unknown or rolled-over window never counts.
 */
export function tightest(q, now = Date.now(), groups = []) {
  const wins = usageWindows(q, now).filter((w) => !w.rolledOver).map(({ pct, label, resetsAt }) => ({ pct, label, resetsAt }));
  for (const g of groups || []) {
    for (const w of g.windows || []) {
      if (w.unknown || w.rolledOver || !Number.isFinite(w.pct)) continue;
      wins.push({ pct: w.pct, label: `${g.short || g.name} ${w.label}`, resetsAt: w.resetsAt || null });
    }
  }
  if (!wins.length) return null;
  wins.sort((a, b) => b.pct - a.pct);
  return { ...wins[0], second: wins[1] || null };
}

/** How long until a time, in words: "in 3h 10m", "in 25m"; null past a day or when not in the future. */
export function untilWords(ts, now = Date.now()) {
  const ms = Date.parse(ts) - now;
  if (!Number.isFinite(ms) || ms <= 0 || ms >= 24 * 60 * 60 * 1000) return null;
  const m = Math.max(1, Math.round(ms / 60000));
  return m < 60 ? `in ${m}m` : `in ${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`;
}

/** A window's row: what share is used, and which reset it is. */
export function windowRow(w, now = Date.now()) {
  if (w.rolledOver) return { ...w, name: w.label.charAt(0).toUpperCase() + w.label.slice(1), pctText: '—', reset: 'reset since the last reading', tone: null };
  const when = resetWords(w.resetsAt, now);
  const until = untilWords(w.resetsAt, now);
  return {
    ...w,
    name: w.label.charAt(0).toUpperCase() + w.label.slice(1),
    pctText: `${Math.round(w.pct)}%`,
    reset: when ? `${when}${until ? ` (${until})` : ''}` : null,
    // warning-path: row
    tone: usageTone(w.pct),
  };
}

export function resetWords(ts, now = Date.now()) {
  const t = Date.parse(ts);
  if (!Number.isFinite(t) || t <= now) return null;
  const d = new Date(t);
  const sameDay = new Date(now).toDateString() === d.toDateString();
  // A weekday alone is ambiguous a week out ("Tue" read on a Tuesday), so past 6 days add the date.
  const day = sameDay ? '' : t - now > 6 * 24 * 60 * 60 * 1000
    ? d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) + ' '
    : d.toLocaleDateString([], { weekday: 'short' }) + ' ';
  return `resets ${day}${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}

/** A usage window at or over this share is "nearly out" (the rows' red tone uses the same line). */
export const NEAR_OUT_PCT = 90;
/** At or over this share a limit is coloured as needing attention. */
export const USAGE_TONE_ATTN_PCT = 75;

/**
 * The colour for a limit or an account, from the rounded percentage that is displayed (so 89.6%,
 * shown as "90%", is red), and none for a limit that has reset. The server holds the same rule in
 * src/server/mobileCapacityRoutes.ts; src/data/design/usage-tone-vectors.json pins both sides.
 */
export function usageTone(pct, rolledOver = false) {
  if (rolledOver || !Number.isFinite(Number(pct))) return null;
  const shown = Math.round(Number(pct));
  return shown >= NEAR_OUT_PCT ? 'bad' : shown >= USAGE_TONE_ATTN_PCT ? 'attn' : null;
}

/** Every live usage window on a reading: [{ pct, resetsAt }]. */
function windowsOf(q, now = Date.now()) {
  return usageWindows(q, now).filter((w) => !w.rolledOver).map(({ pct, resetsAt }) => ({ pct, resetsAt }));
}

const roomTight = (a) => (a.accountTight !== undefined ? a.accountTight : a.tight);

// Account quota is shared. A missing installation is not a failed sign-in.
const signedIn = (a) => a.cells.some(c => !c.missing && c.state === 'ok');

/** Usage notices describe exhausted capacity. Sign-in gaps have their own machine status section. */
export function accountNotices(accounts, { partial = false, now = Date.now() } = {}) {
  const scope = partial ? ' (on the machines that answered)' : '';
  const usable = accounts.filter(signedIn);
  const kinds = [...new Set(usable.map((a) => frameworkName(a.framework)))].sort();
  const outKinds = [];
  for (const kind of kinds) {
    const list = usable.filter((a) => frameworkName(a.framework) === kind);
    // Room is judged on the account-wide windows: one full model group (Antigravity's
    // Claude & GPT) does not make the account out of room while another group has some.
    if (list.some((a) => !roomTight(a))) continue; // one we can't read may have room
    if (list.every((a) => roomTight(a).pct >= NEAR_OUT_PCT)) outKinds.push({ kind, list });
  }
  const returnsAt = (a) => {
    let latest = 0;
    for (const w of windowsOf(a.reading, now).filter((x) => x.pct >= NEAR_OUT_PCT)) {
      const t = Date.parse(w.resetsAt);
      if (!Number.isFinite(t) || t <= now) return null;
      latest = Math.max(latest, t);
    }
    return latest || null;
  };
  const room = (list, kind) => {
    const usedUp = list.every((a) => roomTight(a).pct >= 100);
    const state = usedUp ? 'used up' : 'nearly out';
    const noun = kind ? `${kind} account` : 'account';
    const total = kind ? accounts.filter(a => frameworkName(a.framework) === kind).length : accounts.length;
    const title = total !== list.length
      ? `Of ${total} ${noun}s${scope}, ${list.length} ${list.length === 1 ? 'is' : 'are'} signed in and ${state}.`
      : list.length === 1 ? `The only ${noun} is ${state}${scope}.` : `All ${list.length} ${noun}s are ${state}${scope}.`;
    const times = list.map(returnsAt).filter((t) => t !== null);
    // warning-path: inline
    return { key: `room:${kind || '*'}`, tone: usedUp ? 'bad' : 'attn', title, returnsAt: times.length ? new Date(Math.min(...times)).toISOString() : null, action: { kind: 'ask', about: title } };
  };
  const rooms = outKinds.length && outKinds.length === kinds.length
    ? [room(outKinds.flatMap((k) => k.list), kinds.length === 1 ? kinds[0] : null)]
    : outKinds.map((k) => room(k.list, k.kind));
  return rooms.sort((a, b) => Number(b.tone === 'bad') - Number(a.tone === 'bad'));
}

/**
 * The header's account counts, from the same cell states as the rows. An account is ready when it
 * is signed in on every machine that holds it; it needs a sign-in when any machine shows "needs
 * sign-in" (or holds another account's login); the rest (signing in now, still being checked, other states) are
 * not ready yet with nothing for the person to do. ready + needSignIn + inProgress = total.
 */
export function accountCounts(accounts) {
  const list = Array.isArray(accounts) ? accounts : [];
  let ready = 0, needSignIn = 0, inProgress = 0;
  for (const a of list) {
    // A machine that does not hold the account says nothing about whether the account is ready.
    const cells = (Array.isArray(a && a.cells) ? a.cells : []).filter((c) => !c.missing);
    if (cells.some((c) => c.state === 'attn')) needSignIn++;
    else if (cells.length && cells.every((c) => c.state === 'ok')) ready++;
    else inProgress++;
  }
  return { total: list.length, ready, needSignIn, inProgress };
}

/**
 * Build the page. episodes: /subscription-relogin?scope=pool episodes (optional).
 * Returns { ok, needs, notices, accounts, headline, sub, facts, partial, tone }.
 */
function repairStatus(cell) {
  if (cell.held) return cell.label;
  if (cell.state === 'working') return 'Signing in';
  if (cell.episode?.state === 'failed') return 'Last repair stopped. Waiting for the agent to review it.';
  if (cell.episode?.state === 'suggested') return 'Ready for the agent to repair';
  if (cell.state === 'missing') return 'Waiting for the agent to set up this account';
  if (cell.row.status === 'disabled') return 'Sign-in disabled. Waiting for agent follow-up.';
  if (cell.state === 'waiting') return 'Waiting for the agent to confirm the sign-in';
  return 'Sign-in needs checking by the agent';
}

const AGY_HOME_WORDS = {
  verified: 'signed in and checked', unverified: 'signed in, not yet checked', 'not-signed-in': 'not signed in',
  'no-home': 'not set up', 'signing-in': 'signing in', drift: 'signed in to a different account', unknown: 'unknown',
};
/** A home state that is not fine, as the start of one short row sentence ("Work home not signed in yet"). */
const AGY_HOME_TROUBLE = {
  'not-signed-in': ['not signed in yet', 'the agent is signing it in', 'the agent is signing them in'],
  'no-home': ['not set up yet', 'the agent is setting it up', 'the agent is setting them up'],
  'signing-in': ['signing in', null, null],
  drift: ['signed in to a different account', 'the agent is fixing it', 'the agent is fixing them'],
};
const AGY_REFUSAL_RECENT_MS = 24 * 60 * 60 * 1000;

/**
 * One short plain line for the account row, only when something is not fine: a home that is
 * not signed in, not set up, signing in or drifting, or else work turned away in the last 24 h.
 * Null when all is fine, so a healthy row stays calm.
 */
function agyAttentionLine(homes, r, words, at, now) {
  const trouble = [['Work home', homes.work], ['Review home', homes.review]]
    .map(([name, h]) => [name, h && AGY_HOME_TROUBLE[h.state] ? h.state : null]).filter(([, st]) => st);
  if (trouble.length === 2 && trouble[0][1] === trouble[1][1]) {
    const [what, , both] = AGY_HOME_TROUBLE[trouble[0][1]];
    return `Both homes ${what}${both ? `; ${both}` : ''}.`;
  }
  if (trouble.length) {
    const [name, st] = trouble[0];
    const [what, one] = AGY_HOME_TROUBLE[st];
    return `${name} ${what}${one ? `; ${one}` : ''}.`;
  }
  if (words && Number.isFinite(at) && at <= now + 60_000 && now - at <= AGY_REFUSAL_RECENT_MS) {
    return `Last turned away ${ago(at, now)}: ${words.replace(/ \([^)]*\)$/, '')}.`;
  }
  return null;
}
const AGY_REFUSAL_WORDS = {
  'quota-reserve': 'kept the reserve for your own use', walled: 'out of quota until its reset',
  'reservation-cap': 'too many open bookings (the agent is repairing this)',
  excluded: 'this account is set aside for now',
  'antigravity-not-signed-in': 'not signed in yet (the agent signs it in)',
  'antigravity-work-home-not-signed-in': 'its work home was not signed in yet (the agent signs it in)',
  'antigravity-identity-unverified': 'its sign-in had not been checked yet',
  'antigravity-identity-mismatch': 'it was signed in as a different Google account (the agent is fixing this)',
  'antigravity-config-drift': 'its settings had changed and were being put back',
  'antigravity-home-integrity': 'its home folder failed a safety check',
  'antigravity-version-drift': 'Antigravity was being updated',
  'antigravity-credit-overflow': 'it would have spent paid AI credits',
  'antigravity-credit-override-unverified': 'the setting that protects paid AI credits was not confirmed yet',
  'antigravity-credit-verification-hold': 'the paid AI credit protection was being checked',
  'antigravity-gates-not-ready': 'its safety checks were not ready yet',
  'antigravity-not-owner-work': "the work wasn't the owner's own",
};

/**
 * Antigravity details for one account row, from GET /subscription-pool/antigravity/quota:
 * each home's state and the last admission refusal, in plain words. Null without data.
 */
export function agyAccountDetails(entry, now = Date.now(), computer = 'the computer serving this dashboard') {
  if (!entry || typeof entry !== 'object') return null;
  const homes = entry.homes || {};
  const word = (h) => AGY_HOME_WORDS[(h && h.state) || 'unknown'] || 'unknown';
  const homesText = `Review home: ${word(homes.review)}. Work home: ${word(homes.work)}.`;
  const r = entry.lastRefusal;
  const at = r && Date.parse(r.at);
  const lane = r && (r.lane === 'reviewer' ? 'a review' : r.lane === 'session' ? 'a conversation' : 'a job');
  const words = r?.reason === 'antigravity-machine' ? `Antigravity isn’t set up on ${computer}`
    : r && typeof r.reason === 'string' ? (AGY_REFUSAL_WORDS[r.reason] || 'a safety check stopped it') : null;
  const why = words ? `${words}${Number.isFinite(at) ? `, ${ago(at, now)}` : ''}` : null;
  const refusalText = why ? `Last turned away (${lane}): ${why}.` : null;
  // For the details panel, under the label "Last turned away": "A job: kept the reserve …, 5m ago".
  const refusalDetail = why ? `${lane.charAt(0).toUpperCase()}${lane.slice(1)}: ${why}` : null;
  const attention = agyAttentionLine(homes, r, words, at, now);
  return { homes, homesText, lastRefusal: r || null, refusalText, refusalDetail, attention };
}

export function buildAccountsPage(res, now = Date.now(), { episodes = [], blockers = [], inUse = null, names: extraNames = {}, poolMachines = null, agyQuota = null } = {}) {
  const selfId = poolMachines?.ok && poolMachines.data?.selfMachineId;
  const serverName = selfId && verifiedDisplayName(extraNames?.[selfId], selfId);
  const agyById = new Map(Array.isArray(agyQuota && agyQuota.accounts) ? agyQuota.accounts.map((a) => [a.accountId, a]) : []);
  if (!res.ok) return { ok: false, reason: `Couldn't read accounts: ${res.reason}.` };
  if (res.data && res.data.enabled === false) return { ok: false, reason: 'The account pool is not set up on this agent.' };
  const rows = Array.isArray(res.data && res.data.accounts) ? res.data.accounts : null;
  if (!rows) return { ok: false, reason: 'The account pool answered without accounts.' };
  const failed = res.data.pool && Array.isArray(res.data.pool.failed) ? res.data.pool.failed : [];

  const epFor = (accountId, machineId) => episodes
    .filter((e) => e.accountId === accountId && e.machineId === machineId)
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0] || null;

  const byId = new Map();
  for (const r of rows) {
    if (!r || !r.id) continue;
    const email = verifiedDisplayName(r.email, r.id);
    const g = byId.get(r.id) || { id: r.id, name: verifiedDisplayName(r.nickname, r.id) || email || 'Account name unavailable', email, framework: r.framework, cells: [], readings: new Map(), groupsReading: null, lastCheckedAt: 0 };
    if (g.name === 'Account name unavailable') g.name = verifiedDisplayName(r.nickname, r.id) || email || g.name;
    if (!g.email && email) g.email = email;
    const ep = epFor(r.id, r.machineId);
    const blocker = blockers.find((b) => b && b.accountId === r.id && b.machineId === r.machineId) || null;
    g.cells.push({ machineId: r.machineId, machine: verifiedDisplayName(r.machineNickname, r.machineId) || 'Machine name unavailable', ...cellState(r, ep, blocker, now), episode: ep, blocker, row: r });
    const at = Date.parse(r.lastQuota && r.lastQuota.measuredAt);
    if (Number.isFinite(at) && at <= now + READING_FUTURE_SKEW_MS) {
      g.lastCheckedAt = Math.max(g.lastCheckedAt, at);
      for (const window of usageWindows(r.lastQuota, now)) {
        const prior = g.readings.get(window.key);
        if (!prior || at > prior.at) g.readings.set(window.key, { window, at });
      }
      // Per-model-group readings are kept whole (newest wins): mixing groups across
      // machines' readings could pair a window with another reading's unknown.
      // The machine whose row carries the reading is the one that measured it (each machine
      // writes only its own page reads), so the page can say where the numbers came from.
      if (r.lastQuota.groups && (!g.groupsReading || at > g.groupsReading.at)) g.groupsReading = { q: r.lastQuota, at, machineId: r.machineId || null, machineNickname: r.machineNickname || null };
    }
    byId.set(r.id, g);
  }
  // Only successful account reads prove that a slot is missing. An offline
  // machine stays unknown even if the registry still lists it.
  const failedIds = new Set(failed.map((f) => f && f.machineId).filter(Boolean));
  const answered = new Map();
  const answeredMachines = res.data.pool?.answeredMachines;
  if (Array.isArray(answeredMachines)) for (const machine of answeredMachines) {
    if (typeof machine?.machineId !== 'string' || failedIds.has(machine.machineId)) continue;
    answered.set(machine.machineId, verifiedDisplayName(machine.nickname || extraNames?.[machine.machineId], machine.machineId) || 'Machine name unavailable');
  }
  for (const r of rows) if (r && r.machineId && !failedIds.has(r.machineId) && !answered.has(r.machineId)) {
    answered.set(r.machineId, verifiedDisplayName(r.machineNickname, r.machineId) || 'Machine name unavailable');
  }
  for (const g of byId.values()) {
    const held = new Set(g.cells.map((c) => c.machineId));
    for (const [machineId, machine] of answered) {
      if (held.has(machineId)) continue;
      const ep = epFor(g.id, machineId);
      const working = ep && cellState({}, ep, null, now).state === 'working';
      g.cells.push({ machineId, machine, ...(working ? { state: 'working', label: 'signing in' } : { state: 'missing', label: `not on ${verifiedDisplayName(machine, machineId) || 'that computer'}` }), missing: true, episode: ep, row: {} });
    }
  }
  const accounts = [...byId.values()].map(({ readings, groupsReading, ...g }) => {
    // Every machine measures the same account. Keep the newest usable reading
    // for each window, since a newer partial read may omit a window entirely.
    const values = [...readings.values()];
    const reading = values.length ? Object.fromEntries(values.map(({ window }) => [
      ACCOUNT_WINDOW_FIELDS[window.key], { utilizationPct: window.pct, resetsAt: window.resetsAt },
    ])) : null;
    const readingAt = values.length ? Math.min(...values.map(({ at }) => at)) : (groupsReading ? groupsReading.at : 0);
    const windows = usageWindows(reading, now).map((w) => windowRow(w, now));
    const lastReading = !signedIn(g) && windows.length
      ? windows.map(w => `${w.name} read ${ago(readings.get(w.key).at, now)}`).join(' · ') : null;
    const groups = groupsReading ? quotaGroups(groupsReading.q, now) : [];
    // Sort and count by the tightest current window, including model groups.
    const t = tightest(reading, now, groups);
    const accountTight = tightest(reading, now);
    const groupsText = quotaGroupsText(groups);
    const groupsMeasuredOn = groupsReading && groupsReading.machineId
      ? verifiedDisplayName(groupsReading.machineNickname, groupsReading.machineId)
      : null;
    const stale = readingAt && now - readingAt > READING_STALE_MS;
    return {
      ...g, reading, readingAt, lastReading, tight: t, accountTight, stale, windows, weeklyResetAt: nextWeeklyReset(reading, now),
      inUse: Boolean(inUse && inUse.activeAccountId === g.id),
      readingAge: readingAt ? ago(readingAt, now) : null,
      lastCheckAge: g.lastCheckedAt ? ago(g.lastCheckedAt, now) : null,
      groups,
      groupsAge: groupsReading ? ago(groupsReading.at, now) : null,
      // Which machine read the usage page, in plain words ("Read on Mac Studio, 5 min ago").
      groupsMeasuredOn,
      groupsSource: groupsReading ? `Read on ${groupsMeasuredOn || 'another machine'}, ${ago(groupsReading.at, now)}` : null,
      // Antigravity: each home's state and the last admission refusal (plain words).
      agy: g.framework === 'antigravity-cli' ? agyAccountDetails(agyById.get(g.id), now, serverName || 'the computer serving this dashboard') : null,
      line: !t ? (groups.length ? groupsText[0] : g.framework === 'grok-build' ? "Usage isn't readable for this kind of account." : 'No reading yet.')
        : `${Math.round(t.pct)}% of ${t.label}${resetWords(t.resetsAt, now) ? ' · ' + resetWords(t.resetsAt, now) : ''}`,
      second: t && t.second ? `${t.second.label} ${Math.round(t.second.pct)}%` : null,
      // One plain sentence per window, for the details sheet: "5-hour: 100% used, resets 5:59 PM (in 3m)".
      windowsText: groups.length ? groupsText : windows.map((w) => `${w.label}: ${w.rolledOver ? w.reset : `${w.pctText} used${w.reset ? `, ${w.reset}` : ''}`}`),
      // warning-path: row
      tone: t ? usageTone(t.pct) : null,
    };
  }).sort(compareWeeklyReset);

  const accountKeys = accounts.map((a) => verifiedDisplayName(a.name, a.id)
    ? `${a.name.toLocaleLowerCase()}\u0000${(a.email || '').toLocaleLowerCase()}` : null);
  const machineById = new Map();
  for (const a of accounts) for (const c of a.cells) machineById.set(c.machineId, c.machine);
  const machineCounts = new Map();
  for (const [id, name] of machineById) if (verifiedDisplayName(name, id)) {
    const key = name.toLocaleLowerCase();
    machineCounts.set(key, (machineCounts.get(key) || 0) + 1);
  }
  for (let i = 0; i < accounts.length; i++) for (const c of accounts[i].cells) {
    const accountKey = accountKeys[i];
    c.actionable = Boolean(!c.held && !c.checkOnly && accountKey && accountKeys.indexOf(accountKey) === accountKeys.lastIndexOf(accountKey)
      && verifiedDisplayName(c.machine, c.machineId) && machineCounts.get(c.machine.toLocaleLowerCase()) === 1);
  }

  const needs = [];
  const repairGroups = new Map();
  let hasUncheckedSignIn = false;
  for (const account of accounts) for (const cell of account.cells) {
    if (failedIds.has(cell.machineId)) continue;
    const machineKey = cell.machineId ?? cell.machine;
    if (!repairGroups.has(machineKey)) repairGroups.set(machineKey, { key: machineKey, machine: cell.machine, cells: new Map() });
    const machine = repairGroups.get(machineKey);
    if (cell.state === 'ok') {
      if (cell.row.loginCheck !== 'ok') hasUncheckedSignIn = true;
      machine.cells.set(account.id, null);
      continue;
    }
    const episode = cell.episode;
    const signInRequired = requiresOwnerSignIn(cell.row, episode, cell.blocker);
    let action;
    if (cell.actionable && ['attn', 'waiting'].includes(cell.state)) {
      if (signInRequired) action = 'start';
      else if (!cell.wrongLogin && episode?.mode === 'approval') {
        if (episode.state === 'suggested') action = 'approve';
        if (episode.state === 'failed') action = 'retry';
      }
    }
    const row = {
      key: `${account.id}::${cell.machineId}`, accountId: account.id, machineId: cell.machineId, machine: cell.machine,
      title: `Sign in ${frameworkName(account.framework)} (${account.email || account.name}) on ${cell.machine}`,
      label: `${account.name} · ${frameworkName(account.framework)}`,
      remote: Boolean(cell.row.remote),
    };
    const ownerAction = action ? {
      ...row, actionable: true, action, episodeId: episode?.id ?? null, accountName: account.email || account.name,
      // A reason to sign in that is not the repair episode (a benched device, a login proven gone): the owner's sign-in is
      // needed whatever the episode does, so the Needs-you adapter keeps such a row as today (needs-you-owner-source-adapters §7).
      independentSignIn: cell.blocker?.reason === 'device-limit-benched' || cell.row.identityDrift?.repairState === 'owner-relogin-required'
        || cell.row.identityDrift?.actualAccountId === 'missing-local-login',
      buttonLabel: action === 'approve' ? 'Repair' : action === 'retry' ? 'Try again' : 'Sign in',
      title: action === 'start' ? row.title
        : `${action === 'approve' ? 'Approve' : 'Retry'} sign-in repair for ${frameworkName(account.framework)} (${account.email || account.name}) on ${cell.machine}`,
      sub: action === 'approve' ? 'This repair is ready and needs your approval.'
        : action === 'retry' ? 'The last repair stopped. You can try again.'
        : cell.blocker?.reason === 'device-limit-benched' ? 'The sign-in limit has been reached.'
        : 'This repair needs you to complete sign-in.',
    } : null;
    if (ownerAction) needs.push(ownerAction);
    const status = ownerAction?.sub || repairStatus(cell);
    machine.cells.set(account.id, { ...row, status, ownerAction });
  }
  const signInMachines = [...repairGroups.values()].sort((a, b) => compareNames(a.machine, b.machine)).map(group => {
    const rows = [...group.cells.values()].filter(Boolean).sort((a, b) => compareNames(a.label, b.label));
    return { key: group.key, machine: group.machine, total: group.cells.size, signedIn: group.cells.size - rows.length, rows };
  });
  const repairs = signInMachines.filter(machine => machine.rows.length);
  const signedInMachines = signInMachines.filter(machine => !machine.rows.length).map(machine => machine.machine);
  const usageAccounts = accounts.filter(account => account.tight);
  const signedInCount = accounts.filter(signedIn).length;
  const busiest = [...usageAccounts].sort(compareUsage)[0];
  const notices = accountNotices(accounts, { partial: failed.length > 0, now });
  const headline = 'Account usage';
  const sub = usageAccounts.length ? 'See how much of each account’s limit has been used and when it resets.' : failed.length
    ? 'No current usage readings came from the machines that answered.' : 'No current usage readings are available.';
  const facts = failed.length && !accounts.length ? [] : [
    { n: String(usageAccounts.length), label: usageAccounts.length === 1 ? 'account with usage data' : 'accounts with usage data' },
    busiest ? { n: busiest.name, label: 'most used' } : null,
    accounts.length ? { n: `${signedInCount} of ${accounts.length}`, label: failed.length ? 'signed in on the machines that answered' : 'signed in' } : null,
    inUse && inUse.activeAccountId ? { n: (byId.get(inUse.activeAccountId) || {}).name || 'Account name unavailable', label: 'in use here' } : null,
  ].filter(Boolean);
  const machineNames = {};
  for (const r of rows) if (r && r.machineId && r.machineNickname) machineNames[r.machineId] = verifiedDisplayName(r.machineNickname, r.machineId) || machineNames[r.machineId];
  for (const [k, v] of Object.entries(extraNames || {})) if (!machineNames[k]) machineNames[k] = verifiedDisplayName(v, k);
  // Each unreachable machine says how long and whether anything is fixing it (CMT-1541).
  const partial = failed.length ? `${failed.map((f) => unreachableSentence(verifiedDisplayName(f.nickname, f.machineId) || verifiedDisplayName(f.machineNickname, f.machineId) || machineNames[f.machineId] || null,
    poolMachine(poolMachines, f.machineId), f, now)).join(' ')} ${failed.length === 1 ? 'Its accounts' : 'Their accounts'} may be out of date.` : null;
  // warning-path: pageHead
  return { ok: true, needs, notices, accounts, usageAccounts, repairs, signedInMachines, hasUncheckedSignIn, headline, sub, facts, partial, tone: 'ok' };
}
