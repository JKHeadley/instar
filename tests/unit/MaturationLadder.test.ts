import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeLadderState, contractForRung, crossedRung, deriveLadderRung, isEvidenceFileAllowed, nextRung,
  parseLadderRegistry, projectionRef, soakDays, subjectFromId,
  type LadderEntry, type LadderMetric, type MetricReading,
} from '../../src/monitoring/MaturationLadder.js';

const DAY = 86_400_000;
const ranMetric: LadderMetric = { id: 'ran', role: 'ran', source: 'jsonl-log', ref: { file: 'logs/x.jsonl', value: 'count' }, direction: 'at-least', threshold: 5, minSamples: 1, windowDays: 14 };
const harmMetric: LadderMetric = { id: 'harm', role: 'harm', source: 'jsonl-log', ref: { file: 'logs/x.jsonl', where: { kind: 'error' }, of: { kind: 'fired' }, value: 'ratio' }, direction: 'at-most', threshold: 0.05, minSamples: 5, windowDays: 14 };
const rung = { soakDays: 7, advance: { kind: 'code' as const }, metrics: [ranMetric, harmMetric] };

function raw(over: Record<string, unknown> = {}) {
  return { id: 'monitoring.x', title: 'X', flag: { path: 'monitoring.x' }, disposition: 'ladder', final: 'default-on', risk: 'standard',
    tracking: { state: 'measured', plan: 'its own log' }, rungs: { fleet: rung }, ...over };
}
const parse = (...entries: unknown[]) => parseLadderRegistry(JSON.stringify({ schema: 'feature-ladders/1', entries }));
function entry(over: Record<string, unknown> = {}): LadderEntry {
  const r = parse(raw(over));
  if (!r.ok) throw new Error(r.reason);
  return r.registry.entries[0];
}

