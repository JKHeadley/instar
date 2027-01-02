// One authenticated lookup, independent of list pagination and the strip's saved state.
import { el, setKids, sheetIsOpen } from './ui.js';
import { needsHref, parseNeedsHref } from './needs-link.js';
import { cardPageFor, isLegacyRow, readStrictAction } from './needs-actions.js';
import { cardActions, neutralProjectAnswer } from './work-model.js';
import { verifiedDisplayName } from './display-identity.js';
import { topicLink } from './promises.js';
import { answerControl, confirmRequestCard } from './work.js';

const messages = {
  settled: 'This request is closed.',
  ours: 'Your agent is handling this. You don’t need to do anything.',
  'not-found': 'This request is no longer on your list.',
  'could-not-check': 'We could not check this request.',
  changed: 'This request changed. Check it again before answering.',
  unavailable: 'This request needs a different device or sign-in.',
};
const failed = { state: 'could-not-check' };
const changed = { state: 'changed' };
const unavailable = { state: 'unavailable' };
const text = value => typeof value === 'string' && value.trim().length > 0;
const cardAddress = /^#\/work\/board\?card=(wc_[a-f0-9]{16})$/;

async function destination(item, { get, hrefFor }) {
  const action = item.action;
  if (action?.kind === 'href' && !/^(?:#\/(?!\/|needs(?:\?|$))|\/dashboard\/|\/docs\/[a-f0-9-]{36}$)/.test(action.href)) return null;
  // A cold notification has never visited Home, so its topic metadata is not populated.
  let href;
  if (action?.kind === 'attention' || action?.kind === 'topic') {
    const topic = action.kind === 'attention' ? (await get('/telegram/system-topics')).data?.topics?.attention : action.topicId;
    if (!Number.isSafeInteger(Number(topic)) || Number(topic) <= 1) return null;
    const target = { kind: 'topic', topicId: Number(topic) };
    href = hrefFor(target);
    if (!href) {
      const pool = await get('/pool');
      const self = pool.ok && pool.data?.machines?.find(m => m.isSelf || m.machineId === pool.data.selfMachineId);
      href = topicLink(self?.servesChannels?.telegram?.chatIds?.[0], target.topicId);
    }
  } else href = hrefFor(action);
  if (typeof href !== 'string' || /[\u0000-\u001f\\]/.test(href)) return null;
  return /^(?:#\/|\/dashboard\/|\/docs\/|https:\/\/t\.me\/c\/\d+\/\d+$)/.test(href) ? href : null;
}

async function signInTarget(href, get) {
  const params = new URLSearchParams(href.slice(href.indexOf('?') + 1));
  const account = params.get('account');
  const machine = params.get('machine');
  if (!text(account) || !text(machine) || params.getAll('account').length !== 1 || params.getAll('machine').length !== 1) return null;
  // A missing computer name must not hide the account or disable sign-in.
  const pool = await get('/pool').catch(() => null);
  const match = pool?.ok && pool.data?.machines?.find(m => m.machineId === machine);
  const name = verifiedDisplayName(match?.nickname, machine) || verifiedDisplayName(machine);
  return name ? account + ' on ' + name : account + ' (computer name unavailable)';
}

// Never infer a tap from a legacy URL. For a typed action the fresh card must still
// identify the very same question or approval, including the text the owner saw.
export async function readRequest(ref, { get, hrefFor }) {
  if (!needsHref(ref)) return { state: 'not-found' };
  const result = await get('/needs?ref=' + ref);
  const data = result?.data;
  if (!result?.ok || ![1, 2].includes(data?.schemaVersion) || !data.viewer?.role || !data.request) return failed;
  const { state, item } = data.request;
  const owner = data.viewer.role === 'owner';
  if (state === 'settled' || state === 'ours') return owner ? { state } : { state: 'not-found' };
  if (state === 'not-found') return { state };
  if (state !== 'open' || !text(item?.title) || !needsHref(item.linkRef)) return failed;
  if (item.linkRef !== ref) {
    return { state: 'folded', title: 'This request is now grouped with “' + item.title + '”.',
      href: needsHref(item.linkRef), label: 'Open that request' };
  }

  const base = { state, title: item.title, details: [item.why, item.detail].filter(text).join('\n') };
  const legacy = data.schemaVersion === 1 || isLegacyRow(item);
  if (legacy) {
    const chat = item.alsoOpens?.href;
    if (item.source === 'attention' && item.action?.kind === 'attention' && typeof chat === 'string' &&
        /^#\/work\/chats\?c=telegram%3A[1-9][0-9]*$/.test(chat) && Number.isSafeInteger(Number(chat.split('%3A')[1]))) {
      return { ...base, href: chat, label: 'Reply in the conversation' };
    }
    const href = await destination(item, { get, hrefFor });
    if (!href) return unavailable;
    const id = item.source === 'workBoard' && cardAddress.exec(href)?.[1];
    if (id) {
      const read = await get('/work-board/cards/' + id);
      const card = read?.data?.card;
      if (!read?.ok || card?.id !== id) return failed;
      if (card.status === 'waiting-on-person' && text(card.question?.text) && !card.phoneOnly) {
        const q = card.question;
        if (owner && item.localAction !== false && text(q.id) && text(card.title) &&
            (q.options == null || (Array.isArray(q.options) && q.options.every(text))) &&
            /^[a-f0-9]{64}$/.test(card.titleHash) && !card.done && !card.closeout && !card.removed &&
            !card.holds?.length && !card.archives?.length && cardActions(card).some(a => a.action === 'answer') &&
            globalThis.crypto?.subtle) {
          // The card URL alone cannot distinguish a replacement question from the one that sent the notice.
          const key = new TextEncoder().encode('instar-need-v1\nwork:' + id + ':question:' + q.id);
          const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', key));
          if (Array.from(hash.slice(0, 16), byte => byte.toString(16).padStart(2, '0')).join('') !== ref) return changed;
          if (!q.options?.length) return { ...base, title: q.text, details: card.title, card, kind: 'text' };
          return { ...base, title: q.text, details: card.title, card, kind: 'answer', buttons: q.options };
        }
        return { ...base, title: card.question.text, details: card.title, href,
          label: card.question.options?.length ? 'Open the question' : 'Write your answer' };
      }
    }
    if (href.startsWith('#/capacity/accounts?')) {
      return { ...base, href, label: 'Open sign-in', target: await signInTarget(href, get) };
    }
    const label = href === '#/people/secrets?s=waiting' ? 'Open the protected form'
      : href.startsWith('/docs/') ? 'Open the document'
      : id ? 'View the card'
      : ['topic', 'attention'].includes(item.action.kind) ? 'Open the conversation' : 'Open details';
    return { ...base, href, label };
  }
  if (!owner || item.localAction === false) return unavailable;
  const instructions = readStrictAction(item);
  if (instructions?.kind === 'instructions') return { ...base, steps: instructions.steps };
  const path = cardPageFor(item);
  const id = path && cardAddress.exec(path)?.[1];
  if (!id || item.card != null || item.alsoOpens != null) return unavailable;
  const { action, detail } = item;
  const read = await get('/work-board/cards/' + id);
  const card = read?.data?.card;
  if (!read?.ok || card?.id !== id) return failed;
  if (card.done || card.closeout || card.removed || card.holds?.length || card.archives?.length) return changed;
  if (card.phoneOnly) return { ...base, title: 'Open this request on your paired phone.', href: path, label: 'View the card' };
  if (card.title !== detail.cardTitle || !text(card.title) || !/^[a-f0-9]{64}$/.test(card.titleHash)
      || card.titleHash !== detail.titleHash) return changed;
  const can = kind => cardActions(card).some(a => a.action === kind);
  if (item.presentation === 'work-card-approval' && action.kind === 'approval') {
    if (card.status !== 'needs-approval' || !can('approve') || card.approved || card.agentInternal ||
        action.requestId !== 'card:' + id + ':approve:' + card.materialHash || detail.materialHash !== card.materialHash) return changed;
    return { ...base, title: 'Approve “' + card.title + '”?', details: card.need, card, kind: 'approve', buttons: ['Review approval'] };
  }
  if (item.presentation !== 'work-card-question' || action.kind !== 'answer') return unavailable;
  const q = card.question;
  if (card.status !== 'waiting-on-person' || !can('answer') || !text(q?.id) || q.id !== action.questionId || !text(q.text) || q.text !== detail.question ||
      action.titleHash !== card.titleHash || !Array.isArray(q.options) || !q.options.length || !q.options.every(text) ||
      JSON.stringify(q.options) !== JSON.stringify(action.options)) return changed;
  return { ...base, title: q.text, details: card.title, card, kind: 'answer', buttons: q.options };
}

function signature(view) {
  return JSON.stringify([view.state, view.title, view.target, view.details, view.href, view.label, view.steps, view.kind, view.buttons,
    view.card?.id, view.card?.titleHash, view.card?.materialHash, view.card?.question?.id]);
}

export function renderNeedRequest(main, ctx) {
  const hash = location.hash;
  const ref = parseNeedsHref(hash);
  const current = () => ctx.isCurrent() && hash === location.hash && ctx.signedIn();
  let generation = 0, timer, displayed, checking = false;
  let receipt = '';
  ctx.selfRefreshing();
  const refresh = () => {
    if (checking || !current() || sheetIsOpen() || document.hidden) return;
    return load();
  };
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(() => { if (!refresh() && current()) schedule(); }, 30000);
  };
  window.addEventListener('focus', refresh);
  document.addEventListener('visibilitychange', refresh);
  ctx.onReconnect(refresh);
  ctx.onDispose(() => {
    clearTimeout(timer);
    window.removeEventListener('focus', refresh);
    document.removeEventListener('visibilitychange', refresh);
  });

  function paint(view, focus) {
    const { state, card, kind } = view;
    const done = state === 'settled' || state === 'ours';
    const heading = el('h1', { tabindex: '-1', text: view.title || messages[state] });
    const status = el('p', { role: 'status', class: 'request-status' });
    const actions = el('div', { class: 'request-actions' });
    if (view.href) actions.append(el('a', { class: 'btn-primary', href: view.href, text: view.label }));
    if (state === 'could-not-check' || state === 'changed') {
      actions.append(el('button', { type: 'button', class: 'btn-primary', text: 'Check again', onclick: () => load(true) }));
    }
    if (kind === 'text') {
      const key = signature(view);
      actions.append(answerControl(card, status, refresh, async (input, button) => {
        if (checking || !current() || !button.isConnected || sheetIsOpen()) return;
        checking = true;
        input.readOnly = button.disabled = true;
        const fresh = await load(false, key).finally(() => {
          checking = false;
          if (button.isConnected) input.readOnly = button.disabled = false;
        });
        if (!fresh || !current() || !button.isConnected) return;
        confirmRequestCard(fresh.card, 'answer', { answer: input.value }, status, () => load(true),
          ctx.get, () => current() && displayed === key && button.isConnected, byPhone => {
            receipt = byPhone ? 'An answer was recorded on your phone.' : 'Your answer was recorded.';
            input.value = '';
            input.readOnly = button.disabled = true;
          });
      }));
    } else if (card) {
      const key = signature(view);
      view.buttons.forEach((word, i) => {
        const primary = i === view.buttons.length - 1 && !neutralProjectAnswer(card);
        const button = el('button', { type: 'button', class: primary ? 'btn-primary' : 'btn-quiet', text: word });
        button.addEventListener('click', async () => {
          if (!current() || !button.isConnected || button.disabled || sheetIsOpen()) return;
          for (const b of actions.children) b.disabled = true;
          checking = true;
          const fresh = await load(false, key).finally(() => { checking = false; });
          if (!fresh || !current() || !button.isConnected) return;
          for (const b of actions.children) b.disabled = false;
          confirmRequestCard(fresh.card, kind, kind === 'answer' ? { answer: word } : {}, status,
            () => load(true), ctx.get, () => current() && displayed === key && button.isConnected);
        });
        actions.append(button);
      });
    }
    const label = done ? 'No action needed' : state === 'open' ? 'Needs you' : 'Request status';
    const article = el('article', {},
      el('div', { class: done ? 'request-label done' : 'request-label' },
        el('span', { 'aria-hidden': 'true', text: done ? '✓' : state === 'open' ? '?' : 'i' }), label),
      heading, view.target ? el('p', { text: view.target }) : null,
      view.steps ? el('ol', {}, view.steps.map(step => el('li', { text: step }))) : null, actions, status);
    const details = text(view.details) && view.details !== view.title ?
      el('details', {}, el('summary', { text: 'Details' }), el('p', { text: view.details })) : null;
    const prior = main.querySelector('.work-answer input, input[data-unsent]');
    if (!receipt && prior?.value.trim() && !done && state !== 'open' && state !== 'unavailable' && current()) {
      prior.readOnly = true;
      prior.dataset.unsent = 'true';
      article.append(el('p', { text: state === 'changed' ? 'Your answer was not sent. You can copy it here.' : 'You can copy your draft here.' }), prior);
    }
    setKids(main, article, details);
    if (focus) heading.focus();
  }

  async function load(focus = false, expected = null) {
    if (!current()) return;
    clearTimeout(timer);
    const turn = ++generation;
    let view;
    try { view = await readRequest(ref, ctx); }
    catch { view = failed; }
    if (turn !== generation || !current()) return;
    if (expected && view.state === 'open' && signature(view) !== expected) view = changed;
    // A stale or unavailable read cannot undo a confirmed write or invite a second answer.
    if (receipt && (view.state === 'could-not-check' || view.state === 'open')) {
      view = { state: 'could-not-check', title: receipt + ' We couldn’t refresh this request.' };
    }
    const next = signature(view);
    if (next !== displayed || focus) paint(view, focus || !!expected);
    displayed = next;
    if (view.state === 'open') schedule();
    return expected && next === expected ? view : null;
  }
  main.setAttribute('aria-live', 'polite');
  main.textContent = 'Checking this request…';
  return load();
}
