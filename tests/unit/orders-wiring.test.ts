/**
 * Tier 1 — the order wiring (docs/specs/orders-come-back.md, "Where orders live"):
 * finding a conversation's session in the pool listing, the bounded fan-out
 * read, the mesh reply reader, the ownership answers that allow a start, and
 * the order-write verb's fence class.
 */
import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { locateFromPoolListing, buildPeerOrderReader, buildPeerLedgerReader } from '../../src/orders/orderWiring.js';
import { readOrderWriteReply, claimAllowsStart, buildTopicStartPath, isSameOrInsideDir, buildBindingMatches, type TopicStartDeps } from '../../src/orders/orderBridge.js';
import { MESH_VERB_FENCE_CLASS } from '../../src/core/meshVerbFenceClass.js';
import { deriveOrderId } from '../../src/orders/orderModel.js';

describe('locateFromPoolListing', () => {
  const listing = {
    sessions: [
      { tmuxSession: 'echo-a', conversationRef: 'telegram:5', status: 'running' },
      { tmuxSession: 'echo-b', conversationRef: 'app:abc12345', status: 'running', machineId: 'm_peer', remote: true },
      { tmuxSession: 'echo-c', conversationRef: 'telegram:6', status: 'completed' },
    ],
    pool: { failed: [] },
  };

  it('finds a local session and a remote one with its machine', () => {
    expect(locateFromPoolListing(listing, 'telegram:5')).toEqual({ state: 'live', session: 'echo-a', machineId: 'local' });
    expect(locateFromPoolListing(listing, 'abc12345')).toEqual({ state: 'live', session: 'echo-b', machineId: 'm_peer' });
  });

  it('a finished session is not live', () => {
    expect(locateFromPoolListing(listing, 'telegram:6')).toEqual({ state: 'none' });
  });

  it('an asleep or unanswering registered machine blocks only when it matters', () => {
    const pool = {
      sessions: [],
      pool: {
        failed: [],
        asleepOrUnreachable: [{ machineId: 'm_sleep' }],
        machines: [
          { machineId: 'm_self', isSelf: true, sessionCount: 0, emptyState: { kind: 'online' } },
          { machineId: 'm_noaddr', sessionCount: 0, emptyState: { kind: 'unknown' } },
          { machineId: 'm_ok', sessionCount: 0, emptyState: { kind: 'online' } },
        ],
      },
    };
    // No known owner: every unread machine is a possible holder of the session.
    expect(locateFromPoolListing(pool, 'telegram:7').state).toBe('unknown');
    // The owner is read: an unrelated asleep machine does not block.
    expect(locateFromPoolListing(pool, 'telegram:7', ['m_ok'])).toEqual({ state: 'none' });
    expect(locateFromPoolListing(pool, 'telegram:7', ['m_noaddr']).state).toBe('unknown');
  });

  it('is unknown, never none, when a machine could not be read', () => {
    const out = locateFromPoolListing({ ...listing, pool: { failed: [{ machineId: 'm_dark' }] } }, 'telegram:7');
    expect(out.state).toBe('unknown');
    expect(locateFromPoolListing(null, 'telegram:7').state).toBe('unknown');
  });
});

