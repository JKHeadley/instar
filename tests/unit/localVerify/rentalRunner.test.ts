import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { spawn } from 'node:child_process';
import Database from 'better-sqlite3';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { readRentalBooking } from '../../../src/localVerify/rentalBooking.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { computeInventory } from '../../../src/localVerify/inventory.js';
import { evaluateRun } from '../../../src/localVerify/laneReport.js';
import type { VerifyRunInput } from '../../../src/localVerify/orchestrator.js';
import { requestDigest } from '../../../src/localVerify/peerResultSignature.js';
import { createRentalSigner, RentalEvidenceStore, verifyRentalReceipt } from '../../../src/localVerify/rentalEvidence.js';
import { requireLanCase, rentalPartition, runRental, type RentalTransport } from '../../../src/localVerify/rentalRunner.js';
import type { SplitAssignment, SplitReport } from '../../../src/localVerify/splitEvidence.js';

vi.mock('node:child_process', async importOriginal => ({
  ...await importOriginal<typeof import('node:child_process')>(), spawn: vi.fn(),
}));

const a = 'tests/unit/a.test.ts';
const b = 'tests/unit/b.test.ts';
const inventory = computeInventory([a, b, 'tests/integration/c.test.ts', 'tests/e2e/d.test.ts']);
const dirs: string[] = [];
afterEach(() => {
  vi.useRealTimers();
  for (const dir of dirs.splice(0)) SafeFsExecutor.safeRmSync(dir, {
    recursive: true, force: true, operation: 'rentalRunner.test.ts',
  });
});

function report({ host, lane, files }: SplitAssignment, failed = false): SplitReport {
  const status = failed ? 'failed' : 'passed';
  const json = JSON.stringify({
    success: !failed, numPendingTestSuites: 0, numFailedTestSuites: failed ? files.length : 0,
    numTotalTests: files.length, numPassedTests: failed ? 0 : files.length, numFailedTests: failed ? files.length : 0,
    numPendingTests: 0, numTodoTests: 0,
    testResults: files.map(name => ({
      name, status, assertionResults: [{ fullName: 'fixture', status, failureMessages: failed ? ['AssertionError: red'] : [] }],
    })),
  });
  return { host, lane, json, rootDir: '/' + host, exitCode: failed ? 1 : 0, signal: null, seconds: 2, unhandledErrors: 0 };
}

function setup(mode: 'pass' | 'fail' | 'tamper' | 'replace' | 'missing' = 'pass') {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rental-run-')));
  dirs.push(root);
  const stateDir = path.join(root, 'state', 'local-verify');
  fs.mkdirSync(stateDir, { recursive: true, mode: 0o700 });
  const bookingPath = path.join(stateDir, 'rental-booking.json');
  const controller = path.join(root, 'controller');
  fs.writeFileSync(controller, '#!/bin/sh\nexit 1\n', { mode: 0o700 });
  fs.writeFileSync(bookingPath, JSON.stringify({
    v: 1, controller, macFiles: [a], generation: 1, untilMs: Date.now() + 60_000,
  }), { mode: 0o600 });
  const booking = readRentalBooking(root, Date.now());
  if (!booking) throw new Error('fixture booking unreadable');
  const cars = [{ pr: 4, headSha: 'a'.repeat(40) }, { pr: 5, headSha: 'b'.repeat(40) }];
  const train = {
    cars, leaseEpoch: 9, leaseHolder: 'studio', mainSha: 'c'.repeat(40), verifierVersion: 'fixture', policyHash: 'd'.repeat(64),
    prefix: cars.map((car, i) => ({ ...car, baseSha: (i ? '1' : 'c').repeat(40), commit: String(i + 1).repeat(40), tree: String(i + 3).repeat(40) })),
  };
  const input: VerifyRunInput = {
    train, repo: 'owner/project', pr: cars[1].pr, headSha: cars[1].headSha, baseSha: cars[0].headSha,
    baseRefName: 'main', stackReviewBaseSha: train.mainSha, agentHome: stateDir, remoteUrl: 'fixture', nodeVersion: process.version,
    machineId: 'mini', verifierVersion: train.verifierVersion, policyHash: train.policyHash, protectedList: [], baseEnv: {},
    attempt: { id: 'f'.repeat(32), coordinatorMachineId: train.leaseHolder, leaseEpoch: train.leaseEpoch },
    rental: { ...booking, childDigest: requestDigest('peer request') },
  };
  const transport: RentalTransport = async (_controller, { assignment, assignments }, pin) => {
    const guest = createRentalSigner(assignment.attemptId);
    const digest = pin(guest.publicKeyPem);
    const reports = assignments.filter(x => x.host === 'linux').map(x => report(x, mode === 'fail' && x.lane === 'unit'));
    if (mode === 'missing') reports.pop();
    const packet = guest.answer(digest, assignment.slotId, { reports, dirty: false, runnerErrors: 0 });
    if (mode === 'tamper') packet.reports[0].seconds++;
    if (mode === 'replace') fs.writeFileSync(bookingPath, 'replacement');
    return packet;
  };
  return {
    input, train, inventory, lock: 'e'.repeat(64), deadlineMs: 60_000, current: () => true, stop: new AbortController(),
    transport: vi.fn(transport), runMac: vi.fn(async (group: SplitAssignment) => report(group)),
  };
}

