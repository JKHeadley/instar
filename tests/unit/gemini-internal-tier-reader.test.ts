/**
 * The AI Studio tier reader (Echo follow-up item 1): reads the API-keys page in the
 * owner's agent-held profile and writes the verification record only for a Free tier.
 * Uses a fixture page through a fake page port (no browser).
 */
import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  AiStudioTierVerifier,
  AiStudioPageError,
  NormalChromeAiStudioPagePort,
  parseAiStudioKeysPage,
  classifyAiStudioHost,
  tierOf,
  AI_STUDIO_API_KEYS_URL,
  AI_STUDIO_ORIGIN,
  AI_STUDIO_REVERIFY_AFTER_MS,
  AI_STUDIO_429_MIN_GAP_MS,
} from '../../src/providers/gemini-internal/aiStudioTierReader.js';
import { keyFingerprint } from '../../src/providers/gemini-internal/internalKeyRecords.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const PAGE = fs.readFileSync(path.join(process.cwd(), 'tests/fixtures/gemini-internal/aistudio-apikeys-page.txt'), 'utf8');
const FREE_KEY = 'AIzaFAKEfreeKEYxxxxxxxxxxxxxxxxxxxxAb3d';
const PAID_KEY = 'AIzaFAKEpaidKEYxxxxxxxxxxxxxxxxxxxxZz99';
const ACCOUNT = 'owner@example.com';
const NOW = Date.parse('2026-12-02T12:00:00Z');

const registry = { resolve: (service: string, identity?: string) => ({ profile: service === 'google' && identity === ACCOUNT ? { id: 'owner-google', accounts: [{ service: 'google', identity: ACCOUNT }] } : null, dirExists: true }) };

function make(over: { key?: string | (() => string); page?: string | (() => Promise<string>); verification?: unknown; mutexBusy?: boolean; now?: () => number; stateDir?: string; createFreshProject?: () => Promise<{ ok: true } | { ok: false; reason: string }> } = {}) {
  const recordVerification = vi.fn();
  const onStillPaid = vi.fn();
  const onWrongIdentity = vi.fn();
  const readPageText = vi.fn(typeof over.page === 'function' ? over.page : async () => over.page ?? PAGE);
  const release = vi.fn();
  const v = new AiStudioTierVerifier({
    readKey: () => (typeof over.key === 'function' ? over.key() : over.key ?? FREE_KEY),
    records: { readVerification: () => (over.verification ?? null) as never, recordVerification },
    googleAccount: () => ACCOUNT,
    registry,
    pages: { readPageText },
    profileMutex: { tryAcquire: () => (over.mutexBusy ? null : release) },
    onStillPaid,
    onWrongIdentity,
    now: over.now ?? (() => NOW),
    ...(over.stateDir ? { stateDir: over.stateDir } : {}),
    ...(over.createFreshProject ? { createFreshProject: over.createFreshProject } : {}),
  });
  return { v, recordVerification, onStillPaid, onWrongIdentity, readPageText, release };
}

