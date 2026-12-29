import { createEvidenceReaders } from '../../src/core/MomentumEvidenceReaders.js';
import { describe, it, expect } from 'vitest';
import { MomentumWaitCheckService, type MomentumWaitCheckServiceDeps } from '../../src/core/MomentumWaitCheckService.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';

const KEY = 'telegram:150870';
const NOW = Date.parse('2026-11-29T00:30:00Z');

function waitRec(evidence: Array<{ type: string; ref: string }>, key = KEY): MomentumUnionEntry {
  return {
    origin: 'm1',
    data: {
      recordType: 'momentum-wait', writerRole: 'project-session', conversationKey: key, recordKey: 'momentum-wait:1', op: 'put',
      hlc: { physical: 1, logical: 0, node: 'm1' },
      body: { conversationKey: key, waitId: 'w1', objective: 'Waiting for the vendor reply', accountableParty: 'outside-party', reason: 'external', holds: ['n1'], evidence, reviewDeadline: '2026-11-30T00:00:00Z' },
    },
  };
}

function deps(over: Partial<MomentumWaitCheckServiceDeps> = {}): MomentumWaitCheckServiceDeps {
  return {
    enabled: () => true,
    holdsLease: () => true,
    readUnion: () => ({ complete: true, entries: [waitRec([{ type: 'pr', ref: '1' }])] }),
    isOwnerPaused: () => false,
    deterministicReaders: { pr: async () => ({ ok: true, fingerprint: 'open', state: 'open' }) },
    readTelegramThread: () => [{ text: 'we will reply soon', fromUser: false, timestamp: '2026-11-29T00:00:00Z' }],
    smallModel: async () => '{"answer":"still-waiting","why":"no reply yet"}',
    spend: { reserve: () => true, charge: () => {}, ...{ settleAll: () => {} }, settle: () => {}, reset: () => {} },
    now: () => NOW,
    ...over,
  };
}

