import { renderGlance } from '../glance.js';
import { el, setKids, pageHead, section, note, cardProofHeaders, arrivalScroll, MACHINES_PAGE } from './ui.js';
import { sendPageAct } from './owner-send.js';
import { plainReferenceText, verifiedDisplayName } from './display-identity.js';
import { topicNameMap } from './topic-names.js';
import { conversationHref } from './projects-model.js';

function readOnlySummary(feed) {
  const count = feed?.items?.filter(item => item.canMarkRead === false && !item.read).length;
  if (!count) return '';
  const here = feed.unread ? `${feed.unread} unread you can mark here.` : 'Nothing new here.';
  const elsewhere = count === 1 ? '1 unread on another computer' : `${count} unread on other computers`;
  return `${here} This page shows ${elsewhere}.`;
}

async function request(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { Authorization: `Bearer ${localStorage.getItem('instar_token') || ''}`,
    'Content-Type': 'application/json', ...cardProofHeaders() } });
  let data = null, readable = true;
  try { data = await response.json(); } catch { readable = false; }
  if (!response.ok) throw Object.assign(new Error(data?.error || 'Notifications are unavailable. Try again.'), { status: response.status });
  if (!readable) throw new Error('The answer could not be read.');
  return data;
}
/** One of the page's two reads by itself: its data when the list is really there, else null and the reason. */
const readList = (promise, list) => promise.then(
  (data) => (Array.isArray(data?.[list]) ? { data } : { data: null, error: new Error('The answer had no list.') }),
  (error) => ({ data: null, error }));
