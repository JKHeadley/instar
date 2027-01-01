/**
 * Sessions page: what happens to files and text while Send is still uploading.
 * Runs the shipped console in jsdom. Files are dummies, every upload is held and
 * answered here, and the live connection is a stand-in: nothing leaves the test.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

type Answer = { status: number; body: unknown };
type Upload = { name: string; go: (a?: Answer) => void };
type Box = { value: string; readOnly: boolean; dispatchEvent(e: unknown): boolean };
type Button = { click(): void; disabled: boolean };
type Frame = { type: string; session?: string; text?: string; clientInputId?: string };

let dom: JSDOM;
let uploads: Upload[];
let sent: Frame[];
let reads: number; // files the page began to read: the first step of every upload
let socket: { onmessage?: (e: { data: string }) => void };

const until = (fn: () => unknown) => vi.waitFor(fn, { timeout: 5000, interval: 10 });
const find = <T,>(q: string) => dom.window.document.querySelector(q) as unknown as T;
const box = () => find<Box>('.sess-input');
const sendButton = () => find<Button>('button[data-send]');
const status = () => find<{ textContent: string }>('.sess-status').textContent;
const tray = () => [...dom.window.document.querySelectorAll('.sess-file > span')].map((n) => n.textContent);
const push = (m: unknown) => socket.onmessage!({ data: JSON.stringify(m) });
/** The machine says that the session can be typed into. */
const READY = { type: 'input_caps', session: 'demo', inputAck: 2, remoteInput: true };
const line = (name: string) => `[Attached file from the dashboard: /made-up/${name} (read it to see what I sent)]`;
const texts = () => sent.map((m) => m.text);

function add(...names: string[]) {
  const pick = find<{ dispatchEvent(e: unknown): boolean }>('[data-file]');
  Object.defineProperty(pick, 'files', { value: names.map((n) => new dom.window.File([`dummy ${n}`], n)), configurable: true });
  pick.dispatchEvent(new dom.window.Event('change'));
}
function press(key: 'ctrlKey' | 'metaKey') {
  box().dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', [key]: true, bubbles: true, cancelable: true }));
}
/** The machine confirms the newest message. */
const confirm = () => push({ type: 'input_ack', session: 'demo', success: true, clientInputId: sent.at(-1)!.clientInputId });
/** Send a message with these files; its first upload is then waiting for an answer. */
async function start(...names: string[]) {
  add(...names);
  box().value = 'first message';
  sendButton().click();
  expect(status()).toMatch(/^Attaching /); // otherwise the page says here why it did not begin
  await until(() => expect(uploads).toHaveLength(1));
}

beforeEach(async () => {
  uploads = []; sent = []; reads = 0;
  dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost:4040/dashboard/console/#/work/sessions?s=demo', pretendToBeVisual: true });
  dom.window.localStorage.setItem('instar_token', 't');
  Object.assign(dom.window, {
    Terminal: class { buffer = { active: { baseY: 0, viewportY: 0 } }; loadAddon() {} open() {} clear() {} onScroll() {} write() {} reset() {} scrollToBottom() {} dispose() {} },
    FitAddon: { FitAddon: class { fit() {} } },
  });
  const at = new Date(Date.now() - 600_000).toISOString();
  const demo = { id: 'uuid-1', name: 'demo', tmuxSession: 'demo', status: 'running', startedAt: at, platform: 'telegram', platformId: 1, platformName: 'Example', machineId: 'm1', machineNickname: 'Machine A', telemetry: { lastActivity: at, toolsUsed: [], eventCount: 1, subagentsSpawned: [] } };
  const table: Record<string, unknown> = {
    '/sessions': [demo], '/health': { project: { name: 'demo' } }, '/pool': { enabled: false, machines: [] },
    '/sessions?scope=pool': { sessions: [demo], pool: { enabled: false, selfMachineId: 'm1', selfMachineNickname: 'Machine A', machines: [], failed: [], duplicateTopics: [] } },
  };
  const answer = (a: Answer) => ({ ok: a.status === 200, status: a.status, json: async () => a.body });
  for (const [k, v] of Object.entries({
    window: dom.window, document: dom.window.document, location: dom.window.location, history: dom.window.history,
    localStorage: dom.window.localStorage, sessionStorage: dom.window.sessionStorage,
    FileReader: class extends dom.window.FileReader { readAsDataURL(file: never) { reads++; super.readAsDataURL(file); } },
    requestAnimationFrame: (fn: () => void) => setTimeout(fn, 0),
    WebSocket: class {
      readyState = 0; onopen?: () => void; onmessage?: (e: { data: string }) => void;
      constructor() { socket = this; setTimeout(() => { this.readyState = 1; this.onopen?.(); }, 0); }
      send(s: string) {
        const m = JSON.parse(s) as Frame;
        if (m.type === 'input') sent.push(m);
        // Like the server: only an open connection that asks for a session hears that it can be typed into.
        if (m.type === 'subscribe') setTimeout(() => push(READY), 0);
      }
      close() {}
    },
    fetch: async (url: string, opts?: { body?: string }) => {
      if (!url.endsWith('/attachments')) return url in table ? answer({ status: 200, body: table[url] }) : answer({ status: 404, body: {} });
      const name = JSON.parse(opts!.body!).filename as string;
      return answer(await new Promise<Answer>((r) => { uploads.push({ name, go: (a = { status: 200, body: { path: `/made-up/${name}` } }) => r(a) }); }));
    },
  })) vi.stubGlobal(k, v);
  vi.resetModules();
  await import('../../dashboard/console/console.js');
  await until(() => expect(box()).not.toBeNull());
  await until(() => expect(sendButton().disabled).toBe(false)); // the connection is open and the machine has answered
});

