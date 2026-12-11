/**
 * manualSwapRow — the one swap-ledger row a manual move through
 * POST /subscription-pool/swap writes (kind 'manual'). Both sides of the
 * swapped / refused / failed boundary, and nothing beyond the audit fields.
 */
import { describe, it, expect } from 'vitest';
import { manualSwapRow, MANUAL_SWAP_REFUSAL_REASONS } from '../../src/core/SwapLedger.js';

const NOW = Date.parse('2026-12-11T08:15:00Z');
const ALLOWED = new Set(['ts', 'kind', 'decision', 'session', 'machineId', 'from', 'to', 'resultReason']);

describe('manualSwapRow', () => {
  it('a completed move is one manual swapped row with from, to, session and the result reason', () => {
    const row = manualSwapRow({ nowMs: NOW, session: 'echo-disk-steward', from: 'sagemind-adriana', machineId: 'studio',
      result: { swapped: true, toAccountId: 'sagemind-echo', reason: 'swapped-and-resumed' } });
    expect(row).toEqual({ ts: '2026-12-11T08:15:00.000Z', kind: 'manual', decision: 'swapped', session: 'echo-disk-steward',
      machineId: 'studio', from: 'sagemind-adriana', to: 'sagemind-echo', resultReason: 'swapped-and-resumed' });
  });

  it('a reason returned before any session is stopped is refused; to is omitted when no target was chosen', () => {
    const row = manualSwapRow({ nowMs: NOW, session: 's', from: 'a', result: { swapped: false, toAccountId: null, reason: 'no-eligible-alternate' } });
    expect(row.decision).toBe('refused');
    expect(row.resultReason).toBe('no-eligible-alternate');
    expect('to' in row).toBe(false);
    expect('machineId' in row).toBe(false);
    expect(MANUAL_SWAP_REFUSAL_REASONS.has('repair-target-ineligible')).toBe(true);
  });

  it('any other non-swapped reason (including ones added later) is failed, never refused', () => {
    for (const reason of ['refresh-failed', 'resume-failed-restored-old-account', 'manual-balance-settlement-pending']) {
      const row = manualSwapRow({ nowMs: NOW, session: 's', from: 'a', result: { swapped: false, toAccountId: 'b', reason } });
      expect(row.decision).toBe('failed');
      expect(row.resultReason).toBe(reason);
      expect(row.to).toBe('b');
    }
  });

  it('a thrown swap is failed and carries only the error class name', () => {
    const row = manualSwapRow({ nowMs: NOW, session: 's', from: 'a', result: { thrown: 'TypeError' } });
    expect(row).toEqual({ ts: '2026-12-11T08:15:00.000Z', kind: 'manual', decision: 'failed', session: 's', from: 'a', resultReason: 'TypeError' });
  });

  it('no row carries any field beyond the audit set', () => {
    const rows = [
      manualSwapRow({ nowMs: NOW, session: 's', from: 'a', machineId: 'm', result: { swapped: true, toAccountId: 'b', reason: 'swapped-and-resumed' } }),
      manualSwapRow({ nowMs: NOW, session: 's', from: 'a', result: { swapped: false, toAccountId: 'b', reason: 'refresh-failed' } }),
      manualSwapRow({ nowMs: NOW, session: 's', from: 'a', result: { thrown: 'Error' } }),
    ];
    for (const row of rows) for (const key of Object.keys(row)) expect(ALLOWED.has(key)).toBe(true);
  });
});
