// Work board page (docs/specs/work-board-asks.md §7 "Console page Work").
// The first screen is the lane Waiting on you: one row per card with what is needed and its
// buttons. Then With the agent, Waiting on others, Done (paged) and Archived, then the owner's
// settings. Opening a card shows everything a tap covers. Every tap first shows exactly what it
// covers (§4), then sends the card's own binding fields; the PIN is asked for only when the server says so.
//
// SAFETY: every value from the server goes through textContent via el(), except a card's need,
// which is light Markdown: it only reaches the page as a DOM fragment DOMPurify produced from a
// short allow-list (no images, no raw HTML). Without the formatter it is shown as plain text.

import { el, setKids, pageHead, sheet, closeSheet, note, cantTell, firstPaint, markNeed, askPin, toast, keepDraft, draftFor, dropDraft, sheetIsOpen } from './ui.js';
import { sendAsOwner } from './owner-send.js';
import { cardAppLinkControl, cardCopyLinkControl } from './work-app-link.js';
import { hashFor, listMeta, listRows, refFromQuery, refString } from './chats-model.js';
import { prepareQuestion } from './promises.js';
import { projectsSection } from './projects.js';
import { cardHref, conversationHref } from './projects-model.js';
import { workDiscoveryPanel } from './work-discovery.js';
import {
  LANES, actionLabel, readBoard, readMyBoard, notStartedTag, headline, pickupLine, behindLine, machineWords, isOff, cardRow, cardActions, phoneOnlyLine, nativeCardRequest, phoneOutcome, PHONE_WORDS, tapBody, tapCovers, pinExplain,
  cardSourceLink, cardProjectLink, refusalWords, donePageFrom, cardFromQuery, cardsInQuery, donePaging, evidenceByItem, linkLines, principalWords,
  byWords, approvalWords, tapWords, capacityWords, whenWords, POLICIES, SETTING_FIELDS, settingValue, settingsPatch, policyPinExplain,
  damagedCardLink, cardBrief, CHECK_LOOK, statusChip, waitingWords, tileAsk, neutralProjectAnswer, closesProject, closeWords, closedByYes, yesOutcome, YES_CLOSE, questionAfterApproval, rankActions, chatLines, messagesPathOf,
  OUTWARD_WORDS, ASK_KIND_WORDS, ASK_KIND_MAX, askKindOf, stopAskingLine, askAgainLine, CLOSE_WORDS, CLOSE_TITLES, CLOSE_NOTE_MAX, closeoutLine, turnOf, coversWords, chiefOfStaffCard, CHIEF_OF_STAFF_WORDS,
} from './work-model.js';

const EYEBROW = 'Work · Work board';
let readFn = null;          // the page's own authenticated GET, for an opened card's conversation
const workLinkVisits = new WeakMap(); // once per navigation, not on every periodic refresh
const workRenders = new WeakMap();

function bearer() { try { return localStorage.getItem('instar_token') || ''; } catch { return ''; } }

/** POST with the bearer token; the full refusal body comes back so a stale card can say why. */
async function send(path, body, signal, extraHeaders) {
  const headers = { ...extraHeaders, Authorization: `Bearer ${bearer()}`, 'Content-Type': 'application/json', 'X-Instar-Request': '1' };
  try {
    const r = await fetch(path, { method: 'POST', headers, body: JSON.stringify(body), signal });
    return { status: r.status, data: await r.json().catch(() => ({})) };
  } catch { return { status: 0, data: {} }; }
}

function clearCardFromHash(visit) {
  const h = location.hash || '';
  const i = h.indexOf('?');
  if (i < 0) return;
  const params = new URLSearchParams(h.slice(i + 1));
  if (!params.has('card')) return;
  params.delete('card');
  const rest = params.toString();
  try {
    history.replaceState(history.state, '', `${location.pathname}${location.search}${h.slice(0, i)}${rest ? `?${rest}` : ''}`);
    // replaceState fires no hashchange, so the once-per-navigation guard is reset here: a later tap on the same
    // link is a new navigation and opens the card again.
    if (visit) visit.opened = null;
  } catch { /* the address stays; the once-only guard still holds */ }
}

function elapsedWords(ms) {
  const n = Math.abs(ms);
  if (n < 60000) return 'less than a minute';
  const [unit, size] = n < 3600000 ? ['minute', 60000] : n < 86400000 ? ['hour', 3600000] : ['day', 86400000];
  const value = Math.round(n / size * 10) / 10;
  return value + ' ' + unit + (value === 1 ? '' : 's');
}

function handedOverPanel(get) {
  const body = el('div', { class: 'work-handover-body', id: 'work-handover-body', 'aria-live': 'polite', hidden: true });
  const head = el('button', { class: 'list-head', type: 'button', 'aria-expanded': 'false', 'aria-controls': body.id },
    el('h2', { class: 'eyebrow', text: 'Handed-over work' }),
    el('span', { class: 'chev', 'aria-hidden': 'true', text: '›' }));
  const panel = el('section', { class: 'list-section work-handover' }, head, body);
  let loading = false;
  head.addEventListener('click', async () => {
    body.hidden = !body.hidden;
    head.setAttribute('aria-expanded', String(!body.hidden));
    if (body.hidden || loading) return;
    loading = true;
    setKids(body, note('Checking delivery records…'));
    try {
      const result = await get('/follow-through/summary');
      if (!panel.isConnected) return;
      const data = result.ok && result.data;
      const h = data?.handedOverWork;
      if (!h || !Number.isInteger(h.total) || !Number.isInteger(h.count) ||
          h.count + h.noRecordedDelivery !== h.total || !data.coverage ||
          (h.count && ![h.medianDelayMs, h.medianDurationMs, h.p90DurationMs].every(Number.isFinite))) {
        setKids(body, note('Delivery records are unavailable. Close and reopen to try again.'));
        return;
      }
      const lines = [];
      const line = (text, style = 'wc-body') => el('p', { class: style, text });
      const partial = !data.coverage.complete;
      if (partial) lines.push(line('Partial results. Some machines could not be read.', 'handover-warning'));
      if (h.total) {
        lines.push(el('p', { class: 'wc-body' },
          el('strong', { class: 'handover-count', text: h.count + ' of ' + h.total }),
          (h.total === 1 ? ' order' : ' orders') + ' originally due in the last seven days had a recorded delivery.'),
          line('Who delivered is not proven in these records. Work may be complete without a recorded delivery.'),
          line('No recorded delivery for ' + h.noRecordedDelivery + '.'));
      } else {
        lines.push(line(partial ? 'No matching orders were found on the machines we could check.'
          : 'No orders qualified in the last seven days.'));
      }
      if (h.count) {
        const timing = h.medianDelayMs === 0 ? 'on time' : elapsedWords(h.medianDelayMs) + (h.medianDelayMs < 0 ? ' early' : ' late');
        lines.push(line('Median delivery was ' + timing + ' against the original deadline.'),
          line('From assignment to delivery, the median was ' + elapsedWords(h.medianDurationMs) +
          '. The 90th percentile was ' + elapsedWords(h.p90DurationMs) + '.'));
      }
      const omitted = [];
      if (h.neverGiven) omitted.push('Dates only read out of letters, never given as orders, are left out (' + h.neverGiven + ').');
      if (h.excluded) omitted.push('Records with unusable dates were left out (' + h.excluded + ').');
      omitted.push('Dismissed and withdrawn orders are excluded.');
      setKids(body, ...lines, line(omitted.join(' '), 'need-sub'));
    } catch {
      setKids(body, note('Delivery records are unavailable. Close and reopen to try again.'));
    } finally { loading = false; }
  });
  return panel;
}

function queryOf() { const h = location.hash || ''; const i = h.indexOf('?'); return i >= 0 ? h.slice(i + 1) : ''; }

