// Native console Conversations. Reading takes the page's sign-in (the PIN once, or the phone inside the app);
// changing groups takes the PIN sign-in.
// UI is a projection consumer: no inferred grouping, routing, or decision state.
import { el, pageHead, setKids, note, askPin, cardProofHeaders, forgetCardProof, operatorSession, forgetOperatorSession, arrivalScrollPosition } from './ui.js';
import { signInToLook } from './owner-send.js';
import { listModel, nodeModel, pageQuery, graphHistoryRoute, historyModel, encodeNodeRef, localOnlyEnvelope, localOnlyWords, projectForEffort, graphConversationKey } from './conversations-model.js';
import { trackedProjects, projectHref } from './chats-model.js';
import { conversationHref } from './projects-model.js';
import { mountPending } from './conversation-pending.js';
import { correctionControls } from './conversation-corrections.js';
import { effortActionControls } from './conversation-effort-actions.js';
import { erasureControls } from './conversation-erasure.js';
import { machineControls } from './conversation-machines.js';
import { renderSuggestions } from './conversation-suggestions.js';
import { openMakeCard, sourceKeyFor, messageIdFor } from './make-card.js';
import { mountSourceCards } from './conversation-source-cards.js';
import { frontCouldNotReach } from './net-state.js';
import { savedChats } from './saved-chats.js';
import { conversationSession } from './conversation-session.js';

const PAGE = '#/work/conversations';
const ROOTS = '/conversation-graph/roots';
const visits = new Map(); // Navigation only (scroll/cursors), never transcript content.
const runs = new WeakMap();

function routeState() {
  const params = new URLSearchParams(location.hash.split('?')[1] || '');
  const view = params.get('view');
  return { view: view === 'all' || view === 'suggestions' ? view : 'overview', q: params.get('q') || '', ref: params.get('node') || '' };
}

function href({ view = 'overview', q = '', ref = '' } = {}) {
  const p = new URLSearchParams();
  if (view === 'all' || view === 'suggestions') p.set('view', view);
  if (q) p.set('q', q);
  if (ref) p.set('node', ref);
  return PAGE + (p.size ? `?${p}` : '');
}

function remember() {
  const key = location.hash;
  const prior = visits.get(key) || {};
  visits.delete(key);
  visits.set(key, { ...prior, scroll: window.scrollY });
  while (visits.size > 40) visits.delete(visits.keys().next().value);
}

function nav(label, target, className = 'btn-quiet btn-inline', nodeNavigation = false) {
  return el('a', { class: className, href: target, text: label, onclick: nodeNavigation ? openNode : remember });
}

function openNode(event) {
  remember();
  const target = new URL(event.currentTarget.href).hash;
  visits.set(target, { ...(visits.get(target) || {}), origin: location.hash });
}

function bearer() { try { return localStorage.getItem('instar_token') || ''; } catch { return ''; } }

function unreachable(response) {
  return frontCouldNotReach(response.status) || response.headers?.has?.('X-Instar-Saved-At');
}

async function read(path, signal, body, sameReader) {
  const pin = operatorSession(), proof = cardProofHeaders();
  if (!proof || (body !== undefined && !pin)) return { ok: false, status: 403, needsUnlock: true };
  const deadline = new AbortController();
  const timeout = setTimeout(() => deadline.abort(), 20000);
  const onAbort = () => deadline.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  try {
    const r = await fetch(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Authorization: `Bearer ${bearer()}`, ...proof,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      cache: 'no-store', signal: deadline.signal,
    });
    if (body === undefined && path !== '/work/projects' && unreachable(r)) return { ok: false, status: r.status, offline: true };
    const data = await r.json().catch(error => {
      if (r.ok && body === undefined && (deadline.signal.aborted || error?.name === 'TypeError')) throw error;
      return {}; // Invalid JSON still goes through the ordinary model check.
    });
    if (sameReader && !sameReader()) return { ok: false, aborted: true, status: 0 };
    // A projects-only refusal says nothing about access to the conversation graph.
    if (path === '/work/projects' && r.status === 403) return { ok: false, status: 403 };
    if (r.status === 401 || r.status === 403) {
      // The phone's sign-in is dropped only when it ran out: a 403 on it means that this one part needs the PIN.
      if (pin) forgetOperatorSession(); else if (r.status === 401) forgetCardProof();
      return { ok: false, status: r.status, needsUnlock: true };
    }
    return { ok: r.ok, status: r.status, data };
  } catch (error) {
    return { ok: false, aborted: error?.name === 'AbortError', status: 0, offline: true };
  } finally { clearTimeout(timeout); signal?.removeEventListener('abort', onAbort); }
}

