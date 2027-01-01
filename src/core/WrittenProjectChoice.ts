import { topicMessagePrecedes } from './topicMessageOrder.js';
import { checkOwnerPauseSource, type OwnerPauseSourceDeps } from './cosOwnerPauseSource.js';
import { parseMarkers, type SourceRef } from './attribution/marker.js';
import type { OwnerWordRow } from './attribution/ownerWords.js';

/** A private lead, never a project binding. All markers refer to original server records. */
export interface ChoiceLead {
  selection: string;
  list?: string;
  answer?: string;
  linkedLine?: string;
  correction?: string;
  correctionAnswer?: string;
  replacementLine?: string;
  goal?: string;
  proposedChecks: string[];
}

export interface WrittenChoice {
  chosenAt: string;
  choice: string;
  correction?: string;
  goal?: string;
  mappedTo: string;
  proposedChecks: string[];
}

interface Message { ref: SourceRef; at: string; text: string }
export interface ChoiceEvidence {
  key: string;
  selection: Message;
  goal?: Message;
  correctionAnswer?: Message;
  replacementLine?: string;
  list?: Message;
  answer?: Message;
  linkedLine?: string;
  correction?: Message;
  later: OwnerWordRow[];
}

export interface ChoiceSources extends OwnerPauseSourceDeps {
  group: string;
  /** Null means a potential receiver could not account for its history. */
  since: (at: string) => Promise<OwnerWordRow[] | null>;
  /** The judge can veto an otherwise valid match, never nominate another project. */
  understands: (e: ChoiceEvidence) => Promise<boolean>;
}

function marker(value: unknown): SourceRef | null {
  if (typeof value !== 'string') return null;
  const { markers, malformed } = parseMarkers(value);
  const m = markers[0];
  if (malformed.length || markers.length !== 1 || !m || m.raw !== value || m.ref.channel !== 'telegram') return null;
  return /^\d+$/.test(m.ref.conversation) && /^\d+$/.test(m.ref.message) ? m.ref : null;
}

