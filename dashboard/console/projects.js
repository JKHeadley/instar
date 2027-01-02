// Projects on the Work door (docs/specs/work-front-doors.md stage 2a): every project the Chief of Staff
// tracks, where it stands, its done list and its cards. One row per project; a row opens in place.
// Project apps (docs/specs/project-apps.md §3.5): an attached app is one tap from the row's collapsed
// line with its summary as a second line; the row's details hold the agent's suggestions (Attach /
// No thanks), Add app, Remove, the recent answers and the pinned-link state. Attach needs the
// owner's PIN unlock; No thanks and Remove take the page's own sign-in. The agent's Bearer alone is refused.
// SAFETY: every server value goes through textContent via el(); links are console hash routes only.

import { el, askPin, operatorSession, operatorSessionRemainingMs, forgetOperatorSession } from './ui.js';
import { projectsView, projectDelay, milestonesView, milestoneCheck, appPath, appNavigation, checkAnswerWords } from './projects-model.js';
import { sendPageAct, PAGE_SIGN_IN } from './owner-send.js';
import { requestId } from './conversation-write-continuity.js';

import { watchRequests } from './project-requests.js';

const DONE_MARK = { pass: '✓', fail: '✗', unknown: '·', waiting: '○' };
/** One sign per state, told apart by its shape as well as its colour; the state's words stand beside it (read aloud on a phone). */
const STATE_MARK = { 'waiting-on-you': '!', 'stopped-retrying': '■', stalled: '×', drifting: '~', 'claims-done': '◐', moving: '→', quiet: '○', paused: '‖', done: '✓' };
/** Rows the person opened stay open across the page's refresh and after a tap re-reads the projects. */
const openRows = new Set();
/** The Paused and Finished folds stay as the person left them across a refresh. */
const foldOpen = { paused: false, finished: false };
/** Ask for an update's answer per project, kept for a minute so a refresh does not wipe what the server said. */
const asked = new Map();
const ASK_KEEP_MS = 60_000;
/** The owner's milestones per project, so a refresh does not make them jump; used only while the PIN unlock lasts. */
const milestones = new Map();
const expandedChoices = new Set();
/** The box now drawn for each project: called when the unlock ends, by the lock or by its time. */
const dateBoxes = new Map();
let lockTimer = null, lockHeard = false;

function bearer() { try { return localStorage.getItem('instar_token') || ''; } catch { return ''; } }

async function post(path, body, session) {
  const headers = { Authorization: `Bearer ${bearer()}`, 'Content-Type': 'application/json', 'X-Instar-Request': '1', ...(session ? { 'X-Instar-Operator-Session': session } : {}) };
  try {
    const r = await fetch(path, { method: 'POST', headers, body: JSON.stringify(body), cache: 'no-store' });
    return { status: r.status, data: await r.json().catch(() => ({})) };
  } catch { return { status: 0, data: {} }; }
}

const UNLOCK = { title: 'Your PIN', explain: 'Attaching a project app needs a recent PIN unlock. It is kept in this page only until it expires.', adapter: 'session' };

/** Taking an app away, or saying no to one, makes access smaller: the page's own sign-in is enough. */
async function takeAway(path, body) {
  return await sendPageAct(path, body, { title: 'Project app', explain: 'This only takes access away.', ...PAGE_SIGN_IN }) || { cancelled: true };
}

/** An owner tap that gives access: unlock first when there is no live operator session; a refused proof unlocks once more. */
async function ownerPost(path, body) {
  let session = operatorSession();
  if (!session) { const a = await askPin(UNLOCK); if (!a || !a.session) return { cancelled: true }; session = a.session; }
  let r = await post(path, body, session);
  if (r.status === 401 || (r.status === 403 && r.data && r.data.error === 'owner-proof-required')) {
    forgetOperatorSession();
    const a = await askPin(UNLOCK);
    if (!a || !a.session) return { cancelled: true };
    r = await post(path, body, a.session);
  }
  return r;
}

function refusal(r) {
  if (!r.status) return 'The server could not be reached. Nothing changed.';
  const d = r.data || {};
  if (d.error === 'owner-proof-required') return 'This needs your PIN unlock. Nothing changed.';
  if (d.error === 'project-apps-off') return 'Project apps are switched off on this agent.';
  return d.detail ? String(d.detail) : `That did not go through (${d.error || `answer ${r.status}`}). Nothing changed.`;
}