describe('page parsing (fixture)', () => {
  it('finds this key\'s project and tier by its masked last four characters', () => {
    expect(parseAiStudioKeysPage(PAGE, FREE_KEY, ACCOUNT)).toEqual({ kind: 'ok', projectId: 'gen-lang-client-0123456789', tier: 'free' });
    expect(parseAiStudioKeysPage(PAGE, PAID_KEY, ACCOUNT)).toEqual({ kind: 'ok', projectId: 'gen-lang-client-0987654321', tier: 'paid' });
  });

  it('no matching row, two projects with the same tail, signed out, another page, another account', () => {
    expect(parseAiStudioKeysPage(PAGE, 'AIzaXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXQQQQ', ACCOUNT)).toEqual({ kind: 'not-found' });
    const dup = PAGE + '\n...Ab3d   Other\n gen-lang-client-0555555555  Nov 1, 2026  Tier 1\n';
    expect(parseAiStudioKeysPage(dup, FREE_KEY, ACCOUNT)).toEqual({ kind: 'ambiguous' });
    expect(parseAiStudioKeysPage('Sign in with your Google Account to continue to AI Studio', FREE_KEY, ACCOUNT)).toEqual({ kind: 'signed-out' });
    expect(parseAiStudioKeysPage('Welcome to Google AI Studio. Start chatting.', FREE_KEY, ACCOUNT)).toEqual({ kind: 'not-keys-page' });
    expect(parseAiStudioKeysPage(PAGE.replace(ACCOUNT, 'someone@else.com'), FREE_KEY, ACCOUNT)).toMatchObject({ kind: 'wrong-identity' });
  });

  it('tier words: free, paid markers win, otherwise unknown', () => {
    expect(tierOf('Free tier')).toBe('free');
    expect(tierOf('Free tier  Billing enabled')).toBe('paid');
    expect(tierOf('Tier 2')).toBe('paid');
    expect(tierOf('Pay-as-you-go')).toBe('paid');
    expect(tierOf('Set up billing')).toBe('unknown');
  });

  it('exact host match only', () => {
    expect(classifyAiStudioHost('https://aistudio.google.com/apikey')).toBe('aistudio');
    expect(classifyAiStudioHost('https://accounts.google.com/signin')).toBe('sign-in');
    expect(classifyAiStudioHost('https://aistudio.google.com.evil.test/')).toBe('other');
    expect(classifyAiStudioHost('https://evil.test/aistudio.google.com')).toBe('other');
    expect(classifyAiStudioHost('not a url')).toBe('other');
  });
});

