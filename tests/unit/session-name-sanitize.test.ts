/**
 * The session name cleaner (sanitizeSessionName in src/core/SessionManager.ts), run through
 * plannedTmuxSessionName: the name every spawn gives its tmux session.
 */

import { describe, it, expect } from 'vitest';
import { SessionManager } from '../../src/core/SessionManager.js';

describe('Session name sanitization', () => {
  // The real methods with the two fields they read; no tmux and no files.
  const manager = Object.assign(Object.create(SessionManager.prototype), {
    config: { projectDir: '/invented/demo' },
    state: { listSessions: () => [] },
  }) as SessionManager;

  it.each([
    ['my_session-123', 'my_session-123'],
    ['hello world!', 'hello-world'],
    ['-a---b-', 'a-b'],
    ['a/b.c:d', 'a-b-c-d'],
    ['h\u00e9llo', 'h-llo'],
    ['a'.repeat(100), 'a'.repeat(60)],
    // Nothing usable left: a fixed word, never an empty name.
    ['!!!@@@###', 'session'],
    ['', 'session'],
  ])('%j becomes %j', (name, cleaned) => {
    expect(manager.plannedTmuxSessionName(name)).toBe(`demo-${cleaned}`);
  });
});
