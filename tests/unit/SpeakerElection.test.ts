/**
 * WS3 one-voice gate (MULTI-MACHINE-SEAMLESSNESS-SPEC): SpeakerElection.
 *
 * The exactly-one-speaks invariant, both directions (spec test plan):
 *   ≤1 — a non-owner machine never speaks for an owned topic.
 *   ≥1 — "unknown owner" never produces pool-wide silence; the lease-holder
 *        (or the deterministic lowest-online-id tiebreak) always speaks —
 *        including under a flapping lease (bounded defer, then tiebreak).
 *
 * The invariant tests simulate EVERY machine in the pool running its own
 * election instance over the same replicated inputs and assert the speak-set
 * size is exactly 1 (or exactly the legacy/no-op expectations).
 */
import { describe, it, expect } from 'vitest';
import { SpeakerElection, type SpeakerElectionDeps } from '../../src/monitoring/SpeakerElection.js';

function pool(machines: string[], opts: {
  enabled?: boolean;
  owner?: string | null;
  leaseHolder?: string | null;
  leaseStable?: boolean;
  dwellMs?: number;
  now?: () => number;
} = {}) {
  return machines.map((self) => new SpeakerElection({
    enabled: () => opts.enabled ?? true,
    currentMachineId: self,
    poolMachineIds: () => machines,
    resolveTopicOwner: () => opts.owner ?? null,
    leaseHolderId: () => opts.leaseHolder ?? null,
    leaseStable: () => opts.leaseStable ?? true,
    dwellMs: opts.dwellMs ?? 60_000,
    now: opts.now,
  } satisfies SpeakerElectionDeps));
}

function speakSet(elections: SpeakerElection[], topicId = 7, stamped?: string | null) {
  return elections.map(e => e.decide(topicId, stamped)).filter(v => v.speak).length;
}

describe('SpeakerElection — exactly-one-speaks invariant', () => {
  it('owner known: exactly the owner speaks (≤1 and ≥1)', () => {
    const es = pool(['m_a', 'm_b', 'm_c'], { owner: 'm_b', leaseHolder: 'm_a' });
    const verdicts = es.map(e => e.decide(7));
    expect(verdicts.filter(v => v.speak).length).toBe(1);
    expect(verdicts[1].speak).toBe(true);
    expect(verdicts[1].reason).toBe('owner-self');
    expect(verdicts[0].reason).toBe('owner-other');
  });

  it('owner unknown, stable lease: exactly the lease-holder speaks', () => {
    const es = pool(['m_a', 'm_b'], { owner: null, leaseHolder: 'm_b' });
    const verdicts = es.map(e => e.decide(7));
    expect(verdicts.filter(v => v.speak).length).toBe(1);
    expect(verdicts[1].reason).toBe('lease-holder-fallback');
  });

  it('owner unknown, NO lease-holder: deterministic lowest-id tiebreak keeps ≥1 (never pool-wide silence)', () => {
    const es = pool(['m_b', 'm_a', 'm_c'], { owner: null, leaseHolder: null });
    expect(speakSet(es)).toBe(1);
    const a = es[1].decide(8);
    expect(a.speak).toBe(true);
    expect(a.reason).toBe('tiebreak-lowest-id');
  });

  it('owner unknown, lease-holder is OFFLINE (not in pool): tiebreak speaks instead of silence', () => {
    const es = pool(['m_a', 'm_b'], { owner: null, leaseHolder: 'm_dark' });
    expect(speakSet(es, 9)).toBe(1);
  });

  it('durable stamp fallback: the stamped owner speaks when live placement is empty', () => {
    const es = pool(['m_a', 'm_b'], { owner: null, leaseHolder: 'm_a' });
    const verdicts = es.map(e => e.decide(7, 'm_b'));
    expect(verdicts.filter(v => v.speak).length).toBe(1);
    expect(verdicts[1].reason).toBe('owner-stamp-self');
  });

  it('live placement BEATS a stale stamp (re-resolution at speak time)', () => {
    const es = pool(['m_a', 'm_b'], { owner: 'm_a', leaseHolder: 'm_b' });
    const verdicts = es.map(e => e.decide(7, 'm_b'));
    expect(verdicts[0].speak).toBe(true);
    expect(verdicts[0].reason).toBe('owner-self');
    expect(verdicts[1].speak).toBe(false);
  });
});

