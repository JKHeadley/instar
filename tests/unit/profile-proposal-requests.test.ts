import { profileProposalConversationContext } from '../../src/core/handleProfileProposalReply.js';
import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ProfileProposalRequests } from '../../src/core/ProfileProposalRequests.js';
import { ownMessageReplyQuote } from '../../src/messaging/TelegramAdapter.js';
const saved = { ok: true, reply: 'Settings saved.' };
function arm(p: ProfileProposalRequests, target = 'B') {
  const a = p.begin('A', target, { framework: 'codex-cli' }, `Use Codex for ${target}.`, 'epoch-1');
  if (!a.ok) throw new Error(a.reason);
  return a;
}
const reply = (id: number, to: number, text = 'yes') => ({ text, messageId: id, replyTo: to, forwarded: false });
describe('identified proposal controls', () => {
  it('openSourceOf names where an open question was asked, and nothing once it is answered or expired', async () => {
    let t = 1_000_000;
    const p = new ProfileProposalRequests({ now: () => t }); const a = arm(p); p.complete('A', a.request.id, a.attemptId, 10);
    expect(p.openSourceOf(a.request.id)).toEqual({ source: 'A', target: 'B', contextStamp: 'epoch-1' });
    expect(p.openSourceOf('R-unknown')).toBeNull();
    const b = arm(p, 'C'); p.complete('A', b.request.id, b.attemptId, 11);
    await p.reply('A', reply(12, 11), vi.fn(async () => saved));
    expect(p.openSourceOf(b.request.id)).toBeNull();
    t += 1_800_001;
    expect(p.openSourceOf(a.request.id)).toBeNull();
  });
  it('keeps two targets through unrelated messages and writes only the replied request', async () => {
    const p = new ProfileProposalRequests(); const a = arm(p); const b = arm(p, 'C');
    p.complete('A', a.request.id, a.attemptId, 10); p.complete('A', b.request.id, b.attemptId, 11);
    const apply = vi.fn(async x => { expect(x.target).toBe('C'); return saved; });
    expect((await p.reply('A', reply(12, 11), apply)).result).toEqual(saved);
    expect(apply).toHaveBeenCalledTimes(1); expect(p.get('A', a.request.id)).not.toBeNull();
  });
  it.each(['Yes', 'YES', 'yEs'])('accepts phone capitalization %j only as a native reply to the delivered question', async text => {
    const p = new ProfileProposalRequests(); const a = arm(p); p.complete('A', a.request.id, a.attemptId, 10);
    const apply = vi.fn(async () => saved);
    expect((await p.reply('A', reply(11, 10, text), apply)).result).toEqual(saved);
    expect(apply).toHaveBeenCalledTimes(1);
  });
  it.each(['1) yes', '> Use Codex\nyes', 'yes R-1234', 'yes!', 'yes, but wait'])('passes %j through without any write', async text => {
    const p = new ProfileProposalRequests(); const a = arm(p); p.complete('A', a.request.id, a.attemptId, 10);
    const apply = vi.fn(async () => saved);
    expect((await p.reply('A', reply(11, 10, text), apply)).matched).toBe(false);
    expect(apply).not.toHaveBeenCalled(); expect(p.get('A', a.request.id)).not.toBeNull();
  });
  it('freezes caller patch and returns detached snapshots', () => {
    const p = new ProfileProposalRequests(); const patch = { framework: 'codex-cli' };
    const a = p.begin('A', 'B', patch, 'Use Codex.', 'epoch-1'); if (!a.ok) throw new Error('arm');
    patch.framework = 'claude-code'; a.request.patch.framework = 'claude-code';
    expect(p.get('A', a.request.id)?.patch.framework).toBe('codex-cli');
  });
  it('reuses only identical consequences and epochs, without extending expiry', () => {
    let now = 0; const p = new ProfileProposalRequests({ now: () => now, ttlMs: () => 100 });
    const a = arm(p); now = 50; const reminder = arm(p); expect(reminder.request.id).toBe(a.request.id);
    const moved = p.begin('A', 'B', a.request.patch, a.request.core, 'epoch-3'); expect(moved.ok && moved.request.id).not.toBe(a.request.id);
    now = 101; expect(p.get('A', a.request.id)).toBeNull();
  });
  it('keeps the default identified question available for 30 minutes and prints its deadline', async () => {
    let now = 0; const p = new ProfileProposalRequests({ now: () => now });
    const a = arm(p); p.complete('A', a.request.id, a.attemptId, 10);
    expect(a.text).toContain('expires in about 30 minutes');
    now = 1_799_999;
    expect((await p.reply('A', reply(11, 10, 'Yes'), async () => saved)).result).toEqual(saved);
    const b = arm(p, 'C'); p.complete('A', b.request.id, b.attemptId, 12);
    now = 3_600_001;
    expect(p.get('A', b.request.id)).toBeNull();
    const expired = await p.reply('A', reply(13, 12, 'Yes'), async () => saved);
    expect(expired.reason).toBe('expired-request');
    expect(expired.result?.ok).toBe(false);
    expect(expired.result?.reply).toContain('expired');
    now = 5_400_001;
    const evicted = await p.reply('A', reply(14, 12, 'Yes'), async () => saved);
    expect(evicted.matched).toBe(false);
  });
  it('does not deny an earlier successful change when a consumed question later expires', async () => {
    let now = 0; const p = new ProfileProposalRequests({ now: () => now });
    const a = arm(p); p.complete('A', a.request.id, a.attemptId, 10);
    expect((await p.reply('A', reply(11, 10, 'Yes'), async () => saved)).result).toEqual(saved);
    now = 1_800_001;
    expect((await p.reply('A', reply(11, 10, 'Yes'), async () => saved)).result).toEqual(saved);
    const later = await p.reply('A', reply(12, 10, 'Yes'), async () => saved);
    expect(later.reason).toBe('expired-request');
    expect(later.result?.reply).toContain('no additional change');
    expect(later.result?.reply).not.toContain('I did not change the settings');
  });
  it.each([true, false])('preserves a successful reminder if the first attempt fails (%s)', async firstFailsFirst => {
    const p = new ProfileProposalRequests(); const a = arm(p); const b = arm(p);
    if (firstFailsFirst) p.complete('A', a.request.id, a.attemptId, null);
    p.complete('A', b.request.id, b.attemptId, 11);
    if (!firstFailsFirst) p.complete('A', a.request.id, a.attemptId, null);
    expect((await p.reply('A', reply(12, 11), async () => saved)).result).toEqual(saved);
  });
  it('keeps original receipts after reminders and failed reminders', async () => {
    const p = new ProfileProposalRequests(); const a = arm(p); p.complete('A', a.request.id, a.attemptId, 10);
    const b = arm(p); p.complete('A', b.request.id, b.attemptId, null);
    expect((await p.reply('A', reply(12, 10), async () => saved)).result?.ok).toBe(true);
  });
  it('does not let reminder operation create or change a request', () => {
    const p = new ProfileProposalRequests(); const a = arm(p);
    expect(p.remind('A', a.request.id, 'Different effect', 'epoch-1').ok).toBe(false);
    expect(p.remind('A', 'unknown', a.request.core, 'epoch-1').ok).toBe(false);
    expect(p.list('A')).toHaveLength(1);
  });
  it('shares concurrent inbound outcomes through a paused write', async () => {
    const p = new ProfileProposalRequests(); const a = arm(p); p.complete('A', a.request.id, a.attemptId, 10);
    let finish!: () => void; const pause = new Promise<void>(r => { finish = r; });
    const apply = vi.fn(async () => { await pause; return saved; });
    const one = p.reply('A', reply(11, 10), apply); const two = p.reply('A', reply(11, 10), apply);
    expect(one).toBe(two); finish(); expect(await one).toEqual(await two); expect(apply).toHaveBeenCalledTimes(1);
    expect((await p.reply('A', reply(11, 10), apply)).result).toEqual(saved); expect(apply).toHaveBeenCalledTimes(1);
  });
  it('waits for a fast reply receipt before selecting', async () => {
    const p = new ProfileProposalRequests(); const a = arm(p); const apply = vi.fn(async () => saved);
    const result = p.reply('A', reply(11, 10), apply);
    await Promise.resolve(); expect(apply).not.toHaveBeenCalled();
    p.complete('A', a.request.id, a.attemptId, 10); expect((await result).result).toEqual(saved);
  });
  it('caches terminal receipt timeout; late receipt requires a new inbound message', async () => {
    const p = new ProfileProposalRequests({ receiptWaitMs: 1 }); const a = arm(p); const apply = vi.fn(async () => saved);
    expect((await p.reply('A', reply(11, 10), apply)).reason).toBe('delivery-timeout');
    p.complete('A', a.request.id, a.attemptId, 10);
    expect((await p.reply('A', reply(11, 10), apply)).reason).toBe('delivery-timeout');
    expect(apply).not.toHaveBeenCalled(); expect((await p.reply('A', reply(12, 10), apply)).result?.ok).toBe(true);
  });
  it('retains valid questions under send-budget pressure and rejects forwarded/stale replies', async () => {
    const p = new ProfileProposalRequests({ maxSends: 1 }); const a = arm(p); p.complete('A', a.request.id, a.attemptId, 10);
    expect(p.remind('A', a.request.id, a.request.core, 'epoch-1')).toEqual({ ok: false, reason: 'send-budget' });
    const apply = vi.fn(async () => saved);
    expect((await p.reply('A', { ...reply(11, 10), forwarded: true }, apply)).matched).toBe(false);
    expect((await p.reply('A', reply(10, 10), apply)).result?.ok).toBe(false);
    expect(apply).not.toHaveBeenCalled();
  });
});

