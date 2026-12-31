// Machines page — pure view-model (docs/specs/console-features/capacity.md, "Machines").
//
// Machine states use Home's machineState() (the "estimated" mapping) until the
// server's liveness field ships; when a row carries `liveness`, it wins. The
// word "offline" is never used: only positive evidence earns a hard state.

import { machineState, ago } from './home-model.js';
import { verifiedDisplayName } from './display-identity.js';
import { absenceClause, poolMachine, unreachableClause } from './unreachable-model.js';

const STATE_ORDER = { bad: 0, attn: 1, stale: 2, unknown: 3, ok: 4 };

export function loadVerdict(perCore) {
  if (typeof perCore !== 'number' || !Number.isFinite(perCore)) return null;
  if (perCore > 2) return 'overloaded';
  if (perCore > 1) return 'busy';
  return 'ok';
}

/** The state from the server's liveness block when present, else the estimate. */
export function stateOf(m, now = Date.now()) {
  const lv = m && m.liveness;
  if (lv && typeof lv.state === 'string') {
    // The server says `unreachable` and names the form beside it: one that struggles still answers now and then, the others do not.
    const map = { live: 'ok', struggling: 'attn', unreachable: 'bad', stale: 'stale', unknown: 'unknown' };
    const state = lv.state === 'unreachable' && lv.shape === 'struggling' ? 'struggling' : lv.state;
    const age = lv.evidenceAt ? ago(lv.evidenceAt, now) : null;
    return { state: map[state] || 'unknown', label: state, age, estimated: false, source: lv.source || null };
  }
  return { ...machineState(m, now), estimated: true };
}

/**
 * Build the page from /pool (+ optional /health for single-machine installs).
 * Returns { ok, machines:[...], headline, sub, facts, single }.
 */
export function buildMachinesPage(poolRes, healthRes, now = Date.now(), extras = {}) {
  if (!poolRes.ok) return { ok: false, reason: `Couldn't read the machine pool: ${poolRes.reason}.` };
  const d = poolRes.data || {};
  let machines = Array.isArray(d.machines) ? d.machines : null;
  const single = !machines || machines.length === 0;
  if (single) {
    // A single-machine agent still gets one card (the pool can be off).
    machines = [{ machineId: 'self', nickname: 'Your machine', isSelf: true, online: true, routerReceivedAt: new Date(now).toISOString() }];
  }
  const selfId = d.selfMachineId;
  const routerId = d.router && (d.router.machineId || d.router.holder || d.router);
  const rows = machines.map((m) => {
    const st = stateOf(m, now);
    const isSelf = Boolean(m.isSelf || (selfId && m.machineId === selfId));
    const verdict = loadVerdict(st.perCore);
    const sessions = extras.sessionsByMachine ? extras.sessionsByMachine[m.machineId] : undefined;
    return {
      id: m.machineId, name: verifiedDisplayName(m.nickname, m.machineId) || 'a machine with no name yet', isSelf, ...st, verdict,
      leading: Boolean(routerId && routerId === m.machineId),
      sessions,
      hardware: m.hardware || null,
      rope: m.ropeCondition || null,
      // One absence, said as on every other page: for how long, and whether anything is fixing it.
      absence: st.state === 'bad' ? absenceClause(m, null, now) : null,
      record: m,
    };
  // Order never depends on which machine served the page: trouble first, then the leading machine.
  }).sort((a, b) => (STATE_ORDER[a.state] - STATE_ORDER[b.state]) || Number(b.leading) - Number(a.leading) || a.name.localeCompare(b.name));

  const total = rows.length;
  const answering = rows.filter((r) => r.state === 'ok' || r.state === 'attn').length;
  const struggling = rows.filter((r) => r.state === 'attn');
  const dark = rows.filter((r) => r.state === 'bad');
  const unclear = rows.filter((r) => r.state === 'stale' || r.state === 'unknown');
  let headline;
  if (single) headline = 'One machine, answering.';
  else if (dark.length) headline = dark.length === 1 ? `${dark[0].name} isn't answering.` : `${dark.length} machines aren't answering.`;
  else if (struggling.length) headline = struggling.length === 1 ? `${struggling[0].name} is struggling.` : `${struggling.length} machines are struggling.`;
  else if (unclear.length) headline = unclear.length === 1 ? `I can't see ${unclear[0].name} clearly right now.` : `I can't see ${unclear.length} machines clearly right now.`;
  else headline = total === 2 ? 'Both machines are answering.' : `All ${total} machines are answering.`;
  // A stopped test-line repair waits on one tap: the headline says so, so it never reads as all fine.
  const taps = Array.isArray(extras.breakers) ? extras.breakers : [];
  if (taps.length) headline = `${headline} ${taps.length === 1 ? `${taps[0].name} needs one tap.` : `${taps.length} machines need one tap each.`}`;
  const subParts = [];
  if (dark.length) subParts.push(dark.map((r) => `${r.name}: ${r.absence}`).join('; ') + '.');
  if (struggling.length) subParts.push(struggling.map((r) => `${r.name} is ${r.verdict === 'overloaded' ? 'overloaded' : 'slow to answer'}`).join('; ') + '.');
  if (rows.some((r) => r.estimated) && !single) subParts.push('States are estimated from heartbeat age and load until the new live checks ship.');
  const busiest = rows.filter((r) => typeof r.perCore === 'number').sort((a, b) => b.perCore - a.perCore)[0];
  const leader = rows.find((r) => r.leading);
  const facts = [
    // warning-path: pageHead
    { n: `${answering}/${total}`, label: 'answering', tone: answering < total ? 'attn' : null },
    // warning-path: pageHead
    busiest ? { n: busiest.name, label: `busiest · ${busiest.verdict}`, tone: busiest.verdict === 'overloaded' ? 'attn' : null } : null,
    leader ? { n: leader.name, label: 'leading' } : null,
    // warning-path: inline
    extras.needsLook ? { n: extras.needsLook, label: 'need a look', tone: 'attn', href: '#/settings/allowed' } : null,
  ].filter(Boolean);
  // warning-path: pageHead
  return { ok: true, single, machines: rows, headline, sub: subParts.join(' '), facts, tone: dark.length ? 'bad' : struggling.length || unclear.length || taps.length ? 'attn' : 'ok' };
}

