/**
 * GeminiInternalProvider — the internal Gemini API door for agents whose
 * engine never serves internal checks (Antigravity-only). Round-6 D16 as
 * revised by round-7 D23/D23b (free tier only, verified), D30 (owner-authored
 * text only), D31 (verified-owner consent), D38 (lanes, no-door), D50
 * (caller deadline), D60 (unified record, peer day counts). Both sides of
 * every boundary.
 */
import { provenanceFor } from '../../src/providers/gemini-internal/internalKeyRecords.js';
import { describe, it, expect, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  GeminiInternalProvider,
  GeminiInternalError,
  GeminiInternalBudgetError,
  GEMINI_INTERNAL_SECRET_NAME,
  GEMINI_INTERNAL_LABEL,
  GEMINI_INTERNAL_MODEL_ID,
  GEMINI_INTERNAL_DAILY_COUNT_RELATIVE,
  pacificDateKey,
  dailyShare,
  parseRetryInfoDelayMs,
  ownerAuthoredOnly,
  laneFor,
  backgroundSlots,
} from '../../src/providers/gemini-internal/GeminiInternalProvider.js';
import {
  GeminiInternalKeyRecords,
  consentReceiptFor,
  isValidConsentReceipt,
  keyFingerprint,
  verificationState,
  sha256Hex,
  GEMINI_INTERNAL_RECORD_RELATIVE,
  type GeminiInternalTierVerification,
} from '../../src/providers/gemini-internal/internalKeyRecords.js';
import { classifyRateLimit } from '../../src/core/LlmCircuitBreaker.js';
import { normalizeFramework } from '../../src/monitoring/UsageLedger.js';

const okOutcome = (text = 'yes', usage: Record<string, number> = { promptTokenCount: 120, candidatesTokenCount: 5, thoughtsTokenCount: 40, cachedContentTokenCount: 20 }) => ({
  kind: 'ok' as const, status: 200 as const,
  body: { candidates: [{ content: { parts: [{ text: 'thinking...', thought: true }, { text }] }, finishReason: 'STOP' }], usageMetadata: usage },
});

const KEY = 'k-test-123';
const NOW = Date.parse('2026-12-02T18:00:00Z');
const CONSENT = consentReceiptFor('owner', 'the ask wording', new Date('2026-12-01T22:00:00Z'));
/** Verified free tier, bound to KEY, one hour before NOW. */
const FREE: GeminiInternalTierVerification = { projectId: 'p1', keySuffix: KEY.slice(-4), keyFingerprint: keyFingerprint(KEY), tier: 'free', verifiedAt: '2026-12-02T17:00:00Z', googleAccount: 'a@example.com' };
/** P24 phase 2: the key's provenance, created after the consent, in the verified project. */
const PROV = provenanceFor({ key: KEY, projectId: 'p1', consent: CONSENT, googleAccount: 'a@example.com', createdAt: '2026-12-02T16:00:00Z' });
/** A component audited as carrying no untrusted text (passes D30 without an authorship claim). */
const CLEAN = { attribution: { component: 'MachineWedgeJudge' } };

function provider(over: Partial<ConstructorParameters<typeof GeminiInternalProvider>[0]> = {}, outcome: unknown = okOutcome()) {
  const generateContent = vi.fn(async () => outcome as never);
  const p = new GeminiInternalProvider({
    readKey: () => KEY,
    readConsent: () => CONSENT,
    readVerification: () => FREE, readProvenance: () => PROV,
    transport: { generateContent },
    now: () => NOW,
    ...over,
  });
  return { p, generateContent };
}

describe('GeminiInternalProvider — key, consent, model', () => {
  it('uses its own vault name and never the pay-per-use key', () => {
    expect(GEMINI_INTERNAL_SECRET_NAME).toBe('gemini_api_key_internal');
    const src = fs.readFileSync(path.join(process.cwd(), 'src/providers/gemini-internal/GeminiInternalProvider.ts'), 'utf8');
    expect(src).not.toMatch(/gemini_api_key_payg|GEMINI_PAYG_SECRET_NAME/);
  });

  it('the light model comes from the door table (Gemini 4 Hydrogen)', () => {
    expect(GEMINI_INTERNAL_MODEL_ID).toBe('gemini-4-hydrogen');
  });

  it('no key: refuses before any network call', async () => {
    const { p, generateContent } = provider({ readKey: () => null });
    expect(p.keyPresent()).toBe(false);
    await expect(p.evaluate('q', CLEAN)).rejects.toMatchObject({ reason: 'no-key' });
    expect(generateContent).not.toHaveBeenCalled();
  });

  it('no consent receipt: refuses before touching the key; a valid receipt admits', async () => {
    const readKey = vi.fn(() => 'k');
    const none = provider({ readConsent: () => null, readKey });
    await expect(none.p.evaluate('q', CLEAN)).rejects.toMatchObject({ reason: 'no-consent' });
    expect(readKey).not.toHaveBeenCalled();
    const bad = provider({ readConsent: () => ({ principal: 'owner', wordingSha256: 'nothex', timestamp: 'x' }) });
    await expect(bad.p.evaluate('q', CLEAN)).rejects.toMatchObject({ reason: 'no-consent' });
    await expect(provider().p.evaluate('q', CLEAN)).resolves.toBe('yes');
  });

  it('D31: a receipt whose principal is not the verified owner is no consent', async () => {
    const isVerifiedOwner = (p: string) => p === 'owner';
    await expect(provider({ isVerifiedOwner }).p.evaluate('q', CLEAN)).resolves.toBe('yes');
    const member = provider({ isVerifiedOwner, readConsent: () => consentReceiptFor('person:member', 'w') });
    await expect(member.p.evaluate('q', CLEAN)).rejects.toMatchObject({ reason: 'no-consent' });
    expect(member.generateContent).not.toHaveBeenCalled();
  });

  it('key present: returns the non-thought text and reports model + usage', async () => {
    const { p, generateContent } = provider();
    const onModel = vi.fn();
    const onUsage = vi.fn();
    expect(await p.evaluate('is this rude?', { ...CLEAN, onModel, onUsage, maxTokens: 64 })).toBe('yes');
    expect(generateContent).toHaveBeenCalledWith(GEMINI_INTERNAL_MODEL_ID, expect.objectContaining({
      generationConfig: expect.objectContaining({ maxOutputTokens: 64 }),
    }), KEY, expect.any(Number));
    expect(onModel).toHaveBeenCalledWith({ model: GEMINI_INTERNAL_MODEL_ID, framework: GEMINI_INTERNAL_LABEL });
    expect(onUsage).toHaveBeenCalledWith(expect.objectContaining({
      inputTokens: 120, outputTokens: 45, cachedTokens: 20,
      detail: expect.objectContaining({ input: 100, cacheRead: 20, output: 45, reasoning: 40 }),
    }));
  });

  it('an empty answer is an error, never an empty verdict', async () => {
    await expect(provider({}, okOutcome('')).p.evaluate('q', CLEAN)).rejects.toMatchObject({ reason: 'empty' });
  });

  it('usage is ledgered as a direct API call, not as Gemini CLI', () => {
    expect(normalizeFramework(GEMINI_INTERNAL_LABEL)).toBe('api');
  });
});

