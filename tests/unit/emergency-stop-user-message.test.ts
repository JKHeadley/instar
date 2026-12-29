/**
 * Unit: the text a PERSON is shown after an emergency stop tells the truth in
 * all three states — no session, stopped, and tried-to-stop-but-could-not.
 *
 * W26 lane 1 addendum. Both stop paths used to branch this text on whether a
 * session NAME resolved, so a failed kill still told the operator
 * "Session terminated." while the API said killed:false. The helper is the one
 * source both paths read; the adapter test below drives the conversational
 * path end-to-end through processUpdate and reads what was sent.
 */

import { joinStopParts } from '../../src/core/ConversationStopElsewhere.js';
import type { StopPart } from '../../src/messaging/EmergencyStopOutcomeStore.js';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  emergencyStopOutcome,
  emergencyStopUserMessage,
  EMERGENCY_STOP_USER_MESSAGES,
} from '../../src/messaging/shared/emergencyStopUserMessage.js';
import { EmergencyStopClaim, EmergencyStopOutcomeStore, telegramStopKey } from '../../src/messaging/EmergencyStopOutcomeStore.js';
import { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import { DegradationReporter } from '../../src/monitoring/DegradationReporter.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const SESSION = 'echo-topic-4242-worker';

describe('emergencyStopUserMessage — three states, three truths', () => {
  it('no session bound → "No active session to stop." regardless of the kill flag', () => {
    expect(emergencyStopOutcome(null, false)).toBe('no-session');
    expect(emergencyStopOutcome(undefined, true)).toBe('no-session');
    expect(emergencyStopOutcome('', true)).toBe('no-session');
    expect(emergencyStopUserMessage(null, true)).toBe('No active session to stop.');
  });

  it('session bound + kill landed → terminated', () => {
    expect(emergencyStopOutcome(SESSION, true)).toBe('killed');
    expect(emergencyStopUserMessage(SESSION, true)).toMatch(/^Session terminated\./);
  });

  it('session bound + kill did NOT land → says still running AND that the stop was recorded, never "terminated"', () => {
    expect(emergencyStopOutcome(SESSION, false)).toBe('kill-failed');
    const msg = emergencyStopUserMessage(SESSION, false);
    expect(msg).not.toMatch(/terminated/i);
    expect(msg).toMatch(/still running/i);
    expect(msg).toMatch(/recorded/i);
  });

  it('an unset/non-boolean outcome never reads as success', () => {
    // A truthy-but-not-true value (e.g. a stray object or 1) is NOT a kill.
    expect(emergencyStopOutcome(SESSION, 1 as unknown as boolean)).toBe('kill-failed');
    expect(emergencyStopOutcome(SESSION, undefined as unknown as boolean)).toBe('kill-failed');
  });

  it('every message is plain English — no session names, paths, or identifiers', () => {
    for (const msg of Object.values(EMERGENCY_STOP_USER_MESSAGES)) {
      expect(msg).not.toContain(SESSION);
      expect(msg).not.toMatch(/\.instar|\/Users\/|tmux|\.local\.md|topic \d+/i);
    }
  });
});

describe('TelegramAdapter conversational emergency-stop — the user is told the truth', () => {
  let tmpDir: string;
  let adapter: TelegramAdapter;
  let sent: string[];

  function textUpdate(topic: number, text: string) {
    return {
      update_id: 1,
      message: {
        message_id: 1,
        message_thread_id: topic,
        date: Math.floor(Date.now() / 1000),
        text,
        from: { id: 4242, first_name: 'Op', username: 'op' },
        chat: { id: -1001, type: 'supergroup' },
      },
    };
  }

  function writeAutonomousJob(topic: number): string {
    const dir = path.join(tmpDir, 'autonomous');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${topic}.local.md`);
    fs.writeFileSync(
      file,
      `---\nactive: true\npaused: false\nreport_topic: "${topic}"\nstarted_at: "2026-08-24T00:00:00.000Z"\n---\n\nlive notes\n`,
    );
    return file;
  }

  async function stop(topic: number, killOutcome: boolean): Promise<void> {
    (adapter as unknown as { topicToSession: Map<number, string> }).topicToSession.set(topic, SESSION);
    adapter.onSentinelKillSession = () => killOutcome;
    adapter.onSentinelIntercept = async () => ({
      category: 'emergency-stop' as const,
      action: { type: 'kill' },
      reason: 'stop everything',
    });
    await (adapter as unknown as { processUpdate: (u: unknown) => Promise<void> }).processUpdate(
      textUpdate(topic, 'stop everything'),
    );
  }

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-stop-user-msg-'));
    sent = [];
    // Tokenless adapter: no polling — but processUpdate runs. Capture what the
    // person in the topic would have been sent.
    adapter = new TelegramAdapter({ token: '', chatId: '-1001', ownerUserId: 4242 } as never, tmpDir);
    adapter.sendToTopic = async (topicId: number, text: string) => { sent.push(text); return { topicId, messageId: sent.length }; };
    // reaper-open-work-revival D1.5: custody is known only on an explicit true
    // from the server's cleanup hook (an unbound hook reads as custody unknown).
    adapter.onSentinelStopCustody = () => true;
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'emergency-stop-user-message:cleanup' });
  });

  it('keeps polling ordinary with the sentinel switched off', async () => {
    const route = vi.fn();
    adapter.onTopicMessage = route;
    await (adapter as unknown as { processUpdate(u: unknown): Promise<void> }).processUpdate(textUpdate(123, 'Kill it. Now.'));
    expect(route).toHaveBeenCalledOnce();
    const store = new EmergencyStopOutcomeStore(tmpDir);
    try {
      expect(store.get(telegramStopKey(-1001, 123, 1))).toMatchObject({
        judge: 'route-through', outcome: 'route-through', original: '',
      });
    } finally { store.close(); }
  });

  it('kill landed → the person is told "Session terminated."', async () => {
    const topic = 4242;
    const file = writeAutonomousJob(topic);
    await stop(topic, true);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatch(/^Session terminated\./);
    expect(sent[0]).toContain('Your message:\nstop everything');
    expect(fs.readFileSync(file, 'utf8')).toMatch(/^active: false$/m); // record preserved
  });

  it.each([
    [{ state: 'ended' as const }, /^Session terminated\./],
    [{ state: 'running' as const, names: ['preview'] }, /^The session has ended, but something it started is still running: preview\./],
    [{ state: 'unknown' as const }, /^The session has ended, but I could not check/],
  ])('the answer waits for the commands of the session and tells the truth about them: %j', async (commands, answer) => {
    adapter.onSentinelSessionIdentity = () => 'demo-id';
    adapter.onSentinelCommandsAfterStop = async (id) => {
      expect(id).toBe('demo-id');
      expect(sent).toEqual([]);
      return commands;
    };
    await stop(4242, true);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatch(answer);
    expect(sent[0]).toContain('Your message:\nstop everything');
  });

  it('a server that starts again before the commands were looked after claims nothing about them', async () => {
    const key = telegramStopKey(-1001, 4242, 1);
    const claim = new EmergencyStopClaim(tmpDir, key);
    const reservation = { key, topicId: 4242, messageId: '1', original: 'stop', sessionId: 'demo-id', sessionName: SESSION, judge: 'exact', startedAt: Date.now() };
    claim.reserve(reservation);
    claim.finish(reservation, 'stopped');
    void claim.settleCommands?.(new Promise(() => {}));
    const answers: string[] = [];
    const afterRestart = new EmergencyStopClaim(tmpDir, key);
    await afterRestart.acknowledge(afterRestart.get()!, async (text) => { answers.push(text); return { messageId: 2 }; });
    expect(answers).toHaveLength(1);
    expect(answers[0]).toMatch(/^The session has ended, but I could not check/);
  });

  it('kill FAILED → the person is told the session is still running and the stop was recorded — never "terminated"', async () => {
    const topic = 4243;
    const file = writeAutonomousJob(topic);
    await stop(topic, false);
    expect(sent).toHaveLength(1);
    expect(sent[0]).not.toMatch(/terminated/i);
    expect(sent[0]).toMatch(/still running/i);
    expect(sent[0]).toMatch(/recorded/i);
    expect(sent[0]).not.toContain(SESSION);
    // The half that already worked keeps working alongside the failure.
    expect(fs.existsSync(file)).toBe(true);
    expect(fs.readFileSync(file, 'utf8')).toMatch(/^active: false$/m);
  });

  it('retries the original reply after recreating the adapter without killing again', async () => {
    const topic = 4242;
    adapter.sendToTopic = async () => { throw new Error('Telegram unavailable'); };
    await stop(topic, true);

    const restarted = new TelegramAdapter({ token: '', chatId: '-1001', ownerUserId: 4242 } as never, tmpDir);
    (restarted as unknown as { topicToSession: Map<number, string> }).topicToSession.set(topic, 'replacement');
    restarted.onSentinelIntercept = async () => { throw new Error('the saved stop should bypass judgment'); };
    let kills = 0;
    restarted.onSentinelKillSession = () => { kills++; return true; };
    restarted.sendToTopic = async (_topic, text) => {
      sent.push(text);
      return { messageId: 2 };
    };
    const receiver = restarted as unknown as { processUpdate: (update: unknown) => Promise<void> };
    await receiver.processUpdate(textUpdate(topic, 'stop everything'));
    await receiver.processUpdate(textUpdate(topic, 'stop everything'));

    expect(kills).toBe(0);
    expect(sent).toEqual(['Session terminated.\n\nSend a new message to start a fresh session.\n\n'
      + 'The stop applied only to this conversation; other conversations keep running.\n\nYour message:\nstop everything']);
  });


  it('uses the verified approver when no Telegram owner id is configured', async () => {
    adapter = new TelegramAdapter({ token: '', chatId: '-1001' } as never, tmpDir);
    adapter.setCallbackApproverResolver(() => 4242);
    adapter.sendToTopic = async (_topic, text) => { sent.push(text); return { messageId: 2 }; };
    await stop(4242, true);
    expect(sent[0]).toMatch(/^Session terminated\./);
  });

  it.each(['/stop', 'stop.'])('stops exact %s once even when SQLite cannot open and reporting throws', async (command) => {
    fs.mkdirSync(path.join(tmpDir, 'emergency-stop-outcomes.sqlite'));
    const killed: string[] = [];
    (adapter as unknown as { topicToSession: Map<number, string> }).topicToSession.set(4242, SESSION);
    adapter.onSentinelIntercept = async () => { throw new Error('exact stop called the model'); };
    adapter.onSentinelKillSession = (name) => { killed.push(name); return true; };
    const receiver = adapter as unknown as { processUpdate: (update: unknown) => Promise<void> };
    const reporting = vi.spyOn(DegradationReporter.getInstance(), 'report').mockImplementation(() => {
      throw new Error('reporting unavailable');
    });
    try {
      await receiver.processUpdate(textUpdate(4242, command));
      await receiver.processUpdate(textUpdate(4242, command));
    } finally {
      reporting.mockRestore();
    }
    expect(killed).toEqual([SESSION]);
    expect(sent[0]).toContain('The stop history is temporarily unavailable.');
  });

  it('does not act on a stale stop delivered by the poller', async () => {
    const topic = 4242;
    const job = writeAutonomousJob(topic);
    const update = textUpdate(topic, '/stop');
    update.message.date -= 121;
    adapter.onSentinelIntercept = async () => { throw new Error('exact stop called the model'); };
    adapter.onSentinelKillSession = () => { throw new Error('stale stop called the kill handler'); };
    const receiver = adapter as unknown as { processUpdate: (update: unknown) => Promise<void> };
    await receiver.processUpdate(update);
    expect(sent[0]).toContain('arrived too late');
    expect(fs.readFileSync(job, 'utf8')).toMatch(/^active: true$/m);
  });


  it('bypasses emergency handling for another bot with a stale cached name and for a private chat', async () => {
    (adapter as unknown as { botIdentityCache: unknown }).botIdentityCache = {
      at: Date.now() - 7_200_000,
      value: { name: 'Echo', username: 'echo_bot' },
    };
    adapter.botIdentity = async () => null;
    let verdicts = 0;
    let kills = 0;
    adapter.onSentinelIntercept = async () => {
      verdicts++;
      return { category: 'emergency-stop', action: { type: 'kill-session' } };
    };
    adapter.onSentinelKillSession = () => { kills++; return true; };
    const receiver = adapter as unknown as { processUpdate: (update: unknown) => Promise<void> };
    await receiver.processUpdate(textUpdate(4242, '/stop@other_bot'));
    const privateUpdate = textUpdate(4242, '/stop');
    privateUpdate.message.chat = { id: 4242, type: 'private' };
    await receiver.processUpdate(privateUpdate);
    expect(verdicts).toBe(0);
    expect(kills).toBe(0);
    expect(sent).toEqual([]);
    const issues = new TelegramAdapter({ token: '', chatId: '-1001', issuesChatId: '-1002' } as never, tmpDir);
    expect(issues.matchesStopSource(-1002, 10_000_000_001)).toBe(true);
    expect(issues.matchesStopSource(-1002, 1)).toBe(false);
  });


  it('reports that queued work is unverified when the cleanup callback fails', async () => {
    adapter.onSentinelStopCustody = () => { throw new Error('queued work could not be cleared'); };
    await stop(4242, true);
    expect(sent[0]).toContain('Session terminated.');
    expect(sent[0]).toContain('could not verify whether its queued work was cleared');
  });


  it('does not stop the polling-path replacement if it started after the original command', async () => {
    const topic = 4242;
    (adapter as unknown as { topicToSession: Map<number, string> }).topicToSession.set(topic, 'replacement');
    adapter.onSentinelSessionIdentity = () => 'replacement-session-id';
    adapter.onSentinelSessionStartedAt = () => new Date().toISOString();
    let kills = 0;
    adapter.onSentinelKillSession = () => { kills++; return true; };
    const update = textUpdate(topic, '/stop');
    update.message.date -= 5;
    const receiver = adapter as unknown as { processUpdate: (update: unknown) => Promise<void> };
    await receiver.processUpdate(update);
    expect(kills).toBe(0);
    expect(sent[0]).toContain('could not verify that this stop request targeted the current session');
  });


  it.each([0, 10])('accepts the same-second session and an allowed future timestamp (%d s)', async (secondsAhead) => {
    const topic = 4242;
    const update = textUpdate(topic, '/stop');
    const startedAt = new Date(update.message.date * 1000 + 500).toISOString();
    update.message.date += secondsAhead;
    (adapter as unknown as { topicToSession: Map<number, string> }).topicToSession.set(topic, SESSION);
    adapter.onSentinelSessionIdentity = () => 'a-session-id';
    adapter.onSentinelSessionStartedAt = () => startedAt;
    let kills = 0;
    adapter.onSentinelKillSession = () => { kills++; return true; };
    const receiver = adapter as unknown as { processUpdate: (update: unknown) => Promise<void> };
    await receiver.processUpdate(update);
    expect(kills).toBe(1);
  });

  it('uses the last verified bot username when the cached name has expired and refresh fails', async () => {
    (adapter as unknown as { botIdentityCache: unknown }).botIdentityCache = {
      at: Date.now() - 7_200_000,
      value: { name: 'Echo', username: 'echo_bot' },
    };
    adapter.botIdentity = async () => null;
    (adapter as unknown as { topicToSession: Map<number, string> }).topicToSession.set(4242, SESSION);
    let kills = 0;
    adapter.onSentinelKillSession = () => { kills++; return true; };
    const receiver = adapter as unknown as { processUpdate: (update: unknown) => Promise<void> };
    await receiver.processUpdate(textUpdate(4242, '/stop@echo_bot'));
    expect(kills).toBe(1);
    expect(sent[0]).toMatch(/^Session terminated\./);
  });


  it('records the plain command notice on the polling path with no SQLite or known bot name', async () => {
    fs.mkdirSync(path.join(tmpDir, 'emergency-stop-outcomes.sqlite'));
    adapter.botIdentity = async () => null;
    adapter.sendToTopic = async (_topic, text) => { sent.push(text); return { messageId: 2 }; };
    adapter.onSentinelIntercept = async () => { throw new Error('unverified command reached judgment'); };
    adapter.onSentinelKillSession = () => { throw new Error('unverified command reached the stop handler'); };
    adapter.onTopicMessage = async () => { throw new Error('unverified command reached the conversation'); };
    const receiver = adapter as unknown as { processUpdate: (update: unknown) => Promise<void> };
    await receiver.processUpdate(textUpdate(4242, '/stop@echo_bot'));
    adapter.botIdentity = async () => ({ name: 'Echo', username: 'echo_bot' });
    await receiver.processUpdate(textUpdate(4242, '/stop@echo_bot'));
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain('Send plain /stop');
  });

});

describe('a stop that two machines carried out', () => {
  const part = (outcome: StopPart['outcome'], unsure = false): StopPart => ({ outcome, hadSession: outcome !== 'no-session', ...(unsure ? { queueCustodyUnconfirmed: true } : {}) });
  it.each([
    ['ended there, queue unsure here', part('stopped'), part('no-session', true), 'stopped-custody-unknown', true],
    ['ended here, queue unsure there', part('no-session', true), part('stopped'), 'stopped-custody-unknown', true],
    ['nothing on either, queue unsure there', part('no-session', true), part('no-session'), 'no-session', true],
    ['nothing on either, queue unsure here', part('no-session'), part('no-session', true), 'no-session', true],
    ['nothing on either', part('no-session'), part('no-session'), 'no-session', undefined],
    ['ended there, all clear', part('stopped'), part('no-session'), 'stopped', undefined],
    ['ended there, not here', part('stopped'), part('not-stopped'), 'not-stopped', undefined],
  ])('%s', (_name, there, here, outcome, unsure) => {
    const joined = joinStopParts(there, here);
    expect([joined.outcome, joined.queueCustodyUnconfirmed, joined.hadSession]).toEqual([outcome, unsure, outcome !== 'no-session']);
  });
});