/** Ropes (connections) to one peer, from /health multiMachine.syncStatus.ropeHealth. */
const ROPE_WORDS = { tailscale: 'Tailscale', lan: 'Local network', cloudflare: 'Tunnel' };
export function ropesFor(peerId, healthRes, now = Date.now()) {
  const list = healthRes && healthRes.ok && healthRes.data && healthRes.data.multiMachine && healthRes.data.multiMachine.syncStatus && healthRes.data.multiMachine.syncStatus.ropeHealth;
  if (!Array.isArray(list)) return null;
  return list.filter((r) => r.peer === peerId).map((r) => ({
    kind: ROPE_WORDS[r.kind] || r.kind,
    // A rope never actually exercised is unknown, whatever its default label says.
    // warning-path: askLink
    state: !r.lastResultAt || r.state === 'unknown' ? 'unknown' : r.state === 'healthy' ? 'ok' : 'bad',
    label: !r.lastResultAt ? 'not checked yet' : r.state === 'healthy' ? `working · ${ago(r.lastResultAt, now)}` : `failing · ${r.consecutiveFailures} in a row`,
  }));
}

/** This machine's subsystems from /systems/status, in words. */
export function healthOf(res) {
  if (!res || !res.ok) return { ok: false, reason: res ? res.reason : 'not read' };
  const d = res.data || {};
  const caps = Array.isArray(d.activeCapabilities) ? d.activeCapabilities : [];
  const issues = Array.isArray(d.issues) ? d.issues : null;
  if (!issues) return { ok: false, reason: 'the health check answered without its issue list' };
  const notActive = caps.filter((c) => c && c.status && c.status !== 'active');
  return {
    ok: true,
    summary: issues.length || notActive.length ? `${issues.length + notActive.length} ${issues.length + notActive.length === 1 ? 'part needs' : 'parts need'} a look.` : `All ${caps.length} parts working.`,
    rows: [
      // warning-path: askLink
      ...issues.map((i) => ({ main: i.title || i.message || i.label || 'An issue', sub: i.detail || i.description || '', tone: 'attn' })),
      // warning-path: askLink
      ...notActive.map((c) => ({ main: c.label, sub: c.status, tone: 'attn' })),
      ...caps.filter((c) => c && c.status === 'active').map((c) => ({ main: c.label, sub: c.metric || '' })),
    ],
  };
}

