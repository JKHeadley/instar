/**
 * One Decision Card D-061: under the `admin-only` registration policy the admin was
 * sent "To approve: /approve CODE / To deny: /deny CODE" for a Telegram join request,
 * but no handler exists for either command, so the reply did nothing and the person
 * waited forever. The notice now offers no command and says what is true.
 */
import { describe, it, expect } from 'vitest';
import { buildJoinRequestNotice } from '../../src/commands/server.js';

describe('join request notice offers no dead command (D-061)', () => {
  const notice = buildJoinRequestNotice('@newperson', 555123);

  it('does not offer /approve or /deny', () => {
    expect(notice).not.toMatch(/\/approve\b/);
    expect(notice).not.toMatch(/\/deny\b/);
  });

  it('names the person and their Telegram ID', () => {
    expect(notice).toContain('@newperson');
    expect(notice).toContain('555123');
  });

  it('says the person has no access, the request is recorded, and what doing nothing means', () => {
    expect(notice).toMatch(/do not have access/);
    expect(notice).toMatch(/recorded/);
    expect(notice).toMatch(/no approve or deny command/);
    expect(notice).toMatch(/If you do nothing, they stay without access/);
  });
});