export async function renderWork(main, ctx) {
  let visit = workLinkVisits.get(window);
  if (!visit) {
    visit = { opened: null };
    workLinkVisits.set(window, visit);
    window.addEventListener('hashchange', () => { visit.opened = null; });
  }
  const run = {};
  workRenders.set(main, run);
  const { get } = ctx;
  readFn = get;
  const refresh = async () => { if (main.isConnected) await renderWork(main, ctx); };
  firstPaint(main, el('section', { class: 'hero page-hero' }, el('div', { class: 'eyebrow', text: EYEBROW }), el('h1', { class: 'page-title skeleton', text: 'Loading the work board' })));
  const query = queryOf();
  const page = donePageFrom(query);
  const agentView = new URLSearchParams(query).get('view') === 'agent';
  const boardParams = new URLSearchParams();
  if (page) boardParams.set('donePage', String(page));
  if (agentView) boardParams.set('view', 'agent');
  const boardPath = '/work-board' + (boardParams.size ? '?' + boardParams : '');
  // Projects (work-front-doors stage 2a) are read alongside the board; a failed read is named, never empty.
  const [r, pr] = await Promise.all([get(boardPath), page || agentView ? Promise.resolve(null) : get('/work/projects')]);
  if (workRenders.get(main) !== run || ctx.isCurrent?.() === false) return;
  const discovery = agentView ? null : workDiscoveryPanel({
    send, sessionToken: bearer, isCurrent: ctx.isCurrent, onDispose: ctx.onDispose,
  });
  // "Open project" from the conversation list arrives as ?project=<key>: that project's row opens.
  const openKey = (() => { try { return new URLSearchParams(query).get('project'); } catch { return null; } })();
  const projects = pr ? projectsSection(pr.ok ? pr.data : null, { openKey }) : null;
  if (!r.ok) {
    setKids(main, isOff(r)
      ? el('section', {}, el('div', { class: 'eyebrow', text: EYEBROW }), el('h1', { text: 'The work board is not switched on for this agent.' }), discovery, projects)
      : el('div', {}, cantTell(`The work board could not be read: ${r.reason || 'no answer'}.`), discovery, projects));
    return;
  }
  const board = readBoard(r.data);
  if (!board.ok) { setKids(main, cantTell('The work board answered, but not in a shape this page can read, so it cannot say what is waiting on you.'), discovery); return; }

  const waiting = board.lanes['waiting-on-you'];
  // My board (work-board-my-board): the cards that need the reader, each once under its most pressing reason, then
  // the lanes for every other card. An agent that sends no My board gets the lanes as before.
  const mine = readMyBoard(r.data, board.lanes);
  const notMine = (cards) => (mine ? cards.filter((c) => !mine.ids.has(c.id)) : cards);
  let lead;
  if (mine && mine.sections.length) {
    lead = mine.sections.map((s) => myBoardSection(s, refresh));
    markNeed(lead[0], 'workBoard');
    // Every card waiting on the reader has a reason, so this lane is normally empty here; a card the agent left
    // off My board is still shown rather than lost.
    const rest = notMine(waiting.cards);
    if (rest.length) lead.push(laneSection(LANES[0], rest, refresh, { lead: true }));
  } else if (waiting.cards.length || waiting.more) {
    lead = laneSection(LANES[0], waiting.cards, refresh, { lead: true, count: waiting.cards.length + waiting.more });
    if (waiting.cards.length) markNeed(lead, 'workBoard');
    if (waiting.more) lead.append(el('p', { class: 'need-sub', text: `${waiting.more} more waiting` }));
  }

  // Each waiting card opens on a click and carries its own buttons.
  // warning-path: row
  const head = pageHead({ eyebrow: EYEBROW, headline: agentView ? 'The agent’s internal cards' : headline(board), sub: agentView ? 'Work the agent manages, with its current status.' : null, tone: board.waitingOnYou ? 'attn' : 'ok', noAsk: true });
  const notes = [behindLine(board.behind), pickupLine(board.pickups)].filter(Boolean).map((t) => note(t));

  const done = board.lanes.done;
  const paging = donePaging(done.total, page);
  const doneSec = laneSection(LANES[3], done.cards, refresh, { count: done.total, folded: true, open: page > 0 });
  const doneBody = doneSec.querySelector('.work-lane-body');
  if (paging.line) doneBody.append(el('p', { class: 'need-sub', text: paging.line }));
  const pager = [paging.prev, paging.next].filter(Boolean).map((p) => el('a', { class: 'link-btn', href: agentView ? p.href + (p.href.includes('?') ? '&' : '?') + 'view=agent' : p.href, text: p.text }));
  if (pager.length) doneBody.append(el('p', { class: 'confirm-row' }, pager));

  setKids(main, el('div', { class: 'work-page' },
    head,
    agentView ? viewLink('#/work/board', 'Back to your work') : null,
    agentView ? note('Internal work stays here. It does not add to your requests or conversations.') : null,
    lead,
    notes,
    // Projects come right after what is waiting on you (a page leads with the need), before the search and the other lanes.
    projects,
    agentView ? null : viewLink('#/work/board?view=agent', 'View the agent’s internal cards'),
    discovery,
    laneSection(LANES[1], notMine(board.lanes['with-agent'].cards), refresh),
    laneSection(LANES[2], notMine(board.lanes['waiting-on-others'].cards), refresh),
    doneSec,
    agentView ? handedOverPanel(get) : null,
    laneSection(LANES[4], board.lanes.archived.cards, refresh, { count: board.lanes.archived.total, folded: true }),
    board.settings ? settingsPanel(board, refresh) : null,
  ));

  // A link that names two different cards opens neither: the page says so and lets the person choose.
  const named = cardsInQuery(query);
  if (named.length > 1) main.prepend(cardConflict(named, board));

  // A link to one card (Home's row) opens it once.
  const want = cardFromQuery(query);
  if (want && visit.opened !== want) {
    const all = LANES.flatMap((l) => board.lanes[l.id].cards);
    let c = all.find((x) => x.id === want);
    if (!c) {
      const result = await get(`/work-board/cards/${encodeURIComponent(want)}`);
      if (workRenders.get(main) !== run || queryOf() !== query || !main.isConnected) return;
      if (result.ok && result.data?.card?.id === want && typeof result.data.card.title === 'string') c = result.data.card;
      else {
        // The card stays in the address here, so "Try again" can read it again.
        main.prepend(note(result.status === 404 ? 'This card is no longer available here.' : 'This card could not be loaded. Try again.'));
        main.prepend(el('button', { type: 'button', class: 'btn-quiet btn-inline', text: 'Try again', onclick: refresh }));
        return;
      }
    }
    visit.opened = want;
    openCard(c, refresh);
    // Take the card out of the address once it is open, so the same link (a Needs-you row's card link) opens it
    // again on a later tap; the page's own refresh still never reopens a card the person closed.
    clearCardFromHash(visit);
  }
  // Without this the plain board opens and nobody learns that the card they were sent was not opened.
  if (damagedCardLink(query)) main.prepend(el('div', { role: 'alert' }, note('This card link is incomplete or damaged, so no card was opened. Look for the card on the board, or ask whoever sent the link for a new one.')));
}

const viewLink = (href, text) => el('p', { class: 'confirm-row' }, el('a', { class: 'btn-quiet btn-inline', href, text }));

function cardConflict(named, board) {
  const all = LANES.flatMap((l) => board.lanes[l.id].cards);
  const choices = named.map((id, i) => ({ id, card: all.find((x) => x.id === id), nth: i + 1 }))
    .filter((c) => cardFromQuery(`card=${encodeURIComponent(c.id)}`));
  return el('section', { class: 'need-card work-link-conflict', role: 'alert' },
    el('p', { class: 'need-title', text: `This link names ${named.length} different cards.` }),
    el('p', { class: 'need-sub', text: choices.length ? 'None of them was opened, because the link does not say which one is meant. Choose the card you want, or ask whoever sent it for a new link.' : 'None of them could be opened. Ask whoever sent it for a new link.' }),
    choices.map((c) => el('a', { class: 'btn-quiet btn-inline', href: `#/work/board?card=${encodeURIComponent(c.id)}`, text: c.card ? `Open “${String(c.card.title || 'Card')}”` : `Open card ${c.nth} in the link` })));
}