/** What is using this machine, from /resources/summary. */
export function usageOf(res, sessionNames = {}) {
  if (!res || !res.ok) return { ok: false, reason: res ? res.reason : 'not read' };
  const src = Array.isArray(res.data && res.data.sources) ? res.data.sources : null;
  if (!src) return { ok: false, reason: 'the resource summary answered without sources' };
  const gb = (b) => (Number.isFinite(b) ? `${(b / 1e9).toFixed(1)} GB` : '—');
  const agg = src.find((s) => s.source === 'aggregate');
  const server = src.find((s) => s.source === 'agent-server');
  const sessions = src.filter((s) => String(s.source).startsWith('session:')).sort((a, b) => (b.currentCpuPercent || 0) - (a.currentCpuPercent || 0));
  return {
    ok: true,
    summary: agg ? `Instar is using ${Math.round(agg.currentCpuPercent || 0)}% CPU and ${gb(agg.currentRssBytes)} of memory now (peak ${Math.round(agg.peakCpuPercent || 0)}% in the last hour).` : 'No total reading yet.',
    rows: [
      server ? { main: 'The agent server', sub: `${Math.round(server.currentCpuPercent || 0)}% CPU · ${gb(server.currentRssBytes)}` } : null,
      ...sessions.slice(0, 5).map((s) => ({ main: sessionNames[String(s.source).slice(8)] || 'A session', sub: `${Math.round(s.currentCpuPercent || 0)}% CPU · ${gb(s.currentRssBytes)}` })),
    ].filter(Boolean),
  };
}

/**
 * Resource use on every machine, from the pooled GET /mobile/resources (the same read the phone
 * uses). Returns { ok, summary, busiest, byName: {name: {line, state, rows}} }. An older server
 * answers its own machine only (no `machines`): that is shown as the one machine it is.
 */
export function poolUsageOf(res) {
  if (!res || !res.ok || !res.data) return { ok: false, reason: res ? res.reason : 'not read' };
  const d = res.data;
  const gb = (b) => (Number.isFinite(b) ? `${(b / 1e9).toFixed(1)} GB` : '—');
  const rowOf = (p) => ({ main: p.name || 'A session', sub: p.ended ? 'ended' : `${Math.round(p.cpuPercent || 0)}% CPU · ${gb(p.memoryBytes)}` });
  // A list that leaves sessions out says so; without a total there is nothing to say. The server's row is not a session.
  const partial = (shown, of) => (Number.isFinite(of) && of > shown ? { main: `Showing ${shown} of ${of} sessions`, sub: '' } : null);
  if (!Array.isArray(d.machines)) {
    if (typeof d.headline !== 'string') return { ok: false, reason: 'the resource answer had no headline' };
    const rows = [d.server ? rowOf(d.server) : null, ...(Array.isArray(d.sessions) ? [...d.sessions.slice(0, 5).map(rowOf), partial(Math.min(5, d.sessions.length), d.sessions.length)] : [])].filter(Boolean);
    const self = { line: d.headline, state: d.enabled ? 'answering' : 'off', rows };
    return { ok: true, pooled: false, summary: d.headline, busiest: null, self, byName: d.machine ? { [d.machine]: self } : {} };
  }
  const byName = {};
  for (const m of d.machines) {
    if (!m || typeof m.name !== 'string') continue;
    byName[m.name] = { line: m.line, state: m.state, rows: [m.server ? rowOf(m.server) : null, ...(Array.isArray(m.sessions) ? [...m.sessions.map(rowOf), partial(m.sessions.length, m.sessionsShownOf)] : [])].filter(Boolean) };
  }
  const c = d.combined || {};
  return { ok: true, pooled: true, summary: c.headline || '', busiest: c.busiest || null, notAnswering: Array.isArray(c.notAnswering) ? c.notAnswering : [], byName };
}

/** One line for this machine's care status. Watch-only, so it never implies a restart will happen. */
export function machineCareLine(r) {
  if (!r || !r.ok || !r.data) return null;
  const d = r.data;
  const uptime = typeof d.uptimeDays === 'number' ? `Up ${d.uptimeDays} days` : 'Uptime unread';
  const held = (Array.isArray(d.safetyHolds) ? d.safetyHolds : []).filter((h) => h.active).map((h) => h.label);
  const night = d.lastRehearsal;
  const last = !night ? 'No practice run yet'
    : night.outcome === 'would-restart' ? 'Last practice run: would have restarted'
    : night.outcome === 'would-roll' ? 'Last practice run: would have waited a night'
    : night.outcome === 'would-hold' ? 'Last practice run: would have been held'
    : 'Last practice run: outcome unknown';
  return [`Restart care is watching only, nothing restarts.`, uptime, last, held.length ? `Holding now: ${held.join(', ')}` : null].filter(Boolean).join(' · ');
}

