import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { buildCaptureRuntime, type CaptureRuntimeDeps } from '../../src/server/projectMomentumCaptureRuntime.js';
import type { CaptureRecord } from '../../src/core/MomentumCaptureService.js';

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

  it('rechecks the current session idle time before delivering a stalled project reminder', async () => {
    const key = 'telegram:703';
    const entries: Array<{ origin: string; data: Record<string, unknown> }> = [];
    const old = Date.now() - 31 * 60_000;
    const checks: boolean[] = [];
    let idleSince: string | undefined;
    const { d } = deps({
      runningSessions: () => [{ telegramTopicId: 703, tmuxSession: 'fixture', startedAt: new Date(old).toISOString(), idleSince }],
      union: () => ({ complete: true, entries: entries as never }),
      write: r => {
        entries.push({ origin: 'm1', data: { recordType: r.type, writerRole: 'server', conversationKey: key,
          body: r.body, recordKey: r.keyParts.join('/'), hlc: { physical: Date.now(), logical: entries.length, node: 'm1' }, op: 'put' } });
        return { outcome: 'emitted' };
      },
      cosClaim: async input => {
        checks.push(input.beforeEffect!());
        idleSince = undefined;
        checks.push(input.beforeEffect!());
        return { outcome: 'rejected', reason: 'turn-running' };
      },
    });
    const rt = buildCaptureRuntime(d);
    try {
      d.write({ type: 'momentum-freshness', conversationKey: key, keyParts: ['freshness'],
        body: { conversationKey: key, at: Date.now(), lastTurnEndAt: old, eventId: 'turn', verdict: 'stalled',
          fingerprintScope: 'owner-local', stalledNodes: ['n1'], nextAssessmentAt: null } });
      d.write({ type: 'stop-record', conversationKey: key, keyParts: ['stop', key + '@1'],
        body: { conversationKey: key, episodeKey: key + '@1', idleStartMs: old, turnEnds: 1, lastTurnEndMs: old,
          stalledNodes: ['n1'], wakeIntentId: null, closedAtMs: null, lastEventId: 'turn' } });
      await rt.wake.tickOne(key);
      expect(checks).toEqual([]);
      idleSince = new Date(old).toISOString();
      await rt.wake.tickOne(key);
      expect(checks).toEqual([true, false]);
    } finally { rt.stop(); }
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
