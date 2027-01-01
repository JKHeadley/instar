/**
 * MessageFormatter — formats messages for tmux delivery.
 *
 * Produces formatted text blocks that are injected into Claude sessions
 * via tmux send-keys. Handles inline delivery, pointer delivery (context-limited),
 * and delimiter sanitization to prevent injection attacks.
 */

import type { AgentMessage, MessageThread } from './types.js';
import { MAX_SUBJECT_LENGTH } from './types.js';

const DELIMITER = '━'.repeat(12);
const DELIMITER_PATTERN = /━{10,}/g;
const HEADER_PATTERN = /\[AGENT MESSAGE\]/g;

export class MessageFormatter {
  /**
   * This machine's id (the receiving machine: messages are formatted where they are delivered).
   * A same-agent sender on this machine is told to reply with "local", the address the
   * pre-send check's proven-local exemption accepts; any other sender keeps its full id.
   */
  constructor(private readonly localMachine?: string) {}

  /**
   * Format a message for inline delivery (standard case).
   * Includes full body, reply/ack instructions, and optional thread context.
   */
  formatInline(message: AgentMessage, thread?: MessageThread, opts?: { replyHint?: string }): string {
    const sender = `${message.from.agent}/${message.from.session}`;
    const subject = this.truncateSubject(message.subject);
    const sanitizedBody = this.sanitize(message.body);

    const headerParts = [
      `from: ${sender}`,
      `priority: ${message.priority}`,
    ];

    const metaParts = [
      `type: ${message.type}`,
      `id: ${message.id}`,
    ];
    if (message.threadId) {
      const threadInfo = thread ? ` (${thread.messageCount} messages)` : '';
      metaParts.push(`thread: ${message.threadId}${threadInfo}`);
    }

    const lines: string[] = [
      DELIMITER,
      `[AGENT MESSAGE] ${headerParts.join(' | ')}`,
      metaParts.join(' | '),
      ...this.unverifiedSenderLine(message),
      DELIMITER,
    ];

    // Thread context (if provided)
    if (thread && thread.messageCount > 1) {
      lines.push(`Thread context (${thread.messageCount - 1} prior messages):`);
      lines.push(DELIMITER);
    }

    // Subject + body
    if (subject !== sanitizedBody.slice(0, subject.length)) {
      lines.push(`Subject: ${subject}`);
    }
    lines.push(sanitizedBody);

    // Footer with reply/ack instructions
    lines.push(DELIMITER);
    if (message.from.agent === message.to.agent && message.id.includes('-duplicate-')) {
      lines.push('Internal handoff only. No reply to the other copy is needed. Check the original request before taking any action.');
    } else if (message.from.agent === message.to.agent) {
      // Same agent (another of my own sessions): reply session-to-session, never
      // through a user topic (bug 2026-11-03, Echo Bugs topic 10000001474).
      const machine = typeof message.from.machine === 'string' ? message.from.machine.trim() : '';
      const local = typeof this.localMachine === 'string' ? this.localMachine.trim() : '';
      if (machine && machine === local) {
        lines.push(`Reply: POST /messages/send to session "${message.from.session}" with to.machine "local" (type handoff). Add "report": true if it asks nothing and nobody waits for it. Never answer this in a user topic.`);
      } else {
        const destination = machine
          ? `with to.machine "${machine}" (type handoff).`
          : '(type handoff) and set to.machine to the sender’s machine ID. Use "local" only if the sender is on this machine.';
        lines.push(`Reply: POST /messages/send to session "${message.from.session}" ${destination} Add "report": true if it asks nothing and nobody waits for it. Never answer an agent message in a user topic.`);
      }
    } else if (opts?.replyHint) {
      lines.push(`Reply: ${opts.replyHint}`);
    } else {
      lines.push(`Reply: Use the threadline_send MCP tool with the sender's agentId and threadId to reply.`);
    }
    lines.push(`Message ID: ${message.id}`);
    lines.push('Whole letter: GET /messages/ + its first 8 characters');
    lines.push(DELIMITER);

    return lines.join('\n');
  }

  /**
   * Reports that waited for this session, oldest first: one head line and the full text each.
   * The message typed after them brings the reply line, once for all.
   */
  formatWaiting(reports: AgentMessage[]): string {
    const lines: string[] = [];
    for (const m of reports) {
      lines.push(
        DELIMITER,
        `[AGENT MESSAGE] report from: ${m.from.agent}/${m.from.session} | sent: ${m.createdAt} | id: ${m.id}`,
        ...this.unverifiedSenderLine(m),
        `Subject: ${this.sanitize(this.truncateSubject(m.subject))}`,
        this.sanitize(m.body),
      );
    }
    return lines.join('\n');
  }

  /**
   * Format a message as a pointer (context-limited delivery).
   * Shows subject and commands but not the full body.
   */
  formatPointer(message: AgentMessage): string {
    const sender = `${message.from.agent}/${message.from.session}`;
    const subject = this.truncateSubject(message.subject);

    const lines: string[] = [
      DELIMITER,
      `[AGENT MESSAGE] from: ${sender} | priority: ${message.priority}`,
      `type: ${message.type} | id: ${message.id}`,
      ...this.unverifiedSenderLine(message),
      DELIMITER,
      'Message available (context-limited delivery):',
      `  Subject: ${subject}`,
      `  Read full message: /msg read ${message.id}`,
      `  Quick ack: /msg ack ${message.id}`,
      DELIMITER,
    ];

    return lines.join('\n');
  }

  /**
   * rung 6: the reader sees when the sender's name named no running session at send time.
   * A hint only; the label above is shown exactly as the sender wrote it.
   */
  private unverifiedSenderLine(message: AgentMessage): string[] {
    const mark = message.from.senderUnverified;
    if (!mark || typeof mark.reason !== 'string') return [];
    const hint = typeof mark.repliesToSession === 'string' && mark.repliesToSession
      ? `; it replies to a message delivered to ${mark.repliesToSession}`
      : '';
    return [this.sanitize(`sender unverified: ${mark.reason}${hint}`)];
  }

  /**
   * Sanitize message content to prevent delimiter injection.
   * Strips patterns that could mimic our message format.
   */
  private sanitize(content: string): string {
    let sanitized = content;

    // Replace long runs of ━ with a safe alternative
    sanitized = sanitized.replace(DELIMITER_PATTERN, '---');

    // Replace [AGENT MESSAGE] headers with safe alternative
    sanitized = sanitized.replace(HEADER_PATTERN, '[agent-message]');

    return sanitized;
  }

  /**
   * Truncate subject to MAX_SUBJECT_LENGTH.
   */
  private truncateSubject(subject: string): string {
    if (subject.length <= MAX_SUBJECT_LENGTH) return subject;
    return subject.slice(0, MAX_SUBJECT_LENGTH - 3) + '...';
  }
}