describe('buildPeerOrderReader', () => {
  const good = {
    orderId: deriveOrderId('telegram:1', 'x'),
    issuer: { conversationKey: 'telegram:1', verified: true },
    assignee: { conversationKey: 'telegram:2' },
    expectedResult: 'report filed', kind: 'routine',
    dueAt: '2026-12-05T16:00:00.000Z', createdAt: '2026-12-05T12:00:00.000Z',
    history: [{ eventId: 'ev_1', originMachineId: 'm_peer', kind: 'create', at: '2026-12-05T12:00:00.000Z', actor: { conversationKey: 'telegram:1', verified: true } }],
  };

  it('treats 404 and 503 as holding no orders and other failures as unreadable', async () => {
    const reader = buildPeerOrderReader({
      peers: () => [{ machineId: 'a', url: 'u' }, { machineId: 'b', url: 'u' }, { machineId: 'c', url: 'u' }, { machineId: 'd', url: 'u' }, { machineId: 'e', url: 'u' }],
      fetchPeer: async (p) => {
        if (p.machineId === 'a') return { status: 200, json: async () => ({ schemaVersion: 1, orders: [good, { orderId: 'bad' }] }) };
        if (p.machineId === 'b') return { status: 404, json: async () => ({}) };
        if (p.machineId === 'c') return { status: 503, json: async () => ({}) };
        if (p.machineId === 'd') return { status: 500, json: async () => ({}) };
        return null;
      },
    });
    const out = await reader({});
    expect(out.copies.map((c) => c.machineId)).toEqual(['a']);
    // 'a' also sent a malformed copy, so it is named in the coverage line (SEC-203).
    expect(out.unreadable).toEqual(['a', 'd', 'e']);
  });

  it('skips a peer copy that fails the block shape checks (SEC-203)', async () => {
    const future = new Date(Date.now() + 24 * 60 * 60_000).toISOString();
    const bad = [
      { ...good, orderId: deriveOrderId('telegram:1', 'b1'), assignee: { conversationKey: 'telegram:2; rm -rf' } },
      { ...good, orderId: deriveOrderId('telegram:1', 'b2'), createdAt: future },
      { ...good, orderId: deriveOrderId('telegram:1', 'b3'), kind: 'urgent' },
      { ...good, orderId: deriveOrderId('telegram:1', 'b4'), history: [] },
    ];
    const reader = buildPeerOrderReader({
      peers: () => [{ machineId: 'a', url: 'u' }],
      fetchPeer: async () => ({ status: 200, json: async () => ({ schemaVersion: 1, orders: [good, ...bad] }) }),
    });
    const out = await reader({});
    expect(out.copies.map((c) => c.block.orderId)).toEqual([good.orderId]);
    // The machine that sent malformed copies is named in the coverage line.
    expect(out.unreadable).toEqual(['a']);
  });

  const many = (n: number) => Array.from({ length: n }, (_, i) => ({ ...good, orderId: deriveOrderId('telegram:1', `n${i}`) }))
    .sort((a, b) => (a.orderId < b.orderId ? -1 : 1));
  const reading = (answer: (after: string) => unknown) => {
    const asked: string[] = [];
    const read = buildPeerOrderReader({
      peers: () => [{ machineId: 'a', url: 'u' }],
      fetchPeer: async (_p, path) => {
        asked.push(path);
        return { status: 200, json: async () => answer(new URLSearchParams(path.split('?')[1]).get('after') ?? '') };
      },
    });
    return { read, asked };
  };

  it('reads a list of 3,500 orders to its end, page by page, and leaves none out', async () => {
    const all = many(3500);
    const { read, asked } = reading((after) => {
      const rest = all.filter((o) => o.orderId > after);
      return { schemaVersion: 1, orders: rest.slice(0, 2000), more: rest.length > 2000 };
    });
    const out = await read({ ref: 'PR 9' });
    expect(new Set(out.copies.map((c) => c.block.orderId)).size).toBe(3500);
    expect(out.unreadable).toEqual([]);
    expect(asked).toEqual(['/orders?scope=local&after=&ref=PR%209', `/orders?scope=local&after=${all[1999].orderId}&ref=PR%209`]);
  });

  it('takes the whole list of an older machine that knows no pages, in one read', async () => {
    const { read, asked } = reading(() => ({ schemaVersion: 1, orders: many(2500) }));
    const out = await read({});
    expect(out.copies).toHaveLength(2500);
    expect(out.unreadable).toEqual([]);
    expect(asked).toHaveLength(1);
  });

  it('names a machine whose list is not read to its end: a page that leads nowhere, or more than is taken', async () => {
    const stuck = reading(() => ({ schemaVersion: 1, orders: many(3), more: true }));
    expect((await stuck.read({})).unreadable).toEqual(['a']);
    expect(stuck.asked).toHaveLength(2);
    const huge = reading(() => ({ schemaVersion: 1, orders: many(20_001) }));
    const out = await huge.read({});
    expect(out.copies).toHaveLength(20_000);
    expect(out.unreadable).toEqual(['a']);
  });

  it('names a machine that stops answering after the first page, and keeps that page', async () => {
    const read = buildPeerOrderReader({
      peers: () => [{ machineId: 'a', url: 'u' }],
      fetchPeer: async (_p, path) => path.includes('after=&') || path.endsWith('after=')
        ? { status: 200, json: async () => ({ schemaVersion: 1, orders: many(3), more: true }) }
        : { status: 503, json: async () => ({}) },
    });
    const out = await read({});
    expect(out.copies).toHaveLength(3);
    expect(out.unreadable).toEqual(['a']);
  });

  it('caches for a minute', async () => {
    let t = 0;
    const fetchPeer = vi.fn(async () => ({ status: 200, json: async () => ({ schemaVersion: 1, orders: [] }) }));
    const reader = buildPeerOrderReader({ peers: () => [{ machineId: 'a', url: 'u' }], fetchPeer, now: () => t });
    await reader({}); await reader({});
    expect(fetchPeer).toHaveBeenCalledTimes(1);
    t = 61_000;
    await reader({});
    expect(fetchPeer).toHaveBeenCalledTimes(2);
  });
});

