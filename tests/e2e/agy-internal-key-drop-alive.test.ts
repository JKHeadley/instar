/**
 * Round-7 D51 as revised by round-8 D76/D77/P11 — the internal Gemini key is
 * created BY THE AGENT after the owner's one tap (there is no hand-dropped key:
 * it could not be verified), read Free tier off the AI Studio page by the tier
 * reader, then served. Exercises the real pieces together: the owner's consent
 * receipt, the unified key record (D60), the tier reader against a fixture page
 * (only the browser is faked), and the provider through its real transport
 * (only the network is faked). File name kept so earlier references hold.
 */
import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GeminiInternalProvider, GEMINI_INTERNAL_MODEL_ID } from '../../src/providers/gemini-internal/GeminiInternalProvider.js';
import { GeminiInternalKeyRecords, GEMINI_INTERNAL_RECORD_RELATIVE, consentReceiptFor } from '../../src/providers/gemini-internal/internalKeyRecords.js';
import { AiStudioTierVerifier } from '../../src/providers/gemini-internal/aiStudioTierReader.js';
import { AGY_ONLY_ASK_APPROVE } from '../../src/providers/adapters/antigravity-cli/internalProviderRoutes.js';

const PAGE = fs.readFileSync(path.join(process.cwd(), 'tests/fixtures/gemini-internal/aistudio-apikeys-page.txt'), 'utf8');
const FREE_KEY = 'AIzaFAKEfreeKEYxxxxxxxxxxxxxxxxxxxxAb3d';
const PAID_KEY = 'AIzaFAKEpaidKEYxxxxxxxxxxxxxxxxxxxxZz99';
const OWNER = 'person:owner';
const ACCOUNT = 'owner@example.com';
const NOW = Date.parse('2026-12-02T18:00:00Z');
const CLEAN = { attribution: { component: 'MachineWedgeJudge' } };
const registry = { resolve: (_s: string, id?: string) => ({ profile: id === ACCOUNT ? { id: 'owner-google', accounts: [{ service: 'google', identity: ACCOUNT }] } : null, dirExists: true }) };

function setup() {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-key-e2e-'));
  const vault = new Map<string, string>();
  const records = new GeminiInternalKeyRecords(stateDir);
  const fetchImpl = vi.fn(async (url: string) => {
    expect(url).toContain(GEMINI_INTERNAL_MODEL_ID);
    return { status: 200, text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ text: 'no' }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 1 } }) };
  });
  const verifier = new AiStudioTierVerifier({
    readKey: () => vault.get('gemini_api_key_internal') ?? null,
    records: { readVerification: () => records.readVerification(), recordVerification: (i) => records.recordVerification({ ...i, verifiedAt: new Date(NOW - 30_000).toISOString() }) },
    googleAccount: () => ACCOUNT, registry, pages: { readPageText: async () => PAGE }, now: () => NOW, stateDir,
  });
  const provider = new GeminiInternalProvider({
    readKey: () => vault.get('gemini_api_key_internal') ?? null,
    readConsent: () => records.readConsent(),
    readVerification: () => records.readVerification(),
    readProvenance: () => records.readProvenance(),
    isVerifiedOwner: (p) => p === OWNER,
    onNeedsVerification: () => { void verifier.verify('repair'); },
    fetchImpl: fetchImpl as never,
    now: () => NOW,
    stateDir,
  });
  return { stateDir, vault, records, fetchImpl, verifier, provider };
}

