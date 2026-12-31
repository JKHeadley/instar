/**
 * The released package that our machines install before npm lists it. The fault these cases catch: bytes that are not
 * the release (another run, another commit, a hand-started candidate, a changed file) get installed on every machine.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fetchReleasedPackage } from '../../src/core/releasedPackage.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { scaled } from '../helpers/loadScale.js';
// @ts-expect-error - .mjs script, no types.
import * as released from '../../scripts/released-package.mjs';

const SCRIPT = path.resolve('scripts/released-package.mjs');
const VERSION = '1.3.42';
const LANDING = 'a'.repeat(40);
const CUT = 'b'.repeat(40);
const SITE = 'https://github.com/JKHeadley/instar';
const EXPECTED = { version: VERSION, sourceSha: LANDING, cutSha: CUT, runId: '1234', runAttempt: '1' };
const SIGNER = { workflow: `${SITE}/.github/workflows/publish.yml@refs/heads/main`, ref: 'refs/heads/main', trigger: 'push', runner: 'github-hosted',
  source: LANDING, run: `${SITE}/actions/runs/1234/attempts/1` };
/** The signing certificate of a published release, as npm shows it to everybody. */
const CERTIFICATE = [
  'MIIGxDCCBkmgAwIBAgIUJH1lW2R34cTAcdPSioHFQtQ/42UwCgYIKoZIzj0EAwMwNzEVMBMGA1UEChMMc2lnc3RvcmUuZGV2MR4wHAYDVQQDExVzaWdzdG9yZS1pbnRlcm1lZGlhdGUwHhcNMjYxMj',
  'I3MDQzNzAzWhcNMjYxMjI3MDQ0NzAzWjAAMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEMX9WisUUDBoSmdJxtMPTDhHjguUFfqFG9ATFXlCEwKvuqd28uGHRdvqlQ1hDgJ1F4OaBpdrNChikjz3P',
  'qJVYraOCBWgwggVkMA4GA1UdDwEB/wQEAwIHgDATBgNVHSUEDDAKBggrBgEFBQcDAzAfBgNVHSMEGDAWgBTf0+nPViQRlvmo2OkoVaLGLhhkPzBfBgNVHREBAf8EVTBThlFodHRwczovL2dpdGh1Yi',
  '5jb20vSktIZWFkbGV5L2luc3Rhci8uZ2l0aHViL3dvcmtmbG93cy9wdWJsaXNoLnltbEByZWZzL2hlYWRzL21haW4wOQYKKwYBBAGDvzABAQQraHR0cHM6Ly90b2tlbi5hY3Rpb25zLmdpdGh1YnVz',
  'ZXJjb250ZW50LmNvbTASBgorBgEEAYO/MAECBARwdXNoMDYGCisGAQQBg78wAQMEKDdkMTI4OTc3MmQwMGZhMjI3OWQzNWNlMjMyZTRhNGQ2ZTY4NDZkZTUwHAYKKwYBBAGDvzABBAQOUHVibGlzaC',
  'B0byBucG0wHgYKKwYBBAGDvzABBQQQSktIZWFkbGV5L2luc3RhcjAdBgorBgEEAYO/MAEGBA9yZWZzL2hlYWRzL21haW4wOwYKKwYBBAGDvzABCAQtDCtodHRwczovL3Rva2VuLmFjdGlvbnMuZ2l0',
  'aHVidXNlcmNvbnRlbnQuY29tMGEGCisGAQQBg78wAQkEUwxRaHR0cHM6Ly9naXRodWIuY29tL0pLSGVhZGxleS9pbnN0YXIvLmdpdGh1Yi93b3JrZmxvd3MvcHVibGlzaC55bWxAcmVmcy9oZWFkcy',
  '9tYWluMDgGCisGAQQBg78wAQoEKgwoN2QxMjg5NzcyZDAwZmEyMjc5ZDM1Y2UyMzJlNGE0ZDZlNjg0NmRlNTAdBgorBgEEAYO/MAELBA8MDWdpdGh1Yi1ob3N0ZWQwMwYKKwYBBAGDvzABDAQlDCNo',
  'dHRwczovL2dpdGh1Yi5jb20vSktIZWFkbGV5L2luc3RhcjA4BgorBgEEAYO/MAENBCoMKDdkMTI4OTc3MmQwMGZhMjI3OWQzNWNlMjMyZTRhNGQ2ZTY4NDZkZTUwHwYKKwYBBAGDvzABDgQRDA9yZW',
  'ZzL2hlYWRzL21haW4wGgYKKwYBBAGDvzABDwQMDAoxMTYxMzkxNDMwMCwGCisGAQQBg78wARAEHgwcaHR0cHM6Ly9naXRodWIuY29tL0pLSGVhZGxleTAYBgorBgEEAYO/MAERBAoMCDEyNjMxOTM1',
  'MGEGCisGAQQBg78wARIEUwxRaHR0cHM6Ly9naXRodWIuY29tL0pLSGVhZGxleS9pbnN0YXIvLmdpdGh1Yi93b3JrZmxvd3MvcHVibGlzaC55bWxAcmVmcy9oZWFkcy9tYWluMDgGCisGAQQBg78wAR',
  'MEKgwoN2QxMjg5NzcyZDAwZmEyMjc5ZDM1Y2UyMzJlNGE0ZDZlNjg0NmRlNTAUBgorBgEEAYO/MAEUBAYMBHB1c2gwVwYKKwYBBAGDvzABFQRJDEdodHRwczovL2dpdGh1Yi5jb20vSktIZWFkbGV5',
  'L2luc3Rhci9hY3Rpb25zL3J1bnMvNTIwNTczNTQxOTQvYXR0ZW1wdHMvMTAWBgorBgEEAYO/MAEWBAgMBnB1YmxpYzA5BgorBgEEAYO/MAEYBCsMKXJlcG86SktIZWFkbGV5L2luc3RhcjpyZWY6cm',
  'Vmcy9oZWFkcy9tYWluMIGKBgorBgEEAdZ5AgQCBHwEegB4AHYA3T0wasbHETJjGR4cmWc3AqJKXrjePK3/h4pygC8p7o4AAAGitcmw1AAABAMARzBFAiBg/d45AQy7puLigNNbHorZqzMzpdgEA7gD',
  'XuqSjCoe1gIhAK/BbO5q7hpD4sZkXvK3PkR92Bwoh4DjEsWt2FusM4TzMAoGCCqGSM49BAMDA2kAMGYCMQCaYYi0/+trnyEsdyjqCOiakp0Y1PWhDY3MYsHvCuulfaQJpH4aTQcLBHt/UeUbHBYCMQ',
  'DIKYScEB3SMlW7JyrWV+xtsUI8kcT8bmt/EHHMh7lmx3Xn1RjFaPws5UPtSErYNEc=',
].join('');

