/** The whole rented path of a predicted pair child, and a run whose bulk is tested outside: real git, plan, join, signature and record.
 * Only npm, the build, the vitest processes and the rented machine are simulated. */
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MAC_TESTS_MAX } from '../../../src/localVerify/landingApart.js';
import { runVerify, type VerifyRunInput } from '../../../src/localVerify/orchestrator.js';
import { realSeams } from '../../../src/localVerify/orchestratorSeams.js';
import { requestDigest } from '../../../src/localVerify/peerResultSignature.js';
import { readRentalBooking } from '../../../src/localVerify/rentalBooking.js';
import { createRentalSigner, validateRentalAggregate } from '../../../src/localVerify/rentalEvidence.js';
import type { RentalTransport } from '../../../src/localVerify/rentalRunner.js';
import { computeTrainPlan } from '../../../src/localVerify/trainScratch.js';
import { buildStalePreviewFixture, cleanupStalePreviewFixtures } from '../../helpers/stalePreviewGitFixture.js';

afterEach(() => cleanupStalePreviewFixtures());

const linuxUnit = 'tests/unit/linux.test.ts';
const linuxIntegration = 'tests/integration/linux.test.ts';
const macUnit = 'tests/unit/mac.test.ts';
const macIntegration = 'tests/integration/mac.test.ts';
const e2e = 'tests/e2e/linux.test.ts';
const PKG = JSON.stringify({
  name: 'instar',
  scripts: { build: 'tsc && node scripts/gen.mjs', lint: 'tsc --noEmit && node scripts/lint-a.js' },
  devDependencies: { vitest: '^2.1.9' },
});
const hookLimit = 'Error: Hook timed out in 10000ms.\n    at tests/integration/linux.test.ts:3:1';

function vitestJson(root: string, files: readonly string[], red: ReadonlySet<string>, skips: ReadonlySet<string> = new Set()) {
  const failed = files.filter(f => red.has(f)).length;
  const skipped = files.filter(f => skips.has(f)).length;
  return JSON.stringify({
    success: failed === 0, numPendingTestSuites: 0, numFailedTestSuites: failed,
    numTotalTests: 2 * files.length, numPassedTests: 2 * files.length - failed - skipped, numFailedTests: failed,
    numPendingTests: skipped, numTodoTests: 0,
    testResults: files.map(f => ({ name: root + '/' + f, status: red.has(f) ? 'failed' : 'passed', message: '',
      assertionResults: ['one', 'two'].map((fullName, i) => {
        const bad = i === 0 && red.has(f);
        return { fullName, status: bad ? 'failed' : i === 1 && skips.has(f) ? 'skipped' : 'passed', failureMessages: bad ? [hookLimit] : [] };
      }) })),
  });
}

