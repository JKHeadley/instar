import { afterAll, afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { CONNECT_ATTEMPT_WINDOW_MS, widenConnectAttemptWindow } from '../../src/core/connectAttemptWindow.js';

const server = http.createServer((_req, res) => { res.end('ok'); });
const listening = new Promise<number>(resolve => server.listen(0, '127.0.0.1', () => resolve((server.address() as net.AddressInfo).port)));
const before = net.getDefaultAutoSelectFamilyAttemptTimeout();
afterEach(() => { net.setDefaultAutoSelectFamilyAttemptTimeout(before); });
afterAll(() => { server.close(); });

/**
 * A connection that takes longer than Node's default window, without a slow network: the connect
 * starts in the first immediate and the event loop is held in the second, so the window's timer is
 * due before the finished connect is seen. Same method as telegram-connect-attempt-window.test.ts,
 * but no window is passed: the process default is what is under test.
 */
function connectThroughPause(port: number, pauseMs: number): Promise<{ ok: boolean; code?: string }> {
  const blockList = new net.BlockList();
  blockList.addAddress('::1', 'ipv6');
  return new Promise(resolve => {
    setImmediate(() => {
      const socket = net.connect({ host: 'dual.test', port, blockList, autoSelectFamily: true,
        lookup: (_host, _options, callback) => (callback as unknown as (e: null, a: Array<{ address: string; family: number }>) => void)(null, [
          { address: '127.0.0.1', family: 4 }, { address: '::1', family: 6 }]) });
      socket.once('connect', () => { socket.destroy(); resolve({ ok: true }); });
      socket.once('error', error => resolve({ ok: false, code: (error as NodeJS.ErrnoException).code }));
    });
    setImmediate(() => { const until = Date.now() + pauseMs; while (Date.now() < until); });
  });
}

describe('connect attempt window', () => {
  it('a healthy 400 ms connection fails on Node\'s default and succeeds after the change', async () => {
    const port = await listening;
    net.setDefaultAutoSelectFamilyAttemptTimeout(250);
    expect(await connectThroughPause(port, 400)).toEqual({ ok: false, code: 'ETIMEDOUT' });
    expect(widenConnectAttemptWindow()).toBe(CONNECT_ATTEMPT_WINDOW_MS);
    expect(await connectThroughPause(port, 400)).toEqual({ ok: true });
  }, 30_000);

  it('keeps a value someone chose, and can be called again', () => {
    net.setDefaultAutoSelectFamilyAttemptTimeout(900);
    expect(widenConnectAttemptWindow()).toBe(900);
    net.setDefaultAutoSelectFamilyAttemptTimeout(250);
    widenConnectAttemptWindow();
    expect(widenConnectAttemptWindow()).toBe(CONNECT_ATTEMPT_WINDOW_MS);
  });

  it('an address with no listener is still left at once', async () => {
    const port = await listening;
    net.setDefaultAutoSelectFamilyAttemptTimeout(60_000);
    const ok = await new Promise<boolean>((resolve) => {
      const socket = net.connect({ host: 'dual.test', port, autoSelectFamily: true,
        lookup: (_host, _options, callback) => (callback as unknown as (e: null, a: Array<{ address: string; family: number }>) => void)(null, [
          { address: '::1', family: 6 }, { address: '127.0.0.1', family: 4 }]) });
      socket.once('connect', () => { socket.destroy(); resolve(true); });
      socket.once('error', () => resolve(false));
    });
    expect(ok).toBe(true);
  }, 30_000);

  it('every instar process applies it before its command runs', () => {
    const cli = fs.readFileSync(new URL('../../src/cli.ts', import.meta.url), 'utf8');
    const call = cli.indexOf('\nwidenConnectAttemptWindow();');
    expect(call).toBeGreaterThan(-1);
    expect(call).toBeLessThan(cli.indexOf('\nprogram.parse();'));
  });
});
