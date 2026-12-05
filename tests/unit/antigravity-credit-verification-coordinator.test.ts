/**
 * D117–D124, the agent side (helper A, creditVerification.ts). Both sides of each boundary:
 *  - the standing spend grant (D120) authorizes the run itself; with no grant, ONE Face ID
 *    card per agy version (D118), naming the account and "up to one run's worth";
 *  - the run happens only at the quota wall (D120), only with the overflow setting reading
 *    on (D121), and an unreachable holder defers it (D122);
 *  - one turn, a 30 s timeout, a $0.05 ceiling reserved in the metered ledger and booked
 *    against the grant (D124);
 *  - pure helpers: wall evidence, near-the-wall, the run outcome, the settings-page parser.
 */
import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  AgyCreditVerificationCoordinator,
  AGY_VERIFICATION_RUN_BOOKED_USD,
  AGY_VERIFICATION_TIMEOUT_SEC,
  agyNearWall,
  agyOverflowSettingFromPageText,
  agyWallEvidence,
  discretionarySpentToday,
  readStandingSpendGrant,
  verificationOutcomeOf,
  appendDiscretionarySpend,
  creditVerificationAskKey,
  parseCreditGrantShare,
  readCreditGrantShare,
  readCreditVerificationAsks,
  type AgyCreditVerificationDeps,
  type VerificationSpendLedger,
} from '../../src/providers/adapters/antigravity-cli/creditVerification.js';
import { agyCreditAccountKey, agyCreditVerified, closeAgyHome } from '../../src/providers/adapters/antigravity-cli/admission.js';
import type { WorkBoardLike } from '../../src/providers/adapters/antigravity-cli/internalKeyAsk.js';
import { makeSignedInAgyHome } from '../helpers/fakeAgy.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-credit-coord-'));
afterAll(() => SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/antigravity-credit-verification-coordinator.test.ts' }));
let seq = 0;
const CD = 'd'.repeat(40);
const NOW = 1_900_000_000_000;

function fakeBoard(): WorkBoardLike & { cards: Map<string, { approved?: boolean; declined?: boolean; title: string; need: string }> } {
  const cards = new Map<string, { approved?: boolean; declined?: boolean; title: string; need: string }>();
  return {
    cards,
    createCard: (_by: unknown, input: { title: string; need: string }, opts: { cardId: string }) => {
      if (cards.has(opts.cardId)) return { ok: false, error: 'card-exists' };
      cards.set(opts.cardId, { title: input.title, need: input.need });
      return { ok: true };
    },
    view: (id: string) => {
      const c = cards.get(id);
      if (!c) return null;
      return {
        status: 'open',
        card: {
          ...(c.approved ? { approvedBy: { by: { kind: 'person', personKey: 'owner', proof: 'presence', isOwner: true }, source: 'tap', at: new Date(NOW).toISOString() }, approvalValid: true } : {}),
          ...(c.declined ? { closeout: { as: 'not-important', by: { kind: 'person', personKey: 'owner' }, at: new Date(NOW).toISOString() } } : {}),
        },
      };
    },
  } as never;
}

function ledger(opts: { deduped?: boolean } = {}): VerificationSpendLedger & { reserves: number[]; settles: number[]; callIds: string[] } {
  const reserves: number[] = [];
  const settles: number[] = [];
  const callIds: string[] = [];
  return {
    reserves, settles, callIds,
    reserve: async (req) => { reserves.push(req.reserveUsd); callIds.push(req.callId ?? ''); return { reserveId: `r${reserves.length}`, ...(opts.deduped ? { deduped: true } : {}) }; },
    settle: async (_k, _id, usd) => { settles.push(usd); },
  };
}

function setup(over: Partial<AgyCreditVerificationDeps> = {}) {
  const stateDir = path.join(root, `state-${++seq}`);
  const machineDir = path.join(root, `machine-${seq}`);
  fs.mkdirSync(stateDir, { recursive: true });
  fs.mkdirSync(machineDir, { recursive: true });
  const home = makeSignedInAgyHome(path.join(root, `acct-${seq}`), 'work');
  const lines: string[] = [];
  const runs: string[] = [];
  const board = fakeBoard();
  const led = ledger();
  const deps: AgyCreditVerificationDeps = {
    stateDir, agentId: 'echo', machineDir,
    acceptedCdHash: () => CD,
    readGrant: () => null,
    workBoard: () => board,
    ownerLine: (t) => lines.push(t),
    wallEvidence: () => ({ atWall: true, observedAtMs: NOW - 60_000, source: 'quota reader: a window at 0%' }),
    overflowSetting: async () => 'on',
    localLiveRuns: () => 0,
    ackFns: { ackFromHolders: async () => [], releaseHolders: async () => {} },
    readCredits: async () => 500,
    gates: () => ({ admit: true }),
    runMinimal: async (h) => { runs.push(h); return { outcome: 'quota-error', logShowsOverride: null }; },
    spendLedger: () => led,
    now: () => NOW,
    ...over,
  };
  const c = new AgyCreditVerificationCoordinator(deps);
  const need = { accountId: 'agy-1', home, expectedEmail: 'owner@example.com', basis: 'positive' as const };
  return { c, deps, lines, runs, board, led, need, home, machineDir, stateDir };
}

describe('authority: the standing grant runs it; no grant asks once by Face ID', () => {
  it('with a recorded grant, the agent runs the check itself and books it against the grant', async () => {
    const t = setup({ readGrant: () => ({ dailyUsd: 50, source: 'Justin 2026-11-25, $50/day' }) });
    t.c.onNeeded(t.need);
    const r = await t.c.tick();
    expect(r[0]).toMatchObject({ state: 'ran', verified: true });
    expect(t.runs).toHaveLength(1);
    expect(t.board.cards.size).toBe(0); // no owner card under the grant
    expect(t.led.reserves).toEqual([AGY_VERIFICATION_RUN_BOOKED_USD]);
    expect(t.led.settles).toEqual([0]); // no balance drop: nothing charged
    expect(discretionarySpentToday(t.stateDir, NOW)).toBeCloseTo(AGY_VERIFICATION_RUN_BOOKED_USD);
    expect(agyCreditVerified(t.machineDir, CD, agyCreditAccountKey('agy-1', t.home), 'headless')).toBe(true);
  });

  it('with no grant, one Face ID card names the account and the bounded spend; nothing runs until it is approved', async () => {
    const t = setup();
    t.c.onNeeded(t.need);
    expect((await t.c.tick())[0]).toMatchObject({ state: 'waiting-for-owner' });
    expect(t.board.cards.size).toBe(1);
    const card = [...t.board.cards.values()][0]!;
    expect(card.title).toContain('owner@example.com');
    expect(card.need).toContain("up to one run's worth of AI credits, once");
    expect(t.runs).toHaveLength(0);
    expect(t.lines).toHaveLength(1); // one plain owner notice
    [...t.board.cards.values()][0]!.approved = true;
    expect((await t.c.tick())[0]).toMatchObject({ state: 'ran', verified: true });
    expect(t.runs).toHaveLength(1);
  });

  it('a decline leaves the account refused and asks nothing more', async () => {
    const t = setup();
    t.c.onNeeded(t.need);
    await t.c.tick();
    [...t.board.cards.values()][0]!.declined = true;
    expect((await t.c.tick())[0]).toMatchObject({ state: 'declined' });
    expect((await t.c.tick())[0]).toMatchObject({ state: 'declined' });
    expect(t.board.cards.size).toBe(1);
    expect(t.runs).toHaveLength(0);
  });

  it('a grant already used up for the day falls back to the card', async () => {
    const t = setup({ readGrant: () => ({ dailyUsd: 0.01, source: 'tiny grant' }) });
    t.c.onNeeded(t.need);
    expect((await t.c.tick())[0]).toMatchObject({ state: 'waiting-for-owner' });
    expect(t.runs).toHaveLength(0);
  });
});

describe('when it may run (D120/D121/D122)', () => {
  const grant = () => ({ dailyUsd: 50, source: 'grant' });
  it('never pushes an account to the wall: no wall evidence, no run', async () => {
    const t = setup({ readGrant: grant, wallEvidence: () => null });
    t.c.onNeeded(t.need);
    expect((await t.c.tick())[0]).toMatchObject({ state: 'waiting-for-wall' });
    expect(t.runs).toHaveLength(0);
  });

  it('the overflow setting must read on (off or unreadable proves nothing: no run)', async () => {
    for (const setting of ['off', 'unreadable'] as const) {
      const t = setup({ readGrant: grant, overflowSetting: async () => setting });
      t.c.onNeeded(t.need);
      expect((await t.c.tick())[0]).toMatchObject({ state: 'overflow-not-on' });
      expect(t.runs).toHaveLength(0);
      expect(t.led.reserves).toHaveLength(0);
    }
  });

  it('an unreachable holder defers the run and releases nothing booked', async () => {
    const released: string[] = [];
    const t = setup({
      readGrant: grant,
      ackFns: { ackFromHolders: async () => [{ machineId: 'mini', reachable: false }], releaseHolders: async (id) => { released.push(id); } },
    });
    t.c.onNeeded(t.need);
    expect((await t.c.tick())[0]).toMatchObject({ state: 'deferred' });
    expect(t.runs).toHaveLength(0);
    expect(t.led.reserves).toHaveLength(0);
  });

  it('a live run on this machine refuses the hold', async () => {
    const t = setup({ readGrant: grant, localLiveRuns: () => 1 });
    t.c.onNeeded(t.need);
    expect((await t.c.tick())[0]).toMatchObject({ state: 'hold-refused' });
    expect(t.runs).toHaveLength(0);
  });

  it('a balance drop is not verified, charges the ceiling, and keeps the account off', async () => {
    let reads = 0;
    const t = setup({ readGrant: grant, readCredits: async () => (reads++ === 0 ? 500 : 499) });
    t.c.onNeeded(t.need);
    expect((await t.c.tick())[0]).toMatchObject({ state: 'ran', verified: false, why: 'balance-dropped' });
    expect(t.led.settles).toEqual([AGY_VERIFICATION_RUN_BOOKED_USD]);
    expect(agyCreditVerified(t.machineDir, CD, agyCreditAccountKey('agy-1', t.home), 'headless')).toBe(false);
  });

  it('under the grant, a run that did not verify is not repeated by the next refusal (cool-off; no spend loop)', async () => {
    let reads = 0;
    const t = setup({ readGrant: grant, readCredits: async () => (reads++ % 2 === 0 ? 500 : 499) });
    t.c.onNeeded(t.need);
    expect((await t.c.tick())[0]).toMatchObject({ state: 'ran', verified: false });
    t.c.onNeeded(t.need); // the gate refuses the account again
    expect((await t.c.tick())[0]).toMatchObject({ state: 'cooling-off' });
    expect(t.runs).toHaveLength(1);
    expect(t.led.reserves).toHaveLength(1);
  });

  it('a second tick while the card is outstanding waits for the owner; one card, one notice', async () => {
    const t = setup();
    t.c.onNeeded(t.need);
    const both = await Promise.all([t.c.tick(), t.c.tick()]);
    for (const r of both) expect(r[0]).toMatchObject({ state: 'waiting-for-owner' });
    expect((await t.c.tick())[0]).toMatchObject({ state: 'waiting-for-owner' });
    expect(t.board.cards.size).toBe(1);
    expect(t.lines).toHaveLength(1);
  });

  it('no spend ledger: no run', async () => {
    const t = setup({ readGrant: grant, spendLedger: () => null });
    t.c.onNeeded(t.need);
    expect((await t.c.tick())[0]).toMatchObject({ state: 'no-ledger' });
    expect(t.runs).toHaveLength(0);
  });
});

describe('pure helpers', () => {
  it('readStandingSpendGrant needs both an amount and a basis', () => {
    expect(readStandingSpendGrant({ spend: { discretionaryDailyUsd: 50, discretionarySource: 'Justin 2026-11-25' } })).toEqual({ dailyUsd: 50, source: 'Justin 2026-11-25' });
    expect(readStandingSpendGrant({ spend: { discretionaryDailyUsd: 50 } })).toBeNull();
    expect(readStandingSpendGrant({ spend: { discretionaryDailyUsd: 0, discretionarySource: 'x' } })).toBeNull();
    expect(readStandingSpendGrant({})).toBeNull();
  });

  it('the run is one turn with a 30 s timeout and a $0.05 ceiling', () => {
    expect(AGY_VERIFICATION_TIMEOUT_SEC).toBe(30);
    expect(AGY_VERIFICATION_RUN_BOOKED_USD).toBeLessThanOrEqual(0.05);
  });

  it('wall evidence: a fresh 0 % reading or a fresh wall; a stale one or room is not', () => {
    const r = (five: number | null, ageMin: number) => ({ fiveHourRemainingPct: five, weeklyRemainingPct: 50, measuredAtMs: NOW - ageMin * 60_000 });
    expect(agyWallEvidence(r(0, 2), null, NOW)?.atWall).toBe(true);
    expect(agyWallEvidence(r(0, 30), null, NOW)).toBeNull();
    expect(agyWallEvidence(r(10, 2), null, NOW)).toBeNull();
    expect(agyWallEvidence(null, { untilMs: NOW + 3_600_000, setAtMs: NOW - 60_000 }, NOW)?.atWall).toBe(true);
    expect(agyWallEvidence(null, { untilMs: NOW + 3_600_000, setAtMs: NOW - 3_600_000 }, NOW)).toBeNull();
  });

  it('near the wall: within one seed, at a wall, or no reading', () => {
    const seed = { fiveHourPct: 5, weeklyPct: 1 };
    expect(agyNearWall({ fiveHourRemainingPct: 4, weeklyRemainingPct: 50, measuredAtMs: NOW }, false, seed)).toBe(true);
    expect(agyNearWall({ fiveHourRemainingPct: 40, weeklyRemainingPct: 50, measuredAtMs: NOW }, false, seed)).toBe(false);
    expect(agyNearWall({ fiveHourRemainingPct: 40, weeklyRemainingPct: 50, measuredAtMs: NOW }, true, seed)).toBe(true);
    expect(agyNearWall(null, false, seed)).toBe(true);
  });

  it('the run outcome: a quota error is the passing case; credit overflow ON shows the override off', () => {
    expect(verificationOutcomeOf({ ok: false, kind: 'quota-exhausted' })).toEqual({ outcome: 'quota-error', logShowsOverride: null });
    expect(verificationOutcomeOf({ ok: true })).toEqual({ outcome: 'completed', logShowsOverride: null });
    expect(verificationOutcomeOf({ ok: false, kind: 'timeout' })).toEqual({ outcome: 'failed', logShowsOverride: null });
    expect(verificationOutcomeOf({ ok: false, kind: 'unknown', creditOverflowOn: true }).logShowsOverride).toBe(false);
  });

  it('the settings-page parser reads an explicit on/off and fails closed otherwise', () => {
    expect(agyOverflowSettingFromPageText('Models\nAI credit overflow\nOn')).toBe('on');
    expect(agyOverflowSettingFromPageText('Use AI credits when you reach your limit: Off')).toBe('off');
    expect(agyOverflowSettingFromPageText('Models\nGemini 3 Pro')).toBe('unreadable');
    expect(agyOverflowSettingFromPageText('AI credit overflow on off')).toBe('unreadable');
  });
});

// ── reviewer round 1 (B1, B2, should-fix 3-6) ────────────────────────────────

describe('reviewer r1: the ask is per account (B2)', () => {
  it("account A's approval never authorizes a run on account B; B gets its own card", async () => {
    const t = setup();
    t.c.onNeeded(t.need);
    await t.c.tick();
    expect(t.board.cards.size).toBe(1);
    [...t.board.cards.values()][0]!.approved = true; // the owner approves A's card
    const homeB = makeSignedInAgyHome(path.join(root, `acct-b-${seq}`), 'work');
    const needB = { accountId: 'agy-2', home: homeB, expectedEmail: 'b@example.com', basis: 'positive' as const };
    t.c.onNeeded(needB);
    const r = await t.c.tick();
    // A runs on its own approval; B is asked for separately and does not run.
    expect(t.runs.filter((h) => h === homeB)).toHaveLength(0);
    expect(t.board.cards.size).toBe(2);
    expect([...t.board.cards.values()].some((c) => `${c.title} ${c.need}`.includes('b@example.com'))).toBe(true);
    expect(r.some((x) => x.state === 'asked' || x.state === 'waiting-for-owner')).toBe(true);
    const asks = readCreditVerificationAsks(t.stateDir).byCdHash;
    expect(Object.keys(asks)).toContain(creditVerificationAskKey(CD, agyCreditAccountKey('agy-2', homeB), 'headless'));
  });

  it('a record keyed for this account but naming another account authorizes nothing', async () => {
    const t = setup();
    t.c.onNeeded(t.need);
    await t.c.tick();
    const file = path.join(t.stateDir, 'state', 'agy-credit-verification-ask.json');
    const f = JSON.parse(fs.readFileSync(file, 'utf8'));
    const key = Object.keys(f.byCdHash)[0]!;
    f.byCdHash[key].accountId = 'someone-else';
    f.byCdHash[key].decision = { kind: 'approved', at: new Date(NOW).toISOString(), principal: 'owner' };
    fs.writeFileSync(file, JSON.stringify(f));
    await t.c.tick();
    expect(t.runs).toHaveLength(0);
  });
});

describe('reviewer r1: re-ask cool-off runs from the decline (should-fix 4)', () => {
  it('a decline six days after the ask still holds a fresh refusal a week after the ask', async () => {
    let now = NOW;
    const t = setup({ now: () => now });
    t.c.onNeeded(t.need);
    await t.c.tick();
    now = NOW + 6 * 24 * 60 * 60_000;
    [...t.board.cards.values()][0]!.declined = true; // fake board stamps the decline at NOW: rewrite it below
    await t.c.tick();
    const file = path.join(t.stateDir, 'state', 'agy-credit-verification-ask.json');
    const f = JSON.parse(fs.readFileSync(file, 'utf8'));
    const key = Object.keys(f.byCdHash)[0]!;
    f.byCdHash[key].decision.at = new Date(now).toISOString();
    fs.writeFileSync(file, JSON.stringify(f));
    now = NOW + 8 * 24 * 60 * 60_000; // 8 days after the ask, 2 after the decline
    t.c.onNeeded(t.need); // a fresh refusal
    expect((await t.c.tick())[0]).toMatchObject({ state: 'declined' });
    expect(t.board.cards.size).toBe(1);
    now = NOW + 14 * 24 * 60 * 60_000; // a week after the decline
    t.c.onNeeded(t.need); // asks again (the onNeeded tick, or this one)
    expect(['asked', 'waiting-for-owner']).toContain((await t.c.tick())[0]!.state);
    expect(t.board.cards.size).toBe(2);
  });
});

describe('reviewer r1: the spend reservation (should-fix 5) and the approval (should-fix 6)', () => {
  const grant = () => ({ dailyUsd: 50, source: 'grant' });
  it('the callId is stable per version, account, mode and day (not per hold)', async () => {
    const t = setup({ readGrant: grant });
    t.c.onNeeded(t.need);
    await t.c.tick();
    const day = new Date(NOW).toISOString().slice(0, 10);
    expect(t.led.callIds).toEqual([`agy-credit-verify:${creditVerificationAskKey(CD, agyCreditAccountKey('agy-1', t.home), 'headless')}:${day}`]);
  });

  it("a deduped reservation (today's run already booked) runs nothing", async () => {
    const led = ledger({ deduped: true });
    const t = setup({ readGrant: grant, spendLedger: () => led });
    t.c.onNeeded(t.need);
    expect((await t.c.tick())[0]).toMatchObject({ state: 'already-booked-today' });
    expect(t.runs).toHaveLength(0);
  });

  it('a same-day repeat against the real metered ledger is deduped, not refused as over-grant (round 2)', async () => {
    const { MeteredSpendLedger } = await import('../../src/core/MeteredSpendLedger.js');
    const dir = path.join(root, `ledger-${++seq}`);
    fs.mkdirSync(dir, { recursive: true });
    const real = new MeteredSpendLedger({ stateDir: dir, now: () => NOW } as never);
    let n = 0;
    const t = setup({
      readGrant: grant,
      spendLedger: () => real as never,
      runMinimal: async () => { n++; return { outcome: 'failed' as const }; },
    });
    t.c.onNeeded(t.need);
    expect((await t.c.tick())[0]).toMatchObject({ state: 'ran' });
    // Same day, same key: bypass the grant cool-off to reach the ledger again.
    fs.writeFileSync(path.join(t.stateDir, 'state', 'agy-credit-verification-ask.json'), JSON.stringify({ byCdHash: {} }));
    t.c.onNeeded(t.need);
    expect((await t.c.tick())[0]).toMatchObject({ state: 'already-booked-today' });
    expect(n).toBe(1);
  });

  it('a callId conflict from the ledger reads as already booked, never over-grant (round 2)', async () => {
    const conflict = Object.assign(new Error("callId 'x' is already bound to a different request"), { name: 'CallIdConflictError' });
    const t = setup({ readGrant: grant, spendLedger: () => ({ reserve: async () => { throw conflict; }, settle: async () => {} }) });
    t.c.onNeeded(t.need);
    expect((await t.c.tick())[0]).toMatchObject({ state: 'already-booked-today' });
    expect(t.runs).toHaveLength(0);
  });

  it('the reservation carries a stable request digest of the callId', async () => {
    const seen: Array<{ callId?: string; requestSha256?: string }> = [];
    const t = setup({ readGrant: grant, spendLedger: () => ({ reserve: async (r) => { seen.push(r); return { reserveId: 'r1' }; }, settle: async () => {} }) });
    t.c.onNeeded(t.need);
    await t.c.tick();
    const { createHash } = await import('node:crypto');
    expect(seen[0]!.requestSha256).toBe(createHash('sha256').update(seen[0]!.callId!).digest('hex'));
  });

  it("a grant run never consumes the owner's approved card", async () => {
    let g: ReturnType<typeof grant> | null = null;
    const t = setup({ readGrant: () => g, wallEvidence: () => null });
    t.c.onNeeded(t.need);
    await t.c.tick(); // card asked
    [...t.board.cards.values()][0]!.approved = true;
    await t.c.tick(); // approved, but no wall: nothing runs
    g = grant();
    (t.deps as { wallEvidence: AgyCreditVerificationDeps['wallEvidence'] }).wallEvidence = () => ({ atWall: true, observedAtMs: NOW - 60_000, source: 'reader' });
    let reads = 0;
    (t.deps as { readCredits: AgyCreditVerificationDeps['readCredits'] }).readCredits = async () => (reads++ === 0 ? 500 : 499);
    expect((await t.c.tick())[0]).toMatchObject({ state: 'ran' });
    expect(t.runs).toHaveLength(1);
    const rec = Object.values(readCreditVerificationAsks(t.stateDir).byCdHash)[0]!;
    expect(rec.decision?.kind).toBe('approved');
    expect(rec.usedAt).toBeUndefined(); // the owner's one run is still available
  });
});

describe('reviewer r1: peers see the grant runs and the spend (should-fix 3)', () => {
  const grant = () => ({ dailyUsd: 50, source: 'grant' });
  it("a peer's unverified grant run for the same key is honored (cooling-off, no run here)", async () => {
    const t0 = setup({ readGrant: grant });
    const key = creditVerificationAskKey(CD, agyCreditAccountKey('agy-1', t0.home), 'headless');
    const peer = parseCreditGrantShare({ grantRuns: { [key]: { at: new Date(NOW - 60_000).toISOString(), verified: false } }, spent: { day: 'x', usd: 0 } })!;
    const t = setup({ readGrant: grant, peerGrantShares: () => [peer] });
    const need = { ...t.need, home: t0.home };
    t.c.onNeeded(need);
    expect((await t.c.tick())[0]).toMatchObject({ state: 'cooling-off' });
    expect(t.runs).toHaveLength(0);
  });

  it("a peer's spend today counts against the agent-wide grant", async () => {
    const day = new Date(NOW).toISOString().slice(0, 10);
    const t = setup({ readGrant: () => ({ dailyUsd: 0.06, source: 'small grant' }), peerGrantShares: () => [{ grantRuns: {}, spent: { day, usd: 0.02 } }] });
    t.c.onNeeded(t.need);
    expect(['asked', 'waiting-for-owner']).toContain((await t.c.tick())[0]!.state); // falls to the card
    expect(t.runs).toHaveLength(0);
  });

  it('this machine serves its grant runs and today\'s spend; a malformed share is dropped', () => {
    const t = setup({ readGrant: grant });
    appendDiscretionarySpend(t.stateDir, { at: new Date(NOW).toISOString(), what: 'x', bookedUsd: 0.05, authority: 'grant', detail: 'd' });
    const share = readCreditGrantShare(t.stateDir, NOW);
    expect(share.spent.usd).toBeCloseTo(0.05);
    expect(parseCreditGrantShare({ grantRuns: { k: { at: 'not a date', verified: false } }, spent: { day: 'd', usd: -1 } })).toEqual({ grantRuns: {}, spent: { day: '', usd: 0 } });
    expect(parseCreditGrantShare(null)).toBeNull();
  });
});

describe('reviewer r1: the credit-closure repair never runs agy; a verified coordinator run reopens (B1)', () => {
  it('a need flagged reopenClosure reopens the closed home when the run verifies', async () => {
    const t = setup({ readGrant: () => ({ dailyUsd: 50, source: 'grant' }) });
    closeAgyHome(t.home, 'antigravity-credit-overflow', 'balance dropped', NOW - 3_600_000);
    const closed = path.join(path.dirname(t.home), `${path.basename(t.home)}-closed.json`);
    expect(fs.existsSync(closed)).toBe(true);
    t.c.onNeeded({ ...t.need, reopenClosure: true });
    expect((await t.c.tick())[0]).toMatchObject({ state: 'ran', verified: true });
    expect(fs.existsSync(closed)).toBe(false);
  });

  it('an existing record verified AFTER the closure reopens it without a run (round 2)', async () => {
    const t = setup({ readGrant: () => ({ dailyUsd: 50, source: 'grant' }) });
    t.c.onNeeded(t.need);
    expect((await t.c.tick())[0]).toMatchObject({ state: 'ran', verified: true });
    closeAgyHome(t.home, 'antigravity-credit-overflow', 'balance dropped', NOW - 3_600_000); // closed before the verification
    const closed = path.join(path.dirname(t.home), `${path.basename(t.home)}-closed.json`);
    expect(fs.existsSync(closed)).toBe(true);
    t.c.onNeeded({ ...t.need, reopenClosure: true });
    expect((await t.c.tick())[0]).toMatchObject({ state: 'verified' });
    expect(fs.existsSync(closed)).toBe(false);
    expect(t.runs).toHaveLength(1); // no second run
  });

  it('an existing record verified BEFORE the closure (stale) never reopens it (concurrence fix)', async () => {
    const t = setup({ readGrant: () => ({ dailyUsd: 50, source: 'grant' }) });
    t.c.onNeeded(t.need);
    expect((await t.c.tick())[0]).toMatchObject({ state: 'ran', verified: true });
    closeAgyHome(t.home, 'antigravity-credit-overflow', 'balance dropped', NOW + 60_000); // closed after the verification
    const closed = path.join(path.dirname(t.home), `${path.basename(t.home)}-closed.json`);
    t.c.onNeeded({ ...t.need, reopenClosure: true });
    expect((await t.c.tick())[0]).toMatchObject({ state: 'verified' });
    expect(fs.existsSync(closed)).toBe(true);
    expect(t.runs).toHaveLength(1);
  });

  it('without the flag a verified run leaves a closure alone', async () => {
    const t = setup({ readGrant: () => ({ dailyUsd: 50, source: 'grant' }) });
    closeAgyHome(t.home, 'antigravity-credit-overflow', 'balance dropped', NOW - 3_600_000);
    const closed = path.join(path.dirname(t.home), `${path.basename(t.home)}-closed.json`);
    t.c.onNeeded(t.need);
    await t.c.tick();
    expect(fs.existsSync(closed)).toBe(true);
  });

  it('the server wiring gives the closure repair no run and routes only a needed run to the coordinator', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'commands', 'antigravityWiring.ts'), 'utf8');
    const at = src.indexOf('verifyCreditClosure: async (e) => {');
    const block = src.slice(at, at + 1400);
    const repair = block.slice(0, block.indexOf("warn: (m) => console.warn(m)"));
    expect(repair).not.toContain('runMinimal');
    expect(repair).not.toContain('runAgyOneShot');
    expect(repair).toMatch(/if \(r\.needsVerificationRun\) \{\s*agyCreditCoordinatorRef\?\.onNeeded\(\{[^}]*reopenClosure: true/);
  });
});