function unlockEnded() { expandedChoices.clear(); milestones.clear(); for (const again of [...dateBoxes.values()]) again(); }
function watchUnlock() {
  if (!lockHeard) { lockHeard = true; window.addEventListener('instar-owner-locked', unlockEnded); }
  clearTimeout(lockTimer);
  if (operatorSession()) lockTimer = setTimeout(() => { if (operatorSession()) watchUnlock(); else unlockEnded(); }, operatorSessionRemainingMs() + 50);
}

function drawReview(box, row) {
  if (!row?.source) { box.textContent = 'The next step is not known.'; return; }
  if (row.source === 'missing') { box.textContent = 'No next step recorded.'; return; }
  if (!['native', 'shared'].includes(row.source) || typeof row.words !== 'string' || !row.words.trim()) {
    box.textContent = "The next step couldn't be read.";
    return;
  }
  const shared = row.source === 'shared';
  const title = shared ? 'Shared step' : 'Next step';
  const letters = Array.from(row.words);
  if (letters.length > 120) {
    box.append(el('details', {}, el('summary', { class: 'link-btn', text: title + ' · ' + letters.slice(0, 117).join('') + '…' }),
      el('p', { text: row.words })));
  } else box.append(el('div', { text: title + ' · ' + row.words }));
  const time = Number.isFinite(row.lastAssessmentAt) ? (shared ? 'Reviewed ' : 'Checked automatically ') +
    new Date(row.lastAssessmentAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Review time unknown';
  box.append(el('div', { text: time }));
}

// A short result is ordinary text. Only give the reader a control if there is more to see.
function watchResults(box) {
  const lines = box.querySelectorAll('.milestone-result');
  if (!lines.length || !window.ResizeObserver) return;
  let frame, stopped = false;
  const stop = () => {
    stopped = true;
    observer.disconnect();
    cancelAnimationFrame(frame);
  };
  const measure = () => {
    if (stopped) return;
    if (!box.isConnected) { stop(); return; }
    for (const line of lines) {
      if (!line.clientWidth) continue;
      const words = line.querySelector('span');
      const button = line.querySelector('button');
      // The span's scroll height includes the lines hidden by the clamp.
      const long = words.scrollHeight > 2 * parseFloat(getComputedStyle(words).lineHeight) + 1;
      if (long && !button) {
        line.append(el('button', {
          type: 'button', 'aria-expanded': 'false',
          onclick: ({ currentTarget }) => currentTarget.setAttribute('aria-expanded', String(currentTarget.getAttribute('aria-expanded') !== 'true')),
        }, words));
      } else if (!long && button) {
        const focused = document.activeElement === button;
        button.replaceWith(words);
        if (focused) {
          line.tabIndex = -1;
          line.focus({ preventScroll: true });
          line.addEventListener('blur', () => line.removeAttribute('tabindex'), { once: true });
        }
      }
    }
  };
  // Folding changes the list height. Write outside the resize notification.
  const observer = new window.ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(measure);
  });
  observer.observe(box);
  if (box.isConnected) measure();
  document.fonts?.ready.then(measure);
  return stop;
}

