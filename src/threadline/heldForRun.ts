/**
 * Messages from other agents that wait for the end of a one-shot run.
 *
 * A one-shot run never reads what is typed into its window. A message for its conversation is kept
 * here until the run has ended; then ThreadlineRouter starts the conversation once, with everything
 * that waited. The server may restart in between, so the messages are kept in a file.
 *
 * The file holds message texts: only the owner's account can read it, and an entry is taken out as
 * soon as its conversation was started.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { MessageEnvelope } from '../messaging/types.js';
import type { SessionManager } from '../core/SessionManager.js';
import type { StateManager } from '../core/StateManager.js';
import { CLAUDE_CODE_FRAMEWORK } from '../core/frameworkFacts.js';
import type { InboundOptions, OneShotRuns, RelayMessageContext } from './ThreadlineRouter.js';

/** After this long a message stops waiting: it is not started, and one fault report is written. */
export const HELD_MAX_AGE_MS = 24 * 60 * 60 * 1000;
export const HELD_MAX_MESSAGES = 50;
/** Below the 256 KB a start may carry, with room for the fixed text around the messages. */
export const HELD_MAX_BYTES = 200 * 1024;

export interface HeldMessage {
  messageId: string;
  heldAt: string;
  envelope: MessageEnvelope;
  relayContext?: RelayMessageContext;
  opts?: InboundOptions;
}

/** A one-shot run that began this conversation with a question to `peer`. */
export interface AskingRun {
  threadId: string;
  /** The run by the id of its start record: a later run may carry the same name. */
  sessionId: string;
  sessionName: string;
  /** The fingerprint the question was addressed to. Only its proven answer belongs to the run. */
  peer: string;
  askedAt: string;
  /** For a new session, when the run itself cannot go on. */
  question: string;
}

export interface HeldConversation {
  threadId: string;
  /** The run whose end the messages wait for. */
  sessionName: string;
  /**
   * Set right before a start: how many messages it carries, and the session the conversation had at that
   * moment. If it has another one after a stop of the server, the start had happened.
   */
  starting?: { count: number; from: string | null };
  /** Set when the messages answer a question of that run: it goes on with them after its end. */
  asker?: AskingRun;
  messages: HeldMessage[];
}

export type HeldProblem = { kind: 'too-long'; messages: number } | { kind: 'unreadable'; reason: string };
export type HoldOutcome = 'held' | 'already-held' | 'full' | 'not-written';

const bodyBytes = (m: HeldMessage): number => Buffer.byteLength(String(m.envelope.message.body ?? ''), 'utf8');

export class HeldForRunStore {
  private readonly file: string | null;
  private conversations: Map<string, HeldConversation>;
  private askers = new Map<string, AskingRun>();
  /** True while a file that could not be read still stands in its place: it is never overwritten. */
  private blocked = false;

  /** Without a folder the messages are kept in memory only. */
  constructor(stateDir: string | null, private readonly onProblem?: (problem: HeldProblem) => void) {
    this.file = stateDir ? path.join(stateDir, 'threadline', 'held-for-run.json') : null;
    this.conversations = this.read();
  }

  get(threadId: string): HeldConversation | null { return this.conversations.get(threadId) ?? null; }
  list(): HeldConversation[] { return [...this.conversations.values()]; }

  asker(threadId: string): AskingRun | null { return this.askers.get(threadId) ?? null; }

  hasAskers(): boolean { return this.askers.size > 0; }

  setAsker(threadId: string, asker: AskingRun | null): void {
    if (asker) this.askers.set(threadId, asker);
    else this.askers.delete(threadId);
    this.write(this.conversations);
  }

  /** An answer that has not come by then finds no run any more. One that waits stays, without the words of the question. */
  dropAskersBefore(ms: number): void {
    const isOld = (run: AskingRun | undefined): run is AskingRun => run !== undefined && !(Date.parse(run.askedAt) > ms);
    const old = [...this.askers.values()].filter(isOld);
    const waiting = this.list().filter((c) => isOld(c.asker) && c.asker.question !== '');
    if (old.length + waiting.length === 0) return;
    for (const run of old) this.askers.delete(run.threadId);
    for (const c of waiting) this.conversations.set(c.threadId, { ...c, asker: { ...c.asker!, question: '' } });
    this.write(this.conversations);
  }