/** `red`: files that fail in the joined run. `again`: those that also fail alone. `source`: a test file's text. */
async function rented(red: string[], again: string[] = [], source: Record<string, string> = {}, allowed = true) {
  const f = buildStalePreviewFixture({ sourceClone: 'none' });
  f.git(['checkout', '-q', '-b', 'with-tests', f.ids.M0]);
  for (const file of [linuxUnit, linuxIntegration, macUnit, macIntegration, e2e]) {
    fs.mkdirSync(path.dirname(path.join(f.remote, file)), { recursive: true });
    fs.writeFileSync(path.join(f.remote, file), source[file] ?? "it('one', () => {}); it('two', () => {});\n");
  }
  fs.writeFileSync(path.join(f.remote, 'package-lock.json'), '{}\n');
  fs.writeFileSync(path.join(f.remote, 'package.json'), PKG);
  f.git(['add', '-A']);
  f.git(['commit', '-q', '-m', 'Main with tests']);
  const mainSha = f.git(['rev-parse', 'HEAD']);
  f.git(['checkout', '-q', '-b', 'pair-child']);
  fs.writeFileSync(path.join(f.remote, 'b.txt'), 'child\n');
  f.git(['add', '-A']);
  f.git(['commit', '-q', '-m', 'Child']);
  const headSha = f.git(['rev-parse', 'HEAD']);
  const cars = [{ pr: 41, headSha: f.ids.P }, { pr: 42, headSha }];
  const policyHash = 'b'.repeat(64);
  const verifierVersion = 'vh3:' + 'a'.repeat(32);
  const train = await computeTrainPlan({ verifyRoot: f.verifyRoot, remoteUrl: f.remote,
    snapshot: { mainSha, leaseEpoch: 8, leaseHolder: 'studio', policyHash, verifierVersion, cars } });
  if (!train) throw new Error('fixture did not plan');

  const root = fs.realpathSync(fs.mkdtempSync(path.join(f.home, 'mini-')));
  const stateDir = path.join(root, 'state', 'local-verify');
  fs.mkdirSync(stateDir, { recursive: true, mode: 0o700 });
  const controller = path.join(root, 'controller');
  fs.writeFileSync(controller, '#!/bin/sh\nexit 1\n', { mode: 0o700 });
  fs.writeFileSync(path.join(stateDir, 'rental-booking.json'), JSON.stringify({
    v: 1, controller, macFiles: [macUnit, macIntegration], generation: 1, untilMs: Date.now() + 600_000,
  }), { mode: 0o600 });
  const booking = readRentalBooking(root, Date.now());
  if (!booking) throw new Error('fixture booking unreadable');
  const childDigest = requestDigest('peer request');
  const input: VerifyRunInput = {
    train, repo: 'owner/repo', pr: 42, headSha, baseSha: f.ids.P, stackReviewBaseSha: mainSha, baseRefName: 'main',
    agentHome: f.home, remoteUrl: f.remote, nodeVersion: process.version, policyHash, verifierVersion, machineId: 'mini',
    attempt: { id: 'a'.repeat(32), coordinatorMachineId: 'studio', leaseEpoch: 8 }, protectedList: [], baseEnv: {},
    rental: { ...booking, childDigest }, isolation: { allowed, notCleanOnGreenMain: [] },
  };

  const logs: Array<Record<string, unknown>> = [];
  const seams = realSeams(e => { logs.push(e); }, f.verifyRoot);
  delete seams.reapLeftovers;
  delete seams.sampleHost;
  const alone: string[] = [];
  let active = 0;
  let most = 0;
  const exec: typeof seams.exec = async (command, args, opts) => {
    const out = args.find(a => a.startsWith('--outputFile='))?.slice('--outputFile='.length);
    if (out) {
      const files = args.filter(a => a.startsWith('tests/') && a.endsWith('.test.ts'));
      const second = out.includes('-rerun-');
      if (second) alone.push(...files);
      most = Math.max(most, ++active);
      await new Promise(resolve => setTimeout(resolve, 5));
      active--;
      const bad = new Set(second ? again : red);
      fs.writeFileSync(out, vitestJson(opts.cwd, files, bad));
      fs.writeFileSync(opts.env.LOCAL_VERIFY_UNHANDLED_ERRORS_FILE!, JSON.stringify({ v: 1, unhandledErrors: 0, messages: [] }));
      return { status: files.some(x => bad.has(x)) ? 1 : 0, signal: null, stdout: '', stderr: '', deadlineKilled: false, pid: null };
    }
    return { status: 0, signal: null, stdout: '', stderr: '', deadlineKilled: false, pid: null };
  };
  const rentalTransport: RentalTransport = async (_controller, { assignment, assignments, grants }, pin) => {
    expect(grants).toEqual([]);
    const guest = createRentalSigner(assignment.attemptId);
    const digest = pin(guest.publicKeyPem);
    return guest.answer(digest, 0, { dirty: false, runnerErrors: 0,
      reports: assignments.filter(x => x.host === 'linux').map(({ host, lane, files }) => ({
        host, lane, rootDir: '/guest', json: vitestJson('/guest', files, new Set(red)),
        exitCode: files.some(x => red.includes(x)) ? 1 : 0, signal: null, seconds: 1, unhandledErrors: 0,
      })) });
  };
  const result = await runVerify(input, { ...seams, exec, rentalTransport,
    foreignSuiteHolders: () => [], holdSuiteSlot: async () => null, unhandledErrorsReporter: () => '/reporter.js' });
  if (result.kind !== 'record' || result.record.outcome === 'error') throw new Error(JSON.stringify([result, logs.slice(-6)]));
  return { record: result.record, logs, alone, most, accepted: validateRentalAggregate(result.record, childDigest, train, booking) };
}

