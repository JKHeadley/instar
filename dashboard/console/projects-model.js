// Projects on the Work door (docs/specs/work-front-doors.md stage 2a): pure model for GET /work/projects.
// The server owns the state words; this only shapes rows and links. No DOM here (tested in node).

import { verifiedDisplayName } from './display-identity.js';

// The server can say why a moving project is waiting. Keep those words intact.
// Preserve explicit warnings from older lists, never infer progress or completion.
const earlierWarnings = new Map([
  ['waiting-on-you', 'Needs you'], ['waiting-on-user', 'Needs you'],
  ['stalled', 'Stuck'], ['stopped-retrying', 'Stuck'], ['stuck', 'Stuck'],
  ['drifting', 'Drifting'], ['paused', 'Paused'],
]);

export function projectStatusOf(p) {
  if (!p || typeof p !== 'object') return null;
  const state = p.state ?? p.lastVerdict;
  const words = typeof p.stateWords === 'string' ? p.stateWords.trim() : '';
  if (p.pausedBy && state !== 'paused') return { label: 'Paused', tone: 'quiet' };
  const label = words || earlierWarnings.get(state) || 'Unknown';
  // warning-path: #/work/board
  const tone = label === 'Unknown' ? 'quiet'
    : ['waiting-on-you', 'waiting-on-user', 'drifting'].includes(state) ? 'attn'
    : ['stalled', 'stopped-retrying', 'stuck'].includes(state) ? 'bad'
    : state === 'moving' && words === 'Moving' ? 'ok' : 'quiet';
  return { label, tone };
}

/** A conversation key ("telegram:107", or a bare app conversation id) as the console's chat link. */
export function conversationHref(key) {
  const k = String(key || '');
  if (!k) return null;
  const ref = /^[a-z]+:/.test(k) ? k : `app:${k}`;
  return `#/work/chats?c=${encodeURIComponent(ref)}`;
}

export function cardHref(id) { return `#/work/board?card=${encodeURIComponent(String(id || ''))}`; }

function cardView(c) {
  return { id: String(c.id), title: String(c.title || 'Untitled card'), sub: c.needLine ? String(c.needLine) : null, href: cardHref(c.id), chatHref: conversationHref(c.conversationKey) };
}

// ── Rows that say something (docs/specs/work-door-project-rows.md §3.1). Every word is the server's;
// a row from an older server (no `actions`) shows none of this and keeps its old shape.

/** What agents measure for one designated item (cos-measured-done-items §2.6): short lines, and its restore link. */
function measuredView(m, checked) {
  const day = (iso) => (typeof iso === 'string' ? shortDate(iso) : null);
  return {
    result: m.report ? `${m.report.met ? 'Met' : 'Not met yet'} (${day(m.report.at)}): ${String(m.report.evidence || '')}` : 'No report yet.',
    lines: [
      `What agents measure: ${String(m.condition || '')}`,
      m.deadline ? `Next report by ${day(m.deadline)}` : null,
      `Why agents have it: ${String(m.why || '')}`,
      `Moved by ${String(m.designatedBy || 'the Chief of Staff')} on ${day(m.designatedAt)}. ${m.noticeDelivered ? 'You were sent a notice.' : 'Your notice is not delivered yet, so it still waits on you.'}`,
    ].filter(Boolean),
    reviewHref: conversationHref(m.reviewedIn),
    restore: !checked && typeof m.restore === 'string' && /^https:\/\//.test(m.restore) ? m.restore : null,
  };
}

/** A done item: the evidence result as before, plus the server's words for a judged item. */
function doneItemView(i) {
  const state = i.state === 'pass' ? 'pass' : i.state === 'fail' ? 'fail' : 'unknown';
  const judged = i.kind === 'owner-judged' || i.kind === 'agent-may-certify';
  // A judged item the owner checked reads as done; one waiting for them is marked as waiting, never as failed.
  const m = i.measured && typeof i.measured === 'object' ? i.measured : null;
  const met = !!(m && m.moved && m.report && m.report.met);
  const mark = judged ? (i.checkedByYou || met ? 'pass' : 'waiting') : state;
  const checkId = typeof i.id === 'string' && i.id.trim() ? i.id : null;
  return { checkId, text: typeof i.text === 'string' ? i.text : '', state, mark, words: i.stateWords ? String(i.stateWords) : null, judged, canMark: i.canMark === true, checked: !!i.checkedByYou, measured: m ? measuredView(m, !!i.checkedByYou) : null };
}