// An expired proof can itself abort the run that drew Unlock. Check its identity
// and the mounted page so neither a later render nor a new route gets replaced.
function stillHere(main) {
  const run = runs.get(main), key = location.hash, page = main.firstElementChild;
  return () => main.isConnected && runs.get(main) === run && location.hash === key && main.firstElementChild === page;
}

async function checkConnection(main, retry) {
  const current = stillHere(main);
  const deadline = new AbortController();
  let slow = false;
  const timer = setTimeout(() => { slow = true; deadline.abort(); }, 5000);
  try {
    const response = await fetch('/health', { cache: 'no-store', credentials: 'omit', signal: deadline.signal });
    if (!unreachable(response)) return;
  } catch { /* @silent-fallback-ok: a failure shows the offline view below, silence adds the way to saved chats. */ }
  finally { clearTimeout(timer); }
  if (!current()) return;
  if (!slow) { failure(main, { offline: true }, retry); return; }
  // An agent that is only slow can still take the PIN. Keep that step and add the other way beside it.
  void offerSavedChats(main, () => main.querySelector('.need-card')?.append(
    el('div', { class: 'more-actions' }, savedLink('btn-quiet btn-inline'))));
}

const savedLink = className => nav('Chats saved in this browser', '#/work/chats', className);

async function offerSavedChats(main, show) {
  const current = stillHere(main);
  let saved;
  try {
    saved = savedChats(() => {});
    const titles = await saved.list();
    if (titles.length && current()) show();
  } catch { /* @silent-fallback-ok: without verified history keep just the connection note and retry. */ }
  finally { saved?.dispose(); }
}

function unlock(main, retry) {
  const reading = !!cardProofHeaders(); // signed in for reading: this one step needs the PIN
  const ask = { title: reading ? 'Change your groups' : 'Your conversations', explain: reading ? 'Changing your groups needs your PIN.' : 'Unlock your private conversations.' };
  setKids(main, el('div', { class: 'conversations-page' },
    pageHead({ eyebrow: 'Conversations', headline: 'Your conversations' }),
    el('div', { class: 'need-card' },
      el('p', { class: 'need-sub', text: reading ? 'You can read here. This step needs your PIN.' : 'Unlock to see your groups and conversation history.' }),
      el('button', { type: 'button', class: 'btn-primary btn-inline', text: reading ? 'Enter PIN' : 'Unlock', onclick: async () => {
        if (reading ? await askPin({ ...ask, adapter: 'session' }) : await signInToLook(ask)) retry();
      } }),
      reading ? el('button', { type: 'button', class: 'btn-quiet btn-inline', text: 'Keep reading', onclick: retry }) : null)));
  void checkConnection(main, retry);
}

/** Signed in for reading only: one quiet button where the controls for changes would stand. */
function changesNeedPin(retry) {
  if (operatorSession()) return null;
  return el('p', { class: 'need-sub conversation-changes' }, el('button', { type: 'button', class: 'btn-quiet btn-inline', text: 'Change groups', onclick: async () => {
    if (await askPin({ title: 'Change your groups', explain: 'Changing your groups needs your PIN.', adapter: 'session' })) retry();
  } }));
}

function failure(main, result, retry) {
  if (result.needsUnlock) { unlock(main, retry); return; }
  const text = result.offline ? 'The agent could not be reached.'
    : result.status === 503 ? 'Conversations is not switched on here yet.'
      : result.status === 404 ? 'This conversation is unavailable.'
        : 'Conversations could not be loaded. Try again.';
  // Switched off here (never released on this agent): the working Chats page is offered, not a dead end.
  const off = !result.offline && result.status === 503 && result.data?.code === 'conversation-graph-off';
  const action = off ? el('a', { class: 'btn-primary btn-inline', href: '#/work/chats', text: 'Open Chats' })
    : el('button', { type: 'button', class: 'btn-quiet btn-inline', text: 'Try again', onclick: retry });
  setKids(main, el('div', { class: 'conversations-page' },
    pageHead({ eyebrow: 'Conversations', headline: 'Your conversations' }),
    note(off ? 'This view of your conversations is not switched on here yet. Chats shows the same conversations, and you can read and reply there.' : text),
    result.offline ? el('div', { class: 'more-actions' }, action) : action));
  if (result.offline) void offerSavedChats(main, () => action.before(savedLink('btn-primary btn-inline')));
}