describe('the verifier', () => {
  it('Free tier: writes the record (key goes only to the store, which keeps its fingerprint); reads the AI Studio keys page in the owner\'s profile', async () => {
    const { v, recordVerification, readPageText, release } = make();
    const r = await v.verify('repair');
    expect(r).toMatchObject({ ok: true, tier: 'free', projectId: 'gen-lang-client-0123456789' });
    expect(recordVerification).toHaveBeenCalledWith({ key: FREE_KEY, projectId: 'gen-lang-client-0123456789', tier: 'free', googleAccount: ACCOUNT });
    expect(readPageText).toHaveBeenCalledWith('owner-google', AI_STUDIO_API_KEYS_URL, AI_STUDIO_ORIGIN, expect.anything());
    expect(release).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(r)).not.toContain(FREE_KEY);
  });

  it('D77: paid tier → one retry in a fresh no-billing project; free there → served, no note', async () => {
    const stateDir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? '/tmp', 'tier-paid-'));
    let key = PAID_KEY;
    const createFreshProject = vi.fn(async () => { key = FREE_KEY; return { ok: true as const }; });
    const { v, recordVerification, onStillPaid } = make({ key: () => key, stateDir, createFreshProject });
    expect(await v.verify('daily')).toMatchObject({ ok: true, tier: 'free', projectId: 'gen-lang-client-0123456789' });
    expect(createFreshProject).toHaveBeenCalledTimes(1);
    expect(recordVerification).toHaveBeenNthCalledWith(1, expect.objectContaining({ tier: 'paid' }));
    expect(recordVerification).toHaveBeenLastCalledWith(expect.objectContaining({ tier: 'free' }));
    expect(onStillPaid).not.toHaveBeenCalled();
  });

  it('D77: still paid after the one retry → floor, repair record, one note; never retried or asked again', async () => {
    const stateDir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? '/tmp', 'tier-paid-'));
    const createFreshProject = vi.fn(async () => ({ ok: true as const })); // the new project shows paid too
    const { v, onStillPaid } = make({ key: PAID_KEY, stateDir, createFreshProject });
    expect(await v.verify('daily')).toMatchObject({ ok: true, tier: 'paid' });
    expect(createFreshProject).toHaveBeenCalledTimes(1);
    expect(onStillPaid).toHaveBeenCalledTimes(1);
    const { readPaidTierRecord } = await import('../../src/providers/gemini-internal/aiStudioTierReader.js');
    expect(readPaidTierRecord(stateDir)).toMatchObject({ state: 'still-paid' });
    await v.verify('repair');
    expect(createFreshProject).toHaveBeenCalledTimes(1);
    const src = fs.readFileSync(path.join(process.cwd(), 'src/providers/gemini-internal/aiStudioTierReader.ts'), 'utf8');
    expect(src).not.toMatch(/onPaidTier|re-ask that names/);
    expect(src).toContain('ExternalOperationGate');
  });

  it('P11: the hourly daily check reads only on the lease holder', async () => {
    vi.useFakeTimers();
    try {
      const readPageText = vi.fn(async () => PAGE);
      const mk = (holder: boolean) => new AiStudioTierVerifier({
        readKey: () => FREE_KEY, records: { readVerification: () => null, recordVerification: vi.fn() }, googleAccount: () => ACCOUNT, registry,
        pages: { readPageText }, isLeaseHolder: () => holder,
      });
      const standby = mk(false);
      standby.start(60_000, 0);
      await vi.advanceTimersByTimeAsync(10);
      expect(readPageText).not.toHaveBeenCalled();
      standby.stop();
      const lead = mk(true);
      lead.start(60_000, 0);
      await vi.advanceTimersByTimeAsync(10);
      expect(readPageText).toHaveBeenCalledTimes(1);
      lead.stop();
    } finally { vi.useRealTimers(); }
  });

  it('unclear tier, no row, signed out, wrong site, wrong account: nothing is written', async () => {
    const cases: Array<[Parameters<typeof make>[0], string]> = [
      [{ page: PAGE.replace('Free tier', 'Plan pending') }, 'tier-unclear'],
      [{ key: 'AIzaXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXQQQQ' }, 'not-found'],
      [{ page: async () => { throw new AiStudioPageError('signed-out', 'redirected'); } }, 'signed-out'],
      [{ page: async () => { throw new AiStudioPageError('wrong-site', 'evil.test'); } }, 'wrong-site'],
      [{ page: PAGE.replace(ACCOUNT, 'someone@else.com') }, 'wrong-identity'],
    ];
    for (const [over, reason] of cases) {
      const { v, recordVerification } = make(over);
      expect(await v.verify('repair')).toMatchObject({ ok: false, reason });
      expect(recordVerification).not.toHaveBeenCalled();
    }
  });

  it('profile in use: busy, no read', async () => {
    const { v, readPageText } = make({ mutexBusy: true });
    expect(await v.verify('repair')).toMatchObject({ ok: false, reason: 'busy' });
    expect(readPageText).not.toHaveBeenCalled();
  });

  it('a hung page is cut at the budget and the mutex released', async () => {
    const recordVerification = vi.fn();
    const release = vi.fn();
    const v = new AiStudioTierVerifier({
      readKey: () => FREE_KEY, records: { readVerification: () => null, recordVerification }, googleAccount: () => ACCOUNT, registry,
      pages: { readPageText: () => new Promise(() => undefined) }, profileMutex: { tryAcquire: () => release }, budgetMs: 20,
    });
    expect(await v.verify('repair')).toMatchObject({ ok: false, reason: 'browser-failed' });
    expect(release).toHaveBeenCalled();
  });

  it('on demand calls join the read in flight; 429 triggers read at most once per 10 minutes', async () => {
    let t = NOW;
    const { v, readPageText } = make({ now: () => t });
    const [a, b] = await Promise.all([v.verify('repair'), v.verify('dropped-key')]);
    expect(a).toBe(b);
    expect(readPageText).toHaveBeenCalledTimes(1);
    await v.verify('google-429');
    expect(await v.verify('google-429')).toMatchObject({ ok: false, reason: 'throttled' });
    t += AI_STUDIO_429_MIN_GAP_MS;
    expect(await v.verify('google-429')).toMatchObject({ ok: true });
    expect(readPageText).toHaveBeenCalledTimes(3);
  });

  it('daily: due when no valid record, or once the record is 20 h old', () => {
    const fresh = { projectId: 'p', keySuffix: FREE_KEY.slice(-4), keyFingerprint: keyFingerprint(FREE_KEY), tier: 'free', googleAccount: ACCOUNT, verifiedAt: new Date(NOW - 60_000).toISOString() };
    expect(make({ verification: null }).v.isDue()).toBe(true);
    expect(make({ verification: fresh }).v.isDue()).toBe(false);
    expect(make({ verification: { ...fresh, verifiedAt: new Date(NOW - AI_STUDIO_REVERIFY_AFTER_MS).toISOString() } }).v.isDue()).toBe(true);
    expect(make({ verification: { ...fresh, keyFingerprint: keyFingerprint('other') } }).v.isDue()).toBe(true);
    expect(make({ verification: { ...fresh, keySuffix: 'zzzz' } }).v.isDue()).toBe(true);
  });
});

