import { describe, it, expect } from 'vitest';
import { runWaitCheckPass, newWaitCheckState, type EvidenceReaders, type SourceReading } from '../../src/core/MomentumWaitCheck.js';
import type { FoldedWait } from '../../src/core/ProjectMomentumFold.js';
import { DEFAULT_WAIT_CHECK as C } from '../../src/core/MomentumWaitSchedule.js';

const KEY = 'telegram:150870';
const T0 = Date.parse('2026-11-29T00:00:00Z');

function wait(over: Partial<FoldedWait> = {}): FoldedWait {
  return {
    conversationKey: KEY, waitId: 'w1', objective: 'o', accountableParty: 'shared-resource', reason: 'internal-turn',
    holds: ['n1'], evidence: [{ type: 'pr', ref: '4078' }], reviewDeadline: '2026-11-30T00:00:00Z',
    hlc: { physical: 1, logical: 0, node: 'm' } as never, ...over,
  };
}

function readers(map: Record<string, SourceReading | (() => SourceReading)>, calls: string[] = []): EvidenceReaders {
  const det = async (type: string, ref: string) => { calls.push(`${type}:${ref}`); const v = map[`${type}:${ref}`]; return typeof v === 'function' ? v() : v ?? { ok: false, reason: 'unknown' }; };
  return {
    deterministic: { pr: (r) => det('pr', r), 'ci-run': (r) => det('ci-run', r), 'quota-reading': (r) => det('quota-reading', r) },
    smallModel: async ({ ref }) => { calls.push(`message-ref:${ref}`); return { ok: true, fingerprint: 'same', state: 'unchanged' }; },
  };
}

