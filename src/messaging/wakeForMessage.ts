/**
 * A message that waits for a conversation whose last session did not end on purpose starts
 * that conversation once, through the existing quiet start path (orders/orderBridge.ts). The
 * running retry then delivers it (docs: a message used to be given up after five minutes).
 *
 * Everything here answers one question: may this message start that conversation? The list of
 * ends is a list of what is ALLOWED; an unknown end, or any fact that cannot be read, starts
 * nothing and the sender hears what it hears today.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pickSessionByTmux } from '../core/pickSessionByTmux.js';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { topicOfTarget } from './sessionAddressResolver.js';
import type { MessageEnvelope } from './types.js';

const HOUR_MS = 60 * 60_000;
export const WAKES_PER_HOUR = 6;
export const PLACES_KEPT_FREE = 3;
/** After a server start other parts bring sessions back by themselves; they go first. */
export const QUIET_AFTER_SERVER_START_MS = 90_000;
/** A started session may write its first message late; after this it counts as an ordinary one. */
const KEEP_WAKE_MS = 24 * HOUR_MS;
const KEEP_STOP_MS = 30 * 24 * HOUR_MS;
/** The operator's stop message itself is logged around the moment the stop is recorded. */
const STOP_MESSAGE_MARGIN_MS = 60_000;

export const WAKE_BRIEF = 'A message from another session of this agent is waiting for this conversation, and no session was running for it. '
  + 'This session was started so that the message can be delivered. It is typed in here within a few minutes, marked [AGENT MESSAGE]. '
  + 'Wait for it, then do what it asks and answer its sender through POST /messages/send. Do not write to the person about this start.';

export interface WakeSession {
  id: string;
  name: string;
  tmuxSession: string;
  status: string;
  startedAt: string;
  endedAt?: string;
  endedReason?: string;
  jobSlug?: string;
  telegramTopicId?: number;
}

/** Closed for age or as idle, or gone when the server came up: nobody chose to end these. */
const NOT_ON_PURPOSE = new Set(['reaped-idle', 'idle-zombie', 'age-limit', 'boot-purge-dead']);

/**
 * True when the record proves that nobody ended the session on purpose. A plain
 * `process-exited` looks the same after a deliberate close, so it counts only when the machine
 * itself started again while the session was running.
 */
export function endedNotOnPurpose(s: Pick<WakeSession, 'status' | 'startedAt' | 'endedAt' | 'endedReason'>, machineStartMs: number): boolean {
  if (s.status === 'running' || !s.endedReason) return false;
  if (NOT_ON_PURPOSE.has(s.endedReason)) return true;
  return s.endedReason === 'process-exited'
    && Date.parse(s.startedAt) < machineStartMs && machineStartMs <= Date.parse(s.endedAt ?? '');
}

/** Missing file: empty. Any other failure throws, so the caller starts nothing. */
function readJson<T>(file: string, empty: T): T {
  let text: string;
  try { text = fs.readFileSync(file, 'utf8'); } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return empty;
    throw err;
  }
  return JSON.parse(text) as T;
}

function writeJson(file: string, value: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value));
  fs.renameSync(tmp, file);
}

export type StopSource = 'owner-chat' | 'owner-page' | 'unnamed' | `session:${string}`;
type StopSources = Record<string, { at: number; by: StopSource }>;

export interface StopRecorder {
  (topicId: number | null, by?: StopSource): void;
  lift?: (topicId: number, name: string, own: boolean) => boolean;
}

/**
 * When the operator last stopped a conversation, or everything (`all`). The stops kept in
 * memory are gone after a server restart; this record is a file.
 *
 * A stop that could not be stored must not read as "never stopped" later. Renaming needs no
 * room on the disk, so the file is then set aside. As soon as it can be written again, a stop
 * of everything at that moment takes the place of the one that was missed.
 */
