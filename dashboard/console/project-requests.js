// A Work row is a conversation. Only the ledger's current project link decides membership.
import { el } from './ui.js';
import { hashFor, listRows, listMeta, messageTarget, parseConversationRef } from './chats-model.js';
import { verifiedDisplayName } from './display-identity.js';

const labels = ['Open', 'Stuck', 'Finished by our records', 'Other requests'];
const states = new Map([
  ['open', 'Open'], ['in-progress', 'In progress'], ['landed-not-live', 'Awaiting release'],
  ['unknown', 'Status unknown'], ['stalled', 'Stalled'], ['done', labels[2]],
  ['withdrawn', 'Withdrawn'], ['standing-rule', 'Standing rule'], ['over', 'Ended'],
]);

function classify(r) {
  const other = ['withdrawn', 'standing-rule', 'over'].includes(r.state);
  const unattended = !other && r.state !== 'done' && r.waitsSince != null;
  const group = other ? 3 : r.state === 'done' ? 2 : unattended || r.state === 'stalled' ? 1 : 0;
  const at = Date.parse((unattended ? r.waitsSince : null) ?? r.createdAt) || 0;
  return { r, group, order: group === 1 ? at : -at, state: unattended ? 'Nobody is on it yet' : states.get(r.state) };
}

function projectGroups(project, registry) {
  if (!Array.isArray(registry.items) || registry.count !== registry.items.length) throw Error('Incomplete registry');
  const joined = new Map(), records = [];
  for (const item of registry.items) {
    if (!item?.id) throw Error('Missing project');
    const prefix = 'now-part-of:';
    const refs = (item.links || []).filter(l => l?.ref?.startsWith(prefix));
    if (refs.length === 1 && refs[0].ref.length > prefix.length) joined.set(item.id, refs[0].ref.slice(prefix.length));
    else if (item.telegramTopicId != null && 'telegram:' + item.telegramTopicId === project.key) records.push(item);
  }
  const groups = records.map(item => ({ name: item.title, keys: [item.id], rows: [] }));
  if (groups.length === 1) groups[0].keys.push(project.key);
  else groups.push({ name: project.title, keys: [project.key], rows: [] });
  const byKey = new Map(groups.flatMap(g => g.keys.map(k => [k, g])));
  for (const old of joined.keys()) {
    const seen = new Set();
    let key = old;
    while (joined.has(key) && !seen.has(key)) {
      seen.add(key);
      key = joined.get(key);
    }
    const group = byKey.get(key);
    if (group) group.keys.push(old);
  }
  return groups;
}

async function collect(project, read) {
  const groups = projectGroups(project, await read('/projects'));
  const seen = new Set();
  for (const group of groups) for (const key of new Set(group.keys)) {
    let url = '/intent/requests?project=' + encodeURIComponent(key) + '&limit=500';
    let count, received = 0;
    do {
      const page = await read(url);
      count ??= page.count;
      if (!Number.isSafeInteger(count) || page.count !== count || !Array.isArray(page.requests)) throw Error('Incomplete list');
      for (const r of page.requests) {
        if (!r?.id || !r.link || !('project' in r.link)) throw Error('Incomplete request');
        // A tag can still name a former project. The server folds aliases into the canonical id.
        if (r.requesterRole !== 'owner' || r.link.project !== key || seen.has(r.id)) continue;
        if (!states.has(r.state)) throw Error('Unreadable state');
        seen.add(r.id);
        group.rows.push(classify(r));
      }
      received += page.requests.length;
      if (received > count || count - received !== (page.notShown ?? 0)) throw Error('Missing page');
      if (received === count && !page.next) break;
      if (!page.notShown || !page.requests.length || !page.next?.startsWith('/intent/requests?')) throw Error('Missing continuation');
      const q = new URLSearchParams(page.next.split('?')[1]);
      if (q.get('project') !== key || q.get('offset') !== String(received)) throw Error('Wrong continuation');
      url = page.next;
    } while (true);
  }
  return groups;
}

function original(r) {
  return r.sources?.filter(s => s?.kind === 'new-request' || s?.kind === 'standing-rule')
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0];
}

