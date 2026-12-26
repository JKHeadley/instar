import { describe, expect, it, vi } from 'vitest';
import { resolveLocalTopicSessions } from '../../src/monitoring/localTopicSessions.js';

describe('resolveLocalTopicSessions', () => {
  it('uses the file binding before a conflicting record number', () => {
    const result = resolveLocalTopicSessions(
      [{ tmuxSession: 'session-a', telegramTopicId: 1 }],
      (name) => name === 'session-a' ? 2 : null,
      () => 'session-a',
      vi.fn(),
    );
    expect(result.sessions).toEqual(new Map([[2, 'session-a']]));
  });

  it('repairs one stale named binding, but never recreates an unlinked binding', () => {
    const register = vi.fn();
    resolveLocalTopicSessions([{ tmuxSession: 'replacement', telegramTopicId: 7 }], () => 7, () => 'old', register);
    expect(register).toHaveBeenCalledWith(7, 'replacement');

    const unlinkRegister = vi.fn();
    resolveLocalTopicSessions([{ tmuxSession: 'replacement', telegramTopicId: 8 }], () => null, () => null, unlinkRegister);
    expect(unlinkRegister).not.toHaveBeenCalled();
  });

  it('keeps duplicate conversations live and marks them ambiguous', () => {
    const result = resolveLocalTopicSessions([
      { tmuxSession: 'one', telegramTopicId: 42 },
      { tmuxSession: 'two', telegramTopicId: 42 },
    ], () => null, () => 'one', vi.fn());
    expect(result.sessions.get(42)).toBe('one');
    expect(result.ambiguousTopics.has(42)).toBe(true);
  });

  it('ignores an unbound job record, while a file-bound job still counts', () => {
    const unbound = resolveLocalTopicSessions([
      { tmuxSession: 'job', telegramTopicId: 42, jobSlug: 'nightly' },
    ], () => null, () => null, vi.fn());
    expect(unbound.sessions).toEqual(new Map());

    const bound = resolveLocalTopicSessions([
      { tmuxSession: 'job', telegramTopicId: 42, jobSlug: 'nightly' },
    ], () => 42, () => 'job', vi.fn());
    expect(bound.sessions).toEqual(new Map([[42, 'job']]));
  });

  it('still counts the session as live when the file cannot be corrected', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const result = resolveLocalTopicSessions([{ tmuxSession: 'replacement', telegramTopicId: 9 }], () => null, () => 'old',
      () => { throw new Error('disk full'); });
    expect(result.sessions).toEqual(new Map([[9, 'replacement']]));
    log.mockRestore();
  });

  it('does not rewrite a binding whose named session is already running', () => {
    const register = vi.fn();
    resolveLocalTopicSessions([{ tmuxSession: 'current', telegramTopicId: 42 }], () => 42, () => 'current', register);
    expect(register).not.toHaveBeenCalled();
  });
});
