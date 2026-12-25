// What thinking costs (docs/specs/console-features/capacity.md: Spend + Tokens +
// LLM activity + Routing map). READ-ONLY: freeze, limits, arming and the money-layer
// switch stay in the legacy Spend tab until their native sheets ship. Every value
// reaches the DOM through textContent; the model (costs-model.js) decides everything.

import { buildCostsPage, buildConversations, WINDOWS, DEFAULT_WINDOW, GRAINS, windowParams, spendQuery, committedLine, basisWord, fmtTokens, fmtUsd, modelWord, doorWord, spendingNeed } from './costs-model.js';
import { el, setKids, pageHead, section, sheet, story, details, note, cantTell, firstPaint, markNeed } from './ui.js';
import { legacyHref } from './nav-model.js';
import { sessionLabel } from './home-model.js';
import { buildUsageSection, grainFor, drillQuery, ledgerOff } from './usage-model.js';
import { usageSection } from './usage.js';
import { fleetUsageSection } from './fleet-usage.js';
import { topicNameMap } from './topic-names.js';
import { verifiedDisplayName } from './display-identity.js';

const EYEBROW = 'Capacity · What thinking costs';
const COST_KEYS = ['door', 'modelId', 'doorClass', 'priceBasis', 'costBasis', 'tokensIn', 'tokensOut', 'tokensCached', 'grossUsd', 'subsidyUsd', 'netUsd', 'committedUsd', 'providerReportedUsd', 'providerDriftPct', 'unpricedTokensIn', 'unpricedTokensOut', 'priceStale', 'notLiveYet'];
const CAP_KEYS = ['keyRef', 'provider', 'door', 'lifetimeCapUsd', 'dailyCapUsd', 'committedLifetimeUsd', 'committedDayUsd', 'frozen', 'goLiveState', 'meteredLeaseHolder'];
const CHECK_KEYS = ['feature', 'calls', 'realCalls', 'fired', 'noop', 'unclassified', 'shed', 'errors', 'tokensIn', 'tokensOut', 'tokensCached', 'p50LatencyMs', 'p95LatencyMs', 'frameworks', 'models'];
const SESSION_KEYS = ['sessionId', 'projectPath', 'model', 'totalTokens', 'eventCount', 'firstTs', 'lastTs'];

// One time control for the whole page, and the grain under "More detail"; both kept across refreshes.
// The usage section's split and drill path are kept across refreshes too.
const view = { window: DEFAULT_WINDOW, grain: 'day', usage: { split: 'model', path: [] } };

