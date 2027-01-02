/**
 * judgedInputCapture — what a model check was shown and what it answered, for grading later.
 *
 * Kept only on a development agent, under the switch the outgoing-message check already has
 * (`toneGate.replayInput.enabled`), and only in the machine-local `_contentFull` part of the local
 * decision log: never served, never copied to another machine, gone with the log's own clean-up or as soon
 * as a conversation is deleted (`JudgmentProvenanceLog.clearJudgedText`, which reads the time of the copy).
 * Everything is masked before it is handed on. When that fails, the private part stays out and the
 * decision goes on unchanged; `captureVersion` says so, without any text.
 */
import { CONTENT_FULL_KEY } from './JudgmentProvenanceLog.js';
import { scrubToneGatePromptPartText } from './MessagingToneGate.js';

export const JUDGED_INPUT_VERSION = 'judged-input-v1';

/** Off until the server wires the switch, so a program without a server keeps nothing. */
let enabled: () => boolean = () => false;
export function setJudgedInputCapture(read: () => boolean): void {
  enabled = read;
}

/** Spread into a decision's provenance context. `{}` when the switch is off. */
export function judgedInput(input: Record<string, string>): Record<string, unknown> {
  try {
    if (!enabled()) return {};
    const masked = Object.fromEntries(Object.entries(input).map(([part, text]) => [part, scrubToneGatePromptPartText(text)]));
    return { captureVersion: JUDGED_INPUT_VERSION, [CONTENT_FULL_KEY]: { judged: { at: Date.now(), input: masked } } };
  } catch {
    // @silent-fallback-ok — the copy is for grading only: it stays out, and the check runs as always
    return { captureVersion: 'capture-failed' };
  }
}

const judgedOf = (context: Record<string, unknown> | undefined): Record<string, unknown> | undefined =>
  (context?.[CONTENT_FULL_KEY] as { judged?: Record<string, unknown> } | undefined)?.judged;

/** Whether this decision keeps its input, so that its whole answer belongs beside it. */
export function keepsJudgedInput(context: Record<string, unknown> | undefined): boolean {
  return judgedOf(context) !== undefined;
}

/** The context with the masked answer beside the input, or without both when the answer cannot be masked. */
export function withJudgedAnswer(context: Record<string, unknown>, answer: string | undefined, accountId?: string): Record<string, unknown> {
  const judged = judgedOf(context);
  if (!judged || answer === undefined) return context;
  try {
    const masked = {
      ...judged,
      answer: scrubToneGatePromptPartText(answer),
      ...(accountId ? { accountId: scrubToneGatePromptPartText(accountId) } : {}),
    };
    return { ...context, [CONTENT_FULL_KEY]: { judged: masked } };
  } catch {
    // @silent-fallback-ok — an input without its answer cannot be graded, and an unmasked answer is never kept
    const { [CONTENT_FULL_KEY]: _private, ...rest } = context;
    return { ...rest, captureVersion: 'capture-failed' };
  }
}
