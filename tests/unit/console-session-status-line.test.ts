/**
 * Sessions page: the line under a message says what is true now. "Sending…" goes with the
 * answer; the reason why something was not sent stays over a break in the connection.
 * Runs the shipped console in jsdom; the live connection is a stand-in, nothing leaves the test.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

type Answer = { status: number; body: unknown };
type Box = { value: string; dispatchEvent(e: unknown): boolean };
type Button = { click(): void; disabled: boolean };
type Frame = { type: string; text?: string; key?: string; clientInputId?: string };

let dom: JSDOM;
let sent: Frame[];
let poolRows: unknown[]; // the slower list of all computers
let poolReads: number;
let answers: boolean; // the machine says what it can do as soon as it is asked for the session
let socket: { readyState: number; onmessage?: (e: { data: string }) => void; onclose?: () => void };

const until = (fn: () => unknown) => vi.waitFor(fn, { timeout: 10_000, interval: 10 });
const find = <T,>(q: string) => dom.window.document.querySelector(q) as unknown as T;
const box = () => find<Box>('.sess-input');
const sendButton = () => find<Button>('button[data-send]');
const status = () => find<{ textContent: string }>('.sess-status').textContent;
const push = (m: unknown) => socket.onmessage!({ data: JSON.stringify(m) });
/** The machine says that the session can be typed into. */
const READY = { type: 'input_caps', session: 'demo', inputAck: 2, remoteInput: true };
const answerLast = (m: object) => push({ session: 'demo', clientInputId: sent.at(-1)!.clientInputId, ...m });
const PAUSED = 'Live output paused, reconnecting.';
const SWITCHED_OFF = 'Not sent: typing into sessions on another machine is switched off on that machine. Your text is still here.';
const AWAY = 'Not sent: live updates were paused. Your text is still here.';

const send = (text = 'first message') => { box().value = text; sendButton().click(); };
const ctrlEnter = () => box().dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true }));
const breakOff = () => { const old = socket; old.readyState = 3; old.onclose!(); return old; };
/** The page connects again by itself after about a second. */
async function comeBack(old: unknown) {
  await until(() => expect(socket).not.toBe(old));
  if (answers) await until(() => expect(sendButton().disabled).toBe(false));
  else await until(() => expect(socket.readyState).toBe(1));
}

beforeEach(async () => {
  sent = []; answers = true;
  dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost:4040/dashboard/console/#/work/sessions?s=demo', pretendToBeVisual: true });
  dom.window.localStorage.setItem('instar_token', 't');
  Object.assign(dom.window, {
    Terminal: class { buffer = { active: { baseY: 0, viewportY: 0 } }; loadAddon() {} open() {} clear() {} onScroll() {} write() {} reset() {} scrollToBottom() {} dispose() {} },
    FitAddon: { FitAddon: class { fit() {} } },
  });
  const at = new Date(Date.now() - 600_000).toISOString();
  const demo = { id: 'uuid-1', name: 'demo', tmuxSession: 'demo', status: 'running', startedAt: at, platform: 'telegram', platformId: 1, platformName: 'Example', machineId: 'm1', machineNickname: 'Machine A', telemetry: { lastActivity: at, toolsUsed: [], eventCount: 1, subagentsSpawned: [] } };
  const other = { ...demo, id: 'uuid-2', name: 'orchard', tmuxSession: 'orchard', platformId: 2 };
  poolRows = [demo, other]; poolReads = 0;
  const table: Record<string, unknown> = {
    '/dashboard/unlock': { token: 'fresh' },
    '/work-board': { lanes: [{ lane: 'waiting-on-you', cards: [] }] },
    '/sessions': [demo], '/health': { project: { name: 'demo' } }, '/pool': { enabled: false, machines: [] },
    '/sessions?scope=pool': { sessions: poolRows, pool: { enabled: false, selfMachineId: 'm1', selfMachineNickname: 'Machine A', machines: [], failed: [], duplicateTopics: [] } },
  };
  const answer = (a: Answer) => ({ ok: a.status === 200, status: a.status, json: async () => a.body });
  for (const [k, v] of Object.entries({
    window: dom.window, document: dom.window.document, location: dom.window.location, history: dom.window.history,
    localStorage: dom.window.localStorage, sessionStorage: dom.window.sessionStorage,
    requestAnimationFrame: (fn: () => void) => setTimeout(fn, 0),
    WebSocket: class {
      readyState = 0; onopen?: () => void; onmessage?: (e: { data: string }) => void;
      constructor() { socket = this; setTimeout(() => { this.readyState = 1; this.onopen?.(); }, 0); }
      send(s: string) {
        const m = JSON.parse(s) as Frame;
        if (m.type === 'input') sent.push(m);
        // Like the server: only an open connection that asks for a session hears that it can be typed into.
        if (m.type === 'subscribe' && answers) setTimeout(() => push(READY), 0);
      }
      close() {}
    },
    fetch: async (url: string) => (url === '/sessions?scope=pool' && poolReads++, url in table ? answer({ status: 200, body: table[url] }) : answer({ status: 404, body: {} })),
  })) vi.stubGlobal(k, v);
  vi.resetModules();
  await import('../../dashboard/console/console.js');
  await until(() => expect(box()).not.toBeNull());
  await until(() => expect(sendButton().disabled).toBe(false)); // the connection is open and the machine has answered
});