function laneSection(lane, cards, refresh, { lead = false, count, folded = false, open = false } = {}) {
  const bodyId = `work-lane-${lane.id}`;
  const head = el(folded ? 'button' : 'div', {
    class: 'list-head', type: folded ? 'button' : null,
    'aria-expanded': folded ? String(open) : null, 'aria-controls': folded ? bodyId : null,
  }, el('h2', { class: 'eyebrow', text: lane.label }), el('span', { class: 'list-count', text: String(count ?? cards.length) }),
  folded ? el('span', { class: 'chev', 'aria-hidden': 'true', text: '›' }) : null);
  const body = el('div', { class: 'work-lane-body', id: bodyId, hidden: folded && !open });
  if (!cards.length) body.append(el('p', { class: 'empty-line', text: lane.empty }));
  for (const c of cards) body.append(cardRowNode(c, refresh, lead));
  if (folded) head.addEventListener('click', () => {
    body.hidden = !body.hidden;
    head.setAttribute('aria-expanded', String(!body.hidden));
  });
  const wrap = el('section', { class: 'list-section work-lane', id: `sec-${lane.id}` }, head, body);
  return wrap;
}

/** One My board section: its words and count, its cards (untouched first, as the agent ordered them), and "And N more". */
function myBoardSection(s, refresh) {
  const body = el('div', { class: 'work-lane-body', id: `work-mine-${s.reason}` });
  for (const c of s.cards) body.append(cardRowNode(c, refresh, s.lead, { tagNotStarted: true }));
  if (s.more) body.append(el('p', { class: 'need-sub work-more', text: `And ${s.more} more` }));
  const head = el('div', { class: 'list-head' }, el('h2', { class: 'eyebrow', text: s.words }), el('span', { class: 'list-count', text: String(s.cards.length + s.more) }));
  return el('section', { class: 'list-section work-lane work-mine', id: `sec-mine-${s.reason}`, 'data-reason': s.reason }, head, body);
}

function questionLine(card, ranked, ask, title) {
  const text = card.question?.text;
  if (!text || text === ask || text === title) return null;
  if (ranked.primary?.action !== 'answer' && !ranked.secondary.some(a => a.action === 'answer')) return null;
  // Project closure already shows the ask above the choices and the consequences below.
  if (closesProject(card) && ask && text.startsWith(ask)) return null;
  return el('p', { class: 'wc-ask', text });
}

// The question of a card that still waits for its approval stands under Approve, which comes first. A card that only
// the phone approves has no Approve here, so it gets no such line.
function questionNext(card, ranked, ask, title) {
  const text = ranked.primary?.action !== 'approve' ? '' : questionAfterApproval(card, [ask, title].includes(card.question?.text));
  return text ? el('p', { class: 'need-sub work-question-next', text }) : null;
}

// A tile: its status, the title, one line saying what it asks, how long it has waited, and one main button.
// Everything else (the other buttons, the details) is one tap away in the opened card.
function cardRowNode(card, refresh, lead, { tagNotStarted = false } = {}) {
  const r = cardRow(card);
  const brief = cardBrief(card);
  const status = el('p', { class: 'need-sub', role: 'status' });
  const title = el('button', { class: 'link-btn need-title work-open', type: 'button', text: r.main, 'aria-label': `Open the card: ${r.main}` });
  title.addEventListener('click', () => openCard(card, refresh));
  const turn = turnOf(card);
  const chip = statusChip(card);
  const ask = tileAsk(card, brief);
  const since = waitingWords(card, brief.waitingSince, Date.now(), { short: true });
  const ranked = rankActions(cardActions(card));
  return el('div', { class: `${lead ? 'need-card work-card' : 'need-card muted-card work-card'}${turn ? ` turn-${turn}` : ''}`, 'data-card': card.id, ...(turn ? { 'data-turn': turn } : {}) },
    el('div', { class: 'wc-chips' },
      el('span', { class: `wc-chip wc-chip-${chip.kind}`, text: chip.words }),
      chiefOfStaffCard(card) ? el('span', { class: 'wc-chip wc-chip-source', text: CHIEF_OF_STAFF_WORDS }) : null,
      tagNotStarted && notStartedTag(card) ? el('span', { class: 'wc-chip wc-chip-still work-not-started', text: notStartedTag(card) }) : null),
    title,
    ask && ask !== r.main ? el('p', { class: ask === card.question?.text ? 'wc-ask' : 'wc-tile-ask', text: ask }) : null,
    r.outward ? el('p', { class: 'need-sub', text: card.outwardWords || OUTWARD_WORDS }) : null,
    r.notes.map((t) => el('p', { class: 'need-sub work-note', text: t })),
    phoneOnlyLine(card) ? el('p', { class: 'need-sub work-phone-only', text: phoneOnlyLine(card) }) : null,
    card.status === 'done' ? null : questionLine(card, ranked, ask, r.main),
    el('div', { class: 'wc-tile-foot' },
      since ? el('span', { class: 'wc-since', text: since }) : el('span', { class: 'wc-since' }),
      neutralProjectAnswer(card) || closesProject(card) || yesOutcome(card) ? el('button', { class: 'btn-quiet btn-inline', type: 'button', text: 'Open card', onclick: () => openCard(card, refresh) }) :
      ranked.primary ? actionsNode(card, [ranked.primary], status, refresh, { primaryFilled: true }) : null),
    questionNext(card, ranked, ask, r.main),
    status);
}

/** The card's buttons; Answer becomes the options as buttons, or a text box with Send. */
function actionsNode(card, actions, status, refresh, { primaryFilled = false, quiet = false } = {}) {
  if (!actions.length) return null;
  const kids = [];
  for (const a of actions) {
    if (a.action === 'answer') { kids.push(answerControl(card, status, refresh)); continue; }
    if (a.action === 'approve-kind') { kids.push(kindControl(card, a.label, status, refresh)); continue; }
    // The one main button of a tile or card is filled; the rest are outlined; Put on hold and Remove are plain text.
    const look = quiet ? `wc-text-btn${a.tone === 'danger' ? ' wc-text-danger' : ''}` : (primaryFilled || a.tone === 'primary') ? 'btn-primary btn-inline' : a.tone === 'danger' ? 'btn-danger btn-inline' : 'btn-quiet btn-inline';
    const b = el('button', { class: look, type: 'button', text: a.label });
    if (a.action === 'close-done' && neutralProjectAnswer(card)) b.append(el('span', { class: 'wc-return', text: 'Clears this question. The project stays open.' }));
    b.addEventListener('click', () => (CLOSE_WORDS[a.action] ? closeStep(card, a.action, status, refresh) : confirmTap(card, a.action, {}, status, refresh)));
    kids.push(b);
  }
  return el('div', { class: `confirm-row work-actions${quiet ? ' wc-quiet-actions' : ''}` }, kids);
}

export function answerControl(card, status, refresh, beforeSend = null) {
  const q = card.question;
  if (!q) return null;
  if (Array.isArray(q.options) && q.options.length) {
    const neutral = neutralProjectAnswer(card); const closes = closesProject(card);
    const days = neutral && /asked again in (\d+) days\.$/.exec(q.text)?.[1];
    return el('div', { class: 'confirm-row work-answer', role: 'group', 'aria-label': `Answer: ${q.text}` }, q.options.map((opt) => {
      const b = el('button', { class: neutral || (closes && opt !== YES_CLOSE) ? 'btn-quiet btn-inline' : 'btn-primary btn-inline', type: 'button', text: String(opt) });
      if (days) b.append(el('span', { class: 'wc-return', text: `Asks again in ${days} days` }));
      b.addEventListener('click', () => confirmTap(card, 'answer', { answer: String(opt) }, status, refresh));
      return b;
    }), closes ? el('p', { class: 'need-sub', text: closeWords(card) }) : null);
  }
  const input = el('input', { class: 'reason-input', type: 'text', placeholder: 'Your answer', 'aria-label': `Your answer to: ${q.text}` });
  const kept = draftFor(typedKey(card, 'answer'));
  const same = kept && kept.about === typedAbout(card, 'answer');
  if (same) input.value = kept.value;
  const go = el('button', { class: 'btn-primary btn-inline', type: 'button', text: 'Send answer' });
  if (beforeSend) {
    const prompt = 'Type an answer.';
    input.addEventListener('input', () => {
      if (status.textContent === prompt) status.textContent = '';
    });
    go.addEventListener('click', () => {
      if (!input.value.trim()) { status.textContent = prompt; input.focus(); return; }
      beforeSend(input, go);
    });
  } else {
    go.addEventListener('click', () => confirmTap(card, 'answer', { answer: input.value }, status, refresh));
  }
  return el('div', { class: 'confirm-row work-answer' },
    kept && !same ? el('p', { class: 'need-sub', text: 'The question changed, so your earlier answer was not carried over.' }) : null, input, go);
}