const UNREACHED = new Set(['offline', 'peer-unreachable', 'timeout', 'unreachable']);
const CARE_FAILED = {
  offline: 'offline',
  'not-enabled': 'not turned on there',
  'route-missing': 'on an older version',
  unauthorized: 'did not accept this machine',
  'url-rejected': 'no safe connection',
  'peer-unreachable': 'did not answer',
  'read-failed': 'its reading failed',
};

/** One short care line for one machine's state (no repeated "watching only" preface). */
function careShort(d) {
  const uptime = typeof d.uptimeDays === 'number' ? `Up ${d.uptimeDays} days` : 'Uptime unread';
  const held = (Array.isArray(d.safetyHolds) ? d.safetyHolds : []).filter((h) => h && h.active).map((h) => h.label);
  const night = d.lastRehearsal;
  const last = !night ? 'no practice run yet'
    : night.outcome === 'would-restart' ? 'practice run: would have restarted'
    : night.outcome === 'would-roll' ? 'practice run: would have waited a night'
    : night.outcome === 'would-hold' ? 'practice run: would have been held'
    : 'practice run: outcome unknown';
  return [uptime, last, held.length ? `holding: ${held.join(', ')}` : null].filter(Boolean).join(' · ');
}

/**
 * Restart care across the pool (GET /machine-maintenance?scope=pool, CMT-1199).
 * Returns { header, byMachine: {machineId: line}, selfLine, missing: [line] } or null.
 * An older server ignores scope and answers its own status only: treated as self.
 */
export function machineCarePool(r, { pool = null, now = Date.now() } = {}) {
  if (!r || !r.ok || !r.data) return null;
  const d = r.data;
  const header = 'Restart care is watching only, nothing restarts.';
  if (!Array.isArray(d.machines)) {
    return { header, byMachine: {}, selfLine: careShort(d), missing: [] };
  }
  const byMachine = {};
  let selfLine = null;
  for (const m of d.machines) {
    if (!m || !m.state) continue;
    const line = careShort(m.state);
    byMachine[m.machineId] = line;
    if (m.self) selfLine = line;
  }
  const failed = d.pool && Array.isArray(d.pool.failed) ? d.pool.failed : [];
  // A machine that is out of reach says for how long and whether anything is fixing it (CMT-1541).
  const missing = failed.map((f) => `${f.machineNickname || 'a machine with no name yet'}: can’t tell, ${UNREACHED.has(f.reason) ? unreachableClause(poolMachine(pool, f.machineId), f, now) : CARE_FAILED[f.reason] || 'no answer'}`);
  return { header, byMachine, selfLine, missing };
}

/**
 * The Mac permission problem behind "Remote Desktop needs its Mac permission again", one card per
 * machine, in plain words with the one fix (docs: the desktop-helper-permission notice). Reads the
 * open notices from /attention; `names` maps machine id → the name the Machines page shows.
 * Returns null when the notices could not be read (never "nothing wrong" from a failed read).
 */
export function desktopPermissionFixes(attentionRes, names = {}) {
  if (!attentionRes || !attentionRes.ok) return null;
  const items = Array.isArray(attentionRes.data && attentionRes.data.items) ? attentionRes.data.items : null;
  if (!items) return null;
  const out = [];
  const seen = new Set();
  for (const i of items) {
    if (!i || i.status !== 'OPEN' || !/^desktop-helper-permission/.test(String(i.sourceContext || i.conditionKey || i.id || ''))) continue;
    if (!i.machineId || seen.has(i.machineId)) continue;
    seen.add(i.machineId);
    const text = String(i.description || i.summary || '');
    const fromTitle = /^(.+?):\s*Remote Desktop/i.exec(String(i.title || ''));
    const machine = verifiedDisplayName(names[i.machineId], i.machineId) || verifiedDisplayName(i.machineNickname, i.machineId) || (fromTitle && verifiedDisplayName(fromTitle[1].trim())) || 'This Mac';
    const helperPath = (/add\s+(\/\S*instar-desktop-host)\b/.exec(text) || [])[1] || null;
    out.push({
      key: `desktop-permission:${i.machineId}`,
      machineId: i.machineId,
      machine,
      title: `Remote Desktop on ${machine} needs its Mac permission again`,
      why: `macOS took back the permission Instar uses to see and control ${machine}’s screen. It will not come back by itself.`,
      action: `Someone at ${machine}: open System Settings → Privacy & Security → Screen Recording and turn instar-desktop-host off and on. Do the same under Accessibility.`,
      ifMissing: helperPath ? `If instar-desktop-host is not in the list, add it with the + button: ${helperPath}` : 'If instar-desktop-host is not in the list, add it with the + button.',
      locked: /locked screen/i.test(text) ? `${machine}’s screen is also locked: unlock it at the Mac first.` : null,
      retryHref: `/dashboard/desktop.html?machineId=${encodeURIComponent(i.machineId)}`,
    });
  }
  return out;
}

