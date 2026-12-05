/**
 * Unit: the practice-fold runner's reply is the assistant text in the turn of the exact request
 * (docs/specs/fold-runner-reply.md). Earned 2026-11-21: the reply was read from the Stop hook's
 * last_assistant_message, which neither reporter delivers whole.
 */
import { describe, it, expect } from 'vitest';
import { lastAssistantText, handoffRequestId, findHandoffReply } from '../../src/monitoring/foldShadowRunnerBoot.js';
import { buildHandoffRequest } from '../../src/monitoring/foldHandoff.js';

const user = (content: unknown) => {
  const uuid = `u${n++}`;
  const row = JSON.stringify({ type: 'user', uuid, parentUuid: lastUuid, message: { content } });
  lastUuid = uuid;
  return row;
};
let n = 0;
let lastUuid = '';
const stopDone = (kind = 'hook_success', parent: string = lastUuid) => { const u = `s${n++}`; const line = JSON.stringify({ type: 'attachment', uuid: u, parentUuid: parent, attachment: { type: kind, hookEvent: 'Stop' } }); lastUuid = u; return line; };
const stopSummary = (parentUuid: string = lastUuid) => JSON.stringify({ type: 'system', subtype: 'stop_hook_summary', parentUuid });
const saidOnly = (text: string, stop: string = 'end_turn', parentUuid = lastUuid) => { const u = `a${n++}`; lastUuid = u; return JSON.stringify({ type: 'assistant', uuid: u, parentUuid, message: { id: `m${n++}`, stop_reason: stop, content: [{ type: 'text', text }] } }); };
/** A finished reply: the message, then Claude Code's Stop-hook result for it (linked by parentUuid). */
const said = (text: string) => { const m = saidOnly(text); return `${m}\n${stopDone()}\n${stopSummary()}`; };
const tool = () => JSON.stringify({ type: 'assistant', message: { id: `m${n++}`, stop_reason: 'tool_use', content: [{ type: 'tool_use', name: 'Read' }] } });
const commentaryThenTool = () => { const id = `m${n++}`; return [
  JSON.stringify({ type: 'assistant', message: { id, stop_reason: 'tool_use', content: [{ type: 'text', text: "I'll check the file" }] } }),
  JSON.stringify({ type: 'assistant', message: { id, stop_reason: 'tool_use', content: [{ type: 'tool_use', name: 'Read' }] } }),
].join('\n'); };
const toolResult = () => user([{ type: 'tool_result', content: 'file text' }]);
const req = (id: string) => user(`[internal: context-budget handoff request, fold F, request ${id}; not from the operator]`);
const M = (id: string) => id;

