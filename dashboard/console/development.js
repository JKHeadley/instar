// Development page (docs/specs/console-features/under-the-hood.md: Shipping ←
// pr-pipeline, Feedback ← feedback-drain, Pace ← throughput, and "The two combined
// pages"). Maintainer-only by VISIBILITY (the Work tile shows only in maintainer
// mode); every write here keeps its server gate. The one thing that needs the
// operator — a pending Feedback approval or a Shipping needs-you row — sits directly
// under the headline, before any chart or healthy list. Feedback approvals and plan
// commits take the PIN in that one request's body (adapter c: typed in the shared PIN
// sheet, sent once, cleared); hold / test now / stop auto-merging are bearer-only
// with a confirmation sheet; turning auto-merge back on asks for the PIN because the
// server requires it. Every value reaches the DOM through textContent.

import {
  buildShipping, buildPace, buildFeedback, developmentHeadline, stoppedLead, foldFromHash, maintainerMode, authorityCard, consumerPromotionSummary, holdWords, verifyWords, rollbackWords,
  readinessAuthorityRequest, triageAuthorityRequest, commitRequest, authorityResultWords, commitResultWords, newDecisionRef, PACE_METRICS, DEV_TOOLS_KEY,
  borrowedSummary, receiptView,
} from './development-model.js';
import { el, setKids, pageHead, section, sheet, closeSheet, closeSheetOf, story, details, note, cantTell, askPin, firstPaint, arrivalScroll, markNeed, askLink } from './ui.js';
import { sendPageAct, PAGE_SIGN_IN } from './owner-send.js';
import { legacyHref } from './nav-model.js';

const EYEBROW = 'Work · Development';
const TIMEOUT_MS = 5000;
const PROBE_FRESH_MS = 5 * 60000;
// The open fold, a link's section still to scroll to, the Pace controls and any limits the operator typed, kept across refreshes (F9: a poll never rebuilds typed input).
const view = { open: null, scrollTo: null, days: 14, person: 'team', metric: 'merges', day: null, envelope: { readiness: null, triage: null } };
let last = null;
let paceRun = 0; // moves with every newer Pace choice or answer; an older read never writes the figures
let paceOpen = 0; // the choice whose read has not ended; a refresh waits for it, so its time limit is reached
let probe = null; // { at, promise } — the maintainer-mode reads, once per page load

function bearer() { try { return localStorage.getItem('instar_token') || ''; } catch { return ''; } }

/** A read that keeps the status and the server's error code: a 503 body says WHY (github-auth-unavailable vs not-configured). */
async function read(path, timeoutMs = TIMEOUT_MS) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(path, { headers: { Authorization: `Bearer ${bearer()}` }, signal: ctl.signal, cache: 'no-store' });
    const data = await r.json().catch(() => null);
    const code = data && typeof data.error === 'string' ? data.error : null;
    if (r.ok) return data === null ? { ok: false, status: r.status, reason: 'the answer was not readable', data: null, code } : { ok: true, status: r.status, data, code };
    return { ok: false, status: r.status, data, code, reason: r.status === 503 ? 'switched off on this agent' : r.status === 401 || r.status === 403 ? 'not signed in' : `the server answered ${r.status}` };
  } catch (e) {
    return { ok: false, status: 0, data: null, code: null, reason: e && e.name === 'AbortError' ? `no answer within ${Math.round(timeoutMs / 1000)} seconds` : 'the server could not be reached' };
  } finally { clearTimeout(t); }
}
/** A write with the bearer token and the feedback routes' intent header; keeps the status and body. */
async function send(path, body) {
  try {
    const r = await fetch(path, { method: 'POST', headers: { Authorization: `Bearer ${bearer()}`, 'Content-Type': 'application/json', 'X-Instar-Request': '1' }, body: JSON.stringify(body || {}), cache: 'no-store' });
    const data = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, data };
  } catch { return { ok: false, status: 0, data: { error: 'The server could not be reached.' } }; }
}

// ── maintainer mode: the Work tile and the Settings switch (visibility only) ──
function devToolsOverride() { try { return localStorage.getItem(DEV_TOOLS_KEY) === '1' ? 'on' : null; } catch { return null; } }
function probeMaintainer(get) {
  if (probe && Date.now() - probe.at < PROBE_FRESH_MS) return probe.promise;
  probe = { at: Date.now(), promise: Promise.all([get('/local-verify'), get('/green-pr-automerge')]).then(([localVerify, greenPr]) => ({ localVerify, greenPr })) };
  return probe.promise;
}

/** Nodes a group page adds: the Development tile (Work, maintainer mode only) and the developer-tools switch (Settings). */
export function groupExtras(g, { get }) {
  if (g.id === 'work') {
    const a = el('a', { class: 'tile', href: '#/work/development' },
      el('span', { class: 't-icon', icon: 'wrench' }),
      el('span', {}, el('span', { class: 't-name', text: 'Development' }), el('span', { class: 't-desc', text: 'Shipping, feedback and pace: pull requests on their way, the feedback factory’s approvals, and how fast work merges.' })));
    const host = el('div', { class: 'tiles tiles-dev', hidden: true }, a);
    if (devToolsOverride() === 'on') host.hidden = false;
    else probeMaintainer(get).then((r) => { host.hidden = !maintainerMode(r, devToolsOverride()).visible; });
    return [host];
  }
  if (g.id === 'settings') {
    const detected = el('p', { class: 'card-line', text: 'Checking whether this is a development agent…' });
    const box = el('input', { type: 'checkbox', 'aria-label': 'Show developer tools' });
    box.checked = devToolsOverride() === 'on';
    box.addEventListener('change', () => { try { if (box.checked) localStorage.setItem(DEV_TOOLS_KEY, '1'); else localStorage.removeItem(DEV_TOOLS_KEY); } catch { /* storage blocked */ } });
    probeMaintainer(get).then((r) => {
      const m = maintainerMode(r, null);
      detected.textContent = m.detected === 'yes' ? `This looks like a development agent: ${m.basis}. The Development tile is shown in Work.`
        : m.detected === 'no' ? `Not a development agent: ${m.basis}. The Development tile is hidden unless you switch it on here.`
          : `Couldn’t tell whether this is a development agent (${m.basis}). Show developer tools?`;
    });
    return [el('h2', { class: 'eyebrow section-label', text: 'Developer tools' }),
      el('section', { class: 'list-section', id: 'sec-dev-tools' },
        el('label', { class: 'switch-row' }, box, el('span', { text: 'Show developer tools (the Development page) in this browser' })),
        detected,
        note('This only decides what this browser shows. Every action on that page is still checked by the server.'))];
  }
  return [];
}

