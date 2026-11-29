import { describe, expect, it } from 'vitest';

import {
  CEILING_MIN, DEFAULT_CAP, HARD_MAX, ROW_BOUND,
  CERT_LIST_MAX,
  appendPressureSample, certifyHolders, classifyRow, clampHeartbeatMs, clampReserveShare, compactRows, computeEffectiveCap,
  declarationProblem, effectiveReserves, hostCeilingFromMemory, hostPressureTier, parseCapsFile,
  type CapDeclaration, type LivenessContext, type RowLiveness,
} from '../../src/core/hostSpawnDeclarations.js';

const NOW = 1_764_300_600_000;
const GiB = 1024 ** 3;

function row(over: Partial<CapDeclaration> = {}): CapDeclaration {
  return {
    agentId: 'echo', pid: 4242, bootId: 'k3f9abcdEFGH', hostname: 'laptop.local', instarVersion: '1.3.2147',
    cap: 14, source: 'config', enforces: 'shared', ceiling: 64,
    reservation: { enabled: true, ri: 2, rb: 2 }, liveHolders: 0, startedAt: NOW - 600_000,
    declaredAt: NOW - 600_000, heartbeat: NOW - 10_000, expiresAt: NOW - 10_000 + 5 * 60_000, holdersAssertedAt: NOW - 10_000,
    ...over,
  };
}

function ctx(over: Partial<LivenessContext> = {}): LivenessContext {
  return {
    nowMs: NOW, hostname: 'laptop.local', pidAlive: () => true, dfLocal: true, holderPids: new Set(),
    self: { pid: 1, bootId: 'selfselfself' }, holderStaleMs: 5 * 60_000, ...over,
  };
}

function classifyAll(rows: CapDeclaration[], c: LivenessContext): Map<CapDeclaration, RowLiveness> {
  return new Map(rows.map((r) => [r, classifyRow(r, rows, c)]));
}

function effective(rows: CapDeclaration[], over: Partial<Parameters<typeof computeEffectiveCap>[0]> = {}, c: LivenessContext = ctx()) {
  return computeEffectiveCap({
    rows, liveness: classifyAll(rows, c), ownCeiling: 64, operatorCeiling: null,
    own: { cap: 8, source: 'config', enforces: 'shared' }, reserveShare: 0.5, ...over,
  });
}

describe('hostCeilingFromMemory (D1.2)', () => {
  it('128 GB → 64 (clamp), 16 GB → 20, 8 GB → 10', () => {
    expect(hostCeilingFromMemory(128 * GiB)).toEqual({ ceiling: 64, source: 'memory' });
    expect(hostCeilingFromMemory(16 * GiB)).toEqual({ ceiling: 20, source: 'memory' });
    expect(hostCeilingFromMemory(8 * GiB)).toEqual({ ceiling: 10, source: 'memory' });
  });
  it('a tiny or unreadable memory figure gives the floor or the default fallback', () => {
    expect(hostCeilingFromMemory(1 * GiB).ceiling).toBe(CEILING_MIN);
    expect(hostCeilingFromMemory(0)).toEqual({ ceiling: DEFAULT_CAP, source: 'fallback' });
    expect(hostCeilingFromMemory(null)).toEqual({ ceiling: DEFAULT_CAP, source: 'fallback' });
    expect(hostCeilingFromMemory(Number.NaN)).toEqual({ ceiling: DEFAULT_CAP, source: 'fallback' });
  });
});

describe('clamps', () => {
  it('heartbeat interval is clamped to [30 s, 300 s] and defaults to 60 s', () => {
    expect(clampHeartbeatMs(5_000)).toBe(30_000);
    expect(clampHeartbeatMs(900_000)).toBe(300_000);
    expect(clampHeartbeatMs(undefined)).toBe(60_000);
    expect(clampHeartbeatMs('x')).toBe(60_000);
  });
  it('reserveShare is clamped to [0.25, 0.75] and defaults to 0.5', () => {
    expect(clampReserveShare(0.1)).toBe(0.25);
    expect(clampReserveShare(0.9)).toBe(0.75);
    expect(clampReserveShare(undefined)).toBe(0.5);
  });
});