describe('lastAssistantText with a request marker', () => {
  it('rejects a different request with the same marker before the exact request appears', () => {
    const header = '[internal: context-budget handoff request, fold F, request F-r0; not from the operator]';
    const exactRequest = header + '\nactual instructions';
    const transcript = [user(header + '\nother instructions'), user(exactRequest), said('HANDOFF')].join('\n');
    expect(findHandoffReply(transcript, 'F-r0', null, exactRequest)).toEqual({ text: '', requestUuid: null });
  });

  it('rejects the exact request when it descends from a different transcript parent', () => {
    const request = '[internal: context-budget handoff request, fold F, request F-r0; not from the operator]';
    const requestRecord = JSON.stringify({ type: 'user', uuid: 'request', parentUuid: 'older', message: { content: request } });
    expect(findHandoffReply(requestRecord + '\n', 'F-r0', null, request, 'expected')).toEqual({ text: '', requestUuid: null });
  });

  it('keeps the committed Stop endpoint when another turn is appended', () => {
    const request = '[internal: context-budget handoff request, fold F, request F-r0; not from the operator]';
    const prefix = [user(request), saidOnly('HANDOFF'), stopDone()].join('\n');
    const summary = JSON.stringify({ type: 'system', subtype: 'stop_hook_summary', uuid: 'committed', parentUuid: lastUuid });
    expect(findHandoffReply(prefix + '\n' + summary, 'F-r0', null, request).text).toBe('');
    const transcript = [prefix, summary, user('next turn'), said('unrelated answer'), ''].join('\n');
    expect(findHandoffReply(transcript, 'F-r0', null, request)).toMatchObject({ text: 'HANDOFF', endEntryId: 'committed' });
  });

  it('returns the reply in the request\'s own turn, across tool calls and tool results', () => {
    expect(lastAssistantText([said('old'), req('F-r0'), tool(), toolResult(), said('HANDOFF')].join('\n'), M('F-r0'))).toBe('HANDOFF');
  });
  it('an unrelated prompt after the request ends its turn: a later reply never answers it', () => {
    expect(lastAssistantText([req('F-r0'), user('unrelated question'), said('Done')].join('\n'), M('F-r0'))).toBe('');
  });
  it('the handoff written before an unrelated prompt still answers', () => {
    expect(lastAssistantText([req('F-r0'), said('HANDOFF'), user('unrelated'), said('other reply')].join('\n'), M('F-r0'))).toBe('HANDOFF');
  });
  it('a second request in the same fold is not answered by the first request\'s reply', () => {
    const tail = [req('F-r0'), said('FIRST HANDOFF')].join('\n');
    expect(lastAssistantText(tail, M('F-r1'))).toBe('');
    expect(lastAssistantText(tail + '\n' + [req('F-r1'), said('SECOND')].join('\n'), M('F-r1'))).toBe('SECOND');
  });
  it('a request id that is a prefix of another does not match it', () => {
    expect(lastAssistantText([req('F-r10'), said('TEN')].join('\n'), M('F-r1'))).toBe('');
  });
  it('a stale handoff before the request, a tool-only turn, and a torn final line answer nothing', () => {
    expect(lastAssistantText([said('{"schema":"fold-handoff/1"}'), req('F-r0'), tool(), '{"type":"assistant","mess'].join('\n'), M('F-r0'))).toBe('');
  });
  it('commentary before a tool call is not the reply (the turn is still running)', () => {
    expect(lastAssistantText([req('F-r0'), commentaryThenTool()].join('\n'), M('F-r0'))).toBe('');
    expect(lastAssistantText([req('F-r0'), commentaryThenTool(), toolResult(), said('FINAL')].join('\n'), M('F-r0'))).toBe('FINAL');
  });
  it('a torn final record after commentary answers nothing', () => {
    expect(lastAssistantText([req('F-r0'), commentaryThenTool(), toolResult(), '{"type":"assistant","message":{"id":"x","stop_reason":"end_tu'].join('\n'), M('F-r0'))).toBe('');
  });
  it('a prompt that quotes the marker never reopens or replaces the request turn', () => {
    const tail = [req('F-r1'), said('HANDOFF'), user('What does `request F-r1;` mean?'), said('It is an id.')].join('\n');
    expect(lastAssistantText(tail, M('F-r1'))).toBe('HANDOFF');
  });
  it('a reply split across records of one message is joined', () => {
    const request = req('F-r0');
    const id = 'mm';
    const a = JSON.stringify({ type: 'assistant', uuid: 'pa', parentUuid: lastUuid, message: { id, stop_reason: 'end_turn', content: [{ type: 'text', text: 'part one' }] } });
    const b = JSON.stringify({ type: 'assistant', uuid: 'pb', parentUuid: 'pa', message: { id, stop_reason: 'end_turn', content: [{ type: 'text', text: 'part two' }] } });
    expect(lastAssistantText([request, a, b, stopDone('hook_success', 'pb'), stopSummary()].join('\n'), M('F-r0'))).toBe('part one\n\npart two');
    expect(lastAssistantText([request, a].join('\n'), M('F-r0'))).toBe(''); // no Stop result yet: not finished
  });
  it('a finished-looking message without its Stop-hook result, or with a blocking Stop result, is not the reply', () => {
    expect(lastAssistantText([req('F-r0'), saidOnly('MAYBE')].join('\n'), M('F-r0'))).toBe('');
    { const request = req('F-r0'); const m = saidOnly('BLOCKED'); const s1 = stopDone('hook_success'); const s2 = stopDone('hook_blocking_error');
      expect(lastAssistantText([request, m, s1, s2, stopSummary()].join('\n'), M('F-r0'))).toBe(''); }
    { const request = req('F-r0'); const m = saidOnly('BLOCKED'); const s1 = stopDone('hook_blocking_error');
      expect(lastAssistantText([request, m, s1, said('AFTER BLOCK')].join('\n'), M('F-r0'))).toBe('AFTER BLOCK'); }
  });
  it('waits for the linked summary even after a successful Stop hook', () => {
    const reply = [req('F-r0'), saidOnly('DONE'), stopDone()];
    expect(lastAssistantText(reply.join('\n'), M('F-r0'))).toBe('');
    expect(lastAssistantText([...reply, stopSummary('other-message')].join('\n'), M('F-r0'))).toBe('');
    expect(lastAssistantText([...reply, stopSummary()].join('\n'), M('F-r0'))).toBe('DONE');
  });
  it('an unrecognised Stop attachment, or one not linked to the message, does not finish it', () => {
    { const request = req('F-r0'); const m = saidOnly('X'); expect(lastAssistantText([request, m, stopDone('hook_progress')].join('\n'), M('F-r0'))).toBe(''); }
    { const request = req('F-r0'); const m = saidOnly('X'); expect(lastAssistantText([request, m, stopDone('hook_success', 'someone-else')].join('\n'), M('F-r0'))).toBe(''); }
  });
  it('rejects a completed reply from a different transcript branch', () => {
    const request = req('F-r0');
    const reply = saidOnly('Unrelated', 'end_turn', 'another-branch');
    expect(lastAssistantText([request, reply, stopDone(), stopSummary()].join('\n'), 'F-r0')).toBe('');
  });
  it('a torn final line after a finished reply keeps the read pending', () => {
    expect(lastAssistantText([req('F-r0'), said('DONE'), '{"type":"attachment","attachment":{"type":"hook_bloc'].join('\n'), M('F-r0'))).toBe('');
  });
  it('Stop results linked to the selected message still count after the turn closes', () => {
    { const request = req('F-r0'); const m = saidOnly('H'); const ok = stopDone('hook_success'); const blk = stopDone('hook_blocking_error', ok.match(/"uuid":"([^"]+)"/)![1]);
      expect(lastAssistantText([request, m, ok, user('unrelated'), blk].join('\n'), M('F-r0'))).toBe(''); }
    { const request = req('F-r0'); const m = saidOnly('H2'); const mu = lastUuid; const ok = stopDone('hook_success', mu);
      expect(lastAssistantText([request, m, user('unrelated'), ok, stopSummary(mu)].join('\n'), M('F-r0'))).toBe('H2'); }
  });
  it('an image-only prompt after the request ends its turn', () => {
    expect(lastAssistantText([req('F-r0'), user([{ type: 'image', source: {} }]), said('about the image')].join('\n'), M('F-r0'))).toBe('');
  });
  it('continuity: once the request entry is known, a pasted copy of its header in a later prompt never stands in for it', () => {
    const orig = JSON.stringify({ type: 'user', uuid: 'U-orig', message: { content: '[internal: context-budget handoff request, fold F, request F-r0; x]' } });
    const pasted = JSON.stringify({ type: 'user', uuid: 'U-paste', message: { content: '[internal: context-budget handoff request, fold F, request F-r0; pasted]' } });
    expect(findHandoffReply([orig, said('REAL')].join('\n'), 'F-r0').requestUuid).toBe('U-orig');
    // later tail: the original scrolled out, only the pasted copy remains
    expect(lastAssistantText([pasted, said('FAKE')].join('\n'), 'F-r0', 'U-orig')).toBe('');
  });
  it('without a marker, the newest assistant text in the tail', () => {
    expect(lastAssistantText([said('a'), user('x'), said('b')].join('\n'))).toBe('b');
  });
});