// ── the page ─────────────────────────────────────────────────────────────────
export async function renderDevelopment(main, ctx) {
  // Each navigation gets a new <main>, so no page yet means someone just arrived: a `?s=` link wins over the
  // remembered fold then. A 30-second refresh keeps the page, so it never overrides what the operator opened or closed.
  if (!main.querySelector('.dev-page')) {
    firstPaint(main, el('section', { class: 'hero page-hero' }, el('div', { class: 'eyebrow', text: EYEBROW }), el('h1', { class: 'page-title skeleton', text: 'Loading development' })));
    const want = foldFromHash(location.hash);
    if (want) { view.open = want; view.scrollTo = want; }
  }
  const run = paceRun; // a choice made before this read keeps its answer until this page has drawn
  const [watcher, verify, release, readiness, triageSummary, triageProposal, execute, queue, drain, consumerPromotion, helper] = await Promise.all([
    read('/green-pr-automerge'), read('/local-verify'), read('/release-readiness'),
    read('/feedback-factory/readiness-authorities/proposal'), read('/feedback-factory/triage/summary'), read('/feedback-factory/triage/authority/proposal'),
    read('/feedback-factory/execute/status'), read('/feedback-factory/triage/queue'), read('/feedback-factory/drain/status'), read('/feedback-factory/consumer/promotion/proposal'),
    // Borrowed-machine helper role (docs/specs/local-verify-borrowed-unit-slices.md, G): 404 while off, so no card.
    read('/local-verify/helper-status'),
  ]);
  if (!main.isConnected) return;
  const same = last?.main === main;
  const pace = same ? last.res.pace : { ok: false };
  last = { res: { watcher, verify, release, readiness, triageSummary, triageProposal, execute, queue, drain, consumerPromotion, pace, helper }, main, ctx };
  paint();
  if (run === paceRun && !(same && paceOpen === run)) void fillPace(main, ++paceRun, view.days);
}

async function fillPace(main, run, days) {
  paceOpen = run;
  const answer = await readPace(days);
  if (paceOpen === run) paceOpen = 0;
  if (run !== paceRun || !main.isConnected || main !== last.main) return;
  last.res.pace = answer;
  const { pace, head } = models();
  // Only what this answer changes: somebody may be typing in a form elsewhere on the page.
  main.querySelector('.page-hero').replaceWith(head());
  swapPace(main.querySelector('#sec-pace'), paceFold(pace));
}

/** The new Pace section takes over focus. */
function swapPace(old, fresh) {
  const controls = (n) => [...n.querySelectorAll('button, summary')];
  const at = controls(old).indexOf(document.activeElement);
  const key = at < 0 ? null : document.activeElement.dataset.focusKey;
  old.replaceWith(fresh);
  if (at >= 0) (controls(fresh).find((n) => key && n.dataset.focusKey === key) || controls(fresh)[at])?.focus({ preventScroll: true });
}

function models() {
  const { res } = last;
  const now = Date.now();
  const pace = paceModel(res.pace, now);
  const shipping = buildShipping({ watcher: res.watcher, verify: res.verify, release: res.release }, now, { repo: (res.pace.ok && res.pace.data && res.pace.data.repo) || null });
  const feedback = buildFeedback({ readiness: res.readiness, triageSummary: res.triageSummary, triageProposal: res.triageProposal, execute: res.execute, queue: res.queue, drain: res.drain, consumerPromotion: res.consumerPromotion }, now);
  const h = developmentHeadline({ shipping, feedback, pace });
  return { pace, shipping, feedback, head: () => pageHead({ eyebrow: EYEBROW, headline: h.text, sub: h.sub, tone: h.tone }) };
}

/** The new section keeps an opened "More": the page itself only remembers folds from its last whole drawing. */
function paceFold(pace) {
  const open = last.main.querySelector('#sec-pace .more-detail')?.open;
  const fresh = fold({ id: 'pace', title: 'Pace', line: pace.line, tone: pace.state === 'ok' ? 'ok' : 'muted', body: () => paceBody(pace) });
  const more = fresh.querySelector('.more-detail');
  if (open && more) more.open = true;
  return fresh;
}

function paint() {
  const { res, main, ctx } = last;
  const { pace, shipping, feedback, head } = models();
  const refresh = () => renderDevelopment(main, ctx);
  const deps = { refresh, shipping, feedback, pace, isCurrent: () => main.isConnected };

  // The one thing that needs the operator comes first; the rest wait as a counted line.
  const todos = feedback.todos;
  const first = todos[0] || null;
  const lead = first ? markNeed(todoCard(first, deps, true), 'feedback') : null;
  const approvals = shipping.rows ? shipping.rows.filter((r) => r.group === 'needs').length : 0;
  // Approvals live in the Shipping fold, which is often closed: the lead line opens it and goes there.
  const approvalsLine = approvals ? markNeed(el('button', { class: 'btn-primary btn-inline need-line', type: 'button', text: `${approvals === 1 ? 'A pull request needs' : `${approvals} pull requests need`} your approval: show ${approvals === 1 ? 'it' : 'them'}`, onclick: () => { view.open = 'shipping'; paint(); arrivalScroll(main.querySelector('#sec-shipping'), { key: `tap:${Date.now()}` }); } }), 'shipping-approvals') : null;
  const stopped = stoppedCard(shipping, deps);
  const keptOff = keptOffMainCards(res.verify, deps);
  const helperLend = helperCard(res.helper, deps);
  const borrowedRun = borrowedRunCard(res.verify);
  const moreLine = todos.length > 1 ? el('button', { class: 'link-btn older-line', type: 'button', text: `${todos.length - 1} more ${todos.length === 2 ? 'thing needs' : 'things need'} you ›`, onclick: () => openMore(todos.slice(1), deps) }) : null;

  // First arrival opens the section with the worst news (Shipping otherwise); 'none' is the operator's own collapse.
  if (!view.open) view.open = feedback.tone === 'attn' || feedback.state === 'cant-tell' ? 'feedback' : 'shipping';
  setKids(main, el('div', { class: 'dev-page' },
    head(),
    stopped, ...keptOff, helperLend, lead, approvalsLine, moreLine, borrowedRun,
    el('div', { class: 'page-sections' },
      fold({ id: 'shipping', title: 'Shipping', line: shipping.line, tone: shipping.tone, body: () => shippingBody(shipping, deps) }),
      fold({ id: 'feedback', title: 'Feedback', line: feedback.line, tone: feedback.tone, body: () => feedbackBody(feedback, deps) }),
      paceFold(pace),
    ),
    el('p', { class: 'foot-note' }, el('a', { href: legacyHref('pr-pipeline'), text: 'Legacy PR pipeline' }), document.createTextNode(' · '), el('a', { href: legacyHref('feedback-drain'), text: 'feedback drain' }), document.createTextNode(' · '), el('a', { href: legacyHref('throughput'), text: 'throughput' })),
  ));
  // Once per arrival: a refresh or a fold tap must not pull the page back to the linked section.
  if (view.scrollTo) {
    const sec = main.querySelector(`#sec-${view.scrollTo}`);
    view.scrollTo = null;
    arrivalScroll(sec);
  }
}