describe('SpeakerElection — lease-stability dwell', () => {
  it('flapping lease: defers (bounded) instead of deciding on a transient read', () => {
    let t = 1_000_000;
    const es = pool(['m_a', 'm_b'], { owner: null, leaseHolder: 'm_a', leaseStable: false, dwellMs: 10_000, now: () => t });
    const first = es[0].decide(7);
    expect(first.defer).toBe(true);
    expect(first.speak).toBe(false);
    expect(first.reason).toBe('lease-unstable-defer');
  });

  it('instability outliving the dwell bound falls to the tiebreak — fail toward speech, never unbounded silence', () => {
    let t = 1_000_000;
    const machines = ['m_a', 'm_b'];
    const es = pool(machines, { owner: null, leaseHolder: null, leaseStable: false, dwellMs: 10_000, now: () => t });
    es.forEach(e => e.decide(7)); // start the instability clocks
    t += 10_001;
    const verdicts = es.map(e => e.decide(7));
    expect(verdicts.filter(v => v.speak).length).toBe(1);
    expect(verdicts[0].reason).toBe('tiebreak-lowest-id');
  });

  it('a decisive verdict is HELD for the dwell window — a mid-flap owner flip cannot alternate the voice', () => {
    let t = 1_000_000;
    let owner: string | null = 'm_a';
    const e = new SpeakerElection({
      enabled: () => true,
      currentMachineId: 'm_a',
      poolMachineIds: () => ['m_a', 'm_b'],
      resolveTopicOwner: () => owner,
      leaseHolderId: () => 'm_b',
      leaseStable: () => true,
      dwellMs: 10_000,
      now: () => t,
    });
    expect(e.decide(7).speak).toBe(true);
    owner = 'm_b'; // flap within the dwell window
    t += 5_000;
    const held = e.decide(7);
    expect(held.speak).toBe(true); // identity held
    expect(held.reason).toBe('dwell-hold');
    t += 6_000; // dwell expired → re-elect on current state
    expect(e.decide(7).speak).toBe(false);
  });
});

describe('SpeakerElection — legacy / no-op guards (spec invariant 6)', () => {
  it('flag off: every machine speaks (exact legacy behavior, election machinery not entered)', () => {
    const es = pool(['m_a', 'm_b'], { enabled: false, owner: 'm_b' });
    const verdicts = es.map(e => e.decide(7));
    expect(verdicts.every(v => v.speak && v.reason === 'legacy-disabled')).toBe(true);
  });

  it('no machine id: speaks (legacy)', () => {
    const e = new SpeakerElection({
      enabled: () => true,
      poolMachineIds: () => ['m_a', 'm_b'],
      resolveTopicOwner: () => 'm_b',
      leaseHolderId: () => 'm_a',
      leaseStable: () => true,
    });
    expect(e.decide(7)).toMatchObject({ speak: true, reason: 'legacy-no-machine-id' });
  });

  it('single-machine pool: speaks, strict no-op', () => {
    const es = pool(['m_a'], { owner: null, leaseHolder: null });
    expect(es[0].decide(7)).toMatchObject({ speak: true, reason: 'single-machine' });
  });

  it('observability hook reports a verdict and can never gate (throwing hook is swallowed)', () => {
    const seen: string[] = [];
    const e = new SpeakerElection({
      enabled: () => true,
      currentMachineId: 'm_a',
      poolMachineIds: () => ['m_a', 'm_b'],
      resolveTopicOwner: () => 'm_a',
      leaseHolderId: () => 'm_a',
      leaseStable: () => true,
      onVerdict: (_t, v) => { seen.push(v.reason); throw new Error('boom'); },
    });
    expect(e.decide(7).speak).toBe(true);
    expect(seen).toEqual(['owner-self']);
  });

  it('observability hook reports a topic once, and again only when its verdict changes', () => {
    const seen: string[] = [];
    let t = 1_000_000;
    let owner = 'm_a';
    let failing = false;
    const e = new SpeakerElection({
      enabled: () => true,
      currentMachineId: 'm_a',
      poolMachineIds: () => ['m_a', 'm_b'],
      resolveTopicOwner: () => owner,
      leaseHolderId: () => 'm_a',
      leaseStable: () => true,
      dwellMs: 60_000,
      now: () => t,
      onVerdict: (topicId, v) => { if (failing) throw new Error('log failed'); seen.push(`${topicId}:${v.speak}:${v.reason}`); },
    });
    // Two dwell windows with the same owner: decided, held, decided again, held again.
    expect([e.decide(7), e.decide(7)].map(v => v.reason)).toEqual(['owner-self', 'dwell-hold']);
    t += 61_000;
    expect([e.decide(7), e.decide(7)].map(v => v.reason)).toEqual(['owner-self', 'dwell-hold']);
    expect(seen).toEqual(['7:true:owner-self']);
    // Another topic has its own line.
    e.decide(8);
    // A change whose report failed is reported at the next decision; the change back is reported too.
    owner = 'm_b'; t += 61_000; failing = true;
    expect(e.decide(7).speak).toBe(false);
    failing = false; t += 61_000;
    expect([e.decide(7), e.decide(7)].map(v => v.speak)).toEqual([false, false]);
    owner = 'm_a'; t += 61_000;
    expect(e.decide(7).speak).toBe(true);
    expect(seen).toEqual(['7:true:owner-self', '8:true:owner-self', '7:false:owner-other', '7:true:owner-self']);
  });
});

