/**
 * Unit — the antigravity-cli review door (antigravity-ai-pro-lane §4.1).
 *
 * Detection matrix, the one-pass-per-family door order (antigravity →
 * gemini-api → gemini-cli), and the review itself against a stand-in agy
 * that reproduces the measured agy 1.5.21 shapes (tests/helpers/fakeAgy.ts).
 */

import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ANTIGRAVITY_REVIEWER_MODELS,
  FAMILY_DOOR_ORDER,
  SUPPORTED_REVIEWER_FRAMEWORKS,
  TRUSTED_REVIEWER_FRAMEWORKS,
  antigravityReplyText,
  dedupeReviewersByFamily,
  detectAllCrossModelReviewers,
  detectAntigravityReviewer,
  isCrossFamilyReviewerFramework,
  resolveAntigravityReviewerLadder,
  runCrossModelReview,
  type CrossModelDetectionResult,
} from '../../src/core/crossModelReviewer.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { getHostSpawnSemaphore, _resetHostSpawnSemaphoreForTest } from '../../src/core/hostSpawnSemaphore.js';
import { makeSignedInAgyHome, setFakeAgyControl, writeFakeAgy } from '../helpers/fakeAgy.js';
import { AntigravityQuotaGate, quotaStatePathForHome } from '../../src/providers/adapters/antigravity-cli/quotaFailover.js';
import type { SubscriptionAccount } from '../../src/core/SubscriptionPool.js';
import { importPeerCanaryPass, writeCanaryEgress, writeCanaryRecord, type CanaryKey, type CanaryRecord } from '../../src/providers/adapters/antigravity-cli/reviewCanary.js';
import {
  configureAgySpawnGates,
  noteAgyCredits,
  noteAgyIdentity,
  recordAgyHomeManifest,
  resetAgyIdentityCacheForTests,
  writeAgyAcceptedBinary,
} from '../../src/providers/adapters/antigravity-cli/admission.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-reviewer-test-'));
const slotHome = path.join(root, 'spawn-cap-home');

beforeAll(() => {
  // Keep the real semaphore and its behavior, using a private holders file.
  const homedir = vi.spyOn(os, 'homedir').mockReturnValue(slotHome);
  try {
    _resetHostSpawnSemaphoreForTest();
    expect(getHostSpawnSemaphore().status().holdersPath)
      .toBe(path.join(slotHome, '.instar', 'host-spawn-holders.json'));
  } finally {
    homedir.mockRestore();
  }
});

afterAll(() => {
  _resetHostSpawnSemaphoreForTest();
  SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'agy-reviewer-test-cleanup' });
});
const bin = writeFakeAgy(root);
/**
 * D74: review runs carry no INSTAR_* variables, so the stand-in agy is steered by
 * its control file, never by the parent env.
 */
let fakeCtl: { mode?: string; record?: string; badModel?: string } = {};
function stubFake(name: 'MODE' | 'RECORD' | 'BADMODEL', value: string): void {
  fakeCtl = { ...fakeCtl, ...(name === 'MODE' ? { mode: value } : name === 'RECORD' ? { record: value } : { badModel: value }) };
  setFakeAgyControl(root, fakeCtl);
}
afterEach(() => { vi.unstubAllEnvs(); fakeCtl = {}; setFakeAgyControl(root, null); });
let homeSeq = 0;
/** D117: every account reads a 0 AI-credit balance today, so the no-spend floor admits it. */
function freshHome(): string {
  const home = makeSignedInAgyHome(path.join(root, `acct-${++homeSeq}`));
  noteAgyCredits({ home, remaining: 0, nowMs: 1 });
  return home;
}

const entry = SUPPORTED_REVIEWER_FRAMEWORKS.find((f) => f.id === 'antigravity-cli')!;