/** "today 14:05", "Nov 3 14:05": when a check ran or will run. */
function whenShort(iso, now) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  const sameDay = new Date(t).toDateString() === new Date(now).toDateString();
  return `${sameDay ? 'today' : shortDate(iso)} ${hhmm(t)}`;
}

/** The new row fields in words; all null on a row from an older server. */
function rowNews(p, state, now) {
  const hasNew = !!(p.actions && typeof p.actions === 'object');
  if (!hasNew) return { reportLine: null, waitingLine: null, stoppedLine: null, checksLine: null, checkNow: null, phoneLine: null, finishWhy: null };
  const report = p.latestReport && p.latestReport.text ? String(p.latestReport.text) : null;
  const waiting = state === 'waiting-on-you' && p.waitingOnYou && p.waitingOnYou.why ? String(p.waitingOnYou.why) : null;
  const stopped = p.stopped && p.stopped.words ? String(p.stopped.words) : null;
  const c = p.checks || {};
  const parts = [];
  if (c.last) { const w = whenShort(c.last, now); if (w) parts.push(`Last checked ${w}`); }
  if (c.nextWords) parts.push(String(c.nextWords));
  else if (c.next) {
    const w = whenShort(c.next, now);
    if (w) parts.push(Date.parse(c.next) < now ? `automatic check overdue since ${w}` : Date.parse(c.next) === now ? `automatic check due now` : `next check ${w}`);
  }
  const a = p.actions;
  const cn = a.checkNow && typeof a.checkNow === 'object' ? a.checkNow : null;
  // Pause, Mark checked and Finish are owner Face ID taps on the phone (spec decisions 6 and 8): said, never offered here.
  const phone = [];
  if (a.pause === 'pause') phone.push('pause it'); else if (a.pause === 'resume') phone.push('resume it');
  // Only items the phone can actually check (an item whose id is used twice cannot be checked on its own).
  if (((p.done && p.done.items) || []).some((i) => i && i.canMark === true && !i.checkedByYou)) phone.push('check the items only you can judge');
  if (a.finish && a.finish.allowed) phone.push('finish it');
  return {
    reportLine: report,
    waitingLine: waiting,
    stoppedLine: stopped,
    checksLine: parts.length ? parts.join(' · ').replace(/^./, (x) => x.toUpperCase()) : null,
    checkNow: cn ? { allowed: cn.allowed !== false, why: cn.why ? String(cn.why) : null } : null,
    phoneLine: phone.length ? `On your phone you can ${phone.length > 1 ? `${phone.slice(0, -1).join(', ')} and ${phone[phone.length - 1]}` : phone[0]} (each needs Face ID).` : null,
    finishWhy: a.finish && !a.finish.allowed && a.finish.why ? String(a.finish.why) : null,
  };
}

function shortDate(iso) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/**
 * The section's model. `ok: false` when the answer cannot be read at all (the page says so, never "no projects").
 * `line` names what could not be checked; `empty` is said only on a complete read with no projects.
 */