describe('declarationProblem (D1.1 validation at read)', () => {
  it('accepts a well-formed row', () => {
    expect(declarationProblem(row(), NOW)).toBeNull();
  });
  it('a ceiling below 4 is malformed (one row at ceiling 1 would make the host cap 1)', () => {
    expect(declarationProblem(row({ ceiling: 1 }), NOW)).toBe('ceiling');
  });
  it('a ceiling of exactly 4 with a 2/2 reservation is VALID', () => {
    expect(declarationProblem(row({ ceiling: 4 }), NOW)).toBeNull();
  });
  it('cap and reservation are bounded by HARD_MAX at parse, not by the ceiling', () => {
    expect(declarationProblem(row({ cap: 140 }), NOW)).toBeNull();
    expect(declarationProblem(row({ cap: HARD_MAX + 1 }), NOW)).toBe('cap');
    expect(declarationProblem(row({ cap: 0 }), NOW)).toBe('cap');
    expect(declarationProblem(row({ reservation: { enabled: true, ri: -1, rb: 2 } }), NOW)).toBe('reservation');
  });
  it('identity fields are strict', () => {
    expect(declarationProblem(row({ bootId: 'short' }), NOW)).toBe('bootId');
    expect(declarationProblem(row({ agentId: 'Echo!' }), NOW)).toBe('agentId');
    expect(declarationProblem(row({ source: 'magic' as never }), NOW)).toBe('source');
    expect(declarationProblem(row({ enforces: 'maybe' as never }), NOW)).toBe('enforces');
    expect(declarationProblem(row({ instarVersion: 'v1' }), NOW)).toBe('instarVersion');
  });
  it('a lease more than 24 h ahead or a heartbeat in the future is malformed', () => {
    expect(declarationProblem(row({ expiresAt: NOW + 25 * 3_600_000 }), NOW)).toBe('expiresAt-ahead');
    expect(declarationProblem(row({ heartbeat: NOW + 120_000 }), NOW)).toBe('heartbeat-future');
  });
  it('pressure is at most three samples with known tiers', () => {
    expect(declarationProblem(row({ pressure: [{ tier: 'warn', at: NOW }] }), NOW)).toBeNull();
    expect(declarationProblem(row({ pressure: [{ tier: 'none' as never, at: NOW }] }), NOW)).toBe('pressure');
    expect(declarationProblem(row({ pressure: new Array(4).fill({ tier: 'normal', at: NOW }) }), NOW)).toBe('pressure');
  });
});

describe('parseCapsFile', () => {
  it('keeps valid rows, reports malformed ones, and never throws on a known-shape file', () => {
    const body = JSON.stringify({ version: 1, recountSince: null, declarations: [row(), { pid: 1 }] });
    const p = parseCapsFile(body, NOW);
    expect(p.file.declarations).toHaveLength(1);
    expect(p.malformed).toHaveLength(1);
    expect(p.versionAhead).toBe(false);
  });
  it('a newer version is read-only, not an error', () => {
    const p = parseCapsFile(JSON.stringify({ version: 2, declarations: [row()], future: true }), NOW);
    expect(p.versionAhead).toBe(true);
    expect(p.file.declarations).toHaveLength(1);
  });
  it('an unparseable body throws (the caller quarantines; a corrupt file is never an empty file)', () => {
    expect(() => parseCapsFile('{not json', NOW)).toThrow();
    expect(() => parseCapsFile('[]', NOW)).toThrow();
    expect(() => parseCapsFile('{"version":1}', NOW)).toThrow();
  });
});