describe('parseLadderRegistry', () => {
  it('carries optional outcome metadata through dynamic ladder refs without changing legacy contracts', () => {
    const outcome = { statement: 'Fewer harmful decisions', owner: 'decision-owner', method: 'Recorded outcomes', version: 'v1',
      outcomeMetricIds: ['harm'], qualityMetricIds: ['harm'], baseline: { origin: 'm1', points: [
        { id: 'ran', observedAtMs: 1_000, descriptorVersion: 1, value: 10, samples: 10 },
        { id: 'harm', observedAtMs: 1_000, descriptorVersion: 1, value: 0.1, samples: 50 },
      ] } };
    const e = entry({ rungs: { fleet: { ...rung, outcome } } });
    expect(contractForRung(e.rungs.fleet!).outcome).toEqual(outcome);
    expect(contractForRung(e.rungs.fleet!).metrics[0].sourceRef).toMatch(/^ladder\./);
    expect(contractForRung(rung)).not.toHaveProperty('outcome');
    const bad = parse(raw({ rungs: { fleet: { ...rung, outcome: { ...outcome, qualityMetricIds: ['unknown'] } } } }));
    expect(bad.ok === false && bad.reason).toContain('outcome');
  });

  it('accepts a complete entry and derives a D7-safe subject', () => {
    const e = entry();
    expect(e.subject).toBe('monitoring-x');
    expect(e.aliases).toEqual([]);
  });

  it('refuses a bad file whole, naming the field', () => {
    expect(parseLadderRegistry('{')).toEqual({ ok: false, reason: 'invalid-json' });
    expect(parseLadderRegistry('{"schema":"other","entries":[]}')).toEqual({ ok: false, reason: 'schema' });
    const r = parse(raw(), raw());
    expect(r.ok === false && r.reason).toBe('entries[1].id');
  });

  it('holds enough-to-judge on both sides', () => {
    const noJudge = parse(raw({ rungs: { fleet: { ...rung, metrics: [ranMetric] } } }));
    expect(noJudge.ok === false && noJudge.reason).toContain('needs-a-quality-or-harm-metric');
    const noRan = parse(raw({ rungs: { fleet: { ...rung, metrics: [harmMetric] } } }));
    expect(noRan.ok === false && noRan.reason).toContain('needs-a-ran-metric');
    const guardQuality = parse(raw({ rungs: { fleet: { ...rung, metrics: [ranMetric, { ...harmMetric, source: 'guard-posture', ref: { key: 'x' } }] } } }));
    expect(guardQuality.ok === false && guardQuality.reason).toContain('guard-posture-may-only-show-ran');
    const guardRan = parse(raw({ rungs: { fleet: { ...rung, metrics: [{ ...ranMetric, source: 'guard-posture', ref: { key: 'x' } }, harmMetric] } } }));
    expect(guardRan.ok).toBe(true);
  });

  it('takes an open condition with its source, and refuses one that is not complete', () => {
    const open = { kind: 'evidence-missing', reason: 'Someone has to read the invented report first.', source: 'docs/specs/invented.md:12' };
    const withIt = (c: unknown) => parse(raw({ rungs: { fleet: { ...rung, openCondition: c } } }));
    expect(entry({ rungs: { fleet: { ...rung, openCondition: open } } }).rungs.fleet!.openCondition).toEqual(open);
    const why = (c: unknown) => { const r = withIt(c); return r.ok ? 'taken' : r.reason; };
    expect(why({ ...open, kind: 'blocked' })).toContain('openCondition.kind');
    expect(why({ ...open, reason: ' ' })).toContain('openCondition.reason');
    expect(why({ ...open, source: undefined })).toContain('openCondition.source');
    expect(why({ ...open, source: 'docs/specs/invented.md' })).toContain('openCondition.source');
    expect(why(null)).toContain('openCondition');
    // Nobody may say that something waits for the operator without the words of the design.
    expect(why({ ...open, kind: 'waits-for-operator' })).toContain('openCondition.quote');
    expect(why({ ...open, kind: 'waits-for-operator', quote: 'after the operator has read it' })).toBe('taken');
  });

  it('requires a full preference record for a preference final', () => {
    const bare = parse(raw({ final: 'default-off-by-preference', rungs: { 'dev-agent-live': rung } }));
    expect(bare.ok === false && bare.reason).toContain('preference');
    const full = parse(raw({ final: 'default-off-by-preference', rungs: { 'dev-agent-live': rung },
      preference: { decidedBy: 'operator', reason: 'costs money', decidedAt: '2026-11-03', ref: 'topic 1' } }));
    expect(full.ok).toBe(true);
  });

  it('keeps a default-on entry from having no fleet rung', () => {
    const r = parse(raw({ rungs: { 'dev-agent-live': rung } }));
    expect(r.ok === false && r.reason).toContain('default-on-needs-a-fleet-rung');
  });

  it('keeps config moves inside the flag, away from the stage, and off the fleet rung', () => {
    const cfg = (set: Record<string, unknown>) => ({ ...rung, advance: { kind: 'config', set } });
    const outside = parse(raw({ rungs: { fleet: rung, 'dev-agent-live': cfg({ 'monitoring.other.dryRun': false }) } }));
    expect(outside.ok === false && outside.reason).toContain('set-outside-the-flag');
    const inside = parse(raw({ rungs: { fleet: rung, 'dev-agent-live': cfg({ 'monitoring.x.dryRun': false }) } }));
    expect(inside.ok).toBe(true);
    const stage = parse(raw({ flag: { path: 'multiMachine.sessionPool', on: 'live' }, rungs: { fleet: rung, 'dev-agent-live': cfg({ 'multiMachine.sessionPool.stage': 'x' }) } }));
    expect(stage.ok === false && stage.reason).toContain('stage-has-its-own-writer');
    const fleet = parse(raw({ rungs: { fleet: cfg({ 'monitoring.x.dryRun': false }) } }));
    expect(fleet.ok === false && fleet.reason).toContain('config-cannot-reach-fleet');
  });

  it('checks composed parents and colliding subjects', () => {
    const orphan = parse(raw({ id: 'a.b', disposition: 'composed', composedInto: 'missing', rungs: {} }));
    expect(orphan.ok === false && orphan.reason).toBe('composedInto:a.b');
    const ok = parse(raw(), raw({ id: 'a.b', disposition: 'composed', composedInto: 'monitoring.x', rungs: {} }));
    expect(ok.ok).toBe(true);
    const collide = parse(raw({ id: 'a.b' }), raw({ id: 'a-b' }));
    expect(collide.ok === false && collide.reason).toContain('subject-collides');
  });

  it('makes shared-log metrics name the feature on both sides', () => {
    const shared = { file: 'logs/feature-evidence.jsonl', value: 'count' };
    const bad = parse(raw({ rungs: { fleet: { ...rung, metrics: [{ ...ranMetric, ref: shared }, harmMetric] } } }));
    expect(bad.ok === false && bad.reason).toContain('shared-log-needs-featureId');
    const good = parse(raw({ rungs: { fleet: { ...rung, metrics: [{ ...ranMetric, ref: { ...shared, where: { featureId: 'x' }, of: { featureId: 'x' } } }, harmMetric] } } }));
    expect(good.ok).toBe(true);
  });
});