export class OperatorStopTimes {
  private lost = false;
  private readonly aside: string;
  private readonly sources: string;
  constructor(private readonly file: string, private readonly now: () => number = Date.now) {
    this.sources = path.join(path.dirname(file), 'operator-stop-sources.json');
    this.aside = `${file}.incomplete`;
    try { if (!fs.existsSync(file) && !fs.existsSync(this.aside)) writeJson(file, {}); } catch (err) {
      // @silent-fallback-ok: without the file nothing can be set aside; lastStop() then refuses once a stop is missed
      console.warn(`[message-wake] the stop record could not be created: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  record(topicId: number | null, by: StopSource = 'unnamed'): void {
    try {
      this.write(topicId === null ? 'all' : String(topicId), by);
    } catch (err) {
      console.warn(`[message-wake] the operator's stop could not be stored: ${err instanceof Error ? err.message : String(err)}`);
      try { if (!fs.existsSync(this.aside)) fs.renameSync(this.file, this.aside); } catch { this.lost = true; } // @silent-fallback-ok: the flag makes lastStop() refuse
    }
  }

  /** The newest stop that covers this conversation, 0 when there is none. Throws when unreadable. */
  lastStop(topicId: number, strict = false): number {
    if (this.lost || fs.existsSync(this.aside)) { this.write('all'); this.lost = false; }
    const stops = readJson<Record<string, number>>(this.file, {});
    if (strict && (!fs.existsSync(this.file) || !stops || typeof stops !== 'object' || Array.isArray(stops)
      || [stops[String(topicId)], stops.all].some(t => t !== undefined && (!Number.isFinite(t) || t < 0)))) {
      throw new Error('Unreadable operator stop record');
    }
    return Math.max(stops[String(topicId)] ?? 0, stops.all ?? 0);
  }

  private readSources(): StopSources {
    try {
      return readJson<StopSources>(this.sources, {}) ?? {};
    } catch {
      // @silent-fallback-ok: without matching evidence no session may lift a stop.
      return {};
    }
  }

  lift(topicId: number, name: string, own: boolean): boolean {
    if (!name || this.lost || fs.existsSync(this.aside)) return false;
    const key = String(topicId);
    const stops = readJson<Record<string, number>>(this.file, {});
    const sources = this.readSources();
    const entry = sources[key];
    if (!Number.isSafeInteger(stops[key]) || !entry || entry.at !== stops[key] ||
        typeof entry.by !== 'string' || !entry.by.startsWith('session:') || entry.by === 'session:' ||
        (!own && entry.by !== `session:${name}`)) return false;
    // Invalidate permission first. An interrupted lift leaves a stop that still holds.
    delete sources[key];
    writeJson(this.sources, sources);
    delete stops[key];
    writeJson(this.file, stops);
    return true;
  }

  private write(key: string, by: StopSource = 'unnamed'): void {
    const at = this.now();
    const missed = fs.existsSync(this.aside);
    const stops = readJson<Record<string, number>>(missed ? this.aside : this.file, {});
    const kept = Object.entries(stops).filter(([, t]) => at - t < KEEP_STOP_MS);
    const sources = this.readSources();
    const next: StopSources = {};
    for (const [id, time] of kept) {
      if (sources[id]?.at === time) next[id] = sources[id];
    }
    // A second POST must never turn a protected stop into one a session can lift.
    if (by.startsWith('session:') && stops[key] !== undefined && at - stops[key] < KEEP_STOP_MS) {
      const prior = next[key]?.by;
      if (prior === 'owner-page' || prior === 'owner-chat') by = prior;
      else if (typeof prior !== 'string' || !prior.startsWith('session:') || prior === 'session:') by = 'unnamed';
    }
    if (missed) next.all = { at, by: 'unnamed' };
    next[key] = { at, by };
    // Remove a stale permission before reusing its timestamp, even within one millisecond.
    if (sources[key]?.at === at && typeof sources[key].by === 'string' && sources[key].by.startsWith('session:')) {
      writeJson(this.sources, { ...sources, [key]: { at, by: 'unnamed' } });
    }
    writeJson(this.file, { ...Object.fromEntries(kept), ...(missed ? { all: at } : {}), [key]: at });
    try { writeJson(this.sources, next); } catch (err) {
      // @silent-fallback-ok: the timestamp still holds and no matching permission was published.
      console.warn('[message-wake] the stop source could not be saved', err);
    }
    if (missed) SafeFsExecutor.safeUnlinkSync(this.aside, { operation: 'OperatorStopTimes.write' });
  }
}

/**
 * Does a saved stop still hold what began at `sinceMs`? It is lifted when the operator writes in
 * that conversation again, otherwise it would hold for the 30 days it is kept. The last message
 * is looked up only for a stop that would hold. Throws when the record cannot be read.
 */
export function savedStopHolds(
  d: Pick<MessageWakerDeps, 'lastStop' | 'operatorWroteAt'>, topicId: number, sinceMs: number,
): boolean {
  const stop = d.lastStop(topicId);
  return stop > sinceMs && !(d.operatorWroteAt(topicId) > stop + STOP_MESSAGE_MARGIN_MS);
}

/**
 * The computer that has the named conversation now and is up, or null. Null too while a stop of the owner known here
 * holds, also one from before the letter: the other computer may not know of it and would start the conversation.
 * Throws when the stops cannot be read.
 */
export function conversationElsewhere(
  d: Pick<MessageWakerDeps, 'lastStop' | 'operatorWroteAt'> & { topicForListedName: (name: string) => number | null; ownerUp: (topicId: number) => string | null },
  target: string,
): string | null {
  const topicId = d.topicForListedName(target);
  const machine = topicId === null ? null : d.ownerUp(topicId);
  return topicId !== null && machine && !savedStopHolds(d, topicId, 0) ? machine : null;
}

interface Wake { topicId: number; at: number; firstMessageId?: string }
interface WakeState { wakes: Wake[]; toldAt?: number }

export interface MessageWakerDeps {
  file: string;
  prefix: string;
  sessions: () => readonly WakeSession[];
  /** ResolverContext.topicForListedName */
  topicForListedName?: (name: string) => number | null;
  machineStartMs: () => number;
  serverUptimeMs: () => number;
  /** The conversation's project or run is paused, or its project is finished. Throws when unreadable. */
  project: (topicId: number) => { paused: boolean; closed: boolean };
  /** OperatorStopTimes.lastStop */
  lastStop: (topicId: number) => number;
  /** When the operator last wrote in this conversation (ms), 0 when never or not known. */
  operatorWroteAt: (topicId: number) => number;
  places: () => { max: number; running: number };
  /** orders/orderBridge.ts buildTopicStartPath; absent when this server has none. */
  start: () => ((conversationKey: string, brief: string, opts?: { since?: string }) => Promise<{ started: boolean; reason: string }>) | undefined;
  /** One line to the Chief of Staff's session, never to the person. */
  tellChief: (text: string) => void;
  now?: () => number;
}

/** For the sender, in this machine's own time. The notice it stands in adds the last period. */
function stoppedByOwner(stop: number, now: number): string {
  const two = (n: number) => String(n).padStart(2, '0');
  const day = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  const at = new Date(stop), date = day(at);
  return `The owner stopped this conversation at ${date === day(new Date(now)) ? '' : `${date} `}${two(at.getHours())}:${two(at.getMinutes())}. `
    + 'Do not open another session for it; send again after they have written there';
}

export class MessageWaker {
  private state: WakeState | null = null;
  private starting = 0;
  private readonly now: () => number;
  constructor(private readonly d: MessageWakerDeps) { this.now = d.now ?? Date.now; }

