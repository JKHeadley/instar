/**
 * ConversationStopElsewhere — a person's stop for a conversation that runs on another machine.
 *
 * The machine that received the message (the "holder") proves person, chat and message as before and
 * sends the stop as ONE signed command to the machine that runs the conversation (the "owner"). The
 * owner checks everything again, ends that one session the way a local stop does, and says what
 * happened. Only the holder writes to the person, and never "stopped" without the owner's word.
 *
 * At most once: both sides keep the stop's claim file under the same key. A stop is carried out only
 * within two minutes of the message, checked by the owner right before it ends anything; afterwards
 * the holder may only ask what became of it.
 *
 * Governed by: Cross-Machine Coherence — One Agent, Robust Under Degraded Conditions
 * Spec: docs/specs/emergency-stop-model-intent.md
 */
import type { StoppedCommands } from './stoppedCommands.js';
import {
  EmergencyStopClaim, EmergencyStopOutcomeStore, isFreshTelegramStop, sessionWasStopped, telegramStopKey, telegramStopTargetsSession,
  type EmergencyStopRecord, type StopElsewhere, type StopOutcome, type StopPart,
} from '../messaging/EmergencyStopOutcomeStore.js';

export interface ConversationStopCommand {
  type: 'conversation-stop';
  topicId: number;
  chatId: number;
  messageId: number;
  fromUserId: number;
  /** When the person sent the message (ms), by the platform's clock. */
  sentAt: number;
  mode: 'end' | 'interrupt';
  /** Only ask what became of this stop; never carry it out. */
  ask?: boolean;
}

export type ConversationStopAnswer =
  | { state: 'done'; part: StopPart }
  /** Still at work on it, or (to a question) nothing is known yet. */
  | { state: 'pending' }
  | { state: 'refused'; reason: string };

// ── The machine that runs the conversation ──────────────────────────────

export interface ConversationStopOwnerDeps {
  stateDir: string;
  self: () => string | null;
  leaseHolder: () => string | null;
  verifiedOwner: () => number | undefined;
  ownChat: (chatId: number, topicId: number) => boolean;
  ownerOf: (topicId: number) => string | null;
  sessionFor: (topicId: number) => { name: string; id: string; startedAt: number } | null;
  endSession: (name: string, id: string) => boolean;
  /** Stop record, autonomous run and queued work of this conversation. True only when all of it is known to be cleared. */
  clearWork: (topicId: number) => boolean;
  wasKilled: (sessionId: string) => boolean;
  commandsAfterStop: (sessionId: string) => Promise<StoppedCommands | null>;
  isWorking: (name: string) => Promise<boolean>;
  pressEscape: (name: string) => void;
  now?: () => number;
}

const atWork = new Set<string>();
const whole = (n: unknown): n is number => Number.isSafeInteger(n);
const partOf = (r: EmergencyStopRecord): StopPart => ({
  outcome: r.outcome ?? 'unknown', hadSession: !!r.sessionName,
  ...(r.queueCustodyUnconfirmed ? { queueCustodyUnconfirmed: true } : {}), ...(r.commands ? { commands: r.commands } : {}),
});