describe('evidence file confinement', () => {
  it.each([
    ['logs/x.jsonl', true], ['.instar/logs/x.jsonl', true], ['.instar/state/a/b.jsonl', true],
    ['logs/../x.jsonl', false], ['/etc/x.jsonl', false], ['logs/x.json', false], ['src/x.jsonl', false],
    ['.instar/logs/credential-swaps.jsonl', false], ['.instar/state/peers/x.jsonl', false], ['logs/subscription-account-meta.jsonl', false],
  ])('%s → %s', (file, ok) => { expect(isEvidenceFileAllowed(file)).toBe(ok); });
});

describe('subjectFromId', () => {
  it('passes D7 id rule for long dotted paths', () => {
    const long = `multiMachine.${'x'.repeat(100)}.enabled`;
    expect(subjectFromId(long)).toMatch(/^[a-z0-9][a-z0-9-]{0,62}$/);
    expect(subjectFromId('jobs.scriptRunners')).toBe('jobs-scriptrunners');
  });
});

describe('deriveLadderRung', () => {
  const e = entry();
  it('fleet only when the shipped default is fully on', () => {
    expect(deriveLadderRung(e, {}, { monitoring: { x: { enabled: true } } }).rung).toBe('fleet');
    expect(deriveLadderRung(e, {}, { monitoring: { x: { enabled: true, dryRun: true } } }).rung).toBe('dark');
  });
  it('dev gate: omitted enabled is live on a development agent, dark on the fleet', () => {
    expect(deriveLadderRung(e, { developmentAgent: true }, {}).rung).toBe('dev-agent-live');
    expect(deriveLadderRung(e, { developmentAgent: false }, {}).rung).toBe('dark');
  });
  it('an explicit value wins over the gate', () => {
    expect(deriveLadderRung(e, { developmentAgent: true, monitoring: { x: { enabled: false } } }, {}).rung).toBe('dark');
    expect(deriveLadderRung(e, { developmentAgent: false, monitoring: { x: { enabled: true } } }, {}).rung).toBe('dev-agent-live');
  });
  it('dry-run reads as dry-run, including when shipped dry-run', () => {
    expect(deriveLadderRung(e, { developmentAgent: true, monitoring: { x: { dryRun: true } } }, {}).rung).toBe('dry-run');
    expect(deriveLadderRung(e, { monitoring: { x: { enabled: true, dryRun: true } } }, { monitoring: { x: { enabled: true, dryRun: true } } }).rung).toBe('dry-run');
  });
  it('a stage-style flag compares the exact value', () => {
    const s = entry({ flag: { path: 'multiMachine.sessionPool.stage', on: 'live-transfer' } });
    expect(deriveLadderRung(s, { multiMachine: { sessionPool: { stage: 'live-transfer' } } }, {}).rung).toBe('dev-agent-live');
    expect(deriveLadderRung(s, { multiMachine: { sessionPool: { stage: 'shadow' } } }, {}).rung).toBe('dark');
    expect(deriveLadderRung(s, {}, { multiMachine: { sessionPool: { stage: 'live-transfer' } } }).rung).toBe('fleet');
  });
});