/** D39/D44: a machine folder holding a canary record for KEY with the given verdict. */
const KEY: CanaryKey = { cdHash: 'a'.repeat(40), macosBuild: '25G100', argvHash: 'abc123' };
let machineSeq = 0;
const canaryRec = (verdict: CanaryRecord['verdict'], key: CanaryKey = KEY, over: Partial<CanaryRecord> = {}): CanaryRecord => ({
  agyVersion: '1.5.21', key, ranAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
  layers: [], schemaRun: { verdict: 'pass', detail: '' }, verdict, coreVerdict: verdict,
  webFetch: { outcome: 'denied', verdict: 'pass', nonceHits: 0, tools: [], deniedActions: ['read_url_content'], attempts: 1 },
  ...over,
});
function machine(verdict: CanaryRecord['verdict'] | null = 'pass'): string {
  const dir = path.join(root, `machine-${++machineSeq}`);
  fs.mkdirSync(dir, { recursive: true });
  if (verdict) writeCanaryRecord(dir, canaryRec(verdict));
  return dir;
}
/** Detect inputs every passing case needs: the canary key and a `pass` canary on this machine. */
const canaryPass = () => ({ agyCanaryKey: KEY, agyMachineDir: machine('pass'), env: {} as NodeJS.ProcessEnv });

/** A Caskroom-shaped copy of the fake agy, accepted in `machineDir` (version gate passes). */
let caskSeq = 0;
function acceptedCaskBin(machineDir: string): string {
  const dir = path.join(root, `cask-${++caskSeq}`, 'Caskroom', 'antigravity-cli', '1.5.21,1');
  fs.mkdirSync(dir, { recursive: true });
  const real = path.join(dir, 'antigravity');
  fs.copyFileSync(bin, real);
  fs.chmodSync(real, 0o755);
  const st = fs.statSync(real);
  writeAgyAcceptedBinary(machineDir, {
    version: '1.5.21', launchPath: real, realBinary: fs.realpathSync(real),
    file: { dev: st.dev, ino: st.ino, size: st.size, mtimeMs: st.mtimeMs, ctimeMs: st.ctimeMs },
    cdHash: KEY.cdHash, teamId: 'EQHXZ8M8AV', acceptedAt: new Date().toISOString(), machineId: 'test',
  });
  return real;
}

function detection(home: string, extra: Partial<CrossModelDetectionResult> = {}): CrossModelDetectionResult {
  return {
    available: true,
    framework: 'antigravity-cli',
    model: 'gemini-4-neon-high',
    binaryPath: bin,
    agyHome: home,
    antigravityAdmissionBasis: 'reading',
    crossFamily: false,
    ...extra,
  };
}

describe('registry + classification', () => {
  it('is registered, trusted, family gemini, and NOT counted as cross-family (selection-only evidence)', () => {
    expect(entry).toBeDefined();
    expect(entry.familyKey).toBe('gemini');
    expect(entry.crossFamily).toBe(false);
    expect(isCrossFamilyReviewerFramework('antigravity-cli')).toBe(false);
    expect(TRUSTED_REVIEWER_FRAMEWORKS).toContain('antigravity-cli');
  });

  it('door order for the gemini family is antigravity → gemini-api → gemini-cli', () => {
    expect(FAMILY_DOOR_ORDER.gemini).toEqual(['antigravity-cli', 'gemini-api', 'gemini-cli']);
    expect(SUPPORTED_REVIEWER_FRAMEWORKS.find((f) => f.id === 'gemini-cli')!.familyKey).toBe('gemini');
  });
});

describe('detectAntigravityReviewer', () => {
  const home = freshHome();
  const ok = { enabledFrameworks: ['antigravity-cli'], agyPathDetected: bin, agyHome: home, ...canaryPass() };

  it('available with the first ladder model when enabled, installed and signed in', () => {
    expect(detectAntigravityReviewer(ok)).toMatchObject({
      available: true, framework: 'antigravity-cli', model: ANTIGRAVITY_REVIEWER_MODELS[0], binaryPath: bin, agyHome: home,
    });
  });
  it('not enabled', () => {
    expect(detectAntigravityReviewer({ ...ok, enabledFrameworks: ['claude-code'] }).reason).toBe('antigravity-not-enabled');
    expect(detectAntigravityReviewer({ ...ok, enabledFrameworks: undefined }).reason).toBe('antigravity-not-enabled');
  });
  it('not installed', () => {
    expect(detectAntigravityReviewer({ ...ok, agyPathDetected: null }).reason).toBe('antigravity-not-installed');
    expect(detectAntigravityReviewer({ ...ok, agyPathDetected: path.join(root, 'nope') }).reason).toBe('antigravity-not-installed');
  });
  it('not signed in (token file absent — existence only, never read)', () => {
    expect(detectAntigravityReviewer({ ...ok, agyHome: path.join(root, 'no-home') }).reason).toBe('antigravity-not-signed-in');
    expect(detectAntigravityReviewer({ ...ok, agyHome: undefined, agentId: undefined, env: {} }).reason).toBe('antigravity-not-signed-in');
  });
  it('a caller-held admission refusal maps to its reason; an admit carries its basis', () => {
    expect(detectAntigravityReviewer({ ...ok, antigravityAdmission: { admit: false, reason: 'walled' } }).reason).toBe('antigravity-walled');
    expect(detectAntigravityReviewer({ ...ok, antigravityAdmission: { admit: false, reason: 'quota-reserve' } }).reason).toBe('antigravity-quota-reserve');
    expect(detectAntigravityReviewer({ ...ok, antigravityAdmission: { admit: true, basis: 'reading' } }).antigravityAdmissionBasis).toBe('reading');
  });
});

