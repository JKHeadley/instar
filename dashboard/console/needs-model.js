// The one list of states that need the operator (docs/specs/operator-needs-first-screen.md).
// The Needs-you list (GET /needs, work-front-doors.md decision 2) and Home's headline come from it,
// and every state's own page leads with it, so neither can miss one. Pure: it reads nothing itself and touches no DOM. Rows are built with
// each page's own model, so Home and the page cannot disagree.

import { buildShipping, stoppedLead, operatorTodos, sourceState, agentOwnedStop, fixesWithoutLink } from './development-model.js';
import { hashFor, parseConversationRef, projectHref } from './chats-model.js';
import { buildAccountsPage } from './accounts-model.js';
import { pairingModel, waitingCards } from './agents-model.js';
import { buildTrustRequests } from './allowed-model.js';
import { buildApprovals } from './mandates-model.js';
import { BLOCKERS_READ, buildPlansPage } from './plans-model.js';
import { buildRequests } from './secrets-model.js';
import { spendingNeed } from './costs-model.js';
import { healthNeedRows } from './health-model.js';
import { proposalsNeedingVerdict, buildPending } from './learned-model.js';
import { contextNeeds } from './context-model.js';
import { workBoardNeedRows } from './work-model.js';
import { repoNeedRows, REPOS_READ } from './repos-model.js';
import { openBreakers, poolNames, BREAKER_READ, waitingMachines, WAITING_READ } from './machines-model.js';

/** Needs You titles for the feedback page's two model approvals: two different asks, so two different titles. */
const FEEDBACK_NEEDS_TITLE = {
  'readiness-authority': 'Feedback: approve the model that sorts incoming reports',
  'triage-authority': 'Feedback: approve the model that picks reports to fix',
};
/** Right after a change of lead the new computer still reads the old one's state: that settles itself, so it is a row only once it lasts. */
const LEAD_SETTLES_MS = 10 * 60_000;
function leadStillSettling(w, now) {
  const gate = (w && w.gate) || {};
  const set = (list) => Array.isArray(list) && list.length > 0;
  if (gate.reason !== 'lead-state-unknown' || set(gate.rollback) || set(gate.emergencyPause)) return false;
  const taken = gate.lead && gate.lead.takenAt;
  const age = typeof taken === 'string' ? now - Date.parse(taken) : NaN;
  return age >= 0 && age < LEAD_SETTLES_MS; // no readable time, or one ahead of this clock: the row shows
}
// warning-path: inline
// Only answering machines can establish a missing copy or an available login.
// An online address in the last record of a silent machine still counts. A login
// an answering machine cannot rule out counts as one.
function repositoryRows(res) {
  const defects = repoNeedRows(res);
  if (defects === null) return UNREADABLE;
  if (!res.ok) return [];
  let mayHaveLogin = false;
  const asks = new Map();
  const skip = new Set();
  for (const m of Array.isArray(res?.data?.machines) ? res.data.machines : []) {
    if (!Array.isArray(m?.repos)) continue;
    const answered = !m.error && (m.source === 'self' || m.source === 'live');
    if (answered && m.hasGitHubLogin !== false) mayHaveLogin = true;
    for (const r of m.repos) {
      const id = r?.repoId;
      if (typeof m.machineId !== 'string' || typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id) || r.machineId !== m.machineId) continue;
      if (r.hasOffMachineRemote === true || (Array.isArray(r.remotes) && r.remotes.some(remote => remote?.offMachine === true))) skip.add(id);
      if (!answered || r.class !== 'owned') continue;
      if (m.needsPrivateAccess !== true || r.state !== 'ok') skip.add(id);
      if (r.pastGrace !== true || r.hasOffMachineRemote !== false || !Array.isArray(r.remotes)) continue;
      const name = typeof r.displayPath === 'string' && r.displayPath.split(/[\\/]/).pop()?.trim();
      if (name && !/[\u0000-\u001f\u007f]/.test(name)) asks.set(id, name);
    }
  }
  const rows = defects.map(r => ({ ...row(r.key, r.main, r.sub, r.href, r.refs), ownerAction: false, tone: r.kind === 'unknown' ? 'unknown' : 'bad' }));
  // One missing login is one request, however many repositories wait for it.
  const names = [...asks].filter(([id]) => !skip.has(id)).map(([, name]) => name).sort();
  if (!mayHaveLogin && names.length) {
    const more = count => count > 0 ? ` and ${count} more` : '';
    const listed = names.slice(0, 5).map(name => `“${name}”`).join(', ') + more(names.length - 5);
    const one = names.length === 1;
    const ask = `Help me connect GitHub so you can keep a private backup of ${listed}. If you need a key, send me a secure link for it.`;
    rows.push({ ...row('repos:access', `Connect GitHub to back up “${names[0]}”${more(names.length - 1)}`,
      one ? 'There is no copy online, so this work could be lost with the computer. I need a GitHub login to make a private copy.'
        : 'There are no copies online, so this work could be lost with the computer. I need a GitHub login to make private copies.',
      `#/work/sessions?ask=${encodeURIComponent(ask)}`), ownerAction: true, tone: 'bad' });
  }
  return rows;
}