describe('order-write replies', () => {
  it('reads applied, refused and anything else as unreachable', () => {
    expect(readOrderWriteReply({ kind: 'applied', block: { orderId: 'o' } }).kind).toBe('applied');
    expect(readOrderWriteReply({ kind: 'refused', code: 'order-closed', message: 'm', status: 409 })).toEqual({ kind: 'refused', code: 'order-closed', message: 'm', status: 409 });
    expect(readOrderWriteReply({ kind: 'unreachable', reason: 'disabled' })).toEqual({ kind: 'unreachable', reason: 'disabled' });
    expect(readOrderWriteReply(null).kind).toBe('unreachable');
    expect(readOrderWriteReply({ ok: false, reason: 'no-handler' }).kind).toBe('unreachable');
  });

  it('a start proceeds only on the ownership answers the wake sequence accepts', () => {
    for (const ok of ['claimed', 'already-owned', 'dark', 'unwired'] as const) expect(claimAllowsStart(ok)).toBe(true);
    for (const no of ['owned-elsewhere', 'in-flight', 'lost', 'error'] as const) expect(claimAllowsStart(no)).toBe(false);
  });

  it('order-write is work, so a below-fence peer is never sent it and its writes are still accepted', () => {
    expect(MESH_VERB_FENCE_CLASS['order-write'].cls).toBe('work');
  });
});