afterEach(() => { dom.window.close(); vi.unstubAllGlobals(); });

const edit = (value: string) => {
  box().value = value;
  box().dispatchEvent(new dom.window.Event('input', { bubbles: true }));
};
const open = async (key: string) => {
  dom.window.location.hash = '#/work/sessions?s=' + key;
  await until(() => expect(find('[data-open="' + key + '"] .sess-input')).not.toBeNull());
};

it('keeps unsent edits in their own session across the Board and forgets only the submitted text', async () => {
  const draft = '  Fold the map.\nKeep the blue edge.  ';
  edit(draft);
  dom.window.location.hash = '#/work/board';
  await until(() => expect(box()).toBeNull());
  await open('orchard');
  expect(box().value).toBe('');
  edit('Count the pears.');
  await open('demo');
  expect(box().value).toBe(draft);
  expect(find<{ rows: number }>('.sess-input').rows).toBe(2);
  expect(sent).toEqual([]);
  for (const store of [dom.window.localStorage, dom.window.sessionStorage]) {
    expect(JSON.stringify(store)).not.toContain('Fold the map');
  }

  sendButton().click();
  expect(sent.map((m) => m.text)).toEqual([draft]);
  await open('orchard');
  answerLast({ type: 'input_ack', success: true });
  expect(box().value).toBe('Count the pears.');
  edit('');
  await open('demo');
  expect(box().value).toBe('');
  await open('orchard');
  expect(box().value).toBe('');
  expect(sent).toHaveLength(1);
});

it('keeps a definite refusal through a second visit to another session', async () => {
  edit('Sort the tiles.');
  sendButton().click();
  await open('orchard');
  answerLast({ type: 'error', code: 'input-not-allowed' });
  expect(box().value).toBe('');
  await open('demo');
  expect(box().value).toBe('Sort the tiles.');
  await open('orchard');
  await open('demo');
  expect(box().value).toBe('Sort the tiles.');
  expect(sent).toHaveLength(1);
});

it('replaces the open box when a new session takes the same terminal', () => {
  edit('Keep the violet spool.');
  push({ type: 'sessions', sessions: [{ id: 'uuid-3', tmuxSession: 'demo', name: 'demo', status: 'running' }] });
  expect(box().value).toBe('');
  expect(sent).toEqual([]);
});

it('keeps the edit of a session the pool list learns about later, until another one takes its terminal', async () => {
  const live = (id: string) => push({ type: 'sessions', sessions: [
    { id: 'uuid-1', tmuxSession: 'demo', name: 'demo', status: 'running' },
    { id, tmuxSession: 'plum', name: 'plum', status: 'running' },
  ] });
  live('uuid-4'); // only the live list knows it, and that one names no computer
  await open('plum');
  edit('Stew the plums.');
  poolRows.push({ id: 'uuid-4', tmuxSession: 'plum', name: 'plum', status: 'running', machineId: 'm1', machineNickname: 'Machine A' });
  const before = poolReads;
  dom.window.location.hash = '#/work/board';
  await until(() => expect(box()).toBeNull());
  await open('plum');
  await until(() => expect(poolReads).toBeGreaterThan(before));
  live('uuid-4');
  expect(box().value).toBe('Stew the plums.');
  live('uuid-5');
  expect(box().value).toBe('');
  expect(sent).toEqual([]);
});