// ─── Owner-liveness (speaker-election-owner-liveness Layer 1) ────────────────
function livenessPool(machines: string[], opts: {
  owner?: string | null;
  stamp?: string | null;
  onlinePool?: string[];        // the ONLINE set (default = all machines)
  leaseHolder?: string | null;
  enforce?: boolean;            // ownerLivenessEnforce (default false = observe-only)
  now?: () => number;
}) {
  const observations: Array<{ topicId: number; owner: string; self: string; rule: 1 | 2 }> = [];
  const online = opts.onlinePool ?? machines;
  const elections = machines.map((self) => new SpeakerElection({
    enabled: () => true,
    currentMachineId: self,
    poolMachineIds: () => online,
    resolveTopicOwner: () => opts.owner ?? null,
    leaseHolderId: () => opts.leaseHolder ?? null,
    leaseStable: () => true,
    dwellMs: 60_000,
    ownerLivenessEnforce: () => opts.enforce ?? false,
    onOwnerLivenessObservation: (o) => observations.push({ topicId: o.topicId, owner: o.owner, self: o.self, rule: o.rule }),
    now: opts.now,
  } satisfies SpeakerElectionDeps));
  return { elections, observations };
}

/** Run `checks` election rounds 61 s apart (past the 60 s dwell hold); returns the last round's verdicts. */
function rounds(elections: SpeakerElection[], clock: { t: number }, checks: number, stamped?: string) {
  let last = elections.map(e => e.decide(7, stamped));
  for (let i = 1; i < checks; i++) {
    clock.t += 61_000;
    last = elections.map(e => e.decide(7, stamped));
  }
  return last;
}