describe('D23 — free tier only, verified, bound to the key fingerprint', () => {
  it('verificationState: verified only for a free, fresh record bound to this key', () => {
    expect(verificationState(FREE, KEY, NOW)).toBe('verified');
    expect(verificationState(null, KEY, NOW)).toBe('missing');
    expect(verificationState(FREE, 'another-key', NOW)).toBe('key-changed');
    expect(verificationState({ ...FREE, tier: 'paid' }, KEY, NOW)).toBe('billed');
    expect(verificationState({ ...FREE, tier: 'unknown' }, KEY, NOW)).toBe('billed');
    // 24 h boundary: 23:59 old is fine, 24:01 old has lapsed.
    expect(verificationState({ ...FREE, verifiedAt: new Date(NOW - 24 * 3600_000 + 60_000).toISOString() }, KEY, NOW)).toBe('verified');
    expect(verificationState({ ...FREE, verifiedAt: new Date(NOW - 24 * 3600_000 - 60_000).toISOString() }, KEY, NOW)).toBe('lapsed');
    expect(verificationState({ ...FREE, verifiedAt: new Date(NOW + 3600_000).toISOString() }, KEY, NOW)).toBe('lapsed'); // future-dated
  });

  it('P11: bound to the project id and the displayed key suffix; the fingerprint stays local', async () => {
    const { toReplicatedVerification, displayedKeySuffix } = await import('../../src/providers/gemini-internal/internalKeyRecords.js');
    expect(displayedKeySuffix(KEY)).toBe(KEY.slice(-4));
    const replicated = toReplicatedVerification(FREE);
    expect(replicated).not.toHaveProperty('keyFingerprint');
    expect(verificationState(replicated, KEY, NOW)).toBe('verified'); // a peer checks suffix + project
    expect(verificationState({ ...replicated, keySuffix: 'zzzz' }, KEY, NOW)).toBe('key-changed');
    // same suffix, different key: the local fingerprint catches it
    expect(verificationState(FREE, 'other-key-ending-' + KEY.slice(-4), NOW)).toBe('key-changed');
  });

  it('the fingerprint is sha256 of the key and the record never holds the key', () => {
    expect(keyFingerprint(KEY)).toBe(sha256Hex(KEY));
    expect(JSON.stringify(FREE)).not.toContain(KEY);
  });

  for (const [label, v] of [
    ['never verified', null],
    ['lapsed', { ...FREE, verifiedAt: '2026-11-30T00:00:00Z' }],
    ['billed', { ...FREE, tier: 'paid' as const }],
    ['a different key', { ...FREE, keyFingerprint: keyFingerprint('old-key') }],
  ] as const) {
    it(`${label}: no call, "no door" refusal, and the repair queue is told to re-verify`, async () => {
      const onNeedsVerification = vi.fn();
      const { p, generateContent } = provider({ readVerification: () => v as GeminiInternalTierVerification | null, onNeedsVerification });
      const err = await p.evaluate('q', CLEAN).catch((e: unknown) => e);
      expect(err).toMatchObject({ reason: 'unverified-tier', noDoor: true });
      expect(generateContent).not.toHaveBeenCalled();
      expect(onNeedsVerification).toHaveBeenCalledTimes(1);
      expect(classifyRateLimit((err as Error).message).isLimit).toBe(false);
    });
  }

  it('verified: the call is served and no re-verify is asked', async () => {
    const onNeedsVerification = vi.fn();
    await expect(provider({ onNeedsVerification }).p.evaluate('q', CLEAN)).resolves.toBe('yes');
    expect(onNeedsVerification).not.toHaveBeenCalled();
  });

  it('there is no metered path left in the provider', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/providers/gemini-internal/GeminiInternalProvider.ts'), 'utf8');
    expect(src).not.toMatch(/MeteredSpendGate|settleActual|settleBookingFor|countTokens\(/);
  });
});