it('repeats a setup limit of the rented half alone on this machine and signs a green result that names it', async () => {
  const { record, alone, accepted, most } = await rented([linuxIntegration]);
  expect(record).toMatchObject({ outcome: 'success', flakyRetried: [{ file: linuxIntegration, lane: 'integration' }] });
  expect(record.rental).toBeDefined();
  expect(alone).toEqual([linuxIntegration]);
  expect(accepted).toBe(true);
  // This machine's own groups never ran side by side.
  expect(most).toBe(1);
});

it('repeats failures of both halves, each once', async () => {
  const { record, alone, accepted } = await rented([linuxIntegration, macUnit]);
  expect(record.outcome).toBe('success');
  expect(alone.sort()).toEqual([linuxIntegration, macUnit]);
  expect(accepted).toBe(true);
});

it('keeps the result red when the file fails a second time', async () => {
  const { record, alone, accepted } = await rented([linuxIntegration, macUnit], [linuxIntegration]);
  expect(record).toMatchObject({ outcome: 'failure', failedFiles: [linuxIntegration] });
  expect(alone.sort()).toEqual([linuxIntegration, macUnit]);
  // A red answer is still an authentic answer: the coordinator must be able to import it.
  expect(accepted).toBe(true);
});

it.each([
  ['the change may reach the file', { [linuxIntegration]: "import fs from 'node:fs'; fs.readFileSync('b.txt');\n" }, true],
  ['main has no green baseline', {}, false],
] as const)('gives no second try when %s', async (_why, source, allowed) => {
  const { record, alone, logs } = await rented([linuxIntegration], [], source, allowed);
  expect(record.outcome).toBe('failure');
  expect(alone).toEqual([]);
  expect(logs).toContainEqual(expect.objectContaining({ event: 'isolation-rerun-skipped', reason: 'related-to-change' }));
});

const program = '/tools/outside.mjs';
const macProgram = '/tools/mac.mjs';
type Ask = { head: string; base: string; tree: string; node: string; home: string[]; files: Array<{ host: string; lane: string; files: string[] }> };
type Answer = { run: string; tree: string; node: string; reports: Array<Record<string, unknown>> };

/** `red`, `skips`: files that fail or leave a case out outside; `again`: those that fail here as well. `answer` changes what outside says; null: nothing.
 * `mac`: another Mac runs what needs one, and this changes what it says. */