it('does not return a late refusal to a replacement after navigation', async () => {
  send('Fold the ribbon.');
  await open('orchard');
  push({ type: 'sessions', sessions: [
    { id: 'uuid-3', tmuxSession: 'demo', name: 'demo', status: 'running' },
    { id: 'uuid-2', tmuxSession: 'orchard', name: 'orchard', status: 'running' },
  ] });
  answerLast({ type: 'error', code: 'input-not-allowed' });
  await open('demo');
  expect(box().value).toBe('');
  expect(sent).toHaveLength(1);
});

it('forgets edits and refused messages on another tab signing out before a same-page unlock', async () => {
  send('Cut the blue thread.');
  await open('orchard');
  answerLast({ type: 'error', code: 'input-not-allowed' });
  edit('Put the needle away.');
  dom.window.localStorage.removeItem('instar_token');
  dom.window.dispatchEvent(new dom.window.StorageEvent('storage', { key: 'instar_token', newValue: null }));
  await until(() => expect(find('form.unlock-card')).not.toBeNull());
  find<Box>('.pin-input').value = '1234';
  find<Box>('form.unlock-card').dispatchEvent(new dom.window.Event('submit', { cancelable: true }));
  await until(() => expect(box()).not.toBeNull());
  const orchard = box().value;
  await open('demo');
  const demo = box().value;
  expect([orchard, demo]).toEqual(['', '']);
  expect(sent).toHaveLength(1);
});

describe('the line under a session message', () => {
  it('"Sending…" goes when the message is confirmed', async () => {
    send();
    expect(status()).toBe('Sending…');
    answerLast({ type: 'input_ack', success: true });
    expect(status()).toBe('');
    expect(box().value).toBe('');
  });

  it('"Sending…" goes when the answer is that nobody can tell, and the message says so itself', async () => {
    send();
    answerLast({ type: 'input_ack', success: false });
    expect(status()).toBe('');
    expect(find<{ textContent: string }>('.sess-draft').textContent).toContain('first message');
  });

  it('a refused message: the reason stays over a break, and the next try takes it away', async () => {
    send();
    answerLast({ type: 'error', code: 'input-not-allowed' });
    expect(status()).toBe(SWITCHED_OFF);
    const old = breakOff();
    expect(status()).toBe(`${SWITCHED_OFF} ${PAUSED}`);
    await comeBack(old);
    expect(status()).toBe(SWITCHED_OFF);
    expect(box().value).toBe('first message');
    send();
    expect(status()).toBe('Sending…');
    answerLast({ type: 'input_ack', success: true });
    expect(status()).toBe('');
  });

  it('Ctrl + Enter while the connection is away: the reason is still there afterwards', async () => {
    const old = breakOff();
    box().value = 'first message';
    ctrlEnter();
    expect(status()).toBe(AWAY);
    await comeBack(old);
    expect(status()).toBe(AWAY);
    expect(sent).toEqual([]);
  });

  it('a break with nothing unsent: the line comes and goes', async () => {
    const old = breakOff();
    expect(status()).toBe(PAUSED);
    await comeBack(old);
    expect(status()).toBe('');
  });

  it('a try before the machine has answered: "Connecting" goes with its answer', async () => {
    answers = false;
    await comeBack(breakOff());
    box().value = 'first message';
    ctrlEnter();
    expect(status()).toBe('Connecting to that machine…');
    push(READY);
    expect(status()).toBe('');
    expect(box().value).toBe('first message');
  });

  it('typing switched off is a state: after a break it goes when the machine allows typing again', async () => {
    push({ ...READY, remoteInput: false });
    expect(status()).toBe(SWITCHED_OFF);
    await comeBack(breakOff());
    expect(status()).toBe('');
  });

  it('a key that did not go: its line stays until a key goes, and a message keeps its own', async () => {
    const old = breakOff();
    const key = () => find<Button>('[data-key]').click();
    key();
    expect(status()).toBe('Not sent: live updates were paused.');
    await comeBack(old);
    expect(status()).toBe('Not sent: live updates were paused.');
    key();
    expect(status()).toBe('');
    send();
    answerLast({ type: 'error', code: 'input-not-allowed' });
    key();
    expect(status()).toBe(SWITCHED_OFF);
  });
});
