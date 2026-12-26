import { it, expect } from 'vitest';
import { momentumGateMachines } from '../../src/server/projectMomentumRuntime.js';
import { s12GateOpen, s12bGateOpen, s10GateOpen } from '../../src/core/ProjectMomentumRecords.js';
import { purposeGateOpen } from '../../src/core/PurposeReviewRecords.js';

const now = Date.parse('2026-01-01T00:00:00Z');
const entry = { machineId: 'away', until: '2026-01-02T00:00:00Z' };
const advert = { projectMomentumS12: true, projectMomentumS12b: true, projectMomentumS10: true, projectMomentumPurposeReview: true };
const pool = [{ machineId: 'home', stateSyncReceive: advert }, { machineId: 'away', stateSyncReceive: null }];
const self = { machineId: 'home', advertises: true };
const select = (list: unknown, time = now) => momentumGateMachines(pool, 'home', list, time);

it('only omits the named peer, even online, and never changes the pool or the self check', () => {
  const machines = select([entry, { ...entry, machineId: 'home' }]);
  expect(machines).toEqual([pool[0]]);
  expect(pool).toHaveLength(2);
  for (const gate of [s12GateOpen, s12bGateOpen, s10GateOpen]) {
    expect(gate(machines, self)).toBe(true);
    expect(gate(machines, { ...self, advertises: false })).toBe(false);
    expect(gate(select([]), self)).toBe(false);
  }
  expect(purposeGateOpen({ momentumEnabled: true, builtinEnabled: true }, machines, self)).toBe(true);
});

it('includes a compatible peer immediately and excludes no unlisted peer', () => {
  const returned = [pool[0], { machineId: 'away', stateSyncReceive: advert }, { machineId: 'other', stateSyncReceive: null }];
  const checked = momentumGateMachines(returned, 'home', [entry], now);
  expect(checked).toEqual(returned);
  expect(s12GateOpen(checked, self)).toBe(false);
});

it('includes the peer at the deadline and ignores missing or invalid settings', () => {
  expect(select([entry], Date.parse(entry.until))).toEqual(pool);
  for (const list of [null, {}, [], [null], [{ machineId: 'away' }], ['away'], [{ ...entry, machineId: 'other' }]]) {
    expect(select(list)).toEqual(pool);
  }
  for (const until of [false, 2070, 'bad', '2030', '2027-02-30T12:00:00Z', '2030-01-01T10:00:00']) {
    expect(select([{ ...entry, until }])).toEqual(pool);
  }
});