describe('classifyRow (D1.1 liveness)', () => {
  it('own row is always live, even past its lease', () => {
    const r = row({ pid: 1, bootId: 'selfselfself', expiresAt: NOW - 1 });
    expect(classifyRow(r, [r], ctx())).toBe('live');
  });
  it('a dead pid leaves the max at once and is retired past the holders stale window', () => {
    const fresh = row({ heartbeat: NOW - 1_000 });
    const old = row({ heartbeat: NOW - 6 * 60_000, expiresAt: NOW - 60_000 });
    const c = ctx({ pidAlive: () => false });
    expect(classifyRow(fresh, [fresh], c)).toBe('dead');
    expect(classifyRow(old, [old], c)).toBe('retire');
  });
  it('a live pid whose lease passed is stale-live, unless it still owns holders', () => {
    const r = row({ expiresAt: NOW - 1 });
    expect(classifyRow(r, [r], ctx())).toBe('stale-live');
    expect(classifyRow(r, [r], ctx({ holderPids: new Set([4242]) }))).toBe('live');
  });
  it('pid reuse: a newer row with the same pid and another bootId supersedes the old one', () => {
    const old = row({ bootId: 'oldboot12345', declaredAt: NOW - 900_000 });
    const neu = row({ bootId: 'newboot12345', declaredAt: NOW - 1_000 });
    const l = classifyAll([old, neu], ctx());
    expect(l.get(old)).toBe('superseded');
    expect(l.get(neu)).toBe('live');
  });
  it('a foreign-hostname row with a live local pid COUNTS; a dead one never does', () => {
    const r = row({ hostname: 'other.local' });
    expect(classifyRow(r, [r], ctx())).toBe('live');
    expect(classifyRow(r, [r], ctx({ pidAlive: () => false }))).toBe('foreign-dead');
  });
});

describe('computeEffectiveCap (D1.3)', () => {
  it('the incident: 8 and 14 on one host → both see 14', () => {
    const a = row({ agentId: 'sagemind', pid: 100, cap: 8 });
    const b = row({ agentId: 'echo', pid: 200, cap: 14 });
    const e = effective([a, b]);
    expect(e.effectiveCap).toBe(14);
    expect(e.effectiveCapSource).toBe('declarations');
    expect(e.setBy).toEqual({ agentId: 'echo', pid: 200 });
  });
  it('a default-source row never sets the number: configured 3 + default 8 → 3', () => {
    const tuned = row({ pid: 100, cap: 3 });
    const helper = row({ pid: 200, cap: 8, source: 'default' });
    expect(effective([tuned, helper]).effectiveCap).toBe(3);
  });
  it('no configured row at all → the default 8', () => {
    const helper = row({ pid: 200, cap: 8, source: 'default' });
    const e = effective([helper]);
    expect(e.effectiveCap).toBe(8);
    expect(e.setBy).toBeNull();
  });
  it('a declaration above the ceiling is counted AS the ceiling and the request stays visible', () => {
    const big = row({ pid: 100, cap: 140 });
    const e = effective([big], { ownCeiling: 64 });
    expect(e.effectiveCap).toBe(64);
    expect(e.effectiveCapSource).toBe('ceiling-bound');
    expect(e.aboveCeiling).toEqual([{ pid: 100, requested: 140, counted: 64 }]);
  });
  it('the ceiling is the MIN over live rows and the own ceiling; the operator ceiling only lowers', () => {
    const a = row({ pid: 100, cap: 60, ceiling: 20 });
    const b = row({ pid: 200, cap: 60, ceiling: 64 });
    expect(effective([a, b]).ceiling).toBe(20);
    const e = effective([a, b], { operatorCeiling: 10 });
    expect(e.effectiveCap).toBe(10);
    expect(e.effectiveCapSource).toBe('operator-ceiling');
    expect(effective([a, b], { operatorCeiling: 30 }).ceiling).toBe(20);
  });
  it('dead, stale-live and superseded rows are out of the max; a stale-live row with holders stays in', () => {
    const dead = row({ pid: 100, cap: 60 });
    const live = row({ pid: 200, cap: 14 });
    const c = ctx({ pidAlive: (pid) => pid !== 100 });
    expect(effective([dead, live], {}, c).effectiveCap).toBe(14);
    const stale = row({ pid: 300, cap: 40, expiresAt: NOW - 1 });
    expect(effective([stale, live]).effectiveCap).toBe(14);
    expect(effective([stale, live], {}, ctx({ holderPids: new Set([300]) })).effectiveCap).toBe(40);
  });
  it('an env-sourced row that drives the host is visible as source env', () => {
    const e = effective([row({ pid: 100, cap: 20, source: 'env' }), row({ pid: 200, cap: 14 })]);
    expect(e.effectiveCap).toBe(20);
    expect(e.effectiveCapSource).toBe('env');
  });
  it('a kill-switched own process reports own:kill-switch and counts the self-enforcers', () => {
    const e = effective([row({ pid: 100, cap: 14, enforces: 'own' })], { own: { cap: 8, source: 'config', enforces: 'own' } });
    expect(e.effectiveCapSource).toBe('own:kill-switch');
    expect(e.ownEnforcers).toBe(1);
  });
  it('an 8 GiB host (ceiling 10) with a ri=10, rb=10 request still has effective cap 10 and clamped reserves', () => {
    const r = row({ pid: 100, cap: 10, ceiling: 10, reservation: { enabled: true, ri: 10, rb: 10 } });
    const e = effective([r], { ownCeiling: 10 });
    expect(e.effectiveCap).toBe(10);
    expect(e.reserves).toEqual({ ri: 5, rb: 0 });
  });
});