/** Target and forecast of a project's open milestones, read when its row is opened. Nothing is drawn when there is nothing to show. */
function milestonesBox(p) {
  let lockVersion = 0;
  const review = el('div', { class: 'need-sub project-review' });
  review.style.overflowWrap = 'anywhere';
  const box = el('div', { class: 'project-milestones' });
  let delay = null;
  let turn = 0, byPin = false; // An answer counts only for the turn that asked; a lock or a closed row starts another.
  const condition = (milestone) => {
    const item = milestoneCheck(p, milestone);
    if (!item) return null;
    const label = item.mark === 'pass' ? 'Check passed' : 'Done when';
    return el('div', { class: 'need-sub milestone-condition', text: `${label} · ${item.text}` });
  };
  let stopResults;
  const clearResults = () => { stopResults?.(); stopResults = undefined; };
  const draw = (v) => {
    clearResults();
    if (!v) { box.replaceChildren(); return; }
    const note = v.note ? el('p', { class: 'need-sub', text: v.note }) : null;
    if (v.locked) {
      const status = el('span', { class: 'need-sub', role: 'status' });
      // Only this tap asks for the PIN, never the page by itself.
      const b = el('button', { type: 'button', class: 'btn-quiet btn-inline', text: 'Forecast: unlock to see', onclick: async () => {
        const a = await askPin({ ...UNLOCK, explain: 'The forecasts are shown only to you, after a recent PIN unlock. It is kept in this page only until it expires.' });
        if (a && a.session && !await load()) status.textContent = 'The forecasts could not be read. Try again in a minute.';
      } });
      box.replaceChildren(el('p', { class: 'project-checks' }, el('span', { class: 'need-sub', text: v.line }), b, status), ...(note ? [note] : []));
      return;
    }
    const picked = [];
    if (v.picked) {
      const [[summary], ...sections] = v.picked;
      const choice = el('details', { class: 'project-choice', open: expandedChoices.has(p.key) },
        el('summary', { class: 'link-btn', text: summary }),
        ...sections.flatMap(([label, ...lines]) => [el('strong', { text: label }), ...lines.map(text => el('p', { class: 'need-sub', text }))]));
      choice.addEventListener('toggle', () => {
        if (choice.isConnected) choice.open ? expandedChoices.add(p.key) : expandedChoices.delete(p.key);
      });
      picked.push(choice);
    }
    box.replaceChildren(...picked, el('ul', { class: 'project-done', 'aria-label': 'Open milestones' }, v.rows.map((m) => el('li', {},
      el('span', { text: m.title }),
      el('div', { class: 'project-dates' },
        el('span', { class: 'need-sub', text: m.target }),
        m.text ? el('details', {}, el('summary', { class: 'link-btn', text: m.forecast }), el('p', { class: 'need-sub', text: m.text })) : el('span', { class: 'need-sub', text: m.forecast })),
      m.result ? el('div', { class: 'need-sub milestone-result' },
        el('span', { text: `Done when · Set by the project · ${m.result}` })) : null,
      condition(m)))), ...(note ? [note] : []));
    stopResults = watchResults(box);
  };
  /** True once the owner's view is drawn. */
  const load = async () => {
    review.replaceChildren();
    const mine = ++turn, session = operatorSession(), token = bearer(), lock = lockVersion;
    const current = () => mine === turn && box.isConnected && token === bearer() && (!session || session === operatorSession());
    const showDelay = (data, unreadable) => {
      const line = projectDelay(p, data, unreadable);
      if (line) {
        delay = el('p', { class: 'need-sub project-delay', text: line });
        box.before(delay);
      }
    };
    delay?.remove();
    if (session) { byPin = true; watchUnlock(); }
    const url = '/work/projects/' + encodeURIComponent(p.key) + '/momentum';
    const options = { headers: { Authorization: 'Bearer ' + token, ...(session ? { 'X-Instar-Operator-Session': session } : {}) }, cache: 'no-store' };
    const failed = { source: 'unreadable' };
    const readReview = async () => {
      try {
        const r = await fetch(url + '?review=1', options);
        if (r.status === 401 || r.status === 403) return null;
        return r.ok ? await r.json() : failed;
      } catch { return failed; }
    };
    let pending;
    try {
      const r = await fetch(url, options);
      if (!current()) return false;
      // Start only after the detail response arrives. Either body may finish first.
      if (r.ok || r.status >= 500) pending = readReview();
      const data = r.ok || r.status === 503 ? await r.json() : null;
      const v = r.ok && data ? milestonesView(data) : null;
      if (!current()) return false;
      if (v && !v.locked) milestones.set(p.key, v); else milestones.delete(p.key);
      // A failed read leaves what stands there; off, or nothing to show, is today's page.
      if (r.ok || r.status === 503) draw(v);
      const off = r.status === 503 && data?.error === 'project-momentum-off';
      if (r.ok || (r.status >= 500 && !off)) showDelay(data, !r.ok || !data);
      if (pending && !off && data?.view !== 'neutral') void pending.then(row => {
        if (current() && lock === lockVersion && row) drawReview(review, r.ok && data?.view === 'full' ? row : failed);
      });
      return !!v && !v.locked;
    } catch {
      if (current()) {
        showDelay(null, true);
        void (pending ?? readReview()).then(row => { if (current() && lock === lockVersion && row) drawReview(review, failed); });
      }
      return false;
    }
  };
  /** Nothing of the owner's view stays, in the page or in memory. */
  const forget = () => { clearResults(); turn += 1; review.replaceChildren(); byPin = false; milestones.delete(p.key); delay?.remove(); box.replaceChildren(); };
  // The view of the short-lived dashboard sign-in does not hang on the PIN, so it stays.
  if (!lockHeard) { lockHeard = true; window.addEventListener('instar-owner-locked', unlockEnded); }
  dateBoxes.set(p.key, () => { lockVersion++; if (!byPin) { review.replaceChildren(); return; } forget(); if (box.isConnected) void load(); });
  if (operatorSession() && milestones.has(p.key)) { byPin = true; watchUnlock(); draw(milestones.get(p.key)); } else milestones.delete(p.key);
  return { box, review, load, forget };
}

