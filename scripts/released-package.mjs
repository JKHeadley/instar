#!/usr/bin/env node
/**
 * The released package with a proof of its own, so that a machine can install a release before npm lists it
 * (npm keeps an accepted version invisible for minutes, at times for close to an hour).
 *
 * In publish.yml, in three jobs, because a clean install runs code from outside:
 *   pack SOURCE_SHA OUTDIR        "publish": pack once; the same file goes to npm and to the machines
 *   wait ARTIFACT, smoke FILE     "start-package", which can only read: install that file into an empty folder, start it
 *   offer FILE PACKED_SHA512 STARTED_SHA512 SOURCE_SHA CUT_SHA  "offer-package", which installs nothing: after npm
 *                                 accepted it and main has the release commit (CUT_SHA): sign, then upload both
 * On a machine:
 *   fetch VERSION SOURCE_SHA OUTDIR [RUN_ID]   0 = proven, 3 = not there yet (use npm as before), 4 = there but not valid
 *   verify FILE STATEMENT EXPECTED.json        the same proof for files that are already here
 *   newest                                     VERSION SOURCE RUN of the highest version on offer; a hint, never a proof
 *   compare VERSION SHA512                     0 = same as npm, 3 = npm does not list it yet, 5 = DIFFERENT
 *
 * One file on purpose, without imports from this repository: an installer can pin it by its sum.
 * Signing and checking use the Sigstore library that npm itself brings.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const PACKAGE = 'instar';
const REPOSITORY = 'JKHeadley/instar';
const REPOSITORY_URL = `https://github.com/${REPOSITORY}`;
const API = 'https://api.github.com/';
const WORKFLOW = `${REPOSITORY_URL}/.github/workflows/publish.yml@refs/heads/main`;
const ISSUER = 'https://token.actions.githubusercontent.com';
/** One standing pre-release that only stores files. The Mac app keeps the place of the "latest" release. */
export const SHELF = 'machine-packages';
export const STATEMENT_TYPE = `${REPOSITORY_URL}/ordinary-release/v1`;
/** The job of publish.yml that packs and publishes. Installers know it by this name too. */
const JOB = 'Bump & Publish';
const KEEP = 100;
const VERSION_RE = /^\d+\.\d+\.\d+$/;
const SHA_RE = /^[0-9a-f]{40}$/;
const SHA512_RE = /^[0-9a-f]{128}$/;
const RUN_RE = /^[1-9]\d*$/;
const MAX_PACKAGE_BYTES = 400 * 1024 * 1024;
const MAX_STATEMENT_BYTES = 1024 * 1024;

export class NotThereYet extends Error {}
/** `message` is one word: it is what a person gets to read. */
export class NotValid extends Error {}

const packageFile = (version) => `${PACKAGE}-${version}.tgz`;
const statementFile = (version) => `${PACKAGE}-${version}.release.json`;
const same = (reason, actual, expected) => { if (actual !== expected) throw new NotValid(reason); };