// Scope the one projects answer to this authorized render, including later pages.
// The effort heading already reads it. Lists never wait for it to draw links.
function conversationRows(state, signal, current) {
  let request, index, clock, day;
  const proof = cardProofHeaders(), token = bearer();
  const headers = Object.entries(proof || {});
  const sameReader = () => current() && token === bearer() && proof
    && headers.every(([key, value]) => cardProofHeaders()?.[key] === value);
  const readProjects = () => request ??= read('/work/projects', signal, undefined, sameReader);
  function projects() {
    return index ??= readProjects().then(result => {
      const data = result.ok && result.data;
      const rows = new Map();
      if (data?.viewer?.role !== 'owner' || !Array.isArray(data.projects)) return rows;
      for (const project of data.projects) {
        const key = project?.conversationKey;
        if (typeof key !== 'string' || !key) continue;
        // Like Chats, a bare app id and its app: form refer to the same conversation.
        rows.set(key.includes(':') ? key : 'app:' + key, project);
      }
      return rows;
    });
  }

  function itemRow(item, proposed = false) {
    const key = sourceKeyFor(item.frontDoor || item.ref);
    const at = typeof item.sourceFreshness === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(item.sourceFreshness)
      ? Date.parse(item.sourceFreshness) : NaN;
    let activity = null;
    if (Number.isFinite(at)) {
      const date = new Date(at);
      const format = date.toDateString() === new Date().toDateString()
        ? (clock ??= new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }))
        : (day ??= new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }));
      const title = 'Last activity ' + date.toLocaleString();
      activity = el('time', { class: 'row-end', datetime: item.sourceFreshness, title, 'aria-label': title, text: format.format(date) });
    }
    // Reserve the second line before the answer arrives. Proposed shares it.
    const label = proposed ? 'Proposed' : '';
    const detail = key || proposed ? el('span', { class: 'row-sub', style: 'min-height:1.4em', text: label }) : null;
    const row = el('a', { class: 'row conversation-row', href: href({ ...state, ref: item.key }), onclick: openNode,
      style: 'align-items:center;grid-template-columns:minmax(0,1fr) ' + (activity ? 'auto auto' : 'auto') },
      el('span', { class: 'row-main' },
        el('span', { class: 'row-title', style: detail ? 'display:block;white-space:nowrap;text-overflow:ellipsis' : null, text: item.title }), detail),
      activity, el('span', { class: 'chev', 'aria-hidden': 'true', text: '›' }));
    if (key) void projects().then(rows => {
      if (!sameReader()) return;
      const project = rows.get(key);
      if (!project) return;
      const known = typeof project.state === 'string' && project.state.trim() !== '' && project.state !== 'unknown';
      const waiting = project.chatNeedsOwner === true || project.state === 'waiting-on-you';
      if (!known && !waiting) return;
      const words = known && typeof project.stateWords === 'string' ? project.stateWords.trim() : '';
      const name = typeof project.title === 'string' ? project.title.trim() : '';
      if (!waiting && words.startsWith('Waiting on you')) return;
      const prompt = waiting && !words.startsWith('Waiting on you') ? 'Waiting on you' : '';
      detail.textContent = [prompt, words, label, name !== item.title ? name : ''].filter(Boolean).join(' · ');
      detail.title = detail.textContent;
    });
    return row;
  }
  return { itemRow, readProjects };
}

function messageRow(message, node) {
  const time = Date.parse(message.at);
  // "Make a card" from this message (work-front-doors stage 2b): only where the conversation can be a card's source.
  const canCard = node && sourceKeyFor(node.ref) && messageIdFor(message) && message.text;
  const makeCard = canCard ? el('button', { type: 'button', class: 'btn-quiet btn-inline conversation-make-card', text: 'Make a card',
    onclick: () => openMakeCard(message, node.ref, { onMade: (cardId) => { location.hash = `#/work/board?card=${encodeURIComponent(cardId)}`; } }) }) : null;
  return el('article', { class: `conversation-message${message.fromUser ? ' from-user' : ''}` },
    el('div', { class: 'need-sub' },
      el('span', { text: message.fromUser ? (message.senderName || 'You') : message.fromWorkBoard ? 'Work board' : 'Agent' }),
      Number.isFinite(time) ? el('time', { datetime: message.at, text: new Date(time).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }) }) : null),
    el('p', { class: 'conversation-message-text', text: message.text }),
    message.attachmentCount ? el('p', { class: 'need-sub', text: `${message.attachmentCount} attachment${message.attachmentCount === 1 ? '' : 's'} · Open the original conversation to view.` }) : null,
    makeCard);
}