  add(threadId: string, sessionName: string, message: HeldMessage, asker?: AskingRun): HoldOutcome {
    const known = this.conversations.get(threadId);
    if (known?.messages.some((m) => m.messageId === message.messageId)) return 'already-held';
    const messages = [...(known?.messages ?? []), message];
    if (messages.length > HELD_MAX_MESSAGES || messages.reduce((n, m) => n + bodyBytes(m), 0) > HELD_MAX_BYTES) return 'full';
    return this.put(threadId, { threadId, sessionName, ...(asker ? { asker } : {}), ...known, messages }) ? 'held' : 'not-written';
  }

  /** False when the mark could not be written: then nothing may be started. */
  markStarting(threadId: string, count: number, from: string | null): boolean { return this.change(threadId, (c) => ({ ...c, starting: { count, from } })); }
  clearStarting(threadId: string): void { this.change(threadId, ({ starting: _gone, ...c }) => c); }
  waitFor(threadId: string, sessionName: string): void { this.change(threadId, (c) => ({ ...c, sessionName })); }

  /** Take out the first `count` messages; the others wait for `nextSession`. */
  removeFirst(threadId: string, count: number, nextSession?: string): void {
    const c = this.conversations.get(threadId);
    if (!c) return;
    const { starting: _gone, asker, ...rest } = c;
    if (asker) this.askers.delete(threadId);
    const messages = c.messages.slice(count);
    // In memory first: what was started once is not started again by this process, even if the file cannot be written.
    if (messages.length === 0) this.conversations.delete(threadId);
    else this.conversations.set(threadId, { ...rest, messages, sessionName: nextSession ?? c.sessionName });
    this.write(this.conversations);
  }

  private change(threadId: string, fn: (c: HeldConversation) => HeldConversation): boolean {
    const c = this.conversations.get(threadId);
    return c ? this.put(threadId, fn(c)) : false;
  }

  /** A message counts as held only once it is written. */
  private put(threadId: string, c: HeldConversation): boolean {
    const next = new Map(this.conversations).set(threadId, c);
    if (!this.write(next)) return false;
    this.conversations = next;
    return true;
  }

  private read(): Map<string, HeldConversation> {
    if (!this.file) return new Map();
    let text: string;
    try {
      text = fs.readFileSync(this.file, 'utf8');
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') this.unreadable(err, true);
      return new Map();
    }
    try {
      const kept = JSON.parse(text) as { conversations: HeldConversation[]; askers?: AskingRun[] };
      this.askers = new Map((kept.askers ?? []).map((run) => [run.threadId, run]));
      return new Map(kept.conversations.map((c) => [c.threadId, c]));
    } catch (err) {
      // Kept beside the new file, so nothing that waited is overwritten.
      let stillThere = false;
      try { fs.renameSync(this.file, `${this.file}.unreadable-${Date.now()}`); } catch { /* @silent-fallback-ok: reported with the unreadable file in the next line, and nothing is written over it */ stillThere = true; }
      this.unreadable(err, stillThere);
      return new Map();
    }
  }

  private unreadable(err: unknown, stillThere: boolean): void {
    this.blocked = stillThere;
    const reason = err instanceof SyntaxError || err instanceof TypeError ? 'the file is not in a known form' : String((err as NodeJS.ErrnoException).code ?? err);
    console.error(`[HeldForRun] The held messages could not be read: ${reason}`);
    this.onProblem?.({ kind: 'unreadable', reason });
  }

  private write(conversations: Map<string, HeldConversation>): boolean {
    if (!this.file) return true;
    if (this.blocked) return false;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const next = `${this.file}.next`;
      fs.writeFileSync(next, JSON.stringify({ version: 1, conversations: [...conversations.values()], askers: [...this.askers.values()] }), { mode: 0o600 });
      fs.renameSync(next, this.file);
      return true;
    } catch (err) { // @silent-fallback-ok: written to the log, and the caller is told with false
      console.error(`[HeldForRun] The held messages could not be written: ${String(err)}`);
      return false;
    }
  }
}

