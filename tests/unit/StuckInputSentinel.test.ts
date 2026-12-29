/**
 * Behavior tests for StuckInputSentinel — the persistent recovery loop that
 * complements verifyInjection (PR #159) by surviving server restarts.
 *
 * The in-process verifyInjection schedule (500/1500/3500/6500ms) dies when
 * the server process dies. These tests prove the sentinel is decoupled from
 * the injection moment: it observes a stuck prompt purely from pane
 * captures, holds state in memory across ticks, and fires escalating
 * recovery actions after the prompt persists past minTicksBeforeFire.
 *
 * Mocks: SessionManager is stubbed; fireStuckInputRecovery is a vi.fn() so
 * we can count calls and assert escalation order. We do NOT mock the file
 * system — the events log is gated with `noPersist: true` to keep tests
 * disk-free.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { StuckInputSentinel } from '../../src/core/StuckInputSentinel.js';
import os from 'node:os';

type StubManager = {
  listRunningSessions: ReturnType<typeof vi.fn>;
  tmuxSessionExists: ReturnType<typeof vi.fn>;
  captureOutput: ReturnType<typeof vi.fn>;
  captureOutputAnsi: ReturnType<typeof vi.fn>;
  fireStuckInputRecovery: ReturnType<typeof vi.fn>;
  getStrandedDraftMarker: ReturnType<typeof vi.fn>;
  clearStrandedDraftMarker: ReturnType<typeof vi.fn>;
  strandedDraftMarkerSessions: ReturnType<typeof vi.fn>;
  isMarkerStuckAtPrompt: ReturnType<typeof vi.fn>;
};

/**
 * @param panes per-session pane content (string or thunk).
 * @param markers per-session stranded-draft marker record. When a session has a
 *   codex marker, the sentinel uses MARKER-based detection (isMarkerStuckAtPrompt
 *   over the pane) instead of the generic `❯`-prompt reader.
 * @param ansiPanes per-session ANSI (`capture-pane -e`) frames for the F2
 *   ghost-text gate. Defaults to the plain pane — a frame with no SGR codes
 *   renders nothing dim, so the gate classifies the text as 'real' and the
 *   legacy recovery behavior is preserved.
 */
function buildStubManager(
  panes: Record<string, string | (() => string)>,
  markers: Record<string, { marker: string; framework: string }> = {},
  ansiPanes: Record<string, string | (() => string)> = {},
): StubManager {
  const liveMarkers = new Map(Object.entries(markers).map(([k, v]) => [k, { ...v, injectedAt: 0 }]));
  return {
    listRunningSessions: vi.fn(() => Object.keys(panes).map(name => ({ tmuxSession: name }))),
    tmuxSessionExists: vi.fn((name: string) => name in panes),
    captureOutput: vi.fn((name: string) => {
      const p = panes[name];
      return typeof p === 'function' ? p() : p;
    }),
    captureOutputAnsi: vi.fn((name: string) => {
      const a = ansiPanes[name] ?? panes[name];
      return typeof a === 'function' ? a() : a;
    }),
    fireStuckInputRecovery: vi.fn().mockReturnValue({ status: 'attempted' }),
    getStrandedDraftMarker: vi.fn((name: string) => liveMarkers.get(name)),
    clearStrandedDraftMarker: vi.fn((name: string) => { liveMarkers.delete(name); }),
    strandedDraftMarkerSessions: vi.fn(() => [...liveMarkers.keys()]),
    // Real codex-aware semantics: the marker is "stuck" iff it appears on a line
    // bearing a prompt char (`❯` or `›`) in the captured pane.
    isMarkerStuckAtPrompt: vi.fn((pane: string, marker: string) =>
      pane.split('\n').some(l => (l.includes('❯') || l.includes('›')) && l.includes(marker)),
    ),
  };
}

function buildSentinel(manager: StubManager, opts: Partial<ConstructorParameters<typeof StuckInputSentinel>[1]> = {}) {
  return new StuckInputSentinel(manager as any, {
    stateDir: os.tmpdir(),
    noPersist: true,
    minTicksBeforeFire: 2,
    maxAttempts: 4,
    ...opts,
  });
}

const STUCK_PANE_IDLE = [
  '────────────────────────────────────────',
  '❯ [telegram:7195] hello there friend',
  '────────────────────────────────────────',
  '  ⏵⏵ bypass permissions on (shift+tab to cycle)',
].join('\n');

