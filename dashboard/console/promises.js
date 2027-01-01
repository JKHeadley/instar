// Promises page (docs/specs/console-features/work.md, "Commitments → Promises").
// Read with Home's rules; actions use the bearer token only (no PIN on these routes).

import { buildPromisesPage, storyOf, backstoryOf, updateQuestionOf, nextStepOf, actionsFor, PRIORITY_FILTERS, PRIORITY_FILTER_LABELS } from './promises-model.js';
import { isInternalFollowUp } from './home-model.js';
import { promiseActionLinks } from './promise-actions.js';
import { el, setKids, pageHead, section, sheet, closeSheet, closeSheetOf, sheetIsOpen, story, actionButton, note, cantTell, firstPaint, arrivalScroll } from './ui.js';
import { legacyHref } from './nav-model.js';
import { verifiedDisplayName } from './display-identity.js';
import { hashFor, parseConversationRef, refString } from './chats-model.js';
import { topicNameMap } from './topic-names.js';

// Only the next Chats mount can claim this draft. It never enters history or storage.
let pendingQuestion = null;

export function prepareQuestion(ref, question) {
  const destination = hashFor(ref);
  const draft = { destination, question };
  pendingQuestion = draft;
  // The router mounts Chats synchronously on hashchange. Discard an unclaimed draft.
  window.addEventListener('hashchange', () => {
    if (pendingQuestion === draft) pendingQuestion = null;
  }, { once: true });
  closeSheet();
  location.hash = destination;
}

export function takePromiseQuestion() {
  const draft = pendingQuestion;
  pendingQuestion = null;
  if (!draft || location.hash !== draft.destination) return null;
  let used = false;
  return (view, entries) => {
    if (used) return;
    used = true;
    const text = view.textInput;
    if (!view.live || location.hash !== draft.destination || hashFor(view.ref) !== draft.destination ||
        !text?.isConnected || text.disabled || text.readOnly || text.value !== '' || view.files.length ||
        view.replyTo || view.admitting || entries.some(entry => entry.ref === refString(view.ref))) return;
    text.value = draft.question;
    // Show the whole question before it is sent; the page's own limit still caps the height.
    if (text.scrollHeight > text.clientHeight) text.style.height = `${text.scrollHeight + text.offsetHeight - text.clientHeight}px`;
    view.refreshQuestion();
  };
}

/** Telegram link to a topic in the agent's main group, when we know the group. */
export function topicLink(chatId, topicId) {
  if (!chatId || !Number.isFinite(Number(topicId)) || Number(topicId) <= 1 || Number(topicId) >= 1e10) return null;
  const c = String(chatId).replace(/^-100/, '');
  return /^\d+$/.test(c) ? `https://t.me/c/${c}/${Number(topicId)}` : null;
}