/** The read behind the stopped-repair rows: the test line's skew rows, every machine's copy (lineStewardRoutes.ts). */
/** Machines this one knew only through a machine that was removed: the owner keeps or removes each. */
export const WAITING_READ = '/identity-recovery/waiting-machines';

/** One question per machine; [] when none, null when it cannot be told. An older server without the route (404) has none. */
export function waitingMachines(res) {
  if (!res) return null;
  if (!res.ok) return res.status === 404 || res.status === 503 ? [] : null;
  const list = res.data && res.data.machines;
  if (!Array.isArray(list)) return null;
  return list.filter((m) => m && m.machineId && m.removed && m.removed.machineId).map((m) => {
    const name = verifiedDisplayName(m.name, m.machineId) || 'A machine with no name yet';
    const old = verifiedDisplayName(m.removed.name, m.removed.machineId) || 'a machine that was removed';
    return {
      key: `waiting-machines:${m.removed.machineId}:${m.removed.revokedAt || ''}`,
      machineId: m.machineId, signingKey: m.signingKey, name, removed: m.removed,
      canAnswer: typeof m.signingKey === 'string', // without its key nobody can say which machine the answer is for
      title: typeof m.signingKey === 'string' ? `Keep ${name}?` : `${name} can’t be checked`,
      why: typeof m.signingKey !== 'string'
        ? `It was added here through ${old}, which was removed. Its key can’t be read here, so it can’t be kept or removed yet. Pairing it again settles this.`
        : m.held === true
        ? `It was added here through ${old}, which you removed. It is paused until you answer; nothing on it was deleted.`
        : `It was added here through ${old}, which was removed earlier; why is not recorded. ${name} is still active.`,
      whyAll: m.held === true
        ? `They were added here through ${old}, which you removed. They are paused until you answer; nothing on them was deleted.`
        : `They were added here through ${old}, which was removed earlier; why is not recorded. They are still active.`,
    };
  });
}

/** Plain words for the answer, by HTTP status (0 = no answer). */
export function waitingAnswerWords(status, answer, name) {
  if (status >= 200 && status < 300) return answer === 'keep' ? `Done. ${name} stays.` : `Done. ${name} is removed.`;
  if (status === 401 || status === 403) return 'Your PIN unlock ended. Tap the button again and enter your PIN.';
  if (status === 409) return 'This changed in the meantime, so nothing was done. Look at the page again.';
  if (status === 0) return 'The server could not be reached. Try again in a moment.';
  return 'That did not go through. Try again in a moment.';
}

export const BREAKER_READ = '/local-verify/skew?scope=pool';
const BREAKER_MACHINE_ID = /^[A-Za-z0-9_.:-]{1,64}$/;
const BREAKER_WHY = {
  flapping: 'It dropped out of the test line too many times in a short while, so automatic repair stopped.',
  'permanent-failure': 'Automatic repair failed the same way twice in a row, so it stopped trying.',
  'lead-unstable': 'The test line’s own version kept changing while this machine was behind it, so automatic repair stopped.',
};

/** machine id → display name, from GET /pool (an unreadable pool gives no names, never an error). */
export function poolNames(poolRes) {
  const list = poolRes && poolRes.ok && poolRes.data && Array.isArray(poolRes.data.machines) ? poolRes.data.machines : [];
  const out = {};
  for (const m of list) { const n = m && verifiedDisplayName(m.nickname, m.machineId); if (n) out[m.machineId] = n; }
  return out;
}

/** "for 3 h" from a start time; null when the time is unreadable. */
function forHowLong(ts, now) {
  const a = ago(ts, now);
  if (!a) return null;
  return a === 'just now' ? 'for under a minute' : `for ${a.replace(/ ago$/, '')}`;
}