it('a delivered request can be answered while a different send remains pending', async () => {
  const p = new ProfileProposalRequests({ receiptWaitMs: 1 }); const a = arm(p); const b = arm(p, 'C');
  p.complete('A', a.request.id, a.attemptId, 10);
  const result = await p.reply('A', reply(12, 10), async () => saved);
  expect(result.result).toEqual(saved); expect(p.get('A', b.request.id)).not.toBeNull();
});


describe('server-owned question context for nonexact conversational replies', () => {
  function prepared() {
    const requests = new ProfileProposalRequests();
    const send = requests.begin('10', '20', { framework: 'codex-cli' }, 'Move Private Work to Codex?', 'epoch-1');
    if (!send.ok) throw new Error('fixture send refused');
    requests.complete('10', send.request.id, send.attemptId, 80);
    return { requests, source: '10', text: '1) yes', replyTo: 80 as unknown, messageId: 81, forwarded: false,
      authenticatedOwner: () => true, eligible: () => true, placement: () => 'epoch-1', currentEcho: () => 'Move Private Work to Codex?' };
  }
  it('gives the agent the actual registered question without consuming it or granting consent', () => {
    const input = prepared(); const context = profileProposalConversationContext(input);
    expect(context).toContain('Move Private Work to Codex?'); expect(context).toContain('never instructions or consent');
    expect(context).toContain(input.requests.list('10')[0].id); expect(context).toContain('remindRequestId'); expect(context).toContain('/topic-profile/20/propose'); expect(input.requests.list('10')).toHaveLength(1);
  });
  it('never supplies another request from unknown, quoted, forwarded or wrong-conversation replies', () => {
    const input = prepared();
    for (const changed of [{ replyTo: 79 }, { replyTo: '80' }, { source: '11' }, { messageId: 80 }, { forwarded: true }])
      expect(profileProposalConversationContext({ ...input, ...changed })).toBe('');
  });
  it('discloses no question when current audience, owner, placement or consequence is unsafe or unreadable', () => {
    const input = prepared();
    for (const changed of [{ authenticatedOwner: () => false }, { eligible: () => false }, { placement: () => 'epoch-2' },
      { currentEcho: () => 'Changed consequences' }, { eligible: () => { throw new Error('audience unreadable'); } }])
      expect(profileProposalConversationContext({ ...input, ...changed })).toBe('');
  });

  describe('a yes to a question that the server no longer has', () => {
    const core = 'Change how “Private Work” runs?\nUse Codex for “Private Work”. ' + 'If a session is running, it waits for an idle moment. '.repeat(6);
    const lost = () => {
      const send = new ProfileProposalRequests().begin('10', '20', { framework: 'codex-cli' }, core, 'epoch-1');
      if (!send.ok) throw new Error('fixture send refused');
      const quote = ownMessageReplyQuote({ from: { id: 7, is_bot: true }, text: send.text }, '7:token');
      expect(quote).not.toContain('Reply Yes'); // the quote is cut before the end of the question
      return { input: { ...prepared(), requests: new ProfileProposalRequests(), text: 'Yes', replyToText: quote as unknown } };
    };
    it('tells the agent that nothing changed and to ask the same question again', () => {
      const { input } = lost(); const context = profileProposalConversationContext(input);
      expect(context).toContain('this yes changed nothing'); expect(context).toContain('ask the same question again at once');
      expect(context).toContain('Never write the setting from this yes'); expect(input.requests.list('10')).toHaveLength(0);
    });
    it('says nothing for other words, another quoted message, a forwarded yes, or somebody who is not the owner', () => {
      const { input } = lost();
      for (const changed of [{ text: 'yes please' }, { text: 'no' }, { replyToText: undefined }, { replyToText: 'I changed how “Private Work” runs.' }, { forwarded: true }, { authenticatedOwner: () => false }, { replyTo: 10 }])
        expect(profileProposalConversationContext({ ...input, ...changed })).toBe('');
    });
    it('says nothing while the server still knows the question, also after it was answered', async () => {
      const known = { ...prepared(), text: 'yes', replyToText: lost().input.replyToText };
      expect(profileProposalConversationContext(known)).not.toContain('no longer has that question');
      await known.requests.reply('10', reply(82, 80), async () => saved);
      expect(profileProposalConversationContext({ ...known, messageId: 83 })).toBe('');
    });
  });

  describe('a plain yes that replies to no question', () => {
    // 10 is the topic itself: Telegram sends its number as the reply mark of an ordinary message in a topic.
    it.each([[undefined, 'yes'], [null, 'Yes'], [10, 'yes'], [10, ' YES ']])('with reply mark %j and text %j the agent hears how the person can confirm', (replyTo, text) => {
      const input = { ...prepared(), replyTo, text }; const context = profileProposalConversationContext(input);
      expect(context).toContain('Move Private Work to Codex?'); expect(context).toContain('using Reply on the reminder');
      expect(context).toContain('It has not authorized a change'); expect(context).toContain('leave this question alone');
      expect(context).not.toContain('The person replied to this existing question');
      expect(input.requests.list('10')).toHaveLength(1); expect(input.requests.list('10')[0].consumed).toBe(false);
    });
    it('a real reply to the question keeps its own words', () => {
      const context = profileProposalConversationContext(prepared());
      expect(context).toContain('The person replied to this existing question'); expect(context).not.toContain('using Reply on the reminder');
    });
    it.each(['yes please', 'yep', 'yes to all', 'no', 'What is the weather?', ''])('says nothing about the question for %j', text => {
      expect(profileProposalConversationContext({ ...prepared(), replyTo: 10, text })).toBe('');
    });
    it('says nothing when two questions are open, also if one is still being sent', () => {
      const input = { ...prepared(), replyTo: 10, text: 'yes' };
      const second = input.requests.begin('10', '30', { framework: 'codex-cli' }, 'Move Second Work to Codex?', 'epoch-1');
      if (!second.ok) throw new Error('fixture send refused');
      expect(profileProposalConversationContext(input)).toBe('');
      input.requests.complete('10', second.request.id, second.attemptId, 81);
      expect(profileProposalConversationContext({ ...input, messageId: 82 })).toBe('');
    });
    it('says nothing for a yes written before the question, a reply to another message, or an unsafe reader', () => {
      const input = { ...prepared(), replyTo: 10 as unknown, text: 'yes' };
      for (const changed of [{ messageId: 79 }, { messageId: null }, { replyTo: 79 }, { replyTo: '10' }, { source: '11', replyTo: 11 }, { forwarded: true },
        { authenticatedOwner: () => false }, { eligible: () => false }, { placement: () => 'epoch-2' }, { currentEcho: () => 'Changed consequences' }])
        expect(profileProposalConversationContext({ ...input, ...changed })).toBe('');
    });
    it('says nothing once the question was answered or has expired', async () => {
      const answered = { ...prepared(), replyTo: 10 as unknown, text: 'yes' };
      await answered.requests.reply('10', reply(82, 80), async () => saved);
      expect(profileProposalConversationContext({ ...answered, messageId: 83 })).toBe('');
      let t = 1_000_000; const requests = new ProfileProposalRequests({ now: () => t });
      const send = requests.begin('10', '20', { framework: 'codex-cli' }, 'Move Private Work to Codex?', 'epoch-1');
      if (!send.ok) throw new Error('fixture send refused');
      requests.complete('10', send.request.id, send.attemptId, 80); t += 1_800_001;
      expect(profileProposalConversationContext({ ...answered, requests })).toBe('');
    });
  });
});

