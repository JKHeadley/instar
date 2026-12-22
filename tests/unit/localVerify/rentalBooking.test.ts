import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { computeInventory } from '../../../src/localVerify/inventory.js';
import { rentalPartition } from '../../../src/localVerify/rentalRunner.js';
import { makePeerClient } from '../../../src/localVerify/localVerifyWiring.js';
import { parsePeerRunRequest } from '../../../src/localVerify/peer.js';
import { peerResultPayload, requestDigest } from '../../../src/localVerify/peerResultSignature.js';
import { parseRentalBooking, publicRentalBooking, readRentalBooking } from '../../../src/localVerify/rentalBooking.js';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) SafeFsExecutor.safeRmSync(dir, {
    recursive: true, force: true, operation: 'rentalBooking.test.ts',
  });
});

function fixture() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rental-booking-')));
  dirs.push(root);
  const dir = path.join(root, 'state', 'local-verify');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, 'rental-booking.json');
  const controller = path.join(root, 'controller');
  fs.writeFileSync(controller, '', { mode: 0o700 });
  const row = { v: 1, generation: 3, untilMs: 500, controller, macFiles: ['tests/unit/local.test.ts'] };
  const write = (value: unknown) => fs.writeFileSync(file, JSON.stringify(value), { mode: 0o600 });
  write(row);
  return { root, dir, file, controller, row, write };
}

describe('Mini rental booking', () => {
  it('keeps the executable and assignment local and binds the original bytes', () => {
    const { root, dir, file, row } = fixture();
    const booking = readRentalBooking(root, 499)!;
    expect(booking).toMatchObject({ stateDir: dir, bookingPath: file, controller: row.controller, macFiles: row.macFiles });
    expect(publicRentalBooking(booking)).toEqual({
      generation: 3, untilMs: 500, bookingDigest: createHash('sha256').update(fs.readFileSync(file)).digest('hex'),
    });
    expect(parseRentalBooking(booking, 499)).toBeNull();
    expect(readRentalBooking(root, 500)).toBeNull();
    fs.appendFileSync(file, '\n');
    expect(readRentalBooking(root, 499)?.bookingDigest).not.toBe(booking.bookingDigest);
  });

  it('rejects replaced, exposed, malformed or ambiguous local inputs', () => {
    const { root, file, row, write, controller } = fixture();
    for (const changes of [{ generation: -1 }, { v: 2 }, { untilMs: 1.1 }, { other: true }, { controller: './peer' },
      { macFiles: [] }, { macFiles: ['tests/../escape'] }, { macFiles: [...row.macFiles, ...row.macFiles] }]) {
      write({ ...row, ...changes });
      expect(readRentalBooking(root, 0)).toBeNull();
    }
    write(row);
    fs.chmodSync(controller, 0o600);
    expect(readRentalBooking(root, 0)).toBeNull();
    fs.chmodSync(controller, 0o700);
    fs.chmodSync(file, 0o644);
    expect(readRentalBooking(root, 0)).toBeNull();
    fs.chmodSync(file, 0o600);
    fs.renameSync(file, file + '.moved');
    fs.symlinkSync(file + '.moved', file);
    expect(readRentalBooking(root, 0)).toBeNull();
  });
});

describe('Mini test assignment', () => {
  const mesh = 'tests/integration/mesh-failover-2server.test.ts';
  const local = 'tests/unit/local.test.ts';
  const common = [local, 'tests/unit/remote.test.ts', 'tests/integration/other.test.ts', 'tests/e2e/a.test.ts'];

  it.each([true, false])('runs mesh failover once on the Mini with explicit selection %s', explicit => {
    const all = [...common, mesh];
    const configured = Object.freeze(explicit ? [local, mesh] : [local]);
    const groups = rentalPartition(computeInventory(all), configured);
    expect(groups.filter(g => g.files.includes(mesh))).toEqual([{ host: 'mac', lane: 'integration', files: [mesh] }]);
    expect(groups.flatMap(g => g.files).sort()).toEqual([...all].sort());
    expect(groups.filter(g => g.host === 'linux').flatMap(g => g.files).sort()).toEqual(common.slice(1).sort());
  });

  it('leaves older trees complete and still rejects unknown and repeated assignments', () => {
    const older = computeInventory(common);
    expect(rentalPartition(older, [local]).flatMap(g => g.files).sort()).toEqual([...common].sort());
    expect(() => rentalPartition(older, [local, mesh])).toThrow();
    expect(() => rentalPartition(computeInventory([...common, mesh]), [local, mesh, mesh])).toThrow();
  });
});