/** The sender's fingerprint when it is proven: by the relay's check, or by the signature on the same machine. */
export function provenSender(relayContext: RelayMessageContext | undefined, opts: InboundOptions | undefined): string | null {
  const fp = relayContext
    ? (relayContext.trust.kind === 'verified' ? relayContext.trust.senderFingerprint : null)
    : opts?.localSignerFingerprint;
  return fp ? fp.toLowerCase() : null;
}

/** Who speaks, and with which trust: messages that differ here never share one untrusted-data frame. */
function senderAndTrust({ envelope, relayContext: r, opts }: HeldMessage): string {
  return JSON.stringify([
    envelope.message.from.agent, r?.senderFingerprint, r?.senderName, r?.trust.kind, r?.trustLevel, r?.originFingerprint,
    opts?.inboundSenderFingerprint, opts?.memoryPeerFingerprint, opts?.localSignerFingerprint, opts?.localTrustLevel, opts?.door,
  ]);
}

/** The oldest messages up to the first one of another sender or another trust level. */
export function messagesForOneStart(messages: HeldMessage[]): HeldMessage[] {
  const end = messages.findIndex((m) => senderAndTrust(m) !== senderAndTrust(messages[0]));
  return end === -1 ? messages : messages.slice(0, end);
}

/** Messages of one sender that waited, as one message, oldest first. */
export function mergeHeldMessages(messages: HeldMessage[]): Pick<HeldMessage, 'envelope' | 'relayContext' | 'opts'> {
  const last = messages[messages.length - 1];
  if (messages.length === 1) return { ...last, envelope: { ...last.envelope, message: { ...last.envelope.message } } };
  const parts = messages.map((m, i) => {
    const again = m.opts?.resentNotice ? `, ${m.opts.resentNotice}` : '';
    return `[message ${i + 1} of ${messages.length}, received ${m.heldAt}${again}]\n${m.envelope.message.body}`;
  });
  const body = `${messages.length} messages arrived while the previous run was still working. Oldest first.\n\n${parts.join('\n\n')}`;
  const acks = messages.flatMap((m) => (m.relayContext?.requiredAck ? [m.relayContext.requiredAck] : []));
  const newestAck = acks[acks.length - 1];
  const relayContext = last.relayContext && newestAck
    ? {
      ...last.relayContext,
      requiredAck: {
        ...newestAck,
        instruction: acks.map((a) => a.instruction).join('\n'),
        earlierAckRefs: acks.slice(0, -1).flatMap((a) => (a.ackRef ? [a.ackRef] : [])),
      },
    }
    : last.relayContext;
  return {
    envelope: { ...last.envelope, message: { ...last.envelope.message, body } },
    relayContext,
    opts: last.opts ? { ...last.opts, resentNotice: null } : undefined,
  };
}

type Running = Pick<SessionManager, 'listRunningSessions'>;

export function runningOneShotId(sessionManager: Running, sessionName: string): string | null {
  return sessionManager.listRunningSessions().find((s) => s.tmuxSession === sessionName && s.launchLane === 'headless')?.id ?? null;
}

/** The one-shot runs of this server, read from its own start records. */
export function oneShotRunsOf(
  sessionManager: Running,
  state: Pick<StateManager, 'getSession'>,
): OneShotRuns {
  return {
    running: (sessionName) => runningOneShotId(sessionManager, sessionName),
    transcript: (sessionId) => {
      const run = state.getSession(sessionId);
      // A resumed job would keep what it has read and lose the limits it ran under.
      if (!run || run.jobSlug || run.confinedTools || run.confinedConfigHome) return null;
      return (run.framework ?? CLAUDE_CODE_FRAMEWORK) === CLAUDE_CODE_FRAMEWORK ? run.claudeSessionId ?? null : null;
    },
  };
}