// warning-path: inline
const row = (key, main, sub, href, refs = []) => ({ key: `need:${key}`, main, sub: sub || '', tone: 'attn', refs, action: { kind: 'href', href } });

/** Needs-you rows for documents that ask the owner to decide (document-decisions.md §3.7). */
export function documentDecisionNeedRows(res) {
  if (!res) return UNREADABLE;
  if (!res.ok) return sourceState(res) === 'off' ? [] : UNREADABLE;
  const docs = res.data && Array.isArray(res.data.documents) ? res.data.documents : null;
  if (!docs) return UNREADABLE;
  return docs.filter((d) => d && typeof d.id === 'string').map((d) => row(`doc-decision:${d.id}`, `Decide: ${d.title || 'a document'}`,
    d.question ? `${d.question}${d.versionLabel ? ` (version ${d.versionLabel})` : ''}` : 'Open it on your phone to approve or decline.', `/docs/${d.id}`, [d.id]));
}

const SHA_RE = /^[0-9a-f]{40}$/;
const prTitleOf = (r) => (r.record && typeof r.record.title === 'string' ? r.record.title.trim() : '');

/**
 * What a code-owner approval row carries for the phone apps and the console (github-approval-from-the-app.md):
 * the GitHub link, title and summary, and — only for a watcher `code-owner-review` entry, which has a head —
 * the head the owner would approve and whether this agent can record the approval here.
 */
export function githubFieldsOf(r, watcher) {
  const rec = r.record || {};
  const out = { pr: r.pr };
  if (r.href) out.githubUrl = r.href;
  const title = prTitleOf(r);
  if (title) out.prTitle = title;
  const files = Array.isArray(rec.ownerFiles) ? rec.ownerFiles.filter((f) => typeof f === 'string') : [];
  if (files.length) {
    let summary = `Changes ${files.join(', ')}`;
    if (summary.length > 400) {
      let shown = [];
      for (const f of files) { if (`Changes ${[...shown, f].join(', ')}`.length > 360) break; shown.push(f); }
      summary = `Changes ${shown.join(', ')} and ${files.length - shown.length} more`;
    }
    out.prSummary = summary;
  }
  const approvable = rec.kind === 'code-owner-review' && typeof rec.headRefOid === 'string' && SHA_RE.test(rec.headRefOid);
  if (approvable) out.headSha = rec.headRefOid;
  const oa = watcher && watcher.ok && watcher.data && watcher.data.ownerApproval;
  out.approveAvailable = Boolean(approvable && oa && oa.available === true);
  return out;
}

/** Current approval requests share the Allowed page's exact pending-request model. */
export function trustRequestNeedRows(trust, now) {
  if (sourceState(trust) === 'off') return [];
  const requests = buildTrustRequests(trust, now);
  return requests.ok ? requests.rows.map((r) => {
    let reason = r.sub;
    if (r.deliveryState === 'setup') {
      reason = r.chatDeliveryUnconfirmed
        ? 'Set up approvals in the Instar app because chat delivery is unconfirmed.'
        : 'Set up approvals in the Instar app to review this request.';
    }
    return row(r.key, r.main, reason, `#/settings/allowed?s=approvals&request=${encodeURIComponent(r.requestId)}`, [r.requestId]);
  }) : UNREADABLE;
}

/** A 200 that does not have the expected shape: it told us nothing, so never read it as "nothing waiting". */
const UNREADABLE = null;

/** Collapse whitespace and cut at a word boundary (never mid-word), with an ellipsis when anything was cut.
 *  The same rule as `cutAtWord` in src/core/ChiefOfStaffLoop.ts (tests/unit/console-chief-of-staff-needs.test.ts keeps them equal). */