const notRead = (what, error) => note(`Couldn’t read ${what}. ${error.message}${/[.!?]$/.test(error.message) ? '' : '.'}`);
/** One link per computer that did not answer, straight to that computer. Its name, never its id; only one this reader's own list shows. None of them there: the way to the page alone. */
function computerLinks(ids, listed, names) {
  const silent = [...new Set(ids)].filter((id) => listed.has(id)), name = (id) => verifiedDisplayName(names[id], id), nameless = silent.filter((id) => !name(id));
  const link = (href, text) => el('a', { href, style: 'display:inline-flex;align-items:center;min-height:44px;margin-right:16px', text });
  return el('p', { style: 'margin:0 0 4px' }, silent.length ? silent.map((id) => link(`${MACHINES_PAGE}?m=${encodeURIComponent(id)}`,
    name(id) ? `Open ${name(id)}` : nameless.length > 1 ? `Open unnamed computer ${nameless.indexOf(id) + 1}` : 'Open the affected computer')) : link(MACHINES_PAGE, 'See machines'));
}
/** The way into the conversation a notice is about, only when this reader's own list shows that conversation. */
function noticeLink(topicId, shown, names) {
  if (!shown.has(String(topicId))) return '';
  return el('a', { class: 'btn-primary btn-inline', style: 'min-height:44px', href: conversationHref(`telegram:${topicId}`),
    text: names[topicId] ? `Open “${names[topicId]}”` : 'Open the conversation' });
}
/** `feed` is null when the notices were not read, `choices` false when the choices were not: neither gets a tile. */
export function notificationsGlanceSpec(feed, activate = {}, choices = true) {
  return { headline: !feed ? 'The notices could not be read.' : feed.unavailable?.length ? 'Some machines did not answer. Open notices to review what is available.'
    : readOnlySummary(feed) || (feed.unread > 0 ? 'Quiet reports are waiting for you to review.' : 'No unread reports from the machines that answered.'),
    tiles: [
      ...(feed ? [{ key: 'notices', label: readOnlySummary(feed) ? 'Unread you can mark here' : 'Unread notices', value: String(feed.unread), onActivate: activate.notices }] : []),
      ...(choices ? [{ key: 'preferences', label: 'Push choices', value: 'Review', onActivate: activate.preferences }] : []),
    ] };
}
/** Bound the first read without losing a notice's full, already-humanized text. */
function noticeBody(text) {
  const chars = Array.from(text);
  if (chars.length <= 320) return el('p', { text });
  return el('div', { class: 'notice-body' },
    el('p', { class: 'notice-preview', text: chars.slice(0, 220).join('').trimEnd() + '…' }),
    el('details', { class: 'notice-disclosure', ontoggle: (event) => {
      const node = event.currentTarget;
      node.toggleAttribute('data-interaction-open', node.open);
    } },
      el('summary', { text: 'Read full notice' }),
      el('p', { class: 'notice-full', text })));
}
/** What the agent's own programs report to the agent: folded, with its number, read only when opened. Nothing is left out. */
function ownReports(count, unread, addCard, silent) {
  let left = count, cursors, asked = false;
  const summary = el('summary', { style: 'padding:12px 0;line-height:24px;cursor:pointer' }), cards = el('div', { class: 'detail-card-grid' }), more = el('div', {});
  const title = () => { summary.textContent = `The agent’s own reports (${left})`; };
  const load = async () => {
    setKids(more, note('Loading…'));
    try {
      const query = new URLSearchParams({ scope: 'pool', unread: String(unread), category: 'own-reports' });
      if (cursors) query.set('cursors', JSON.stringify(cursors));
      const page = await request('/notifications/quiet?' + query);
      for (const item of page.items) addCard(item, cards, (row, button) => {
        if (!button.isConnected) return; // pressed twice
        if (!unread) { button.replaceWith(el('p', { text: 'Read.' })); return; }
        row.remove(); left = Math.max(0, left - 1); title();
      });
      cursors = page.nextCursors;
      setKids(more, page.unavailable?.length ? silent(page.unavailable) : '', page.hasMore ? el('button', { class: 'btn-secondary', style: 'min-height:44px', type: 'button', text: 'Older reports', onclick: load }) : '');
    } catch (error) { setKids(more, notRead('these reports', error), el('button', { class: 'btn-secondary', style: 'min-height:44px', type: 'button', text: 'Try again', onclick: load })); }
  };
  title();
  return el('details', { class: 'own-reports', ontoggle: (event) => {
    event.currentTarget.toggleAttribute('data-interaction-open', event.currentTarget.open);
    if (event.currentTarget.open && !asked) { asked = true; void load(); }
  } }, summary, note('What its watch programs told the agent. It handles these itself.'), cards, more);
}
/** All server/peer text is rendered as text, including stored HTML and quoted notices. */
let notificationClick = 0;
let notificationView = { unread: true, cursors: undefined };
export async function renderNotifications(main, ctx, view) {
  if (view) notificationView = view;
  const root = el('section', { class: 'notifications-page', style: 'min-width:0;overflow-wrap:anywhere' });
  const feedback = el('p', { role: 'status', 'aria-live': 'polite' });
  setKids(main, pageHead({ eyebrow: 'People', headline: 'Notifications', sub: 'Quiet reports stay here. Choose the categories you want pushed to you.' }), root);
  root.append(feedback);
  try {
    const query = new URLSearchParams({ scope: 'pool', unread: String(notificationView.unread) });
    if (notificationView.cursors) query.set('cursors', JSON.stringify(notificationView.cursors));
    const [choicesRead, noticesRead, topics, pool] = await Promise.all([readList(request('/notifications/selectivity?scope=pool'), 'categories'), readList(request('/notifications/quiet?' + query), 'items'),
      // Names for the conversations and machines a notice mentions; a failed read only means the plain fallback words.
      request('/telegram/topics?scope=pool').then((data) => ({ ok: true, data }), () => null),
      request('/pool').then((data) => data, () => null)]);
    const failed = [choicesRead, noticesRead].filter((read) => !read.data).map((read) => read.error);
    // Signed out, or nothing arrived for one reason (switched off): that sentence alone.
    const alone = failed.find((error) => error.status === 401 || error.status === 403)
      || (failed.length === 2 && failed[0].message === failed[1].message ? failed[0] : null);
    if (alone) throw alone;
    // What arrived is shown even when the other half did not.
    const status = choicesRead.data, feed = noticesRead.data;
    const topicNames = topicNameMap(topics);
    const shownTopics = new Set((Array.isArray(topics?.data?.topics) ? topics.data.topics : []).map((row) => String(row?.topicId)));
    const listed = new Set((Array.isArray(pool?.machines) ? pool.machines : []).map((m) => m?.machineId));
    const machineNames = Object.fromEntries((Array.isArray(pool?.machines) ? pool.machines : [])
      .filter((m) => m && typeof m.machineId === 'string' && typeof m.nickname === 'string').map((m) => [m.machineId, m.nickname]));
    // A completed save belongs to this rendered view. Navigation or a newer filter
    // detaches its root; the server write still completes, but must not replace that page.
    const refresh = () => {
      if (root.isConnected && root.parentNode === main) {
        return renderNotifications(main, ctx, { unread: notificationView.unread, cursors: undefined });
      }
    };
    const filter = el('input', { type: 'checkbox', 'aria-label': 'Only unread notices' }); filter.checked = notificationView.unread;
    filter.addEventListener('change', () => renderNotifications(main, ctx, { unread: filter.checked, cursors: undefined }));
    root.append(el('label', { style: 'display:flex;align-items:center;gap:12px;min-height:48px' }, filter, 'Only unread notices'));
    const notices = el('section', {}, el('h2', { text: readOnlySummary(feed) ? (feed.unavailable?.length ? readOnlySummary(feed) : 'Notices') : (feed ? `${feed.unread} unread notices` : 'Notices') }));
    const glance = el('section', { class: 'glance-root' });
    root.append(glance, notices);
    if (!feed) notices.append(notRead('the notices', noticesRead.error));
    if (feed?.unavailable?.length) notices.append(note('Some machines did not answer. Their notices are unknown until they return.'), computerLinks(feed.unavailable, listed, machineNames));
    if (feed && !feed.items.length) notices.append(note(notificationView.unread ? 'No unread notices from the machines that answered.' : 'No notices on this page.'));
    const noticeCards = el('div', { class: 'detail-card-grid' });
    notices.append(noticeCards);
    const addCard = (item, noticeCards, done) => {
      const row = el('article', { class: 'need-card' },
        el('strong', { text: status?.categories.find(c => c.id === item.category)?.description || 'Automated notice' }),
        // Names, not ids: humanize once, then retain the same safe text in the disclosure.
        noticeBody(plainReferenceText(item.text, { topicNames, machineNames })), el('small', { text: [item.count > 1 ? `${item.count} occurrences` : null, new Date(item.updatedAt).toLocaleString()].filter(Boolean).join(' · ') }));
      if (item.canMarkRead === false) {
        const computer = verifiedDisplayName(machineNames[item.machineId], item.machineId) || 'another computer';
        row.append(el('p', { text: item.read ? `Read on ${computer}.` : `Unread on ${computer}. Mark it as read there.` }));
      }
      if (item.canMarkRead !== false) row.append(el('button', { class: 'btn-secondary', style: 'min-height:44px', type: 'button', text: 'Mark read', onclick: async (event) => {
        const button = event.currentTarget;
        try { await request(`/notifications/quiet/${encodeURIComponent(item.id)}?machineId=${encodeURIComponent(item.machineId)}`, { method: 'PATCH', body: '{}' }); await done(row, button); }
        catch (error) { feedback.textContent = error.message; }
      } }));
      noticeCards.append(row);
      const open = noticeLink(item.topicId, shownTopics, topicNames);
      if (open) row.querySelector(':scope > small').after(open);
    };
    for (const item of feed?.items || []) addCard(item, noticeCards, refresh);
    if (feed?.hasMore) notices.append(el('button', { class: 'btn-secondary', style: 'min-height:44px', type: 'button', text: 'Older notices', onclick: () => renderNotifications(main, ctx, { unread: notificationView.unread, cursors: feed.nextCursors }) }));
    if (notificationView.cursors) notices.append(el('button', { class: 'btn-secondary', style: 'min-height:44px', type: 'button', text: 'Newest notices', onclick: refresh }));
    if (feed?.ownReports > 0) notices.append(ownReports(feed.ownReports, notificationView.unread, addCard, (ids) => el('div', {}, note('Some machines did not answer. Their reports are unknown until they return.'), computerLinks(ids, listed, machineNames))));
    if (status?.preferences?.pending) notices.append(note(`Your preference is saved here. ${status.preferences.pending} update(s) are waiting for other machines.`));
    const preferences = el('section', {}, el('h2', { text: 'Choose what reaches you' }), note('Replies and critical recovery notices remain automatic.'));
    if (!status) preferences.append(notRead('your choices', choicesRead.error));
    root.append(preferences);
    renderGlance(document, glance, notificationsGlanceSpec(feed, {
      // A tile leads to its section. Without a line of its own the opened part would say "Nothing here".
      notices: ({ drilldown }) => {
        const summary = readOnlySummary(feed);
        if (summary) drilldown.append(el('p', { text: summary }));
        else
        drilldown.append(el('p', { text: feed.unread ? `${feed.unread} unread notice${feed.unread === 1 ? '' : 's'} across the machines that answered.` : 'No unread notices from the machines that answered.' }));
        if (feed.unavailable?.length) drilldown.append(el('p', { text: 'Some machines did not answer. Their notices are unknown until they return.' }), computerLinks(feed.unavailable, listed, machineNames));
        arrivalScroll(notices, { key: `notifications-click:${++notificationClick}` });
      },
      preferences: ({ drilldown }) => {
        drilldown.append(el('p', { text: choices.length ? 'Use the switches to choose which reports you want pushed to you.' : 'No push choices are listed here.' }));
        if (status.jobsUnavailable?.length) drilldown.append(el('p', { text: 'Some machines did not answer. Their jobs are not listed until they return.' }), computerLinks(status.jobsUnavailable, listed, machineNames));
        arrivalScroll(preferences, { key: `notifications-click:${++notificationClick}` });
      },
    }, Boolean(status)));
    if (!status) return; // no switches, and nothing said about the delivery mode: both come with the choices
    const choices = [
      ...status.categories.filter(category => category.configurable !== false).map(category => ({ label: category.description, push: category.push,
        route: `/notifications/categories/${encodeURIComponent(category.id)}/push`, done: on => `Routine ${category.description.toLowerCase()} ${on ? 'will be pushed to you' : 'will stay in the feed'}.` })),
      ...(status.jobs || []).filter(job => job.enabled !== false).map(job => ({ label: `Job: ${job.name}`, push: job.push,
        route: `/notifications/jobs/${encodeURIComponent(job.slug)}/push`, done: on => `Reports from ${job.name} ${on ? 'will be pushed to you' : 'will stay in the feed'}.` })),
    ];
    for (const choice of choices) {
      const input = el('input', { type: 'checkbox', 'aria-label': `Push ${choice.label.toLowerCase()}`, style: 'width:22px;height:22px' });
      input.checked = choice.push;
      const row = el('label', { style: 'display:flex;align-items:center;gap:12px;min-height:48px' }, input,
        el('span', { text: choice.label }));
      input.addEventListener('change', async () => {
        const enabled = input.checked; input.disabled = true;
        try {
          const answer = await sendPageAct(choice.route, { enabled, confirmedBy: 'dashboard-pin' }, { title: 'Notification preferences',
            explain: 'Confirm which reports should reach you.', signInFirst: true, refused: (res) => [401, 403].includes(res.status) || (res.status === 400 && /^Confirm this change/.test(res.data?.error || '')) });
          if (!answer) { input.checked = !enabled; return; }
          if (!answer.ok) throw new Error(answer.reason);
          const result = answer.data;
          feedback.textContent = result?.message || choice.done(enabled);
        } catch (error) { input.checked = !enabled; feedback.textContent = error.message; }
        finally { input.disabled = false; }
      });
      preferences.append(row);
    }
    if (status.jobsUnavailable?.length) preferences.append(note('Some machines did not answer. Their jobs are not listed until they return.'), computerLinks(status.jobsUnavailable, listed, machineNames));
    root.append(note(status.enabled !== true ? 'Quiet by Default is awaiting its operator enable on this machine.' : status.dryRun ? 'Observation mode: reports are still delivered while the gate is measured.' : 'Quiet by Default is enforcing on this machine.'));
  } catch (error) { feedback.textContent = error.message; }
}