export async function sha512Of(file) {
  const hash = createHash('sha512');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

/** npm's own copy of the Sigstore library: beside the running Node first, because a service has a short PATH. */
export function npmSigstore() {
  const bin = path.dirname(fs.realpathSync(process.execPath));
  const roots = [path.join(bin, '..', 'lib', 'node_modules'), path.join(bin, 'node_modules')];
  let root = roots.find((dir) => fs.existsSync(path.join(dir, 'npm', 'package.json')));
  root ??= execFileSync('npm', ['root', '--global'], { encoding: 'utf8', timeout: 20_000 }).trim();
  const fromNpm = createRequire(path.join(root, 'npm', 'package.json'));
  const sigstore = fromNpm('sigstore');
  const { X509Certificate } = createRequire(fromNpm.resolve('sigstore'))('@sigstore/core');
  return { ...sigstore, X509Certificate };
}

/** The text of a certificate field written as a DER UTF8String (all fields used here are shorter than 64 KiB). */
function derText(value) {
  if (!value || value[0] !== 0x0c) return '';
  const long = value[1] & 0x80 ? value[1] & 0x7f : 0;
  return Buffer.from(value.subarray(2 + long)).toString('utf8');
}

/**
 * Who signed, read from the signing certificate. Sigstore writes these fields from the code host's own token;
 * nothing in our job can choose them. That is why they count and the words of the statement do not.
 */
export function certificateFacts(bundle, X509Certificate) {
  const material = bundle?.verificationMaterial;
  const raw = material?.certificate?.rawBytes ?? material?.x509CertificateChain?.certificates?.[0]?.rawBytes;
  if (!raw) throw new NotValid('certificate');
  const certificate = X509Certificate.parse(Buffer.from(raw, 'base64'));
  const field = (n) => derText(certificate.extension(`1.3.6.1.4.1.57264.1.${n}`)?.value);
  return { workflow: field(18), runner: field(11), source: field(13), ref: field(14), trigger: field(20), run: field(21) };
}

/**
 * Proves the statement and returns the sum the file must have. `expected` {version, sourceSha, runId, runAttempt, cutSha}
 * never comes from the statement. `check(bundle)` throws unless the signature, the chain, the log and the signer are right.
 */
export async function provenSum(bundle, expected, { check, facts }) {
  if (!expected || !VERSION_RE.test(expected.version) || !SHA_RE.test(expected.sourceSha) || !SHA_RE.test(expected.cutSha)
    || !RUN_RE.test(String(expected.runId)) || !RUN_RE.test(String(expected.runAttempt))) throw new NotValid('no-expected-facts');
  try { await check(bundle); } catch { throw new NotValid('signature'); } // awaited, so a library that answers later cannot be passed by

  const signer = facts(bundle);
  same('workflow', signer.workflow, WORKFLOW);
  same('workflow', signer.ref, 'refs/heads/main');
  same('trigger', signer.trigger, 'push');
  same('runner', signer.runner, 'github-hosted');
  same('source', signer.source, expected.sourceSha);
  same('run', signer.run, `${REPOSITORY_URL}/actions/runs/${expected.runId}/attempts/${expected.runAttempt}`);

  let statement;
  try { statement = JSON.parse(Buffer.from(bundle.dsseEnvelope.payload, 'base64').toString('utf8')); } catch { throw new NotValid('statement'); }
  same('statement', statement?._type, 'https://in-toto.io/Statement/v1');
  same('statement', statement.predicateType, STATEMENT_TYPE);
  same('statement', statement.subject?.length, 1);
  const said = statement.predicate ?? {};
  same('version', statement.subject[0].name, `pkg:npm/${PACKAGE}@${expected.version}`);
  same('version', said.version, expected.version);
  same('source', said.sourceSha, expected.sourceSha);
  same('tag', said.tag, `v${expected.version}`);
  same('tag', said.cutSha, expected.cutSha);
  same('npm', said.npm?.accepted, true);
  same('smoke', said.smoke?.passed, true);
  const sum = statement.subject[0].digest?.sha512;
  if (!SHA512_RE.test(sum ?? '')) throw new NotValid('sum');
  same('smoke', said.smoke.sha512, sum);
  return sum;
}

/** Opens the archive, so it may run only after the file's sum was proven. */
function manifestOf(file) {
  return JSON.parse(execFileSync('tar', ['-xOzf', file, 'package/package.json'], { encoding: 'utf8', maxBuffer: MAX_STATEMENT_BYTES, timeout: 60_000 }));
}

export async function proveFile(file, bundle, expected, tools) {
  const sum = await provenSum(bundle, expected, tools);
  same('sum', await sha512Of(file), sum);
  const manifest = manifestOf(file);
  same('package', manifest.name, PACKAGE);
  same('package', manifest.version, expected.version);
  return { ...expected, sha512: sum, integrity: `sha512-${Buffer.from(sum, 'hex').toString('base64')}`, size: fs.statSync(file).size, file: path.resolve(file) };
}

/** The checker of the real signer. Fetching Sigstore's own keys needs the network: a failure there says nothing about the file. */
async function realTools() {
  const sigstore = npmSigstore();
  let verifier;
  try {
    verifier = await sigstore.createVerifier({ certificateIdentityURI: WORKFLOW, certificateIssuer: ISSUER, tlogThreshold: 1, ctLogThreshold: 1 });
  } catch (error) { throw new NotThereYet(`Sigstore keys: ${error?.message ?? error}`); }
  return { check: (bundle) => verifier.verify(bundle), facts: (bundle) => certificateFacts(bundle, sigstore.X509Certificate) };
}

async function get(url, { fetchImpl = fetch, timeoutMs = 20_000, accept } = {}) {
  let response;
  try {
    response = await fetchImpl(url, { headers: { 'User-Agent': 'instar-released-package', ...(accept ? { Accept: accept } : {}) }, signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) { throw new NotThereYet(`${url}: ${error?.message ?? error}`); }
  if (!response.ok) throw new NotThereYet(`${url}: HTTP ${response.status}`);
  return response;
}

/** Writes the answer's bytes to a new file. A broken or too long transfer is "not there yet": nothing was proven wrong. */
async function download(url, file, maxBytes, options) {
  const response = await get(url, options);
  const handle = fs.openSync(file, 'wx', 0o600);
  let size = 0;
  try {
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > maxBytes) throw new NotThereYet(`${url}: more than ${maxBytes} bytes`);
      fs.writeSync(handle, chunk);
    }
  } catch (error) { throw error instanceof NotThereYet ? error : new NotThereYet(`${url}: ${error?.message ?? error}`); } finally { fs.closeSync(handle); }
}

/**
 * The signed-in `gh` tool, where a machine has it: without a sign-in the code host answers only 60 questions an hour for
 * one address, and the machines of one home share theirs. The key stays inside `gh`. null = ask without it.
 */
function askGh(question) {
  for (const gh of ['gh', '/opt/homebrew/bin/gh', '/usr/local/bin/gh']) {
    try {
      return execFileSync(gh, ['api', question], { encoding: 'utf8', timeout: 20_000, maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
    } catch (error) { if (error?.code !== 'ENOENT') return null; }
  }
  return null;
}

/** One question to the code host about this repository. Every failure is "not there yet": it proves nothing wrong. */
async function askHost(question, options = {}) {
  const full = `repos/${REPOSITORY}/${question}`;
  const answer = (options.gh ?? askGh)(full) ?? await (await get(`${API}${full}`, { ...options, accept: 'application/vnd.github+json' })).text()
    .catch((error) => { throw new NotThereYet(`${full}: ${error?.message ?? error}`); });
  try { return JSON.parse(answer); } catch { throw new NotThereYet(`${full}: unreadable answer`); }
}

/**
 * What the code host itself says about this release: the tag's commit, its parent, the push run of that source, and the
 * attempt in which that run's publishing job succeeded. Not the run's newest attempt: when only a later job failed and
 * was repeated, the release and its proof are still those of the earlier attempt.
 */
export async function expectedFacts(version, sourceSha, runId, options = {}) {
  const tag = await askHost(`git/ref/tags/v${version}`, options);
  const cutSha = tag?.object?.type === 'commit' ? tag.object.sha : '';
  if (!SHA_RE.test(cutSha)) throw new NotValid('tag');
  const cut = await askHost(`git/commits/${cutSha}`, options);
  if (cut?.parents?.length !== 1 || cut.parents[0].sha !== sourceSha) throw new NotValid('source');
  const runs = await askHost(`actions/workflows/publish.yml/runs?event=push&branch=main&head_sha=${sourceSha}&per_page=20`, options);
  const run = (runs?.workflow_runs ?? []).find((r) => r.head_sha === sourceSha && r.event === 'push' && (!runId || String(r.id) === String(runId)));
  if (!run) throw new NotThereYet('no release run yet');
  const jobs = await askHost(`actions/runs/${run.id}/jobs?filter=all&per_page=100`, options);
  const done = (jobs?.jobs ?? []).filter((job) => job.name === JOB && job.status === 'completed' && job.conclusion === 'success');
  if (!done.length) throw new NotThereYet('the release job has not finished yet');
  // Repeating only the failed jobs lists a job that had succeeded again under each later attempt, with the start time of
  // the one time it really ran. Two start times mean that it ran twice.
  if (new Set(done.map((job) => job.started_at)).size !== 1) throw new NotThereYet('published more than once in this run');
  return { version, sourceSha, cutSha, runId: String(run.id), runAttempt: String(Math.min(...done.map((job) => job.run_attempt))) };
}

/**
 * Fetches and proves one release into OUTDIR, which must be new. The files are loaded and proven in a private folder
 * beside it, which gets the name OUTDIR only after the proof: nothing unproven ever lies under OUTDIR.
 */
export async function fetchRelease(version, sourceSha, outdir, runId, { tools, ...options } = {}) {
  if (!VERSION_RE.test(version) || !SHA_RE.test(sourceSha) || (runId && !RUN_RE.test(runId))) throw new NotValid('request');
  const dir = path.resolve(outdir);
  // An earlier success must not stand in for this one. Asked again before the last step: a rename takes an empty folder silently.
  const mustBeNew = () => { if (fs.existsSync(dir)) throw new Error(`EEXIST: ${dir} is there already`); };
  mustBeNew();
  const expected = await expectedFacts(version, sourceSha, runId, options);
  const unproven = fs.mkdtempSync(`${dir}.unproven-`); // beside it, so on the same disk; readable only for this user
  try {
    const at = `${REPOSITORY_URL}/releases/download/${SHELF}`;
    const statement = path.join(unproven, statementFile(version));
    const file = path.join(unproven, packageFile(version));
    await download(`${at}/${statementFile(version)}`, statement, MAX_STATEMENT_BYTES, options);
    await download(`${at}/${packageFile(version)}`, file, MAX_PACKAGE_BYTES, { ...options, timeoutMs: 180_000 });
    let bundle;
    try { bundle = JSON.parse(fs.readFileSync(statement, 'utf8')); } catch { throw new NotValid('statement'); }
    const proven = await proveFile(file, bundle, expected, tools ?? await realTools());
    mustBeNew();
    fs.renameSync(unproven, dir);
    return { ...proven, file: path.join(dir, packageFile(version)), statement: path.join(dir, statementFile(version)) };
  } catch (error) {
    console.error(`nothing was put into ${dir}; what was loaded stays in ${unproven}`);
    throw error;
  }
}

const byVersion = (a, b) => { const [x, y] = [a, b].map((v) => v.split('.').map(Number)); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };

/** The versions that have BOTH files, lowest first. */
export function completeVersions(names) {
  const all = new Set(names);
  return [...all].map((name) => /^instar-(\d+\.\d+\.\d+)\.tgz$/.exec(name)?.[1]).filter((v) => v && all.has(statementFile(v))).sort(byVersion);
}

/** Files to take off the shelf: everything older than the newest KEEP versions, half pairs too. */
export function outdatedFiles(names, keep = KEEP) {
  const versionOf = (name) => /^instar-(\d+\.\d+\.\d+)\.(?:tgz|release\.json)$/.exec(name)?.[1];
  const kept = new Set([...new Set(names.map(versionOf).filter(Boolean))].sort(byVersion).slice(-keep));
  return names.filter((name) => versionOf(name) && !kept.has(versionOf(name)));
}

async function newest(options = {}) {
  const shelf = await askHost(`releases/tags/${SHELF}`, options);
  const names = [];
  for (let page = 1; page <= 10; page += 1) {
    const assets = await askHost(`releases/${shelf.id}/assets?per_page=100&page=${page}`, options);
    names.push(...assets.map((asset) => asset.name));
    if (assets.length < 100) break;
  }
  const version = completeVersions(names).at(-1);
  if (!version) throw new NotThereYet('nothing on offer');
  const bundle = await (await get(`${REPOSITORY_URL}/releases/download/${SHELF}/${statementFile(version)}`, options)).json();
  const said = JSON.parse(Buffer.from(bundle.dsseEnvelope.payload, 'base64').toString('utf8')).predicate;
  return `${version} ${said.sourceSha} ${said.runId}`;
}

export async function compareWithNpm(version, sha512, options = {}) {
  if (!VERSION_RE.test(version) || !SHA512_RE.test(sha512)) throw new NotValid('request');
  const release = await (await get(`https://registry.npmjs.org/${PACKAGE}/${version}`, options)).json();
  return release?.dist?.integrity === `sha512-${Buffer.from(sha512, 'hex').toString('base64')}`;
}

/**
 * Packs the checkout once. npm writes gitHead only when it publishes a FOLDER; we publish a file, and installers and
 * scripts/release-local.mjs find a version by it. So it is put in here, and package.json is put back at once.
 */
export function pack(sourceSha, outdir) {
  if (!SHA_RE.test(sourceSha)) throw new Error('pack: expected the full source commit');
  const before = fs.readFileSync('package.json', 'utf8');
  fs.mkdirSync(outdir, { recursive: true });
  try {
    fs.writeFileSync('package.json', `${JSON.stringify({ ...JSON.parse(before), gitHead: sourceSha }, null, 2)}\n`);
    const said = JSON.parse(execFileSync('npm', ['pack', '--json', '--ignore-scripts', '--pack-destination', outdir],
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'inherit'] }));
    return path.resolve(outdir, said[0].filename);
  } finally { fs.writeFileSync('package.json', before); }
}

/**
 * A clean install of exactly this file that starts and names its version. Without dependency scripts, as every machine installs.
 * It runs code that came from outside, so only in a job that cannot publish or sign. Its folder stays: that machine is
 * thrown away afterwards. The limits are short because the next release waits for the end of this run; a version that
 * misses them comes from npm.
 */
export async function smoke(file) {
  const { version } = manifestOf(file);
  const prefix = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-file-smoke-'));
  execFileSync('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--prefix', prefix, path.resolve(file)], { stdio: ['ignore', 'inherit', 'inherit'], timeout: 70_000 });
  const said = execFileSync(process.execPath, [path.join(prefix, 'node_modules', PACKAGE, 'dist', 'cli.js'), '--version'], { encoding: 'utf8', timeout: 20_000 });
  return { passed: said.split(/\s+/).includes(version), sha512: await sha512Of(file) };
}