describe('normal-Chrome page port', () => {
  it('off macOS it refuses as browser-unavailable', async () => {
    const port = new NormalChromeAiStudioPagePort({ agentHome: '/nonexistent', platform: 'linux' });
    await expect(port.readPageText('p', AI_STUDIO_API_KEYS_URL, AI_STUDIO_ORIGIN)).rejects.toMatchObject({ reason: 'browser-unavailable' });
  });

  it('opens a new tab when Chrome is already running, reads the origin-pinned page, closes only its own tab', async () => {
    const home = fs.mkdtempSync(path.join(process.env.TMPDIR ?? '/tmp', 'tier-port-'));
    const dir = path.join(home, '.instar', 'scripts', 'browser');
    fs.mkdirSync(dir, { recursive: true });
    for (const f of ['chrome-launch.sh', 'chrome-js.sh', 'chrome-close.sh']) fs.writeFileSync(path.join(dir, f), '');
    const calls: string[][] = [];
    const exec = vi.fn(async (file: string, args: string[]) => {
      calls.push([path.basename(file), ...args]);
      if (file.endsWith('chrome-launch.sh')) return { code: 0, stdout: 'already running', stderr: '' };
      if (file === '/usr/bin/open') return { code: 0, stdout: '', stderr: '' };
      if (args[1] === '--read-page') return { code: 0, stdout: JSON.stringify({ text: PAGE }), stderr: '' };
      return { code: 0, stdout: 'closed', stderr: '' };
    });
    const port = new NormalChromeAiStudioPagePort({ agentHome: home, exec, sleep: async () => undefined, platform: 'darwin' });
    expect(await port.readPageText('owner-google', AI_STUDIO_API_KEYS_URL, AI_STUDIO_ORIGIN)).toBe(PAGE);
    expect(calls.find((c) => c[0] === 'open')?.join(' ')).toMatch(/-g -na Google Chrome .*apikey#instar-tier-/);
    expect(calls.find((c) => c[2] === '--read-page')).toEqual(['chrome-js.sh', 'owner-google', '--read-page', AI_STUDIO_ORIGIN, '0']);
    expect(calls.some((c) => c[0] === 'chrome-close.sh')).toBe(false);
    SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'tests:gemini-internal-tier-reader-cleanup' });
  });

  it('a page on another host is refused as wrong-site', async () => {
    const home = fs.mkdtempSync(path.join(process.env.TMPDIR ?? '/tmp', 'tier-port-'));
    const dir = path.join(home, '.instar', 'scripts', 'browser');
    fs.mkdirSync(dir, { recursive: true });
    for (const f of ['chrome-launch.sh', 'chrome-js.sh']) fs.writeFileSync(path.join(dir, f), '');
    const exec = vi.fn(async (file: string, args: string[]) => {
      if (file.endsWith('chrome-launch.sh')) return { code: 0, stdout: 'launched', stderr: '' };
      if (args[1] === '--read-page') return { code: 3, stdout: 'active tab is on https://evil.test', stderr: '' };
      return { code: 0, stdout: '', stderr: '' };
    });
    const port = new NormalChromeAiStudioPagePort({ agentHome: home, exec, sleep: async () => undefined, platform: 'darwin' });
    await expect(port.readPageText('p', AI_STUDIO_API_KEYS_URL, AI_STUDIO_ORIGIN)).rejects.toMatchObject({ reason: 'wrong-site' });
    SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'tests:gemini-internal-tier-reader-cleanup' });
  });
});
