import { describe, it, expect } from 'vitest';
import { antigravityUsagePageReady, parseAntigravityUsagePage, parseRefreshPhrase, withPlanCheck } from '../../src/providers/adapters/antigravity-cli/usagePage.js';

// Captured from the operator's own Models & Usage screen on 2026-12-01 (identity redacted to a fixture address).
const PAGE =
  'Settings General Appearance Shortcuts Models Give Feedback Justin Headley owner@example.com ' +
  'Models & Usage Manage your model quota and credits. Plan Your plan: Google AI Pro You can upgrade to a Google AI Ultra plan to receive higher rate limits. Upgrade to AI Ultra ' +
  'Gemini Models Weekly Limit Remaining You have used some of your weekly limit, it will fully refresh in 6 days, 23 hours. 99% ' +
  'Five Hour Limit Remaining You have used some of your 5-hour limit, it will fully refresh in 4 hours, 57 minutes. 99% ' +
  'Claude and GPT models Weekly Limit Remaining 100% Five Hour Limit Remaining 100%';

// Captured from the same account's "Usage" screen on 2026-12-21, after the settings page split
// "Models & Usage" into "Models" and "Usage" (identity redacted to a fixture address).
const SIDEBAR_2026_12_21 =
  'Settings PREFERENCES General Appearance Voice Keyboard Shortcuts AGENT Models Usage Permissions SYSTEM Environments Give Feedback ' +
  'Example Owner owner@example.com ';
const USAGE_PAGE_2026_12_21 =
  SIDEBAR_2026_12_21 +
  'Usage Manage your plan, model quota, and credits. Plan Your plan: Google AI Pro You can upgrade to a Google AI Ultra plan to receive higher rate limits. Upgrade to AI Ultra ' +
  'Gemini Models Weekly Limit Remaining 100% Five Hour Limit Remaining 100% ' +
  'Claude and GPT models Weekly Limit Remaining 100% Five Hour Limit Remaining 100% Usage settings loaded';
const MODELS_PAGE_2026_12_21 =
  SIDEBAR_2026_12_21 +
  'Models Configure model selection and orchestrator routing. Orchestrator Settings Orchestrator Model Gemini Neon High Executor Model Gemini Helium High';

const NOW = Date.parse('2026-12-02T04:16:00.000Z');

describe('parseAntigravityUsagePage', () => {
  it('reads both groups, both windows, the plan and reset times', () => {
    const r = parseAntigravityUsagePage(PAGE, 'owner@example.com', NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.plan).toBe('Google AI Pro');
    expect(r.groups.gemini?.weekly?.remainingPct).toBe(99);
    expect(r.groups.gemini?.fiveHour?.remainingPct).toBe(99);
    expect(r.groups.gemini?.weekly?.resetsAt).toBe(new Date(NOW + 6 * 86_400_000 + 23 * 3_600_000).toISOString());
    expect(r.groups.gemini?.weekly?.resetsAtPrecisionMs).toBe(3_600_000);
    expect(r.groups.gemini?.fiveHour?.resetsAt).toBe(new Date(NOW + 4 * 3_600_000 + 57 * 60_000).toISOString());
    expect(r.groups['claude-gpt']?.weekly?.remainingPct).toBe(100);
    expect(r.groups['claude-gpt']?.weekly?.resetsAt).toBeNull();
    expect(r.groups['claude-gpt']?.fiveHour?.remainingPct).toBe(100);
  });

  it('keeps decimal percentages', () => {
    const r = parseAntigravityUsagePage(PAGE.replace('refresh in 4 hours, 57 minutes. 99%', 'refresh in 4 hours, 57 minutes. 99.79%'), 'owner@example.com', NOW);
    expect(r.ok && r.groups.gemini?.fiveHour?.remainingPct).toBe(99.79);
  });

  it('rejects a page signed in as someone else', () => {
    const r = parseAntigravityUsagePage(PAGE, 'someone-else@example.com', NOW);
    expect(r).toEqual({ ok: false, reason: 'wrong-identity', seenIdentity: 'owner@example.com' });
  });

  it('rejects a page that names no identity at all', () => {
    const r = parseAntigravityUsagePage(PAGE.replace('owner@example.com', ''), 'owner@example.com', NOW);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.reason).toBe('wrong-identity');
  });

  it('rejects a page naming more than one account (for example a switcher list)', () => {
    const r = parseAntigravityUsagePage(PAGE.replace('owner@example.com', 'owner@example.com other@example.com'), 'owner@example.com', NOW);
    expect(r).toEqual({ ok: false, reason: 'ambiguous-identity' });
  });

  it('reports a sign-in page as signed-out, not as zero quota', () => {
    const r = parseAntigravityUsagePage('Sign in with Google Choose an account to continue', 'owner@example.com', NOW);
    expect(r).toEqual({ ok: false, reason: 'signed-out' });
  });

  it('reports an unrelated page as not-usage-page', () => {
    expect(parseAntigravityUsagePage('Page lost in orbit', 'owner@example.com', NOW)).toEqual({ ok: false, reason: 'not-usage-page' });
  });

  it('leaves a missing group or window unknown (null), never 0 or 100', () => {
    const noClaude = PAGE.slice(0, PAGE.indexOf('Claude and GPT models'));
    const r = parseAntigravityUsagePage(noClaude, 'owner@example.com', NOW);
    expect(r.ok && r.groups['claude-gpt']).toBeNull();
    const noFive = PAGE.replace(/Five Hour Limit Remaining You have used[^%]*99%/, '');
    const r2 = parseAntigravityUsagePage(noFive, 'owner@example.com', NOW);
    expect(r2.ok && r2.groups.gemini?.fiveHour).toBeNull();
    expect(r2.ok && r2.groups.gemini?.weekly?.remainingPct).toBe(99);
  });

  it('rejects an out-of-range percentage as unknown', () => {
    const r = parseAntigravityUsagePage(PAGE.replace('refresh in 6 days, 23 hours. 99%', 'refresh in 6 days, 23 hours. 140%'), 'owner@example.com', NOW);
    expect(r.ok && r.groups.gemini?.weekly).toBeNull();
  });
});