const STUCK_PANE_DIFFERENT_TEXT = [
  '────────────────────────────────────────',
  '❯ [telegram:7195] a completely different message',
  '────────────────────────────────────────',
  '  ⏵⏵ bypass permissions on (shift+tab to cycle)',
].join('\n');

const WORKING_PANE = [
  '✻ Brewed for 14m 11s',
  '────────────────────────────────────────',
  '❯ [telegram:7195] hello there friend',
  '────────────────────────────────────────',
  '  ⏵⏵ bypass permissions on · esc to interrupt · ctrl+t to hide tasks',
].join('\n');

const EMPTY_PROMPT_PANE = [
  '────────────────────────────────────────',
  '❯ ',
  '────────────────────────────────────────',
  '  ⏵⏵ bypass permissions on (shift+tab to cycle)',
].join('\n');

describe('StuckInputSentinel — extractPromptText', () => {
  const sentinel = buildSentinel(buildStubManager({}));

  it('returns the text after ❯ on the prompt line', () => {
    expect(sentinel.extractPromptText(STUCK_PANE_IDLE)).toBe('[telegram:7195] hello there friend');
  });

  it('returns null when the prompt is empty', () => {
    expect(sentinel.extractPromptText(EMPTY_PROMPT_PANE)).toBeNull();
  });

  it('returns null when there is no ❯ in the pane', () => {
    expect(sentinel.extractPromptText('just some text\nno prompt here\n')).toBeNull();
  });

  it('returns the wrapped line when prompt line is empty but next is content', () => {
    const wrapped = ['❯ ', 'wrapped content here', '──────'].join('\n');
    expect(sentinel.extractPromptText(wrapped)).toBe('wrapped content here');
  });

  it('does not return the box-border separator as wrapped content', () => {
    const wrapped = ['❯ ', '────────────────', '  ⏵⏵ bypass'].join('\n');
    expect(sentinel.extractPromptText(wrapped)).toBeNull();
  });
});

describe('StuckInputSentinel — isPaneActivelyWorking', () => {
  const sentinel = buildSentinel(buildStubManager({}));

  it('flags panes with "esc to interrupt" as working', () => {
    expect(sentinel.isPaneActivelyWorking(WORKING_PANE)).toBe(true);
  });

  it('flags panes with "ctrl+t to hide tasks" as working', () => {
    const multiTask = ['❯ hello', '  ⏵⏵ bypass · ctrl+t to hide tasks'].join('\n');
    expect(sentinel.isPaneActivelyWorking(multiTask)).toBe(true);
  });

  it('does NOT flag the idle pane as working', () => {
    expect(sentinel.isPaneActivelyWorking(STUCK_PANE_IDLE)).toBe(false);
  });

  it('does NOT flag a stale "Brewed for…" past-tense marker as working — live reproduction case', () => {
    // Past-tense churn markers stick around in the pane after the agent finishes
    // its turn. The footer activity hints ("esc to interrupt", "ctrl+t to hide
    // tasks") are the precise tell for "actually working." Live repro: 2026-05-11
    // echo-qalatra had a stale "✻ Brewed for 14m 11s" line above a stuck message;
    // the sentinel MUST treat this as idle and proceed to recovery.
    const stale = ['✻ Brewed for 14m 11s', '────────', '❯ hello', '  ⏵⏵ bypass permissions on (shift+tab to cycle)'].join('\n');
    expect(sentinel.isPaneActivelyWorking(stale)).toBe(false);
  });

  it('does NOT flag a "✶ Running…" line in isolation as working when no footer hint is present', () => {
    // Belt-and-suspenders: even if a present-tense spinner line is in the pane,
    // we rely on the footer for the working signal. (If Claude Code is actually
    // working, the footer will say "esc to interrupt".)
    const presentTenseNoFooter = ['✶ Running Phase 1a checks', '❯ hello'].join('\n');
    expect(sentinel.isPaneActivelyWorking(presentTenseNoFooter)).toBe(false);
  });
});