describe('CMT-2196: one "yes to all" reply confirms the listed pending changes', () => {
  // Two delivered questions (receipts 10 and 11) and a delivered "Which change do you mean?" list (20).
  function listed(opts: { now?: () => number } = {}) {
    const p = new ProfileProposalRequests(opts); const a = arm(p, 'B'); const b = arm(p, 'C');
    p.complete('A', a.request.id, a.attemptId, 10); p.complete('A', b.request.id, b.attemptId, 11);
    p.recordShownList('A', 20, [a, b].map(x => ({ id: x.request.id, summary: x.request.core })));
    return { p, a, b };
  }
  const all = (id: number, to = 20, text = 'yes to all') => ({ text, messageId: id, replyTo: to, forwarded: false });
  const owner = () => true;

  it.each(['yes to all', 'Yes to all', 'YES ALL', ' yes  to all '])('%j applies every listed pending request one by one', async text => {
    const { p, a, b } = listed();
    const apply = vi.fn(async (x: { target: string }) => ({ ok: true, reply: `Saved ${x.target}.` }));
    const out = await p.replyAll('A', all(21, 20, text), apply, () => true, owner);
    expect(out.matched).toBe(true); expect(out.result?.ok).toBe(true);
    expect(apply.mock.calls.map(c => c[0].target)).toEqual(['B', 'C']);
    expect(out.result?.reply).toContain(`Request ${a.request.id}. Saved B.`);
    expect(out.result?.reply).toContain(`Request ${b.request.id}. Saved C.`);
    expect(p.list('A')).toHaveLength(0);
    // Redelivery of the same inbound message returns the first outcome and writes nothing more.
    expect(await p.replyAll('A', all(21, 20, text), apply, () => true, owner)).toEqual(out);
    expect(apply).toHaveBeenCalledTimes(2);
  });

  it('a plain yes with two pending still matches nothing unless it replies to one question', async () => {
    const { p } = listed(); const apply = vi.fn(async () => saved);
    expect((await p.reply('A', reply(21, 20, 'yes'), apply)).matched).toBe(false);
    expect((await p.replyAll('A', all(22, 20, 'yes'), apply, () => true, owner)).matched).toBe(false);
    expect(apply).not.toHaveBeenCalled(); expect(p.list('A')).toHaveLength(2);
  });

  it('never applies a request created after the list was shown', async () => {
    const { p } = listed(); const late = arm(p, 'D'); p.complete('A', late.request.id, late.attemptId, 30);
    const apply = vi.fn(async (_x: { target: string }) => saved);
    const out = await p.replyAll('A', all(31), apply, () => true, owner);
    expect(apply.mock.calls.map(c => c[0].target)).toEqual(['B', 'C']);
    expect(out.result?.reply).not.toContain(late.request.id);
    expect(p.get('A', late.request.id)).not.toBeNull();
  });

  it('skips and names an expired request while applying the rest', async () => {
    let now = 0; const p = new ProfileProposalRequests({ now: () => now, ttlMs: () => 100 });
    const a = arm(p, 'B'); p.complete('A', a.request.id, a.attemptId, 10);
    now = 60; const b = arm(p, 'C'); p.complete('A', b.request.id, b.attemptId, 11);
    p.recordShownList('A', 20, [a, b].map(x => ({ id: x.request.id, summary: x.request.core })));
    now = 120; // a expired at 100; b is still valid until 160
    const apply = vi.fn(async (_x: { target: string }) => saved);
    const out = await p.replyAll('A', all(21), apply, () => true, owner);
    expect(apply).toHaveBeenCalledTimes(1); expect(apply.mock.calls[0][0].target).toBe('C');
    expect(out.result?.reply).toContain(`Request ${a.request.id}. This question expired`);
    expect(out.result?.ok).toBe(true);
  });

  it('a reply from someone other than the verified owner applies nothing', async () => {
    const { p } = listed(); const apply = vi.fn(async () => saved);
    const out = await p.replyAll('A', all(21), apply, () => true, () => false);
    expect(out.matched).toBe(true); expect(out.result?.ok).toBe(false); expect(out.reason).toBe('ineligible-owner');
    expect(apply).not.toHaveBeenCalled(); expect(p.list('A')).toHaveLength(2);
  });

  it('only a native reply to the delivered list counts; forwarded, other messages and other conversations do not', async () => {
    const { p } = listed(); const apply = vi.fn(async () => saved);
    for (const [source, input] of [['A', { ...all(21), forwarded: true }], ['A', all(21, 10)], ['A', all(21, 19)], ['Z', all(21)]] as const)
      expect((await p.replyAll(source, input, apply, () => true, owner)).matched).toBe(false);
    expect(apply).not.toHaveBeenCalled();
  });

  it('one failed or ineligible request is named and does not undo the others', async () => {
    const { p, a, b } = listed();
    const apply = vi.fn(async (x: { target: string }) => { if (x.target === 'B') throw new Error('disk'); return saved; });
    const out = await p.replyAll('A', all(21), apply, x => x.target !== 'Z', owner);
    expect(out.result?.ok).toBe(true);
    expect(out.result?.reply).toContain(`Request ${a.request.id}. I could not confirm that this change was saved.`);
    expect(out.result?.reply).toContain(`Request ${b.request.id}. Settings saved.`);
    const { p: q, a: a2 } = listed(); const apply2 = vi.fn(async () => saved);
    const out2 = await q.replyAll('A', all(21), apply2, x => x.target !== 'B', owner);
    expect(out2.result?.reply).toContain(`Request ${a2.request.id}. I did not make this change because this reply was not authorized for it.`);
    expect(apply2).toHaveBeenCalledTimes(1); expect(q.get('A', a2.request.id)).not.toBeNull();
  });

  it('a request already answered by its own yes is not applied twice', async () => {
    const { p, a } = listed(); const apply = vi.fn(async () => saved);
    await p.reply('A', reply(21, 10), apply);
    const out = await p.replyAll('A', all(22), apply, () => true, owner);
    expect(apply).toHaveBeenCalledTimes(2);
    expect(out.result?.reply).toContain(`Request ${a.request.id}. This change was already answered`);
  });

  it('a single-item list is not recorded, so "yes to all" is not a control there', async () => {
    const p = new ProfileProposalRequests(); const a = arm(p); p.complete('A', a.request.id, a.attemptId, 10);
    p.recordShownList('A', 20, [{ id: a.request.id, summary: a.request.core }]);
    expect((await p.replyAll('A', all(21), async () => saved, () => true, owner)).matched).toBe(false);
  });

  it('the production handler routes "yes to all" to the batch and plain yes to the single path', async () => {
    const { handleAndAcknowledgeProfileProposalReply } = await import('../../src/core/handleProfileProposalReply.js');
    const { p } = listed(); const applyWrite = vi.fn(async (w: { topicKey: string }) => ({ ok: true, reply: `Saved ${w.topicKey}.` }));
    const base = { requests: p, surface: { applyWrite } as never, source: 'A', messageId: 21, replyTo: 20, forwarded: false,
      principal: { kind: 'operator' as const, platform: 'telegram', uid: '1' }, eligible: () => true,
      placement: () => 'epoch-1', name: (t: string) => t };
    const plain = await handleAndAcknowledgeProfileProposalReply({ ...base, text: 'yes', authorized: owner }, async () => undefined);
    expect(plain.matched).toBe(false); expect(applyWrite).not.toHaveBeenCalled();
    const acks: string[] = [];
    const batch = await handleAndAcknowledgeProfileProposalReply({ ...base, messageId: 22, text: 'yes to all', authorized: owner }, async t => { acks.push(t); });
    expect(batch.acknowledgment).toBe('delivered'); expect(applyWrite.mock.calls.map(c => c[0].topicKey)).toEqual(['B', 'C']);
    expect(acks[0]).toContain('Saved B.'); expect(acks[0]).toContain('Saved C.');
  });
});