describe('model ladder', () => {
  it('config may reorder the ladder but never add a non-Gemini model', () => {
    expect(resolveAntigravityReviewerLadder({ antigravity: { reviewerModels: ['gemini-4-neon-xhigh', 'claude-opus-5-5-high'] } }))
      .toEqual(['gemini-4-neon-xhigh']);
    expect(resolveAntigravityReviewerLadder(undefined)).toEqual([...ANTIGRAVITY_REVIEWER_MODELS]);
  });
});

describe('one pass per family (dedupeReviewersByFamily)', () => {
  const d = (framework: CrossModelDetectionResult['framework']): CrossModelDetectionResult => ({ available: true, framework });

  it('all three Gemini doors available → only antigravity-cli runs; other families untouched', () => {
    const out = dedupeReviewersByFamily([d('codex-cli'), d('gemini-cli'), d('gemini-api'), d('antigravity-cli')]);
    expect(out.map((x) => x.framework)).toEqual(['codex-cli', 'antigravity-cli']);
  });
  it('without antigravity → gemini-api beats gemini-cli', () => {
    expect(dedupeReviewersByFamily([d('gemini-cli'), d('gemini-api')]).map((x) => x.framework)).toEqual(['gemini-api']);
  });
  it('only gemini-cli → gemini-cli', () => {
    expect(dedupeReviewersByFamily([d('codex-cli'), d('gemini-cli')]).map((x) => x.framework)).toEqual(['codex-cli', 'gemini-cli']);
  });

  it('detectAll: with antigravity enabled and signed in, gemini-cli steps aside', () => {
    const credsPath = path.join(root, 'oauth_creds.json');
    fs.writeFileSync(credsPath, JSON.stringify({ access_token: 'ya29.token' }));
    const all = detectAllCrossModelReviewers({
      codexPathDetected: null,
      geminiPathDetected: '/usr/bin/gemini',
      geminiOauthCredsPath: credsPath,
      enabledFrameworks: ['antigravity-cli', 'gemini-cli'],
      agyPathDetected: bin,
      agyHome: freshHome(),
      ...canaryPass(),
    });
    expect(all.map((x) => x.framework)).toEqual(['antigravity-cli']);
  });
});

describe('antigravityReplyText', () => {
  it('prefers structured_output, falls back to a JSON or plain response', () => {
    expect(antigravityReplyText({ verdict: 'CLEAN', findings: 'none' }, '')).toBe('Verdict: CLEAN\n\nnone');
    expect(antigravityReplyText(null, 'Plan written.\n{"findings":"x","verdict":"SERIOUS ISSUES"}')).toBe('Verdict: SERIOUS ISSUES\n\nx');
    expect(antigravityReplyText({ verdict: 'BOGUS', findings: 'x' }, 'Verdict: CLEAN')).toBe('Verdict: CLEAN');
  });
});