describe('deriveLadderRung with a parent switch (requires)', () => {
  // The dark-flag inventory runs only inside the growth analyst: its own setting is not enough.
  const child = entry({ id: 'monitoring.growthAnalyst.darkFlagInventory', flag: { path: 'monitoring.growthAnalyst.darkFlagInventory', requires: 'monitoring.growthAnalyst' } });
  it('a child switched on, with its parent switched off, is dark — not ready to advance', () => {
    const live = { developmentAgent: true, monitoring: { growthAnalyst: { enabled: false, darkFlagInventory: { enabled: true, dryRun: true } } } };
    expect(deriveLadderRung(child, live, {}).rung).toBe('dark');
    const liveNoDry = { developmentAgent: true, monitoring: { growthAnalyst: { enabled: false, darkFlagInventory: { enabled: true, dryRun: false } } } };
    expect(deriveLadderRung(child, liveNoDry, {}).rung).toBe('dark');
  });
  it('the parent reads through the same development-agent gate', () => {
    expect(deriveLadderRung(child, { developmentAgent: true, monitoring: { growthAnalyst: { darkFlagInventory: { dryRun: true } } } }, {}).rung).toBe('dry-run');
    expect(deriveLadderRung(child, { developmentAgent: false, monitoring: { growthAnalyst: { darkFlagInventory: { enabled: true } } } }, {}).rung).toBe('dark');
    expect(deriveLadderRung(child, { developmentAgent: false, monitoring: { growthAnalyst: { enabled: true, darkFlagInventory: { enabled: true } } } }, {}).rung).toBe('dev-agent-live');
  });
  it('the child\'s own enabled still counts when the parent is on', () => {
    expect(deriveLadderRung(child, { developmentAgent: true, monitoring: { growthAnalyst: { enabled: true, darkFlagInventory: { enabled: false } } } }, {}).rung).toBe('dark');
  });
  it('fleet needs the parent shipped on as well', () => {
    expect(deriveLadderRung(child, {}, { monitoring: { growthAnalyst: { darkFlagInventory: { enabled: true, dryRun: false } } } }).rung).toBe('dark');
    expect(deriveLadderRung(child, {}, { monitoring: { growthAnalyst: { enabled: true, darkFlagInventory: { enabled: true, dryRun: false } } } }).rung).toBe('fleet');
  });
  it('the shipped registry marks both growth-analyst children as needing the analyst', () => {
    const reg = JSON.parse(fs.readFileSync(new URL('../../src/data/feature-ladders.json', import.meta.url), 'utf-8'));
    const list = (Array.isArray(reg) ? reg : reg.entries) as Array<{ id: string; flag: { requires?: string } | null }>;
    for (const id of ['monitoring.growthAnalyst.darkFlagInventory', 'monitoring.growthAnalyst.blockedDigestEscalation']) {
      expect(list.find(x => x.id === id)?.flag?.requires).toBe('monitoring.growthAnalyst');
    }
  });
  it('the parser refuses a malformed or self-referencing requires', () => {
    expect(parse(raw({ flag: { path: 'monitoring.x', requires: 'monitoring.x' } })).ok).toBe(false);
    expect(parse(raw({ flag: { path: 'monitoring.x', requires: '../etc' } })).ok).toBe(false);
    expect(parse(raw({ flag: { path: 'monitoring.x', requires: 'monitoring' } })).ok).toBe(true);
  });
});

describe('a blank setting reads the way the code reads it', () => {
  const { entries } = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'src/data/feature-ladders.json'), 'utf8')) as { entries: LadderEntry[] };
  const shipped = (id: string) => entries.find((e) => e.id === id)!;
  const contractForNext = (id: string) => {
    const e = shipped(id);
    const next = nextRung(e, deriveLadderRung(e, { developmentAgent: true }, {}).rung);
    return next ? e.rungs[next] : undefined;
  };
  const setAt = (dotted: string, value: unknown) =>
    dotted.split('.').reverse().reduce<unknown>((inner, key) => ({ [key]: inner }), value) as Record<string, unknown>;

  it.each([
    'agentLinks', 'projectMomentum', 'contextBudget.backfill', 'contextBudget.deltaHook',
    'local-verify-borrowed-unit-slices', 'meetingTranscript', 'mobilePairing.native.attachmentBrowse',
    'multiMachine.jobDefinitionSync', 'projectMomentum.purposeReview', 'github-owner-approval',
    'trustJourney.prDescriptionCard', 'multiMachine.takeoverReadyPool.takeoverWitness',
    'multiMachine.takeoverReadyPool.survivorReport',
  ])('%s is dark on a development agent until it is switched on', (id) => {
    const e = shipped(id);
    expect(deriveLadderRung(e, { developmentAgent: true }, {}).rung).toBe('dark');
    expect(deriveLadderRung(e, { developmentAgent: true, ...setAt(e.flag!.path, true) }, {}).rung).toBe(id === 'multiMachine.jobDefinitionSync' ? 'dry-run' : 'dev-agent-live');
  });

  it('the per-prompt delta is not ready while its proof is missing', () => {
    expect(contractForNext('contextBudget.deltaHook')?.openCondition?.kind).toBe('evidence-missing');
  });

  it('a wedge restart without a word about practice is practice', () => {
    expect(deriveLadderRung(shipped('machineMaintenance.wedgeRestart'), { developmentAgent: true }, {}).rung).toBe('dry-run');
  });
});

