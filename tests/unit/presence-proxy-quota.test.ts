/**
 * PresenceProxy quota exhaustion detection — validates that when a session
 * hits Claude's API quota limit, the standby system reports the quota state
 * clearly instead of giving generic "agent is working" status updates.
 *
 * Root cause: When Claude's quota is exhausted, the terminal shows
 * "You've hit your limit - resets 7pm (America/Los_Angeles)" but the
 * PresenceProxy's LLM-based status update would produce a generic
 * "agent is still working" message, misleading the user.
 */

import { describe, it, expect } from 'vitest';
import { detectQuotaExhaustion, sanitizeTmuxOutput } from '../../src/monitoring/PresenceProxy.js';

describe('Quota exhaustion detection', () => {
  it('detects "hit your limit" message', () => {
    const snapshot = `Some output here
You've hit your limit - resets 7pm (America/Los_Angeles)
/extra-usage to finish what you're working on.`;
    const result = detectQuotaExhaustion(snapshot);
    expect(result).not.toBeNull();
    expect(result).toContain('usage limit');
    expect(result).toContain('7pm (America/Los_Angeles)');
  });

  it('extracts reset time from message', () => {
    const snapshot = `You've hit your limit - resets 7pm (America/Los_Angeles)`;
    const result = detectQuotaExhaustion(snapshot);
    expect(result).toContain('7pm (America/Los_Angeles)');
    expect(result).toContain('resets');
  });

  it('detects /extra-usage pattern', () => {
    const snapshot = `/extra-usage to finish what you're working on.`;
    const result = detectQuotaExhaustion(snapshot);
    expect(result).not.toBeNull();
    expect(result).toContain('usage limit');
  });

  it('detects various quota exhaustion messages', () => {
    expect(detectQuotaExhaustion('usage limit has been reached')).not.toBeNull();
    expect(detectQuotaExhaustion('quota exceeded for this period')).toBeNull();
    expect(detectQuotaExhaustion('rate limit exceeded')).toBeNull();
  });

  it('returns null for normal terminal output', () => {
    const snapshot = `echo is actively working on building the feature
npm test
All tests passing`;
    expect(detectQuotaExhaustion(snapshot)).toBeNull();
  });

  it('returns null when quota error is old and session has recovered', () => {
    // Simulate a scrollback buffer where quota error happened earlier
    // but the session recovered and continued working (>15 lines after error)
    const snapshot = `Working on feature implementation...
You've hit your limit - resets 7pm (America/Los_Angeles)
/extra-usage to finish what you're working on.
[session recovers]
Resuming work on the task...
Reading file src/index.ts
Editing src/components/Header.tsx
Running npm test...
All 42 tests passed
Creating new commit with changes
Working on next feature...
Analyzing codebase structure...
Found 3 files to modify
Applying changes to src/utils.ts
Building project...
Build successful
Deploying to staging...
Deploy complete
Ready for review`;
    expect(detectQuotaExhaustion(snapshot)).toBeNull();
  });

  it('detects quota error when it appears in last 15 lines', () => {
    // Quota error is recent — should still be detected
    const snapshot = `Working on feature...
Some earlier output
More work happening
Almost done with task
You've hit your limit - resets 7pm (America/Los_Angeles)
/extra-usage to finish what you're working on.`;
    const result = detectQuotaExhaustion(snapshot);
    expect(result).not.toBeNull();
    expect(result).toContain('7pm (America/Los_Angeles)');
  });

  it('returns null when quota error is in last 15 lines but session resumed work', () => {
    // Exact scenario: quota error at 3:33 PM, session idle until reset,
    // then resumes at 5:04 PM. The quota error is still within 15 lines
    // but the session is clearly working again.
    const snapshot = `You've hit your limit - resets 5pm (America/Los_Angeles)
/extra-usage to finish what you're working on.



On it — updating the spec now with the phased approach and all reviewer recommendations integrated.
Reading file docs/spec.md`;
    expect(detectQuotaExhaustion(snapshot)).toBeNull();
  });

  it('still detects quota when only whitespace/empty lines follow', () => {
    const snapshot = `You've hit your limit - resets 5pm (America/Los_Angeles)
/extra-usage to finish what you're working on.


`;
    const result = detectQuotaExhaustion(snapshot);
    expect(result).not.toBeNull();
    expect(result).toContain('5pm (America/Los_Angeles)');
  });

  it('still detects quota when only one substantive line follows (not enough to confirm recovery)', () => {
    // One line could be a prompt or partial output — need 2+ to confirm recovery
    const snapshot = `You've hit your limit - resets 5pm (America/Los_Angeles)
/extra-usage to finish what you're working on.
❯`;
    const result = detectQuotaExhaustion(snapshot);
    expect(result).not.toBeNull();
  });

  it('returns null for empty input', () => {
    expect(detectQuotaExhaustion('')).toBeNull();
  });

  it('message includes "no work is being done"', () => {
    const snapshot = `You've hit your limit - resets 7pm (America/Los_Angeles)`;
    const result = detectQuotaExhaustion(snapshot);
    expect(result).toContain('no work is being done');
  });

  it('handles resets with different time formats', () => {
    const snapshot1 = `You've hit your limit - resets 10:30pm (America/New_York)`;
    const result1 = detectQuotaExhaustion(snapshot1);
    expect(result1).toContain('10:30pm (America/New_York)');

    const snapshot2 = `You've hit your limit - resets 3am (Europe/London)`;
    const result2 = detectQuotaExhaustion(snapshot2);
    expect(result2).toContain('3am (Europe/London)');
  });
});

