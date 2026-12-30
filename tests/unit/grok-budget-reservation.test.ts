/**
 * Unit tests — the reviewer budget's RESERVATION lifecycle (round-18).
 *
 * Round-17 added reserve-then-settle so the daily ceiling would hold under
 * concurrency. Executing that path for the first time — in round 18, by a
 * reviewer — found three defects in it, of which the worst is deterministic
 * and needs no concurrency at all to pin:
 *
 *   Every exit BETWEEN admission and settle leaked the reserved slot for the
 *   full 15-minute TTL. The worst leak is the DELIBERATE one: the capacity-shed
 *   branch skips recording precisely so transient host load cannot exhaust the
 *   grok family's day — while the reservation it had already written did
 *   exactly that. Measured: 24 sheds with zero settles closed the ceiling at
 *   `runs: 0`, and the refusal then read "daily-budget-exhausted 0 runs /
 *   0 tokens", which is self-contradicting.
 *
 * The CONCURRENCY half genuinely needs real processes and is carried by
 * CMT-1330. This file is the half that does not, written because "the test is
 * hard" was doing work it should not have been doing: the leak is a plain
 * lifecycle bug, observable single-threaded, and it sat unexercised because the
 * whole area was filed under "needs concurrency".
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  reserveGrokBudgetSlotForTest,
  reserveAndReleaseGrokSlotForTest,
  recordGrokBudgetForTest,
  GROK_REVIEWER_DAILY_MAX_RUNS,
  SUPPORTED_REVIEWER_FRAMEWORKS,
} from '../../src/core/crossModelReviewer.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

let home: string;
let savedHome: string | undefined;

function ledger(): { runs: number; reservations?: unknown[] } | null {
  const p = path.join(home, '.instar', 'grok-reviewer-budget.json');
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

beforeEach(() => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'grok-reserve-'));
  fs.mkdirSync(path.join(home, '.instar'), { recursive: true });
  savedHome = process.env.HOME;
  process.env.HOME = home;
});
afterEach(() => {
  if (savedHome !== undefined) process.env.HOME = savedHome;
  SafeFsExecutor.safeRmSync(home, {
    recursive: true,
    force: true,
    operation: 'tests/unit/grok-budget-reservation.test.ts:afterEach',
  });
});

describe('grok reviewer budget — reservation lifecycle', () => {
  it('a reservation without a settle HOLDS a ceiling slot', async () => {
    // This is the mechanism, asserted plainly: reservations are what make the
    // ceiling hold under concurrency, so they must occupy space.
    expect(await reserveGrokBudgetSlotForTest()).toBe('ok');
    const after = ledger();
    expect(after?.runs).toBe(0);
    expect((after?.reservations ?? []).length).toBe(1);
  });

  it('RELEASE returns the slot without counting a run — the leak fix', async () => {
    // The capacity-shed path deliberately does not record (a shed spawned no
    // child and burned zero tokens). Before round-18 it also did not release,
    // so the slot stayed held and transient host load could close the family's
    // day at zero runs — the precise outcome the no-record rule exists to
    // prevent.
    expect(await reserveAndReleaseGrokSlotForTest()).toBe('released');
    const after = ledger();
    expect((after?.reservations ?? []).length).toBe(0);
    // And crucially it must NOT have counted a run: a release is not a spend.
    expect(after?.runs).toBe(0);
  });

  it('repeated reserve-then-release never exhausts the ceiling', async () => {
    // The measured failure was 24 unreleased reservations closing the ceiling.
    // Run past that count with releases and the family must stay open.
    for (let i = 0; i < GROK_REVIEWER_DAILY_MAX_RUNS + 2; i++) {
      expect(await reserveAndReleaseGrokSlotForTest(), `iteration ${i}`).toBe('released');
    }
    expect(await reserveGrokBudgetSlotForTest()).toBe('ok');
  });

  it('CONTROL: reservations WITHOUT release still exhaust it', async () => {
    // Without this control the three assertions above would be satisfied by a
    // reservation system that never reserves anything at all. This is the
    // measured defect reproduced deliberately, as the proof that reservations
    // are load-bearing rather than decorative.
    for (let i = 0; i < GROK_REVIEWER_DAILY_MAX_RUNS; i++) {
      expect(await reserveGrokBudgetSlotForTest()).toBe('ok');
    }
    expect(await reserveGrokBudgetSlotForTest()).toBe('exhausted');
    expect(ledger()?.runs).toBe(0); // exhausted at ZERO settled runs
  });
});

describe('grok reviewer budget: somebody else holds the lock', () => {
  // The clock belongs to the test, so a computer that stands still for a moment changes nothing here.
  const file = () => path.join(home, '.instar', 'grok-reviewer-budget.json');
  const today = () => new Date().toISOString().slice(0, 10);
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    fs.writeFileSync(file(), JSON.stringify({ date: today(), runs: 0, totalTokens: 0 }));
    fs.writeFileSync(`${file()}.lock`, 'held');
  });
  afterEach(() => { vi.useRealTimers(); });
  const letGo = () => SafeFsExecutor.safeRmSync(`${file()}.lock`, { force: true, operation: 'tests/unit/grok-budget-reservation.test.ts:letGo' });

  it('a run is counted beside the runs the holder counted, also after more than two seconds', async () => {
    const recorded = recordGrokBudgetForTest(1000, 500, null);
    await vi.advanceTimersByTimeAsync(9_000);
    expect(ledger()?.runs).toBe(0);
    fs.writeFileSync(file(), JSON.stringify({ date: today(), runs: 5, totalTokens: 7500 }));
    letGo();
    await vi.advanceTimersByTimeAsync(50);
    await recorded;
    expect(ledger()).toMatchObject({ runs: 6, totalTokens: 9000 });
  });

  it('a lock that never opens does not lose the run: it is counted after ten seconds', async () => {
    const recorded = recordGrokBudgetForTest(7, 3, null);
    await vi.advanceTimersByTimeAsync(9_900);
    expect(ledger()?.runs).toBe(0);
    await vi.advanceTimersByTimeAsync(200);
    await recorded;
    expect(ledger()).toMatchObject({ runs: 1, totalTokens: 10 });
  });

  it('a new run waits two seconds and is then refused before anything is started', async () => {
    const grok = SUPPORTED_REVIEWER_FRAMEWORKS.find((f) => f.id === 'grok-build')!;
    let done = false;
    const asked = grok.review({
      promptText: 'read this',
      detectionOverride: { available: true, framework: 'grok-build', model: 'grok-4.6', binaryPath: path.join(home, 'no-such-program') },
    } as Parameters<typeof grok.review>[0]).finally(() => { done = true; });
    await vi.advanceTimersByTimeAsync(1_900);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(await asked).toMatchObject({ status: 'degraded', flag: expect.stringContaining('budget-lock-busy') });
    expect(ledger()?.runs).toBe(0);
  });

  it('a new run goes ahead when the lock opens within the two seconds', async () => {
    const asked = reserveGrokBudgetSlotForTest();
    await vi.advanceTimersByTimeAsync(1_500);
    letGo();
    await vi.advanceTimersByTimeAsync(50);
    expect(await asked).toBe('ok');
    expect(ledger()?.reservations).toHaveLength(1);
  });
});