export async function renderCosts(main, ctx) {
  const { get } = ctx;
  firstPaint(main, el('section', { class: 'hero page-hero' }, el('div', { class: 'eyebrow', text: EYEBROW }), el('h1', { class: 'page-title skeleton', text: 'Loading what thinking costs' })));
  const w = windowParams(view.window);
  const [spend, caps, status, metrics, insights, tokens, claude, codex, chains, sessions] = await Promise.all([
    get(`/routing-spend/summary?${spendQuery(view.grain, w.sinceHours)}`), get('/routing-spend/caps'), get('/routing-spend/enable-status'),
    get(`/metrics/features?sinceHours=${w.sinceHours}`), get('/insights/llm-activity'),
    get(`/tokens/summary?since=${w.sinceMs}`), get(`/tokens/sessions?since=${w.sinceMs}&limit=20`), get(`/tokens/codex-sessions?since=${w.sinceMs}&limit=20`),
    get('/intelligence/routing/chains'), get('/sessions'),
  ]);
  // Unified usage ledger (docs/specs/unified-usage-ledger.md, Slice 5). A 503 (switched off on
  // this agent) hides the section entirely; the reads above are unchanged.
  const uSince = Math.floor(w.sinceMs);
  const uGrain = grainFor(w.key);
  const [usageSummaryRes, fleetStatus] = await Promise.all([
    get(`/usage/summary?since=${uSince}&grain=${uGrain}`), get('/usage/fleet/status'),
  ]);
  let usageModel = { off: true };
  if (!ledgerOff(usageSummaryRes)) {
    const [uSeries, uTree, uTopic, uJob, uFeature, uCoverage, uTopics, uPool] = await Promise.all([
      get(`/usage/series?since=${uSince}&grain=${uGrain}&split=${view.usage.split}`),
      get(drillQuery(view.usage.path, uSince)),
      get(`/usage/top?dim=topic&limit=8&since=${uSince}`), get(`/usage/top?dim=job&limit=8&since=${uSince}`), get(`/usage/top?dim=feature&limit=8&since=${uSince}`),
      get('/usage/coverage'), get('/telegram/topics?scope=pool'), get('/pool'),
    ]);
    const topicNames = topicNameMap(uTopics);
    // Machines by nickname, never by id (an unnamed one reads as plain words).
    const machineNames = {};
    if (uPool && uPool.ok && Array.isArray(uPool.data?.machines)) for (const m of uPool.data.machines) if (m && typeof m.machineId === 'string') machineNames[m.machineId] = verifiedDisplayName(m.nickname, m.machineId);
    usageModel = buildUsageSection(
      { summary: usageSummaryRes, series: uSeries, tree: uTree, topTopic: uTopic, topJob: uJob, topFeature: uFeature, coverage: uCoverage },
      { split: view.usage.split, phrase: w.phrase, path: view.usage.path, namesOf: (k) => topicNames[k] || 'A conversation whose name isn’t known yet',
        machineName: (id) => machineNames[id] || 'A machine with no name yet' },
    );
  }
  // Conversation names: the session list carries each live session's Claude conversation id.
  const names = {};
  if (sessions.ok && Array.isArray(sessions.data && sessions.data.sessions)) for (const s of sessions.data.sessions) if (s && s.claudeSessionId) names[s.claudeSessionId] = sessionLabel(s);
  const page = buildCostsPage({ spend, caps, status, metrics, insights, tokens, claude, codex, chains, names }, Date.now(), { window: view.window });
  const repaint = () => renderCosts(main, ctx);
  // The idle list is long and slow to answer, so it is read when somebody opens it, never with the page.
  const idle = {
    state: idleStates.get(main.querySelector('#sec-idle-rows')) || { open: false, asked: null, answer: null, readAt: 0, draw: null },
    read: () => get('/tokens/orphans?idleMs=1800000'),
    model: (orphans, readAt) => buildConversations(tokens, w.phrase, { orphans, names }, readAt).idle,
  };

  const chipRow = (items, current, pick, label) => el('div', { class: 'filter-chips', role: 'group', 'aria-label': label }, items.map((c) => el('button', {
    class: 'fchip', type: 'button', 'aria-pressed': c.key === current ? 'true' : 'false', 'data-focus-key': `${label}:${c.key}`, onclick: () => { if (c.key !== current) { pick(c.key); repaint(); } },
  }, el('span', { text: c.label }))));
  const timeControl = chipRow(Object.entries(WINDOWS).map(([key, v]) => ({ key, label: v.label })), page.window.key, (k) => { view.window = k; }, 'Time window');
  const routingLink = el('button', { class: 'link-btn head-link', type: 'button', text: 'Model routing & fallbacks ›', onclick: () => openRouting(page.routing, page.checks) });
  // The one time control sits directly under the headline, before the facts.
  const hero = pageHead({ eyebrow: EYEBROW, headline: page.headline, sub: page.sub, tone: page.tone, facts: page.facts });
  timeControl.classList.add('time-control');
  hero.insertBefore(timeControl, hero.querySelector('.facts'));

  const spending = spendingNeed(status);
  setKids(main, el('div', { class: 'costs-page' },
    hero,
    spending ? markNeed(el('div', { class: 'need-card' }, el('span', { class: 'need-title', text: spending.title }), el('span', { class: 'need-sub', text: spending.why }),
      el('a', { class: 'btn-primary btn-inline', href: legacyHref('spend'), text: 'Open the spending controls' })), 'spending') : null,
    el('div', { class: 'page-controls' }, routingLink),
    usageSection(usageModel, { get, sinceMs: uSince, state: view.usage, repaint }),
    fleetStatus?.ok && fleetStatus.data?.enabled === true ? fleetUsageSection() : null,
    el('div', { class: 'page-sections' },
      recordedSection(page, repaint),
      checksSection(page.checks),
      conversationsSection(page.conversations, idle),
      controlsSection(page.limits),
    ),
    el('p', { class: 'foot-note' }, el('a', { href: legacyHref('spend'), text: 'Freeze, limits and the spending switch are in the legacy Spend tab' }), document.createTextNode(' · '), el('a', { href: legacyHref('tokens'), text: 'tokens' }), document.createTextNode(' · '), el('a', { href: legacyHref('llm-activity'), text: 'LLM activity' })),
  ));
}