describe('nextRung and crossedRung', () => {
  it('walks to fleet, and stops at dev for a preference final', () => {
    const both = entry({ rungs: { 'dev-agent-live': rung, fleet: rung } });
    expect(nextRung(both, 'dark')).toBe('dev-agent-live');
    expect(nextRung(both, 'dry-run')).toBe('dev-agent-live');
    expect(nextRung(both, 'dev-agent-live')).toBe('fleet');
    expect(nextRung(both, 'fleet')).toBeNull();
    const pref = entry({ final: 'default-off-by-preference', rungs: { 'dev-agent-live': rung }, preference: { decidedBy: 'o', reason: 'r', decidedAt: '2026-11-03', ref: 't' } });
    expect(nextRung(pref, 'dev-agent-live')).toBeNull();
    expect(crossedRung(both, 'dev-agent-live')).toBe(both.rungs['dev-agent-live']);
    expect(crossedRung(both, 'dark')).toBeNull();
  });
});

describe('contractForRung', () => {
  it('produces a D7 contract, and a changed bar changes the source ref', () => {
    const c = contractForRung(rung);
    expect(c.cadenceHours).toBe(6);
    expect(c.metrics[0].source).toBe('feature-summary');
    const other = projectionRef({ ...ranMetric, ref: { file: 'logs/y.jsonl', value: 'count' } });
    expect(other).not.toBe(c.metrics[0].sourceRef);
    expect(projectionRef({ ...ranMetric, windowDays: 3 })).not.toBe(c.metrics[0].sourceRef);
    expect(projectionRef({ ...ranMetric, source: 'feature-summary', ref: { ref: 'a.b' } })).toBe('a.b');
  });
});

describe('soakDays', () => {
  const now = 100 * DAY;
  it('counts unbroken ready rows under the contract, and any other row restarts it', () => {
    const rows = [
      { status: 'ready', dueSlotMs: now - 3 * DAY, contractHash: 'h' },
      { status: 'ready', dueSlotMs: now - DAY, contractHash: 'h' },
      { status: 'ready', dueSlotMs: now, contractHash: 'h' },
    ];
    expect(soakDays(rows, 'h', now)).toBe(3);
    expect(soakDays([...rows, { status: 'hold', dueSlotMs: now - 2 * DAY, contractHash: 'h' }], 'h', now)).toBe(1);
    expect(soakDays([...rows, { status: 'missed-cadence', dueSlotMs: now - 2 * DAY, contractHash: 'h' }], 'h', now)).toBe(1);
    expect(soakDays(rows, 'other', now)).toBe(0);
    expect(soakDays(rows, null, now)).toBe(0);
  });
});

