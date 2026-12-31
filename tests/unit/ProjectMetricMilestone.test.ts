import { describe, it, expect } from 'vitest';
import { metricCheckGateOpen, PROJECT_MOMENTUM_METRIC_CHECK_CAPABILITY as CAP } from '../../src/core/ProjectMomentumRecords.js';
import { checkDefinitions } from '../../src/core/ProjectMetrics.js';
import { definitionHash, milestoneRule, readMilestone, type MilestoneMetric } from '../../src/core/ProjectMetricMilestone.js';

const NOW = Date.UTC(2026, 0, 5, 12); const MIN = 60_000;
const gate = { id: 'gate', name: 'Gate opening', role: 'result', kind: 'climb', unit: 'ms', better: 'down', target: 300, freshForMinutes: 120, minCases: 8, steps: { half: 1500, fast: 300 }, reader: { program: 'read.py', args: ['gate'] } } as MilestoneMetric['metric'];
const missed = { ...gate, id: 'missed', name: 'Missed plants', role: 'counter', kind: 'hold', unit: '%', target: 0, steps: {}, reader: { program: 'read.py', args: ['missed'] } } as MilestoneMetric['metric'];
const at = (value: number | null, minutesAgo = 0, cases = 10) => ({ at: NOW - minutesAgo * MIN, value, cases, reader: 'v1', recordedAt: NOW - minutesAgo * MIN });
const hash = definitionHash([gate, missed], 'gate')!;
const read = (own: ReturnType<typeof at>[], counter = [at(0)], o: { node?: string; spec?: string; gate?: object; missed?: object; programs?: string[] } = {}) => {
  const r = readMilestone([{ metric: { ...gate, ...o.gate }, readings: own, program: o.programs?.[0] ?? 'v1' }, { metric: { ...missed, ...o.missed }, readings: counter, program: o.programs?.[1] ?? 'v1' }], o.node ?? 'half', o.spec ?? `gate#${hash}`, NOW);
  return r.ok ? r.state : r.reason;
};