describe('the settings page after "Models & Usage" was split in two (2026-12-21)', () => {
  it('reads the plan and all four windows from the "Usage" screen', () => {
    expect(antigravityUsagePageReady(USAGE_PAGE_2026_12_21)).toBe(true);
    const r = parseAntigravityUsagePage(USAGE_PAGE_2026_12_21, 'owner@example.com', NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.plan).toBe('Google AI Pro');
    for (const g of ['gemini', 'claude-gpt'] as const) {
      expect(r.groups[g]).toEqual({
        weekly: { remainingPct: 100, resetsAt: null, resetsAtPrecisionMs: null },
        fiveHour: { remainingPct: 100, resetsAt: null, resetsAtPrecisionMs: null },
      });
    }
  });

  it('does not take the "Models" screen for the usage panel: its sidebar also says "Usage"', () => {
    expect(antigravityUsagePageReady(MODELS_PAGE_2026_12_21)).toBe(false);
    expect(parseAntigravityUsagePage(MODELS_PAGE_2026_12_21, 'owner@example.com', NOW)).toEqual({ ok: false, reason: 'not-usage-page' });
  });

  it('still refuses another account on the "Usage" screen', () => {
    expect(parseAntigravityUsagePage(USAGE_PAGE_2026_12_21, 'someone-else@example.com', NOW))
      .toEqual({ ok: false, reason: 'wrong-identity', seenIdentity: 'owner@example.com' });
  });
});

describe('parseRefreshPhrase', () => {
  it('sums components and takes the smallest unit as precision', () => {
    expect(parseRefreshPhrase('6 days, 23 hours')).toEqual({ offsetMs: 6 * 86_400_000 + 23 * 3_600_000, precisionMs: 3_600_000 });
    expect(parseRefreshPhrase('4h? no: 4 hours, 59 minutes')).toEqual({ offsetMs: 4 * 3_600_000 + 59 * 60_000, precisionMs: 60_000 });
  });
  it('returns null when nothing is a duration', () => {
    expect(parseRefreshPhrase('soon')).toBeNull();
  });
});

describe('D6: parse only once the window labels carry values', () => {
  const SKELETON = PAGE.replace(/(Weekly Limit Remaining) You have used[^%]*99%/, '$1');

  it('a label shown without its value (the page still rendering) is incomplete, not a reading', () => {
    expect(parseAntigravityUsagePage(SKELETON, 'owner@example.com', NOW)).toEqual({ ok: false, reason: 'incomplete' });
    expect(antigravityUsagePageReady(SKELETON)).toBe(false);
  });

  it('the full page is ready and parses; a sign-in page is ready (so the reader stops waiting)', () => {
    expect(antigravityUsagePageReady(PAGE)).toBe(true);
    expect(parseAntigravityUsagePage(PAGE, 'owner@example.com', NOW).ok).toBe(true);
    expect(antigravityUsagePageReady('Sign in with Google Choose an account')).toBe(true);
    expect(antigravityUsagePageReady('Loading…')).toBe(false);
  });

  it('a usage page with no window values at all is incomplete', () => {
    const bare = 'Models & Usage owner@example.com Your plan: Google AI Pro Gemini Models Weekly Limit Remaining Five Hour Limit Remaining';
    expect(parseAntigravityUsagePage(bare, 'owner@example.com', NOW)).toEqual({ ok: false, reason: 'incomplete' });
  });
});

describe('D6: a plan line that differs from the recorded plan makes every window unknown', () => {
  const r = parseAntigravityUsagePage(PAGE, 'owner@example.com', NOW);
  if (!r.ok) throw new Error('fixture must parse');

  it('same plan (case/space-insensitive), no recorded plan, or no plan on the page: values kept', () => {
    expect(withPlanCheck(r, 'google  ai pro').planMismatch).toBe(false);
    expect(withPlanCheck(r, null)).toEqual({ reading: r, planMismatch: false });
    expect(withPlanCheck({ ...r, plan: null }, 'Google AI Ultra').planMismatch).toBe(false);
  });

  it('a different plan: every group unknown (never 0 or 100)', () => {
    const m = withPlanCheck(r, 'Google AI Ultra');
    expect(m.planMismatch).toBe(true);
    expect(m.reading.groups).toEqual({ gemini: null, 'claude-gpt': null });
  });
});