/**
 * Waits until the release job of this run and attempt has handed over the packed file; false when it ended without one.
 * An unanswered question counts as "not yet". After ten minutes our machines wait for npm with this version.
 */
export async function waitForPackage(name, env, ask, pause = () => new Promise((resolve) => setTimeout(resolve, 10_000))) {
  const run = `actions/runs/${env.GITHUB_RUN_ID}`;
  for (let i = 0; i < 60; i += 1) {
    try {
      // The job first: a file that comes between the two questions is still seen.
      const { jobs } = await ask(`${run}/attempts/${env.GITHUB_RUN_ATTEMPT}/jobs?per_page=100`);
      const ended = jobs.some((job) => job.name === JOB && job.status === 'completed');
      if ((await ask(`${run}/artifacts?name=${name}`)).artifacts.some((one) => one.name === name)) return true;
      if (ended) return false;
    } catch (error) { console.log(`not answered, asking again: ${error?.message ?? error}`); }
    await pause();
  }
  return false;
}

/** What the job signs. `git` names the release cut by its tag, not by what main holds now. */
export async function statementFor(file, smokeResult, sourceSha, env, cutSha) {
  const { version } = manifestOf(file);
  const sum = await sha512Of(file);
  if (smokeResult?.passed !== true || smokeResult.sha512 !== sum) throw new Error('the smoke test did not pass for this file');
  // The certificate names the landing that started the run. A run that built a later commit has no matching proof.
  if (env.GITHUB_SHA !== sourceSha) throw new Error('this run built a later commit than the one that started it');
  return {
    _type: 'https://in-toto.io/Statement/v1',
    subject: [{ name: `pkg:npm/${PACKAGE}@${version}`, digest: { sha512: sum } }],
    predicateType: STATEMENT_TYPE,
    predicate: { repository: REPOSITORY, version, tag: `v${version}`, cutSha, sourceSha, runId: env.GITHUB_RUN_ID, runAttempt: env.GITHUB_RUN_ATTEMPT,
      npm: { accepted: true }, smoke: smokeResult },
  };
}

