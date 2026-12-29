/**
 * Tier-1 tests for planTransferByNickname (Multi-Machine Session Pool §L4/§L5):
 * the headline "move this to <nickname>" planner + its gates — unknown-nickname
 * rejection (lists valid names), rate-limit, already-there no-op, and the
 * confirmation gate (offline target / mid-reply).
 */
import { describe, it, expect } from 'vitest';
import { planTransferByNickname, type TransferByNicknameState } from '../../src/core/TransferByNickname.js';
import type { NicknameCommand } from '../../src/core/NicknameCommand.js';

const CMD: NicknameCommand = { intent: 'transfer', nickname: 'mini', matchedVerb: 'move' };

function state(over: Partial<TransferByNicknameState> = {}): TransferByNicknameState {
  return {
    resolveNickname: (n) => (n === 'mini' ? 'm_mini' : n === 'workstation' ? 'm_ws' : null),
    validNicknames: () => ['mini', 'workstation'],
    isOnline: () => true,
    currentOwnerOf: () => 'm_ws',
    isMidReply: () => false,
    lastPlacementUpdateAt: () => null,
    now: () => 1_000_000,
    minUpdateIntervalMs: 10000,
    ...over,
  };
}

describe('planTransferByNickname (§L4/§L5)', () => {
  it('plans a transfer to the resolved online machine (with a hard pin)', () => {
    const p = planTransferByNickname(CMD, state(), 's1');
    expect(p).toMatchObject({ action: 'transfer', targetMachine: 'm_mini', setPin: true });
  });

  it('rejects an unknown nickname and lists the valid ones (never silent mis-route)', () => {
    const p = planTransferByNickname({ ...CMD, nickname: 'mars' }, state(), 's1');
    expect(p).toMatchObject({ action: 'reject', rejectReason: 'unknown-machine-nickname' });
    expect(p.validNicknames).toEqual(['mini', 'workstation']);
  });

  it('rate-limits rapid-fire transfers on the same topic', () => {
    const p = planTransferByNickname(CMD, state({ lastPlacementUpdateAt: () => 999_995, now: () => 1_000_000 }), 's1');
    expect(p).toMatchObject({ action: 'reject', rejectReason: 'rate-limited' });
  });

  it('allows the transfer once the rate-limit window has passed', () => {
    const p = planTransferByNickname(CMD, state({ lastPlacementUpdateAt: () => 980_000, now: () => 1_000_000 }), 's1');
    expect(p.action).toBe('transfer');
  });

  it('no-ops (still pins) when the session is already on the target', () => {
    const p = planTransferByNickname(CMD, state({ currentOwnerOf: () => 'm_mini' }), 's1');
    expect(p).toMatchObject({ action: 'noop', targetMachine: 'm_mini', setPin: true });
  });

  it('requires confirmation when the target is offline', () => {
    const p = planTransferByNickname(CMD, state({ isOnline: () => false }), 's1');
    expect(p.action).toBe('confirm-required');
    expect(p.confirmationPrompt).toMatch(/offline/i);
  });

  it('requires confirmation when transferring off the current owner mid-reply', () => {
    const p = planTransferByNickname(CMD, state({ isMidReply: () => true }), 's1');
    expect(p.action).toBe('confirm-required');
    expect(p.confirmationPrompt).toMatch(/mid-reply|catch-up/i);
  });

  it('does NOT require confirmation mid-reply when already on the target (no move)', () => {
    const p = planTransferByNickname(CMD, state({ currentOwnerOf: () => 'm_mini', isMidReply: () => true }), 's1');
    expect(p.action).toBe('noop');
  });
});

