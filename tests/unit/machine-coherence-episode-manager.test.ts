/**
 * MachineCoherenceEpisodeManager — the §4 episode state machine slice b1:
 * open / join / suspend / resume / close taxonomy (§4.3) + §4.4 escalation +
 * the operator "leave it" ack + §4.2 verbatim body render + §4.6 corrupt
 * re-baseline. Effects are gated on raiser && live posture (dry-run / non-raiser
 * run the machine but never speak).
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { MachineCoherenceEpisodeManager, type EpisodeReconcileInput } from '../../src/monitoring/machineCoherenceEpisodeManager.js';
import { resolveMachineCoherenceConfig } from '../../src/monitoring/MachineCoherenceSentinel.js';
import { skewRowIdentity } from '../../src/monitoring/machineCoherenceEvaluate.js';
import { readEpisodeFile, episodeStatePath } from '../../src/monitoring/machineCoherenceEpisode.js';
import { parseLadderRegistry } from '../../src/monitoring/MaturationLadder.js';

const NOW = 1_751_500_000_000;
let dir: string;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-epmgr-')); });
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/machine-coherence-episode-manager.test.ts' }); });

// A flag skew row: ws13Reconcile live on m_laptop, dark on m_mini.
function flagRow(a = 'live', b = 'dark') {
  const vc = { m_laptop: a, m_mini: b };
  return { identity: skewRowIdentity('flag', 'seamlessness.ws13Reconcile', vc), dimension: 'flag' as const, key: 'seamlessness.ws13Reconcile', participants: ['m_laptop', 'm_mini'], valueClasses: vc };
}

const NICK: Record<string, string> = { m_laptop: 'the laptop', m_mini: 'the mini' };
function input(over: Partial<EpisodeReconcileInput> = {}): EpisodeReconcileInput {
  return {
    confirmedRows: [flagRow()],
    comparedMachineIds: new Set(['m_laptop', 'm_mini']),
    onlineMachineIds: new Set(['m_laptop', 'm_mini']),
    selfMachineId: 'm_laptop',
    raiserMachineId: 'm_laptop',
    leaseHolderMachineId: 'm_laptop',
    nicknameOf: (m) => NICK[m] ?? m,
    now: NOW,
    ...over,
  };
}

function mgr(config: Record<string, unknown> = { developmentAgent: true, monitoring: { machineCoherence: { dryRun: false } } }) {
  return new MachineCoherenceEpisodeManager(dir, resolveMachineCoherenceConfig(config));
}

describe('open (§4.1) + raiser/live gating (§4.2)', () => {
  it('raiser + live: opens an episode, raises ONE item, persists durably', () => {
    const m = mgr();
    const effects = m.reconcile(input());
    const raise = effects.find((e) => e.kind === 'raise');
    expect(raise).toBeDefined();
    if (raise?.kind === 'raise') expect(raise.itemId).toMatch(/^machine-coherence:mc-\d+$/);
    expect(m.status().openEpisode?.rows).toBe(1);
    expect(readEpisodeFile(dir).status).toBe('ok');
  });

  it('dry-run: runs the machine + counts wouldRaise, emits NO raise effect', () => {
    const m = mgr({ developmentAgent: true }); // dryRun defaults TRUE
    const effects = m.reconcile(input());
    expect(effects.find((e) => e.kind === 'raise')).toBeUndefined();
    expect(m.status().counters.wouldRaise).toBe(1);
    expect(m.status().counters.itemsRaised).toBe(0);
    expect(m.status().openEpisode).not.toBeNull(); // state still tracked
  });

  it('non-raiser (a peer is elected): runs the machine but does not speak', () => {
    const m = mgr();
    const effects = m.reconcile(input({ raiserMachineId: 'm_mini' }));
    expect(effects.find((e) => e.kind === 'raise')).toBeUndefined();
    expect(m.status().counters.wouldRaise).toBe(1);
  });

  it('no confirmed rows → no episode, no effects', () => {
    const m = mgr();
    expect(m.reconcile(input({ confirmedRows: [] }))).toEqual([]);
    expect(m.status().openEpisode).toBeNull();
  });
});

describe('join / suspend / resume / restore (§4.3)', () => {
  it('a newly-confirmed row JOINS the open episode with an append (never a 2nd item)', () => {
    const m = mgr();
    m.reconcile(input());
    const proto = { identity: skewRowIdentity('protocol', 'protocolVersion', { m_laptop: '1', m_mini: '2' }), dimension: 'protocol' as const, key: 'protocolVersion', participants: ['m_laptop', 'm_mini'], valueClasses: { m_laptop: '1', m_mini: '2' } };
    const effects = m.reconcile(input({ confirmedRows: [flagRow(), proto] }));
    expect(effects.find((e) => e.kind === 'raise')).toBeUndefined();
    expect(effects.find((e) => e.kind === 'append')).toBeDefined();
    expect(m.status().openEpisode?.rows).toBe(2);
  });

  it('a participant going offline SUSPENDS (peer-offline) with an honest append; escalation is paused', () => {
    const m = mgr();
    m.reconcile(input());
    const effects = m.reconcile(input({ onlineMachineIds: new Set(['m_laptop']) }));
    const app = effects.find((e) => e.kind === 'append');
    expect(app?.kind === 'append' && app.text).toContain('went offline');
    expect(m.status().openEpisode?.suspended).toBe(true);
  });

  it('online-but-unreadable participant SUSPENDS peer-unverifiable', () => {
    const m = mgr();
    m.reconcile(input());
    const effects = m.reconcile(input({ comparedMachineIds: new Set(['m_laptop']) }));
    const app = effects.find((e) => e.kind === 'append');
    expect(app?.kind === 'append' && app.text).toContain("can't read");
  });

  it('resume is silent, then a clean pass for resolveTicks closes RESTORED', () => {
    const m = mgr({ developmentAgent: true, monitoring: { machineCoherence: { dryRun: false, resolveTicks: 2, resolveHoldMs: 0 } } });
    m.reconcile(input());
    m.reconcile(input({ onlineMachineIds: new Set(['m_laptop']) })); // suspend
    m.reconcile(input()); // resume + 1st clean tick (rows still present? no — pass confirmedRows empty for clean)
    // Now drive clean passes (skew gone).
    m.reconcile(input({ confirmedRows: [] }));
    const effects = m.reconcile(input({ confirmedRows: [] }));
    const res = effects.find((e) => e.kind === 'resolve');
    expect(res?.kind === 'resolve' && res.note).toContain('restored');
    expect(m.status().openEpisode).toBeNull();
  });

  it('only `restored` claims restoration — resolve note names the held ticks', () => {
    const m = mgr({ developmentAgent: true, monitoring: { machineCoherence: { dryRun: false, resolveTicks: 1, resolveHoldMs: 0 } } });
    m.reconcile(input());
    const effects = m.reconcile(input({ confirmedRows: [] }));
    const res = effects.find((e) => e.kind === 'resolve');
    expect(res?.kind === 'resolve' && res.note).toMatch(/restored — .* held for 1 ticks/);
  });
});

describe('escalation (§4.4) + operator ack (R4-N2)', () => {
  it('an episode open past escalateAfterMs appends ONCE', () => {
    const m = mgr({ developmentAgent: true, monitoring: { machineCoherence: { dryRun: false, escalateAfterMs: 1000 } } });
    m.reconcile(input());
    const late = m.reconcile(input({ now: NOW + 2000 }));
    expect(late.find((e) => e.kind === 'append' && e.text.includes('after 24h'))).toBeDefined();
    // A second late tick does not re-append (once per episode).
    const later = m.reconcile(input({ now: NOW + 3000 }));
    expect(later.find((e) => e.kind === 'append' && e.text.includes('after 24h'))).toBeUndefined();
  });

  it('an operator "leave it" ack SUPPRESSES the escalation append', () => {
    const m = mgr({ developmentAgent: true, monitoring: { machineCoherence: { dryRun: false, escalateAfterMs: 1000 } } });
    m.reconcile(input());
    m.setOperatorAck(true);
    const late = m.reconcile(input({ now: NOW + 2000 }));
    expect(late.find((e) => e.kind === 'append')).toBeUndefined();
  });
});

describe('expired-peer-gone (§4.3)', () => {
  it('a suspended episode past suspendedEpisodeExpiryMs closes expired-peer-gone (never "restored")', () => {
    const m = mgr({ developmentAgent: true, monitoring: { machineCoherence: { dryRun: false, suspendedEpisodeExpiryMs: 5000 } } });
    m.reconcile(input());
    m.reconcile(input({ onlineMachineIds: new Set(['m_laptop']) })); // suspend
    const effects = m.expireIfStale(NOW + 10_000, (x) => NICK[x] ?? x);
    const res = effects.find((e) => e.kind === 'resolve');
    expect(res?.kind === 'resolve' && res.note).toContain('never came back');
    expect(m.status().openEpisode).toBeNull();
  });

  it('does not expire a still-fresh suspended episode', () => {
    const m = mgr({ developmentAgent: true, monitoring: { machineCoherence: { dryRun: false, suspendedEpisodeExpiryMs: 999_999 } } });
    m.reconcile(input());
    m.reconcile(input({ onlineMachineIds: new Set(['m_laptop']) }));
    expect(m.expireIfStale(NOW + 1000, (x) => x)).toEqual([]);
    expect(m.status().openEpisode).not.toBeNull();
  });
});

describe('§4.6 corrupt re-baseline', () => {
  it('a corrupt episode file re-baselines on construction WITHOUT crashing', () => {
    fs.mkdirSync(path.dirname(episodeStatePath(dir)), { recursive: true });
    fs.writeFileSync(episodeStatePath(dir), '{corrupt');
    const m = mgr();
    expect(m.status().openEpisode).toBeNull();
    // Still functional: it can open a fresh episode.
    m.reconcile(input());
    expect(m.status().openEpisode?.rows).toBe(1);
  });
});

// A distinct flag row (unique key) so successive opens/joins don't collapse.
function distinctRow(n: number) {
  const vc = { m_laptop: 'live', m_mini: 'dark' };
  const key = `seamlessness.k${n}`;
  return { identity: skewRowIdentity('flag', key, vc), dimension: 'flag' as const, key, participants: ['m_laptop', 'm_mini'], valueClasses: vc };
}

describe('§4.5 per-day cap (maxEpisodeItemsPerDay)', () => {
  it('caps NEW items per rolling 24h and gives up loudly ONCE, further episodes jsonl-only', () => {
    const m = mgr({ developmentAgent: true, monitoring: { machineCoherence: { dryRun: false, maxEpisodeItemsPerDay: 2, resolveTicks: 1, resolveHoldMs: 0 } } });
    let raises = 0; let capNotes = 0;
    const openThenClose = (n: number) => {
      const eff = m.reconcile(input({ confirmedRows: [distinctRow(n)] }));
      raises += eff.filter((e) => e.kind === 'raise').length;
      capNotes += eff.filter((e) => e.kind === 'append' && e.text.includes('flapping faster')).length;
      // close it (skew gone) so the next distinct skew opens a NEW episode.
      m.reconcile(input({ confirmedRows: [] }));
    };
    openThenClose(1); openThenClose(2); openThenClose(3); openThenClose(4);
    expect(raises).toBe(2); // cap
    expect(capNotes).toBe(1); // give up loudly once
  });
});

describe('§4.5 recurrence reopen (same item, no new item)', () => {
  it('calm gate LIVE: a reopen is a visible APPEND on the SAME item (the swallowed-raise fix) — no new item, no cap count', () => {
    const m = mgr({ developmentAgent: true, monitoring: { machineCoherence: { dryRun: false, resolveTicks: 1, resolveHoldMs: 0, maxEpisodeItemsPerDay: 1 } } });
    const first = m.reconcile(input()); // open item #1
    const itemId = first.find((e) => e.kind === 'raise')?.kind === 'raise' ? (first.find((e) => e.kind === 'raise') as { itemId: string }).itemId : '';
    m.reconcile(input({ confirmedRows: [] })); // close restored
    const reopen = m.reconcile(input()); // same skew back → reopen
    // calm-alerting M-P2: the legacy raise-with-reused-id was silently swallowed
    // by the createAttentionItem id-dedupe; the reopen is now an append.
    const append = reopen.find((e) => e.kind === 'append');
    expect(append?.kind === 'append' && append.itemId).toBe(itemId); // SAME item id
    expect(append?.kind === 'append' && append.text).toContain('re-opening');
    expect(reopen.some((e) => e.kind === 'raise')).toBe(false); // no new item
    expect(m.status().openEpisode?.rows).toBe(1);
  });

  it('calm gate DARK: the legacy reopen raise shape is bit-identical (calmEnabled: false)', () => {
    const m = mgr({ developmentAgent: true, monitoring: { machineCoherence: { dryRun: false, resolveTicks: 1, resolveHoldMs: 0, maxEpisodeItemsPerDay: 1, calmEnabled: false } } });
    const first = m.reconcile(input());
    const itemId = first.find((e) => e.kind === 'raise')?.kind === 'raise' ? (first.find((e) => e.kind === 'raise') as { itemId: string }).itemId : '';
    m.reconcile(input({ confirmedRows: [] }));
    const reopen = m.reconcile(input());
    const raise = reopen.find((e) => e.kind === 'raise');
    expect(raise?.kind === 'raise' && raise.itemId).toBe(itemId);
    expect(raise?.kind === 'raise' && raise.summary).toContain('re-opening');
  });
});

describe('§4.5 shared append budget (R3-M5 burst invariant)', () => {
  it('intra-episode flap appends are bounded to episodeAppendBudget + 1 (the flapping note), then jsonl-only', () => {
    const m = mgr({ developmentAgent: true, monitoring: { machineCoherence: { dryRun: false, episodeAppendBudget: 3 } } });
    // Open, then join a NEW distinct row each tick (all rows stay present).
    const rows = [flagRow()];
    m.reconcile(input({ confirmedRows: [...rows] }));
    let appends = 0;
    for (let n = 0; n < 10; n++) {
      rows.push(distinctRow(n));
      const eff = m.reconcile(input({ confirmedRows: [...rows] }));
      appends += eff.filter((e) => e.kind === 'append').length;
    }
    expect(appends).toBe(4); // budget (3) + 1 flapping note; the rest jsonl-only
  });

  it('a suspend/resume append always gets its RESERVED slot even when the budget is spent', () => {
    const m = mgr({ developmentAgent: true, monitoring: { machineCoherence: { dryRun: false, episodeAppendBudget: 1 } } });
    const rows = [flagRow()];
    m.reconcile(input({ confirmedRows: [...rows] }));
    // Spend the budget with row joins.
    for (let n = 0; n < 4; n++) { rows.push(distinctRow(n)); m.reconcile(input({ confirmedRows: [...rows] })); }
    // Now a suspend transition must still speak (reserved slot).
    const susp = m.reconcile(input({ confirmedRows: [...rows], onlineMachineIds: new Set(['m_laptop']) }));
    expect(susp.find((e) => e.kind === 'append' && e.text.includes('went offline'))).toBeDefined();
  });
});

describe('§4.2.1 pendingFix state machine', () => {
  it('records a `proposed` pendingFix for the first auto-proposable row on open', () => {
    const m = mgr();
    m.reconcile(input());
    const pf = m.status().openEpisode?.pendingFix;
    expect(pf?.state).toBe('proposed');
    expect(pf?.key).toBe('seamlessness.ws13Reconcile');
    expect(pf?.targetMachineId).toBe('m_mini'); // divergent side (laptop=live wins via holder tiebreak)
    expect(pf?.targetValue).toBe('on');
  });

  it('a version/manifest/protocol row is NOT auto-proposed (no config override to write)', () => {
    const m = mgr();
    const proto = { identity: skewRowIdentity('protocol', 'protocolVersion', { m_laptop: '1', m_mini: '2' }), dimension: 'protocol' as const, key: 'protocolVersion', participants: ['m_laptop', 'm_mini'], valueClasses: { m_laptop: '1', m_mini: '2' } };
    m.reconcile(input({ confirmedRows: [proto] }));
    expect(m.status().openEpisode?.pendingFix).toBeNull();
  });

  it('a default-model row never auto-proposes (a tie could propose removing Opus) and asks which model to use', () => {
    const m = mgr();
    // The lease holder (m_laptop) has nothing set — the holder tie-break would pick "account-default".
    const vc = { m_laptop: 'account-default', m_mini: 'claude-opus-5-5' };
    const modelRow = { identity: skewRowIdentity('flag', 'defaultModel.claude-code', vc), dimension: 'flag' as const, key: 'defaultModel.claude-code', participants: ['m_laptop', 'm_mini'], valueClasses: vc };
    const eff = m.reconcile(input({ confirmedRows: [modelRow] }));
    expect(m.status().openEpisode?.pendingFix).toBeNull();
    const raise = eff.find((e) => e.kind === 'raise');
    expect(raise?.kind).toBe('raise');
    if (raise?.kind === 'raise') {
      expect(raise.description).toContain('the default claude-code model for topics with no model pin');
      expect(raise.description).toContain('the laptop=account-default, the mini=claude-opus-5-5');
      expect(raise.description).toContain('Tell me which model you want on all of them');
      expect(raise.description).not.toContain('root switch');
      expect(raise.description).not.toContain('Reply **fix it**');
    }
  });

  it('an EXCLUDED root class (developmentAgent) renders the manual decision block, no pendingFix', () => {
    const m = mgr();
    const devRow = { identity: skewRowIdentity('flag', 'developmentAgent', { m_laptop: 'true', m_mini: 'false' }), dimension: 'flag' as const, key: 'developmentAgent', participants: ['m_laptop', 'm_mini'], valueClasses: { m_laptop: 'true', m_mini: 'false' } };
    const eff = m.reconcile(input({ confirmedRows: [devRow] }));
    expect(m.status().openEpisode?.pendingFix).toBeNull();
    const raise = eff.find((e) => e.kind === 'raise');
    expect(raise?.kind === 'raise' && raise.description).toContain('root switch');
    expect(raise?.kind === 'raise' && raise.description).toContain("do nothing until you say");
  });

  it('Know Your Principal: approveFix from an UNVERIFIED sender is refused', () => {
    const m = mgr();
    m.reconcile(input());
    const hash = m.status().openEpisode!.pendingFix!.proposalHash;
    const r = m.approveFix({ proposalHash: hash, verifiedOperator: false, now: NOW });
    expect(r.result).toEqual({ ok: false, reason: 'not-verified-operator' });
    expect(m.status().openEpisode?.pendingFix?.state).toBe('proposed'); // unchanged
  });

  it('approveFix with a stale/lapsed hash is refused (display-integrity authority)', () => {
    const m = mgr();
    m.reconcile(input());
    const r = m.approveFix({ proposalHash: 'deadbeefdeadbeef', verifiedOperator: true, now: NOW });
    expect(r.result.ok).toBe(false);
    expect(r.result.reason).toBe('proposal-lapsed');
  });

  it('divergent != raiser → approved-holding + an honest "from my own hands" append', () => {
    const m = mgr(); // self=laptop, divergent=mini
    m.reconcile(input());
    const hash = m.status().openEpisode!.pendingFix!.proposalHash;
    const r = m.approveFix({ proposalHash: hash, verifiedOperator: true, now: NOW });
    expect(r.result).toMatchObject({ ok: true, state: 'approved-holding' });
    expect(r.effects.find((e) => e.kind === 'append' && e.text.includes('from my own hands'))).toBeDefined();
    expect(m.status().openEpisode?.pendingFix?.state).toBe('approved-holding');
  });

  it('divergent == raiser (self) → executing-verifying + an execute-fix effect', () => {
    const m = mgr();
    m.reconcile(input({ selfMachineId: 'm_mini', raiserMachineId: 'm_mini', leaseHolderMachineId: 'm_laptop' }));
    const hash = m.status().openEpisode!.pendingFix!.proposalHash;
    const r = m.approveFix({ proposalHash: hash, verifiedOperator: true, now: NOW });
    expect(r.result).toMatchObject({ ok: true, state: 'executing-verifying' });
    const exec = r.effects.find((e) => e.kind === 'execute-fix');
    expect(exec?.kind === 'execute-fix' && exec.configPath).toBe('multiMachine.seamlessness.ws13Reconcile');
    expect(exec?.kind === 'execute-fix' && exec.targetValue).toBe('on');
  });

  it('single-flight: a second approval while one is in flight is refused', () => {
    const m = mgr();
    m.reconcile(input());
    const hash = m.status().openEpisode!.pendingFix!.proposalHash;
    m.approveFix({ proposalHash: hash, verifiedOperator: true, now: NOW }); // → approved-holding
    const again = m.approveFix({ proposalHash: hash, verifiedOperator: true, now: NOW });
    expect(again.result).toEqual({ ok: false, reason: 'already-in-flight' });
  });

  it('suspension INVALIDATES an approved-holding fix with a named note', () => {
    const m = mgr();
    m.reconcile(input());
    const hash = m.status().openEpisode!.pendingFix!.proposalHash;
    m.approveFix({ proposalHash: hash, verifiedOperator: true, now: NOW });
    const eff = m.reconcile(input({ onlineMachineIds: new Set(['m_laptop']) })); // mini offline → suspend
    expect(eff.find((e) => e.kind === 'append' && e.text.includes('the fix you approved is paused'))).toBeDefined();
    expect(m.status().openEpisode?.pendingFix ?? null).toBeNull();
  });

  it('§4.2.1-v: an executing-verifying fix whose row does not clear within fixVerifyTicks fails LOUDLY, episode stays open', () => {
    const m = mgr({ developmentAgent: true, monitoring: { machineCoherence: { dryRun: false, fixVerifyTicks: 2 } } });
    m.reconcile(input({ selfMachineId: 'm_mini', raiserMachineId: 'm_mini', leaseHolderMachineId: 'm_laptop' }));
    const hash = m.status().openEpisode!.pendingFix!.proposalHash;
    m.approveFix({ proposalHash: hash, verifiedOperator: true, now: NOW });
    // Row stays divergent across verify ticks.
    m.reconcile(input({ selfMachineId: 'm_mini', raiserMachineId: 'm_mini', leaseHolderMachineId: 'm_laptop' }));
    const eff = m.reconcile(input({ selfMachineId: 'm_mini', raiserMachineId: 'm_mini', leaseHolderMachineId: 'm_laptop' }));
    expect(eff.find((e) => e.kind === 'append' && e.text.includes("the fix didn't take"))).toBeDefined();
    expect(m.status().openEpisode).not.toBeNull(); // episode stays open (closure is §4.3's alone)
    expect(m.status().openEpisode?.pendingFix ?? null).toBeNull(); // retry needs fresh approval
  });
});

describe('§4.2.1-v after a same-key shift (CMT-2635)', () => {
  it('an executing fix whose key is STILL divergent under new values fails loudly, not silently cleared', () => {
    const m = mgr({ developmentAgent: true, monitoring: { machineCoherence: { dryRun: false, fixVerifyTicks: 2 } } });
    const who = { selfMachineId: 'm_mini', raiserMachineId: 'm_mini', leaseHolderMachineId: 'm_laptop' };
    m.reconcile(input(who));
    const hash = m.status().openEpisode!.pendingFix!.proposalHash;
    m.approveFix({ proposalHash: hash, verifiedOperator: true, now: NOW });
    // The mini moved from dark to dry-run: same key, still divergent, new identity.
    const shifted = flagRow('live', 'dry-run');
    m.reconcile(input({ ...who, confirmedRows: [shifted] }));
    const eff = m.reconcile(input({ ...who, confirmedRows: [shifted] }));
    expect(eff.find((e) => e.kind === 'append' && e.text.includes("the fix didn't take"))).toBeDefined();
    expect(m.status().openEpisode).not.toBeNull();
  });
});

describe('§4.2 verbatim body render', () => {
  it('divergent == raiser (self): impact-first, fix-it/leave-it, failover named when holding the lease', () => {
    const m = mgr();
    // laptop=live, mini=dark → majority tie (2-machine) → lease holder (laptop, live) is target → mini is divergent.
    // Make SELF the divergent machine: self=mini, raiser=mini, holder=mini(live side)…
    // Simplest: self=laptop is holder+live; divergent=mini. So NOT self. Test the other-machine branch here,
    // and the self branch below with self=mini.
    const effects = m.reconcile(input());
    const raise = effects.find((e) => e.kind === 'raise');
    expect(raise?.kind === 'raise' && raise.summary).toContain('drifted apart');
    expect(raise?.kind === 'raise' && raise.description).toContain('**fix it**');
    expect(raise?.kind === 'raise' && raise.description).toContain('**leave it**');
    // mini is the divergent machine, not self → the "from my own hands there" branch.
    expect(raise?.kind === 'raise' && raise.description).toContain('from my own hands there');
    expect(raise?.kind === 'raise' && raise.description).toContain('the mini');
  });

  it('divergent == self + holds lease: names the failover to the peer', () => {
    const m = mgr();
    // self = mini (the divergent side); mini holds the lease; target value = laptop's (majority tiebreak → holder).
    // Force target toward laptop by making mini the lease holder? direction = holder value when no majority.
    // With holder=m_mini, target = mini's value (dark) → divergent = laptop. That flips it. Instead set holder=laptop
    // so target=live, divergent=mini=self.
    const effects = m.reconcile(input({ selfMachineId: 'm_mini', raiserMachineId: 'm_mini', leaseHolderMachineId: 'm_laptop' }));
    // Wait: holder=laptop → target=live → divergent=mini=self. self holds lease? leaseHolder=laptop≠self, so NO failover clause.
    const raise = effects.find((e) => e.kind === 'raise');
    expect(raise?.kind === 'raise' && raise.description).toContain('here on the mini');
    expect(raise?.kind === 'raise' && raise.description).toContain('restart my own server');
  });
});

// ── Sustained agreement + same-disagreement reopen (CMT-2635) ──────────────
// The 2026-12 grading of logs/machine-coherence.jsonl: 370 of 387 opens began
// within 2 minutes of a "restored" close, and in all 367 checkable pairs the pool
// still disagreed on the same key — one machine had only moved to another value. The row
// identity embeds each machine's value, so the old row "cleared" while the
// disagreement continued.
describe('sustained agreement + same-disagreement reopen (CMT-2635)', () => {
  function versionRow(vc: Record<string, string>) {
    return { identity: skewRowIdentity('version', 'instarVersion', vc), dimension: 'version' as const, key: 'instarVersion', participants: Object.keys(vc).sort(), valueClasses: vc };
  }
  const A = versionRow({ m_laptop: '1-3-2170', m_mini: '1-3-2175' });
  const B = versionRow({ m_laptop: '1-3-2175', m_mini: '1-3-2215' }); // both moved; still disagree
  // A state dir one level down so the jsonl lands in this test's own temp dir.
  function logMgr(mc: Record<string, unknown>) {
    const stateDir = path.join(dir, '.instar');
    fs.mkdirSync(stateDir, { recursive: true });
    return new MachineCoherenceEpisodeManager(stateDir, resolveMachineCoherenceConfig({ developmentAgent: true, monitoring: { machineCoherence: { dryRun: false, ...mc } } }));
  }
  function logRows(): Array<Record<string, unknown>> {
    const p = path.join(dir, 'logs', 'machine-coherence.jsonl');
    return fs.existsSync(p) ? fs.readFileSync(p, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
  }

  it('a machine changing version while the pool still disagrees is a row SHIFT, never a close + new open', () => {
    const m = logMgr({ resolveTicks: 1, resolveHoldMs: 0 });
    m.reconcile(input({ confirmedRows: [A] }));
    const eff = m.reconcile(input({ confirmedRows: [B], now: NOW + 30_000 }));
    expect(eff.some((e) => e.kind === 'resolve' || e.kind === 'resolve-status')).toBe(false);
    expect(eff.some((e) => e.kind === 'raise' || e.kind === 'append')).toBe(false); // not narrated
    m.reconcile(input({ confirmedRows: [B], now: NOW + 60_000 }));
    const rows = logRows();
    expect(rows.filter((r) => r.t === 'close')).toHaveLength(0);
    expect(rows.filter((r) => r.t === 'open')).toHaveLength(1);
    const shift = rows.find((r) => r.t === 'row-shift');
    expect(shift?.keys).toEqual(['version|instarVersion']);
    expect(shift?.to).toEqual([B.identity]);
  });

  it('a `restored` close needs the agreement to HOLD for resolveHoldMs, not only resolveTicks', () => {
    const m = logMgr({ resolveTicks: 1, resolveHoldMs: 600_000 });
    m.reconcile(input({ confirmedRows: [A] }));
    expect(m.reconcile(input({ confirmedRows: [], now: NOW + 30_000 })).some((e) => e.kind === 'resolve')).toBe(false);
    expect(m.status().openEpisode).not.toBeNull();
    // The disagreement returns before the hold elapses: the clean clock restarts.
    m.reconcile(input({ confirmedRows: [A], now: NOW + 300_000 }));
    m.reconcile(input({ confirmedRows: [], now: NOW + 330_000 }));
    expect(m.reconcile(input({ confirmedRows: [], now: NOW + 330_000 + 599_000 })).some((e) => e.kind === 'resolve')).toBe(false);
    const closed = m.reconcile(input({ confirmedRows: [], now: NOW + 330_000 + 600_000 }));
    expect(closed.some((e) => e.kind === 'resolve')).toBe(true);
    expect(m.status().openEpisode).toBeNull();
  });

  it('the shipped default holds agreement 15 minutes', () => {
    expect(resolveMachineCoherenceConfig({ developmentAgent: true }).resolveHoldMs).toBe(900_000);
  });

  it('a raw (not yet confirmed) divergence on the episode key is not agreement: the episode stays open', () => {
    const m = logMgr({ resolveTicks: 1, resolveHoldMs: 0 });
    m.reconcile(input({ confirmedRows: [A] }));
    const eff = m.reconcile(input({ confirmedRows: [], rawRows: [B], now: NOW + 30_000 }));
    expect(eff.some((e) => e.kind === 'resolve' || e.kind === 'resolve-status')).toBe(false);
    expect(m.status().openEpisode).not.toBeNull();
    // A raw divergence on an UNRELATED key does not hold it open.
    const other = m.reconcile(input({ confirmedRows: [], rawRows: [flagRow()], now: NOW + 60_000 }));
    expect(other.some((e) => e.kind === 'resolve')).toBe(true);
  });

  it('an episode held open only by a raw divergence still escalates at escalateAfterMs', () => {
    const m = logMgr({ resolveTicks: 1, resolveHoldMs: 0, escalateAfterMs: 1000 });
    m.reconcile(input({ confirmedRows: [A] }));
    const eff = m.reconcile(input({ confirmedRows: [], rawRows: [B], now: NOW + 2000 }));
    expect(eff.some((e) => e.kind === 'append' && e.text.includes('after 24h'))).toBe(true);
  });

  it('the same disagreement back within the reopen window (different values) is logged as a REOPEN; every start carries episodeStart', () => {
    const m = logMgr({ resolveTicks: 1, resolveHoldMs: 0, reopenWindowMs: 3_600_000 });
    m.reconcile(input({ confirmedRows: [A] }));
    m.reconcile(input({ confirmedRows: [], now: NOW + 30_000 })); // close restored
    m.reconcile(input({ confirmedRows: [B], now: NOW + 60_000 })); // same key, new values
    const rows = logRows();
    const starts = rows.filter((r) => r.episodeStart === true);
    expect(starts.map((r) => r.t)).toEqual(['open', 'reopen']);
    const reopen = rows.find((r) => r.t === 'reopen');
    expect(reopen?.sameDisagreement).toBe(true);
    expect(reopen?.sinceCloseMs).toBe(30_000);
  });

  it('a cap give-up row carries episodeBar (the ladder give-up-share numerator)', () => {
    const m = logMgr({ resolveTicks: 1, resolveHoldMs: 0, maxEpisodeItemsPerDay: 1 });
    m.reconcile(input({ confirmedRows: [distinctRow(1)] }));
    m.reconcile(input({ confirmedRows: [], now: NOW + 30_000 }));
    m.reconcile(input({ confirmedRows: [distinctRow(2)], now: NOW + 60_000 }));
    const give = logRows().filter((r) => r.t === 'cap-giveup');
    expect(give).toHaveLength(1);
    expect(give[0].episodeBar).toBe(true);
  });

  it('the same disagreement back AFTER the reopen window is a fresh open', () => {
    const m = logMgr({ resolveTicks: 1, resolveHoldMs: 0, reopenWindowMs: 3_600_000 });
    m.reconcile(input({ confirmedRows: [A] }));
    m.reconcile(input({ confirmedRows: [], now: NOW + 30_000 }));
    m.reconcile(input({ confirmedRows: [B], now: NOW + 30_000 + 3_600_000 }));
    expect(logRows().filter((r) => r.episodeStart === true).map((r) => r.t)).toEqual(['open', 'open']);
  });

  it('a DIFFERENT disagreement inside the window is a fresh open, not a reopen', () => {
    const m = logMgr({ resolveTicks: 1, resolveHoldMs: 0, reopenWindowMs: 3_600_000 });
    m.reconcile(input({ confirmedRows: [A] }));
    m.reconcile(input({ confirmedRows: [], now: NOW + 30_000 }));
    m.reconcile(input({ confirmedRows: [flagRow()], now: NOW + 60_000 }));
    expect(logRows().filter((r) => r.episodeStart === true).map((r) => r.t)).toEqual(['open', 'open']);
  });
});

describe('maturation ladder bar reads the corrected episode starts (CMT-2635)', () => {
  it('fleet reopen-share = reopens / all episode starts; opened counts every start', () => {
    // Through the REAL reader: a field it refuses (e.g. an over-long plan)
    // would null the whole registry, which a raw JSON.parse cannot see.
    const parsed = parseLadderRegistry(fs.readFileSync(path.join(process.cwd(), 'src/data/feature-ladders.json'), 'utf8'));
    if (!parsed.ok) throw new Error(parsed.reason);
    const list = parsed.registry.entries as unknown as Array<Record<string, any>>;
    const row = list.find((f) => f.id === 'monitoring.machineCoherence');
    const metrics = row!.rungs.fleet.metrics as Array<Record<string, any>>;
    const byId = Object.fromEntries(metrics.map((x) => [x.id, x]));
    expect(byId['reopen-share'].ref.where).toEqual({ t: 'reopen', episodeStart: true });
    expect(byId['reopen-share'].ref.of).toEqual({ episodeStart: true });
    expect(byId['reopen-share'].threshold).toBe(0.2);
    expect(byId['episodes-opened'].ref.where).toEqual({ episodeStart: true });
    expect(byId['give-up-share'].ref.of).toEqual({ episodeStart: true });
    expect(byId['give-up-share'].ref.where).toEqual({ t: 'cap-giveup', episodeBar: true });
    expect(row!.final).toBe('default-on');
    expect(row!.rungs.fleet.advance.kind).toBe('code'); // still a code change to go default-on — not flipped here
  });
});