export function projectsView(data, now = Date.now()) {
  if (!data || !Array.isArray(data.projects)) return { ok: false };
  const active = [], finished = [], paused = [];
  for (const p of data.projects) {
    const state = String(p.state || 'unknown');
    const status = projectStatusOf(p);
    let words = status.label;
    if (state === 'quiet' && p.workElsewhere) {
      const { project, reviewedAt } = p.workElsewhere;
      const at = Date.parse(reviewedAt);
      if (project) words += ` · Work goes on in ${project}`;
      else if (Number.isFinite(at)) {
        const day = new Date(at).toDateString() === new Date(now).toDateString() ? 'today' : shortDate(reviewedAt);
        words += ` · Last review ${day}, ${new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
      }
    }
    const done = p.done && Number.isFinite(p.done.total) ? p.done : { items: [], met: 0, total: 0 };
    const next = state === 'paused' || state === 'done' ? undefined : p.nextStep;
    const step = next?.text?.trim();
    const card = next?.cardId && (p.cards || []).find(c => c.id === next.cardId && c.lane === 'waiting-on-you');
    const row = {
      nextLine: next === undefined || (next?.cardId && !card) ? null : step ? `Next: ${step}` : 'No next step yet',
      nextHref: card && step ? cardHref(card.id) : null,
      key: String(p.key), title: verifiedDisplayName(p.title, p.key) || 'Project name unavailable', goal: String(p.goal || ''), state, stateWords: words, tone: status.tone,
      // Items nobody has checked yet are not "not done": say so instead of "0 of 3 done".
      doneLine: !done.total ? null : (done.items || []).every((i) => i.state !== 'pass' && i.state !== 'fail') ? `${done.total} to finish, not checked yet` : `${done.met} of ${done.total} done`,
      checksComplete: data.complete !== false && !data.couldNotCheck?.length && done.total === done.items?.length,
      doneItems: (done.items || []).map(doneItemView),
      stopCause: typeof p.stopCause === 'string' ? p.stopCause : null,
      // A project without a done list still gets a state: its row says what that state rests on.
      whyLine: !p.why ? null : state === 'unknown' ? `Why it's not known: ${String(p.why)}` : p.actions ? null : String(p.why),
      pausedLine: state === 'paused' && p.paused ? `You paused it on ${shortDate(p.paused.at)}${p.paused.via === 'app' ? ' in the Instar app' : ''}: "${String(p.paused.quote)}"` : null,
      ...rowNews(p, state, now),
      workLine: p.lastWork && p.lastWork.text && whenShort(p.lastWork.at, now) ? `Last worked on (${whenShort(p.lastWork.at, now)}): ${String(p.lastWork.text)}` : null,
      cards: (p.cards || []).map(cardView), moreCards: Number(p.moreCards) || 0,
      cardsLine: (p.cards || []).length ? `${(p.cards || []).length + (Number(p.moreCards) || 0)} card${(p.cards || []).length + (Number(p.moreCards) || 0) === 1 ? '' : 's'}` : null,
      // A project that is only on record was never due a check: no actions, no check so far, no reason why one failed.
      tracked: !!(p.actions || p.lastCheckAt || p.why),
      chatHref: conversationHref(p.conversationKey || p.key),
      earlier: (p.earlier || []).map((e) => ({ text: `${verifiedDisplayName(e.title, e.key) || 'An earlier conversation'} is now part of this project`, href: conversationHref(e.key) })),
      apps: appsView(p, now),
    };
    (state === 'done' ? finished : state === 'paused' ? paused : active).push(row);
  }
  const couldNot = Array.isArray(data.couldNotCheck) ? data.couldNotCheck.map(String) : [];
  const line = couldNot.length ? `Could not check ${couldNot.join(' and ')}, so this may not be everything.` : null;
  const loose = (data.notInProject || []).map(cardView);
  // Project tracking switched off is said as such, never as "no projects" (it was not checked).
  const cos = Array.isArray(data.sources) ? data.sources.find((x) => x && x.id === 'chiefOfStaff') : null;
  const off = !!cos && cos.state === 'off' && !active.length && !finished.length && !paused.length;
  const empty = !off && !active.length && !finished.length && !paused.length && !couldNot.length;
  return { ok: true, active, finished, paused, loose, line, empty, off, count: active.length + finished.length + paused.length };
}

// A delay belongs to the opened project. A missing reading says nothing about whether work resumed.
export function projectDelay(project, data, unreadable = false) {
  if (['paused', 'done'].includes(project.state)) return null;
  const unknown = 'The current wait could not be checked.';
  if (unreadable) return unknown;
  if (data?.view !== 'full' || data.conversationKey !== project.key || !Object.hasOwn(data, 'continuation')) return null;
  const open = data.continuation?.stalls?.open;
  if (data.complete !== true || !Array.isArray(open)) return unknown;
  if (!open.length) return null;
  if (open.some(item => !Number.isFinite(item?.ageMs) || item.ageMs < 0)) return unknown;
  const oldest = open.reduce((a, b) => a.ageMs >= b.ageMs ? a : b);
  const total = Math.floor(oldest.ageMs / 60000);
  const days = Math.floor(total / 1440), hours = Math.floor(total / 60) % 24;
  const minutes = days ? 0 : total % 60;
  const age = [days && `${days} day${days === 1 ? '' : 's'}`,
    hours && `${hours} hour${hours === 1 ? '' : 's'}`, minutes && `${minutes} minute${minutes === 1 ? '' : 's'}`]
    .filter(Boolean).join(' and ') || 'less than a minute';
  const reasons = {
    'background-hold': 'Background work needs to finish.',
    'owner-turn-hold': 'The project is allowing time for your conversation to continue.',
    'held-unresolved': 'A message to continue could not be delivered yet.',
    held: 'A message to continue is on its way.',
    draining: 'An earlier delivery is finishing.',
    paused: 'The project is paused.',
    parked: 'The project has been set aside.',
  };
  const reason = Object.hasOwn(reasons, oldest.holdReason) ? reasons[oldest.holdReason] : '';
  return [open.length === 1 ? `This project has been waiting for ${age}.` : `The oldest wait has lasted ${age}.`, reason].filter(Boolean).join(' ');
}

// ── Target and forecast of each milestone (GET /work/projects/:key/momentum) ───────────────────────

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = '(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?';
const DAY = '(\\d{1,2})(?:st|nd|rd|th)?(?![\\d:.]*\\d)';
const DATE = new RegExp(`(\\d{4})-(\\d{2})-(\\d{2})(?:T[\\d:.]+(?:Z|[+-]\\d{2}:?\\d{2})?)?|\\b${MONTH} ${DAY}(?:, (\\d{4}))?|\\b${DAY} ${MONTH}(?: (\\d{4}))?\\b`, 'g');
const TO = '\\s?(?:-|–|to|until)\\s?';
/** Words that make a date say something else than "then": the sentence itself is one tap away. */
const UNSURE = /\b(?:not?|never|before|after|earliest|latest|later|from|between|since|or|than|instead|was|were|missed|moved|slipped|unless)\b/i;

/**
 * What the row says of a forecast, which is free text a session wrote: "Forecast Dec 30" or "Forecast Dec 30-31" when one
 * plain date or one plain range stands there, "See forecast" when dates stand there in any other way, else that there is none.
 */
export function forecastLine(text) {
  const all = String(text || ''), see = 'See forecast';
  const found = [...all.matchAll(DATE)].map((m) => {
    // With a clock time it is a moment, shown in local time as the target is.
    const at = m[1] !== undefined && m[0].includes('T') ? new Date(m[0]) : null;
    const [year, month, day] = at ? [at.getFullYear(), at.getMonth(), at.getDate()] : m[1] !== undefined ? [Number(m[1]), Number(m[2]) - 1, Number(m[3])]
      : [Number(m[6] ?? m[9]) || null, MONTHS.indexOf((m[4] ?? m[8]).slice(0, 3).toLowerCase()), Number(m[5] ?? m[7])];
    return { year, month, day, monthFirst: m[4] !== undefined && m[6] === undefined, from: m.index, to: m.index + m[0].length };
  });
  if (!found.length) return 'Forecast: No date recorded';
  const real = (d) => { const t = new Date(d.year ?? 2028, d.month, d.day); return t.getMonth() === d.month && t.getDate() === d.day; };
  const [a, b] = found, last = b ?? a;
  const sentence = all.slice(0, a.from).split(/[;!?\n]|\.\s/).pop() + all.slice(a.from, last.to).replace(/\./g, '') + all.slice(last.to).split(/[;!?\n]|\.(?:\s|$)/)[0];
  if (found.length > 2 || !found.every(real) || UNSURE.test(sentence) || /\d\s?(?:-|–|to|until|and|\/|&|,)\s?$/.test(all.slice(0, a.from))) return see;
  const short = (d) => new Date(2028, d.month, d.day).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  let end = b;
  const rest = all.slice(last.to), more = new RegExp(`^${TO}${DAY}(?! ?${MONTH})`).exec(rest);
  if (more && !b && a.monthFirst) end = { ...a, day: Number(more[1]), to: a.to + more[0].length };
  else if (b && !new RegExp(`^${TO}$`).test(all.slice(a.to, b.from))) return see;
  if (/^\s?(?:(?:-|–|and|\/|&|,)\s?\d{1,2}(?![\d:])|(?:to|until)\b)/.test(all.slice((end ?? a).to))) return see;
  if (!end) return `Forecast ${short(a)}`;
  // Backwards is no range; without years, up to half a year ahead is.
  const ahead = a.year && end.year ? (end.year - a.year) * 12 + end.month - a.month : (end.month - a.month + 12) % 12;
  if (!real(end) || ahead < 0 || ahead > 6 || (ahead === 0 && end.day <= a.day)) return see;
  return ahead === 0 && short(a).endsWith(String(a.day)) ? `Forecast ${short(a)}-${end.day}` : `Forecast ${short(a)} to ${short(end)}`;
}

/**
 * The open milestones of one project: name, target and forecast. Null when there is nothing to show. The view without the
 * owner's proof has no names and no forecast: it gives the count and the next target, and `locked`.
 */
export function milestonesView(data) {
  const nodes = data && data.momentum && Array.isArray(data.momentum.nodes) ? data.momentum.nodes : [];
  const at = (n) => { const t = Date.parse(n.target); return Number.isFinite(t) ? t : Infinity; };
  const open = nodes.filter((n) => n && (n.status === 'planned' || n.status === 'active')).sort((x, y) => at(x) - at(y));
  if (!open.length) return null;
  const target = (n) => (at(n) === Infinity ? 'No target recorded' : `Target ${shortDate(n.target)}`);
  const note = data.couldNotCheck?.includes('written-choice-unavailable')
    ? 'Your written choice could not be checked. It cannot be used to add milestones right now.'
    : data.complete === false ? 'Not every machine could be read, so this may not be everything.' : null;
  if (data.view !== 'full') return { locked: true, note, line: `${open.length} open milestone${open.length === 1 ? '' : 's'}. ${at(open[0]) === Infinity ? 'No target recorded' : `Next target ${shortDate(open[0].target)}`}.` };
  const choice = data.writtenChoice;
  const picked = choice && Number.isFinite(Date.parse(choice.chosenAt)) && Array.isArray(choice.proposedChecks)
    ? [
        [`Chosen by you on ${new Date(choice.chosenAt).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}${choice.correction ? ' · Has a correction' : ''}`],
        ...(choice.correction ? [['Your correction', choice.correction]] : []),
        ['Original request', choice.choice],
        ...(choice.goal ? [['Your goal', choice.goal]] : []),
        ['Our interpretation', choice.mappedTo],
        ['Our proposed completion checks', ...choice.proposedChecks],
      ]
    : null;
  return { locked: false, note, ...(picked ? { picked } : {}), rows: open.map((n) => {
    const text = String(n.forecast || '').trim();
    const checkId = data.complete === true && typeof n.doneItemId === 'string' ? n.doneItemId : null;
    const result = typeof n.result === 'string' ? n.result.trim() : '';
    return { checkId, result, title: String(n.title || 'Milestone without a name'), target: target(n), forecast: forecastLine(text), text: text || null };
  }) };
}

// The milestone can outlive a refresh of the project. Resolve its link against this draw's checks.
export function milestoneCheck(project, milestone) {
  if (!project.checksComplete || !milestone.checkId) return null;
  const matches = project.doneItems.filter((item) => item.checkId === milestone.checkId);
  if (matches.length !== 1) return null;
  const item = matches[0];
  return item.text.trim() ? item : null;
}

// ── Project apps (docs/specs/project-apps.md §3.5) ──────────────────────────────────────────────
// The server adds apps / offers / answers / addable to a row only when the feature is on; a row
// without them has no apps. Every address comes from the server's own console route, and only a
// console hash route ("#/...") or the one custom-app wrapper path is ever used as a link, so a
// stored value can never become a script URL.

const MAX_BUTTONS = 3;
const DAY_MS = 24 * 3600 * 1000;
const PLATFORM = { telegram: 'Telegram', slack: 'Slack' };
const VIA = { console: 'console', desktop: 'desktop app', phone: 'phone', bearer: 'agent' };

/** A console hash route, or null for anything else (never a javascript: or outside URL). */
export function safeHash(href) {
  const h = String(href || '');
  return /^#\/[A-Za-z0-9/_\-?=&%.:]*$/.test(h) ? h : null;
}

/** The shared custom-app wrapper page, exactly this shape (project-apps-sandbox §3.6), never anything else. */
const WRAPPER_RE = /^\/dashboard\/project-app\/\?app=pa_[0-9a-f]{16}$/;

/** An app's Open link: a console hash route, or the custom-app wrapper path; null for anything else. */
export function safeAppHref(href) {
  const h = String(href || '');
  return safeHash(h) || (WRAPPER_RE.test(h) ? h : null);
}

/** How the page follows an app link: a hash route stays in the console, the wrapper is a page load. */
export function appNavigation(href) {
  const h = safeAppHref(href);
  if (!h) return null;
  return h.startsWith('#') ? { kind: 'hash', href: h } : { kind: 'page', href: h };
}

function hhmm(t) {
  return new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });
}

