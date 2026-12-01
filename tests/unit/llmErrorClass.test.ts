/**
 * CMT-2289 — classifyLlmError maps a thrown provider error to ONE fixed label
 * and never returns message text.
 */
import { describe, it, expect } from 'vitest';
import { classifyLlmError, isLlmErrorClass, LLM_ERROR_CLASSES } from '../../src/core/llmErrorClass.js';
import { RateLimitError } from '../../src/core/LlmCircuitBreaker.js';
import { describeExecFailure } from '../../src/core/ClaudeCliIntelligenceProvider.js';
import { isMaxTurnsOutput } from '../../src/core/claudeChildAuth.js';
import { LlmCapacityUnavailableError } from '../../src/core/SpawnCapIntelligenceProvider.js';

describe('classifyLlmError', () => {
  const cases: Array<[string, unknown, string]> = [
    ['RateLimitError instance', new RateLimitError('429 too many requests'), 'rate-limit'],
    ['rate-limit wording', new Error('Claude CLI error: Command failed — usage limit reached, resets at 5pm'), 'rate-limit'],
    ['spawn capacity error', new LlmCapacityUnavailableError('acquire-timeout', 2000), 'capacity'],
    ['auth verdict appended by the claude provider', new Error('Claude CLI error: Command failed: claude — auth: not-logged-in'), 'auth'],
    ['codex account missing', new Error('CodexCliIntelligenceProvider: required subscription account missing'), 'auth'],
    ['gate race timeout', new Error('timeout'), 'timeout'],
    ['AbortError', Object.assign(new Error('aborted'), { name: 'AbortError' }), 'timeout'],
    ['killed child', Object.assign(new Error('Command failed: gemini'), { killed: true }), 'timeout'],
    ['max turns', new Error('Error: Reached max turns (1)'), 'max-turns'],
    ['missing binary', new Error('spawn gemini ENOENT'), 'spawn-error'],
    ['router framework unavailable', new Error("IntelligenceRouter: required framework 'gemini-cli' unavailable"), 'no-route'],
    ['launch guard', new Error('CodexCliIntelligenceProvider: launch guard refused'), 'no-route'],
    ['empty completion', new Error('pi CLI returned an empty completion'), 'parse'],
    ['SyntaxError', new SyntaxError('Unexpected token < in JSON at position 0'), 'parse'],
    ['plain non-zero exit', new Error('Gemini CLI error: Command failed: gemini -p … exit code 1'), 'cli-exit'],
    ['unrecognised', new Error('something odd happened'), 'other'],
    ['non-error value', 42, 'other'],
    ['null', null, 'other'],
  ];
  for (const [name, err, want] of cases) {
    it(`${name} → ${want}`, () => {
      expect(classifyLlmError(err)).toBe(want);
    });
  }

  // CMT-110: the real M5 failure (2026-11-29). execFile's message repeats the command line, and every
  // one-shot call passes `--max-turns 1`, so this read as "max-turns" on 100% of calls for a day.
  const M5_COMMAND = 'Claude CLI error: Command failed: /Users/x/tools/bin/claude -p Is this screen a blocking prompt? --model claude-haiku-4-5 --max-turns 1 --output-format json --setting-sources user';

  it('an expired login is auth-expired, not the --max-turns flag the message repeats', () => {
    expect(classifyLlmError(new Error(`${M5_COMMAND} — auth: expired`))).toBe('auth-expired');
  });

  it('the CLI expiry wording alone is auth-expired', () => {
    expect(classifyLlmError(new Error('Failed to authenticate: this login reached its time limit and cannot be renewed.'))).toBe('auth-expired');
  });

  it('other "Failed to authenticate" wording is auth', () => {
    expect(classifyLlmError(new Error('Failed to authenticate: invalid grant'))).toBe('auth');
  });

  it('a failed command whose only turn wording is the --max-turns flag is cli-exit, not max-turns', () => {
    expect(classifyLlmError(new Error(M5_COMMAND))).toBe('cli-exit');
    expect(classifyLlmError(new Error('Command failed: claude -p x --max-turns=1'))).toBe('cli-exit');
  });

  it('the CLI turn-limit subtype the provider appends is still max-turns, even next to the flag', () => {
    expect(classifyLlmError(new Error(`${M5_COMMAND} — subtype: error_max_turns`))).toBe('max-turns');
    expect(isMaxTurnsOutput(JSON.stringify({ type: 'result', subtype: 'error_max_turns', is_error: true }))).toBe(true);
    expect(isMaxTurnsOutput(JSON.stringify({ type: 'result', subtype: 'success', is_error: true }))).toBe(false);
    expect(isMaxTurnsOutput('not json')).toBe(false);
  });

  it('the Claude provider never copies the command line into its error (multi-line prompts included)', () => {
    const execError = Object.assign(new Error('Command failed: claude -p Is this\na blocking prompt? reply JSON --max-turns 1 --output-format json\n'), { code: 1, signal: null, killed: false });
    const described = describeExecFailure(execError);
    expect(described).toBe('Command failed (exit code 1)');
    expect(classifyLlmError(new Error(`Claude CLI error: ${described} — auth: expired`))).toBe('auth-expired');
    expect(classifyLlmError(new Error(`Claude CLI error: ${described}`))).toBe('cli-exit');
    const timedOut = describeExecFailure(Object.assign(new Error('Command failed: claude -p x'), { code: null, signal: 'SIGTERM', killed: true }));
    expect(classifyLlmError(new Error(`Claude CLI error: ${timedOut}`))).toBe('timeout');
    expect(describeExecFailure(Object.assign(new Error('spawn claude ENOENT'), { code: 'ENOENT' }))).toBe('spawn claude ENOENT');
  });

  it('words in the echoed command (the prompt, --output-format json) never pick the label', () => {
    expect(classifyLlmError(new Error('Claude CLI error: Command failed: claude -p is the JSON parse failing because of a timeout or a 401? --output-format json'))).toBe('cli-exit');
    expect(classifyLlmError(new Error('Command failed: claude -p x\nError: spawn ENOENT'))).toBe('spawn-error');
  });

  it('the most specific signal wins: a rate-limit inside a failed command is rate-limit, not cli-exit', () => {
    expect(classifyLlmError(new Error('Command failed: claude — 429 rate limit exceeded'))).toBe('rate-limit');
  });

  it('always returns a closed-set label, never any part of the message (no-text guarantee)', () => {
    const secretish = 'Command failed: security add-generic-password -w SUPERSECRETVALUE123 prompt text here';
    const out = classifyLlmError(new Error(secretish));
    expect(LLM_ERROR_CLASSES as readonly string[]).toContain(out);
    expect(out).not.toContain('SUPERSECRET');
    expect(out.length).toBeLessThanOrEqual(12);
  });

  it('never throws on a hostile error object', () => {
    const hostile = new Proxy({}, { get() { throw new Error('boom'); } });
    expect(() => classifyLlmError(hostile)).not.toThrow();
    expect(classifyLlmError(hostile)).toBe('other');
  });

  it('isLlmErrorClass accepts only the closed set', () => {
    for (const c of LLM_ERROR_CLASSES) expect(isLlmErrorClass(c)).toBe(true);
    expect(isLlmErrorClass('Command failed: x')).toBe(false);
    expect(isLlmErrorClass(undefined)).toBe(false);
  });
});