describe('D30 — only the owner\'s or the agent\'s own text goes to this door', () => {
  it('a component with no untrusted text is admitted without any claim', () => {
    expect(ownerAuthoredOnly('MachineWedgeJudge')).toBe(true);
  });

  it('exposed components need a code-set authorship of owner, agent, or owner-and-agent', () => {
    for (const a of ['owner', 'agent', 'owner-and-agent']) {
      expect(ownerAuthoredOnly('MessagingToneGate', { authorship: a })).toBe(true);
      expect(ownerAuthoredOnly('TopicSummarizer', { authorship: a })).toBe(true);
    }
    for (const a of [undefined, 'member', 'peer', 'third-party', '', 42]) {
      expect(ownerAuthoredOnly('MessagingToneGate', { authorship: a })).toBe(false);
      expect(ownerAuthoredOnly('MessageSentinel', { authorship: a })).toBe(false);
    }
  });

  it('terminal output, injection-exposed calls and unknown components go to the floor', () => {
    expect(ownerAuthoredOnly('SessionActivitySentinel')).toBe(false); // session output, no claim
    expect(ownerAuthoredOnly('SessionSummarySentinel')).toBe(false);
    expect(ownerAuthoredOnly('MachineWedgeJudge', { injectionExposed: true })).toBe(false);
    expect(ownerAuthoredOnly('MessagingToneGate', { authorship: 'agent', injectionExposed: true })).toBe(false);
    expect(ownerAuthoredOnly('NoSuchComponent', { authorship: 'owner' })).toBe(false);
    expect(ownerAuthoredOnly(undefined)).toBe(false);
  });

  it('evaluate: a member-text call is refused (no door) with no call; the agent\'s own draft and the owner\'s text are served', async () => {
    const { p, generateContent } = provider();
    const err = await p.evaluate('q', { attribution: { component: 'MessageSentinel' } }).catch((e: unknown) => e);
    expect(err).toMatchObject({ reason: 'not-owner-text', noDoor: true });
    expect(generateContent).not.toHaveBeenCalled();
    await expect(p.evaluate('q', { attribution: { component: 'MessagingToneGate', gating: true, authorship: 'agent' } })).resolves.toBe('yes');
    await expect(p.evaluate('q', { attribution: { component: 'MessageSentinel', authorship: 'owner' } })).resolves.toBe('yes');
  });

  it('laneFor honours the F5 interactive lane too', () => {
    expect(laneFor({ attribution: { component: 'x', lane: 'interactive' } })).toBe('interactive');
  });
});