export async function stopConversationHere(cmd: ConversationStopCommand, sender: string, d: ConversationStopOwnerDeps): Promise<ConversationStopAnswer> {
  const refused = (reason: string): ConversationStopAnswer => ({ state: 'refused', reason });
  const { topicId, chatId, messageId, fromUserId, sentAt } = cmd;
  if (!whole(topicId) || topicId <= 0 || !whole(chatId) || !whole(messageId) || messageId <= 0 || !whole(fromUserId)
    || !Number.isFinite(sentAt) || (cmd.mode !== 'end' && cmd.mode !== 'interrupt')) return refused('bad-request');
  // A person's messages come in only at the lease holder.
  if (sender !== d.leaseHolder()) return refused('not-lease-holder');
  const owner = d.verifiedOwner();
  if (owner === undefined || fromUserId !== owner || !d.ownChat(chatId, topicId)) return refused('not-the-owner');

  const interrupt = cmd.mode === 'interrupt';
  const key = telegramStopKey(chatId, topicId, messageId) + (interrupt ? ':interrupt' : '');
  if (atWork.has(key)) return { state: 'pending' };
  const claim = new EmergencyStopClaim(d.stateDir, key);
  const saved = claim.get();
  if (saved) return { state: 'done', part: partOf(claim.recover(saved, d.wasKilled)) };

  const clock = () => d.now?.() ?? Date.now();
  const startedAt = clock();
  const fresh = isFreshTelegramStop(sentAt, startedAt);
  if (cmd.ask && fresh) return { state: 'pending' };
  if (fresh && d.ownerOf(topicId) !== d.self()) return refused('not-mine');
  const session = fresh ? d.sessionFor(topicId) : null;
  const reservation = { key, topicId, messageId: String(messageId), original: '', sessionId: session?.id ?? null,
    sessionName: session?.name ?? null, judge: `holder:${sender}`, startedAt };
  if (!claim.reserve(reservation)) return { state: 'pending' };
  atWork.add(key);
  try {
    // The clock once more: writing the claim takes time. Nothing below waits before the session has ended.
    const now = clock();
    if (!fresh || !isFreshTelegramStop(sentAt, now)) return { state: 'done', part: partOf(claim.finish(reservation, 'stale')) };
    if (session && !telegramStopTargetsSession(session.startedAt, sentAt, now)) return { state: 'done', part: partOf(claim.finish(reservation, 'replacement')) };
    if (interrupt) {
      claim.finish(reservation, 'route-through');
      if (session && await d.isWorking(session.name)) {
        // The look took time: only the same session, still ours, by a stop still in time, gets the key.
        const same = d.sessionFor(topicId);
        if (same?.id === session.id && same.name === session.name && isFreshTelegramStop(sentAt, clock())
          && sender === d.leaseHolder() && fromUserId === d.verifiedOwner() && d.ownerOf(topicId) === d.self()) d.pressEscape(session.name);
      }
      return { state: 'done', part: { outcome: 'route-through', hadSession: !!session } };
    }
    let ended = false;
    try { ended = !!session && d.endSession(session.name, session.id); }
    catch (error) { console.error(`[conversation-stop] ending the session failed: ${error instanceof Error ? error.message : String(error)}`); }
    let cleared = false;
    try { cleared = d.clearWork(topicId); }
    catch (error) { console.error(`[conversation-stop] clearing queued work failed: ${error instanceof Error ? error.message : String(error)}`); }
    const outcome: StopOutcome = ended ? (cleared ? 'stopped' : 'stopped-custody-unknown') : session ? 'not-stopped' : 'no-session';
    const record = claim.finish(reservation, outcome, !cleared);
    const commands = await claim.settleCommands(ended ? d.commandsAfterStop(session!.id) : null);
    return { state: 'done', part: partOf({ ...record, ...(commands ? { commands } : {}) }) };
  } finally {
    atWork.delete(key);
  }
}

// ── The machine that received the message ───────────────────────────────

export type StopSend = (machineId: string, command: ConversationStopCommand, timeoutMs: number) => Promise<
  /** `left: false` = the command certainly never reached a handler there. */
  { answer: ConversationStopAnswer } | { answer: null; left: boolean; final?: boolean }>;