/** Open an app: report the tap (fire and forget, app ref only), then go to its page. */
function openApp(ev, projectKey, app) {
  ev.preventDefault(); ev.stopPropagation(); // a tap on the collapsed line must not also fold the row
  void post(appPath(projectKey, app.appRef, 'opened'), {}).catch(() => {});
  const nav = appNavigation(app.href);
  if (!nav) return;
  if (nav.kind === 'hash') location.hash = nav.href; else location.assign(nav.href);
}

function openLink(projectKey, app, cls = 'btn-quiet btn-inline project-open') {
  return el('a', { class: cls, href: app.href, text: app.label, onclick: (ev) => openApp(ev, projectKey, app) });
}

/** A summary line ("headline · as of 14:05", "Reading the board…", or the reason with its action). */
function summaryEl(line, cls) {
  return el('span', { class: `${cls} app-${line.state}` },
    el('span', { text: line.text }),
    line.action ? el('a', { class: 'link-btn project-app-action', href: line.action.href, text: line.action.label,
      onclick: (ev) => { ev.preventDefault(); ev.stopPropagation(); location.hash = line.action.href; } }) : null);
}

function cardLine(c) {
  return el('li', { class: 'project-card' },
    el('a', { href: c.href, text: c.title }),
    c.sub ? el('span', { class: 'need-sub', text: ` · ${c.sub}` }) : null,
    c.chatHref ? el('a', { class: 'link-btn project-chat', href: c.chatHref, text: 'Conversation' }) : null);
}

/** One button that sends a write; while it runs the row's buttons are off, and the outcome is said in the row. */
function actButton(label, cls, run, ctx) {
  const b = el('button', { type: 'button', class: cls, text: label });
  b.addEventListener('click', async () => {
    const row = b.closest('.project-apps-detail');
    const buttons = row ? [...row.querySelectorAll('button')] : [b];
    buttons.forEach((x) => { x.disabled = true; });
    ctx.say('Sending…');
    const r = await run();
    buttons.forEach((x) => { x.disabled = false; });
    if (r.cancelled) { ctx.say(''); return; }
    if (r.status >= 200 && r.status < 300) { ctx.say('Done.'); ctx.reload(); return; }
    ctx.say(refusal(r));
  });
  return b;
}