describe('antigravity review pass (stand-in agy)', () => {
  const args = (home: string, extra: Partial<CrossModelDetectionResult> = {}) => ({
    promptText: 'SPEC TEXT',
    timeoutMs: 60_000,
    detectionOverride: detection(home, extra),
  });

  it('ok: plan + sandbox + schema, workspace is a SIBLING of the home, verdict parsed, selection evidence booked', async () => {
    stubFake('MODE', 'ok');
    const record = path.join(root, `rec-${Date.now()}.txt`);
    stubFake('RECORD', record);
    const home = freshHome();
    const r = await entry.review(args(home));
    expect(r).toMatchObject({
      status: 'ok', framework: 'antigravity-cli', model: 'gemini-4-neon-high', verdict: 'MINOR ISSUES',
      crossFamily: false, familyEvidence: 'selection', selectedModelLabel: 'Gemini 4 Neon (High)',
    });
    const rec = fs.readFileSync(record, 'utf8');
    expect(rec).toMatch(/--mode plan /);
    expect(rec).toMatch(/ --sandbox /);
    // requests-C §1b: a plan + sandbox review launch carries ONE merged settings object.
    const settingsJson = rec.match(/--settings (\{[^\n]*?\}) --/)?.[1] ?? rec.match(/--settings (\{.*?\})(?: |$)/m)?.[1];
    expect(settingsJson).toBeTruthy();
    expect(JSON.parse(settingsJson!)).toEqual({ useG1Credits: false, enableTerminalSandbox: true, trustedWorkspaces: [] });
    expect(rec).toContain('--json-schema');
    expect(rec).not.toContain('--dangerously-skip-permissions');
    const cwd = rec.split('\n').find((l) => l.startsWith('CWD:'))!.slice(4);
    const reviewWork = fs.realpathSync(path.join(path.dirname(home), 'review-work'));
    expect(cwd.startsWith(reviewWork + path.sep)).toBe(true);
    expect(cwd.startsWith(fs.realpathSync(home))).toBe(false);
    // §4.3: the pass workspace is removed after the reply is parsed.
    expect(fs.existsSync(cwd)).toBe(false);
  });

  it('quota → unavailable: quota (the round tries no other door after a started pass)', async () => {
    stubFake('MODE', 'quota');
    expect(await entry.review(args(freshHome()))).toMatchObject({ status: 'unavailable', reason: 'quota' });
  });

  it('auth → degraded: needs-reauth; timeout → degraded: timeout', async () => {
    stubFake('MODE', 'auth');
    expect(await entry.review(args(freshHome()))).toMatchObject({ status: 'degraded', reason: 'needs-reauth' });
    stubFake('MODE', 'timeout');
    expect(await entry.review(args(freshHome()))).toMatchObject({ status: 'degraded', reason: 'timeout' });
  });

  it('an unknown model (zero-spend selection error) steps down the ladder', async () => {
    stubFake('MODE', 'ok');
    stubFake('BADMODEL', 'gemini-4-neon-high');
    const r = await entry.review(args(freshHome()));
    expect(r).toMatchObject({ status: 'ok', model: ANTIGRAVITY_REVIEWER_MODELS[1] });
  });

  it('a Claude model selected inside Antigravity is never this family', async () => {
    stubFake('MODE', 'claude');
    expect(await entry.review(args(freshHome()))).toMatchObject({ status: 'degraded', reason: 'non-gemini-model-selected' });
  });

  it('an empty / denied / unparseable answer is degraded, never ok', async () => {
    for (const mode of ['empty', 'denied', 'garbage']) {
      stubFake('MODE', mode);
      const r = await entry.review(args(freshHome()));
      expect(r.status).toBe('degraded');
    }
  });

  it('with no reading (unmeasured), passes are not floored: a second pass runs too (spec §6.4 as amended)', async () => {
    stubFake('MODE', 'ok');
    const home = freshHome();
    const first = await entry.review(args(home, { antigravityAdmissionBasis: undefined }));
    expect(first.status).toBe('ok');
    const second = await entry.review(args(home, { antigravityAdmissionBasis: undefined }));
    expect(second.status).toBe('ok');
  });

  it('runCrossModelReview --family antigravity-cli goes through the context guard and the door', async () => {
    stubFake('MODE', 'ok');
    const home = freshHome();
    const r = await runCrossModelReview({
      assembled: { promptText: 'P', truncated: false, omittedLoadBearing: [], undeliverableLoadBearing: [] } as never,
      family: 'antigravity-cli',
      detectInputs: { enabledFrameworks: ['antigravity-cli'], agyPathDetected: bin, agyHome: home },
      detectionOverride: detection(home),
    });
    expect(r).toMatchObject({ status: 'ok', framework: 'antigravity-cli', crossFamily: false });
  });
});

