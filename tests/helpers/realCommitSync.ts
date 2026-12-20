import { afterEach, beforeEach } from 'vitest';

/**
 * Gives every test of the surrounding file or `describe` the production sync setting for its databases, which
 * tests/setup/light-sync.cjs lightens otherwise. For tests about durable records, crashes and recovery.
 *
 * Call it before the hooks that open and close the store: the value is then set before the store opens, and put
 * back after it has closed (vitest runs afterEach hooks in reverse order).
 */
export function useRealCommitSync(): void {
  let before: string | undefined;
  beforeEach(() => {
    before = process.env.INSTAR_TEST_FULL_SYNC;
    process.env.INSTAR_TEST_FULL_SYNC = '1';
  });
  afterEach(() => {
    if (before === undefined) delete process.env.INSTAR_TEST_FULL_SYNC;
    else process.env.INSTAR_TEST_FULL_SYNC = before;
  });
}
