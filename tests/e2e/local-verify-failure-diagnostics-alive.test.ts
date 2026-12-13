// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
// Ported from PR #3739 (head bf8a2dd1) to the landed #4669 failure evidence. Production service,
// orchestrator and filesystem are real; Git, package install and the full suite are controlled
// boundaries, and only owned one-shot fixture children execute (synthetic data, temporary home).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { expect, it } from 'vitest';
import { buildLocalVerifyService } from '../../src/localVerify/localVerifyWiring.js';
import type { LocalVerifyServiceSeams } from '../../src/localVerify/LocalVerifyService.js';
import { runVerify, type VerifyRunInput } from '../../src/localVerify/orchestrator.js';
import { registerLocalVerifyRoutes } from '../../src/localVerify/localVerifyRoutes.js';
import { FAILURE_EVIDENCE_FILE, RAW_REPORTS_DIR } from '../../src/localVerify/failureEvidence.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { inProcessHttp } from '../helpers/localVerifyInProcessHttp.js';
import { verificationDiagnosticsFixture, DIAGNOSTIC_HEAD, DIAGNOSTIC_BASE, UNHANDLED_MESSAGE } from '../helpers/verificationDiagnosticsFixture.js';

it('production verifier wiring keeps private failure diagnostics after the run and serves a healthy status route without them', async () => {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'verify-diagnostics-alive-')));
  const fixture = verificationDiagnosticsFixture(home, 'crash');
  const built = buildLocalVerifyService({ config: { enabled: true, peer: { enabled: true }, performanceCores: false }, expectedGhLogin: 'EchoOfDawn',
    repo: 'JKHeadley/instar', repoPath: home, stateDir: path.join(home, '.instar'), agentHome: home, machineId: 'owned-peer', mainEntry: path.resolve('src/localVerify/runVerifyMain.ts') });
  expect(built.reason).toBeNull(); const service = built.service!;
  try {
    service.setPeerWiring({ peerRoleEnabled: () => true });
    const seams = (service as unknown as { seams: LocalVerifyServiceSeams }).seams;
    seams.installedVerifierVersion = undefined;
    seams.prView = async () => ({ author: { login: 'EchoOfDawn' }, isCrossRepository: false, headRefName: 'echo/owned-fixture', headRefOid: DIAGNOSTIC_HEAD, baseRefName: 'main', baseRefOid: DIAGNOSTIC_BASE });
    seams.foreignSuiteHolders = () => []; seams.isGroupAlive = () => false; seams.killGroup = () => {};
    seams.spawnRun = args => {
      const input = JSON.parse(fs.readFileSync(args.args[args.args.indexOf('--input') + 1], 'utf8')) as VerifyRunInput;
      const output = args.args[args.args.indexOf('--result') + 1];
      // The service's own run input reaches the real orchestrator; only the fixture's lane plan,
      // preflight and isolation settings replace it, so no nested suite runs.
      return { pid: 98765, exited: runVerify({ ...input, laneShards: fixture.input.laneShards, preflightMode: 'off', isolation: fixture.input.isolation }, fixture.seams).then(result => {
        fs.writeFileSync(output, JSON.stringify(result)); return { status: 0, signal: null };
      }) };
    };
    const answer = await service.peerRun({ attemptId: 'e'.repeat(32), pr: 7, headSha: DIAGNOSTIC_HEAD, baseSha: DIAGNOSTIC_BASE, baseRefName: 'main',
      verifierVersion: (service as any).cfg.verifierVersion, policyHash: (service as any).policyHash, coordinatorMachineId: 'owned-coordinator', leaseEpoch: 1 },
      { holdsLease: false, holderMachineId: 'owned-coordinator' });
    expect(answer, JSON.stringify(answer)).toMatchObject({ ok: true });
    await service.whenIdle();
    expect(service.peerResult('e'.repeat(32))).toMatchObject({ state: 'done', record: { outcome: 'failure' } });
    const file = path.join(fixture.paths.runDir, FAILURE_EVIDENCE_FILE);
    const evidence = JSON.parse(fs.readFileSync(file, 'utf8'));
    expect(evidence.processFailures).toContainEqual(expect.objectContaining({ step: 'e2e', stderr: expect.stringContaining('NativeFixtureError'), unhandled: { count: 1, messages: [UNHANDLED_MESSAGE] } }));
    expect(fs.readFileSync(path.join(fixture.paths.runDir, RAW_REPORTS_DIR, 'e2e.errors.json'), 'utf8')).toContain('OwnedUnhandledError');
    const app = express(); app.use(express.json()); registerLocalVerifyRoutes(app, { service: () => service, lease: { holdsLease: () => false, holderMachineId: () => 'owned-coordinator' } });
    const status = await inProcessHttp(app, 'GET', '/local-verify/peer-status');
    expect(status.status).toBe(200);
    expect(JSON.stringify(status.body)).not.toContain('NativeFixtureError');
    expect(JSON.stringify(status.body)).not.toContain('OwnedUnhandledError');
    service.shutdown();
    // The private capsule outlives the service; the temporary report tree does not.
    expect(fs.readFileSync(file, 'utf8')).toContain('NativeFixtureError');
    expect(fs.existsSync(fixture.paths.reportsDir)).toBe(false);
  } finally { service.shutdown(); SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'verify-diagnostics:production-lifecycle-cleanup' }); }
});