async function outside(o: { red?: string[]; again?: string[]; skips?: string[]; changed?: Record<string, string>; leaves?: string; answer?: (a: Answer) => Answer | null; mac?: (a: Answer) => Answer | null;
  base?: Record<string, string>; testsReaching?: NonNullable<ReturnType<typeof realSeams>['testsReaching']>; leftOut?: string } = {}) {
  const f = buildStalePreviewFixture({ sourceClone: 'none' });
  const leftOut = path.join(f.verifyRoot, 'left-out-outside.txt');
  if (o.leftOut !== undefined) { fs.mkdirSync(f.verifyRoot, { recursive: true }); fs.writeFileSync(leftOut, o.leftOut); }
  const write = (files: Record<string, string>, message: string) => {
    for (const [file, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(f.remote, file)), { recursive: true });
      fs.writeFileSync(path.join(f.remote, file), text);
    }
    f.git(['add', '-A']);
    f.git(['commit', '-q', '-m', message]);
    return f.git(['rev-parse', 'HEAD']);
  };
  const cases = "it('one', () => {}); it('two', () => {});\n";
  const mac = "const mac = process.platform === 'darwin';\n" + cases;
  f.git(['checkout', '-q', '-b', 'with-tests', f.ids.M0]);
  const baseSha = write({ [linuxUnit]: cases, [linuxIntegration]: cases, [e2e]: cases, [macUnit]: mac, [macIntegration]: mac,
    'src/a.ts': 'export const a = 1;\n', 'package-lock.json': '{}\n', 'package.json': PKG, ...o.base }, 'Main with tests');
  f.git(['checkout', '-q', '-b', 'change']);
  const headSha = write(o.changed ?? { 'src/a.ts': 'export const a = 2;\n' }, 'Change');
  const logs: Array<Record<string, unknown>> = [];
  const seams = realSeams(e => { logs.push(e); }, f.verifyRoot);
  delete seams.reapLeftovers;
  delete seams.sampleHost;
  const asked: Ask[] = [];
  const askedMac: Ask[] = [];
  const home: string[][] = [];
  const ran: string[] = [];
  const exec: typeof seams.exec = async (command, args, opts) => {
    ran.push(command);
    const end = (status: number) => ({ status, signal: null, stdout: '', stderr: '', deadlineKilled: false, pid: null });
    if (args[0] === program || args[0] === macProgram) {
      const onMac = args[0] === macProgram;
      expect(command).toBe(process.execPath);
      expect(opts.env.PATH).toBe('/usr/bin'); // never a program of the tested change
      const ask = JSON.parse(fs.readFileSync(args[1], 'utf8')) as Ask;
      (onMac ? askedMac : asked).push(ask);
      const say = (onMac ? o.mac : o.answer) ?? ((a: Answer) => a);
      const answer = say({ run: 'run-7', tree: ask.tree, node: ask.node, reports: ask.files.map(({ host, lane, files }) => ({
        host, lane, rootDir: '/outside', json: vitestJson('/outside', files, new Set(onMac ? o.again : o.red), new Set(onMac ? [] : o.skips)),
        exitCode: files.some(x => (onMac ? o.again : o.red)?.includes(x)) ? 1 : 0, signal: null, seconds: 1, unhandledErrors: 0 })) });
      if (!answer) return end(1);
      fs.writeFileSync(args[2], JSON.stringify(answer));
      return end(0);
    }
    const out = args.find(a => a.startsWith('--outputFile='))?.slice('--outputFile='.length);
    if (!out) return end(0);
    const files = args.filter(a => a.startsWith('tests/') && a.endsWith('.test.ts'));
    home.push(files);
    if (o.leaves) fs.writeFileSync(path.join(opts.cwd, o.leaves), 'x');
    const bad = new Set(o.again);
    fs.writeFileSync(out, vitestJson(opts.cwd, files, bad));
    fs.writeFileSync(opts.env.LOCAL_VERIFY_UNHANDLED_ERRORS_FILE!, JSON.stringify({ v: 1, unhandledErrors: 0, messages: [] }));
    return end(files.some(x => bad.has(x)) ? 1 : 0);
  };
  const input: VerifyRunInput = {
    repo: 'owner/repo', pr: 42, headSha, baseSha, baseRefName: 'main', agentHome: f.home, remoteUrl: f.remote, nodeVersion: process.version,
    policyHash: 'b'.repeat(64), verifierVersion: 'vh3:' + 'a'.repeat(32), machineId: 'studio', protectedList: [], baseEnv: { PATH: '/usr/bin' },
    outside: program, ...(o.mac ? { outsideMac: macProgram } : {}), isolation: { allowed: true, notCleanOnGreenMain: [] },
  };
  const result = await runVerify(input, { ...seams, ...(o.testsReaching ? { testsReaching: o.testsReaching } : {}), exec, foreignSuiteHolders: () => [], holdSuiteSlot: async () => null, unhandledErrorsReporter: () => '/reporter.js' });
  return { result, logs, asked, askedMac, ran, home, leftOut: fs.existsSync(leftOut) ? fs.readFileSync(leftOut, 'utf8').split('\n') : null, tree: f.git(['rev-parse', headSha + '^{tree}']), headSha, baseSha };
}

const darwin = "export const a = process.platform === 'darwin' ? 2 : 1;\n";
const importsIt = (file: string) => `import '${file}';\nit('one', () => {}); it('two', () => {});\n`;

