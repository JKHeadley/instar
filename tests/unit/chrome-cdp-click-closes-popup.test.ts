import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocketServer } from 'ws';
import { ChromeCdpReloginBrowser } from '../../src/core/ChromeCdpReloginBrowser.js';

// A sign-in window may close itself on the very click that finishes it. Chrome then drops the
// window's connection before it answers that click. Real Chrome does this only now and then, so
// a small local server with a main page and a popup ends the connection at a chosen command.

type Ends = { at: 'mousePressed' | 'mouseReleased' | 'never'; what: 'popup' | 'browser' | 'popup, but it stays listed' | 'popup, and the list is unreadable' };
const open: Array<() => void> = [];
afterEach(() => { for (const close of open.splice(0)) close(); });

async function withPopup(ends: Ends, button = true): Promise<{ browser: ChromeCdpReloginBrowser; sent: string[] }> {
  const sent: string[] = [];
  let popupOpen = true;
  const address = () => `127.0.0.1:${(server.address() as AddressInfo).port}`;
  const page = (id: string) => ({ id, type: 'page', url: `https://${id}.example/`, webSocketDebuggerUrl: `ws://${address()}/${id}` });
  const server = http.createServer((_req, res) => {
    if (!popupOpen && ends.what === 'popup, and the list is unreadable') { res.end('not a list'); return; }
    res.end(JSON.stringify([...(popupOpen || ends.what === 'popup, but it stays listed' ? [page('popup')] : []), page('main')]));
  });
  const sockets = new WebSocketServer({ server });
  const stop = () => { for (const s of sockets.clients) s.terminate(); server.close(); server.closeAllConnections(); };
  open.push(stop);
  sockets.on('connection', (socket, request) => {
    const from = request.url!.slice(1);
    socket.on('message', (raw) => {
      const { id, method, params } = JSON.parse(String(raw)) as { id: number; method: string; params: { type?: string; expression?: string } };
      if (method.startsWith('Input.')) sent.push(`${from} ${params.type}`);
      if (params.expression?.includes('requestSubmit')) sent.push(`${from} form submit`);
      if (params.type === ends.at) {
        popupOpen = false;
        if (ends.what === 'browser') stop(); else socket.terminate();
        return;
      }
      const value = params.expression?.includes('getBoundingClientRect') ? (button ? { x: 10, y: 10 } : null) : true;
      socket.send(JSON.stringify({ id, result: { result: { value } } }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const browser = new ChromeCdpReloginBrowser({ userDataDir: '/tmp/unused', chromePath: '/bin/true', operationTimeoutMs: 20_000 });
  // As open() leaves it: the main page is known, the popup came later.
  Object.assign(browser, {
    tcpPort: (server.address() as AddressInfo).port,
    tcpMainTarget: { id: 'main', wsUrl: page('main').webSocketDebuggerUrl },
    tcpTargetsAtOpen: new Set(['main']),
    tcpActiveTargetId: 'main',
  });
  return { browser, sent };
}

const outcome = (step: Promise<void>): Promise<string> => step.then(() => 'done', (error: Error) => error.message);
const oneClick = ['popup mouseMoved', 'popup mousePressed', 'popup mouseReleased'];

describe('ChromeCdpReloginBrowser: a click that closes its own window', () => {
  it('counts a filled field as submitted, once, when the button closes the popup', async () => {
    const { browser, sent } = await withPopup({ at: 'mouseReleased', what: 'popup' });
    expect(await outcome(browser.fillPublic('email', 'operator@example.com'))).toBe('done');
    expect(sent).toEqual(oneClick);
  });

  it('counts an account as chosen, once, when the choice closes the popup', async () => {
    const { browser, sent } = await withPopup({ at: 'mouseReleased', what: 'popup' });
    expect(await outcome(browser.chooseExpectedAccount('operator@example.com'))).toBe('done');
    expect(sent).toEqual(oneClick);
  });

  it.each(['browser', 'popup, but it stays listed', 'popup, and the list is unreadable'] as const)('still fails, and submits nothing again, when the click ends the %s', async (what) => {
    const { browser, sent } = await withPopup({ at: 'mouseReleased', what });
    expect(await outcome(browser.fillPublic('email', 'operator@example.com'))).toBe('cdp-closed');
    expect(sent).toEqual(oneClick);
  });

  it('still fails when the popup is gone before the button is released', async () => {
    const { browser } = await withPopup({ at: 'mousePressed', what: 'popup' });
    expect(await outcome(browser.chooseExpectedAccount('operator@example.com'))).toBe('cdp-closed');
  });

  it('still submits the form itself when there is no button', async () => {
    const { browser, sent } = await withPopup({ at: 'never', what: 'popup' }, false);
    expect(await outcome(browser.fillPublic('email', 'operator@example.com'))).toBe('done');
    expect(sent).toEqual(['popup form submit']);
  });

  it.each([[true, 'done'], [false, 'closed']])('over the pipe: popup gone %s, the step is %s', async (gone, expected) => {
    const browser = new ChromeCdpReloginBrowser({ userDataDir: '/tmp/unused', chromePath: '/bin/true', operationTimeoutMs: 20_000 });
    const sent: string[] = [];
    const sessions = new Map<string, object>([['main', {}], ['popup', {}]]);
    let answer: (raw: string) => void = () => {};
    const pipe = {
      open: true,
      send(raw: string): void {
        const { id, params, sessionId } = JSON.parse(raw) as { id: number; sessionId: string; params: { type?: string; expression?: string } };
        if (params.type) sent.push(`${sessionId} ${params.type}`);
        if (params.expression?.includes('requestSubmit')) sent.push(`${sessionId} form submit`);
        const value = params.expression?.includes('getBoundingClientRect') ? { x: 10, y: 10 } : true;
        const released = params.type === 'mouseReleased';
        if (released && gone) sessions.delete('popup');
        queueMicrotask(() => answer(JSON.stringify(released ? { id, error: { message: 'closed' } } : { id, result: { result: { value } } })));
      },
      onMessage(cb: (raw: string) => void): void { answer = cb; },
      onClose(): void {},
      close(): void {},
    };
    Object.assign(browser, { sessions, pageOrder: ['main', 'popup'], mainSessionId: 'main' });
    (browser as unknown as { attachTransport: (t: typeof pipe) => void }).attachTransport(pipe);
    expect(await outcome(browser.fillPublic('email', 'operator@example.com'))).toBe(expected);
    expect(sent).toEqual(oneClick);
  });
});
