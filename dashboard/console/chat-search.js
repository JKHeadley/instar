// Search on the Conversations page: GET /mobile/conversations/search, by words or by meaning.
//
// Visibility is the server's: it answers only with messages of conversations this browser may list.
// The words, the matches and the answer live in this object only. It is made with the page and
// dropped when the page is locked, removed or signed out, so nothing is shown to the next reader.
import { el, setKids } from './ui.js';
import { machineNames } from './home-model.js';
import { signInFenceMatches } from './outbox-runner.js';
import { listRows, hashFor, messageTarget } from './chats-model.js';

const LIMIT = 30;
const OFF = {
  'search-off': 'Searching conversations is switched off on this agent.',
  'native-conversations-off': 'Conversations are switched off on this agent.',
  'meaning-unavailable': 'Searching by meaning is not available right now. Search by words instead.',
};
const PLATFORM = { app: 'Instar', telegram: 'Telegram', slack: 'Slack' };

/** One hit of the server's answer as the page shows it, or null when it names no conversation this page can show. */
export function searchHit(h) {
  if (!h || typeof h !== 'object' || typeof h.ref !== 'string' || typeof h.snippet !== 'string') return null;
  const messageId = messageTarget(h.messageId);
  // The same checks and the same title rules as a row of the list. A search ref ends in the list's own id.
  const [row] = listRows({ conversations: [{ platform: h.platform, id: h.ref.slice(h.ref.lastIndexOf(':') + 1), title: h.title, lastActivity: h.at }] });
  return row && messageId ? { ...row, messageId, snippet: h.snippet, marks: Array.isArray(h.marks) ? h.marks : [], machine: typeof h.machine === 'string' ? h.machine : null } : null;
}

/** The words of a message with the matches marked. Text nodes only: message text is untrusted. */
export function markedText(text, marks) {
  const out = [];
  let at = 0;
  for (const m of [...marks].sort((a, b) => a?.start - b?.start)) {
    if (!Number.isInteger(m?.start) || !Number.isInteger(m.length) || m.start < at || m.length < 1 || m.start + m.length > text.length) continue;
    out.push(text.slice(at, m.start), el('mark', { text: text.slice(m.start, m.start + m.length) }));
    at = m.start + m.length;
  }
  return [...out, text.slice(at)];
}

/** What the answer could not look at, one plain sentence each. */
export function searchGaps(data, names) {
  const out = [];
  if (data.scope === 'machine') out.push('Only conversations on the computer that answered were searched.');
  const failed = Array.isArray(data.failedMachines) ? data.failedMachines : [];
  if (failed.length) {
    const known = failed.map((id) => names[id]).filter((n) => typeof n === 'string');
    const other = failed.length - known.length;
    if (other) known.push(other > 1 ? `${other} machines` : known.length ? 'one other machine' : 'one machine');
    out.push(`Some messages may be missing. Could not search ${known.join(', ')}.`);
  }
  const unread = (Array.isArray(data.unsearched) ? data.unsearched : []).map((p) => PLATFORM[p]).filter(Boolean);
  if (unread.length) out.push(`${unread.join(' and ')} messages could not be searched in full.`);
  if (data.capped === true) out.push('Only the newest messages were searched.');
  if (typeof data.coverage === 'number' && data.coverage < 1) out.push('The agent is still preparing older messages for searching by meaning.');
  return out;
}

export class ChatSearch {
  constructor(page, shortTime) {
    this.page = page;
    this.shortTime = shortTime;
    this.mode = 'keyword';
    this.seq = 0;
    this.input = el('input', { class: 'chat-search-input', type: 'search', maxlength: '200', enterkeyhint: 'search', autocomplete: 'off', 'aria-label': 'Search all conversations', placeholder: 'Search all conversations' });
    this.input.addEventListener('input', () => { if (!this.input.value.trim()) this.clear(); });
    this.chips = Object.fromEntries([['keyword', 'By words'], ['meaning', 'By meaning']].map(([mode, text]) => [mode,
      el('button', { class: 'chip', type: 'button', text, 'aria-pressed': String(mode === this.mode), onclick: () => this.setMode(mode) })]));
    this.modes = el('div', { class: 'chat-search-modes', role: 'group', 'aria-label': 'How to search', hidden: true }, Object.values(this.chips));
    this.status = el('p', { class: 'card-line chat-muted', role: 'status' });
    this.gaps = el('div', { class: 'chat-search-gaps' });
    this.results = el('ul', { class: 'chat-search-results', 'aria-label': 'Messages found' });
    this.el = el('section', { class: 'chat-search' },
      el('form', { class: 'chat-search-form', role: 'search', onsubmit: (ev) => { ev.preventDefault(); void this.run(); } },
        this.input, el('button', { class: 'btn-quiet', type: 'submit', text: 'Search' })),
      this.modes, this.status, this.gaps, this.results);
  }