const booking = { generation: 2, untilMs: Number.MAX_SAFE_INTEGER, bookingDigest: 'a'.repeat(64) };
const cars = [{ pr: 1, headSha: 'a'.repeat(40) }, { pr: 2, headSha: 'b'.repeat(40) }];
const train = {
  cars, mainSha: 'c'.repeat(40), leaseEpoch: 8, leaseHolder: 'studio', policyHash: 'd'.repeat(64), verifierVersion: 'v1',
  prefix: [
    { ...cars[0], baseSha: 'c'.repeat(40), commit: 'd'.repeat(40), tree: 'e'.repeat(40) },
    { ...cars[1], baseSha: 'd'.repeat(40), commit: 'f'.repeat(40), tree: '1'.repeat(40) },
  ],
};
const pin = { basePr: 1, baseHeadSha: cars[0].headSha, headSha: cars[1].headSha, observedMainSha: train.mainSha };
const request = {
  ...cars[1], baseSha: pin.baseHeadSha, baseRefName: 'main', policyHash: train.policyHash, verifierVersion: 'v1',
  attemptId: 'a'.repeat(32), coordinatorMachineId: 'studio', leaseEpoch: 8, stackPin: { ...pin, train }, rentalBooking: booking,
};

describe('Booking transport', () => {
  it('only accepts a predicted child under the same lease and verifier', () => {
    expect(parsePeerRunRequest(request)).toEqual(request);
    for (const change of [{ stackPin: undefined }, { stackPin: pin }, { kind: 'main' }, { confirmationFull: true },
      { leaseEpoch: 9 }, { coordinatorMachineId: 'other' }, { policyHash: 'a'.repeat(64) }, { verifierVersion: 'v2' },
      { rentalBooking: { ...booking, untilMs: 1 } }, { rentalBooking: { ...booking, controller: '/private' } },
      { rentalBooking: { ...booking, bookingDigest: 'bad' } }, { rentalBooking: { ...booking, generation: 2.5 } }]) {
      expect(parsePeerRunRequest({ ...request, ...change })).toBeNull();
    }
  });

  it('binds each booking field to the signed result payload', () => {
    const payload = (body: unknown) => peerResultPayload({ record: {}, requestDigest: requestDigest(body) });
    for (const change of [{ generation: 3 }, { untilMs: booking.untilMs - 1 }, { bookingDigest: 'b'.repeat(64) }]) {
      const changed = parsePeerRunRequest({ ...request, rentalBooking: { ...booking, ...change } });
      expect(changed).not.toBeNull();
      expect(payload(changed)).not.toEqual(payload(request));
    }
  });

  it('reads optional public metadata and refuses malformed status', async () => {
    const peer = { url: 'https://mini.invalid', machineId: 'mini' };
    const status = { inFlight: null, slotBusy: false, policyHash: train.policyHash, verifierVersion: 'v1' };
    const read = (rentalBooking?: unknown) => makePeerClient('fixture', 'studio', async () =>
      new Response(JSON.stringify({ ...status, rentalBooking }))).status(peer);
    expect(await read()).toEqual(status);
    expect(await read(booking)).toEqual({ ...status, rentalBooking: booking });
    expect(await read({ ...booking, macFiles: [] })).toBeNull();
  });
});
