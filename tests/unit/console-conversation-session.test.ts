/**
 * "Watch the session" on a conversation's page (Justin, topic 140618, 2026-11-14: the dashboard's
 * conversation page should match the app, starting with a jump to the session). The link lands on
 * the same Sessions row the Sessions page lists, and every other case says plainly what is true.
 */
// @ts-nocheck — the modules are browser-native ESM (.js), no types.
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { describe, it, expect } from 'vitest';
import { conversationSession, sessionConversationRef } from '../../dashboard/console/conversation-session.js';
import { sessionKey } from '../../dashboard/console/sessions-model.js';

const NOW = Date.parse('2026-11-21T18:00:00Z');
const res = (sessions, pool = { selfMachineNickname: 'Mac Studio', machines: [{ machineId: 'm_aaaaaaaaaaaaaaaa', nickname: 'M5 Pro' }] }) => ({ ok: true, data: { sessions, pool } });
const local = (over = {}) => ({ tmuxSession: 'echo-topic-127504', status: 'running', conversationRef: 'telegram:127504', startedAt: '2026-11-21T15:00:00Z', ...over });

describe('conversationSession', () => {
  it('links a running local session to its Sessions row, named by machine and age', () => {
    const m = conversationSession(res([local()]), 'telegram:127504', NOW);
    expect(m.state).toBe('running');
    expect(m.label).toBe('Watch the session');
    expect(m.href).toBe(`#/work/sessions?s=${encodeURIComponent(sessionKey(local()))}`);
    expect(m.words).toBe('Running on Mac Studio, started 3 h ago.');
  });

  it('links a session on another machine with its remote key and that machine\'s name, never its id', () => {
    const s = { tmuxSession: 'echo-x', status: 'running', conversationRef: 'app:abc', remote: true, machineId: 'm_aaaaaaaaaaaaaaaa', startedAt: '2026-11-21T17:58:00Z' };
    const m = conversationSession(res([s]), 'app:abc', NOW);
    expect(m.href).toBe(`#/work/sessions?s=${encodeURIComponent('remote:m_aaaaaaaaaaaaaaaa:echo-x')}`);
    expect(m.words).toBe('Running on M5 Pro, started 2 min ago.');
    expect(m.words).not.toMatch(/m_[a-z0-9]/);
  });

  it('prefers this machine\'s session and says when it also runs elsewhere', () => {
    const r = { ...local({ tmuxSession: 'other' }), remote: true, machineId: 'm_aaaaaaaaaaaaaaaa', startedAt: '2026-11-21T17:59:00Z' };
    const m = conversationSession(res([r, local()]), 'telegram:127504', NOW);
    expect(m.href).toBe(`#/work/sessions?s=${encodeURIComponent('echo-topic-127504')}`);
    expect(m.words).toMatch(/also running on another machine/);
  });

  it('matches an older session row by its Telegram topic when it has no conversation ref', () => {
    const s = { tmuxSession: 'old', status: 'starting', platform: 'telegram', platformId: '127504' };
    expect(sessionConversationRef(s)).toBe('telegram:127504');
    expect(conversationSession(res([s]), 'telegram:127504', NOW).state).toBe('running');
  });

  it('says plainly when nothing is running, ignoring stopped sessions and other conversations', () => {
    const m = conversationSession(res([local({ status: 'stopped' }), local({ conversationRef: 'telegram:1' })]), 'telegram:127504', NOW);
    expect(m.state).toBe('none');
    expect(m.href).toBeUndefined();
    expect(m.words).toBe('No session is running for this conversation right now. The next message in it starts one.');
  });

  it('says it could not check when the session list fails, and shows nothing for a conversation without sessions here', () => {
    expect(conversationSession({ ok: false }, 'telegram:127504', NOW).state).toBe('unknown');
    expect(conversationSession(res([local()]), null, NOW)).toBeNull();
  });
});

describe('conversation page wiring', () => {
  it('the conversation page reads the pool session list and renders the line', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../dashboard/console/conversations.js'), 'utf8');
    expect(src).toMatch(/import \{ conversationSession \} from '\.\/conversation-session\.js'/);
    expect(src).toMatch(/read\('\/sessions\?scope=pool'/);
    expect(src).toMatch(/conversationSession\(res, liveKey\)/);
  });

  it('matches the Slack thread on its own computer even when another has the same number and key', () => {
    const key = 'slack:T1:C1:12.34';
    const here = local({ tmuxSession: 'here', conversationRef: key, telegramTopicId: -42, machineId: 'one' });
    const there = { ...here, remote: true, machineId: 'two', tmuxSession: 'there' };
    const both = res([here, there], { selfMachineId: 'one' });
    const match = conversationSession(both, key, NOW, 'two');
    expect(match.href).toBe('#/work/sessions?s=' + encodeURIComponent(sessionKey(there)));
    expect(match.words).not.toContain('also running');
    expect(conversationSession(both, key, NOW, 'one').href).toBe('#/work/sessions?s=here');
    expect(conversationSession(both, key, NOW, null).href).toBeUndefined();
    expect(conversationSession(both, 'slack:-42', NOW, 'two').href).toBeUndefined();
  });

  it('distinguishes an idle Slack conversation from a computer that did not answer', () => {
    const key = 'slack:T1:C1';
    const sessions = [local({ conversationRef: key, status: 'stopped' }), local({ conversationRef: key + ':12.34' })];
    const result = conversationSession(res(sessions, { selfMachineId: 'one' }), key, NOW, 'one');
    expect(result).toEqual({ state: 'none', words: 'No session is running for this Slack conversation right now.' });
    expect(conversationSession(res([], { failed: [{ machineId: 'two' }] }), key, NOW, 'two').state).toBe('unknown');
  });

  it('a link styled as the primary button centers its label (Open Chief of Staff sat in the top-left corner)', () => {
    const css = fs.readFileSync(path.join(__dirname, '../../dashboard/console/console.css'), 'utf8');
    // Exercise the real cascade instead of requiring an obsolete exact declaration.
    const dom = new JSDOM(`<style>${css}</style><a class="btn-primary">Open the Chief of Staff conversation</a><a class="btn-primary btn-inline">Watch the session</a>`);
    try {
      const [full, inline] = [...dom.window.document.querySelectorAll('a')].map(a => dom.window.getComputedStyle(a));
      for (const style of [full, inline]) {
        expect(style.display).toBe('inline-flex');
        expect(style.alignItems).toBe('center');
        expect(style.justifyContent).toBe('center');
        expect(style.textAlign).toBe('center');
        expect(style.textDecoration).toBe('none');
        expect(style.boxSizing).toBe('border-box');
      }
      expect(full.width).toBe('100%');
      expect(full.minHeight).toBe('48px');
      expect(full.height).toBe('auto'); // a wrapped label can grow the button
      expect(full.paddingTop).toBe('10px');
      expect(full.paddingRight).toBe('16px');
      expect(full.paddingBottom).toBe('10px');
      expect(full.paddingLeft).toBe('16px');
      expect(inline.width).toBe('auto');
    } finally { dom.window.close(); }
  });
});