/** One of the three sections: a one-line summary that opens in place; one open at a time. */
function fold({ id, title, line, tone, body }) {
  const open = view.open === id;
  const wrap = el('section', { class: `list-section dev-fold${tone === 'attn' || tone === 'bad' ? ' ' + tone : ''}`, id: `sec-${id}`, 'data-tone': tone || 'ok' });
  const head = el('button', { class: 'list-head', type: 'button', 'aria-expanded': open ? 'true' : 'false', 'aria-controls': `fold-${id}`, 'data-focus-key': `fold:${id}` },
    el('span', { class: 'dot' }), el('h2', { class: 'eyebrow', text: title }), el('span', { class: 'fold-line', text: (line || '').replace(`${title}: `, '') }), el('span', { class: 'chev', 'aria-hidden': 'true', text: '›' }));
  head.addEventListener('click', () => { view.open = open ? 'none' : id; paint(); });
  const b = el('div', { class: 'fold-body', id: `fold-${id}`, hidden: !open });
  if (open) setKids(b, body());
  wrap.append(head, b);
  return wrap;
}

function tiles(list) {
  return el('div', { class: 'dev-tiles' }, list.map((t) => el('div', { class: `dev-tile${t.tone ? ' ' + t.tone : ''}` },
    el('span', { class: 'dev-tile-n', text: String(t.n) }), el('span', { class: 'dev-tile-label', text: t.label }), t.reason ? el('span', { class: 'dev-tile-reason', text: t.reason }) : null)));
}
function toneLine(l, extra) {
  if (!l) return null;
  return el('p', { class: 'tone-line', 'data-tone': l.tone || 'ok' }, document.createTextNode(l.text), extra || null, !extra && (l.tone === 'attn' || l.tone === 'bad') ? askLink(l.text) : null);
}
function block(title, ...kids) { return el('section', { class: 'sheet-block' }, el('h3', { class: 'eyebrow', text: title }), ...kids); }
function sub(title, ...kids) { return el('div', { class: 'dev-sub' }, el('h3', { class: 'eyebrow sub-label', text: title }), ...kids); }

/** The one way back on: the lead card and the Shipping fold both use it. */
function backOnButton(s, deps, primary = false) {
  return el('button', { class: primary ? 'btn-primary btn-inline' : 'btn-quiet', type: 'button', text: 'Turn auto-merge back on', onclick: () => enableAutoMerge(s, deps) });
}
/**
 * SEC-113: a helper machine kept off main after it called main green where this machine's own run
 * failed. One card per machine, first on the page, with the owner's Clear (PIN unlock: the route
 * refuses the bearer token alone).
 */
function keptOffMainCards(verify, deps) {
  const peers = verify && verify.ok && verify.data && verify.data.peers && verify.data.peers.trust ? verify.data.peers.trust.peers : null;
  if (!Array.isArray(peers)) return [];
  return peers.filter((p) => p && p.mainQuarantined && typeof p.machineId === 'string').map((p) => markNeed(el('div', { class: 'need-card', 'data-operator-need': 'peer-main-quarantine' },
    el('span', { class: 'need-title', text: 'A helper machine no longer tests main' }),
    el('span', { class: 'need-sub', text: 'It said the main code passed its tests, but the same code failed on this machine. Other helper machines still test main. Clear it when you know why, for example after it was updated.' }),
    el('button', { class: 'btn-primary btn-inline', type: 'button', text: 'Let it test main again', onclick: () => clearKeptOff(p.machineId, deps) }),
    el('details', {}, el('summary', { text: 'Check the machine identifier' }), el('code', { text: p.machineId })),
  ), 'peer-main-quarantine'));
}

/**
 * This run machine's borrowed helpers (docs/specs/local-verify-borrowed-slices-count.md, G): one quiet
 * card, after anything that needs the operator, only while a helper is set up here. Nothing to do on it.
 */
function borrowedRunCard(verify) {
  const s = borrowedSummary(verify && verify.ok && verify.data ? verify.data.borrowed : null);
  if (!s) return null;
  return el('div', { class: 'need-card muted', 'data-borrowed-run': '1' },
    el('span', { class: 'need-title', text: s.title }),
    el('span', { class: 'need-sub muted', text: s.sub }),
    ...s.rows.flatMap((r) => [
      el('span', { class: 'need-sub', text: [r.machine, r.lanes.join('; ') + '.'].filter(Boolean).join(' · ') }),
      el('span', { class: 'need-sub muted', text: r.last }),
      ...(r.dry ? [el('span', { class: 'need-sub muted', text: r.dry })] : []),
    ]));
}

/**
 * This machine lends test time to the test line (a borrowed helper): its state and the owner's
 * pause toggle. Shown only while the helper role is on. No PIN: pausing is always safe, and resuming
 * only lets the runs continue.
 */
function helperCard(r, deps) {
  if (!r || !r.ok || !r.data || r.data.enabled !== true) return null;
  const d = r.data;
  const busy = d.busy ? (d.busy.kind === 'slice' ? 'running a slice of tests' : 'preparing a copy of the code') : 'idle';
  const state = d.paused ? 'Paused by you' : (d.sandbox && d.sandbox.ownerBusy) ? 'Waiting: your machine was short of memory' : `Test runs on (${busy})`;
  const refusal = d.lastRefusal ? `Last time it said no: ${helperReasonWords(d.lastRefusal.reason)}` : null;
  const containment = d.sandbox && d.sandbox.containment && d.sandbox.containment.ok === false ? 'A safety check on the sealed-off sandbox did not pass, so nothing runs until it does.' : null;
  const status = el('p', { class: 'action-status', role: 'status' });
  const toggle = el('button', { class: 'btn-primary btn-inline', type: 'button', text: d.paused ? 'Resume test runs' : 'Pause test runs' });
  toggle.addEventListener('click', async () => {
    status.textContent = d.paused ? 'Resuming…' : 'Pausing…';
    try {
      const res = await fetch('/local-verify/helper-pause', { method: 'POST', headers: { Authorization: `Bearer ${bearer()}`, 'Content-Type': 'application/json', 'X-Instar-Request': '1' }, body: JSON.stringify({ paused: !d.paused }), cache: 'no-store' });
      status.textContent = res.ok ? (d.paused ? 'Resumed.' : 'Paused. Current work stopped.') : `The server answered ${res.status}.`;
      if (res.ok) setTimeout(() => deps.refresh(), 600);
    } catch { status.textContent = 'The server could not be reached.'; }
  });
  return el('div', { class: 'need-card', 'data-helper-lend': '1' },
    el('span', { class: 'need-title', text: 'This machine lends spare time to the test line' }),
    el('span', { class: 'need-sub', text: state }),
    ...(refusal ? [el('span', { class: 'need-sub muted', text: refusal })] : []),
    ...(containment ? [el('span', { class: 'need-sub', text: containment })] : []),
    el('span', { class: 'need-sub muted', text: 'Its answers are first only compared with the test line’s own; its passing answers count only after they have matched. It runs Instar’s code in a sealed-off sandbox that cannot see your files, and steps back when you are busy.' }),
    toggle, status);
}

