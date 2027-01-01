// "What I'm allowed to do" — pure view-model
// (docs/specs/console-features/people-settings.md, "What I'm allowed to do").
//
// Every decision lives here so it can be tested: the profile sentence and what a
// switch would change, the safety-check listing (local vs other machines), the
// suggestions, and the feature state machine walk. The walk never assumes a path:
// it re-reads the server's validTransitions before every step.

import { ago } from './home-model.js';
import { verifiedDisplayName } from './display-identity.js';
import { unreachableClause, poolMachine } from './unreachable-model.js';

/** Open exact-change requests, shared by the Allowed page and Needs-you. No approval authority here. */
export function buildTrustRequests(res, now = Date.now()) {
  if (!res || !res.ok) return { ok: false, reason: res && res.reason || 'The approval requests could not be read.', rows: [] };
  const d = res.data;
  if (!d || !Array.isArray(d.requests)) return { ok: false, reason: 'The approval request answer was incomplete.', rows: [] };
  const delivery = d.approvalDelivery;
  const state = delivery && ['accepted', 'setup', 'none', 'unknown'].includes(delivery.state) ? delivery.state : 'unknown';
  const message = delivery && typeof delivery.message === 'string' && delivery.message.trim() ? delivery.message.trim() : null;
  const rows = d.requests.filter((r) => r && r.status === 'open' && typeof r.requestId === 'string'
    && Number.isFinite(Date.parse(r.expiresAt)) && Date.parse(r.expiresAt) > now).map((r) => {
    const lines = Array.isArray(r.summary) ? r.summary.filter((s) => typeof s === 'string') : [];
    const deviceAction = r.adapter === 'device' && r.changeKind === 'one-action';
    // Older servers put the entire call in the summary. Preserve it verbatim behind the disclosure.
    const legacy = deviceAction && !r.exactRequest;
    const summary = legacy ? ['The agent wants to perform one action. Review the exact request before deciding.'] : lines;
    let continuation;
    if (r.cardButtons === true) continuation = 'Tap “Approve” or “Not now” on the card in Telegram.';
    else if (state === 'accepted') continuation = message || 'Open “Approvals” (called “Changes to approve” in older versions) in the paired Instar app to review this request.';
    else if (state === 'setup') continuation = message || 'Set up approvals in the paired Instar app before approving this request.';
    else if (state === 'unknown') continuation = message || 'I could not check which device can approve right now. Refresh this list against the machine deciding approvals.';
    else if (r.delivered === true && (r.adapter === 'telegram' || r.adapter === 'slack')) continuation = 'Open the private approval chat and reply to this exact request card.';
    else if (r.adapter === 'device') continuation = message || 'No approving device is reachable. Reconnect your approving iPhone or a Mac with Touch ID.';
    else continuation = message || 'Chat delivery is unconfirmed. Set up approvals in the Instar app, or check your private approval chat.';
    const unconfirmed = r.adapter !== 'device' && r.delivered !== true;
    return { key: `trust:${r.requestId}`, requestId: r.requestId, summary, chatDeliveryUnconfirmed: unconfirmed,
      deviceAction, exactRequest: legacy ? lines.join('\n') : typeof r.exactRequest === 'string' && r.exactRequest ? r.exactRequest : null,
      main: ({ 'board-policy': 'Review how the agent starts work cards', 'one-action': 'Review an action the agent wants to take once' + (r.code ? ` (${r.code})` : ''), 'trust-grant': 'Review what the agent may do' })[r.changeKind] || 'Review a requested change', continuation,
      sub: `${unconfirmed && !continuation.startsWith('Chat delivery is unconfirmed.') ? 'Chat delivery is unconfirmed. ' : ''}${continuation}`,
      expiresAt: r.expiresAt, deliveryState: state };
  });
  return { ok: true, rows, deliveryState: state };
}

// ── Profile ───────────────────────────────────────────────────────────────
export const PROFILES = ['cautious', 'supervised', 'collaborative', 'autonomous'];

export const PROFILE_LABEL = { cautious: 'Cautious', supervised: 'Supervised', collaborative: 'Collaborative', autonomous: 'Autonomous' };