function appsDetail(p, ctx) {
  const v = p.apps;
  const answer = (ref, ans) => (ans === 'detach' || ans === 'decline' ? takeAway : ownerPost)(appPath(p.key, ref, 'answer'), { answer: ans, requestId: requestId() });
  const pinAct = (ref, act) => post(appPath(p.key, ref, 'pin-retry'), { action: act }, operatorSession());
  const status = el('p', { class: 'need-sub project-apps-status', role: 'status' });
  const c = { ...ctx, say: (t) => { status.textContent = t; } };
  const parts = [];

  for (const o of v.offers) {
    parts.push(el('div', { class: 'project-offer' },
      el('p', { class: 'project-offer-title', text: o.label }),
      o.whyFirst ? el('p', { class: 'need-sub project-offer-why', text: `Your agent's reason: ${o.whyFirst}` }) : null,
      o.whyRest ? el('details', { class: 'project-offer-more' }, el('summary', { class: 'link-btn', text: 'More of the reason' }), el('p', { class: 'need-sub', text: o.whyRest })) : null,
      el('div', { class: 'project-app-buttons' },
        actButton('Attach', 'btn-primary btn-inline', () => answer(o.appRef, 'attach'), c),
        actButton('No thanks', 'btn-quiet btn-inline', () => answer(o.appRef, 'decline'), c))));
  }

  if (v.apps.length) {
    parts.push(el('ul', { class: 'project-apps-list', 'aria-label': 'Apps' }, v.apps.map((a) => el('li', { class: 'project-app' },
      el('span', { class: 'project-app-name', text: a.title }),
      summaryEl(a.line, 'need-sub project-app-summary'),
      el('div', { class: 'project-app-buttons' },
        a.href ? openLink(p.key, a) : null,
        actButton('Remove', 'btn-quiet btn-inline', () => answer(a.appRef, 'detach'), c))))));
  }

  for (const pin of v.pins) {
    parts.push(el('div', { class: `project-app-pin tone-${pin.tone}` },
      el('span', { text: v.apps.length > 1 ? `${pin.title}: ${pin.text}` : pin.text }),
      pin.action ? actButton(pin.action.label, 'btn-quiet btn-inline', () => pinAct(pin.appRef, pin.action.act), c) : null));
  }

  if (v.addable.length) {
    parts.push(el('details', { class: 'project-add-app' },
      el('summary', { class: 'link-btn', text: 'Add app' }),
      el('ul', { class: 'project-apps-list' }, v.addable.map((x) => el('li', { class: 'project-app' },
        el('span', { class: 'project-app-name', text: x.title }),
        x.note ? el('span', { class: 'need-sub', text: x.note }) : null,
        el('div', { class: 'project-app-buttons' }, actButton('Add', 'btn-quiet btn-inline', () => answer(x.appRef, 'attach'), c)))))));
  }

  if (v.answers.length) {
    parts.push(el('details', { class: 'project-app-answers' },
      el('summary', { class: 'link-btn', text: 'Recent answers' }),
      el('ul', { class: 'project-apps-list' }, v.answers.map((a) => el('li', { class: 'need-sub', text: a.text })))));
  }

  if (!parts.length) return null;
  return el('div', { class: 'project-apps-detail', tabindex: '-1', id: `apps-${p.key.replace(/[^A-Za-z0-9_-]/g, '-')}` }, parts, status);
}