/** Puts both files on the shelf and takes the oldest off. */
export function store(gh, file, statement, cutSha) {
  try { gh('release', 'view', SHELF, '--json', 'tagName'); } catch {
    // The shelf brings a tag. On the release commit it changes no range: other scripts ask git for the nearest tag, and on
    // a landing that main got meanwhile it would hide that landing from its own release.
    gh('release', 'create', SHELF, '--prerelease', '--latest=false', '--target', cutSha, '--title', 'Packages for our own machines',
      '--notes', 'Storage only: the same files as on npm, each with a signed statement. Install Instar from npm.');
  }
  gh('release', 'upload', SHELF, file); // the statement last: a version is on offer only when both are there
  gh('release', 'upload', SHELF, statement);
  try {
    const names = JSON.parse(gh('release', 'view', SHELF, '--json', 'assets')).assets.map((asset) => asset.name);
    for (const name of outdatedFiles(names)) gh('release', 'delete-asset', SHELF, name, '--yes');
  } catch (error) { console.log(`::warning::old packages were not removed: ${error?.message ?? error}`); }
}

/** `packed` is the sum that the release job gave to npm, `started` the sum that the other job started. */
export async function offeredStatement(file, packed, started, sourceSha, env, cutSha) {
  if (!SHA_RE.test(cutSha ?? '')) throw new Error('the release commit was not named');
  // The file came through storage that the starting job can write to as well.
  if (await sha512Of(file) !== packed) throw new Error('this is not the file that the release job packed');
  return statementFor(file, { passed: started === packed, sha512: started }, sourceSha, env, cutSha);
}

