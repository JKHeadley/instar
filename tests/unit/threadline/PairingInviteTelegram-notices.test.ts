/**
 * Telegram surface for the pairing handshake (docs/specs/a2a-pairing-invite-link.md §11.6–§11.8):
 * every notice becomes a message in the topic where the invite was made or forwarded (else the
 * Lifeline topic), nothing is dropped silently, and the owner can pre-authorize the Finish for an
 * invite their agent posted.
 */
import { describe, it, expect } from 'vitest';
import { EventEmitter } from 'node:events';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  PairingInviteTelegram, type InviteTelegramDeps, OWN_AGENT_BUTTON, OWN_AGENT_PROMPT, OWN_AGENT_DONE,
} from '../../../src/threadline/PairingInviteTelegram.js';
import { PairingTopicStore } from '../../../src/threadline/PairingTopicStore.js';
import { createInvite, inviteMessage } from '../../../src/threadline/PairingInvite.js';
import { pairingNoticeText, type PairingNotice } from '../../../src/threadline/pairingHandshake.js';

const OWNER = 4242;
const own = createInvite({ identityPubHex: crypto.randomBytes(32).toString('hex'), owner: 'Justin', agent: 'PP' });
const OWN_MSG = inviteMessage(own);
const OTHER_IID = 'cd'.repeat(16);

function setup(opts: { edit?: InviteTelegramDeps['edit']; chatOf?: (topicId: number) => string; failApproval?: boolean; operatorTopic?: number | undefined; failSend?: boolean; failButtons?: () => boolean | Promise<boolean>; now?: () => number; ownOpen?: () => boolean; finishes?: () => string[]; enforcing?: boolean; noTopics?: boolean } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pit-notices-'));
  const topics = new PairingTopicStore(dir);
  const sent: Array<{ topicId: number; text: string; inboundMessageId?: string; buttons?: Array<{ text: string; data: string }> }> = [];
  const answers: string[] = [];
  const chatOf = opts.chatOf ?? (() => '-100');
  const reports: Array<{ what: string; reason: string }> = [];
  const calls: string[] = [];
  const timers: Array<() => void> = [];
  const told: Array<{ topicId: number; text: string }> = [];
  const events = new EventEmitter();
  const inviteEnds = new Date(Date.now() + 3600_000).toISOString(); // fixed, as the engine keeps it
  const tg = new PairingInviteTelegram({
    flow: {
      receiveInvite: async () => { calls.push('receive'); return { ok: true, iid: OTHER_IID, claimedAgent: 'Echo', claimedOwner: 'Justin', checkCode: 'K7Q2' }; },
      approveAccept: (iid) => {
        calls.push(`approve:${iid}`);
        if (opts.failApproval) return { ok: false, reason: 'invite expired' };
        // The handshake emits its 'approved' notice synchronously inside approveAccept.
        events.emit('notice', { kind: 'approved', iid, peerFp: 'ab'.repeat(16), peerName: 'PP' } satisfies PairingNotice);
        return { ok: true };
      },
      declineAccept: () => ({ ok: true }),
      approveFinish: (iid) => { calls.push(`finish:${iid}`); return { ok: true }; },
      rejectFinish: () => ({ ok: true }),
      preauthorizeFinish: (iid) => { calls.push(`own-agent:${iid}`); return iid === own.iid ? { ok: true } : { ok: false, reason: 'no such invite' }; },
      listPendingAccepts: () => [{ iid: OTHER_IID, exp: inviteEnds }],
    },
    events,
    send: async (topicId, text, buttons, inboundMessageId) => {
      if (opts.failSend || (buttons && await opts.failButtons?.())) throw new Error('telegram down');
      const messageId = sent.push({ topicId, text, buttons, inboundMessageId });
      return chatOf(topicId) ? { chatId: chatOf(topicId), messageId } : undefined;
    },
    edit: opts.edit,
    chatOf,
    answer: async (_id, text) => { answers.push(text); },
    ownerUserId: () => OWNER,
    chatId: () => '-100',
    operatorTopicId: () => ('operatorTopic' in opts ? opts.operatorTopic : 3),
    enforcing: () => opts.enforcing ?? true,
    topics: opts.noTopics ? undefined : topics,
    ownOpenInvite: (iid) => (iid === own.iid && (opts.ownOpen?.() ?? true) ? { exp: own.exp } : null),
    now: opts.now,
    waitingFinishes: opts.finishes && (() => opts.finishes!().map((iid) => ({ iid, claimedAgent: 'Echo', claimedOwner: 'Robin' }))),
    reportUndelivered: (what, reason) => { reports.push({ what, reason }); },
    schedule: (fn) => { timers.push(fn); },
    tellSession: (topicId, text) => { told.push({ topicId, text }); },
  });
  /** Runs every waiting retry until none is left. */
  const retry = async () => { while (timers.length) { timers.shift()!(); await tick(); } };
  return { tg, sent, answers, reports, calls, events, topics, dir, told, retry };
}