describe('computeLadderState', () => {
  const now = 100 * DAY;
  const read = (metric: LadderMetric, value: number | null, samples: number, extra: Partial<MetricReading> = {}): MetricReading => ({ metric, value, samples, newestAt: null, ...extra });
  const good = [read(ranMetric, 10, 10), read(harmMetric, 0, 10)];
  const ready = (days: number) => Array.from({ length: days * 4 + 1 }, (_, i) => ({ status: 'ready', dueSlotMs: now - i * DAY / 4, contractHash: 'h' }));
  const base = { entry: entry(), rung: 'dev-agent-live' as const, target: 'fleet' as const, readings: good, afterMove: [], evaluations: ready(8), contractHash: 'h', now, lastMoveAt: null, heldReason: null };

  it('ready-to-advance only after the soak', () => {
    expect(computeLadderState(base).state).toBe('ready-to-advance');
    expect(computeLadderState({ ...base, evaluations: ready(2) }).state).toBe('soaking');
  });
  it('an open condition of the design is not ready, with the same numbers and days', () => {
    const open = { kind: 'evidence-missing' as const, reason: 'Someone has to read the invented report first.', source: 'docs/specs/invented.md:12' };
    const conditional = entry({ rungs: { fleet: { ...rung, openCondition: open } } });
    const plain = computeLadderState(base);
    expect(computeLadderState({ ...base, entry: conditional })).toEqual({ ...plain, state: 'condition-open', because: open.reason });
    expect(contractForRung(conditional.rungs.fleet!)).toEqual(contractForRung(base.entry.rungs.fleet!));
    // The numbers, a hold of the operator and a harm still speak first.
    expect(computeLadderState({ ...base, entry: conditional, evaluations: ready(2) }).state).toBe('soaking');
    expect(computeLadderState({ ...base, entry: conditional, readings: [read(ranMetric, 10, 10), read(harmMetric, 0.5, 10)] }).state).toBe('hold');
    expect(computeLadderState({ ...base, entry: conditional, heldReason: 'no' }).state).toBe('held');
    expect(computeLadderState({ ...base, entry: conditional, lastMoveAt: now - DAY, afterMove: [read(harmMetric, 0.5, 10)] }).state).toBe('harmed');
    // The condition belongs to one step: the step before it is judged as ever.
    const earlier = entry({ rungs: { 'dev-agent-live': rung, fleet: { ...rung, openCondition: open } } });
    expect(computeLadderState({ ...base, entry: earlier, rung: 'dry-run', target: 'dev-agent-live' }).state).toBe('ready-to-advance');
  });
  it('collecting until D7 agrees under this contract', () => {
    expect(computeLadderState({ ...base, evaluations: [] }).state).toBe('collecting');
    expect(computeLadderState({ ...base, contractHash: 'new' }).state).toBe('collecting');
  });
  it('no-data when the ran metric has nothing; no-opportunity when rare', () => {
    const none = [read(ranMetric, 0, 0), read(harmMetric, 0, 0)];
    expect(computeLadderState({ ...base, readings: none }).state).toBe('no-data');
    expect(computeLadderState({ ...base, readings: none, entry: entry({ rare: true }) }).state).toBe('no-opportunity');
    // A failed read cannot tell silence from a problem, so it does not claim silence.
    expect(computeLadderState({ ...base, readings: [read(ranMetric, null, 0, { reason: 'read-failed' }), read(harmMetric, 0, 10)] }).state).toBe('collecting');
  });
  it('hold when a bar fails; collecting when samples are short or evidence absent', () => {
    expect(computeLadderState({ ...base, readings: [read(ranMetric, 10, 10), read(harmMetric, 0.5, 10)] }).state).toBe('hold');
    expect(computeLadderState({ ...base, readings: [read(ranMetric, 10, 10), read(harmMetric, 0, 2)] }).state).toBe('collecting');
    expect(computeLadderState({ ...base, readings: [read(ranMetric, 10, 10), read(harmMetric, null, 0, { reason: 'evidence-cut' })] }).state).toBe('collecting');
  });
  it('not-started when nothing runs it, whatever old evidence says', () => {
    expect(computeLadderState({ ...base, rung: 'dark' }).state).toBe('not-started');
  });
  it('at-final with no next rung', () => {
    expect(computeLadderState({ ...base, rung: 'fleet', target: null, readings: [] }).state).toBe('at-final');
  });
  it('precedence: retire, composed and held come first', () => {
    const retire = entry({ disposition: 'retire', retire: { reason: 'no consumer', ref: 'x' }, rungs: {} });
    expect(computeLadderState({ ...base, entry: retire }).state).toBe('retire-pending');
    expect(computeLadderState({ ...base, heldReason: 'operator said no' })).toMatchObject({ state: 'held', because: 'operator said no' });
  });
  describe('after a move', () => {
    const moved = { ...base, lastMoveAt: now - 5 * DAY };
    it('a failed harm bar of the crossed rung reads harmed, even at the final rung', () => {
      const r = computeLadderState({ ...moved, rung: 'fleet', target: null, readings: [], afterMove: [read(harmMetric, 0.5, 10)] });
      expect(r).toMatchObject({ state: 'harmed', because: 'harm' });
    });
    it('silence reads harmed after 3 days, not before, and never for a rare feature', () => {
      const silent = [read(ranMetric, 0, 0)];
      expect(computeLadderState({ ...moved, afterMove: silent })).toMatchObject({ state: 'harmed', because: 'silent-after-move' });
      expect(computeLadderState({ ...moved, afterMove: silent, lastMoveAt: now - DAY }).state).toBe('ready-to-advance');
      expect(computeLadderState({ ...moved, afterMove: silent, entry: entry({ rare: true }) }).state).toBe('ready-to-advance');
    });
    it('a failed read is not silence', () => {
      expect(computeLadderState({ ...moved, afterMove: [read(ranMetric, null, 0, { reason: 'read-failed' })] }).state).toBe('ready-to-advance');
    });
    it('the watch ends after 14 days', () => {
      expect(computeLadderState({ ...base, lastMoveAt: now - 15 * DAY, afterMove: [read(harmMetric, 0.5, 10)] }).state).toBe('ready-to-advance');
    });
  });
});