describe('MomentumWaitCheckService', () => {
  it('does nothing when off or when this machine does not hold the lease', async () => {
    expect((await new MomentumWaitCheckService(deps({ enabled: () => false })).tick()).lastPassAt).toBeNull();
    expect((await new MomentumWaitCheckService(deps({ holdsLease: () => false })).tick()).lastPassAt).toBeNull();
  });

  it('reports couldn’t-check when the union is incomplete, never an all-clear', async () => {
    const s = await new MomentumWaitCheckService(deps({ readUnion: () => ({ complete: false, entries: [], reason: 'peer-stream-incomplete' }) })).tick();
    expect(s).toMatchObject({ lastPassComplete: false, lastReason: 'peer-stream-incomplete', outcomes: [] });
  });

  it('runs a pass over every project and reports per-wait outcomes', async () => {
    const s = await new MomentumWaitCheckService(deps()).tick();
    expect(s.lastPassComplete).toBe(true);
    expect(s.outcomes).toHaveLength(1);
    expect(s.outcomes[0]).toMatchObject({ conversationKey: KEY, waitId: 'w1', couldNotCheck: [] });
  });

  it('skips a project whose owner-pause state cannot be read, and says the pass was incomplete', async () => {
    const s = await new MomentumWaitCheckService(deps({ isOwnerPaused: () => { throw new Error('x'); } })).tick();
    expect(s.outcomes).toHaveLength(0);
    expect(s).toMatchObject({ lastPassComplete: false, lastReason: 'pause-unreadable', skipped: [{ conversationKey: KEY, reason: 'pause-unreadable' }] });
  });

  it('a real owner pause is a complete pass, listed as skipped', async () => {
    const s = await new MomentumWaitCheckService(deps({ isOwnerPaused: () => true })).tick();
    expect(s).toMatchObject({ lastPassComplete: true, outcomes: [], skipped: [{ conversationKey: KEY, reason: 'owner-paused' }] });
  });

  it('losing the lease drops the old pass instead of serving it as current', async () => {
    let lease = true;
    const svc = new MomentumWaitCheckService(deps({ holdsLease: () => lease }));
    expect((await svc.tick()).outcomes).toHaveLength(1);
    lease = false;
    expect(await svc.tick()).toMatchObject({ lastPassAt: null, lastReason: 'not-lease-holder', outcomes: [] });
  });

  it('reads a message-ref in the project’s own topic through the small model', async () => {
    let asked = '';
    const s = await new MomentumWaitCheckService(deps({
      readUnion: () => ({ complete: true, entries: [waitRec([{ type: 'message-ref', ref: 'telegram:150870/42' }])] }),
      smallModel: async (p) => { asked = p; return '{"answer":"still-waiting","why":"x"}'; },
    })).tick();
    expect(asked).toContain('<untrusted-data');
    expect(s.outcomes[0].couldNotCheck).toEqual([]);
  });

  it('refuses a message-ref outside the project’s own topic (no foreign-audience read)', async () => {
    let read = false;
    const s = await new MomentumWaitCheckService(deps({
      readUnion: () => ({ complete: true, entries: [waitRec([{ type: 'message-ref', ref: 'telegram:999/1' }])] }),
      readTelegramThread: () => { read = true; return []; },
    })).tick();
    expect(read).toBe(false);
    expect(s.outcomes[0].couldNotCheck).toEqual(['telegram:150870|message-ref:telegram:999/1']);
  });

  it('a small-model failure is couldn’t-check', async () => {
    const s = await new MomentumWaitCheckService(deps({
      readUnion: () => ({ complete: true, entries: [waitRec([{ type: 'message-ref', ref: 'telegram:150870/42' }])] }),
      smallModel: async () => { throw new Error('component-budget'); },
    })).tick();
    expect(s.outcomes[0].couldNotCheck).toEqual(['telegram:150870|message-ref:telegram:150870/42']);
  });

  it('does not run two passes at once', async () => {
    let release: () => void = () => {};
    const slow = new Promise<void>((r) => { release = r; });
    const svc = new MomentumWaitCheckService(deps({ deterministicReaders: { pr: async () => { await slow; return { ok: true, fingerprint: 'a', state: 'open' }; } } }));
    const first = svc.tick();
    const second = await svc.tick();
    expect(second.lastPassAt).toBeNull();
    release();
    expect((await first).lastPassComplete).toBe(true);
  });

  it('no durable spend block means no small-model call (couldn’t-check), and every pass settles its blocks', async () => {
    let called = false; let settled = 0;
    const s = await new MomentumWaitCheckService(deps({
      readUnion: () => ({ complete: true, entries: [waitRec([{ type: 'message-ref', ref: 'telegram:150870/42' }])] }),
      smallModel: async () => { called = true; return '{"answer":"still-waiting","why":"x"}'; },
      spend: { reserve: () => false, charge: () => {}, ...{ settleAll: () => { settled += 1; } }, settle: () => { settled += 1; }, reset: () => {} },
    })).tick();
    expect(called).toBe(false);
    expect(s.outcomes[0].couldNotCheck).toEqual(['telegram:150870|message-ref:telegram:150870/42']);
    expect(settled).toBe(1);
  });

  it('charges a call that ran, not one the queue refused', async () => {
    const { LlmQueueAdmissionError } = await import('../../src/monitoring/LlmQueue.js');
    const charges: number[] = [];
    const spend = { reserve: () => true, charge: (_c: string, n: number) => { charges.push(n); }, ...{ settleAll: () => {} }, settle: () => {}, reset: () => {} };
    const entries = [waitRec([{ type: 'message-ref', ref: 'telegram:150870/42' }])];
    await new MomentumWaitCheckService(deps({ readUnion: () => ({ complete: true, entries }), spend: spend as never })).tick();
    await new MomentumWaitCheckService(deps({ readUnion: () => ({ complete: true, entries }), spend: spend as never, smallModel: async () => { throw new LlmQueueAdmissionError('component-budget', 'x'); } })).tick();
    expect(charges).toEqual([0.25]);
  });

  it('a spend record is not a project', async () => {
    const spendRec = { origin: 'm', data: { recordType: 'momentum-spend', writerRole: 'server', conversationKey: 'momentum:spend', recordKey: 'momentum-spend:x', op: 'put', hlc: { physical: 1, logical: 0, node: 'm' }, body: {} } } as never;
    let asked: string[] = [];
    const s = await new MomentumWaitCheckService(deps({ readUnion: () => ({ complete: true, entries: [spendRec, waitRec([{ type: 'pr', ref: '1' }])] }), isOwnerPaused: (k) => { asked.push(k); return false; } })).tick();
    expect(asked).toEqual([KEY]);
    expect(s.outcomes).toHaveLength(1);
  });
});


