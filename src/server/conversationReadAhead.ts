import type { PeerAnswer } from './conversationPeerPages.js';
import type { ConversationPageCopies } from './conversationPageCopies.js';

/** The part of a list row that says which chat it is and when something was last written in it. */
interface ListedChat { id: string | number; platform: string; lastActivity: string | null }
export interface AheadSource {
  machines(): string[];
  /** The machines that belong to this agent; null = not known just now, and then nothing is thrown away. */
  members(): string[] | null;
  /** `empty`: it read its whole list and holds no chat. No rows without it say nothing. */
  list(machineId: string): Promise<PeerAnswer<{ rows: ListedChat[]; empty?: true }>>;
  /** Asks for the newest page of one chat; the read itself keeps or removes the copy. */
  page(machineId: string, topicId: number): Promise<PeerAnswer<unknown>>;
}

const LIST_EVERY = 5;
const PAGES_A_TICK = 4;
const MISSING_AGAIN_TICKS = 60;
/** Two clocks are compared: a chat written just before its copy was taken is read once more. */
const CLOCK_SLACK_MS = 60_000;

/**
 * Takes the copies before anybody asks: once in five minutes the first list page of each other machine, then the
 * chats in which something was written since their copy, newest first and a few in a minute. Call `tick` once a minute.
 */
export class ConversationReadAhead {
  private ticks = 0;
  private busy = false;
  private due: Array<{ machineId: string; topicId: number; last: string }> = [];
  /** The date for which a chat was read last, and in which round: a date that no message explains does not bring the same
   *  read again. Where no copy is there, because a write failed or it had to go, it is read again after an hour. */
  private readonly readFor = new Map<string, { last: string; tick: number }>();

  constructor(private readonly copies: ConversationPageCopies, private readonly source: AheadSource) {}

  async tick(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      if (this.ticks++ % LIST_EVERY === 0) await this.lists();
      for (const chat of this.due.splice(0, PAGES_A_TICK)) {
        const answer = await this.source.page(chat.machineId, chat.topicId);
        // A machine that is silent is left alone until the next round of lists.
        if (answer.kind === 'failed' && answer.silent) this.due = this.due.filter((d) => d.machineId !== chat.machineId);
        else this.readFor.set(`${chat.machineId} ${chat.topicId}`, { last: chat.last, tick: this.ticks });
      }
    } finally { this.busy = false; }
  }

  private async lists(): Promise<void> {
    const members = this.source.members();
    if (members) for (const id of this.copies.machines()) if (!members.includes(id)) this.copies.forget(id);
    const found = await Promise.all(this.source.machines().map(async (machineId) => {
      const ticket = this.copies.ticket();
      const answer = await this.source.list(machineId);
      if (answer.kind !== 'page') {
        if (answer.kind !== 'failed' || !answer.silent) this.copies.remove(machineId, 'list');
        return [];
      }
      if (answer.value.empty) this.copies.remove(machineId, 'list', ticket);
      else if (answer.value.rows.length > 0) this.copies.put(machineId, 'list', answer.value, ticket);
      return answer.value.rows.flatMap((r) => this.isDue(machineId, r) ? [{ machineId, topicId: Number(r.id), last: r.lastActivity! }] : []);
    }));
    this.due = found.flat().sort((a, b) => Date.parse(b.last) - Date.parse(a.last));
  }

  private isDue(machineId: string, r: ListedChat): boolean {
    if (r.platform !== 'telegram' || r.lastActivity === null) return false;
    const taken = this.copies.takenAt(machineId, Number(r.id)), read = this.readFor.get(`${machineId} ${r.id}`);
    if (read?.last === r.lastActivity) return taken === null && this.ticks - read.tick >= MISSING_AGAIN_TICKS;
    return taken === null || Date.parse(r.lastActivity) > taken - CLOCK_SLACK_MS;
  }
}