/** Done or Not important: the note comes first (the server refuses a close without one), then the usual confirm step. */
function closeStep(card, action, status, refresh, { note = keptNote(card, action), refused = '' } = {}) {
  const words = CLOSE_WORDS[action];
  const id = `close-note-${action}`;
  const input = el('textarea', { class: 'reason-input work-close-note', id, rows: '3', maxlength: String(CLOSE_NOTE_MAX), 'aria-describedby': `${id}-hint` });
  input.value = note;
  // A refused close comes back here with the note kept, so the person can reword it (a credential, a stale card).
  const problem = el('p', { class: 'need-sub', role: 'status', text: refused });
  const cancel = el('button', { class: 'btn-quiet', type: 'button', text: 'Cancel', onclick: () => { dropDraft(typedKey(card, action)); closeSheet(); } });
  const next = el('button', { class: 'btn-primary btn-inline', type: 'button', text: 'Continue' });
  input.addEventListener('input', () => { if (input.value.trim()) problem.textContent = ''; });
  next.addEventListener('click', () => {
    const built = tapBody(card, action, { note: input.value });
    if (!built.ok) { problem.textContent = built.reason; input.focus(); return; }
    const note = input.value;
    confirmTap(card, action, { note }, status, refresh, (words) => closeStep(card, action, status, refresh, { note, refused: words }));
  });
  sheet({ title: `${CLOSE_TITLES[action]}: ${String(card.title || 'Card')}` },
    el('label', { class: 'need-title', for: id, text: words.label }),
    el('p', { class: 'need-sub', id: `${id}-hint`, text: words.hint }),
    input, problem,
    el('div', { class: 'confirm-row' }, cancel, next));
  setTimeout(() => input.focus(), 0);
}

/** "Approve, and don't ask me again about this kind": the phrase stands on the card and can be changed before the tap. */
function kindControl(card, label, status, refresh) {
  const input = el('input', { class: 'reason-input', id: 'ask-kind', type: 'text', maxlength: String(ASK_KIND_MAX), 'aria-describedby': 'ask-kind-hint' });
  input.value = askKindOf(card) || '';
  const go = el('button', { class: 'btn-quiet btn-inline', type: 'button', text: label });
  go.addEventListener('click', () => confirmTap(card, 'approve-kind', { about: input.value }, status, refresh));
  return el('div', { class: 'work-ask-kind' },
    el('label', { class: 'wc-label', for: 'ask-kind', text: ASK_KIND_WORDS.label }), input, go,
    el('p', { class: 'need-sub', id: 'ask-kind-hint', text: ASK_KIND_WORDS.hint }));
}

function coversNode(lines) {
  return el('dl', { class: 'story' }, lines.flatMap((l) => [
    el('dt', { text: l.label }),
    l.items ? el('dd', {}, l.items.length ? el('ul', {}, l.items.map((t) => el('li', { text: t }))) : document.createTextNode('None')) : el('dd', { text: l.text }),
  ]));
}

/** What the person typed for this act: an answer in the text field, or the note of a close. A button's own words are not typed. */
function typedWords(card, action, extra) {
  if (action === 'answer') return card.question?.options?.length ? '' : String(extra.answer || '').trim() && extra.answer;
  return CLOSE_WORDS[action] ? String(extra.note || '').trim() && extra.note : '';
}
const typedKey = (card, action) => `${card.id}:${action}`;
const typedAbout = (card, action) => (action === 'answer' ? JSON.stringify([card.question?.id, card.question?.text]) : card.materialHash);
function keptNote(card, action) {
  const kept = draftFor(typedKey(card, action));
  return kept && kept.about === typedAbout(card, action) ? kept.value : '';
}

/** Cards whose tap is on its way: a second tap meanwhile is not sent a second time. */
const onItsWay = new Set();

/** How the card gets to the phone: one notice that opens it there. 200 = it is on its way; what is decided is only read afterwards. */
function bringToPhone(card, action, tap) {
  return send(`/work-board/cards/${encodeURIComponent(card.id)}/ask-phone`, { action, materialHash: tap.materialHash, questionId: tap.questionId, claimId: tap.claimId });
}
const PHONE_LOOK_MS = 3000;
const PHONE_WAIT_MS = 10 * 60_000;
/**
 * One card, decided on the owner's phone. The page opens the linked app card or asks for a notice, then reads the card. The decision is the
 * phone's own tap with its own proof, and nothing it proves comes back here. Resolves to the outcome, to 'pin', or to null.
 */
function decideOnPhone(card, action, tap, pin) {
  return new Promise((resolve) => {
    let over = false, timer = null;
    const place = location.hash;
    const offeredAt = Date.now();
    const end = (v) => { if (over) return; over = true; clearTimeout(timer); closeSheet(); resolve(v); };
    // The words stand above the buttons, in plain sight on a small screen too.
    const line = el('p', { hidden: 'hidden' });
    line.style.margin = '0';
    const say = (words, more = '') => { line.hidden = false; line.replaceChildren(words, ...(more ? [el('br'), el('span', { class: 'need-sub', text: more })] : [])); };
    const go = el('button', { class: 'btn-primary btn-inline', type: 'button', text: PHONE_WORDS.buttons[action] });
    // The phone on top, the PIN under it; what was said and both ways stay in sight while a long card scrolls.
    const ways = el('div', { class: 'confirm-row' });
    ways.style.flexDirection = 'column'; ways.style.alignItems = 'flex-end';
    const byPin = pin ? el('button', { class: 'btn-quiet', type: 'button', text: PHONE_WORDS.pin, onclick: () => end('pin') }) : null;
    const read = async () => { const r = await readFn(`/work-board/cards/${encodeURIComponent(card.id)}`); return r && r.ok !== false ? r.data?.card || null : null; };
    go.addEventListener('click', async () => {
      go.disabled = true; say(PHONE_WORDS.asking);
      const before = await read().catch(() => null); // @silent-fallback-ok: show a retry without opening anything
      if (over || location.hash !== place) { end(null); return; }
      const handler = window.webkit?.messageHandlers?.instarWorkCard;
      const native = typeof handler?.postMessage === 'function';
      let closed = false;
      let r;
      if (native && before) {
        const body = nativeCardRequest(card, before, action, tap);
        if (!body || Date.now() - offeredAt >= PHONE_WAIT_MS) {
          end({ status: 409, data: { error: 'phone-card-changed' } }); return;
        }
        // Start polling even if the host never replies. No reply can stand in for a server decision.
        try {
          Promise.resolve(handler.postMessage(body)).then(reply => { closed = reply === 'closed'; }, () => { closed = true; });
        } catch { closed = true; }
        r = { status: 200 };
      } else {
        r = before ? await bringToPhone(card, action, tap) : { status: 0, data: {} };
      }
      if (over) return;
      if (r.status === 409 && r.data?.error === 'stale-card') { end({ status: 409, data: { error: 'phone-card-changed' } }); return; }
      if (r.status !== 200) { say(refusalWords(r.status, r.data)); go.disabled = false; return; }
      go.hidden = true;
      if (native) say('Check the card in the app and confirm there.');
      else say(PHONE_WORDS.waiting, PHONE_WORDS.hint);
      const until = Date.now() + PHONE_WAIT_MS;
      const look = async () => {
        if (over) return;
        if (location.hash !== place) { end(null); return; }
        const wasClosed = closed;
        const now = await read().catch(() => null); // @silent-fallback-ok: read again in three seconds
        if (over || location.hash !== place) { end(null); return; }
        const readable = now && now.id === before.id && !now.unreadable;
        const what = readable ? phoneOutcome(before, now, action, { ...tap, materialHash: card.materialHash }) : null;
        if (what === 'done') { end({ status: 200, data: { card: now }, byPhone: true }); return; }
        if (what) { end({ status: 409, data: { error: { stale: 'phone-card-changed', settled: 'phone-card-settled', unclear: 'phone-card-unclear' }[what] } }); return; }
        if (wasClosed && !readable) {
          say('The card closed. Checking whether your decision was recorded…');
        } else if (wasClosed) {
          say('The card closed. You can open it again.');
          go.hidden = false; go.disabled = false; return;
        }
        if (Date.now() >= until) { say(closed ? "We couldn’t confirm the result. Check the card before trying again." : PHONE_WORDS.late); return; }
        timer = setTimeout(look, PHONE_LOOK_MS);
      };
      timer = setTimeout(look, PHONE_LOOK_MS);
    });
    ways.append(...[go, byPin].filter(Boolean));
    const foot = el('div', { class: 'sheet-block' }, el('div', { role: 'status', 'aria-live': 'polite' }, line), ways);
    Object.assign(foot.style, { position: 'sticky', bottom: '0', padding: '12px 0', background: 'var(--surface-solid)' });
    const covered = tapCovers(card, action, {}).filter((l) => l.label !== 'Your answer');
    sheet({ title: tapWordsTitle(action, card), onClose: () => end(null) }, coversNode(covered), foot);
  });
}