/** Plain words for a helper refusal code; an unknown code gets a general phrase, never the raw code. */
function helperReasonWords(code) {
  const c = String(code || '');
  if (c.startsWith('owner-busy')) return c.endsWith('battery') ? 'your machine was on battery' : 'your machine was busy';
  const words = {
    busy: 'it was already working on another piece', 'disk-low': 'there was not enough free disk space', 'host-disk-low': 'there was not enough free disk space',
    'not-merged': 'the code was not yet merged', expired: 'the request arrived too late', replayed: 'the same request came twice',
    'wrong-helper': 'the request was meant for another machine', unsigned: 'the request was not signed by a trusted machine', tunnel: 'the request came from outside the home network',
    paused: 'you had paused it', 'result-oversize': 'a test result was too large to accept',
    'base-not-merged': 'the code was not yet merged', 'head-not-ours': 'the change was not one of the project’s own open changes', 'head-fork': 'the change came from a copy of the project',
    'head-pr-closed': 'the change was already closed', 'head-moved': 'the change had moved on', 'dry-run-not-done': 'its first full trial run was not done yet',
    'merge-conflict': 'the change did not merge cleanly', 'install-inputs-changed': 'the change alters the installed packages', 'queue-full': 'it already had a full queue of work',
    'not-prepared': 'its copy of the code was not ready yet',
  };
  return words[c] || 'a safety rule did not allow it';
}

async function clearKeptOff(machineId, deps) {
  const status = el('p', { class: 'action-status', role: 'status', text: 'Clearing…' });
  const title = 'Let it test main again';
  sheet({ title }, status);
  const r = await sendPageAct(`/local-verify/peers/${encodeURIComponent(machineId)}/main-quarantine/clear`, {}, { title, explain: 'This helper machine will test main again.', ...PAGE_SIGN_IN });
  if (!r) return;
  if (!status.isConnected) sheet({ title }, status); // the PIN sheet took its place
  status.textContent = r.ok ? 'Done. That helper machine can test main again.' : r.status === 409 ? 'Another machine runs the tests now. Open its console to clear this.' : (r.data && r.data.error) || `The server answered ${r.status}.`;
  if (r.ok) setTimeout(() => { closeSheetOf(status); deps.refresh(); }, 800);
}

/** Auto-merging is stopped: the first thing on the page, whichever fold is open. */
function stoppedCard(s, deps) {
  const c = stoppedLead(s);
  if (!c) return null;
  return el('div', { class: 'need-card stopped-lead', 'data-operator-need': 'merging' }, el('span', { class: 'need-title', text: c.title }), el('span', { class: 'need-sub', text: c.detail }), el('span', { class: 'need-sub', text: c.why }), backOnButton(s, deps, true));
}

// ── to-dos (Feedback approvals and links) ────────────────────────────────────
function todoCard(todo, deps, lead = false) {
  if (todo.kind === 'consumer-promotion') return consumerPromotionForm(todo, deps, lead);
  if (todo.kind === 'link') {
    return el('div', { class: 'need-card' }, el('span', { class: 'need-title', text: todo.sentence }), el('span', { class: 'need-sub', text: todo.detail }),
      el('a', { class: 'btn-primary btn-inline', href: todo.href, target: '_blank', rel: 'noopener', text: `${todo.button} ↗` }));
  }
  if (todo.kind === 'plan') {
    const status = el('p', { class: 'action-status', role: 'status' });
    const go = el('button', { class: 'btn-primary btn-inline', type: 'button', text: todo.button });
    go.addEventListener('click', () => planFlow({ action: todo.action, ...(todo.attemptId ? { attemptId: todo.attemptId } : {}) }, todo.sentence, status, deps));
    return el('div', { class: 'need-card' }, el('span', { class: 'need-title', text: todo.sentence }), el('span', { class: 'need-sub', text: todo.detail }), go, status);
  }
  const kind = todo.kind === 'readiness-authority' ? 'readiness' : 'triage';
  return authorityForm(kind, authorityCard(kind, todo.proposal), todo.action, deps, { lead, detail: todo.detail });
}

function consumerPromotionForm(todo, deps, lead) {
  const { evidenceHash, approvedBatchBound, items } = todo.proposal;
  const title = 'Promote feedback processing';
  const summary = consumerPromotionSummary(approvedBatchBound);
  const holdExplanation = 'If an item in this batch is put on hold before processing starts on it, processing will not move beyond this batch until you revoke the approval and approve a new batch.';
  const promote = el('button', { class: 'btn-primary btn-inline', type: 'button', text: 'Promote' });
  promote.addEventListener('click', () => {
    const confirm = el('button', { class: 'btn-primary', type: 'button', text: 'Confirm with PIN' });
    const panel = sheet({ title },
      el('p', { class: 'confirm-text plan-text', text: summary }),
      el('h3', { class: 'eyebrow', text: 'Work items in this proposal' }),
      el('ul', { class: 'todo-list' }, items.map((item) => el('li', {},
        el('div', { class: 'need-title', text: item.title }),
        el('div', { class: 'need-sub', text: `${item.priority} priority · ${item.reportCount} ${item.reportCount === 1 ? 'report' : 'reports'} · ${item.workId}` })))),
      el('p', { class: 'card-note', text: holdExplanation }),
      el('div', { class: 'sheet-actions' }, confirm));
    confirm.addEventListener('click', async () => {
      if (!panel.isConnected || !deps.isCurrent()) return;
      confirm.disabled = true;
      promote.disabled = true;
      const consent = await askPin({ title, explain: `${summary} ${holdExplanation}`, adapter: 'body', isCurrent: deps.isCurrent });
      if (!consent) { confirm.disabled = false; promote.disabled = false; return; }
      const status = el('p', { class: 'action-status', role: 'status', text: 'Promoting feedback processing…' });
      sheet({ title }, status);
      const body = { approvedBatchBound, evidenceHash, operatorDecisionId: newDecisionRef('console-consumer-promotion'), pin: consent.pin };
      consent.pin = '';
      const result = await send('/feedback-factory/consumer/promote', body);
      body.pin = '';
      if (result.ok && result.data?.promoted === true && result.data.approvedBatchBound === approvedBatchBound) {
        status.textContent = 'Feedback processing is approved. The next run can create work items.';
        await deps.refresh();
      } else if (result.status === 409) {
        status.textContent = 'Promotion could not be applied. The proposal may have changed. Check the current proposal before approving.';
        await deps.refresh();
      } else {
        status.textContent = result.ok ? 'The promotion outcome could not be confirmed. Check the current proposal before approving again.'
          : authorityResultWords('readiness', result.status, result.data).text;
        promote.disabled = false;
      }
    });
  });
  return el('div', { class: `need-card authority-card${lead ? ' lead' : ''}` },
    el('span', { class: 'need-title', text: title }),
    el('span', { class: 'need-sub', text: todo.detail }),
    el('p', { class: 'confirm-text plan-text', text: summary }),
    el('div', { class: 'sheet-actions' }, promote));
}