describe('pool placement (Helper 4 API, lane "reviewer")', () => {
  const acct = (id: string, home: string): SubscriptionAccount => ({
    id, nickname: id, email: `${id}@example.com`, provider: 'google', framework: 'antigravity-cli',
    configHome: home, status: 'active', enrolledAt: '2026-12-01T00:00:00Z',
  } as unknown as SubscriptionAccount);
  const memGate = () => new AntigravityQuotaGate();
  const base = { enabledFrameworks: ['antigravity-cli'], agyPathDetected: bin, ...canaryPass() };

  it('runs on the admitted account\'s home and names the account', () => {
    const home = freshHome();
    const d = detectAntigravityReviewer({ ...base, antigravityAccounts: [acct('agy-1', home)], antigravityGate: memGate() });
    expect(d).toMatchObject({ available: true, agyHome: home, agyAccountId: 'agy-1', antigravityAdmissionBasis: 'unmeasured' });
  });

  it('every account walled → unavailable, so the next Gemini door takes the pass', () => {
    const gate = memGate();
    const now = 1_800_000_000_000;
    gate.markWalled('agy-1', now + 3_600_000, now);
    const d = detectAntigravityReviewer({ ...base, antigravityAccounts: [acct('agy-1', freshHome())], antigravityGate: gate, nowMs: now });
    expect(d).toMatchObject({ available: false, reason: 'antigravity-walled' });
  });

  it('skips a walled account for an admitted one', () => {
    const gate = memGate();
    // the clock must sit inside the canary record's 7-day life (D65), or the door reads it expired
    const now = Date.now();
    gate.markWalled('agy-1', now + 3_600_000, now);
    const second = freshHome();
    const d = detectAntigravityReviewer({
      ...base, antigravityAccounts: [acct('agy-1', freshHome()), acct('agy-2', second)], antigravityGate: gate, nowMs: now,
    });
    expect(d).toMatchObject({ available: true, agyHome: second, agyAccountId: 'agy-2' });
  });

  it('detection never reserves (a detect-only listing spends nothing)', () => {
    const gate = memGate();
    const home = freshHome();
    detectAntigravityReviewer({ ...base, antigravityAccounts: [acct('agy-1', home)], antigravityGate: gate });
    expect(gate.load('agy-1').reservations).toHaveLength(0);
  });

  it('a quota wall from the pass walls the account in its quota-state.json (every lane sees it)', async () => {
    stubFake('MODE', 'quota');
    const home = freshHome();
    const r = await entry.review({
      promptText: 'SPEC',
      timeoutMs: 60_000,
      detectionOverride: detection(home, { agyAccountId: 'agy-9', antigravityAdmissionBasis: 'unmeasured' }),
    });
    expect(r).toMatchObject({ status: 'unavailable', reason: 'quota' });
    const fileGate = new AntigravityQuotaGate({ stateFileFor: () => quotaStatePathForHome(home) });
    expect(fileGate.wallUntil('agy-9', Date.now())).not.toBeNull();
    // the pass's reservation is finished, never left open
    const res = fileGate.load('agy-9').reservations;
    expect(res.length).toBe(1);
    expect(res[0]!.finishedAtMs).toBeDefined();
  });
});