export async function renderPromises(main, ctx) {
  if (main.dataset.promisesLoading === '1') return;
  main.dataset.promisesLoading = '1';
  const { get, post } = ctx;
  firstPaint(main, el('section', { class: 'hero page-hero' }, el('div', { class: 'eyebrow', text: 'Work · Promises' }), el('h1', { class: 'page-title skeleton', text: 'Loading promises' })));
  const slow = setTimeout(() => {
    const title = main.querySelector('.page-title.skeleton');
    if (title) title.textContent = 'Still checking promises…';
  }, 3000);
  let res, pool, topics;
  try {
    [res, pool, topics] = await Promise.all([ctx.getCommitments ? ctx.getCommitments() : get('/commitments?scope=mesh', 25000), get('/pool'), get('/telegram/topics?scope=pool', 8000)]);
  } finally {
    clearTimeout(slow);
    main.dataset.promisesLoading = '0';
  }
  const machines = pool.ok && Array.isArray(pool.data && pool.data.machines) ? pool.data.machines : [];
  const names = Object.fromEntries(machines.map((m) => [m.machineId, verifiedDisplayName(m.nickname, m.machineId) || 'another machine']));
  const selfId = pool.ok && pool.data ? pool.data.selfMachineId : null;
  const self = machines.find((m) => m.isSelf || (selfId && m.machineId === selfId)) || {};
  const chatId = self.servesChannels && self.servesChannels.telegram && (self.servesChannels.telegram.chatIds || [])[0];
  const peers = pool.ok ? machines.filter((m) => !(m.isSelf || (selfId && m.machineId === selfId))).length : null;
  const peerIds = pool.ok ? machines.filter((m) => !(m.isSelf || (selfId && m.machineId === selfId))).map((m) => m.machineId) : null;
  const hashParams = new URLSearchParams((location.hash.split('?')[1] || ''));
  const wantPriority = hashParams.get('p') || 'all';
  const page = buildPromisesPage(res, Date.now(), { expectedPeers: peers, peerIds, names, priority: wantPriority, topicNames: topicNameMap(topics) });

  if (!page.ok) {
    const retrying = !res.ok && res.status !== 403 && !['not signed in', 'switched off on this agent'].includes(res.reason);
    setKids(main, pageHead({ eyebrow: 'Work · Promises', headline: retrying ? 'Still checking promises' : 'Promises',
      sub: retrying ? 'Trying again automatically while this page is open.' : '', tone: 'muted' }), cantTell(page.reason), legacyLink());
    return;
  }
  const { sections: s, counts: n, priorityCounts: pc } = page;
  // Priority filter (promise-review-and-priority §2.7): names and counts only, no descriptions.
  const setFilter = (p) => {
    const [route, query = ''] = location.hash.split('?');
    const q = new URLSearchParams(query);
    if (p === 'all') q.delete('p'); else q.set('p', p);
    q.delete('s');
    const rest = q.toString();
    history.replaceState(history.state, '', `${location.pathname}${location.search}${route}${rest ? `?${rest}` : ''}`);
    renderPromises(main, ctx);
  };
  const filterRow = pc && pc.all ? el('div', { class: 'promise-filter', role: 'group', 'aria-label': 'Filter by priority' },
    PRIORITY_FILTERS.filter((p) => p === 'all' || pc[p] > 0).map((p) => el('button', {
      class: 'chip', type: 'button', 'aria-pressed': page.filter === p ? 'true' : 'false',
      text: `${PRIORITY_FILTER_LABELS[p]} ${pc[p]}`, onclick: () => setFilter(p),
    }))) : null;

  const open = (r) => openPromise(r, { post, chatId, names, refresh: async () => { if (main.isConnected) await renderPromises(main, ctx); } });
  setKids(main, 
    pageHead({
      eyebrow: 'Work · Promises', headline: page.headline, sub: page.sub, tone: page.tone,
      // warning-path: inline
      facts: n.waiting ? [{ n: n.waiting, label: 'waiting on you', tone: 'attn', href: '#/work/promises?s=waiting' }] : [],
    }),
    page.coverage ? note(page.coverage) : null,
    filterRow,
    el('div', { class: 'page-sections promise-rows' },
      // When nothing waits on the operator the headline already says so; an empty card would repeat it.
      // warning-path: row
      s.waiting.length ? section({ id: 'waiting', title: 'Waiting on you', rows: s.waiting.map((r) => ({ ...r, tone: 'attn' })), empty: 'Nothing is waiting on you.', onRow: open }) : null,
      // A person is waiting on the agent for these: shown open, first after anything waiting on you.
      s.high.length ? section({ id: 'high', title: 'High priority', rows: s.high, onRow: open }) : null,
      section({ id: 'carrying', title: 'I’m handling', rows: s.carrying, collapsed: true, onRow: open }),
      section({ id: 'handled', title: 'Older, still open', rows: s.handled.map((r) => ({ ...r, tone: 'unknown' })), collapsed: true, onRow: open }),
      section({ id: 'closed', title: 'Closed this week', rows: s.closed, collapsed: true, onRow: open }),
    ),
    legacyLink(),
  );
  // A fact links to its section: open it and scroll there.
  const want = new URLSearchParams((location.hash.split('?')[1] || '')).get('s');
  if (want) {
    arrivalScroll(main.querySelector(`#sec-${want}`), { open: true });
  }
  // Home links to a specific request. Open its action sheet on arrival, so a
  // tap never strands the operator at the top of a long promise list.
  const params = new URLSearchParams((location.hash.split('?')[1] || ''));
  const id = params.get('id');
  const origin = params.get('origin');
  if (id) {
    // Home deep links are action handoffs. A completed request can still appear
    // in Closed this week, but must never reopen as another request for help.
    const request = s.waiting.find((r) => r.id === id && (!origin || r.origin === origin));
    if (request) open(request);
    else clearPromiseDeepLink(id, origin);
  }
}

function clearPromiseDeepLink(id, origin) {
  const [route, query = ''] = location.hash.split('?');
  if (route !== '#/work/promises') return;
  const params = new URLSearchParams(query);
  if (params.get('id') !== id || (params.has('origin') && params.get('origin') !== origin)) return;
  params.delete('id');
  params.delete('origin');
  const rest = params.toString();
  history.replaceState(history.state, '', `${location.pathname}${location.search}${route}${rest ? `?${rest}` : ''}`);
}

function legacyLink() {
  return el('p', { class: 'foot-note' }, el('a', { href: legacyHref('commitments'), text: 'Open promises in the legacy dashboard' }));
}