describe('an explicitly booked predicted peer run', () => {
  it('includes mesh failover only once in the actual Mini manifest', () => {
    const mesh = 'tests/integration/mesh-failover-2server.test.ts';
    const tree = computeInventory([...inventory.files.map(f => f.path), mesh]);
    const manifest = rentalPartition(tree, [a]);
    expect(manifest).toContainEqual({ host: 'mac', lane: 'integration', files: [mesh] });
    expect(manifest).toEqual(rentalPartition(tree, [a, mesh]));
  });

  it('protects a live Mac lane across recovery ticks after the guest has finished', async () => {
    const options = setup();
    const booking = options.input.rental!;
    const file = path.join(booking.stateDir, 'rental.sqlite');
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    const run = runRental({ ...options, runMac: async group => {
      await held;
      return report(group);
    } });
    const { assignment } = options.transport.mock.calls[0][1];
    await options.transport.mock.results[0].value;
    const loss = { generation: assignment.generation, requestDigest: requestDigest(assignment),
      manifestDigest: requestDigest('manifest'), serverId: '42', reason: 'provider-zero' as const };
    const recovery = new RentalEvidenceStore(file, () => null);
    try {
      try {
        for (let tick = 0; tick < 2; tick++) {
          expect(recovery.pendingClaim()).toBeNull();
          expect(recovery.settleLoss(loss)).toBe(false);
          expect(RentalEvidenceStore.available({ ...booking, generation: booking.generation + 1 })).toBe(false);
        }
      } finally { release(); }
      const result = await run;
      expect(result.stillCurrent()).toBe(true);
      expect(recovery.pendingClaim()).toBeNull();
      expect(recovery.settleLoss(loss)).toBe(false);
      expect(RentalEvidenceStore.available({ ...booking, generation: booking.generation + 1 })).toBe(true);
    } finally { recovery.close(); }
  });

  it('keeps a torn exchange pending through restart until the exact provider-zero response arrives', async () => {
    const options = setup();
    const booking = options.input.rental!;
    const file = path.join(booking.stateDir, 'rental.sqlite');
    const transport: RentalTransport = async (_controller, { assignment }, pin) => {
      pin(createRentalSigner(assignment.attemptId).publicKeyPem);
      throw Error('lost run response');
    };
    await expect(runRental({ ...options, transport })).rejects.toThrow('lost run response');
    const recovery = new RentalEvidenceStore(file, () => null);
    try {
      const pending = recovery.pendingClaim()!;
      expect(pending.assignment.bookingDigest).toBe(booking.bookingDigest);
      const next = { stateDir: booking.stateDir, generation: booking.generation + 1 };
      expect(RentalEvidenceStore.available(next)).toBe(false);
      const loss = { generation: pending.generation, requestDigest: pending.requestDigest,
        manifestDigest: requestDigest('manifest'), serverId: '42', reason: 'provider-zero' as const };
      expect(recovery.settleLoss({ ...loss, serverId: '0' })).toBe(false);
      expect(recovery.pendingClaim()).toEqual(pending);
      expect(recovery.settleLoss(loss)).toBe(true);
      expect(recovery.pendingClaim()).toBeNull();
      expect(RentalEvidenceStore.available(booking)).toBe(false);
      expect(RentalEvidenceStore.available(next)).toBe(true);
    } finally { recovery.close(); }
    // The interrupted exchange cancels its own signal. A restart has a fresh one.
    expect(options.stop.signal.aborted).toBe(true);
    await expect(runRental(options)).rejects.toThrow('Stale rental booking');
    await expect(runRental({ ...options, stop: new AbortController() })).rejects.toThrow('spent booking');
    expect(options.transport).not.toHaveBeenCalled();
  });

  it.each(['packet', 'joined'])('refuses a lost %s after settlement and before publication', async column => {
    const options = setup();
    const { stillCurrent } = await runRental(options);
    expect(stillCurrent()).toBe(true);
    const booking = options.input.rental!;
    const db = new Database(path.join(booking.stateDir, 'rental.sqlite'));
    try { db.exec(`UPDATE rental_evidence SET ${column}=NULL`); }
    finally { db.close(); }
    expect(stillCurrent()).toBe(false);
    expect(RentalEvidenceStore.available({ ...booking, generation: booking.generation + 1 })).toBe(false);
  });

  it('retires a settled result even if a new generation takes the slot before cleanup ends', async () => {
    const options = setup();
    const { receipt, stillCurrent } = await runRental(options);
    const prior = receipt.assignment;
    const next = { ...prior, generation: prior.generation + 1, attemptId: requestDigest('later') };
    const store = new RentalEvidenceStore(path.join(options.input.rental!.stateDir, 'rental.sqlite'), () => next);
    try {
      expect(store.pendingClaim()).toBeNull();
      store.claim(next);
      expect(stillCurrent()).toBe(false);
      expect(store.pendingClaim()).toBeNull();
      expect(store.settleLoss({ generation: prior.generation, requestDigest: requestDigest(prior),
        manifestDigest: requestDigest('prior'), serverId: '42', reason: 'provider-zero' })).toBe(false);
    } finally { store.close(); }
  });

  it.each(['pass', 'fail'] as const)('persists a complete %s before returning a compact signed receipt', async mode => {
    const options = setup(mode);
    const { lanes, receipt } = await runRental(options);
    expect(RentalEvidenceStore.available({ stateDir: options.input.rental!.stateDir,
      generation: options.input.rental!.generation + 1 })).toBe(true);
    expect(options.runMac).toHaveBeenCalledTimes(1);
    expect(options.runMac).toHaveBeenCalledWith({ host: 'mac', lane: 'unit', files: [a] });
    expect(evaluateRun(inventory, lanes).outcome).toBe(mode === 'pass' ? 'success' : 'failure');
    const { assignment, publicKeyPem, packet, joinDigest } = receipt;
    expect(assignment.bookingDigest).toBe(options.input.rental!.bookingDigest);
    expect(assignment.orderedPlanDigest).toBe(requestDigest(options.train));
    expect(assignment.planDigest).toBe(requestDigest({ assignments: rentalPartition(inventory, [a]), grants: [] }));
    expect(verifyRentalReceipt(assignment, publicKeyPem, packet)).toEqual(packet);
    expect(packet).not.toHaveProperty('reports');
    const store = new RentalEvidenceStore(path.join(options.input.rental!.stateDir, 'rental.sqlite'), () => assignment);
    try { expect(requestDigest(store.load(assignment)?.joined)).toBe(joinDigest); }
    finally { store.close(); }
    await expect(runRental(options)).rejects.toThrow();
    options.input.attempt!.id = '0'.repeat(32);
    options.input.rental!.childDigest = requestDigest('new attempt');
    await expect(runRental(options)).rejects.toThrow();
    expect(options.transport).toHaveBeenCalledTimes(1);
  });

  it.each(['tamper', 'replace', 'missing'] as const)('rejects the entire join on %s', async mode => {
    await expect(runRental(setup(mode))).rejects.toThrow();
  });

  it.each([[0, '\n'], [1, '\n'], [0, ''], [0, '\n{}\n']] as const)(
    'requires clean exit %i and a complete single frame ending in %j', async (code, ending) => {
    const options = setup();
    const child = Object.assign(new EventEmitter(), {
      stdin: new PassThrough(), stdout: new PassThrough(), kill: vi.fn(),
    });
    vi.mocked(spawn).mockReturnValueOnce(child as unknown as ReturnType<typeof spawn>);
    let signer: ReturnType<typeof createRentalSigner>;
    let linux: SplitAssignment[];
    const phases: string[] = [];
    let prepare: Record<string, unknown> | undefined;
    child.stdin.on('data', chunk => {
      const msg = JSON.parse(chunk.toString());
      phases.push(msg.op);
      if (msg.op === 'prepare') {
        prepare = msg;
        signer = createRentalSigner(msg.assignment.attemptId);
        linux = msg.assignments.filter((x: SplitAssignment) => x.host === 'linux');
        queueMicrotask(() => child.stdout.write(JSON.stringify({ publicKeyPem: signer.publicKeyPem }) + '\n'));
      } else {
        const packet = signer.answer(msg.requestDigest, 0, {
          reports: linux.map(x => report(x)), dirty: false, runnerErrors: 0,
        });
        queueMicrotask(() => {
          child.stdout.write(JSON.stringify(packet) + ending);
          child.emit('close', code, null);
        });
      }
    });
    const run = runRental({ ...options, transport: undefined });
    if (code !== 0) await expect(run).rejects.toThrow('controller failed');
    else if (ending !== '\n') await expect(run).rejects.toThrow('Incomplete rental packet');
    else await expect(run).resolves.toHaveProperty('receipt');
    const log = path.join(options.input.rental!.stateDir, 'rental-diagnostics.jsonl');
    expect(fs.statSync(log).mode & 0o077).toBe(0);
    expect(JSON.parse(fs.readFileSync(log, 'utf8'))).toEqual({
      at: expect.any(String), elapsedMs: expect.any(Number), phase: 'run', exitCode: code, signal: null,
    });
    expect(phases).toEqual(['prepare', 'run']);
    expect(Object.keys(prepare!).sort()).toEqual(['assignment', 'assignments', 'grants', 'op', 'train']);
    expect(prepare!.grants).toEqual([]);
    expect(JSON.stringify(prepare)).not.toContain(options.input.rental!.stateDir);
    expect(spawn).toHaveBeenLastCalledWith(options.input.rental!.controller, [], expect.objectContaining({
      env: { PATH: expect.any(String) }, stdio: ['pipe', 'pipe', 'ignore'],
    }));
  });

  it('waits for a stalled controller to close even after cancellation at the deadline', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    const options = setup();
    const child = Object.assign(new EventEmitter(), {
      stdin: new PassThrough(), stdout: new PassThrough(), kill: vi.fn(),
    });
    vi.mocked(spawn).mockReturnValueOnce(child as unknown as ReturnType<typeof spawn>);
    const settled = vi.fn();
    const run = runRental({ ...options, transport: undefined }).finally(settled);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(child.kill).toHaveBeenCalledWith('SIGKILL');
    expect(settled).not.toHaveBeenCalled();
    child.emit('close', null, 'SIGKILL');
    await expect(run).rejects.toThrow('controller interrupted');
    const log = path.join(options.input.rental!.stateDir, 'rental-diagnostics.jsonl');
    expect(JSON.parse(fs.readFileSync(log, 'utf8'))).toMatchObject({
      phase: 'prepare', exitCode: null, signal: 'SIGKILL',
    });
  });

  it('rechecks the booking through cleanup after the join has been saved', async () => {
    const options = setup();
    const { stillCurrent } = await runRental(options);
    expect(stillCurrent()).toBe(true);
    fs.writeFileSync(options.input.rental!.bookingPath, 'retired');
    expect(stillCurrent()).toBe(false);
  });

  it('refuses substituted controller, partition, generation or slot before launch', async () => {
    const opts = setup();
    const booking = opts.input.rental!;
    for (const change of [{ controller: process.execPath }, { macFiles: [b] }, { generation: 2 }]) {
      opts.input.rental = { ...booking, ...change };
      await expect(runRental(opts)).rejects.toThrow();
    }
    opts.input.rental = booking;
    opts.input.slotId = 1;
    await expect(runRental(opts)).rejects.toThrow();
    expect(opts.transport).not.toHaveBeenCalled();
    expect(opts.runMac).not.toHaveBeenCalled();
  });

  it('does not start either host with a stale or ambiguous partition', async () => {
    const opts = setup();
    await expect(runRental({ ...opts, current: () => false })).rejects.toThrow();
    for (const macFiles of [[], [a, a], ['unknown']]) {
      opts.input.rental!.macFiles = macFiles;
      await expect(runRental(opts)).rejects.toThrow();
    }
    expect(opts.transport).not.toHaveBeenCalled();
    expect(opts.runMac).not.toHaveBeenCalled();
  });

  it('cancels the controller and waits for its exit when a Mac process fails', async () => {
    const opts = setup();
    let stopped = false;
    opts.runMac.mockRejectedValue(new Error('interrupted'));
    const transport: RentalTransport = async (_controller, _prepare, _pin, signal) => {
      await new Promise(resolve => signal.addEventListener('abort', resolve, { once: true }));
      stopped = true;
    };
    await expect(runRental({ ...opts, transport })).rejects.toThrow('interrupted');
    expect(stopped).toBe(true);
  });
});

it('requires the named Mini broadcast case and preserves genuine failures', () => {
  const file = 'tests/integration/mesh-failover-2server.test.ts';
  const part = report({ host: 'mac', lane: 'integration', files: [file] });
  const title = 'confirms over the working LAN rope when a higher-priority rope is dead (LAN required)';
  const check = (...statuses: string[]) => requireLanCase({ ...part, json: JSON.stringify({
    testResults: [{ name: file, assertionResults: statuses.map(status => ({ title, status })) }],
  }) });
  check('passed');
  check('failed');
  expect(() => check()).toThrow();
  expect(() => check('skipped')).toThrow();
  expect(() => check('passed', 'passed')).toThrow();
  expect(() => requireLanCase(part)).toThrow();
  const ordinary = title.replace(' (LAN required)', '');
  for (const titles of [[ordinary], [ordinary, title]]) {
    expect(() => requireLanCase({ ...part, json: JSON.stringify({ testResults: [{
      name: file, assertionResults: titles.map(t => ({ title: t, status: 'passed' })),
    }] }) })).toThrow('Missing Mini LAN execution');
  }
});