describe('a milestone a measured number reaches', () => {
  it('is reached at its own value, not only at the final goal; just beside it is no result', () => {
    expect(read([at(1500)])).toBe('reached'); expect(read([at(1501)])).toBe('not-reached');
    expect(read([at(1500)], [at(0)], { node: 'fast' })).toBe('not-reached'); expect(read([at(300)], [at(0)], { node: 'fast' })).toBe('reached');
  });
  it('a counter-number that is red leaves it open; one that is unknown makes it couldn\'t-check', () => {
    expect(read([at(900)], [at(1)])).toBe('not-reached');
    expect(read([at(900)], [])).toBe('metric-never-measured:missed'); expect(read([at(900)], [at(0, 121)])).toBe('metric-stale:missed');
  });
  it('a missing, old, broken or thin reading is couldn\'t-check, also after a good one', () => {
    expect(read([])).toBe('metric-never-measured:gate'); expect(read([at(900, 121)])).toBe('metric-stale:gate');
    expect(read([at(900, 5), at(null)])).toBe('metric-unreadable:gate'); expect(read([at(900, 0, 7)])).toBe('metric-too-few-cases:gate');
  });
  it('any change to what decides it breaks the match: value, reader, freshness, cases, or a counter-number\'s rule; a new name does not', () => {
    for (const g of [{ steps: { half: 2000, fast: 300 } }, { reader: { program: 'other.py', args: ['gate'] } }, { freshForMinutes: 999 }, { minCases: 1 }, { better: 'up' }]) expect(read([at(900)], [at(0)], { gate: g })).toBe('metric-definition-changed');
    expect(read([at(900)], [at(0)], { missed: { target: 50 } })).toBe('metric-definition-changed');
    expect(read([at(900)], [at(0)], { gate: { name: 'Garden gate' } })).toBe('reached');
  });
  it('what a case must have reaches the judge, belongs to the hash, and changes nothing where it is absent', () => {
    const own = { ...gate, counts: 'the gate opened, and it stayed open for an hour.' }; const spec = `gate#${definitionHash([own, missed], 'gate')}`;
    expect(milestoneRule([own, missed], 'half', spec)).toContain('no older than 120 minutes, counted only when: the gate opened, and it stayed open for an hour. Also Missed plants');
    expect(milestoneRule([gate, missed], 'half', `gate#${hash}`)).not.toContain('counted only when'); expect(hash).toBe('66ab9d1d6aa31308');
    expect(read([at(900)], [at(0)], { gate: own })).toBe('metric-definition-changed'); expect(read([at(900)], [at(0)], { gate: own, spec })).toBe('reached');
    expect(read([at(900)], [at(0)], { missed: { counts: 'no water for two days' } })).toBe('metric-definition-changed');
    const refused = (a: unknown, b?: unknown) => checkDefinitions([{ ...gate, counts: a }, { ...missed, counts: b }] as MilestoneMetric['metric'][]).filter((x) => /counts/.test(x)).length;
    expect(['', ' ', 7].map((x) => refused(x))).toEqual([1, 1, 1]);
    expect(refused('x'.repeat(700), 'x'.repeat(500))).toBe(0); expect(refused('x'.repeat(700), 'x'.repeat(501))).toBe(1);
  });
  it('a number without a goal yet reaches nothing', () => {
    const later = { ...gate, goalFrom: '2026-01-31' };
    expect(read([at(900)], [at(0)], { gate: later })).toBe('metric-definition-changed');
    const spec = `gate#${definitionHash([later, missed], 'gate')}`;
    expect(read([at(900)], [at(0)], { gate: later, spec })).toBe('metric-goal-follows:gate');
  });
  it('an unknown number, milestone or spec is couldn\'t-check, never a pass', () => {
    expect(read([at(900)], [at(0)], { spec: `other#${hash}` })).toBe('metric-unknown'); expect(read([at(900)], [at(0)], { spec: 'gate' })).toBe('metric-spec-invalid');
    expect(read([at(900)], [at(0)], { node: 'elsewhere' })).toBe('metric-no-value-for-milestone'); expect(read([at(900)], [at(0)], { node: 'constructor' })).toBe('metric-no-value-for-milestone');
  });
  it('a reading made by an earlier version of the program is no evidence, for the number and for a counter-number', () => {
    expect(read([at(900)], [at(0)], { programs: ['v2', 'v1'] })).toBe('metric-program-changed:gate');
    expect(read([at(900)], [at(0)], { programs: ['v1', 'v2'] })).toBe('metric-program-changed:missed');
  });
  it('two readings with the same value and source time still have different fingerprints, also a counter-number\'s', () => {
    const f = (own: ReturnType<typeof at>, counter = at(0)) => { const r = readMilestone([{ metric: gate, readings: [own], program: 'v1' }, { metric: missed, readings: [counter], program: 'v1' }], 'half', `gate#${hash}`, NOW); return r.ok ? r.fingerprint : null; };
    const later = { recordedAt: NOW + 1 };
    expect(f(at(900))).toBe(f(at(900))); expect(f({ ...at(900), ...later })).not.toBe(f(at(900))); expect(f(at(900), { ...at(0), ...later })).not.toBe(f(at(900)));
  });
});

describe('the version gate', () => {
  const self = { machineId: 'a', advertises: true }; const knows = { machineId: 'b', stateSyncReceive: { [CAP]: true } };
  it('opens only while every machine knows the check type, and closes again when one without it joins', () => {
    expect(metricCheckGateOpen([{ machineId: 'a' }, knows], self)).toBe(true); expect(metricCheckGateOpen([knows], { ...self, advertises: false })).toBe(false);
    for (const other of [{ machineId: 'c', stateSyncReceive: { projectMomentumS12: true } }, { machineId: 'c', stateSyncReceive: null }, { machineId: 'c' }]) expect(metricCheckGateOpen([knows, other], self)).toBe(false);
  });
  it('is closed before the runtime opened it and while the pool can\'t be read', async () => {
    const { metricCheckGateOpen: gateNow, setMetricCheckGate } = await import('../../src/server/projectMomentumMetricCheck.js');
    setMetricCheckGate(null); expect(gateNow()).toBe(false);
    setMetricCheckGate(() => { throw new Error('unreadable'); }); expect(gateNow()).toBe(false);
    setMetricCheckGate(() => true); expect(gateNow()).toBe(true); setMetricCheckGate(null);
  });
});
