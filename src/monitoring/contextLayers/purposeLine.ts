/**
 * What a conversation is for, as one line for its standing packet.
 *
 * First the purpose the operator approved (the project registry). Otherwise a sentence of the operator's own that an
 * agent chose, named as chosen and not approved, and only while it stands in the operator's own message. Otherwise
 * nothing: the first message of a conversation is often a greeting or a go-ahead, so no rule guesses from it.
 *
 * `state/purpose-sentences.json` holds the chosen ones, one for a conversation:
 * [{ "topicId": 12, "messageTopicId": 7, "messageId": 345, "words": "..." }]
 * The file is read anew each time, so a row taken out counts at once. Nothing here writes the approved purpose.
 */
import type { ProjectAnchorLookup } from '../../core/ProjectAnchorRegistry.js';

export interface PurposeSources {
  stateDir: string;
  approved?: (conversationKey: string) => ProjectAnchorLookup;
  /** One message, only when it is the operator's own. */
  operatorMessage: (topicId: number, messageId: number) => { text: string; timestamp: string } | null;
  timezone?: string;
}

/** Longer words are refused, never cut: a cut sentence may say something else. */
export const PURPOSE_WORDS_MAX_CHARS = 400;
/** An approved purpose is the operator's whatever its length; past this the line says where the rest stands. */
export const PURPOSE_APPROVED_MAX_CHARS = 1_000;

/** Not built yet: nothing is shown. */
export function purposeLine(_topicId: number, _s: PurposeSources): { line: string } | { problem: string } | null {
  return null;
}