// ── Idempotency before the rate limit (2026-06-05 incident) ─────────────
// A retried/replayed "move to laptop" hit the transfer cooldown and told the
// user "I can't move this right now (rate-limited)" SECONDS after "Moving this
// conversation to Laptop" — for one request that had already succeeded. A
// duplicate of an already-satisfied move must read as "already there", never
// as a rate-limit rejection.
describe('planTransferByNickname — duplicate-move idempotency', () => {
  it('already ON the target within the rate window → noop, NOT rate-limited (the incident)', () => {
    const p = planTransferByNickname(CMD, state({
      currentOwnerOf: () => 'm_mini',
      lastPlacementUpdateAt: () => 999_995, // 5ms ago — inside the 10s window
      now: () => 1_000_000,
    }), 's1');
    expect(p).toMatchObject({ action: 'noop', detail: 'already-on-target' });
  });

  it('already PINNED to the target (ownership not yet re-placed) within the rate window → noop, NOT rate-limited', () => {
    const p = planTransferByNickname(CMD, state({
      currentOwnerOf: () => 'm_ws',          // still owned by the old machine
      currentPinOf: () => 'm_mini',          // but the pin already points at the target
      lastPlacementUpdateAt: () => 999_995,
      now: () => 1_000_000,
    }), 's1');
    expect(p).toMatchObject({ action: 'noop', detail: 'already-pinned-to-target' });
  });

  it('a move to a DIFFERENT machine within the window is still rate-limited (the guard keeps its job)', () => {
    const p = planTransferByNickname(CMD, state({
      currentOwnerOf: () => 'm_ws',
      currentPinOf: () => 'm_ws',            // pinned elsewhere — this is a real move
      lastPlacementUpdateAt: () => 999_995,
      now: () => 1_000_000,
    }), 's1');
    expect(p).toMatchObject({ action: 'reject', rejectReason: 'rate-limited' });
  });

  it('without currentPinOf (backward compat) a pin-only duplicate still rate-limits as before', () => {
    const p = planTransferByNickname(CMD, state({
      currentOwnerOf: () => 'm_ws',
      // currentPinOf absent — pre-existing consumers
      lastPlacementUpdateAt: () => 999_995,
      now: () => 1_000_000,
    }), 's1');
    expect(p).toMatchObject({ action: 'reject', rejectReason: 'rate-limited' });
  });

  it('already-pinned noop still respects an offline target (no confirm prompt needed — nothing moves)', () => {
    const p = planTransferByNickname(CMD, state({
      currentOwnerOf: () => 'm_ws',
      currentPinOf: () => 'm_mini',
      isOnline: () => false,
    }), 's1');
    expect(p.action).toBe('noop');
  });

  // ── WS1.4 autonomous-run consent gate (MULTI-MACHINE-SEAMLESSNESS-SPEC) ────
  describe('WS1.4 — autonomous-run veto', () => {
    it('a live autonomous run requires confirmation, with goal + remaining time in the prompt', () => {
      const p = planTransferByNickname(CMD, state({
        autonomousRunActive: () => ({ goal: 'close the seams', remainingMinutes: 90 }),
      }), 's1');
      expect(p).toMatchObject({ action: 'confirm-required', detail: 'autonomous-run-in-flight', targetMachine: 'm_mini' });
      expect(p.confirmationPrompt).toContain('autonomous run');
      expect(p.confirmationPrompt).toContain('90 minutes');
      expect(p.confirmationPrompt).toContain('close the seams');
    });

    it('STACKS all live consent conditions into one prompt — a confirm is always informed (second-pass fix)', () => {
      const p = planTransferByNickname(CMD, state({
        isOnline: () => false,
        isMidReply: () => true,
        autonomousRunActive: () => ({ goal: null, remainingMinutes: null }),
      }), 's1');
      // Every condition is named in detail AND stated in the prompt — confirming
      // the autonomous prompt can never silently consent to an unseen offline target.
      expect(p.detail).toBe('autonomous-run-in-flight+target-offline+mid-reply');
      expect(p.confirmationPrompt).toMatch(/autonomous run/i);
      expect(p.confirmationPrompt).toMatch(/offline/i);
      expect(p.confirmationPrompt).toMatch(/mid-reply/i);
    });

    it('single-condition prompts stay clean (autonomous-only names only itself)', () => {
      const p = planTransferByNickname(CMD, state({
        autonomousRunActive: () => ({ goal: null, remainingMinutes: null }),
      }), 's1');
      expect(p.detail).toBe('autonomous-run-in-flight');
      expect(p.confirmationPrompt).not.toMatch(/offline/i);
    });

    it('an owner that gives no answer is named as that, never as a run', () => {
      const p = planTransferByNickname(CMD, state({
        autonomousRunActive: () => ({ goal: null, remainingMinutes: null, unknown: true }),
      }), 's1');
      expect(p).toMatchObject({ action: 'confirm-required', detail: 'run-state-unknown' });
      expect(p.confirmationPrompt).toContain('is not answering just now');
      expect(p.confirmationPrompt).not.toMatch(/autonomous run/i);
    });

    it('never fires on an already-there noop (idempotency stays ahead of the veto)', () => {
      const p = planTransferByNickname(CMD, state({
        currentOwnerOf: () => 'm_mini',
        autonomousRunActive: () => ({ goal: 'x', remainingMinutes: 5 }),
      }), 's1');
      expect(p.action).toBe('noop');
    });

    it('absent dep (backward compat) and null run both plan a plain transfer', () => {
      expect(planTransferByNickname(CMD, state(), 's1').action).toBe('transfer');
      expect(planTransferByNickname(CMD, state({ autonomousRunActive: () => null }), 's1').action).toBe('transfer');
    });
  });
});