describe('pacing targets (D62), daily share, Pacific day', () => {
  const GATE = { attribution: { component: 'MachineWedgeJudge', gating: true } };

  it('D62: a background call at the per-minute target is shed (no wait, no call)', async () => {
    const { p, generateContent } = provider({ perMinute: 2 }); // background part of 2 = 1
    await p.evaluate('a', CLEAN);
    const err = await p.evaluate('b', CLEAN).catch((e: unknown) => e);
    expect(err).toMatchObject({ reason: 'background-shed', noDoor: true });
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it('D62: a gate call past the per-minute target is served', async () => {
    const { p, generateContent } = provider({ perMinute: 2 });
    for (const x of ['a', 'b', 'c', 'd', 'e']) await expect(p.evaluate(x, GATE)).resolves.toBe('yes');
    expect(generateContent).toHaveBeenCalledTimes(5);
  });

  it('D62: a gate call past the daily target is served; a background call there is refused', async () => {
    const { p } = provider({ perDay: 2, perMinute: 100 });
    await p.evaluate('a', CLEAN);
    await p.evaluate('b', GATE);
    await expect(p.evaluate('c', CLEAN)).rejects.toMatchObject({ reason: 'daily-share-spent', noDoor: true });
    await expect(p.evaluate('d', GATE)).resolves.toBe('yes');
    await expect(p.evaluate('e', { attribution: { component: 'MachineWedgeJudge', lane: 'interactive' } })).resolves.toBe('yes'); // owner-facing F5 lane
  });

  it('D62: gate calls count toward the target, so background sees the room they used', async () => {
    const { p } = provider({ perMinute: 10 }); // background part 6
    for (let i = 0; i < 6; i++) await p.evaluate(`g${i}`, GATE);
    await expect(p.evaluate('bg', CLEAN)).rejects.toMatchObject({ reason: 'background-shed' });
  });

  it('D62: Google\'s 429 is the only hard stop — every lane holds for the RetryInfo delay, then resumes', async () => {
    let t = NOW;
    let status = 429;
    const body429 = JSON.stringify({ error: { details: [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '20s' }] } });
    const okBody = JSON.stringify({ candidates: [{ content: { parts: [{ text: 'yes' }] } }] });
    const fetchImpl = vi.fn(async () => ({ status, text: async () => (status === 429 ? body429 : okBody) }));
    const p = new GeminiInternalProvider({ readKey: () => KEY, readConsent: () => CONSENT, readVerification: () => FREE, readProvenance: () => PROV, fetchImpl, now: () => t });
    await expect(p.evaluate('a', GATE)).rejects.toMatchObject({ reason: 'google-rate-limit', retryAfterMs: 20_000 });
    status = 200;
    t += 10_000;
    // D96: for a gate it is a provider error (router swaps or fails closed); for an advisory call, the floor.
    await expect(p.evaluate('b', GATE)).rejects.toMatchObject({ reason: 'google-hold', noDoor: false, lane: 'interactive' });
    await expect(p.evaluate('c', CLEAN)).rejects.toMatchObject({ reason: 'google-hold', noDoor: true, lane: 'background' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    t += 10_001;
    await expect(p.evaluate('d', GATE)).resolves.toBe('yes');
  });

  it('local budget errors never look like a rate limit to the shared breaker', async () => {
    const t = Date.parse('2026-12-02T18:00:00Z');
    const { p } = provider({ perDay: 1, perMinute: 100, now: () => t });
    await p.evaluate('a', CLEAN);
    const err = await p.evaluate('b', CLEAN).catch((e: Error) => e);
    expect(err).toBeInstanceOf(GeminiInternalBudgetError);
    expect(classifyRateLimit((err as Error).message).isLimit).toBe(false);
    for (const e of [
      new GeminiInternalBudgetError('background-shed', 'this minute\'s background slots are used; simple rules answer this one'),
      new GeminiInternalBudgetError('google-hold', 'Google asked this key to pause for 12s more; simple rules answer meanwhile'),
    ]) expect(classifyRateLimit(e.message).isLimit).toBe(false);
  });

  it('daily share resets at midnight Pacific, not UTC', async () => {
    // 2026-12-03T07:30Z is still Dec 2 in Los Angeles (UTC-8).
    let t = Date.parse('2026-12-02T23:00:00Z');
    const { p } = provider({ perDay: 1, perMinute: 100, now: () => t });
    await p.evaluate('a', CLEAN);
    t = Date.parse('2026-12-03T07:30:00Z');
    await expect(p.evaluate('b', CLEAN)).rejects.toBeInstanceOf(GeminiInternalBudgetError);
    t = Date.parse('2026-12-03T08:01:00Z');
    await expect(p.evaluate('c', CLEAN)).resolves.toBe('yes');
    expect(pacificDateKey(Date.parse('2026-12-03T07:30:00Z'))).toBe('2026-12-02');
    expect(pacificDateKey(Date.parse('2026-12-03T08:01:00Z'))).toBe('2026-12-03');
  });

  it('without a peer count, the daily cap is split across live machines holding the key', async () => {
    expect(dailyShare(1000, 1)).toBe(1000);
    expect(dailyShare(1000, 3)).toBe(333);
    expect(dailyShare(1000, 0)).toBe(1000);
    expect(dailyShare(2, 5)).toBe(1);
    const t = Date.parse('2026-12-02T18:00:00Z');
    const { p } = provider({ perDay: 4, perMinute: 100, now: () => t, liveMachinesHoldingKey: () => 2 });
    await p.evaluate('a', CLEAN);
    await p.evaluate('b', CLEAN);
    await expect(p.evaluate('c', CLEAN)).rejects.toMatchObject({ reason: 'daily-share-spent' });
  });

  it('the daily count persists under state/ and survives a new provider instance', async () => {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gi-state-'));
    const t = Date.parse('2026-12-02T18:00:00Z');
    const a = provider({ perDay: 2, perMinute: 100, now: () => t, stateDir }).p;
    await a.evaluate('a', CLEAN);
    await a.evaluate('b', CLEAN);
    const file = path.join(stateDir, ...GEMINI_INTERNAL_DAILY_COUNT_RELATIVE.split('/'));
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual({ date: '2026-12-02', count: 2 });
    const b = provider({ perDay: 2, perMinute: 100, now: () => t, stateDir }).p;
    await expect(b.evaluate('c', CLEAN)).rejects.toMatchObject({ reason: 'daily-share-spent' });
    // A count from another day does not carry over.
    const c = provider({ perDay: 2, perMinute: 100, now: () => Date.parse('2026-12-03T18:00:00Z'), stateDir, readVerification: () => ({ ...FREE, verifiedAt: '2026-12-03T17:00:00Z' }) }).p;
    await expect(c.evaluate('d', CLEAN)).resolves.toBe('yes');
  });

  it('D60: with peer counts, the daily limit is local + peers against the whole cap; dayCount() serves the local count', async () => {
    let peers = 2;
    const { p } = provider({ perDay: 4, perMinute: 100, peerDayCount: () => peers, liveMachinesHoldingKey: () => 3 });
    await p.evaluate('a', CLEAN);
    expect(p.dayCount()).toEqual({ day: '2026-12-02', count: 1 });
    await expect(p.evaluate('b', CLEAN)).resolves.toBe('yes'); // 1 + 2 < 4
    await expect(p.evaluate('c', CLEAN)).rejects.toMatchObject({ reason: 'daily-share-spent', noDoor: true }); // 2 + 2 >= 4
    peers = 0;
    await expect(p.evaluate('d', CLEAN)).resolves.toBe('yes');
  });

  it('D38: the per-minute budget is divided by live holders; background keeps a reserve for the gate and is shed', async () => {
    expect(backgroundSlots(10)).toBe(6);
    expect(backgroundSlots(5)).toBe(3);
    expect(backgroundSlots(1)).toBe(1);
    const { p } = provider({ perMinute: 10, liveMachinesHoldingKey: () => 2 }); // 5 a minute here, 3 for background
    for (const x of ['a', 'b', 'c']) await p.evaluate(x, CLEAN);
    const shed = await p.evaluate('d', CLEAN).catch((e: unknown) => e);
    expect(shed).toMatchObject({ reason: 'background-shed', noDoor: true });
    const GATE = { attribution: { component: 'MachineWedgeJudge', gating: true } };
    await expect(p.evaluate('e', GATE)).resolves.toBe('yes'); // the gate's reserve
    await expect(p.evaluate('f', GATE)).resolves.toBe('yes');
  });

  it('laneFor: gating calls and gate-category calls go first; everything else is background', () => {
    expect(laneFor({ attribution: { component: 'x', gating: true } })).toBe('interactive');
    expect(laneFor({ attribution: { component: 'x', category: 'gate' } })).toBe('interactive');
    expect(laneFor({ attribution: { component: 'x', category: 'sentinel' } })).toBe('background');
    expect(laneFor(undefined)).toBe('background');
  });

  it('D50: nothing waits on the pacer, and the request gets the caller\'s own timeout', async () => {
    const { p, generateContent } = provider({ perMinute: 1 });
    await p.evaluate('a', { ...GATE, timeoutMs: 5_000 });
    await p.evaluate('b', { ...GATE, timeoutMs: 5_000 }); // past the target, served at once
    expect(generateContent).toHaveBeenLastCalledWith(GEMINI_INTERNAL_MODEL_ID, expect.anything(), KEY, 5_000);
    const src = fs.readFileSync(path.join(process.cwd(), 'src/providers/gemini-internal/GeminiInternalProvider.ts'), 'utf8');
    expect(src).not.toMatch(/await this\.sleep|setTimeout\(/);
  });
});

describe('Google 429 and other failures', () => {
  it('parses RetryInfo retryDelay; absent or malformed is undefined', () => {
    const body = JSON.stringify({ error: { status: 'RESOURCE_EXHAUSTED', details: [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '12s' }] } });
    expect(parseRetryInfoDelayMs(body)).toBe(12_000);
    expect(parseRetryInfoDelayMs(JSON.stringify({ error: { details: [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '0.2s' }] } }))).toBe(1_000);
    expect(parseRetryInfoDelayMs(JSON.stringify({ error: {} }))).toBeUndefined();
    expect(parseRetryInfoDelayMs('not json')).toBeUndefined();
    expect(parseRetryInfoDelayMs(null)).toBeUndefined();
  });

  it('a real 429 carries retryAfterMs and trips the breaker for exactly that long', async () => {
    const body = JSON.stringify({ error: { status: 'RESOURCE_EXHAUSTED', details: [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '12s' }] } });
    const fetchImpl = vi.fn(async () => ({ status: 429, text: async () => body }));
    const onNeedsVerification = vi.fn();
    const p = new GeminiInternalProvider({
      readKey: () => KEY, readConsent: () => CONSENT, readVerification: () => FREE, readProvenance: () => PROV, fetchImpl, now: () => NOW, onNeedsVerification,
    });
    const err = await p.evaluate('q', CLEAN).catch((e: unknown) => e);
    // D23b: a 429 re-checks the tier.
    expect(onNeedsVerification).toHaveBeenCalledWith('google-429');
    expect(err).toBeInstanceOf(GeminiInternalError);
    expect(err).toMatchObject({ reason: 'google-rate-limit', retryAfterMs: 12_000 });
    const c = classifyRateLimit((err as Error).message);
    expect(c.isLimit).toBe(true);
    expect(c.retryAfterMs).toBe(12_000);
    expect(String(err)).not.toContain(KEY);
  });

  it('other rejections and failures throw key-free errors', async () => {
    await expect(provider({}, { kind: 'rejected', status: 403, errorCode: 'PERMISSION_DENIED' }).p.evaluate('q', CLEAN)).rejects.toMatchObject({ reason: 'rejected' });
    const err = await provider({}, { kind: 'post-send-failure', status: null, reason: 'timeout' }).p.evaluate('q', CLEAN).catch((e: Error) => e);
    expect(err).toMatchObject({ reason: 'failed', noDoor: false });
    expect(String(err)).not.toContain(KEY);
  });

  it('an aborted signal refuses before the call', async () => {
    const ctl = new AbortController(); ctl.abort();
    const { p, generateContent } = provider();
    await expect(p.evaluate('q', { ...CLEAN, signal: ctl.signal })).rejects.toMatchObject({ reason: 'aborted' });
    expect(generateContent).not.toHaveBeenCalled();
  });
});

describe('key records store (D60: one record, replicated with the key)', () => {
  it('round-trips consent and verification in ONE record that never holds the key', () => {
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gi-rec-'));
    const rec = new GeminiInternalKeyRecords(stateDir);
    expect(rec.readVerification()).toBeNull();
    expect(rec.readConsent()).toBeNull();
    rec.recordVerification({ key: KEY, projectId: 'p', tier: 'free', googleAccount: 'a@example.com', verifiedAt: '2026-12-02T17:00:00Z' });
    rec.writeConsent(CONSENT);
    expect(rec.readConsent()).toEqual(CONSENT);
    expect(verificationState(rec.readVerification(), KEY, NOW)).toBe('verified');
    const raw = fs.readFileSync(path.join(stateDir, ...GEMINI_INTERNAL_RECORD_RELATIVE.split('/')), 'utf8');
    expect(raw).not.toContain(KEY);
    expect(JSON.parse(raw)).toMatchObject({ version: 1, consent: CONSENT, verification: { keyFingerprint: keyFingerprint(KEY) } });
    expect(() => rec.writeConsent({ principal: '', wordingSha256: 'x', timestamp: 'y' })).toThrow();
    expect(CONSENT.wordingSha256).toBe(sha256Hex('the ask wording'));
    expect(isValidConsentReceipt(CONSENT)).toBe(true);
  });

  it('works over a vault-style backing (what replicates with the key)', () => {
    let stored: string | null = null;
    const rec = new GeminiInternalKeyRecords({ read: () => stored, write: (j) => { stored = j; } });
    rec.writeConsent(CONSENT);
    rec.recordVerification({ key: KEY, projectId: 'p', tier: 'free', googleAccount: null });
    const other = new GeminiInternalKeyRecords({ read: () => stored, write: () => {} }); // "another machine"
    expect(other.readConsent()).toEqual(CONSENT);
    expect(other.readVerification()?.keyFingerprint).toBe(keyFingerprint(KEY));
  });

  it('a garbled record reads as empty (refuses), never throws', () => {
    const rec = new GeminiInternalKeyRecords({ read: () => '{not json', write: () => {} });
    expect(rec.readConsent()).toBeNull();
    expect(rec.readVerification()).toBeNull();
  });
});

describe('server wiring', () => {
  it('the internal Gemini door is tried after enabled engines and before widened ones', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/commands/server.ts'), 'utf8') + fs.readFileSync(path.join(process.cwd(), 'src/commands/antigravityWiring.ts'), 'utf8');
    expect(src).toContain("await import('../providers/gemini-internal/GeminiInternalProvider.js')");
    expect(src).toMatch(/if \(widened\) \{\s*const gi = await fallbackPlan\.tryGeminiInternal\(\);/);
    expect(src).toContain('geminiInternalKeyPresent: internalGeminiKeyPresent');
    expect(src).toContain("internalServedBy === 'gemini-api-internal'");
  });

  // Helper A wires these (requests-D.md); this test fails until the provider is built with them.
  it('the provider is built with consent, verification, owner check and peer counts (D23/D31/D60)', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/commands/server.ts'), 'utf8') + fs.readFileSync(path.join(process.cwd(), 'src/commands/antigravityWiring.ts'), 'utf8');
    expect(src).toContain('readConsent:');
    expect(src).toContain('readVerification:');
    expect(src).toContain('isVerifiedOwner:');
    expect(src).toContain('onNeedsVerification:');
    expect(src).toContain('peerDayCount:');
    expect(src).toContain('liveMachinesHoldingKey:');
  });
});

