/** Project Momentum S11 case 29: owner corrections found by meaning across conversations (spec §3). */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { buildPurposeRecord, type CandidateMessage } from '../../src/core/PurposeRecordBuilder.js';

const KEY = 'telegram:150870';
const open = (k: string) => ({ kind: 'all-bearers' as const, sources: [k] });
const m = (id: string, conv: string, text: string): CandidateMessage => ({ messageId: id, conversationKey: conv, text, at: Number(id.split(':').pop()), sender: 'owner', access: open(conv) });

describe('S11 case 29', () => {
  it('a correction in another conversation that describes the project without naming it is found; one that names it is found; a comparison is not added', async () => {
    const origin = 'build the daily purpose review into instar for every agent';
    const unnamed = 'the evening check should also look at what each project spent its day on';
    const named = 'Project Momentum should publish the review folder only from the daily slot';
    const comparison = 'this is a bit like how the momentum judge works for waits';
    const msgs = [m(`${KEY}:1`, KEY, origin), m('telegram:141385:2', 'telegram:141385', unnamed), m('telegram:141385:3', 'telegram:141385', named), m('telegram:9:4', 'telegram:9', comparison)];
    const spans = (id: string, text: string, kind = 'change') => ({ messageId: id, direction: true, kind, spans: [{ text, endorsed: { kind: 'own-voice-continuous', messageId: id, reason: 'own words' }, keepsQualifications: true, supersededLater: false }] });
    const answer = { messages: [spans(`${KEY}:1`, origin, 'origin'), spans('telegram:141385:2', unnamed), spans('telegram:141385:3', named), { messageId: 'telegram:9:4', direction: false, reason: 'a comparison, not direction', spans: [] }] };
    let seen: string[] = [];
    const f = await buildPurposeRecord({
      candidates: async () => { seen = msgs.map((x) => x.messageId); return { messages: msgs, coverage: { conversations: [KEY, 'telegram:141385', 'telegram:9'], machines: ['m1'], through: 10, complete: true } }; },
      ask: async () => JSON.stringify(answer), previous: () => null, write: () => ({ outcome: 'emitted' }), scrub: (t) => t, leaseEpoch: () => 1, now: () => 10,
    }, { conversationKey: KEY, title: 'Project Momentum' });
    expect(seen).toContain('telegram:141385:2');
    expect(f.direction.map((q) => q.messageId)).toEqual([`${KEY}:1`, 'telegram:141385:2', 'telegram:141385:3']);
  });
  it('the runtime draws candidates from the agent\'s meaning search over every conversation, beside the keyword search', () => {
    const rt = fs.readFileSync(path.join(__dirname, '../../src/server/purposeReviewServiceRuntime.ts'), 'utf8');
    // The pool search (PurposePoolHistory) asks the agent's own search route in both modes, keyword then meaning.
    expect(rt).toContain('/mobile/conversations/search?q=${encodeURIComponent(q)}&mode=${mode}');
    expect(rt).toContain("return [await one('keyword'), await one('meaning')];");
  });
});