let dir: string;
let file: string;
let sum: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'released-package-test-'));
  file = tarball('instar', VERSION);
  sum = createHash('sha512').update(fs.readFileSync(file)).digest('hex');
});
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'released-package test cleanup' }); });

function tarball(name: string, version: string): string {
  const root = fs.mkdtempSync(path.join(dir, 'tar-'));
  fs.mkdirSync(path.join(root, 'package'));
  fs.writeFileSync(path.join(root, 'package', 'package.json'), JSON.stringify({ name, version }));
  execFileSync('tar', ['-czf', path.join(root, 'made.tgz'), '-C', root, 'package']);
  return path.join(root, 'made.tgz');
}

type Statement = { _type: string; predicateType: string; subject: Array<{ name: string; digest: { sha512: string } }>; predicate: Record<string, any> };
/** What the release job would sign for this file, then changed by `change`. */
async function bundle(change: (s: Statement) => void = () => {}) {
  const env = { GITHUB_SHA: LANDING, GITHUB_RUN_ID: '1234', GITHUB_RUN_ATTEMPT: '1' };
  const statement = await released.statementFor(file, { passed: true, sha512: sum }, LANDING, env, CUT) as Statement;
  change(statement);
  return { dsseEnvelope: { payload: Buffer.from(JSON.stringify(statement)).toString('base64') } };
}
const tools = (signer: Partial<typeof SIGNER> = {}, check: () => unknown = () => {}) => ({ check, facts: () => ({ ...SIGNER, ...signer }) });