describe('only the tests that need a Mac because of the change stay on one', () => {
  const askedOutside = (r: Awaited<ReturnType<typeof outside>>) => r.asked.flatMap(a => a.files.flatMap(g => g.files)).sort();

  it('keeps one changed test that starts a shell, and sends the others', async () => {
    const r = await outside({ changed: { [linuxUnit]: "it('one', () => { spawnSync('bash', []); }); it('two', () => {});\n" } });
    expect(r.result).toMatchObject({ kind: 'record', record: { outcome: 'success', outside: { files: 2, home: 3 } } });
    expect(askedOutside(r)).toEqual([e2e, linuxIntegration].sort());
    expect(r.home.flat().sort()).toEqual([linuxUnit, macIntegration, macUnit].sort());
  });

  it('keeps every test that imports a changed source for macOS, also through a second file, on the other Mac when it is named', async () => {
    const changed = { 'src/a.ts': darwin, 'src/b.ts': "export * from './a.js';\n", [linuxUnit]: importsIt('../../src/a.js'), [linuxIntegration]: importsIt('../../src/b.js') };
    const r = await outside({ changed, mac: a => a });
    expect(r.result).toMatchObject({ kind: 'record', record: { outcome: 'success', outside: { files: 1, home: 4 } } });
    expect(askedOutside(r)).toEqual([e2e]);
    expect(r.askedMac.flatMap(a => a.files.flatMap(g => g.files)).sort()).toEqual([linuxIntegration, linuxUnit, macIntegration, macUnit].sort());
    expect(r.home).toEqual([]);
  });

  it.each<[string, Parameters<typeof outside>[0], string]>([
    ['the test on the Mac is red', { again: [linuxUnit], mac: a => a }, 'outside-red'],
    ['the other Mac leaves it out', { mac: a => ({ ...a, reports: a.reports.map((r, i) => (i ? r : { ...r, json: vitestJson('/outside', [macUnit], new Set()) })) }) }, 'outside-incomplete'],
  ])('is never green when %s', async (_what, o, reason) => {
    const { result } = await outside({ ...o, changed: { 'src/a.ts': darwin, [linuxUnit]: importsIt('../../src/a.js') } });
    expect(result).toMatchObject({ kind: 'requeue', reason });
  });

  it.each([
    ['the imports cannot be read', () => { throw new Error('no compiler'); }],
    ['too many tests would need the Mac', (_dir: string, tests: readonly string[]) => [...tests]],
  ])('sends nothing out when %s', async (why, testsReaching) => {
    const many = Object.fromEntries(Array.from({ length: why.startsWith('too') ? MAC_TESTS_MAX : 0 }, (_, i) => [`tests/unit/many/n${1000 + i}.test.ts`, '\n']));
    const r = await outside({ base: many, changed: { 'src/a.ts': darwin }, testsReaching });
    expect(r.result).toMatchObject({ kind: 'requeue', reason: 'outside-needs-a-mac' });
    expect(r.asked).toEqual([]);
    expect(r.home).toEqual([]);
  });
});