describe('buildTopicStartPath', () => {
  function deps(over: Partial<TopicStartDeps> = {}) {
    const calls: string[] = [];
    const d: TopicStartDeps = {
      sessionForTopic: () => null,
      isAlive: () => false,
      claim: () => 'claimed',
      respawn: async (s, t) => { calls.push(`respawn:${s}:${t}`); },
      spawn: async (t) => { calls.push(`spawn:${t}`); },
      ...over,
    };
    return { d, calls };
  }

  it('a Slack channel and its thread keep separate routing keys and refuse every unsafe start', async () => {
    const thread = 'CDEMO:' + '1'.repeat(10) + '.' + '2'.repeat(6);
    const spawn = vi.fn(async (_id: string, _brief: string) => true);
    let block = '';
    const start = buildTopicStartPath(deps({
      isAlive: () => true,
      pickupTarget: key => block === 'gone' ? null : ({
        starting: () => block === 'starting',
        session: () => block === 'live' ? 'busy' : null,
        stopped: () => block === 'unreadable' ? 'unknown' : block === 'stopped',
        standDown: () => block === 'paused' ? 'intent' : null,
        bindingMatches: () => block !== 'bound',
        claim: () => block === 'peer' ? 'owned-elsewhere' : 'already-owned',
        spawn: async (brief, recheck) => {
          if (block === 'racing') block = 'starting';
          return recheck() && spawn(key.id, brief);
        },
      }),
    }).d);
    for (const id of ['CDEMO', thread]) {
      const run = () => start('slack:TDEMO:' + id, 'Inspect clay.', { since: new Date().toISOString() });
      for (const [cause, expected] of Object.entries({
        starting: 'already starting', racing: 'declined the start',
        live: 'already running', stopped: 'operator stopped', unreadable: 'could not be read',
        paused: 'stood this conversation down', bound: 'another project', peer: 'owned-elsewhere', gone: 'unavailable',
      })) {
        block = cause;
        expect(await run()).toEqual({ started: false, reason: expect.stringContaining(expected) });
      }
      expect(spawn).not.toHaveBeenCalled();
      block = '';
      expect((await run()).started).toBe(true);
      expect(spawn).toHaveBeenCalledWith(id, expect.stringContaining('Write nothing in the conversation'));
      spawn.mockClear();
    }
  });

  it('both Telegram starts measure the new stop from the decision and require a definite answer', async () => {
    const since = new Date(Date.now() - 60_000).toISOString();
    for (const live of [null, 'old']) {
      const reads: string[] = [];
      let result: boolean | 'unknown' = false;
      const launch = async (check?: () => boolean) => {
        result = 'unknown';
        if (check?.()) throw new Error('unreadable');
        result = true;
        if (check?.()) throw Object.assign(new Error('cancelled'), { code: 'PICKUP_STOPPED' });
      };
      const { d } = deps({
        sessionForTopic: () => live,
        operatorStoppedSince: (_, at) => { reads.push(at); return result; },
        spawn: (_, _brief, check) => launch(check),
        respawn: (_, _topic, _brief, check) => launch(check),
      });
      const earliest = Date.now();
      const outcome = await buildTopicStartPath(d)('telegram:5', 'Inspect the kiln.', { since });
      expect(reads).toEqual([since, expect.any(String), reads[1]]);
      expect(Date.parse(reads[1])).toBeGreaterThanOrEqual(earliest);
      expect(outcome).toEqual({ started: false, reason: expect.stringContaining('operator stopped') });
    }
  });

  it('restarts a dead registered session and spawns a never-started topic', async () => {
    const a = deps({ sessionForTopic: () => 'echo-x' });
    expect(await buildTopicStartPath(a.d)('telegram:5', 'brief')).toEqual({ started: true, reason: 'restarted its session' });
    expect(a.calls).toEqual(['respawn:echo-x:5']);
    const b = deps();
    expect((await buildTopicStartPath(b.d)('telegram:6', 'brief')).started).toBe(true);
    expect(b.calls).toEqual(['spawn:6']);
  });

  it('refuses, with a reason and without starting, on every reality check', async () => {
    const cases: Array<[Partial<TopicStartDeps>, string]> = [
      [{ sessionForTopic: () => 's', isAlive: () => true }, 'already running'],
      [{ operatorStoppedSince: () => true }, 'operator stopped'],
      [{ standDown: () => 'cos-intent-open' }, 'stood this conversation down'],
      [{ bindingMatches: () => false }, 'another project'],
      [{ claim: () => 'owned-elsewhere' }, 'owned-elsewhere'],
    ];
    for (const [over, reason] of cases) {
      const x = deps(over);
      const out = await buildTopicStartPath(x.d)('telegram:5', 'b', { since: '2026-12-05T00:00:00Z' });
      expect(out.started).toBe(false);
      expect(out.reason).toContain(reason);
      expect(x.calls).toEqual([]);
    }
    expect((await buildTopicStartPath(deps().d)('app:abcdefgh1', 'b')).reason).toContain('no start path');
  });

  it('a failed start is reported, not thrown', async () => {
    const x = deps({ spawn: async () => { throw new Error('limit'); } });
    expect(await buildTopicStartPath(x.d)('telegram:5', 'b')).toEqual({ started: false, reason: 'the start failed: limit' });
  });
});

