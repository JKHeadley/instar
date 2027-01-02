// Search on the Conversations page: GET /mobile/conversations/search, by words or by meaning.
//
// Visibility is the server's: it answers only with messages of conversations this browser may list.
// The words, the matches and the answer live in this object only. It is made with the page and
// dropped when the page is locked, removed or signed out, so nothing is shown to the next reader.
import { el, setKids } from './ui.js';
import { machineNames } from './home-model.js';
import { signInFenceMatches } from './outbox-runner.js';
import { listRows, hashFor, messageTarget, readRefOf } from './chats-model.js';

const LIMIT = 30;
const OFF = {
  'unknown-conversation': 'This conversation is not available here.',
  'bad-filters': 'Check the search dates and try again.',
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
  if (data.capped === true) out.push(data.filtered ? 'The search reached its limit. Some matches may be missing.' : 'Only the newest messages were searched.');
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
    this.input.addEventListener('input', () => {
      if (!this.input.value.trim()) this.clear();
      else if (this.modes.hidden) this.say('');
    });
    this.chips = Object.fromEntries([['keyword', 'By words'], ['meaning', 'By meaning']].map(([mode, text]) => [mode,
      el('button', { class: 'chip', type: 'button', text, 'aria-pressed': String(mode === this.mode), onclick: () => this.setMode(mode) })]));
    this.modes = el('div', { class: 'chat-search-modes', role: 'group', 'aria-label': 'How to search', hidden: true }, Object.values(this.chips));
    const choice = (name, choices) => el('select', { name },
      Object.entries(choices).map(([value, text]) => el('option', { value, text })));
    this.fields = {
      media: choice('media', { '': 'All messages', photo: 'Photos', video: 'Videos', voice: 'Voice notes', file: 'Files' }),
      sender: choice('sender', { '': 'Everyone', user: 'People', agent: 'Agent' }),
      from: el('input', { type: 'date', name: 'from' }),
      through: el('input', { type: 'date', name: 'through' }),
    };
    const labels = { media: 'Media type', sender: 'Sender', from: 'From', through: 'Through' };
    this.mediaNote = el('p', { class: 'card-line chat-muted', hidden: true,
      text: 'Media search covers Instar attachments and recorded incoming Telegram media.' });
    this.summary = el('summary', { text: 'Filters' });
    this.filters = el('details', { class: 'chat-search-filters' }, this.summary,
      el('div', { class: 'chat-search-fields' }, Object.entries(this.fields).map(([name, field]) =>
        el('label', {}, labels[name], field))),
      el('button', { type: 'button', class: 'btn-quiet', text: 'Clear filters', onclick: () => this.resetFilters() }));
    this.filters.addEventListener('change', () => this.filtersChanged());
    this.status = el('p', { class: 'card-line chat-muted', role: 'status' });
    this.gaps = el('div', { class: 'chat-search-gaps' });
    this.results = el('ul', { class: 'chat-search-results', 'aria-label': 'Messages found' });
    this.el = el('section', { class: 'chat-search' },
      el('form', { class: 'chat-search-form', role: 'search', onsubmit: (ev) => { ev.preventDefault(); void this.run(); } },
        this.input, el('button', { class: 'btn-quiet', type: 'submit', text: 'Search' })),
      this.filters, this.mediaNote, this.modes, this.status, this.gaps, this.results);
  }

  /** Move the one field between the list and the open chat. Invalidate the previous answer first. */
  scope(view) {
    this.clear();
    this.input.value = '';
    this.mode = 'keyword';
    for (const [mode, chip] of Object.entries(this.chips)) chip.setAttribute('aria-pressed', String(mode === this.mode));
    this.view = view;
    this.page.searchAll.hidden = !view;
    this.away = [];
    const label = view ? 'Search this conversation' : 'Search all conversations';
    this.input.placeholder = label;
    this.input.setAttribute('aria-label', label);
    if (!view) {
      this.page.viewToggleEl.before(this.el);
      return;
    }
    const day = el('input', { type: 'date', required: true, 'aria-label': 'Jump to date' });
    const jump = el('form', { class: 'chat-day-form', onsubmit: ev => {
      ev.preventDefault();
      if (!day.value || !view.live) return;
      this.selectTarget({ day: new Date(day.value + 'T12:00:00').toDateString() });
    } }, day, el('button', { class: 'btn-quiet', type: 'submit', text: 'Jump to date' }));
    view.searchPanel = el('details', { class: 'chat-search-panel' }, el('summary', { text: label }), jump, this.el);
    return view.searchPanel;
  }

  invalidate() {
    this.input.value = '';
    this.clear();
    const day = this.view?.searchPanel.querySelector('.chat-day-form input');
    if (day) day.value = '';
  }

  // Move only the panel, leaving the chat and the reader's keyboard focus in place.
  revealAnswer() {
    const panel = this.view?.searchPanel;
    if (!panel?.open) return;
    const bounds = panel.getBoundingClientRect();
    const win = panel.ownerDocument.defaultView;
    const viewport = win.visualViewport;
    const top = Math.max(bounds.top + panel.firstElementChild.offsetHeight, viewport?.offsetTop ?? 0);
    const bottom = Math.min(bounds.bottom, viewport ? viewport.offsetTop + viewport.height : win.innerHeight);
    const room = bottom - top;
    if (room <= 0) return;

    const hit = this.results.firstElementChild;
    const form = this.input.form;
    // Measure in the usual order first. Open filters can separate the field and answer
    // by more than a screen, so scrolling alone cannot always show both.
    this.el.classList.remove('answer-first');
    const start = form.getBoundingClientRect().top;
    let end = (hit || this.status).getBoundingClientRect().bottom;
    if (end - start > room) {
      if (hit) {
        // Keep the previous first-match placement when the form cannot fit too.
        const modesFit = !this.modes.hidden && end - this.modes.getBoundingClientRect().top + 2 <= room;
        panel.scrollTop += (modesFit ? this.modes : this.status).getBoundingClientRect().top - top - 2;
        return;
      }
      this.el.classList.add('answer-first');
      end = this.status.getBoundingClientRect().bottom;
    }
    if (start < top) panel.scrollTop += start - top;
    else if (end > bottom) panel.scrollTop += Math.min(start - top, end - bottom);
  }

  selectTarget(target) {
    const v = this.view;
    v.searchPanel.open = false;
    v.sourceTarget = target;
    v.refreshQuestion?.();
    if (v.historyReady) void this.page.findSource(v);
  }

  conversation() {
    const ref = this.view?.ref;
    return ref && readRefOf(ref, ref.kind === 'slack' ? this.page.slackMachine(ref) : null);
  }

  filtersChanged() {
    this.mediaNote.hidden = !this.fields.media.value;
    const active = Object.values(this.fields).some(field => field.value);
    this.summary.textContent = active ? 'Filters applied' : 'Filters';
    if (!this.modes.hidden) void this.run();
    else this.say(!this.input.value.trim() && active
      ? 'Enter search text to use filters.' : '');
  }
  resetFilters() {
    for (const field of Object.values(this.fields)) field.value = '';
    this.filtersChanged();
  }

  /** Back to the list; an answer still on its way is not shown. */
  clear() {
    this.seq++;
    this.el.classList.remove('active');
    this.modes.hidden = true;
    this.resetFilters();
    this.filters.open = false;
    this.say('');
  }
  /** Ends this search with its page. */
  close() { this.clear(); this.input.value = ''; this.page = null; }
  setMode(mode) {
    this.mode = mode;
    for (const [m, chip] of Object.entries(this.chips)) chip.setAttribute('aria-pressed', String(m === mode));
    void this.run();
  }
  say(text) {
    this.status.textContent = text;
    setKids(this.gaps);
    setKids(this.results);
    if (text) this.revealAnswer();
  }

  async run() {
    const page = this.page;
    const q = this.input.value.trim();
    if (!page) return;
    if (!q) {
      this.seq++;
      this.say('Enter search text to use filters.');
      return;
    }
    const seq = ++this.seq;
    const ref = this.conversation();
    if (this.view && !ref) {
      this.say('This conversation is not available here.');
      return;
    }
    const current = () => this.page === page && page.live && this.seq === seq && signInFenceMatches(page.authFence);
    this.el.classList.add('active');
    this.modes.hidden = false;
    const filters = new URLSearchParams();
    const { media, sender, from, through } = this.fields;
    if (media.value) filters.set('media', media.value);
    if (sender.value) filters.set('sender', sender.value);
    if (from.value && through.value && from.value > through.value) {
      this.say('Choose an end date on or after the start date.');
      return;
    }
    // Both boundaries are local midnights. A calendar day can last 23 or 25 hours.
    if (from.value) filters.set('startAt', new Date(from.value + 'T00:00:00').toISOString());
    if (through.value) {
      const end = new Date(through.value + 'T12:00:00');
      end.setDate(end.getDate() + 1);
      end.setHours(0, 0, 0, 0);
      filters.set('before', end.toISOString());
    }
    const scope = ref ? '&ref=' + encodeURIComponent(ref) : '';
    this.say('Searching…');
    page.spent();
    const r = await page.catchupRead(`/mobile/conversations/search?scope=pool&mode=${this.mode}&limit=${LIMIT}&q=${encodeURIComponent(q)}${scope}${filters.toString() ? '&' + filters : ''}`);
    if (!current()) return;
    const data = r.ok ? r.data : null;
    if (!Array.isArray(data?.results)) {
      if (ref && ([401, 403, 410].includes(r.status) || r.data?.error === 'unknown-conversation')) this.invalidate();
      this.say(OFF[r.data?.error] || 'The computer serving this page could not finish the search. Try again.');
      return;
    }
    if (ref && (ref !== this.conversation() || data.ref !== ref)) {
      this.say('This computer could not search this conversation.');
      return;
    }
    if (filters.toString() && data.filtered !== true) {
      this.say('This computer cannot apply search filters yet. Clear the filters to search everything.');
      return;
    }
    this.paint(data, page.peerNames);
    const failed = Array.isArray(data.failedMachines) ? data.failedMachines : [];
    if (failed.every((id) => page.peerNames[id]) || !page.ctx.get) return;
    const names = machineNames(await page.ctx.get('/pool').catch(() => null));
    if (current()) this.nameMachines(data, { ...page.peerNames, ...names });
  }

  paint(data, names) {
    const ref = this.conversation();
    const hits = data.results.filter(h => !ref || (h?.ref === ref && h.platform === this.view.ref.kind &&
      (h.platform !== 'slack' || h.machine === this.page.slackMachine(this.view.ref)))).map(searchHit).filter(Boolean);
    const gaps = searchGaps(data, names);
    const count = hits.length === data.results.length && data.filtered && Number.isSafeInteger(data.count) && data.count >= hits.length ? data.count : hits.length;
    const incomplete = data.partial || data.capped || data.failedMachines?.length || data.unsearched?.length || (typeof data.coverage === 'number' && data.coverage < 1);
    if (data.filtered && hits.length) {
      const prefix = incomplete ? 'At least ' : '';
      const more = count > hits.length && hits.length === 1 ? ' Showing the best match.' : count > hits.length ? ` Showing the best ${hits.length}.` : '';
      this.status.textContent = `${prefix}${count} ${count === 1 ? 'message' : 'messages'} found.${more}`;
    } else if (!hits.length && incomplete) {
      this.status.textContent = 'The search was incomplete.';
    } else this.status.textContent = hits.length >= LIMIT ? `The best ${hits.length} matches. Add a word to narrow them.`
      : hits.length ? `${hits.length} ${hits.length === 1 ? 'message' : 'messages'} found.`
        : gaps.length ? 'Nothing found in what could be searched.' : 'Nothing found.';
    this.away = [];
    setKids(this.results, hits.map((h) => el('li', {}, this.hitEl(h))));
    this.nameMachines(data, names);
    this.revealAnswer();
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
    const onclick = this.view ? ev => {
      if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
      ev.preventDefault();
      if (h.kind === 'slack' && h.machine !== this.page.slackMachine(h.ref)) {
        this.say('This conversation moved. Search again.');
        return;
      }
      this.selectTarget(h.messageId);
    } : null;
    return el(away ? 'div' : 'a', { class: 'chat-row', onclick, href: away ? null : `${hashFor(h.ref)}&m=${encodeURIComponent(h.messageId)}` },
      el('span', { class: 'chat-row-main' },
        el('span', { class: 'chat-row-top' }, el('span', { class: 'chat-row-title', text: h.title }), el('span', { class: `chat-kind chat-kind-${h.kind}`, text: h.kindLabel })),
        el('span', { class: 'chat-row-preview' }, markedText(h.snippet, h.marks)),
        note),
      h.lastActivity ? el('span', { class: 'chat-row-side' }, el('span', { class: 'chat-row-time', text: this.shortTime(h.lastActivity) })) : null);
  }
}