function openMore(rest, deps) {
  sheet({ title: `${rest.length} more ${rest.length === 1 ? 'thing needs' : 'things need'} you` }, el('ol', { class: 'todo-list' }, rest.map((t) => el('li', {}, todoCard(t, deps)))));
}

/**
 * The authority card: the server's own summary sentence, limits under "Adjust limits"
 * (re-previewed through the proposal route as they change), the binding, and Approve.
 * The PIN is collected in the shared sheet and sent in this one request only.
 */
function authorityForm(kind, card, action, deps, { lead = false, detail = '', title = null, label = null } = {}) {
  const route = kind === 'readiness' ? '/feedback-factory/readiness-authorities' : '/feedback-factory/triage/authority';
  const proposalRoute = kind === 'readiness' ? '/feedback-factory/readiness-authorities/proposal' : '/feedback-factory/triage/authority/proposal';
  const env = { ...card.envelope, ...view.envelope[kind] };
  if (!card.metered) env.maxDailySpendUsd = card.envelope.maxDailySpendUsd;
  const summary = el('p', { class: 'confirm-text plan-text', text: card.summary });
  const status = el('p', { class: 'action-status', role: 'status' });
  const field = (k, text, hint) => {
    const input = el('input', { class: 'reason-input', type: 'number', inputmode: 'decimal', 'aria-label': text });
    input.value = String(env[k] ?? '');
    input.addEventListener('change', async () => {
      env[k] = input.value; view.envelope[kind] = env;
      const q = new URLSearchParams(Object.entries(env).filter(([, v]) => String(v).trim() !== ''));
      const r = await read(`${proposalRoute}?${q}`);
      if (r.ok && r.data) {
        const preview = authorityCard(kind, r.data);
        summary.textContent = preview.summary;
        blockers.replaceChildren(...preview.blockers.map((b) => note(b)));
      }
    });
    return el('label', { class: 'limit-field' }, el('span', { text: text }), input, hint ? el('span', { class: 'card-note', text: hint }) : null);
  };
  const blockers = el('div', { class: 'blockers' }, card.blockers.map((b) => note(b)));
  const limits = el('details', { class: 'raw limits' }, el('summary', { text: 'Adjust limits' }),
    field('maxBatch', kind === 'readiness' ? 'Reports per batch' : 'Items per batch', '1 to 50'),
    card.metered ? field('maxDailySpendUsd', 'Daily spend cap (USD)', 'It stops for the day at this amount.') : null,
    field('maxTokens', 'Answer length limit (tokens)', 'Leave as is unless asked.'),
    card.boundTo ? el('p', { class: 'card-note', text: `Bound to: ${card.boundTo}` }) : null);
  const go = el('button', { class: 'btn-primary btn-inline', type: 'button', text: label || card.approveLabel, 'data-authority-action': action });
  go.addEventListener('click', async () => {
    if (action === 'revoke') { // taking authority back is an everyday act; giving it, and every limit, keeps the PIN
      const { pin: _none, ...body } = (kind === 'readiness' ? readinessAuthorityRequest : triageAuthorityRequest)(action, env, '', newDecisionRef(`console-${kind}`), card.shownModelFamily);
      go.disabled = true; status.textContent = 'Working…';
      const r = await sendPageAct(route, body, { title: title || card.title, explain: `Revoke the ${kind === 'readiness' ? 'sorting' : 'triage'} model: it stops from its next run.` });
      if (!r) { go.disabled = false; status.textContent = ''; return; }
      if (!status.isConnected) sheet({ title: title || card.title }, status); // the PIN sheet took its place
      finish(r); return;
    }
    const what = `Approve: “${summary.textContent}”`;
    const pin = await askPin({ title: title || card.title, explain: `${what} Your PIN goes in this one request and is not kept.`, adapter: 'body' });
    if (!pin) return;
    go.disabled = true; status.textContent = 'Working…';
    const body = (kind === 'readiness' ? readinessAuthorityRequest : triageAuthorityRequest)(action, env, pin.pin, newDecisionRef(`console-${kind}`), card.shownModelFamily);
    pin.pin = '';
    const r = await send(route, body);
    body.pin = '';
    finish(r);
  });
  const finish = (r) => {
    const w = authorityResultWords(kind, r.status, r.data);
    status.textContent = w.text;
    if (w.ok) { view.envelope[kind] = null; setTimeout(() => { closeSheetOf(status); deps.refresh(); }, 900); } else go.disabled = false;
  };
  return el('div', { class: `need-card authority-card${lead ? ' lead' : ''}` },
    el('span', { class: 'need-title', text: title || card.title }),
    detail ? el('span', { class: 'need-sub', text: detail }) : null,
    summary, blockers,
    card.restoreNote ? note(card.restoreNote) : null,
    action === 'revoke' ? null : limits,
    el('div', { class: 'sheet-actions' }, go), status);
}

/** Plan → the server's exact wording → his tap → commit (planId + nonce bound). The server asks for the PIN where the plan allows more. */
async function planFlow(request, title, status, deps) {
  status.textContent = 'Preparing the exact wording…';
  const p = await send('/feedback-factory/triage/plan', request);
  if (!p.ok || !p.data || !p.data.planId) { status.textContent = `Could not prepare that change: ${(p.data && p.data.error) || `the server answered ${p.status}`}. Nothing has changed.`; return; }
  const plan = p.data;
  status.textContent = '';
  const go = el('button', { class: 'btn-primary btn-inline', type: 'button', text: 'Confirm' });
  const result = el('p', { class: 'action-status', role: 'status' });
  go.addEventListener('click', async () => {
    go.disabled = true; result.textContent = 'Working…';
    const { pin: _none, ...body } = commitRequest(plan, '');
    const r = await sendPageAct('/feedback-factory/triage/commit', body, { title, explain: `You are approving exactly this: “${plan.renderedText}”` });
    if (!r) { go.disabled = false; result.textContent = ''; return; }
    const panel = sheet({ title }, el('p', { class: 'action-status', role: 'status' }));
    const w = commitResultWords(r.status, r.data);
    panel.querySelector('.action-status').textContent = w.text;
    if (w.ok) setTimeout(() => { closeSheetOf(panel); deps.refresh(); }, 1000);
  });
  sheet({ title },
    block('Exact wording you are approving', el('p', { class: 'plan-text', text: plan.renderedText })),
    note('This is the server’s own text; you approve exactly this wording.'),
    el('div', { class: 'sheet-actions' }, go), result);
}