describe('PresenceProxy source — quota integration', () => {
  it('detectQuotaExhaustion is exported', () => {
    expect(typeof detectQuotaExhaustion).toBe('function');
  });

  it('checks for quota in all three tiers', () => {
    const fs = require('fs');
    const path = require('path');
    const source = fs.readFileSync(
      path.join(process.cwd(), 'src/monitoring/PresenceProxy.ts'),
      'utf-8'
    );

    // Every tier goes through quotaWallMessage (which calls detectQuotaExhaustion
    // and applies the usage-wall-rescue wording), tier 1, 2, and 3.
    const matches = source.match(/quotaWallMessage\(state\.sessionName, snapshot\)/g) || [];
    expect(matches.length).toBeGreaterThanOrEqual(3);
    expect(source).toMatch(/const standard = detectQuotaExhaustion\(snapshot\);/);
  });

  it('short-circuits LLM call when quota detected', () => {
    const fs = require('fs');
    const path = require('path');
    const source = fs.readFileSync(
      path.join(process.cwd(), 'src/monitoring/PresenceProxy.ts'),
      'utf-8'
    );

    // The quota check should appear BEFORE the LLM call in fireTier2 (fireTier1 asks no model)
    const tier2Start = source.indexOf('private async fireTier2');
    const tier2End = source.indexOf('private async fireTier3');
    const tier2Section = source.slice(tier2Start, tier2End);
    const quotaIdx = tier2Section.indexOf('quotaWallMessage');
    const llmIdx = tier2Section.indexOf('callLlm');
    expect(quotaIdx).toBeGreaterThan(0);
    expect(quotaIdx).toBeLessThan(llmIdx);
  });
});

// ── 2026-06-05 incident (topic 2169) — the session-limit banner variant ──
// The pane showed "Session limit reached ∙ resets 10:30pm" (no timezone
// paren) while the standby kept reporting "actively working". None of the
// original patterns matched that wording.
describe('Quota exhaustion detection — session-limit banner (2026-06-05 incident)', () => {
  it('detects "Session limit reached ∙ resets 10:30pm" (the verbatim incident banner)', () => {
    const result = detectQuotaExhaustion(`Some output\nSession limit reached ∙ resets 10:30pm`);
    expect(result).not.toBeNull();
    expect(result).toContain('usage limit');
  });

  it('detects "session limit, resets 10:30pm" (comma variant)', () => {
    expect(detectQuotaExhaustion(`session limit, resets 10:30pm`)).not.toBeNull();
  });

  it('detects a bare "You have reached your limit · resets 4pm" (no timezone paren)', () => {
    expect(detectQuotaExhaustion(`You have reached your limit · resets 4pm`)).not.toBeNull();
  });

  it('does NOT fire on "approaching session limit" (approaching ≠ paused)', () => {
    expect(detectQuotaExhaustion(`Approaching session limit — consider wrapping up\n> working on the next step`)).toBeNull();
  });

  it('does NOT fire on ordinary prose containing "resets" without a limit context', () => {
    expect(detectQuotaExhaustion(`The cron job resets 3 counters at midnight\nmore output\nmore output`)).toBeNull();
  });
});