describe('S12 §5: the lease holder\'s source-probe records', () => {
  const nodeRec: MomentumUnionEntry = { origin: 'm1', data: { recordType: 'milestone-node', writerRole: 'project-session', conversationKey: KEY, recordKey: 'milestone-node:1', op: 'put', hlc: { physical: 1, logical: 0, node: 'm1' }, body: { conversationKey: KEY, nodeId: 'n1', parentId: null, title: 't', result: 'r', check: { type: 'pr-merged', spec: '1' }, target: '2026-11-30T00:00:00Z', forecast: 'f', status: 'active', confidence: 'medium', dependsOn: [] } } };
  it('a failed read writes one probe record for the wait\'s lineage, through the given (gated) writer', async () => {
    const written: Array<{ type: string; body: Record<string, unknown> }> = [];
    const svc = new MomentumWaitCheckService(deps({
      readUnion: () => ({ complete: true, entries: [nodeRec, waitRec([{ type: 'pr', ref: '1' }])] }),
      deterministicReaders: { pr: async () => ({ ok: false, reason: 'offline' }) },
      writeProbe: (r) => { written.push(r); return { outcome: 'emitted' }; },
    }));
    await svc.tick();
    expect(written).toHaveLength(1);
    expect(written[0]).toMatchObject({ type: 'source-probe', body: { sourceId: 'pr:1', outcome: 'failed', reason: 'offline', at: NOW } });
    expect(String(written[0].body.lineage)).toMatch(/^[0-9a-f]{32}$/);
  });
  it('a healthy read with no failure before it writes nothing; no writer, nothing at all', async () => {
    const written: unknown[] = [];
    await new MomentumWaitCheckService(deps({ readUnion: () => ({ complete: true, entries: [nodeRec, waitRec([{ type: 'pr', ref: '1' }])] }), writeProbe: (r) => { written.push(r); return { outcome: 'emitted' }; } })).tick();
    expect(written).toEqual([]);
    const s = await new MomentumWaitCheckService(deps({ deterministicReaders: { pr: async () => ({ ok: false, reason: 'offline' }) } })).tick();
    expect(s.lastPassComplete).toBe(true);
  });
  it('does not publish results from a previous lease epoch after an async read', async () => {
    let epoch = 1;
    let written = 0;
    const svc = new MomentumWaitCheckService(deps({
      leaseEpoch: () => epoch,
      readUnion: () => ({ complete: true, entries: [nodeRec, waitRec([{ type: 'pr', ref: '1' }])] }),
      deterministicReaders: { pr: async () => {
        epoch += 1;
        return { ok: false, reason: 'offline' };
      } },
      writeProbe: () => { written++; return { outcome: 'emitted' }; },
    }));
    await svc.tick();
    expect(written).toBe(0);
  });
  it('a closed version gate stops the pass\'s probe writes and never fails the pass', async () => {
    let calls = 0;
    const s = await new MomentumWaitCheckService(deps({
      readUnion: () => ({ complete: true, entries: [nodeRec, waitRec([{ type: 'pr', ref: '1' }])] }),
      deterministicReaders: { pr: async () => ({ ok: false, reason: 'offline' }) },
      writeProbe: () => { calls++; return { outcome: 'gated:projectMomentumS12' }; },
    })).tick();
    expect(calls).toBe(1); expect(s.lastPassComplete).toBe(true);
  });
});

describe('S12b S4: resource evidence with no typed reader never builds an unknown streak', () => {
  const nodeRec: MomentumUnionEntry = { origin: 'm1', data: { recordType: 'milestone-node', writerRole: 'project-session', conversationKey: KEY, recordKey: 'milestone-node:1', op: 'put', hlc: { physical: 1, logical: 0, node: 'm1' }, body: { conversationKey: KEY, nodeId: 'n1', parentId: null, title: 't', result: 'r', check: { type: 'pr-merged', spec: '1' }, target: '2026-11-30T00:00:00Z', forecast: 'f', status: 'active', confidence: 'medium', dependsOn: [] } } };
  it('no reader for `resource`: no failed probe is written for it; a failed `pr` read beside it still is', async () => {
    const written: Array<{ type: string; body: Record<string, unknown> }> = [];
    await new MomentumWaitCheckService(deps({
      readUnion: () => ({ complete: true, entries: [nodeRec, waitRec([{ type: 'resource', ref: 'windows-pc' }, { type: 'pr', ref: '1' }])] }),
      deterministicReaders: { pr: async () => ({ ok: false, reason: 'offline' }) },
      writeProbe: (r) => { written.push(r); return { outcome: 'emitted' }; },
    })).tick();
    expect(written.map((w) => w.body.sourceId)).toEqual(['pr:1']);
  });
  it('with a typed resource reader wired, its failures are probes like any source', async () => {
    const written: Array<{ type: string; body: Record<string, unknown> }> = [];
    await new MomentumWaitCheckService(deps({
      readUnion: () => ({ complete: true, entries: [nodeRec, waitRec([{ type: 'resource', ref: 'windows-pc' }])] }),
      deterministicReaders: { resource: async () => ({ ok: false, reason: 'offline' }) },
      writeProbe: (r) => { written.push(r); return { outcome: 'emitted' }; },
    })).tick();
    expect(written.map((w) => w.body.sourceId)).toEqual(['resource:windows-pc']);
  });
});

