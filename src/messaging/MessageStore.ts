/**
 * MessageStore — file-based message persistence layer.
 *
 * Per-message JSON files as source of truth with JSONL indexes as derived data.
 * Implements the IMessageStore interface from the Inter-Agent Messaging Spec v3.1.
 *
 * Storage layout:
 *   {basePath}/
 *     store/{messageId}.json        — source of truth per message
 *     index/inbox.jsonl             — one line per stored message, newest last; the older half goes at 5 MB
 *     index/outbox.jsonl            — the same lines
 *     dead-letter/{messageId}.json  — expired/failed messages
 *     pending/{messageId}.json      — symlinks to store/ for delivery queue
 *     threads/{threadId}.json       — thread metadata
 *     threads/archive/              — resolved/stale threads
 *     drop/{agentName}/             — cross-agent offline drops
 *     outbound/{machineId}/         — cross-machine offline queue
 */

import { studioTraceBegin, studioTraceEnd } from '../monitoring/StudioServingTrace.js';
import fs from 'node:fs';
import { timedSync } from '../monitoring/timedSync.js';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { DEFAULT_TTL, getLastDeliveredAt } from './types.js';
import type {
  IMessageStore,
  MessageEnvelope,
  MessageThread,
  ThreadPresence,
  ThreadStatus,
  DeliveryState,
  MessageFilter,
  RetryInboxEntry,
  MessagingStats,
  MessageType,
} from './types.js';
import { maybeRotateJsonl } from '../utils/jsonl-rotation.js';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { DegradationReporter } from '../monitoring/DegradationReporter.js';
import { isSafeFileId, MAX_FILE_ID_BYTES } from '../core/safeFileId.js';

const DIRS = ['store', 'index', 'dead-letter', 'pending', 'threads', 'threads/archive', 'drop', 'outbound'];

const MESSAGE_SCAN_BATCH = 16;
/** So many messages that do not fit are opened for one page; then it ends and says how far back it looked. */
const MOST_OPENED_IN_VAIN = 1_000;
/** How often the retry pass lists the whole folder; in between it knows every letter that is not finished. */
const FULL_LIST_EVERY_MS = 60 * 60_000;
/** A letter that was read and then left alone this long moves out of the big folder, a few in each retry pass. */
const SHELVE_AFTER_MS = 2 * 24 * 60 * 60_000;
const SHELVE_A_PASS = 300;

/** Where a letter of the store goes once it is read and old: a subfolder named by its first two characters. Null for a name that stays. */
function shelfOf(filePath: string): string | null {
  const name = path.basename(filePath);
  return /^[0-9A-Za-z]{2}[^/]*\.json$/.test(name) ? path.join(path.dirname(filePath), name.slice(0, 2), name) : null;
}

/** Do something with a letter's file: at its first place, else on its shelf. It only ever moves that way, so one of the two has it. */
async function atItsPlace<T>(filePath: string, use: (file: string) => Promise<T>): Promise<T> {
  try {
    return await use(filePath);
  } catch (err) {
    const shelf = shelfOf(filePath);
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT' || !shelf) throw err;
    return use(shelf);
  }
}

/** The text of one letter of the store. */
export const readStoredLetter = (filePath: string): Promise<string> => atItsPlace(filePath, file => fs.promises.readFile(file, 'utf8'));

/** The names of all letters in the store, those on a shelf as `ab/abcd.json`. One that moves meanwhile is named once. */
export async function listStoredLetters(storeDir: string): Promise<string[]> {
  const names = await fs.promises.readdir(storeDir);
  const found = new Map(names.filter(name => name.endsWith('.json')).map(name => [name, name]));
  for (const shelf of names.filter(name => /^[0-9A-Za-z]{2}$/.test(name))) {
    for (const name of await fs.promises.readdir(path.join(storeDir, shelf))) if (name.endsWith('.json')) found.set(name, path.join(shelf, name));
  }
  return [...found.values()];
}


/** A message's createdAt in ms; a date that does not parse ranks oldest (0). */
function createdAtMs(e: MessageEnvelope): number {
  return dateMs(e.message.createdAt);
}

function dateMs(date: string): number {
  const t = new Date(date).getTime();
  return Number.isFinite(t) ? t : 0;
}

/** One line of the index: what a letter said when it was stored. Its state now is in its own file. */
interface IndexLine {
  id: string;
  from: string;
  to: string;
  type: string;
  priority: string;
  phase: string;
  createdAt: string;
}

interface CachedRetryEntry {
  revision: string;
  recipient: string;
  changedAt: number;
  entry: RetryInboxEntry;
  /** A start of the server has to finish something here: a relay, a delivery or a notice. */
  unfinished: boolean;
}

/** A letter being changed: what it says after every change so far, and how much of that is on the disk. */
interface OpenLetter {
  filePath: string;
  current: MessageEnvelope | null;
  onDisk: MessageEnvelope | null;
  ready: Promise<void>;
  version: number;
  written: number;
  /** A first save that must lose against a file another process has put there. */
  claim: boolean;
  writing?: Promise<void>;
  users: number;
  closed: Promise<void>;
  close: () => void;
}

export class MessageStore implements IMessageStore {
  private readonly basePath: string;
  private lastInboxSkipCount = 0;
  private retryInboxCache = new Map<string, CachedRetryEntry>();
  /** Files whose message is not finished. Every letter saved here is entered, so the whole folder is listed only now and then. */
  private unfinishedFiles = new Set<string>();
  private listedAt = -Infinity;
  /** Files whose message was read, with the time of their last change. No transition leads out of 'read', so they are not looked at again. */
  private readMessageFiles = new Map<string, number>();
  /** Read letters that are old enough to move, as of the last full listing. */
  private toShelve: string[] = [];

  /** The look through the index that runs now, shared the same way as the pass below. */
  private indexLook: Promise<string[]> | null = null;
  /** The pass over the store that runs now; callers that arrive meanwhile share it. */
  private retryScan: { agentName: string; pass: Promise<RetryInboxEntry[]> } | null = null;

  /** Letters being changed right now. Whoever reads or moves one waits until its changes are on the disk. */
  private open = new Map<string, OpenLetter>();
  /** Reads under way. One that a change of the same letter overtook is made again. */
  private reads = new Set<{ messageId: string; overtaken: boolean }>();

  constructor(basePath: string) {
    this.basePath = basePath;
  }

  /**
   * Change one letter without holding up the server. Resolves when the change is on the disk and
   * rejects when it could not be written. Changes of one letter apply in the order they were asked
   * for; those that arrive during a write share the next one.
   */
  private async change(messageId: string, filePath: string, step: (now: MessageEnvelope | null) => MessageEnvelope | null, claim = false): Promise<void> {
    const letter = this.open.get(messageId) ?? this.openLetter(messageId, filePath, async (fresh) => {
      fresh.onDisk = await this.readLetter(filePath);
      const shelf = shelfOf(filePath);
      if (!fresh.onDisk && shelf && (fresh.onDisk = await this.readLetter(shelf))) fresh.filePath = shelf;
      fresh.current = fresh.onDisk;
    });
    letter.users++;
    letter.claim ||= claim;
    try {
      await letter.ready;
      const next = step(letter.current);
      if (next !== letter.current) { letter.current = next; letter.version++; }
      const mine = letter.version;
      while (letter.written < mine) await (letter.writing ??= this.writeLetter(letter));
    } finally {
      this.leaveLetter(messageId, letter);
    }
  }