function head(title, source) {
  return el('div', { class: 'list-head' }, el('h2', { class: 'eyebrow', text: title }), source ? el('span', { class: 'list-source', text: source }) : null);
}
function block(title, ...kids) { return el('section', { class: 'sheet-block' }, el('h3', { class: 'eyebrow', text: title }), ...kids); }

// ── 1. Recorded cost + paid routes (committed) ─────────────────────────────
function recordedSection(page, repaint) {
  const r = page.recorded;
  const L = page.limits;
  const wrap = el('section', { class: 'list-section', id: 'sec-recorded' }, head('Recorded cost', 'this machine’s ledger'));
  if (r.state !== 'ok') wrap.append(note(r.reason));
  else {
    wrap.append(el('p', { class: 'card-line', text: r.rows.length ? `${fmtUsd(r.netUsd)} pay-per-use across ${r.rows.length} ${r.rows.length === 1 ? 'model' : 'models'}${r.unpricedTokens ? `; ${fmtTokens(r.unpricedTokens)} tokens could not be priced` : ''}.` : 'Nothing recorded in this window.' }));
    if (r.rows.length) wrap.append(rowsOf(r.rows, (row) => openCost(row)));
    if (r.amortized !== null) wrap.append(note(`Declared subscriptions amortize to ${fmtUsd(r.amortized)} over this window (reporting only, never cap-enforced).`));
    const grainChips = el('div', { class: 'filter-chips', role: 'group', 'aria-label': 'Grain' }, GRAINS.map((g) => el('button', { class: 'fchip', type: 'button', 'aria-pressed': g.key === view.grain ? 'true' : 'false', 'data-focus-key': `grain:${g.key}`, onclick: () => { if (g.key !== view.grain) { view.grain = g.key; repaint(); } } }, el('span', { text: g.label }))));
    const more = el('details', { class: 'raw more-detail' }, el('summary', { text: 'More detail' }),
      el('p', { class: 'card-line', text: 'How the ledger is grouped. By hour and by day follow the time window above; by month and all time cover every retained day.' }), grainChips,
      r.horizonNote ? el('p', { class: 'card-note', text: r.horizonNote }) : null,
      el('p', { class: 'card-note', text: `Source: ${r.source || 'the feature-metrics ledger'}${r.lastReconcileAt ? `, reconciled ${new Date(r.lastReconcileAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : ''}${r.rollupMaintained ? '' : ' · rollup not maintained'}. Reporting figures are recomputed at current prices; the committed figures are what a limit enforces.` }));
    wrap.append(more);
  }
  // Paid routes: committed limits and committed spend, visibly apart from the reporting rows.
  const paid = el('section', { class: 'list-section committed', id: 'sec-paid' }, head('Paid routes', 'committed limits'));
  if (L.caps.state !== 'ok') paid.append(note(L.caps.reason));
  else {
    paid.append(el('p', { class: 'card-line', text: L.routesSentence }));
    if (L.caps.storeError) paid.append(note(`The limits store could not be read: ${L.caps.storeError}`));
    if (L.caps.rows.length) paid.append(rowsOf(L.caps.rows, (row) => sheet({ title: row.main }, story([{ label: 'Status', text: row.word }, { label: 'Committed', text: committedLine(row.record) }, row.record.meteredLeaseHolder ? { label: 'Held by', text: row.record.meteredLeaseHolder } : null].filter(Boolean)), note('Committed figures are booked at the time of use and are what the limit enforces; they are not the reporting rows above.'), details(row.record, CAP_KEYS))));
  }
  return el('div', { class: 'way-group' }, wrap, paid);
}

function rowsOf(rows, onRow) {
  return el('div', { class: 'rows list-rows' }, rows.map((r) => {
    const b = el('button', { class: 'row', type: 'button', 'data-focus-key': r.key },
      el('span', { class: r.tone === 'bad' ? 'dot bad' : r.tone === 'attn' ? 'dot attn' : r.tone === 'unknown' ? 'dot unknown' : 'dot' }),
      el('span', { class: 'row-main' }, el('span', { class: 'row-title', text: r.main }), r.sub ? el('span', { class: 'row-sub', text: r.sub }) : null),
      el('span', { class: 'row-end' }, document.createTextNode(r.end || ''), el('span', { class: 'chev', 'aria-hidden': 'true', text: '›' })));
    b.addEventListener('click', () => onRow(r));
    return b;
  }));
}

function openCost(row) {
  const r = row.record;
  const how = row.basis === 'unpriced' ? 'No price is on file for this model on this route, so its tokens are counted but not priced.'
    : row.basis === 'subscription' ? 'Covered by a subscription: it is not billed per token, so it is recorded as $0.'
      : row.basis === 'provider-reported' ? 'The provider reported this amount; it replaces the token-based estimate.'
        : 'Estimated from the token counts and the reviewed price list, at the price in force for each day.';
  const lines = [
    { label: 'Model', text: modelWord(r.modelId) }, { label: 'Reached through', text: doorWord(r.door) },
    { label: 'Cost', text: row.basis === 'unpriced' ? 'unpriced' : `${fmtUsd(row.usd)} (${basisWord(r)})` }, { label: 'How it was worked out', text: how },
    { label: 'Tokens', text: `${fmtTokens(r.tokensIn)} in · ${fmtTokens(r.tokensOut)} out${r.tokensCached ? ` · ${fmtTokens(r.tokensCached)} from cache` : ''}` },
    row.unpriced && row.basis !== 'unpriced' ? { label: 'Unpriced', text: `${fmtTokens(row.unpriced)} tokens had no price` } : null,
    r.priceStale ? { label: 'Price', text: 'may be out of date — the newest price on file is older than its freshness limit' } : null,
    typeof r.providerDriftPct === 'number' ? { label: 'Provider drift', text: `${r.providerDriftPct > 0 ? '+' : ''}${r.providerDriftPct}% against the estimate` } : null,
    r.amortizationDerivation ? { label: 'Subscription', text: r.amortizationDerivation } : null,
  ].filter(Boolean);
  sheet({ title: row.main }, story(lines), details(r, COST_KEYS));
}

// ── 2. Background checks ───────────────────────────────────────────────────
function checksSection(c) {
  const wrap = el('section', { class: 'list-section', id: 'sec-checks' }, head('Background checks', 'AI calls on this machine'));
  if (c.state !== 'ok') { wrap.append(note(c.reason)); return wrap; }
  wrap.append(el('p', { class: 'card-line', text: c.sentence }));
  if (c.insight.state === 'ok') wrap.append(el('p', { class: 'insight-line' }, el('span', { text: c.insight.text }), el('span', { class: 'insight-stamp', text: c.insight.stamp })));
  else if (c.insight.state === 'paused') wrap.append(el('p', { class: 'card-note', text: c.insight.text }));
  if (!c.rows.length) return wrap;
  const body = el('div', { class: 'rows list-rows' });
  const limit = 5;
  let shown = 0;
  const more = el('button', { class: 'link-btn show-more', type: 'button' });
  const renderMore = () => {
    for (const r of c.rows.slice(shown, shown + limit)) body.insertBefore(checkRowEl(r, c.note), more);
    shown = Math.min(c.rows.length, shown + limit);
    more.hidden = shown >= c.rows.length;
    more.textContent = `Show ${Math.min(limit, c.rows.length - shown)} more`;
  };
  more.addEventListener('click', renderMore);
  body.append(more);
  renderMore();
  wrap.append(body, el('p', { class: 'card-note', text: c.note }));
  return wrap;
}

function checkRowEl(r, costNote) {
  const total = r.segments.reduce((a, [, n]) => a + n, 0) || 1;
  const bar = el('span', { class: 'meter check-bar', role: 'img', 'aria-label': `${r.fired} acted, ${r.noop} found nothing, ${r.shed} skipped, ${r.errors} failed` });
  for (const [kind, n] of r.segments) { const s = el('span', { class: `m-${kind}` }); s.style.width = `${(n / total) * 100}%`; bar.append(s); }
  const b = el('button', { class: 'row check-row', type: 'button', 'data-focus-key': r.key },
    el('span', { class: r.tone === 'bad' ? 'dot bad' : r.tone === 'unknown' ? 'dot unknown' : 'dot' }),
    el('span', { class: 'row-main' }, el('span', { class: 'row-title', text: r.main }), bar, el('span', { class: 'row-sub', text: r.sub })),
    el('span', { class: 'row-end' }, document.createTextNode(r.end), el('span', { class: 'chev', 'aria-hidden': 'true', text: '›' })));
  b.addEventListener('click', () => {
    const lines = [
      { label: 'Calls', text: `${r.real} real · ${r.fired} acted · ${r.noop} found nothing${r.unclassified ? ` · ${r.unclassified} unclassified` : ''}` },
      { label: 'Skipped', text: r.shed ? `${r.shed} (${Math.round(r.skipShare * 100)}% of all attempts) to save limits` : 'none' },
      { label: 'Failed', text: String(r.errors) }, { label: 'Tokens', text: r.tokens ? fmtTokens(r.tokens) : 'none recorded' },
      { label: 'Latency', text: r.latency.p50 || r.latency.p95 ? `typical ${Math.round(r.latency.p50)} ms · slowest 5% over ${Math.round(r.latency.p95)} ms` : 'not recorded' },
    ];
    const body = [story(lines)];
    if (r.byModel.length) body.push(block('By model', el('div', { class: 'rows' }, r.byModel.map((m) => el('div', { class: 'row' }, el('span', { class: m.errors ? 'dot bad' : 'dot' }), el('span', { class: 'row-main' }, el('span', { class: 'row-title', text: `${m.model} · ${m.framework}` }), el('span', { class: 'row-sub', text: `${m.calls} calls${m.errors ? ` · ${m.errors} failed` : ''}` })), el('span', { class: 'row-end', text: m.tokens ? `${fmtTokens(m.tokens)} tokens` : '' }))))));
    body.push(note(costNote), details(r.record, CHECK_KEYS));
    sheet({ title: r.main }, ...body);
  });
  return b;
}

// ── 3. Your conversations ──────────────────────────────────────────────────
function conversationsSection(c, idle) {
  const wrap = el('section', { class: 'list-section', id: 'sec-conversations' }, head('Your conversations', 'transcripts on this machine'));
  if (c.state !== 'ok') { wrap.append(note(c.reason)); return wrap; }
  const openSession = (row) => sheet({ title: row.main }, story([{ label: 'Tokens', text: row.end }, row.type === 'codex' ? { label: 'Counted as', text: 'this session’s whole-life total, because a Codex session reports one running total' } : { label: 'Counted as', text: 'the events inside the selected window' }, row.record.projectPath ? { label: 'Project', text: String(row.record.projectPath) } : null].filter(Boolean)), details(row.record, SESSION_KEYS));
  const claude = el('div', { class: 'conv-group', 'data-kind': 'claude' }, el('p', { class: 'conv-line', text: c.claude.line }));
  if (c.claude.listReason) claude.append(note(c.claude.listReason));
  else if (c.claude.rows.length) claude.append(section({ id: 'claude-rows', title: 'Heaviest Claude conversations', rows: c.claude.rows, limit: 5, onRow: openSession }));
  wrap.append(claude);
  if (c.codex) {
    const codex = el('div', { class: 'conv-group', 'data-kind': 'codex' }, el('p', { class: 'conv-line', text: c.codex.line }));
    if (c.codex.listReason) codex.append(note(c.codex.listReason));
    else if (c.codex.rows.length) codex.append(section({ id: 'codex-rows', title: 'Heaviest Codex conversations (lifetime totals)', rows: c.codex.rows, limit: 5, onRow: openSession }));
    wrap.append(codex);
  }
  wrap.append(el('p', { class: 'card-note', text: c.note }));
  wrap.append(idleSection(idle, openSession));
  if (c.newestEvent) wrap.append(el('p', { class: 'card-age', text: c.newestEvent }));
  return wrap;
}

// What the open idle list holds, kept with its place on the page: a refresh finds it there and
// draws the same answer again without asking. Another page or signing out clears the page, and it with it.
const idleStates = new WeakMap();

/** One request per opening. Closing drops the answer; the next opening asks again. */
function idleSection({ state, read, model }, onRow) {
  const count = el('span', { class: 'list-count' });
  const headBtn = el('button', { class: 'list-head', type: 'button' }, el('h2', { class: 'eyebrow', text: 'Idle for 30 min or more' }), count, el('span', { class: 'chev', 'aria-hidden': 'true', text: '›' }));
  const body = el('div');
  const wrap = el('section', { class: 'list-section', id: 'sec-idle-rows' }, headBtn, body);
  const ask = () => {
    const mine = {};
    Object.assign(state, { asked: mine, answer: null });
    state.draw();
    read().then((answer) => {
      if (state.asked !== mine) return; // closed, or asked again, in the meantime
      Object.assign(state, { answer, readAt: Date.now() });
      state.draw();
    });
  };
  state.draw = () => {
    headBtn.setAttribute('aria-expanded', state.open ? 'true' : 'false');
    body.hidden = !state.open;
    count.hidden = true;
    if (!state.open) { body.replaceChildren(); return; }
    if (!state.answer) { body.replaceChildren(el('p', { class: 'card-line', role: 'status', text: 'Loading…' })); return; }
    const list = model(state.answer, state.readAt);
    const readAt = el('p', { class: 'card-age', text: `Read at ${new Date(state.readAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. Close and open the list to read it again.` });
    if (list.count === null) {
      body.replaceChildren(note(state.answer.ok ? 'The idle list answered without its conversations.' : list.reason),
        el('button', { class: 'btn-quiet', type: 'button', text: 'Retry', onclick: () => { ask(); headBtn.focus(); } }));
      return;
    }
    count.hidden = false;
    count.textContent = String(list.count);
    body.replaceChildren(readAt, section({ id: 'idle-list', title: '', rows: list.rows, limit: 5, onRow, empty: 'No conversation has been idle that long.' }).querySelector('.list-rows'));
  };
  headBtn.addEventListener('click', () => {
    state.open = !state.open;
    if (state.open) ask(); else { Object.assign(state, { asked: null, answer: null }); state.draw(); }
  });
  idleStates.set(wrap, state);
  state.draw();
  return wrap;
}

// ── 4. Spending controls (collapsed; read-only — actions live in the legacy tab) ──
function controlsSection(L) {
  const needsYou = L.controls.state === 'ok' && (L.controls.anyKeyFrozen || L.controls.word === 'waiting' || L.controls.word === 'failing');
  const wrap = el('section', { class: 'list-section', id: 'sec-controls' });
  const headBtn = el('button', { class: 'list-head', type: 'button', 'aria-expanded': needsYou ? 'true' : 'false' }, el('h2', { class: 'eyebrow', text: 'Spending controls' }), el('span', { class: 'list-source', text: L.controls.state === 'ok' ? L.controls.word : 'read-only here' }), el('span', { class: 'chev', 'aria-hidden': 'true', text: '›' }));
  const body = el('div', { class: 'list-rows controls-body', hidden: !needsYou });
  if (L.controls.state !== 'ok') body.append(note(L.controls.reason));
  else {
    body.append(el('p', { class: 'card-line', text: L.controls.sentence }));
    if (L.controls.configEnabled) body.append(el('p', { class: 'card-note', text: 'The layer is turned on through the config file, so turning it off from the switch would not stop spending; Freeze is what stops it.' }));
  }
  body.append(el('p', { class: 'card-line' }, document.createTextNode('Freeze, limit changes, opening a route and the on/off switch are not built here yet. '), el('a', { href: legacyHref('spend'), text: 'Do this in the classic dashboard ↗' })));
  headBtn.addEventListener('click', () => { body.hidden = !body.hidden; headBtn.setAttribute('aria-expanded', body.hidden ? 'false' : 'true'); });
  wrap.append(headBtn, body);
  return wrap;
}

// ── Which model does what (sheet) ──────────────────────────────────────────
function openRouting(routing, checks) {
  const body = [];
  if (routing.state !== 'ok') body.push(note(routing.reason));
  else {
    body.push(el('p', { class: 'card-line', text: routing.sentence }));
    const laneEl = (l) => {
      const chain = l.positions.flatMap((p, i) => [
        i ? el('span', { class: 'lane-arrow', 'aria-hidden': 'true', text: '→' }) : null,
        el('span', { class: `lane-pos${p.paid ? ' paid' : ''}`, text: p.word }, p.paid ? el('span', { class: 'lane-tag', text: p.notYet ? 'pay-per-use · not open' : 'pay-per-use' }) : null),
      ]);
      return el('div', { class: 'lane' }, el('span', { class: 'lane-name', text: l.label }), el('span', { class: 'lane-chain' }, chain));
    };
    body.push(block('Lanes', el('div', { class: 'lanes' }, routing.lanes.map(laneEl))));
    if (routing.jobs.length) {
      const d = el('details', { class: 'raw' }, el('summary', { text: `${routing.jobs.length} background jobs and their lanes` }));
      d.append(el('dl', { class: 'raw-fields' }, routing.jobs.flatMap((j) => [el('dt', { text: j.component }), el('dd', { text: `${j.lane}${j.framework ? ` · currently ${j.framework}` : ''}` })])));
      body.push(d);
    }
  }
  if (checks.state === 'ok' && checks.usedLately.length) body.push(block('Models used by background checks lately', el('p', { class: 'card-line', text: checks.usedLately.slice(0, 5).map((m) => `${m.model} ${m.pct}%`).join(', ') }), note('All background checks together: the ledger cannot say which lane a call belonged to, so this is not shown per lane.')));
  body.push(note('Routing is changed in the agent’s settings, not here. The time window above does not apply to this sheet.'));
  sheet({ title: 'Which model does what' }, ...body);
}