export const PROFILE_SENTENCE = {
  cautious: 'I ask you before everything I do.',
  supervised: 'I handle routine work on my own and ask you before important decisions.',
  collaborative: 'I make most decisions on my own and keep you informed.',
  autonomous: 'I handle everything myself and tell you what I did.',
};

// Mirror of PROFILE_DEFAULTS in src/core/AutonomyProfileManager.ts (the fields this
// page shows). A switch applies these only where the settings file does not already
// pin a value, so the page re-reads `resolved` after every switch.
export const PROFILE_DEFAULTS = {
  cautious: { autoApplyUpdates: false, autoRestart: false, trustAutoElevate: false, evolutionApprovalMode: 'ai-assisted' },
  supervised: { autoApplyUpdates: true, autoRestart: false, trustAutoElevate: true, evolutionApprovalMode: 'ai-assisted' },
  collaborative: { autoApplyUpdates: true, autoRestart: true, trustAutoElevate: true, evolutionApprovalMode: 'ai-assisted' },
  autonomous: { autoApplyUpdates: true, autoRestart: true, trustAutoElevate: true, evolutionApprovalMode: 'autonomous' },
};

const yesNo = (b) => (b ? 'yes' : 'no');

/** "What that means right now", from the server's resolved state only. */
export function meaningRows(resolved) {
  if (!resolved || typeof resolved !== 'object') return [];
  const rows = [];
  if (typeof resolved.autoApplyUpdates === 'boolean') rows.push({ label: 'Updates install themselves', text: yesNo(resolved.autoApplyUpdates) });
  if (typeof resolved.autoRestart === 'boolean') rows.push({ label: 'I restart after updates', text: yesNo(resolved.autoRestart) });
  if (typeof resolved.trustAutoElevate === 'boolean') rows.push({ label: 'I ask before raising my own trust', text: yesNo(!resolved.trustAutoElevate) });
  return rows;
}

const CHANGE_WORDS = {
  autoApplyUpdates: (v) => (v ? 'Updates will install without asking.' : 'Updates will wait for you to install them.'),
  autoRestart: (v) => (v ? 'I will restart myself after an update.' : 'I will wait for you before restarting after an update.'),
  trustAutoElevate: (v) => (v ? 'I will raise my own trust when I have earned it.' : 'I will ask you before raising my own trust.'),
  evolutionApprovalMode: (v) => (v === 'autonomous' ? 'Approved changes to myself will apply without asking you first.' : 'Changes to myself will wait for your approval.'),
};

/** What switching from the current resolved state to `target` would change, in sentences. */
export function profileChanges(resolved, target) {
  const d = PROFILE_DEFAULTS[target];
  if (!d) return [];
  const out = [];
  for (const k of Object.keys(CHANGE_WORDS)) {
    if (resolved && resolved[k] !== undefined && resolved[k] === d[k]) continue;
    out.push(CHANGE_WORDS[k](d[k]));
  }
  return out;
}

/** The profile block, or an honest reason. */
export function buildProfile(res) {
  if (!res.ok) {
    if (/\b404\b/.test(res.reason || '')) return { ok: false, reason: 'Autonomy isn’t set up on this agent.' };
    return { ok: false, reason: `Couldn't read the autonomy profile: ${res.reason}.` };
  }
  const d = res.data || {};
  if (!PROFILES.includes(d.profile)) return { ok: false, reason: 'The autonomy profile answered without a known profile.' };
  const desc = Object.fromEntries((Array.isArray(d.availableProfiles) ? d.availableProfiles : [])
    .filter((p) => p && PROFILES.includes(p.level)).map((p) => [p.level, String(p.description || '')]));
  return {
    ok: true,
    profile: d.profile,
    sentence: PROFILE_SENTENCE[d.profile],
    steps: PROFILES.map((p) => ({ id: p, label: PROFILE_LABEL[p], desc: desc[p] || PROFILE_SENTENCE[p], current: p === d.profile })),
    meaning: meaningRows(d.resolved),
    resolved: d.resolved || null,
    summary: typeof d.summary === 'string' ? d.summary : null,
  };
}