describe('buildPeerLedgerReader', () => {
  it('collects rows from readable peers and skips the rest', async () => {
    const reader = buildPeerLedgerReader({
      peers: () => [{ machineId: 'a', url: 'u' }, { machineId: 'b', url: 'u' }],
      fetchPeer: async (p) => (p.machineId === 'a'
        ? { status: 200, json: async () => ({ schemaVersion: 1, rows: [{ key: 'k', state: 'sent', attempts: 1, at: 'x' }] }) }
        : { status: 500, json: async () => ({}) }),
    });
    expect((await reader()).map((r) => r.key)).toEqual(['k']);
  });
});

describe('the order start path hands the brief over as an internal notice (server.ts wiring)', () => {
  const src = fs.readFileSync(path.join(process.cwd(), 'src/commands/server.ts'), 'utf-8');
  const block = src.slice(src.indexOf('buildTopicStartPath({'), src.indexOf('buildTopicStartPath({') + 2500);

  it('a restart passes no latest message and the brief as internalNotice, silently', () => {
    expect(block).toContain('respawnSessionForTopic(sessionManager, tg, session, topicId, undefined, topicMemory, undefined, undefined, { internalNotice: brief, pickupStopped })');
  });

  it('a fresh start passes no latest message and the brief as internalNotice', () => {
    expect(block).toContain('spawnSessionForTopic(sessionManager, tg, name, topicId, undefined, topicMemory, undefined, undefined, undefined, { internalNotice: brief, pickupStopped })');
  });

  it('never passes the brief where a latest message goes', () => {
    const calls = block.match(/(?:re)?spawnSessionForTopic\(sessionManager, tg, [a-z]+, topicId, [^,]+,/g) ?? [];
    expect(calls).toHaveLength(2);
    for (const c of calls) expect(c.endsWith('topicId, undefined,')).toBe(true);
  });

  it('a fresh session shows the notice block with no telegram tag', () => {
    expect(src).toContain('newSessionParts.push(internalNoticeBlock ? internalNoticeBlock :');
  });

  it('a restart with history shows the notice block LAST, after the handoff instruction that can say "wait silently"', () => {
    const handoff = src.indexOf('parts.push(buildHandoffContinuationInstruction(openCommitments));');
    const notice = src.indexOf('parts.push(``, internalNoticeBlock);');
    expect(handoff).toBeGreaterThan(0);
    expect(notice).toBeGreaterThan(handoff);
    expect(notice - handoff).toBeLessThan(300);
  });

  it('respawn threads the notice through and never turns recovery text into a latest message beside it', () => {
    expect(src).toContain(': options?.internalNotice && !(typeof latestMessage === \'string\' && latestMessage.length > 0)\n      // An internal notice is delivered as its own block; recovery text joins it there, never as a latest message.\n      ? undefined');
    expect(src).toContain('...(options?.internalNotice ? { internalNotice: recoveryPrompt && !(typeof latestMessage === \'string\' && latestMessage.length > 0) ? `${recoveryPrompt}\\n\\n${options.internalNotice}` : options.internalNotice } : {}),');
  });

  it('a real latest message still wins over a notice', () => {
    expect(src).toMatch(/internalNoticeBlock = !silentStart && typeof spawnOpts\?\.internalNotice === 'string'[^;]*&& !\(typeof latestMessage === 'string' && latestMessage\.length > 0\)/);
  });
});

describe('project containment for the order start path', () => {
  it('compares by path component, never by string prefix', () => {
    expect(isSameOrInsideDir('/x/echo', '/x/echo')).toBe(true);
    expect(isSameOrInsideDir('/x/echo/', '/x/echo')).toBe(true);
    expect(isSameOrInsideDir('/x/echo/sub/deeper', '/x/echo')).toBe(true);
    expect(isSameOrInsideDir('/x/echo-2', '/x/echo')).toBe(false);
    expect(isSameOrInsideDir('/x/echo2', '/x/echo')).toBe(false);
    expect(isSameOrInsideDir('/x/echo-2/sub', '/x/echo')).toBe(false);
    expect(isSameOrInsideDir('/x', '/x/echo')).toBe(false);
    expect(isSameOrInsideDir('/x/echo/../other', '/x/echo')).toBe(false);
    expect(isSameOrInsideDir('/y/echo', '/x/echo')).toBe(false);
    expect(isSameOrInsideDir('/x/echo/..foo', '/x/echo')).toBe(true);
  });

  it('a bound topic starts only in its project or a project nested inside it; an unbound one anywhere', () => {
    const bindings: Record<string, { projectDir?: string }> = {
      '5': { projectDir: '/x/echo' },
      '6': {},
    };
    const inSibling = buildBindingMatches({ projectDir: '/x/echo-2', loadBindings: () => bindings });
    expect(inSibling(5)).toBe(false);
    expect(inSibling(6)).toBe(true);
    expect(inSibling(7)).toBe(true);
    expect(buildBindingMatches({ projectDir: '/x/echo', loadBindings: () => bindings })(5)).toBe(true);
    expect(buildBindingMatches({ projectDir: '/x/echo/nested', loadBindings: () => bindings })(5)).toBe(true);
    expect(buildBindingMatches({ projectDir: '/x/echo', loadBindings: () => undefined })(5)).toBe(true);
  });

  it('a sibling-bound topic is refused through the start path itself', async () => {
    const calls: string[] = [];
    const start = buildTopicStartPath({
      sessionForTopic: () => null,
      isAlive: () => false,
      claim: () => 'claimed',
      respawn: async () => { calls.push('respawn'); },
      spawn: async () => { calls.push('spawn'); },
      bindingMatches: buildBindingMatches({ projectDir: '/x/echo-2', loadBindings: () => ({ '5': { projectDir: '/x/echo' } }) }),
    } as unknown as TopicStartDeps);
    const out = await start('telegram:5', 'b');
    expect(out).toEqual({ started: false, reason: 'the conversation is bound to another project' });
    expect(calls).toEqual([]);
  });

  it('the production wiring uses the component-aware builder with this agent\'s project directory', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/commands/server.ts'), 'utf-8');
    const block = src.slice(src.indexOf('buildTopicStartPath({'), src.indexOf('buildTopicStartPath({') + 2500);
    expect(block).toContain('bindingMatches: _orderBridgeMod.buildBindingMatches({');
    expect(block).toContain('projectDir: config.projectDir,');
    expect(block).not.toMatch(/startsWith\(path\.resolve\(binding/);
  });
});

describe('an unreadable operator stop never lets a start through', () => {
  it('refuses with a plain reason when the stop record is unknown, and starts nothing', async () => {
    const calls: string[] = [];
    const start = buildTopicStartPath({
      sessionForTopic: () => null,
      isAlive: () => false,
      claim: () => 'claimed',
      operatorStoppedSince: () => 'unknown',
      respawn: async () => { calls.push('respawn'); },
      spawn: async () => { calls.push('spawn'); },
    } as unknown as TopicStartDeps);
    expect(await start('telegram:5', 'b', { since: '2026-12-05T00:00:00Z' })).toEqual({ started: false, reason: "the operator's stop record could not be read on this machine" });
    expect(calls).toEqual([]);
  });

  it('the production wiring answers unknown, not false, when the stop record is not wired', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/commands/server.ts'), 'utf-8');
    const block = src.slice(src.indexOf('buildTopicStartPath({'), src.indexOf('buildTopicStartPath({') + 2500);
    expect(block).toContain("operatorStoppedSince: (topicId, since) => (_sharedOperatorStopSince ? _sharedOperatorStopSince(topicId, since) : 'unknown'),");
  });
});