describe('SpeakerElection — owner-liveness (dark owner must not silently hold the voice)', () => {
  it('OBSERVE-ONLY (default): a DARK placement owner still wins (verdict unchanged) but is RECORDED', () => {
    // owner m_dark is NOT in the online pool [m_a, m_b]
    const { elections, observations } = livenessPool(['m_a', 'm_b'], { owner: 'm_dark', onlinePool: ['m_a', 'm_b'], enforce: false });
    const verdicts = elections.map(e => e.decide(7));
    // unchanged behavior: both defer to the (dark) owner → owner-other, nobody speaks (today's bug, preserved while dark)
    expect(verdicts.every(v => !v.speak)).toBe(true);
    expect(verdicts.every(v => v.reason === 'owner-other')).toBe(true);
    // but the would-fall-through was measured on BOTH machines
    expect(observations.length).toBe(2);
    expect(observations.every(o => o.owner === 'm_dark' && o.rule === 1)).toBe(true);
  });

  it('ENFORCE: a SUSTAINED-dark placement owner falls through → exactly one online machine speaks (both invariant halves)', () => {
    const clock = { t: 1_000_000 };
    const { elections } = livenessPool(['m_a', 'm_b'], { owner: 'm_dark', onlinePool: ['m_a', 'm_b'], leaseHolder: null, enforce: true, now: () => clock.t });
    const verdicts = rounds(elections, clock, 3);
    expect(verdicts.filter(v => v.speak).length).toBe(1); // ≥1 and ≤1
  });

  it('ENFORCE (ACT-1196): one or two dark checks hold the voice with the owner; a live check resets the streak', () => {
    const clock = { t: 1_000_000 };
    let online = ['m_a', 'm_b'];
    const elections = ['m_a', 'm_b'].map((self) => new SpeakerElection({
      enabled: () => true,
      currentMachineId: self,
      poolMachineIds: () => online,
      resolveTopicOwner: () => 'm_o',
      leaseHolderId: () => null,
      leaseStable: () => true,
      dwellMs: 60_000,
      ownerLivenessEnforce: () => true,
      now: () => clock.t,
    } satisfies SpeakerElectionDeps));
    // Two dark checks: nobody but the owner may speak (no double reply on a transient miss).
    expect(rounds(elections, clock, 2).filter(v => v.speak).length).toBe(0);
    // The owner reappears: back to owner-other on both, and the streak resets.
    online = ['m_a', 'm_b', 'm_o'];
    clock.t += 61_000;
    expect(elections.map(e => e.decide(7)).every(v => v.reason === 'owner-other')).toBe(true);
    // Dark again: two more checks still hold (the count restarted).
    online = ['m_a', 'm_b'];
    clock.t += 61_000;
    expect(rounds(elections, clock, 2).filter(v => v.speak).length).toBe(0);
    // Third consecutive dark check: falls through, exactly one speaks.
    clock.t += 61_000;
    expect(elections.map(e => e.decide(7)).filter(v => v.speak).length).toBe(1);
  });

  for (const mode of ['placement', 'stamp'] as const) {
    it(`ENFORCE (${mode}): a live reading during a dwell hold still resets the dark streak (no second speaker after it)`, () => {
      // Machine Stewardship's timeline: dwell 60 s; m_a sees the owner m_o dark at 0 s and 61 s,
      // live at 90 s (inside the hold of the 61 s verdict), then dark once at 122 s. That single
      // dark check after a live reading must not count as the third miss.
      const clock = { t: 1_000_000 };
      let online = ['m_a', 'm_b'];
      const a = new SpeakerElection({
        enabled: () => true,
        currentMachineId: 'm_a',
        poolMachineIds: () => online,
        resolveTopicOwner: () => (mode === 'placement' ? 'm_o' : null),
        leaseHolderId: () => 'm_a',
        leaseStable: () => true,
        dwellMs: 60_000,
        ownerLivenessEnforce: () => true,
        now: () => clock.t,
      } satisfies SpeakerElectionDeps);
      const stamped = mode === 'stamp' ? 'm_o' : undefined;
      const t0 = clock.t;
      expect(a.decide(7, stamped).speak).toBe(false);
      clock.t = t0 + 61_000;
      expect(a.decide(7, stamped).speak).toBe(false);
      online = ['m_a', 'm_b', 'm_o'];
      clock.t = t0 + 90_000;
      expect(a.decide(7, stamped).reason).toBe('dwell-hold');
      online = ['m_a', 'm_b'];
      clock.t = t0 + 122_000;
      expect(a.decide(7, stamped).speak).toBe(false);
    });
  }

  it('F2: owner === self is NEVER dropped even if self is momentarily absent from its own pool view', () => {
    // self m_a is the owner but NOT in its own online snapshot [m_b, m_c] (≥2 so the
    // single-machine early-guard does not fire) — must still speak owner-self.
    const { elections } = livenessPool(['m_a', 'm_b', 'm_c'], { owner: 'm_a', onlinePool: ['m_b', 'm_c'], enforce: true });
    const aVerdict = elections[0].decide(7); // m_a
    expect(aVerdict.speak).toBe(true);
    expect(aVerdict.reason).toBe('owner-self');
  });

  it('ENFORCE: a SUSTAINED-dark stamp owner (rule 2) falls through → exactly one speaks', () => {
    const clock = { t: 1_000_000 };
    const { elections } = livenessPool(['m_a', 'm_b'], { owner: null, stamp: 'm_dark', onlinePool: ['m_a', 'm_b'], leaseHolder: null, enforce: true, now: () => clock.t });
    const verdicts = rounds(elections, clock, 3, 'm_dark');
    expect(verdicts.filter(v => v.speak).length).toBe(1);
  });

  it('an ONLINE owner is unaffected (no observation, normal owner-self/owner-other)', () => {
    const { elections, observations } = livenessPool(['m_a', 'm_b'], { owner: 'm_a', onlinePool: ['m_a', 'm_b'], enforce: true });
    const verdicts = elections.map(e => e.decide(7));
    expect(verdicts.filter(v => v.speak).length).toBe(1);
    expect(observations.length).toBe(0); // online owner → no dark observation
  });
});
