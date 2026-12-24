import { describe, expect, it, vi } from 'vitest';
import { runPasskeyColdProof, transportDetailOf, type ProofBrowser } from '../../src/core/PasskeyColdProof.js';
import type { ReloginBrowserSnapshot } from '../../src/core/AnthropicReloginBrowserDriver.js';

// A transport failure keeps its stable reason (`transport:<class>`) and adds only the browser driver's own
// fixed error code and the stage reached. Any other error text (a CDP error's free text, a wrapped error) can
// carry a URL, an account or a key, so it is recorded only as a fixed category, in the result and in the log:
// 'cdp-timeout:other-method' for a cdp-timeout: text naming no method the driver sends, else 'unlisted'.

const EMAIL = 'a@example.com';
const RECORD = { credentialId: 'cred-1', rpId: 'google.com', privateKey: 'pk-SECRET-KEY', userHandle: 'uh', signCount: 0 };
const INPUT = { canonicalEmail: EMAIL, record: RECORD, signInUrl: 'https://accounts.google.com/v3/signin/identifier', signOutUrl: 'https://accounts.google.com/Logout' };
const snap = (pageClass: ReloginBrowserSnapshot['pageClass']): ReloginBrowserSnapshot =>
  ({ origin: 'https://accounts.google.com', pageClass, expectedAccountVisible: false, hasGoogleSignIn: false, hasNext: true, hasAuthorize: false, requestedScopes: [] });

/** A browser whose `failOn` method throws `error`; every other call succeeds on an identifier page. */
function browserThrowing(failOn: keyof ProofBrowser, error: unknown): ProofBrowser {
  const ok = async () => {};
  const b: ProofBrowser = {
    open: vi.fn(ok), navigateTo: vi.fn(ok), clearBrowsingData: vi.fn(ok), snapshot: vi.fn(async () => snap('google-account-identity')),
    click: vi.fn(ok), chooseExpectedAccount: vi.fn(ok), fillPublic: vi.fn(ok), wait: vi.fn(ok), addCredential: vi.fn(ok),
    removeCredential: vi.fn(ok), credentialCount: vi.fn(async () => 1), observedAssertion: vi.fn(() => false),
    readSignedInIdentity: vi.fn(async () => 'none' as const), close: vi.fn(ok),
  };
  (b as unknown as Record<string, unknown>)[failOn] = vi.fn(async () => { throw error; });
  return b;
}

async function prove(failOn: keyof ProofBrowser, error: unknown) {
  const log: string[] = [];
  const r = await runPasskeyColdProof({ openBrowser: () => browserThrowing(failOn, error), log: (l) => log.push(l) }, INPUT);
  return { r, log: log.join('\n') };
}