describe('effectiveReserves (D1.3)', () => {
  it('MAX over live declarations, a disabled reservation contributes 0/0', () => {
    const rows = [row({ reservation: { enabled: false, ri: 4, rb: 4 } }), row({ pid: 2, reservation: { enabled: true, ri: 2, rb: 2 } })];
    expect(effectiveReserves(14, rows, 0.5)).toEqual({ ri: 2, rb: 2 });
    expect(effectiveReserves(14, [rows[0]], 0.5)).toEqual({ ri: 0, rb: 0 });
  });
  it('at cap 3 a 2/2 request gives 1/0 (floor then the half-cap operating point)', () => {
    expect(effectiveReserves(3, [row()], 0.5)).toEqual({ ri: 1, rb: 0 });
  });
  it('a ceiling-4 row with 2/2 gives 2/0 for every reader', () => {
    expect(effectiveReserves(4, [row({ ceiling: 4 })], 0.5)).toEqual({ ri: 2, rb: 0 });
  });
  it('reserveShare 0.6 admits 4/4 on a 14-cap host; 0.5 does not', () => {
    const r = [row({ reservation: { enabled: true, ri: 4, rb: 4 } })];
    expect(effectiveReserves(14, r, 0.6)).toEqual({ ri: 4, rb: 4 });
    expect(effectiveReserves(14, r, 0.5)).toEqual({ ri: 4, rb: 3 });
  });
});

describe('hostPressureTier (D1.3 pressure)', () => {
  const interval = 60_000;
  const server = (samples: Array<[string, number]>) => row({ heartbeat: NOW - 1_000, expiresAt: NOW - 1_000 + 5 * interval, pressure: samples.map(([tier, ago]) => ({ tier: tier as never, at: NOW - ago })) });
  it('a single warn sample flaps to nothing; two of three is warn; the latest critical is critical', () => {
    expect(hostPressureTier([server([['normal', 30_000], ['warn', 15_000], ['normal', 1_000]])], NOW)).toBe('normal');
    expect(hostPressureTier([server([['warn', 30_000], ['warn', 15_000], ['normal', 1_000]])], NOW)).toBe('warn');
    expect(hostPressureTier([server([['normal', 30_000], ['normal', 15_000], ['critical', 1_000]])], NOW)).toBe('critical');
  });
  it('a stale sample is unknown and changes nothing; the worst live server row wins', () => {
    expect(hostPressureTier([server([['critical', 10 * 60_000]])], NOW)).toBe('unknown');
    expect(hostPressureTier([server([['normal', 1_000]]), server([['warn', 20_000], ['warn', 1_000]])], NOW)).toBe('warn');
    expect(hostPressureTier([row()], NOW)).toBe('unknown');
  });
  it('appendPressureSample keeps the last three', () => {
    const s = appendPressureSample([{ tier: 'normal', at: 1 }, { tier: 'normal', at: 2 }, { tier: 'normal', at: 3 }], { tier: 'warn', at: 4 });
    expect(s.map((x) => x.at)).toEqual([2, 3, 4]);
    expect(appendPressureSample(undefined, null)).toEqual([]);
  });
});