const tick = () => new Promise((r) => setTimeout(r, 0));
const notice = (kind: PairingNotice['kind'], iid: string, extra: Record<string, unknown> = {}) =>
  ({ kind, iid, peerFp: 'ab'.repeat(16), peerName: 'PP', ...extra }) as PairingNotice;

describe('PairingInviteTelegram — handshake notices', () => {
  it('a notice for a forwarded invite goes to the topic it was forwarded into, in plain words', async () => {
    const { tg, sent, events } = setup();
    await tg.onForwardedInvite({ text: `fwd ${OWN_MSG}`, topicId: 61, fromUserId: OWNER, verified: true });
    events.emit('notice', notice('paired', OTHER_IID, { role: 'recipient', checked: true }));
    await tick();
    const last = sent[sent.length - 1];
    expect(last.topicId).toBe(61);
    expect(last.text).toBe(pairingNoticeText(notice('paired', OTHER_IID, { role: 'recipient', checked: true })));
    expect(last.text).toMatch(/^Connected ✓ "PP"/);
  });

  it('binds only a verified owner invitation to its own outcome, including after reload', async () => {
    const { tg, sent, events, dir } = setup();
    const invite = { text: OWN_MSG, topicId: 61, fromUserId: OWNER, verified: true, messageId: 823 };
    await tg.onForwardedInvite(invite);
    await tg.onForwardedInvite({ ...invite, fromUserId: 99, messageId: 824 });
    await tg.onForwardedInvite({ ...invite, verified: false, messageId: 825 });
    const restored = new PairingTopicStore(dir);
    expect(restored.outcomeAnchor(OTHER_IID, 61)).toBe('823');
    expect(restored.outcomeAnchor(OTHER_IID, 62)).toBeUndefined();
    events.emit('notice', notice('paired', OTHER_IID, { role: 'recipient', checked: true }));
    await tick();
    expect(sent.at(-1)?.inboundMessageId).toBe('823');
    await tg.onForwardedInvite({ ...invite, messageId: 826 });
    expect(new PairingTopicStore(dir).outcomeAnchor(OTHER_IID, 61)).toBe('826');
  });

  it('also ties an unsuccessful approval to the invitation that prompted it', async () => {
    const { tg, sent } = setup({ failApproval: true });
    await tg.onForwardedInvite({ text: OWN_MSG, topicId: 61, messageId: 913, fromUserId: OWNER, verified: true });
    const data = sent[0].buttons!.find((b) => b.text === 'Approve')!.data;
    await tg.onCallback({ callbackQueryId: 'q', data, fromUserId: OWNER, chatId: '-100', verified: true });
    expect(sent.at(-1)).toMatchObject({ topicId: 61, inboundMessageId: '913', text: expect.stringContaining('invite expired') });
  });

  it('the Approve tap is answered at once AND posts "Approved — finishing…" in the invite\'s topic', async () => {
    const { tg, sent, answers } = setup();
    await tg.onForwardedInvite({ text: `fwd ${OWN_MSG}`, topicId: 61, fromUserId: OWNER, verified: true });
    const approve = sent[0].buttons!.find((b) => b.text === 'Approve')!;
    await tg.onCallback({ callbackQueryId: 'q', data: approve.data, fromUserId: OWNER, chatId: '-100', verified: true });
    await tick();
    expect(answers[0]).toMatch(/^Approved\. Finishing the connection/);
    expect(sent.some((m) => m.topicId === 61 && m.text === 'Approved — finishing the connection with "PP" and checking we can talk…')).toBe(true);
  });

  describe('the steps of one pairing are one message', () => {
    const steps = [notice('approved', OTHER_IID), notice('accept-sent', OTHER_IID, { delivery: 'queued' }),
      notice('accept-received', OTHER_IID, { state: 'finishing' }), notice('finish-received', OTHER_IID)];
    const paired = notice('paired', OTHER_IID, { role: 'recipient', checked: true });
    /** A chat whose messages can be edited: edits.at(-1) is what the message shows last. */
    const chat = (edit?: (messageId: number) => Promise<boolean>, chatOf?: (topicId: number) => string) => {
      const edits: Array<{ messageId: number; text: string }> = [];
      return { edits, ...setup({ chatOf, edit: async ({ messageId }, text) => {
        await tick(); // slower than the next notice
        if (edit && !await edit(messageId)) return false;
        edits.push({ messageId, text });
        return true;
      } }) };
    };
    const settled = async () => { for (let i = 0; i < 12; i++) await tick(); };

    it('from the tap to the end: one step message, edited in order, then the result as a new one', async () => {
      const { sent, edits, events } = chat();
      for (const n of [...steps, paired]) events.emit('notice', n);
      await settled();
      expect(sent.map((m) => m.text)).toEqual([pairingNoticeText(steps[0]), pairingNoticeText(paired)]);
      expect(edits).toEqual(steps.slice(1).map((n) => ({ messageId: 1, text: pairingNoticeText(n) })));
      events.emit('notice', steps[0]); // a new try after the end is not written into the old message
      await settled();
      expect(sent).toHaveLength(3);
    });

    it('a message that is gone or cannot be edited is followed by a new one, which the next step edits', async () => {
      for (const broken of [async () => false, async () => { throw new Error('too old'); }]) {
        const { sent, edits, events } = chat((messageId) => (messageId === 1 ? broken() : Promise.resolve(true)));
        for (const n of steps.slice(0, 3)) events.emit('notice', n);
        await settled();
        expect(sent.map((m) => m.text)).toEqual([pairingNoticeText(steps[0]), pairingNoticeText(steps[1])]);
        expect(edits).toEqual([{ messageId: 2, text: pairingNoticeText(steps[2]) }]);
      }
    });

    it('"finishing by myself" keeps its way to unpair: a message of its own that no later step replaces', async () => {
      const { sent, edits, events } = chat();
      const auto = notice('finishing', OTHER_IID, { auto: true });
      for (const n of [steps[0], auto, steps[3]]) events.emit('notice', n);
      await settled();
      expect(sent).toHaveLength(2);
      expect(sent[1].text).toContain('finishing by myself');
      expect(sent[1].buttons).toMatchObject([{ text: 'Unpair' }]);
      expect(edits).toEqual([{ messageId: 1, text: pairingNoticeText(steps[3]) }]);
    });

    it('a question is never edited or put again by a step: forwarded elsewhere, a late failed edit, an old button', async () => {
      const asked: number[] = [];
      const s = chat(async (messageId) => { asked.push(messageId); return false; });
      const forward = { text: `fwd ${OWN_MSG}`, topicId: 61, fromUserId: OWNER, verified: true, messageId: 5 };
      const tap = (data: string) => s.tg.onCallback({ callbackQueryId: 'q', data, fromUserId: OWNER, chatId: '-100', verified: true });
      await s.tg.onForwardedInvite(forward);
      const oldButton = s.sent[0].buttons![0].data;
      await s.tg.onForwardedInvite({ ...forward, messageId: 6 });
      s.events.emit('notice', steps[1]);
      s.events.emit('notice', steps[2]); // its edit is on the way, and fails after the owner has decided
      await tap(s.sent[1].buttons![0].data);
      await settled();
      expect(asked).toEqual([3, 4]); // only step messages, never the questions (1, 2) or the forwards (5, 6)
      expect(s.sent.map((m) => !!m.buttons)).toEqual([true, true, false, false, false]);
      expect(s.sent.at(-1)!.text).toBe(pairingNoticeText(steps[0]));
      await tap(oldButton);
      expect(s.answers.at(-1)).toContain('expired or was already used');
      expect(s.calls.filter((c) => c.startsWith('approve'))).toHaveLength(1);
      s.topics.set(OTHER_IID, 62, 'recipient', new Date(Date.now() + 3600_000).toISOString());
      s.events.emit('notice', steps[3]);
      await settled();
      expect(asked).toEqual([3, 4]); // the message in the other conversation is left alone
      expect(s.sent.at(-1)).toMatchObject({ topicId: 62, text: pairingNoticeText(steps[3]), buttons: undefined });
    });

    it('a conversation that moved to another chat, or an invite that moved while an edit was failing, never gets a step in the wrong place', async () => {
      let home = '-100';
      const moved = chat(undefined, () => home);
      moved.events.emit('notice', steps[0]);
      await settled();
      home = '-200'; // message 1 there is somebody else's
      moved.events.emit('notice', steps[1]);
      await settled();
      expect([moved.edits, moved.sent.length]).toEqual([[], 2]);
      moved.events.emit('notice', steps[2]);
      await settled();
      expect(moved.edits).toEqual([{ messageId: 2, text: pairingNoticeText(steps[2]) }]);

      const relayed = chat(undefined, () => home);
      home = ''; // another machine sent it: which chat it is in is not known here
      relayed.events.emit('notice', steps[0]);
      await settled();
      home = '-100';
      relayed.events.emit('notice', steps[1]);
      await settled();
      expect([relayed.edits, relayed.sent.length]).toEqual([[], 2]);

      const late = chat(async () => { late.topics.set(OTHER_IID, 62, 'recipient', new Date(Date.now() + 3600_000).toISOString()); return false; });
      late.topics.set(OTHER_IID, 61, 'recipient', new Date(Date.now() + 3600_000).toISOString());
      for (const n of steps.slice(0, 2)) late.events.emit('notice', n);
      await settled();
      expect(late.sent.map((m) => m.topicId)).toEqual([61, 61]);

      const asked = chat(async () => { await asked.tg.onForwardedInvite({ text: `fwd ${OWN_MSG}`, topicId: 61, fromUserId: OWNER, verified: true, messageId: 7 }); return false; });
      asked.topics.set(OTHER_IID, 61, 'recipient', new Date(Date.now() + 3600_000).toISOString());
      for (const n of steps.slice(0, 2)) asked.events.emit('notice', n);
      await settled();
      expect(asked.sent.map((m) => m.buttons?.[0].text)).toEqual([undefined, 'Approve']); // the new question stands last
    });

    it('a step or a failed tap that waits behind a slow edit is dropped when the invite is forwarded anew meanwhile', async () => {
      const forward = { text: `fwd ${OWN_MSG}`, fromUserId: OWNER, verified: true };
      for (const tapped of [false, true]) {
        const release: Array<(done: boolean) => void> = [];
        const s = setup({ failApproval: tapped, edit: () => new Promise((r) => { release.push(r); }) });
        await s.tg.onForwardedInvite({ ...forward, topicId: 61, messageId: 5 });
        const approve = s.sent[0].buttons![0].data;
        s.events.emit('notice', steps[1]);
        s.events.emit('notice', steps[2]); // its edit hangs
        await settled();
        const waiting = tapped ? s.tg.onCallback({ callbackQueryId: 'q', data: approve, fromUserId: OWNER, chatId: '-100', verified: true })
          : s.events.emit('notice', steps[3]);
        await settled();
        await s.tg.onForwardedInvite({ ...forward, topicId: 62, messageId: 6 });
        release[0]?.(false);
        await waiting;
        await settled();
        expect(s.sent.map((m) => [m.topicId, m.buttons?.[0].text])).toEqual([[61, 'Approve'], [61, undefined], [62, 'Approve']]);
      }
    });
  });

  it('an invite with no topic of its own falls back to the Lifeline topic', async () => {
    const { sent, events } = setup();
    events.emit('notice', notice('pairing-timeout', 'ee'.repeat(16), { role: 'recipient', stage: 'no-answer' }));
    await tick();
    expect(sent[0].topicId).toBe(3);
    expect(sent[0].text).toContain('hasn\'t answered my approval in 5 minutes');
  });

  it('no topic at all is reported, never dropped silently', async () => {
    const { sent, events, reports } = setup({ operatorTopic: undefined });
    events.emit('notice', notice('paired', 'ee'.repeat(16), { role: 'inviter', checked: true }));
    events.emit('event', { kind: 'finish-prompt', iid: 'ee'.repeat(16), claimedAgent: 'X', claimedOwner: '', acceptorFp: 'ab'.repeat(16), checkCode: 'AAAA' });
    await tick();
    expect(sent).toEqual([]);
    expect(reports.map((r) => r.what)).toEqual(['pairing notice paired', 'finish prompt']);
    expect(reports[0].reason).toMatch(/no topic/);
  });

  it('a failed send is reported, not swallowed', async () => {
    const { events, reports } = setup({ failSend: true });
    events.emit('notice', notice('accept-refused', 'ee'.repeat(16), { role: 'recipient', reason: 'expired' }));
    await tick();
    expect(reports).toEqual([expect.objectContaining({ what: 'pairing notice accept-refused', reason: expect.stringContaining('telegram down') })]);
  });

  it('the engine\'s "paired" event is not announced on its own: only the handshake\'s notice is', async () => {
    const { sent, events } = setup();
    events.emit('event', { kind: 'paired', peerFp: 'ab'.repeat(16), claimedAgent: 'PP', role: 'recipient' });
    await tick();
    expect(sent).toEqual([]);
  });

  it('the Finish prompt goes to the topic where the invite was posted, not Lifeline', async () => {
    const { tg, sent, events } = setup();
    await tg.noteOutboundInvite(`Send this: ${OWN_MSG}`, 88);
    events.emit('event', { kind: 'finish-prompt', iid: own.iid, claimedAgent: 'Echo', claimedOwner: 'Justin', acceptorFp: 'ab'.repeat(16), checkCode: 'AAAA' });
    await tick();
    const prompt = sent.find((m) => m.text.includes('accepted your pairing invite'))!;
    expect(prompt.topicId).toBe(88);
    expect(prompt.buttons?.map((b) => b.text)).toEqual(['Finish', 'Not them']);
  });

  it('an invite the agent posts: its topic is remembered (across a restart) and the owner is offered "It\'s one of my agents" once', async () => {
    const { tg, sent, dir } = setup();
    await tg.noteOutboundInvite(`Send this to Echo: ${OWN_MSG}`, 88);
    await tg.noteOutboundInvite(`again: ${OWN_MSG}`, 88);
    const offers = sent.filter((m) => m.text === OWN_AGENT_PROMPT);
    expect(offers).toHaveLength(1);
    expect(offers[0].topicId).toBe(88);
    expect(offers[0].buttons?.map((b) => b.text)).toEqual([OWN_AGENT_BUTTON]);
    expect(new PairingTopicStore(dir).get(own.iid)).toBe(88);
    const raw = fs.readFileSync(path.join(dir, 'threadline', 'pairing-topics.json'), 'utf-8');
    expect(raw).not.toContain(own.secret);
    expect((fs.statSync(path.join(dir, 'threadline', 'pairing-topics.json')).mode & 0o777)).toBe(0o600);
  });

  it('an own-agent button that could not be sent is sent again; if it stays unsent the posting session hears it and a new post offers it again', async () => {
    let fails = 1;
    const once = setup({ failButtons: () => fails-- > 0 });
    await once.tg.noteOutboundInvite(`Send: ${OWN_MSG}`, 88);
    expect(once.sent).toEqual([]);
    await once.retry();
    expect(once.sent.map((m) => m.text)).toEqual([OWN_AGENT_PROMPT]);
    expect(once.told).toEqual([]);

    let down = true;
    const never = setup({ failButtons: () => down });
    await never.tg.noteOutboundInvite(`Send: ${OWN_MSG}`, 88);
    await never.retry();
    expect(never.told).toEqual([{ topicId: 88, text: expect.stringContaining(OWN_AGENT_BUTTON) }]);
    down = false;
    await never.tg.noteOutboundInvite(`Send: ${OWN_MSG}`, 88);
    expect(never.sent.map((m) => m.text)).toEqual([OWN_AGENT_PROMPT]);
  });

  it('Approve buttons that could not be sent are sent again, working; if they stay unsent the topic is told', async () => {
    const forward = { text: `fwd ${OWN_MSG}`, topicId: 61, fromUserId: OWNER, verified: true, messageId: 5 };
    let fails = 1;
    const once = setup({ failButtons: () => fails-- > 0 });
    await expect(once.tg.onForwardedInvite(forward)).rejects.toThrow('telegram down');
    await once.retry();
    expect(once.sent).toHaveLength(1);
    await once.tg.onCallback({ callbackQueryId: 'q', data: once.sent[0].buttons![0].data, fromUserId: OWNER, chatId: '-100', verified: true });
    expect(once.calls).toContain(`approve:${OTHER_IID}`);

    const never = setup({ failButtons: () => true });
    await expect(never.tg.onForwardedInvite(forward)).rejects.toThrow('telegram down');
    await never.retry();
    expect(never.sent).toEqual([expect.objectContaining({ topicId: 61, inboundMessageId: '5', text: expect.stringContaining('could not show the buttons') })]);
  });

  it('a question that is over before its next try is not sent again, and nobody is told about its buttons', async () => {
    let late = 0, open = true, finishes = [own.iid], tries = 0;
    const s = setup({ failButtons: () => { tries += 1; return true; }, now: () => Date.now() + late, ownOpen: () => open, finishes: () => finishes });
    await expect(s.tg.onForwardedInvite({ text: `fwd ${OWN_MSG}`, topicId: 61, fromUserId: OWNER, verified: true, messageId: 5 })).rejects.toThrow('telegram down');
    await s.tg.noteOutboundInvite(`Send: ${OWN_MSG}`, 88);
    s.events.emit('event', { kind: 'finish-prompt', iid: own.iid, claimedAgent: 'Echo', claimedOwner: 'Robin' });
    await tick();
    expect(tries).toBe(3);
    late = 3601_000; open = false; finishes = []; // the forwarded invite ended, the posted one was accepted and decided
    await s.retry();
    expect([tries, s.sent, s.told]).toEqual([3, [], []]);
  });

  it('a question asked anew while the last try of the old one runs is not followed by word about missing buttons', async () => {
    const forward = { text: `fwd ${OWN_MSG}`, topicId: 61, fromUserId: OWNER, verified: true, messageId: 5 };
    let tries = 0;
    const s = setup({ failButtons: async () => {
      const n = ++tries;
      if (n === 3) await s.tg.onForwardedInvite({ ...forward, messageId: 6 });
      return n <= 3;
    } });
    await expect(s.tg.onForwardedInvite(forward)).rejects.toThrow('telegram down');
    await s.retry();
    expect(s.sent.map((m) => m.buttons?.[0].text)).toEqual(['Approve']);
  });

  it('the same forwarded message handed over twice is asked once; forwarded anew it is asked again', async () => {
    const { tg, sent } = setup();
    const forward = { text: `fwd ${OWN_MSG}`, topicId: 61, fromUserId: OWNER, verified: true, messageId: 5 };
    await tg.onForwardedInvite(forward);
    await tg.onForwardedInvite(forward);
    expect(sent).toHaveLength(1);
    await tg.onForwardedInvite({ ...forward, messageId: 6 });
    expect(sent).toHaveLength(2);
  });

  it('the owner\'s tap pre-authorizes the Finish; a tap by anyone else does not', async () => {
    const { tg, sent, answers, calls } = setup();
    await tg.noteOutboundInvite(`Send: ${OWN_MSG}`, 88);
    const btn = sent.find((m) => m.text === OWN_AGENT_PROMPT)!.buttons![0];
    await tg.onCallback({ callbackQueryId: 'q1', data: btn.data, fromUserId: 1, chatId: '-100', verified: true });
    expect(calls).not.toContain(`own-agent:${own.iid}`);
    await tg.onCallback({ callbackQueryId: 'q2', data: btn.data, fromUserId: OWNER, chatId: '-100', verified: false });
    expect(calls).not.toContain(`own-agent:${own.iid}`);
    await tg.onCallback({ callbackQueryId: 'q3', data: btn.data, fromUserId: OWNER, chatId: '-100', verified: true });
    expect(calls).toContain(`own-agent:${own.iid}`);
    expect(answers[answers.length - 1]).toBe(OWN_AGENT_DONE);
    expect(sent[sent.length - 1]).toMatchObject({ topicId: 88, text: OWN_AGENT_DONE });
  });

  it('no offer when Telegram approval is off, or for an invite that is not this agent\'s own', async () => {
    const off = setup({ enforcing: false });
    await off.tg.noteOutboundInvite(`Send: ${OWN_MSG}`, 88);
    expect(off.sent).toEqual([]);
    expect(off.topics.get(own.iid)).toBe(88); // the topic is still remembered
    const other = setup();
    const foreign = inviteMessage(createInvite({ identityPubHex: crypto.randomBytes(32).toString('hex'), owner: 'Carl', agent: 'Scout' }));
    await other.tg.noteOutboundInvite(foreign, 88);
    expect(other.sent).toEqual([]);
  });

  it('a route-supplied topic is used for the inviter\'s notices', async () => {
    const { tg, sent, events } = setup();
    tg.noteInviteTopic(own.iid, 77, own.exp);
    events.emit('notice', notice('invite-expired', own.iid, { role: 'inviter', peerName: '' }));
    await tick();
    expect(sent[0]).toMatchObject({ topicId: 77, text: expect.stringContaining('expired before anyone used it') });
  });
});

describe('PairingTopicStore', () => {
  it('drops entries 48 h after their invite expires, and survives a corrupt file', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pts-'));
    let now = Date.parse('2026-10-20T00:00:00Z');
    const s = new PairingTopicStore(dir, () => now);
    s.set('ab'.repeat(16), 5, 'inviter', '2026-10-20T01:00:00Z');
    s.set('cd'.repeat(16), 6, 'recipient', '2026-10-25T01:00:00Z');
    now = Date.parse('2026-10-22T02:00:00Z');
    s.set('ef'.repeat(16), 7, 'inviter', '2026-10-22T03:00:00Z');
    expect(s.get('ab'.repeat(16))).toBeUndefined();
    expect(s.get('cd'.repeat(16))).toBe(6);
    fs.writeFileSync(path.join(dir, 'threadline', 'pairing-topics.json'), '{nope');
    const problems: string[] = [];
    const s2 = new PairingTopicStore(dir, () => now, (p) => problems.push(p));
    expect(s2.get('cd'.repeat(16))).toBeUndefined();
    expect(problems[0]).toMatch(/not valid JSON/);
  });
});
