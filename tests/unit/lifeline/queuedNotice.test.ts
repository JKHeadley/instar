import { describe, it, expect } from 'vitest';
import { buildQueuedNotice } from '../../../src/lifeline/queuedNotice.js';

describe('buildQueuedNotice', () => {
  describe('healthy server + failed forward (the bug: must NOT say "restarting")', () => {
    for (const kind of ['message', 'photo', 'file'] as const) {
      it(`does not claim a restart when the server is healthy (${kind})`, () => {
        const notice = buildQueuedNotice(kind, 3, /* serverHealthy */ true);
        // The core regression guard: a confirmed-healthy server must never be
        // reported to the user as "restarting" or "down".
        expect(notice.toLowerCase()).not.toContain('restart');
        expect(notice.toLowerCase()).not.toContain('temporarily down');
        // It reflects the real state: reconnecting after a transient failure.
        expect(notice.toLowerCase()).toContain('reconnect');
        expect(notice).toContain(kind);
        expect(notice).toContain('(3 in queue)');
      });
    }
  });

  for (const kind of ['message', 'photo', 'file'] as const) {
    it(`uses the same restart promise without a queue count for ${kind}`, () => {
      for (const count of [1, 2]) {
        expect(buildQueuedNotice(kind, count, false)).toBe(
          "I'm restarting and will be back in a moment. Your message is safe, and I'll answer it then.",
        );
      }
    });
  }

  it('the healthy and down notices are always distinct for the same inputs', () => {
    for (const kind of ['message', 'photo', 'file'] as const) {
      expect(buildQueuedNotice(kind, 5, true)).not.toBe(buildQueuedNotice(kind, 5, false));
    }
  });
});