/** History newest first. The route answers { history: [...] }. */
export function buildHistory(res, now = Date.now()) {
  if (!res.ok) return { ok: false, reason: `Couldn't read the history: ${res.reason}.` };
  const list = res.data && Array.isArray(res.data.history) ? res.data.history : null;
  if (!list) return { ok: false, reason: 'The history answered without its list.' };
  return {
    ok: true,
    rows: list.filter(Boolean).slice().sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0)).map((h, i) => ({
      key: `h${i}:${h.at}`,
      main: `${PROFILE_LABEL[h.from] || h.from || '?'} → ${PROFILE_LABEL[h.to] || h.to || '?'}`,
      sub: h.reason || '',
      end: ago(h.at, now) || '',
    })),
  };
}

// ── Safety checks ─────────────────────────────────────────────────────────
const GUARD_WORDS = {
  'on-confirmed': 'on', 'on-unverified': 'on, not confirmed', 'on-stale': 'on, gone quiet', 'on-blind': 'on, can’t see it working',
  'on-dry-run': 'watching only', off: 'off', 'diverged-pending-restart': 'changed, waiting for a restart', errored: 'errored',
  missing: 'missing', 'off-runtime-divergent': 'off while running',
};
// The same rule as Home's card: a check counts as needing a look only when it is off where
// it should be on, errored, missing, diverged, or guarding nothing. "On, not confirmed" is
// the ordinary state of about half the checks (not instrumented) and is listed, not counted.
const NEEDS_LOOK = new Set(['diverged-pending-restart', 'errored', 'missing', 'off-runtime-divergent']);

export function guardWord(g) {
  if (g.loadBearingAccepted) return 'risk accepted';
  if (g.loadBearingGap) return g.effective === 'on-dry-run' ? 'watching only, nothing guards it' : 'off, nothing guards it';
  if (g.loadBearingSoaking) return 'watching only, trial run';
  if (g.effective === 'off' && g.offClass === 'dark-default') return 'off by design';
  if (g.effective === 'off' && g.offClass === 'diverged-from-default') return 'off, should be on';
  return GUARD_WORDS[g.effective] || String(g.effective || 'unknown').replace(/-/g, ' ');
}

/** Off where it should be on, broken, or guarding nothing. */
export function needsLook(g) {
  if (g.loadBearingAccepted) return false;
  if (g.loadBearingGap) return true;
  if (g.effective === 'off') return g.offClass === 'diverged-from-default';
  return NEEDS_LOOK.has(g.effective);
}

const ACRONYMS = { pr: 'PR', prs: 'PRs', ci: 'CI', llm: 'LLM', api: 'API', url: 'URL', id: 'ID', a2a: 'A2A', mcp: 'MCP', tcc: 'TCC', ssh: 'SSH', os: 'OS' };
/** A setting key as words: "greenPrAutoMerge" → "Green PR auto merge", "modelTierEscalation.dryRun" → "Model tier escalation dry run". */
export function humanKey(key) {
  const words = String(key || 'A safety check').replace(/^monitoring\./, '').replace(/\.enabled$/, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[._-]+/g, ' ').trim().split(/\s+/).filter(Boolean)
    .map((w) => ACRONYMS[w.toLowerCase()] || w.toLowerCase());
  const text = words.join(' ') || 'a safety check';
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A row title without the trailing dated incident tag ("… (2026-07-02 load-stall kill cascade)"); the detail sheet keeps the full text. */
export function guardTitle(text) {
  return String(text || '').replace(/\s*\(\s*\d{4}-\d{2}-\d{2}\b[^)]*\)\s*$/, '').trim() || String(text || '');
}

/** Which writes a row offers. Only this machine's rows can be written; peers never. */
export function guardActions(g, local) {
  if (!local || !g.loadBearing) return [];
  if (g.loadBearingAccepted) return ['stop-accepting'];
  if (g.loadBearingGap) return ['accept'];
  return [];
}

function guardRow(g, machine, local) {
  const look = needsLook(g);
  return {
    key: `${machine.id || 'self'}:${g.key}`,
    guardKey: g.key,
    main: g.criticalPath ? guardTitle(g.criticalPath) : humanKey(g.key),
    sub: [guardWord(g), machine.name].filter(Boolean).join(' · '),
    end: '',
    // warning-path: row
    tone: look ? 'attn' : g.loadBearingAccepted ? 'unknown' : undefined,
    local, machine: machine.name, where: machine.name || machine.here || 'the computer serving this dashboard', needsLook: look, record: g, actions: guardActions(g, local),
  };
}