  private openLetter(messageId: string, filePath: string, begin: (letter: OpenLetter) => Promise<void>): OpenLetter {
    let close!: () => void;
    const closed = new Promise<void>((resolve) => { close = resolve; });
    const letter: OpenLetter = { filePath, current: null, onDisk: null, ready: Promise.resolve(), version: 0, written: 0, claim: false, users: 0, closed, close };
    letter.ready = begin(letter);
    this.open.set(messageId, letter);
    return letter;
  }

  private leaveLetter(messageId: string, letter: OpenLetter): void {
    if (--letter.users > 0) return;
    this.open.delete(messageId);
    this.overtakeReads(messageId);
    letter.close();
  }

  /** Move one read letter to its shelf, in one step on the disk. A change that arrives meanwhile waits and is written there. */
  private async shelveLetter(file: string): Promise<void> {
    const messageId = file.slice(0, -'.json'.length), filePath = this.messageFilePath(messageId), shelf = filePath && shelfOf(filePath);
    if (!filePath || !shelf || this.open.has(messageId)) return;
    let refused: unknown;
    const letter = this.openLetter(messageId, filePath, async (fresh) => {
      fresh.current = fresh.onDisk = await this.readLetter(filePath);
      if (fresh.onDisk?.message.id !== messageId || fresh.onDisk.delivery.phase !== 'read') return;
      try {
        await fs.promises.mkdir(path.dirname(shelf), { recursive: true });
        // A rename would replace a file that is there already, and there may be no other copy of it.
        if (await fs.promises.access(shelf).then(() => true, () => false)) throw new Error('a message file lies there already');
        await fs.promises.rename(filePath, shelf);
      } catch (err) {
        refused = err; // Not thrown here: a change that waits for this letter goes on at its first place.
        return;
      }
      fresh.filePath = shelf;
      this.readMessageFiles.delete(file);
    });
    letter.users++;
    try {
      await letter.ready;
      if (refused) throw refused;
    } finally {
      this.leaveLetter(messageId, letter);
    }
  }

  private overtakeReads(messageId: string): void {
    for (const read of this.reads) if (read.messageId === messageId) read.overtaken = true;
  }

  /** The letter in this file, or null when there is none. An unreadable one is an error. */
  private async readLetter(filePath: string, mustExist = false): Promise<MessageEnvelope | null> {
    try {
      return JSON.parse(await fs.promises.readFile(filePath, 'utf-8')) as MessageEnvelope;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT' && !mustExist) return null;
      throw err;
    }
  }

  /** The letter as it is on the disk now. A read overtaken by a change of this letter is repeated, the last time in one step. */
  private async readNewest(messageId: string, filePath: string): Promise<MessageEnvelope | null> {
    for (let turn = 0; turn < 3; turn++) {
      const writing = this.open.get(messageId);
      if (writing) await writing.closed;
      const read = { messageId, overtaken: false };
      this.reads.add(read);
      try {
        const envelope = await atItsPlace(filePath, file => this.readLetter(file, true));
        if (!read.overtaken) return envelope;
      } finally {
        this.reads.delete(read);
      }
    }
    return timedSync('MessageStore.get', () => JSON.parse(fs.readFileSync(this.placeNow(filePath), 'utf-8')) as MessageEnvelope);
  }

  /** Where this letter lies at this moment. */
  private placeNow(filePath: string): string {
    const shelf = shelfOf(filePath);
    return shelf && !fs.existsSync(filePath) && fs.existsSync(shelf) ? shelf : filePath;
  }

  private async writeLetter(letter: OpenLetter): Promise<void> {
    const { filePath, version, current } = letter;
    const tmpPath = `${filePath}.${randomUUID().slice(0, 8)}.tmp`;
    try {
      await fs.promises.writeFile(tmpPath, JSON.stringify(current, null, 2));
      if (letter.claim && !letter.onDisk) {
        await fs.promises.link(tmpPath, filePath);
        await SafeFsExecutor.safeUnlink(tmpPath, { operation: 'src/messaging/MessageStore.ts:saveIfAbsent' }).catch(() => { /* @silent-fallback-ok: the letter is saved; the left side file is never read */ });
      } else {
        await fs.promises.rename(tmpPath, filePath);
      }
      if (!letter.onDisk) this.unfinishedFiles.add(path.basename(filePath));
      letter.onDisk = current;
      letter.written = version;
    } catch (err) {
      await SafeFsExecutor.safeUnlink(tmpPath, { operation: 'src/messaging/MessageStore.ts:writeLetter' }).catch(() => { /* @silent-fallback-ok: the write error below is the one that counts */ });
      // Everyone who waits is told of the failure, so nobody goes on with what was not written.
      letter.current = letter.onDisk;
      letter.written = letter.version;
      throw err;
    } finally {
      letter.writing = undefined;
    }
  }

  async initialize(): Promise<void> {
    // Create directory structure
    for (const dir of DIRS) {
      fs.mkdirSync(path.join(this.basePath, dir), { recursive: true });
    }
  }

  async save(envelope: MessageEnvelope): Promise<void> {
    const filePath = this.messageFilePath(envelope.message.id);
    if (!filePath) throw new Error('unsafe message id: refusing to store a message whose id is not a plain file name');

    // Deduplication — if the message already exists, it stays as it is
    const copy = structuredClone(envelope);
    let added = false;
    try {
      await this.change(envelope.message.id, filePath, (now) => { added = now === null; return now ?? copy; });
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'EEXIST') return; // it shared the write of a first save that lost
      throw err;
    }
    if (!added) return;

