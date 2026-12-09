/**
 * One Decision Card, batch 2: asks removed from chat commands and monitoring notices.
 *
 * - Coherence and system-review notices no longer offer "Reply fix X" (four of those
 *   commands had no handler). The missing API token keeps "fix auth" for now.
 * - The lifeline's circuit-breaker notice carries no terminal commands or log paths and starts
 *   no repair session by itself; restart, reset, doctor and queue
 *   need an allowed sender (ids compared as strings, like the Telegram adapter).
 * - The commitment watch pause line and the Threadline hub post ask for no typed phrase.
 */
import { describe, it, expect } from 'vitest';
import { formatCoherenceFailure } from '../../src/commands/server.js';
import { formatDoctorAlert, type ProbeResult } from '../../src/monitoring/SystemReviewer.js';
import { lifelineSenderAllowed, circuitBrokenNotice } from '../../src/lifeline/TelegramLifeline.js';

describe('coherence notices carry no reply-command ask', () => {
  const checks = ['output-sanity', 'config-file-valid', 'process-version-mismatch', 'state-topic-registry'];
  for (const name of checks) {
    it(`${name} offers no command`, () => {
      const text = formatCoherenceFailure(name, 'Running v0.21.0 but disk has v0.21.1 — restart needed');
      expect(text).not.toMatch(/reply/i);
    });
  }
  it('the version notice says the update takes effect at the next restart', () => {
    expect(formatCoherenceFailure('process-version-mismatch', 'Running v0.21.0 but disk has v0.21.1 — restart needed'))
      .toBe('v0.21.1 is installed and takes effect at my next restart.');
  });
  it('the missing API token keeps "fix auth" until the token write is automatic', () => {
    expect(formatCoherenceFailure('readiness-auth-token', 'No auth token — API is unauthenticated')).toContain('Reply "fix auth"');
  });
  it('the shadow install keeps its command, because removing it deletes files in the project folder', () => {
    expect(formatCoherenceFailure('shadow-installation', '')).toContain('Reply "fix shadow"');
  });
});

describe('system-review alerts carry no reply-command ask', () => {
  const probe = (name: string): ProbeResult => ({ probeId: name, name, tier: 1, passed: false, description: '', durationMs: 1, error: 'x' });
  for (const name of ['Lifeline Supervisor', 'Lifeline Process', 'Scheduler', 'Telegram Messaging']) {
    it(`${name}`, () => {
      expect(formatDoctorAlert(probe(name))).not.toMatch(/reply/i);
    });
  }
});

describe('lifeline commands', () => {
  const owner = 111;
  const stranger = 222;
  it('status and help stay open to the topic', () => {
    expect(lifelineSenderAllowed('/lifeline', stranger, [owner])).toBe(true);
    expect(lifelineSenderAllowed('/lifeline status', stranger, [owner])).toBe(true);
    expect(lifelineSenderAllowed('/lifeline help', stranger, [owner])).toBe(true);
  });
  for (const cmd of ['/lifeline restart', '/lifeline reset', '/lifeline doctor', '/lifeline queue']) {
    it(`${cmd} is refused for a sender outside the allowlist and allowed for the owner`, () => {
      expect(lifelineSenderAllowed(cmd, stranger, [owner])).toBe(false);
      expect(lifelineSenderAllowed(cmd, undefined, [owner])).toBe(false);
      expect(lifelineSenderAllowed(cmd, owner, [owner])).toBe(true);
    });
  }
  it('an owner id written to config as a string is still the owner', () => {
    expect(lifelineSenderAllowed('/lifeline restart', owner, [String(owner)])).toBe(true);
    expect(lifelineSenderAllowed('/lifeline reset', stranger, [String(owner)])).toBe(false);
  });
  it('an empty allowlist keeps working for everyone, so the owner is never locked out', () => {
    expect(lifelineSenderAllowed('/lifeline reset', stranger, [])).toBe(true);
    expect(lifelineSenderAllowed('/lifeline reset', stranger, undefined)).toBe(true);
  });
  it('the circuit-breaker notice has no commands, terminal steps or log paths', () => {
    const text = circuitBrokenNotice(7);
    expect(text).toContain('7 times');
    expect(text).toContain('I keep retrying on my own');
    expect(text).not.toMatch(/\/lifeline|terminal|claude "|\.log|tmux/i);
  });
});