async function transcript(node, controller, current, main, retry) {
  const region = el('section', { class: 'conversation-transcript', 'aria-label': 'Conversation history' },
    el('p', { role: 'status', class: 'need-sub', text: 'Loading history…' }));
  const path = graphHistoryRoute(node);
  if (!path) { region.replaceChildren(note('The original history is not available on this machine.')); return region; }
  const result = await read(path, controller.signal);
  if (!current()) return region;
  if (result.needsUnlock) { unlock(main, retry); return null; }
  const model = result.ok ? historyModel(result.data, node.source) : { ok: false };
  if (!model.ok) { region.replaceChildren(note('The original history could not be loaded.')); return region; }
  const messages = el('div', { class: 'conversation-messages' }, model.messages.map((m) => messageRow(m, node)));
  const status = el('p', { class: 'need-sub', role: 'status' });
  const seen = new Set(model.messages.map((m) => m.key));
  region.replaceChildren(messages, status);
  if (!model.messages.length) messages.append(note('No recorded messages are available here.'));
  if (model.observedOnly) region.append(el('p', { class: 'need-sub', text: 'Recorded history · Earlier Telegram messages may be missing.' }));
  if (model.partial) region.append(note('Some machines did not answer. This history may be incomplete.'));
  if (model.before) {
    let before = model.before;
    const more = el('button', { type: 'button', class: 'btn-quiet btn-inline', text: 'Earlier messages' });
    more.addEventListener('click', async () => {
      more.disabled = true; status.textContent = 'Loading earlier messages…';
      const next = await read(graphHistoryRoute(node, before), controller.signal);
      if (!current()) return;
      if (next.needsUnlock) { unlock(main, retry); return; }
      const earlier = next.ok ? historyModel(next.data, node.source) : { ok: false };
      if (!earlier.ok) { status.textContent = 'Earlier messages could not be loaded.'; more.disabled = false; return; }
      const added = earlier.messages.filter((m) => !seen.has(m.key));
      added.forEach((m) => seen.add(m.key));
      messages.prepend(...added.map((m) => messageRow(m, node)));
      more.hidden = !earlier.before || earlier.before === before;
      before = earlier.before;
      more.disabled = false;
      status.textContent = earlier.partial ? 'Some machines did not answer.' : '';
    });
    region.prepend(more);
  }
  return region;
}

function restoreScroll(key) {
  const position = visits.get(key)?.scroll;
  if (typeof position === 'number') arrivalScrollPosition(position, { key: `conversations:${key}` });
}