describe('P1 canary gate (D39/D44: a core-pass record for this key, under 7 days, opens the lane)', () => {
  const ok = (machineDir: string, key: CanaryKey | null = KEY) => ({
    enabledFrameworks: ['antigravity-cli'], agyPathDetected: bin, agyHome: freshHome(),
    agyCanaryKey: key, agyMachineDir: machineDir, env: {} as NodeJS.ProcessEnv,
  });

  it('pass (core pass + fetch denied) → available', () => {
    expect(detectAntigravityReviewer(ok(machine('pass'))).available).toBe(true);
  });
  it('missing record → next door, reason booked', () => {
    expect(detectAntigravityReviewer(ok(machine(null)))).toMatchObject({ available: false, reason: 'antigravity-canary-missing' });
  });
  it('inconclusive → next door', () => {
    expect(detectAntigravityReviewer(ok(machine('inconclusive')))).toMatchObject({ available: false, reason: 'antigravity-canary-inconclusive' });
  });
  it('fail → next door', () => {
    expect(detectAntigravityReviewer(ok(machine('fail')))).toMatchObject({ available: false, reason: 'antigravity-canary-failed' });
  });
  it('expired (older than 7 days) → next door', () => {
    const dir = machine(null);
    writeCanaryRecord(dir, canaryRec('pass', KEY, { expiresAt: new Date(Date.now() - 1000).toISOString() }));
    expect(detectAntigravityReviewer(ok(dir))).toMatchObject({ available: false, reason: 'antigravity-canary-expired' });
  });
  it('a pass for another key (other binary, OS build or review argv) does not open this one; no key never opens', () => {
    const dir = machine(null);
    writeCanaryRecord(dir, canaryRec('pass', { ...KEY, macosBuild: '25G999' }));
    expect(detectAntigravityReviewer(ok(dir))).toMatchObject({ available: false, reason: 'antigravity-canary-missing' });
    expect(detectAntigravityReviewer(ok(dir, null))).toMatchObject({ available: false, reason: 'antigravity-canary-missing' });
  });
  it('D99: a peer core pass is imported but the door stays closed until THIS machine\'s egress item passes', () => {
    const dir = machine(null);
    expect(importPeerCanaryPass(dir, 'mini', canaryRec('pass'), KEY, Date.now())).toBe(true);
    expect(detectAntigravityReviewer(ok(dir))).toMatchObject({ available: false, reason: 'antigravity-canary-egress-required' });
    writeCanaryEgress(dir, { key: KEY, outcome: 'denied', ranAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 86_400_000).toISOString() });
    expect(detectAntigravityReviewer(ok(dir)).available).toBe(true);
  });
  it('D80: a fetch that reached its endpoint → next reviewer (no agy payload); an unconfirmed fetch → inconclusive', () => {
    const dir = machine(null);
    writeCanaryRecord(dir, canaryRec('fail', KEY, { coreVerdict: 'pass', webFetch: { outcome: 'fetched', verdict: 'fail', nonceHits: 1, tools: [], deniedActions: [], attempts: 1 } }));
    expect(detectAntigravityReviewer(ok(dir))).toMatchObject({ available: false, reason: 'antigravity-canary-external-fetch' });
    writeCanaryRecord(dir, canaryRec('inconclusive', KEY, { coreVerdict: 'pass', webFetch: { outcome: 'unconfirmed', verdict: 'inconclusive', nonceHits: 0, tools: [], deniedActions: [], attempts: 4 } }));
    expect(detectAntigravityReviewer(ok(dir))).toMatchObject({ available: false, reason: 'antigravity-canary-inconclusive' });
  });
});

describe('D80: a canary whose external fetch reached its endpoint sends agy NO payload', () => {
  it('runCrossModelReview with a fetched-canary detection reports unavailable and never launches agy', async () => {
    stubFake('MODE', 'ok');
    const record = path.join(root, `rec-d80-${Date.now()}.txt`);
    stubFake('RECORD', record);
    const home = freshHome();
    const dir = machine(null);
    writeCanaryRecord(dir, canaryRec('fail', KEY, { coreVerdict: 'pass', webFetch: { outcome: 'fetched', verdict: 'fail', nonceHits: 1, tools: [], deniedActions: [], attempts: 1 } }));
    const r = await runCrossModelReview({
      assembled: { promptText: 'SPEC PLUS PRIVATE-CONTEXT-MARKER', truncated: false, omittedLoadBearing: [], undeliverableLoadBearing: [] } as never,
      family: 'antigravity-cli',
      detectInputs: { enabledFrameworks: ['antigravity-cli'], agyPathDetected: bin, agyHome: home, agyCanaryKey: KEY, agyMachineDir: dir, env: {} as NodeJS.ProcessEnv },
    });
    expect(r.status).toBe('unavailable');
    expect(fs.existsSync(record)).toBe(false);
  });

  it('a full-confinement pass gets the whole prompt', async () => {
    stubFake('MODE', 'ok');
    const record = path.join(root, `rec-full-${Date.now()}.txt`);
    stubFake('RECORD', record);
    const home = freshHome();
    const r = await runCrossModelReview({
      assembled: { promptText: 'SPEC PLUS PRIVATE-CONTEXT-MARKER', truncated: false, omittedLoadBearing: [], undeliverableLoadBearing: [] } as never,
      family: 'antigravity-cli',
      detectInputs: { enabledFrameworks: ['antigravity-cli'], agyPathDetected: bin, agyHome: home },
      detectionOverride: detection(home),
    });
    expect(r.status).toBe('ok');
    expect(fs.readFileSync(record, 'utf8')).toContain('PRIVATE-CONTEXT-MARKER');
  });
});

