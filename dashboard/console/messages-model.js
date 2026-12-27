// Messages to you — pure view-model (docs/specs/console-features/people-settings.md).
// The page is about the messages. A message that waits or was not sent in time is a fault of ours, never a headline.

import { ago } from './home-model.js';
import { verifiedDisplayName } from './display-identity.js';
import { conversationHref } from './projects-model.js';
import { modelWords } from './sessions-model.js';

/** One quiet line for the end of the page, only when there is something to say; never a claim that nothing waits. */
export function waitingLine(waiting, expiredCounts = []) {
  const n = (v) => (Number.isSafeInteger(v) && v > 0 ? v : 0);
  // Two counters can hold the same message, so together they only say "at least"; the list of waiting ones ends at 200.
  const found = expiredCounts.map(n).filter(Boolean), expired = Math.max(0, ...found);
  const least = (yes, v) => (yes ? `At least ${v}` : `${v}`);
  return [
    n(waiting) ? `${least(n(waiting) >= 200, n(waiting))} ${n(waiting) === 1 ? 'message is' : 'messages are'} still waiting to be sent from this computer.` : null,
    expired ? `${least(found.length > 1, expired)} ${expired === 1 ? 'message was' : 'messages were'} not sent in time.` : null,
  ].filter(Boolean).join(' ') || null;
}

/** What to say about the end of a message; nothing when it arrived, which is the ordinary case. */
const STATE_WORDS = { held: 'still waiting', admitted: 'being sent', scheduled: 'planned for later', expired: 'not sent in time', 'known-failed': 'not sent', 'outcome-unknown': 'arrival not confirmed', partial: 'only partly sent' };
/** Ended on purpose before it left: a second copy, a draft handed back to its author, one replaced by another. Not a message to the person. */
const NO_ROW = new Set(['suppressed', 'superseded']);

/** The rows of one page of records: messages only (no edits, no reactions, no "is typing"), in the order they came. */
export function messageRows(records, now = Date.now(), topicNames = {}) {
  return (Array.isArray(records) ? records : []).flatMap((row) => {
    let e;
    try { e = JSON.parse(row.record.envelopeJson); } catch { return []; }
    const state = row.operation?.state;
    if (!/^(send(?!ChatAction)|forward|copy)/.test(String(e?.operationKind || '')) || NO_ROW.has(state)) return [];
    const topic = e.destination?.topicId || null;
    const word = state ? STATE_WORDS[state] || null
      : e.executionOwnerMachineId && e.executionOwnerMachineId !== e.originMachineId ? 'handed to another computer' : 'arrival not confirmed';
    const model = e.model?.value ? modelWords(e.model.value) || null : null;
    const by = [e.producerKind === 'session' ? null : 'Automatic', e.originMachineName || null, e.harnessName || null, model].filter(Boolean).join(' · ');
    return [{
      key: row.record.originId, main: verifiedDisplayName(topicNames[String(topic)], topic) || (topic ? 'Conversation name unavailable' : /^-/.test(String(e.destination?.chatId ?? '-')) ? 'Main chat' : 'Private chat'),
      by: by || 'Sender not recorded', state: word,
      sub: [word, by || 'Sender not recorded'].filter(Boolean).join(' · '),
      end: ago(row.record.createdAt, now) || '', at: row.record.createdAt, href: topic ? conversationHref(`telegram:${topic}`) : null,
    }];
  });
}

export function buildMessagesPage(statusRes, healthRes) {
  if (!statusRes.ok) {
    // The held count still comes from /health when the detailed status is out of reach.
    const hf = healthRes && healthRes.ok && healthRes.data && healthRes.data.telegramOrigin && healthRes.data.telegramOrigin.heldForward;
    return { ok: false, reason: `Couldn't read message records: ${statusRes.reason}.`, needsUnlock: /PIN|unlock|403|401|operator/i.test(statusRes.reason || ''), waiting: waitingLine(hf && hf.count) };
  }
  const s = statusRes.data || {};
  if (!Array.isArray(s.held)) return { ok: false, reason: 'The message status answered without its held list.', waiting: null };
  const act = s.activation || {};
  const notReady = Array.isArray(act.observations) ? act.observations.filter((o) => o.state !== 'ready' && o.state !== 'not-applicable') : [];
  return {
    ok: true, waiting: waitingLine(s.held.length, [s.heldForward?.expiredUnreported, s.expiredHolds?.totalSinceBoot]),
    recording: act.complete ? 'on' : 'not fully set up',
    // warning-path: pageHead
    notReady: notReady.map((o) => ({ main: String(o.obligation || '').replace(/-/g, ' '), sub: `${String(o.subject || '').replace(/-/g, ' ')} · ${o.state}${o.reason ? ' · ' + String(o.reason).replace(/-/g, ' ') : ''}`, tone: o.state === 'held' ? 'attn' : 'unknown' })),
  };
}

/** The display settings in plain switches. */
export function displayModel(res) {
  if (!res || !res.ok) return { ok: false, reason: res ? res.reason : 'not read' };
  const d = res.data || {};
  if (!d.defaults || typeof d.revision !== 'string') return { ok: false, reason: 'the display settings answered without their values' };
  const topics = Array.isArray(d.topics) ? d.topics.filter((t) => t && t.editable !== false) : [];
  return { ok: true, defaults: d.defaults, revision: d.revision, topics, incomplete: Boolean(d.topicsMayBeIncomplete) };
}