/**
 * Every guard row, this machine first. `res` is GET /guards (optionally ?scope=pool).
 * Returns { ok, look, others, failed, multi, selfName, counts }.
 */
export function buildGuards(res, { pool: poolRows = null, now = Date.now() } = {}) {
  if (!res.ok) return { ok: false, reason: `Couldn't read the safety checks: ${res.reason}.` };
  const d = res.data || {};
  if (!Array.isArray(d.guards)) return { ok: false, reason: 'The safety checks answered without their list.' };
  const pool = d.pool && typeof d.pool === 'object' ? d.pool : null;
  const peers = pool && Array.isArray(pool.machines) ? pool.machines : [];
  const failed = pool && Array.isArray(pool.failed) ? [...pool.failed] : [];
  const multi = peers.length + failed.length > 0;
  const selfName = verifiedDisplayName(d.nickname, d.machineId) || (multi ? 'the computer serving this dashboard' : null);
  const rows = d.guards.filter((g) => g && g.key).map((g) => guardRow(g, { id: d.machineId || 'self', name: multi ? selfName : null, here: selfName }, true));
  for (const m of peers) {
    const name = verifiedDisplayName(m.nickname, m.machineId) || 'another machine';
    if (!Array.isArray(m.guards)) { failed.push({ machineId: m.machineId, nickname: name, reason: 'no list' }); continue; }
    for (const g of m.guards) if (g && g.key) rows.push(guardRow(g, { id: m.machineId, name }, false));
  }
  const look = rows.filter((r) => r.needsLook);
  const others = rows.filter((r) => !r.needsLook);
  const accepted = rows.filter((r) => r.record.loadBearingAccepted);
  return {
    ok: true, look, others, multi, selfName,
    failed: failed.map((f) => ({ key: `failed:${f.machineId}`, main: verifiedDisplayName(f.nickname, f.machineId) || verifiedDisplayName(poolMachine(poolRows, f.machineId)?.nickname, f.machineId) || 'Another machine', sub: `Can’t tell: ${GUARD_UNREACHED.has(f.reason) ? unreachableClause(poolMachine(poolRows, f.machineId), f, now) : FAILED_WORDS[f.reason] || String(f.reason || 'no answer').replace(/-/g, ' ')}`, tone: 'unknown' })),
    counts: { look: look.length, others: others.length, accepted: accepted.length, total: rows.length },
  };
}
// Out of reach: say for how long and whether anything is fixing it (CMT-1541).
const GUARD_UNREACHED = new Set(['offline', 'timeout', 'unreachable']);
const FAILED_WORDS = {
  'no-known-url': 'no address known for it', offline: 'it is offline', 'url-rejected': 'its address was refused',
  'route-missing': 'it needs an update to report', unauthorized: 'it refused the request', timeout: 'no answer in time',
  unreachable: 'it could not be reached', error: 'it answered with an error', 'no list': 'it answered without a list',
};

// ── Suggestions ───────────────────────────────────────────────────────────
export function buildSuggestions(res, now = Date.now()) {
  // A missing tracker (404) hides the section with no claim either way.
  if (!res.ok) return { ok: false, hidden: /\b404\b/.test(res.reason || ''), reason: `Couldn't read suggestions: ${res.reason}.` };
  const d = res.data || {};
  const opps = Array.isArray(d.activeOpportunities) ? d.activeOpportunities : [];
  const items = opps.filter((o) => o && o.type).map((o) => ({
    key: `opp:${o.type}`, type: o.type, kind: 'opportunity',
    text: o.reason || 'I may have earned a little more room.',
    evidence: o.evidence || '',
    how: o.type === 'profile-upgrade' && PROFILE_LABEL[o.suggested]
      ? `To allow this, move the profile to ${PROFILE_LABEL[o.suggested]}, or tell me in chat.`
      : 'To allow this, tell me in chat.',
  }));
  const rs = d.rubberStamp;
  if (rs && rs.detected && !(rs.dismissedUntil && Date.parse(rs.dismissedUntil) > now)) {
    const n = Number(rs.consecutiveFastApprovals) || 0;
    const secs = Number(rs.avgLatencyMs) > 0 ? Math.round(Number(rs.avgLatencyMs) / 1000) : null;
    items.push({
      key: 'rubber-stamp', kind: 'rubber-stamp',
      text: `You've approved my last ${n} ${n === 1 ? 'request' : 'requests'} quickly${secs !== null ? ` (about ${secs} s each)` : ''}. If that's on purpose, I can stop asking for these.`,
      evidence: '', how: '',
    });
  }
  return { ok: true, items };
}