export async function renderConversations(main, ctx) {
  runs.get(main)?.abort();
  const controller = new AbortController();
  runs.set(main, controller);
  const key = location.hash;
  const state = routeState();
  const current = () => !controller.signal.aborted && main.isConnected && location.hash === key;
  const retry = () => renderConversations(main, ctx);
  if (!cardProofHeaders()) { unlock(main, retry); return; }
  const { itemRow, readProjects } = conversationRows(state, controller.signal, current);
  const byPin = !!operatorSession();
  // A local sign-in expiry must clear private DOM even while a sheet holds
  // the ordinary page refresh. Tie this observer to the current render only.
  const enforceLock = () => {
    if (!main.isConnected || location.hash !== key) { controller.abort(); return; }
    if (byPin && !operatorSession()) { // the PIN sign-in ended: a change under way ends with it
      controller.abort(); forgetOperatorSession();
      if (cardProofHeaders()) { remember(); retry(); } else unlock(main, retry);
    } else if (!cardProofHeaders()) { controller.abort(); forgetCardProof(); unlock(main, retry); }
  };
  const pageDocument = main.ownerDocument;const pageWindow=pageDocument.defaultView;
  const lockWatch = setInterval(enforceLock, 250);
  pageDocument.addEventListener('visibilitychange', enforceLock);
  pageWindow?.addEventListener('instar-owner-locked',enforceLock);
  controller.signal.addEventListener('abort', () => {
    clearInterval(lockWatch); pageDocument.removeEventListener('visibilitychange', enforceLock);pageWindow?.removeEventListener('instar-owner-locked',enforceLock);
  }, { once: true });
  // Clear private content before any asynchronous owner-authorized read.
  setKids(main, el('div', { class: 'conversations-page', 'aria-busy': 'true' },
    pageHead({ eyebrow: 'Conversations', headline: 'Loading conversations…' })));
  if (state.view === 'suggestions' && !state.ref) {
    if (!byPin) { unlock(main, retry); return; } // the list is there to be answered, and every answer changes a group
    // The list has its own Refresh button, and an Accept runs for minutes: the console's 30 s page
    // re-run would reload the list under the owner and cancel an Accept mid-way. This view refreshes itself.
    ctx?.selfRefreshing?.();
    await renderSuggestions({ main, send: (path, body) => read(path, controller.signal, body), current,
      unlock: () => unlock(main, retry),
      header: pageHead({ eyebrow: 'Conversations', headline: 'Suggested groups' }),
      back: nav('Back to your groups', href()),
      openEffort: (effort) => href({ ref: encodeNodeRef(effort) }) });
    return;
  }
  if (state.ref) {
    const result = await read(`/conversation-graph/nodes/${encodeURIComponent(state.ref)}`, controller.signal);
    if (!current()) return;
    if (!result.ok) { failure(main, result, retry); return; }
    const model = nodeModel(result.data);
    if (!model.ok) { failure(main, { status: 0 }, retry); return; }
    const node = model.node;
    // An effort the Chief of Staff tracks is a Project (work-front-doors §3.1); the same rule as the Chats page.
    // Unreadable projects leave the label unsaid rather than calling a project a group.
    let project = false;
    if (node.kind === 'effort') {
      const pr = await readProjects();
      if (!current()) return;
      project = projectForEffort(node, model.children, pr.ok ? trackedProjects(pr.data) : null);
    }
    const origin = visits.get(key)?.origin || href({ view: state.view, q: state.q });
    const syncLine=el('p',{class:'need-sub conversation-sync',role:'status',text:model.sync});
    const body = el('div', { class: 'conversations-page' },
      nav(state.q && !origin.includes('node=') ? 'Back to results' : 'Back', origin),
      pageHead({ eyebrow: project ? 'Project' : 'Conversations', headline: node.title }),
      syncLine,
      project ? el('p', { class: 'card-line conversation-project' }, el('a', { class: 'btn-quiet btn-inline', href: projectHref(project.key), text: 'Open project on the Work page' })) : null);
    // "Watch the session": the session answering this conversation, like the app's Open session.
    const liveKey = node.kind === 'conversation' ? sourceKeyFor(node.ref) : null;
    if (liveKey) {
      const live = el('p', { class: 'need-sub conversation-live-session', role: 'status', text: 'Checking for a running session…' });
      body.append(live);
      void read('/sessions?scope=pool', controller.signal).then((res) => {
        if (!current()) return;
        const m = conversationSession(res, liveKey);
        setKids(live, m.href ? el('a', { class: 'btn-quiet btn-inline', href: m.href, text: m.label }) : null, el('span', { text: m.href ? ` ${m.words}` : m.words }));
      }).catch(() => {});
    }
    // Original history leads. No generated digest substitutes for the source.
    if (node.kind === 'conversation' && node.source) {
      setKids(main, body);
      const history = await transcript(node, controller, current, main, retry);
      if (!current() || !history) return;
      body.append(history);
      const sourceKey = sourceKeyFor(node.ref);
      if (sourceKey) {
        const sourceCards = el('section', { class: 'list-section conversation-source-cards' });
        body.append(sourceCards);
        void mountSourceCards({ host: sourceCards, key: sourceKey,
          read: path => read(path, controller.signal), current, unlock: () => unlock(main, retry) });
      }
    }
    if (model.fromTree && node.kind === 'effort') { if (!model.children.length) body.append(note('No conversation is in this group yet. Open one and choose Move to put it here.')); }
    else if (model.fromTree) body.append(nav('Open in Chats', conversationHref(graphConversationKey(node.ref))));
    else if (node.kind === 'conversation' && !node.openUrl && !node.source) body.append(note('The original conversation is not available here yet.'));
    if (model.children.length || model.nextCursor) {
      const children = [...model.children];
      const seen = new Set(children.map((item) => item.key));
      let cursor = model.nextCursor;
      let childPagesLoaded = 1;
      const desired = Math.min(visits.get(key)?.childPagesLoaded || 1, 100);
      while (cursor && childPagesLoaded < desired) {
        const next = await read(`/conversation-graph/nodes/${encodeURIComponent(state.ref)}?${new URLSearchParams({ cursor })}`, controller.signal);
        if (!current()) return;
        if (next.needsUnlock) { unlock(main, retry); return; }
        const page = next.ok ? nodeModel(next.data) : { ok: false };
        if (!page.ok) { failure(main, next, retry); return; }
        for (const item of page.children) if (!seen.has(item.key)) { seen.add(item.key); children.push(item); }
        if (page.nextCursor === cursor) break;
        cursor = page.nextCursor; childPagesLoaded++;
      }
      const rows = el('div', { class: 'rows' }, children.map((item) => itemRow(item)));
      const status = el('p', { class: 'need-sub', role: 'status' });
      const section = el('section', { class: 'list-section' },
        el('h2', { class: 'eyebrow section-label', text: 'Conversations' }), rows, status);
      if (cursor) {
        const cursors = new Set();
        const more = el('button', { type: 'button', class: 'btn-quiet btn-inline', text: 'Show more conversations' });
        more.addEventListener('click', async () => {
          if (!cursor || cursors.has(cursor)) return;
          more.disabled = true; status.textContent = 'Loading…';
          const next = await read(`/conversation-graph/nodes/${encodeURIComponent(state.ref)}?${new URLSearchParams({ cursor })}`, controller.signal);
          if (!current()) return;
          if (next.needsUnlock) { unlock(main, retry); return; }
          if (next.status === 409 && next.data?.code === 'cursor-stale') {
            status.textContent = 'This list changed. Refresh to see it from the start.';
            more.textContent = 'Refresh'; more.disabled = false; cursor = null; more.onclick = retry; return;
          }
          const page = next.ok ? nodeModel(next.data) : { ok: false };
          if (!page.ok) { status.textContent = 'More conversations could not be loaded.'; more.disabled = false; return; }
          cursors.add(cursor);
          for (const item of page.children) if (!seen.has(item.key)) { seen.add(item.key); rows.append(itemRow(item)); }
          cursor = page.nextCursor; childPagesLoaded++;
          visits.set(key, { ...(visits.get(key) || {}), childPagesLoaded });
          more.hidden = !cursor; more.disabled = false;
          status.textContent = cursor && cursors.has(cursor) ? 'This list needs a refresh.' : '';
        });
        section.append(more);
      }
      body.append(section);
    }
    // Work cards made for this project, shown from the card until their conversation is placed (spec §3.2).
    if (model.proposed.length) {
      body.append(el('section', { class: 'list-section' },
        el('h2', { class: 'eyebrow section-label', text: 'Cards for this project' }),
        el('p', { class: 'need-sub', text: 'Proposed from each card. Move one here to make it part of the project for good.' }),
        el('div', { class: 'rows' }, model.proposed.map((item) => itemRow(item, true)))));
    }
    const details = el('details', { class: 'conversation-details' }, el('summary', { text: 'More' }));
    // "Move" in a chat names the chat by its key: the way to move it stands open.
    details.open = /^(telegram|app):/.test(state.ref);
    const role = new Map([['effort', project ? 'Project' : project === false ? 'Group' : null], ['front-door', 'Front door'], ['worker', 'Worker conversation'], ['unassigned', 'Unassigned conversation']]).get(node.role);
    if (role) details.append(el('p', { class: 'need-sub', text: role }));
    if (node.openUrl) {
      const label = node.platform === 'telegram' ? 'Open in Telegram' : node.platform === 'slack' ? 'Open in Slack' : 'Open conversation';
      details.append(el('a', { class: 'btn-quiet btn-inline', href: node.openUrl, rel: 'noopener noreferrer', text: label }));
    }
    const why = { owner: 'The owner chose this placement.', delegation: 'Placed here by delegation.',
      import: 'This placement was imported.', inference: 'This placement was inferred.' }[node.placedBy];
    if (why) details.append(el('p', { class: 'need-sub', text: why }));
    const corrections = correctionControls({ node, correction: model.correction,
      send: (path, body) => read(path, controller.signal, body), current,
      unlock: () => unlock(main, retry), refresh: () => { remember(); retry(); } });
    if (corrections) details.append(corrections);
    const changes = changesNeedPin(() => { remember(); retry(); });
    if (changes) details.append(changes);
    const effortActions = effortActionControls({ canCorrect: Boolean(model.correction), node, correction: model.correction,
      send: (path, body) => read(path, controller.signal, body), current,
      unlock: () => unlock(main, retry), refresh: () => { remember(); retry(); } });
    if (effortActions) details.append(effortActions);
    const erasure = erasureControls({ node, canErase: model.canErase, headerForgotten: model.headerForgotten,
      send: (path, body) => read(path, controller.signal, body), current,
      unlock: () => unlock(main, retry), refresh: () => { remember(); retry(); } });
    if (erasure) details.append(erasure);
    if (node.frontDoor && encodeNodeRef(node.frontDoor) !== node.key) details.append(nav('Go to front door', href({ ...state, ref: encodeNodeRef(node.frontDoor) }), 'btn-quiet btn-inline', true));
    if (node.kind === 'conversation') {
      let checked = false;
      details.addEventListener('toggle', async () => {
        if (!details.open || checked || !current()) return;
        checked = true;
        // The authorized path identifies efforts to ask. Only the server's
        // effort metadata supplies the destination; the path is never a guess.
        for (const ancestor of [...model.path].reverse().filter(p => p.ref.kind === 'effort')) {
          const result = await read(`/conversation-graph/nodes/${encodeURIComponent(encodeNodeRef(ancestor.ref))}`, controller.signal);
          if (!current()) return;
          if (result.needsUnlock) { unlock(main, retry); return; }
          if (!result.ok) return;
          const effort = nodeModel(result.data);
          if (!effort.ok || effort.node.key !== encodeNodeRef(ancestor.ref) || effort.node.kind !== 'effort') return;
          const destination = effort.node.frontDoor;
          if (!destination) continue;
          if (encodeNodeRef(destination) !== node.key) details.append(nav('Go to front door',
            href({ ...state, ref: encodeNodeRef(destination) }), 'btn-quiet btn-inline', true));
          return;
        }
      });
    }
    if (model.path.length) details.append(el('nav', { 'aria-label': 'Conversation path', class: 'conversation-path' },
      model.path.map((p) => nav(p.title, href({ ...state, ref: encodeNodeRef(p.ref) }), 'btn-quiet btn-inline', true))));
    if (model.links.length) details.append(el('h2', { class: 'eyebrow section-label', text: 'Related' }),
      model.links.map((p) => nav(p.title, href({ ...state, ref: encodeNodeRef(p.ref) }), 'btn-quiet btn-inline', true)));
    if (!model.path.length && !model.links.length) details.append(el('p', { class: 'need-sub', text: 'No other connections are recorded.' }));
    body.append(details);
    setKids(main, body);
    await mountPending({body,syncLine,baseSync:model.sync,send:(path,payload)=>read(path,controller.signal,payload),current,unlock:()=>unlock(main,retry),refresh:retry,catalog:[node,...model.path,...model.children]});
    if(!current())return;restoreScroll(key);
    return;
  }
  const result = await read(`${ROOTS}?${pageQuery(state.view, state.q)}`, controller.signal);
  if (!current()) return;
  if(localOnlyEnvelope(result)){
    const localWords=localOnlyWords(result),syncLine=el('p',{class:'need-sub conversation-sync',role:'status',text:localWords});
    const body=el('div',{class:'conversations-page'},pageHead({eyebrow:'Conversations',headline:'Your conversations'}),syncLine,
      note('Create a group here while shared conversations are unavailable. These changes stay separate from the agreed view.'));
    const controls=effortActionControls({canCorrect:true,send:(path,payload)=>read(path,controller.signal,payload),current,unlock:()=>unlock(main,retry),refresh:retry});if(!byPin)body.append(changesNeedPin(retry));else if(controls)body.append(controls);
    setKids(main,body);
    // A stopped removal is the very thing that takes the agreed view away, so its way to finish has to stay on this page.
    if(byPin)void machineControls({send:(path,sent)=>read(path,controller.signal,sent),current,unlock:()=>unlock(main,retry),refresh:retry}).then(machines=>{if(machines&&current())body.append(machines);}).catch(()=>{});
    await mountPending({body,syncLine,baseSync:localWords,send:(path,payload)=>read(path,controller.signal,payload),current,unlock:()=>unlock(main,retry),refresh:retry});return;
  }
  if (!result.ok) { failure(main, result, retry); return; }
  const model = listModel(result.data, state.view);
  if (!model.ok) { failure(main, { status: 0 }, retry); return; }
  const tabs = el('nav', { class: 'conversation-tabs', 'aria-label': 'Conversation views' },
    nav('Overview', href(), state.view === 'overview' ? 'chip active' : 'chip'),
    nav('All', href({ view: 'all' }), state.view === 'all' ? 'chip active' : 'chip'));
  const search = el('input', { type: 'search', class: 'reason-input', value: state.q, placeholder: 'Search conversations', 'aria-label': 'Search conversations' });
  const form = el('form', { class: 'conversation-search' }, search, el('button', { type: 'submit', class: 'btn-quiet btn-inline', text: 'Search' }));
  form.addEventListener('submit', (event) => { event.preventDefault(); remember(); location.hash = href({ view: 'all', q: search.value.trim() }); });
  let cursor = model.nextCursor;
  const loaded = [...model.items];
  const seen = new Set(model.items.map((item) => item.key));
  let pagesLoaded = 1;
  const desiredPages = state.view === 'all' ? Math.min(visits.get(key)?.pagesLoaded || 1, 100) : 1;
  // Rebuild the previously opened range from one NEW authorized snapshot. Do
  // not mix cached content or cursors from an older projection into this one.
  while (cursor && pagesLoaded < desiredPages) {
    const next = await read(`${ROOTS}?${pageQuery('all', state.q, cursor)}`, controller.signal);
    if (!current()) return;
    if (next.needsUnlock) { unlock(main, retry); return; }
    const page = next.ok ? listModel(next.data, 'all') : { ok: false };
    if (!page.ok) { failure(main, next, retry); return; }
    for (const item of page.items) if (!seen.has(item.key)) { seen.add(item.key); loaded.push(item); }
    if (page.nextCursor === cursor) break;
    cursor = page.nextCursor;
    pagesLoaded++;
  }
  // Overview: the Chief of Staff conversation is the top row and every root effort sits under it.
  const rootRow = state.view === 'overview' && model.root ? itemRow(model.root) : null;
  if (rootRow) rootRow.classList.add('conversation-root-row');
  const rows = el('div', { class: rootRow ? 'rows conversation-rows conversation-under-root' : 'rows conversation-rows' }, loaded.map((item) => itemRow(item)));
  const status = el('p', { class: 'need-sub', role: 'status' });
  const syncLine=el('p',{class:'need-sub conversation-sync',role:'status',text:model.sync});
  const body = el('div', { class: 'conversations-page' },
    pageHead({ eyebrow: 'Conversations', headline: state.view === 'overview' ? 'Your groups' : 'All conversations' }),
    tabs, form, syncLine, ...(rootRow ? [el('div', { class: 'rows conversation-rows' }, rootRow)] : []), rows, status);
  const changes = state.view === 'overview' ? changesNeedPin(() => { remember(); retry(); }) : null;
  if (changes) body.insertBefore(changes, status);
  if (state.view === 'overview' && model.canCorrect) body.insertBefore(nav('Review suggestions', href({ view: 'suggestions' }), 'btn-quiet btn-inline'), status);
  const effortActions = effortActionControls({ canCorrect: model.canCorrect,
    send: (path, body) => read(path, controller.signal, body), current,
    unlock: () => unlock(main, retry), refresh: () => { remember(); retry(); } });
  // Under the Chief of Staff root the efforts follow it directly; the actions come after them.
  if (effortActions) body.insertBefore(effortActions, rootRow ? status : rows);
  if (state.view === 'overview' && byPin) void machineControls({ send: (path, sent) => read(path, controller.signal, sent), current,
    unlock: () => unlock(main, retry), refresh: () => { remember(); retry(); } }).then(controls => { if (controls && current()) body.append(controls); }).catch(() => {});
  if (!model.items.length) rows.append(el('p', { class: 'empty-line', text: state.q ? 'No conversations match this search.'
    : state.view === 'overview' ? 'No groups yet. Your conversations are in All.' : 'No conversations are available.' }));
  if (state.view === 'overview' && (!model.items.length || model.hasMore)) body.append(nav('All conversations', href({ view: 'all' })));
  if (state.view === 'all' && cursor) {
    const cursors = new Set();
    const more = el('button', { class: 'btn-quiet btn-inline', type: 'button', text: 'Show more' });
    more.addEventListener('click', async () => {
      if (!cursor || cursors.has(cursor)) return;
      more.disabled = true; status.textContent = 'Loading…';
      const next = await read(`${ROOTS}?${pageQuery('all', state.q, cursor)}`, controller.signal);
      if (!current()) return;
      if (next.needsUnlock) { unlock(main, retry); return; }
      if (next.status === 409 && next.data?.code === 'cursor-stale') {
        status.textContent = 'This list changed. Refresh to see it from the start.';
        more.textContent = 'Refresh'; more.disabled = false; cursor = null;
        more.onclick = retry; return;
      }
      const page = next.ok ? listModel(next.data, 'all') : { ok: false };
      if (!page.ok) { status.textContent = 'More conversations could not be loaded.'; more.disabled = false; return; }
      cursors.add(cursor);
      for (const item of page.items) if (!seen.has(item.key)) { seen.add(item.key); rows.append(itemRow(item)); }
      cursor = page.nextCursor;
      pagesLoaded++;
      visits.set(key, { ...(visits.get(key) || {}), pagesLoaded });
      more.hidden = !cursor;
      more.disabled = false;
      status.textContent = cursor && cursors.has(cursor) ? 'This list needs a refresh.' : '';
    });
    body.append(more);
  }
  setKids(main, body);
  await mountPending({body,syncLine,baseSync:model.sync,send:(path,payload)=>read(path,controller.signal,payload),current,unlock:()=>unlock(main,retry),refresh:retry,catalog:loaded});
  if(!current())return;restoreScroll(key);
}

export function conversationsTile() {
  return el('div', { class: 'tiles' }, el('a', { class: 'tile', href: PAGE },
    el('span', { class: 't-icon', icon: 'chat' }),
    // Named for what it holds, so it is not a second "Conversations" next to the chats tile.
    el('span', {}, el('span', { class: 't-name', text: 'Groups' }),
      el('span', { class: 't-desc', text: 'Each piece of work you started, and the conversations behind it.' }))));
}