/**
 * One app's summary as a line: "headline · as of 14:05", or "last updated Nov 3" when the summary is
 * more than a day old. Pending and unreadable are said as such, never as zeros.
 * Returns { text, state, action?: {label, href} }.
 */
export function summaryLine(app, now = Date.now()) {
  const state = app && app.summaryState;
  if (state === 'ok' && app.summary && app.summary.headline) {
    const t = Date.parse(app.summary.asOf);
    const when = !Number.isFinite(t) ? '' : now - t > DAY_MS ? ` · last updated ${shortDate(app.summary.asOf)}` : ` · as of ${hhmm(t)}`;
    return { text: `${String(app.summary.headline)}${when}`, state: 'ok' };
  }
  if (state === 'pending') return { text: app.summaryWhy ? String(app.summaryWhy) : 'Reading the board…', state: 'pending' };
  const action = app && app.summaryAction && safeHash(app.summaryAction.href) ? { label: String(app.summaryAction.label || 'Open'), href: safeHash(app.summaryAction.href) } : null;
  return { text: app && app.summaryWhy ? String(app.summaryWhy) : 'The summary could not be read.', state: 'unreadable', ...(action ? { action } : {}) };
}

/** The pin status line for an attached app, or null when there is nothing to say or do. */
export function pinLine(pin) {
  if (!pin || typeof pin !== 'object') return null;
  const where = PLATFORM[pin.platform] || 'the conversation';
  if (pin.state === 'failed') return { text: `Couldn't pin the link in ${where}: ${pin.reason ? String(pin.reason) : 'no reason was given'}`, tone: 'bad', action: { label: 'Try again', act: 'retry' } }; // warning-path: inline
  if (pin.state === 'out-of-date') return { text: 'The pinned link is out of date', tone: 'attn', action: { label: 'Update link', act: 'update-link' } }; // warning-path: inline
  if (pin.state === 'uncertain') return { text: 'I may have posted the link already; check the conversation', tone: 'attn', action: { label: 'Post the link again', act: 'post-again' } }; // warning-path: inline
  if (pin.state === 'pending') return { text: `Pinning the link in ${where}…`, tone: 'quiet', action: null };
  return null;
}