function requestRow({ r, group, state }, names) {
  const source = original(r);
  const key = source ? source.conversationKey : r.conversationKey;
  const ref = typeof key === 'string' && (parseConversationRef(key) || parseConversationRef('app:' + key));
  const id = messageTarget(source?.nativeId);
  const href = ref ? hashFor(ref) + (id ? '&m=' + encodeURIComponent(id) : '') : null;
  const day = Date.parse(source ? source.at : r.createdAt);
  const date = Number.isFinite(day) ? new Date(day).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Date unavailable';
  const name = el('b');
  const prompt = el('span', { class: 'rq-prompt' });
  const info = el('span', {}, prompt, name, el('small', { text: date }));
  const node = el(href ? 'a' : 'div', { href, class: 'rq-row rq-' + group }, info, el('span', { class: 'rq-state', text: state }));
  function rename() {
    name.textContent = !ref ? 'Conversation unavailable' : names.get(key) || 'Open conversation';
    prompt.textContent = href && names.has(key) ? 'Open conversation, ' : '';
  }
  rename();
  return { node, key, rename, async load(read, current, verify, stale) {
    const { request } = await read('/intent/requests/' + encodeURIComponent(r.id));
    if (!current()) return;
    if (request?.id !== r.id || request.requesterRole !== 'owner' || request.link?.project !== r.link.project) {
      stale();
      return;
    }
    const first = original(request);
    if (!first || !source || !Array.isArray(first.words?.quotes)) return;
    if (first.sourceKey !== source.sourceKey || first.conversationKey !== source.conversationKey || first.at !== source.at) {
      stale();
      return;
    }
    const quote = first.words.quotes[0];
    if (typeof quote !== 'string' || !quote.trim()) return;
    if (!await verify() || !current()) return;
    const sentence = new Intl.Segmenter(undefined, { granularity: 'sentence' }).segment(quote.trim()).containing(0).segment.trim();
    info.prepend(el('span', { class: 'rq-excerpt', text: sentence }));
  } };
}

// The page shares the limit across disclosures, including two records in one conversation.
function detailQueue() {
  const waiting = new Set();
  let active = 0;
  function pump() {
    while (active < 20 && waiting.size) {
      const task = waiting.values().next().value;
      waiting.delete(task);
      active++;
      task().finally(() => { active--; pump(); });
    }
  }
  return { add(task) { waiting.add(task); pump(); }, drop(task) { waiting.delete(task); } };
}

async function nameRows(rows, names, read, current) {
  const missing = new Set(rows.map(row => row.key).filter(key => key && !names.has(key)));
  const seen = new Set();
  let cursor = null;
  while (missing.size && current() && !seen.has(cursor)) {
    seen.add(cursor);
    const page = await read('/mobile/conversations?scope=pool&limit=100' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''));
    if (!current()) return;
    for (const chat of listRows(page)) {
      if (missing.delete(chat.key) && verifiedDisplayName(chat.title, chat.ref.id) && chat.title !== 'Untitled') names.set(chat.key, chat.title);
    }
    rows.forEach(row => row.rename());
    cursor = listMeta(page).nextCursor;
    if (!cursor) break;
  }
}

function disclosure(group, shared, names, queue, read, parent, verify, stale) {
  const counts = labels.map((_, i) => group.rows.filter(row => row.group === i).length);
  const main = counts.slice(0, 3);
  const action = el('span', { class: 'rq-action', text: 'Show requests' });
  const summary = el('summary', {},
    el('span', { class: 'rq-head' }, el('strong', { text: 'What you asked for' }), action),
    main.some(Boolean) ? [
      el('span', { class: 'rq-meter', 'aria-hidden': 'true' }, main.map((n, i) => n ? el('i', { class: 'rq-' + i, style: 'flex:' + n }) : null)),
      el('span', { class: 'rq-key' }, main.map((n, i) => el('span', { class: 'rq-' + i }, el('strong', { text: n }), labels[i]))),
    ] : null,
    counts[3] ? el('small', { text: counts[3] + (counts[3] === 1 ? ' other request' : ' other requests') }) : null);
  const list = el('div');
  const fold = el('details', { class: 'rq-fold' }, summary, list);
  let turn;
  const close = () => {
    turn?.abort();
    list.querySelectorAll('.rq-excerpt').forEach(node => node.remove());
    list.replaceChildren();
    action.textContent = 'Show requests';
  };
  parent.addEventListener('abort', close);
  fold.addEventListener('toggle', async () => {
    close();
    if (!fold.open || parent.aborted || !fold.isConnected) return;
    action.textContent = 'Hide requests';
    turn = new window.AbortController();
    const { signal } = turn;
    const current = () => !signal.aborted && fold.isConnected && !fold.closest('details:not([open])');
    list.textContent = 'Checking requests…';
    try {
      if (!await verify(signal) || !current()) return;
    } catch {
      if (current()) list.textContent = 'I couldn’t check all the requests for this project.';
      return;
    }
    list.replaceChildren();
    const get = url => read(url, signal);
    let checking;
    const owner = () => checking ??= verify(signal).finally(() => { checking = null; });
    const tasks = new Map();
    const observer = new window.IntersectionObserver(entries => {
      for (const entry of entries) {
        const task = tasks.get(entry.target);
        if (!task || !current()) continue;
        if (entry.isIntersecting) queue.add(task);
        else queue.drop(task);
      }
    });
    signal.addEventListener('abort', () => {
      observer.disconnect();
      tasks.forEach(queue.drop);
      tasks.clear();
    });
    let other = false;
    const rows = group.rows.sort((a, b) => a.group - b.group || a.order - b.order).map(item => {
      if (item.group === 3 && !other) { list.append(el('h4', { text: labels[3] })); other = true; }
      const row = requestRow(item, names);
      list.append(row.node);
      tasks.set(row.node, async () => {
        tasks.delete(row.node);
        observer.unobserve(row.node);
        if (!current()) return;
        try { await row.load(get, current, owner, stale); }
        catch (error) {
          // A missing or invisible request invalidates the count. Missing words alone do not.
          if (error?.status === 404 && current()) stale();
        }
      });
      observer.observe(row.node);
      return row;
    });
    void nameRows(rows, names, get, current).catch(() => { /* @silent-fallback-ok: the link says Open conversation. */ });
  });
  return [shared ? el('h3', { text: group.name }) : null, fold];
}