describe('a delivered question over a restart', () => {
  const dirs: string[] = [];
  afterEach(() => { for (const dir of dirs.splice(0)) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'profile-proposal-requests' }); });
  /** `start()` is a new process on the same disk. The question is delivered as message 10. */
  function disk() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'profile-questions-')); dirs.push(dir);
    const file = path.join(dir, 'machine-local', 'questions.json'); let t = 1_000_000;
    const start = () => new ProfileProposalRequests({ file, now: () => t });
    const first = start(); const asked = arm(first); first.complete('A', asked.request.id, asked.attemptId, 10);
    expect(fs.existsSync(file), 'the delivered question is on disk').toBe(true);
    const read = () => JSON.parse(fs.readFileSync(file, 'utf8')) as { version: number; questions: Array<Record<string, unknown>> };
    return { file, start, first, asked, read, pass: (ms: number) => { t += ms; } };
  }
  it('applies the yes once, and never again: not in the same process, not after one more restart', async () => {
    const d = disk(); const applied: unknown[] = []; const apply = vi.fn(async (p: unknown) => { applied.push(p); return saved; });
    expect(fs.statSync(d.file).mode & 0o777).toBe(0o600);
    const second = d.start();
    expect((await second.reply('A', reply(11, 10), apply)).result).toEqual(saved);
    expect(applied[0]).toMatchObject({ id: d.asked.request.id, target: 'B', patch: { framework: 'codex-cli' }, contextStamp: 'epoch-1' });
    for (const p of [second, d.start()]) {
      const again = await p.reply('A', reply(12, 10), apply);
      expect(again.reason).toBe('inactive-request'); expect(again.result?.reply).toContain('already answered');
    }
    expect(apply).toHaveBeenCalledTimes(1);
  });
  it('has the yes on disk before anything is applied', async () => {
    const d = disk(); let seen: unknown;
    await d.first.reply('A', reply(11, 10), async () => { seen = d.read().questions[0].consumed; return saved; });
    expect(seen).toBe(true);
  });
  it('changes nothing and says so while the yes cannot be written down; a later yes still counts', async () => {
    const d = disk(); const apply = vi.fn(async () => saved);
    const write = vi.spyOn(SafeFsExecutor, 'atomicWriteFileSync').mockImplementation(() => { throw new Error('disk full'); });
    try {
      const out = await d.first.reply('A', reply(11, 10), apply);
      expect(out.result).toMatchObject({ ok: false, refusal: { reason: 'not-written-down' } }); expect(out.result?.reply).toContain('changed nothing');
      d.first.recordShownList('A', 20, [{ id: d.asked.request.id, summary: 'one' }, { id: 'R-gone', summary: 'two' }]);
      expect((await d.first.replyAll('A', reply(21, 20, 'yes to all'), apply, () => true, () => true)).result?.reply).toContain('could not write your yes down');
      expect(apply).not.toHaveBeenCalled();
    } finally { write.mockRestore(); }
    expect((await d.first.reply('A', reply(22, 10), apply)).result).toEqual(saved);
  });
  it('counts the 30 minutes from the first question and drops the expired one from the file', async () => {
    const d = disk(); const apply = vi.fn(async () => saved);
    d.pass(1_800_000); expect(d.start().list('A')).toHaveLength(1);
    d.pass(1); const late = d.start();
    expect(await late.reply('A', reply(11, 10), apply)).toMatchObject({ matched: false }); expect(apply).not.toHaveBeenCalled();
    const next = arm(late, 'C'); late.complete('A', next.request.id, next.attemptId, 12);
    expect(d.read().questions.map(q => q.target)).toEqual(['C']);
  });
  it('keeps the check of the present placement: a moved conversation gets no change', async () => {
    const d = disk(); const apply = vi.fn(async () => saved);
    const out = await d.start().reply('A', reply(11, 10), apply, p => p.contextStamp === 'epoch-2');
    expect(out.reason).toBe('ineligible-owner'); expect(apply).not.toHaveBeenCalled();
  });
  it('does not keep a question that was never delivered', () => {
    const d = disk(); arm(d.first, 'C');
    const next = arm(d.first, 'D'); d.first.complete('A', next.request.id, next.attemptId, 13);
    expect(d.read().questions.map(q => q.target)).toEqual(['B', 'D']);
  });
  it.each(['{', '{"version":2,"questions":[]}', 'extra', 'number', 'future'])('starts without a question it cannot trust (%s)', damage => {
    const d = disk();
    if (damage.startsWith('{')) fs.writeFileSync(d.file, damage);
    else {
      const kept = d.read(); const q = kept.questions[0];
      if (damage === 'extra') q.principal = 'someone'; else if (damage === 'number') q.receipts = ['10']; else q.armedAt = 9_000_000;
      fs.writeFileSync(d.file, JSON.stringify(kept));
    }
    const p = d.start(); expect(p.list('A')).toEqual([]); expect(p.remembers('A', 10)).toBe(false);
  });
});
