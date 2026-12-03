import { describe, it, expect } from 'vitest';
import { MessageDelivery, type TmuxOperations } from '../../src/messaging/MessageDelivery.js';
import { MessageFormatter } from '../../src/messaging/MessageFormatter.js';

describe('Purpose review records confirmed session-to-session message delivery', () => {
  it('records delivery only when a queued send submits, and skips failed sends', async () => {
    const delivered: Array<[string, string]> = [];
    let sendOk = true;
    let submit: (() => void) | undefined;
    const tmux: TmuxOperations = {
      getForegroundProcess: () => 'claude', isSessionAlive: () => true, hasActiveHumanInput: () => false,
      sendKeys: (_session, _text, onSubmitted) => {
        if (sendOk) submit = onSubmitted;
        return sendOk;
      },
      getOutputLineCount: () => 1,
      onDelivered: (s, id) => delivered.push([s, id]),
    };
    const md = new MessageDelivery(new MessageFormatter(), tmux);
    const now = new Date().toISOString();
    const env = {
      message: { id: 'm-1', from: { agent: 'a', session: 's', machine: 'm' }, to: { agent: 'a', session: 'proj', machine: 'm' }, type: 'request', priority: 'medium', subject: 'x', body: 'y', createdAt: now, ttlMinutes: 30 },
      delivery: {},
    } as never;
    const r1 = await md.deliverToSession('proj', env);
    expect(r1.success).toBe(true);
    expect(delivered).toEqual([]);
    expect(submit).toBeTypeOf('function');
    submit?.();
    sendOk = false;
    await md.deliverToSession('proj', env);
    expect(delivered).toEqual([['proj', 'm-1']]);
  });

  it('an onDelivered that throws never changes a delivered result', async () => {
    const tmux: TmuxOperations = {
      getForegroundProcess: () => 'claude', isSessionAlive: () => true, hasActiveHumanInput: () => false,
      sendKeys: (_session, _text, onSubmitted) => { onSubmitted?.(); return true; },
      getOutputLineCount: () => 1, onDelivered: () => { throw new Error('boom'); },
    };
    const md = new MessageDelivery(new MessageFormatter(), tmux);
    const env = { message: { id: 'm-2', from: { agent: 'a', session: 's', machine: 'm' }, to: { agent: 'a', session: 'p', machine: 'm' }, type: 'request', priority: 'medium', subject: 'x', body: 'y', createdAt: new Date().toISOString(), ttlMinutes: 30 }, delivery: {} } as never;
    expect((await md.deliverToSession('p', env)).success).toBe(true);
  });
});
