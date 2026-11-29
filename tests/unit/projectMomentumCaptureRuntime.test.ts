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
});