function answerWords(a, title) {
  const on = shortDate(a.at);
  const via = VIA[a.via] ? ` (${VIA[a.via]})` : '';
  if (a.by === 'agent') return `Your agent withdrew ${title}${on ? ` on ${on}` : ''}`;
  const verb = a.answer === 'attach' ? 'attached' : a.answer === 'decline' ? 'said no to' : a.answer === 'detach' ? 'removed' : String(a.answer || 'answered');
  return `You ${verb} ${title}${on ? ` on ${on}` : ''}${via}`;
}

/** The first line of the agent's reason, and the rest (shown when expanded). */
function splitWhy(why) {
  const s = String(why || '').trim();
  const i = s.indexOf('\n');
  return i < 0 ? { first: s, rest: '' } : { first: s.slice(0, i).trim(), rest: s.slice(i + 1).trim() };
}

/**
 * A project row's apps, shaped for the page. `has` is false when the row carries no app fields at
 * all (feature off), so the page adds nothing.
 */
/**
 * A custom app that does not run (project-apps-sandbox, part 2): the words in place of its summary, or
 * null when it runs (or is a builtin app, which carries no state). Such an app has nothing to open.
 */
export function notRunningLine(app) {
  const state = app && app.state;
  if (state === 'off') return { text: 'Stopped', state: 'off' };
  if (state === 'not-approved') return { text: 'Waiting for your approval', state: 'not-approved' };
  return null;
}