/**
 * Machines whose automatic test-line repair is stopped until a person acknowledges it
 * (docs/specs/test-machine-version-self-heal.md B5). Read from GET /local-verify/skew?scope=pool. Only the
 * lease holder's file counts: a former lead keeps a stale copy.
 *
 * A machine gets a row (`state: 'stopped'`) when no ack is in force for it and its open row carries a breaker.
 * There is no "about to stop" row: the flapping and lead-unstable trips now acknowledge themselves and repairs
 * continue (tell-after, LineSteward.ts), so only a 'permanent-failure' breaker, or one set by an older build,
 * still stops a repair.
 * Returns [] when the steward is off or nothing applies, and null when it cannot be told: a failed read, an
 * unread lead, or acks the server did not send (never "nothing stopped").
 * `leadName` is the lead machine's display name (the version a machine falls behind). `ackHere`: this server
 * holds the lease, so its ack route is the one that counts; elsewhere `leadName` also says
 * which machine's dashboard can.
 */
export function openBreakers(res, names = {}, now = Date.now()) {
  if (!res) return null;
  if (!res.ok) return res.status === 503 || /switched off/.test(String(res.reason || '')) ? [] : null;
  const d = res.data;
  if (!d || typeof d !== 'object' || !d.skew || typeof d.skew !== 'object') return null;
  const files = [{ machineId: d.machineId, ok: true, skew: d.skew, acks: d.acks }, ...(Array.isArray(d.machines) ? d.machines : [])];
  const isObj = (x) => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
  /** Candidate rows in one file, before acks: { id, state, at } per machine. Null when the file is misshapen. */
  const candidates = (skew) => {
    if (!isObj(skew) || !isObj(skew.open)) return null;
    const out = [];
    for (const id of Object.keys(skew.open)) {
      if (!BREAKER_MACHINE_ID.test(id)) continue;
      const open = skew.open[id];
      if (open && typeof open.breaker === 'string' && !open.closedAt) { out.push({ id, state: 'stopped', at: open.openedAt, kind: open.breaker }); continue; }
    }
    return out;
  };
  const here = d.holdsLease === true;
  const lead = here ? files[0] : typeof d.leaseHolder === 'string' ? files.find((f) => f && f.machineId === d.leaseHolder) || null : null;
  if (!lead || !lead.ok) {
    // Without the lead's own file, only "every machine answered and none shows a breaker" is certain.
    return files.every((f) => f && f.ok) && files.every((f) => { const c = candidates(f.skew); return c !== null && c.length === 0; }) ? [] : null;
  }
  const found = candidates(lead.skew);
  // Unknown acks in force: an acknowledged machine and a stopped one look the same, so can't tell.
  if (found === null || !isObj(lead.acks)) return null;
  const nameOf = (id) => names[id] || 'a machine with no name yet';
  const leadName = nameOf(lead.machineId);
  // How long an ack lasts, when the server says; without it the action line names no length.
  const hours = typeof d.ackExpiryMs === 'number' && Number.isFinite(d.ackExpiryMs) && d.ackExpiryMs > 0 ? Math.round(d.ackExpiryMs / 3600000) : null;
  const forHours = hours ? ` for the next ${hours} ${hours === 1 ? 'hour' : 'hours'}` : '';
  return found.filter((c) => !lead.acks[c.id]).map((c) => {
    const name = nameOf(c.id);
    const long = forHowLong(c.at, now);
    return {
      key: `test-line:${c.id}`,
      machineId: c.id,
      name,
      state: c.state,
      kind: c.kind,
      title: `Automatic repair is stopped on ${name}`,
      why: BREAKER_WHY[c.kind] || 'Automatic repair stopped for a safety reason.',
      since: long ? `Behind ${leadName}’s version ${long}.` : null,
      actionLine: `Tap to let automatic repair start again on ${name}${forHours}.`,
      ackHere: here,
      leadName,
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

/** Plain words for the Acknowledge result, by HTTP status (0 = no answer). Never a raw error. */
export function ackResultWords(status, name) {
  if (status >= 200 && status < 300) return `Done. Automatic repair on ${name} can go ahead.`;
  if (status === 401 || status === 403) return 'Your PIN unlock ended. Tap the button again and enter your PIN.';
  if (status === 503) return 'Test-line care is switched off on this machine, so there is nothing to acknowledge here.';
  if (status === 0) return 'The server could not be reached. Try again in a moment.';
  return 'That did not go through. Try again in a moment.';
}