// ── Features ──────────────────────────────────────────────────────────────
export const CATEGORY_LABEL = { safety: 'Safety & trust', communication: 'Communication', infrastructure: 'Infrastructure', intelligence: 'Intelligence' };
const CATEGORY_ORDER = ['safety', 'communication', 'infrastructure', 'intelligence'];
export const STATE_WORD = { enabled: 'On', disabled: 'Off', undiscovered: 'Not tried', aware: 'Seen', interested: 'Interested', deferred: 'Later', declined: 'Declined' };
const CONSENT_TIERS = new Set(['network', 'self-governing']);

// The server's honest state (GET /features* → `effective`, spec
// feature-transition-applies-action §2.3): what the switch says vs what the setting
// is vs what this process started with. The short word sits beside the row; the
// server's own sentence (`effective.summary`) is the one shown in full.
export const EFFECTIVE_WORD = {
  on: 'On', off: 'Off', 'on-after-restart': 'On after a restart', 'off-after-restart': 'Off after a restart',
  'recorded-only': 'Recorded, not applied', 'not-recorded': 'Setting on, switch off',
};
const NEEDS_NOTICE = new Set(['on-after-restart', 'off-after-restart', 'recorded-only', 'not-recorded']);
const READ_ONLY_FALLBACK = 'This switch is read-only in this version.';

function readEffective(e) {
  if (!e || typeof e !== 'object' || typeof e.status !== 'string') return null;
  return {
    status: e.status,
    summary: typeof e.summary === 'string' && e.summary ? e.summary : null,
    detail: typeof e.detail === 'string' && e.detail ? e.detail : null,
    recorded: e.recorded === true, configured: e.configured === true,
    lastAttempt: e.lastAttempt && typeof e.lastAttempt === 'object' ? e.lastAttempt : null,
  };
}

export function flattenFeature(f) {
  const def = (f && f.definition) || {};
  const st = (f && f.state) || {};
  const effective = readEffective(f && f.effective);
  const state = st.discoveryState || 'undiscovered';
  const switchable = def.switchable !== false;
  const readOnlyReason = switchable ? null : (def.honestyNote || (effective && effective.detail) || READ_ONLY_FALLBACK);
  // The short word: the server's honest status when it sent one; the discovery state only from an older server.
  const word = effective ? (EFFECTIVE_WORD[effective.status] || effective.status.replace(/-/g, ' ')) : (STATE_WORD[state] || state);
  return {
    id: def.id, name: verifiedDisplayName(def.name, def.id) || 'Unnamed feature', oneLiner: def.oneLiner || '', fullDescription: def.fullDescription || '',
    category: def.category || 'other', tier: def.consentTier || 'informational',
    dataImplications: Array.isArray(def.dataImplications) ? def.dataImplications : [],
    reversibilityNote: def.reversibilityNote || '',
    state,
    // `on` is the switch's own position (which action the switch offers); what is actually
    // in force is `effective` and the sentence below.
    on: switchable ? state === 'enabled' : !!(effective && effective.status === 'on'),
    effectiveOn: effective ? effective.status === 'on' : state === 'enabled',
    switchable, readOnlyReason, effective,
    stateWord: word,
    stateText: effective && effective.summary ? effective.summary : (STATE_WORD[state] || state),
    notice: !!(effective && NEEDS_NOTICE.has(effective.status)),
    validTransitions: Array.isArray(f && f.validTransitions) ? f.validTransitions : null,
  };
}

export function buildFeatures(res) {
  if (!res.ok) {
    if (/\b501\b/.test(res.reason || '')) return { ok: false, reason: 'Feature switches aren’t set up on this agent.' };
    return { ok: false, reason: `Couldn't read the features: ${res.reason}.` };
  }
  const list = res.data && Array.isArray(res.data.features) ? res.data.features : null;
  if (!list) return { ok: false, reason: 'The feature list answered without its features.' };
  const flat = list.map(flattenFeature).filter((f) => f.id);
  const cats = [...CATEGORY_ORDER, ...new Set(flat.map((f) => f.category).filter((c) => !CATEGORY_ORDER.includes(c)))];
  const groups = cats.map((c) => ({ id: c, label: CATEGORY_LABEL[c] || String(c).replace(/^./, (x) => x.toUpperCase()), features: flat.filter((f) => f.category === c) })).filter((g) => g.features.length);
  return { ok: true, groups, on: flat.filter((f) => f.effectiveOn).length, total: flat.length };
}