function projectRow(p, ctx) {
  const v = p.apps;
  const dates = milestonesBox(p);
  // Folded, a row is its state, its name and what it needs from you; counts, reasons and the report stand in the opened row.
  let details;
  const more = v.more ? el('button', { type: 'button', class: 'btn-quiet btn-inline project-open', text: 'More apps', onclick: (ev) => {
    ev.preventDefault(); ev.stopPropagation();
    details.open = true;
    const box = details.querySelector('.project-apps-detail');
    // An operator's tap, never a refresh: focus brings the apps box into view and moves keyboard focus
    // there (F12: pages never call scrollIntoView themselves).
    if (box && box.focus) box.focus();
  } }) : null;
  const summary = el('summary', { class: 'project-summary' },
    el('span', { class: 'project-mark', 'aria-hidden': 'true', text: STATE_MARK[p.state] || (p.tracked ? '?' : '•') }),
    el('span', { class: 'project-text' },
      el('span', { class: 'project-title', text: p.title }),
      el('span', { class: 'project-state', text: p.stateWords }),
      p.waitingLine && p.nextLine !== `Next: ${p.waitingLine.trim()}` ? el('span', { class: 'project-report', text: p.waitingLine }) : null,
      p.nextLine && !p.nextHref ? el('span', { class: 'project-report project-next', text: p.nextLine }) : null,
      p.earlier.map((e) => el('span', { class: 'project-report', text: e.text })),
      v.headline ? summaryEl(v.headline, 'project-app-line') : null,
      v.hint ? el('span', { class: 'project-app-hint', text: v.hint }) : null,
      v.buttons.length ? el('span', { class: 'project-app-buttons' }, v.buttons.map((a) => openLink(p.key, a)), more) : null),
    el('span', { class: 'chev', 'aria-hidden': 'true', text: '›' }));
  details = el('details', { class: `project-row tone-${p.tone}`, 'data-project': p.key, open: openRows.has(p.key) },
    summary,
    el('div', { class: 'project-body' },
      p.stopCause ? el('p', { class: 'need-sub', text: p.stopCause }) : null,
      el('p', { class: 'need-sub project-facts', text: [p.stateWords, p.doneLine, p.cardsLine].filter(Boolean).join(' · ') }),
      p.workLine ? el('p', { class: 'need-sub project-last-work', text: p.workLine }) : null,
      p.stoppedLine ? el('p', { class: 'card-line', text: p.stoppedLine }) : null,
      p.pausedLine ? el('p', { class: 'need-sub', text: p.pausedLine }) : null,
      p.whyLine ? el('p', { class: 'need-sub', text: p.whyLine }) : null,
      p.reportLine && p.reportLine !== p.waitingLine && p.reportLine !== p.stoppedLine ? el('p', { class: 'card-line project-latest', text: `Latest report: ${p.reportLine}` }) : null,
      p.goal ? el('p', { class: 'project-goal', text: p.goal }) : null,
      dates.review,
      dates.box,
      p.checksLine || p.checkNow ? checkNowRow(p) : null,
      p.phoneLine || p.finishWhy ? el('p', { class: 'need-sub project-phone', text: [p.phoneLine, p.finishWhy ? `Finish: ${p.finishWhy}` : null].filter(Boolean).join(' ') }) : null,
      v.has ? appsDetail(p, ctx) : null,
      p.doneItems.length ? el('ul', { class: 'project-done', 'aria-label': 'Done when' },
        p.doneItems.map((i) => el('li', { class: `done-${i.mark}` }, el('span', { class: 'done-mark', 'aria-hidden': 'true', text: DONE_MARK[i.mark] }), el('span', { text: ` ${i.text}` }),
          i.words ? el('span', { class: 'need-sub', text: ` · ${i.words}` }) : null,
          i.measured ? measuredDetail(i.measured) : null))) : null,
      p.cards.length ? el('ul', { class: 'project-cards', 'aria-label': 'Cards' }, p.cards.map(cardLine)) : el('p', { class: 'need-sub project-no-cards', text: 'No cards yet.' }),
      p.moreCards ? el('p', { class: 'need-sub', text: `${p.moreCards} more cards` }) : null,
      p.chatHref ? el('p', {}, el('a', { class: 'link-btn', href: p.chatHref, text: 'Open the project conversation' })) : null,
      p.earlier.map((e) => (e.href ? el('p', {}, el('a', { class: 'link-btn', href: e.href, text: 'Open the earlier conversation' })) : null))));
  let datesRead = false;
  const readDates = () => {
    if (!details.open) { datesRead = false; dates.forget(); } else if (!datesRead) { datesRead = true; void dates.load(); }
  };
  details.addEventListener('toggle', () => { if (details.open) openRows.add(p.key); else openRows.delete(p.key); readDates(); });
  if (details.open) readDates(); // A row that was left open is drawn open, without a toggle.
  return p.nextHref ? el('div', { class: 'project-decision' }, details,
    el('a', { class: 'project-next', href: p.nextHref, text: p.nextLine })) : details;
}

/** One measured item's evidence, folded, and the owner's way to take the decision back (the notice's own link). */
function measuredDetail(m) {
  return el('details', { class: 'project-measured' },
    el('summary', { class: 'link-btn', text: 'Evidence' }),
    el('p', { class: 'project-measured-result', text: m.result }),
    m.restore ? el('a', { class: 'btn-quiet btn-inline project-restore', href: m.restore, target: '_blank', rel: 'noopener noreferrer', text: 'This is my decision' }) : null,
    m.lines.map((t) => el('p', { class: 'need-sub', text: t })),
    m.reviewHref ? el('a', { class: 'link-btn', href: m.reviewHref, text: 'Open the conversation that reviewed it' }) : null);
}