describe('dry-run the code knows about but the defaults do not', () => {
  it('reads a dry-run default and a differently named path', () => {
    const d = entry({ flag: { path: 'monitoring.x', dryRunDefault: true } });
    expect(deriveLadderRung(d, { developmentAgent: true }, {}).rung).toBe('dry-run');
    expect(deriveLadderRung(d, { developmentAgent: true, monitoring: { x: { dryRun: false } } }, {}).rung).toBe('dev-agent-live');
    // Shipped on, but the code keeps it in dry-run: that is not fleet.
    expect(deriveLadderRung(d, {}, { monitoring: { x: { enabled: true } } }).rung).not.toBe('fleet');
    const p = entry({ flag: { path: 'monitoring.x', dryRunPath: 'monitoring.xDryRun' } });
    expect(deriveLadderRung(p, { developmentAgent: true, monitoring: { xDryRun: true } }, {}).rung).toBe('dry-run');
    expect(deriveLadderRung(p, { developmentAgent: true, monitoring: { xDryRun: false } }, {}).rung).toBe('dev-agent-live');
  });
});

describe('activity alone cannot advance a feature that does the wrong thing', () => {
  const now = 100 * DAY;
  const read = (metric: LadderMetric, value: number | null, samples: number): MetricReading => ({ metric, value, samples, newestAt: null });
  const gradedWrong: LadderMetric = { id: 'graded-wrong-rate', role: 'quality', source: 'jsonl-log',
    ref: { file: 'logs/feature-evidence.jsonl', where: { featureId: 'monitoring.x', kind: 'outcome', outcome: 'wrong' }, of: { featureId: 'monitoring.x', kind: 'outcome' }, value: 'ratio', dedupe: 'gradesEventId' },
    direction: 'at-most', threshold: 0.05, minSamples: 5, windowDays: 30 };
  const devRung = { soakDays: 3, advance: { kind: 'config' as const, set: { 'monitoring.x.dryRun': false } }, metrics: [ranMetric, harmMetric, gradedWrong] };
  const e = entry({ flag: { path: 'monitoring.x', dryRunDefault: true }, rungs: { 'dev-agent-live': devRung, fleet: rung } });
  const ready = Array.from({ length: 33 }, (_, i) => ({ status: 'ready', dueSlotMs: now - i * DAY / 4, contractHash: 'h' }));
  const base = { entry: e, rung: 'dry-run' as const, target: 'dev-agent-live' as const, afterMove: [], evaluations: ready, contractHash: 'h', now, lastMoveAt: null, heldReason: null };

  it('passing ran + error-rate with every graded decision wrong holds, never ready-to-advance', () => {
    const r = computeLadderState({ ...base, readings: [read(ranMetric, 173, 173), read(harmMetric, 0, 173), read(gradedWrong, 1, 5)] });
    expect(r.state).toBe('hold');
    expect(r.metrics.find(m => m.id === 'graded-wrong-rate')?.pass).toBe(false);
  });
  it('too few grades keeps it collecting; enough right grades lets it advance', () => {
    expect(computeLadderState({ ...base, readings: [read(ranMetric, 173, 173), read(harmMetric, 0, 173), read(gradedWrong, 0, 4)] }).state).toBe('collecting');
    expect(computeLadderState({ ...base, readings: [read(ranMetric, 173, 173), read(harmMetric, 0, 173), read(gradedWrong, 0, 5)] }).state).toBe('ready-to-advance');
  });
});