export function appsView(row, now = Date.now()) {
  const r = row || {};
  const has = ['apps', 'offers', 'answers', 'addable'].some((k) => Array.isArray(r[k]));
  const apps = (Array.isArray(r.apps) ? r.apps : []).filter((a) => a && a.appRef).map((a) => {
    const title = String(a.title || a.appRef);
    const off = notRunningLine(a);
    return {
      appRef: String(a.appRef), title, label: `Open ${title}`, href: off ? null : safeAppHref(a.openHref),
      line: off || summaryLine(a, now), pin: pinLine(a.pin), ...(off ? { notRunning: off.state } : {}),
    };
  });
  const titles = new Map();
  for (const list of [r.addable, r.offers, r.apps]) for (const x of Array.isArray(list) ? list : []) if (x && x.appRef) titles.set(String(x.appRef), String(x.title || x.appRef));
  const titleOf = (ref) => titles.get(String(ref)) || String(ref);
  const offers = (Array.isArray(r.offers) ? r.offers : []).filter((o) => o && o.appRef).map((o) => {
    const why = splitWhy(o.why);
    return { appRef: String(o.appRef), title: titleOf(o.appRef), label: `Your agent suggests: ${titleOf(o.appRef)}`, whyFirst: why.first, whyRest: why.rest, at: String(o.at || '') };
  });
  const addable = (Array.isArray(r.addable) ? r.addable : []).filter((x) => x && x.appRef).map((x) => ({ appRef: String(x.appRef), title: titleOf(x.appRef), note: x.note ? String(x.note) : null }));
  const answers = (Array.isArray(r.answers) ? r.answers : []).filter((a) => a && a.appRef).map((a) => ({ appRef: String(a.appRef), text: answerWords(a, titleOf(a.appRef)) }));
  const withHref = apps.filter((a) => a.href);
  return {
    has,
    buttons: withHref.slice(0, MAX_BUTTONS),
    more: Math.max(0, withHref.length - MAX_BUTTONS),
    // A stopped or unapproved app reads "Sales pipeline · Stopped" on the collapsed row (no Open there).
    headline: !apps.length ? null : apps[0].notRunning ? { text: `${apps[0].title} · ${apps[0].line.text}`, state: apps[0].line.state } : apps[0].line,
    apps, offers, addable, answers,
    pins: apps.filter((a) => a.pin).map((a) => ({ appRef: a.appRef, title: a.title, ...a.pin })),
    hint: offers.length ? (offers.length === 1 ? 'Your agent has a suggestion' : `Your agent has ${offers.length} suggestions`) : null,
  };
}