describe('compactRows (write-side compaction)', () => {
  it('drops retired, superseded and foreign-dead rows; keeps live, stale-live and recently dead rows', () => {
    const live = row({ pid: 1 });
    const stale = row({ pid: 2, expiresAt: NOW - 1 });
    const dead = row({ pid: 3, heartbeat: NOW - 1_000 });
    const retire = row({ pid: 4, heartbeat: NOW - 10 * 60_000, expiresAt: NOW - 60_000 });
    const foreign = row({ pid: 5, hostname: 'elsewhere' });
    const c = ctx({ pidAlive: (pid) => pid === 1 || pid === 2 });
    const rows = [live, stale, dead, retire, foreign];
    const kept = compactRows(rows, classifyAll(rows, c));
    expect(kept.map((r) => r.pid).sort()).toEqual([1, 2, 3]);
  });
  it('past the row bound only the OLDEST dead rows are dropped; a live row is never dropped', () => {
    const lives = Array.from({ length: ROW_BOUND }, (_, i) => row({ pid: 1000 + i }));
    const deads = Array.from({ length: 5 }, (_, i) => row({ pid: 2000 + i, heartbeat: NOW - 1_000 - i }));
    const rows = [...lives, ...deads];
    const c = ctx({ pidAlive: (pid) => pid < 2000 });
    const kept = compactRows(rows, classifyAll(rows, c));
    expect(kept).toHaveLength(ROW_BOUND);
    expect(kept.every((r) => r.pid < 2000)).toBe(true);
  });
});

describe('certifyHolders (D1.4 certification: Verify the State, Not Its Symbol)', () => {
  const live = row({ pid: 1 });
  const stale = row({ pid: 2 });
  const own = row({ pid: 3, enforces: 'own' });
  const liveness = new Map<CapDeclaration, RowLiveness>([[live, 'live'], [stale, 'stale-live'], [own, 'live']]);

  it('certified when every holder pid has a live shared row', () => {
    expect(certifyHolders([live], new Map([[live, 'live']]), [1, 1])).toEqual({ certified: true, undeclaredHolderPids: [], excludedHolderPids: [], ownEnforcerPids: [] });
  });
  it('a holder with no row at all is undeclared (an older version, or a lost declaration)', () => {
    const c = certifyHolders([live], new Map([[live, 'live']]), [1, 42]);
    expect(c.certified).toBe(false);
    expect(c.undeclaredHolderPids).toEqual([42]);
  });
  it('a holder whose row is not live is excluded; a live self-enforcer fails certification by design (the kill switch)', () => {
    const c = certifyHolders([live, stale, own], liveness, [1, 2]);
    expect(c.certified).toBe(false);
    expect(c.excludedHolderPids).toEqual([2]);
    expect(c.ownEnforcerPids).toEqual([3]);
  });
  it('a superseded row beside its live successor reads live for that pid', () => {
    const old = row({ pid: 1, bootId: 'oldboot00000' });
    const m = new Map<CapDeclaration, RowLiveness>([[old, 'superseded'], [live, 'live']]);
    expect(certifyHolders([old, live], m, [1]).certified).toBe(true);
  });
  it('the pid lists are bounded and sorted', () => {
    const pids = Array.from({ length: 40 }, (_, i) => 1000 - i);
    const c = certifyHolders([], new Map(), pids);
    expect(c.undeclaredHolderPids).toHaveLength(CERT_LIST_MAX);
    expect(c.undeclaredHolderPids[0]).toBe(961);
  });
  it('no holders at all is certified (nothing to prove)', () => {
    expect(certifyHolders([], new Map(), []).certified).toBe(true);
  });
});