describe('handoffRequestId reads only the generated first line', () => {
  it('accepts the exact request inside the Claude Code paste envelope with the original parent', () => {
    const request = buildHandoffRequest({ foldId: 'F', requestId: 'F-r1', messages: [] });
    const wrap = (text: string, closeId = '1') => `<pasted_content id="1">\n${text}\n</pasted_content id="${closeId}">`;
    const read = (text: string, expectedParent = 'baseline') => {
      lastUuid = 'baseline';
      const requestRecord = user([{ type: 'text', text }]);
      const reply = saidOnly('HANDOFF');
      const stop = JSON.stringify({ type: 'system', subtype: 'stop_hook_summary', uuid: 'complete', parentUuid: lastUuid });
      const tail = [requestRecord, reply, stop, ''].join('\n');
      return findHandoffReply(tail, 'F-r1', null, request, expectedParent).text;
    };
    expect(read(wrap(request))).toBe('HANDOFF');
    expect(read('\n\n' + wrap(request) + '\n')).toBe('HANDOFF');
    expect(read(request + '\n')).toBe('');
    expect(read(wrap(request, '2'))).toBe('');
    expect(read(wrap(request + '\nunsolicited text'))).toBe('');
    expect(read(wrap(request) + '\nextra text')).toBe('');
    expect(read(wrap(request), 'different-parent')).toBe('');
    expect(handoffRequestId(wrap(request))).toBe('F-r1');
  });

  it('an id quoted in a message-index excerpt is never read as the request id', () => {
    const r1 = buildHandoffRequest({ foldId: 'F', requestId: 'F-r1', messages: [{ messageId: 7, at: null, fromUser: false, text: 'see request F-r2; for details' }] });
    const r2 = buildHandoffRequest({ foldId: 'F', requestId: 'F-r2', messages: [] });
    expect(handoffRequestId(r1)).toBe('F-r1');
    const tail = [user(r1), said('REPLY TO R1'), user(r2), said('REPLY TO R2')].join('\n');
    expect(lastAssistantText(tail, 'F-r2')).toBe('REPLY TO R2');
    expect(lastAssistantText([user(r1), said('REPLY TO R1')].join('\n'), 'F-r2')).toBe('');
  });
});

describe('buildHandoffRequest carries the request id', () => {
  it('names the fold and, when given, the request id the runner matches', () => {
    const r = buildHandoffRequest({ foldId: 'F', messages: [{ messageId: 1, at: null, fromUser: true, text: 'hi' }], requestId: 'F-r2' });
    expect(r).toContain('fold F, request F-r2;');
    expect(buildHandoffRequest({ foldId: 'F', messages: [] })).toContain('fold F;');
  });
});