  /** Back to the list; an answer still on its way is not shown. */
  clear() {
    this.seq++;
    this.el.classList.remove('active');
    this.modes.hidden = true;
    this.say('');
  }
  /** Ends this search with its page. */
  close() { this.clear(); this.input.value = ''; this.page = null; }
  setMode(mode) {
    this.mode = mode;
    for (const [m, chip] of Object.entries(this.chips)) chip.setAttribute('aria-pressed', String(m === mode));
    void this.run();
  }
  say(text) { this.status.textContent = text; setKids(this.gaps); setKids(this.results); }

  async run() {
    const page = this.page;
    const q = this.input.value.trim();
    if (!page || !q) return;
    const seq = ++this.seq;
    const current = () => this.page === page && page.live && this.seq === seq && signInFenceMatches(page.authFence);
    this.el.classList.add('active');
    this.modes.hidden = false;
    this.say('Searching…');
    page.spent();
    const r = await page.catchupRead(`/mobile/conversations/search?scope=pool&mode=${this.mode}&limit=${LIMIT}&q=${encodeURIComponent(q)}`);
    if (!current()) return;
    const data = r.ok ? r.data : null;
    if (!Array.isArray(data?.results)) { this.say(OFF[r.data?.error] || 'The search did not finish. Try again.'); return; }
    this.paint(data, page.peerNames);
    const failed = Array.isArray(data.failedMachines) ? data.failedMachines : [];
    if (failed.every((id) => page.peerNames[id]) || !page.ctx.get) return;
    const names = machineNames(await page.ctx.get('/pool').catch(() => null));
    if (current()) this.nameMachines(data, { ...page.peerNames, ...names });
  }

  paint(data, names) {
    const hits = data.results.map(searchHit).filter(Boolean);
    const gaps = searchGaps(data, names);
    this.status.textContent = hits.length >= LIMIT ? `The best ${hits.length} matches. Add a word to narrow them.`
      : hits.length ? `${hits.length} ${hits.length === 1 ? 'message' : 'messages'} found.`
        : gaps.length ? 'Nothing found in what could be searched.' : 'Nothing found.';
    this.away = [];
    setKids(this.results, hits.map((h) => el('li', {}, this.hitEl(h))));
    this.nameMachines(data, names);
  }

  /** Writes the machines' names. The matches stay the same elements, so a name that comes late does not take the focus from one. */
  nameMachines(data, names) {
    setKids(this.gaps, searchGaps(data, names).map((text) => el('p', { class: 'card-line chat-muted', text })));
    for (const { note, machine } of this.away) note.textContent = `This conversation is on ${names[machine] || 'another machine'} and does not open here.`;
  }

  hitEl(h) {
    // A Slack conversation's id counts only on its own machine: opened from here it could be another one.
    const away = h.kind === 'slack' && h.machine !== this.page.slackMachine(h.ref);
    const note = away ? el('span', { class: 'chat-muted' }) : null;
    if (note) this.away.push({ note, machine: h.machine });
    return el(away ? 'div' : 'a', { class: 'chat-row', href: away ? null : `${hashFor(h.ref)}&m=${encodeURIComponent(h.messageId)}` },
      el('span', { class: 'chat-row-main' },
        el('span', { class: 'chat-row-top' }, el('span', { class: 'chat-row-title', text: h.title }), el('span', { class: `chat-kind chat-kind-${h.kind}`, text: h.kindLabel })),
        el('span', { class: 'chat-row-preview' }, markedText(h.snippet, h.marks)),
        note),
      h.lastActivity ? el('span', { class: 'chat-row-side' }, el('span', { class: 'chat-row-time', text: this.shortTime(h.lastActivity) })) : null);
  }
}