export interface ConversationStopHolderDeps {
  stateDir: string;
  self: () => string | null;
  ownerOf: (topicId: number) => string | null;
  machineName: (machineId: string) => string;
  send: StopSend;
  reply: (topicId: number, messageId: string, text: string) => Promise<unknown>;
  /** Has the person written here after this message? Unreadable counts as yes. */
  wroteSince: (topicId: number, messageId: number) => boolean;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

const ANSWER_MS = 5_000;
const INTERRUPT_MS = 3_000;
const AGAIN_MS = 10_000;
const ASK_FOR_MS = 6 * 60 * 60_000;

/** Both machines had a part in it: the worse of the two is the truth. */
export function joinStopParts(there: StopPart, here: StopPart): StopPart {
  const unsure = there.queueCustodyUnconfirmed === true || here.queueCustodyUnconfirmed === true;
  const rank: StopOutcome[] = ['unknown', 'not-stopped', 'replacement', 'stale', 'stopped-custody-unknown', 'stopped'];
  const worse = here.outcome === 'no-session' ? there.outcome : there.outcome === 'no-session' ? here.outcome
    : rank.find((o) => o === there.outcome || o === here.outcome) ?? 'unknown';
  const outcome = unsure && worse === 'stopped' ? 'stopped-custody-unknown' : worse;
  const all = [there.commands, here.commands];
  const names = all.flatMap((c) => (c?.state === 'running' ? c.names : []));
  const commands: StoppedCommands | undefined = names.length ? { state: 'running', names: [...new Set(names)] }
    : all.find((c) => c?.state === 'unknown') ?? all.find((c) => c);
  return { outcome, hadSession: there.hadSession || here.hadSession, ...(unsure ? { queueCustodyUnconfirmed: true } : {}),
    ...(commands ? { commands } : {}) };
}

export function stopElsewhereReply(machine: string, original: string, kind: 'not-stopped' | 'unconfirmed' | 'refused'): string {
  const next = kind === 'refused' ? 'Its work may still be running. Close the session from the dashboard, or send a new /stop.'
    : 'I keep trying until two minutes after your message, unless you write something new. If the work should still end after that, send a new /stop.';
  const first = kind === 'unconfirmed'
    ? `I could not confirm the stop. This conversation runs on ${machine}, and that computer has not answered.`
    : `I could not stop this conversation. It runs on ${machine}, and that computer did not take the stop.`;
  return `${first}\n\n${next}\n\nYour message:\n${original}`;
}

export class ConversationStopElsewhere {
  private readonly running = new Set<string>();
  constructor(private readonly d: ConversationStopHolderDeps) {}

  /** The other machine that runs this conversation; null when it is this one, or when no owner is known. */
  ownerElsewhere(topicId: number): string | null {
    try {
      const self = this.d.self();
      const owner = self ? this.d.ownerOf(topicId) : null;
      return owner && owner !== self ? owner : null;
    } catch (error) {
      // @silent-fallback-ok — logged; an unreadable owner leaves the stop as it was before: carried out here
      console.error(`[conversation-stop] the owner could not be read: ${error instanceof Error ? error.message : String(error)}`);
      return null;
    }
  }

  /** The stop's part on this machine is done; the rest, and the reply, wait for the other machine. */
  handOver(claim: EmergencyStopClaim, key: string, to: Pick<StopElsewhere, 'machineId' | 'chatId' | 'fromUserId' | 'sentAt'>, here: StopPart): void {
    claim.noteElsewhere({ ...to, sent: false, told: false, here });
    this.start(key, true);
  }

  /** Continues in the background; the claim on disk holds everything a restart needs. */
  start(key: string, first = false): void {
    if (this.running.has(key)) return;
    this.running.add(key);
    void this.follow(new EmergencyStopClaim(this.d.stateDir, key), first)
      .catch((error) => console.error(`[conversation-stop] ${error instanceof Error ? error.message : String(error)}`))
      .finally(() => this.running.delete(key));
  }

  /** After a restart: go on with the stops that still wait for their answer. */
  resume(): void {
    for (const record of EmergencyStopClaim.waitingElsewhere(this.d.stateDir)) this.start(record.key);
  }

  /** Before a message that may mean "stop" is delivered: one Escape there. Once, and never a reason to hold the message. */
  async interrupt(stop: Omit<ConversationStopCommand, 'type' | 'mode' | 'ask'>): Promise<void> {
    const machine = this.ownerElsewhere(stop.topicId);
    if (!machine) return;
    try { await this.d.send(machine, { type: 'conversation-stop', ...stop, mode: 'interrupt' }, INTERRUPT_MS); }
    catch (error) { console.warn(`[conversation-stop] interrupt not delivered: ${error instanceof Error ? error.message : String(error)}`); }
  }

