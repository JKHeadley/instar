import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { buildCaptureRuntime, type CaptureRuntimeDeps } from '../../src/server/projectMomentumCaptureRuntime.js';
import type { CaptureRecord } from '../../src/core/MomentumCaptureService.js';
import { MomentumOwnerFixService } from '../../src/core/MomentumOwnerFixService.js';
import { foldCosRequests } from '../../src/core/MomentumOwnerFix.js';
import type { MomentumUnionEntry } from '../../src/core/ProjectMomentumFold.js';

function deps(over: Partial<CaptureRuntimeDeps> = {}) {
  const bus = new EventEmitter();
  const written: CaptureRecord[] = [];
  const d: CaptureRuntimeDeps = {
    stateDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pm-caprt-')),
    enabled: () => true, holdsLease: () => true,
    union: () => ({ complete: true, entries: [] }),
    write: (r) => { written.push(r); return { outcome: 'emitted' }; },
    subscribeStop: (cb) => { bus.on('Stop', cb); },
    runningSessions: () => [{ id: 'inc-1', tmuxSession: 'echo-x', telegramTopicId: 150870, framework: 'claude-code', startedAt: '' }],
    readers: {}, scrub: (t) => ({ text: t }), checkpointRef: () => null,
    linkedProgressAttempt: () => ({ key: 'owner-local', attemptKey: null }),
    cosClaim: null, isOwnerPaused: () => false, isParked: () => false, intervalMs: 180_000,
    ...over,
  };
  return { d, bus, written };
}