/** Show exactly what the tap covers, then send it; the PIN only when the sign-in of this page is not enough. */
// The request page uses the board's own confirmation, tap binding, owner proof and phone fallback.
export function confirmRequestCard(card, action, extra, status, refresh, get, current, onAccepted = null) {
  readFn = get;
  confirmTap(card, action, extra, status, refresh, null, current, onAccepted);
}

function confirmTap(card, action, extra, status, refresh, onRefused = null, current = () => true, onAccepted = null) {
  const built = tapBody(card, action, extra);
  if (!built.ok) { status.textContent = built.reason; return; }
  const typed = typedWords(card, action, extra);
  const draft = typed ? keepDraft(typedKey(card, action), typedAbout(card, action), typed) : null;
  const cancel = el('button', { class: 'btn-quiet', type: 'button', text: 'Cancel', onclick: () => { if (draft) dropDraft(typedKey(card, action), draft); closeSheet(); } });
  const waiting = el('p', { class: 'need-sub', role: 'status', 'aria-live': 'polite' });
  const go = el('button', { class: action === 'redact' ? 'btn-danger' : 'btn-primary btn-inline', type: 'button', text: 'Continue' });
  go.addEventListener('click', async () => {
    if (!current()) return;
    if (onItsWay.has(card.id)) { waiting.textContent = 'Your earlier tap on this card is still being sent. Please try again in a moment.'; return; }
    closeSheet();
    status.textContent = 'Working…';
    onItsWay.add(card.id);
    const res = await sendAsOwner((proof, headers) => !current() ? Promise.resolve({ status: 409, data: { error: 'stale-card' } }) : send(`/work-board/cards/${encodeURIComponent(card.id)}/tap`, { ...built.body, ...proof }, undefined, headers),
      { title: tapWordsTitle(action, card), explain: pinExplain(card, action), isCurrent: current, stillWanted: current, onPhone: (_res, pin) => decideOnPhone(card, action, built.body, pin) }).finally(() => onItsWay.delete(card.id));
    if (!res) {
      status.textContent = '';
      if (draft && draftFor(typedKey(card, action)) === draft) toast(`Not sent. Your ${action === 'answer' ? 'answer' : 'note'} is kept while this page stays open.`);
      return;
    }
    if (res.status === 200 || res.byPhone) onAccepted?.(!!res.byPhone);
    // The phone's own answer stands on the card; it may differ from the one chosen here.
    if (res.byPhone) { if (draft) dropDraft(typedKey(card, action), draft); toast(PHONE_WORDS.done); status.textContent = PHONE_WORDS.done; setTimeout(refresh, 300); return; }
    if (res.status === 200 && draft) dropDraft(typedKey(card, action), draft);
    // The steps above took the place of an opened card, so its own line is no longer on the page.
    const say = (words, elsewhere = false) => { status.textContent = words; if (!status.isConnected && !elsewhere) toast(words); };
    if (res.status === 200 && ((action === 'answer' && extra.answer === YES_CLOSE) || (action === 'reopen' && closedByYes(card)))) {
      say(action === 'reopen' ? 'Reopening the project.' : 'Your Yes is in, closing now.');
      const place = location.hash;
      setTimeout(() => { if (location.hash === place) showOutcome(card, refresh, place); }, 2000);
      return;
    }
    if (res.status === 200) { say(action === 'ask-again' ? askAgainLine(card, true) : action === 'approve-kind' ? stopAskingLine(res.data?.card) || 'Approved. Your wish not to be asked again was not recorded, so agents may still ask.' : 'Done.'); setTimeout(refresh, 600); return; }
    say(refusalWords(res.status, res.data), !!onRefused);
    if (onRefused) onRefused(status.textContent);
    // What changed is said above the button that would decide it again.
    if (/^phone-card-/.test(res.data?.error)) status.previousElementSibling?.before(status);
    if (res.data && (/^phone-card-|^already-decided$/.test(res.data.error) || res.data.error === 'stale-card' || res.data.error === 'question-replaced')) setTimeout(refresh, 1500);
  });
  sheet({ title: `${tapWordsTitle(action, card)}: what this covers` },
    coversNode(tapCovers(card, action, extra)),
    el('div', { class: 'confirm-row' }, cancel, go), waiting);
}

/** The server acts on the answer right after it took it: the card, read again, says in the same place what became of it. */
async function showOutcome(card, refresh, place = location.hash) {
  refresh();
  const r = await readFn(`/work-board/cards/${encodeURIComponent(card.id)}`);
  const now = r && r.ok !== false ? r.data?.card || r.data : null;
  if (now?.id === card.id && !sheetIsOpen() && location.hash === place) openCard(now, refresh);
}

function tapWordsTitle(action, card) {
  if (card && card.phoneOnly && action === 'withdraw-approval') return 'Stop this app';
  if (action === 'reopen' && closedByYes(card)) return 'Reopen project';
  if (action === 'approve-kind') return 'Approve';
  if (action === 'ask-again') return actionLabel(action);
  if (CLOSE_TITLES[action]) return CLOSE_TITLES[action];
  if (action === 'unarchive' && card && card.closeout) return 'Reopen';
  return { approve: 'Approve', answer: 'Answer', 'confirm-done': 'Confirm done', reopen: 'Reopen', unhold: 'Release hold', retry: 'Try again', 'withdraw-approval': 'Withdraw approval', archive: 'Archive', unarchive: 'Restore', hold: 'Put on hold', redact: 'Remove for good' }[action] || 'Confirm';
}

// ── the opened card ───────────────────────────────────────────────────────
function block(title, ...kids) { return el('section', { class: 'sheet-block' }, el('h3', { class: 'eyebrow', text: title }), ...kids); }
const when = (iso) => (iso ? whenWords(iso) : 'an unknown time');

/** The question whose Yes closes the project leads to the project's checklist, where the item stands. */
function askNode(card, ask, verified = false) {
  if (!verified && needsProjectChat(card)) return document.createTextNode(ask);
  const project = closesProject(card) ? cardProjectLink(card) : null;
  return project ? el('a', { href: project.href, text: ask, title: 'View this item in the project checklist', onclick: () => closeSheet() }) : document.createTextNode(ask);
}

// A card can retain its reserved app key even when there is no conversation behind it.
function needsProjectChat(card) {
  return card.conversationAvailable === false || (!card.conversationKey && !card.conversationAvailable);
}

async function readableProjectChat(get, ref, slot) {
  if (ref.kind === 'slack') return false;
  const status = await get('/mobile/browser-devices/status');
  if (!slot.isConnected || !status?.ok || status.data?.enabled !== true) return false;
  const app = ref.kind === 'app';
  if (!app && status.data.telegramSend !== true) return false;
  const path = app ? `/mobile/chat/app/${ref.id}/messages?limit=1&scope=pool` : `/telegram/topics/${ref.id}/messages?limit=1`;
  const reply = await get(path);
  if (!slot.isConnected || !reply?.ok || !Array.isArray(reply.data?.messages)) return false;
  if ((app ? reply.data.conversationKey : String(reply.data.topicId)) !== ref.id) return false;
  if (reply.data.messages.length) return true;

  // An unknown topic or an unreachable peer can also produce an empty history.
  let cursor = null;
  const seen = new Set();
  do {
    seen.add(cursor);
    const page = await get('/mobile/conversations?scope=pool&limit=100' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''));
    if (!page?.ok || !slot.isConnected) return false;
    if (listRows(page.data).some(row => row.key === refString(ref))) return true;
    cursor = listMeta(page.data).nextCursor;
  } while (cursor && !seen.has(cursor));
  return false;
}