describe('D96 — a pacer refusal is a provider error; gating calls go through failureSwap', () => {
  async function heldProvider() {
    let t = NOW;
    const body429 = JSON.stringify({ error: { details: [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '30s' }] } });
    const fetchImpl = vi.fn(async () => ({ status: 429, text: async () => body429 }));
    const p = new GeminiInternalProvider({ readKey: () => KEY, readConsent: () => CONSENT, readVerification: () => FREE, readProvenance: () => PROV, fetchImpl, now: () => t });
    await p.evaluate('first', { attribution: { component: 'MachineWedgeJudge', gating: true } }).catch(() => undefined); // Google said 429
    t += 1_000;
    return p;
  }

  it('a pacer-refused GATING call is swapped by the router to the next door', async () => {
    const { IntelligenceRouter } = await import('../../src/core/IntelligenceRouter.js');
    const p = await heldProvider();
    const swap = { evaluate: vi.fn(async () => 'swapped-verdict') };
    const router = new IntelligenceRouter({
      defaultProvider: p, defaultFramework: 'claude-code',
      resolveConfig: () => ({ failureSwap: ['codex-cli'] }), buildProvider: (fw: string) => (fw === 'codex-cli' ? swap : null),
    } as never);
    await expect(router.evaluate('is it safe?', { attribution: { component: 'MessagingToneGate', gating: true } })).resolves.toBe('swapped-verdict');
  });

  it('with no other door, the gating call fails closed (the caller takes its safe verdict)', async () => {
    const { IntelligenceRouter } = await import('../../src/core/IntelligenceRouter.js');
    const p = await heldProvider();
    const router = new IntelligenceRouter({ defaultProvider: p, defaultFramework: 'claude-code', resolveConfig: () => ({}), buildProvider: () => null } as never);
    // the tone gate's own contract: an error from its provider = hold the message (fail closed)
    const safeVerdict = await router.evaluate('is it safe?', { attribution: { component: 'MessagingToneGate', gating: true } }).then(() => 'sent', () => 'held');
    expect(safeVerdict).toBe('held');
  });

  it('an ADVISORY call refused by the pacer is "no door" (the deterministic floor answers)', async () => {
    const { p } = provider({ perMinute: 1 });
    await p.evaluate('a', CLEAN).catch(() => undefined);
    const err = await p.evaluate('b', CLEAN).catch((e: unknown) => e);
    expect(err).toMatchObject({ reason: 'background-shed', noDoor: true });
  });
});

