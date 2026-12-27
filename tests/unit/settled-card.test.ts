/**
 * A card with buttons shows its answer after a tap, and only the buttons that still work stay: machine care, the
 * one-tap ask and the offer list, through the real Telegram adapter with only the network replaced.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { NO_LONGER_OPEN, settleCard, tappedCard, type TapAnswer } from '../../src/messaging/settledCard.js';

const OWNER = 777;
const CHAT = -100999;
const YES = 'a'.repeat(32);
const NO = 'b'.repeat(32);
const button = (data: string) => [{ text: data, callback_data: data }];

describe('settleCard', () => {
  const list = { text: 'Two offers', rows: [button('no:a'), button('no:b')] };

  it('an expired card says so, but never in place of an answer', () => {
    expect(settleCard(list, {})).toEqual({ text: `Two offers\n\n${NO_LONGER_OPEN}`, rows: [] });
    const over = 'The countdown for this restart is over, so it can no longer be cancelled here.';
    expect(settleCard({ text: 'Restarting', rows: [button('c')] }, { closed: over })).toEqual({ text: `Restarting\n\n${over}`, rows: [] });
    expect(settleCard({ text: `Restarting\n\n${over}`, rows: [button('c')] }, { closed: over })).toEqual({ text: `Restarting\n\n${over}`, rows: [] });
    expect(settleCard({ text: 'Restarting', rows: [button('c')] }, { closed: over }, ['You cancelled this restart.'])).toEqual({ text: 'Restarting\n\nYou cancelled this restart.', rows: [] });
    for (const answer of ['You said yes to a restart on May 3 at 4:00 PM.', 'You said no to this restart.', 'You cancelled this restart.',
      'This machine is already being cared for.', 'Not needed any more: this conversation answered by itself.', 'Mail: you said no.']) {
      expect(settleCard({ ...list, text: `Two offers\n\n${answer}` }, {})?.text).toBe(`Two offers\n\n${answer}`);
    }
  });

  it('a card an older lifeline forwarded without its buttons is left alone when some may still work', () => {
    expect(settleCard({}, { line: 'A: you said no.', open: () => true })).toBeNull();
    expect(settleCard({}, { line: 'You cancelled this restart.' })).toEqual({ rows: [] });
  });

  it('a forwarded card of another shape is left out', () => {
    expect(tappedCard({ text: 5, entities: 'x', rows: [[{ text: 1 }]] })).toEqual({});
    expect(tappedCard(undefined)).toEqual({});
    expect(tappedCard({ text: 'A', rows: [button('no:a')] })).toEqual({ text: 'A', reply_markup: { inline_keyboard: [button('no:a')] } });
  });
});

describe('a tapped card in Telegram', () => {
  let adapter: TelegramAdapter;
  let dir: string;
  let calls: Array<{ method: string; body: Record<string, any> }>;
  let refuseEdits: boolean;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'settled-card-'));
    calls = [];
    refuseEdits = false;
    adapter = new TelegramAdapter({ token: 'test-token', chatId: String(CHAT), ownerUserId: OWNER } as never, dir);
    (adapter as unknown as { apiCall: unknown }).apiCall = async (method: string, body: Record<string, any>) => {
      calls.push({ method, body });
      if (refuseEdits && method.startsWith('edit')) throw new Error('message to edit not found');
      return {};
    };
  });
  afterEach(async () => {
    await adapter.stop();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/settled-card.test.ts' });
  });

  const press = (data: string, text: string, rows: unknown[], extra: Record<string, unknown> = {}) => adapter.handleForwardedCallback({
    id: 'tap-1', from: { id: OWNER }, data, message: { message_id: 42, chat: { id: CHAT }, text, reply_markup: { inline_keyboard: rows }, ...extra },
  });
  const popUp = () => calls.filter((c) => c.method === 'answerCallbackQuery').map((c) => c.body.text);
  const edits = () => calls.filter((c) => c.method.startsWith('edit'));

  it('a decision stands under the card, the text and its marks stay as they were', async () => {
    adapter.setMachineCareTapHandler(async () => ({ text: 'OK, not restarting.', line: 'You said no to this restart.' }));
    const entities = [{ type: 'bold', offset: 0, length: 7 }];
    await press(`mc:rnx:${'c'.repeat(24)}`, 'Restart *this*_one?', [button('mc:rn'), button('mc:rnx')], { entities });
    expect(popUp()).toEqual(['OK, not restarting.']);
    expect(edits()).toEqual([{ method: 'editMessageText', body: { chat_id: CHAT, message_id: 42, reply_markup: { inline_keyboard: [] },
      text: 'Restart *this*_one?\n\nYou said no to this restart.', entities, _formatMode: 'legacy-passthrough' } }]);
  });

  it('a plain answer decided nothing: only the pop-up, the card stays', async () => {
    adapter.setMachineCareTapHandler(async () => 'Only the owner can choose this.');
    await press(`mc:rnx:${'c'.repeat(24)}`, 'Restart?', [button('mc:rnx')]);
    expect(popUp()).toEqual(['Only the owner can choose this.']);
    expect(edits()).toEqual([]);
  });

  it('two quick taps on one offer list keep both answers', async () => {
    const open = new Set([`rs:n:${NO}`, `rs:y:${YES}`]);
    adapter.setRecommendedOfferHandler(async ({ action, nonce }): Promise<TapAnswer> => {
      open.delete(`rs:${action[0]}:${nonce}`);
      return { text: 'Saved', line: action === 'yes' ? 'Mail: you said yes.' : 'Calendar: you said no.', open: (d) => open.has(d) };
    });
    const rows = [button(`rs:n:${NO}`), button(`rs:y:${YES}`)];
    await press(`rs:y:${YES}`, 'Two offers', rows);
    await press(`rs:n:${NO}`, 'Two offers', rows); // tapped before the first edit was shown
    expect(edits().map((e) => [e.body.text, e.body.reply_markup.inline_keyboard])).toEqual([
      ['Two offers\n\nMail: you said yes.', [button(`rs:n:${NO}`)]],
      ['Two offers\n\nMail: you said yes.\nCalendar: you said no.', []],
    ]);
  });

  it('a dead button goes without words while others still work', async () => {
    adapter.setRecommendedOfferHandler(async () => ({ text: 'That button has been used.', open: (d) => d !== `rs:n:${NO}` }));
    await press(`rs:n:${NO}`, 'Two offers', [button(`rs:n:${NO}`), button(`rs:y:${YES}`)]);
    expect(edits()).toEqual([{ method: 'editMessageReplyMarkup', body: { chat_id: CHAT, message_id: 42, reply_markup: { inline_keyboard: [button(`rs:y:${YES}`)] } } }]);
  });

  it('a move is written down only when it is done; after a failed one the button stays', async () => {
    let finish: (line: string | null) => void = () => {};
    adapter.setNeverSilentAskHandler(async () => ({ text: 'Moving.', later: new Promise<string | null>((r) => { finish = r; }) }));
    await press(`ns:m:${NO}`, 'No answer yet.', [button(`ns:m:${NO}`)]);
    expect(popUp()).toEqual(['Moving.']);
    expect(edits()).toEqual([]);
    finish(null);
    await new Promise((r) => setImmediate(r));
    expect(edits()).toEqual([]);
    await press(`ns:m:${NO}`, 'No answer yet.', [button(`ns:m:${NO}`)]);
    finish('You said yes. This conversation was moved to Codex.');
    await vi.waitFor(() => expect(edits()).toHaveLength(1));
    expect(edits()[0]!.body).toMatchObject({ text: 'No answer yet.\n\nYou said yes. This conversation was moved to Codex.', reply_markup: { inline_keyboard: [] } });
  });

  it('an edit Telegram refuses changes nothing for the person', async () => {
    refuseEdits = true;
    const handler = vi.fn(async (): Promise<TapAnswer> => ({ text: 'Cancelled.', line: 'You cancelled this restart.' }));
    adapter.setMachineCareTapHandler(handler);
    await expect(press(`mc:rnc:${'c'.repeat(24)}`, 'Restarting.', [button('mc:rnc')])).resolves.toBeUndefined();
    expect(popUp()).toEqual(['Cancelled.']);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
