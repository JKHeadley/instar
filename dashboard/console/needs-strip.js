// The Needs-you strip (docs/specs/work-front-doors.md decision 2, §2.1): above both front doors, drawn
// from the one server read (GET /needs). The only inbox and the only count. It hides only when a
// complete read returns zero; a failed read, a failed source or a read still loading keeps it, says
// "could not check …", and marks the count incomplete.
import { needsHref } from './needs-link.js';
import { el } from './ui.js';
import { sendPageAct } from './owner-send.js';
import { createStrictAction, drawableStrictRows, isLegacyRow, signInMatchLine, withQuotedTitle } from './needs-actions.js';

export const STRIP_ROWS = 3;
// Home keeps the strip's room from the first drawing, so only the first request stands open there; one tap shows the rest.
const HOME_ROWS = 1;
// Its own period, apart from the pages' 30 s refresh, so a leak of either is visible on its own.
export const STRIP_REFRESH_MS = 45000;
// warning-path: row
const TONE_DOT = { bad: 'dot bad', attn: 'dot attn', unknown: 'dot unknown' };

// A zero from a list that some place did not answer: say that, not "nothing".
const INCOMPLETE = 'Some checks are incomplete';
const list = (words) => (words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`);

/**
 * res: the console read result ({ ok, data } | { ok: false, reason }), or null while loading.
 * Returns what the strip shows. Pure, no DOM.
 */
export function stripModel(res, { expanded = false, max = STRIP_ROWS } = {}) {
  if (!res) return { show: true, state: 'loading', badge: '…', incomplete: true, title: 'Checking what needs you…', rows: [], more: 0, line: '' };
  if (!res.ok) {
    // An agent server older than the read (404) is "could not check" too: never a zero.
    return { show: true, state: 'unknown', badge: '?', incomplete: true, title: 'Could not check what needs you', rows: [], more: 0, line: `The list did not load: ${res.reason || 'no answer'}. Checking again shortly.` };
  }
  const d = res.data || {};
  const items = Array.isArray(d.items) ? d.items : null;
  const count = Number.isSafeInteger(d.count) && d.count >= 0 ? d.count : null;
  const page = d.continuation;
  const cursor = (v) => v === null || (typeof v === 'string' && v.length > 0);
  const validPage = page === undefined || (page && Number.isSafeInteger(page.start) && page.start >= 0
    && items && page.start + items.length <= count && (items.length > 0 || count === 0)
    && cursor(page.nextCursor) && cursor(page.previousCursor)
    && (page.nextCursor !== null) === (page.start + items.length < count)
    && (page.previousCursor !== null) === (page.start > 0));
  if (!items || items.length > 100 || count === null || items.length > count || !validPage
    || items.some((item) => !item || typeof item.title !== 'string' || typeof item.action?.kind !== 'string')) return { show: true, state: 'unknown', badge: '?', incomplete: true, title: 'Could not check what needs you', rows: [], more: 0, line: 'The list answered in a shape this page cannot read.' };
  const missed = Array.isArray(d.couldNotCheck) ? d.couldNotCheck.filter((x) => typeof x === 'string') : [];
  const strict = d.schemaVersion === 2;
  const notes = strict && Array.isArray(d.notes) ? d.notes.filter((note) => typeof note === 'string' && note.trim()) : [];
  const diverted = strict && Number.isSafeInteger(d.divertedCount) && d.divertedCount > 0
    ? d.divertedCount : 0;
  const divertNote = diverted === 1 ? '1 item was left out because it is the agent’s own work, not a request for you.'
    : diverted ? `${diverted} items were left out because they are the agent’s own work, not requests for you.` : '';
  const complete = d.complete === true && missed.length === 0 && notes.length === 0;
  const truncated = !page && (d.truncated === true || count > items.length);
  const omitted = Math.max(0, count - items.length);
  if (count === 0 && complete && !truncated) return { show: false, state: 'ok', badge: '0', incomplete: false, title: '', rows: [], more: 0, line: divertNote };
  // Expand only rows actually received. The server bounds each answer; name any omitted rows.
  const shown = expanded ? items : items.slice(0, max);
  const rows = strict ? shown.map(withQuotedTitle) : shown;
  return {
    show: true,
    // warning-path: row
    state: count > 0 ? (items.some((i) => i.tone === 'bad') ? 'bad' : 'attn') : 'unknown',
    // "12+" when some place could not be checked: at least that many (the line under it names what was missed).
    badge: `${count}${complete ? '' : '+'}`,
    incomplete: !complete,
    title: count > 0 ? 'Needs you' : complete ? 'Nothing found so far' : INCOMPLETE,
    rows,
    more: Math.max(0, items.length - rows.length),
    truncated,
    page,
    strict,
    line: [
      missed.length ? `Could not check ${list(missed)}.` : '',
      ...notes,
      divertNote,
      !complete && !missed.length && !notes.length ? 'Some checks did not finish.' : '',
      truncated ? `This list has ${items.length} of ${count} needs.${omitted > 0 ? ` ${omitted} more ${omitted === 1 ? 'is' : 'are'} not shown.` : ' Some needs may not be shown.'}` : '',
    ].filter(Boolean).join(' '),
  };
}

export function homeNeedsModel(model) {
  const count = Number.parseInt(model.badge, 10);
  return {
    ...(model.firstHref ? { firstId: model.rows[0]?.id } : {}),
    combined: true,
    authoritative: true,
    state: model.state === 'loading' ? 'loading' : model.incomplete ? (count > 0 ? 'partial' : 'unknown') : model.state,
    count,
    rows: model.rows.map((row, index) => ({
      main: row.title,
      ...(index === 0 && model.firstHref ? { action: { kind: 'href', href: model.firstHref } } : {}),
    })),
    statusNote: model.line,
  };
}

/**
 * The strip's one-line, closed form (Justin, 2026-11-20: the open card was "messy, confusing, hard to
 * digest, takes up too much space"). One calm line that reads at a glance: a tone dot, "Needs you · N"
 * ("N+" when some place could not be checked) and the first need's title on one line; the full list,
 * paging and the could-not-check sentences open on demand. Same words as the Instar app's build-120 line.
 */
export function compactLine(m) {
  if (!m || !m.show) return null;
  if (m.state === 'loading') return { label: 'Checking what needs you…', first: '', tone: 'unknown' };
  const count = Number.parseInt(String(m.badge), 10);
  if (!Number.isFinite(count)) return { label: 'Could not check what needs you', first: '', tone: 'unknown' };
  if (count === 0) return { label: 'Needs you · ?', first: m.incomplete ? INCOMPLETE : '', tone: 'unknown' };
  const first = m.rows && m.rows[0] ? String(m.rows[0].title || '') : '';
  // warning-path: row
  return { label: `Needs you · ${count}${m.incomplete ? '+' : ''}`, first, tone: m.state === 'bad' ? 'bad' : 'attn' };
}

/** A row's card link, only when it points at a Work page card (never another place); the label is the server's fixed words. */
export function cardLinkOf(row) {
  const c = row && row.card;
  if (!c || typeof c.href !== 'string' || !/^#\/work\/board\?card=[A-Za-z0-9_%.-]{1,200}$/.test(c.href)) return null;
  return { href: c.href, label: typeof c.label === 'string' && c.label ? c.label : 'Has a card on the work board' };
}

/** Group only by structured source and severity; never infer whether an ask is legitimate from its wording. */
export function needGroups(rows) {
  const labels = { plans: 'Plans to review', workBoard: 'Work that needs you', 'chief-of-staff': 'Project decisions', accounts: 'Sign-ins', 'document-decisions': 'Documents to review', approvals: 'Permissions to review' };
  const groups = new Map();
  for (const row of rows) {
    const label = row.tone === 'bad' ? 'Problems to check' : labels[row.source] || 'Other requests';
    if (!groups.has(label)) groups.set(label, { label, rows: [] });
    groups.get(label).rows.push(row);
  }
  return [...groups.values()];
}

// Each shell owns its answer and timer. A late read from a previous door cannot populate this one.
let stopPrevious;
// Chats may point to a request already admitted by this strip. Never copy the
// count or start another read. A change of shell also changes the host.
const chatLinks = new WeakMap();
const completeLinks = new WeakSet();
export function chatRequestsComplete(host) { return completeLinks.has(host); }
export function chatRequestLinks(host) { return chatLinks.get(host) || []; }
// Open or closed, kept across page changes in this tab (closed by default).
let rememberedOpen = false;
const inboxModes = new WeakMap();
export function setInboxMode(host, enabled) { inboxModes.get(host)?.(enabled); }

export function reminderTimes(now = new Date()) {
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(9, 0, 0, 0);
  const monday = new Date(now);
  monday.setHours(9, 0, 0, 0);
  monday.setDate(monday.getDate() + (8 - monday.getDay()) % 7);
  if (monday <= now) monday.setDate(monday.getDate() + 7);
  const seen = new Set();
  return [['In 3 hours', now.getTime() + 10800000], ['Tomorrow at 9 AM', tomorrow.getTime()], ['Monday at 9 AM', monday.getTime()]]
    .filter(([, t]) => !seen.has(t) && seen.add(t));
}

function when(t) {
  return new Date(t).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}
export function mountNeedsStrip(host, { get, hrefFor, open: startOpen, home = false, onModel, signedAdapters = {} }) {
  stopPrevious?.();
  let actionBusy = false;
  let active = true, expanded = false, busy = false, sequence = 0, open = typeof startOpen === 'boolean' ? startOpen : rememberedOpen;
  let answer = null, cursor = null, failure = null, actionStatus = '';
  let retryTarget = { cursor: null, start: 0 };
  const button = (text, click, attrs = {}) => el('button', {
    type: 'button', class: 'needs-more link-btn', text, onclick: click, ...attrs,
  });
  const quiet = (text, click, attrs = {}) => button(text, click, { class: 'btn-quiet', ...attrs });
  let inbox = false, later = false, undo = null;
  let compactKey = null;
  const save = async (row, until) => {
    if (!active || actionBusy || !inbox) return;
    if (until !== null && !(until > Date.now())) { actionStatus = 'Choose a time in the future.'; paint(); return; }
    const run = ++sequence;
    actionBusy = true;
    busy = false;
    const { ref, changedMs } = row.reminder;
    try {
      const token = localStorage.getItem('instar_token');
      const current = () => active && sequence === run && inbox && token === localStorage.getItem('instar_token');
      const res = await sendPageAct('/needs/reminder', { ref, changedMs, until }, {
        title: 'Change when this question appears', explain: 'Only you can change your Inbox.',
        headers: { 'X-Instar-Needs-Contract': 'in-place-v2' }, isCurrent: current, stillWanted: current,
      });
      if (!res) return;
      const saved = res.ok && res.data.reminder;
      if (!active || run !== sequence || token !== localStorage.getItem('instar_token')) return;
      if (!saved || saved.ref !== ref || saved.until !== until || !(saved.changedMs > changedMs)) {
        actionStatus = res.status === 409 ? 'That request changed. Check the list again.' : 'Couldn’t save that change. Try again.';
        if (res.status === 409) await load({ cursor: null, start: 0 });
        else paint();
        return;
      }
      actionStatus = until ? row.title + ' will return on ' + when(until) + '.' : row.title + ' is back in Needs you.';
      undo = until ? { title: row.title, reminder: saved, said: actionStatus } : null; // Undo stands only beside its own sentence
      if (!until) later = false;
      await load({ cursor: null, start: 0 });
    } catch {
      if (active && sequence === run) { actionStatus = 'Couldn’t confirm that change. Check the list again.'; paint(); }
    } finally { actionBusy = false; }
  };
  const reminderControls = row => {
    if (!inbox || !row.reminder) return null;
    const act = until => save(row, until);
    if (!row.reminder.until) return quiet('Remind me', () => {
      const t = new Date(); t.setDate(t.getDate() + 1); t.setHours(9, 0, 0, 0); void act(t.getTime());
    }, { 'aria-label': 'Remind me tomorrow at 9 AM about ' + row.title });
    const custom = el('input', { type: 'datetime-local', class: 'reason-input search-input', 'aria-label': 'Choose a local date and time' });
    return el('div', { class: 'needs-reminder sort-row' }, el('span', { text: when(row.reminder.until) }),
      quiet('Undo', () => act(null)),
      el('details', {}, el('summary', { text: 'Change' }), el('div', { class: 'sort-row' },
        ...reminderTimes().map(([label, time]) => quiet(label, () => act(time))),
        custom, quiet('Use this time', () => act(new Date(custom.value).getTime())))));
  };
  const paint = () => {
    const max = home ? HOME_ROWS : STRIP_ROWS;
    // An unavailable request must not use up the only visible place on Home.
    const filterFirst = answer?.data?.schemaVersion === 2 && !expanded;
    const m = stripModel(answer, { expanded: expanded || filterFirst, max });
    const counts = inbox && answer?.ok && m.badge !== '?' && answer.data?.inbox;
    if (counts) {
      later = counts.showingLater;
      if (counts.later || actionStatus || !counts.available) {
        m.show = true;
        m.title = later ? 'Later' : 'Needs you';
      }
    }
    const pageLength = m.rows.length;
    if (m.strict) {
      // A legacy row keeps its link; an in-place row is drawn only where this device can finish it.
      // A card approval or answer this device cannot sign opens the card's own page (§6), never a count.
      m.rows = drawableStrictRows(m.rows, signedAdapters);
      if (m.rows.length < pageLength) {
        m.line = [m.line, 'Some requests cannot be completed on this device.'].filter(Boolean).join(' ');
      }
    }
    if (m.strict && filterFirst) {
      m.more = Math.max(0, m.rows.length - max);
      m.rows = m.rows.slice(0, max);
    }
    if (!home && hrefFor) {
      const all = stripModel(answer, { expanded: true });
      const rows = all.strict ? drawableStrictRows(all.rows, signedAdapters) : all.rows;
      const namedTopics = new Set();
      const links = later ? [] : rows.flatMap((row, i) => {
        if (all.strict && !isLegacyRow(row)) return [];
        const target = hrefFor(row.action);
        const chat = row.alsoOpens?.href ? hrefFor({ kind: 'href', href: row.alsoOpens.href }) : target;
        if (typeof target !== 'string' || typeof chat !== 'string') return [];
        if (row.action.kind === 'topic' && target.startsWith('#/work/chats?')) {
          const refs = new URLSearchParams(target.slice(target.indexOf('?'))).getAll('c');
          const id = row.action.topicId;
          if (Number.isSafeInteger(id) && id > 0 && refs.length === 1 && refs[0] === `telegram:${id}`) namedTopics.add(row);
        }
        return [{ target, chat, first: i === 0, question: row.title?.trim().slice(0, 120), ...(row.reminder ? { requestKey: row.reminder.ref } : {}) }];
      });
      chatLinks.set(host, links);
      // A missing source keeps its warning. Only the returned requests can name
      // chats, so an unrelated sign-in need not have a link. Check every topic
      // before filtering for what this device can draw.
      if (!later && answer?.ok && all.badge !== '?' && !all.truncated && all.rows.length === answer.data.count
        && !all.page?.previousCursor && !all.page?.nextCursor
        && all.rows.every(row => row.action.kind !== 'topic' || namedTopics.has(row))) completeLinks.add(host);
      else completeLinks.delete(host);
      queueMicrotask(() => {
        if (active && host.isConnected && chatLinks.get(host) === links)
          host.dispatchEvent(new host.ownerDocument.defaultView.Event('chat-requests'));
      });
    }
    // Only use the destination of a row we actually draw. In-place actions stay in the list.
    const rowHref = (row) => needsHref(row?.linkRef) ||
      (row && hrefFor && (!m.strict || isLegacyRow(row)) ? hrefFor(row.action) : null);
    const firstHref = rowHref(m.rows[0]);
    onModel?.({ ...m, firstHref });
    delete host.dataset.cut;
    host.hidden = !m.show && !home && !actionStatus;
    if (!m.show && (home || actionStatus)) {
      // On Home the headline already says it: the sentence stays for screen readers, without an empty frame.
      host.dataset.state = 'ok';
      host.replaceChildren(el('p', { class: home && !actionStatus ? 'sr-only' : 'needs-line', role: 'status', text: actionStatus || 'Nothing needs you right now.' }));
      if (home && m.line) host.append(el('p', { class: 'needs-line', text: m.line }));
      return;
    }
    host.dataset.state = m.state;
    host.dataset.incomplete = m.incomplete ? '1' : '0';
    if (!m.show) { host.replaceChildren(); return; }
    host.dataset.open = open ? '1' : '0';
    const toggle = (next) => { open = next; if (!home) rememberedOpen = next; if (!next) expanded = false; paint(); host.querySelector('.needs-compact, .needs-close')?.focus(); };
    if (!open) {
      const c = compactLine(m);
      if (counts && counts.later) c.label = 'Needs you · ' + counts.active + ' · Later · ' + counts.later;
      const linked = firstHref && c.first;
      compactKey = linked ? JSON.stringify([m.rows[0].id, firstHref, m.rows[0].title]) : null;
      const toggleList = el('button', { type: 'button', class: 'needs-compact', 'aria-expanded': 'false',
        'aria-label': `${c.label}${!linked && c.first ? ': ' + c.first : ''}. Show the list`, onclick: () => toggle(true) },
        el('span', { class: TONE_DOT[c.tone] || 'dot attn', 'aria-hidden': 'true' }),
        el('span', { class: 'needs-compact-label', text: c.label }),
        ...(!linked ? [el('span', { class: 'needs-compact-first', text: c.first })] : []),
        el('span', { class: 'chev', 'aria-hidden': 'true', text: '›' }));
      host.replaceChildren(linked ? el('div', { class: 'needs-split' }, toggleList,
        el('a', { class: 'needs-compact-first', text: c.first, href: firstHref })) : toggleList);
      return;
    }
    const heading = el('h2', { class: 'needs-heading', tabindex: '-1', text: m.title });
    const renderRow = (r) => {
      if (m.strict && !isLegacyRow(r) && !needsHref(r.linkRef)) {
        const adapters = Object.fromEntries(Object.entries(signedAdapters).map(([kind, invoke]) => [kind, async (id, control) => {
          if (actionBusy) return;
          actionBusy = true;
          control.disabled = true;
          try {
            const result = await invoke(id, control);
            if (!active || result === 'cancelled') return;
            actionStatus = result === 'stale' ? 'This request has changed. Check the current list.' :
              result === 'completed' ? 'The request was completed.' : 'Could not complete this request.';
            if (result === 'stale' || result === 'completed') await load({ cursor: null, start: 0 });
            else paint();
          } catch {
            if (active) { actionStatus = 'Could not complete this request.'; paint(); }
          } finally { actionBusy = false; control.disabled = false; }
        }]));
        return el('li', {}, el('div', { class: 'needs-row' }, el('div', { class: 'needs-text' },
          el('span', { class: 'needs-title', text: r.title }),
          el('span', { class: 'needs-why', text: r.why || '' }),
          ...(signInMatchLine(r) ? [el('span', { class: 'needs-why needs-match', text: signInMatchLine(r) })] : []),
          createStrictAction(r, adapters))), reminderControls(r));
      }
      const href = rowHref(r);
      const body = [el('span', { class: TONE_DOT[r.tone] || 'dot attn', 'aria-hidden': 'true' }),
        el('span', { class: 'needs-text' }, el('span', { class: 'needs-title', text: r.title }), el('span', { class: 'needs-why', text: r.why || '' }))];
      // A row that is its card (needs-one-list) keeps the source's own page one tap away; a row only linked to a card
      // (work-board-cards-appear §3) gets the card link. Both are siblings, never nested; the card link is skipped
      // when the row itself already opens that card.
      const also = r.alsoOpens && typeof r.alsoOpens.href === 'string' && hrefFor ? hrefFor({ kind: 'href', href: r.alsoOpens.href }) : null;
      const card = cardLinkOf(r);
      const cardHref = card && hrefFor ? hrefFor({ kind: 'href', href: card.href }) : card?.href;
      const showCard = card && cardHref !== href && !needsHref(r.linkRef);
      const action = href ? el('span', { class: 'needs-row-action', text: cardHref === href ? 'Open card' : 'Open details' }) : null;
      return el('li', {}, href ? el('a', { class: 'needs-row needs-row-link', href }, ...body, action) : el('div', { class: 'needs-row' }, ...body),
        reminderControls(r),
        ...(showCard ? [el('a', { class: 'link-btn needs-card-link', href: card.href, text: card.label })] : []),
        ...(also && !needsHref(r.linkRef) ? [el('a', { class: 'needs-also', href: also, text: r.alsoOpens.label || 'Open the project conversation' })] : []));
    };
    const rows = expanded ? el('div', { class: 'needs-groups', tabindex: '0', role: 'region', 'aria-label': 'Requests that need you' }, needGroups(m.rows).map((g) =>
      el('section', { class: 'needs-group', 'aria-label': g.label },
        el('h3', { class: 'needs-group-heading', text: `${g.label} · ${g.rows.length}` }),
        el('ul', { class: 'needs-rows' }, g.rows.map(renderRow)))))
      : el('ul', { class: 'needs-rows' }, m.rows.map(renderRow));
    const controls = [];
    if (counts && counts.later) controls.push(button(later ? 'Needs you · ' + counts.active : 'Later · ' + counts.later, () => {
      later = !later; expanded = true; actionStatus = ''; undo = null;
      void load({ cursor: null, start: 0 });
    }));
    if (counts && !counts.available) controls.push(el('p', { class: 'needs-line', text: 'Later is unavailable. All requests are shown.' }));
    const previous = counts && !later && undo?.said === actionStatus && undo.reminder.until > Date.now() ? undo : null;
    // What was not checked, and other notes, open with the same tap. Beside a request the button names it; without one it stays in sight.
    const flip = () => {
      expanded = !expanded;
      if (!expanded && m.page?.start > 0) { void load({ cursor: null, start: 0 }); return; }
      if (!expanded) cursor = null;
      paint();
      const firstNewRow = expanded && host.querySelector('.needs-groups');
      (firstNewRow || host.querySelector('[aria-expanded]'))?.focus();
    };
    const folds = home && !failure && m.line && m.rows.length > 0;
    if (m.more > 0 || folds || (expanded && (home || pageLength > max || m.page?.previousCursor)) || (!expanded && m.page?.nextCursor)) {
      const text = expanded ? 'Show fewer' : m.page?.nextCursor ? 'Show more needs' : m.truncated ? `Show ${m.more} more available ${m.more === 1 ? 'item' : 'items'}` :
        m.more === 0 ? (m.incomplete ? 'Show what was not checked' : 'About this list') :
        (m.more === 1 ? 'One more thing needs you. Show it' : `${m.more} more things need you. Show all`);
      controls.push(button(folds && !expanded && m.incomplete ? `${text} · ${INCOMPLETE.toLowerCase()}` : text, flip, { 'aria-expanded': String(expanded) }));
    }
    if (expanded && m.page && pageLength) {
      const { start, previousCursor, nextCursor } = m.page;
      controls.push(el('p', { role: 'status', text: `Showing ${start + 1}–${start + pageLength} of ${answer.data.count}` }));
      if (nextCursor || previousCursor) controls.push(el('nav', { 'aria-label': 'Needs list pages' },
        previousCursor && button('Previous page', () => load({ cursor: previousCursor, end: start })),
        nextCursor && button('Next page', () => load({ cursor: nextCursor, start: start + pageLength }))));
    }
    if (failure) controls.push(button(failure === 'stale' ? 'Reload current list' : 'Try again',
      () => load(failure === 'stale' ? { cursor: null, start: 0 } : retryTarget)));
    host.replaceChildren(el('div', { class: 'needs-head' }, heading,
      // "0+" beside "Some checks are incomplete" says nothing more.
      !(home && m.badge === '0+') && el('span', { class: 'needs-badge', 'aria-label': m.incomplete ? `${String(m.badge).replace(/\+$/, '')} or more` : m.badge, text: m.badge }),
      el('button', { type: 'button', class: 'needs-close link-btn', 'aria-expanded': 'true', 'aria-label': 'Hide the list', text: 'Hide', onclick: () => toggle(false) })),
      ...(m.rows.length ? [rows] : []), ...controls,
      ...(actionStatus ? [el('div', { class: 'needs-line sort-row' }, el('p', { role: 'status', text: actionStatus }),
        previous && quiet('Undo', () => save(previous, null)))] : []),
      ...(m.line && (expanded || !folds) ? [el('p', { class: 'needs-line', text: failure === 'stale' ? 'The needs list changed. Reload to see its current items.' : m.line })] : []));
    // Home shows a long request as a preview (console.css). Steps that do not fit the reserved
    // room wait behind the same tap; measured at that height, so the page never moves, not even for a moment.
    const list = home && !expanded && host.querySelector('.needs-rows');
    if (!list) return;
    host.style.height = host.ownerDocument.defaultView.getComputedStyle(host).minHeight;
    const tall = host.lastElementChild.getBoundingClientRect().bottom > host.getBoundingClientRect().bottom + 1;
    if (tall) host.dataset.cut = '1';
    if (!host.querySelector('button.needs-more[aria-expanded]')
      && (tall || [...list.querySelectorAll('.needs-title, .needs-why')].some((x) => x.scrollHeight > x.clientHeight + 1))) {
      list.after(button('Show the whole request', flip, { 'aria-expanded': 'false' }));
    }
    host.style.height = '';
  };
  const load = async (target, background = false) => {
    const run = ++sequence;
    busy = true;
    if (!background) { answer = null; failure = null; paint(); }
    let res;
    const params = new URLSearchParams();
    if (target.cursor !== null) params.set('cursor', target.cursor);
    if (inbox) params.set('inbox', later ? 'later' : 'active');
    try { res = await get('/needs' + (params.size ? '?' + params : '')); }
    catch { res = { ok: false, reason: 'the server could not be reached' }; }
    if (!active || !host.isConnected || sequence !== run) return;
    busy = false;
    const denied = res?.status === 401 || res?.status === 403 || res?.reason === 'not signed in';
    if (res?.ok) {
      const model = stripModel(res, { expanded: true });
      const start = model.page?.start ?? 0;
      if (model.badge === '?' || (target.cursor !== null && !model.page)
        || (target.start !== undefined && start !== target.start)
        || (target.end !== undefined && start + model.rows.length !== target.end)) {
        res = { ok: false, reason: 'the page could not be read' };
      }
    }
    const focused = document.activeElement;
    const focusInStrip = host.contains(focused);
    const closedFocus = background && !open && focusInStrip;
    const previousKey = closedFocus && focused.matches('a.needs-compact-first') ? compactKey : null;
    // Protect an existing action during polling. Focus on Hide while loading must not discard the first answer.
    // A background poll must not close the date picker or discard an unfinished edit.
    if (background && inbox && !denied && host.querySelector('details[open]')) return;
    if (background && !closedFocus && !inbox && answer?.ok && res?.ok && !failure && focusInStrip && focused.matches('a, button, .needs-groups')) return;
    failure = res?.ok || denied ? null : res?.status === 409 ? 'stale' : 'retry';
    retryTarget = denied ? { cursor: null, start: 0 } : target;
    cursor = denied ? null : target.cursor;
    if (denied) expanded = false;
    answer = res || { ok: false, reason: 'no answer' };
    paint();
    if (closedFocus && !host.hidden) {
      // Never redirect Enter to a different request after a background update.
      const same = previousKey && previousKey === compactKey;
      const target = same && host.querySelector('a.needs-compact-first');
      (target || host.querySelector('button.needs-compact, .needs-heading'))?.focus({ preventScroll: true });
    } else if ((background && focusInStrip) || (!background && document.activeElement === document.body)) host.querySelector('.needs-heading')?.focus();
  };
  const timer = setInterval(() => {
    if (!host.isConnected) { stop(); return; }
    if (!busy && !actionBusy && failure !== 'stale' && document.visibilityState !== 'hidden') {
      void load(failure === 'retry' ? retryTarget : { cursor, start: answer?.data?.continuation?.start ?? 0 }, true);
    }
  }, STRIP_REFRESH_MS);
  if (!home) inboxModes.set(host, enabled => {
    if (!active || inbox === enabled) return;
    inbox = enabled; later = false; expanded = false; undo = null; actionStatus = '';
    if (inbox) open = true;
    void load({ cursor: null, start: 0 });
  });
  const stop = () => { active = false; clearInterval(timer); inboxModes.delete(host); };
  stopPrevious = stop;
  paint();
  void load({ cursor: null, start: 0 }, true);
  return stop;
}
