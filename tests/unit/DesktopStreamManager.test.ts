import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import http from 'node:http';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { DesktopStreamManager, desktopFrameIntervalMs, type DesktopStreamSession } from '../../src/server/DesktopStreamManager.js';
import { waitDeadlineMs } from '../helpers/loadScale.js';

describe('DesktopStreamManager', () => {
  const servers: http.Server[] = [];
  const managers: DesktopStreamManager[] = [];
  afterEach(async () => {
    for (const manager of managers.splice(0)) manager.closeAll();
    for (const server of servers.splice(0)) await new Promise<void>(resolve => server.close(() => resolve()));
  });

  async function connect(admit: () => Promise<DesktopStreamSession>, heldInputLivenessMs?: number) {
    const server = http.createServer();
    servers.push(server);
    const manager = new DesktopStreamManager(admit, heldInputLivenessMs);
    managers.push(manager);
    server.on('upgrade', (request, socket, head) => { void manager.handleUpgrade(request, socket, head); });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('missing address');
    const ws = new WebSocket(`ws://127.0.0.1:${address.port}/desktop-stream`);
    return { ws, manager };
  }

  it('keeps the 15-a-second pace unless a session asks for faster, bounded to 20 a second', () => {
    expect(desktopFrameIntervalMs(undefined)).toBe(67);
    expect(desktopFrameIntervalMs(Number.NaN)).toBe(67);
    expect(desktopFrameIntervalMs(50)).toBe(50);
    expect(desktopFrameIntervalMs(10)).toBe(50);
    expect(desktopFrameIntervalMs(200)).toBe(67);
  });

  /** The pauses the stream schedules between picture requests (load-independent). */
  async function pacingDelays(frameIntervalMs?: () => number | undefined): Promise<number[]> {
    const delays: number[] = [];
    const real = globalThis.setTimeout;
    let lastPaceTimerAt = Date.now();
    const spy = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void, ms?: number, ...rest: unknown[]) => {
      if (typeof ms === 'number' && ms >= 5 && ms <= 67) { delays.push(ms); lastPaceTimerAt = Date.now(); }
      return real(fn, ms, ...rest);
    }) as typeof setTimeout);
    try {
      const { ws, manager } = await connect(async () => ({
        grantId: `pace-${Math.random()}`, assertActive: async () => {},
        captureEncrypted: async () => Buffer.alloc(32, 1),
        ...(frameIntervalMs ? { frameIntervalMs } : {}),
        decryptCommand: data => JSON.parse(data.toString()), input: async () => {},
        revoke: async () => {}, release: () => {},
      }));
      await once(ws, 'open');
      await new Promise(resolve => real(resolve, 400));
      ws.close();
      // End this stream and wait until it has really stopped scheduling
      // ticks before the next measurement, so its 67 ms timers cannot land in
      // the next spy. A fixed pause was not enough: on loaded CI runners the
      // socket's close arrived late and the old stream kept ticking.
      manager.closeAll();
      const drainCap = Date.now() + 5000;
      do { await new Promise(resolve => real(resolve, 50)); }
      while (Date.now() - lastPaceTimerAt < 250 && Date.now() < drainCap);
    } finally { spy.mockRestore(); }
    return delays;
  }

  it('asks a faster video session for pictures more often than the default', async () => {
    const standard = await pacingDelays();
    const faster = await pacingDelays(() => 50);
    expect(standard.length).toBeGreaterThan(0);
    expect(faster.length).toBeGreaterThan(0);
    expect(Math.max(...standard)).toBeGreaterThan(50); // the default 67 ms pace
    expect(Math.max(...faster)).toBeLessThanOrEqual(50); // never slower than asked
  });

  it('refuses the upgrade when target admission fails', async () => {
    const { ws } = await connect(async () => { throw new Error('denied'); });
    const [error] = await once(ws, 'error') as [Error];
    expect(error.message).toContain('403');
  });

  it('sends a bounded binary frame and revokes on Stop', async () => {
    let active = true;
    let released = 0;
    const actions: unknown[] = [];
    const frame = Buffer.alloc(32, 7);
    const { ws } = await connect(async () => ({
      grantId: 'grant-1',
      assertActive: async () => { if (!active) throw new Error('revoked'); },
      captureEncrypted: async () => frame,
      decryptCommand: data => JSON.parse(data.toString()),
      input: async action => { actions.push(action); },
      revoke: async () => { active = false; },
      release: () => { released++; },
    }));
    await once(ws, 'open');
    const [data, binary] = await once(ws, 'message') as [Buffer, boolean];
    expect(binary).toBe(true);
    expect(Buffer.from(data)).toEqual(frame);
    ws.send(Buffer.from(JSON.stringify({ type: 'input', action: { kind: 'move', x: 0.5, y: 0.5 } })));
    await new Promise(resolve => setTimeout(resolve, 25));
    expect(actions).toEqual([{ kind: 'move', x: 0.5, y: 0.5 }]);
    ws.send(Buffer.from(JSON.stringify({ type: 'stop' })));
    await once(ws, 'close');
    expect(active).toBe(false);
    expect(released).toBe(1);
  });

  it('closes the screen when the grant is revoked externally', async () => {
    const releases: string[] = [];
    const { ws, manager } = await connect(async () => ({
      grantId: 'grant-2',
      assertActive: async () => {},
      captureEncrypted: async () => Buffer.alloc(32),
      decryptCommand: data => JSON.parse(data.toString()),
      input: async () => {},
      revoke: async () => {},
      release: reason => { releases.push(reason ?? 'none'); },
    }));
    await once(ws, 'open');
    manager.closeGrant('grant-2');
    await once(ws, 'close');
    expect(ws.readyState).toBe(WebSocket.CLOSED);
    expect(releases).toEqual(['terminal']);
  });

  it('marks an unexpected client transport loss resumable exactly once', async () => {
    const releases: string[] = [];
    const { ws } = await connect(async () => ({
      grantId: 'lost-transport', assertActive: async () => {},
      captureEncrypted: async () => Buffer.alloc(32),
      decryptCommand: data => JSON.parse(data.toString()),
      input: async () => {}, revoke: async () => {},
      release: reason => { releases.push(reason ?? 'none'); },
    }));
    await once(ws, 'open');
    ws.terminate();
    await once(ws, 'close');
    for (let i = 0; i < 20 && releases.length === 0; i++) await new Promise(resolve => setTimeout(resolve, 5));
    expect(releases).toEqual(['transport-lost']);
  });

  it('treats WebSocket parser rejection as terminal', async () => {
    const releases: string[] = [];
    const { ws } = await connect(async () => ({
      grantId: 'parser-error', assertActive: async () => {},
      captureEncrypted: async () => Buffer.alloc(32),
      decryptCommand: data => JSON.parse(data.toString()),
      input: async () => {}, revoke: async () => {},
      release: reason => { releases.push(reason ?? 'none'); },
    }));
    await once(ws, 'open');
    ws.send(Buffer.alloc(5_000)); // exceeds the server's WebSocket maxPayload
    await once(ws, 'close');
    expect(releases).toEqual(['terminal']);
  });

  it('survives a burst of pointer moves while preserving discrete clicks', async () => {
    const actions: Array<{ kind: string; x?: number }> = [];
    const { ws } = await connect(async () => ({
      grantId: 'burst', assertActive: async () => {},
      captureEncrypted: async () => Buffer.alloc(32),
      decryptCommand: data => JSON.parse(data.toString()),
      input: async action => {
        await new Promise(resolve => setTimeout(resolve, 8));
        actions.push(action);
      },
      revoke: async () => {}, release: () => {},
    }));
    await once(ws, 'open');
    for (let i = 0; i < 100; i++) {
      ws.send(Buffer.from(JSON.stringify({ type: 'input', action: { kind: 'move', x: i / 99, y: 0.5 } })));
    }
    for (let i = 0; i < 3; i++) {
      ws.send(Buffer.from(JSON.stringify({ type: 'input', action: { kind: 'click', x: i / 3, y: 0.5, button: 'left' } })));
    }
    await vi.waitFor(() => expect(actions.filter(action => action.kind === 'click')).toHaveLength(3), { timeout: waitDeadlineMs(5_000) });
    expect(ws.readyState).toBe(WebSocket.OPEN);
    expect(actions.filter(action => action.kind === 'move').at(-1)?.x).toBe(1);
    ws.send(Buffer.from(JSON.stringify({ type: 'stop' })));
    await once(ws, 'close');
  });

  it('preserves button boundaries and the last drag position through move coalescing', async () => {
    const actions: Array<{ kind: string; x?: number }> = [];
    const { ws } = await connect(async () => ({
      grantId: 'drag-order', assertActive: async () => {},
      captureEncrypted: async () => null,
      decryptCommand: data => JSON.parse(data.toString()),
      input: async action => {
        await new Promise(resolve => setTimeout(resolve, 10));
        actions.push(action);
      },
      revoke: async () => {}, release: () => {},
    }));
    await once(ws, 'open');
    const sendAction = (action: object) => ws.send(Buffer.from(JSON.stringify({ type: 'input', action })));
    sendAction({ kind: 'buttonDown', x: 0.1, y: 0.5, button: 'left' });
    for (let i = 0; i < 20; i++) sendAction({ kind: 'move', x: i / 20, y: 0.5 });
    sendAction({ kind: 'buttonUp', x: 0.95, y: 0.5, button: 'left' });
    sendAction({ kind: 'click', x: 0.9, y: 0.5, button: 'right' });
    for (let i = 0; i < 50 && actions.length < 4; i++) await new Promise(resolve => setTimeout(resolve, 10));
    expect(actions.map(action => action.kind)).toEqual(['buttonDown', 'move', 'buttonUp', 'click']);
    expect(actions[1].x).toBe(0.95);
    expect(ws.readyState).toBe(WebSocket.OPEN);
    ws.send(Buffer.from(JSON.stringify({ type: 'stop' })));
    await once(ws, 'close');
  });

  it('releases a held button by ending a half-open stream after missed authenticated liveness', async () => {
    const releases: string[] = [];
    const actions: string[] = [];
    const { ws } = await connect(async () => ({
      grantId: 'held-half-open', assertActive: async () => {}, captureEncrypted: async () => null,
      decryptCommand: data => JSON.parse(data.toString()),
      input: async action => { actions.push(action.kind); },
      revoke: async () => {}, release: reason => { releases.push(reason ?? 'none'); },
    }), 120);
    await once(ws, 'open');
    ws.send(Buffer.from(JSON.stringify({ type: 'input', action: {
      kind: 'buttonDown', x: 0.4, y: 0.5, button: 'left',
    } })));
    for (let i = 0; i < 20 && !actions.length; i++) await new Promise(resolve => setTimeout(resolve, 5));
    expect(actions).toEqual(['buttonDown']);
    ws.send(Buffer.from(JSON.stringify({ type: 'ping' })));
    await new Promise(resolve => setTimeout(resolve, 70));
    expect(ws.readyState).toBe(WebSocket.OPEN);
    await once(ws, 'close');
    expect(releases).toEqual(['terminal']);
  });

  it('keeps a held modifier alive with pings and releases it after the pings stop', async () => {
    // The time of the hold moves only by hand, so a stop of the computer cannot end it.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    onTestFinished(() => { vi.useRealTimers(); });
    const until = async (done: () => boolean) => {
      const end = Date.now() + waitDeadlineMs(5_000);
      while (!done()) {
        if (Date.now() > end) throw new Error('what the test waits for did not come');
        await new Promise(resolve => setImmediate(resolve));
      }
    };
    const releases: string[] = [];
    const actions: string[] = [];
    let pings = 0;
    const { ws } = await connect(async () => ({
      grantId: 'held-modifier', assertActive: async () => {}, captureEncrypted: async () => null,
      decryptCommand: data => JSON.parse(data.toString()),
      input: async action => { actions.push(action.kind); },
      touch: () => { pings++; },
      revoke: async () => {}, release: reason => { releases.push(reason ?? 'none'); },
    }), 120);
    await once(ws, 'open');
    ws.send(Buffer.from(JSON.stringify({ type: 'input', action: { kind: 'keyDown', key: 'Meta' } })));
    await until(() => actions.length === 1);
    await vi.advanceTimersByTimeAsync(100);
    ws.send(Buffer.from(JSON.stringify({ type: 'ping' })));
    await until(() => pings === 1);
    await vi.advanceTimersByTimeAsync(100);
    expect(releases).toEqual([]);
    expect(ws.readyState).toBe(WebSocket.OPEN);
    const ended = once(ws, 'close');
    await vi.advanceTimersByTimeAsync(20);
    await ended;
    expect(releases).toEqual(['terminal']);
  });

  it('drops one transient capture error and resumes frames', async () => {
    let captures = 0;
    const { ws } = await connect(async () => ({
      grantId: 'capture-retry', assertActive: async () => {},
      captureEncrypted: async () => {
        if (++captures === 1) throw new Error('transient screenshot timeout');
        return Buffer.alloc(32, 5);
      },
      decryptCommand: data => JSON.parse(data.toString()),
      input: async () => {}, revoke: async () => {}, release: () => {},
    }));
    await once(ws, 'open');
    const [frame] = await once(ws, 'message') as [Buffer];
    expect(Buffer.from(frame)).toEqual(Buffer.alloc(32, 5));
    expect(ws.readyState).toBe(WebSocket.OPEN);
    ws.send(Buffer.from(JSON.stringify({ type: 'stop' })));
    await once(ws, 'close');
  });

  it('keeps the stream open while a static desktop has no new frame', async () => {
    let captures = 0;
    const { ws } = await connect(async () => ({
      grantId: 'static-screen', assertActive: async () => {},
      captureEncrypted: async () => ++captures < 3 ? null : Buffer.alloc(32, 5),
      decryptCommand: data => JSON.parse(data.toString()),
      input: async () => {}, revoke: async () => {}, release: () => {},
    }));
    await once(ws, 'open');
    const [frame] = await once(ws, 'message') as [Buffer];
    expect(Buffer.from(frame)).toEqual(Buffer.alloc(32, 5));
    expect(captures).toBeGreaterThanOrEqual(3);
    expect(ws.readyState).toBe(WebSocket.OPEN);
    ws.send(Buffer.from(JSON.stringify({ type: 'stop' })));
    await once(ws, 'close');
  });

  it('commits only frames admitted by the bandwidth gate', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000);
    try {
      let captures = 0;
      let queued = 0;
      const { ws } = await connect(async () => ({
        grantId: 'budget-drop', assertActive: async () => {},
        captureEncrypted: async () => { captures++; return Buffer.alloc(1_300_000, 7); },
        frameQueued: () => { queued++; },
        decryptCommand: data => JSON.parse(data.toString()),
        input: async () => {}, revoke: async () => {}, release: () => {},
      }));
      await once(ws, 'open');
      await once(ws, 'message');
      for (let i = 0; i < 30 && captures < 2; i++) {
        await new Promise(resolve => setTimeout(resolve, 20));
      }
      expect(captures).toBeGreaterThan(1);
      expect(queued).toBe(1);
      expect(ws.readyState).toBe(WebSocket.OPEN);
      ws.send(Buffer.from(JSON.stringify({ type: 'stop' })));
      await once(ws, 'close');
    } finally { clock.mockRestore(); }
  });

  it('stops after three consecutive capture failures', async () => {
    let captures = 0;
    let releases = 0;
    const { ws } = await connect(async () => ({
      grantId: 'capture-failure-cap', assertActive: async () => {},
      captureEncrypted: async () => { captures++; throw new Error('screen capture unavailable'); },
      decryptCommand: data => JSON.parse(data.toString()),
      input: async () => {}, revoke: async () => {}, release: () => { releases++; },
    }));
    await once(ws, 'open');
    await once(ws, 'close');
    expect(captures).toBe(3);
    expect(releases).toBe(1);
  });

  it('bounds authenticated keyframe and fallback floods without resetting idle activity', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now()); // one interval, however long the test takes
    onTestFinished(() => { clock.mockRestore(); });
    let keyframes = 0;
    let fallbacks = 0;
    let inputs = 0;
    const { ws } = await connect(async () => ({
      grantId: 'video-command-bounds', assertActive: async () => {}, captureEncrypted: async () => null,
      decryptCommand: data => JSON.parse(data.toString()),
      requestKeyframe: () => { keyframes++; }, fallbackVideo: () => { fallbacks++; },
      input: async () => { inputs++; }, revoke: async () => {}, release: () => {},
    }));
    await once(ws, 'open');
    const send = (type: string) => ws.send(Buffer.from(JSON.stringify({ type })));
    for (let i = 0; i < 100; i++) send('keyframe');
    for (let i = 0; i < 100; i++) send('video-fallback');
    for (let i = 0; i < 100; i++) send('keyframe');
    ws.send(Buffer.from(JSON.stringify({ type: 'input', action: { kind: 'click', x: 0.5, y: 0.5, button: 'left' } })));
    await vi.waitFor(() => expect(inputs).toBe(1), { timeout: waitDeadlineMs(5_000) }); // sent last, so all before it was read
    expect(keyframes).toBe(1);
    expect(fallbacks).toBe(1);
    expect(ws.readyState).toBe(WebSocket.OPEN);
    send('stop');
    await once(ws, 'close');
  });
});