describe('ordinary session waits', () => {
  const key = 'telegram:81', orderId = 'ord_' + 'b'.repeat(20);
  function waiting(entries: MomentumUnionEntry[] = [], missingLoop = false) {
    let epoch = 1, leader = true, complete = true, available = true, paused = false;
    let closedAt = '2026-09-12T00:00:00Z';
    let status = 'open', run = 'completed:failure', order = 'open', topic = 81, letter = false;
    const lines: string[] = [], reads: string[] = [];
    const service = new MomentumWaitCheckService(deps({
      readUnion: () => ({ complete, entries }), holdsLease: () => leader, leaseEpoch: () => epoch,
      isOwnerPaused: () => { if (missingLoop) throw Error('unavailable'); return paused; }, waitRepo: 'example/orchard',
      deterministicReaders: {
        pr: async id => {
          reads.push(id);
          if (status === 'same-head') {
            const reader = createEvidenceReaders({
              repo: 'example/orchard', now: Date.now, commitment: () => null, quotaAccount: () => null, localVerify: null,
              gh: async args => ({ code: 0, stderr: '', stdout: JSON.stringify({
                state: 'CLOSED', headRefOid: 'fixed', ...(args.at(-1)?.includes('closedAt') ? { closedAt } : {}),
              }) }),
            });
            return reader.pr!(id);
          }
          if (status === 'lost') return { ok: false, reason: 'timeout' };
          if (status === 'replaced') epoch++;
          return { ok: true, fingerprint: status, state: status === 'replaced' ? 'merged' : status, terminal: status !== 'open' };
        },
        'ci-run': async () => ({ ok: true, fingerprint: run, state: run, terminal: true }),
      },
      smallModel: async () => { throw new Error('ordinary waits never ask'); },
    }));
    service.connectSessionWaits?.({
      emit: (_, __, build) => {
        const data = build({ physical: NOW, logical: entries.length, node: 'a' }, 'a');
        if (data) entries.push({ data, origin: 'a' });
        return !!data;
      },
      tell: async (_, __, line) => { if (available) lines.push(line); return available; },
      order: async () => ({ block: { issuer: { conversationKey: 'telegram:' + topic }, createdAt: 'initial' },
        view: { state: order, closingEvent: { eventId: letter ? 'letter:27' : 'manual' } } } as never),
      commitment: () => ({ topicId: topic, status: 'verified', createdAt: 'initial' } as never),
    });
    return { service, entries, lines, reads, date: (at: string) => { closedAt = at; },
      file: (kind: 'pr' | 'ci-run' | 'commitment' | 'order', id: string, owns = true) =>
        service.sessionWaits?.register(key, { kind, id }, () => owns),
      controls: (l: boolean, c: boolean, a: boolean, p = false) => { leader = l; complete = c; available = a; paused = p; },
      change: (pr: string, ci = run) => { status = pr; run = ci; },
      owner: (id: number) => { topic = id; },
      close: (state: string, told: boolean) => { order = state; letter = told; },
    };
  }

  it('reports an earlier merge without new reads and refuses without the pause check', async () => {
    expect(await waiting([], true).file('pr', '18')).toBe(false);
    const w = waiting();
    await w.file('pr', '18');
    w.change('merged');
    await w.service.tick();
    expect(await w.file('pr', '18')).toEqual({ written: false, already: 'merged' });
    await w.service.tick();
    expect(w.reads).toEqual(['18']);
    expect(w.entries).toHaveLength(2);
  });

  it('reports a second closure at the same head after restart using its own event time', async () => {
    let w = waiting();
    await w.file('pr', '20');
    w.change('same-head');
    await w.service.tick();
    expect(w.lines).toHaveLength(1);
    expect(await w.file('pr', '20')).toEqual({ written: true, already: 'closed without merging' });
    await w.service.tick();
    expect(w.lines).toHaveLength(1);
    w.change('open');
    await w.service.tick();
    w = waiting(w.entries);
    w.change('same-head');
    w.date('2026-09-13T00:00:00Z');
    await w.service.tick();
    await w.service.tick();
    expect(w.lines).toEqual(['The result for pr 20 is closed without merging.']);
  });

  it('ends a repeated run wait after a day of unchanged evidence', async () => {
    const w = waiting();
    await w.file('ci-run', '21');
    await w.service.tick();
    await w.file('ci-run', '21');
    await w.service.tick();
    expect(w.lines).toHaveLength(1);
    (w.entries.at(-1)!.data.body as { at: number }).at -= 86_400_001;
    await w.service.tick();
    await w.service.tick();
    expect(w.lines).toHaveLength(2);
    expect(w.lines[1]).toContain('no change');
  });

  it('deduplicates an ordinary wait and retries unknown, idle and offline passes until acceptance', async () => {
    const w = waiting();
    expect(await w.file('pr', '19')).toBe(true);
    expect(await w.file('pr', '19')).toBe(true);
    expect(w.entries).toHaveLength(1);
    for (const state of ['lost', 'open', 'replaced']) {
      w.change(state);
      expect((await w.service.tick()).outcomes).toEqual([]);
    }
    w.change('merged');
    w.controls(true, true, false);
    await w.service.tick();
    expect(w.lines).toHaveLength(0);
    w.controls(true, true, true);
    await w.service.tick();
    await w.service.tick();
    expect(w.lines).toEqual(['The result for pr 19 is merged.']);
    expect(w.entries.map(e => e.data.recordType)).toEqual(['momentum-state', 'momentum-state']);
  });

  it('skips standby, partial reads and paused sessions and distinguishes closed from merged and a failed from a successful run', async () => {
    const w = waiting();
    expect(await w.file('pr', '20')).toBe(true);
    await w.file('ci-run', '21');
    w.change('closed');
    w.controls(false, true, true);
    await w.service.tick();
    w.controls(true, false, true);
    await w.service.tick();
    w.controls(true, true, true, true);
    await w.service.tick();
    expect(w.reads).toEqual([]);
    expect(w.lines).toEqual([]);
    w.controls(true, true, true);
    await w.service.tick();
    expect(w.lines.join(' ')).toContain('closed without merging');
    expect(w.lines.join(' ')).toContain('failure');
    w.change('closed', 'completed:success');
    await w.file('ci-run', '22');
    await w.service.tick();
    expect(w.lines.at(-1)).toContain('success');
  });

  it('refuses a foreign target or repository and rechecks the conversation before reporting', async () => {
    const w = waiting();
    expect(await w.file('pr', 'owner/repo#9')).toBe(false);
    expect(await w.file('pr', '9', false)).toBe(false);
    w.owner(82);
    expect(await w.file('order', orderId)).toBe(false);
    expect(await w.file('commitment', 'CMT-1')).toBe(false);
    w.owner(81);
    expect(await w.file('commitment', 'CMT-1')).toBe(true);
    w.owner(82);
    await w.service.tick();
    expect(w.lines).toEqual([]);
    w.owner(81);
    await w.service.tick();
    expect(w.lines[0]).toContain('verified');
  });

  it('closes silently on a letter and distinguishes a direct delivery from withdrawal', async () => {
    for (const [state, told] of [['delivered', true], ['delivered', false], ['withdrawn', false]] as const) {
      const w = waiting();
      expect(await w.file('order', orderId)).toBe(true);
      await w.service.tick();
      w.close(state, told);
      await w.service.tick();
      expect(w.entries).toHaveLength(2);
      expect(w.lines).toEqual(told ? [] : ['The result for order ' + orderId + ' is ' + state + '.']);
    }
  });
});

it('leaves a judge reservation open while checking the same exchange twice', async () => {
  const { MomentumSpendLedger } = await import('../../src/core/MomentumSpendLedger.js');
  let now = NOW;
  const spend = new MomentumSpendLedger({ holder: 'reader', readUnion: () => ({ complete: true, entries: [] }), emit: () => ({ outcome: 'emitted' }), capCents: () => 120, now: () => now });
  spend.reserve('momentum-judge', 3);
  let calls = 0;
  const svc = new MomentumWaitCheckService(deps({
    spend, now: () => now,
    readUnion: () => ({ complete: true, entries: [waitRec([{ type: 'message-ref', ref: `${KEY}/42` }])] }),
    smallModel: async () => { calls++; return '{"answer":"still-waiting"}'; },
  }));
  await svc.tick();
  spend.charge('momentum-judge', 3);
  spend.settle('momentum-judge');
  expect(spend.spentToday('momentum-judge')).toBe(3);
  now += 3_600_000;
  await svc.tick();
  expect(calls).toBe(1);
  expect(spend.spentToday('momentum-wait-check')).toBe(0.25);
});