describe('the proof of a released package', () => {
  it('accepts what the release job signs, and names the file', async () => {
    expect(await released.proveFile(file, await bundle(), EXPECTED, tools())).toMatchObject({ ...EXPECTED, sha512: sum, file });
  });

  it('reads who signed from the certificate itself, with the library that npm brings', () => {
    const { X509Certificate } = released.npmSigstore();
    expect(released.certificateFacts({ verificationMaterial: { certificate: { rawBytes: CERTIFICATE } } }, X509Certificate)).toEqual({
      ...SIGNER, source: '7d1289772d00fa2279d35ce232e4a4d6e6846de5', run: `${SITE}/actions/runs/52057354194/attempts/1`,
    });
    expect(() => released.certificateFacts({ verificationMaterial: { publicKey: {} } }, X509Certificate)).toThrow('certificate');
  });

  it.each([
    ['workflow', { workflow: `${SITE}/.github/workflows/other.yml@refs/heads/main` }],
    ['workflow', { ref: 'refs/heads/side' }],
    ['trigger', { trigger: 'workflow_dispatch' }], // a candidate that a person started has the same signer otherwise
    ['runner', { runner: 'self-hosted' }],
    ['source', { source: 'c'.repeat(40) }],
    ['run', { run: `${SITE}/actions/runs/1234/attempts/2` }],
  ])('refuses another %s in the certificate, whatever the statement says', async (reason, signer) => {
    await expect(released.proveFile(file, await bundle(), EXPECTED, tools(signer))).rejects.toThrow(new RegExp(`^${reason}$`));
  });

  it.each<[string, (s: Statement) => void]>([
    ['statement', (s) => { s.predicateType = 'https://slsa.dev/provenance/v1'; }], // npm's own proof says nothing about our smoke test
    ['version', (s) => { s.subject[0].name = 'pkg:npm/instar@1.3.41'; }],
    ['tag', (s) => { s.predicate.cutSha = LANDING; }],
    ['tag', (s) => { s.predicate.tag = 'v1.3.41'; }],
    ['source', (s) => { s.predicate.sourceSha = CUT; }],
    ['npm', (s) => { delete s.predicate.npm; }],
    ['smoke', (s) => { delete s.predicate.smoke; }],
    ['smoke', (s) => { s.predicate.smoke.passed = false; }],
    ['smoke', (s) => { s.predicate.smoke.sha512 = 'd'.repeat(128); }],
    ['sum', (s) => { s.subject[0].digest.sha512 = s.predicate.smoke.sha512 = 'd'.repeat(128); }],
  ])('refuses a statement with a wrong %s', async (reason, change) => {
    await expect(released.proveFile(file, await bundle(change), EXPECTED, tools())).rejects.toThrow(new RegExp(`^${reason}$`));
  });

  it('refuses a signature that does not hold, missing expected facts, changed bytes and another package', async () => {
    const good = await bundle();
    await expect(released.proveFile(file, good, EXPECTED, tools({}, () => { throw new Error('bad'); }))).rejects.toThrow(/^signature$/);
    await expect(released.proveFile(file, good, EXPECTED, tools({}, async () => { throw new Error('bad, but later'); }))).rejects.toThrow(/^signature$/);
    await expect(released.proveFile(file, good, { ...EXPECTED, runAttempt: undefined }, tools())).rejects.toThrow(/^no-expected-facts$/);
    fs.appendFileSync(file, 'x');
    await expect(released.proveFile(file, good, EXPECTED, tools())).rejects.toThrow(/^sum$/);
    file = tarball('instar-other', VERSION);
    sum = createHash('sha512').update(fs.readFileSync(file)).digest('hex');
    await expect(released.proveFile(file, await bundle(), EXPECTED, tools())).rejects.toThrow(/^package$/);
  });

  it('signs only a file whose smoke test passed, in the run of its own landing', async () => {
    const env = { GITHUB_SHA: LANDING, GITHUB_RUN_ID: '1234', GITHUB_RUN_ATTEMPT: '1' };
    await expect(released.statementFor(file, { passed: false, sha512: sum }, LANDING, env, CUT)).rejects.toThrow('smoke test');
    await expect(released.statementFor(file, { passed: true, sha512: 'd'.repeat(128) }, LANDING, env, CUT)).rejects.toThrow('smoke test');
    await expect(released.statementFor(file, { passed: true, sha512: sum }, CUT, env, CUT)).rejects.toThrow('later commit');
  });

  it('signs only the file that was packed AND started, whatever the storage between the jobs holds', async () => {
    const env = { GITHUB_SHA: LANDING, GITHUB_RUN_ID: '1234', GITHUB_RUN_ATTEMPT: '1' };
    const other = 'd'.repeat(128);
    expect(released).toHaveProperty('offeredStatement');
    expect(await released.offeredStatement(file, sum, sum, LANDING, env, CUT)).toMatchObject({ predicate: { smoke: { passed: true, sha512: sum }, cutSha: CUT } });
    await expect(released.offeredStatement(file, other, sum, LANDING, env, CUT)).rejects.toThrow('not the file that the release job packed');
    for (const started of [other, '']) await expect(released.offeredStatement(file, sum, started, LANDING, env, CUT)).rejects.toThrow('smoke test');
    await expect(released.offeredStatement(file, sum, sum, LANDING, env, '')).rejects.toThrow('release commit');
  });
});

