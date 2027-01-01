import fs from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { codexFollowupFixture } from '../helpers/codexFollowupFixture.js';
import type { InboundDeliveryStore } from '../../src/core/InboundDeliveryStore.js';
import { codexInputLine, isPersonsMessage, ownTextInLine } from '../../src/core/preparedDeliveryOrder.js';
import { StuckInputSentinel } from '../../src/core/StuckInputSentinel.js';

// A message to a working Codex session used to wait for the end of the answer before it, and a person's
// message stood behind the letters of other agents. A typed text could also stay in the input line unsent.
vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  const { withCodexFollowupTerminal } = await import('../helpers/codexFollowupTerminal.js');
  return withCodexFollowupTerminal(actual);
});

const PANE = 'pooled-session';
const letter = (n: number) => `[AGENT MESSAGE] letter ${n}\n[telegram:7 "Boats" from Kai (uid:5)] a quoted line`;
const person = (text: string, mark = '[telegram:7 "Boats" from Kai (uid:5)]') => `${mark} ${text}`;

/** The screen of Codex 0.180: an earlier message, an answer, the input line between two rules, the status. */
const HINT = '\x1b[2mAsk Codex to do anything\x1b[0m';
const RULE = '\x1b[38;2;128;128;128m' + '─'.repeat(80);
const screen = (line: string) => `› an earlier message\n\n• an earlier answer\n\n${RULE}\n\x1b[1m\x1b[39m›\x1b[0m ${line.split('\n').join('\n  ')}\n${RULE}\n\x1b[39m  gpt-6 high · ~/boats · x\n  ← for agents · ? for shortcuts`;
const QUESTION = `${RULE}\n  Run this command?\n\n› 1. Yes, proceed\n  2. No\n${RULE}\n  Press enter to confirm or esc to cancel`;

let fixture: ReturnType<typeof codexFollowupFixture> | undefined;
afterEach(() => { vi.restoreAllMocks(); fixture?.cleanup(); fixture = undefined; });

function boot() {
  fixture = codexFollowupFixture();
  const booted = fixture.boot();
  const store = booted.store;
  let shown = screen(HINT);
  const showOn = (manager: typeof booted.manager) => vi.spyOn(manager, 'captureCodexComposerFrame').mockImplementation((pane) => (pane !== PANE ? null : {
    ansiViewport: shown, joinedViewport: shown, cursorX: 0, cursorY: 0, width: 80, height: 24,
    alternateOn: false, paneInMode: false, stableMetadata: true,
  }));
  showOn(booted.manager);
  const db = (store as unknown as { db: { prepare(sql: string): { all(...a: unknown[]): Array<Record<string, string>>; run(...a: unknown[]): unknown } } }).db;
  const last = () => db.prepare('SELECT delivery_id FROM inbound_delivery ORDER BY ordinal DESC LIMIT 1').all()[0].delivery_id;
  return {
    ...booted, db,
    /** The server starts again; the terminal and the store stay as they are. */
    restart: () => { const next = fixture!.boot(); showOn(next.manager); return next; },
    /** A letter that waits for a session which has ended. */
    leftOver: (conversationId?: string) => {
      const known = booted.manager as unknown as { inboundDeliveryHmacKey: string; localMachineId(): string };
      return store.prepare({ conversationId: conversationId ?? 'ended-session', incarnation: 'ended-session', framework: 'codex-cli',
        envelope: letter(0), hmacKey: known.inboundDeliveryHmacKey, ownerMachineId: known.localMachineId(), ownerEpoch: 0 });
    },
    show: (text: string) => { shown = text; },
    /** Time goes on: Codex has long taken the typed text out of the input line. */
    later: () => { const at = Date.now() + 3_000; vi.spyOn(Date, 'now').mockReturnValue(at); },
    typed: () => booted.paste.mock.calls.map((call) => String(call[1])),
    send: (text: string) => booted.manager.sendInput(PANE, text),
    /** The session read the newest row and works on it. */
    read: () => { expect(store.recordTranscriptConsumed(PANE, last(), 'turn-1', 10)).toBe(true); },
    /** The session read whatever was typed. */
    readTyped: () => { db.prepare("UPDATE inbound_delivery SET transcript_state = 'consumed', turn_id = 'turn-1' WHERE transport_state = 'dispatched'").run(); },
    answered: () => { db.prepare("UPDATE inbound_delivery SET transport_state = 'consumed', transcript_state = 'responded' WHERE transport_state = 'dispatched'").run(); },
    drain: () => booted.seam.dispatchPreparedInboundDeliveries(),
    state: () => db.prepare('SELECT transport_state FROM inbound_delivery ORDER BY ordinal').all().map((row) => row.transport_state),
  };
}

