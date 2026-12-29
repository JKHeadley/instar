/**
 * An entry about a reply that waits must not promise a try that never comes.
 *
 * A reply HANDED TO the machine that sends is tried again. A reply SEALED to this machine, before it saw
 * that another one sends, cannot be handed on: it goes out only when this machine may send again and
 * otherwise ends as lost. Measured on one agent: 152 of that kind, 0 ever tried again, 133 lost; every
 * one had told the person it was "retried on the recovery schedule".
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { heldLateWords, heldTogetherState } from '../../src/messaging/telegram-origin/OriginForwardToHolder.js';
import type { HeldOperationRow } from '../../src/messaging/telegram-origin/StoreTypes.js';

const row = (kind: string): HeldOperationRow => ({ operationId: 'op-1', originId: 'o', state: 'held', holdReason: 'lease-not-held', holdDetail: { kind },
  preparedAt: 0, deadlineAt: 6 * 3_600_000, executionOwnerMachineId: 'h', destination: { accountId: '1', chatId: '-1', topicId: '42' }, recovery: null, expiryReportedAt: null, producerKind: 'session' });

describe('the entry for a waiting reply tells the truth about trying', () => {
  it('says "still trying" only for a reply that was handed on', () => {
    expect(heldLateWords(row('forward-to-holder'), [42])).toEqual({ title: 'An answer in one of our conversations is late', summary: "It hasn't arrived yet. We're still trying." });
    expect(heldLateWords(row('direct-lease-hold'), [42])).toEqual({ title: 'An answer in one of our conversations is late', summary: "It hasn't arrived yet." });
  });
  it('a reply that may have arrived is not told as late', () => {
    const unclear = { ...row('forward-to-holder'), holdDetail: { kind: 'forward-to-holder', lastAttempt: 'outcome-unknown' } };
    expect(heldLateWords(unclear, [42]).title).toBe('An answer in one of our conversations may be missing');
  });
  it('several conversations share one entry, without that promise', () => {
    expect(heldLateWords(row('forward-to-holder'), [42, 43, 44])).toEqual({ title: 'Answers in 3 conversations are late', summary: "They haven't arrived yet." });
  });
  it('the shared entry ends when no reply waits any more, and stays while that is not known', () => {
    expect(heldTogetherState({ count: 2, observedAt: 1 })).toBe('active');
    expect(heldTogetherState({ count: 0, observedAt: 1 })).toBe('cleared');
    expect(heldTogetherState({ count: 0, observedAt: null })).toBe('unknown');
    expect(heldTogetherState(undefined)).toBe('unknown');
    const wired = fs.readFileSync(path.join(process.cwd(), 'src/commands/server.ts'), 'utf8');
    expect(wired).toContain("if (key === 'telegram-origin-held:aggregate') return originForwardMod.heldTogetherState(");
  });
});