function projectQuestion(card, get, detailSlot, hero) {
  if (!get || !cardProjectLink(card)) return null;
  // Reserve the same height as the eventual button so a late read cannot move a decision.
  const slot = el('div', { class: 'btn-inline' });
  async function show() {
    // Include projects without checks and cards outside the project's short list.
    const result = await get('/work/projects');
    if (!slot.isConnected || !result?.ok || result.data?.viewer?.role !== 'owner') return;
    const rows = result.data.projects;
    if (!Array.isArray(rows)) return;
    const matches = rows.filter(p => p?.key === card.projectKey || p?.earlier?.some(e => e.key === card.projectKey));
    if (matches.length !== 1 || typeof matches[0].key !== 'string' || !matches[0].key) return;
    const current = { ...card, projectKey: matches[0].key, projectTitle: matches[0].title };
    // Project and checklist links need only the verified project. Neither opens Chats.
    detailSlot.replaceWith(projectDetail(cardProjectLink(current)));
    const ask = hero.querySelector('.wc-ask');
    if (ask && closesProject(card)) setKids(ask, askNode(current, ask.textContent, true));
    const href = conversationHref(matches[0].conversationKey);
    const ref = href && refFromQuery(href.split('?')[1]);
    if (!ref || !card.title?.trim() || !await readableProjectChat(get, ref, slot) || !slot.isConnected) return;
    slot.append(el('button', {
      type: 'button', class: 'btn-quiet btn-inline wc-project-question', text: 'Ask in project chat',
      onclick: () => prepareQuestion(ref, `What’s the latest on the card “${card.title.trim()}”?`),
    }));
  }
  void show().catch(() => { /* @silent-fallback-ok: an unverified destination offers no chat action */ });
  return slot;
}

function projectDetail(project) {
  return el('p', { class: 'card-line work-project' },
    el('span', { text: 'Project: ' }), el('a', { href: project.href, text: project.label, onclick: () => closeSheet() }));
}

