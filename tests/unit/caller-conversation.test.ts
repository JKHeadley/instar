/** callerConversation: which conversation a calling session works in, and every case that binds nobody. */
import { describe, it, expect, vi } from 'vitest';
import { resolveCallerSession, type CallerConversationDeps } from '../../src/server/callerConversation.js';

const running = [{ id: 'id-reviewer', tmuxSession: 'echo-reviewer' }, { id: 'id-late', tmuxSession: 'echo-late' }];
const base: CallerConversationDeps = {
  scoped: undefined, fullKey: true, sessionId: 'id-reviewer', sessionName: 'echo-reviewer', running: () => running,
  liveSessionHasId: async () => true, topicForSession: () => 777, sessionForTopic: () => 'echo-reviewer',
};
const on = (over: Partial<CallerConversationDeps>) => resolveCallerSession({ ...base, ...over });
const fails = () => { throw new Error('unreadable'); };

describe('resolveCallerSession', () => {
  it('takes the conversation from the live registry, after one look at the named session', async () => {
    const liveSessionHasId = vi.fn(async () => true);
    expect(await on({ liveSessionHasId })).toEqual({ placeKey: 'telegram:topic:777', sessionId: 'id-reviewer' });
    expect(liveSessionHasId.mock.calls).toEqual([['echo-reviewer', 'id-reviewer']]);
  });
  it.each([
    ['a request without the full key (a dashboard session, a signed link, no auth context)', { fullKey: false }],
    ['no id', { sessionId: undefined }], ['no name', { sessionName: undefined }], ['an unknown id', { sessionId: 'id-x' }],
    ['another session name', { sessionName: 'echo-late' }], ['no running session', { running: () => [] }],
    ['a row whose live session carries another id', { liveSessionHasId: async () => false }],
    ['a released topic', { topicForSession: () => null, sessionForTopic: () => null }],
    ['a topic with no holder', { sessionForTopic: () => null }], ['a topic now held by a successor', { sessionForTopic: () => 'echo-successor' }],
    ['an unreadable session list', { running: fails }], ['a failed look at the session', { liveSessionHasId: async () => fails() }],
    ['an unreadable topic registry', { topicForSession: fails }],
  ] as Array<[string, Partial<CallerConversationDeps>]>)('%s binds nobody', async (_name, over) => {
    expect(await on(over)).toBeUndefined();
  });
  it('a topic released while the session is being checked binds nobody', async () => {
    let held: number | null = 777;
    expect(await on({ liveSessionHasId: async () => { held = null; return true; }, topicForSession: () => held })).toBeUndefined();
  });
  it('a scoped session keeps its own binding, even an empty one, whatever the headers say', async () => {
    expect(await on({ scoped: { placeKey: 'app:x' } })).toEqual({ placeKey: 'app:x' });
    expect(await on({ scoped: { placeKey: null } })).toEqual({ placeKey: null });
  });
});
