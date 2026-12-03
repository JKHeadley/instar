/**
 * Tests for injection submission verification — auto-resend of Enter when
 * bracketed paste typed the message but Enter was eaten by a race with the
 * paste-end sequence on fresh Claude Code TUIs.
 *
 * Observed bug: on a fresh Claude Code v2.1.105 spawn, after bracketed paste
 * + Enter, the text sat in the prompt unsubmitted. One manual Enter unstuck it.
 * This test enforces that SessionManager now auto-verifies submission and
 * resends Enter once if the text is still visible in the prompt.
 */

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const SESSION_MANAGER_SRC = path.join(process.cwd(), 'src/core/SessionManager.ts');

const VERIFY_RE = /private\s+(verifyInjection|verifySubmission|ensureSubmitted)\s*\(/;

/**
 * The FULL text of a method, from its definition to the next sibling doc
 * comment. A fixed-size window (the previous `slice(start, start + 5000)`)
 * silently stops measuring the method as soon as it grows: adding ~20 lines of
 * comment to verifyInjection on 2026-10-21 pushed `fireStuckInputRecovery(`
 * past the 5,000-character mark and failed a contract the code still honoured.
 * A contract test must be bounded by the thing it describes, not by a number.
 */
function methodBlock(source: string, re: RegExp): string {
  const start = source.search(re);
  if (start < 0) throw new Error(`method not found for ${re}`);
  const end = source.indexOf('\n  /**', start + 1);
  return source.slice(start, end > -1 ? end : undefined);
}

describe('SessionManager — submission verification', () => {
  const source = fs.readFileSync(SESSION_MANAGER_SRC, 'utf-8');

  it('declares verifyInjection (or equivalent post-inject verification hook)', () => {
    expect(source).toMatch(/verifyInjection|verifySubmission|ensureSubmitted/);
  });

  it('rawInject triggers verification after send-keys Enter', () => {
    const methodStart = source.indexOf('private rawInject(');
    const methodEnd = source.indexOf('\n  /**', methodStart + 1);
    const method = source.slice(methodStart, methodEnd > -1 ? methodEnd : undefined);
    // After the final Enter, we should schedule a verification check
    expect(method).toMatch(/verifyInjection|verifySubmission|ensureSubmitted/);
  });

  it('uses a marker extracted from the injected text (not a fixed string)', () => {
    // The verifier should look for a distinguishing snippet of the original text,
    // not something generic like "typed" or "❯" alone.
    const fnBlock = methodBlock(source, VERIFY_RE);
    // Must reference something derived from the injected text (substring/slice)
    expect(fnBlock).toMatch(/marker|slice|substring|first\s+\d+\s+chars/);
  });

  it('looks for the prompt indicator ❯ in captured pane', () => {
    const fnBlock = methodBlock(source, VERIFY_RE);
    expect(fnBlock).toContain('❯');
  });

  it('resends Enter via bounded retries — no infinite loop', () => {
    const fnBlock = methodBlock(source, VERIFY_RE);
    // Must recover through the bounded recovery helper. The physical tmux call
    // now lives behind the tracked-effect dispatcher, so this contract should
    // assert delegation rather than require a raw side effect in the verifier.
    // Locate the DEFINITION (not the first call site) so unrelated helper methods
    // inserted between verifyInjection and the definition can't push it out of view.
    const recoveryHelperStart = source.search(/(?:private\s+|public\s+)?fireStuckInputRecovery\s*\(\s*tmuxSession\s*:/);
    expect(recoveryHelperStart).toBeGreaterThanOrEqual(0);
    expect(fnBlock).toMatch(/fireStuckInputRecovery\s*\(/);
    // No unbounded loop
    expect(fnBlock).not.toMatch(/while\s*\(\s*true\s*\)/);
    // Must reference a bounded schedule or attempt counter
    expect(fnBlock).toMatch(/markerCheckSchedule|attempt|MAX_ATTEMPTS|attempts/);
  });

  it('polls multiple times with backoff (not single-shot)', () => {
    const fnBlock = methodBlock(source, VERIFY_RE);
    // Must reference multiple poll intervals — the schedule should contain at least 3 distinct ms values
    const scheduleMatch = fnBlock.match(/markerCheckSchedule\s*=\s*\[([^\]]+)\]/);
    if (!scheduleMatch) {
      throw new Error('Expected markerCheckSchedule array in verifyInjection');
    }
    const ms = scheduleMatch[1].split(',').map(s => parseInt(s.trim(), 10)).filter(Number.isFinite);
    expect(ms.length).toBeGreaterThanOrEqual(3);
    // Schedule must be strictly increasing (backoff)
    for (let i = 1; i < ms.length; i++) expect(ms[i]).toBeGreaterThan(ms[i - 1]);
  });

  it('escalates recovery method across attempts (Enter → C-m → Enter+sleep+Enter)', () => {
    // The recovery effect should use at least 2 distinct tmux key names so a
    // single eaten-Enter pattern can't defeat every attempt. The public helper
    // owns fencing/journaling and delegates the mutation to this private effect.
    // Visibility relaxed (private → public) so the persistent StuckInputSentinel can reuse this helper.
    // Match the DEFINITION (not call sites like this.fireStuckInputRecovery(...)).
    const recoveryStart = source.search(/(?:private\s+|public\s+)?fireStuckInputRecovery\s*\(\s*tmuxSession\s*:/);
    if (recoveryStart < 0) {
      throw new Error('Expected fireStuckInputRecovery helper');
    }
    const recoveryBlock = source.slice(recoveryStart, recoveryStart + 5000);
    // The tracked key-attempt lane, reached through the per-pane injection
    // sequencer since CMT-2537 (bound to a local `tracked` for the closure).
    expect(recoveryBlock).toMatch(/trackedPhysicalEffects[\s\S]{0,200}\.keyAttemptSync\(/);
    expect(recoveryBlock).toMatch(/performStuckInputKeyEffect\s*\(/);
    const effectStart = source.search(/private\s+performStuckInputKeyEffect\s*\(/);
    expect(effectStart).toBeGreaterThanOrEqual(0);
    const effectBlock = source.slice(effectStart, effectStart + 1800);
    expect(effectBlock).toContain('Enter');
    expect(effectBlock).toContain('C-m');
  });

  it('stops polling as soon as the marker has cleared the prompt', () => {
    const fnBlock = methodBlock(source, VERIFY_RE);
    // Must contain an early-return when the stuck check is false
    expect(fnBlock).toMatch(/if\s*\(\s*!\s*this\.isMarkerStuckAtPrompt|isMarkerStuckAtPrompt[\s\S]{0,80}return/);
  });

  it('waits at least 1 second before checking submission (TUI render stabilization)', () => {
    // Must pause to let the TUI process the paste-end + Enter before declaring stuck
    const fnBlock = methodBlock(source, VERIFY_RE);
    // Either a setTimeout/sleep/delay of >=1000ms or a configurable delay with a >=1000 default
    expect(fnBlock).toMatch(/1000|1500|2000|verifyDelayMs|markerCheckMs/);
  });

  it('does not double-submit when the text is absent (normal case)', () => {
    const fnBlock = methodBlock(source, VERIFY_RE);
    // Resend must be inside a conditional (only when marker still present)
    expect(fnBlock).toMatch(/if\s*\(/);
  });
});