  private async follow(claim: EmergencyStopClaim, first: boolean): Promise<void> {
    const now = () => this.d.now?.() ?? Date.now();
    const sleep = this.d.sleep ?? ((ms: number) => new Promise<void>((r) => { setTimeout(r, ms).unref(); }));
    let movedOnce = false;
    let tried = false;
    for (let wait = AGAIN_MS; ;) {
      const record = claim.get();
      if (!record?.elsewhere || record.outcome !== null) return;
      const at = record.elsewhere;
      // Only the very first try goes without this look: a later one must not end what the person has asked for since.
      const ask = !isFreshTelegramStop(at.sentAt, now()) || (!first && this.d.wroteSince(record.topicId, Number(record.messageId)));
      first = false;
      claim.noteElsewhere({ ...at, sent: true }); // before it leaves: a crash in between never reads as "never sent"
      const got = await this.d.send(at.machineId, { type: 'conversation-stop', topicId: record.topicId, chatId: at.chatId,
        messageId: Number(record.messageId), fromUserId: at.fromUserId, sentAt: at.sentAt, mode: 'end', ...(ask ? { ask: true } : {}) }, ANSWER_MS);
      const never = got.answer === null && !got.left && !at.sent;
      if (never) claim.noteElsewhere(at);
      if (got.answer?.state === 'done') return this.finish(claim, record, got.answer.part, at.told);
      if (got.answer?.state === 'refused' && got.answer.reason === 'not-mine' && !movedOnce) {
        movedOnce = true;
        const next = this.ownerElsewhere(record.topicId);
        if (next && next !== at.machineId) { claim.noteElsewhere({ ...at, machineId: next }); continue; }
      }
      const name = this.d.machineName(at.machineId);
      if (got.answer?.state === 'refused' || (got.answer === null && got.final)) {
        console.error(`[conversation-stop] ${at.machineId} did not take the stop${got.answer ? `: ${got.answer.reason}` : ''}`);
        return this.close(claim, record, 'not-stopped', stopElsewhereReply(name, record.original, 'refused'));
      }
      if (!at.told && !tried && got.answer === null) {
        tried = true;
        try {
          await this.d.reply(record.topicId, record.messageId, stopElsewhereReply(name, record.original, never ? 'not-stopped' : 'unconfirmed'));
          claim.noteElsewhere({ ...claim.get()!.elsewhere!, told: true });
        } catch (error) { // A sentence that does not get through never ends the stop itself.
          console.error(`[conversation-stop] not told yet: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      if (now() - at.sentAt > ASK_FOR_MS) return this.close(claim, record, 'unknown', null);
      await sleep(wait);
      if (ask) wait = Math.min(wait * 2, 10 * 60_000);
    }
  }

  private async finish(claim: EmergencyStopClaim, record: EmergencyStopRecord, there: StopPart, told: boolean): Promise<void> {
    const part = joinStopParts(there, record.elsewhere!.here);
    const finished = claim.finish({ ...record, sessionName: part.hadSession ? record.sessionName ?? 'elsewhere' : null }, part.outcome,
      part.queueCustodyUnconfirmed === true, part.commands);
    this.record(record.key, part.outcome);
    // "Too late" says nothing new to someone who already read that it could not be stopped.
    if (told && !record.elsewhere!.sent && part.outcome === 'stale') return;
    await claim.acknowledge(finished, (text) => this.d.reply(record.topicId, record.messageId, text));
    console.log(`[conversation-stop] ${record.elsewhere!.machineId}: ${part.outcome}${sessionWasStopped(part.outcome) ? '' : ' (not ended)'}`);
  }

  private async close(claim: EmergencyStopClaim, record: EmergencyStopRecord, outcome: StopOutcome, text: string | null): Promise<void> {
    claim.finish(record, outcome);
    this.record(record.key, outcome);
    if (text) await this.d.reply(record.topicId, record.messageId, text);
  }

  /** The stop history; the claim stays the record that counts. */
  private record(key: string, outcome: StopOutcome): void {
    try {
      const store = new EmergencyStopOutcomeStore(this.d.stateDir);
      try { store.finish(key, outcome, Date.now()); } finally { store.close(); }
    } catch (error) { console.warn(`[conversation-stop] history not written: ${error instanceof Error ? error.message : String(error)}`); }
  }
}