describe('a transport failure names the driver code and the stage, never the raw error', () => {
  it.each([
    ['open', 'cdp-timeout:Target.setAutoAttach', 'blank-page'],
    ['clearBrowsingData', 'chrome-launch-timeout', 'clear-data'],
    ['navigateTo', 'browser-navigation-timeout', 'sign-in-page'],
    ['snapshot', 'chrome-target-list-503', 'first-read'],
    ['addCredential', 'passkey-origin-not-allowed', 'add-credential'],
  ] as const)('%s throwing %s: reason stays transport:Error, detail is the code, stage is %s', async (failOn, code, stage) => {
    const { r, log } = await prove(failOn, new Error(code));
    expect(r).toMatchObject({ outcome: 'unknown', reason: 'transport:Error', transportDetail: code, transportStage: stage });
    expect(log).toContain(`transport error — unknown (transport:Error; ${code} at ${stage})`);
  });

  it.each([
    ['a CDP error with a URL and an account', `Cannot navigate to https://accounts.google.com/?Email=${EMAIL}&token=ya29.SECRET-TOKEN`],
    ['a key in a wrapped error', 'Error: private key pk-SECRET-KEY rejected'],
  ])('%s is recorded only as unlisted, in the result and the log', async (_name, text) => {
    const { r, log } = await prove('navigateTo', new Error(text));
    expect(r).toMatchObject({ outcome: 'unknown', reason: 'transport:Error', transportDetail: 'unlisted', transportStage: 'sign-in-page' });
    for (const out of [JSON.stringify(r), log]) expect(out).not.toMatch(/SECRET|a@example\.com|https?:|evil/);
  });

  it.each([
    ['a method-shaped secret (Operations\' probe)', 'cdp-timeout:Target.secretSECRET'],
    ['a method with a query', 'cdp-timeout:Page.navigate?u=https://x'],
    ['a method the driver never sends', 'cdp-timeout:Target.getTargets'],
    ['a known method with text after it', 'cdp-timeout:Target.setAutoAttach https://evil.example/?k=pk-SECRET-KEY'],
  ])('%s after cdp-timeout: is only the fixed other-method category, in the result and the log', async (_name, text) => {
    const { r, log } = await prove('navigateTo', new Error(text));
    expect(r).toMatchObject({ reason: 'transport:Error', transportDetail: 'cdp-timeout:other-method', transportStage: 'sign-in-page' });
    for (const out of [JSON.stringify(r), log]) expect(out).not.toMatch(/SECRET|https?:|getTargets|evil/);
  });

  it('an Error whose message is not a string, or whose message read throws, is unlisted', async () => {
    const nonString = Object.assign(new Error('x'), { message: { secret: 'pk-SECRET-KEY' } as unknown as string });
    const throwing = new Error('x');
    Object.defineProperty(throwing, 'message', { get() { throw new Error('pk-SECRET-KEY'); } });
    for (const e of [nonString, throwing]) {
      const { r, log } = await prove('open', e);
      expect(r).toMatchObject({ reason: 'transport:Error', transportDetail: 'unlisted', transportStage: 'blank-page' });
      for (const out of [JSON.stringify(r), log]) expect(out).not.toContain('SECRET');
    }
  });

  it('a thrown non-Error is unlisted and keeps its old reason', async () => {
    const { r } = await prove('open', 'raw string with pk-SECRET-KEY');
    expect(r).toMatchObject({ reason: 'transport:error', transportDetail: 'unlisted', transportStage: 'blank-page' });
    expect(JSON.stringify(r)).not.toContain('SECRET');
  });

  it('a browser that fails to open is the first stage', async () => {
    const log: string[] = [];
    const r = await runPasskeyColdProof({ openBrowser: () => { throw new Error('chrome-not-installed'); }, log: (l) => log.push(l) }, INPUT);
    expect(r).toMatchObject({ reason: 'transport:Error', transportDetail: 'chrome-not-installed', transportStage: 'open-browser' });
  });

  it('a proof with no transport failure carries neither field (a failed close is best-effort teardown, not transport)', async () => {
    const r = await runPasskeyColdProof({ openBrowser: () => browserThrowing('close', new Error('cdp-closed')) }, INPUT);
    expect(r.reason).not.toMatch(/^transport:/);
    expect(r).not.toHaveProperty('transportDetail');
    expect(r).not.toHaveProperty('transportStage');
  });

  // The clean-up after the proof: the same fixed codes, so a miss there says which browser call failed.
  it.each([
    ['removeCredential', 0, 'cdp-timeout:WebAuthn.removeCredential', 'remove:Error:cdp-timeout:WebAuthn.removeCredential', { credentialRemoved: false, signedOut: true }],
    ['navigateTo', 1, 'browser-navigation-timeout', 'signout:Error:browser-navigation-timeout', { credentialRemoved: true, signedOut: false }],
    ['clearBrowsingData', 1, 'cdp-timeout:Network.clearBrowserCache', 'signout:Error:cdp-timeout:Network.clearBrowserCache', { credentialRemoved: true, signedOut: false }],
    ['clearBrowsingData', 1, 'https://evil.example/?k=pk-SECRET-KEY', 'signout:Error:unlisted', { credentialRemoved: true, signedOut: false }],
  ] as const)('clean-up: %s failing after %i good calls with %s is recorded as %s', async (failOn, goodCalls, text, error, done) => {
    const b = browserThrowing(failOn, new Error(text));
    for (let i = 0; i < goodCalls; i++) vi.mocked(b[failOn]).mockResolvedValueOnce(undefined);
    const r = await runPasskeyColdProof({ openBrowser: () => b }, INPUT);
    expect(r.teardown).toEqual({ ...done, error });
    expect(r.reason).not.toMatch(/^transport:/);
  });

  it('transportDetailOf: whole-text match only', () => {
    expect(transportDetailOf(new Error('cdp-closed'))).toBe('cdp-closed');
    expect(transportDetailOf(new Error(' cdp-closed'))).toBe('unlisted');
    expect(transportDetailOf(new Error('chrome-target-create-5000'))).toBe('unlisted');
    expect(transportDetailOf(new Error('cdp-timeout:Target.setAutoAttach'))).toBe('cdp-timeout:Target.setAutoAttach');
    expect(transportDetailOf(new Error('cdp-timeout:Target.secretSECRET'))).toBe('cdp-timeout:other-method');
    expect(transportDetailOf(undefined)).toBe('unlisted');
  });
});