/** When it was checked, when it is next checked, and Ask for an update (no PIN: it approves nothing, spec §3.2). */
function checkNowRow(p) {
  const kept = asked.get(p.key);
  const status = el('span', { class: 'need-sub project-check-status', role: 'status', text: kept && Date.now() - kept.at < ASK_KEEP_MS ? kept.words : '' });
  const kids = [p.checksLine ? el('span', { class: 'need-sub', text: p.checksLine }) : null];
  if (p.checkNow && p.checkNow.allowed) {
    const b = el('button', { type: 'button', class: 'btn-quiet btn-inline project-check-now', text: 'Ask for an update' });
    b.addEventListener('click', async (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      b.disabled = true; status.textContent = 'Asking…';
      const r = await post('/work/projects/check', { key: p.key });
      const w = checkAnswerWords(r.status, r.data);
      status.textContent = w.words;
      b.disabled = false;
      if (w.ok) { asked.set(p.key, { words: w.words, at: Date.now() }); const wrap = b.closest('.projects-section'); if (wrap) setTimeout(() => reloadSection(wrap), 1500); }
    });
    kids.push(b);
  } else if (p.checkNow && p.checkNow.why) kids.push(el('span', { class: 'need-sub', text: p.checkNow.why }));
  kids.push(status);
  return el('p', { class: 'project-checks' }, kids);
}

/** After a tap: read the projects again and redraw this section in place (the row stays open). */
async function reloadSection(wrap) {
  try {
    const r = await fetch('/work/projects', { headers: { Authorization: `Bearer ${bearer()}` }, cache: 'no-store' });
    if (!r.ok) return;
    const data = await r.json();
    if (wrap.isConnected) wrap.replaceWith(projectsSection(data));
  } catch { /* the page's own refresh reads it again */ }
}

/** The project a link asked to open (`?project=<key>`, from the conversation list's "Open project"), focused once per link. */
let focusedFor = '';
/** The Projects section, or null when the answer cannot be read and the board is the only thing to show. */
export function projectsSection(data, { openKey = null } = {}) {
  const v = projectsView(data);
  if (!openKey) focusedFor = '';
  if (openKey && v.ok && [...v.active, ...v.paused, ...v.finished].some((p) => p.key === openKey)) openRows.add(openKey);
  const wrap = el('section', { class: 'list-section projects-section', id: 'sec-projects' },
    el('div', { class: 'list-head' }, el('h2', { class: 'eyebrow', text: 'Projects' }), v.ok ? el('span', { class: 'list-count', text: String(v.count) }) : null));
  if (!v.ok) { wrap.append(el('p', { class: 'need-sub', text: 'The projects could not be read, so this may not be everything.' })); return wrap; }
  if (Number.isFinite(data.projectsAsOf)) {
    const date = new Date(data.projectsAsOf);
    wrap.append(el('p', { class: 'need-sub', text: `Projects as of ${date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}, ${date.toLocaleDateString()}` }));
  }
  const ctx = { reload: () => reloadSection(wrap) };
  const row = (p) => projectRow(p, ctx);
  if (v.line) wrap.append(el('p', { class: 'need-sub', role: 'status', text: v.line }));
  if (v.off) wrap.append(el('p', { class: 'empty-line', text: 'Project tracking (the Chief of Staff) is not switched on for this agent.' }));
  if (v.empty) wrap.append(el('p', { class: 'empty-line', text: 'No projects are being tracked yet.' }));
  for (const p of v.active) wrap.append(row(p));
  for (const [name, words] of [['paused', 'Paused'], ['finished', 'Finished']]) {
    if (!v[name].length) continue;
    const fold = el('details', { class: `projects-fold projects-${name}`, open: foldOpen[name] });
    fold.addEventListener('toggle', () => { foldOpen[name] = fold.open; });
    wrap.append(fold);
    fold.append(
      el('summary', { class: 'eyebrow' }, el('span', { text: `${words} (${v[name].length})` }), el('span', { class: 'chev', 'aria-hidden': 'true', text: '›' })),
      ...v[name].map(row));
  }
  if (openKey && v.ok && focusedFor !== openKey) {
    // The operator tapped "Open project": open that row and move focus to it, once (a refresh never moves the page).
    const target = [...wrap.querySelectorAll('details.project-row')].find((d) => d.getAttribute('data-project') === openKey);
    if (target) {
      focusedFor = openKey;
      const fin = target.closest('details.projects-fold');
      if (fin) fin.open = true;
      setTimeout(() => { const s = target.querySelector('summary'); if (s && s.isConnected && s.focus) s.focus(); }, 0);
    }
  }
  if (v.loose.length) {
    wrap.append(el('details', { class: 'projects-loose' },
      el('summary', { class: 'eyebrow', text: `Cards in no project (${v.loose.length})` }),
      el('ul', { class: 'project-cards' }, v.loose.map(cardLine))));
  }
  watchRequests(wrap, data, bearer);
  return wrap;
}