afterEach(() => { dom.window.close(); vi.unstubAllGlobals(); });

it('does not forward a delayed attachment to a replacement on the same terminal', async () => {
  await start('kite.txt');
  push({ type: 'sessions', sessions: [{ id: 'uuid-3', tmuxSession: 'demo', name: 'demo', status: 'running' }] });
  uploads[0].go();
  // The held fetch and its JSON response settle as microtasks before the next turn.
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(texts()).toEqual([]);
  expect(box().value).toBe('');
});

it('cancels a file-only send after typing and erasing in the reopened box', async () => {
  add('kite.txt');
  sendButton().click();
  await until(() => expect(uploads).toHaveLength(1));
  dom.window.location.hash = '#/work/sessions';
  await until(() => expect(box()).toBeNull());
  dom.window.location.hash = '#/work/sessions?s=demo';
  await until(() => expect(box()).not.toBeNull());
  for (const value of ['Replace the string.', '']) {
    box().value = value;
    box().dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  }
  uploads[0].go();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(texts()).toEqual([]);
  expect(box().value).toBe('');
});

describe('a session message whose files are still uploading', () => {
  it('goes out once with its files in order, and the box is free afterwards', async () => {
    await start('a.txt', 'b.txt');
    expect(status()).toBe('Attaching 2 files…');
    uploads[0].go();
    await until(() => expect(uploads).toHaveLength(2));
    uploads[1].go();
    await until(() => expect(texts()).toEqual([`first message\n${line('a.txt')}\n${line('b.txt')}`]));
    confirm();
    expect(box().value).toBe('');
    expect(box().readOnly).toBe(false);
    expect(sendButton().disabled).toBe(false);
    expect(tray()).toEqual([]);
  });

  it('a file added meanwhile stays for the next message', async () => {
    await start('a.txt');
    add('b.txt');
    uploads[0].go();
    await until(() => expect(texts()).toEqual([`first message\n${line('a.txt')}`]));
    expect(uploads.map((u) => u.name)).toEqual(['a.txt']);
    expect(tray()).toEqual(['b.txt']);
    confirm();
    box().value = 'second message';
    sendButton().click();
    await until(() => expect(uploads).toHaveLength(2));
    uploads[1].go();
    await until(() => expect(texts()[1]).toBe(`second message\n${line('b.txt')}`));
  });

  it.each(['ctrlKey', 'metaKey'] as const)('%s + Enter does not send it a second time', async (key) => {
    await start('a.txt');
    press(key);
    expect(reads).toBe(1); // an upload begins by reading the file, at once
    uploads[0].go();
    await until(() => expect(sent).toHaveLength(1));
    expect(uploads).toHaveLength(1);
  });

  it('the text box waits, also when the page hears from the machine meanwhile', async () => {
    await start('a.txt');
    expect(box().readOnly).toBe(true);
    push(READY);
    expect(box().readOnly).toBe(true);
    expect(sendButton().disabled).toBe(true);
  });

  it('a refused upload brings back text and files in the old order, before the ones added meanwhile', async () => {
    await start('a.txt', 'b.txt');
    add('c.txt');
    uploads[0].go();
    await until(() => expect(uploads).toHaveLength(2));
    uploads[1].go({ status: 413, body: { error: 'made-up reason' } });
    await until(() => expect(status()).toBe('Not sent: b.txt could not be attached (made-up reason). Your message is still here.'));
    expect(tray()).toEqual(['a.txt', 'b.txt', 'c.txt']);
    expect(box().value).toBe('first message');
    expect(box().readOnly).toBe(false);
    expect(sendButton().disabled).toBe(false);
    expect(sent).toEqual([]);
  });

  it('an answer nobody expects opens the box again too', async () => {
    await start('a.txt');
    uploads[0].go({ status: 200, body: null });
    await until(() => expect(status()).toContain('Not sent: a.txt could not be attached'));
    expect(tray()).toEqual(['a.txt']);
    expect(box().readOnly).toBe(false);
    expect(sendButton().disabled).toBe(false);
  });

  it('a file that cannot be read: nothing is sent, everything is still there', async () => {
    vi.stubGlobal('FileReader', class { onerror?: () => void; error = new Error('made up'); readAsDataURL() { setTimeout(() => this.onerror?.(), 0); } });
    add('a.txt');
    box().value = 'first message';
    sendButton().click();
    await until(() => expect(status()).toBe('Not sent: a.txt could not be attached (the file could not be read). Your message is still here.'));
    expect(tray()).toEqual(['a.txt']);
    expect(box().value).toBe('first message');
    expect(sendButton().disabled).toBe(false);
    expect(uploads).toEqual([]);
  });

  it('a file added while a message waits for its confirmation is not lost to Ctrl + Enter', async () => {
    box().value = 'first message';
    sendButton().click();
    await until(() => expect(sent).toHaveLength(1));
    add('b.txt');
    press('ctrlKey');
    expect(reads).toBe(0);
    expect(uploads).toEqual([]);
    confirm();
    expect(tray()).toEqual(['b.txt']);
  });

  it('the connection drops during the upload: nothing is sent, text and uploaded file stay in the box, a later file in the tray', async () => {
    await start('a.txt');
    add('b.txt');
    (socket as { onclose?: () => void }).onclose?.();
    uploads[0].go();
    await until(() => expect(box().value).toBe(`first message\n${line('a.txt')}`));
    expect(tray()).toEqual(['b.txt']);
    expect(sent).toEqual([]);
  });
});