export function needsConsent(tier) { return CONSENT_TIERS.has(tier); }

/** The next step toward "enabled", from the server's own list. Null when there is none. */
export function nextStepToEnabled(valid) {
  if (!Array.isArray(valid)) return null;
  for (const s of ['enabled', 'interested', 'aware']) if (valid.includes(s)) return s;
  return null;
}

/** The consent record built from exactly the data implications the sheet showed. */
export function consentRecord(feature, now = Date.now()) {
  return {
    userId: 'default', featureId: feature.id, consentTier: feature.tier,
    dataImplications: feature.dataImplications, consentedAt: new Date(now).toISOString(), mechanism: 'explicit-written',
  };
}

function errText(e, status) {
  if (e && typeof e === 'object') return String(e.message || e.code || `The server answered ${status}.`);
  if (typeof e === 'string') return e;
  return `The server answered ${status}.`;
}

/**
 * A refused transition in one plain sentence. A read-only feature (409
 * FEATURE_NOT_SWITCHABLE) and an expired or invalid dashboard unlock (401
 * OPERATOR_PROOF_INVALID) are named as what they are, never as success.
 */
export function refusalText(r) {
  const e = r && r.data && r.data.error;
  const code = e && typeof e === 'object' ? e.code : null;
  const msg = e && typeof e === 'object' && typeof e.message === 'string' && e.message ? e.message : null;
  if (code === 'FEATURE_NOT_SWITCHABLE' || (r && r.status === 409 && !code)) return `This switch is read-only: ${msg || READ_ONLY_FALLBACK}`;
  if (code === 'OPERATOR_PROOF_INVALID' || (r && r.status === 401)) return msg || 'Your dashboard unlock has expired. Unlock with your PIN again and retry.';
  if (r && r.status === 0) return msg || 'The server could not be reached.';
  return errText(e, r ? r.status : 0);
}

/**
 * What a successful enable/disable transition actually did to the setting
 * (`apply` from POST /features/:id/transition). The switch recorded the choice;
 * only `applied` means the setting followed it.
 * Returns { applied, outcome, text } — `text` is the sentence to show.
 */
export function applyText(name, direction, data) {
  const on = direction === 'enable';
  const apply = data && data.apply && typeof data.apply === 'object' ? data.apply : null;
  const eff = readEffective(data && data.effective);
  const tail = eff && eff.summary ? ` ${eff.summary}` : '';
  if (!apply) {
    // An older server sends no `apply`: it recorded the choice and said nothing about the setting.
    return { applied: null, outcome: null, text: `${name} is recorded as ${on ? 'on' : 'off'}; the server did not say whether the setting changed.${tail}` };
  }
  const detail = apply.detail ? `: ${String(apply.detail).replace(/\.$/, '')}` : '';
  if (apply.outcome === 'applied') {
    // The setting followed; the server's sentence still says whether a restart is needed.
    return { applied: true, outcome: 'applied', text: eff && eff.summary ? `${name}: ${eff.summary}` : `${name} is ${on ? 'on' : 'off'}.` };
  }
  const how = apply.outcome === 'refused' ? 'was refused' : apply.outcome === 'failed' ? 'failed' : 'was not made';
  return { applied: false, outcome: apply.outcome, text: `${name} is recorded as ${on ? 'on' : 'off'}, but the setting change ${how}${detail}.${tail}` };
}

/**
 * Walk a feature to "enabled" one server step at a time.
 * deps: getInfo(id) → { ok, data } (GET /features/:id),
 *       transition(id, body) → { ok, status, data } (POST /features/:id/transition),
 *       confirmChallenge(feature) → Promise<boolean> (the operator confirms the activation),
 *       onStep?(state)
 * Resolves { ok, state, steps:[...], message, apply?, readOnly?, cancelled? }.
 * `ok` is true only when the setting itself followed the switch (or an older server
 * reported no apply result at all).
 */