function openCard(card, refresh) {
  const status = el('p', { class: 'need-sub', role: 'status' });
  if (card.removed) {
    sheet({ title: String(card.title || 'Removed') },
      note(card.removed.note || 'The text is hidden from every read.'),
      el('p', { class: 'card-line', text: `Removed by ${byWords(card.removed.by)}, ${when(card.removed.at)}.` }));
    return;
  }
  if (card.pictureDecision && card.question) {
    // Only the paired phone can sign. Neither this view nor the notice carries a decision.
    const lines = card.question.text.split('\n');
    const details = el('div', { class: 'sheet-block' }, lines.slice(1).map(text => el('p', { text, style: 'margin: 0' })));
    details.style.overflowWrap = 'anywhere';
    const buttons = el('div', { class: 'confirm-row' });
    Object.assign(buttons.style, { position: 'sticky', bottom: '0', background: 'var(--surface-solid)', padding: '12px 0' });
    const button = el('button', { class: 'btn-primary btn-inline', type: 'button', text: 'Choose on your phone' });
    button.addEventListener('click', async () => {
      const tap = { questionId: card.question.id };
      const handler = window.webkit?.messageHandlers?.instarWorkCard;
      const current = await readFn(`/work-board/cards/${encodeURIComponent(card.id)}`);
      const body = nativeCardRequest(card, current?.data?.card, 'answer', tap);
      if (!body) { status.textContent = 'This question changed. Open it again.'; return; }
      if (typeof handler?.postMessage === 'function') {
        try { await handler.postMessage(body); refresh(); }
        catch { status.textContent = 'Open this card in the phone app to confirm.'; }
      } else {
        const r = await bringToPhone(card, 'answer', tap);
        status.textContent = r.status === 200 ? 'Open the notice on your paired phone to choose with Face ID.' : refusalWords(r.status, r.data);
      }
    });
    buttons.append(button);
    status.textContent = 'You’ll confirm your choice with Face ID.';
    sheet({ title: lines[0] }, details, status, buttons);
    return;
  }
  const brief = cardBrief(card);
  const fallback = needsProjectChat(card);
  const detailSlot = fallback ? el('div', { hidden: true }) : null;
  const warn = [];
  if (card.mayHaveBeenHandedOver) warn.push(note('This may already have been handed over. Read its conversation before asking the agent to carry on.'));
  if (card.mayHaveChangedOn) warn.push(note(`This card may have changed on ${machineWords(card.mayHaveChangedOnName, card.mayHaveChangedOn)}, and this machine has not caught up yet.`));
  if (card.unreadable) warn.push(note('Part of this card could not be read, so what is shown may be incomplete.'));
  if (card.repliedAfterQuestion) warn.push(note('You replied; the agent has not updated the card.'));
  if (card.capacity) warn.push(note(capacityWords(card.capacity)));

  // ── hero: who it is from, how long it has waited, the title and the one-sentence ask, why you ──
  const chip = statusChip(card);
  const since = waitingWords(card, brief.waitingSince);
  const outcome = yesOutcome(card);
  const related = (label, links) => Array.isArray(links) && links.length
    ? el('div', { class: 'need-sub' }, el('strong', { text: label }),
      el('ul', {}, links.map(link => el('li', {}, el('a', { class: 'wc-chat-open', text: link.title,
        href: `#/work/board?card=${encodeURIComponent(link.cardId)}`, onclick: () => closeSheet() })))))
    : null;
  const hero = el('header', { class: 'wc-hero' },
    el('div', { class: 'wc-chips' },
      chiefOfStaffCard(card) ? el('span', { class: 'wc-chip wc-chip-source', text: CHIEF_OF_STAFF_WORDS }) : null,
      el('span', { class: `wc-chip wc-chip-${chip.kind}`, text: (!card.done && card.status !== 'done' && since) || chip.words })),
    el('h2', { class: 'wc-title', text: outcome || String(card.title || 'Card') }),
    !outcome && brief.ask && brief.ask !== card.title ? el('p', { class: 'wc-ask' }, askNode(card, brief.ask)) : null,
    card.whyYou && !outcome ? el('p', { class: 'wc-why' }, el('span', { class: 'wc-why-label', text: 'Why you · ' }), document.createTextNode(String(card.whyYou))) : null,
    card.cardOwner && card.cardOwner !== 'none' ? el('p', { class: 'wc-why' }, el('span', { class: 'wc-why-label', text: 'Card owner · ' }), document.createTextNode(principalWords(card.cardOwner))) : null,
    related('This card is waiting for', card.blockedBy),
    related('These cards are waiting for this one', card.blocks));

  // ── the recommendation, with the main button right under it ──
  const ranked = rankActions(cardActions(card, { inSheet: true }));
  const neutral = neutralProjectAnswer(card);
  // Its buttons say it all, and a finished one needs no answer: no sentence about how to reply.
  const plain = closesProject(card) || closedByYes(card) || outcome;
  const actions = [ranked.primary && { ...ranked.primary, tone: 'primary' }, ...ranked.secondary].filter(Boolean);
  // Questions are in journal order. The board does not identify the reader as the person who answered.
  // While a question is open, its buttons would stand under the old answer: then Details alone keeps it.
  const asked = Array.isArray(card.questions) ? card.questions : [];
  const recorded = asked.some(q => q.state === 'open') ? null : asked.findLast(q => q.state === 'answered');
  const hasAnswer = typeof recorded?.answer === 'string' && recorded.answer.trim();
  const decide = el('section', { class: `wc-decide${neutral || plain ? ' wc-neutral' : card.recommendation ? ' wc-callout' : ''}` },
    card.recommendation && !neutral && !plain ? el('h3', { class: 'wc-label', text: 'Recommended' }) : null,
    card.recommendation && !plain ? el('p', { class: neutral ? 'need-sub' : 'wc-reco', text: String(card.recommendation) }) : null,
    // The sentence sends the owner to the project's conversation: the way there stands right under it.
    !fallback && chiefOfStaffCard(card) && card.projectKey && card.status === 'waiting-on-person'
      ? el('p', {}, el('a', { class: 'link-btn', href: conversationHref(card.projectKey), text: 'Open the project conversation', onclick: () => closeSheet() })) : null,
    phoneOnlyLine(card) ? el('p', { class: 'need-sub work-phone-only', text: phoneOnlyLine(card) }) : null,
    // A project outcome replaces its old closing prompt. Keep any live question next to its own buttons.
    hasAnswer && !outcome && recorded.text !== brief.ask && recorded.text !== card.title
      ? el('p', { class: 'wc-ask', text: recorded.text }) : null,
    hasAnswer ? el('p', { class: 'wc-ask', text: `Answered: ${recorded.answer}` }) : null,
    questionLine(card, ranked, brief.ask, card.title),
    actionsNode(card, actions, status, refresh),
    questionNext(card, ranked, brief.ask, card.title),
    stopAskingLine(card) ? el('p', { class: 'need-sub', text: stopAskingLine(card) }) : null,
    ranked.quiet.length ? actionsNode(card, ranked.quiet, status, refresh, { quiet: true }) : null,
    status);

  // A person's close in force: who closed it, when, and the note (work-front-doors §6).
  const closed = closeoutLine(card);
  const place = card.agentWithdrawal?.destination;
  const closedNode = place ? el('section', { class: 'wc-section' },
    el('h3', { class: 'wc-label', text: 'The agent put this card away' }),
    el('p', { class: 'wc-body work-pre', text: card.agentWithdrawal.reason }),
    /^wc_[a-f0-9]{16}$/.test(place) ? el('a', { class: 'wc-chat-open', href: cardHref(place), text: 'Open the card that records the work', onclick: () => closeSheet() })
      : el('p', { class: 'wc-body work-pre', text: `The work is recorded at ${place}.` })) : closed ? el('section', { class: 'wc-section' }, el('h3', { class: 'wc-label', text: 'Closed' }), el('p', { class: 'wc-body work-pre', text: closed })) : null;

  // ── the checklist: the project's own items, then the card's done items with their evidence ──
  const checks = brief.checks.length ? el('section', { class: 'wc-section' },
    el('h3', { class: 'wc-label', text: 'Checklist' }),
    el('ul', { class: 'wc-checks' }, brief.checks.map((c) => checkRow(c.text, c.status)))) : null;
  const items = evidenceByItem(card);
  const doneWhen = el('section', { class: 'wc-section' },
    el('h3', { class: 'wc-label', text: 'Done when' }),
    items.length ? el('ul', { class: 'wc-checks work-items' }, items.map((it) => {
      const counted = it.evidence.some((e) => e.counts !== false);
      return checkRow(it.text, card.done || counted ? 'passes' : 'unknown', [
        el('span', { class: 'wc-check-sub', text: it.mark }),
        it.evidence.length ? el('ul', { class: 'wc-evidence' }, it.evidence.map((e) => el('li', { text: `${e.text} (${byWords(e.by)}, ${when(e.at)}${e.counts === false ? '; written before the card last changed, so it does not count' : ''})` }))) : null,
      ]);
    })) : el('p', { class: 'wc-body', text: 'No done items.' }),
    card.claim ? el('p', { class: 'wc-body', text: `The agent said this is done ${when(card.claim.at)}${card.claim.needsConfirm ? '; it needs your confirmation' : ''}.` }) : null,
    card.doneByAgentOwnEvidence && !closedByYes(card) ? note('Finished by the agent on its own evidence.') : null);

  // A session's card: its need is one Markdown body, shown in full when it says more than the ask.
  const needBody = brief.body ? el('section', { class: 'wc-section' }, el('h3', { class: 'wc-label', text: 'What is needed' }), needNode(brief.body)) : null;

  // ── Details, folded: the goal, the Chief of Staff's own words, and the record ──
  const facts = [
    { label: 'Now', text: String(card.needLine || '') },
    { label: 'Carried by', text: principalWords(card.carrier) },
    chiefOfStaffCard(card) ? { label: 'Written by', text: 'The Chief of Staff, which keeps this card up to date itself' } : null,
    coversWords(card) ? { label: 'About', text: coversWords(card) } : null,
    card.waitingOn ? { label: 'Waiting on', text: principalWords(card.waitingOn) } : null,
    { label: 'Outside your team', text: card.outward ? (card.outwardWords || OUTWARD_WORDS) : 'Nothing is sent outside your team and nothing is spent' },
    card.due ? { label: 'Due', text: when(card.due) } : null,
    { label: 'Approval', text: approvalWords(card) },
  ].filter(Boolean);
  const detail = [];
  if (brief.goal) detail.push(el('div', { class: 'wc-detail-block' }, el('h4', { class: 'wc-label', text: 'Goal' }), el('p', { class: 'wc-body', text: brief.goal })));
  if (brief.chiefSaid) detail.push(el('div', { class: 'wc-detail-block' }, el('h4', { class: 'wc-label', text: 'The Chief of Staff said' }), el('blockquote', { class: 'wc-quote', text: brief.chiefSaid })));
  for (const p of brief.intro) detail.push(el('p', { class: 'wc-body', text: p }));
  const project = cardProjectLink(card);
  if (project) detail.push(detailSlot || projectDetail(project));
  const source = cardSourceLink(card);
  if (source) detail.push(el('p', { class: 'card-line work-source' },
    el('span', { text: 'From: ' }), source.href
      ? el('a', { href: source.href, text: source.label, onclick: () => closeSheet() })
      : el('span', { text: source.label }), source.note ? el('span', { text: ` · ${source.note}` }) : null));
  detail.push(el('dl', { class: 'story wc-facts' }, facts.flatMap((l) => [el('dt', { text: l.label }), el('dd', { text: l.text })])));
  const links = linkLines(card);
  if (links.length) detail.push(block('Links', el('ul', {}, links.map((l) => el('li', {},
    l.file ? el('span', { text: l.label }) : (l.url ? el('a', { href: l.url, target: '_blank', rel: 'noopener noreferrer', text: l.label }) : el('span', { text: l.label })),
    l.file ? null : el('span', { class: 'need-sub', text: ` · ${l.host || 'unknown site'}` }),
    el('p', { class: 'need-sub', text: l.note }))))));
  const qs = Array.isArray(card.questions) ? card.questions : [];
  if (card.question || qs.length) {
    detail.push(block('Questions', el('ul', {}, qs.map((q) => el('li', {},
      el('span', { text: String(q.text || '') }),
      el('p', { class: 'need-sub', text: q.state === 'replaced' ? `Replaced${q.reason ? `: ${q.reason}` : ''}` : q.state === 'answered' ? `Answered: ${q.answer || ''}` : 'Open' }))))));
  }
  const trail = Array.isArray(card.carrierTrail) ? card.carrierTrail : [];
  if (trail.length) detail.push(block('Who carried it', el('ul', {}, trail.map((t) => el('li', { text: `${principalWords(t.carrier)}, set by ${byWords(t.by)}, ${when(t.at)}` })))));
  const taps = Array.isArray(card.taps) ? card.taps : [];
  const requestApproval = card.requestedApproval;
  if (requestApproval || taps.length) {
    detail.push(block('What people decided', el('ul', {},
      requestApproval ? el('li', { text: `Approved by ${requestApproval.by?.name || 'the owner'}’s original request, ${when(requestApproval.at)}` }) : null,
      taps.map((t) => el('li', { text: `${tapWords(t.endsAskKind ? 'ask-again' : t.action)}: ${byWords(t.by)}, ${when(t.at)}` })))));
  }
  const details = el('details', { class: 'wc-details' }, el('summary', { class: 'wc-details-head' }, el('span', { text: 'Details' }), el('span', { class: 'chev', 'aria-hidden': 'true', text: '›' })), el('div', { class: 'wc-details-body' }, detail));

  const mainCol = el('div', { class: 'wc-main' }, hero, el('div', { class: 'work-card-links' }, cardAppLinkControl(card.id, send), cardCopyLinkControl(card.id)), warn, closedNode, decide, checks, needBody, doneWhen, details,
    fallback ? projectQuestion(card, readFn, detailSlot, hero) : null);
  const panel = sheet({ title: String(card.title || 'Card') }, el('div', { class: 'wc-detail' }, mainCol, conversationPanel(card)));
  panel.classList.add('sheet-wide', 'wc-sheet');
  // The hero carries the title in large type; the sheet's own bar names the place (the dialog keeps the title as its label).
  const bar = panel.querySelector('.sheet-title');
  if (bar) { bar.textContent = 'Work board card'; bar.setAttribute('aria-hidden', 'true'); }
}

