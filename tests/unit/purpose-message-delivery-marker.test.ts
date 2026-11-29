/**
 * Project Momentum S11 lesson 8 (spec §6 "Stranded Codex drafts", case 60): the session-to-session MessageDelivery path
 * records the same stranded-draft marker `SessionManager.rawInject` records, from the sanitized typed text, for
 * `codex-cli` sessions only. The existing StuckInputSentinel then handles it unchanged.
 *
 * The 28 Nov 02:50 PT delivery log could not be read on this machine (the server log on hand starts 29 Nov 11:46 UTC and
 * the activity log carries only job events), so this test reproduces the gap the theory names: before the change the
 * MessageDelivery path typed and pressed Enter with no marker.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { recordMessageDeliveryDraftMarker } from '../../src/core/messageDeliveryDraftMarker.js';
import { MessageDelivery, type TmuxOperations } from '../../src/messaging/MessageDelivery.js';
import { MessageFormatter } from '../../src/messaging/MessageFormatter.js';
import { sanitizeTypedText } from '../../src/core/terminalControlBytes.js';
import { SessionManager } from '../../src/core/SessionManager.js';

describe('S11 case 60: the MessageDelivery path records a Codex stranded-draft marker', () => {
  it('records the marker for a codex-cli session from the sanitized typed text', () => {
    const recorded: Array<[string, string, string]> = [];
    const typed = sanitizeTypedText('[Chief of Staff] please finish the test line handoff\r\u0015 now');
    const ok = recordMessageDeliveryDraftMarker({ frameworkOf: () => 'codex-cli', record: (n, t, f) => recorded.push([n, t, f]) }, 'echo-proj', typed);
    expect(ok).toBe(true);
    expect(recorded).toEqual([['echo-proj', typed, 'codex-cli']]);
    // The sentinel's marker is the typed text's first 40 characters (SessionManager.extractInjectionMarker).
    expect(SessionManager.extractInjectionMarker(typed)).toBe(typed.replace(/^\s+/, '').slice(0, 40).trim());
  });

  it('records no Codex marker for a Claude Code session or an unknown session', () => {
    const recorded: unknown[] = [];
    expect(recordMessageDeliveryDraftMarker({ frameworkOf: () => 'claude-code', record: (...a) => recorded.push(a) }, 's', 'hello there friend')).toBe(false);
    expect(recordMessageDeliveryDraftMarker({ frameworkOf: () => undefined, record: (...a) => recorded.push(a) }, 's', 'hello there friend')).toBe(false);
    expect(recorded).toEqual([]);
  });

  it('a failing lookup or recorder never throws (the send already happened)', () => {
    expect(recordMessageDeliveryDraftMarker({ frameworkOf: () => { throw new Error('x'); }, record: () => {} }, 's', 't')).toBe(false);
    expect(recordMessageDeliveryDraftMarker({ frameworkOf: () => 'codex-cli', record: () => { throw new Error('x'); } }, 's', 't')).toBe(false);
  });

  it('the server sendKeys path records the marker after Enter, from the same sanitized text it typed (source pin)', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../src/commands/server.ts'), 'utf8');
    const i = src.indexOf('const typed = sanitizeTypedText(text);');
    expect(i).toBeGreaterThan(0);
    const block = src.slice(i, i + 1200);
    expect(block).toContain('chunkLiteralForTmux(typed)');
    expect(block.indexOf("'Enter'")).toBeLessThan(block.indexOf('recordMessageDeliveryDraftMarker('));
    expect(block).toContain('sessionManager.recordStrandedDraftMarker(n, t, f)');
    expect(block).toContain(', tmuxSession, typed);');
  });

  it('MessageDelivery calls onDelivered once after a confirmed send, and never when the send failed', async () => {
    const delivered: Array<[string, string]> = [];
    let sendOk = true;
    const tmux: TmuxOperations = {
      getForegroundProcess: () => 'claude', isSessionAlive: () => true, hasActiveHumanInput: () => false,
      sendKeys: () => sendOk, getOutputLineCount: () => 1,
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
    sendOk = false;
    await md.deliverToSession('proj', env);
    expect(delivered).toEqual([['proj', 'm-1']]);
  });

  it('an onDelivered that throws never changes a delivered result', async () => {
    const tmux: TmuxOperations = {
      getForegroundProcess: () => 'claude', isSessionAlive: () => true, hasActiveHumanInput: () => false,
      sendKeys: () => true, getOutputLineCount: () => 1, onDelivered: () => { throw new Error('boom'); },
    };
    const md = new MessageDelivery(new MessageFormatter(), tmux);
    const env = { message: { id: 'm-2', from: { agent: 'a', session: 's', machine: 'm' }, to: { agent: 'a', session: 'p', machine: 'm' }, type: 'request', priority: 'medium', subject: 'x', body: 'y', createdAt: new Date().toISOString(), ttlMinutes: 30 }, delivery: {} } as never;
    expect((await md.deliverToSession('p', env)).success).toBe(true);
  });
});