describe('fetching a release', () => {
  const out = () => path.join(dir, 'out');
  const noGh = () => null;
  const published = (attempt: number, conclusion = 'success') => ({ name: 'Bump & Publish', run_attempt: attempt, status: 'completed', conclusion, started_at: '2026-01-01T10:00:00Z' });
  /** The code host's answers; `change` replaces single ones, null = 404. */
  async function host(change: Record<string, unknown> = {}) {
    const run = { id: 1234, run_attempt: 1, head_sha: LANDING, event: 'push' };
    const answers: Record<string, unknown> = {
      [`git/ref/tags/v${VERSION}`]: { object: { type: 'commit', sha: CUT } },
      [`git/commits/${CUT}`]: { parents: [{ sha: LANDING }] },
      'publish.yml/runs': { workflow_runs: [run] },
      'runs/1234/jobs': { jobs: [published(1)] },
      [`instar-${VERSION}.release.json`]: await bundle(),
      [`instar-${VERSION}.tgz`]: fs.readFileSync(file),
      ...change,
    };
    return async (url: string) => {
      const answer = Object.entries(answers).find(([part]) => String(url).includes(part))?.[1];
      if (answer === null || answer === undefined) return new Response('', { status: 404 });
      return new Response(Buffer.isBuffer(answer) ? new Uint8Array(answer) : JSON.stringify(answer));
    };
  }

  it('gives the proven file in a new private folder', async () => {
    const got = await released.fetchRelease(VERSION, LANDING, out(), undefined, { tools: tools(), gh: noGh, fetchImpl: await host() });
    expect(got).toMatchObject({ ...EXPECTED, sha512: sum });
    expect(fs.readFileSync(got.file)).toEqual(fs.readFileSync(file));
    if (process.platform !== 'win32') expect(fs.statSync(out()).mode & 0o777).toBe(0o700);
  });

  it.each<[string, string, Record<string, unknown>]>([
    ['the tag', 'NotThereYet', { [`git/ref/tags/v${VERSION}`]: null }],
    ['a run', 'NotThereYet', { 'publish.yml/runs': { workflow_runs: [] } }],
    ['the finished release job', 'NotThereYet', { 'runs/1234/jobs': { jobs: [published(1, 'failure'), { ...published(1), name: 'Another job' }] } }],
    ['one clear attempt', 'NotThereYet', { 'runs/1234/jobs': { jobs: [published(1), { ...published(2), started_at: '2026-01-01T11:00:00Z' }] } }],
    ['the statement', 'NotThereYet', { [`instar-${VERSION}.release.json`]: null }],
    ['the package', 'NotThereYet', { [`instar-${VERSION}.tgz`]: null }],
    ['the right parent of the tag', 'NotValid', { [`git/commits/${CUT}`]: { parents: [{ sha: 'c'.repeat(40) }] } }],
    ['the right bytes', 'NotValid', { [`instar-${VERSION}.tgz`]: Buffer.from('something else') }],
  ])('without %s it says %s and leaves no folder', async (_what, kind, change) => {
    const error = await released.fetchRelease(VERSION, LANDING, out(), undefined, { tools: tools(), gh: noGh, fetchImpl: await host(change) }).catch((e: Error) => e);
    expect(error).toBeInstanceOf(released[kind]);
    expect(fs.existsSync(out())).toBe(false);
  });

  it('asks through the signed-in gh tool where there is one, because the open way is used up after 60 questions an hour', async () => {
    const asked: string[] = [];
    const gh = (question: string) => { asked.push(question); return question.includes('/runs?') ? JSON.stringify({ workflow_runs: [] }) : null; };
    await expect(released.fetchRelease(VERSION, LANDING, out(), undefined, { tools: tools(), gh, fetchImpl: await host() })).rejects.toBeInstanceOf(released.NotThereYet);
    expect(asked.map((question) => question.startsWith('repos/JKHeadley/instar/'))).toEqual([true, true, true]); // two of them were answered the open way
  });

  it('takes the attempt that published, when only a later job failed and was repeated', async () => {
    const change = { 'publish.yml/runs': { workflow_runs: [{ id: 1234, run_attempt: 2, head_sha: LANDING, event: 'push', status: 'completed', conclusion: 'failure' }] },
      // As the code host lists it: the job that had succeeded stands under both attempts, with one start time.
      'runs/1234/jobs': { jobs: [{ ...published(2, 'failure'), name: 'Start the smoke test' }, published(2), published(1)] } };
    expect(await released.fetchRelease(VERSION, LANDING, out(), undefined, { tools: tools(), gh: noGh, fetchImpl: await host(change) })).toMatchObject(EXPECTED);
  });

  it('never takes a folder that is there already, and does not touch it', async () => {
    fs.mkdirSync(out());
    fs.writeFileSync(path.join(out(), 'earlier'), 'x');
    await expect(released.fetchRelease(VERSION, LANDING, out(), undefined, { tools: tools(), gh: noGh, fetchImpl: await host() })).rejects.toThrow('EEXIST');
    expect(fs.readdirSync(out())).toEqual(['earlier']);
  });

  it('puts nothing into a folder that somebody makes while the files are loading', async () => {
    const answer = await host();
    const fetchImpl = async (url: string) => { if (String(url).endsWith('.tgz')) fs.mkdirSync(out()); return answer(url); };
    await expect(released.fetchRelease(VERSION, LANDING, out(), undefined, { tools: tools(), gh: noGh, fetchImpl })).rejects.toThrow('EEXIST');
    expect(fs.readdirSync(out())).toEqual([]);
  });

  it('the server installs nothing on "not valid", takes npm on "not there yet" and on anything unclear', async () => {
    const answer = (body: string) => { const p = path.join(dir, 'answer.mjs'); fs.writeFileSync(p, body); return fetchReleasedPackage(VERSION, LANDING, p); };
    expect(await answer("console.error('not valid: sum'); process.exit(4)")).toEqual({ invalid: 'sum' });
    expect(await answer('process.exit(3)')).toBeNull();
    expect(await answer("console.log('no JSON')")).toBeNull();
    const good = await answer("import fs from 'node:fs'; fs.mkdirSync(process.argv[5]); console.log(JSON.stringify({ file: process.argv[5], sha512: process.argv[3] + process.argv[4] }))");
    expect(good).toMatchObject({ sha512: VERSION + LANDING });
    const { path: folder, dispose } = good as { path: string; dispose: () => void };
    expect(fs.existsSync(folder)).toBe(true);
    dispose();
    expect(fs.existsSync(path.dirname(folder))).toBe(false);
  });

  it('says later whether npm has the same bytes', async () => {
    const npm = (integrity: string) => async () => new Response(JSON.stringify({ dist: { integrity } }));
    const integrity = `sha512-${Buffer.from(sum, 'hex').toString('base64')}`;
    expect(await released.compareWithNpm(VERSION, sum, { fetchImpl: npm(integrity) })).toBe(true);
    expect(await released.compareWithNpm(VERSION, sum, { fetchImpl: npm('sha512-other') })).toBe(false);
    await expect(released.compareWithNpm(VERSION, sum, { fetchImpl: async () => new Response('', { status: 404 }) })).rejects.toBeInstanceOf(released.NotThereYet);
  });
});