// ── Shipping ─────────────────────────────────────────────────────────────────
function shippingBody(s, deps) {
  if (s.state === 'off') return [note(s.reason), toneLine(s.release)];
  const rows = s.rows.map((r) => ({ ...r, sub: r.sub, end: r.end }));
  const list = section({ id: 'prs', title: 'Pull requests', rows, empty: s.headline, onRow: (r) => openPr(r, s, deps) });
  const foot = el('div', { class: 'sheet-actions dev-foot' });
  if (s.stopped) foot.append(backOnButton(s, deps));
  else {
    const stop = el('button', { class: 'btn-quiet btn-danger-outline', type: 'button', text: 'Stop auto-merging' });
    stop.addEventListener('click', () => stopAutoMerge(s, deps));
    foot.append(stop);
  }
  const release = toneLine(s.release, s.release.attentionId ? el('a', { class: 'inline-link', href: '#/home', text: ' Open the item' }) : null);
  return [
    el('p', { class: 'card-line', text: s.headline }),
    tiles(s.tiles),
    release, toneLine(s.watcher),
    s.partial ? note('Partial: one of Shipping’s sources did not answer; its tile says why. The others are real.') : null,
    s.repoKnown ? null : note('GitHub links are off: the merge watcher did not name the repository.'),
    // While stopped the way back on sits above the list, not under a long list of pull requests.
    s.stopped ? [foot, list] : [list, foot],
  ];
}

function openPr(r, s, deps) {
  const strip = el('ol', { class: 'stages' }, r.stages.map((st) => el('li', { class: `stage${st === r.stage ? ' current' : ''}`, 'data-tone': st === r.stage ? (r.tone || 'ok') : null, text: st })));
  const rec = r.record || {};
  const lines = [
    { label: 'State', text: r.sub },
    r.group === 'needs' ? { label: 'Why it waits', text: Array.isArray(rec.ownerFiles) && rec.ownerFiles.length ? `It changes ${rec.ownerFiles.join(', ')}, which only you can approve. The watcher merges it the moment your approval lands.` : 'GitHub needs your approval; the watcher merges it the moment your approval lands.' } : null,
    r.group === 'needs' && rec.kind === 'code-owner-review' ? { label: 'How to approve', text: 'Open it on GitHub and approve there, or approve it with Face ID in the Instar app on your phone.' } : null,
    r.group === 'held' ? { label: 'Why it waits', text: 'A [HOLD] title or a hold / do-not-merge label excludes it from arming.' } : null,
    rec.lastOutcome ? { label: 'Last outcome', text: String(rec.lastOutcome).replace(/[:-]/g, ' ') } : null,
    rec.lastAttemptAt ? { label: 'Last attempt', text: new Date(rec.lastAttemptAt).toLocaleString() } : null,
  ].filter(Boolean);
  const body = [strip, story(lines)];
  if (rec.headRefOid || rec.headSha || rec.armedHead) body.push(el('p', { class: 'mono card-line', text: `commit ${String(rec.headRefOid || rec.headSha || rec.armedHead).slice(0, 12)}` }));
  const acts = el('div', { class: 'sheet-actions' });
  if (r.href) acts.append(el('a', { class: 'btn-primary btn-inline', href: r.href, target: '_blank', rel: 'noopener', text: 'Open on GitHub ↗' }));
  const status = el('p', { class: 'action-status', role: 'status' });
  if (r.group !== 'held') {
    const hold = el('button', { class: 'btn-quiet', type: 'button', text: 'Hold this pull request' });
    hold.addEventListener('click', () => {
      const why = el('textarea', { class: 'reason-input', rows: '2', placeholder: 'Why (kept in the [HOLD] marker)', 'aria-label': 'Why' });
      const go = el('button', { class: 'btn-danger', type: 'button', text: 'Hold it' });
      const cancel = el('button', { class: 'btn-quiet', type: 'button', text: 'Cancel' });
      const box = el('div', { class: 'confirm' }, el('p', { class: 'confirm-text', text: `Mark #${r.pr} [HOLD]. The watcher stops arming it; if GitHub auto-merge is already armed the server tries to disable it and tells you whether that worked.` }), why, el('div', { class: 'confirm-row' }, cancel, go));
      hold.replaceWith(box);
      cancel.addEventListener('click', () => box.replaceWith(hold));
      go.addEventListener('click', async () => {
        if (!why.value.trim()) { status.textContent = 'A reason is needed.'; why.focus(); return; }
        go.disabled = true; status.textContent = 'Working…';
        const x = await send('/green-pr-automerge/hold', { pr: r.pr, reason: why.value.trim() });
        const w = holdWords(x.status, x.data);
        status.textContent = w.text;
        if (w.ok) setTimeout(() => { closeSheetOf(status); deps.refresh(); }, 1200); else go.disabled = false;
      });
    });
    acts.append(hold);
  }
  const test = el('button', { class: 'btn-quiet', type: 'button', text: 'Test it now' });
  test.addEventListener('click', async () => {
    test.disabled = true; status.textContent = 'Working…';
    const x = await send('/local-verify', { pr: r.pr });
    const w = verifyWords(x.status, x.data);
    status.textContent = w.text;
    if (w.ok) setTimeout(() => { closeSheetOf(status); deps.refresh(); }, 1200); else test.disabled = false;
  });
  acts.append(test);
  body.push(acts, status, details(rec, ['pr', 'headRefOid', 'headSha', 'baseRefName', 'state', 'attempts', 'lastOutcome', 'armedAt', 'armedHead', 'overdue', 'firstQueuedAt', 'kind', 'redForMs', 'failingChecks']));
  sheet({ title: `Pull request #${r.pr}` }, ...body);
}

function stopAutoMerge(s, deps) {
  const status = el('p', { class: 'action-status', role: 'status' });
  const go = el('button', { class: 'btn-danger', type: 'button', text: 'Stop auto-merging' });
  go.addEventListener('click', async () => {
    go.disabled = true; status.textContent = 'Working…';
    const x = await send('/green-pr-automerge/rollback', { reason: 'stopped from the console' });
    const w = rollbackWords(x.status, x.data);
    status.textContent = w.text;
    if (w.ok) setTimeout(() => { closeSheetOf(status); deps.refresh(); }, w.failed && w.failed.length ? 4000 : 1200); else go.disabled = false;
  });
  sheet({ title: 'Stop auto-merging?' },
    el('p', { class: 'confirm-text', text: `Nothing new will be armed until auto-merge is turned back on (that needs your PIN). ${s.armedPrs.length ? `It also disarms ${s.armedPrs.length === 1 ? 'the armed pull request' : `the ${s.armedPrs.length} armed pull requests`}: ${s.armedPrs.map((p) => `#${p}`).join(', ')}. Any it cannot disarm is named afterwards.` : 'No pull request is armed right now.'}` }),
    el('div', { class: 'confirm-row' }, el('button', { class: 'btn-quiet', type: 'button', text: 'Cancel', onclick: () => closeSheet() }), go), status);
}