export function cutAtWord(text, max) {
  const t = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const room = t.slice(0, Math.max(1, max - 1));
  const sp = t[room.length] === ' ' ? room.length : room.lastIndexOf(' ');
  const base = (sp >= Math.floor(max / 3) ? room.slice(0, sp) : room).replace(/[\s,;:.\-–—(]+$/, '');
  return `${base}…`;
}

/**
 * The rows the Conversations page's Chief of Staff card shows. Where the Needs-you list is on screen it
 * already lists every project's wait, so the card keeps only what that list cannot do on this page: the
 * check-in for a Chief of Staff that is paused or about to pause (2026-11-20 dashboard audit: two stacked
 * boxes repeated the same waits and pushed the page below the first screen on a phone).
 */
export function chiefOfStaffCardRows(rows, { stripShown = false } = {}) {
  const list = Array.isArray(rows) ? rows : [];
  return stripShown ? list.filter((r) => r && (r.key === 'need:cos:paused' || r.key === 'need:cos:expiring')) : list;
}

/** A short project name from its goal, the same rule as `shortProjectTitle` in src/core/ChiefOfStaffLoop.ts. */
export function shortProjectTitle(goal, max = 60) {
  const g = String(goal == null ? '' : goal).replace(/\s+/g, ' ').trim();
  if (!g) return 'Untitled project';
  const m = /^(.{3,}?)(?::\s|\s[—–-]\s|[.!?]\s)/.exec(g);
  return cutAtWord(m && m[1].length <= max ? m[1] : g, max);
}

/** Chief of Staff rows: parked / breaker-tripped projects, projects waiting on the owner, a paused or soon-expiring check-in lease. */
export function chiefOfStaffNeedRows(cos, now) {
  // Off (503) arrives as `{ ok: false, reason: 'switched off…' }` from the console's reader (no status); a real failure is unreadable.
  if (!cos || !cos.ok) return cos && (cos.status === 503 || /switched off/i.test(String(cos.reason || ''))) ? [] : UNREADABLE;
  const d = cos.data;
  if (!d || typeof d !== 'object' || !d.lease || typeof d.lease !== 'object' || !Array.isArray(d.projects)) return UNREADABLE;
  const out = [];
  // A Chief without a Telegram topic still has the check-in control on Conversations.
  const chief = parseConversationRef(d.conversationKey);
  const href = chief ? hashFor(chief) : '#/work/chats?checkIn=1';
  // The server's short name (initiative title / conversation name / goal lead) when it sends one; else the same rule here.
  const title = (p) => (typeof p.title === 'string' && p.title.trim() ? cutAtWord(p.title, 60)
    : typeof p.goal === 'string' && p.goal.trim() ? shortProjectTitle(p.goal, 60) : 'A project');
  for (const p of d.projects) {
    if (!p || typeof p !== 'object') continue;
    // The owner paused it (spec cos-owner-pause-record §3.3): they already decided, so it asks nothing of them.
    if (p.pausedBy) continue;
    const conversation = typeof p.conversationKey === 'string' ? p.conversationKey.trim() : '';
    const key = typeof p.key === 'string' && p.key.trim() ? p.key : conversation;
    const ref = parseConversationRef(conversation.includes(':') ? conversation : `app:${conversation}`);
    const target = ref ? hashFor(ref) : key ? projectHref(key) : href;
    const id = conversation || key;
    // Unparking helps only where the agent may start the work again; elsewhere the stop asks nothing of the owner.
    const mayUnpark = p.restartAllowed !== false;
    if (mayUnpark && p.breakerTripped) out.push(row(`cos:breaker:${id}`, `${title(p)} hit its weekly restart limit`, 'Unpark it or close it.', target));
    else if (mayUnpark && p.parked) out.push(row(`cos:parked:${id}`, `${title(p)} is parked after ${p.restartsWithoutProgress || 0} restarts without progress`, 'Unpark it or close it.', target));
    else if (p.lastVerdict === 'waiting-on-user' && !(p.waitKind === 'confirm' && p.waitDone === true)) out.push({ ...row(`cos:waiting:${id}`, `${title(p)} is waiting on you`, ref ? 'The project is waiting for your reply in its conversation.' : 'Open the project to review the request.', target),
      // The current wait's kind from the Chief of Staff's own record (needs-you-owner-source-adapters §6); data, never shown.
      ...(p.waitKind === 'confirm' || p.waitKind === 'answer' ? { waitKind: p.waitKind } : {}),
      ...(typeof p.waitEpisode === 'string' && /^[0-9a-f]{16}$/.test(p.waitEpisode) ? { waitEpisode: p.waitEpisode } : {}) });
  }
  if (d.projects.length) {
    if (!d.lease.live) out.push(row('cos:paused', 'Your Chief of Staff is paused until you check in', chief ? 'Say anything in its conversation.' : 'Choose Check in to resume.', href));
    else if (typeof d.lease.expiresAt === 'string') {
      const left = Date.parse(d.lease.expiresAt) - (typeof now === 'number' ? now : Date.now());
      if (Number.isFinite(left) && left > 0 && left <= 24 * 3600 * 1000) out.push(row('cos:expiring', 'Your Chief of Staff pauses within a day unless you check in', '', href));
    }
  }
  return out;
}

export const NEED_SOURCES = [
  // First, so a real problem leads the Needs-you list. Only what affects the person. Internal notes stay on the Health page and never raise this count.
  { id: 'health', page: 'capacity/health', reads: { issues: '/mobile/health-issues' },
    rows: ({ issues }, _now, { raw = false } = {}) => {
      const rows = healthNeedRows(issues, { includeAgentWork: raw });
      return rows === null ? UNREADABLE : rows.map(r => ({
        ...row(`health:${r.key}`, r.title, r.detail, r.href), ...(r.ownerAction === false ? { ownerAction: false } : {}),
      }));
    } },
  // Work that exists on only one machine (no-data-loss-on-machine-death.md §1.4): a repository with no remote, or
  // unpushed work past the grace window. One row per machine per kind. 503 = the registry is off here = nothing waiting.
  { id: 'repos', page: 'capacity/repos', reads: { repos: REPOS_READ },
    // warning-path: inline
    rows: ({ repos }) => repositoryRows(repos) },
  // Automatic test-line repair stopped for a machine until a person acknowledges it (a repair that failed the same way twice,
  // or a breaker set by an older build; flapping and lead-unstable trips now repair on and tell after) (test-machine-version-self-heal.md B5). One row per machine; the Machines page carries the
  // Acknowledge button. 503 = the line steward is off here.
  { id: 'test-line', page: 'capacity/machines', reads: { skew: BREAKER_READ, pool: '/pool' },
    rows: ({ skew, pool }, now) => {
      const b = openBreakers(skew, poolNames(pool), now);
      return b === null ? UNREADABLE : b.map((x) => row(x.key, x.title, [x.why, x.ackHere ? x.actionLine : `Do this from ${x.leadName}’s dashboard, the machine that runs the test line.`].join(' '), `#/capacity/machines?ack=${encodeURIComponent(x.machineId)}`, [x.machineId]));
    } },
  // Machines known only through one the owner removed (IdentityStore.unansweredMachines): Keep or Remove, on the Machines page.
  { id: 'waiting-machines', page: 'capacity/machines', reads: { waiting: WAITING_READ },
    rows: ({ waiting }) => {
      const list = waitingMachines(waiting);
      if (list === null) return UNREADABLE;
      // One row for each removal, naming its machines; the page asks about each.
      const byRemoval = new Map();
      for (const x of list.filter((m) => m.canAnswer)) byRemoval.set(x.key, [...(byRemoval.get(x.key) || []), x]);
      return [...byRemoval].map(([key, xs]) => row(key, `Keep ${xs.map((x) => x.name).join(', ')}?`, xs.length === 1 ? xs[0].why : xs[0].whyAll,
        `#/capacity/machines?waiting=${encodeURIComponent(xs[0].machineId)}`, xs.map((x) => x.machineId)));
    } },
  { id: 'merging', page: 'work/development', reads: { watcher: '/green-pr-automerge' },
    rows: ({ watcher }, now) => {
      if (agentOwnedStop(watcher.data)) return []; // the agent releases this itself; the page still shows it
      if (leadStillSettling(watcher.data, now)) return [];
      const lead = stoppedLead(buildShipping({ watcher }, now, {}));
      return lead ? [row('merging', lead.title, lead.detail, '#/work/development')] : [];
    } },
  { id: 'shipping-approvals', page: 'work/development', reads: { watcher: '/green-pr-automerge' },
    rows: ({ watcher }, now) => buildShipping({ watcher }, now, {}).rows.filter((r) => r.group === 'needs')
      .map((r) => ({ ...row(`pr:${r.pr}`, `Pull request #${r.pr} needs your approval on GitHub`, prTitleOf(r), '#/work/development?s=shipping', [`#${r.pr}`, `PR ${r.pr}`]), ...githubFieldsOf(r, watcher) })) },
  // Four reads, on a slower beat, and only where the merge watcher says this is a maintainer's agent.
  { id: 'feedback', page: 'work/development', everyTicks: 4, when: (known) => sourceState(known.merging && known.merging.results && known.merging.results.watcher) === 'ok',
    reads: { readiness: '/feedback-factory/readiness-authorities/proposal', triageProposal: '/feedback-factory/triage/authority/proposal', execute: '/feedback-factory/execute/status', queue: '/feedback-factory/triage/queue' },
    // The two model approvals share the page's sentence; on Needs You each names its own model, so no fold on any
    // contract or client (schema 1's collapseRepeats keys on these words) can merge two different asks into one row.
    rows: (r) => operatorTodos(r).map((t, i) => row(`feedback:${t.action || t.kind}:${i}`, FEEDBACK_NEEDS_TITLE[t.kind] || t.sentence, t.detail, '#/work/development?s=feedback')),
    // An open fix whose GitHub link is not known yet cannot be listed, so this source could not check everything.
    incomplete: (r) => sourceState(r.queue) === 'ok' && fixesWithoutLink(r.queue.data).length > 0 },
  { id: 'accounts', page: 'capacity/accounts', reads: { pool: '/subscription-pool?scope=pool', relogin: '/subscription-relogin?scope=pool' },
    rows: ({ pool, relogin }, now) => {
      const episodes = relogin.ok && Array.isArray(relogin.data && relogin.data.episodes) ? relogin.data.episodes : [];
      const blockers = relogin.ok && Array.isArray(relogin.data && relogin.data.blockers) ? relogin.data.blockers : [];
      const page = buildAccountsPage(pool, now, { episodes, blockers });
      if (!page.ok) return pool.data && pool.data.enabled === false ? [] : UNREADABLE;
      // `relogin` names the one repair episode this row stands for, by its stable id (needs-you-owner-source-adapters §7),
      // with the verified account and machine names the page already required before offering the sign-in. Data only.
      // Whether this machine's blockers were read: unread blockers leave "no other reason to sign in" unknown (null).
      const rd = relogin.ok && relogin.data && typeof relogin.data === 'object' ? relogin.data : null;
      const unknownBlockers = rd && rd.pool && Array.isArray(rd.pool.blockersUnknown) ? new Set(rd.pool.blockersUnknown) : null;
      // Machines that repair sign-ins by themselves, as their own setting says. Repair off, watching only or asking first, and
      // a setting that was not read, all leave the sign-in to the person, so the row is not marked as agent work.
      const configs = rd && rd.pool && Array.isArray(rd.pool.configs) ? rd.pool.configs : [];
      const repairsItself = new Set(configs.filter((c) => c && c.mode === 'unattended').map((c) => c.machineId));
      const blockersRead = (machineId) => Boolean(rd && Array.isArray(rd.blockers) && (rd.scope !== 'pool' || (unknownBlockers && !unknownBlockers.has(machineId))));
      return page.needs.map((n) => ({ ...row(`account:${n.key}`, n.title, n.sub, '#/capacity/accounts?s=needs', [String(n.label || '').split(' · ').pop()].filter(Boolean)),
        relogin: { episodeId: n.episodeId ?? null, accountId: n.accountId, machineId: n.machineId, action: n.action, independent: n.independentSignIn === true ? true : n.independentSignIn === false && blockersRead(n.machineId) ? false : null,
          account: n.accountName ?? null, machine: n.machine ?? null },
        // Where the machine repairs by itself, the row describes operations, not a request to this owner (#3887).
        ...(repairsItself.has(n.machineId) ? { ownerAction: false } : {}) }));
    } },
  { id: 'agents', page: 'people/agents', reads: { pairing: '/threadline/pairing', invites: '/threadline/pairing/invites' },
    rows: ({ pairing, invites }, now) => waitingCards(pairingModel(pairing, invites, undefined, now), now)
      .map((c, i) => row(`agent:${c.kind}:${c.iid || c.id || i}`, c.title, '', '#/people/agents')) },
  { id: 'trust-requests', page: 'settings/allowed', reads: { trust: '/trust/requests' },
    rows: ({ trust }, now) => trustRequestNeedRows(trust, now) },
  { id: 'approvals', page: 'people/mandates', reads: { approvals: '/authorization-requests?status=pending' },
    rows: ({ approvals }) => { const a = buildApprovals(approvals); return a.ok ? a.rows.map((r) => row(r.key, r.headline, r.reason, '#/people/mandates?s=waiting')) : UNREADABLE; } },
  { id: 'plans', page: 'work/plans', reads: { initiatives: '/initiatives', blockers: BLOCKERS_READ },
    rows: ({ initiatives, blockers }, now) => {
      // Plan tracking switched off here (503) means no plan is waiting, even when /blockers answers.
      if (sourceState(initiatives) === 'off') return [];
      const page = buildPlansPage({ initiatives, blockers }, now);
      if (!page.ok) return UNREADABLE;
      return page.sections.needsYou.map((r) => row(`plan:${r.key}`, r.main, r.needs, '#/work/plans?s=needsYou'));
    } },
  // Chief of Staff (chief-of-staff-topic.md §5): what its projects need from the owner. 503 = feature off = nothing waiting.
  { id: 'chief-of-staff', page: 'work/chats', reads: { cos: '/chief-of-staff' },
    rows: ({ cos }, now) => chiefOfStaffNeedRows(cos, now) },
  // Work board (work-board-asks.md §7 Home, Detectors "Waiting on you"): one row per card waiting on the owner. 503 = feature off = nothing waiting.
  { id: 'workBoard', page: 'work/board', reads: { wb: '/work-board' },
    rows: ({ wb }, now) => { const rows = workBoardNeedRows(wb, now); return rows === null ? UNREADABLE : rows.map((r) => ({ ...row(r.key, r.main, r.sub, r.href), ...(r.ownerAction === false ? { ownerAction: false } : {}), ...(r.cardId ? { board: { cardId: r.cardId, href: r.href, covers: r.covers || [], linkable: !!r.linkable, serverOwned: !!r.serverOwned, createdAt: r.createdAt || '', ...(r.waitKind ? { waitKind: r.waitKind } : {}), ...(r.waitEpisode ? { waitEpisode: r.waitEpisode } : {}), ...(r.hasQuestion ? { hasQuestion: true } : {}), ...(r.withPerson ? { withPerson: true } : {}) } } : {}) })); } },
  // Documents that ask the owner for a decision (document-decisions.md §3.7). 503 = documents off here = nothing waiting.
  { id: 'document-decisions', page: 'work/documents', reads: { waiting: '/docs/decisions/waiting' },
    rows: ({ waiting }) => documentDecisionNeedRows(waiting) },
  { id: 'secrets', page: 'people/secrets', reads: { pending: '/secrets/pending' },
    // Never the card's own key or link: both carry the one-time drop token.
    rows: ({ pending }, now) => {
      const reqs = buildRequests(pending, { now, names: {}, origin: '' });
      if (!reqs.ok) return UNREADABLE;
      return reqs.waiting.map((c, i) => row(`secret:${i}`, `Waiting for you to supply: ${c.label}`, c.leftWords, '#/people/secrets?s=waiting'));
    } },
  { id: 'spending', page: 'capacity/costs', reads: { status: '/routing-spend/enable-status' },
    rows: ({ status }) => { const n = spendingNeed(status); return n ? [row('spending', n.title, n.why, '#/capacity/costs')] : []; } },
  // Skill-learning proposals without a verdict (docs/specs/skill-learning-sentinel.md §3.10); 503 = the sentinel is off here.
  { id: 'skill-learning-proposals', page: 'settings/learned', reads: { status: '/skills/learned' },
    rows: ({ status }) => {
      const pending = proposalsNeedingVerdict(status.data);
      if (pending === null) return UNREADABLE;
      return pending.map((p) => row(`skill-proposal:${p.name}`, `I think I’ve learned to: ${p.description}`, 'Agree, or disagree with a reason, on the Learned page', '#/settings/learned?s=skills', [p.name]));
    } },
  // A learned skill written but not switched on until the operator's confirm/reject tap (skill-learning-sentinel.md §3.5, rung 2); 503 = the sentinel is off here.
  { id: 'learned-pending', page: 'settings/learned', reads: { status: '/skills/learned' },
    rows: ({ status }) => {
      const p = buildPending(status);
      if (!p.ok) return p.off ? [] : UNREADABLE;
      return p.rows.map((r) => row(`learned-pending:${r.name}`, `A new skill waits for your OK: ${r.body}`, 'Confirm or reject it on the Learned page', '#/settings/learned?s=pending', [r.name]));
    } },
  // Context budget (context-budget-layered-summaries.md §11): a memory refresh stuck past the watcher's own
  // settling time, an unreadable refresh record, or compression recovery that stopped working (one row per
  // machine). 503 = off here; a stale watcher heartbeat is "can't tell", never "nothing".
  // Read from the watcher's status only (cheap); the conversation names stay on the page itself.
  { id: 'context', page: 'settings/context', reads: { sentinel: '/context-budget/sentinel' },
    rows: ({ sentinel }, now, { raw = false } = {}) => {
      const needs = contextNeeds(sentinel.data, {}, now);
      if (needs === null) return UNREADABLE;
      // Keep the agent-owned diagnostic in the raw input so the gate can count it.
      return needs.filter(n => raw || n.requiresUserAction !== false).map(n => ({
        ...row(`context:${n.key}`, n.title, n.detail, '#/settings/context', n.ref ? [n.ref] : []),
        ...(n.requiresUserAction === false ? { ownerAction: false } : {}),
      }));
    } },
];

/**
 * Where a console file says a state needs the operator and it is NOT one of the sources.
 * Exact phrases, each with its reason, so a real need added to one of these pages still
 * fails the floor. `file` + `phrase` must both match the line.
 */
export const NEED_EXEMPT = [
  { file: 'conversations.js', phrase: 'Waiting on you', why: 'The conversation row repeats an existing project status. The original question keeps its own action and link.' },
  { file: 'home-model.js', phrase: '', why: 'Home itself: the card the sources feed, which the Needs-you list draws.' },
  { file: 'console.js', phrase: 'What needs you', why: 'Home itself: the card title.' },
  { file: 'needs-strip.js', phrase: '', why: 'The Needs-you strip itself: it draws GET /needs, which these sources feed.' },
  { file: 'nav-model.js', phrase: 'waiting', why: 'A navigation description of the page, not a state.' },
  { file: 'promises-model.js', phrase: '', why: 'Already in the Needs-you list; the operator decided 2026-11-02 that only promises due within 24 hours count.' },
  { file: 'promises.js', phrase: '', why: 'As promises-model.js.' },
  { file: 'allowed-model.js', phrase: 'will wait for your approval', why: 'Describes what a safety profile means, not something waiting now.' },
  { file: 'pace-model.js', phrase: 'waiting on you', why: 'A verdict on queue pace; the items themselves appear in their own sources.' },
  { file: 'sessions-model.js', phrase: 'Waiting on you', why: 'A comment-like note that sessions do not report this; nothing waits.' },
  { file: 'projects.js', phrase: 'Your agent suggests', why: 'Project app offers are optional suggestions shown on the project\'s Work row, not needs (docs/specs/project-apps.md §3.5); an unanswered offer waits for nothing.' },
  { file: 'projects-model.js', phrase: "['waiting-on-you', 'Needs you'], ['waiting-on-user', 'Needs you']", why: 'Older project lists use this status for an existing owner request. The project label creates no new request, and the original question keeps its own link.' },
  { file: 'projects-model.js', phrase: 'Your agent suggests', why: 'As projects.js: the words of an optional project app suggestion, never a Needs-you row.' },
  { file: 'projects-model.js', phrase: 'Waiting for your approval', why: 'A custom project app with no approved version mirrors its version card, which is already a Needs-you row through the Work board source (docs/specs/project-apps-sandbox.md §3.4); the project row only says why it has no Open button.' },
];

const failedRead = (res) => sourceState(res) === 'failed';

/** Plain words a linked row shows for its card: fixed, never the agent's own title (work-board-cards-appear §3). */
export const HAS_CARD_LABEL = 'Has a card on the work board';
/** The fixed label of a row that IS its card (needs-one-list): the card opens from the row itself. */
export const IS_CARD_LABEL = 'Opens its card on the work board';
/** The fixed words of the source's own link kept on a row that became its card. */
export const ALSO_OPENS_LABEL = 'Open the project conversation';
/** The covers namespace only the server writes (work-board-cards-appear §2: reserved `cos:`). */
const SERVER_COVERS = /^cos:/;

/**
 * Each need once (docs/specs/work-board-cards-appear.md §3, as amended 2026-11-18 "One row per Chief of Staff wait"). A card in the owner's shown
 * "Waiting on you" slice that says it is about other rows (`covers`) stands in for them in one of two ways:
 *
 * - The Chief of Staff's own wait card (server-owned, covering a row in the server-only `cos:` namespace) BECOMES that
 *   row: one row, with the card's title and words, whose action opens the card, whatever the card asks (an open wait or
 *   a Confirm done). The row keeps its key and source; the source's own action stays on it as `alsoOpens`. The card's
 *   own row is dropped. Both texts are the server's, so no agent text replaces a source's words.
 * - Any other card that only waits on the person to act (with the person, no Approve, no Confirm done, no open question,
 *   nothing outward) links the rows it covers: each keeps its own words, source and action and gains `card`. An agent
 *   session's card keeps its own row too, so an agent's card can never take over another source's button.
 *
 * Two cards on one row: the older card (creation time, then id) takes it. A card none of whose rows is present, or
 * that asks for Approve, an answer or something outward (other than the Chief of Staff's own), keeps its own row.
 * Pure: returns new rows, mutates none.
 */
export function linkCoveredRows(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const becomes = (c, k) => !!(c.board.serverOwned && SERVER_COVERS.test(k));
  const cards = list.filter((r) => r && r.board && Array.isArray(r.board.covers) && r.board.covers.length && (r.board.linkable || r.board.serverOwned))
    .sort((a, b) => String(a.board.createdAt).localeCompare(String(b.board.createdAt)) || String(a.board.cardId).localeCompare(String(b.board.cardId)));
  if (!cards.length) return list;
  // The plans source keys its rows `plan:` + the plan model's own key, which already reads `plan:<id>`; a card names `plan:<id>`.
  const keyOf = (r) => String(r && r.key || '').replace(/^need:/, '').replace(/^plan:plan:/, 'plan:');
  const present = new Map(list.filter((r) => r && !r.board).map((r) => [keyOf(r), r]));
  const linkedBy = new Map(); // row key -> card row
  const standsIn = new Set();
  for (const c of cards) {
    let any = false;
    for (const k of c.board.covers) {
      if (!present.has(k) || linkedBy.has(k)) continue;
      // A card that asks for more than the person's own act links a row only when it is the Chief of Staff's own mirror of it.
      if (!c.board.linkable && !becomes(c, k)) continue;
      linkedBy.set(k, c); any = true;
    }
    // Only a server-owned card (the Chief of Staff's mirror of its own row) drops its own row; an agent session's
    // card keeps its row, so an ask can never be made less visible by covering another item.
    if (any && c.board.serverOwned) standsIn.add(c);
  }
  if (!linkedBy.size) return list;
  const out = [];
  for (const r of list) {
    if (standsIn.has(r)) continue;
    const k = r && !r.board ? keyOf(r) : null;
    const c = k ? linkedBy.get(k) : null;
    if (!c) { out.push(r); continue; }
    if (becomes(c, k)) {
      // Only a link to the project's own conversation is kept (a malformed key falls back to the chats list, which is not it).
      const src = r.action && r.action.kind === 'href' && typeof r.action.href === 'string' && /^#\/work\/chats\?c=/.test(r.action.href) ? r.action.href : null;
      out.push({ ...r, main: c.main || r.main, sub: c.sub || r.sub, action: { kind: 'href', href: c.board.href },
        card: { id: c.board.cardId, href: c.board.href, label: IS_CARD_LABEL },
        ...(src && src !== c.board.href ? { alsoOpens: { href: src, label: ALSO_OPENS_LABEL } } : {}) });
    } else out.push({ ...r, card: { id: c.board.cardId, href: c.board.href, label: HAS_CARD_LABEL } });
  }
  return out;
}

/**
 * known: id → { results, rows?, rowsAt? }, Home's reads so far. Returns the rows that need the
 * operator, plus which sources are unread (say "checking", never "quiet") or failed (say
 * partial, never "quiet"). A failed read keeps its last good rows for graceMs. 503 means off.
 */
export function surfacedNeeds(known, now = Date.now(), graceMs = 120000, { raw = false, exclude = null } = {}) {
  // `built`: the sources whose rows this call built from a good read (not a grace copy, not off).
  const out = { rows: [], pending: [], failed: [], built: [] };
  // `exclude`: rows the server's owner-admission gate proved are not owner asks (needs-you-owner-source-adapters §1),
  // named `<source>#<index in that source's rows>` so two rows sharing a key are told apart, dropped before rows are
  // linked or combined so a merged row never keeps a hidden row's words or link.
  const add = (source, rows) => {
    // A failed registry read cannot confirm that a login is still needed.
    if (source === 'repos' && out.failed.includes(source)) rows = rows.filter(r => r.ownerAction !== true);
    const kept = exclude && exclude.size ? rows.filter((_r, i) => !exclude.has(`${source}#${i}`)) : rows;
    out.rows.push(...(raw ? kept.map(row => ({ ...row, source })) : kept));
  };
  for (const s of NEED_SOURCES) {
    const k = known && known[s.id];
    if (s.when && !s.when(known || {})) continue;
    if (!k || !k.results) { if (!s.when) out.pending.push(s.id); continue; } // a conditional source is read on a later tick and never holds the headline
    const reads = Object.values(k.results);
    if (reads.every((r) => sourceState(r) === 'off')) continue; // switched off here; a page's builder handles one optional read being off
    if (reads.some(failedRead)) {
      out.failed.push(s.id);
      if (k.rows && now - (k.rowsAt || 0) <= graceMs) add(s.id, k.rows);
      continue;
    }
    const rows = s.rows(k.results, now, { raw });
    if (rows === UNREADABLE) { out.failed.push(s.id); if (k.rows && now - (k.rowsAt || 0) <= graceMs) add(s.id, k.rows); continue; }
    k.rows = rows;
    k.rowsAt = now;
    out.built.push(s.id);
    add(s.id, rows);
    // Rows that were read, but the source says part of it could not be checked: keep the rows, name the source.
    if (typeof s.incomplete === 'function' && s.incomplete(k.results)) out.failed.push(s.id);
  }
  if (!raw) out.rows = linkCoveredRows(out.rows);
  return out;
}

/** The original notice also goes to chat. Only this display copy uses an in-console destination. */
export function repairNotice(top, items) {
  if (top.category !== 'subscription-relogin') return {};
  const sentence = (s) => String(s || '')
    .replace(/Open Subscriptions and tap ([^:]+): https?:\/\/[^\s]+\/dashboard\?tab=subscriptions/gi, (match, step) => `${match.startsWith('O') ? 'Choose' : 'choose'} ${step} in Accounts.`)
    .replace(/https?:\/\/[^\s]+\/dashboard\?tab=subscriptions/gi, 'Accounts');
  const target = /^subscription-relogin:([^:]+):(.+)$/.exec(top.conditionKey || '');
  const unique = target && items.every(i => i.conditionKey === top.conditionKey
    && (!i.machineId || i.machineId === target[2])
    && (!Array.isArray(i.coalescedFrom) || i.coalescedFrom.every(id => id === target[2])));
  const query = new URLSearchParams({ s: 'needs' });
  if (unique) {
    query.set('account', target[1]);
    query.set('machine', target[2]);
  }
  // Two accounts under one title are two sign-ins, not two copies of one. A notice that names no account keeps the count of copies.
  const accounts = new Set(items.map(i => /^subscription-relogin:([^:]+):.+$/.exec(i.conditionKey || '')?.[1]));
  const machines = [...new Set(items.map(i => i.machineNickname).filter(Boolean))].join(', ');
  const detail = sentence(top.description || top.body || top.summary);
  const tool = /^(Claude|Codex)(?: Code)? sign-in repair$/.exec(top.title || '')?.[1];
  const plain = tool && detail.startsWith('Automated sign-in paused and needs you.');
  return {
    main: plain ? `Sign in to ${tool}?` : sentence(top.title || top.summary || 'Sign-in repair'),
    ...(accounts.size > 1 && !accounts.has(undefined) ? { sub: [`${accounts.size} accounts`, machines].filter(Boolean).join(' · ') } : {}),
    detail: plain ? 'If Accounts shows Sign in, you can finish from your phone. You can also leave it signed out.' : detail,
    action: { kind: 'href', href: `#/capacity/accounts?${query}` },
  };
}