export async function walkToEnabled(feature, deps, maxSteps = 6) {
  const steps = [];
  if (feature && feature.switchable === false) return { ok: false, readOnly: true, state: feature.state, steps, message: `This switch is read-only: ${feature.readOnlyReason || READ_ONLY_FALLBACK}` };
  for (let i = 0; i < maxSteps; i++) {
    const info = await deps.getInfo(feature.id);
    if (!info.ok) return { ok: false, steps, message: `Couldn't read the feature: ${info.reason}.` };
    const f = flattenFeature(info.data);
    if (!f.switchable) return { ok: false, readOnly: true, state: f.state, steps, message: `This switch is read-only: ${f.readOnlyReason}` };
    if (f.state === 'enabled') {
      // Already recorded on: say what is actually in force rather than "On.".
      if (f.effective && f.effective.status === 'recorded-only') return { ok: false, state: 'enabled', steps, message: f.effective.summary || 'Recorded as on, but the setting is still off.' };
      return { ok: true, state: 'enabled', steps, message: f.effective && f.effective.summary ? f.effective.summary : 'On.' };
    }
    const next = nextStepToEnabled(f.validTransitions);
    if (!next) return { ok: false, state: f.state, steps, message: `It can't be turned on from “${STATE_WORD[f.state] || f.state}”.` };
    const body = { to: next, trigger: 'explicit-ask', context: 'Turned on from the console' };
    if (next === 'enabled' && needsConsent(feature.tier)) body.consentRecord = consentRecord(feature);
    let r = await deps.transition(feature.id, body);
    const err = r.data && r.data.error;
    if (!r.ok && err && err.code === 'ACTIVATION_CHALLENGE_REQUIRED') {
      const challenge = err.details && err.details.challenge;
      if (!challenge) return { ok: false, state: f.state, steps, message: 'The server asked for a confirmation but sent no challenge.' };
      const yes = await deps.confirmChallenge(feature);
      if (!yes) return { ok: false, state: f.state, steps, message: 'Not turned on. Nothing changed after the last step.', cancelled: true };
      r = await deps.transition(feature.id, { ...body, consentRecord: consentRecord(feature), activationChallenge: challenge });
    }
    if (!r.ok) {
      const code = r.data && r.data.error && r.data.error.code;
      return { ok: false, state: f.state, steps, message: refusalText(r), readOnly: code === 'FEATURE_NOT_SWITCHABLE' || undefined, proofInvalid: code === 'OPERATOR_PROOF_INVALID' || r.status === 401 || undefined };
    }
    steps.push(next);
    if (deps.onStep) deps.onStep(next);
    if (next === 'enabled') {
      const a = applyText(verifiedDisplayName(feature.name, feature.id) || 'the feature', 'enable', r.data);
      return { ok: a.applied !== false, state: 'enabled', steps, message: a.text, apply: (r.data && r.data.apply) || null };
    }
  }
  return { ok: false, steps, message: 'It took more steps than expected; stopped to be safe.' };
}

/** Turn off: one step, only when the server lists it. */
export function canTurnOff(f) { if (f.switchable === false) return false; return Array.isArray(f.validTransitions) ? f.validTransitions.includes('disabled') : f.state === 'enabled'; }

/** Undo of a turn-off is offered only where re-enabling needs no fresh consent. */
export function canUndoOff(f) { return !needsConsent(f.tier); }

/** The page's arrival facts. */
export function facts({ profile, guards, features, suggestions }) {
  const out = [];
  if (profile && profile.ok) out.push({ n: PROFILE_LABEL[profile.profile], label: 'profile' });
  // warning-path: inline
  if (guards && guards.ok && guards.counts.look) out.push({ n: guards.counts.look, label: guards.counts.look === 1 ? 'check needs a look' : 'checks need a look', tone: 'attn', href: '#/settings/allowed?s=guards' });
  if (features && features.ok) out.push({ n: `${features.on} of ${features.total}`, label: 'features on', href: '#/settings/allowed?s=features' });
  if (suggestions && suggestions.ok && suggestions.items.length) out.push({ n: suggestions.items.length, label: suggestions.items.length === 1 ? 'suggestion' : 'suggestions' });
  return out;
}