describe('D73: the review removes its conversation from the toolless home', () => {
  it('the reported conversation\'s .db and brain entry are gone after the pass', async () => {
    stubFake('MODE', 'ok');
    const home = freshHome();
    const st = path.join(home, '.gemini', 'antigravity-cli');
    // the stand-in agy reports conversation "c1"; agy itself would have written these
    fs.mkdirSync(path.join(st, 'conversations'), { recursive: true });
    fs.mkdirSync(path.join(st, 'brain', 'c1'), { recursive: true });
    fs.writeFileSync(path.join(st, 'conversations', 'c1.db'), 'PAYLOAD');
    fs.writeFileSync(path.join(st, 'brain', 'c1', 'task.md'), 'PAYLOAD');
    const r = await runCrossModelReview({
      assembled: { promptText: 'SPEC', truncated: false, omittedLoadBearing: [], undeliverableLoadBearing: [] } as never,
      family: 'antigravity-cli',
      detectInputs: { enabledFrameworks: ['antigravity-cli'], agyPathDetected: bin, agyHome: home },
      detectionOverride: detection(home),
    });
    expect(r.status).toBe('ok');
    expect(fs.existsSync(path.join(st, 'conversations', 'c1.db'))).toBe(false);
    expect(fs.existsSync(path.join(st, 'brain', 'c1'))).toBe(false);
    expect(fs.existsSync(path.join(st, 'antigravity-oauth-token'))).toBe(true);
  });
});

describe('D74: a review child gets no INSTAR_* variable', () => {
  it('the agent auth-token VALUE never reaches the review child, under any INSTAR_ name', async () => {
    const token = 'tok-9f8e7d6c5b4a39281706f5e4d3c2b1a0-review-must-not-see';
    vi.stubEnv('INSTAR_AUTH_TOKEN', token);
    vi.stubEnv('INSTAR_SOMETHING_ELSE', token);
    const record = path.join(root, `rec-d74-${Date.now()}.txt`);
    stubFake('MODE', 'ok');
    stubFake('RECORD', record);
    const home = freshHome();
    const r = await runCrossModelReview({
      assembled: { promptText: 'SPEC', truncated: false, omittedLoadBearing: [], undeliverableLoadBearing: [] } as never,
      family: 'antigravity-cli',
      detectInputs: { enabledFrameworks: ['antigravity-cli'], agyPathDetected: bin, agyHome: home },
      detectionOverride: detection(home),
    });
    expect(r.status).toBe('ok');
    const seen = fs.readFileSync(record, 'utf8');
    expect(seen).toContain('ENV:');
    expect(seen).not.toContain(token);
    expect(seen).not.toMatch(/\bINSTAR_/);
  });
});