describe('whose message it is', () => {
  it.each([
    [true, '[telegram:7 "Boats" from Kai (uid:5)] hello'],
    [true, '[telegram:7 "Boats"] [Long message saved to /x/y.txt]'],
    [true, '[telegram:7 "from agent north (signed)" from Kai] hello'],
    [true, '[slack:C1 from Kai (uid:U1)] hello'],
    [true, '[app:9 "Boats" from Kai (signed)] hello'],
    [true, '[app:9 "a system:b" from Kai] hello'],
    [false, '[app:9 "Boats" system:work-board] a brief'],
    [false, '[telegram:7 "Boats" from agent north (signed) via Kai\'s account (uid:5)] hello'],
    [false, letter(1)],
    [false, ' [telegram:7 "Boats" from Kai] hello'],
    [false, 'A reminder of the session'],
  ])('%s: %s', (expected, text) => { expect(isPersonsMessage(text)).toBe(expected); });
});

describe('a message for a Codex session at work', () => {
  it.each([['Telegram', undefined], ['Slack', '[slack:C1 from Kai (uid:U1)]'], ['the app', '[app:9 "Boats" from Kai]'], ['another agent', null]])(
    'from %s: it is typed at once when the session has read everything before it', (_from, mark) => {
      const text = mark === null ? letter(2) : person('the red boat', mark);
      const s = boot();
      s.send(letter(1)); s.read();
      expect(s.send(text)).toBe(true);
      expect(s.manager.consumeQueuedNotTyped(PANE)).toBe(false);
      expect(s.typed()).toEqual([letter(1), text]);
    });

  it('of a person comes before every waiting letter, and the letters keep their order, one at a time', () => {
    const s = boot();
    for (const text of [letter(1), letter(2), letter(3), person('the red boat')]) s.send(text);
    expect(s.typed()).toEqual([letter(1)]);
    const order = [letter(1), person('the red boat'), letter(2), letter(3)];
    for (let n = 2; n <= order.length; n++) {
      s.readTyped(); s.drain(); s.drain();
      expect(s.typed()).toEqual(order.slice(0, n));
    }
  });

  it('is not typed into a line that may still hold an unread text, and follows as soon as that was read', () => {
    const s = boot();
    s.send(letter(1)); s.send(letter(2));
    s.send(person('first')); s.send(person('second'));
    expect(s.typed()).toEqual([letter(1)]);
    s.drain();
    expect(s.typed()).toEqual([letter(1)]);
    s.readTyped();
    s.drain();
    expect(s.typed()).toEqual([letter(1), person('first')]);
    s.drain(); // "first" is typed, not read: "second" waits for it, never the other way round
    expect(s.typed()).toHaveLength(2);
    s.readTyped();
    s.drain();
    expect(s.typed()).toEqual([letter(1), person('first'), person('second')]);
    s.drain();
    expect(s.typed()).toHaveLength(3); // nothing twice
  });

  it('joins a letter that Codex still keeps in its own queue; the next letter does not', () => {
    const s = boot();
    s.send(letter(1)); s.read(); s.send(letter(2)); s.send(letter(3)); s.later();
    expect(s.typed()).toEqual([letter(1), letter(2)]);
    s.send(person('the red boat'));
    expect(s.typed()).toEqual([letter(1), letter(2), person('the red boat')]);
    s.drain();
    expect(s.typed()).toHaveLength(3);
  });

  it('comes next when it arrives while a letter is being typed', () => {
    const s = boot();
    s.send(letter(1)); s.send(letter(2)); s.send(letter(3)); s.readTyped();
    s.paste.mockImplementationOnce(() => { s.send(person('the red boat')); });
    for (let n = 0; n < 4; n++) { s.drain(); s.readTyped(); }
    expect(s.typed()).toEqual([letter(1), letter(2), person('the red boat'), letter(3)]);
  });

  it.each([['words that somebody is writing', screen('tell the crew')], ['a question of Codex', QUESTION], ['an unknown screen', '']])(
    'waits while the screen shows %s', (_what, shown) => {
      const s = boot();
      s.send(letter(1)); s.read(); s.show(shown);
      expect(s.send(person('the red boat'))).toBe(true);
      s.drain();
      expect(s.typed()).toEqual([letter(1)]);
      s.show(screen(HINT)); s.drain();
      expect(s.typed()).toEqual([letter(1), person('the red boat')]);
    });

  it('comes before the letters after a server restart too', () => {
    const s = boot();
    s.send(letter(1)); s.send(letter(2)); s.send(person('the red boat'));
    s.answered();
    const next = fixture!.boot();
    next.seam.dispatchPreparedInboundDeliveries();
    expect(String(next.paste.mock.calls[0][1])).toBe(person('the red boat'));
    expect(s.typed()).toEqual([letter(1)]);
  });

  it('is typed during the present answer after a server restart too', () => {
    const s = boot();
    s.send(letter(1)); s.read(); s.show(screen('tell the crew'));
    s.send(letter(2)); s.send(person('the red boat'));
    expect(s.typed()).toEqual([letter(1)]);
    const next = s.restart();
    s.show(screen(HINT));
    next.seam.dispatchPreparedInboundDeliveries();
    expect(next.paste.mock.calls.map((call) => String(call[1]))).toEqual([person('the red boat')]);
  });

  it.each([['at once', 0, []], ['a few seconds after the typing', 3_000, [person('the red boat')]]])(
    'that the session has not read yet: after a server restart a person waits only until it has settled (%s)', (_when, ms, expected) => {
      const s = boot();
      s.send(letter(1));
      const at = Date.now();
      const next = s.restart();
      vi.spyOn(Date, 'now').mockReturnValue(at + ms);
      next.manager.sendInput(PANE, person('the red boat'));
      expect(next.paste.mock.calls.map((call) => String(call[1]))).toEqual(expected);
    });

  it('is not held by the first message of the session, when the second came before anybody looked', async () => {
    const s = boot();
    const event = (type: string, payload: object) => fs.appendFileSync(fixture!.rollout, `${JSON.stringify({ type, payload })}\n`);
    const turn = (id: string, text: string) => {
      event('event_msg', { type: 'task_started', turn_id: id });
      event('response_item', { type: 'message', role: 'user', content: [{ type: 'input_text', text }] });
      event('response_item', { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'yes' }] });
      event('event_msg', { type: 'task_complete', turn_id: id });
    };
    // The first message made the transcript: when it was typed there was none yet.
    const known = s.manager as unknown as { inboundDeliveryHmacKey: string; localMachineId(): string; codexDeliveryObserver: { sweep(): Promise<void> } };
    const first = s.store.prepare({ conversationId: PANE, incarnation: PANE, framework: 'codex-cli', envelope: person('the red boat'),
      hmacKey: known.inboundDeliveryHmacKey, ownerMachineId: known.localMachineId(), ownerEpoch: 0 });
    for (const [from, to] of [['prepared', 'dispatch-armed'], ['dispatch-armed', 'dispatch-started'], ['dispatch-started', 'dispatched']] as const) {
      expect(s.store.transition(PANE, first.deliveryId, from, to)).toBe(true);
    }
    turn('turn-1', person('the red boat'));
    s.manager.recordStrandedDraftMarker(PANE, person('the red boat'), 'codex-cli', first.deliveryId, PANE); s.later();
    s.send(person('the blue boat'));
    expect(s.typed()).toEqual([person('the blue boat')]);
    turn('turn-2', person('the blue boat'));
    await known.codexDeliveryObserver.sweep();
    expect(s.state()).toEqual(['consumed', 'consumed']);
    s.send(letter(3));
    expect(s.typed()).toEqual([person('the blue boat'), letter(3)]);
  });

  it('arrives although a waiting row of an ended session cannot be read', () => {
    const s = boot();
    const broken = s.leftOver();
    s.db.prepare("UPDATE inbound_delivery SET replay_envelope = 'broken' WHERE delivery_id = ?").run(broken.deliveryId);
    s.send(letter(1)); s.send(person('the red boat'));
    s.readTyped(); s.drain();
    expect(s.typed()).toEqual([letter(1), person('the red boat')]);
  });

  it('does not wait for the pane of an ended session of the same conversation', () => {
    const s = boot();
    s.send(letter(1)); s.read();
    const conversation = String(s.db.prepare('SELECT conversation_id FROM inbound_delivery').all()[0].conversation_id);
    s.show(screen('tell the crew'));
    s.leftOver(conversation); s.send(person('the red boat'));
    s.show(screen(HINT)); s.drain();
    expect(s.typed()).toEqual([letter(1), person('the red boat')]);
  });

  it('counts as held for its own session until it is typed or closed, after a server restart too', async () => {
    const s = boot();
    const held = (manager = s.manager) => manager.holdsTextFor(PANE);
    s.leftOver();
    s.send(letter(1));
    await vi.waitFor(() => expect(held()).toBe(false)); // typed, and the row of another session does not count
    s.send(letter(2));
    expect(held()).toBe(true);
    s.readTyped(); s.drain();
    expect(s.typed()).toEqual([letter(1), letter(2)]);
    await vi.waitFor(() => expect(held()).toBe(false));
    s.send(letter(3));
    expect([held(), held(s.restart().manager)]).toEqual([true, true]);
    s.db.prepare("UPDATE inbound_delivery SET transport_state = 'dispatch-failed' WHERE transport_state = 'prepared'").run();
    expect(held()).toBe(false);
  });

  it('finds a place when no more letters are taken', () => {
    const s = boot();
    s.send(letter(1));
    const taken = Array.from({ length: 11 }, (_, i) => s.send(letter(i + 2))).filter(Boolean).length;
    expect(taken).toBe(6);
    for (const text of ['one', 'two', 'three']) expect(s.send(person(text))).toBe(true);
    expect(s.state().filter((state) => state === 'prepared')).toHaveLength(9);
  });
});