    // Append to index
    this.appendToIndex(envelope);
  }

  async get(messageId: string): Promise<MessageEnvelope | null> {
    const filePath = this.messageFilePath(messageId);
    if (!filePath) return null;
    try {
      const envelope = await this.readNewest(messageId, filePath);
      if (envelope) return envelope;
    } catch { /* @silent-fallback-ok: an unreadable letter reads as absent, below, as it always did */ }
    // A canonical-history body record (ThreadLog `textRef: {kind:'store'}`) lives
    // in `bodies/`, outside the delivery store; resolve it on the same read path so
    // existing consumers (ThreadlineReapRecovery) can follow the reference.
    return MessageStore.isThreadBodyStoreId(messageId) ? this.getThreadBodySync(messageId) : null;
  }

  // ── Canonical-history body backing (ThreadLog large-body textRef) ───────────
  //
  // Over-cap Threadline bodies are referenced from the canonical per-thread log by
  // a store id. These records are written to `bodies/`, NOT `store/`, so they never
  // enter the delivery indexes, the retry scan, or inbox/outbox queries: they are
  // history text backing, not a delivery claim. Synchronous because the recorder
  // funnel returns synchronously (off the send critical path). Plain appendFile /
  // rename semantics — no fsync, so no crash/power-loss durability is claimed.

  /**
   * Store ids are recorder-minted `tlbody-<sha256(threadId)>-<namespaced body
   * digest>` (both full 64-hex) — never a raw wire value. The first part names
   * the thread's body partition `bodies/<sha256(threadId)>/`, so close-only
   * retention removes exactly one thread's bodies without scanning or indexing.
   */
  static isThreadBodyStoreId(id: string): boolean {
    return /^tlbody-[0-9a-f]{64}-[0-9a-f]{64}$/.test(id);
  }

  /** The per-thread body partition key: full SHA-256 of the thread id. */
  static threadBodyPartition(threadId: string): string {
    return createHash('sha256').update(threadId).digest('hex');
  }

  private threadBodyPath(storeId: string): string {
    return path.join(this.basePath, 'bodies', storeId.slice(7, 71), `${storeId}.json`);
  }

  /**
   * Persist one body record under `bodies/<thread partition>/{storeId}.json`.
   * Idempotent: an existing record is kept (the id is content-namespaced, so an
   * existing file holds the same content). Throws on an invalid id, an id whose
   * partition does not match the envelope's thread, or a write failure.
   */
  saveThreadBodySync(storeId: string, envelope: MessageEnvelope): void {
    if (!MessageStore.isThreadBodyStoreId(storeId)) throw new Error(`invalid thread body store id: ${storeId}`);
    const threadId = envelope.message.threadId;
    if (typeof threadId !== 'string' || storeId.slice(7, 71) !== MessageStore.threadBodyPartition(threadId)) {
      throw new Error(`thread body store id ${storeId} does not belong to the envelope's thread`);
    }
    const filePath = this.threadBodyPath(storeId);
    if (fs.existsSync(filePath)) return;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmpPath = `${filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(envelope));
    fs.renameSync(tmpPath, filePath);
  }

  /**
   * Read one body record, or null when absent/corrupt/invalid id. An absent
   * record (ENOENT) returns null quietly, including after close-only retention
   * removes the partition. This cannot distinguish retention from deletion.
   * Any other failure (corrupt JSON,
   * unreadable file) means referenced history text is lost: it is reported
   * through DegradationReporter before returning null.
   */
  getThreadBodySync(storeId: string): MessageEnvelope | null {
    if (!MessageStore.isThreadBodyStoreId(storeId)) return null;
    try {
      return JSON.parse(fs.readFileSync(this.threadBodyPath(storeId), 'utf-8')) as MessageEnvelope;
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') return null;
      DegradationReporter.getInstance().report({
        feature: 'MessageStore.threadBody',
        primary: 'Resolve an over-cap Threadline body from its canonical-history body record',
        fallback: 'Treat the body as unresolvable (history read shows no body; reap recovery cannot replay it)',
        // JSON parse errors can quote private body text. Report fixed categories
        // only; neither exception messages nor their stringification are safe.
        reason: `body record ${storeId} unreadable: ${err instanceof SyntaxError ? 'invalid JSON' : 'read failed'}`,
        impact: 'Canonical thread history is missing the text of one over-cap message',
      });
      return null;
    }
  }

  /**
   * Close-only retention: remove ONE thread's body partition (every body record
   * the recorder wrote for that thread, including one whose log append later
   * failed). Touches exactly `bodies/<sha256(threadId)>/` via SafeFsExecutor —
   * never another thread, never the delivery store. Driven only by the
   * ConversationStore terminal-close seam; cold archive/LRU never calls it.
   */
  deleteThreadBodiesSync(threadId: string): void {
    const dir = path.join(this.basePath, 'bodies', MessageStore.threadBodyPartition(threadId));
    if (!fs.existsSync(dir)) return;
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'MessageStore.deleteThreadBodiesSync' });
  }

  async updateDelivery(messageId: string, delivery: DeliveryState): Promise<void> {
    const filePath = this.messageFilePath(messageId);
    if (!filePath) throw new Error(`Message not found: ${messageId}`);
    const copy = structuredClone(delivery);
    await this.change(messageId, filePath, (now) => {
      if (!now) throw new Error(`Message not found: ${messageId}`);
      return { ...now, delivery: copy };
    });
  }

  /**
   * Mark many messages as 'undelivered' in chunks, yielding between chunks.
   *
   * Transitions: queued → undelivered, received → undelivered. Messages already
   * in a terminal phase (delivered/read/expired/dead-lettered/failed) or already
   * 'undelivered' are skipped silently. Missing files are skipped silently.
   *
   * Returns the count of messages actually transitioned.
   */
  async markManyUndelivered(messageIds: string[], chunkSize: number = 50): Promise<number> {
    let updated = 0;
    const { VALID_TRANSITIONS } = await import('./types.js');
    const allowedFrom = new Set(
      VALID_TRANSITIONS.filter(([, to]) => to === 'undelivered').map(([from]) => from)
    );

    for (let i = 0; i < messageIds.length; i += chunkSize) {
      const chunk = messageIds.slice(i, i + chunkSize);
      for (const id of chunk) {
        const filePath = this.messageFilePath(id);
        if (!filePath) continue;

        let marked = false;
        try {
          await this.change(id, filePath, (now) => {
            if (!now || !allowedFrom.has(now.delivery.phase)) return now;
            marked = true;
            const transition = {
              from: now.delivery.phase,
              to: 'undelivered' as const,
              at: new Date().toISOString(),
              reason: 'SpawnRequestManager dispose handoff',
            };
            return { ...now, delivery: { ...now.delivery, phase: 'undelivered', transitions: [...now.delivery.transitions, transition] } };
          });
        } catch (err) {
          if (err instanceof SyntaxError) continue; // Corrupt file; skip rather than crash dispose
          throw err;
        }
        if (marked) updated++;
      }
      // Yield between chunks so dispose doesn't block the event loop.
      if (i + chunkSize < messageIds.length) {
        await new Promise<void>(resolve => setImmediate(resolve));
      }
    }

    return updated;
  }

  /**
   * Overwrite a stored envelope entirely.
   * Used after cross-machine routing updates transport fields (signature, relayChain).
   */
  async updateEnvelope(envelope: MessageEnvelope): Promise<void> {
    const messageId = envelope.message.id;
    const filePath = this.messageFilePath(messageId);
    if (!filePath) throw new Error(`Message not found: ${messageId}`);
    const copy = structuredClone(envelope);
    await this.change(messageId, filePath, (now) => {
      if (!now) throw new Error(`Message not found: ${messageId}`);
      return copy;
    });
  }

  async queryInbox(agentName: string, filter?: MessageFilter): Promise<MessageEnvelope[]> {
    // A limited query goes through the index and opens only the messages its page
    // needs; an unlimited one reads the whole store. Only a plain positive limit
    // and non-negative offset are bounded; anything else (a negative value slices
    // from the end) reads the whole store as before.
    const limit = filter?.limit, offset = filter?.offset ?? 0;
    const wanted = Number.isInteger(limit) && (limit as number) > 0 && Number.isInteger(offset) && offset >= 0
      ? offset + (limit as number) : 0;
    const envelopes = wanted > 0
      ? await this.readNewestFromIndex(line => line.to === agentName || line.to === '*', filter, wanted)
      : await this.readInboxEnvelopes();

    let results = envelopes.filter(e => {
      // Match messages addressed to this agent (or broadcast)
      const toAgent = e.message.to.agent;
      return toAgent === agentName || toAgent === '*';
    });

    // Apply filters
    if (filter?.type) {
      results = results.filter(e => e.message.type === filter.type);
    }
    if (filter?.priority) {
      results = results.filter(e => e.message.priority === filter.priority);
    }
    if (filter?.unread) {
      results = results.filter(e => e.delivery.phase !== 'read');
    }
    if (filter?.fromAgent) {
      results = results.filter(e => e.message.from.agent === filter.fromAgent);
    }
    if (filter?.threadId) {
      results = results.filter(e => e.message.threadId === filter.threadId);
    }

    // Sort by creation time (newest first); an unreadable date ranks oldest and
    // equal times fall back to the message id, so the order never depends on
    // the order files were read in.
    results.sort((a, b) =>
      createdAtMs(b) - createdAtMs(a) || (a.message.id < b.message.id ? -1 : a.message.id > b.message.id ? 1 : 0),
    );

    // Apply pagination
    if (filter?.offset) {
      results = results.slice(filter.offset);
    }
    if (filter?.limit) {
      results = results.slice(0, filter.limit);
    }

    return results;
  }

  async queryRetryInbox(agentName: string): Promise<RetryInboxEntry[]> {
    if (this.retryScan?.agentName === agentName) return this.retryScan.pass;
    const pass = this.scanRetryInbox(agentName).finally(() => {
      if (this.retryScan?.pass === pass) this.retryScan = null;
    });
    this.retryScan = { agentName, pass };
    return pass;
  }

  /**
   * The envelopes a start of the server has to finish. Uses the retry pass, so three
   * callers and the first retry round open the store once and not four times, and only
   * these envelopes are held in memory. A read message has nothing left to finish.
   */
  async queryUnfinishedInbox(agentName: string): Promise<MessageEnvelope[]> {
    const entries = await this.queryRetryInbox(agentName);
    const unfinished = entries.filter(({ message, delivery }) =>
      delivery.phase !== 'read' && this.retryInboxCache.get(`${message.id}.json`)?.unfinished);
    const envelopes = await Promise.all(unfinished.map(({ message }) => this.get(message.id)));
    return envelopes.filter((envelope): envelope is MessageEnvelope => envelope !== null);
  }

  /**
   * The unfinished envelopes that a start can have at once: the index names them, and only those still within the
   * lifetime of their type are opened. It leaves out what the index does not reach or name, and what is older
   * (a notice to a sender can be): `queryUnfinishedInbox` has those too.
   */
  async queryUnfinishedFromIndex(agentName: string): Promise<MessageEnvelope[]> {
    // Callers at the same time share the look; each gets its own copy of the letters.
    const look = this.indexLook ??= this.findUnfinishedFromIndex(agentName).finally(() => { this.indexLook = null; });
    const letters = await Promise.all((await look).map(id => this.get(id)));
    return letters.filter((letter): letter is MessageEnvelope => letter !== null);
  }

  private async findUnfinishedFromIndex(agentName: string): Promise<string[]> {
    const now = Date.now();
    const ids = (await this.readIndex()).filter(line => (line.to === agentName || line.to === '*')
      && this.messageFilePath(line.id) !== null
      && dateMs(line.createdAt) + (DEFAULT_TTL[line.type as MessageType] ?? Infinity) * 60_000 > now).map(line => line.id);
    const found: string[] = [];
    for (let offset = 0; offset < ids.length; offset += MESSAGE_SCAN_BATCH) {
      const batch = ids.slice(offset, offset + MESSAGE_SCAN_BATCH);
      const entries = await Promise.all(batch.map(id => this.readRetryEntry(path.join(this.basePath, 'store'), `${id}.json`)));
      for (const [index, cached] of entries.entries()) {
        if (!cached || typeof cached === 'string' || cached.entry.delivery.phase === 'read') continue;
        this.retryInboxCache.set(`${batch[index]}.json`, cached); // the retry pass does not open it again
        if (cached.unfinished) found.push(batch[index]);
      }
    }
    return found;
  }

  private async scanRetryInbox(agentName: string): Promise<RetryInboxEntry[]> {
    const storeDir = path.join(this.basePath, 'store');
    const listed = performance.now() - this.listedAt >= FULL_LIST_EVERY_MS;
    if (listed) {
      const startedAt = performance.now();
      let files: string[];
      try {
        files = await fs.promises.readdir(storeDir);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        this.retryInboxCache.clear();
        this.readMessageFiles.clear();
        return [];
      }
      const stillRead = new Map<string, number>();
      for (const file of files) {
        const readAt = this.readMessageFiles.get(file);
        if (readAt !== undefined) stillRead.set(file, readAt);
        else if (file.endsWith('.json')) this.unfinishedFiles.add(file);
      }
      this.readMessageFiles = stillRead;
      this.listedAt = startedAt;
    }

    const names = [...this.unfinishedFiles];
    const nextCache = new Map<string, CachedRetryEntry>();
    const entries: RetryInboxEntry[] = [];
    for (let offset = 0; offset < names.length; offset += MESSAGE_SCAN_BATCH) {
      const batch = names.slice(offset, offset + MESSAGE_SCAN_BATCH);
      const results = await Promise.all(batch.map(file => this.readRetryEntry(storeDir, file)));
      for (const [index, cached] of results.entries()) {
        if (cached === 'gone') this.unfinishedFiles.delete(batch[index]);
        if (!cached || cached === 'gone') continue;
        if (cached.entry.delivery.phase === 'read') {
          this.readMessageFiles.set(batch[index], cached.changedAt);
          this.unfinishedFiles.delete(batch[index]);
          continue;
        }
        nextCache.set(batch[index], cached);
        if (cached.recipient === agentName || cached.recipient === '*') entries.push(cached.entry);
      }
    }
    this.retryInboxCache = nextCache;
    if (listed) {
      const before = Date.now() - SHELVE_AFTER_MS;
      this.toShelve = [...this.readMessageFiles].filter(([, changedAt]) => changedAt < before).map(([file]) => file);
    }
    const moving = this.toShelve.splice(0, SHELVE_A_PASS);
    let stayed = 0;
    for (let offset = 0; offset < moving.length; offset += MESSAGE_SCAN_BATCH) {
      await Promise.all(moving.slice(offset, offset + MESSAGE_SCAN_BATCH).map(file => this.shelveLetter(file).catch(() => { stayed++; }))); // @silent-fallback-ok: it stays where it is, is counted below and tried again after the next full listing
    }
    if (stayed) console.warn(`[MessageStore] ${stayed} read message file(s) could not be moved to their subfolder and stay where they are`);
    return entries.sort((a, b) =>
      new Date(b.message.createdAt).getTime() - new Date(a.message.createdAt).getTime());
  }

  private async readRetryEntry(storeDir: string, file: string): Promise<CachedRetryEntry | 'gone' | null> {
    const filePath = path.join(storeDir, file);
    try {
      const stat = await fs.promises.stat(filePath, { bigint: true });
      // Replacement can preserve size and mtime. Inode and ctime detect that write.
      const revision = [stat.dev, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].join(':');
      const cached = this.retryInboxCache.get(file);
      if (cached?.revision === revision) return cached;
      const { message, delivery } = JSON.parse(await fs.promises.readFile(filePath, 'utf8')) as MessageEnvelope;
      return {
        revision,
        recipient: message.to.agent,
        changedAt: Number(stat.mtimeMs),
        unfinished: delivery.phase === 'relaying' || delivery.phase === 'sent' || !!delivery.deliveryPending || (!!delivery.noticePending && !delivery.noticeSentAt)
          || (delivery.phase === 'received' && delivery.heldUntil !== undefined),
        entry: {
          message: { id: message.id, createdAt: message.createdAt, ttlMinutes: message.ttlMinutes, type: message.type },
          delivery: {
            phase: delivery.phase,
            expiresAt: delivery.expiresAt,
            heldUntil: delivery.heldUntil,
            lastDeliveredAt: delivery.phase === 'delivered' ? getLastDeliveredAt(delivery) : undefined,
          },
        },
      };
    } catch (err) {
      // @silent-fallback-ok: an unreadable or corrupt file is looked at again in the next pass; a removed one is not.
      return (err as NodeJS.ErrnoException).code === 'ENOENT' ? 'gone' : null;
    }
  }

  async queryOutbox(agentName: string, filter?: MessageFilter): Promise<MessageEnvelope[]> {
    const limit = filter?.limit, offset = filter?.offset ?? 0;
    const wanted = Number.isInteger(limit) && (limit as number) > 0 && Number.isInteger(offset) && offset >= 0
      ? offset + (limit as number) : 0;
    const span = studioTraceBegin('message-outbox');
    let envelopes: MessageEnvelope[];
    try {
      envelopes = wanted > 0
        ? await this.readNewestFromIndex(line => line.from === agentName, { type: filter?.type, priority: filter?.priority, lookedBackTo: filter?.lookedBackTo }, wanted)
        : await this.readInboxEnvelopes();
      studioTraceEnd(span, 'ok');
    } catch (error) {
      studioTraceEnd(span, 'error');
      throw error;
    }

    let results = envelopes.filter(e => e.message.from.agent === agentName);

    if (filter?.type) {
      results = results.filter(e => e.message.type === filter.type);
    }
    if (filter?.priority) {
      results = results.filter(e => e.message.priority === filter.priority);
    }
    results.sort((a, b) =>
      createdAtMs(b) - createdAtMs(a) || (a.message.id < b.message.id ? -1 : a.message.id > b.message.id ? 1 : 0),
    );
    if (filter?.offset) results = results.slice(filter.offset);
    if (filter?.limit) {
      results = results.slice(0, filter.limit);
    }

    return results;
  }

  async deadLetter(messageId: string, reason: string): Promise<void> {
    const firstPath = this.messageFilePath(messageId);
    // A write still under way would bring the file back.
    while (this.open.has(messageId)) await this.open.get(messageId)!.closed;
    const srcPath = firstPath && this.placeNow(firstPath);
    if (!srcPath || !fs.existsSync(srcPath)) {
      return;
    }
    this.overtakeReads(messageId);

    const data = fs.readFileSync(srcPath, 'utf-8');
    const envelope = JSON.parse(data) as MessageEnvelope;

    // Update delivery state
    envelope.delivery.phase = 'dead-lettered';
    envelope.delivery.failureReason = reason;
    envelope.delivery.transitions.push({
      from: envelope.delivery.phase === 'dead-lettered' ? 'failed' : envelope.delivery.phase,
      to: 'dead-lettered',
      at: new Date().toISOString(),
      reason,
    });

    // Write to dead-letter
    const dlPath = path.join(this.basePath, 'dead-letter', `${messageId}.json`);
    fs.writeFileSync(dlPath, JSON.stringify(envelope, null, 2));

    // Remove from store
    SafeFsExecutor.safeUnlinkSync(srcPath, { operation: 'src/messaging/MessageStore.ts:250' });
  }

  async queryDeadLetters(filter?: MessageFilter): Promise<MessageEnvelope[]> {
    // A corrupted file, or one that the clean-up removed meanwhile, is left out.
    let { envelopes: results } = await this.readEnvelopes('dead-letter');

    // Sort by most recent first
    results.sort((a, b) => {
      const aTime = a.delivery.transitions.at(-1)?.at ?? a.message.createdAt;
      const bTime = b.delivery.transitions.at(-1)?.at ?? b.message.createdAt;
      return bTime.localeCompare(aTime);
    });

    if (filter?.type) {
      results = results.filter(e => e.message.type === filter.type);
    }
    if (filter?.priority) {
      results = results.filter(e => e.message.priority === filter.priority);
    }
    if (filter?.fromAgent) {
      results = results.filter(e => e.message.from.agent === filter.fromAgent);
    }
    if (filter?.limit) {
      const offset = filter.offset ?? 0;
      results = results.slice(offset, offset + filter.limit);
    }

    return results;
  }

  /** Only a definite absence permits a new wait delivery after a lost reply. */
  async waitReceipt(messageId: string): Promise<'known' | 'missing' | 'unknown'> {
    const file = this.messageFilePath(messageId);
    if (!file) return 'unknown';
    for (const location of [file, shelfOf(file), path.join(this.basePath, 'archive', messageId + '.json'),
      path.join(this.basePath, 'dead-letter', messageId + '.json')]) {
      if (!location) continue;
      try {
        await fs.promises.stat(location);
        return 'known';
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ENOENT') return 'unknown';
      }
    }
    return 'missing';
  }

  async exists(messageId: string): Promise<boolean> {
    const filePath = this.messageFilePath(messageId);
    return filePath !== null && atItsPlace(filePath, file => fs.promises.access(file)).then(() => true, () => false);
  }

  /**
   * The ids in the index that begin with these characters, or null when the index knows no message.
   * The index holds the newest messages only, so an empty answer does not prove that there is none.
   */
  async findIdsByStart(start: string): Promise<string[] | null> {
    const lines = await this.readIndex();
    return lines.length > 0 ? lines.map(line => line.id).filter(id => id.startsWith(start)) : null;
  }

  /** Read an archived message (archiveEnded), or null. */
  async getArchived(messageId: string): Promise<MessageEnvelope | null> {
    return this.readEnded('archive', messageId);
  }

  /** A late receipt changes the archived record in place. It never goes back into the inbox. */
  markArchivedRead(messageId: string, reason: string): boolean {
    const ended = this.readEnded('archive', messageId);
    if (!ended || ended.message.id !== messageId) return false;
    const from = ended.delivery.phase;
    if (from === 'read') return true;
    if (from !== 'received' && from !== 'relaying') return false;
    ended.delivery.transitions.push({ from, to: 'read', at: new Date().toISOString(), reason });
    ended.delivery.phase = 'read';
    this.writeWhole(path.join(this.basePath, 'archive', messageId + '.json'), ended);
    return true;
  }

  /** Read a message that was given up (deadLetter), or null. get() stays null for it: the retry acts on that. */
  async getDeadLettered(messageId: string): Promise<MessageEnvelope | null> {
    return this.readEnded('dead-letter', messageId);
  }

  /**
   * Write the sender-notice marks on a letter where it lies. A letter that was given up lies in dead-letter, where
   * get() does not look; the ids of those whose notice still waits stand in one small list, so that a start of the
   * server finds them without reading that folder. Report a failure only after deadLetter has ended: a mark that
   * moves with the letter would not stand on the list.
   */
  async markNotice(messageId: string, patch: Pick<DeliveryState, 'noticePending' | 'noticeSentAt'>): Promise<void> {
    const kept = await this.get(messageId);
    if (kept) return this.updateDelivery(messageId, { ...kept.delivery, ...patch });
    const ended = this.readEnded('dead-letter', messageId);
    if (!ended) return;
    const others = this.waitingNoticeIds().filter(id => id !== messageId);
    // The list names a letter before the letter carries its mark and lets it go after: a stop in between loses none.
    if (patch.noticePending) this.writeWhole(this.waitingNoticesFile(), [...others, messageId]);
    this.writeWhole(path.join(this.basePath, 'dead-letter', `${messageId}.json`), { ...ended, delivery: { ...ended.delivery, ...patch } });
    if (!patch.noticePending) this.writeWhole(this.waitingNoticesFile(), others);
  }

  /** The letters given up whose sender has not been told yet. Listed without a mark: a stop came between the two, so it waits. */
  givenUpWithWaitingNotice(): MessageEnvelope[] {
    return this.waitingNoticeIds().map(id => this.readEnded('dead-letter', id))
      .filter((letter): letter is MessageEnvelope => !!letter && letter.delivery.noticePending !== false && !letter.delivery.noticeSentAt)
      .map(letter => ({ ...letter, delivery: { ...letter.delivery, noticePending: true } }));
  }

  private waitingNoticesFile(): string {
    return path.join(this.basePath, 'index', 'waiting-notices.json');
  }

  private waitingNoticeIds(): string[] {
    try {
      const ids: unknown = JSON.parse(fs.readFileSync(this.waitingNoticesFile(), 'utf-8'));
      return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
    } catch { return []; } // @silent-fallback-ok — no list yet, or a damaged one: nobody waits; the letters stay as they are
  }

  private writeWhole(file: string, content: unknown): void {
    const tmp = `${file}.tmp.${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(content, null, 2));
    fs.renameSync(tmp, file);
  }

  private readEnded(dir: 'archive' | 'dead-letter', messageId: string): MessageEnvelope | null {
    if (!isSafeFileId(messageId)) return null; // SEC-127
    const file = path.join(this.basePath, dir, `${messageId}.json`);
    try { return JSON.parse(fs.readFileSync(file, 'utf-8')) as MessageEnvelope; } catch { return null; } // @silent-fallback-ok — absent or unreadable reads as not there
  }

  /**
   * A failure notice arrived for a copy already archived as relayed: the receiving machine says it
   * was not delivered after all. Move it from the archive to dead-letter as failed.
   */
  async deadLetterArchived(messageId: string, reason: string): Promise<boolean> {
    const envelope = await this.getArchived(messageId);
    if (!envelope) return false;
    const at = new Date().toISOString();
    envelope.delivery.transitions.push({ from: envelope.delivery.phase, to: 'failed', at, reason }, { from: 'failed', to: 'dead-lettered', at, reason });
    envelope.delivery.phase = 'dead-lettered';
    envelope.delivery.failureReason = reason;
    fs.writeFileSync(path.join(this.basePath, 'dead-letter', `${messageId}.json`), JSON.stringify(envelope, null, 2));
    SafeFsExecutor.safeUnlinkSync(path.join(this.basePath, 'archive', `${messageId}.json`), { operation: 'src/messaging/MessageStore.ts:deadLetterArchived' });
    return true;
  }

  /** A message id that already ended normally and was archived (archiveEnded). */
  async isArchived(messageId: string): Promise<boolean> {
    if (!isSafeFileId(messageId)) return false; // SEC-127: ids are only ever plain file names
    return fs.existsSync(path.join(this.basePath, 'archive', `${messageId}.json`));
  }

  /** messages-reach-renamed-sessions §D.2: a message id that already reached dead-letter. */
  async isDeadLettered(messageId: string): Promise<boolean> {
    if (!isSafeFileId(messageId)) return false; // SEC-127: ids are only ever plain file names
    return fs.existsSync(path.join(this.basePath, 'dead-letter', `${messageId}.json`));
  }

  /**
   * messages-reach-renamed-sessions §D.2: store a relayed envelope only if no record of
   * its id exists. One step both claims the id and writes the whole record (temp file,
   * then `link()`, which fails if the path exists), so two copies arriving at once can't
   * both proceed and a crash never leaves a claimed-but-empty record. True = stored.
   */
  async saveIfAbsent(envelope: MessageEnvelope): Promise<boolean> {
    const filePath = this.messageFilePath(envelope.message.id);
    if (!filePath) throw new Error('unsafe message id: refusing to store a message whose id is not a plain file name');
    const copy = structuredClone(envelope);
    let claimed = false;
    try {
      await this.change(envelope.message.id, filePath, (now) => { claimed = now === null; return now ?? copy; }, true);
    } catch (err) {
      // The file is there already, whole or damaged: this claim did not win.
      if ((err as NodeJS.ErrnoException).code === 'EEXIST' || err instanceof SyntaxError) return false;
      throw err;
    }
    if (!claimed) return false;
    this.appendToIndex(envelope);
    return true;
  }

  // ── Thread Management ──────────────────────────────────────────

  async saveThread(thread: MessageThread): Promise<void> {
    const filePath = this.threadFilePath(thread.id, false);
    if (!filePath) throw new Error('unsafe thread id: refusing to store a thread whose id is not a plain file name');
    const tmpPath = `${filePath}.tmp.${process.pid}`;
    fs.writeFileSync(tmpPath, JSON.stringify(thread, null, 2));
    fs.renameSync(tmpPath, filePath);
  }

  async getThread(threadId: string): Promise<MessageThread | null> {
    const filePath = this.threadFilePath(threadId, false);
    const archivePath = this.threadFilePath(threadId, true);
    if (!filePath || !archivePath) return null;
    try {
      const data = fs.readFileSync(filePath, 'utf-8');
      return JSON.parse(data) as MessageThread;
    } catch { // @silent-fallback-ok — thread file not found, check archive
      try {
        const data = fs.readFileSync(archivePath, 'utf-8');
        return JSON.parse(data) as MessageThread;
      } catch { // @silent-fallback-ok — thread not found in archive either, return null
        return null;
      }
    }
  }

  /**
   * What is stored under this thread number, from its two possible files alone: no message is opened and no folder
   * listed. `none` only when neither an active nor an archived file exists; a damaged one is `unreadable`.
   */
  async threadPresence(threadId: string): Promise<ThreadPresence> {
    // The active file first: archiving moves it, so a thread that moves in between is still seen.
    for (const archived of [false, true]) {
      const filePath = this.threadFilePath(threadId, archived);
      if (!filePath) return 'unreadable';
      try {
        const thread = JSON.parse(await fs.promises.readFile(filePath, 'utf-8')) as MessageThread | null;
        return thread?.id === threadId && Array.isArray(thread.messageIds) ? 'present' : 'unreadable';
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'ENOENT') return 'unreadable'; // @silent-fallback-ok — said as such: the caller leaves the thread alone
      }
    }
    return 'none';
  }

  async listThreads(status?: ThreadStatus): Promise<MessageThread[]> {
    const files = await this.jsonFilesIn('threads');
    const threads: MessageThread[] = [];

    for (let offset = 0; offset < files.length; offset += MESSAGE_SCAN_BATCH) {
      const batch = await Promise.all(files.slice(offset, offset + MESSAGE_SCAN_BATCH).map(async file => {
        try {
          return JSON.parse(await fs.promises.readFile(path.join(this.basePath, 'threads', file), 'utf-8')) as MessageThread;
        } catch {
          return null; // @silent-fallback-ok — skip corrupt thread files
        }
      }));
      for (const thread of batch) if (thread && (!status || thread.status === status)) threads.push(thread);
    }

    // Sort by most recent activity first
    threads.sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
    return threads;
  }

  /**
   * A message whose life ended normally (delivered here, or relayed with a signed ack) leaves the
   * live store for `archive/`, keeping its phase. Dead-letter stays for messages that did not
   * reach their recipient. Pruned after 30 days, like dead-letter.
   */
  async archiveEnded(messageId: string, reason: string): Promise<void> {
    const firstPath = this.messageFilePath(messageId);
    // A write still under way would bring the file back.
    while (this.open.has(messageId)) await this.open.get(messageId)!.closed;
    const srcPath = firstPath && this.placeNow(firstPath);
    if (!srcPath || !fs.existsSync(srcPath)) return;
    this.overtakeReads(messageId);
    const envelope = JSON.parse(fs.readFileSync(srcPath, 'utf-8')) as MessageEnvelope;
    envelope.delivery.transitions.push({ from: envelope.delivery.phase, to: envelope.delivery.phase, at: new Date().toISOString(), reason });
    const dir = path.join(this.basePath, 'archive');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${messageId}.json`), JSON.stringify(envelope, null, 2));
    SafeFsExecutor.safeUnlinkSync(srcPath, { operation: 'src/messaging/MessageStore.ts:archiveEnded' });
    this.retryInboxCache.delete(`${messageId}.json`);
  }

  async archiveThread(threadId: string): Promise<void> {
    const srcPath = this.threadFilePath(threadId, false);
    const destPath = this.threadFilePath(threadId, true);
    if (!srcPath || !destPath || !fs.existsSync(srcPath)) return;

    fs.renameSync(srcPath, destPath);
  }

  async getStats(): Promise<MessagingStats> {
    const span = studioTraceBegin('message-stats');
    const stats = this.collectStats();
    if (!span) return stats;
    try {
      const result = await stats;
      studioTraceEnd(span, 'ok');
      return result;
    } catch (error) {
      studioTraceEnd(span, 'error');
      throw error;
    }
  }

  private async collectStats(): Promise<MessagingStats> {
    const lines = await this.readIndex();
    const now = Date.now();
    const fiveMinAgo = now - 5 * 60_000;
    const oneHrAgo = now - 60 * 60_000;

    // Every message is stored either as sent here or as received from another machine or agent.
    const received = lines.filter(line => line.phase === 'received');
    const sent = lines.filter(line => line.phase !== 'received');

    const dlCount = (await this.jsonFilesIn('dead-letter')).length;

    return {
      since: lines[0]?.createdAt ?? null,
      volume: {
        sent: {
          total: sent.length,
          last5min: sent.filter(line => dateMs(line.createdAt) > fiveMinAgo).length,
          last1hr: sent.filter(line => dateMs(line.createdAt) > oneHrAgo).length,
        },
        received: {
          total: received.length,
          last5min: received.filter(line => dateMs(line.createdAt) > fiveMinAgo).length,
          last1hr: received.filter(line => dateMs(line.createdAt) > oneHrAgo).length,
        },
        deadLettered: {
          total: dlCount,
          last5min: 0,
          last1hr: 0,
        },
      },
      delivery: {
        avgLatencyMs: { layer1: 0, layer2: 0, layer3: 0 },
        successRate: { layer1: 0, layer2: 0, layer3: 0 },
      },
      rateLimiting: {
        sessionsThrottled: 0,
        circuitBreakers: { open: 0, recentTrips: 0 },
      },
      threads: await this.getThreadStats(),
    };
  }

  async cleanup(): Promise<{ deleted: number; deadLettered: number }> {
    // Dead-letter and archived ended messages share the 30-day retention.
    const cutoff = Date.now() - 30 * 24 * 60 * 60_000;
    const deadLetterDeleted = await this.pruneOlderThan('dead-letter', cutoff, 'src/messaging/MessageStore.ts:415');
    const archiveDeleted = await this.pruneOlderThan('archive', cutoff, 'src/messaging/MessageStore.ts:archive-retention');
    return { deleted: deadLetterDeleted + archiveDeleted, deadLettered: 0 };
  }

  /**
   * Delete the `.json` files in one retention directory whose mtime is before `cutoff`.
   * Async and batched: a synchronous stat of every archived file held the server's main thread.
   */
  private async pruneOlderThan(dirName: string, cutoff: number, operation: string): Promise<number> {
    const dir = path.join(this.basePath, dirName);
    let files: string[];
    try {
      files = await fs.promises.readdir(dir);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return 0;
      throw error;
    }

    const names = files.filter(file => file.endsWith('.json'));
    let deleted = 0;
    for (let offset = 0; offset < names.length; offset += MESSAGE_SCAN_BATCH) {
      const batch = names.slice(offset, offset + MESSAGE_SCAN_BATCH);
      const results = await Promise.all(batch.map(async file => {
        const filePath = path.join(dir, file);
        try {
          if ((await fs.promises.stat(filePath)).mtimeMs >= cutoff) return 0;
          await SafeFsExecutor.safeUnlink(filePath, { operation });
          return 1;
        } catch {
          // @silent-fallback-ok — best-effort cleanup of expired files; the next pass retries
          return 0;
        }
      }));
      for (const count of results) deleted += count;
    }
    return deleted;
  }

  async destroy(): Promise<void> {
    // No-op for normal usage; tests use this for cleanup
  }

  // ── Private Helpers ──────────────────────────────────────────────

  /** SEC-127: see src/core/safeFileId.ts. */
  static readonly MAX_FILE_ID_BYTES = MAX_FILE_ID_BYTES;
  static isSafeFileId(id: unknown): id is string { return isSafeFileId(id); }

  private messageFilePath(messageId: string): string | null {
    if (!MessageStore.isSafeFileId(messageId)) return null;
    return path.join(this.basePath, 'store', `${messageId}.json`);
  }

  private threadFilePath(threadId: string, archived: boolean): string | null {
    if (!MessageStore.isSafeFileId(threadId)) return null;
    return archived
      ? path.join(this.basePath, 'threads', 'archive', `${threadId}.json`)
      : path.join(this.basePath, 'threads', `${threadId}.json`);
  }

  private async getThreadStats(): Promise<{ active: number; resolved: number; stale: number }> {
    const threads = await this.listThreads();
    let active = 0, resolved = 0, stale = 0;
    for (const t of threads) {
      if (t.status === 'active') active++;
      else if (t.status === 'resolved') resolved++;
      else if (t.status === 'stale') stale++;
    }
    return { active, resolved, stale };
  }

  /** The index, oldest first, each message once. Only a missing file reads as empty. */
  private async readIndex(): Promise<IndexLine[]> {
    let all: string;
    try {
      all = await fs.promises.readFile(path.join(this.basePath, 'index', 'inbox.jsonl'), 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw error;
    }
    const lines = new Map<string, IndexLine>();
    for (const text of all.split('\n')) {
      if (!text) continue;
      try { const line = JSON.parse(text) as IndexLine; lines.set(line.id, line); } catch { /* @silent-fallback-ok: a line cut by a crash names no message */ }
    }
    return [...lines.values()];
  }

  /**
   * The newest `wanted` messages that fit, for a page of a list. The index says who wrote to
   * whom and when, so only the messages of the page are opened and never the whole store.
   * The page reaches back as far as the index does: `indexedSince` says how far that is.
   */
  private async readNewestFromIndex(
    addressed: (line: IndexLine) => boolean,
    filter: MessageFilter | undefined,
    wanted: number,
  ): Promise<MessageEnvelope[]> {
    const lines = (await this.readIndex())
      .filter(line => addressed(line)
        && (!filter?.type || line.type === filter.type)
        && (!filter?.priority || line.priority === filter.priority)
        && (!filter?.fromAgent || line.from === filter.fromAgent))
      .map(({ id, createdAt }) => ({ id, createdAt, at: dateMs(createdAt) }))
      .sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const found: MessageEnvelope[] = [];
    for (let offset = 0; offset < lines.length && found.length < wanted; offset += MESSAGE_SCAN_BATCH) {
      if (offset - found.length + MESSAGE_SCAN_BATCH > MOST_OPENED_IN_VAIN) {
        filter?.lookedBackTo?.(lines[offset - 1].createdAt);
        break;
      }
      const letters = await Promise.all(lines.slice(offset, offset + MESSAGE_SCAN_BATCH).map(line => this.get(line.id)));
      for (const letter of letters) {
        if (!letter) continue;
        if (filter?.unread && letter.delivery.phase === 'read') continue;
        if (filter?.threadId && letter.message.threadId !== filter.threadId) continue;
        found.push(letter);
      }
    }
    return found;
  }

  /** The names of the JSON files in one folder of the store; a folder that is not there holds none. */
  private async jsonFilesIn(folder: string): Promise<string[]> {
    try {
      return (await fs.promises.readdir(path.join(this.basePath, folder))).filter(file => file.endsWith('.json'));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw error;
    }
  }

  /** When the oldest message was stored that a page of a list can show. */
  async indexedSince(): Promise<string | null> {
    return (await this.readIndex())[0]?.createdAt ?? null;
  }

  private noteInboxSkips(skippedEnvelopes: number): void {
    const previousInboxSkipCount = this.lastInboxSkipCount;
    this.lastInboxSkipCount = skippedEnvelopes;
    // A persistent unreadable file should not trigger synchronous diagnostics
    // on every inbox poll. Report the onset of a degraded scan and count changes.
    if (skippedEnvelopes > 0 && skippedEnvelopes !== previousInboxSkipCount) {
      // The legacy degradation reporter performs synchronous disk I/O.
      console.warn(`[MessageStore] Skipped ${skippedEnvelopes} inbox envelope file(s) that could not be read or parsed`);
    }
  }

  private async readInboxEnvelopes(): Promise<MessageEnvelope[]> {
    const { envelopes, skipped } = await this.readEnvelopes('store');
    this.noteInboxSkips(skipped);
    return envelopes;
  }

  /**
   * Every message file in one folder, in the folder's order. Read a few at a time and never
   * synchronously, so the server keeps answering while a large folder is read.
   */
  private async readEnvelopes(dirName: string): Promise<{ envelopes: MessageEnvelope[]; skipped: number }> {
    const dir = path.join(this.basePath, dirName);
    let files: string[];
    try {
      files = await listStoredLetters(dir);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { envelopes: [], skipped: 0 };
      throw error;
    }

    const names = files;
    const envelopes: MessageEnvelope[] = [];
    let skipped = 0;
    for (let offset = 0; offset < names.length; offset += MESSAGE_SCAN_BATCH) {
      const batch = names.slice(offset, offset + MESSAGE_SCAN_BATCH);
      const results = await Promise.all(batch.map(async file => {
        try {
          const data = await readStoredLetter(path.join(dir, file));
          return JSON.parse(data) as MessageEnvelope;
        } catch { // @silent-fallback-ok: counted here; the inbox reports the count in one warning
          skipped++;
          return null;
        }
      }));
      for (const envelope of results) {
        if (envelope) envelopes.push(envelope);
      }
    }
    return { envelopes, skipped };
  }

  private appendToIndex(envelope: MessageEnvelope): void {
    const indexEntry = {
      id: envelope.message.id,
      from: envelope.message.from.agent,
      to: envelope.message.to.agent,
      type: envelope.message.type,
      priority: envelope.message.priority,
      phase: envelope.delivery.phase,
      createdAt: envelope.message.createdAt,
    };

    const inboxPath = path.join(this.basePath, 'index', 'inbox.jsonl');
    const outboxPath = path.join(this.basePath, 'index', 'outbox.jsonl');

    maybeRotateJsonl(outboxPath, { maxBytes: 5 * 1024 * 1024, keepRatio: 0.5 });
    maybeRotateJsonl(inboxPath, { maxBytes: 5 * 1024 * 1024, keepRatio: 0.5 });
    fs.appendFileSync(outboxPath, JSON.stringify(indexEntry) + '\n');
    fs.appendFileSync(inboxPath, JSON.stringify(indexEntry) + '\n');
  }
}
