import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { claudePasteFixture } from '../helpers/claudePasteSubmit.js';
import { SessionManager } from '../../src/core/SessionManager.js';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

it('submits a paste committed 750 ms after paste-end on its first Enter', async () => {
  const f = claudePasteFixture({ commitMs: 750 });
  try {
    const text = 'first message in a private fixture\nsecond line';
    expect(f.manager.injectMessage(f.session.name, text)).toBe(true);
    // The submit Enter is an awaited timer after paste-end (CMT-2537).
    await vi.advanceTimersByTimeAsync(1000);
    expect(f.submitted).toEqual([text]);
    expect(f.keys).toEqual(['Enter']);
  } finally { f.cleanup(); }
});

it('leaves an answered first message in history without pressing recovery keys or reporting a failure', async () => {
  const f = claudePasteFixture();
  try {
    const text = 'The first message is already answered before the first check.\nDetails';
    expect(f.manager.injectMessage(f.session.name, text)).toBe(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(f.submitted).toEqual([text]);
    expect(f.keys).toEqual(['Enter']);
    expect(f.report).not.toHaveBeenCalled();
  } finally { f.cleanup(); }
});

it.each([
  'First line\nThe rest identifies this particular draft.',
  'First line\n\nSecond paragraph after an empty row.',
  'First line\n⏺ A quoted role glyph in the actual paste.',
])('recovers one dropped Enter for a multiline draft %j', async (text) => {
  const f = claudePasteFixture({ dropFirstEnter: true });
  try {
    expect(f.manager.injectMessage(f.session.name, text)).toBe(true);
    await vi.advanceTimersByTimeAsync(1000);
    expect(f.submitted).toEqual([]);
    await vi.advanceTimersByTimeAsync(500);
    expect(f.submitted).toEqual([text]);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(f.keys).toEqual(['Enter', 'Enter']);
    expect(f.report).toHaveBeenCalledTimes(1);
    expect(f.report).toHaveBeenCalledWith(expect.objectContaining({ feature: 'SessionManager.verifyInjection' }));
  } finally { f.cleanup(); }
});

it.each([
  ['a completed answer before the next composer is drawn', (text: string) => '❯ ' + text + '\n⏺ Already answered.'],
  ['an indented prompt glyph quoted by a different draft', (text: string) =>
    '────────────────────────\n❯ Another draft\n  ❯ ' + text + '\n────────────────────────'],
  ['a different two-line draft quoting the old marker', (text: string) =>
    '❯ ' + text + '\n⏺ Answered.\n────────────────────────\n❯ Another draft\n  ' + text + '\n────────────────────────'],
] as const)('sends no recovery key for %s', async (_case, frame) => {
  const f = claudePasteFixture();
  try {
    const text = 'Please check the answer to the original question.';
    vi.spyOn(f.manager, 'captureOutput').mockReturnValue(frame(text));
    expect(f.manager.injectMessage(f.session.name, text)).toBe(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(f.keys).toEqual(['Enter']);
    expect(f.report).not.toHaveBeenCalled();
  } finally { f.cleanup(); }
});

it.each([
  ['claude-code', 'literal single line', [], ['Enter']],
  ['claude-code', 'a tab\tinside a paste', [1000], ['Enter']],
  ['unknown', 'legacy\nfallback', [500], ['Enter']],
  ['codex-cli', 'other\nframework', [1500, 300], ['Enter', 'Enter']],
] as const)('preserves the submit sequence for %s with %j', async (framework, text, sleeps, keys) => {
  const f = claudePasteFixture({ framework });
  try {
    expect(f.manager.injectMessage(f.session.name, text)).toBe(true);
    // Stop before the verifier's first check (500 ms after the last submit key).
    await vi.advanceTimersByTimeAsync(1800);
    expect(f.sleeps).toEqual(sleeps);
    expect(f.keys).toEqual(keys);
  } finally { f.cleanup(); }
});

it('leaves a busy draft alone and abandons recovery if the session rotates before the next rung', async () => {
  const f = claudePasteFixture({ dropFirstEnter: true });
  try {
    const text = 'private busy draft awaiting its turn';
    // A single-line message is typed and submitted at once, with no settle wait.
    expect(f.manager.injectMessage(f.session.name, text)).toBe(true);
    const capture = vi.spyOn(f.manager, 'captureOutput').mockReturnValue('❯ ' + text + '\n  esc to interrupt');
    await vi.advanceTimersByTimeAsync(500);
    expect(f.keys).toEqual(['Enter']);
    capture.mockRestore();
    f.project.state.saveSession({ ...f.session, claudeSessionId: 'replacement-incarnation' });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(f.submitted).toEqual([]);
    expect(f.keys).toEqual(['Enter']);
    expect(f.report).not.toHaveBeenCalled();
  } finally { f.cleanup(); }
});

// Ops regression (e5abec18): the marker has its leading banner/rule noise stripped, so the
// Claude composer must be compared after the same strip.
const BANNER_TEXT = '━'.repeat(56) + '\n[agent-message] from: echo/echo-increasing-throughput';
const DASH_TEXT = '- please submit this draft';
const RULE = '────────────────────────';
const composer = (text: string) => ('❯ ' + text.replaceAll('\n', '\n  ')).replace(/ +$/gm, '');
const answeredHistory = '❯ An earlier question that was already answered.\n⏺ The earlier answer.';

it.each([
  ['(a) a banner line, then the agent-message header', BANNER_TEXT],
  ['(b) a single line starting with "- "', DASH_TEXT],
] as const)('reads %s as stuck in a visible composer under answered history', (_case, text) => {
  const f = claudePasteFixture();
  try {
    const marker = SessionManager.extractInjectionMarker(text)!;
    expect(marker).not.toBeNull();
    const pane = [answeredHistory, RULE, composer(text), RULE].join('\n');
    expect(f.manager.isMarkerStuckAtPrompt(pane, marker, 'claude-code')).toBe(true);
  } finally { f.cleanup(); }
});

it.each([BANNER_TEXT, DASH_TEXT])('an answered pane with an empty composer stays not stuck for %j', (text) => {
  const f = claudePasteFixture();
  try {
    const marker = SessionManager.extractInjectionMarker(text)!;
    const pane = [composer(text), '⏺ Answered.', RULE, '❯', RULE].join('\n');
    expect(f.manager.isMarkerStuckAtPrompt(pane, marker, 'claude-code')).toBe(false);
  } finally { f.cleanup(); }
});

it.each([BANNER_TEXT, DASH_TEXT])('recovers one dropped Enter for %j', async (text) => {
  const f = claudePasteFixture({ dropFirstEnter: true });
  try {
    expect(f.manager.injectMessage(f.session.name, text)).toBe(true);
    // A paste waits 1000 ms before its Enter; a single line is submitted at once.
    if (text.includes('\n')) await vi.advanceTimersByTimeAsync(1000);
    expect(f.submitted).toEqual([]);
    await vi.advanceTimersByTimeAsync(500);
    expect(f.submitted).toEqual([text]);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(f.keys).toEqual(['Enter', 'Enter']);
  } finally { f.cleanup(); }
});

// Round-1 review findings: a bordered composer below an earlier answer falls through to
// main's generic reader, and spaces that capture-pane drops before a line break still match.
it('reads a bordered composer under an answered turn as stuck (generic reader decides)', () => {
  const f = claudePasteFixture();
  try {
    const text = 'Please check the answer to the original question.';
    const marker = SessionManager.extractInjectionMarker(text)!;
    const pane = [answeredHistory, '', '╭──────────────────────────────────────────────────────────╮',
      '│ ❯ ' + text + '      │', '╰──────────────────────────────────────────────────────────╯'].join('\n');
    expect(f.manager.isMarkerStuckAtPrompt(pane, marker, 'claude-code')).toBe(true);
  } finally { f.cleanup(); }
});

it('matches a marker whose first line ends in a space that the pane capture dropped', async () => {
  const text = 'Short line \nsecond line of the stranded message';
  const f = claudePasteFixture();
  try {
    const marker = SessionManager.extractInjectionMarker(text)!;
    expect(marker).toContain(' \n');
    const pane = [answeredHistory, RULE, composer(text), RULE].join('\n');
    expect(f.manager.isMarkerStuckAtPrompt(pane, marker, 'claude-code')).toBe(true);
  } finally { f.cleanup(); }
  const g = claudePasteFixture({ dropFirstEnter: true });
  try {
    expect(g.manager.injectMessage(g.session.name, text)).toBe(true);
    await vi.advanceTimersByTimeAsync(1000);
    expect(g.submitted).toEqual([]);
    await vi.advanceTimersByTimeAsync(500);
    expect(g.submitted).toEqual([text]);
  } finally { g.cleanup(); }
});

// Ops second hold (64d42cb4): the marker is normalized once and used in every comparison,
// and a fallback reads only the current composer and the lines below it.
it('matches a trailing space before a blank row (normalized marker in the empty-row branch)', () => {
  const f = claudePasteFixture();
  try {
    const marker = SessionManager.extractInjectionMarker('Short line \n\nsecond line of the stranded message')!;
    const pane = ['❯ Short line', '', '  second line of the stranded message'].join('\n');
    expect(f.manager.isMarkerStuckAtPrompt(pane, marker, 'claude-code')).toBe(true);
  } finally { f.cleanup(); }
});

it.each([
  ['a banner-only composer', '❯ ━━━━━'],
  ['an empty bordered composer', '│ ❯       │'],
] as const)('a fallback for %s never reads the old echo above the answer', (_case, composerLine) => {
  const f = claudePasteFixture();
  try {
    const marker = 'Please review the draft now';
    const pane = ['❯ Please review the draft now', '⏺ Answered.', RULE, composerLine, RULE].join('\n');
    expect(f.manager.isMarkerStuckAtPrompt(pane, marker, 'claude-code')).toBe(false);
  } finally { f.cleanup(); }
});

// Ops cases 4f6a1908: the identical old marker sits in history directly above the answer,
// with no blank line between the old echo, the answer and the current composer.
const OLD_TEXT = 'Please review the stranded draft now and reply';
const BOX_TOP = '╭──────────────────────────────────────────╮';
const BOX_BOTTOM = '╰──────────────────────────────────────────╯';
it.each([
  ['(n1) an empty bordered composer', [BOX_TOP, '│ ❯       │', BOX_BOTTOM]],
  ['(n2) a bordered composer holding a different draft', [BOX_TOP, '│ ❯ A different draft entirely │', BOX_BOTTOM]],
  ['(n3) an unbordered composer holding a different draft', [RULE, '❯ A different draft entirely', RULE]],
] as const)('%s under the old echo is not stuck and gets zero extra Enter', async (_case, composerRows) => {
  const f = claudePasteFixture();
  try {
    const marker = SessionManager.extractInjectionMarker(OLD_TEXT)!;
    const frame = [composer(OLD_TEXT), '⏺ Answered.', ...composerRows].join('\n');
    expect(f.manager.isMarkerStuckAtPrompt(frame, marker, 'claude-code')).toBe(false);
    vi.spyOn(f.manager, 'captureOutput').mockReturnValue(frame);
    expect(f.manager.injectMessage(f.session.name, OLD_TEXT)).toBe(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(f.keys).toEqual(['Enter']);
    expect(f.report).not.toHaveBeenCalled();
  } finally { f.cleanup(); }
});

it('(p1) a banner, a blank line, then the matching text is stuck and recovered with exactly one extra Enter', async () => {
  const text = '━'.repeat(40) + '\n\n' + OLD_TEXT;
  const f = claudePasteFixture({ dropFirstEnter: true });
  try {
    const marker = SessionManager.extractInjectionMarker(text)!;
    expect(f.manager.isMarkerStuckAtPrompt([answeredHistory, RULE, composer(text), RULE].join('\n'), marker, 'claude-code')).toBe(true);
    expect(f.manager.injectMessage(f.session.name, text)).toBe(true);
    await vi.advanceTimersByTimeAsync(1000);
    expect(f.submitted).toEqual([]);
    await vi.advanceTimersByTimeAsync(500);
    expect(f.submitted).toEqual([text]);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(f.keys).toEqual(['Enter', 'Enter']);
  } finally { f.cleanup(); }
});