describe('a typed text that stays in the input line', () => {
  const long = 'a long letter '.repeat(200);
  it.each([
    ['whole', letter(1), letter(1)], ['whole', '[Pasted Content 2800 chars]', long],
    ['part', `${letter(1)} x`, letter(1)], ['part', '[Pasted Content 2800 chars] x', long],
    ['whole', long.slice(-900).trim(), long], [null, `${long.slice(-900).trim()} x`, long],
    [null, '[Pasted Content 2801 chars]', long], [null, 'tell the crew', letter(1)], [null, HINT, letter(1)],
  ])('%s: %s', (expected, line, typed) => { expect(ownTextInLine(codexInputLine(screen(line)), typed)).toBe(expected); });

  /** The sentinel looks every ten seconds; `ticks` of its looks, with the keys it presses and what it tells people. */
  function watch(s: ReturnType<typeof boot>) {
    vi.spyOn(s.manager, 'tmuxSessionExists').mockReturnValue(true);
    vi.spyOn(s.manager, 'captureOutput').mockImplementation(() => 'any screen');
    const press = vi.spyOn(s.manager, 'fireStuckInputRecovery').mockReturnValue({ status: 'attempted' });
    const told = vi.fn();
    const sentinel = new StuckInputSentinel(s.manager, { stateDir: fixture!.project.stateDir, onUndeliverable: told });
    return { press, told, look: (ticks: number) => { for (let n = 0; n < ticks; n++) sentinel.tick(); } };
  }

  it('gets Return once more, and then a person who waits for it is told', () => {
    const s = boot(); s.send(person('the red boat')); s.show(screen(person('the red boat')));
    const w = watch(s); w.look(10);
    expect(w.press).toHaveBeenCalledTimes(1);
    expect(w.told).toHaveBeenCalledTimes(1);
  });

  it('gets no Return beside words of somebody else, in a question, or when it was read; nobody is asked to repeat a letter', () => {
    const s = boot(); s.send(letter(1));
    const w = watch(s);
    s.show(QUESTION); w.look(5);
    s.show(screen(`${letter(1)} x`)); w.look(5);
    s.read(); s.show(screen(letter(1))); w.look(5);
    expect(w.press).not.toHaveBeenCalled();
    expect(w.told).not.toHaveBeenCalled();
  });

  it('has nothing typed on top of it after it was given up; the next message follows when the line is free', () => {
    const s = boot(); s.send(letter(1)); s.show(screen(letter(1)));
    s.send(person('the red boat')); s.drain();
    expect(s.typed()).toEqual([letter(1)]);
    s.db.prepare("UPDATE inbound_delivery SET transport_state = 'effect-unknown' WHERE transport_state = 'dispatched'").run(); // the reader's time is over
    s.send(person('the blue boat')); s.drain();
    expect(s.typed()).toEqual([letter(1)]);
    s.show(screen(HINT)); s.drain();
    expect(s.typed()).toEqual([letter(1), person('the red boat')]);
  });
});
