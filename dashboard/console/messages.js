// Messages to you (docs/specs/console-features/people-settings.md, "Messages to you").
// The newest messages lead; what waits or was not sent is one quiet line at the end.
// Message records need the page's sign-in (the PIN once, or the phone inside the app).

import { buildMessagesPage, displayModel, messageRows } from './messages-model.js';
import { el, setKids, pageHead, section, sheet, closeSheet, story, note, cantTell, cardProofHeaders, forgetCardProof, firstPaint } from './ui.js';
import { signInToLook } from './owner-send.js';
import { legacyHref } from './nav-model.js';
import { verifiedDisplayName, uniqueNamedChoices } from './display-identity.js';
import { topicNameMap, isRealTopicName } from './topic-names.js';

function bearer() { try { return localStorage.getItem('instar_token') || ''; } catch { return ''; } }

async function opFetch(path, opts = {}) {
  const proof = cardProofHeaders();
  const headers = { Authorization: `Bearer ${bearer()}`, ...proof, ...(opts.body ? { 'Content-Type': 'application/json' } : {}) };
  try {
    const r = await fetch(path, { ...opts, headers, cache: 'no-store' });
    const data = await r.json().catch(() => ({}));
    if (r.status === 401 || r.status === 403) { if (proof) forgetCardProof(); return { ok: false, status: r.status, reason: 'locked', needsUnlock: true }; }
    if (!r.ok) return { ok: false, status: r.status, reason: data.error || `the server answered ${r.status}` };
    return { ok: true, status: r.status, data };
  } catch { return { ok: false, reason: 'the server could not be reached' }; }
}

const PAGE = 10;
/** One tap looks through at most this many records; most are edits and the like at some times. */
const LOOK = 600;
/** How many messages the person asked to see, and how far back to look for them; the 30-second refresh keeps both. */
let wanted = PAGE, reach = LOOK;
/** The latest run paints; an older one that ends later does not. */
let run = 0;