describe('agent-created key → read Free tier off the page → one internal call served', () => {
  it('after the owner\'s tap the agent creates the key; it is unused until the page reads Free tier; then one call is served', async () => {
    const { stateDir, vault, records, fetchImpl, verifier, provider } = setup();
    // P24 phase 1 (setup): the consent only.
    records.writeConsent(consentReceiptFor(OWNER, AGY_ONLY_ASK_APPROVE, new Date(NOW - 120_000)));
    vault.set('gemini_api_key_internal', FREE_KEY);
    // A key with no provenance never runs, even before the tier check.
    await expect(provider.evaluate('is this machine stuck?', CLEAN)).rejects.toMatchObject({ reason: 'no-provenance', noDoor: true });
    // P24 phase 2 (first boot): the agent created it in a no-billing project and records its provenance.
    records.recordProvenance({ key: FREE_KEY, projectId: 'gen-lang-client-0123456789', googleAccount: ACCOUNT, createdAt: new Date(NOW - 90_000).toISOString() });

    await expect(provider.evaluate('is this machine stuck?', CLEAN)).rejects.toMatchObject({ reason: 'unverified-tier', noDoor: true });
    expect(fetchImpl).not.toHaveBeenCalled();

    expect(await verifier.verify('repair')).toMatchObject({ ok: true, tier: 'free', projectId: 'gen-lang-client-0123456789' });
    expect(records.readVerification()).toMatchObject({ projectId: 'gen-lang-client-0123456789', keySuffix: 'Ab3d' });

    await expect(provider.evaluate('is this machine stuck?', CLEAN)).resolves.toBe('no');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fs.readFileSync(path.join(stateDir, ...GEMINI_INTERNAL_RECORD_RELATIVE.split('/')), 'utf8')).not.toContain(FREE_KEY);
  });

  it('a consent from someone other than the owner leaves the key unused even when verified', async () => {
    const { vault, records, fetchImpl, verifier, provider } = setup();
    records.writeConsent(consentReceiptFor('person:member', AGY_ONLY_ASK_APPROVE, new Date(NOW - 60_000)));
    vault.set('gemini_api_key_internal', FREE_KEY);
    await verifier.verify('repair');
    await expect(provider.evaluate('q', CLEAN)).rejects.toMatchObject({ reason: 'no-consent' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('D77: a project that still shows a paid tier is never used, and the owner is not asked again', async () => {
    const { vault, records, fetchImpl, verifier, provider } = setup();
    records.writeConsent(consentReceiptFor(OWNER, AGY_ONLY_ASK_APPROVE, new Date(NOW - 60_000)));
    vault.set('gemini_api_key_internal', PAID_KEY);
    records.recordProvenance({ key: PAID_KEY, projectId: 'gen-lang-client-0987654321', googleAccount: ACCOUNT, createdAt: new Date(NOW - 30_000).toISOString() });
    expect(await verifier.verify('repair')).toMatchObject({ ok: true, tier: 'paid' });
    await expect(provider.evaluate('q', CLEAN)).rejects.toMatchObject({ reason: 'unverified-tier' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('P24: a key whose provenance names another consent, key or project never runs', async () => {
    const { vault, records, fetchImpl, verifier, provider } = setup();
    records.writeConsent(consentReceiptFor(OWNER, AGY_ONLY_ASK_APPROVE, new Date(NOW - 300_000)));
    vault.set('gemini_api_key_internal', FREE_KEY);
    records.recordProvenance({ key: FREE_KEY, projectId: 'gen-lang-client-0123456789', googleAccount: ACCOUNT, createdAt: new Date(NOW - 200_000).toISOString() });
    await verifier.verify('repair');
    // a newer consent (phase 1 again) means the key must be created again under it
    records.writeConsent(consentReceiptFor(OWNER, AGY_ONLY_ASK_APPROVE, new Date(NOW - 100_000)));
    await expect(provider.evaluate('q', CLEAN)).rejects.toMatchObject({ reason: 'no-provenance' });
    // a hand-swapped key with a stale provenance
    records.recordProvenance({ key: FREE_KEY, projectId: 'gen-lang-client-0123456789', googleAccount: ACCOUNT, createdAt: new Date(NOW - 50_000).toISOString() });
    vault.set('gemini_api_key_internal', 'AIzaSy-some-other-key-XyZ9');
    await expect(provider.evaluate('q', CLEAN)).rejects.toMatchObject({ reason: 'no-provenance' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('P24: provenance cannot be written before the consent', () => {
    const { records } = setup();
    expect(() => records.recordProvenance({ key: FREE_KEY, projectId: 'p', googleAccount: null })).toThrow(/no consent/);
  });

  it('D76: the Secret Drop path is gone', async () => {
    const mod = await import('../../src/providers/adapters/antigravity-cli/internalKeyAsk.js');
    expect((mod as Record<string, unknown>).droppedKeyReceipt).toBeUndefined();
  });
});
