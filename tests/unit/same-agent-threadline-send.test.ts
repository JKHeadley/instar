/**
 * Bug A (Chief 546e7628 / 870aa878): a Threadline send naming one of this agent's OWN live sessions is
 * recognised against the live session list (never a name prefix), so the gate can refuse it at once with the
 * working route. Both sides: a send to another agent, including one whose name merely looks like ours, is not
 * matched and keeps today's gate.
 */
import { describe, it, expect } from 'vitest';
import { sameAgentThreadlineTarget, sameAgentThreadlineRefusal } from '../../src/core/sameAgentThreadlineSend.js';

const live = [
  { name: 'Token Pacing', tmuxSession: 'echo-token-pacing' },
  { name: 'echo-chief-of-staff', tmuxSession: 'echo-chief-of-staff' },
];
const opts = { agentName: 'echo', liveSessions: live };
const SEND = 'mcp__threadline__threadline_send';

describe('sameAgentThreadlineTarget', () => {
  it('matches a live session by tmux name, and as <agentName>/<tmux or display name>', () => {
    expect(sameAgentThreadlineTarget(SEND, { agentId: 'echo-token-pacing', message: 'hi' }, opts)?.tmuxSession).toBe('echo-token-pacing');
    expect(sameAgentThreadlineTarget(SEND, { agentId: 'echo/Token Pacing', message: 'hi' }, opts)?.tmuxSession).toBe('echo-token-pacing');
    expect(sameAgentThreadlineTarget(SEND, { agentId: 'echo/echo-chief-of-staff', message: 'hi' }, opts)?.tmuxSession).toBe('echo-chief-of-staff');
    expect(sameAgentThreadlineTarget('threadline_send', { agentId: ' echo-token-pacing ' }, opts)?.tmuxSession).toBe('echo-token-pacing');
  });

  it('other side: another agent is never matched, even one whose name looks like one of ours', () => {
    expect(sameAgentThreadlineTarget(SEND, { agentId: 'sagemind', message: 'hi' }, opts)).toBeNull();
    // Prefix look-alike that is NOT a live session here: still another agent, still gated.
    expect(sameAgentThreadlineTarget(SEND, { agentId: 'echo-identity-and-security-levels', message: 'hi' }, opts)).toBeNull();
    // A different agent's session, written with its own agent prefix.
    expect(sameAgentThreadlineTarget(SEND, { agentId: 'dawn/echo-token-pacing', message: 'hi' }, opts)).toBeNull();
    expect(sameAgentThreadlineTarget(SEND, { agentId: 'd5d07ce5f9b199abac3a90ea3c90d269', message: 'hi' }, opts)).toBeNull();
    // A bare display name can be a peer agent's nickname: a local session labelled "Luna" never captures a send to Luna.
    const withLuna = { agentName: 'echo', liveSessions: [...live, { name: 'Luna', tmuxSession: 'echo-luna-chat' }] };
    expect(sameAgentThreadlineTarget(SEND, { agentId: 'Luna', message: 'hi' }, withLuna)).toBeNull();
    expect(sameAgentThreadlineTarget(SEND, { agentId: 'Token Pacing', message: 'hi' }, opts)).toBeNull();
  });

  it('only Threadline sends are considered, and a malformed input is never matched', () => {
    expect(sameAgentThreadlineTarget('mcp__threadline__threadline_history', { agentId: 'echo-token-pacing' }, opts)).toBeNull();
    expect(sameAgentThreadlineTarget('mcp__slack__send_message', { agentId: 'echo-token-pacing' }, opts)).toBeNull();
    for (const input of [null, undefined, 'echo-token-pacing', ['echo-token-pacing'], {}, { agentId: '' }, { agentId: 42 }, { agentId: 'echo/' }]) {
      expect(sameAgentThreadlineTarget(SEND, input, opts)).toBeNull();
    }
  });

  it('an empty live list matches nothing (a session on another machine keeps today\'s gate)', () => {
    expect(sameAgentThreadlineTarget(SEND, { agentId: 'echo-token-pacing' }, { agentName: 'echo', liveSessions: [] })).toBeNull();
  });

  it('the refusal says nothing was sent or asked and names the session route', () => {
    const text = sameAgentThreadlineRefusal(live[0], 'm_abc');
    expect(text).toContain('nothing was sent and no approval was asked');
    expect(text).toContain('POST /messages/send to session "echo-token-pacing"');
    expect(text).toContain('to.machine "m_abc"');
    expect(sameAgentThreadlineRefusal(live[0], null)).not.toContain('to.machine');
  });
});