describe('the shelf', () => {
  const pair = (v: string) => [`instar-${v}.tgz`, `instar-${v}.release.json`];

  it('offers only whole pairs, and counts versions as numbers', () => {
    expect(released.completeVersions([...pair('1.3.100'), ...pair('1.3.99'), 'instar-1.3.101.tgz', 'instar-1.3.102.release.json'])).toEqual(['1.3.99', '1.3.100']);
  });

  it('takes off only what is older than the newest ones, and never a file that is not a package', () => {
    const names = [...pair('1.3.9'), ...pair('1.3.10'), ...pair('1.3.11'), 'Other.zip'];
    expect(released.outdatedFiles(names, 2)).toEqual(pair('1.3.9'));
    expect(released.outdatedFiles(names)).toEqual([]);
  });
});

describe('storing', () => {
  function shelf(there: boolean, assets: string[] = []) {
    const asked: string[][] = [];
    const gh = (...args: string[]) => {
      asked.push(args);
      if (args[1] === 'view' && args[4] === 'tagName' && !there) throw new Error('release not found');
      return JSON.stringify({ assets: assets.map((name) => ({ name })) });
    };
    return { asked, gh };
  }

  it('makes the shelf on the release commit, so its tag changes no range of another release, and puts the statement last', () => {
    const { asked, gh } = shelf(false);
    released.store(gh, 'a.tgz', 'a.release.json', CUT);
    const create = asked.find((args) => args[1] === 'create')!;
    expect(create[create.indexOf('--target') + 1]).toBe(CUT);
    expect(create).toEqual(expect.arrayContaining(['--prerelease', '--latest=false'])); // the Mac app stays the latest release
    expect(asked.filter((args) => args[1] === 'upload').map((args) => args[3])).toEqual(['a.tgz', 'a.release.json']);
  });

  it('keeps an existing shelf, takes the oldest version off, and a failed clean-up does not undo the offer', () => {
    const names = Array.from({ length: 101 }, (_, i) => [`instar-1.0.${i}.tgz`, `instar-1.0.${i}.release.json`]).flat();
    const { asked, gh } = shelf(true, names);
    released.store(gh, 'a.tgz', 'a.release.json', CUT);
    expect(asked.some((args) => args[1] === 'create')).toBe(false);
    expect(asked.filter((args) => args[1] === 'delete-asset').map((args) => args[3])).toEqual(names.slice(0, 2));
    const failing = (...args: string[]) => { if (args[1] === 'delete-asset') throw new Error('no'); return gh(...args); };
    expect(() => released.store(failing, 'a.tgz', 'a.release.json', CUT)).not.toThrow();
  });
});