async function original(s: ChoiceSources, source: string, owner: boolean): Promise<Message | null> {
  const ref = marker(source);
  if (!ref) return null;
  const result = await s.resolve(ref);
  const row = result.row;
  if (result.outcome !== 'found' || !row || String(row.topicId) !== ref.conversation || String(row.messageId) !== ref.message ||
    typeof row.timestamp !== 'string' || !Number.isFinite(Date.parse(row.timestamp)) || row.timestamp.slice(0, 10) !== ref.date ||
    (!owner && row.forwarded !== false) || typeof row.text !== 'string' || !row.text.trim()) return null;
  if (owner) {
    const checked = await checkOwnerPauseSource({ ...s, resolve: async () => result }, source);
    if (!checked.ok || !checked.ref || /^\s*(?:>|["“]|«)/u.test(checked.ownerText)) return null;
  } else if (result.authorship !== 'agent-outbound' || row.fromUser !== false || row.provenance !== 'agent') return null;
  return { ref, at: new Date(row.timestamp).toISOString(), text: row.text };
}

function precedes(a: Message, b: Message) {
  return a.ref.conversation === b.ref.conversation && a.at <= b.at
    && topicMessagePrecedes(Number(a.ref.message), Number(b.ref.message), Date.parse(a.at), Date.parse(b.at));
}

/** Only the picked block. Later paragraphs can link to every other project in the account. */
function topicLabel(line: string, key: string, group: string): string | null {
  const m = /^\[([^\]\r\n]+)\]\(https:\/\/t\.me\/c\/(\d+)\/(\d+)\)(?: [^[]*)?$/u.exec(line);
  return m && m[2] === group && 'telegram:' + m[3] === key ? m[1] : null;
}

export async function writtenProjectChoice(key: string, lead: ChoiceLead, s: ChoiceSources): Promise<WrittenChoice | null> {
  if (!/^telegram:[1-9]\d*$/.test(key) || !lead || !Array.isArray(lead.proposedChecks) ||
      !lead.proposedChecks.length || lead.proposedChecks.some(x => typeof x !== 'string' || !x.trim())) return null;
  const selection = await original(s, lead.selection, true);
  if (!selection) return null;
  const evidence: ChoiceEvidence = { key, selection, later: [] };
  if (lead.goal) {
    try {
      const goal = await original(s, lead.goal, true);
      if (goal) evidence.goal = goal;
    } catch { /* @silent-fallback-ok: an unavailable goal cannot speak for the owner or invalidate a separate choice */ }
  }
  let mappedTo: string;
  if (lead.list || lead.answer || lead.linkedLine) {
    if (!lead.list || !lead.answer || typeof lead.linkedLine !== 'string') return null;
    const list = await original(s, lead.list, false);
    const answer = await original(s, lead.answer, false);
    if (!list || !answer || !precedes(list, selection) || !precedes(selection, answer)) return null;
    const numbers = selection.text.trim().split(/\r?\n/, 1)[0];
    if (!/^\d+(?:\s*,\s*\d+)*$/.test(numbers)) return null;
    const picks = numbers.split(/\s*,\s*/);
    if (new Set(picks).size !== picks.length || picks.some(n =>
      list.text.split(/\r?\n/).filter(l => l.startsWith(n + '. ')).length !== 1)) return null;
    const blocks = answer.text.split(/\r?\n[ \t]*\r?\n/).filter(b => /^\*{0,2}Your (?:\w+ )?picks\b/i.test(b));
    if (blocks.length !== 1 || blocks[0].split(/\r?\n/).slice(1).filter(l => l === lead.linkedLine).length !== 1) return null;
    // For a replacement, first prove the displaced line was among the original picks.
    const old = lead.correctionAnswer ? /\/(\d+)\)/.exec(lead.linkedLine)?.[1] : null;
    const label = topicLabel(lead.linkedLine, old ? 'telegram:' + old : key, s.group);
    if (!label) return null;
    mappedTo = label;
    Object.assign(evidence, { list, answer, linkedLine: lead.linkedLine });
  } else {
    // A direct choice must itself identify the project. A name typed by an agent cannot supply it.
    const link = 'https://t.me/c/' + s.group + '/' + key.slice(9);
    if (!selection.text.split(/[\s()]+/u).includes(link)) return null;
    mappedTo = link;
  }
  if (lead.correction !== undefined) {
    const correction = await original(s, lead.correction, true);
    if (!correction || !precedes(evidence.answer ?? selection, correction)) return null;
    evidence.correction = correction;
  }
  if (lead.correctionAnswer !== undefined || lead.replacementLine !== undefined) {
    if (!evidence.correction || !evidence.answer || !evidence.linkedLine ||
        !lead.correctionAnswer || typeof lead.replacementLine !== 'string' ||
        topicLabel(evidence.linkedLine, key, s.group)) return null;
    const reply = await original(s, lead.correctionAnswer, false);
    if (!reply || !precedes(evidence.correction, reply) ||
        reply.text.split(/\r?\n/).filter(line => line === lead.replacementLine).length !== 1) return null;
    const links = reply.text.match(/\[[^\]\r\n]+\]\(https:\/\/t\.me\/c\/\d+\/\d+\)/g);
    if (!links || links.length !== 1 || !lead.replacementLine.includes(links[0])) return null;
    const replacement = topicLabel(links[0], key, s.group);
    if (!replacement) return null;
    evidence.correctionAnswer = reply;
    evidence.replacementLine = lead.replacementLine;
    mappedTo = replacement;
  }
  const words = await s.since(selection.at);
  if (!words || words.some(w => !Number.isFinite(Date.parse(w.at)))) return null;
  const id = (m: Message) => 'telegram:' + m.ref.conversation + '/' + m.ref.message;
  if (![selection, ...(evidence.correction ? [evidence.correction] : [])].every(m =>
    words.some(w => w.id === id(m) && w.at === m.at && w.text === m.text))) return null;
  evidence.later = words.filter(w => w.at >= selection.at && w.id !== id(selection));
  const snapshot = JSON.stringify(words);
  if (!await s.understands(evidence)) return null;
  // During a slow reading the owner may have changed their mind.
  if (JSON.stringify(await s.since(selection.at)) !== snapshot) return null;
  return { chosenAt: evidence.correctionAnswer ? evidence.correction!.at : selection.at, choice: selection.text, mappedTo,
    ...(evidence.correction ? { correction: evidence.correction.text } : {}),
    ...(evidence.goal ? { goal: evidence.goal.text } : {}), proposedChecks: lead.proposedChecks };
}