/** A project key in the console's conversation form ("telegram:128732", "app:<id>"). */
export function conversationRefOf(key) {
  const k = String(key || '');
  if (!k) return '';
  return /^[a-z]+:/.test(k) ? k : `app:${k}`;
}

/**
 * The strip for an open conversation: the project whose key is that conversation, when it has an
 * attached app. `ref` is the conversation as "kind:id". Null when there is none or the read failed.
 */
export function appStripFor(data, ref, now = Date.now()) {
  if (!data || !Array.isArray(data.projects) || !ref) return null;
  const want = String(ref);
  const p = data.projects.find((x) => x && conversationRefOf(x.conversationKey || x.key) === want);
  if (!p) return null;
  const v = appsView(p, now);
  // Keep the existing app in reach even when Metrics is first in attachment order.
  const metrics = v.apps.find(a => a.appRef === 'builtin:project-metrics' && a.href);
  const first = v.apps.find(a => a !== metrics && a.href) || metrics || v.apps.find(a => a.notRunning);
  if (!first) return null;
  const strip = a => ({ projectKey: String(p.key), appRef: a.appRef, title: a.title, label: a.href ? 'Open' : null, href: a.href || null, line: a.line });
  return metrics && first !== metrics ? { ...strip(first), metrics: { ...strip(metrics), label: 'Metrics' } } : strip(first);
}

/** What "Ask for an update" answered, in words: checked now, queued with the server's words, or the refusal. */
export function checkAnswerWords(status, data) {
  const d = data || {};
  if (status === 200 && d.ok) return { ok: true, words: 'Checked just now.' };
  if (status === 202 && d.ok) return { ok: true, words: d.words ? String(d.words) : 'The Chief of Staff will check it on its next round.' };
  if (!status) return { ok: false, words: 'The server could not be reached. Nothing was asked.' };
  return { ok: false, words: d.detail ? String(d.detail) : 'That did not go through. Nothing was asked.' };
}

/** The path of a project-app write route. */
export function appPath(projectKey, appRef, what) {
  return `/work/projects/${encodeURIComponent(String(projectKey))}/apps/${encodeURIComponent(String(appRef))}/${what}`;
}