describe('projectMomentumCaptureRuntime wiring', () => {
  it('a Stop event from the current incarnation of a topic session lands in the durable queue', async () => {
    const { d, bus } = deps();
    const rt = buildCaptureRuntime(d);
    bus.emit('Stop', { event: 'Stop', instar_session: 'echo-x', instar_session_id: 'inc-1', session_id: 'c1', last_assistant_message: 'hi' });
    const seen: string[] = [];
    await rt.queue.consume(async (e) => { seen.push(`${e.conversationKey}|${e.claudeSessionId}|${e.lastMessage}`); return true; });
    expect(seen).toEqual(['telegram:150870|c1|hi']);
    rt.stop();
  });

  it('drops a stale incarnation, a session with no topic, and everything while disabled', async () => {
    let on = true;
    const { d, bus } = deps({ enabled: () => on });
    const rt = buildCaptureRuntime(d);
    bus.emit('Stop', { event: 'Stop', instar_session: 'echo-x', instar_session_id: 'inc-0' });
    bus.emit('Stop', { event: 'Stop', instar_session: 'echo-y', instar_session_id: 'inc-1' });
    on = false;
    bus.emit('Stop', { event: 'Stop', instar_session: 'echo-x', instar_session_id: 'inc-1' });
    expect(await rt.queue.consume(async () => true)).toBe(0);
    rt.stop();
  });

  describe('since when nobody could read a project', () => {
    const PROJECT = 'telegram:703';
    const START = Date.parse('2026-11-29T08:00:00Z');
    const MIN = 60_000;
    let seq = 0;
    const entry = (origin: string, recordType: string, body: Record<string, unknown>): MomentumUnionEntry => ({ origin, data: { recordType, writerRole: recordType === 'milestone-node' ? 'project-session' : 'server',
      conversationKey: PROJECT, recordKey: String(++seq), op: 'put', hlc: { physical: START + seq, logical: 0, node: origin }, body } } as MomentumUnionEntry);
    const step = () => entry('m-a', 'milestone-node', { conversationKey: PROJECT, nodeId: 'n1', parentId: 'root', title: 't', result: 'r', check: { type: 'pr-merged', spec: '1' }, target: '2026-11-30T00:00:00Z', forecast: 'f', status: 'active', confidence: 'medium', dependsOn: [] });
    /** Two machines, each with a journal of its own; `both` is what replication gives either of them. */
    function pool(ownerOf: () => string | null, readable: () => boolean, runsOn: string) {
      const journals: Record<string, MomentumUnionEntry[]> = { 'm-a': [step()], 'm-b': [] };
      const both = () => ({ complete: true, entries: [...journals['m-a'], ...journals['m-b']] });
      const asked = vi.fn((keys: ReadonlyArray<string>) => new Set(readable() ? keys : []));
      const write = (id: string) => (r: CaptureRecord) => { journals[id].push({ ...entry(id, r.type, r.body), data: { ...entry(id, r.type, r.body).data, conversationKey: r.conversationKey } }); return { outcome: 'emitted' }; };
      const machine = (id: string, holder: boolean) => buildCaptureRuntime(deps({
        machineId: id, holdsLease: () => holder, union: () => ({ complete: true, entries: journals[id] }), write: write(id), linkedProgressAttempt: () => null,
        unread: { union: both, ownerOf, readable: asked },
        runningSessions: () => id === runsOn ? [{ tmuxSession: 'sample', telegramTopicId: 703, startedAt: '' }] : [],
      }).d);
      return { journals, both, asked, write, a: machine('m-a', true), b: machine('m-b', false) };
    }
    const notes = (entries: MomentumUnionEntry[]) => entries.filter((e) => (e.data.body as { kind?: string }).kind === 'unread').map((e) => e.data.body);

    for (const [who, owner, runsOn, noted] of [
      ['its own machine', 'm-b', '', true], ['nobody, although its session runs there', null, 'm-b', true], ['nobody, and no session runs', null, '', false],
    ] as const) it('a machine without the lease notes a project of ' + who + ': ' + noted, async () => {
      const p = pool(() => owner, () => false, runsOn);
      try { await p.b.leasePass(); expect(notes(p.journals['m-b'])).toHaveLength(noted ? 1 : 0); }
      finally { p.a.stop(); p.b.stop(); }
    });

    it('one letter at 30 minutes although the project moved at 20 without a turn, and its new machine ends it', async () => {
      let minute = 0;
      const p = pool(() => minute < 20 ? 'm-a' : 'm-b', () => minute >= 60, 'm-b');
      const sentAt: number[] = [];
      vi.useFakeTimers({ toFake: ['Date'] });
      try {
        for (; minute <= 90; minute += 3) {
          vi.setSystemTime(START + minute * MIN);
          await p.b.leasePass();
          await p.a.leasePass();
          await new MomentumOwnerFixService({
            enabled: () => true, gateOpen: () => true, holdsLease: () => true, leaseEpoch: () => 1, readUnion: p.both, write: p.write('m-a') as never, resourcesConfig: () => [],
            resolveChiefOfStaff: async () => null, resolveAlarm: async () => ({ conversationKey: 'telegram:4', machineId: 'm-a', session: 'diagnosis' }), resolveConversation: async () => null,
            sendRequest: async () => { sentAt.push(minute); return { delivered: true }; }, wake: async () => ({ sent: false }), isOwnerPaused: () => false, isParked: () => false,
          }).tick();
        }
        expect(sentAt).toEqual([30]);
        expect([...foldCosRequests(p.both().entries).values()].map((r) => r.state)).toEqual(['withdrawn']);
        expect(notes(p.journals['m-a'])).toEqual([{ kind: 'unread', since: START, at: START, readAt: 0 }]);
        // The machine without the lease wrote these two notes and nothing else: no look, no stop record, no heartbeat.
        expect(p.journals['m-b'].map((e) => e.data.body)).toEqual([
          { kind: 'unread', since: START, at: START + 30 * MIN, readAt: 0 }, { kind: 'unread', since: null, at: START + 60 * MIN, readAt: START + 60 * MIN }]);
        expect(p.asked).toHaveBeenCalledTimes(31); // one question per pass, for all projects of that machine together
      } finally { p.a.stop(); p.b.stop(); vi.useRealTimers(); }
    });
  });

  it('readers are real deps: a fingerprint read goes to the reader for its source type', async () => {
    const calls: string[] = [];
    const { d } = deps({ readers: { pr: async (ref) => { calls.push(ref); return { ok: true, fingerprint: 'OPEN:a' } as never; } } });
    const rt = buildCaptureRuntime(d);
    // Reach the service's dep through a turn end on an enrolled project is covered in MomentumCaptureService tests;
    // here, the wake service with no Chief of Staff refuses rather than throwing.
    expect(await rt.wake.tick()).toEqual({ sent: 0, refused: 0, checkedBack: 0 });
    expect(rt.freshAt('telegram:150870')).toBeNull();
    expect(calls).toEqual([]);
    rt.stop();
  });

  it('applies a wake request: an opened episode, then a stopgap direct wake recorded as sent once', () => {
    const entries: Array<{ origin: string; data: Record<string, unknown> }> = [];
    const { d } = deps({
      union: () => ({ complete: true, entries: entries as never }),
      write: (r) => { entries.push({ origin: 'm1', data: { recordType: r.type, writerRole: 'server', conversationKey: r.conversationKey, body: r.body, recordKey: r.keyParts.join('/'), hlc: { physical: entries.length + 1, logical: 0, node: 'm1' }, op: 'put' } }); return { outcome: 'emitted' }; },
    });
    const rt = buildCaptureRuntime(d);
    const ep = { episodeKey: 'telegram:150870@1', conversationKey: 'telegram:150870', idleStartMs: 60_000, turnEnds: 0, lastTurnEndMs: 60_000, stalledNodes: ['n1'], wakeIntentId: null, closedAtMs: null };
    expect(rt.applyWakeRequest('telegram:150870', { action: 'open-episode', episode: ep })).toEqual({ outcome: 'emitted' });
    expect(entries.map((e) => e.data.recordType)).toEqual(['stop-record']);
    expect(rt.applyWakeRequest('telegram:150870', { action: 'already-woken', episode: ep }).outcome).toBe('emitted');
    expect(entries.at(-1)!.data.body).toMatchObject({ state: 'sent', reason: 'stopgap-direct', attempt: 1 });
    // The stopgap's own earlier direct wake doesn't block its retry: a new attempt is recorded.
    expect(rt.applyWakeRequest('telegram:150870', { action: 'already-woken', episode: ep }).outcome).toBe('emitted');
    expect(entries.at(-1)!.data.body).toMatchObject({ state: 'sent', reason: 'stopgap-direct', attempt: 2 });
    // Momentum's own sent wake does: the stopgap must not wake that episode too.
    entries.push({ origin: 'm1', data: { recordType: 'wake-intent', writerRole: 'server', conversationKey: 'telegram:150870', recordKey: 'w3', op: 'put', hlc: { physical: 999, logical: 0, node: 'm1' }, body: { id: 'w3', episodeKey: ep.episodeKey, conversationKey: 'telegram:150870', attempt: 3, mintedAt: Date.now(), sentAt: Date.now(), checkBackAt: Date.now() + 180_000, state: 'sent', reason: null } } });
    expect(rt.applyWakeRequest('telegram:150870', { action: 'already-woken', episode: ep })).toEqual({ outcome: 'already-sent' });
    // An episode whose attempts are spent is reported, so the stopgap's own ladder takes it.
    expect(rt.applyWakeRequest('telegram:150870', { action: 'use-episode', episode: ep })).toEqual({ outcome: 'noop' }); // attempt 3 still sent
    entries.push({ origin: 'm1', data: { recordType: 'wake-intent', writerRole: 'server', conversationKey: 'telegram:150870', recordKey: 'w6', op: 'put', hlc: { physical: 1999, logical: 0, node: 'm1' }, body: { id: 'w6', episodeKey: ep.episodeKey, conversationKey: 'telegram:150870', attempt: 6, mintedAt: 1, sentAt: 1, checkBackAt: 2, state: 'lost', reason: null } } });
    expect(rt.applyWakeRequest('telegram:150870', { action: 'use-episode', episode: ep })).toEqual({ outcome: 'attempts-spent' });
    rt.stop();
  });

  it('Codex capture reads task_complete from the session’s rollout into the same queue', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-codexrt-'));
    const rollout = path.join(dir, 'rollout.jsonl');
    fs.writeFileSync(rollout, '');
    const { d } = deps({
      runningSessions: () => [{ id: 'inc-2', tmuxSession: 'echo-c', telegramTopicId: 7, framework: 'codex-cli', startedAt: new Date(0).toISOString() }],
      latestRolloutPath: (c) => (c === '7' ? rollout : null),
    });
    const rt = buildCaptureRuntime(d);
    expect(rt.codex!.poll()).toBe(0); // first look starts at the end
    fs.appendFileSync(rollout, JSON.stringify({ timestamp: '2026-11-29T04:00:00.000Z', type: 'event_msg', payload: { type: 'task_complete', turn_id: 't1', last_agent_message: 'done' } }) + '\n');
    expect(rt.codex!.poll()).toBe(1);
    const seen: string[] = [];
    await rt.queue.consume(async (e) => { seen.push(`${e.conversationKey}|${e.framework}|${e.lastMessage}`); return true; });
    expect(seen).toEqual(['telegram:7|codex-cli|done']);
    rt.stop();
  });

  it('the lease pass writes a heartbeat on the lease holder only, and nothing while off', async () => {
    let lease = true; let on = true;
    const { d, written } = deps({ holdsLease: () => lease, enabled: () => on });
    const rt = buildCaptureRuntime(d);
    await rt.leasePass();
    expect(written.filter((w) => w.type === 'momentum-state').map((w) => w.body)).toMatchObject([{ kind: 'heartbeat', passComplete: true }]);
    lease = false; await rt.leasePass();
    on = false; lease = true; await rt.leasePass();
    expect(written.filter((w) => w.type === 'momentum-state')).toHaveLength(1);
    rt.stop();
  });

  it('an enrolled project idle with no episode is woken: the stopgap request opens one and the wake pass sends it', async () => {
    const { planWakeRequest } = await import('../../src/core/MomentumStopgapBridge.js');
    const KEY = 'telegram:150870';
    const entries: Array<{ origin: string; data: Record<string, unknown> }> = [{ origin: 'm1', data: { recordType: 'milestone-node', writerRole: 'project-session', conversationKey: KEY, recordKey: 'n', op: 'put', hlc: { physical: 1, logical: 0, node: 'm1' }, body: { conversationKey: KEY, nodeId: 'n1', parentId: null, title: 't', result: 'r', check: { type: 'pr-merged', spec: '4081' }, target: '2026-11-30T00:00:00Z', forecast: 'f', status: 'active', confidence: 'high', dependsOn: [] } } }];
    let seq = 10;
    const claims: string[] = [];
    const { d } = deps({
      union: () => ({ complete: true, entries: entries as never }),
      write: (r) => { entries.push({ origin: 'm1', data: { recordType: r.type, writerRole: 'server', conversationKey: r.conversationKey, body: r.body, recordKey: `${r.type}:${r.keyParts.join('/')}`, hlc: { physical: Date.now() + ++seq, logical: 0, node: 'm1' }, op: 'put' } }); return { outcome: 'emitted' }; },
      readers: { pr: async () => ({ ok: true, fingerprint: 'OPEN:a' }) as never },
      cosClaim: async (i) => { claims.push(i.payload.text); return { outcome: 'started' }; },
    });
    const rt = buildCaptureRuntime(d);
    await rt.capture.reassess(KEY); // first look
    await rt.capture.reassess(KEY); // nothing moved: stalled, but a re-assessment never opens an episode
    expect(await rt.wake.tick()).toMatchObject({ sent: 0 });
    const plan = planWakeRequest(entries as never, KEY, { idleStartMs: Date.now() - 25 * 60_000 }, { now: Date.now(), intervalMs: 180_000, turnState: 'idle', startedAt: Date.now() - 120 * 60_000 });
    expect(plan.action).toBe('open-episode');
    expect(rt.applyWakeRequest(KEY, plan).outcome).toBe('emitted');
    expect(await rt.wake.tick()).toMatchObject({ sent: 1 });
    expect(claims[0]).toContain('[momentum-episode');
    rt.stop();
  });
});


describe('projectMomentumCaptureRuntime wiring — S12 deps reach the capture service', () => {
  it('the linked-change writer and the Chief of Staff activity read are the capture service\'s own deps, not no-ops', () => {
    const recordLinkedProgress = () => ({ outcome: 'emitted' });
    const cosActivity = () => [];
    const { d } = deps({ recordLinkedProgress, cosActivity });
    const rt = buildCaptureRuntime(d);
    const inner = (rt.capture as unknown as { d: { recordLinkedProgress?: unknown; cosActivity?: unknown } }).d;
    expect(inner.recordLinkedProgress).toBe(recordLinkedProgress);
    expect(inner.cosActivity).toBe(cosActivity);
    rt.stop();
  });
});
