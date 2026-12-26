import { FRAMEWORK_DISPLAY_NAMES } from './frameworkFacts.js';
import { KNOWN_MODEL_IDS } from './ModelTierEscalation.js';
import { isExactProfileApproval } from './ProfileProposalRequests.js';
import type { ValidatedProfilePatch } from './topicProfileValidation.js';
import { checkCitation, type CitationDeps, type LogRowLike } from './topicCreationProvenance.js';

type Row = LogRowLike & { provenance?: string };
const plain = (text: string) => text.trim().toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ');
const title = (text: string) => plain(text).replace(/^[\p{Extended_Pictographic}\uFE0F\u200D ]+/u, '');

// Compare complete instructions. A mention in a question, a condition, or a second
// destination must never grant permission to write. Inputs have already passed
// renderProposalEcho, including validation against the destination framework.
function settings(patch: ValidatedProfilePatch): string[] {
  if (Object.values(patch).some(v => typeof v !== 'string')) return [];
  const engine = patch.framework && plain(FRAMEWORK_DISPLAY_NAMES[patch.framework]);
  const choices: string[] = [];
  if (patch.model) {
    const id = plain(patch.model);
    const models = new Set([id, id.replace(/-/g, ' '), id.replace(/-([a-z]+)$/, ' $1')]);
    for (const model of models) {
      if (!engine || (patch.framework && KNOWN_MODEL_IDS[patch.framework].includes(patch.model)
          && Object.values(KNOWN_MODEL_IDS).filter(ids => ids.includes(patch.model!)).length === 1)) choices.push(model);
      if (engine) choices.push(engine + ' ' + model);
    }
  } else if (engine) choices.push(engine);
  const rest = [patch.modelTier && 'tier ' + patch.modelTier, patch.thinkingMode && 'thinking ' + patch.thinkingMode,
    patch.effort && 'effort ' + patch.effort].filter(Boolean).join(' and ');
  if (!rest) return choices;
  return choices.length ? choices.map(c => c + ' with ' + rest) : [rest];
}

export function matchesProfileRequest(text: string, recommendation: string | null, target: number,
  names: Array<[number, string]>, patch: ValidatedProfilePatch): boolean {
  const name = title(names.find(([id]) => id === target)?.[1] ?? '');
  const labels = ['topic ' + target, 'conversation ' + target];
  if (name && !/^(topic|conversation) \d+$/.test(name) && names.filter(([, n]) => title(n) === name).length === 1) {
    labels.push(name);
  }
  const words = plain(text).replace(/[.!]$/, '');
  // History does not establish the native reply target. Ordinary Yes remains
  // exclusively with the receipt-bound proposal handler.
  if (isExactProfileApproval(words)) return false;
  const accepts = /^(?:yes,? )?(?:let's |please )?(?:please )?do (?:as|what) you recommend$/.test(words);
  if (accepts && !recommendation) return false;
  const request = accepts ? plain(recommendation!) : words.replace(/^please /, '');
  const values = settings(patch);
  for (const label of labels) for (const value of values) {
    const order = ['switch ' + label + ' to ' + value, 'set ' + label + ' to ' + value,
      'use ' + value + ' for ' + label, 'use ' + value + ' in ' + label];
    if (!accepts && order.includes(request)) return true;
    if (!accepts || !request.startsWith('i recommend ')) continue;
    const advice = request.slice('i recommend '.length).replace(/[.!]$/, '');
    const action = advice.replace(/^switching /, 'switch ').replace(/^setting /, 'set ').replace(/^using /, 'use ');
    if (order.includes(action)) return true;
    const dedicated = /^delegating (?:the work|this project|(?:day-to-day )?(?:planning|coordination|orchestration)) to a dedicated (.+) topic running (.+)$/u.exec(advice);
    if (dedicated && title(dedicated[1]) === label && dedicated[2].replace(/ in persistent mode$/, '') === value) return true;
  }
  return false;
}

export function readProfileRequest(input: {
  ref: { topicId: number; messageId: number }; target: number; patch: ValidatedProfilePatch;
  citation: CitationDeps; history: Row[]; names: Array<[number, string]>; fresh: (at: number) => boolean;
}) {
  const { ref, citation, history, fresh } = input;
  const original = checkCitation(ref, { ...citation, findMessage(topic, id, since) {
    const found = citation.findMessage(topic, id, since);
    return found.entry?.topicId === topic && found.entry.messageId === id ? found : { entry: null };
  } });
  if (!original.ok || !fresh(Date.parse(original.cited.at))) return null;
  const index = history.findIndex(r => r.topicId === ref.topicId && r.messageId === ref.messageId);
  const row = history[index];
  if (!row || !row.fromUser || row.text !== original.text || Date.parse(row.timestamp) !== Date.parse(original.cited.at)
      || history.slice(index + 1).some(r => r.fromUser)) return null;
  const prior = history[index - 1];
  const recommendation = prior && prior.topicId === ref.topicId && prior.messageId < ref.messageId
    && prior.fromUser === false && prior.provenance === 'agent' && !prior.rowOrigin && !prior.teamPhone && !prior.forwarded
    && Date.parse(prior.timestamp) <= Date.parse(row.timestamp) && fresh(Date.parse(prior.timestamp)) ? prior : null;
  if (!matchesProfileRequest(original.text, recommendation?.text ?? null, input.target, input.names, input.patch)) return null;
  return { ...original.cited, text: original.text, recommendation: recommendation?.messageId, advice: recommendation?.text };
}