describe('D97 — sheds recorded by lane; targets raised only when there were sheds and no Google 429s', () => {
  it('each shed is logged with its lane and sent to the usage ledger', async () => {
    const { GeminiPaceLog, shedLedgerInvocation } = await import('../../src/providers/gemini-internal/paceLog.js');
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gi-pace-'));
    const paceLog = new GeminiPaceLog(stateDir, () => NOW);
    const onShed = vi.fn();
    const { p } = provider({ perMinute: 2, paceLog, onShed });
    await p.evaluate('a', CLEAN);
    await p.evaluate('b', CLEAN).catch(() => undefined);
    expect(onShed).toHaveBeenCalledWith(expect.objectContaining({ lane: 'background', reason: 'background-shed' }));
    expect(paceLog.week()).toMatchObject({ sheds: 1, background: 1, interactive: 0, google429: 0 });
    expect(paceLog.weeklyLine()).toMatch(/1 quick check this week used simple rules/);
    expect(shedLedgerInvocation({ lane: 'background', reason: 'background-shed', at: NOW })).toMatchObject({ feature: 'gemini-internal-shed:background:background-shed', framework: 'gemini-api-internal', outcome: 'error' });
  });

  it('sheds with zero 429s over 7 days: the agent raises the targets with a logged reason, at most weekly', async () => {
    const { GeminiPaceLog } = await import('../../src/providers/gemini-internal/paceLog.js');
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gi-pace-'));
    let t = NOW;
    const paceLog = new GeminiPaceLog(stateDir, () => t);
    paceLog.recordShed('background');
    const log = vi.fn();
    const { p } = provider({ paceLog, now: () => t });
    expect(p.tuneTargets(log)).toEqual({ perMinute: 13, perDay: 1250 });
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/raised to 13\/min and 1250\/day: 1 pacing sheds and zero Google 429s/));
    expect(paceLog.readTargets()).toMatchObject({ perMinute: 13, perDay: 1250, reason: expect.stringMatching(/zero Google 429s/) });
    expect(p.tuneTargets(log)).toBeNull(); // not twice in a week
    // a new provider picks up the raised targets
    const fresh = new GeminiInternalProvider({ readKey: () => KEY, readConsent: () => CONSENT, readVerification: () => FREE, readProvenance: () => PROV, fetchImpl: vi.fn() as never, paceLog, now: () => t });
    expect((fresh as unknown as { perMinute: number }).perMinute).toBe(13);
    t += 8 * 86_400_000;
    expect(p.tuneTargets(log)).toBeNull(); // the old sheds have aged out: no sheds, no raise
  });

  it('any Google 429 in the window, or no sheds, means no raise', async () => {
    const { GeminiPaceLog } = await import('../../src/providers/gemini-internal/paceLog.js');
    const a = new GeminiPaceLog(fs.mkdtempSync(path.join(os.tmpdir(), 'gi-pace-')), () => NOW);
    a.recordShed('background'); a.recordShed('interactive'); a.record429();
    expect(a.tune({ perMinute: 10, perDay: 1000 }, { perMinute: 10, perDay: 1000 })).toBeNull();
    const b = new GeminiPaceLog(fs.mkdtempSync(path.join(os.tmpdir(), 'gi-pace-')), () => NOW);
    expect(b.tune({ perMinute: 10, perDay: 1000 }, { perMinute: 10, perDay: 1000 })).toBeNull();
  });

  it('the raise stops at the 4x runaway ceiling', async () => {
    const { GeminiPaceLog } = await import('../../src/providers/gemini-internal/paceLog.js');
    const c = new GeminiPaceLog(fs.mkdtempSync(path.join(os.tmpdir(), 'gi-pace-')), () => NOW);
    c.recordShed('background');
    const log = vi.fn();
    expect(c.tune({ perMinute: 40, perDay: 4000 }, { perMinute: 10, perDay: 1000 }, log)).toBeNull();
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/runaway ceiling/));
  });

  it('a 429 is counted by the provider', async () => {
    const { GeminiPaceLog } = await import('../../src/providers/gemini-internal/paceLog.js');
    const paceLog = new GeminiPaceLog(fs.mkdtempSync(path.join(os.tmpdir(), 'gi-pace-')), () => NOW);
    const fetchImpl = vi.fn(async () => ({ status: 429, text: async () => '{}' }));
    const p = new GeminiInternalProvider({ readKey: () => KEY, readConsent: () => CONSENT, readVerification: () => FREE, readProvenance: () => PROV, fetchImpl, now: () => NOW, paceLog });
    await p.evaluate('x', CLEAN).catch(() => undefined);
    expect(paceLog.week().google429).toBe(1);
  });
});

