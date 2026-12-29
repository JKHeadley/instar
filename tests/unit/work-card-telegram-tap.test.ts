/**
 * Approve, Hold and Decline under a Telegram message that links one work card, against the REAL Work Board service and the
 * REAL owner action: which cards carry the buttons, who may tap, and what a changed or settled card answers.
 */
import { describe, it, expect, vi } from 'vitest';
import type { HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import { WorkBoardService, resolveWorkBoardSettings, type CardView, type WorkPrincipal } from '../../src/core/WorkBoardService.js';
import { workCardRecordStoreSchema, type UnionEntry } from '../../src/core/WorkCardStore.js';
import { performOwnerTap } from '../../src/server/workBoardRoutes.js';
import { answerWorkCardTap, judgeWorkCardTap, parseWorkCardTap, workCardButtonLine, workCardButtons, TAP_TEXT } from '../../src/server/workCardTelegramTap.js';
import { OWNER_ACTS } from '../../src/core/ownerActionLevels.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';

const AGENT: WorkPrincipal = { kind: 'agent' };
const OWNER_PIN: WorkPrincipal = { kind: 'person', personKey: 'owner', proof: 'pin', isOwner: true };
const OWNER_ID = 777;
const TOPIC = 42;
const base = { title: 'Tidy the notes', need: 'Sort them', doneWhen: [{ id: 'd1', text: 'Sorted', certify: 'agent-may-certify' }], outward: false, act: 'work' };

function rig() {
  const journal: UnionEntry[] = [];
  let clock = Date.parse('2026-12-04T20:00:00Z');
  let logical = 0;
  const settings = resolveWorkBoardSettings({ maxAgentCardsPerDay: 200, softOpenCards: 30 });
  const svc = new WorkBoardService({
    machineId: 'm_a',
    emit: (_key, build) => {
      const hlc: HlcTimestamp = { physical: ++clock, logical: logical++, node: 'm_a' };
      const data = build(hlc, 'm_a');
      if (!data) return { outcome: 'skipped' };
      if (!workCardRecordStoreSchema.validate(data, { countDroppedField: () => {}, countJailReject: () => {} } as never)) return { outcome: 'dropped:invalid' };
      journal.push({ data, origin: 'm_a' });
      return { outcome: 'emitted', seq: journal.length, hlc };
    },
    loadUnion: () => journal, now: () => clock, settings: () => settings, ownerPersonKey: () => 'owner', detectCredential: () => null,
    dayOf: (ms) => ({ day: new Date(ms).toISOString().slice(0, 10), resetsAt: new Date(Math.ceil(ms / 86_400_000) * 86_400_000).toISOString() }),
    displayName: (k) => k,
  });
  const poke = vi.fn();
  const phoneOnly = new Set<string>();
  const deps = { displayName: (k: string) => k, when: () => 'now', appendLine: async () => {}, removeConversation: async () => {}, controller: () => ({ poke }), ownerPersonKey: () => 'owner', phoneOnlyCard: (id: string) => phoneOnly.has(id) };
  const tap = (data: string, o: { from?: unknown; bot?: boolean; chat?: unknown; topic?: number; verified?: boolean } = {}) => answerWorkCardTap({
    svc: () => svc, ownerPersonKey: () => 'owner', ownerTelegramId: () => OWNER_ID, ownChat: (c) => String(c) === '-100555', phoneOnly: (id) => phoneOnly.has(id),
    apply: (s, id, body, p) => performOwnerTap(deps as never, s, id, body, p),
  }, { data, fromUserId: o.from ?? OWNER_ID, fromIsBot: o.bot ?? false, chatId: o.chat ?? -100555, topicId: o.topic ?? TOPIC, verified: o.verified ?? true });
  const card = (input: Record<string, unknown> = {}) => { const r = svc.createCard(AGENT, { ...base, ...input }); if (!r.ok) throw new Error(JSON.stringify(r)); return r.cardId; };
  const buttons = (id: string) => workCardButtons(svc.view(id), phoneOnly.has(id), TOPIC);
  return { svc, tap, card, buttons, poke, phoneOnly };
}

describe('which cards carry the buttons', () => {
  it('an everyday card waiting for a go-ahead carries Approve, Hold and Decline, inside the size Telegram allows', () => {
    const r = rig(); const id = r.card();
    const b = r.buttons(id);
    expect(b.map((x) => x.text)).toEqual(['Approve', 'Hold', 'Decline']);
    for (const x of b) { expect(Buffer.byteLength(x.data)).toBeLessThanOrEqual(64); expect(parseWorkCardTap(x.data)?.cardId).toBe(id); }
  });

  it('the card must name an everyday act; not named, sensitive and protected acts get no button, inward or outward', () => {
    const r = rig();
    for (const outward of [true, false]) expect(r.buttons(r.card({ outward, act: undefined })), String(outward)).toEqual([]);
    for (const act of ['work', 'plan', 'merge', 'restart', 'pairing']) expect(r.buttons(r.card({ outward: true, act })), act).toHaveLength(3);
    for (const act of ['lasting-access', 'spend-over-budget', 'private-info-out', 'permanent-delete', 'secret', 'owner', 'trusted-phone', 'protection-off']) {
      expect(r.buttons(r.card({ outward: true, act })), act).toEqual([]);
      expect(r.buttons(r.card({ outward: false, act })), act).toEqual([]);
    }
    expect(OWNER_ACTS).toHaveLength(13);
  });

  it('an unknown act is refused; an act can be raised later, never lowered, and a raise takes the buttons away', async () => {
    const r = rig();
    for (const act of ['harmless', 'toString', '', null, 1]) expect(r.svc.createCard(AGENT, { ...base, act }), String(act)).toMatchObject({ ok: false, status: 400, error: 'unknown-act' });
    const id = r.card({ outward: true, act: 'merge' }); const [approve] = r.buttons(id);
    expect(r.svc.edit(AGENT, id, { act: 'secret' }).ok).toBe(true);
    expect(r.buttons(id)).toEqual([]);
    expect(await r.tap(approve.data)).toEqual({ text: TAP_TEXT.inApp, row: null }); // the button sent before the raise
    // A card that named none counts as sensitive: an everyday act cannot be added to it, a sensitive one can.
    const unnamed = r.card({ act: undefined });
    expect(r.svc.edit(AGENT, unnamed, { act: 'work' })).toMatchObject({ ok: false, status: 409, error: 'act-not-lowered' });
    expect(r.svc.edit(AGENT, unnamed, { act: 'secret' }).ok).toBe(true);
    expect(r.svc.edit(AGENT, id, { act: 'merge' })).toMatchObject({ ok: false, status: 409, error: 'act-not-lowered' });
    expect(r.svc.view(id)!.card.approvalValid).toBe(false);
    // Raised after the yes: the yes was for the smaller act and does not count for this one.
    const given = r.card({ outward: true, act: 'work' });
    await r.tap(r.buttons(given)[0].data);
    expect(r.svc.view(given)!.card.approvalValid).toBe(true);
    expect(r.svc.edit(AGENT, given, { act: 'permanent-delete' }).ok).toBe(true);
    expect(r.svc.view(given)!.card.approvalValid).toBe(false);
  });

  it('a card changed and changed back is not the card of the old buttons', async () => {
    const r = rig(); const id = r.card({ outward: true }); const old = r.buttons(id);
    expect(r.svc.edit(AGENT, id, { need: 'Sort and delete them' }).ok).toBe(true);
    expect(r.svc.edit(AGENT, id, { need: base.need }).ok).toBe(true);
    for (const b of old) expect((await r.tap(b.data)).text).toBe(TAP_TEXT.changed);
    expect(r.svc.view(id)!.card.taps).toEqual([]);
    expect((await r.tap(r.buttons(id)[0].data)).text).toBe(TAP_TEXT.didApprove);
  });

  it('a work label never covers a known stronger act: a card that carries a lasting access grant goes to the app, at display and at tap', async () => {
    const r = rig(); const id = r.card({ outward: true, act: 'work' }); const [approve] = r.buttons(id);
    const view = r.svc.view(id)!;
    const grant = { ...view, card: { ...view.card, openQuestion: { id: 'q1', decision: { kind: 'grant-access', action: { target: 'conversations', params: {}, version: 1 }, level: 2, expiresAt: '2027-01-01T00:00:00.000Z' } } } } as unknown as CardView;
    // The decision stays on the card after its question was answered.
    const answered = { ...view, card: { ...view.card, decision: grant.card.openQuestion!.decision } } as unknown as CardView;
    for (const v of [grant, answered]) {
      expect(workCardButtons(v, false, TOPIC)).toEqual([]);
      expect(judgeWorkCardTap(parseWorkCardTap(approve.data)!, v, false, TOPIC)).toEqual({ ok: false, text: TAP_TEXT.inApp });
    }
  });

  it('a card for the app, a phone-only card, an approved, held or missing card carry none', () => {
    const r = rig();
    expect(r.buttons(r.card({ outward: true, act: 'lasting-access' }))).toEqual([]);
    const only = r.card(); r.phoneOnly.add(only); expect(r.buttons(only)).toEqual([]);
    const held = r.card(); r.svc.tap(OWNER_PIN, held, { action: 'hold' }); expect(r.buttons(held)).toEqual([]);
    const done = r.card(); r.svc.tap(OWNER_PIN, done, { action: 'approve', materialHash: r.svc.view(done)!.card.materialHash }); expect(r.buttons(done)).toEqual([]);
    expect(workCardButtons(null, false, TOPIC)).toEqual([]);
  });

  it('the line above the buttons names the card and the act, and a title cannot dress it up', () => {
    const r = rig(); const id = r.card({ title: 'Restart [the Mini](x) **now**', act: 'restart' });
    expect(workCardButtonLine(r.svc.view(id)!)).toBe('\n\nApprove, Hold and Decline are for the card “Restart the Mini (x) now” (a restart).');
  });
});

describe('a tap', () => {
  it('Approve approves exactly this card as the owner, records how it was proven, and wakes the pickup', async () => {
    const r = rig(); const id = r.card(); const other = r.card({ title: 'Another' });
    const [approve] = r.buttons(id);
    const a = await r.tap(approve.data);
    expect(a).toEqual({ text: TAP_TEXT.didApprove, row: { text: '✓ Approved', data: 'wb:x' } });
    expect(r.svc.view(id)!.card.approvalValid).toBe(true);
    expect(r.svc.view(id)!.card.approvedBy?.by).toEqual({ kind: 'person', personKey: 'owner', proof: 'telegram', isOwner: true });
    expect(r.svc.view(other)!.card.approvalValid).toBe(false);
    expect(r.poke).toHaveBeenCalledTimes(1);
    // The same tap again changes nothing and says so.
    expect((await r.tap(approve.data)).text).toBe(TAP_TEXT.decided);
    expect(r.poke).toHaveBeenCalledTimes(1);
  });

  it('approved elsewhere: the old Hold button does not stop the work', async () => {
    const r = rig(); const id = r.card(); const [, hold] = r.buttons(id);
    r.svc.tap(OWNER_PIN, id, { action: 'approve', materialHash: r.svc.view(id)!.card.materialHash });
    expect(await r.tap(hold.data)).toEqual({ text: TAP_TEXT.decided, row: null });
    expect(r.svc.view(id)!.card.approvalValid).toBe(true);
    expect(r.svc.view(id)!.status).not.toBe('held');
  });

  it('held, then released: neither the label nor the old buttons decide again; a new message can', async () => {
    const r = rig(); const id = r.card(); const [approve, hold] = r.buttons(id);
    const label = (await r.tap(hold.data)).row!;
    expect(label).toEqual({ text: '⏸ On hold', data: 'wb:x' });
    const holdId = r.svc.view(id)!.card.holds[0];
    expect(r.svc.tap(OWNER_PIN, id, { action: 'unhold', names: holdId }).ok).toBe(true);
    const n = r.svc.view(id)!.card.taps.length;
    expect(await r.tap(label.data)).toEqual({ text: TAP_TEXT.decided });
    for (const x of [approve, hold]) expect(await r.tap(x.data)).toEqual({ text: TAP_TEXT.changed, row: null });
    expect(r.svc.view(id)!.card.taps).toHaveLength(n);
    expect((await r.tap(r.buttons(id)[0].data)).text).toBe(TAP_TEXT.didApprove);
  });

  it('a button counts only in the topic its message was sent to', async () => {
    const r = rig(); const id = r.card(); const [approve] = r.buttons(id);
    expect((await r.tap(approve.data, { topic: 43 })).text).toBe(TAP_TEXT.changed);
    expect(r.svc.view(id)!.card.taps).toEqual([]);
  });

  it('Hold holds the card, and Approve on a held card does not release it', async () => {
    const r = rig(); const id = r.card(); const [approve, hold] = r.buttons(id);
    expect((await r.tap(hold.data)).text).toBe(TAP_TEXT.didHold);
    expect(r.svc.view(id)!.status).toBe('held');
    expect((await r.tap(approve.data)).text).toBe(TAP_TEXT.held);
    expect(r.svc.view(id)!.status).toBe('held');
  });

  it('Decline closes exactly this card as the owner, without a reason, and only once', async () => {
    const r = rig(); const id = r.card(); const other = r.card({ title: 'Another' });
    const [approve, hold, decline] = r.buttons(id);
    expect(decline?.text).toBe('Decline');
    expect(await r.tap(decline.data)).toEqual({ text: 'Declined. Nothing starts. If you like, reply to this message and say why.', row: { text: '✓ Declined · reply to say why', data: 'wb:x' } });
    const c = r.svc.view(id)!;
    expect(c.status).toBe('archived');
    expect(c.card.closeout).toMatchObject({ as: 'not-important', note: 'No reason given.', by: { kind: 'person', personKey: 'owner', proof: 'telegram', isOwner: true } });
    expect(c.card.approvalValid).toBe(false);
    expect(r.svc.view(other)!.card.taps).toEqual([]);
    // Once decided, no button of that message, the same one included, changes anything.
    for (const x of [decline, approve, hold]) expect(await r.tap(x.data)).toEqual({ text: TAP_TEXT.settled, row: null });
    expect(r.svc.view(id)!.card.taps).toHaveLength(1);
  });

  it('approved elsewhere: the old Decline button does not close the card', async () => {
    const r = rig(); const id = r.card(); const decline = r.buttons(id)[2];
    expect(decline?.text).toBe('Decline');
    r.svc.tap(OWNER_PIN, id, { action: 'approve', materialHash: r.svc.view(id)!.card.materialHash });
    expect(await r.tap(decline.data)).toEqual({ text: TAP_TEXT.decided, row: null });
    expect(r.svc.view(id)!.card.archives).toEqual([]);
  });

  it('the two buttons of a message from before Decline still decide', async () => {
    const r = rig(); const a = r.card(); const b = r.card({ title: 'Another' });
    expect((await r.tap(r.buttons(a)[0].data)).text).toBe(TAP_TEXT.didApprove);
    expect((await r.tap(r.buttons(b)[1].data)).text).toBe(TAP_TEXT.didHold);
  });

  it('a card edited since the message refuses every button and says it changed', async () => {
    const r = rig(); const id = r.card(); const b = r.buttons(id);
    expect(r.svc.edit(AGENT, id, { need: 'Delete them all' }).ok).toBe(true);
    for (const x of b) expect(await r.tap(x.data)).toEqual({ text: TAP_TEXT.changed, row: null });
    expect(r.svc.view(id)!.card.taps).toEqual([]);
  });

  it('a card closed since the message says it is settled', async () => {
    const r = rig(); const id = r.card(); const [approve] = r.buttons(id);
    r.svc.tap(OWNER_PIN, id, { action: 'archive', closeAs: 'not-important', note: 'not now' });
    expect(await r.tap(approve.data)).toEqual({ text: TAP_TEXT.settled, row: null });
  });

  it('nobody else, no bot and no unproven tap changes a card', async () => {
    const r = rig(); const id = r.card();
    for (const x of r.buttons(id)) {
      expect((await r.tap(x.data, { from: 778 })).text).toBe(TAP_TEXT.notOwner);
      expect((await r.tap(x.data, { from: String(OWNER_ID) })).text).toBe(TAP_TEXT.notOwner);
      expect((await r.tap(x.data, { bot: true })).text).toBe(TAP_TEXT.notOwner);
      expect((await r.tap(x.data, { chat: -100999 })).text).toBe(TAP_TEXT.otherChat);
      expect((await r.tap(x.data, { verified: false })).text).toBe(TAP_TEXT.unverified);
    }
    expect(r.svc.view(id)!.card.taps).toEqual([]);
  });

  it('a made-up button for a card that needs the app is refused with the way there', async () => {
    const r = rig(); const id = r.card({ outward: true, act: 'lasting-access' });
    const forged = `wb:a:${id}:${'0'.repeat(38)}`;
    expect((await r.tap(forged)).text).toBe(TAP_TEXT.inApp);
    expect(r.svc.view(id)!.card.taps).toEqual([]);
    expect((await r.tap('wb:a:nonsense')).text).toBe(TAP_TEXT.gone);
  });
});

describe('the Telegram side', () => {
  it('a tap read from the adapter\'s own poll is handed on as proven, with who tapped', async () => {
    const seen: unknown[] = [];
    const self = Object.create(TelegramAdapter.prototype) as TelegramAdapter;
    Object.assign(self, { config: { chatId: '-100555' }, apiCall: async () => ({}), onWorkCardTap: async (t: unknown) => { seen.push(t); return { text: 'ok' }; } });
    await (self as unknown as { processCallbackQuery(q: unknown): Promise<void> }).processCallbackQuery({ id: 'q9', from: { id: OWNER_ID, first_name: 'J', is_bot: false }, data: 'wb:h:x', message: { message_id: 71, message_thread_id: TOPIC, chat: { id: -100555, type: 'supergroup' } } });
    expect(seen).toEqual([expect.objectContaining({ data: 'wb:h:x', fromUserId: OWNER_ID, fromIsBot: false, messageId: 71, chatId: -100555, topicId: TOPIC, verified: true })]);
  });

  it('answers the tap and leaves the outcome under the message; without a board it says nothing changed', async () => {
    const calls: Array<[string, Record<string, unknown>]> = [];
    const self = Object.create(TelegramAdapter.prototype) as TelegramAdapter;
    Object.assign(self, { config: { chatId: '-100555' }, onWorkCardTap: null, apiCall: async (m: string, p: Record<string, unknown>) => { calls.push([m, p]); return {}; } });
    const t = { callbackQueryId: 'q1', data: 'wb:a:x', fromUserId: OWNER_ID, fromIsBot: false, chatId: -100555, topicId: TOPIC, messageId: 9, verified: true };
    await self.handleWorkCardTap(t);
    expect(calls.map((c) => c[0])).toEqual(['answerCallbackQuery']);
    expect(calls[0][1].text).toContain('nothing changed');
    calls.length = 0;
    self.onWorkCardTap = async () => ({ text: 'Approved.', row: { text: '✓ Approved', data: 'wb:a:x' } });
    await self.handleWorkCardTap(t);
    expect(calls.map((c) => c[0])).toEqual(['answerCallbackQuery', 'editMessageReplyMarkup']);
    expect(calls[1][1]).toEqual({ chat_id: -100555, message_id: 9, reply_markup: { inline_keyboard: [[{ text: '✓ Approved', callback_data: 'wb:a:x' }]] } });
  });
});
