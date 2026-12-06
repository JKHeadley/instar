// safe-git-allow: test file — SafeFsExecutor.safeRmSync is per-test tmpdir cleanup only.
/**
 * CMT-2708 section 6 (docs/specs/pr-description-route.md): the holder checks the four readiness conditions,
 * publishes a record on change plus a 6-hour heartbeat, and every machine copies the latest record (with
 * its view of the current holder) for the shell guard. Not ready opens a degradation naming the failed
 * condition in plain words; ready clears it.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { LocalFileTrustSink, TrustJourneyStore } from '../../src/core/trustJourney/TrustJourneyStore.js';
import { PrDescriptionReadiness, READINESS_FILE } from '../../src/core/trustJourney/prDescriptionReadiness.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const HOUR = 3_600_000;
let dir: string; let store: TrustJourneyStore; let now: number;
let holds: boolean; let cardOn: boolean; let approval: boolean; let access: 'ok' | 'no-credential' | 'no-access';
let currentHolder: string | null; let degraded: Array<string | null>; let guardOn: boolean; let reads: number;

function readiness(machineId = 'm-holder') {
  return new PrDescriptionReadiness({
    store, holdsLease: () => holds, machineId, currentHolder: () => currentHolder,
    cardOn: () => cardOn, guardOn: () => guardOn, approvalPathAvailable: async () => approval,
    protectedRepositories: () => ['jkheadley/instar'],
    readRepository: async () => { reads++; return access === 'ok' ? { ok: true } : { ok: false, why: access }; },
    stateDir: dir, degrade: (m) => { degraded.push(m); }, now: () => now,
  });
}
const copy = () => JSON.parse(fs.readFileSync(path.join(dir, READINESS_FILE), 'utf8'));
const records = () => fs.readFileSync(path.join(dir, 'trust.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((r) => r.recordType === 'pr-description-readiness');

async function matchedEditWithin(days: number) {
  await store.write('pr-description-readback', { approvalId: 'x', prNumber: 1, repository: 'JKHeadley/instar', result: 'match', at: new Date(now - days * 24 * HOUR).toISOString() }, 'tj:pr-description-readback:x');
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pr-readiness-'));
  store = new TrustJourneyStore(new LocalFileTrustSink(path.join(dir, 'trust.jsonl')));
  now = Date.parse('2026-12-06T12:00:00.000Z');
  holds = true; cardOn = true; approval = true; access = 'ok'; currentHolder = 'm-holder'; degraded = []; guardOn = true; reads = 0;
});
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'pr-readiness test cleanup' }); });

describe('description route readiness', () => {
  it('is ready when all four conditions hold, publishes it, and copies it for the guard', async () => {
    await matchedEditWithin(3);
    await readiness().tick();
    expect(records()).toHaveLength(1);
    expect(copy()).toMatchObject({ ready: true, holder: 'm-holder', currentHolder: 'm-holder', reasons: [] });
    expect(degraded).toEqual([]);
  });

  it('names each failed condition in plain words', async () => {
    cardOn = false; approval = false; access = 'no-access';
    await readiness().tick();
    const c = copy();
    expect(c.ready).toBe(false);
    expect(c.reasons).toEqual([
      'the description card is switched off',
      'no approval path is available (no paired device with a current acceptance and no chat acceptance)',
      'no GitHub read access to jkheadley/instar on this machine',
      'no connector description edit has read back as approved in the last 14 days',
    ]);
    expect(degraded[0]).toMatch(/^Description card not ready: .*no GitHub read access to jkheadley\/instar on this machine.*Raw description edits are allowed again until it is fixed/);
  });

  it('a missing credential and an old matched edit are each not ready', async () => {
    access = 'no-credential';
    await matchedEditWithin(15);
    await readiness().tick();
    expect(copy().reasons).toEqual(['no GitHub read credential on this machine for jkheadley/instar', 'no connector description edit has read back as approved in the last 14 days']);
  });

  it('publishes only on change, plus a heartbeat every 6 hours', async () => {
    await matchedEditWithin(1);
    const r = readiness();
    await r.tick();
    now += 15 * 60_000; await r.tick();
    now += 15 * 60_000; await r.tick();
    expect(records()).toHaveLength(1);
    now += 6 * HOUR; await r.tick();
    expect(records()).toHaveLength(2);
    access = 'no-access'; now += 15 * 60_000; await r.tick();
    expect(records()).toHaveLength(3);
    expect(records()[2].ready).toBe(false);
  });

  it('clears the degradation when readiness returns', async () => {
    access = 'no-access';
    await matchedEditWithin(1);
    const r = readiness();
    await r.tick();
    access = 'ok'; now += 15 * 60_000; await r.tick();
    expect(degraded).toEqual([expect.stringContaining('not ready'), null]);
  });

  it('a non-holder publishes nothing but still copies the latest record with its own view of the holder', async () => {
    await matchedEditWithin(1);
    await readiness().tick();
    holds = false; currentHolder = 'm-new';
    await readiness('m-other').tick();
    expect(records()).toHaveLength(1);
    expect(copy()).toMatchObject({ ready: true, holder: 'm-holder', currentHolder: 'm-new' });
  });

  it('a lease move makes the new holder publish under its own name', async () => {
    await matchedEditWithin(1);
    await readiness().tick();
    currentHolder = 'm-new';
    await readiness('m-new').tick();
    expect(records().map((x) => x.holder)).toEqual(['m-holder', 'm-new']);
    expect(copy()).toMatchObject({ holder: 'm-new', currentHolder: 'm-new' });
  });

  it('with no record yet, the copy says not ready', async () => {
    holds = false;
    await readiness().tick();
    expect(copy()).toMatchObject({ ready: false, holder: null });
  });

  it('with the guard switched off (the shipped default) it reads nothing, records nothing and degrades nothing', async () => {
    guardOn = false; cardOn = false; approval = false; access = 'no-access';
    const r = readiness();
    await r.tick();
    now += 25 * 60_000; await r.tick();
    expect(reads).toBe(0);
    expect(fs.existsSync(path.join(dir, 'trust.jsonl')) ? records() : []).toHaveLength(0);
    expect(degraded).toEqual([]);
    expect(copy()).toMatchObject({ ready: false, holder: null, reasons: ['the shell guard is switched off'] });
  });

  it('switching the guard off clears an open degradation and makes the copy not ready', async () => {
    access = 'no-access';
    const r = readiness();
    await r.tick();
    expect(degraded).toEqual([expect.stringContaining('not ready')]);
    guardOn = false; now += 15 * 60_000; await r.tick();
    expect(degraded).toEqual([expect.stringContaining('not ready'), null]);
    expect(copy().ready).toBe(false);
  });

  it('a restart does not repeat the degradation early: its last report time is kept in the copy', async () => {
    access = 'no-access';
    await readiness().tick();
    expect(degraded).toHaveLength(1);
    expect(copy().degraded).toMatchObject({ atMs: now });
    now += 15 * 60_000; await readiness().tick(); // a fresh instance, as after a restart
    expect(degraded).toHaveLength(1);
    now += 15 * 60_000; await readiness().tick();
    expect(degraded).toHaveLength(2);
  });
});