describe('waiting for the packed file', () => {
  const env = { GITHUB_RUN_ID: '1234', GITHUB_RUN_ATTEMPT: '2' };
  /** Each round: does the file exist, has the release job ended? null = no answer. */
  async function wait(rounds: Array<{ file: boolean; ended: boolean } | null>) {
    expect(released).toHaveProperty('waitForPackage');
    let round = 0;
    const ask = async (question: string) => {
      const now = rounds[Math.min(round, rounds.length - 1)];
      if (!now) throw new Error('no answer');
      if (question.includes('/artifacts')) return { artifacts: now.file ? [{ name: 'packed' }] : [{ name: 'another' }] };
      expect(question).toContain('runs/1234/attempts/2/jobs');
      return { jobs: [{ name: 'Another job', status: 'completed' }, { name: 'Bump & Publish', status: now.ended ? 'completed' : 'in_progress' }] };
    };
    return { there: await released.waitForPackage('packed', env, ask, async () => { round += 1; }), round };
  }

  it('goes on as soon as the file is there, also after a question without an answer', async () => {
    expect(await wait([{ file: false, ended: false }, null, { file: true, ended: false }])).toEqual({ there: true, round: 2 });
    expect(await wait([{ file: true, ended: true }])).toEqual({ there: true, round: 0 });
  });

  it('ends when the release job ended without a file, and in any case, because the next release waits for it', async () => {
    expect(await wait([{ file: false, ended: false }, { file: false, ended: true }])).toEqual({ there: false, round: 1 });
    expect(await wait([null])).toEqual({ there: false, round: 60 });
  });
});

describe('packing', () => {
  it('writes the landing into the package, because npm does so only for a folder, and puts package.json back', () => {
    const before = '{ "name": "made-up",\n  "version": "1.0.0" }\n';
    fs.writeFileSync(path.join(dir, 'package.json'), before);
    const done = spawnSync(process.execPath, [SCRIPT, 'pack', LANDING, path.join(dir, 'release')], { cwd: dir, encoding: 'utf8', timeout: scaled(30_000) });
    expect(done.status, done.stderr).toBe(0);
    const made = done.stdout.trim().split('\n').at(-1)!;
    expect(JSON.parse(execFileSync('tar', ['-xOzf', made, 'package/package.json'], { encoding: 'utf8' }))).toMatchObject({ version: '1.0.0', gitHead: LANDING });
    expect(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).toBe(before);
  });
});