describe('a feature the code switches on regardless of its setting', () => {
  const ref = 'PR #2788: on in code for every machine';
  it('reads as fleet whatever the config says, and so sits at its final rung', () => {
    const e = entry({ shippedOn: { ref } });
    expect(e.shippedOn).toEqual({ ref });
    expect(deriveLadderRung(e, { monitoring: { x: { enabled: false } } }, {})).toEqual({ rung: 'fleet', flagMissing: false });
    expect(nextRung(e, 'fleet')).toBeNull();
  });
  it('is only allowed on a default-on ladder with nothing left to start', () => {
    const bad = parse(raw({ shippedOn: {} }));
    expect(bad.ok === false && bad.reason).toContain('shippedOn');
    const pref = parse(raw({ shippedOn: { ref }, final: 'default-off-by-preference', rungs: { 'dev-agent-live': rung },
      preference: { decidedBy: 'operator', reason: 'r', decidedAt: '2026-11-03', ref: 'topic 1' } }));
    expect(pref.ok === false && pref.reason).toContain('shippedOn-needs-a-default-on-ladder');
    const start = parse(raw({ shippedOn: { ref }, start: { set: { 'monitoring.x.enabled': true } } }));
    expect(start.ok === false && start.reason).toContain('shippedOn-has-nothing-to-start');
  });
});

describe('the shipped registry (maturation review 2026-11-05)', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const text = fs.readFileSync(path.resolve(__dirname, '../../src/data/feature-ladders.json'), 'utf-8');
  const parsed = parseLadderRegistry(text);
  if (!parsed.ok) throw new Error(parsed.reason);
  const byId = (id: string) => parsed.registry.entries.find(x => x.id === id)!;

  for (const id of ['threadline.relayUnknownSenderTrust']) {
    it(`${id}: every rung carries a graded-wrong quality bar (at most 5%, at least 5 graded)`, () => {
      for (const r of Object.values(byId(id).rungs)) {
        const m = r!.metrics.find(x => x.id === 'graded-wrong-rate');
        expect(m).toMatchObject({ role: 'quality', direction: 'at-most', threshold: 0.05, minSamples: 5 });
        expect(m!.ref).toMatchObject({ where: { featureId: id, kind: 'outcome', outcome: 'wrong' }, of: { featureId: id, kind: 'outcome' }, value: 'ratio' });
      }
    });
  }
  it('monitoring.autonomousHeartbeat reads as fleet, not dark, with its setting absent', () => {
    const e = byId('monitoring.autonomousHeartbeat');
    expect(deriveLadderRung(e, {}, {}).rung).toBe('fleet');
  });
  it('shows recipient proof as shipped even before a local setting is saved', () => {
    const proof = byId('multiMachine.messageSessionGeneration');
    expect(deriveLadderRung(proof, {}, {})).toEqual({ rung: 'fleet', flagMissing: false });
  });
  it('threadline.requiredAck reads as fleet, because the code treats a missing setting as on', async () => {
    const { resolveRequiredAckEnabled } = await import('../../src/threadline/requiredAckService.js');
    expect(resolveRequiredAckEnabled(undefined, {})).toBe(true);
    const e = byId('threadline.requiredAck');
    expect(e.shippedOn!.ref).toContain('resolveRequiredAckEnabled');
    expect(deriveLadderRung(e, {}, {}).rung).toBe('fleet');
    expect(deriveLadderRung(e, { developmentAgent: true }, {}).rung).toBe('fleet');
    expect(nextRung(e, 'fleet')).toBeNull();
  });
});