  /**
   * Called for every message this machine's sessions send, before it is delivered: remembers
   * the first one a started session writes. That message wakes nobody, on any of its retries.
   */
  noteSent(envelope: MessageEnvelope): void {
    try {
      const state = this.load();
      const open = state.wakes.filter((w) => !w.firstMessageId);
      if (open.length === 0) return;
      const sessions = this.d.sessions();
      const sender = pickSessionByTmux(sessions, envelope.message.from.session);
      if (!sender) return;
      const wake = open.find((w) => sender.telegramTopicId === w.topicId && this.startedBy(w, sessions)?.id === sender.id);
      if (!wake) return;
      wake.firstMessageId = envelope.message.id;
      writeJson(this.d.file, state);
    } catch (err) {
      // @silent-fallback-ok: sending never depends on this note; the hourly limits still hold
      console.warn(`[message-wake] first message not noted: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /**
   * A message found no session. Starts the conversation when every bound allows it. Returns
   * words for the sender, or null when the sender hears what it hears today. When only room is
   * missing, the message is marked as waiting for it. Never throws and
   * never waits for the start.
   */
  consider(envelope: MessageEnvelope): string | null {
    try {
      return this.decide(envelope);
    } catch (err) {
      // @silent-fallback-ok: a fact that cannot be read starts nothing; the message waits and is given up as before
      console.warn(`[message-wake] not started, a fact could not be read: ${err instanceof Error ? err.message : String(err)}`);
      return null;
    }
  }

  /** True when the target names a conversation (a topic) that this machine knows and none of whose sessions runs. */
  private asleep(target: string): boolean {
    const sessions = this.d.sessions();
    const recorded = topicOfTarget(target, sessions, this.d.prefix);
    const topicId = recorded ?? this.d.topicForListedName?.(target) ?? undefined;
    const own = topicId === undefined ? [] : sessions.filter((s) => s.telegramTopicId === topicId && !s.jobSlug);
    return (own.length > 0 || recorded !== topicId) && own.every((s) => s.status !== 'running');
  }

  /** True when this machine knows the conversation only from the topic list: its sessions ran on another computer, or long ago. */
  private onlyListed(target: string): boolean {
    const sessions = this.d.sessions();
    if (topicOfTarget(target, sessions, this.d.prefix) !== undefined) return false;
    const topicId = this.d.topicForListedName?.(target) ?? undefined;
    return topicId !== undefined && !sessions.some((s) => s.telegramTopicId === topicId && !s.jobSlug);
  }

  private decide(envelope: MessageEnvelope): string | null {
    const m = envelope.message;
    if (m.type === 'delivery-notice') return null;
    delete envelope.delivery.waitsForPlace; // judged anew on every try
    delete envelope.delivery.waitsForSession;
    if (m.report === true) {
      // A report starts nobody. It waits for the next session of a sleeping conversation, within its own time limit.
      if (this.asleep(m.to.session)) envelope.delivery.waitsForPlace = true;
      return 'This message is marked as a report. Reports do not request a conversation start. If it asks for work, omit report:true.';
    }
    if (this.onlyListed(m.to.session)) {
      // How its last session ended is not known here, so nothing is started. The letter waits within its own time limit.
      envelope.delivery.waitsForPlace = envelope.delivery.waitsForSession = true;
      return 'this computer has no record of a session of it, so this message does not start one';
    }
    const start = this.d.start();
    if (!start || this.d.serverUptimeMs() < QUIET_AFTER_SERVER_START_MS) return null;
    const sessions = this.d.sessions();
    const topicId = topicOfTarget(m.to.session, sessions, this.d.prefix);
    if (topicId === undefined || !Number.isSafeInteger(topicId)) return null;
    const last = sessions.filter((s) => s.telegramTopicId === topicId && !s.jobSlug)
      .reduce<WakeSession | undefined>((a, b) => (!a || Date.parse(b.startedAt) > Date.parse(a.startedAt) ? b : a), undefined);
    if (!last || last.status === 'running') return null;
    // A stop counts from the start of the last session: a stopped session is usually closed as
    // idle much later. A later message of the operator in this conversation lifts it.
    const stop = this.d.lastStop(topicId);
    const wrote = this.d.operatorWroteAt(topicId);
    const startedAt = Date.parse(last.startedAt);
    const since = wrote > stop + STOP_MESSAGE_MARGIN_MS ? Math.max(startedAt, wrote) : startedAt;
    if (!Number.isFinite(since)) return null;
    const now = this.now();
    // Read before how the session ended: a stop ends it on purpose, and the sender is to hear why.
    if (stop > since) return stoppedByOwner(stop, now);
    if (!endedNotOnPurpose(last, this.d.machineStartMs())) return null;

    const state = this.load();
    if (state.wakes.some((w) => w.firstMessageId === m.id)) return null;
    const lastHour = state.wakes.filter((w) => now - w.at < HOUR_MS);
    if (lastHour.some((w) => w.topicId === topicId)) return 'a start was already tried for a waiting message within the last hour';
    const { max, running } = this.d.places();
    const noRoom = lastHour.length >= WAKES_PER_HOUR
      ? `it was not started, because ${WAKES_PER_HOUR} conversations were already started for waiting messages within the last hour`
      : running + this.starting + 1 + PLACES_KEPT_FREE <= max ? undefined : 'it was not started, because too few session places are free';

    // Read after the counts, because it is by far the largest record; before the mark, because a paused or finished
    // conversation is not started when there is room either.
    const project = this.d.project(topicId);
    if (project.closed) return null;
    if (project.paused) return 'it is paused, so this message did not start it';
    if (noRoom) { envelope.delivery.waitsForPlace = true; return noRoom; }

    // Stored before the start: a second message at the same moment, or after a restart, finds it.
    const tell = lastHour.length + 1 === WAKES_PER_HOUR && !(now - (state.toldAt ?? -Infinity) < HOUR_MS);
    const next: WakeState = {
      wakes: [...state.wakes.filter((w) => now - w.at < KEEP_WAKE_MS), { topicId, at: now }],
      ...(tell ? { toldAt: now } : state.toldAt ? { toldAt: state.toldAt } : {}),
    };
    writeJson(this.d.file, next);
    this.state = next;
    this.starting++;
    void start(`telegram:${topicId}`, WAKE_BRIEF, { since: new Date(since).toISOString() })
      .then((r) => console.log(`[message-wake] conversation ${topicId} for message ${m.id}: ${r.started ? 'started' : 'not started'} (${r.reason})`))
      .catch((err) => console.warn(`[message-wake] conversation ${topicId}: the start failed: ${err instanceof Error ? err.message : String(err)}`))
      .finally(() => { this.starting--; });
    if (tell) this.d.tellChief(`${WAKES_PER_HOUR} conversations were started for waiting messages within one hour. That is the limit: until an hour has passed since the first of them, further messages to closed conversations wait.`);
    return 'it is being started for this message';
  }

  /** The first session of the conversation that began after the wake; a later one is a replacement. */
  private startedBy(w: Wake, sessions: readonly WakeSession[]): WakeSession | undefined {
    return sessions.filter((s) => s.telegramTopicId === w.topicId && !s.jobSlug && Date.parse(s.startedAt) >= w.at)
      .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt))[0];
  }

  private load(): WakeState {
    if (this.state) return this.state;
    const s = readJson<WakeState>(this.d.file, { wakes: [] });
    if (!Array.isArray(s?.wakes)) throw new Error('the stored starts are not readable');
    return (this.state = s);
  }
}