describe('the bulk of the tests runs outside', () => {
  it('sends every file that needs no Mac, tests the rest here, and records one green', async () => {
    const { result, asked, home, tree, headSha, baseSha } = await outside();
    expect(result).toMatchObject({ kind: 'record', record: { outcome: 'success', outside: { run: 'run-7', files: 3, home: 2, again: 0 } } });
    expect(asked).toMatchObject([{ head: headSha, base: baseSha, tree, node: process.version }]);
    expect(asked[0].files.flatMap(g => g.files).sort()).toEqual([e2e, linuxIntegration, linuxUnit].sort());
    expect(asked[0].home.sort()).toEqual([macIntegration, macUnit]);
    expect(home).toEqual([[macUnit], [macIntegration]]);
  });

  it('runs a file with a case left out there once more here, and that result counts', async () => {
    const green = await outside({ skips: [linuxUnit] });
    expect(green.home).toEqual([[macUnit], [macIntegration], [linuxUnit]]);
    expect(green.result).toMatchObject({ kind: 'record', record: { outcome: 'success', outside: { again: 1 } } });
    const red = await outside({ skips: [linuxUnit], again: [linuxUnit] });
    expect(red.result).toMatchObject({ kind: 'requeue', reason: 'outside-red' });
  });

  it('remembers the files that left a case out there: from the next run on they run here from the start', async () => {
    const first = await outside({ skips: [linuxUnit] });
    expect(first.leftOut).toEqual([linuxUnit]);
    const next = await outside({ skips: [linuxUnit, e2e], leftOut: `${linuxUnit}\ntests/unit/gone.test.ts` });
    expect(next.asked[0].files.flatMap(g => g.files).sort()).toEqual([e2e, linuxIntegration].sort());
    expect(next.home.map(files => files.sort())).toEqual([[linuxUnit, macUnit].sort(), [macIntegration], [e2e]]);
    expect(next.result).toMatchObject({ kind: 'record', record: { outcome: 'success', outside: { files: 2, home: 3, again: 1 } } });
    expect(next.leftOut).toEqual([linuxUnit, e2e]);
    expect((await outside()).leftOut).toBeNull();
  });

  it('has another Mac run what needs one, and what was left out outside, when its program is named', async () => {
    const said = (a: Answer) => a;
    const green = await outside({ mac: said, skips: [linuxUnit] });
    expect(green.result).toMatchObject({ kind: 'record', record: { outcome: 'success', outside: { run: 'run-7', files: 3, home: 2, again: 1 } } });
    expect(green.askedMac.map(a => a.files.map(g => [g.host, ...g.files]))).toEqual([[['mac', macUnit], ['mac', macIntegration]], [['mac', linuxUnit]]]);
    expect(green.askedMac[0]).toMatchObject({ head: green.headSha, base: green.baseSha, tree: green.tree, node: process.version });
    expect(green.home).toEqual([]); // no test ran here
    const red = await outside({ mac: said, again: [macUnit] });
    expect(red.home).toEqual([[macUnit]]); // its second try is here
    expect(red.result).toMatchObject({ kind: 'requeue', reason: 'outside-red' });
  });

  it.each<[string, (a: Answer) => Answer | null]>([
    ['silence', () => null],
    ['another tree', a => ({ ...a, tree: 'f'.repeat(40) })],
    ['a report from a machine that is no Mac', a => ({ ...a, reports: a.reports.map(r => ({ ...r, host: 'linux' })) })],
    ['a kind of test missing', a => ({ ...a, reports: a.reports.slice(1) })],
    ['a report twice', a => ({ ...a, reports: [...a.reports, a.reports[0]] })],
  ])('gives the change back when the other Mac answers with %s', async (_what, mac) => {
    const { result } = await outside({ mac });
    expect(result).toMatchObject({ kind: 'requeue', reason: 'outside-incomplete' });
  });

  it('gives a red file its second try here, and a red that stays is never a failure of the change', async () => {
    const once = await outside({ red: [linuxIntegration] });
    expect(once.home.at(-1)).toEqual([linuxIntegration]);
    expect(once.result).toMatchObject({ kind: 'record', record: { outcome: 'success', flakyRetried: [{ file: linuxIntegration }] } });
    const twice = await outside({ red: [linuxIntegration], again: [linuxIntegration] });
    expect(twice.result).toMatchObject({ kind: 'requeue', reason: 'outside-red' });
    expect(twice.logs).toContainEqual(expect.objectContaining({ event: 'outside', red: [linuxIntegration] }));
  });

  it.each<[string, (a: Answer) => Answer | null]>([
    ['silence', () => null],
    ['another tree', a => ({ ...a, tree: 'f'.repeat(40) })],
    ['another Node version', a => ({ ...a, node: 'v1.0.0' })],
    ['a kind of test missing', a => ({ ...a, reports: a.reports.slice(1) })],
    ['a report twice', a => ({ ...a, reports: [...a.reports, a.reports[0]] })],
    ['a report that says it ran here', a => ({ ...a, reports: a.reports.map(r => ({ ...r, host: 'mac' })) })],
    ['a file missing', a => ({ ...a, reports: a.reports.map((r, i) => (i ? r : { ...r, json: vitestJson('/outside', [], new Set()) })) })],
    ['an unhandled error', a => ({ ...a, reports: a.reports.map(r => ({ ...r, unhandledErrors: 1 })) })],
  ])('gives the change back after %s', async (_what, answer) => {
    const { result } = await outside({ answer });
    expect(result).toMatchObject({ kind: 'requeue', reason: 'outside-incomplete' });
  });

  it('gives the change back when a test here left something in the checkout', async () => {
    const { result } = await outside({ leaves: 'left-behind.txt' });
    expect(result).toMatchObject({ kind: 'requeue', reason: 'outside-incomplete' });
  });

  it.each<[string, Record<string, string>]>([
    ['a changed workflow', { '.github/workflows/x.yml': 'on: push\n' }],
    ['a text among the sources that names macOS', { 'src/a.md': 'Works on darwin only.\n' }],
  ])('sends nothing out for %s', async (_what, changed) => {
    const { result, ran } = await outside({ changed });
    expect(result).toMatchObject({ kind: 'requeue', reason: 'outside-needs-a-mac' });
    expect(ran).toEqual([]); // nothing was installed or built for it
  });
});

it('repeats nothing when every file passed', async () => {
  const { record, alone, accepted } = await rented([]);
  expect(record).toMatchObject({ outcome: 'success' });
  expect(record.flakyRetried).toBeUndefined();
  expect(alone).toEqual([]);
  expect(accepted).toBe(true);
});
