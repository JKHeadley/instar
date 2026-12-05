/**
 * The agy `/usage` panel parser (source `antigravity-cli-usage`), against a real pane captured
 * from agy 1.5.21 on the Studio (email and path replaced). Both sides of each boundary.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  antigravityCliUsageToSnapshot,
  parseAntigravityCliUsage,
  parseShortRefresh,
} from '../../src/providers/adapters/antigravity-cli/cliUsage.js';
import { groupReadingFromSnapshot } from '../../src/providers/adapters/antigravity-cli/quotaFailover.js';

const NOW = Date.parse('2026-12-02T05:00:00Z');
const PANE = fs.readFileSync(path.join(__dirname, '../fixtures/antigravity-cli/usage/cli-usage-pane-1.5.21.txt'), 'utf8');

describe('parseShortRefresh', () => {
  it('reads "6d 22h 44m" with minute precision', () => {
    expect(parseShortRefresh('6d 22h 44m')).toEqual({ offsetMs: ((6 * 24 + 22) * 60 + 44) * 60_000, precisionMs: 60_000 });
  });
  it('falls back to the long form', () => {
    expect(parseShortRefresh('4 hours, 57 minutes')).toEqual({ offsetMs: (4 * 60 + 57) * 60_000, precisionMs: 60_000 });
  });
  it('no duration → null', () => {
    expect(parseShortRefresh('Quota available')).toBeNull();
  });
});

describe('parseAntigravityCliUsage (real pane)', () => {
  it('reads both groups, both windows, the reset times and the plan', () => {
    const r = parseAntigravityCliUsage(PANE, 'One@Example.com', NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.plan).toBe('Google AI Pro');
    expect(r.groups.gemini?.weekly).toEqual({
      remainingPct: 98.68,
      resetsAt: new Date(NOW + ((6 * 24 + 22) * 60 + 44) * 60_000).toISOString(),
      resetsAtPrecisionMs: 60_000,
    });
    expect(r.groups.gemini?.fiveHour?.remainingPct).toBe(95.87);
    expect(r.groups.gemini?.fiveHour?.resetsAt).toBe(new Date(NOW + (3 * 60 + 44) * 60_000).toISOString());
    // A full window says "Quota available": a number, no reset time.
    expect(r.groups['claude-gpt']?.weekly).toEqual({ remainingPct: 100, resetsAt: null, resetsAtPrecisionMs: null });
    expect(r.groups['claude-gpt']?.fiveHour?.remainingPct).toBe(100);
  });

  it('a panel naming another account is rejected', () => {
    expect(parseAntigravityCliUsage(PANE, 'two@example.com', NOW)).toEqual({ ok: false, reason: 'wrong-identity', seenIdentity: 'one@example.com' });
  });

  it('a sign-in screen is signed-out; anything else is not the panel', () => {
    expect(parseAntigravityCliUsage(' Your browser should open automatically. If not:\n https://accounts.google.com/o/oauth2/auth?x\n authorization code...', 'one@example.com', NOW))
      .toEqual({ ok: false, reason: 'signed-out' });
    expect(parseAntigravityCliUsage('> hello\n auto · Gemini 4 Neon · high', 'one@example.com', NOW)).toEqual({ ok: false, reason: 'not-usage-page' });
  });

  it('a panel with no readable window is not a reading (never 0 or 100)', () => {
    const r = parseAntigravityCliUsage('└ Models & Quota\n  Account: one@example.com\nGEMINI MODELS\n  Weekly Limit Remaining\n  loading…', 'one@example.com', NOW);
    expect(r).toEqual({ ok: false, reason: 'not-usage-page' });
  });

  it('a group the panel leaves out stays unknown in the snapshot', () => {
    const geminiOnly = PANE.slice(0, PANE.indexOf('CLAUDE AND GPT MODELS'));
    const r = parseAntigravityCliUsage(geminiOnly, 'one@example.com', NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const snap = antigravityCliUsageToSnapshot(r, new Date(NOW).toISOString());
    expect(snap.groups?.['claude-gpt']).toEqual({ fiveHour: { unknown: true }, sevenDay: { unknown: true } });
  });
});

describe('antigravityCliUsageToSnapshot', () => {
  it('writes source antigravity-cli-usage, and admission reads it like a page reading', () => {
    const r = parseAntigravityCliUsage(PANE, 'one@example.com', NOW);
    if (!r.ok) throw new Error('fixture did not parse');
    const snap = antigravityCliUsageToSnapshot(r, new Date(NOW).toISOString());
    expect(snap.source).toBe('antigravity-cli-usage');
    expect(snap.fiveHour?.utilizationPct).toBe(4.13);
    expect(groupReadingFromSnapshot(snap, NOW, 'gemini')?.fiveHourRemainingPct).toBe(95.87);
    expect(groupReadingFromSnapshot(snap, NOW, 'claude-gpt')?.weeklyRemainingPct).toBe(100);
  });
});