/** One checklist row: a status icon (with its words for a screen reader), the text, and anything under it. */
function checkRow(text, status, extra = []) {
  const look = CHECK_LOOK[status] || null;
  return el('li', { class: `wc-check wc-check-${look ? status : 'none'}` },
    el('span', { class: 'wc-check-icon', 'aria-hidden': 'true', text: look ? look.icon : '–' }),
    el('span', { class: 'wc-check-text' },
      el('span', { text }),
      look ? el('span', { class: 'sr-only', text: ` (${look.words})` }) : null,
      extra));
}

/** The card's conversation as a chat: read here with the page's own sign-in; replies go through the full conversation. */
function conversationPanel(card) {
  if (!card.conversationKey || card.conversationAvailable === false) return null;
  const path = messagesPathOf({ conversationKey: card.conversationKey });
  if (!readFn || !path || messagesPathOf(card) !== path) return null;
  const slot = el('div', { hidden: true });
  const href = hashFor({ kind: 'app', id: card.conversationKey });
  const list = el('ol', { class: 'wc-chat-list', 'aria-live': 'polite' });
  const panel = el('aside', { class: 'wc-chat', 'aria-label': 'Conversation' },
    el('div', { class: 'wc-chat-head' },
      el('h3', { class: 'wc-label', text: 'Conversation' }),
      el('a', { class: 'wc-chat-open', href, text: 'Open full conversation', onclick: () => closeSheet() })),
    list,
    el('a', { class: 'btn-quiet btn-inline wc-chat-reply', href, text: 'Reply in the conversation', onclick: () => closeSheet() }));
  Promise.resolve(readFn(path)).catch(() => null).then((r) => {
    if (!slot.isConnected || [401, 403, 404, 410].includes(r?.status) || r?.reason === 'not signed in') return;
    if (r?.ok && r.data?.conversationKey !== card.conversationKey) return;
    const lines = r?.ok ? chatLines(r.data) : null;
    slot.replaceWith(panel);
    if (!lines) { setKids(list, el('li', { class: 'wc-chat-empty', text: 'The conversation could not be read here. Open the full conversation to see it.' })); return; }
    if (!lines.length) { setKids(list, el('li', { class: 'wc-chat-empty', text: 'No messages yet. Ask the agent about this card in its conversation.' })); return; }
    setKids(list, lines.map((m) => el('li', { class: `wc-msg wc-msg-${m.who}`, 'data-message': m.id },
      el('div', { class: 'wc-msg-meta' }, el('span', { class: 'wc-msg-name', text: m.name }), m.at ? el('span', { class: 'wc-msg-at', text: whenWords(m.at) }) : null),
      el('p', { class: 'wc-msg-text', text: m.text }))));
    list.scrollTop = list.scrollHeight;
  });
  return slot;
}

// ── the need: light Markdown through the sanitizer ────────────────────────
// The same pinned builds files.js loads, with integrity.
const LIBS = {
  marked: { global: 'marked', src: 'https://cdn.jsdelivr.net/npm/marked@15.0.7/marked.min.js', integrity: 'sha384-H+hy9ULve6xfxRkWIh/YOtvDdpXgV2fmAGQkIDTxIgZwNoaoBal14Di2YTMR6MzR' },
  purify: { global: 'DOMPurify', src: 'https://cdn.jsdelivr.net/npm/dompurify@3.2.4/dist/purify.min.js', integrity: 'sha384-eEu5CTj3qGvu9PdJuS+YlkNi7d2XxQROAFYOr59zgObtlcux1ae1Il3u7jvdCSWu' },
};
const loading = {};
function lib(name) {
  const def = LIBS[name];
  if (window[def.global]) return Promise.resolve(window[def.global]);
  if (!loading[name]) {
    loading[name] = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = def.src; s.integrity = def.integrity; s.crossOrigin = 'anonymous';
      const t = setTimeout(() => resolve(window[def.global] || null), 4000);
      s.onload = () => { clearTimeout(t); resolve(window[def.global] || null); };
      s.onerror = () => { clearTimeout(t); delete loading[name]; resolve(null); };
      document.head.append(s);
    });
  }
  return loading[name];
}
const MD_TAGS = ['p', 'br', 'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'a', 'code', 'blockquote'];

function needNode(text) {
  const md = el('div', { class: 'markdown-content' }, el('p', { class: 'card-line work-pre', text: String(text) }));
  Promise.all([lib('marked'), lib('purify')]).then(([marked, purify]) => {
    if (!marked || !purify || typeof purify.sanitize !== 'function') return; // the plain text stays
    // Raw HTML is shown as text: escape it before Markdown sees it, then keep only the allow-list.
    const src = String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const frag = purify.sanitize(marked.parse(src), { RETURN_DOM_FRAGMENT: true, ALLOWED_TAGS: MD_TAGS, ALLOWED_ATTR: ['href'], ALLOWED_URI_REGEXP: /^(?:https:|mailto:)/i });
    for (const a of frag.querySelectorAll('a[href]')) { a.setAttribute('rel', 'noopener noreferrer'); a.setAttribute('target', '_blank'); }
    setKids(md, frag);
  });
  return md;
}

// ── settings (owner) ──────────────────────────────────────────────────────
function settingsPanel(board, refresh) {
  const status = el('p', { class: 'need-sub', role: 'status' });
  const radios = POLICIES.map((p) => {
    const input = el('input', { type: 'radio', name: 'wb-policy', value: p.id, checked: board.policy === p.id });
    return el('label', { class: 'work-policy' }, input, el('span', {}, el('span', { class: 'need-title', text: ` ${p.label}` }), el('p', { class: 'need-sub', text: p.words })));
  });
  const inputs = {};
  const fields = SETTING_FIELDS.map((f) => {
    const v = settingValue(board.settings, f.path);
    const input = el('input', { class: 'reason-input', type: 'number', min: String(f.min || 1), step: '1', inputmode: 'numeric', value: v === null ? '' : String(v), 'aria-label': f.label });
    inputs[f.path] = input;
    return el('label', { class: 'work-setting' }, el('span', { class: 'need-sub', text: f.label }), input);
  });
  const save = el('button', { class: 'btn-primary btn-inline', type: 'button', text: 'Save settings' });
  save.addEventListener('click', async () => {
    const chosen = radios.map((l) => l.querySelector('input')).find((i) => i.checked);
    const policy = chosen && chosen.value !== board.policy ? chosen.value : null;
    const values = Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.value]));
    const p = settingsPatch(board.settings, values);
    if (!p.ok) { status.textContent = p.message; return; }
    if (!policy && !Object.keys(p.patch).length) { status.textContent = 'Nothing changed.'; return; }
    let explain = 'Save the work board settings.';
    if (policy) {
      const preview = await send('/work-board/settings', { preview: true, policy });
      explain = policyPinExplain(policy, preview.status === 200 ? preview.data.wouldStart : null);
    }
    const pin = await askPin({ title: 'Work board settings', explain });
    if (!pin || !pin.pin) return;
    status.textContent = 'Working…';
    const res = await send('/work-board/settings', { pin: pin.pin, ...(policy ? { policy } : {}), ...p.patch });
    pin.pin = '';
    if (res.status === 200) { status.textContent = 'Saved.'; setTimeout(refresh, 600); return; }
    status.textContent = refusalWords(res.status, res.data);
  });
  return el('details', { class: 'list-section work-settings', id: 'sec-settings' },
    el('summary', { class: 'list-head' }, el('h2', { class: 'eyebrow', text: 'Settings' })),
    el('fieldset', { class: 'work-policies' }, el('legend', { class: 'need-title', text: 'When the agent waits for your OK' }), radios),
    el('div', { class: 'work-settings-grid' }, fields),
    el('div', { class: 'confirm-row' }, save), status);
}

