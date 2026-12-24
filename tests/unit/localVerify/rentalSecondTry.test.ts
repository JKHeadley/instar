/** The whole rented path of a predicted pair child: real git, plan, join, signature and record.
 * Only npm, the build, the vitest processes and the rented machine are simulated. */
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, expect, it } from 'vitest';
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

function vitestJson(root: string, files: readonly string[], red: ReadonlySet<string>) {
  const failed = files.filter(f => red.has(f)).length;
  return JSON.stringify({
    success: failed === 0, numPendingTestSuites: 0, numFailedTestSuites: failed,
    numTotalTests: 2 * files.length, numPassedTests: 2 * files.length - failed, numFailedTests: failed,
    numPendingTests: 0, numTodoTests: 0,
    testResults: files.map(f => ({ name: root + '/' + f, status: red.has(f) ? 'failed' : 'passed', message: '',
      assertionResults: ['one', 'two'].map((fullName, i) => {
        const bad = i === 0 && red.has(f);
        return { fullName, status: bad ? 'failed' : 'passed', failureMessages: bad ? [hookLimit] : [] };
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

it('repeats nothing when every file passed', async () => {
  const { record, alone, accepted } = await rented([]);
  expect(record).toMatchObject({ outcome: 'success' });
  expect(record.flakyRetried).toBeUndefined();
  expect(alone).toEqual([]);
  expect(accepted).toBe(true);
});