// One lifetime per rendered project list. A replaced board must also release detached rows.
export function watchRequests(wrap, data, bearer) {
  if (data?.viewer?.role !== 'owner') return;
  const token = bearer();
  const opened = new Map();
  const queue = detailQueue();
  const names = new Map();
  for (const p of data.projects) {
    const name = verifiedDisplayName(p.conversationName, p.key);
    if (name) names.set(p.key, name);
  }
  const access = new window.AbortController();
  const detach = new window.MutationObserver(() => { if (!wrap.isConnected) stop(); });
  function stop() {
    access.abort();
    detach.disconnect();
    opened.forEach(turn => turn.abort());
    opened.clear();
  }
  async function read(url, signal) {
    if (signal.aborted || access.signal.aborted) throw Error('Closed');
    if (bearer() !== token || data.viewer?.role !== 'owner') { stop(); throw Error('Sign-in changed'); }
    const reply = await fetch(url, { signal, cache: 'no-store', headers: { Authorization: 'Bearer ' + token } });
    if (signal.aborted) throw Error('Closed');
    if (reply.status === 401 || reply.status === 403) stop();
    if (!reply.ok) throw Object.assign(Error('Unreadable'), { status: reply.status });
    const result = await reply.json();
    if (bearer() !== token || data.viewer?.role !== 'owner') stop();
    if (signal.aborted || access.signal.aborted) throw Error('Closed');
    return result;
  }
  async function show(row, recheck = false) {
    const project = data.projects.find(p => p.key === row.dataset.project);
    if (!project || opened.has(row) || access.signal.aborted) return;
    const turn = new window.AbortController();
    opened.set(row, turn);
    const box = el('section', { class: 'project-requests', text: 'Checking requests…' });
    row.querySelector('.project-cards, .project-no-cards').before(box);
    turn.signal.addEventListener('abort', () => { box.replaceChildren(); box.remove(); });
    const stale = () => {
      if (turn.signal.aborted) return;
      turn.abort();
      opened.delete(row);
      if (row.isConnected && row.open) void show(row, true);
    };
    const verify = async signal => {
      const fresh = await read('/work/projects', signal);
      if (signal.aborted) return false;
      if (fresh?.viewer?.role !== 'owner' || data.viewer?.role !== 'owner') { stop(); return false; }
      if (!fresh.projects?.some(p => p.key === project.key)) { turn.abort(); return false; }
      return true;
    };
    try {
      if (recheck && !await verify(turn.signal)) return;
      const groups = await collect(project, url => read(url, turn.signal));
      if (!await verify(turn.signal) || turn.signal.aborted || !box.isConnected) return;
      const filled = groups.filter(g => g.rows.length);
      if (!filled.length) { box.remove(); return; }
      box.replaceChildren(...filled.flatMap(g => disclosure(g, groups.length > 1, names, queue, read, turn.signal, verify, stale)).filter(Boolean));
    } catch {
      if (!turn.signal.aborted) box.textContent = 'I couldn’t check all the requests for this project.';
    }
  }
  function sync(row) {
    if (row.closest('details:not([open])')) {
      opened.get(row)?.abort();
      opened.delete(row);
    } else void show(row);
  }
  queueMicrotask(() => {
    if (!wrap.isConnected) return;
    const options = { signal: access.signal };
    for (const event of ['instar-owner-locked', 'pagehide', 'hashchange']) window.addEventListener(event, stop, options);
    window.addEventListener('storage', () => { if (token !== bearer()) stop(); }, options);
    for (let node = wrap.parentNode; node; node = node.parentNode) detach.observe(node, { childList: true });
    wrap.addEventListener('toggle', ({ target }) => {
      if (target.matches('.project-row')) sync(target);
      if (target.matches('.projects-fold')) target.querySelectorAll('.project-row[open]').forEach(sync);
    }, { ...options, capture: true });
    wrap.querySelectorAll('.project-row[open]').forEach(sync);
  });
}