describe('StuckInputSentinel — tick lifecycle', () => {
  beforeEach(() => {
    // No fake timers — we drive ticks manually via .tick().
  });

  it('does not synchronously probe idle Codex sessions without a tracked draft', () => {
    const mgr = buildStubManager({ 'echo-codex': EMPTY_PROMPT_PANE });
    mgr.listRunningSessions.mockReturnValue([
      { tmuxSession: 'echo-codex', framework: 'codex-cli' },
    ]);
    const sentinel = buildSentinel(mgr);

    sentinel.tick();

    expect(mgr.tmuxSessionExists).not.toHaveBeenCalled();
    expect(mgr.captureOutput).not.toHaveBeenCalled();
    expect(mgr.fireStuckInputRecovery).not.toHaveBeenCalled();
  });

  it('starts tmux once for a session whose pane it could read', () => {
    const mgr = buildStubManager({ 'echo-A': EMPTY_PROMPT_PANE });
    buildSentinel(mgr).tick();

    expect(mgr.captureOutput).toHaveBeenCalledTimes(1);
    expect(mgr.tmuxSessionExists).not.toHaveBeenCalled();
  });

  it('forgets a session that is gone, and keeps one whose pane could not be read', () => {
    for (const [there, kept] of [[false, false], [true, true]]) {
      const mgr = buildStubManager({ 'echo-A': STUCK_PANE_IDLE });
      const sentinel = buildSentinel(mgr);
      sentinel.tick();
      mgr.captureOutput.mockReturnValue(null);
      mgr.tmuxSessionExists.mockReturnValue(there);
      sentinel.tick();

      expect(sentinel.getRecordForTest('echo-A') !== undefined).toBe(kept);
      expect(mgr.clearStrandedDraftMarker.mock.calls.length > 0).toBe(!there);
    }
  });

  it('does NOT fire on the first observation of stuck text', () => {
    const mgr = buildStubManager({ 'echo-A': STUCK_PANE_IDLE });
    const sentinel = buildSentinel(mgr);

    sentinel.tick();

    expect(mgr.fireStuckInputRecovery).not.toHaveBeenCalled();
    const rec = sentinel.getRecordForTest('echo-A');
    expect(rec?.consecutiveTicks).toBe(1);
    expect(rec?.attempts).toBe(0);
  });

  it('fires the first recovery action on the SECOND consecutive observation (minTicksBeforeFire=2)', () => {
    const mgr = buildStubManager({ 'echo-A': STUCK_PANE_IDLE });
    const sentinel = buildSentinel(mgr);

    sentinel.tick(); // first sighting — no fire
    sentinel.tick(); // second sighting — fire attempt 0

    expect(mgr.fireStuckInputRecovery).toHaveBeenCalledTimes(1);
    expect(mgr.fireStuckInputRecovery).toHaveBeenCalledWith('echo-A', 0);
    expect(sentinel.getRecordForTest('echo-A')?.attempts).toBe(1);
  });

  it('does not consume a rung when the durable recovery primitive refuses', () => {
    const mgr = buildStubManager({ 'echo-A': STUCK_PANE_IDLE });
    mgr.fireStuckInputRecovery.mockReturnValue({ status: 'refused', reason: 'attempt-arm-refused' });
    const sentinel = buildSentinel(mgr);

    sentinel.tick();
    sentinel.tick();
    sentinel.tick();

    expect(mgr.fireStuckInputRecovery).toHaveBeenCalledTimes(2);
    expect(mgr.fireStuckInputRecovery.mock.calls.map(c => c[1])).toEqual([0, 0]);
    expect(sentinel.getRecordForTest('echo-A')?.attempts).toBe(0);
  });

  it('escalates across ticks: Enter (0) → Enter (1) → C-m (2) → Enter-sleep-Enter (3)', () => {
    const mgr = buildStubManager({ 'echo-A': STUCK_PANE_IDLE });
    const sentinel = buildSentinel(mgr);

    sentinel.tick(); // tick 1 — observation, no fire
    sentinel.tick(); // tick 2 — fire attempt 0
    sentinel.tick(); // tick 3 — fire attempt 1
    sentinel.tick(); // tick 4 — fire attempt 2
    sentinel.tick(); // tick 5 — fire attempt 3

    expect(mgr.fireStuckInputRecovery).toHaveBeenCalledTimes(4);
    expect(mgr.fireStuckInputRecovery.mock.calls.map(c => c[1])).toEqual([0, 1, 2, 3]);
  });

  it('stops firing after maxAttempts even if the pane remains stuck', () => {
    const mgr = buildStubManager({ 'echo-A': STUCK_PANE_IDLE });
    const sentinel = buildSentinel(mgr);

    for (let i = 0; i < 10; i++) sentinel.tick();

    expect(mgr.fireStuckInputRecovery).toHaveBeenCalledTimes(4);
    expect(sentinel.getRecordForTest('echo-A')?.exhausted).toBe(true);
  });

  it('refuses to fire while the pane shows Claude Code is actively working', () => {
    const mgr = buildStubManager({ 'echo-A': WORKING_PANE });
    const sentinel = buildSentinel(mgr);

    for (let i = 0; i < 5; i++) sentinel.tick();

    expect(mgr.fireStuckInputRecovery).not.toHaveBeenCalled();
    expect(sentinel.getRecordForTest('echo-A')).toBeUndefined();
  });

  it('resets state when the prompt text changes (new content = fresh event)', () => {
    let currentPane = STUCK_PANE_IDLE;
    const mgr = buildStubManager({ 'echo-A': () => currentPane });
    const sentinel = buildSentinel(mgr);

    sentinel.tick(); // sight A
    sentinel.tick(); // fire 0 for A
    expect(mgr.fireStuckInputRecovery).toHaveBeenCalledTimes(1);

    currentPane = STUCK_PANE_DIFFERENT_TEXT;
    sentinel.tick(); // new content → state reset, no fire

    expect(mgr.fireStuckInputRecovery).toHaveBeenCalledTimes(1);
    const rec = sentinel.getRecordForTest('echo-A');
    expect(rec?.attempts).toBe(0);
    expect(rec?.consecutiveTicks).toBe(1);

    sentinel.tick(); // second observation of new content → fire 0
    expect(mgr.fireStuckInputRecovery).toHaveBeenCalledTimes(2);
    expect(mgr.fireStuckInputRecovery.mock.calls[1]).toEqual(['echo-A', 0]);
  });

  it('drops the record when the prompt clears between ticks', () => {
    let currentPane: string = STUCK_PANE_IDLE;
    const mgr = buildStubManager({ 'echo-A': () => currentPane });
    const sentinel = buildSentinel(mgr);

    sentinel.tick();
    sentinel.tick(); // fire 0

    currentPane = EMPTY_PROMPT_PANE;
    sentinel.tick(); // prompt clear → drop record

    expect(sentinel.getRecordForTest('echo-A')).toBeUndefined();
  });

  it('garbage-collects records for sessions that disappear from listRunningSessions', () => {
    const panes: Record<string, string> = { 'echo-A': STUCK_PANE_IDLE };
    const mgr = buildStubManager(panes);
    const sentinel = buildSentinel(mgr);

    sentinel.tick();
    expect(sentinel.getRecordForTest('echo-A')).toBeDefined();

    // Session disappears (killed or completed).
    delete panes['echo-A'];
    sentinel.tick();

    expect(sentinel.getRecordForTest('echo-A')).toBeUndefined();
  });

  it('checks a repeated prompt directly before any keypress', async () => {
    vi.useFakeTimers();
    try {
      const mgr = buildStubManager({ 'echo-A': STUCK_PANE_IDLE });
      const direct = vi.fn(async () => 'already working');
      const observeScreens = vi.fn(async () => () => STUCK_PANE_IDLE);
      const sentinel = buildSentinel(Object.assign(mgr, { captureOutputAsync: direct, observeScreens }), { tickMs: 1000, minTicksBeforeFire: 2 });
      sentinel.start();
      await vi.advanceTimersByTimeAsync(1000);
      expect(direct).not.toHaveBeenCalled();
      expect(sentinel.getRecordForTest('echo-A')).toBeDefined();
      await vi.advanceTimersByTimeAsync(1000);
      expect(direct).toHaveBeenCalledTimes(1);
      expect(mgr.fireStuckInputRecovery).not.toHaveBeenCalled();
      sentinel.stop();
    } finally { vi.useRealTimers(); }
  });

  it('the timer reads panes without a blocking call, one pass at a time, and fires as a tick does', async () => {
    vi.useFakeTimers();
    try {
      const mgr = buildStubManager({ 'echo-A': STUCK_PANE_IDLE });
      let answer: (pane: string | null) => void = () => {};
      const read = vi.fn(() => new Promise<string | null>((resolve) => { answer = resolve; }));
      const sentinel = buildSentinel(Object.assign(mgr, { captureOutputAsync: read }), { tickMs: 1000, minTicksBeforeFire: 2 });
      sentinel.start();
      await vi.advanceTimersByTimeAsync(3000);
      expect(read).toHaveBeenCalledTimes(1); // the first read is still open
      answer(STUCK_PANE_IDLE);
      await vi.advanceTimersByTimeAsync(1000);
      expect(read).toHaveBeenCalledTimes(2);
      expect(mgr.fireStuckInputRecovery).not.toHaveBeenCalled();
      answer(STUCK_PANE_IDLE);
      await vi.advanceTimersByTimeAsync(0);
      expect(mgr.fireStuckInputRecovery).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(1000);
      sentinel.stop();
      answer(STUCK_PANE_IDLE); // an answer after stop fires nothing
      await vi.advanceTimersByTimeAsync(5000);
      expect(mgr.fireStuckInputRecovery).toHaveBeenCalledTimes(1);
      expect(mgr.captureOutput).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('the timer reads no pane of an idle codex session, and drops a session that is gone', async () => {
    vi.useFakeTimers();
    try {
      const panes: Record<string, string> = { 'echo-A': STUCK_PANE_IDLE, 'echo-codex': STUCK_PANE_IDLE };
      const mgr = buildStubManager(panes);
      mgr.listRunningSessions.mockImplementation(() => Object.keys(panes).map((name) => (
        { tmuxSession: name, framework: name === 'echo-codex' ? 'codex-cli' : 'claude-code' })));
      const read = vi.fn(async (name: string) => panes[name] ?? null);
      const sentinel = buildSentinel(Object.assign(mgr, { captureOutputAsync: read }), { tickMs: 1000 });
      sentinel.start();
      await vi.advanceTimersByTimeAsync(1000);
      expect(read.mock.calls.map(([name]) => name)).toEqual(['echo-A']);
      expect(mgr.captureOutput).not.toHaveBeenCalled();
      expect(sentinel.getRecordForTest('echo-A')).toBeDefined();
      delete panes['echo-A'];
      await vi.advanceTimersByTimeAsync(1000);
      expect(sentinel.getRecordForTest('echo-A')).toBeUndefined();
      sentinel.stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it('tracks multiple stuck sessions independently', () => {
    const mgr = buildStubManager({
      'echo-A': STUCK_PANE_IDLE,
      'echo-B': STUCK_PANE_DIFFERENT_TEXT,
    });
    const sentinel = buildSentinel(mgr);

    sentinel.tick();
    sentinel.tick();

    expect(mgr.fireStuckInputRecovery).toHaveBeenCalledTimes(2);
    const sessionsFired = mgr.fireStuckInputRecovery.mock.calls.map(c => c[0]).sort();
    expect(sessionsFired).toEqual(['echo-A', 'echo-B']);
  });
});

describe('StuckInputSentinel — start/stop lifecycle', () => {
  it('start() and stop() do not throw and are idempotent', () => {
    const mgr = buildStubManager({});
    const sentinel = buildSentinel(mgr, { tickMs: 10_000 });
    expect(() => sentinel.start()).not.toThrow();
    expect(() => sentinel.start()).not.toThrow(); // idempotent
    expect(() => sentinel.stop()).not.toThrow();
    expect(() => sentinel.stop()).not.toThrow(); // idempotent
  });
});

describe('StuckInputSentinel — codex stranded-draft recovery (marker-based)', () => {
  const CODEX_DRAFT = '[telegram:1052] continue running into version issues';
  const CODEX_MARKER = CODEX_DRAFT.slice(0, 40);

  // Idle codex pane with the injected message stranded as a draft at the `›` prompt.
  const CODEX_DRAFT_PANE = [
    '─ Worked for 1m 20s ────────',
    '',
    `› ${CODEX_DRAFT}`,
    '',
    '  gpt-5.5 medium · ~/Documents/Projects/instar-codey   Goal achieved (20m)',
  ].join('\n');

  // Idle codex pane with EMPTY input — codex renders a dim "Explain this codebase"
  // placeholder. Indistinguishable from real text by prompt-reading alone.
  const CODEX_EMPTY_PANE = [
    '─ Worked for 1m 20s ────────',
    '',
    '› Explain this codebase',
    '',
    '  gpt-5.5 medium · ~/Documents/Projects/instar-codey   Goal achieved (20m)',
  ].join('\n');

  // Busy codex pane — shares Claude's "esc to interrupt" footer hint.
  const CODEX_WORKING_PANE = [
    `› ${CODEX_DRAFT}`,
    '',
    '  Working (37m 24s • esc to interrupt)',
  ].join('\n');

  function codexMarkers(session: string) {
    return { [session]: { marker: CODEX_MARKER, framework: 'codex-cli' } };
  }

  it('fires Enter to submit a stranded codex draft once idle (after minTicks)', () => {
    const mgr = buildStubManager({ 'codey-A': CODEX_DRAFT_PANE }, codexMarkers('codey-A'));
    const sentinel = buildSentinel(mgr);

    sentinel.tick(); // first sighting — no fire
    sentinel.tick(); // second sighting — fire attempt 0

    expect(mgr.fireStuckInputRecovery).toHaveBeenCalledTimes(1);
    expect(mgr.fireStuckInputRecovery).toHaveBeenCalledWith('codey-A', 0);
  });

  it('does NOT fire on an EMPTY codex pane showing only the placeholder hint (placeholder immunity)', () => {
    // The marker for the real injected message is present, but it never matches
    // the "Explain this codebase" placeholder text → never seen as stuck.
    const mgr = buildStubManager({ 'codey-A': CODEX_EMPTY_PANE }, codexMarkers('codey-A'));
    const sentinel = buildSentinel(mgr);

    for (let i = 0; i < 5; i++) sentinel.tick();

    expect(mgr.fireStuckInputRecovery).not.toHaveBeenCalled();
  });

  it('refuses to fire while the codex pane is actively working', () => {
    const mgr = buildStubManager({ 'codey-A': CODEX_WORKING_PANE }, codexMarkers('codey-A'));
    const sentinel = buildSentinel(mgr);

    for (let i = 0; i < 5; i++) sentinel.tick();

    expect(mgr.fireStuckInputRecovery).not.toHaveBeenCalled();
  });

  it('clears the stranded-draft marker once the message submits (marker leaves the prompt)', () => {
    let pane = CODEX_DRAFT_PANE;
    const mgr = buildStubManager({ 'codey-A': () => pane }, codexMarkers('codey-A'));
    const sentinel = buildSentinel(mgr);

    sentinel.tick();
    sentinel.tick(); // fired attempt 0
    expect(mgr.fireStuckInputRecovery).toHaveBeenCalledTimes(1);

    // Message submitted → input now empty (placeholder). Marker no longer stuck.
    pane = CODEX_EMPTY_PANE;
    sentinel.tick();

    expect(mgr.clearStrandedDraftMarker).toHaveBeenCalledWith('codey-A');
  });

  it('GCs stranded-draft markers for sessions that are no longer running', () => {
    const panes: Record<string, string> = { 'codey-A': CODEX_DRAFT_PANE };
    const mgr = buildStubManager(panes, codexMarkers('codey-A'));
    const sentinel = buildSentinel(mgr);

    sentinel.tick();
    delete panes['codey-A']; // session gone
    sentinel.tick();

    expect(mgr.clearStrandedDraftMarker).toHaveBeenCalledWith('codey-A');
  });

  it('escalates Enter → Enter → C-m → Enter-sleep-Enter for a persistently stranded codex draft', () => {
    const mgr = buildStubManager({ 'codey-A': CODEX_DRAFT_PANE }, codexMarkers('codey-A'));
    const sentinel = buildSentinel(mgr);

    for (let i = 0; i < 6; i++) sentinel.tick();

    expect(mgr.fireStuckInputRecovery.mock.calls.map(c => c[1])).toEqual([0, 1, 2, 3]);
  });
});

describe('StuckInputSentinel — actionForAttempt', () => {
  it('matches SessionManager.fireStuckInputRecovery escalation', () => {
    expect(StuckInputSentinel.actionForAttempt(0)).toBe('Enter');
    expect(StuckInputSentinel.actionForAttempt(1)).toBe('Enter');
    expect(StuckInputSentinel.actionForAttempt(2)).toBe('C-m');
    expect(StuckInputSentinel.actionForAttempt(3)).toBe('Enter-sleep-Enter');
    expect(StuckInputSentinel.actionForAttempt(99)).toBe('Enter-sleep-Enter');
  });
});
