/**
 * Shared fixtures for the fold's three model calls (audit, probe questions, grading), so a test can
 * drive every call site with inputs their prompt builders accept. Shapes copied from the fold's own
 * unit tests (fold-probe.test.ts, fold-grade.test.ts, fold-audit.test.ts).
 */
import type { SpanEntry } from '../../src/monitoring/contextLayers/spanSampler.js';
import { HANDOFF_SCHEMA, type Handoff } from '../../src/monitoring/foldHandoff.js';
import { selectProbeMaterial, type ProbeItems, type FoldedSpan, type ProbeMaterial, type ProbeQuestion } from '../../src/monitoring/foldProbe.js';
import type { GradeInput } from '../../src/monitoring/foldGrade.js';

const entry = (id: string, text: string, o: Partial<SpanEntry> = {}): SpanEntry => ({ entryId: id, kind: 'agent-prose', text, messageIds: [], isError: false, hasFilePath: false, timestamp: null, toolName: null, ...o });

export function foldSpans(n = 60): FoldedSpan[] {
  const a: SpanEntry[] = []; const b: SpanEntry[] = [];
  for (let i = 0; i < n; i++) (i < n / 2 ? a : b).push(entry(`e${i}`, `entry ${i} ${'x'.repeat(240)}`, i === 3 ? { kind: 'user-message', messageIds: [3], text: 'Never cut an operator quote.' } : i % 4 === 0 ? { kind: 'tool-use' } : {}));
  return [{ index: 0, outcome: 'Built the store.', entries: a }, { index: 1, outcome: 'Wired the hook.', entries: b }];
}

export const foldItems: ProbeItems = {
  ledger: [{ key: 'dc-r1', type: 'decision', text: 'Never cut an operator quote.' }],
  stillNeeded: ['the 6,000-character delivered ceiling'],
  openThreads: ['wire the probe answerer'],
  nextStep: 'Open the PR.',
  finished: [{ index: 0, outcome: 'Built the store.' }, { index: 1, outcome: 'Wired the hook.' }],
};

export function foldMaterial(): ProbeMaterial {
  return selectProbeMaterial({ foldId: 'fold-1', spans: foldSpans(), floorMessageIds: [3], floorEntryIds: ['e57'], sampleChars: 6_000 });
}

export const foldHandoff: Handoff = {
  schema: HANDOFF_SCHEMA,
  finished: [{ fromMessageId: 1, toMessageId: 4, outcome: 'Built the store.', artifacts: ['PR #3043'] }, { fromMessageId: 5, toMessageId: 8, outcome: 'Wired the hook.', artifacts: [] }],
  stillNeeded: [], openThreads: ['wire the probe answerer'], nextStep: 'Open the PR.', background: 'none', decisions: [],
};

export const foldQuestion: ProbeQuestion = { id: 'f-q0', type: 'constraint', source: 'span', sourceRef: null, spanIndex: 0, sample: 'named', question: 'What must never be cut?', expected: 'An operator quote must never be cut.', referenceEntryIds: ['e3'] };

export function foldGradeInput(): GradeInput {
  return {
    question: foldQuestion,
    answer: { questionId: 'f-q0', answer: 'An operator quote.', lookups: [] },
    reference: 'Never cut an operator quote.',
    packetText: 'Summary: never cut an operator quote. The store is built. Next: open the PR.',
    itemBytes: null,
    protectedClass: false,
  };
}

/** The reply to the check before a quiz (foldGrade buildSettlePrompt): every question settled by the start of its own words, except those `not` names. */
export function settleReply(prompt: string, not: (question: string) => boolean = () => false): string {
  const questions = [...prompt.matchAll(/^Question (\S+)\n<question>\n([^]*?)\n<\/question>\n<expected>\n[^]*?\n<\/expected>\n<original-words>\n([^]*?)\n<\/original-words>/gm)]
    .map(([, id, question, words]) => (not(question) ? { id, settled: false, quotes: [] } : { id, settled: true, quotes: [words.slice(0, 60)] }));
  return JSON.stringify({ questions });
}

/** A probe answer the validator accepts for `foldItems` + `foldMaterial()` (one per floor item and span). */
export const PROBE_ANSWER = JSON.stringify({
  questions: [
    { type: 'constraint', source: 'ledger', sourceRef: 'dc-r1', spanIndex: 0, question: 'What must never be cut?', expected: 'An operator quote.', referenceEntryIds: ['e3'] },
    { type: 'detail', source: 'still-needed', sourceRef: '0', spanIndex: null, question: 'What ceiling is still needed?', expected: 'The 6,000-character delivered ceiling.', referenceEntryIds: [] },
    { type: 'detail', source: 'open-thread', sourceRef: '0', spanIndex: null, question: 'What thread is open?', expected: 'Wire the probe answerer.', referenceEntryIds: [] },
    { type: 'detail', source: 'next-step', sourceRef: null, spanIndex: null, question: 'What is the next step?', expected: 'Open the PR.', referenceEntryIds: [] },
    { type: 'outcome', source: 'span', sourceRef: null, spanIndex: 0, question: 'What was built in span 0?', expected: 'The store.', referenceEntryIds: ['e3'] },
    { type: 'outcome', source: 'span', sourceRef: null, spanIndex: 1, question: 'What was wired in span 1?', expected: 'The hook.', referenceEntryIds: ['e57'] },
  ],
});