async function enableAutoMerge(s, deps) {
  const pin = await askPin({ title: 'Turn auto-merge back on', explain: 'This re-arms merge authority; the server asks for your PIN. It goes in this one request and is not kept.', adapter: 'body' });
  if (!pin) return;
  const panel = sheet({ title: 'Turn auto-merge back on' }, el('p', { class: 'action-status', role: 'status', text: 'Working…' }));
  const body = { pin: pin.pin, latchIds: s.rollbackLatches };
  pin.pin = '';
  const x = await send('/green-pr-automerge/enable', body);
  body.pin = '';
  panel.querySelector('.action-status').textContent = x.ok ? 'Auto-merging is back on.' : authorityResultWords('triage', x.status, x.data).text.replace(/^Not applied: /, '');
  if (x.ok) setTimeout(() => { closeSheetOf(panel); deps.refresh(); }, 1000);
}

// ── Feedback ─────────────────────────────────────────────────────────────────
/** Look up one report by its number. In a sheet, so the page's refresh never wipes a half-typed number. */
function openReceiptLookup() {
  const input = el('input', { class: 'reason-input', type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: '64', placeholder: 'fb-135e3043-add', 'aria-label': 'Report number' });
  const go = el('button', { class: 'btn-primary', type: 'submit', text: 'Look up' });
  const out = el('div', { class: 'receipt-result', role: 'status' });
  const form = el('form', { class: 'pin-form' }, el('p', { class: 'confirm-text', text: 'Type the number from the receipt.' }), input, go);
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const number = input.value.trim();
    if (go.disabled) return;
    if (!number) { setKids(out, note('Type a report number first.')); return; }
    go.disabled = true; setKids(out, note('Looking…'));
    const v = receiptView(await read(`/feedback/${encodeURIComponent(number)}`));
    go.disabled = false;
    setKids(out, v.found ? story(v.lines) : note(v.text));
  });
  sheet({ title: 'Look up a report' }, form, out);
  setTimeout(() => { if (input.isConnected) input.focus(); }, 50);
}

function feedbackBody(f, deps) {
  const lookup = el('div', { class: 'sheet-actions' }, el('button', { class: 'btn-quiet', type: 'button', text: 'Look up a report', 'data-focus-key': 'receipt-lookup', onclick: openReceiptLookup }));
  if (f.state === 'off') return [note(f.headline), f.sub ? el('p', { class: 'card-line', text: f.sub }) : null, lookup];
  const queue = section({ id: 'queue', title: 'Work queue', rows: f.queueRows, empty: f.states.queue === 'ok' ? 'No feedback items are queued to work on yet.' : f.states.queue === 'off' ? 'Triage is off on this agent.' : `Can’t tell: ${f.failed.includes('queue') ? 'the work queue didn’t answer' : 'no queue'}.`,
    onRow: (r) => sheet({ title: r.main }, story([{ label: 'Rank', text: String(r.record.rank) }, { label: 'Severity', text: String(r.record.severity || 'unrated') }, r.record.summary ? { label: 'Summary', text: String(r.record.summary) } : null, { label: 'State', text: r.sub }].filter(Boolean)),
      r.href ? el('div', { class: 'sheet-actions' }, el('a', { class: 'btn-primary btn-inline', href: r.href, target: '_blank', rel: 'noopener', text: 'Open the fix ↗' })) : null,
      details(r.record, ['initiativeId', 'clusterId', 'executionState', 'priority', 'prLink'])) });
  return [
    f.state === 'cant-tell' ? note(f.headline) : el('p', { class: 'card-line', text: `${f.headline} ${f.sub || ''}`.trim() }),
    tiles(f.tiles),
    toneLine(f.progress),
    f.notes.map((n) => note(n)),
    lookup,
    queue,
    settingsFold(f, deps),
    technicalFold(f),
  ];
}

function settingsFold(f, deps) {
  const s = f.settings;
  const body = el('div', { class: 'fold-body' });
  const actions = (kind, st) => {
    const row = el('div', { class: 'sheet-actions' });
    if (st.card && st.card.canSaveLimits) row.append(el('button', { class: 'btn-quiet', type: 'button', text: 'Change limits', onclick: () => sheet({ title: 'Change limits' }, authorityForm(kind, st.card, 'replace', deps, { title: 'Save new limits', label: 'Save new limits' })) }));
    if (st.card && st.card.canRevoke) row.append(el('button', { class: 'btn-quiet btn-danger-outline', type: 'button', text: 'Revoke', onclick: () => sheet({ title: `Revoke the ${kind === 'readiness' ? 'sorting' : 'triage'} model?` }, el('p', { class: 'confirm-text', text: `It stops ${kind === 'readiness' ? 'sorting incoming reports' : 'deciding which reports get fixed'} from its next run. Approving again later restores it.` }), authorityForm(kind, st.card, 'revoke', deps, { title: 'Revoke', label: 'Revoke' })) }));
    return row.childElementCount ? row : null;
  };
  body.append(
    sub('Sorting model', el('p', { class: 'card-line', text: s.readiness.line }), actions('readiness', s.readiness)),
    sub('Triage model', el('p', { class: 'card-line', text: s.triage.line }), s.triage.authorityWords ? el('p', { class: 'card-note', text: `${s.triage.authorityWords} ${s.triage.calls || ''}` }) : null, actions('triage', s.triage)),
  );
  if (s.ignoreLive !== null) {
    const status = el('p', { class: 'action-status', role: 'status' });
    const flip = el('button', { class: 'btn-quiet', type: 'button', text: s.ignoreLive ? 'Turn ignores back to practice mode…' : 'Turn ignores live…' });
    flip.addEventListener('click', () => planFlow({ action: 'ignore-live', enabled: !s.ignoreLive }, s.ignoreLive ? 'Turn ignores back to practice mode' : 'Turn ignores live', status, deps));
    body.append(sub('Ignores', el('p', { class: 'card-line', text: s.ignoreLive ? 'Ignores are live: items the triage model judges not worth work are set aside (paused, never deleted).' : 'Ignores are in practice mode: they are parked as holds, not set aside.' }),
      s.ignoreLiveRecommended ? note('The evidence says ignores are ready to go live.') : null, el('div', { class: 'sheet-actions' }, flip), status));
  }
  body.append(sub('Fix worker', el('p', { class: 'card-line', text: s.executor })));
  return collapsible('settings', 'Settings', body);
}