function openPromise(r, { post, chatId, names, refresh }) {
  const c = r.record;
  const internal = isInternalFollowUp(c);
  const waitsOnYou = c.owner === 'user' || c.blockedOn === 'user-input' || c.blockedOn === 'user-authorization';
  const acts = waitsOnYou ? actionsFor(c) : actionsFor(c).filter((a) => a === 'reopen');
  const link = topicLink(chatId, c.topicId);
  const now = Date.now();
  const missed = Number.isFinite(Date.parse(c.hardDeadlineAt)) && Date.parse(c.hardDeadlineAt) < now;
  const review = c.status === 'violated' && !missed;
  const blocks = [story(storyOf(c, now, names)),
    el('p', { class: 'sheet-next-step', text: nextStepOf(c, now) })];
  const history = el('details', { class: 'promise-backstory' },
    el('summary', { text: 'How this came about' }),
    story(backstoryOf(c, now)),
    el('p', { class: 'promise-backstory-note', text: link
      ? 'This is the history saved with this promise. The conversation may have more context.'
      : 'This is the history saved with this promise. No source conversation link was recorded.' }),
    link ? el('a', { href: link, target: '_blank', rel: 'noopener', text: 'Read the full conversation' }) : null);
  blocks.push(history);
  const row = el('div', { class: 'sheet-actions' });
  const actionLinks = waitsOnYou ? promiseActionLinks(c) : [];
  for (const action of actionLinks) row.append(el('a', {
    class: `${action.primary ? 'btn-primary' : 'btn-quiet'} btn-inline`, href: action.href,
    target: '_blank', rel: 'noopener', text: action.label,
  }));
  const question = !waitsOnYou && !internal ? updateQuestionOf(c, now) : null;
  const key = c.sourceConversationKey;
  const ref = key != null
    ? typeof key === 'string' && (parseConversationRef(key) || parseConversationRef('app:' + key))
    : Number.isSafeInteger(c.topicId) && c.topicId > 1 && parseConversationRef('telegram:' + c.topicId);
  if (question && ref) row.append(el('button', {
    type: 'button', class: 'btn-primary btn-inline promise-draft', text: 'Draft an update question in chat',
    onclick: () => prepareQuestion(ref, question),
  }));
  if (link) {
    const fallback = question ? el('div', { class: 'promise-question-wrap', hidden: true },
      el('p', { class: 'promise-backstory-note', text: 'Copy this question and paste it in the conversation:' }),
      el('textarea', { class: 'promise-question', readonly: true }, question)) : null;
    if (fallback) blocks.push(fallback);
    row.append(el('a', { class: `${actionLinks.length || !waitsOnYou ? 'btn-quiet' : 'btn-primary'} btn-inline`, href: link,
      target: '_blank', rel: 'noopener', text: waitsOnYou ? 'Reply in the conversation' : internal ? 'View source conversation' : 'Optional: copy a question and open chat',
      onclick: question ? () => {
        // Topic links open the right chat; Telegram does not document a draft
        // parameter for private forum topics. Copy the text for one paste.
        if (fallback) fallback.hidden = false;
        if (window.navigator.clipboard?.writeText) void window.navigator.clipboard.writeText(question).catch(() => {
          if (fallback) fallback.querySelector('p').textContent = 'Copying was blocked. Select this question and paste it in the conversation:';
        });
        else if (fallback) fallback.querySelector('p').textContent = 'Copying is unavailable here. Select this question and paste it in the conversation:';
      } : undefined }));
  }
  // Always name the machine that holds it: the same promise id can exist on several
  // machines (ids are per machine), and a bare id is refused as ambiguous.
  const q = r.origin ? `?origin=${encodeURIComponent(r.origin)}` : '';
  const id = encodeURIComponent(c.id);
  const result = async (path, body) => {
    const x = await post(`/commitments/${id}/${path}${q}`, body);
    if (x.ok) return { ok: true, message: path === 'deliver' ? 'Marked as done.' : path === 'withdraw' ? 'Dropped.' : path === 'reopen' ? 'Reopened.' : 'Reminders resumed.' };
    return { ok: false, message: x.reason };
  };
  if (acts.includes('deliver')) row.append(actionButton({ label: waitsOnYou ? 'I handled this' : 'Mark as done', kind: link ? 'quiet' : 'primary',
    confirm: waitsOnYou ? 'Close this reminder? This does not send a reply or perform the requested approval.' : 'Mark this promise as done?',
    run: () => result('deliver', { evidence: 'Closed by hand on the page.' }), done: (box) => setTimeout(() => { closeSheetOf(box); refresh(); }, 700) }));
  if (acts.includes('reopen')) row.append(actionButton({ label: 'Undo — reopen', kind: 'quiet',
    confirm: 'Reopen this promise? My review closed it; it goes back on my list.',
    reason: 'Why it should stay open', run: (why) => result('reopen', { reason: why }), done: (box) => setTimeout(() => { closeSheetOf(box); refresh(); }, 700) }));
  if (acts.includes('resume')) row.append(actionButton({ label: 'Resume reminders', kind: 'quiet', run: () => result('resume', {}), done: refresh }));
  blocks.push(row);
  if (acts.includes('withdraw')) {
    blocks.push(el('div', { class: 'sheet-danger' }, actionButton({
      label: 'Drop this promise', kind: 'danger-quiet', confirm: 'Drop this promise? It closes without being done, and the reason is kept with it.',
      reason: 'Why it no longer matters', run: (why) => result('withdraw', { reason: why }), done: (box) => setTimeout(() => { closeSheetOf(box); refresh(); }, 700),
    })));
  }
  sheet({ title: waitsOnYou ? 'Your response is needed' : 'My follow-up',
    onClose: () => clearPromiseDeepLink(c.id, r.origin) }, ...blocks);
}

export { sheetIsOpen };