/** The newest messages, read from the top each time so that their state is the present one. */
async function newest(names) {
  const rows = []; let cursor = null, read = 0;
  do {
    const r = await opFetch(`/telegram/origins?order=newest&limit=${read ? 100 : wanted * 2 > 100 ? 100 : wanted * 2}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
    if (!r.ok || !Array.isArray(r.data.records)) return rows.length ? { ok: true, rows: rows.slice(0, wanted), more: true, read, cut: true } : { ok: false, needsUnlock: r.needsUnlock };
    rows.push(...messageRows(r.data.records, Date.now(), names));
    read += r.data.records.length;
    cursor = r.data.records.length ? r.data.cursor : null;
  } while (cursor && rows.length <= wanted && read < reach);
  return { ok: true, rows: rows.slice(0, wanted), more: rows.length > wanted || Boolean(cursor), read };
}

function messagesSection(list, showMore) {
  if (!list.ok) return cantTell('The messages could not be read right now.');
  const wrap = section({ id: 'recent', title: 'Newest messages', rows: list.rows, limit: list.rows.length || 1, empty: list.more ? 'The newest records hold no message. Look further back with the button.' : 'No message is recorded on this computer yet.',
    onRow: (r) => { if (r.href) { location.hash = r.href; return; }
      sheet({ title: r.main }, story([{ label: 'Written by', text: r.by }, { label: 'When', text: r.end || 'Time unavailable' }, ...(r.state ? [{ label: 'State', text: r.state }] : [])])); } });
  wrap.querySelector('.list-count').remove(); // a count of what is shown says nothing about how many there are
  if (list.more) wrap.append(el('button', { class: 'link-btn show-more', type: 'button', text: `Show ${PAGE} more`, onclick: showMore }));
  wrap.append(note(list.cut ? 'Older messages could not be read right now.' : 'These are the messages recorded on this computer. A message sent from another one can be missing.'));
  return wrap;
}

export async function renderMessages(main, ctx) {
  const { get } = ctx;
  const first = !main.querySelector('.msg-page');
  const mine = ++run;
  if (first) { wanted = PAGE; reach = LOOK; }
  if (first) firstPaint(main, el('section', { class: 'hero page-hero' }, el('div', { class: 'eyebrow', text: 'People' }), el('h1', { class: 'page-title skeleton', text: 'Loading' })));
  // A locked page is not re-polled against the locked routes every 30 s: only the
  // first render (and a render after an unlock) asks for the records.
  const locked = !first && !cardProofHeaders() && main.querySelector('.need-card');
  const denied = { ok: false, status: 403, reason: 'locked', needsUnlock: true };
  const [status, health, display, topics] = await Promise.all([locked ? denied : opFetch('/telegram/origins/status'), get('/health'), locked ? denied : opFetch('/telegram/origin-display'), get('/telegram/topics?scope=pool')]);
  const dm = displayModel(display);
  const names = { ...(dm.ok ? Object.fromEntries(dm.topics.filter((t) => isRealTopicName(t.name, t.id)).map((t) => [String(t.id), t.name])) : {}), ...topicNameMap(topics) };
  let page = buildMessagesPage(status, health);
  const list = page.ok ? await newest(names) : null;
  if (list && list.needsUnlock) page = buildMessagesPage(denied, health); // the unlock ran out between the two reads
  if (mine !== run) return;
  const refresh = async () => { if (main.isConnected) await renderMessages(main, ctx); };

  const heading = pageHead({ eyebrow: 'People', headline: 'Messages to you' });
  if (!page.ok) {
    const unlock = page.needsUnlock ? el('div', { class: 'need-card' },
      el('span', { class: 'need-title', text: 'Your message records are locked' }),
      el('span', { class: 'need-sub', text: 'Who wrote each message is private to you. One unlock lasts about 15 minutes in this page.' }),
      el('button', { class: 'btn-primary btn-inline', type: 'button', text: 'Unlock', onclick: async () => { const a = await signInToLook({ title: 'Message records', explain: 'Unlock message records. Your PIN is not kept; the unlock lives in this page until it expires.' }); if (a) refresh(); } })) : null;
    setKids(main, el('div', { class: 'msg-page' },
      heading, unlock || cantTell(page.reason), legacyLink(), waitingNote(page.waiting)));
    return;
  }

  const settingsRow = el('button', { class: 'acct-row', type: 'button', onclick: () => openSettings(dm, refresh, names) },
    el('span', { class: 'acct-name', text: 'Who-wrote-this footer on messages' }),
    el('span', { class: 'acct-pct', text: dm.ok ? (dm.defaults.enabled ? 'shown' : 'hidden') : 'can’t tell' }),
    el('span', { class: 'acct-line', text: dm.ok ? [dm.defaults.machine && 'machine', dm.defaults.harness && 'app', dm.defaults.model && 'model'].filter(Boolean).join(' · ') || 'nothing' : `Couldn't read the settings: ${dm.reason}.` }));

  setKids(main, el('div', { class: 'msg-page' },
    heading,
    el('div', { class: 'page-sections' },
      messagesSection(list, async (ev) => { ev.currentTarget.disabled = true; wanted = list.rows.length + PAGE; reach = list.read + LOOK; await refresh(); })),
    legacyLink(),
    el('div', { class: 'page-sections' },
      el('section', { class: 'list-section' }, el('div', { class: 'list-head' }, el('h2', { class: 'eyebrow', text: 'Settings' })), el('div', { class: 'list-rows' }, settingsRow)),
      page.notReady.length ? section({ id: 'recording', title: 'Recording details', rows: page.notReady, collapsed: true, empty: 'Every part of message recording is ready.' }) : null),
    waitingNote(page.waiting)));
}

/** Last on the page: a fault of ours is told, and stays small. */
function waitingNote(words) {
  return words ? el('div', { class: 'page-sections' }, note(words)) : null;
}

function legacyLink() {
  return el('div', { class: 'page-sections' }, el('a', { class: 'list-section', href: legacyHref('origins') },
    el('div', { class: 'need-title', text: 'Open the message log' }),
    el('span', { class: 'need-sub', text: 'See who wrote each message in the legacy dashboard.' })));
}

function openSettings(dm, refresh, names = {}) {
  if (!dm.ok) { sheet({ title: 'Message footer' }, note(`Can’t tell: ${dm.reason}.`)); return; }
  const scope = el('select', { class: 'reason-input', 'aria-label': 'Which conversations' },
    el('option', { value: '', text: 'Every conversation (the default)' }),
    uniqueNamedChoices(dm.topics, (t) => t.id, (t) => names[String(t.id)] || t.name).map((t) => el('option', { value: String(t.id), text: verifiedDisplayName(names[String(t.id)] || t.name, t.id) })));
  const box = (key, label) => {
    const i = el('input', { type: 'checkbox', id: `od-${key}` });
    i.checked = Boolean(dm.defaults[key]);
    return { input: i, row: el('label', { class: 'switch-row', for: `od-${key}` }, i, el('span', { text: label })) };
  };
  const master = box('enabled', 'Show who wrote each message');
  const parts = [box('machine', 'Which machine'), box('harness', 'Which app (Claude Code, Codex…)'), box('model', 'Which model')];
  const status = el('p', { class: 'action-status', role: 'status' });
  const load = () => {
    const t = dm.topics.find((x) => String(x.id) === scope.value);
    const v = (t && t.display) || dm.defaults;
    master.input.checked = Boolean(v.enabled);
    parts.forEach((p, i) => { p.input.checked = Boolean(v[['machine', 'harness', 'model'][i]]); });
  };
  scope.addEventListener('change', load);
  const save = el('button', { class: 'btn-primary btn-inline', type: 'button', text: 'Save' });
  // Locked from the press of Save until the form closes or the save fails: "Saved." then speaks of what is on screen.
  const lock = (on) => { for (const control of [scope, master.input, ...parts.map((p) => p.input), save]) control.disabled = on; };
  save.addEventListener('click', async () => {
    const t = dm.topics.find((x) => String(x.id) === scope.value);
    const display = { enabled: master.input.checked, machine: parts[0].input.checked, harness: parts[1].input.checked, model: parts[2].input.checked };
    lock(true); status.textContent = 'Saving…';
    let r = await opFetch('/telegram/origin-display', { method: 'POST', body: JSON.stringify({ ...(t ? { topicId: t.id } : {}), display, revision: t ? t.revision : dm.revision }) });
    if (r.needsUnlock && await signInToLook({ title: 'Message footer', explain: 'The unlock of this page ran out. Enter your PIN once more to save.' })) {
      r = await opFetch('/telegram/origin-display', { method: 'POST', body: JSON.stringify({ ...(t ? { topicId: t.id } : {}), display, revision: t ? t.revision : dm.revision }) });
    }
    if (r.ok) { status.textContent = 'Saved. New messages use it; nothing already sent changes.'; setTimeout(() => { if (form.isConnected) closeSheet(); refresh(); }, 1000); }
    else { status.textContent = r.status === 409 ? 'This was changed elsewhere. Close and reopen to see the latest.' : `Not saved: ${r.reason}.`; lock(false); }
  });
  const form = sheet({ title: 'Message footer' },
    el('p', { class: 'confirm-text', text: 'A small line under each message saying which machine, app and model wrote it. Recording happens either way; this only changes what is shown.' }),
    scope, master.row, el('div', { class: 'switch-group' }, parts.map((p) => p.row)),
    dm.incomplete ? note('Some conversations may be missing from this list.') : null,
    save, status);
}