describe('D101 — an internal request can never select the paid key', () => {
  it('P22: with distinct internal, pay-per-use and plain keys in the vault, only the internal value reaches the transport', async () => {
    expect(GEMINI_INTERNAL_SECRET_NAME).toBe('gemini_api_key_internal');
    const INTERNAL = KEY;
    const vault = new Map<string, string>([
      ['gemini_api_key_internal', INTERNAL],
      ['gemini_api_key_payg', 'AIzaPAYG-distinct-paid-value-0000000000'],
      ['gemini_api_key', 'AIzaPLAIN-distinct-plain-value-111111111'],
    ]);
    const seen: string[] = [];
    const generateContent = vi.fn(async (_m: string, _b: unknown, k: string) => { seen.push(k); return okOutcome() as never; });
    const p = new GeminiInternalProvider({
      readKey: () => vault.get(GEMINI_INTERNAL_SECRET_NAME) ?? null,
      readConsent: () => CONSENT, readVerification: () => FREE, readProvenance: () => PROV, transport: { generateContent }, now: () => NOW,
    });
    await p.evaluate('q', { attribution: { component: 'MachineWedgeJudge', gating: true } });
    await p.evaluate('q2', { attribution: { component: 'MachineWedgeJudge', model: 'capable' } as never, model: 'capable' } as never);
    expect(seen).toEqual([INTERNAL, INTERNAL]);
    expect(seen).not.toContain(vault.get('gemini_api_key_payg'));
    expect(seen).not.toContain(vault.get('gemini_api_key'));
  });

  it('with only the pay-per-use and plain keys present, the door refuses before any network call', async () => {
    const vault = new Map<string, string>([['gemini_api_key_payg', 'AIzaPAYG-x'], ['gemini_api_key', 'AIzaPLAIN-y']]);
    const fetchImpl = vi.fn();
    const p = new GeminiInternalProvider({
      readKey: () => vault.get(GEMINI_INTERNAL_SECRET_NAME) ?? null,
      readConsent: () => CONSENT, readVerification: () => FREE, readProvenance: () => PROV, fetchImpl: fetchImpl as never, now: () => NOW,
    });
    await expect(p.evaluate('q', { attribution: { component: 'MachineWedgeJudge', gating: true } })).rejects.toMatchObject({ reason: 'no-key' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('no option, attribution or model setting carries a key name: the provider source names no other secret', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/providers/gemini-internal/GeminiInternalProvider.ts'), 'utf8');
    const names = new Set((src.match(/gemini_api_key[a-z_]*/g) ?? []));
    expect([...names]).toEqual(['gemini_api_key_internal']);
  });

  it('every place that builds the internal door reads the internal key name only', () => {
    const server = fs.readFileSync(path.join(process.cwd(), 'src/commands/server.ts'), 'utf8') + fs.readFileSync(path.join(process.cwd(), 'src/commands/antigravityWiring.ts'), 'utf8');
    const at = server.indexOf('new GeminiInternalProvider(');
    expect(at).toBeGreaterThan(0);
    const block = server.slice(at, at + 400);
    expect(block).toContain('get(GEMINI_INTERNAL_SECRET_NAME)');
    expect(block).not.toMatch(/'gemini_api_key'|GEMINI_PAYG_SECRET_NAME|gemini_api_key_payg/);
  });
});

describe('D104 — the pacer sheds only advisory calls; gating calls stop only at Google\'s 429', () => {
  it('a background-lane gating call over the target is admitted (and counted)', async () => {
    const { p, generateContent } = provider({ perMinute: 1, perDay: 1 });
    await p.evaluate('a', CLEAN); // uses the whole target
    await expect(p.evaluate('b', CLEAN)).rejects.toMatchObject({ reason: 'daily-share-spent', noDoor: true });
    const BG_GATE = { attribution: { component: 'MachineWedgeJudge', gating: true, lane: 'background' as const, authorship: 'agent' as const } };
    await expect(p.evaluate('gate over target', BG_GATE as never)).resolves.toBeTypeOf('string');
    await expect(p.evaluate('gate again', BG_GATE as never)).resolves.toBeTypeOf('string');
    expect(generateContent).toHaveBeenCalledTimes(3);
    expect(p.dayCount().count).toBe(3);
  });

  it('while shedding with no 429 in the last hour, 1 in 10 shed advisory calls goes through as a probe', async () => {
    const { p, generateContent } = provider({ perMinute: 100, perDay: 1 });
    await p.evaluate('a', CLEAN);
    let refused = 0;
    for (let i = 0; i < 10; i++) await p.evaluate(`x${i}`, CLEAN).catch(() => { refused += 1; });
    expect(refused).toBe(9);
    expect(p.probeCount()).toBe(1);
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it('no probe within an hour of a Google 429', async () => {
    let t = NOW;
    let status = 429;
    const okBody = JSON.stringify({ candidates: [{ content: { parts: [{ text: 'yes' }] } }] });
    const fetchImpl = vi.fn(async () => ({ status, text: async () => (status === 429 ? '{}' : okBody) }));
    const p = new GeminiInternalProvider({ readKey: () => KEY, readConsent: () => CONSENT, readVerification: () => FREE, readProvenance: () => PROV, fetchImpl, now: () => t, perDay: 1 });
    await p.evaluate('a', CLEAN).catch(() => undefined); // 429, counted
    status = 200;
    t += 120_000; // past the 60 s default hold, inside the quiet hour
    for (let i = 0; i < 12; i++) await p.evaluate(`x${i}`, CLEAN).catch(() => undefined);
    expect(p.probeCount()).toBe(0);
  });
});

describe('P19 — a billing-type 429 triggers an immediate tier re-check', () => {
  it('classifies billing bodies, not plain rate limits', async () => {
    const { isBillingType429 } = await import('../../src/providers/gemini-internal/GeminiInternalProvider.js');
    expect(isBillingType429('{"error":{"message":"This project requires billing to be enabled"}}')).toBe(true);
    expect(isBillingType429('{"error":{"message":"Your prepayment credits are depleted"}}')).toBe(true);
    expect(isBillingType429('{"error":{"message":"Resource has been exhausted (e.g. check quota)."}}')).toBe(false);
  });

  it('calls the re-check now and keeps the key on the floor until a newer tier reading arrives', async () => {
    let t = NOW;
    let status = 429;
    let verification = FREE;
    const okBody = JSON.stringify({ candidates: [{ content: { parts: [{ text: 'yes' }] } }] });
    const body = JSON.stringify({ error: { message: 'Billing account required for this request' } });
    const fetchImpl = vi.fn(async () => ({ status, text: async () => (status === 429 ? body : okBody) }));
    const onTierRecheckNow = vi.fn();
    const onNeedsVerification = vi.fn();
    const p = new GeminiInternalProvider({ readKey: () => KEY, readConsent: () => CONSENT, readVerification: () => verification, readProvenance: () => PROV, fetchImpl, now: () => t, onTierRecheckNow, onNeedsVerification });
    await p.evaluate('a', CLEAN).catch(() => undefined);
    expect(onTierRecheckNow).toHaveBeenCalledWith('billing-429');
    expect(onNeedsVerification).toHaveBeenCalledWith('google-429-billing');
    status = 200;
    t += 120_000;
    await expect(p.evaluate('b', CLEAN)).rejects.toMatchObject({ reason: 'unverified-tier', noDoor: true });
    verification = { ...FREE, verifiedAt: new Date(t).toISOString() };
    await expect(p.evaluate('c', CLEAN)).resolves.toBeTypeOf('string');
  });
});

describe('P24 — consent is two-phase: the provider needs the consent AND the key\'s provenance', () => {
  it('no provenance, a provenance for another key, consent or project: refused before any call ("no door")', async () => {
    const other = consentReceiptFor('owner', 'the ask wording', new Date('2026-12-02T10:00:00Z'));
    const cases: Array<[string, unknown]> = [
      ['missing', null],
      ['another key', provenanceFor({ key: 'AIzaOTHERkeyxxxxxxxxxxxxxxxxxxxxxxQQQQ', projectId: 'p1', consent: CONSENT, googleAccount: null })],
      ['another consent', provenanceFor({ key: KEY, projectId: 'p1', consent: other, googleAccount: null })],
      ['another project', provenanceFor({ key: KEY, projectId: 'p2', consent: CONSENT, googleAccount: null, createdAt: '2026-12-02T16:00:00Z' })],
      ['created before the yes', provenanceFor({ key: KEY, projectId: 'p1', consent: CONSENT, googleAccount: null, createdAt: '2026-12-01T21:00:00Z' })],
    ];
    for (const [label, prov] of cases) {
      const onNeedsVerification = vi.fn();
      const { p, generateContent } = provider({ readProvenance: () => prov as never, onNeedsVerification });
      const err = await p.evaluate('q', CLEAN).catch((e: unknown) => e);
      expect(err, label).toMatchObject({ reason: 'no-provenance', noDoor: true });
      expect(generateContent).not.toHaveBeenCalled();
      // Only a project mismatch is repaired by re-reading the tier; an unprovenanced key is never tier-verified.
      if (label === 'another project') expect(onNeedsVerification, label).toHaveBeenCalledTimes(1);
      else expect(onNeedsVerification, label).not.toHaveBeenCalled();
    }
  });

  it('with both phases present the call is served; the replicated provenance carries no fingerprint', async () => {
    const { toReplicatedProvenance } = await import('../../src/providers/gemini-internal/internalKeyRecords.js');
    const { p, generateContent } = provider();
    await p.evaluate('q', CLEAN);
    expect(generateContent).toHaveBeenCalledTimes(1);
    expect(toReplicatedProvenance(PROV).keyFingerprint).toBeUndefined();
    expect(JSON.stringify(PROV)).not.toContain(KEY);
  });
});
