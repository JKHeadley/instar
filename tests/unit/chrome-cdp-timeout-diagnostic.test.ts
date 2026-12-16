import { describe, expect, it } from 'vitest';
import { ChromeCdpReloginBrowser } from '../../src/core/ChromeCdpReloginBrowser.js';

// #4737: the passkey fixture file failed seven times with a bare `cdp-timeout:Target.setAutoAttach`,
// and no record said which call it was or how long it really waited. The timeout message now keeps
// its prefix and adds where the command went, its limit, and the real elapsed time. These tests
// drive send() against a transport that never answers (no Chrome). Limits are unchanged.

interface Sent { id: number; method: string; sessionId?: string }

function silent(operationTimeoutMs: number): { browser: ChromeCdpReloginBrowser; sent: Sent[]; send: (method: string, sessionId?: string, timeoutMs?: number) => Promise<unknown> } {
  const browser = new ChromeCdpReloginBrowser({ userDataDir: '/tmp/unused', chromePath: '/bin/true', operationTimeoutMs });
  const sent: Sent[] = [];
  (browser as unknown as { transport: unknown }).transport = { open: true, send: (raw: string) => { sent.push(JSON.parse(raw) as Sent); }, close: () => {} };
  const priv = browser as unknown as { send: (method: string, params?: Record<string, unknown>, sessionId?: string, timeoutMs?: number) => Promise<unknown> };
  return { browser, sent, send: (method, sessionId, timeoutMs) => priv.send.call(browser, method, {}, sessionId, timeoutMs) };
}

describe('ChromeCdpReloginBrowser: a CDP timeout says where it went and how long it waited', () => {
  it('a browser-level command (the launch handshake) names the browser, its limit and the elapsed time', async () => {
    const s = silent(1_000);
    // An explicit limit distinct from the configured default, so a substituted default is caught.
    const err = await s.send('Target.setAutoAttach', undefined, 1_200).then(() => null, (e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err!.message.startsWith('cdp-timeout:Target.setAutoAttach ')).toBe(true); // the prefix existing readers see
    const m = /^cdp-timeout:Target\.setAutoAttach \(to browser, limit 1200 ms, elapsed (\d+) ms\)$/.exec(err!.message);
    expect(m).not.toBeNull();
    expect(Number(m![1])).toBeGreaterThanOrEqual(1_190); // timers may fire a hair early on some platforms
    expect(s.sent).toHaveLength(1);
    expect(s.sent[0].sessionId).toBeUndefined();
  });

  it('a command to an attached target names its session and uses the operation limit', async () => {
    const s = silent(1_000);
    const err = await s.send('Target.setAutoAttach', 'S1').then(() => null, (e: Error) => e);
    expect(err!.message).toMatch(/^cdp-timeout:Target\.setAutoAttach \(to session, limit 1000 ms, elapsed \d+ ms\)$/);
    expect(s.sent[0].sessionId).toBe('S1');
  });

  it('elapsed reports a late timer: an event loop blocked past the limit shows elapsed above it', async () => {
    const s = silent(1_000);
    const p = s.send('Runtime.enable', undefined, 1_000).then(() => null, (e: Error) => e);
    // Hold this thread past the limit without spinning a CPU: a bounded wait on a private buffer.
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1_600);
    const err = await p;
    const elapsed = Number(/elapsed (\d+) ms/.exec(err!.message)![1]);
    expect(elapsed).toBeGreaterThanOrEqual(1_550);
  });
});
