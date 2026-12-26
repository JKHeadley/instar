// Documents list (docs/specs/instar-document-viewer.md §3.6). The console never renders document
// content: each row links out to the document's own page at /docs/<id>. Text is set with textContent via el().

import { el, pageHead, cantTell, note, setKids } from './ui.js';
import { topicNameMap } from './topic-names.js';

/** "telegram:123" → its conversation name ("the “Dashboard makeover” conversation"), never the topic id; "app:<uuid>" → "App conversation". */
export function conversationWords(ref, topicNames = {}) {
  if (typeof ref !== 'string') return 'No conversation';
  if (ref.startsWith('telegram:')) {
    const name = topicNames[ref.slice(9)];
    return name ? `Telegram: ${name}` : 'A Telegram conversation';
  }
  if (ref.startsWith('app:')) return 'App conversation';
  return 'Conversation';
}

export function rowWords(d, topicNames = {}) {
  const title = d.title || 'A shared document (only its conversation can read it)';
  const bits = [];
  if (d.version) bits.push(`version ${d.version}`);
  bits.push(d.openComments === 1 ? '1 open comment' : `${d.openComments} open comments`);
  return { title, sub: `${bits.join(', ')} · ${conversationWords(d.primary, topicNames)}` };
}

const OFF = 'switched off on this agent';
const SIGNED_OUT = 'not signed in';
/** The console reads a failed list a second time and then adds ", twice" to the reason. */
const says = (res, why) => res?.reason === why || res?.reason === `${why}, twice`;
/** The documents of an answer, or null when it was not really read. */
const listOf = (res) => (res?.ok && Array.isArray(res.data?.documents) ? res.data.documents : null);
const whyNot = (res) => (res?.ok ? 'the answer had no list' : res?.reason);

export async function renderDocuments(main, api) {
  // Topic names come from every machine in the pool (a name may be known only elsewhere); unknown → plain words, never the id.
  const [r, w, t] = await Promise.all([api.get('/docs', 12_000), api.get('/docs/decisions/waiting', 12_000), api.get('/telegram/topics?scope=pool', 25_000)]);
  const topicNames = topicNameMap(t);
  if (says(r, OFF)) {
    setKids(main, el('section', {}, el('div', { class: 'eyebrow', text: 'Documents' }), el('h1', { text: 'Documents are not switched on for this agent.' })));
    return;
  }
  if (says(r, SIGNED_OUT)) { setKids(main, cantTell(r.reason)); return; }
  // Documents that ask the owner to decide (document-decisions.md §3.7) lead the page, each opening its own page.
  const waiting = (listOf(w) || []).filter((d) => d && typeof d.id === 'string');
  const asks = waiting.map((d) => el('a', { class: 'need-card', 'data-operator-need': 'document-decisions', href: `/docs/${encodeURIComponent(d.id)}`, target: '_blank', rel: 'noopener noreferrer' },
    el('span', { class: 'need-title', text: `Decide: ${d.title || 'a document'}` }),
    el('p', { class: 'need-sub', text: d.question || 'Open it to approve or decline.' })));
  // The two lists are read apart: what one brought is shown even when the other failed.
  // A 404 is the server's answer to somebody who may not decide, not a failed read.
  const unsure = listOf(w) || w?.status === 404 || says(w, OFF) || says(w, SIGNED_OUT) ? null : note(`Couldn’t check whether a document waits for your decision: ${whyNot(w)}.`);
  const docs = listOf(r);
  if (!docs) { setKids(main, ...asks, unsure, cantTell(`Couldn’t read the documents: ${whyNot(r)}.`)); return; }
  const open = docs.reduce((n, d) => n + (d.openComments || 0), 0);
  const head = pageHead({
    eyebrow: 'Documents',
    headline: docs.length === 0 ? 'No documents yet.' : open > 0 ? `${open} open ${open === 1 ? 'comment' : 'comments'} across ${docs.length} ${docs.length === 1 ? 'document' : 'documents'}.` : `${docs.length} ${docs.length === 1 ? 'document' : 'documents'}, no open comments.`,
    sub: 'Longer writing people comment on. Each opens on its own page, where comments are signed by the person’s own phone or computer.',
  });
  const list = el('div', { class: 'need-list' }, ...docs.map((d) => {
    const w = rowWords(d, topicNames);
    return el('a', { class: 'need-card', href: `/docs/${encodeURIComponent(d.id)}`, target: '_blank', rel: 'noopener noreferrer' },
      el('span', { class: 'need-title', text: w.title }),
      el('p', { class: 'need-sub', text: w.sub }));
  }));
  setKids(main, ...asks, unsure, head, list);
}