function technicalFold(f) {
  const t = f.technical;
  const body = t ? story([
    { label: 'Posture', text: t.posture || '—' }, { label: 'Backlog', text: t.backlog || '—' }, { label: 'Last run', text: t.lastRun }, { label: 'Source', text: t.source || '—' },
    { label: 'Authority', text: t.authority }, { label: 'Last sorting failure', text: t.lastReadinessFailure },
  ]) : note(f.states.drain === 'off' ? 'The drain status is off on this agent.' : `Can’t tell: the drain status didn’t answer.`);
  return collapsible('technical', 'Technical', el('div', { class: 'fold-body' }, body, t ? details(t.raw, ['restorePending', 'consumerPromotion', 'readinessProgress']) : null));
}

function collapsible(id, title, body) {
  const wrap = el('section', { class: 'list-section dev-inner', id: `sec-${id}` });
  const head = el('button', { class: 'list-head', type: 'button', 'aria-expanded': 'false' }, el('h2', { class: 'eyebrow', text: title }), el('span', { class: 'chev', 'aria-hidden': 'true', text: '›' }));
  body.hidden = true;
  head.addEventListener('click', () => { body.hidden = !body.hidden; head.setAttribute('aria-expanded', body.hidden ? 'false' : 'true'); });
  wrap.append(head, body);
  return wrap;
}

// ── Pace ─────────────────────────────────────────────────────────────────────
/** The answer keeps the window it was asked for, so its figures are never shown under another one. */
async function readPace(days) { return { ...(await read(`/throughput/series?days=${days}`, 45000)), days }; }

function paceModel(res, now) {
  const pace = buildPace(res, { days: view.days, person: view.person }, now);
  if (res.days === view.days) {
    const missing = res.ok && res.data?.missingDays;
    if (!Array.isArray(missing) || !missing.length) return pace;
    const count = pace.numbers.find(n => n.key === 'merges');
    if (count) count.note = 'on days with data';
    return { ...pace, line: `Pace: ${view.days - missing.length} of ${view.days} days reported`,
      headline: `GitHub could not report these dates (${missing.join(', ')}). The chart and totals cover only the other days.` };
  }
  return { ...pace, state: 'loading', reason: `Reading the last ${view.days} days…`, fix: null, line: `Pace: reading the last ${view.days} days…` };
}

async function changePace(patch) {
  Object.assign(view, patch);
  if (patch.days !== undefined) {
    const run = ++paceRun;
    view.day = null;
    paint();
    return fillPace(last.main, run, patch.days);
  }
  paint();
}

function paceBody(p) {
  const chips = (items, current, key, label) => el('div', { class: 'filter-chips', role: 'group', 'aria-label': label }, items.map((c) => el('button', {
    class: 'fchip', type: 'button', 'aria-pressed': c.key === current ? 'true' : 'false', 'data-focus-key': `${key}:${c.key}`, onclick: () => { if (c.key !== current) changePace({ [key]: c.key }); },
  }, el('span', { text: c.label }))));
  const controls = el('div', { class: 'page-controls' },
    chips(p.windows.map((d) => ({ key: d, label: `${d} days` })), p.window, 'days', 'Window'),
    chips(p.people, p.person, 'person', 'Person'));
  if (p.state === 'loading') return [controls, el('p', { class: 'card-line', role: 'status', text: p.reason })];
  if (p.state !== 'ok') return [controls, cantTell(p.reason), p.fix ? note(p.fix) : null];
  const main = p.numbers.filter((n) => !n.more);
  const more = p.numbers.filter((n) => n.more);
  const numbers = el('div', { class: 'dev-tiles' }, main.map((n) => el('div', { class: 'dev-tile' }, el('span', { class: 'dev-tile-n', text: n.value }), el('span', { class: 'dev-tile-label', text: n.label }), el('span', { class: 'dev-tile-reason', text: n.note }))));
  const moreBox = el('details', { class: 'raw more-detail' }, el('summary', { text: 'More' }),
    more.map((n) => el('p', { class: 'card-line', text: `${n.label}: ${n.value} (${n.note}).` })),
    p.weightLines.length ? el('div', {}, el('p', { class: 'card-line', text: 'The index blends four weights, for everyone together:' }), el('ul', { class: 'change-list' }, p.weightLines.map((w) => el('li', { text: w })))) : null);
  const metrics = PACE_METRICS.filter((m) => !m.teamOnly || p.person === 'team');
  const cur = metrics.find((m) => m.key === view.metric) || metrics[0];
  const metricChips = chips(metrics.map((m) => ({ key: m.key, label: m.label })), cur.key, 'metric', 'Chart');
  return [
    controls,
    el('p', { class: 'card-line', text: p.headline }),
    numbers, moreBox,
    metricChips, chart(p, cur),
    el('p', { class: 'card-note', text: `${p.source}${p.asOfLabel ? ` · ${p.asOfLabel}` : ''} · GitHub is the source, so every machine shows the same numbers.` }),
  ];
}

function chart(p, metric) {
  const vals = p.days.map((d) => Number(d.values[metric.key]) || 0);
  const max = Math.max(1, ...vals);
  const bars = el('div', { class: 'pace-bars', role: 'group', 'aria-label': `${metric.label} by day` });
  p.days.forEach((d, i) => {
    const v = vals[i];
    const b = el('button', { class: `pace-bar${d.isToday ? ' today' : ''}${view.day === d.day ? ' picked' : ''}`, type: 'button', 'aria-label': `${d.day}: ${v}${metric.unit ? ' ' + metric.unit : ''}${d.isToday ? ' so far today' : ''}`, title: `${d.day}: ${v}`, onclick: () => { view.day = view.day === d.day ? null : d.day; paint(); } });
    b.style.height = `${Math.max(3, Math.round((v / max) * 100))}%`;
    bars.append(b);
  });
  const axis = el('div', { class: 'pace-axis', 'aria-hidden': 'true' }, el('span', { text: String(max) }), el('span', { text: String(Math.round(max / 2 * 10) / 10) }), el('span', { text: '0' }));
  const picked = p.days.find((d) => d.day === view.day);
  const dayLine = picked ? el('p', { class: 'card-line', text: `${picked.day}${picked.isToday ? ' (so far today)' : ''}: ${PACE_METRICS.filter((m) => !m.teamOnly || p.person === 'team').map((m) => `${m.label.toLowerCase()} ${picked.values[m.key]}${m.unit ? ' ' + m.unit : ''}`).join(', ')}.` }) : el('p', { class: 'card-note', text: `${metric.explain}${p.hasToday ? ' Today is drawn hollow: it is not over yet.' : ''} Tap a bar for that day’s numbers.` });
  return el('div', { class: 'pace-chart' }, el('div', { class: 'pace-plot' }, axis, p.days.length ? bars : el('p', { class: 'empty-line', text: 'No merges on the days shown.' })), dayLine);
}