async function offer(file, packed, started, sourceSha, cutSha) {
  const statement = await offeredStatement(file, packed, started, sourceSha, process.env, cutSha);
  const { version } = manifestOf(file);
  const bundle = await npmSigstore().attest(Buffer.from(JSON.stringify(statement)), 'application/vnd.in-toto+json');
  const out = path.join(path.dirname(file), statementFile(version));
  fs.writeFileSync(out, JSON.stringify(bundle));
  store((...args) => execFileSync('gh', [...args, '--repo', REPOSITORY], { encoding: 'utf8', timeout: 90_000 }), file, out, cutSha);
  console.log(`offered ${PACKAGE}@${version}`);
}

/** One output of this step, for the jobs behind it. */
const tellJob = (name, value) => { console.log(`${name}=${value}`); fs.appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`); };

const VERBS = {
  pack: async ([sourceSha, outdir]) => console.log(pack(sourceSha, outdir)),
  wait: async ([name]) => tellJob('there', await waitForPackage(name, process.env, askHost)),
  smoke: async ([file]) => {
    const { passed, sha512 } = await smoke(file);
    if (!passed) throw new Error('the installed release does not name its own version');
    tellJob('sha512', sha512);
  },
  offer: async (given) => offer(...given),
  fetch: async ([version, sourceSha, outdir, runId]) => console.log(JSON.stringify(await fetchRelease(version ?? '', sourceSha ?? '', outdir ?? '', runId))),
  verify: async ([file, statement, expected]) => {
    let facts;
    try { facts = JSON.parse(fs.readFileSync(expected, 'utf8')); } catch { throw new NotValid('no-expected-facts'); }
    console.log(JSON.stringify(await proveFile(file, JSON.parse(fs.readFileSync(statement, 'utf8')), facts, await realTools())));
  },
  newest: async () => console.log(await newest()),
  compare: async ([version, sha512]) => { if (!await compareWithNpm(version, sha512)) { console.error('DIFFERENT from npm'); process.exitCode = 5; } },
};

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const verb = VERBS[process.argv[2]];
  if (!verb) { console.error('usage: released-package.mjs pack|wait|smoke|offer|fetch|verify|newest|compare ...'); process.exit(2); }
  verb(process.argv.slice(3)).catch((error) => {
    console.error(error instanceof NotValid ? `not valid: ${error.message}` : error?.message ?? String(error));
    process.exitCode = error instanceof NotThereYet ? 3 : error instanceof NotValid ? 4 : 1;
  });
}