describe('runWaitCheckPass', () => {
  it('reads each source once per pass, however many waits share it', async () => {
    const calls: string[] = [];
    const state = newWaitCheckState();
    await runWaitCheckPass({ projects: [{ conversationKey: KEY, ownerPaused: false, waits: [wait({ waitId: 'a' }), wait({ waitId: 'b' })] }], readers: readers({ 'pr:4078': { ok: true, fingerprint: 'open', state: 'open' } }, calls), state, now: T0 });
    expect(calls).toEqual(['pr:4078']);
  });

  it('asks the judge only when the evidence changed (or the deadline passed), never on a steady source', async () => {
    let fp = 'open';
    const state = newWaitCheckState();
    const r = readers({ 'pr:4078': () => ({ ok: true, fingerprint: fp, state: fp }) });
    const p = [{ conversationKey: KEY, ownerPaused: false, waits: [wait()] }];
    expect((await runWaitCheckPass({ projects: p, readers: r, state, now: T0 })).outcomes[0].judgeNow).toBe(false);
    expect((await runWaitCheckPass({ projects: p, readers: r, state, now: T0 + C.intervalMs })).outcomes[0].judgeNow).toBe(false);
    fp = 'merged';
    const changed = (await runWaitCheckPass({ projects: p, readers: r, state, now: T0 + 2 * C.intervalMs })).outcomes[0];
    expect(changed.judgeNow).toBe(true);
    expect(changed.record).toBe(true);
  });

  it('clears a quota-throttle wait deterministically when the reading says quota is usable', async () => {
    const out = await runWaitCheckPass({
      projects: [{ conversationKey: KEY, ownerPaused: false, waits: [wait({ reason: 'quota-throttle', evidence: [{ type: 'quota-reading', ref: 'acct-1' }] })] }],
      readers: readers({ 'quota-reading:acct-1': { ok: true, fingerprint: 'r1', state: 'usable', quotaUsable: true } }), state: newWaitCheckState(), now: T0,
    });
    expect(out.outcomes[0]).toMatchObject({ quotaClear: true, judgeNow: false });
  });

  it('skips an owner-paused project entirely', async () => {
    const calls: string[] = [];
    const out = await runWaitCheckPass({ projects: [{ conversationKey: KEY, ownerPaused: true, waits: [wait()] }], readers: readers({}, calls), state: newWaitCheckState(), now: T0 });
    expect(calls).toEqual([]);
    expect(out.outcomes).toEqual([]);
  });

  it('a missing reader is couldn’t-check, never a guess, and repeated failures trip one outage note', async () => {
    const state = newWaitCheckState();
    const p = [{ conversationKey: KEY, ownerPaused: false, waits: [wait({ evidence: [{ type: 'commitment', ref: 'CMT-1' }] })] }];
    let notes = 0; let t = T0;
    for (let i = 0; i < C.breakerFailures + 2; i++) {
      const out = await runWaitCheckPass({ projects: p, readers: readers({}), state, now: t });
      notes += out.outageNotes.length;
      if (i === 0) { expect(out.outcomes[0].couldNotCheck).toEqual(['commitment:CMT-1']); expect(out.outcomes[0].judgeNow).toBe(false); }
      t += 3_600_000 * 2;
    }
    expect(notes).toBe(1);
  });

  it('uses the small model only for a message-ref', async () => {
    const calls: string[] = [];
    await runWaitCheckPass({ projects: [{ conversationKey: KEY, ownerPaused: false, waits: [wait({ evidence: [{ type: 'message-ref', ref: 'telegram:1/2' }, { type: 'pr', ref: '1' }] })] }], readers: readers({ 'pr:1': { ok: true, fingerprint: 'x', state: 'open' } }, calls), state: newWaitCheckState(), now: T0 });
    expect(calls.sort()).toEqual(['message-ref:telegram:1/2', 'pr:1']);
  });

  it('respects the pass bound, reading the most urgent sources first', async () => {
    const calls: string[] = [];
    await runWaitCheckPass({
      projects: [{ conversationKey: KEY, ownerPaused: false, waits: [wait({ waitId: 'late', evidence: [{ type: 'pr', ref: 'late' }], reviewDeadline: '2026-12-09T00:00:00Z' }), wait({ waitId: 'soon', evidence: [{ type: 'pr', ref: 'soon' }], reviewDeadline: '2026-11-29T01:00:00Z' })] }],
      readers: readers({ 'pr:soon': { ok: true, fingerprint: 'a', state: 'open' }, 'pr:late': { ok: true, fingerprint: 'a', state: 'open' } }, calls), state: newWaitCheckState(), now: T0, maxSources: 1,
    });
    expect(calls).toEqual(['pr:soon']);
  });

  it('a reader that throws is a failed read, not a crash', async () => {
    const out = await runWaitCheckPass({ projects: [{ conversationKey: KEY, ownerPaused: false, waits: [wait()] }], readers: { deterministic: { pr: async () => { throw new Error('boom'); } } }, state: newWaitCheckState(), now: T0 });
    expect(out.outcomes[0].couldNotCheck).toEqual(['pr:4078']);
  });

  it('on the first read after a restart, a source already in a terminal state asks the judge', async () => {
    const out = await runWaitCheckPass({ projects: [{ conversationKey: KEY, ownerPaused: false, waits: [wait()] }], readers: readers({ 'pr:4078': { ok: true, fingerprint: 'MERGED:x', state: 'merged', terminal: true } }), state: newWaitCheckState(), now: T0 });
    expect(out.outcomes[0].judgeNow).toBe(true);
    const open = await runWaitCheckPass({ projects: [{ conversationKey: KEY, ownerPaused: false, waits: [wait()] }], readers: readers({ 'pr:4078': { ok: true, fingerprint: 'OPEN:x', state: 'open' } }), state: newWaitCheckState(), now: T0 });
    expect(open.outcomes[0].judgeNow).toBe(false);
  });

  it('reports sources cut by the pass bound as not read this pass, not as failed', async () => {
    const out = await runWaitCheckPass({
      projects: [{ conversationKey: KEY, ownerPaused: false, waits: [wait({ waitId: 'late', evidence: [{ type: 'pr', ref: 'late' }], reviewDeadline: '2026-12-09T00:00:00Z' }), wait({ waitId: 'soon', evidence: [{ type: 'pr', ref: 'soon' }], reviewDeadline: '2026-11-29T01:00:00Z' })] }],
      readers: readers({ 'pr:soon': { ok: true, fingerprint: 'a', state: 'open' } }), state: newWaitCheckState(), now: T0, maxSources: 1,
    });
    const late = out.outcomes.find((o) => o.waitId === 'late')!;
    expect(late).toMatchObject({ couldNotCheck: [], notReadThisPass: ['pr:late'] });
  });

  it('scopes a message-ref to its project, so two projects citing the same message are read separately', async () => {
    const asked: string[] = [];
    const r: EvidenceReaders = { deterministic: {}, smallModel: async ({ ref, conversationKey }) => { asked.push(`${conversationKey}|${ref}`); return { ok: true, fingerprint: 'f', state: 'still-waiting' }; } };
    await runWaitCheckPass({ projects: [
      { conversationKey: 'telegram:1', ownerPaused: false, waits: [wait({ conversationKey: 'telegram:1', evidence: [{ type: 'message-ref', ref: 'telegram:2/9' }] })] },
      { conversationKey: 'telegram:2', ownerPaused: false, waits: [wait({ conversationKey: 'telegram:2', evidence: [{ type: 'message-ref', ref: 'telegram:2/9' }] })] },
    ], readers: r, state: newWaitCheckState(), now: T0 });
    expect(asked.sort()).toEqual(['telegram:1|telegram:2/9', 'telegram:2|telegram:2/9']);
  });

  it('prunes state for waits and sources that are gone', async () => {
    const state = newWaitCheckState();
    await runWaitCheckPass({ projects: [{ conversationKey: KEY, ownerPaused: false, waits: [wait()] }], readers: readers({ 'pr:4078': { ok: true, fingerprint: 'a', state: 'open' } }), state, now: T0 });
    expect(state.sources.size).toBe(1);
    await runWaitCheckPass({ projects: [{ conversationKey: KEY, ownerPaused: false, waits: [] }], readers: readers({}), state, now: T0 + C.intervalMs });
    expect(state.sources.size).toBe(0);
    expect(state.fingerprints.size).toBe(0);
    expect(state.waitStatus.size).toBe(0);
  });
});