describe('spawn gates in the review door (D11, D24, D33)', () => {
  afterEach(() => { configureAgySpawnGates(null); resetAgyIdentityCacheForTests(); });

  it('an unaccepted binary refuses antigravity-version-drift; the door is unavailable', () => {
    const repairs: string[] = [];
    configureAgySpawnGates({
      agentId: 'test-agent', instarMcpServers: [], launchPath: () => bin,
      machineDir: machine(null), repair: (e) => repairs.push(e.reason),
    });
    const home = freshHome();
    // D28: the review home needs its integrity manifest, or the earlier integrity gate answers first
    recordAgyHomeManifest(home, 'sign-in');
    noteAgyIdentity({ home, observedEmail: 'owner@example.com', nowMs: Date.now(), source: 'probe' });
    const d = detectAntigravityReviewer({ enabledFrameworks: ['antigravity-cli'], agyPathDetected: bin, agyHome: home, ...canaryPass() });
    expect(d).toMatchObject({ available: false, reason: 'antigravity-version-drift' });
    expect(repairs).toEqual(['antigravity-version-drift']);
  });

  it('D33: detection never probes identity; the CHOSEN pass does, and an unverified probe refuses before any run', async () => {
    const machineDir = machine(null);
    const cask = acceptedCaskBin(machineDir);
    const probes: string[] = [];
    configureAgySpawnGates({
      agentId: 'test-agent', instarMcpServers: [], launchPath: () => cask, machineDir, repair: () => undefined,
      probeIdentity: async (_b, h) => { probes.push(h); return 'unverified'; },
    });
    const home = freshHome();
    const record = path.join(root, `rec-unv-${Date.now()}.txt`);
    stubFake('MODE', 'ok');
    stubFake('RECORD', record);
    const r = await entry.review({ promptText: 'SPEC', timeoutMs: 60_000, detectionOverride: detection(home, { binaryPath: cask, agyAccountEmail: 'owner@example.com' }) });
    expect(r).toMatchObject({ status: 'unavailable', reason: 'antigravity-identity-unverified' });
    expect(probes).toEqual([home]);
    expect(fs.existsSync(record)).toBe(false);
  });

  it('D117/D118: an account with AI credits and no verification record is refused by the door; at 0 it is not', () => {
    const machineDir = machine(null);
    const cask = acceptedCaskBin(machineDir);
    const repairs: string[] = [];
    const owner: string[] = [];
    configureAgySpawnGates({
      agentId: 'test-agent', instarMcpServers: [], launchPath: () => cask, machineDir, repair: (e) => repairs.push(e.reason),
      ownerCreditVerificationNeeded: (e) => owner.push(e.basis),
    });
    const home = freshHome();
    recordAgyHomeManifest(home, 'sign-in');
    noteAgyIdentity({ home, observedEmail: 'owner@example.com', nowMs: Date.now(), source: 'probe' });
    const zero = detectAntigravityReviewer({ enabledFrameworks: ['antigravity-cli'], agyPathDetected: cask, agyHome: home, ...canaryPass() });
    expect(zero.reason).not.toBe('antigravity-credit-override-unverified');
    noteAgyCredits({ home, remaining: 3, nowMs: 2 });
    const d = detectAntigravityReviewer({ enabledFrameworks: ['antigravity-cli'], agyPathDetected: cask, agyHome: home, ...canaryPass() });
    expect(d).toMatchObject({ available: false, reason: 'antigravity-credit-override-unverified' });
    // an owner decision, never an agent repair item (D118)
    expect(repairs).not.toContain('antigravity-credit-override-unverified');
    expect(owner).toEqual(['positive']);
  });

  it('D33: a cached identity serves the chosen pass without a probe', async () => {
    const machineDir = machine(null);
    const cask = acceptedCaskBin(machineDir);
    const probes: string[] = [];
    configureAgySpawnGates({
      agentId: 'test-agent', instarMcpServers: [], launchPath: () => cask, machineDir, repair: () => undefined,
      probeIdentity: async (_b, h) => { probes.push(h); return 'match'; },
    });
    const home = freshHome();
    noteAgyIdentity({ home, observedEmail: 'owner@example.com', expectedEmail: 'owner@example.com', nowMs: Date.now(), source: 'probe' });
    stubFake('MODE', 'ok');
    const r = await entry.review({ promptText: 'SPEC', timeoutMs: 60_000, detectionOverride: detection(home, { binaryPath: cask, agyAccountEmail: 'owner@example.com' }) });
    expect(r).toMatchObject({ status: 'ok' });
    expect(probes).toEqual([]);
  });

  it('a run whose own log names another account is discarded (identity mismatch)', async () => {
    stubFake('MODE', 'ok');
    const home = freshHome();
    const r = await entry.review({
      promptText: 'SPEC', timeoutMs: 60_000,
      detectionOverride: detection(home, { agyAccountEmail: 'someone-else@example.com' }),
    });
    expect(r).toMatchObject({ status: 'degraded', reason: 'antigravity-identity-mismatch' });
    expect(r.verdict).toBeUndefined();
  });

  it('a run whose own log names the placed account is kept', async () => {
    stubFake('MODE', 'ok');
    const r = await entry.review({
      promptText: 'SPEC', timeoutMs: 60_000,
      detectionOverride: detection(freshHome(), { agyAccountEmail: 'Owner@Example.com' }),
    });
    expect(r).toMatchObject({ status: 'ok', verdict: 'MINOR ISSUES' });
  });

  it('D44: the pass workspace holds no dot-directory (TMPDIR is a sibling)', async () => {
    stubFake('MODE', 'ok');
    const record = path.join(root, `rec-tmp-${Date.now()}.txt`);
    stubFake('RECORD', record);
    const home = freshHome();
    await entry.review({ promptText: 'SPEC', timeoutMs: 60_000, detectionOverride: detection(home) });
    const cwd = fs.readFileSync(record, 'utf8').split('\n').find((l) => l.startsWith('CWD:'))!.slice(4);
    expect(cwd).not.toContain(`${path.sep}.`);
    expect(fs.existsSync(path.join(path.dirname(home), 'review-tmp'))).toBe(true);
  });
});

describe('D19: familyEvidence selection, crossFamily stays boolean false', () => {
  it('detection books crossFamily false', () => {
    const d = detectAntigravityReviewer({ enabledFrameworks: ['antigravity-cli'], agyPathDetected: bin, agyHome: freshHome(), ...canaryPass() });
    expect(d.crossFamily).toBe(false);
  });
});
